// Swell Rescue, the sea (C++). A spectral ocean after Tessendorf: a JONSWAP wind sea plus a swell train is laid out
// as random waves on a grid of wave numbers, every wave moves at its own deep-water speed, and an inverse FFT turns
// the grid into a surface. Three grids of different size cover long, middle and short waves.
//
// One FFT carries eight real fields at once: four complex transforms run side by side in the four SIMD lanes, and
// each complex transform holds two real fields. The boat (Rust) reads the long-wave grid through ocean_sample(), so
// what floats and what is drawn are the same water.
#include <stdint.h>
#include <wasm_simd128.h>

extern "C" {
// Provided by the Rust half, so both halves use the same maths library and give the same result everywhere.
float sw_sinf(float x);
float sw_cosf(float x);
float sw_expf(float x);
float sw_powf(float x, float y);
float sw_logf(float x);
}

namespace {

constexpr float kPi = 3.14159265358979f;
constexpr float kG = 9.81f;

inline float sqrtf_(float x) { return __builtin_sqrtf(x); }
inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }

struct Rng {  // PCG32
  uint64_t state;
  explicit Rng(uint64_t seed) : state(seed * 6364136223846793005ull + 1442695040888963407ull) { next(); }
  uint32_t next() {
    const uint64_t old = state;
    state = old * 6364136223846793005ull + 1442695040888963407ull;
    const uint32_t x = static_cast<uint32_t>(((old >> 18u) ^ old) >> 27u);
    const uint32_t r = static_cast<uint32_t>(old >> 59u);
    return (x >> r) | (x << ((32u - r) & 31u));
  }
  float unit() { return (static_cast<float>(next() >> 8) + 0.5f) / 16777216.0f; }
};

// ---- the weather ------------------------------------------------------------------------------------------------

struct SeaState {
  float wind = 8;            // m/s at 10 m
  float windDir = 0;         // the way it blows to, radians
  float fetch = 100000;      // metres of open water upwind
  float swellHeight = 0;     // significant height of the swell, m
  float swellPeriod = 10;    // s
  float swellDir = 0;
  float chop = 1.0f;         // how far crests are pulled sharp
};
SeaState sea;

// JONSWAP frequency spectrum of the wind sea, m^2 s.
float windSpectrum(float w) {
  if (sea.wind < 0.5f) return 0;
  const float u = sea.wind;
  const float x = kG * sea.fetch / (u * u);
  const float alpha = 0.076f * sw_powf(x, -0.22f);
  float wp = 22.0f * (kG / u) * sw_powf(x, -0.33f);
  const float developed = 0.855f * kG / u;  // Pierson-Moskowitz: a sea cannot outgrow its wind
  if (wp < developed) wp = developed;
  const float sigma = w <= wp ? 0.07f : 0.09f;
  const float r = sw_expf(-(w - wp) * (w - wp) / (2 * sigma * sigma * wp * wp));
  const float q = wp / w;
  return alpha * kG * kG / (w * w * w * w * w) * sw_expf(-1.25f * q * q * q * q) * sw_powf(3.3f, r);
}

float windPeak() {
  const float u = sea.wind < 0.5f ? 0.5f : sea.wind;
  const float wp = 22.0f * (kG / u) * sw_powf(kG * sea.fetch / (u * u), -0.33f);
  const float developed = 0.855f * kG / u;
  return wp < developed ? developed : wp;
}

// A narrow bump of energy around the swell period with the asked height.
float swellSpectrum(float w) {
  if (sea.swellHeight < 0.02f) return 0;
  const float wp = 2 * kPi / sea.swellPeriod;
  const float s = 0.075f * wp;
  const float m0 = sea.swellHeight * sea.swellHeight / 16.0f;
  const float d = (w - wp) / s;
  return m0 * sw_expf(-0.5f * d * d) / (s * sqrtf_(2 * kPi));
}

// cos^2s spreading. The factor makes it integrate to one over the circle.
float spread(float angle, float s) {
  const float c = sw_cosf(angle * 0.5f);
  const float norm = sqrtf_(s + 0.25f) / (2 * sqrtf_(kPi));  // Stirling form of the gamma-function ratio
  return norm * sw_powf(c * c + 1e-9f, s);
}

float wrapAngle(float a) {
  while (a > kPi) a -= 2 * kPi;
  while (a < -kPi) a += 2 * kPi;
  return a;
}

// Energy per area of wave-number space, S(kx, kz).
float waveNumberSpectrum(float k, float angle) {
  const float w = sqrtf_(kG * k);
  const float wp = windPeak();
  const float ratio = w / wp;
  const float s = ratio < 1 ? 9.0f * sw_powf(ratio, 4.0f) + 1.0f : 9.0f * sw_powf(ratio, -2.0f) + 1.0f;
  float e = windSpectrum(w) * spread(wrapAngle(angle - sea.windDir), s);
  e += swellSpectrum(w) * spread(wrapAngle(angle - sea.swellDir), 45.0f);
  const float dwdk = 0.5f * sqrtf_(kG / k);
  return e * dwdk / k;
}

// ---- FFT --------------------------------------------------------------------------------------------------------

// Sine and cosine of four phases (range reduction + polynomials, about 1e-6 for the phases used here).
inline void sincos4(v128_t x, v128_t& s, v128_t& c) {
  const v128_t q = wasm_f32x4_nearest(wasm_f32x4_mul(x, wasm_f32x4_splat(2 / kPi)));
  v128_t r = wasm_f32x4_sub(x, wasm_f32x4_mul(q, wasm_f32x4_splat(1.5703125f)));
  r = wasm_f32x4_sub(r, wasm_f32x4_mul(q, wasm_f32x4_splat(4.837512969970703125e-4f)));
  r = wasm_f32x4_sub(r, wasm_f32x4_mul(q, wasm_f32x4_splat(7.54978995489188e-8f)));
  const v128_t r2 = wasm_f32x4_mul(r, r);
  v128_t ps = wasm_f32x4_add(wasm_f32x4_splat(8.3321608736e-3f), wasm_f32x4_mul(r2, wasm_f32x4_splat(-1.9515295891e-4f)));
  ps = wasm_f32x4_add(wasm_f32x4_splat(-1.6666654611e-1f), wasm_f32x4_mul(r2, ps));
  ps = wasm_f32x4_add(r, wasm_f32x4_mul(wasm_f32x4_mul(r, r2), ps));
  v128_t pc = wasm_f32x4_add(wasm_f32x4_splat(-1.388731625493765e-3f), wasm_f32x4_mul(r2, wasm_f32x4_splat(2.443315711809948e-5f)));
  pc = wasm_f32x4_add(wasm_f32x4_splat(4.166664568298827e-2f), wasm_f32x4_mul(r2, pc));
  pc = wasm_f32x4_add(wasm_f32x4_sub(wasm_f32x4_splat(1), wasm_f32x4_mul(r2, wasm_f32x4_splat(0.5f))), wasm_f32x4_mul(wasm_f32x4_mul(r2, r2), pc));
  const v128_t qi = wasm_i32x4_trunc_sat_f32x4(q);
  const v128_t swap = wasm_i32x4_ne(wasm_v128_and(qi, wasm_i32x4_splat(1)), wasm_i32x4_splat(0));
  const v128_t signS = wasm_i32x4_shl(wasm_v128_and(qi, wasm_i32x4_splat(2)), 30);
  const v128_t signC = wasm_i32x4_shl(wasm_v128_and(wasm_i32x4_add(qi, wasm_i32x4_splat(1)), wasm_i32x4_splat(2)), 30);
  s = wasm_v128_xor(wasm_v128_bitselect(pc, ps, swap), signS);
  c = wasm_v128_xor(wasm_v128_bitselect(ps, pc, swap), signC);
}

struct Cell { v128_t re, im; };  // four complex numbers, one per transform

inline void butterfly(Cell& a, Cell& b, v128_t wr, v128_t wi) {
  const v128_t tr = wasm_f32x4_sub(wasm_f32x4_mul(b.re, wr), wasm_f32x4_mul(b.im, wi));
  const v128_t ti = wasm_f32x4_add(wasm_f32x4_mul(b.re, wi), wasm_f32x4_mul(b.im, wr));
  b.re = wasm_f32x4_sub(a.re, tr);
  b.im = wasm_f32x4_sub(a.im, ti);
  a.re = wasm_f32x4_add(a.re, tr);
  a.im = wasm_f32x4_add(a.im, ti);
}

template <int N>
struct Fft {
  float wr[N / 2], wi[N / 2];
  int rev[N];
  bool ready = false;

  void init() {
    if (ready) return;
    int bits = 0;
    while ((1 << bits) < N) ++bits;
    for (int i = 0; i < N; ++i) {
      int r = 0;
      for (int b = 0; b < bits; ++b) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      rev[i] = r;
    }
    for (int i = 0; i < N / 2; ++i) {
      wr[i] = sw_cosf(2 * kPi * i / N);
      wi[i] = sw_sinf(2 * kPi * i / N);
    }
    ready = true;
  }

  // Inverse transform (e^{+ikx}, no scaling) of an N x N grid, in place.
  void inverse(Cell* g) const {
    for (int y = 0; y < N; ++y) {
      Cell* row = g + y * N;
      for (int i = 0; i < N; ++i) if (rev[i] > i) { const Cell t = row[i]; row[i] = row[rev[i]]; row[rev[i]] = t; }
      for (int len = 2, step = N / 2; len <= N; len <<= 1, step >>= 1) {
        const int half = len / 2;
        for (int j = 0; j < half; ++j) {
          const v128_t cr = wasm_f32x4_splat(wr[j * step]);
          const v128_t ci = wasm_f32x4_splat(wi[j * step]);
          for (int i = j; i < N; i += len) butterfly(row[i], row[i + half], cr, ci);
        }
      }
    }
    // Columns, eight at a time so each block stays in cache.
    constexpr int W = 8;
    for (int x0 = 0; x0 < N; x0 += W) {
      Cell block[N * W];
      for (int y = 0; y < N; ++y) for (int x = 0; x < W; ++x) block[rev[y] * W + x] = g[y * N + x0 + x];
      for (int len = 2, step = N / 2; len <= N; len <<= 1, step >>= 1) {
        const int half = len / 2;
        for (int j = 0; j < half; ++j) {
          const v128_t cr = wasm_f32x4_splat(wr[j * step]);
          const v128_t ci = wasm_f32x4_splat(wi[j * step]);
          for (int i = j; i < N; i += len) for (int x = 0; x < W; ++x) butterfly(block[i * W + x], block[(i + half) * W + x], cr, ci);
        }
      }
      for (int y = 0; y < N; ++y) for (int x = 0; x < W; ++x) g[y * N + x0 + x] = block[y * W + x];
    }
  }
};

Fft<256> fft256;
Fft<128> fft128;

// ---- one grid of waves -------------------------------------------------------------------------------------------

struct Mode {
  v128_t re, im;         // the four transforms' factors on this wave's height
  float ar, ai, br, bi;  // the wave going one way and the one coming back
  float w;
  int index;
};

template <int N>
struct Cascade {
  float size, kMin, kMax;
  Mode modes[N * N];
  int count = 0;
  Cell grid[N * N];
  float disp[2][N * N * 4];  // x, height, z shift and foam; two moments in time
  float slope[N * N * 4];    // dh/dx, dh/dz, dDx/dx, dDz/dz
  int now = 0;

  const Fft<N>& fft() const;

  void build(uint64_t seed) {
    static float h0[N * N * 2];
    Rng rng(seed);
    const float dk = 2 * kPi / size;
    for (int j = 0; j < N; ++j) for (int i = 0; i < N; ++i) {
      const float kx = dk * (i < N / 2 ? i : i - N);
      const float kz = dk * (j < N / 2 ? j : j - N);
      const float k = sqrtf_(kx * kx + kz * kz);
      const float r = sqrtf_(-2 * sw_logf(rng.unit()));
      const float a = 2 * kPi * rng.unit();
      float amp = 0;
      if (k >= kMin && k < kMax && k > 1e-6f) {
        // atan2 from the maths we have: angle of (kx, kz).
        const float ax = kx < 0 ? -kx : kx, az = kz < 0 ? -kz : kz;
        const float hi = ax > az ? ax : az, lo = ax > az ? az : ax;
        const float q = lo / hi, q2 = q * q;
        float t = ((((((-0.0040540580f * q2 + 0.0218612288f) * q2 - 0.0559098861f) * q2 + 0.0964200441f) * q2 - 0.1390853351f) * q2 + 0.1994653599f) * q2 - 0.3332985605f) * q2 + 0.9999993329f;
        t *= q;
        if (az > ax) t = kPi / 2 - t;
        if (kx < 0) t = kPi - t;
        if (kz < 0) t = -t;
        amp = 0.5f * sqrtf_(waveNumberSpectrum(k, t) * dk * dk);
      }
      h0[(j * N + i) * 2] = amp * r * sw_cosf(a);
      h0[(j * N + i) * 2 + 1] = amp * r * sw_sinf(a);
    }
    count = 0;
    for (int j = 0; j < N; ++j) for (int i = 0; i < N; ++i) {
      const float kx = dk * (i < N / 2 ? i : i - N);
      const float kz = dk * (j < N / 2 ? j : j - N);
      const float k = sqrtf_(kx * kx + kz * kz);
      if (!(k >= kMin && k < kMax && k > 1e-6f)) continue;
      const int at = j * N + i;
      const int mirror = ((N - j) % N) * N + (N - i) % N;
      const float ar = h0[at * 2], ai = h0[at * 2 + 1], br = h0[mirror * 2], bi = -h0[mirror * 2 + 1];
      if (ar * ar + ai * ai + br * br + bi * bi < 1e-16f) continue;
      const float l = sea.chop;
      Mode& m = modes[count++];
      m.index = at;
      m.ar = ar; m.ai = ai; m.br = br; m.bi = bi;
      m.w = sqrtf_(kG * k);
      // height + i Dx | Dz + i dDx/dz | dh/dx + i dh/dz | dDx/dx + i dDz/dz
      m.re = wasm_f32x4_make(1 - l * kx / k, 0, -kz, -l * kx * kx / k);
      m.im = wasm_f32x4_make(0, l * (kz / k - kx * kz / k), kx, -l * kz * kz / k);
    }
    for (int s = 0; s < 2; ++s) for (int i = 0; i < N * N * 4; ++i) disp[s][i] = 0;
  }

  // Move the surface to time t. The previous moment stays readable in disp[1 - now].
  void evolve(float t, float dt, float foamBias) {
    const float* old = disp[now];
    now = 1 - now;
    evolve(t, dt, foamBias, old, disp[now], slope);
  }

  // The same waves at any moment, written wherever it is asked for. `old` carries the foam from the moment before.
  void evolve(float t, float dt, float foamBias, const float* old, float* d, float* slopes) {
    const v128_t zero = wasm_f32x4_splat(0);
    for (int i = 0; i < N * N; ++i) { grid[i].re = zero; grid[i].im = zero; }
    const v128_t vt = wasm_f32x4_splat(t);
    for (int i = 0; i < count; i += 4) {
      const int n = count - i < 4 ? count - i : 4;
      float w[4] = {0, 0, 0, 0}, s[4], c[4];
      for (int q = 0; q < n; ++q) w[q] = modes[i + q].w;
      v128_t vs, vc;
      sincos4(wasm_f32x4_mul(wasm_v128_load(w), vt), vs, vc);
      wasm_v128_store(s, vs);
      wasm_v128_store(c, vc);
      for (int q = 0; q < n; ++q) {
        const Mode& m = modes[i + q];
        const v128_t hr = wasm_f32x4_splat((m.ar + m.br) * c[q] + (m.ai - m.bi) * s[q]);
        const v128_t hi = wasm_f32x4_splat((m.ai + m.bi) * c[q] + (m.br - m.ar) * s[q]);
        grid[m.index].re = wasm_f32x4_sub(wasm_f32x4_mul(hr, m.re), wasm_f32x4_mul(hi, m.im));
        grid[m.index].im = wasm_f32x4_add(wasm_f32x4_mul(hr, m.im), wasm_f32x4_mul(hi, m.re));
      }
    }
    fft().inverse(grid);
    const float fade = sw_expf(-dt * 0.42f);
    const float grow = clampf(dt * 9.0f, 0, 1);
    for (int i = 0; i < N * N; ++i) {
      float re[4], im[4];
      wasm_v128_store(re, grid[i].re);
      wasm_v128_store(im, grid[i].im);
      const float dxx = re[3], dzz = im[3], dxz = im[1];
      const float jac = (1 + dxx) * (1 + dzz) - dxz * dxz;  // below zero the surface folds over: a breaker
      const float before = old[i * 4 + 3] * fade;
      const float fresh = clampf((foamBias - jac) * 2.2f, 0, 1);
      d[i * 4] = im[0];
      d[i * 4 + 1] = re[0];
      d[i * 4 + 2] = re[1];
      d[i * 4 + 3] = fresh > before ? before + (fresh - before) * grow : before;
      if (!slopes) continue;
      slopes[i * 4] = re[2];
      slopes[i * 4 + 1] = im[2];
      slopes[i * 4 + 2] = dxx;
      slopes[i * 4 + 3] = dzz;
    }
  }
};

template <> const Fft<256>& Cascade<256>::fft() const { return fft256; }
template <> const Fft<128>& Cascade<128>::fft() const { return fft128; }

Cascade<256> longWaves;
Cascade<128> midWaves;
Cascade<128> shortWaves;

float tickTime = 0;   // time of longWaves.disp[now]
float tickStep = 0.05f;
constexpr float kLongFoam = 0.80f;

// The lookout: the long waves a few seconds from now. Every wave keeps its speed, so the sea to come is known.
float scout[2][256 * 256 * 4];
int scoutNow = 0;
constexpr float kScoutStep = 0.1f;

void lookAhead(float time) {
  const float* old = scout[scoutNow];
  scoutNow = 1 - scoutNow;
  longWaves.evolve(time, kScoutStep, kLongFoam, old, scout[scoutNow], nullptr);
}

void sampleBetween(const float* a, const float* b, float f, float step, float x, float z, float* out);

inline void readGrid(const float* g, float x, float z, float* out) {
  constexpr int N = 256;
  const float s = N / longWaves.size;
  const float fx = x * s, fz = z * s;
  const float gx = __builtin_floorf(fx), gz = __builtin_floorf(fz);
  const float tx = fx - gx, tz = fz - gz;
  const int i0 = static_cast<int>(gx) & (N - 1), j0 = static_cast<int>(gz) & (N - 1);
  const int i1 = (i0 + 1) & (N - 1), j1 = (j0 + 1) & (N - 1);
  const v128_t a = wasm_v128_load(g + (j0 * N + i0) * 4), b = wasm_v128_load(g + (j0 * N + i1) * 4);
  const v128_t c = wasm_v128_load(g + (j1 * N + i0) * 4), d = wasm_v128_load(g + (j1 * N + i1) * 4);
  const v128_t vx = wasm_f32x4_splat(tx), vz = wasm_f32x4_splat(tz);
  const v128_t top = wasm_f32x4_add(a, wasm_f32x4_mul(wasm_f32x4_sub(b, a), vx));
  const v128_t low = wasm_f32x4_add(c, wasm_f32x4_mul(wasm_f32x4_sub(d, c), vx));
  wasm_v128_store(out, wasm_f32x4_add(top, wasm_f32x4_mul(wasm_f32x4_sub(low, top), vz)));
}

}  // namespace

#define EXPORT extern "C"

EXPORT void ocean_set(float wind, float windDir, float fetch, float swellHeight, float swellPeriod, float swellDir, float chop, uint32_t seed, float start, float step) {
  fft256.init();
  fft128.init();
  sea = SeaState{wind, windDir, fetch, swellHeight, swellPeriod, swellDir, chop};
  longWaves.size = 960; longWaves.kMin = 0; longWaves.kMax = 0.62f;
  midWaves.size = 83; midWaves.kMin = 0.62f; midWaves.kMax = 4.2f;
  shortWaves.size = 11.7f; shortWaves.kMin = 4.2f; shortWaves.kMax = 30;
  longWaves.build(seed);
  midWaves.build(seed + 101u);
  shortWaves.build(seed + 202u);
  tickStep = step;
  tickTime = start;
  // A short run-up, so breakers have already left foam behind when the picture opens.
  for (int i = 14; i >= 0; --i) longWaves.evolve(start - step * i, step, kLongFoam);
}

/** The lookout's sea, starting `lead` seconds ahead, then 0.1 s on at every call. */
EXPORT void ocean_scout_start(float time) {
  for (int i = 0; i < 256 * 256 * 4; ++i) scout[scoutNow][i] = 0;
  for (int i = 7; i >= 0; --i) lookAhead(time - kScoutStep * i);
}
EXPORT void ocean_scout(float time) { lookAhead(time); }
/** Same seven numbers as ocean_sample, from the lookout's sea. */
EXPORT void ocean_scout_sample(float x, float z, float* out) {
  sampleBetween(scout[1 - scoutNow], scout[scoutNow], 1, kScoutStep, x, z, out);
}

/** The long waves one tick on. The boat reads between the last two ticks. */
EXPORT void ocean_tick(float time) {
  tickTime = time;
  longWaves.evolve(time, tickStep, kLongFoam);
}

/** The short waves, only for the picture. */
EXPORT void ocean_detail(float time, float dt, uint32_t fine) {
  midWaves.evolve(time, dt, clampf(0.70f + 0.008f * sea.wind, 0.70f, 0.91f));
  if (fine) shortWaves.evolve(time, dt, 0);
}

/** out: shift x, height, shift z, foam, then the water's own velocity x, y, z at the surface point above (x, z). */
extern "C" void ocean_sample(float x, float z, float time, float* out) {
  sampleBetween(longWaves.disp[1 - longWaves.now], longWaves.disp[longWaves.now], clampf(1 - (tickTime - time) / tickStep, 0, 1), tickStep, x, z, out);
}

namespace {
void sampleBetween(const float* a, const float* b, float f, float step, float x, float z, float* out) {
  float pa[4], pb[4];
  float sx = 0, sz = 0;
  // Which bit of water was pushed to (x, z)? Three rounds settle to a few centimetres.
  for (int i = 0; i < 4; ++i) {
    readGrid(a, x - sx, z - sz, pa);
    readGrid(b, x - sx, z - sz, pb);
    sx = pa[0] + (pb[0] - pa[0]) * f;
    sz = pa[2] + (pb[2] - pa[2]) * f;
  }
  out[0] = sx;
  out[1] = pa[1] + (pb[1] - pa[1]) * f;
  out[2] = sz;
  out[3] = pa[3] + (pb[3] - pa[3]) * f;
  out[4] = (pb[0] - pa[0]) / step;
  out[5] = (pb[1] - pa[1]) / step;
  out[6] = (pb[2] - pa[2]) / step;
}
}  // namespace

EXPORT const float* ocean_disp(uint32_t cascade) {
  return cascade == 0 ? longWaves.disp[longWaves.now] : cascade == 1 ? midWaves.disp[midWaves.now] : shortWaves.disp[shortWaves.now];
}
EXPORT const float* ocean_disp_before() { return longWaves.disp[1 - longWaves.now]; }
EXPORT const float* ocean_slope(uint32_t cascade) {
  return cascade == 0 ? longWaves.slope : cascade == 1 ? midWaves.slope : shortWaves.slope;
}
EXPORT float ocean_size(uint32_t cascade) { return cascade == 0 ? longWaves.size : cascade == 1 ? midWaves.size : shortWaves.size; }

/** Significant wave height of the asked weather, from the spectrum itself. */
EXPORT float ocean_significant() {
  float m0 = 0;
  for (float w = 0.2f; w < 12; w += 0.01f) m0 += (windSpectrum(w) + swellSpectrum(w)) * 0.01f;
  return 4 * sqrtf_(m0);
}
/** Energy density at an angular frequency, for the chart in the sea lab. */
EXPORT float ocean_energy(float w) { return windSpectrum(w) + swellSpectrum(w); }
