// Deep Probe, the sea floor and what lives above it (C++). Rust (src/) flies the probe and keeps the rules; both are
// linked into one WebAssembly module and call each other directly.
//
// The floor is a height field: a broad fractal plain, ridged rock on top, a winding canyon cut through it, and a bowl
// of rising walls at the edge of the dive site. Spires (tall rock columns) and vent chimneys stand on it. The water
// moves: a steady current that swells and slackens, plus slow eddies from a curl-noise field, plus the hot plume
// rising from each vent. Fish school, jellyfish drift with the current, and up to three large animals wander around
// their own patch and back away from a probe that comes in too fast.
//
// Everything here is plain data with constant initialisers, so the module has no C++ static constructors to run.
#include <stdint.h>

extern "C" {
// Provided by the Rust half, so both halves use one maths library and give the same numbers everywhere.
float ab_sinf(float x);
float ab_cosf(float x);
float ab_expf(float x);
float ab_atan2f(float y, float x);
}

namespace {

constexpr float kPi = 3.14159265358979f;
/** Half the width of the dive site, metres. */
constexpr float kSite = 110.0f;
constexpr int kMaxSpires = 28;
constexpr int kMaxVents = 8;
constexpr int kMaxFish = 160;
constexpr int kMaxJelly = 40;
constexpr int kMaxBig = 3;
constexpr int kGrid = 161;

inline float sqrtf_(float x) { return __builtin_sqrtf(x > 0.0f ? x : 0.0f); }
inline float floorf_(float x) { return __builtin_floorf(x); }
inline float absf(float x) { return x < 0.0f ? -x : x; }
inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
inline float smooth(float e0, float e1, float x) {
  const float t = clampf((x - e0) / (e1 - e0), 0.0f, 1.0f);
  return t * t * (3.0f - 2.0f * t);
}

struct Rng {  // PCG32
  uint64_t state;
  uint32_t next() {
    const uint64_t old = state;
    state = old * 6364136223846793005ull + 1442695040888963407ull;
    const uint32_t x = static_cast<uint32_t>(((old >> 18u) ^ old) >> 27u);
    const uint32_t r = static_cast<uint32_t>(old >> 59u);
    return (x >> r) | (x << ((32u - r) & 31u));
  }
  float unit() { return (static_cast<float>(next() >> 8) + 0.5f) / 16777216.0f; }
  float range(float a, float b) { return a + (b - a) * unit(); }
  void seed(uint32_t s) { state = s * 6364136223846793005ull + 1442695040888963407ull; next(); }
};

// Gradient noise on a hashed lattice. The hash is salted per site so every seed gives another floor.
uint32_t g_salt = 0;
inline uint32_t hash3(int x, int y, int z) {
  uint32_t h = static_cast<uint32_t>(x) * 0x8da6b343u ^ static_cast<uint32_t>(y) * 0xd8163841u ^ static_cast<uint32_t>(z) * 0xcb1ab31fu ^ g_salt;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
  return h;
}
// Sixteen gradient directions around the circle; picking from a table keeps the floor cheap to sample.
constexpr float kGx[16] = {1.0f, 0.9239f, 0.7071f, 0.3827f, 0.0f, -0.3827f, -0.7071f, -0.9239f, -1.0f, -0.9239f, -0.7071f, -0.3827f, 0.0f, 0.3827f, 0.7071f, 0.9239f};
inline float grad2(uint32_t h, float x, float y) { return kGx[h & 15u] * x + kGx[(h + 4u) & 15u] * y; }
inline float fade(float t) { return t * t * t * (t * (t * 6.0f - 15.0f) + 10.0f); }
float noise2(float x, float y) {
  const float fx = floorf_(x), fy = floorf_(y);
  const int ix = static_cast<int>(fx), iy = static_cast<int>(fy);
  const float dx = x - fx, dy = y - fy, u = fade(dx), v = fade(dy);
  const float a = grad2(hash3(ix, iy, 0), dx, dy), b = grad2(hash3(ix + 1, iy, 0), dx - 1.0f, dy);
  const float c = grad2(hash3(ix, iy + 1, 0), dx, dy - 1.0f), d = grad2(hash3(ix + 1, iy + 1, 0), dx - 1.0f, dy - 1.0f);
  return mixf(mixf(a, b, u), mixf(c, d, u), v) * 1.41f;
}
// Smooth value noise in 3D for the eddies; cheaper than gradients and good enough for water.
inline float lattice(int x, int y, int z) { return static_cast<float>(hash3(x, y, z) & 0xffffu) / 32767.5f - 1.0f; }
float noise3(float x, float y, float z) {
  const float fx = floorf_(x), fy = floorf_(y), fz = floorf_(z);
  const int ix = static_cast<int>(fx), iy = static_cast<int>(fy), iz = static_cast<int>(fz);
  const float u = fade(x - fx), v = fade(y - fy), w = fade(z - fz);
  const float x00 = mixf(lattice(ix, iy, iz), lattice(ix + 1, iy, iz), u), x10 = mixf(lattice(ix, iy + 1, iz), lattice(ix + 1, iy + 1, iz), u);
  const float x01 = mixf(lattice(ix, iy, iz + 1), lattice(ix + 1, iy, iz + 1), u), x11 = mixf(lattice(ix, iy + 1, iz + 1), lattice(ix + 1, iy + 1, iz + 1), u);
  return mixf(mixf(x00, x10, v), mixf(x01, x11, v), w);
}

struct Spire { float x, z, r, top; };
struct Vent { float x, z, r, top, power; };
struct Fish { float x, y, z, vx, vy, vz, phase; };
struct Jelly { float x, y, z, size, pulse; };
struct Big { float x, y, z, yaw, speed, phase, hx, hy, hz, roam, shy, kind; };

struct Site {
  float base;       // floor depth at the centre, metres (positive)
  float relief;     // height of the rolling floor, metres
  float canyon;     // depth of the canyon cut, metres
  float rough;      // 0..1, how much ridged rock sits on top
  float bend, phase, width;
  float cur_dir, current, swirl, gust;
  int spires, vents;
  Spire spire[kMaxSpires];
  Vent vent[kMaxVents];
};

Site g_site = {};
Rng g_rng = {};
int g_fish = 0, g_jelly = 0, g_big = 0;
Fish g_fish_v[kMaxFish] = {};
Jelly g_jelly_v[kMaxJelly] = {};
Big g_big_v[kMaxBig] = {};
float g_grid[kGrid * kGrid * 4] = {};  // height, normal x y z
float g_fish_out[kMaxFish * 6] = {};    // x y z yaw pitch phase
float g_jelly_out[kMaxJelly * 5] = {};  // x y z size pulse
float g_big_out[kMaxBig * 6] = {};      // x y z yaw kind phase
float g_out[4] = {};

/** The canyon's centre line: z as a function of x, winding. */
inline float canyon_z(float x) { return g_site.bend * ab_sinf(x / 37.0f + g_site.phase) + g_site.bend * 0.35f * ab_sinf(x / 13.0f + g_site.phase * 2.3f); }

/** Height of the floor without spires and chimneys (y up, the surface at 0). */
float floor_y(float x, float z) {
  const Site& s = g_site;
  float h = 0.0f, amp = 1.0f, f = 1.0f / 55.0f, gain = 0.45f + 0.12f * s.rough;
  for (int o = 0; o < 5; ++o) { h += amp * noise2(x * f + 3.1f * o, z * f - 1.7f * o); amp *= gain; f *= 2.03f; }
  float ridge = 0.0f; amp = 1.0f; f = 1.0f / 24.0f;
  for (int o = 0; o < 3; ++o) { const float n = 1.0f - absf(noise2(x * f + 11.0f, z * f + 7.0f * o)); ridge += amp * n * n; amp *= 0.5f; f *= 2.1f; }
  float y = -s.base + s.relief * h + s.rough * 6.0f * (ridge - 0.6f);
  if (s.canyon > 0.0f) {
    const float d = absf(z - canyon_z(x)) / s.width;
    y -= s.canyon * ab_expf(-d * d * 1.6f);
    y += s.canyon * 0.35f * smooth(0.9f, 2.0f, d) * (0.7f + 0.3f * noise2(x / 18.0f, z / 18.0f));
  }
  // The edge of the site rises into walls, so the probe always has a floor to come back to.
  const float e = (absf(x) > absf(z) ? absf(x) : absf(z)) / kSite;
  if (e > 0.78f) { const float k = (e - 0.78f) / 0.22f; y += k * k * 70.0f; }
  return y;
}

/** Distance to the nearest spire or chimney surface (negative inside), and its outward direction. */
float things(float x, float y, float z, float* n) {
  float best = 1e9f;
  for (int i = 0; i < g_site.spires; ++i) {
    const Spire& p = g_site.spire[i];
    const float dx = x - p.x, dz = z - p.z, d = sqrtf_(dx * dx + dz * dz) + 1e-4f;
    // A column that narrows toward its top.
    const float k = clampf((p.top - y) / 30.0f, 0.0f, 1.0f), r = p.r * (0.55f + 0.45f * k);
    float dist = d - r, nx = dx / d, ny = 0.0f, nz = dz / d;
    if (y > p.top) { const float up = y - p.top; dist = d < r ? up : sqrtf_(up * up + (d - r) * (d - r)); ny = 1.0f; if (d >= r) { nx *= (d - r) / dist; nz *= (d - r) / dist; ny = up / dist; } else { nx = nz = 0.0f; } }
    if (dist < best) { best = dist; n[0] = nx; n[1] = ny; n[2] = nz; }
  }
  for (int i = 0; i < g_site.vents; ++i) {
    const Vent& v = g_site.vent[i];
    const float dx = x - v.x, dz = z - v.z, d = sqrtf_(dx * dx + dz * dz) + 1e-4f;
    const float base = floor_y(v.x, v.z), k = clampf((v.top - y) / (v.top - base + 0.01f), 0.0f, 1.0f), r = v.r * (0.35f + 0.65f * k);
    float dist = d - r, nx = dx / d, ny = 0.0f, nz = dz / d;
    if (y > v.top) { const float up = y - v.top; dist = d < r ? up : sqrtf_(up * up + (d - r) * (d - r)); ny = 1.0f; if (d >= r) { nx *= (d - r) / dist; nz *= (d - r) / dist; ny = up / dist; } else { nx = nz = 0.0f; } }
    if (dist < best) { best = dist; n[0] = nx; n[1] = ny; n[2] = nz; }
  }
  return best;
}

void floor_normal(float x, float z, float* n) {
  const float e = 0.6f, hx = floor_y(x + e, z) - floor_y(x - e, z), hz = floor_y(x, z + e) - floor_y(x, z - e);
  const float l = sqrtf_(hx * hx + 4.0f * e * e + hz * hz);
  n[0] = -hx / l; n[1] = 2.0f * e / l; n[2] = -hz / l;
}

/** Clearance from any rock: distance to the floor or the nearest spire or chimney, with the way out. */
float clearance(float x, float y, float z, float* n) {
  float fn[3];
  floor_normal(x, z, fn);
  const float df = (y - floor_y(x, z)) * fn[1];
  float tn[3] = {0, 1, 0};
  const float dt = things(x, y, z, tn);
  if (dt < df) { n[0] = tn[0]; n[1] = tn[1]; n[2] = tn[2]; return dt; }
  n[0] = fn[0]; n[1] = fn[1]; n[2] = fn[2];
  return df;
}

/** The water's velocity at a point, m/s. */
void current_at(float x, float y, float z, float t, float* v) {
  const Site& s = g_site;
  const float pulse = 0.65f + 0.35f * ab_sinf(t * 0.11f + 1.3f) + s.gust * 0.45f * clampf(ab_sinf(t * 0.37f) * ab_sinf(t * 0.23f + 2.0f) * 2.0f, 0.0f, 1.0f);
  v[0] = ab_sinf(s.cur_dir) * s.current * pulse;
  v[2] = ab_cosf(s.cur_dir) * s.current * pulse;
  v[1] = 0.0f;
  if (s.swirl > 0.0f) {
    // Curl of a slowly moving potential: water that turns without piling up.
    const float k = 1.0f / 26.0f, e = 0.5f, tt = t * 0.03f;
    const float pzp = noise3(x * k, y * k * 0.5f, (z + e) * k + tt), pzm = noise3(x * k, y * k * 0.5f, (z - e) * k + tt);
    const float pxp = noise3((x + e) * k, y * k * 0.5f, z * k + tt), pxm = noise3((x - e) * k, y * k * 0.5f, z * k + tt);
    const float scale = s.swirl * 18.0f / (2.0f * e);
    v[0] += (pzp - pzm) * scale * k * 6.0f;
    v[2] -= (pxp - pxm) * scale * k * 6.0f;
  }
  // The water close above the floor is slowed by it.
  const float above = y - floor_y(x, z);
  const float drag = clampf(above / 6.0f, 0.25f, 1.0f);
  v[0] *= drag; v[2] *= drag;
  for (int i = 0; i < s.vents; ++i) {
    const Vent& p = s.vent[i];
    const float dx = x - p.x, dz = z - p.z, r2 = dx * dx + dz * dz, h = y - p.top;
    if (h > -1.0f && h < 26.0f && r2 < 16.0f) v[1] += p.power * 1.1f * (1.0f - r2 / 16.0f) * (1.0f - h / 26.0f);
  }
}

bool spot_free(float x, float z, float gap) {
  if (x * x + z * z < 18.0f * 18.0f) return false;  // keep the lift's patch open
  for (int i = 0; i < g_site.spires; ++i) { const float dx = x - g_site.spire[i].x, dz = z - g_site.spire[i].z; if (dx * dx + dz * dz < gap * gap) return false; }
  for (int i = 0; i < g_site.vents; ++i) { const float dx = x - g_site.vent[i].x, dz = z - g_site.vent[i].z; if (dx * dx + dz * dz < gap * gap) return false; }
  return true;
}

}  // namespace

extern "C" {

/** A new dive site. Depths in metres; current in m/s toward cur_dir (radians, 0 = +z, growing toward +x). */
void abyss_set(uint32_t seed, float base, float relief, float canyon, float rough, int spires, int vents, float cur_dir, float current, float swirl, float gust) {
  g_salt = seed * 0x9e3779b9u + 0x7f4a7c15u;
  g_rng.seed(seed ^ 0xa5a5a5a5u);
  Site& s = g_site;
  s = Site{};
  s.base = base; s.relief = relief; s.canyon = canyon; s.rough = clampf(rough, 0.0f, 1.0f);
  s.bend = g_rng.range(10.0f, 26.0f); s.phase = g_rng.range(0.0f, 2.0f * kPi); s.width = g_rng.range(9.0f, 15.0f);
  s.cur_dir = cur_dir; s.current = current; s.swirl = swirl; s.gust = gust;
  s.spires = 0; s.vents = 0;
  const int nv = vents < kMaxVents ? vents : kMaxVents, ns = spires < kMaxSpires ? spires : kMaxSpires;
  for (int tries = 0; s.vents < nv && tries < 400; ++tries) {
    const float x = g_rng.range(-kSite * 0.62f, kSite * 0.62f), z = g_rng.range(-kSite * 0.62f, kSite * 0.62f);
    if (!spot_free(x, z, 16.0f)) continue;
    Vent& v = s.vent[s.vents++];
    v.x = x; v.z = z; v.r = g_rng.range(1.6f, 2.6f); v.top = floor_y(x, z) + g_rng.range(5.0f, 11.0f); v.power = g_rng.range(0.8f, 1.2f);
  }
  for (int tries = 0; s.spires < ns && tries < 600; ++tries) {
    const float x = g_rng.range(-kSite * 0.7f, kSite * 0.7f), z = g_rng.range(-kSite * 0.7f, kSite * 0.7f);
    if (!spot_free(x, z, 9.0f)) continue;
    Spire& p = s.spire[s.spires++];
    p.x = x; p.z = z; p.r = g_rng.range(1.8f, 4.2f); p.top = floor_y(x, z) + g_rng.range(9.0f, 26.0f);
  }
}

float abyss_floor(float x, float z) { return floor_y(x, z); }
/** The floor with chimneys and spires: the highest rock directly below or at a point. */
float abyss_ground(float x, float z) {
  float y = floor_y(x, z);
  for (int i = 0; i < g_site.spires; ++i) { const Spire& p = g_site.spire[i]; const float dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < p.r * p.r) y = y > p.top ? y : p.top; }
  for (int i = 0; i < g_site.vents; ++i) { const Vent& v = g_site.vent[i]; const float dx = x - v.x, dz = z - v.z; if (dx * dx + dz * dz < v.r * v.r) y = y > v.top ? y : v.top; }
  return y;
}
/** Clearance and the way out, written to abyss_out(): distance, nx, ny, nz. */
float abyss_clear(float x, float y, float z) { g_out[0] = clearance(x, y, z, g_out + 1); return g_out[0]; }
/** Water velocity, written to abyss_out(): vx, vy, vz. */
void abyss_current(float x, float y, float z, float t) { current_at(x, y, z, t, g_out); }
const float* abyss_out() { return g_out; }
float abyss_site() { return kSite; }

int abyss_spires() { return g_site.spires; }
int abyss_vents() { return g_site.vents; }
/** x z r top, per spire. */
const float* abyss_spire_ptr() { return &g_site.spire[0].x; }
/** x z r top power, per vent. */
const float* abyss_vent_ptr() { return &g_site.vent[0].x; }
/** Where the canyon runs (z at x), so the planner can lay a survey line along it. */
float abyss_canyon_z(float x) { return canyon_z(x); }
float abyss_canyon() { return g_site.canyon; }

/** The floor sampled for the picture: height and normal on a kGrid x kGrid lattice across the site. */
const float* abyss_grid() {
  const float step = 2.0f * kSite / static_cast<float>(kGrid - 1);
  for (int j = 0; j < kGrid; ++j) for (int i = 0; i < kGrid; ++i) {
    const float x = -kSite + i * step, z = -kSite + j * step;
    float* o = g_grid + (j * kGrid + i) * 4;
    o[0] = floor_y(x, z);
    floor_normal(x, z, o + 1);
  }
  return g_grid;
}
int abyss_grid_size() { return kGrid; }

/** Fill the water with animals. kind picks the large animals: one per photo target, wandering around (hx, hz). */
void life_reset(int fish, int jelly, uint32_t seed) {
  Rng r = {};
  r.seed(seed ^ 0x51ed27u);
  g_fish = fish < kMaxFish ? fish : kMaxFish;
  g_jelly = jelly < kMaxJelly ? jelly : kMaxJelly;
  g_big = 0;
  // Fish start in a few schools.
  for (int i = 0; i < g_fish; ++i) {
    const int school = i % 4;
    const float cx = ab_sinf(school * 1.7f + 0.4f) * 45.0f, cz = ab_cosf(school * 2.3f) * 45.0f;
    Fish& f = g_fish_v[i];
    f.x = cx + r.range(-6.0f, 6.0f); f.z = cz + r.range(-6.0f, 6.0f); f.y = floor_y(f.x, f.z) + r.range(6.0f, 16.0f);
    f.vx = r.range(-1.0f, 1.0f); f.vy = 0.0f; f.vz = r.range(-1.0f, 1.0f); f.phase = r.range(0.0f, 6.3f);
  }
  for (int i = 0; i < g_jelly; ++i) {
    Jelly& j = g_jelly_v[i];
    j.x = r.range(-kSite * 0.7f, kSite * 0.7f); j.z = r.range(-kSite * 0.7f, kSite * 0.7f);
    if (j.x * j.x + j.z * j.z < 20.0f * 20.0f) j.x += 30.0f;
    j.y = floor_y(j.x, j.z) + r.range(4.0f, 18.0f); j.size = r.range(0.6f, 1.3f); j.pulse = r.range(0.0f, 6.3f);
  }
}
/** A large animal to photograph: lives around (x, y, z), wanders within roam metres, backs off from a probe nearer than shy metres. */
void life_big(float x, float y, float z, float roam, float speed, float shy, float kind) {
  if (g_big >= kMaxBig) return;
  Big& b = g_big_v[g_big++];
  b.x = x; b.y = y; b.z = z; b.hx = x; b.hy = y; b.hz = z; b.roam = roam; b.speed = speed; b.shy = shy; b.kind = kind;
  b.yaw = g_rng.range(0.0f, 2.0f * kPi); b.phase = g_rng.range(0.0f, 6.3f);
}

/** Move every animal on by dt; (px, py, pz) is the probe, (pvx, pvy, pvz) its velocity. */
void life_step(float dt, float t, float px, float py, float pz, float pvx, float pvy, float pvz) {
  const float probe_speed = sqrtf_(pvx * pvx + pvy * pvy + pvz * pvz);
  float c[3];
  // Fish: a cheap school. Each fish steers toward the average of a few neighbours, away from the probe and the floor.
  for (int i = 0; i < g_fish; ++i) {
    Fish& f = g_fish_v[i];
    float ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, vx = 0, vz = 0;
    int n = 0;
    for (int k = 1; k <= 6; ++k) {
      const Fish& o = g_fish_v[(i + k * 7) % g_fish];
      const float dx = o.x - f.x, dy = o.y - f.y, dz = o.z - f.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 400.0f) { cx += o.x; cy += o.y; cz += o.z; vx += o.vx; vz += o.vz; ++n; if (d2 < 1.2f) { ax -= dx * 2.0f; ay -= dy * 2.0f; az -= dz * 2.0f; } }
    }
    if (n) { ax += (cx / n - f.x) * 0.25f + (vx / n - f.vx) * 0.6f; ay += (cy / n - f.y) * 0.2f; az += (cz / n - f.z) * 0.25f + (vz / n - f.vz) * 0.6f; }
    const float dx = f.x - px, dy = f.y - py, dz = f.z - pz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 100.0f) { const float k = (100.0f - d2) * 0.06f / (sqrtf_(d2) + 0.3f); ax += dx * k; ay += dy * k; az += dz * k; }
    const float above = f.y - floor_y(f.x, f.z);
    if (above < 3.0f) ay += (3.0f - above) * 1.5f;
    if (above > 22.0f) ay -= 0.6f;
    const float r = sqrtf_(f.x * f.x + f.z * f.z);
    if (r > kSite * 0.7f) { ax -= f.x / r * 0.8f; az -= f.z / r * 0.8f; }
    ax += noise3(f.x * 0.05f, t * 0.2f, f.z * 0.05f) * 0.8f;
    az += noise3(f.z * 0.05f + 9.0f, t * 0.2f, f.x * 0.05f) * 0.8f;
    f.vx += ax * dt; f.vy += ay * dt; f.vz += az * dt;
    const float sp = sqrtf_(f.vx * f.vx + f.vy * f.vy + f.vz * f.vz) + 1e-4f, want = clampf(sp, 1.0f, 3.2f);
    f.vx *= want / sp; f.vy *= want / sp * 0.7f; f.vz *= want / sp;
    current_at(f.x, f.y, f.z, t, c);
    f.x += (f.vx + c[0] * 0.5f) * dt; f.y += f.vy * dt; f.z += (f.vz + c[2] * 0.5f) * dt;
    f.phase += dt * (5.0f + sp * 3.0f);
    float* o = g_fish_out + i * 6;
    o[0] = f.x; o[1] = f.y; o[2] = f.z; o[3] = ab_atan2f(f.vx, f.vz); o[4] = clampf(f.vy / sp, -0.6f, 0.6f); o[5] = f.phase;
  }
  // Jellyfish: drift with the water, pulse upward now and then, sink slowly between pulses.
  for (int i = 0; i < g_jelly; ++i) {
    Jelly& j = g_jelly_v[i];
    current_at(j.x, j.y, j.z, t, c);
    j.pulse += dt * (1.4f + 0.3f * j.size);
    const float beat = ab_sinf(j.pulse);
    j.x += c[0] * 0.9f * dt; j.z += c[2] * 0.9f * dt; j.y += (c[1] * 0.6f + (beat > 0.6f ? 0.35f : -0.08f)) * dt;
    const float floor = floor_y(j.x, j.z);
    if (j.y < floor + 2.5f) j.y = floor + 2.5f;
    if (j.y > floor + 24.0f) j.y -= 0.2f * dt;
    // Drifting off the site, a jellyfish is replaced on the far side, up-current.
    if (absf(j.x) > kSite * 0.8f || absf(j.z) > kSite * 0.8f) { j.x = -j.x * 0.9f; j.z = -j.z * 0.9f; j.y = floor_y(j.x, j.z) + 10.0f; }
    float* o = g_jelly_out + i * 5;
    o[0] = j.x; o[1] = j.y; o[2] = j.z; o[3] = j.size; o[4] = j.pulse;
  }
  // Large animals: wander around home; a probe that is near and fast scares them off.
  for (int i = 0; i < g_big; ++i) {
    Big& b = g_big_v[i];
    b.phase += dt;
    const float wx = b.hx + b.roam * ab_sinf(b.phase * 0.09f * b.speed + i * 2.0f), wz = b.hz + b.roam * ab_cosf(b.phase * 0.07f * b.speed + i);
    float tx = wx - b.x, tz = wz - b.z, ty = b.hy + 2.0f * ab_sinf(b.phase * 0.2f) - b.y;
    const float dx = b.x - px, dy = b.y - py, dz = b.z - pz, d = sqrtf_(dx * dx + dy * dy + dz * dz) + 1e-3f;
    float speed = b.speed;
    // Closer than shy, or rushing in: back away.
    const float fright = d < b.shy ? 1.0f : (d < b.shy * 2.2f && probe_speed > 1.6f ? 0.6f : 0.0f);
    if (fright > 0.0f) { tx = dx / d * 10.0f; tz = dz / d * 10.0f; ty = dy / d * 4.0f; speed *= 1.0f + 1.4f * fright; }
    const float want = ab_atan2f(tx, tz);
    float turn = want - b.yaw;
    while (turn > kPi) turn -= 2.0f * kPi;
    while (turn < -kPi) turn += 2.0f * kPi;
    b.yaw += clampf(turn, -1.2f * dt, 1.2f * dt);
    b.x += ab_sinf(b.yaw) * speed * dt; b.z += ab_cosf(b.yaw) * speed * dt; b.y += clampf(ty, -1.0f, 1.0f) * 0.5f * dt;
    const float floor = floor_y(b.x, b.z);
    if (b.y < floor + 2.0f) b.y = floor + 2.0f;
    float* o = g_big_out + i * 6;
    o[0] = b.x; o[1] = b.y; o[2] = b.z; o[3] = b.yaw; o[4] = b.kind; o[5] = b.phase;
  }
}
int life_fish() { return g_fish; }
int life_jelly() { return g_jelly; }
int life_bigs() { return g_big; }
const float* life_fish_ptr() { return g_fish_out; }
const float* life_jelly_ptr() { return g_jelly_out; }
const float* life_big_ptr() { return g_big_out; }

}  // extern "C"
