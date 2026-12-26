// The eye, the order of drawing, and every pass from the star field to the film curve.
#include "core.h"
#include "shaders.h"

extern "C" double IO[];

namespace {

// ---- Texture and target slots agreed with the page (src/components/games/true-orbit/gl.ts) ------------------------
enum Slot { RELIEF = 20, CLOUD = 40, NIGHT = 41, MILKY = 42, NOISE = 43, RINGS = 44, HDR = 45, BLOOM = 46, SHADOW = 52 };
enum Target { SCREEN = 0, SCENE = 1, BLOOM0 = 2, SHADOWS = 8 };
constexpr int LEVELS = 5;
enum Blend { NONE = 0, OVER = 1, ADD = 2 };

enum Kind { SUNNY, ROCKY, EARTHLY, GASSY };
struct Skin {
  Kind kind;
  float flat;    // polar / equatorial radius
  float bright;  // evens out worlds the eye would adapt to
  float relief;  // strength of the relief map, 0 = none
  float gain;    // slope scale the relief map was baked with
  float airy[4]; // Rayleigh height, haze height, top, haze asymmetry (radii)
  float ray[3], haze[3];
  float gas[4];
  float band[9];
};
const Skin SKINS[N_BODIES] = {
    {SUNNY, 1, 1},
    {ROCKY, 1, 1.75f, 1.3f, 4.0f},
    {GASSY, 1, 1.05f, 0, 0, {0.0008f, 0.0022f, 0.016f, 0.7f}, {0, 0, 0}, {60, 55, 42}, {1, 2.2f, 3.1f, 1}, {0.80f, 0.68f, 0.47f, 0.88f, 0.79f, 0.60f, 0.93f, 0.87f, 0.73f}},
    {EARTHLY, 0.99665f, 1, 0, 0, {0.00125f, 0.00020f, 0.0125f, 0.76f}, {27, 63, 156}, {11, 11, 11}},
    {ROCKY, 0.99411f, 1.55f, 1.35f, 4.0f, {0.0033f, 0.0033f, 0.028f, 0.72f}, {1.0f, 1.6f, 2.4f}, {66, 47, 31}},
    {GASSY, 0.93513f, 1.25f, 0, 0, {}, {}, {}, {0, 0, 0, 1}},
    {GASSY, 0.90204f, 1.15f, 0, 0, {}, {}, {}, {1, 0.7f, 13, 1}, {0.70f, 0.55f, 0.34f, 0.86f, 0.73f, 0.50f, 0.93f, 0.84f, 0.64f}},
    {GASSY, 0.9771f, 1.0f, 0, 0, {}, {}, {}, {1, 1.9f, 3.0f, 1}, {0.46f, 0.70f, 0.76f, 0.53f, 0.77f, 0.81f, 0.62f, 0.83f, 0.85f}},
    {GASSY, 0.9829f, 1.0f, 0, 0, {}, {}, {}, {1, 4.1f, 7.0f, 1}, {0.13f, 0.27f, 0.66f, 0.19f, 0.36f, 0.76f, 0.33f, 0.50f, 0.85f}},
    {ROCKY, 1, 1.25f, 1.4f, 4.0f, {0.03f, 0.022f, 0.16f, 0.5f}, {0.05f, 0.12f, 0.32f}, {0.10f, 0.16f, 0.30f}},
    {ROCKY, 1, 2.1f, 1.25f, 2.2f},
    {ROCKY, 1, 1.35f},
    {ROCKY, 1, 1.35f},
    {ROCKY, 1, 1.45f},
    {ROCKY, 1, 1.45f},
    {ROCKY, 1, 1.0f, 0, 0, {0.02f, 0.028f, 0.20f, 0.6f}, {0.6f, 1.2f, 3.0f}, {30, 20, 8}},
    {ROCKY, 1, 1.15f},
    {ROCKY, 1, 1.3f},
    {ROCKY, 1, 1.5f},
};

constexpr int GROUNDS[2] = {MOON, MARS};
int p_rock, p_earth, p_gas, p_sun, p_star, p_milky, p_ground, p_craft, p_depth, p_flame, p_dust, p_line, p_post, p_down, p_up;

// Uniform places are looked up once per program and name.
struct Seen {
  int prog;
  const char *name;
  int loc;
};
Seen seen[400];
int seen_count = 0;
int using_prog = -1;
int at(const char *name) {
  for (int i = 0; i < seen_count; i++)
    if (seen[i].prog == using_prog && seen[i].name == name) return seen[i].loc;
  int loc = gl_loc(using_prog, name);
  if (seen_count < 400) seen[seen_count++] = {using_prog, name, loc};
  return loc;
}
void use(int p) {
  using_prog = p;
  gl_use(p);
}
void u(const char *n, double x) { gl_u1f(at(n), (float)x); }
void u(const char *n, V v) { gl_u3f(at(n), (float)v.x, (float)v.y, (float)v.z); }
void u(const char *n, double x, double y) { gl_u2f(at(n), (float)x, (float)y); }
void u(const char *n, double x, double y, double z, double w) { gl_u4f(at(n), (float)x, (float)y, (float)z, (float)w); }
void u3(const char *n, const float *p) { gl_u3f(at(n), p[0], p[1], p[2]); }
void tex(const char *n, int unit, int slot) {
  gl_u1i(at(n), unit);
  gl_tex(unit, slot);
}

char joined[60000];
const char *join(const char *a, const char *b, const char *c = "", const char *d = "", const char *e = "", const char *f = "") {
  const char *parts[6] = {a, b, c, d, e, f};
  int n = 0;
  for (const char *p : parts)
    for (; *p && n < (int)sizeof joined - 1; p++) joined[n++] = *p;
  joined[n] = 0;
  return joined;
}
char vs_text[8000];
int program(const char *vs, const char *fs_joined) {
  int n = 0;
  for (const char *p = HEAD; *p; p++) vs_text[n++] = *p;
  for (const char *p = vs; *p; p++) vs_text[n++] = *p;
  vs_text[n] = 0;
  return gl_program(vs_text, fs_joined);
}

// ---- The eye -----------------------------------------------------------------------------------------------------

// focus: a body, or CRAFT_FOCUS.
constexpr int CRAFT_FOCUS = 100;
struct View {
  int focus = EARTH, from = EARTH;
  double yaw = 0.6, pitch = 0.3, dist = 30000, fov = 45;
  double blend = 1;
  V from_eye{0, 0, 0}, from_back{0, 0, 1}, from_up{0, 0, 1};
  int from_body = 0;
  V look_shift{0, 0, 0};
  double shake = 0;
} view;
Eye eye;
double now_t = 0, clock_s = 0;
int ground_body = -1;
int missing_chunks = 0;
double exposure = 1;
int build_budget = 2;
double light_level = 1;
double goal_lo = 0, goal_hi = 0; // km from the centre of the craft's world

bool landing() { return CRAFT[37] > 1.5; }
int craft_body() { return (int)CRAFT[6]; }
V focus_pos(int f) { return f == CRAFT_FOCUS ? load(CRAFT) : body_pos(f); }

void focus_axes(int f, V &x, V &y, V &z) {
  if (f == CRAFT_FOCUS) {
    V out = unit(load(CRAFT + 7));
    z = out;
    if (landing()) {
      V north = load(WORLD + craft_body() * 12 + 9);
      x = unit(north - out * dot(north, out));
    } else {
      V fwd = load(CRAFT + 3);
      x = unit(fwd - out * dot(fwd, out));
    }
    y = cross(z, x);
  } else {
    x = {1, 0, 0};
    y = {0, 1, 0};
    z = {0, 0, 1};
  }
}

void place_eye() {
  V x, y, z;
  focus_axes(view.focus, x, y, z);
  V center = focus_pos(view.focus);
  double cp = m_cos(view.pitch), sp = m_sin(view.pitch);
  V off = (x * m_cos(view.yaw) + y * m_sin(view.yaw)) * cp + z * sp;
  V pos = center + off * view.dist;
  V back = off;
  V up = z;
  if (view.blend < 1) {
    // Fall towards the new place along equal steps of scale, not of distance.
    double s = view.blend * view.blend * (3 - 2 * view.blend);
    V start = body_pos(view.from_body) + view.from_eye - center;
    double d0 = tmax(len(start), 1e-6), d1 = view.dist;
    double d = m_exp(mixd(m_log(d0), m_log(d1), s));
    V dir = unit(unit(start) * (1 - s) + off * s + cross(off, z) * (0.0001));
    pos = center + dir * d;
    double q = smooth(0.0, 0.75, view.blend);
    back = unit(view.from_back * (1 - q) + unit(pos - center) * q);
    up = unit(view.from_up * (1 - q) + z * q);
  }
  // Never under the ground.
  for (int b : GROUNDS) {
    if (!terrain_ready_for(b)) continue;
    V c = pos - body_pos(b);
    double r = len(c), R = body_radius(b);
    if (r < R + 25) {
      V d = to_body(b, c * (1 / r));
      double low = R + ground_height(b, d, 1.2) * 1e-3 + 0.0016;
      if (r < low) pos = body_pos(b) + c * (low / r);
      if (view.blend >= 1) back = unit(pos - center);
    }
  }
  if (view.shake > 0) {
    double a = view.shake * 0.012;
    back = unit(back + V{m_sin(clock_s * 61), m_sin(clock_s * 53 + 1), m_sin(clock_s * 71 + 2)} * a);
  }
  V right = cross(up, back);
  if (len(right) < 1e-6) right = cross(V{1, 0.1, 0}, back);
  right = unit(right);
  eye.pos = pos;
  eye.back = back;
  eye.right = right;
  eye.up = cross(back, right);
  double ty = m_tan(view.fov * PI / 360);
  double aspect = (double)eye.w / eye.h;
  // Portrait phones: keep the narrow side comfortable.
  if (aspect < 1) ty = ty / m_pow(aspect, 0.55);
  // Room for the controls: shift the centre of the picture.
  eye.tan_y = ty;
  eye.tan_x = ty * aspect;
  eye.pixel = 2 * ty / eye.h;
}

V to_eye(V d) { return {dot(d, eye.right), dot(d, eye.up), dot(d, eye.back)}; }

// Clip matrix for places given relative to the eye in axes `a` (rows = eye axes written in those axes).
struct M4 {
  float m[16];
};
M4 clip_matrix(V r, V up, V b, double n, double f) {
  M4 o;
  double A = -(f + n) / (f - n), B = -2 * f * n / (f - n);
  double sx = 1 / eye.tan_x, sy = 1 / eye.tan_y;
  double q[16] = {r.x * sx, up.x * sy, A * b.x, -b.x, r.y * sx, up.y * sy, A * b.y, -b.y,
                  r.z * sx, up.z * sy, A * b.z, -b.z, 0,        0,         B,       0};
  // The picture is slid up a little to leave room for the controls.
  for (int i = 0; i < 4; i++) {
    q[i * 4] += view.look_shift.x * q[i * 4 + 3];
    q[i * 4 + 1] += view.look_shift.y * q[i * 4 + 3];
  }
  for (int i = 0; i < 16; i++) o.m[i] = (float)q[i];
  return o;
}

// ---- Bodies ------------------------------------------------------------------------------------------------------

V sun_dir(V from) { return unit(-from); }

void eye_uniforms(int body, double stretch) {
  // Eye axes in the body's own axes; the slide of the picture goes into the back axis.
  V r = eye.right, uu = eye.up, b = eye.back + eye.right * (view.look_shift.x * eye.tan_x) + eye.up * (view.look_shift.y * eye.tan_y);
  if (body >= 0) {
    r = to_body(body, r);
    uu = to_body(body, uu);
    b = to_body(body, b);
  }
  u("uX", r);
  u("uY", uu);
  u("uZ", b);
  (void)stretch;
}

void air_uniforms(int i, V sun_body, double gain) {
  const Skin &s = SKINS[i];
  u("uAir", s.airy[0] > 0 ? s.airy[0] : 1e-3, s.airy[1] > 0 ? s.airy[1] : 1e-3, s.airy[2], s.airy[3]);
  u3("uRay", s.ray);
  u3("uHaze", s.haze);
  u("uSun", sun_body);
  u("uGain", gain);
}

int parent_of(int i) {
  if (i == MOON) return EARTH;
  if (i >= 11 && i <= 14) return JUPITER;
  if (i == 15 || i == 16) return SATURN;
  if (i == 17) return 8;
  if (i == 18) return 9;
  return SUN;
}

void shine(int i, V &dir, V &col) {
  dir = {0, 0, 1};
  col = {0, 0, 0};
  int p = parent_of(i);
  if (p == SUN) return;
  V to = body_pos(p) - body_pos(i);
  double d = len(to), k = body_radius(p) / d;
  double phase = 0.5 - 0.5 * dot(unit(to), sun_dir(body_pos(p)));
  // Real planet-shine is some thousand times too faint for a screen next to sunlight: lifted so it can be seen.
  double s = clampd(k * k * 60, 0, 0.05) * phase;
  dir = to_body(i, unit(to));
  if (p == EARTH) col = V{0.5, 0.7, 1.0} * s;
  else if (p == 8) col = V{0.35, 0.55, 1.0} * s;
  else col = V{1.0, 0.86, 0.68} * s;
}

double ground_gain = 1;
void rock_uniforms(int i, bool ground) {
  const Skin &s = SKINS[i];
  tex("uMap", 0, i);
  tex("uRelief", 1, RELIEF + i);
  u("uRock", s.relief, s.relief > 0 ? s.gain : 1, s.airy[2] > 0.01f ? 0.35 : 0.85, s.bright);
  (void)ground;
  u("uPits", i == MARS ? 0.35 : s.airy[2] > 0.01f || i == 11 || i == 12 || i == 16 || i == 17 ? 0.0 : 1.0);
  V sd, sc;
  shine(i, sd, sc);
  u("uShine", sc);
  u("uShineDir", sd);
}

void draw_body(int i) {
  const Skin &s = SKINS[i];
  double R = body_radius(i);
  V rel = eye.pos - body_pos(i); // from body to eye
  double d = len(rel);
  double reach = R * (1 + s.airy[2]);
  if (i == SATURN) reach = R * 2.30;
  if (i == SUN) reach = R * 6.5;
  double ang = reach < d ? m_asin(reach / d) : PI;
  double solid = R / d / eye.pixel;
  if (solid < 0.35) return;
  bool bare = i == ground_body;
  if (bare && s.airy[2] == 0) return;
  V toward = to_eye(-rel);
  if (ang < 1.2) {
    // Whole thing behind the eye?
    double off = m_acos(clampd(-toward.z / d, -1, 1));
    double corner = m_atan2(m_sqrt(eye.tan_x * eye.tan_x + eye.tan_y * eye.tan_y) * 1.35, 1);
    if (off - ang > corner) return;
  }
  int prog = s.kind == SUNNY ? p_sun : s.kind == EARTHLY ? p_earth : s.kind == GASSY ? p_gas : p_rock;
  use(prog);
  double stretch = 1 / s.flat;
  V o = to_body(i, rel) * (1 / R);
  V os{o.x, o.y, o.z * stretch};
  eye_uniforms(i, stretch);
  u("uTan", eye.tan_x, eye.tan_y);
  u("uO", os);
  u("uC2", (len(os) - 1) * (len(os) + 1));
  u("uPixel", eye.pixel);
  u("uTime", clock_s);
  u("uBare", bare ? 1 : 0);
  // A quad just around it, or the whole screen when close.
  bool full = ang > 0.55;
  u("uFull", full ? 1 : 0);
  if (!full) {
    V c = unit(toward);
    V a = unit(cross(m_abs(c.y) > 0.9 ? V{1, 0, 0} : V{0, 1, 0}, c)), b = cross(c, a);
    double k = m_tan(ang) * 1.06 + eye.pixel * 3;
    u("uC", V{c.x - view.look_shift.x * eye.tan_x * c.z, c.y - view.look_shift.y * eye.tan_y * c.z, c.z});
    u("uU", V{a.x - view.look_shift.x * eye.tan_x * a.z, a.y - view.look_shift.y * eye.tan_y * a.z, a.z} * k);
    u("uV", V{b.x - view.look_shift.x * eye.tan_x * b.z, b.y - view.look_shift.y * eye.tan_y * b.z, b.z} * k);
  }
  if (i == SUN) {
    u("uFade", light_level);
    gl_draw(GL_STRIP, 0, 4);
    return;
  }
  u("uFlat", stretch);
  V sun = to_body(i, sun_dir(body_pos(i)));
  air_uniforms(i, sun, bare ? ground_gain : 1.0);
  double sd = len(body_pos(i));
  u("uSunSize", body_radius(SUN) / sd);
  float casters[20] = {0};
  int n = 0;
  for (int j = 1; j < N_BODIES && n < 5; j++) {
    if (j == i) continue;
    if (parent_of(j) != i && parent_of(i) != j) continue;
    V q = to_body(i, body_pos(j) - body_pos(i)) * (1 / R);
    casters[n * 4] = (float)q.x;
    casters[n * 4 + 1] = (float)q.y;
    casters[n * 4 + 2] = (float)q.z;
    casters[n * 4 + 3] = (float)(body_radius(j) / R);
    n++;
  }
  gl_u4fv(at("uMoons"), casters, 5);
  if (s.kind == ROCKY) rock_uniforms(i, false);
  if (s.kind == EARTHLY) {
    tex("uMap", 0, EARTH);
    tex("uNight", 1, NIGHT);
    tex("uCloud", 2, CLOUD);
  }
  if (s.kind == GASSY) {
    tex("uMap", 0, i);
    tex("uRing", 1, RINGS);
    u("uGas", s.gas[0], s.gas[1], s.gas[2], s.bright);
    u3("uBand0", s.band);
    u3("uBand1", s.band + 3);
    u3("uBand2", s.band + 6);
    if (i == SATURN) u("uRingSpan", 74658.0 / R, 140400.0 / R);
    else u("uRingSpan", 0, 0);
  }
  gl_draw(GL_STRIP, 0, 4);
}

// ---- Points of light ---------------------------------------------------------------------------------------------

int star_buf = 0, star_vao = 0, star_count = 0;
int spark_buf = 0, spark_vao = 0;
float sparks[32 * 7];

M4 sky_matrix() { return clip_matrix(eye.right, eye.up, eye.back, 0.1, 10); }

void draw_stars(double px) {
  use(p_milky);
  // Galactic glow map is in equatorial axes.
  const double ce = 0.917482062, se = 0.397777156;
  auto eq = [&](V v) { return V{v.x, ce * v.y - se * v.z, se * v.y + ce * v.z}; };
  u("uX", eq(eye.right));
  u("uY", eq(eye.up));
  u("uZ", eq(eye.back + eye.right * (view.look_shift.x * eye.tan_x) + eye.up * (view.look_shift.y * eye.tan_y)));
  u("uTan", eye.tan_x, eye.tan_y);
  u("uFull", 1);
  u("uBright", 0.34 * light_level);
  tex("uMap", 0, MILKY);
  gl_blend(NONE);
  gl_draw(GL_STRIP, 0, 4);
  gl_blend(ADD);
  use(p_star);
  M4 m = sky_matrix();
  gl_mat4(at("uView"), m.m);
  u("uSize", px, light_level);
  if (star_count) {
    gl_bind_vao(star_vao);
    gl_draw(GL_POINTS, 0, star_count);
  }
  // Worlds too small to show a disc still shine.
  int n = 0;
  for (int i = 0; i < N_BODIES; i++) {
    V rel = body_pos(i) - eye.pos;
    double d = len(rel), size = body_radius(i) / d / eye.pixel;
    if (size > 2.2) continue;
    double lit = i == SUN ? 30 : (0.5 + 0.5 * dot(sun_dir(body_pos(i)), unit(-rel))) * 1.1 + 0.15;
    if (parent_of(i) != SUN) lit *= smooth(6e7, 4e6, d);
    if (lit < 0.03) continue;
    lit *= smooth(2.2, 0.8, size) * (i == JUPITER ? 2.4 : i == 2 ? 2.6 : i == SATURN || i == EARTH ? 1.7 : 1);
    V q = unit(rel);
    float *o = sparks + n * 7;
    o[0] = (float)q.x;
    o[1] = (float)q.y;
    o[2] = (float)q.z;
    o[3] = (float)(lit / tmax(light_level, 0.05) * 1.5);
    const Skin &s = SKINS[i];
    bool banded = s.kind == GASSY && s.gas[0] > 0.5f;
    o[4] = i == MARS ? 1.f : i == EARTH ? 0.6f : banded ? s.band[3] * 1.2f : 1.f;
    o[5] = i == MARS ? 0.62f : i == EARTH ? 0.78f : banded ? s.band[4] * 1.2f : 0.93f;
    o[6] = i == MARS ? 0.42f : i == EARTH ? 1.f : banded ? s.band[5] * 1.2f : 0.82f;
    n++;
  }
  if (n) {
    gl_buffer_sub(spark_buf, 0, sparks, n * 28);
    gl_bind_vao(spark_vao);
    gl_draw(GL_POINTS, 0, n);
  }
  gl_bind_vao(0);
}

// ---- Lines -------------------------------------------------------------------------------------------------------

constexpr int LINE_MAX = 9000;
float line_verts[LINE_MAX * 6 * 8];
int line_n = 0, line_buf = 0, line_vao = 0;
double marks[4] = {1e300, 1e300, 1e300, 1e300};
int path_frame = EARTH;
int show_path = 0, show_orbits = 1;
double accent = 1;

bool hidden(V p) {
  double d = len(p);
  V r = p * (1 / d);
  for (int i = 0; i < N_BODIES; i++) {
    V c = body_pos(i) - eye.pos;
    double along = dot(c, r);
    if (along <= 0 || along > d) continue;
    double R = body_radius(i) * 0.999;
    if (dot(c, c) - along * along < R * R) return true;
  }
  return false;
}

void line_vertex(double x, double y, double side, const float *c, double a) {
  float *o = line_verts + line_n++ * 8;
  o[0] = (float)x;
  o[1] = (float)y;
  o[2] = (float)side;
  o[3] = 0;
  o[4] = c[0];
  o[5] = c[1];
  o[6] = c[2];
  o[7] = (float)a;
}
void segment(V a, V b, const float *c, double ka, double kb, double width) {
  if (line_n + 6 > LINE_MAX * 6) return;
  V p = to_eye(a), q = to_eye(b);
  double wa = -p.z, wb = -q.z;
  double lim = 1e-5 * (m_abs(wa) + m_abs(wb));
  if (wa <= lim && wb <= lim) return;
  if (wa <= lim) p = p + (q - p) * ((lim - wa) / (wb - wa)), wa = lim;
  if (wb <= lim) q = q + (p - q) * ((lim - wb) / (wa - wb)), wb = lim;
  double ax = p.x / wa / eye.tan_x + view.look_shift.x, ay = p.y / wa / eye.tan_y + view.look_shift.y;
  double bx = q.x / wb / eye.tan_x + view.look_shift.x, by = q.y / wb / eye.tan_y + view.look_shift.y;
  double dx = (bx - ax) * eye.w, dy = (by - ay) * eye.h, l = m_sqrt(dx * dx + dy * dy);
  if (l < 1e-6 || tmin(ax, bx) > 1.1 || tmax(ax, bx) < -1.1 || tmin(ay, by) > 1.1 || tmax(ay, by) < -1.1) return;
  double nx = -dy / l * width / eye.w, ny = dx / l * width / eye.h;
  // Overlap a hair so bends show no gaps.
  double ex = dx / l * 0.7 / eye.w, ey = dy / l * 0.7 / eye.h;
  ax -= ex;
  ay -= ey;
  bx += ex;
  by += ey;
  line_vertex(ax + nx, ay + ny, 1, c, ka);
  line_vertex(ax - nx, ay - ny, -1, c, ka);
  line_vertex(bx + nx, by + ny, 1, c, kb);
  line_vertex(bx + nx, by + ny, 1, c, kb);
  line_vertex(ax - nx, ay - ny, -1, c, ka);
  line_vertex(bx - nx, by - ny, -1, c, kb);
}
void flush_lines() {
  if (!line_n) return;
  use(p_line);
  gl_buffer_sub(line_buf, 0, line_verts, line_n * 32);
  gl_bind_vao(line_vao);
  gl_blend(OVER);
  gl_draw(GL_TRIANGLES, 0, line_n);
  gl_bind_vao(0);
  line_n = 0;
}

void draw_orbits(double px) {
  static const float COL[3] = {0.36f, 0.62f, 0.78f};
  double nearest = 1e300;
  for (int i = 1; i < N_BODIES; i++) nearest = tmin(nearest, len(eye.pos - body_pos(i)));
  for (int i = 1; i < N_BODIES; i++) {
    int p = parent_of(i);
    double a = len(body_pos(i) - body_pos(p));
    double d = len(eye.pos - body_pos(p));
    // Only while the orbit is a sensible size on the screen.
    double k = a / d;
    double alpha = smooth(0.02, 0.10, k) * smooth(60, 8, k) * (p == SUN ? 0.5 : 0.42);
    double near = len(eye.pos - body_pos(i)) / body_radius(i);
    alpha *= smooth(6, 40, near);
    // Next to a world, the paths of the planets are only stray lines.
    if (p == SUN) alpha *= smooth(4e6, 6e7, nearest);
    if (alpha < 0.02) continue;
    size_t n = orbit_of(i, now_t, 161);
    const double *q = path_ptr();
    V base = body_pos(p) - eye.pos;
    V prev{0, 0, 0};
    for (size_t j = 0; j < n; j++) {
      V c = base + load(q + j * 4);
      double fade = 1 - 0.85 * (double)j / (n - 1);
      if (j) segment(prev, c, COL, alpha * (fade + 0.005), alpha * fade, 1.1 * px);
      prev = c;
    }
  }
  flush_lines();
}

void draw_path(double px) {
  static const float COLS[4][3] = {{0.20f, 0.95f, 0.85f}, {1.0f, 0.68f, 0.22f}, {1.0f, 0.42f, 0.55f}, {0.75f, 0.6f, 1.0f}};
  size_t n = path_seen_from(path_frame);
  if (n < 2) return;
  const double *q = path_ptr();
  V base = body_pos(path_frame) - eye.pos;
  V prev = base + load(q);
  bool was = hidden(prev);
  double prev_t = q[3];
  // Beside the craft the line runs to its vanishing point and then drops sharply round the world: let it fade before that.
  double beside = CRAFT[37] > 0 ? smooth(50, 2, len(load(CRAFT) - eye.pos)) : 0;
  auto far = [&](V p) { return 1 - beside * smooth(1.5, 9, len(p)); };
  for (size_t j = 1; j < n; j++) {
    V c = base + load(q + j * 4);
    double t = q[j * 4 + 3];
    // Skip points closer than a pixel or two.
    V d = c - prev;
    double l = len(d), away = tmin(len(c), len(prev));
    bool last = j + 1 == n;
    bool mark = false;
    for (double m : marks) mark = mark || (prev_t < m && t >= m);
    if (!last && !mark && l < away * eye.pixel * 3) continue;
    bool hide = hidden(c);
    int part = 0;
    for (double m : marks) part += prev_t >= m - 1e-3;
    double past = t < now_t ? 0.35 : 1.0;
    segment(prev, c, COLS[part > 3 ? 3 : part], (was ? 0.10 : 0.95) * past * accent * far(prev), (hide ? 0.10 : 0.95) * past * accent * far(c), 2.3 * px);
    prev = c;
    prev_t = t;
    was = hide;
  }
  flush_lines();
}

// ---- Landing scene -----------------------------------------------------------------------------------------------

double site_ring = 0;

struct Grain {
  V p, v; // metres from the anchor, body axes
  double life = 0, age = 0, size = 0;
  bool scrap = false;
};
constexpr int GRAINS = 420;
Grain grains[GRAINS];
V anchor{0, 0, 0};
int next_grain = 0;
uint32_t rng = 12345;
double rnd() {
  rng ^= rng << 13;
  rng ^= rng >> 17;
  rng ^= rng << 5;
  return (rng & 0xffffff) / 16777216.0;
}
int dust_buf = 0, dust_vao = 0;
float dust_verts[GRAINS * 5];
double last_clock = 0;
double wreck_at = -1; // clock when the lander broke, or -1
bool broke = false;   // it broke in this very frame

/** A hard landing: a sheet of ground thrown up all at once, and scraps of the lander with it. */
void burst(V up) {
  bool mars = ground_body == MARS;
  for (int i = 0; i < GRAINS; i++) {
    Grain &g = grains[i];
    g.scrap = i % 9 == 0;
    double a = rnd() * 2 * PI, k = rnd();
    V e = unit(cross(up, V{0.3, 0.9, 0.2})), n = cross(up, e);
    V out = e * m_cos(a) + n * m_sin(a);
    g.p = out * (0.5 + rnd() * 3) + up * (g.scrap ? 1.5 : 0.2);
    g.v = g.scrap ? out * (3 + k * 11) + up * (3 + rnd() * 8) : out * (3 + k * 24) + up * (1 + rnd() * rnd() * 13);
    g.age = 0;
    g.life = g.scrap ? 60 : (mars ? 2.4 : 1.8) + rnd() * 3.4;
    g.size = g.scrap ? 0.12 + rnd() * rnd() * 0.5 : 0.8 + rnd() * 1.8;
  }
}

void step_dust(double dt, double blast, V under, V up) {
  if (len(under - anchor) > 2) {
    anchor = under;
    for (auto &g : grains) g.life = 0;
  }
  if (broke) {
    broke = false;
    anchor = under;
    burst(up);
  }
  bool mars = ground_body == MARS;
  double emit = blast * dt * 330;
  while (emit > rnd()) {
    emit -= 1;
    Grain &g = grains[next_grain];
    next_grain = (next_grain + 1) % GRAINS;
    double a = rnd() * 2 * PI;
    V e = unit(cross(up, V{0.3, 0.9, 0.2})), n = cross(up, e);
    V out = e * m_cos(a) + n * m_sin(a);
    double r = 1.5 + rnd() * 4;
    g.p = (under - anchor) * 1000 + out * r + up * (0.1 + rnd() * 0.3);
    g.v = out * (14 + rnd() * 26) + up * (0.8 + rnd() * rnd() * (mars ? 9 : 4));
    g.age = 0;
    g.life = 0.5 + rnd() * (mars ? 1.7 : 0.9);
    g.size = 0.5 + rnd() * 1.4;
    g.scrap = false;
  }
  for (auto &g : grains) {
    if (g.age >= g.life) continue;
    g.age += dt;
    g.p = g.p + g.v * dt;
    if (g.scrap) {
      g.v = g.v - up * ((mars ? 3.7 : 1.62) * dt);
      if (dot(g.p, up) < 0.05) { // comes to rest
        g.p = g.p + up * (0.05 - dot(g.p, up));
        g.v = V{0, 0, 0};
      }
      continue;
    }
    // No air on the Moon: grains fly straight. On Mars they billow.
    if (mars) {
      g.v = g.v * (1 - 1.8 * dt);
      g.size += dt * 3.4;
    } else {
      g.v = g.v - up * (1.62 * dt);
      g.size += dt * 1.2;
    }
  }
}

void draw_landing(int body, V cam, V sun) {
  (void)sun;
  V r = to_body(body, eye.right), up = to_body(body, eye.up), b = to_body(body, eye.back);
  double R = body_radius(body), alt = tmax(len(cam) - R - ground_height(body, unit(cam), 60) * 1e-3, 0.001) * 1000;
  bool has_craft = landing() && craft_body() == body;
  V at_craft = (to_body(body, load(CRAFT + 7)) - cam) * 1000;
  double nearz = clampd(alt * 0.12, 0.25, 3000);
  if (has_craft) nearz = tmin(nearz, tmax(0.25, len(at_craft) * 0.3));
  double far = m_sqrt(tmax(0.0, len(cam) * len(cam) - (R - 9) * (R - 9))) * 1000 + 3.0e5;
  M4 m = clip_matrix(r, up, b, nearz, far);
  // Light box around the craft.
  V sd = to_body(body, sun_dir(body_pos(body)));
  V lx = unit(cross(m_abs(sd.z) > 0.9 ? V{1, 0, 0} : V{0, 0, 1}, sd)), ly = cross(sd, lx);
  constexpr double BOX = 6.5;
  M4 light;
  {
    double k = 1 / (2 * BOX);
    double q[16] = {lx.x * k, ly.x * k, -sd.x * k, 0, lx.y * k, ly.y * k, -sd.y * k, 0, lx.z * k, ly.z * k, -sd.z * k, 0,
                    0.5 - dot(at_craft, lx) * k, 0.5 - dot(at_craft, ly) * k, 0.5 + dot(at_craft, sd) * k, 1};
    for (int i = 0; i < 16; i++) light.m[i] = (float)q[i];
  }
  V cup = to_body(body, load(CRAFT + 10)), cfw = to_body(body, load(CRAFT + 13));
  V cside = cross(cup, cfw);
  int shape = body == MARS ? 3 : 2;
  bool wreck = has_craft && CRAFT[22] > 1.5;
  double throttle = wreck ? 0 : CRAFT[16], height = CRAFT[18];
  bool near_craft = has_craft && len(at_craft) < 6000;
  V floor_up = unit(to_body(body, load(CRAFT + 7)));
  if (!wreck) wreck_at = -1;
  else {
    if (wreck_at < 0) {
      wreck_at = clock_s;
      broke = true;
    }
    // Legs fold and it goes over on its side.
    double k = clampd((clock_s - wreck_at) / 0.9, 0, 1), over = 1.32 * k * k;
    V c0 = cup, s0 = cside;
    cup = c0 * m_cos(over) + s0 * m_sin(over);
    cside = cross(cup, cfw);
    at_craft = at_craft - floor_up * ((body == MARS ? 0.7 : 1.5) * smooth(0, 0.35, k) + (body == MARS ? 0.8 : 1.0) * k);
  }
  if (near_craft) {
    use(p_depth);
    gl_target(SHADOWS);
    gl_depth(1, 1);
    gl_blend(NONE);
    gl_clear(0, 1);
    u("uAt", at_craft);
    u("uA", cfw);
    u("uB", cside);
    u("uUp", cup);
    gl_mat4(at("uLight"), light.m);
    craft_draw(shape);
    gl_target(SCENE);
  }
  // Ground.
  use(p_ground);
  gl_depth(1, 1);
  gl_clear(0, 1);
  gl_blend(NONE);
  gl_mat4(at("uProj"), m.m);
  gl_mat4(at("uLight"), light.m);
  V cr = cam * (1 / R);
  u("uCam", cr);
  u("uMetre", R * 1000);
  air_uniforms(body, sd, ground_gain);
  u("uPixel", eye.pixel);
  rock_uniforms(body, true);
  tex("uNoise", 2, NOISE);
  tex("uShadowMap", 3, SHADOW);
  u("uHasShadow", near_craft ? 1 : 0);
  u("uTime", clock_s);
  bool mars = body == MARS;
  u("uMars", mars ? 1 : 0);
  u("uTintA", mars ? V{0.80, 0.70, 0.62} : V{0.93, 0.93, 0.95});
  u("uTintB", mars ? V{1.15, 1.05, 0.95} : V{1.07, 1.05, 1.01});
  u("uSkyTint", mars ? V{0.20, 0.135, 0.085} : V{0, 0, 0});
  V cu = unit(to_body(body, load(CRAFT + 7)));
  V under = to_body(body, load(CRAFT + 7)) - cu * ((height + (mars ? 2.2 : 3.4)) * 1e-3);
  double blast = near_craft && CRAFT[22] < 0.5 ? throttle * smooth(46, 6, height) : 0;
  V ur = (under - cam) * 1000;
  u("uBlast", ur.x, ur.y, ur.z, blast);
  V mouth = at_craft - cup * 3.0;
  u("uFlame", mouth.x, mouth.y, mouth.z, near_craft ? throttle * 0.8 : 0);
  if (site_ring > 0) {
    V s = at_craft + to_body(body, load(CRAFT + 31));
    u("uSite", s.x, s.y, s.z, site_ring);
  } else
    u("uSite", 0, 0, 0, 0);
  terrain_draw(p_ground, cam, at("uCenter"), at("uDetail"));
  if (has_craft && len(at_craft) < 3000) rocks_draw(body, cam, to_body(body, load(CRAFT + 7)), sd, at("uCenter"), at("uDetail"));

  if (near_craft) {
    use(p_craft);
    gl_cull(0);
    gl_mat4(at("uProj"), m.m);
    gl_mat4(at("uLight"), light.m);
    u("uAt", at_craft);
    u("uA", cfw);
    u("uB", cside);
    u("uUp", cup);
    u("uSunDir", sd);
    double sun_up = dot(cu, sd);
    double lamp = m_pow(ground_gain, 0.3);
    double through = mars ? m_exp(-0.35 / tmax(sun_up, 0.08)) : (sun_up > -0.01 ? 1.0 : 0.0);
    u("uSunTint", mars ? V{1.5, 1.32, 1.1} * (through * lamp) : V{1.9, 1.85, 1.75} * (through * lamp));
    u("uDown", -cu);
    double glow = tmax(sun_up, 0.0) * ground_gain;
    u("uBounce", mars ? V{0.27, 0.155, 0.09} * (glow + 0.05) : V{0.30, 0.29, 0.275} * (glow + 0.02));
    u("uSkyLight", mars ? V{0.17, 0.12, 0.08} * (glow + 0.05) : V{0.006, 0.007, 0.01});
    tex("uNoise", 2, NOISE);
    tex("uShadowMap", 3, SHADOW);
    u("uGlow", throttle);
    craft_draw(shape);
    // Dust and flame, seen through the same depth.
    gl_depth(1, 0);
    V gu = cu;
    double dt = clampd(clock_s - last_clock, 0, 0.05);
    step_dust(dt, blast, under, gu);
    int n = 0, puffs = 0;
    V base = (anchor - cam) * 1000;
    for (int i = 0; i < GRAINS * 2; i++) {
      if (i == GRAINS) puffs = n;
      Grain &g = grains[i % GRAINS];
      if (g.age >= g.life || g.scrap != (i >= GRAINS)) continue;
      V p = base + g.p;
      float *o = dust_verts + n++ * 5;
      double f = g.age / g.life;
      o[0] = (float)p.x;
      o[1] = (float)p.y;
      o[2] = (float)p.z;
      // A scrap carries its angle here: it spins while it flies and stays put once down.
      o[3] = g.scrap ? (float)(i * 2.4 + len(g.p) * 0.9) : (float)((wreck ? (mars ? 0.11 : 0.17) : mars ? 0.20 : 0.15) * (1 - f) * smooth(0, wreck ? 0.02 : 0.15, f));
      o[4] = (float)g.size;
    }
    if (n) {
      use(p_dust);
      gl_blend(OVER);
      gl_mat4(at("uProj"), m.m);
      u("uH", eye.h / eye.tan_y);
      double l = (glow * 1.1 + 0.05) * (!wreck ? 1 : mars ? 0.62 : 1.25); // a thrown-up sheet faces the sun all over
      u("uTint", mars ? V{0.62, 0.38, 0.23} * l : V{0.46, 0.45, 0.43} * l);
      gl_buffer_sub(dust_buf, 0, dust_verts, n * 20);
      gl_bind_vao(dust_vao);
      u("uHard", 0);
      gl_draw(GL_POINTS, 0, puffs);
      if (n > puffs) {
        u("uHard", 1);
        u("uTint", V{0.95, 0.68, 0.30} * tmax(l, 0.5));
        gl_draw(GL_POINTS, puffs, n - puffs);
      }
      gl_bind_vao(0);
    }
    if (throttle > 0.01) {
      use(p_flame);
      gl_blend(ADD);
      gl_mat4(at("uProj"), m.m);
      u("uPower", throttle);
      u("uTime", clock_s);
      u("uAiry", mars ? 1 : 0);
      tex("uNoise", 2, NOISE);
      auto flame = [&](V from, V dir, double length, double mouth_r, double wide) {
        V side = unit(cross(dir, from + dir * (length * 0.3)));
        u("uAt", from);
        u("uUp", dir);
        u("uSide", side);
        u("uSize", V{length, mouth_r, wide});
        gl_draw(GL_STRIP, 0, 4);
      };
      if (mars) {
        for (int i = 0; i < 8; i++) {
          double a = (i / 2) * PI / 2 + PI / 4, k = i & 1 ? 0.3 : -0.3;
          V o = cfw * m_cos(a) + cside * m_sin(a), s = cside * m_cos(a) - cfw * m_sin(a);
          V dir = unit(cup - o * 0.38);
          flame(at_craft + o * 2.12 + s * k + cup * 0.12, dir, 3.2 + 4.5 * throttle, 0.16, 0.6);
        }
      } else
        flame(at_craft - cup * 2.5, cup, 7 + 12 * throttle, 0.6, 4.2);
    }
  }
}

// A craft in open space, drawn in the inertial axes.
// Where the orbit should be: dashes in the plane of the craft's path.
void draw_goal(double px) {
  if (goal_hi <= 0 || CRAFT[37] != 1) return;
  // From beside the craft it would only be a stray line at the edge of the sky.
  double shown = smooth(2, 50, len(load(CRAFT) - eye.pos));
  if (shown < 0.01) return;
  static const float GOLD[3] = {1.0f, 0.80f, 0.36f};
  V r = load(CRAFT + 7), n = unit(cross(r, load(CRAFT + 3)));
  V x = unit(r), y = cross(n, x);
  V base = body_pos(craft_body()) - eye.pos;
  double rings[2] = {goal_lo, goal_hi};
  for (int k = 0; k < (goal_hi > goal_lo ? 2 : 1); k++) {
    constexpr int DASHES = 90;
    V prev{0, 0, 0};
    for (int i = 0; i <= DASHES * 2; i++) {
      double a = i * PI / DASHES;
      V c = base + (x * m_cos(a) + y * m_sin(a)) * rings[k];
      if (i & 1) {
        double show = (hidden(c) ? 0.05 : 0.62) * shown;
        segment(prev, c, GOLD, show, show, 1.3 * px);
      }
      prev = c;
    }
  }
  flush_lines();
}
void draw_probe() {
  if (CRAFT[37] != 1) return;
  V rel = (load(CRAFT) - eye.pos) * 1000;
  double d = len(rel);
  if (d > 9000) return;
  V up = load(CRAFT + 10), fw = load(CRAFT + 13), side = cross(up, fw);
  M4 m = clip_matrix(eye.right, eye.up, eye.back, tmax(0.2, d - 12), d + 14);
  V sd = sun_dir(load(CRAFT));
  V lx = unit(cross(m_abs(sd.z) > 0.9 ? V{1, 0, 0} : V{0, 0, 1}, sd)), ly = cross(sd, lx);
  constexpr double BOX = 9;
  double k = 1 / (2 * BOX);
  M4 light;
  double q[16] = {lx.x * k, ly.x * k, -sd.x * k, 0, lx.y * k, ly.y * k, -sd.y * k, 0, lx.z * k, ly.z * k, -sd.z * k, 0,
                  0.5 - dot(rel, lx) * k, 0.5 - dot(rel, ly) * k, 0.5 + dot(rel, sd) * k, 1};
  for (int i = 0; i < 16; i++) light.m[i] = (float)q[i];
  use(p_depth);
  gl_target(SHADOWS);
  gl_depth(1, 1);
  gl_blend(NONE);
  gl_clear(0, 1);
  auto place = [&]() {
    u("uAt", rel);
    u("uA", fw);
    u("uB", side);
    u("uUp", up);
    gl_mat4(at("uLight"), light.m);
  };
  place();
  craft_draw(1);
  gl_target(SCENE);
  gl_clear(0, 1);
  use(p_craft);
  place();
  gl_mat4(at("uProj"), m.m);
  u("uSunDir", sd);
  int b = craft_body();
  V out = unit(load(CRAFT + 7));
  // In the shadow of the world?
  double lit = 1;
  if (b != SUN) {
    V p = load(CRAFT + 7);
    double along = dot(p, sd);
    if (along < 0) {
      double off = m_sqrt(tmax(0.0, dot(p, p) - along * along)), R = body_radius(b);
      lit = smooth(R * 0.997, R * 1.003, off);
    }
  }
  u("uSunTint", V{1.9, 1.85, 1.75} * lit);
  u("uDown", -out);
  double R = body_radius(b), h = len(load(CRAFT + 7));
  double near = b == SUN ? 0 : clampd((R * R) / (h * h) * 1.1, 0, 1);
  double day = clampd(dot(out, sd) + 0.15, 0, 1);
  V tint = b == EARTH ? V{0.26, 0.36, 0.52} : b == MARS ? V{0.42, 0.24, 0.15} : b == JUPITER || b == SATURN ? V{0.42, 0.36, 0.28} : V{0.25, 0.25, 0.25};
  u("uBounce", tint * (near * day * 1.4) + V{0.055, 0.06, 0.072}); // and the glow of its own lamps
  u("uSkyLight", V{0.05, 0.056, 0.07});
  tex("uNoise", 2, NOISE);
  tex("uShadowMap", 3, SHADOW);
  u("uGlow", CRAFT[16]);
  craft_draw(1);
  if (CRAFT[16] > 0.01) {
    gl_depth(1, 0);
    use(p_flame);
    gl_blend(ADD);
    gl_mat4(at("uProj"), m.m);
    u("uPower", CRAFT[16]);
    u("uTime", clock_s);
    u("uAiry", 0);
    tex("uNoise", 2, NOISE);
    u("uAt", rel - up * 2.45);
    u("uUp", up);
    u("uSide", unit(cross(up, rel)));
    u("uSize", V{8.5, 0.5, 3.0});
    gl_draw(GL_STRIP, 0, 4);
  }
}

// ---- Baked at start-up -------------------------------------------------------------------------------------------

double lattice(int x, int y, int period, uint32_t s) {
  x = ((x % period) + period) % period;
  y = ((y % period) + period) % period;
  uint32_t h = (uint32_t)x * 374761393U + (uint32_t)y * 668265263U + s * 2246822519U;
  h = (h ^ (h >> 13)) * 1274126177U;
  h ^= h >> 16;
  return (h & 0xffff) / 65535.0;
}
void bake_noise() {
  constexpr int S = 512;
  static float h[S * S];
  static uint8_t px[S * S * 4];
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      double v = 0, w = 0.5, total = 0;
      for (int o = 0, p = 4; o < 7; o++, p *= 2) {
        double fx = (double)x * p / S, fy = (double)y * p / S;
        int ix = (int)fx, iy = (int)fy;
        double tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);
        double a = mixd(lattice(ix, iy, p, o), lattice(ix + 1, iy, p, o), tx);
        double b = mixd(lattice(ix, iy + 1, p, o), lattice(ix + 1, iy + 1, p, o), tx);
        v += w * mixd(a, b, ty);
        total += w;
        w *= 0.62;
      }
      h[y * S + x] = (float)(v / total);
    }
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      auto g = [&](int i, int j) { return h[((y + j) & (S - 1)) * S + ((x + i) & (S - 1))]; };
      uint8_t *o = px + (y * S + x) * 4;
      o[0] = (uint8_t)clampd((g(0, 0) - 0.5) * 255 * 1.9 + 128, 0, 255);
      o[1] = (uint8_t)clampd((g(1, 0) - g(-1, 0)) * 255 * 7 + 128, 0, 255);
      o[2] = (uint8_t)clampd((g(0, 1) - g(0, -1)) * 255 * 7 + 128, 0, 255);
      o[3] = 255;
    }
  gl_tex_data(NOISE, S, S, 4, px);
}
void bake_rings() {
  // Saturn's rings by distance (km) and rough optical depth, after the Voyager and Cassini occultations.
  static const double EDGE[][5] = {
      // from, to, depth in, depth out, shade
      {74658, 84000, 0.05, 0.10, 0.52}, {84000, 92000, 0.10, 0.16, 0.60},   {92000, 99000, 0.9, 1.1, 0.84},
      {99000, 104500, 1.4, 1.9, 0.94},  {104500, 110000, 2.0, 2.1, 1.0},    {110000, 117580, 1.8, 1.4, 0.98},
      {117580, 117930, 0.0, 0.0, 0.5},  {117930, 122170, 0.09, 0.14, 0.62}, {122170, 127000, 0.95, 0.6, 0.86},
      {127000, 133423, 0.55, 0.5, 0.84}, {133423, 133745, 0.0, 0.0, 0.5},   {133745, 136488, 0.52, 0.55, 0.84},
      {136488, 136530, 0.0, 0.0, 0.5},  {136530, 136775, 0.5, 0.3, 0.8},    {140160, 140260, 0.12, 0.12, 0.7}};
  constexpr int W = 2048;
  static uint8_t px[W * 4];
  for (int i = 0; i < W; i++) {
    double r = 74658 + (140400.0 - 74658) * (i + 0.5) / W, tau = 0, shade = 0.6;
    for (auto &e : EDGE)
      if (r >= e[0] && r < e[1]) {
        tau = mixd(e[2], e[3], (r - e[0]) / (e[1] - e[0]));
        shade = e[4];
      }
    // Fine ringlets.
    double n = 0, w = 0.5;
    for (int o = 0, p = 40; o < 5; o++, p = p * 5 / 2) {
      double x = (double)i / W * p;
      int k = (int)x;
      double t = x - k;
      t = t * t * (3 - 2 * t);
      n += w * (mixd(lattice(k, o, 100000, 77), lattice(k + 1, o, 100000, 77), t) - 0.5);
      w *= 0.72;
    }
    tau *= 1 + n * (tau > 0.8 ? 0.75 : 0.95);
    shade *= 1 + n * 0.30;
    px[i * 4] = (uint8_t)clampd(shade * 246, 0, 255);
    px[i * 4 + 1] = (uint8_t)clampd(shade * 222, 0, 255);
    px[i * 4 + 2] = (uint8_t)clampd(shade * 184, 0, 255);
    px[i * 4 + 3] = (uint8_t)clampd(tau / 2.1 * 255, 0, 255);
  }
  gl_tex_data(RINGS, W, 1, 4, px);
}

float labels[32 * 4];

} // namespace

// ---- Called by the page ------------------------------------------------------------------------------------------

extern "C" {

void render_init() {
  static const char ROCKY_DEF[] = "#define ROCKY\n", EARTH_DEF[] = "#define EARTH\n", GAS_DEF[] = "#define GAS\n";
  static char sky[4000];
  int n = 0;
  for (const char *p = SKY_VS; *p; p++) sky[n++] = *p;
  sky[n] = 0;
  p_rock = program(sky, join(HEAD, ROCKY_DEF, HASH, AIR, ROCK, BODY_FS));
  p_earth = program(sky, join(HEAD, EARTH_DEF, HASH, AIR, BODY_FS));
  p_gas = program(sky, join(HEAD, GAS_DEF, HASH, AIR, BODY_FS));
  p_sun = program(sky, join(HEAD, HASH, SUN_FS));
  p_milky = program(sky, join(HEAD, MILKY_FS));
  p_star = program(STAR_VS, join(HEAD, STAR_FS));
  p_ground = program(GROUND_VS, join(HEAD, HASH, AIR, ROCK, GROUND_FS));
  p_craft = program(CRAFT_VS, join(HEAD, CRAFT_FS));
  p_depth = program(DEPTH_VS, join(HEAD, DEPTH_FS));
  p_flame = program(FLAME_VS, join(HEAD, FLAME_FS));
  p_dust = program(DUST_VS, join(HEAD, DUST_FS));
  p_line = program(LINE_VS, join(HEAD, LINE_FS));
  p_post = program(FULL_VS, join(HEAD, HASH, POST_FS));
  p_down = program(FULL_VS, join(HEAD, DOWN_FS));
  p_up = program(FULL_VS, join(HEAD, UP_FS));
}
void render_bake() {
  bake_noise();
  bake_rings();
  craft_init();
  terrain_init();
  auto dynamic = [](int &buf, int &vao, int bytes) {
    buf = gl_buffer();
    gl_buffer_data(buf, GL_ARRAY, nullptr, bytes, GL_DYNAMIC);
    vao = gl_vao();
    gl_bind_vao(vao);
  };
  dynamic(spark_buf, spark_vao, sizeof sparks);
  gl_attrib(spark_buf, 0, 4, 28, 0);
  gl_attrib(spark_buf, 1, 3, 28, 16);
  dynamic(line_buf, line_vao, sizeof line_verts);
  gl_attrib(line_buf, 0, 4, 32, 0);
  gl_attrib(line_buf, 1, 4, 32, 16);
  dynamic(dust_buf, dust_vao, sizeof dust_verts);
  gl_attrib(dust_buf, 0, 4, 20, 0);
  gl_attrib(dust_buf, 1, 1, 20, 16);
  gl_bind_vao(0);
}

// Stars: right ascension, declination (deg), magnitude, colour index. Turned into ecliptic directions here.
void set_stars(const float *p, int n) {
  float *out = line_verts; // borrowed: 7 floats a star
  if (n > LINE_MAX) n = LINE_MAX;
  const double ce = 0.917482062, se = 0.397777156;
  for (int i = 0; i < n; i++) {
    double ra = p[i * 4] * PI / 180, de = p[i * 4 + 1] * PI / 180, mag = p[i * 4 + 2], bv = clampd(p[i * 4 + 3], -0.4, 2.0);
    V e{m_cos(de) * m_cos(ra), m_cos(de) * m_sin(ra), m_sin(de)};
    float *o = out + i * 7;
    o[0] = (float)e.x;
    o[1] = (float)(ce * e.y + se * e.z);
    o[2] = (float)(-se * e.y + ce * e.z);
    o[3] = (float)(m_pow(10, -0.4 * (mag - 2.6)));
    // Ballesteros temperature, then a black-body tint, softened.
    double t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)) / 100;
    double r = t <= 66 ? 1 : 1.2929 * m_pow(t - 60, -0.1332);
    double g = t <= 66 ? clampd(0.39 * m_log(t) - 0.6318, 0, 1) : 1.1299 * m_pow(t - 60, -0.0755);
    double b = t >= 66 ? 1 : t <= 19 ? 0 : clampd(0.5432 * m_log(t - 10) - 1.1963, 0, 1);
    o[4] = (float)mixd(1, r, 0.85);
    o[5] = (float)mixd(1, g, 0.85);
    o[6] = (float)mixd(1, b, 0.85);
  }
  star_buf = gl_buffer();
  gl_buffer_data(star_buf, GL_ARRAY, out, n * 28, GL_STATIC);
  star_vao = gl_vao();
  gl_bind_vao(star_vao);
  gl_attrib(star_buf, 0, 4, 28, 0);
  gl_attrib(star_buf, 1, 3, 28, 16);
  gl_bind_vao(0);
  star_count = n;
}

void view_set(double yaw, double pitch, double dist, double fov) {
  view.yaw = yaw;
  view.pitch = clampd(pitch, -1.5, 1.5);
  view.dist = dist;
  view.fov = fov;
}
// Turn to a new focus. The old eye is remembered so the move starts where we are.
void view_go(int focus, int jump) {
  view.from_body = view.focus == CRAFT_FOCUS ? craft_body() : view.focus;
  view.from_eye = eye.pos - body_pos(view.from_body);
  view.from_back = eye.back;
  view.from_up = eye.up;
  view.focus = focus;
  view.blend = jump ? 1 : 0;
}
void view_blend(double s) { view.blend = s; }
void view_shift(double x, double y) { view.look_shift = {x, y, 0}; }
void view_shake(double s) { view.shake = s; }
// The yaw from which `focus` shows `phase` degrees of night, in the focus's own axes.
double view_sunny(int focus, double phase) {
  V x, y, z;
  focus_axes(focus, x, y, z);
  V s = sun_dir(focus_pos(focus));
  return m_atan2(dot(s, y), dot(s, x)) + phase * PI / 180;
}

void show(int path, int orbits, int frame, double m0, double m1, double m2, double ring) {
  show_path = path;
  show_orbits = orbits;
  path_frame = frame;
  marks[0] = m0;
  marks[1] = m1;
  marks[2] = m2;
  site_ring = ring;
}

// Build ground ahead of time. Returns chunks still missing.
int terrain_warm(int builds) {
  build_budget = builds;
  return missing_chunks;
}

float *label_ptr() { return labels; }

// The height the orbit should reach, drawn as a dashed ring (or two) in its plane. 0 for none.
void show_goal(double lo, double hi) {
  goal_lo = lo;
  goal_hi = hi;
}

void render(int w, int h, double px, double t, double seconds) {
  eye.w = w;
  eye.h = h;
  now_t = t;
  clock_s = seconds;
  place_eye();

  // Which ground are we over?
  ground_body = -1;
  missing_chunks = 0;
  V cam{0, 0, 0};
  for (int b : GROUNDS) {
    if (!terrain_ready_for(b)) continue;
    V c = eye.pos - body_pos(b);
    if (len(c) - body_radius(b) < (b == MOON ? 420 : 500)) {
      ground_body = b;
      cam = to_body(b, c);
    }
  }
  if (ground_body >= 0) {
    V fwd = to_body(ground_body, -eye.back);
    V sun = to_body(ground_body, sun_dir(body_pos(ground_body)));
    double half = m_sqrt(eye.tan_x * eye.tan_x + eye.tan_y * eye.tan_y) * 1.12;
    missing_chunks = terrain_update(ground_body, cam, fwd, half, sun, build_budget);
  }

  // Low Sun, dim ground: open up the exposure on the way down, as an eye would.
  ground_gain = 1;
  if (ground_body >= 0) {
    double up = dot(unit(cam), to_body(ground_body, sun_dir(body_pos(ground_body))));
    double want = (ground_body == MARS ? 1.25 : 1.55) * m_pow(clampd(up, 0.05, 1), -0.62);
    double alt = len(cam) - body_radius(ground_body);
    ground_gain = mixd(1, want, smooth(300, 20, alt));
  }

  // Stars fade next to a bright world, as they do for an eye or a camera.
  double glare = 0;
  for (int i = 0; i < N_BODIES; i++) {
    V rel = body_pos(i) - eye.pos;
    double d = len(rel), a = body_radius(i) / d;
    if (a < 0.02) continue;
    double seen_face = i == SUN ? 1 : 0.5 + 0.5 * dot(sun_dir(body_pos(i)), unit(-rel));
    glare = tmax(glare, smooth(0.02, 0.75, a) * seen_face);
  }
  double want = mixd(1.0, 0.16, glare);
  if (ground_body == MARS) {
    // A lit dusty sky hides the stars.
    double up = dot(unit(cam), to_body(MARS, sun_dir(body_pos(MARS))));
    want *= mixd(1, 1 - smooth(-0.25, -0.05, up), smooth(70, 25, len(cam) - body_radius(MARS)));
  }
  double dt = clampd(seconds - last_clock, 0, 0.2);
  light_level += (want - light_level) * clampd(dt * 2.5, 0.02, 1);

  gl_target(SCENE);
  gl_depth(0, 0);
  gl_cull(0);
  gl_clear(1, 1);
  draw_stars(px);
  if (show_orbits) draw_orbits(px);

  int order[N_BODIES];
  double far[N_BODIES];
  for (int i = 0; i < N_BODIES; i++) {
    double d = len(body_pos(i) - eye.pos);
    int j = i;
    while (j > 0 && far[j - 1] < d) {
      far[j] = far[j - 1];
      order[j] = order[j - 1];
      j--;
    }
    far[j] = d;
    order[j] = i;
  }
  for (int i : order) {
    gl_depth(0, 0);
    gl_blend(OVER);
    draw_body(i);
    if (i == ground_body) draw_landing(i, cam, {0, 0, 0});
  }
  gl_depth(0, 0);
  if (show_path) {
    draw_goal(px);
    draw_path(px);
  }
  draw_probe();

  // Sun on the screen, for the glare.
  V to = to_eye(-eye.pos);
  double sun_far = len(eye.pos);
  double gx = 0, gy = 0, gs = 0;
  if (to.z < 0) {
    gx = to.x / -to.z / eye.tan_x + view.look_shift.x;
    gy = to.y / -to.z / eye.tan_y + view.look_shift.y;
    double size = body_radius(SUN) / sun_far;
    bool out = m_abs(gx) > 1.3 || m_abs(gy) > 1.3;
    V r = unit(-eye.pos);
    double open = 1;
    for (int i = 1; i < N_BODIES; i++) {
      V c = body_pos(i) - eye.pos;
      double along = dot(c, r);
      if (along <= 0 || along > sun_far) continue;
      double off = m_sqrt(tmax(0.0, dot(c, c) - along * along)), R = body_radius(i), pen = along * size;
      double cover = smooth(R + pen, m_abs(R - pen), off) * tmin(1.0, (R / pen) * (R / pen));
      open = tmin(open, 1 - cover);
    }
    if (ground_body >= 0) {
      // Hills in front of the Sun.
      V rb = to_body(ground_body, r);
      double at = 0.01;
      for (int k = 0; k < 14; k++) {
        V p = cam + rb * at;
        double l = len(p);
        double over = (ground_height(ground_body, p * (1 / l), at * 40) * 1e-3 + body_radius(ground_body) - l) / (at * size * 2);
        open = tmin(open, clampd(0.5 - over * 0.5, 0, 1));
        at *= 1.8;
      }
    }
    gs = out ? 0 : open * smooth(0.14, 0.02, size) * smooth(1.3, 1.0, tmax(m_abs(gx), m_abs(gy)));
    if (gs > 0) gs *= 0.45 + 0.55 * smooth(0.0004, 0.004, size);
  }

  // Bloom chain.
  gl_blend(NONE);
  use(p_down);
  for (int i = 0; i < LEVELS; i++) {
    gl_target(BLOOM0 + i);
    int s = 1 << i;
    tex("uHdr", 0, i ? BLOOM + i - 1 : HDR);
    u("uStep", V{(double)s / w, (double)s / h, i ? 0.0 : 0.95});
    gl_draw(GL_TRIANGLES, 0, 3);
  }
  use(p_up);
  gl_blend(ADD);
  for (int i = LEVELS - 1; i > 0; i--) {
    gl_target(BLOOM0 + i - 1);
    int s = 2 << i;
    tex("uHdr", 0, BLOOM + i);
    u("uStep", V{(double)s / w, (double)s / h, 0.9});
    gl_draw(GL_TRIANGLES, 0, 3);
  }
  gl_blend(NONE);
  gl_target(SCREEN);
  use(p_post);
  tex("uHdr", 0, HDR);
  tex("uBloom", 1, BLOOM);
  u("uGlare", gx, gy, gs, (double)w / h);
  u("uExposure", exposure);
  u("uTime", seconds);
  gl_draw(GL_TRIANGLES, 0, 3);

  // Where things are on the screen, for the page's labels: x, y (0..1), radius in px, seen (1) hidden (0).
  auto label = [&](int slot, V p, double R) {
    V e = to_eye(p - eye.pos);
    float *o = labels + slot * 4;
    if (e.z >= 0) {
      o[3] = -1;
      return;
    }
    o[0] = (float)((e.x / -e.z / eye.tan_x + view.look_shift.x) * 0.5 + 0.5);
    o[1] = (float)(0.5 - (e.y / -e.z / eye.tan_y + view.look_shift.y) * 0.5);
    o[2] = (float)(R / len(e) / eye.pixel);
    double d = len(e);
    V r = (p - eye.pos) * (1 / d);
    bool shut = false;
    for (int i = 0; i < N_BODIES; i++) {
      V c = body_pos(i) - eye.pos;
      double along = dot(c, r), q = body_radius(i) * 0.998;
      if (along <= 0 || along > d - q * 0.5) continue;
      if (dot(c, c) - along * along < q * q) shut = true;
    }
    o[3] = shut ? 0 : 1;
  };
  for (int i = 0; i < N_BODIES; i++) label(i, body_pos(i), body_radius(i));
  if (CRAFT[37] > 0) label(20, load(CRAFT), 0.004);
  else labels[20 * 4 + 3] = -1;
  if (landing()) label(21, load(CRAFT) + load(CRAFT + 31) * 1e-3, 0.01);
  else labels[21 * 4 + 3] = -1;
  // Slots 24..31: places given in IO[120..], for the page's own markers.
  for (int k = 0; k < 8; k++) {
    if (IO[123 + k * 4] > 0) label(24 + k, load(IO + 120 + k * 4), IO[123 + k * 4]);
    else labels[(24 + k) * 4 + 3] = -1;
  }
  last_clock = seconds;
}

} // extern "C"
