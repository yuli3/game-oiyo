// Ground made from measured heights, refined on a cube-sphere quadtree. Below the resolution of the measurements,
// craters and roughness are filled in from a fixed hash, so the same place always looks and feels the same: the
// Rust lander stands on exactly this function.
#include "core.h"

namespace {

struct Grid {
  const int16_t *h = nullptr;
  int w = 0, rows = 0;
  double scale = 1;
};
struct Patch {
  int body = -1;
  const int16_t *h = nullptr;
  int size = 0;
  // Pixel of the full map at the patch corner, and the size of the full map.
  double x0 = 0, y0 = 0, full_w = 1, full_h = 1, scale = 1, metres = 100;
};
Grid grids[N_BODIES];
constexpr int MAX_PATCH = 8;
Patch patches[MAX_PATCH];
int patch_count = 0;
V site_dir{0, 0, 0};
int site_body = -1;
double site_soft = 0;

inline double cubic(double a, double b, double c, double d, double t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

double sample_grid(const Grid &g, double u, double v) {
  double x = u * g.w - 0.5, y = v * g.rows - 0.5;
  double fx = m_floor(x), fy = m_floor(y);
  int ix = (int)fx, iy = (int)fy;
  double tx = x - fx, ty = y - fy;
  double row[4];
  for (int j = 0; j < 4; j++) {
    int yy = iy - 1 + j;
    int shift = 0;
    // Over a pole: same row, half a turn away.
    if (yy < 0) {
      yy = -1 - yy;
      shift = g.w / 2;
    } else if (yy >= g.rows) {
      yy = 2 * g.rows - 1 - yy;
      shift = g.w / 2;
    }
    const int16_t *p = g.h + (size_t)yy * g.w;
    double q[4];
    for (int i = 0; i < 4; i++) {
      int xx = (ix - 1 + i + shift) % g.w;
      if (xx < 0) xx += g.w;
      q[i] = p[xx];
    }
    row[j] = cubic(q[0], q[1], q[2], q[3], tx);
  }
  return cubic(row[0], row[1], row[2], row[3], ty) * g.scale;
}

double sample_patch(const Patch &p, double x, double y) {
  double fx = m_floor(x), fy = m_floor(y);
  int ix = (int)fx, iy = (int)fy;
  double tx = x - fx, ty = y - fy, row[4];
  for (int j = 0; j < 4; j++) {
    int yy = iy - 1 + j;
    yy = yy < 0 ? 0 : yy >= p.size ? p.size - 1 : yy;
    double q[4];
    for (int i = 0; i < 4; i++) {
      int xx = ix - 1 + i;
      xx = xx < 0 ? 0 : xx >= p.size ? p.size - 1 : xx;
      q[i] = p.h[yy * p.size + xx];
    }
    row[j] = cubic(q[0], q[1], q[2], q[3], tx);
  }
  return cubic(row[0], row[1], row[2], row[3], ty) * p.scale;
}

inline uint32_t mix(uint32_t h) {
  h ^= h >> 16;
  h *= 0x7feb352dU;
  h ^= h >> 15;
  h *= 0x846ca68bU;
  h ^= h >> 16;
  return h;
}
inline uint32_t hash3(int x, int y, int z, uint32_t s) {
  return mix((uint32_t)x * 0x8da6b343U ^ (uint32_t)y * 0xd8163841U ^ (uint32_t)z * 0xcb1ab31fU ^ s * 0x9e3779b9U);
}
inline double frac8(uint32_t h, int shift) { return ((h >> shift) & 255) * (1.0 / 255.0); }

// Value noise with smooth slopes, -1..1.
double noise3(double x, double y, double z, uint32_t seed) {
  double fx = m_floor(x), fy = m_floor(y), fz = m_floor(z);
  int ix = (int)fx, iy = (int)fy, iz = (int)fz;
  double tx = x - fx, ty = y - fy, tz = z - fz;
  double sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
  double sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
  double sz = tz * tz * tz * (tz * (tz * 6 - 15) + 10);
  auto g = [&](int i, int j, int k) {
    uint32_t h = hash3(ix + i, iy + j, iz + k, seed);
    double a = tx - i, b = ty - j, c = tz - k;
    // Gradient from the hash.
    return (frac8(h, 0) * 2 - 1) * a + (frac8(h, 8) * 2 - 1) * b + (frac8(h, 16) * 2 - 1) * c;
  };
  double x00 = mixd(g(0, 0, 0), g(1, 0, 0), sx), x10 = mixd(g(0, 1, 0), g(1, 1, 0), sx);
  double x01 = mixd(g(0, 0, 1), g(1, 0, 1), sx), x11 = mixd(g(0, 1, 1), g(1, 1, 1), sx);
  return mixd(mixd(x00, x10, sy), mixd(x01, x11, sy), sz) * 1.6;
}

// Craters of one size class: at most one in each cell of side `cell` metres.
double craters(V p, double cell, double chance, uint32_t seed) {
  double inv = 1 / cell;
  double x = p.x * inv - 0.5, y = p.y * inv - 0.5, z = p.z * inv - 0.5;
  int ix = (int)m_floor(x), iy = (int)m_floor(y), iz = (int)m_floor(z);
  double h = 0;
  for (int k = 0; k < 2; k++)
    for (int j = 0; j < 2; j++)
      for (int i = 0; i < 2; i++) {
        uint32_t q = hash3(ix + i, iy + j, iz + k, seed);
        if ((q & 1023) > chance * 1023) continue;
        uint32_t r = mix(q + 0x51ed27U);
        double dx = x - (ix + i) - (frac8(r, 0) - 0.5) * 0.5;
        double dy = y - (iy + j) - (frac8(r, 8) - 0.5) * 0.5;
        double dz = z - (iz + k) - (frac8(r, 16) - 0.5) * 0.5;
        double size = 0.10 + 0.15 * frac8(r, 24);
        double d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 4 * size * size) continue;
        double d = m_sqrt(d2) / size;
        double age = frac8(q, 12);
        double depth = size * cell * (0.06 + 0.30 * age * age);
        if (d < 1)
          h += depth * (1.22 * d * d - 1);
        else {
          double w = 2 - d;
          h += depth * 0.22 * w * w * w;
        }
      }
  return h;
}

} // namespace

double ground_height(int body, V d, double spacing) {
  const Grid &g = grids[body];
  if (!g.h) return 0;
  double radius = body_radius(body) * 1000;
  double u = m_atan2(d.y, d.x) / (2 * PI) + 0.5, v = 0.5 - m_asin(clampd(d.z, -1, 1)) / PI;
  double h = sample_grid(g, u, v);
  double known = 2 * PI * radius / g.w;
  for (int i = 0; i < patch_count; i++) {
    const Patch &p = patches[i];
    if (p.body != body) continue;
    double x = u * p.full_w - 0.5 - p.x0, y = v * p.full_h - 0.5 - p.y0;
    if (x < 0 || y < 0 || x > p.size - 1 || y > p.size - 1) continue;
    double edge = tmin(tmin(x, y), tmin(p.size - 1 - x, p.size - 1 - y)) / p.size;
    double w = smooth(0.0, 0.12, edge);
    h = mixd(h, sample_patch(p, x, y), w);
    known = mixd(known, p.metres, w);
    break;
  }
  V p = d * radius;
  double calm = 1;
  if (site_body == body && site_soft > 0) {
    V q = p - site_dir * radius;
    calm = mixd(0.10, 1, smooth(site_soft * 0.35, site_soft * 2.2, len(q)));
  }
  if (spacing > known) return h;
  double add = 0;
  bool mars = body == MARS;
  uint32_t seed = body * 97 + 1;
  // Size classes on a fixed ladder, faded in as they drop below what was measured.
  for (double cell = 16384; cell > spacing * 5; cell *= 0.5, seed += 13) {
    double k = smooth(1.6, 0.5, cell / known / 2.2);
    if (k <= 0) continue;
    add += k * craters(p, cell, mars ? 0.16 : 0.62, seed) * (mars ? 0.55 : 0.85);
  }
  seed = body * 131 + 7;
  for (double wave = 24576; wave > spacing * 3; wave *= 0.5, seed += 5) {
    double k = smooth(1.6, 0.5, wave / known / 2.0);
    if (k <= 0) continue;
    double amp = wave * (mars ? 0.020 : 0.012);
    double n = noise3(p.x / wave, p.y / wave, p.z / wave, seed);
    add += k * amp * n;
  }
  if (mars) {
    // Wind ripples, only up close.
    double k = smooth(3.0, 0.8, spacing) * smooth(-0.1, 0.35, noise3(p.x / 400, p.y / 400, p.z / 400, 99));
    if (k > 0) {
      double warp = noise3(p.x / 60, p.y / 60, p.z / 60, 41) * 9;
      double s = m_sin((p.x * 0.35 + p.y * 0.2 + p.z * 0.9 + warp) * 2 * PI / 14);
      add += k * 0.32 * (1 - m_abs(s));
    }
  }
  return h + add * calm;
}

extern "C" double terrain_height(int body, double x, double y, double z) { return ground_height(body, {x, y, z}, 0.6); }

extern "C" void set_heights(int body, const int16_t *p, int w, int rows, double scale) {
  grids[body] = {p, w, rows, scale};
}
extern "C" void add_patch(int body, const int16_t *p, int size, double x0, double y0, double fw, double fh, double scale) {
  if (patch_count == MAX_PATCH) return;
  Patch &q = patches[patch_count++];
  q.body = body;
  q.h = p;
  q.size = size;
  q.x0 = x0;
  q.y0 = y0;
  q.full_w = fw;
  q.full_h = fh;
  q.scale = scale;
  q.metres = 2 * PI * body_radius(body) * 1000 / fw;
}

bool terrain_ready_for(int body) { return grids[body].h != nullptr; }

// ---- Chunks ------------------------------------------------------------------------------------------------------

namespace {

constexpr int CELLS = 32, SIDE = CELLS + 1;
constexpr int VERTS = SIDE * SIDE + 4 * SIDE;
constexpr int SLOTS = 900;
constexpr int STRIDE = 8;

struct Key {
  int face = -1, level = 0, x = 0, y = 0;
  bool operator==(const Key &o) const { return face == o.face && level == o.level && x == o.x && y == o.y; }
};
struct Slot {
  Key key;
  int buf = 0, vao = 0;
  V center{0, 0, 0}; // km, body-fixed
  double spread = 0; // km
  uint32_t used = 0;
};
Slot slots[SLOTS];
constexpr int TABLE = 2048;
int16_t table[TABLE];
int owner = -1;
uint32_t frame = 1;
int index_buf = 0, index_count = 0;
int draw_list[SLOTS];
int draw_count = 0;
struct Want {
  Key key;
  double rank;
};
Want wants[256];
int want_count = 0;
float verts[VERTS * STRIDE];

uint32_t key_hash(const Key &k) { return hash3(k.x, k.y, k.level * 8 + k.face, 7) & (TABLE - 1); }
int find(const Key &k) {
  uint32_t h = key_hash(k);
  while (table[h] >= 0) {
    if (slots[table[h]].key == k) return table[h];
    h = (h + 1) & (TABLE - 1);
  }
  return -1;
}
void rebuild_table() {
  for (auto &t : table) t = -1;
  for (int i = 0; i < SLOTS; i++)
    if (slots[i].key.face >= 0) {
      uint32_t h = key_hash(slots[i].key);
      while (table[h] >= 0) h = (h + 1) & (TABLE - 1);
      table[h] = (int16_t)i;
    }
}

V cube_dir(int face, double a, double b) {
  // Even out the cells: equal angles rather than equal steps on the cube.
  double s = m_tan(a * PI / 4), t = m_tan(b * PI / 4);
  switch (face) {
  case 0: return unit({1, s, t});
  case 1: return unit({-1, -s, t});
  case 2: return unit({-s, 1, t});
  case 3: return unit({s, -1, t});
  case 4: return unit({-t, s, 1});
  default: return unit({t, s, -1});
  }
}
V key_dir(const Key &k, double i, double j) {
  double n = 1.0 / (1 << k.level);
  return cube_dir(k.face, ((k.x + i) * n) * 2 - 1, ((k.y + j) * n) * 2 - 1);
}
double chunk_size(int body, int level) { return body_radius(body) * PI / 2 / (1 << level); } // km

void build(int body, const Key &key, V sun, int slot) {
  Slot &s = slots[slot];
  s.key = key;
  double radius = body_radius(body);
  double size = chunk_size(body, key.level);
  double gap = size / CELLS * 1000; // metres between vertices
  static double hs[(SIDE + 2) * (SIDE + 2)];
  static V ds[(SIDE + 2) * (SIDE + 2)];
  constexpr int W = SIDE + 2;
  for (int j = 0; j < W; j++)
    for (int i = 0; i < W; i++) {
      V d = key_dir(key, (i - 1) / (double)CELLS, (j - 1) / (double)CELLS);
      ds[j * W + i] = d;
      hs[j * W + i] = ground_height(body, d, gap);
    }
  V mid = key_dir(key, 0.5, 0.5);
  s.center = mid * (radius + hs[(W / 2) * W + W / 2] * 1e-3);
  double far = 0;
  float *out = verts;
  auto point = [&](int i, int j) { return ds[j * W + i] * (radius + hs[j * W + i] * 1e-3); };
  for (int j = 0; j < SIDE; j++)
    for (int i = 0; i < SIDE; i++) {
      V p = point(i + 1, j + 1);
      V e = point(i + 2, j + 1) - point(i, j + 1), n = point(i + 1, j + 2) - point(i + 1, j);
      V nn = unit(cross(e, n));
      V d = ds[(j + 1) * W + i + 1];
      if (dot(nn, d) < 0) nn = -nn;
      V q = (p - s.center) * 1000;
      far = tmax(far, len(q));
      // Is the Sun hidden behind higher ground? March towards it in growing strides.
      double light = 1;
      double lift = dot(sun, d);
      if (lift > -0.12 && lift < 0.62 && gap < 9000) {
        double base = hs[(j + 1) * W + i + 1];
        double step = tmax(gap * 1.5, 6.0), at = step;
        V o = d * (radius * 1000 + base);
        for (int k = 0; k < 13 && light > 0; k++) {
          V r = o + sun * at;
          double l = len(r);
          double over = ground_height(body, r * (1 / l), tmax(gap * 2, at * 0.25)) + radius * 1000 - l;
          double soft = at * 0.012 + gap * 0.12;
          light = tmin(light, clampd(0.5 - over / soft * 0.5, 0, 1));
          at *= 1.62;
        }
      }
      // Hollows see less sky.
      double around = (hs[(j + 1) * W + i] + hs[(j + 1) * W + i + 2] + hs[j * W + i + 1] + hs[(j + 2) * W + i + 1]) * 0.25;
      double hollow = clampd((around - hs[(j + 1) * W + i + 1]) / gap * 2.5, -1, 1);
      out[0] = (float)q.x;
      out[1] = (float)q.y;
      out[2] = (float)q.z;
      out[3] = (float)nn.x;
      out[4] = (float)nn.y;
      out[5] = (float)nn.z;
      out[6] = (float)light;
      out[7] = (float)hollow;
      out += STRIDE;
    }
  // Skirts hide the seams between levels.
  double drop = gap * 2.2 + 2;
  for (int side = 0; side < 4; side++)
    for (int i = 0; i < SIDE; i++) {
      int idx = side == 0 ? i : side == 1 ? (SIDE - 1) * SIDE + i : side == 2 ? i * SIDE : i * SIDE + SIDE - 1;
      const float *v = verts + idx * STRIDE;
      for (int k = 0; k < STRIDE; k++) out[k] = v[k];
      out[0] -= (float)(mid.x * drop);
      out[1] -= (float)(mid.y * drop);
      out[2] -= (float)(mid.z * drop);
      out += STRIDE;
    }
  s.spread = far * 1e-3;
  if (!s.buf) {
    s.buf = gl_buffer();
    s.vao = gl_vao();
    gl_buffer_data(s.buf, GL_ARRAY, verts, sizeof verts, GL_DYNAMIC);
    gl_bind_vao(s.vao);
    gl_attrib(s.buf, 0, 3, STRIDE * 4, 0);
    gl_attrib(s.buf, 1, 3, STRIDE * 4, 12);
    gl_attrib(s.buf, 2, 2, STRIDE * 4, 24);
    gl_index(index_buf);
    gl_bind_vao(0);
  } else {
    gl_buffer_sub(s.buf, 0, verts, sizeof verts);
  }
}

struct Look {
  V cam, fwd;
  double tan_half, alt, radius;
  int body;
} look;

void want(const Key &k, double rank) {
  if (want_count < 256)
    wants[want_count++] = {k, rank};
  else {
    int worst = 0;
    for (int i = 1; i < 256; i++)
      if (wants[i].rank > wants[worst].rank) worst = i;
    if (wants[worst].rank > rank) wants[worst] = {k, rank};
  }
}

bool visible(V c, double r) {
  V d = c - look.cam;
  double l = len(d);
  if (l < r * 1.2) return true;
  // Behind the curve of the world?
  double cr = len(look.cam);
  double low = look.radius - 9;
  if (cr > low) {
    double reach = m_sqrt(cr * cr - low * low);
    double top = tmax(len(c) + 1, low);
    if (l - r > reach + m_sqrt(top * top - low * low) + r) return false;
  }
  double along = dot(d, look.fwd);
  double off = m_sqrt(tmax(0.0, l * l - along * along));
  double cosv = 1 / m_sqrt(1 + look.tan_half * look.tan_half);
  return off * cosv - along * look.tan_half * cosv < r * 1.05;
}

void visit(const Key &k, int slot) {
  Slot &s = slots[slot];
  s.used = frame;
  double size = chunk_size(look.body, k.level);
  if (!visible(s.center, tmax(s.spread, size * 0.72))) return;
  double d = tmax(len(s.center - look.cam) - size * 0.55, look.alt * 0.5);
  bool split = d < size * 2.0 && size / CELLS * 1000 > 0.9;
  if (split) {
    int kids[4];
    bool all = true;
    for (int q = 0; q < 4; q++) {
      Key c{k.face, k.level + 1, k.x * 2 + (q & 1), k.y * 2 + (q >> 1)};
      kids[q] = find(c);
      if (kids[q] < 0) {
        all = false;
        want(c, d / size + k.level * 0.15);
      } else
        slots[kids[q]].used = frame;
    }
    if (all) {
      for (int q = 0; q < 4; q++) visit({k.face, k.level + 1, k.x * 2 + (q & 1), k.y * 2 + (q >> 1)}, kids[q]);
      return;
    }
  }
  if (draw_count < SLOTS) draw_list[draw_count++] = slot;
}

} // namespace

void terrain_init() {
  static uint16_t idx[(CELLS * CELLS + 4 * CELLS) * 6];
  int n = 0;
  for (int j = 0; j < CELLS; j++)
    for (int i = 0; i < CELLS; i++) {
      int a = j * SIDE + i;
      idx[n++] = a;
      idx[n++] = a + 1;
      idx[n++] = a + SIDE;
      idx[n++] = a + 1;
      idx[n++] = a + SIDE + 1;
      idx[n++] = a + SIDE;
    }
  for (int side = 0; side < 4; side++)
    for (int i = 0; i < CELLS; i++) {
      auto top = [&](int q) { return side == 0 ? q : side == 1 ? (SIDE - 1) * SIDE + q : side == 2 ? q * SIDE : q * SIDE + SIDE - 1; };
      int a = top(i), b = top(i + 1), c = SIDE * SIDE + side * SIDE + i, d = c + 1;
      idx[n++] = a;
      idx[n++] = b;
      idx[n++] = c;
      idx[n++] = b;
      idx[n++] = d;
      idx[n++] = c;
    }
  index_count = n;
  index_buf = gl_buffer();
  gl_buffer_data(index_buf, GL_ELEMENT, idx, n * 2, GL_STATIC);
  for (auto &t : table) t = -1;
}

extern "C" void terrain_reset() {
  for (auto &s : slots) {
    s.key.face = -1;
    s.used = 0;
  }
  rebuild_table();
}

/// Soften the invented roughness round a landing site, `metres` wide. The measured ground is left alone.
extern "C" void set_site(int body, double x, double y, double z, double metres) {
  site_body = body;
  site_dir = unit({x, y, z});
  site_soft = metres;
}

int terrain_update(int body, V cam, V fwd, double tan_half, V sun, int max_builds) {
  frame++;
  if (owner != body) {
    owner = body;
    terrain_reset();
  }
  double radius = body_radius(body);
  V cd = unit(cam);
  look = {cam, fwd, tan_half, tmax(0.0005, len(cam) - radius - ground_height(body, cd, 200) * 1e-3), radius, body};
  int made = 0;
  auto make = [&](const Key &k) {
    int best = -1;
    uint32_t old = frame;
    for (int i = 0; i < SLOTS; i++) {
      if (slots[i].key.face < 0) {
        best = i;
        break;
      }
      if (slots[i].used < old) {
        old = slots[i].used;
        best = i;
      }
    }
    if (best < 0) return -1;
    build(body, k, sun, best);
    slots[best].used = frame;
    rebuild_table();
    made++;
    return best;
  };
  int missing = 0;
  // Look, build the most useful few, look again: a still camera settles within one long call.
  for (;;) {
    draw_count = 0;
    want_count = 0;
    for (int f = 0; f < 6; f++) {
      Key k{f, 0, 0, 0};
      int s = find(k);
      if (s < 0) s = make(k);
      if (s >= 0) visit(k, s);
    }
    missing = want_count;
    if (!want_count || made >= max_builds) break;
    while (want_count && made < max_builds) {
      int top = 0;
      for (int i = 1; i < want_count; i++)
        if (wants[i].rank < wants[top].rank) top = i;
      Key k = wants[top].key;
      wants[top] = wants[--want_count];
      if (find(k) < 0 && make(k) < 0) return missing; // every slot is in use: draw what there is
    }
  }
  return missing;
}

void terrain_draw(int, V cam, int loc_center, int loc_detail) {
  for (int i = 0; i < draw_count; i++) {
    const Slot &s = slots[draw_list[i]];
    V c = (s.center - cam) * 1000;
    gl_u3f(loc_center, (float)c.x, (float)c.y, (float)c.z);
    auto wrap = [](double x) {
      x *= 1000;
      return (float)(x - m_floor(x / 4096) * 4096);
    };
    gl_u4f(loc_detail, wrap(s.center.x), wrap(s.center.y), wrap(s.center.z),
           (float)(chunk_size(owner, s.key.level) / CELLS * 1000));
    gl_bind_vao(s.vao);
    gl_draw_index(GL_TRIANGLES, index_count);
  }
  gl_bind_vao(0);
}

// ---- Loose rocks -------------------------------------------------------------------------------------------------

namespace {
constexpr int ROCKS = 1500, ROCK_VERTS = 60 + 12;
float rock_verts[ROCKS * ROCK_VERTS * STRIDE];
int rock_buf = 0, rock_vao = 0, rock_count = 0, rock_body = -1;
V rock_at{0, 0, 0};

const double T = 1.618033988749895;
const double ICO[12][3] = {{-1, T, 0}, {1, T, 0}, {-1, -T, 0}, {1, -T, 0}, {0, -1, T}, {0, 1, T},
                           {0, -1, -T}, {0, 1, -T}, {T, 0, -1}, {T, 0, 1}, {-T, 0, -1}, {-T, 0, 1}};
const uint8_t FACE[20][3] = {{0, 11, 5}, {0, 5, 1}, {0, 1, 7}, {0, 7, 10}, {0, 10, 11}, {1, 5, 9}, {5, 11, 4},
                             {11, 10, 2}, {10, 7, 6}, {7, 1, 8}, {3, 9, 4}, {3, 4, 2}, {3, 2, 6}, {3, 6, 8},
                             {3, 8, 9}, {4, 9, 5}, {2, 4, 11}, {6, 2, 10}, {8, 6, 7}, {9, 8, 1}};

void scatter(int body, V near, V sun) {
  double R = body_radius(body) * 1000;
  V up = unit(near), e = unit(cross(V{0.013, 0.007, 1}, up)), n = cross(up, e);
  rock_at = up * (R * 1e-3 + ground_height(body, up, 1) * 1e-3);
  bool mars = body == MARS;
  float *o = rock_verts;
  int count = 0;
  auto put = [&](V p, V nn, double lit, double hollow) {
    o[0] = (float)p.x, o[1] = (float)p.y, o[2] = (float)p.z;
    o[3] = (float)nn.x, o[4] = (float)nn.y, o[5] = (float)nn.z;
    o[6] = (float)lit, o[7] = (float)hollow;
    o += STRIDE;
    count++;
  };
  // Rocks belong to fixed 6 m cells of the ground, so they stay put when the patch moves.
  int cx = (int)m_floor(m_atan2(near.y, near.x) * R * m_sqrt(1 - up.z * up.z) / 6), cy = (int)m_floor(m_asin(up.z) * R / 6);
  double wide = m_sqrt(tmax(1e-4, 1 - up.z * up.z));
  int placed = 0;
  constexpr int REACH = 24;
  for (int ring = 0; ring <= REACH && placed < ROCKS; ring++)
    for (int j = -ring; j <= ring; j++)
      for (int i = -ring; i <= ring; i += (j == -ring || j == ring) ? 1 : tmax(1, 2 * ring)) {
        uint32_t q = hash3(cx + i, cy + j, body, 51);
        int here = mars ? 1 + (q & 1) : (q & 1);
        for (int k = 0; k < here && placed < ROCKS; k++) {
          uint32_t a = mix(q + k * 977 + 1), b = mix(a + 5), c = mix(b + 9);
          double lon = (cx + i + frac8(a, 0)) * 6 / (R * wide), lat = (cy + j + frac8(a, 8)) * 6 / R;
          double t = frac8(a, 16);
          double size = (mars ? 0.09 : 0.07) + (mars ? 0.55 : 0.5) * t * t * t * t * t;
          if (ring > 12 && size < 0.16) continue;
          V d{m_cos(lat) * m_cos(lon), m_cos(lat) * m_sin(lon), m_sin(lat)};
          double h = ground_height(body, d, 1.2);
          V base = d * (R + h) - rock_at * 1000;
          double sx = 1 + 0.5 * frac8(b, 0), sy = 0.75 + 0.5 * frac8(b, 8), sz = 0.5 + 0.35 * frac8(b, 16), turn = frac8(b, 24) * 2 * PI;
          double ct = m_cos(turn), st = m_sin(turn);
          V pts[12];
          for (int v = 0; v < 12; v++) {
            uint32_t w = mix(c + v * 31);
            double r = size * (0.62 + 0.55 * frac8(w, 0)) / 1.902;
            double x = ICO[v][0] * r * sx, y = ICO[v][1] * r * sy, z = ICO[v][2] * r * sz;
            pts[v] = base + e * (x * ct - y * st) + n * (x * st + y * ct) + up * (z + size * sz * 0.30);
          }
          V mid = base + up * (size * sz * 0.30);
          for (auto &f : FACE) {
            V p0 = pts[f[0]], p1 = pts[f[1]], p2 = pts[f[2]];
            V nn = unit(cross(p1 - p0, p2 - p0));
            if (dot(nn, p0 - mid) < 0) nn = -nn;
            // Half-rounded: sand-blasted rather than broken.
            auto soft = [&](V p) { return unit(nn * 0.62 + unit(p - mid) * 0.38); };
            double low = dot(nn, up) < -0.2 ? 0.8 : 0.0;
            put(p0, soft(p0), 1, low - 0.3), put(p1, soft(p1), 1, low - 0.3), put(p2, soft(p2), 1, low - 0.3);
          }
          // Its shadow, laid on the ground.
          double lift = dot(sun, up);
          V away = unit(up * lift - sun);
          double reach = size * sz * 1.05 * tmin(6.0, m_sqrt(tmax(0.0, 1 - lift * lift)) / tmax(lift, 0.05)) + size * 0.35;
          V side = cross(up, away) * (size * 0.52);
          V n0 = unit(d);
          auto lay = [&](V p) {
            V w = rock_at * 1000 + p;
            V dd = unit(w);
            return dd * (R + ground_height(body, dd, 1.2) + 0.035) - rock_at * 1000;
          };
          if (lift > 0.03) {
            V p0 = lay(base + side - away * (size * 0.2)), p1 = lay(base - side - away * (size * 0.2));
            V p2 = lay(base + away * (reach * 0.6) + side * 0.85), p3 = lay(base + away * (reach * 0.6) - side * 0.85);
            V p4 = lay(base + away * reach + side * 0.3), p5 = lay(base + away * reach - side * 0.3);
            put(p0, n0, 0, 0), put(p1, n0, 0, 0), put(p2, n0, 0, 0), put(p2, n0, 0, 0), put(p1, n0, 0, 0), put(p3, n0, 0, 0);
            put(p2, n0, 0, 0), put(p3, n0, 0, 0), put(p4, n0, 0, 0), put(p4, n0, 0, 0), put(p3, n0, 0, 0), put(p5, n0, 0, 0);
          }
          placed++;
        }
      }
  rock_count = count;
}
} // namespace

void rocks_draw(int body, V cam, V near, V sun, int loc_center, int loc_detail) {
  if (!rock_buf) {
    rock_buf = gl_buffer();
    gl_buffer_data(rock_buf, GL_ARRAY, nullptr, sizeof rock_verts, GL_DYNAMIC);
    rock_vao = gl_vao();
    gl_bind_vao(rock_vao);
    gl_attrib(rock_buf, 0, 3, STRIDE * 4, 0);
    gl_attrib(rock_buf, 1, 3, STRIDE * 4, 12);
    gl_attrib(rock_buf, 2, 2, STRIDE * 4, 24);
    gl_bind_vao(0);
  }
  double high = len(near) - body_radius(body) - ground_height(body, unit(near), 5) * 1e-3;
  if (high > 0.4) return;
  V flat = unit(near) * len(rock_at);
  if (rock_body != body || len(flat - rock_at) > 0.035) {
    rock_body = body;
    scatter(body, near, sun);
    gl_buffer_sub(rock_buf, 0, rock_verts, rock_count * STRIDE * 4);
  }
  V c = (rock_at - cam) * 1000;
  gl_u3f(loc_center, (float)c.x, (float)c.y, (float)c.z);
  auto wrap = [](double x) {
    x *= 1000;
    return (float)(x - m_floor(x / 4096) * 4096);
  };
  gl_u4f(loc_detail, wrap(rock_at.x), wrap(rock_at.y), wrap(rock_at.z), 1);
  gl_bind_vao(rock_vao);
  gl_draw(GL_TRIANGLES, 0, rock_count);
  gl_bind_vao(0);
}
