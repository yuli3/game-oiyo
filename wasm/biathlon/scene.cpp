// The picture: a groomed forest trail in five kinds of light, the skier, the rival, the shooting range and the sight.
#include "models.h"
#include "shaders.h"

namespace {
// ---- Course ----
double ca, cb, range_at[2] = {-1000, -1000}, floor_at[2], bend_mid[2];
uint32_t seed;
double bend(double s) { return 5.5 * dsin(.0231 * s + ca) + 2.6 * dsin(.0517 * s + cb); }
double rise(double s) { return 1.1 * dsin(.0357 * s + cb) + .45 * dsin(.083 * s + ca); }
double sm(double a, double b, double x) {
  double t = clampt((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3 - 2 * t);
}
double height(double x, double s) {
  double u = x - bend(s), a = u < 0 ? -u : u;
  double h = rise(s) + .42 * sm(3.6, 5.6, a) + sm(6, 26, a) * (1.1 + 1.1 * dsin(x * .11 + s * .05) + .8 * dsin(x * .05 - s * .083 + 1.3)) + sm(30, 130, a) * (9 + 6 * dsin(s * .021 + x * .013 + ca));
  for (int k = 0; k < 2; k++) {
    double q = -(x - bend_mid[k]), ds = s - range_at[k];
    double w = (1 - sm(15, 27, ds < 0 ? -ds : ds)) * sm(2.6, 4.6, q);
    double f = floor_at[k] + 3.4 * sm(57.5, 62, q) + sm(62, 120, q) * 7;
    h += (f - h) * w;
  }
  return h;
}
V on_snow(double x, double s) { return {(float)x, (float)height(x, s), (float)-s}; }
void put_range(int k, double s) {
  range_at[k] = s;
  floor_at[k] = rise(s) + .1;
  bend_mid[k] = bend(s);
}
constexpr double LANE = 6.4, TARGET = 50; // the shooting line left of the trail, and the way to the plates
constexpr float UNIT = .0085f, GAP = .37f; // metres at the target for one unit of the rules; from plate to plate

// ---- Light ----
struct Day {
  V dir, sun, up, down, fog, zenith;
  float density, exposure, lamp, stars, cloud, clear, snow;
};
const Day DAYS[5] = {
    {{.55f, .36f, -.45f}, {3.1f, 2.65f, 2.1f}, {.42f, .60f, .92f}, {.42f, .46f, .55f}, {.60f, .72f, .88f}, {.09f, .24f, .60f}, .0046f, .62f, 0, 0, .22f, 1, .0f},
    {{-.6f, .5f, -.25f}, {2.5f, 2.4f, 2.25f}, {.55f, .68f, .90f}, {.46f, .50f, .57f}, {.66f, .75f, .86f}, {.20f, .36f, .62f}, .0056f, .62f, 0, 0, .55f, 1, .35f},
    {{.3f, .6f, -.5f}, {.85f, .9f, 1.0f}, {.80f, .88f, 1.0f}, {.56f, .60f, .66f}, {.70f, .76f, .84f}, {.50f, .58f, .70f}, .0118f, .70f, .0f, 0, .95f, .35f, 1.f},
    {{-.72f, .17f, -.62f}, {3.6f, 1.75f, .82f}, {.36f, .42f, .72f}, {.40f, .34f, .40f}, {.95f, .62f, .48f}, {.13f, .20f, .50f}, .0050f, .66f, .12f, .05f, .34f, 1, .0f},
    {{.35f, .5f, -.55f}, {.11f, .15f, .24f}, {.045f, .07f, .14f}, {.03f, .04f, .07f}, {.030f, .048f, .092f}, {.006f, .012f, .035f}, .0062f, 1.15f, 1, 1, .1f, 1, .22f},
};
Day day;

// ---- Programs ----
struct Prog {
  int id, vp, svp, env, m;
};
Prog sky, land, prop, person, tree, farp, depth, depth_person, depth_tree, snow, sight;
int u_inv, u_zen, u_cloud, u_at, u_flap, u_tint, u_paint, u_plate, u_miss, u_gloss, u_bones, u_mat, u_dbones, u_sway, u_portrait, u_box, u_px, u_col, u_s, u_r;
Prog program(const char *vs, const char *fs) {
  int p = gl_program(vs, fs);
  return {p, gl_loc(p, "uVP"), gl_loc(p, "uSVP"), gl_loc(p, "E"), gl_loc(p, "uM")};
}
void sampler(const Prog &p, const char *name, int unit) {
  gl_use(p.id);
  gl_u1i(gl_loc(p.id, name), unit);
}
float env[36];
M4 vp, svp;
void use(const Prog &p) {
  gl_use(p.id);
  gl_mat4(p.vp, vp.m);
  gl_mat4(p.svp, svp.m);
  gl_u4fv(p.env, env, 9);
}

// ---- Meshes that belong to the scene ----
constexpr int COLS = 72, ROWS = 120, FLAKES = 900, PUFFS = 160;
Mesh ground_mesh, far_mesh;
int snow_vao, puff_vao, puff_buf;
void ground_grid() {
  static float v[(COLS + 1) * (ROWS + 1) * 2];
  static uint16_t ix[COLS * ROWS * 6];
  int n = 0, m = 0;
  for (int r = 0; r <= ROWS; r++)
    for (int c = 0; c <= COLS; c++) {
      float t = c * 2.f / COLS - 1, q = (float)r / ROWS;
      v[n++] = t * 14 + t * t * t * 40 + t * t * t * t * t * 130;
      v[n++] = -14 + q * 60 + q * q * q * 260;
    }
  for (int r = 0; r < ROWS; r++)
    for (int c = 0; c < COLS; c++) {
      int a = r * (COLS + 1) + c, b = a + COLS + 1;
      int f[6] = {a, a + 1, b + 1, a, b + 1, b};
      for (int k : f) ix[m++] = (uint16_t)k;
    }
  ground_mesh.vao = gl_vao();
  gl_bind_vao(ground_mesh.vao);
  int vb = gl_buffer(), ib = gl_buffer();
  gl_buffer_data(vb, GL_ARRAY, v, n * 4, GL_STATIC);
  gl_attrib(vb, 0, 2, 8, 0, 0);
  gl_index(ib);
  gl_buffer_data(ib, GL_ELEMENT, ix, m * 2, GL_STATIC);
  ground_mesh.count = m;
  static const float card[8] = {-1, 0, 1, 0, 1, 1, -1, 1};
  static const uint16_t cix[6] = {0, 1, 2, 0, 2, 3};
  far_mesh.vao = gl_vao();
  gl_bind_vao(far_mesh.vao);
  vb = gl_buffer(), ib = gl_buffer();
  gl_buffer_data(vb, GL_ARRAY, card, 32, GL_STATIC);
  gl_attrib(vb, 0, 2, 8, 0, 0);
  gl_index(ib);
  gl_buffer_data(ib, GL_ELEMENT, cix, 12, GL_STATIC);
  gl_attrib(tree_instances, 4, 4, 32, 0, 1);
  gl_attrib(tree_instances, 5, 4, 32, 16, 1);
  far_mesh.count = 6;
  static float f[FLAKES * 4];
  Dice die = {5};
  for (float &x : f) x = die.next();
  snow_vao = gl_vao();
  gl_bind_vao(snow_vao);
  vb = gl_buffer();
  gl_buffer_data(vb, GL_ARRAY, f, sizeof f, GL_STATIC);
  gl_attrib(vb, 0, 4, 16, 0, 0);
  puff_vao = gl_vao();
  gl_bind_vao(puff_vao);
  puff_buf = gl_buffer();
  gl_buffer_data(puff_buf, GL_ARRAY, nullptr, PUFFS * 16, GL_DYNAMIC);
  gl_attrib(puff_buf, 0, 4, 16, 0, 0);
  gl_bind_vao(0);
}

// ---- Trees ----
struct Tree {
  float x, y, z, size, c, s, tint, kind;
};
constexpr int MAX_TREES = 1400;
Tree near_t[2][260], far_t[MAX_TREES];
int near_n[2], far_n;
bool in_view(V p, V eye, V dir, float tight) { return dot(p - eye, dir) > -4 && dot(unit(p - eye), dir) > tight; }
void plant(double at, V eye, V look, float tight, float mesh_to) {
  near_n[0] = near_n[1] = far_n = 0;
  constexpr double CELL_M = 4.6;
  int r0 = (int)__builtin_floor((at - 34) / CELL_M), r1 = r0 + 62;
  for (int r = r0; r < r1; r++)
    for (int c = -19; c <= 19; c++) {
      if (c >= -1 && c <= 1) continue;
      uint32_t h = hash2((uint32_t)(r + 4000), (uint32_t)(c + 100) ^ seed);
      double s = (r + .15 + .7 * unitf(h)) * CELL_M, u = (c + .15 + .7 * unitf(hash(h + 1)) - .5) * CELL_M;
      double au = u < 0 ? -u : u;
      if (au < 7.2 || unitf(hash(h + 2)) < .3 - .008 * au) continue;
      double x = bend(s) + u;
      bool open = false;
      for (int k = 0; k < 2; k++) {
        double ds = s - range_at[k], q = -(x - bend_mid[k]);
        ds = ds < 0 ? -ds : ds;
        if (ds < 21 && q > -13 && q < 66) open = true;
      }
      if (open) continue;
      float size = .62f + .75f * unitf(hash(h + 3)), a = unitf(hash(h + 4)) * 6.283f;
      if (au < 10) size *= .72f;
      Tree t = {(float)x, (float)height(x, s), (float)-s, size, fcos(a), fsin(a), .82f + .3f * unitf(hash(h + 5)), (float)(hash(h + 6) & 1)};
      V p = {t.x, t.y + 3, t.z};
      float d = len(p - eye);
      if (d < mesh_to) {
        int k = (int)t.kind;
        if (near_n[k] < 260) near_t[k][near_n[k]++] = t;
      } else if (far_n < MAX_TREES && in_view(p, eye, look, tight)) far_t[far_n++] = t;
    }
}
void trees(bool shadow) {
  gl_state(1, 1, 0, 0, shadow ? 0 : 1);
  use(shadow ? depth_tree : tree);
  gl_tex(0, BRANCH_SLOT);
  if (!shadow) gl_u1f(u_sway, .3f + day.snow * .8f);
  for (int k = 0; k < 2; k++) {
    if (!near_n[k]) continue;
    gl_buffer_data(tree_instances, GL_ARRAY, near_t[k], near_n[k] * 32, GL_DYNAMIC);
    gl_bind_vao(tree_mesh[k].vao);
    gl_draw_index(GL_TRIANGLES, tree_mesh[k].count, near_n[k]);
  }
  if (shadow || !far_n) return;
  use(farp);
  gl_tex(0, PORTRAIT_SLOT);
  gl_buffer_data(tree_instances, GL_ARRAY, far_t, far_n * 32, GL_DYNAMIC);
  gl_bind_vao(far_mesh.vao);
  gl_draw_index(GL_TRIANGLES, 6, far_n);
}
void portraits() {
  // Both spruces, seen from the side, for the far woods.
  gl_target(2);
  gl_clear(0, 0, 0, 0);
  gl_state(1, 1, 0, 0, 0);
  M4 keep = vp;
  for (int k = 0; k < 2; k++) {
    // x: one half of the picture each; y: 0 to 9.2 m.
    vp = {{.5f / 2.6f, 0, 0, 0, 0, 2 / 9.2f, 0, 0, 0, 0, -.1f, 0, k ? .5f : -.5f, -1 + .2f / 9.2f, 0, 1}};
    use(tree);
    gl_u1i(u_portrait, 1);
    gl_u1f(u_sway, 0);
    gl_tex(0, BRANCH_SLOT);
    Tree t = {0, 0, 0, 1, 1, 0, 1, 0};
    gl_buffer_data(tree_instances, GL_ARRAY, &t, 32, GL_DYNAMIC);
    gl_bind_vao(tree_mesh[k].vao);
    gl_draw_index(GL_TRIANGLES, tree_mesh[k].count, 1);
  }
  gl_u1i(u_portrait, 0);
  gl_mips(PORTRAIT_SLOT);
  vp = keep;
}

// ---- People ----
struct Kit {
  float c[MATS * 4];
};
Kit kit(V suit, V accent, V legs, V hat, V bib) {
  const V skin = {.62f, .39f, .29f}, dark = {.03f, .032f, .037f};
  const V all[MATS] = {suit, accent, legs, hat, skin, dark, dark, bib};
  const float gloss[MATS] = {.10f, .10f, .10f, .03f, .06f, .05f, .16f, .02f};
  Kit k;
  for (int i = 0; i < MATS; i++) k.c[i * 4] = all[i].x, k.c[i * 4 + 1] = all[i].y, k.c[i * 4 + 2] = all[i].z, k.c[i * 4 + 3] = gloss[i];
  return k;
}
Kit my_kit, rival_kit, fan_kit[6];
struct Body {
  Skeleton sk;
  const Kit *kit;
  bool gear, rifle;
  M4 gun;
};
constexpr int MAX_BODIES = 16;
Body bodies[MAX_BODIES];
int body_n;
void draw_mesh(const Mesh &m, int copies = 1) {
  gl_bind_vao(m.vao);
  gl_draw_index(GL_TRIANGLES, m.count, copies);
}
struct Thing {
  const Mesh *mesh;
  M4 at;
  V tint;
  int paint;
  float flap, gloss, sharp;
};
constexpr int MAX_THINGS = 220;
Thing things[MAX_THINGS];
int thing_n;
void place(const Mesh &m, const M4 &at, V tint = {1, 1, 1}, int paint = 0, float flap = 0, float gloss = .06f, float sharp = 20) {
  if (thing_n < MAX_THINGS) things[thing_n++] = {&m, at, tint, paint, flap, gloss, sharp};
}
M4 stand(V p, double yaw) { // yaw turns to the left, seen from above
  float c = fcos((float)yaw), s = fsin((float)yaw);
  return frame({c, 0, -s}, {0, 1, 0}, {s, 0, c}, p);
}
float plate_data[20], miss_data[20];
void all_things(bool shadow) {
  gl_state(1, 1, 0, 0, 0);
  const Prog &p = shadow ? depth : prop;
  use(p);
  if (!shadow) {
    gl_u4fv(u_plate, plate_data, 5);
    gl_u4fv(u_miss, miss_data, 5);
  }
  for (int i = 0; i < thing_n; i++) {
    const Thing &t = things[i];
    if (shadow && t.flap > 0) continue;
    gl_mat4(p.m, t.at.m);
    if (!shadow) {
      gl_u4f(u_tint, t.tint.x, t.tint.y, t.tint.z, 1);
      gl_u1i(u_paint, t.paint);
      gl_u4f(u_flap, t.flap, env[3], 0, 0);
      gl_u2f(u_gloss, t.gloss, t.sharp);
    }
    draw_mesh(*t.mesh);
  }
  const Prog &q = shadow ? depth_person : person;
  use(q);
  for (int i = 0; i < body_n; i++) {
    gl_u4fv(shadow ? u_dbones : u_bones, bodies[i].sk.rows, BONES * 3);
    if (!shadow) gl_u4fv(u_mat, bodies[i].kit->c, MATS);
    draw_mesh(person_mesh);
  }
}
Body &add_body(const Pose &p, const M4 &root, const Kit &k, bool gear, bool rifle) {
  Body &b = bodies[body_n < MAX_BODIES ? body_n++ : MAX_BODIES - 1];
  solve(p, root, b.sk);
  b.kit = &k;
  if (gear)
    for (int s = 0; s < 2; s++) {
      place(ski_mesh, b.sk.ski[s], {1, 1, 1}, 0, 0, .35f, 60);
      place(pole_mesh, b.sk.pole[s], {1, 1, 1}, 0, 0, .3f, 40);
    }
  if (rifle) place(rifle_mesh, b.sk.rifle, {1, 1, 1}, 0, 0, .25f, 40);
  return b;
}

float ease(float t) { return t * t * (3 - 2 * t); }
float fr(double x) { return (float)(x - __builtin_floor(x)); }
// One skating cycle: a push off each ski, and the poles with every push. `e` runs from a low glide to full effort.
Pose skate(double phase, float e) {
  Pose p = {};
  float g = fsin((float)(2 * PI * phase));
  float r = fr(phase * 2 + .06), push = r < .42f ? ease(r / .42f) : 1 - ease((r - .42f) / .58f);
  float crunch = fsin((float)PI * clampt(r / .55f, 0.f, 1.f));
  p.pelvis = {mixf(0, -.13f * g, e), mixf(.77f, .88f - .05f * crunch, e), mixf(.16f, .1f, e)};
  p.lean = mixf(.92f, .5f + .16f * crunch, e);
  p.bend = mixf(.42f, .2f + .3f * crunch, e);
  p.roll = -.07f * g * e;
  p.twist = .1f * g * e;
  p.look = mixf(.1f, .06f, e);
  p.elbow = {.8f, -.25f, .55f};
  for (int s = 0; s < 2; s++) {
    float side = s ? -1.f : 1.f, q = fr(phase + (s ? .5 : 0));
    float x, y, z, tilt = 0;
    if (q < .56f) { // on the snow, sliding out and back
      float t = q / .56f, u = t * t;
      x = mixf(-.02f, .46f, u), z = mixf(-.1f, .3f, t), y = .1f;
    } else {
      float t = (q - .56f) / .44f;
      x = mixf(.46f, -.02f, ease(t)), z = mixf(.3f, -.1f, ease(t)), y = .1f + .13f * fsin((float)PI * t);
      tilt = -.12f * fsin((float)PI * t);
    }
    x += .1f;
    p.foot[s] = {mixf(side * .13f, side * x, e), mixf(.1f, y, e), mixf(0, z, e)};
    p.foot_yaw[s] = side * mixf(.0f, .24f, e);
    p.foot_pitch[s] = tilt * e;
    V plant_h = {side * .2f, 1.34f, -.5f}, end = {side * .3f, .82f, .5f}, rest = {side * .17f, .98f, -.32f};
    V hand = mix(plant_h, end, push);
    hand.y -= .1f * fsin((float)PI * push) * (r < .42f ? 1.f : -.3f);
    p.hand[s] = mix(rest, hand, e);
    V dir = r < .42f ? mix(V{side * .06f, -1, .28f}, V{side * .08f, -.42f, 1}, push) : mix(V{side * .06f, -1, .28f}, V{side * .1f, -.42f, 1}, push);
    p.pole[s] = mix(V{side * .06f, -.1f, 1}, dir, e);
  }
  return p;
}
Pose upright(Dice &die, double t) {
  Pose p = {};
  float b = .012f * fsin((float)t * 1.7f + die.next() * 6), cheer = tmax(0.f, fsin((float)t * (2.f + die.next()) + die.next() * 6));
  bool wave = die.next() < .55f;
  p.pelvis = {0, .93f + b, 0};
  p.lean = .04f, p.bend = .06f, p.elbow = {.7f, -.6f, .2f};
  for (int s = 0; s < 2; s++) {
    float g = s ? -1.f : 1.f;
    p.foot[s] = {g * .13f, .1f, die.in(-.05f, .05f)};
    p.foot_yaw[s] = g * .25f;
    p.hand[s] = wave && (s || die.next() < .5f) ? V{g * (.32f + .1f * cheer), 1.55f + .25f * cheer, -.22f} : V{g * .13f, 1.08f, -.27f};
    p.pole[s] = {0, -1, 0};
  }
  return p;
}
Pose shooter(bool prone) {
  Pose p = {};
  if (prone) {
    p.pelvis = {.05f, .17f, .5f}, p.lean = 1.44f, p.bend = -.2f, p.look = .05f, p.elbow = {.6f, -.9f, 0};
    p.foot[0] = {.34f, .12f, 1.3f}, p.foot[1] = {-.26f, .12f, 1.32f};
    p.foot_yaw[0] = 1.4f, p.foot_yaw[1] = -1.4f;
    p.hand[0] = {.02f, .3f, -.25f}, p.hand[1] = {-.03f, .28f, -.62f};
  } else {
    p.pelvis = {0, .92f, 0}, p.lean = .02f, p.bend = -.05f, p.elbow = {.8f, -.5f, .1f};
    p.foot[0] = {.2f, .1f, .05f}, p.foot[1] = {-.2f, .1f, -.05f};
    p.foot_yaw[0] = .4f, p.foot_yaw[1] = -.4f;
    p.hand[0] = {.02f, 1.4f, -.2f}, p.hand[1] = {-.02f, 1.36f, -.52f};
  }
  p.pole[0] = p.pole[1] = {0, -1, 0};
  return p;
}
// The rifle held at the cheek, its barrel along the way the shooter faces.
M4 at_cheek(const M4 &root, bool prone) { return mul(root, frame({1, 0, 0}, {0, prone ? .02f : 0.f, -1}, {0, 1, prone ? .02f : 0.f}, {.02f, prone ? .33f : 1.46f, prone ? -.25f : -.22f})); }

// ---- Moving parts ----
double clock_s, phase, puff_at;
float effort, aim, flash, recoil, cam_x, blown[3];
bool fresh;
int last_shots;
struct Puff {
  V p, v;
  float life;
};
Puff puffs[PUFFS];
int puff_n;
void puff(V p, V v) { puffs[puff_n++ % PUFFS] = {p, v, 1}; }

M4 projection(float fov_y, float aspect, float n, float f) {
  float t = 1 / (fsin(fov_y / 2) / fcos(fov_y / 2));
  return {{t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0}};
}
M4 looking(V eye, V dir) {
  V z = dir * -1, x = unit(cross({0, 1, 0}, z)), y = cross(z, x);
  return {{x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1}};
}
float hud[16];
} // namespace

EXPORT float *hud_ptr() { return hud; }

EXPORT void scene_init() {
  models_init();
  ground_grid();
  sky = program(SKY_VS, SKY_FS);
  land = program(GROUND_VS, GROUND_FS);
  prop = program(PROP_VS, PROP_FS);
  person = program(PERSON_VS, PERSON_FS);
  tree = program(TREE_VS, TREE_FS);
  farp = program(FAR_VS, FAR_FS);
  depth = program(DEPTH_VS, DEPTH_FS);
  depth_person = program(DEPTH_PERSON_VS, DEPTH_FS);
  depth_tree = program(DEPTH_TREE_VS, DEPTH_TREE_FS);
  snow = program(SNOW_VS, SNOW_FS);
  sight = program(SIGHT_VS, SIGHT_FS);
}
// Once every program has linked.
EXPORT void scene_ready() {
  u_inv = gl_loc(sky.id, "uInv"), u_zen = gl_loc(sky.id, "uZen"), u_cloud = gl_loc(sky.id, "uCloud");
  u_at = gl_loc(land.id, "uAt");
  u_flap = gl_loc(prop.id, "uFlap"), u_tint = gl_loc(prop.id, "uTint"), u_paint = gl_loc(prop.id, "uPaint"), u_plate = gl_loc(prop.id, "uPlate"), u_miss = gl_loc(prop.id, "uMiss"), u_gloss = gl_loc(prop.id, "uGloss");
  u_bones = gl_loc(person.id, "uB"), u_mat = gl_loc(person.id, "uMat"), u_dbones = gl_loc(depth_person.id, "uB");
  u_sway = gl_loc(tree.id, "uSway"), u_portrait = gl_loc(tree.id, "uPortrait");
  u_box = gl_loc(snow.id, "uBox"), u_px = gl_loc(snow.id, "uPx"), u_col = gl_loc(snow.id, "uCol");
  u_s = gl_loc(sight.id, "uS"), u_r = gl_loc(sight.id, "uR");
  Prog *all[] = {&sky, &land, &prop, &person, &tree, &farp, &depth, &depth_person, &depth_tree, &snow, &sight};
  for (Prog *p : all) {
    p->vp = gl_loc(p->id, "uVP"), p->svp = gl_loc(p->id, "uSVP"), p->env = gl_loc(p->id, "E"), p->m = gl_loc(p->id, "uM");
    sampler(*p, "uShadow", 3);
    sampler(*p, "uTex", 0);
  }
  my_kit = kit({.55f, .035f, .03f}, {.8f, .8f, .82f}, {.05f, .055f, .075f}, {.6f, .05f, .04f}, {.9f, .9f, .9f});
  my_kit.c[BIB * 4 + 3] = .04f; // the shader reads this as "number 17"; everyone else wears 14
  rival_kit = kit({.02f, .11f, .36f}, {.75f, .55f, .05f}, {.03f, .05f, .13f}, {.05f, .16f, .42f}, {.85f, .7f, .1f});
  const V coat[6] = {{.35f, .08f, .1f}, {.08f, .24f, .2f}, {.5f, .33f, .06f}, {.1f, .12f, .2f}, {.42f, .4f, .37f}, {.24f, .09f, .28f}};
  for (int i = 0; i < 6; i++) fan_kit[i] = kit(coat[i], coat[i], {.06f, .06f, .08f}, coat[(i + 2) % 6], coat[i]);
  portraits();
}

/** After stage_open: a new trail, its light, and everything back at the start. */
EXPORT void scene_open() {
  seed = hash(me.st.seed + (uint32_t)me.st.index * 977);
  Dice die = {seed};
  ca = die.in(0, 6.28f), cb = die.in(0, 6.28f);
  range_at[0] = -1000, floor_at[0] = 0, bend_mid[0] = 0;
  put_range(1, me.st.leg);
  day = DAYS[me.st.chapter];
  day.dir = unit(day.dir);
  clock_s = phase = puff_at = 0;
  effort = aim = flash = recoil = 0;
  blown[0] = blown[1] = blown[2] = 0;
  for (Puff &p : puffs) p.life = 0;
  last_shots = 0;
  fresh = true;
}

EXPORT void push(int on) { me.push(on); }
EXPORT int shoot() {
  int ev = me.fire();
  if (ev) recoil = 1;
  return ev;
}
EXPORT int tick(double dt) { return me.step(dt); }

EXPORT void render(int w, int h, double dt, int still) {
  if (w < 2 || h < 2) return;
  clock_s += dt;
  float d = (float)dt, aspect = (float)w / h;
  bool shooting = me.phase == RANGE;
  // Which ranges are near: the one ahead, and the one just left.
  bool last = me.leg >= me.st.legs - 1;
  double to_end = me.st.leg - me.d, next = me.trail + to_end;
  if (!last && me.penalty <= 0 && (range_at[1] < me.trail - 1 || !shooting)) {
    if (range_at[1] < me.trail - .5) put_range(0, range_at[1]), put_range(1, next);
    else if (__builtin_fabs(range_at[1] - next) > .01) put_range(1, next);
  }
  if (last && range_at[1] < me.trail - .5 && range_at[1] > -900 && range_at[0] != range_at[1]) put_range(0, range_at[1]), range_at[1] = -1000;

  effort += ((me.pushing ? 1.f : 0.f) - effort) * (1 - (float)js_exp(-7 * dt));
  double before = phase;
  phase += dt * (me.pushing ? .62 + me.v * .035 : effort * .5);
  aim = clampt(aim + d * (shooting ? 1.9f : -2.6f), 0.f, 1.f);
  recoil *= (float)js_exp(-9 * dt);
  float gust = (float)(me.wind / 12);
  float blow = shooting ? gust : (me.st.chapter == WIND ? (me.st.k % 2 ? -.5f : .5f) : me.st.chapter == GUSTS ? .7f * fsin((float)clock_s * .5f) : .12f);
  // What the snow has drifted since the start, kept so that a change of wind never makes the flakes jump.
  blown[0] += d * (blow * 9), blown[1] -= d * (1.1f + day.snow * 1.2f), blown[2] += d * .6f;

  // ---- Camera ----
  double s = me.trail;
  double yaw = -(bend(s + 3) - bend(s - 1)) / 4;
  V me_at = on_snow(bend(s), s);
  me_at.y = (float)rise(s);
  float back = aspect < 1 ? 5.6f : 4.7f;
  double cs = s - back;
  if (fresh) cam_x = (float)bend(cs);
  cam_x += ((float)bend(cs) - cam_x) * (fresh ? 1 : 1 - (float)js_exp(-6 * dt));
  fresh = false;
  V eye = {cam_x + .35f, (float)tmax(rise(cs), rise(s)) + 1.95f, (float)-cs};
  double ahead = s + 9;
  V goal = {(float)bend(ahead), (float)rise(ahead) + (aspect < 1 ? .75f : .95f), (float)-ahead};
  V dir = unit(goal - eye);
  float fov = aspect < 1 ? 1.04f : .82f;

  int rk = shooting || range_at[1] > s - 1 ? 1 : 0;
  double R = range_at[rk];
  bool prone = me.st.chapter < STANDING;
  float a = ease(aim), tube = .8f;
  int shot = shooting ? tmin(me.shot, SHOTS - 1) : SHOTS - 1;
  V stand_at = {(float)(bend_mid[rk] - LANE), (float)floor_at[rk] + (prone ? .36f : 1.5f), (float)-R};
  V row = {(float)(bend_mid[rk] - LANE - TARGET), (float)floor_at[rk] + .95f, (float)-R};
  if (a > 0) {
    // Plates run from the shooter's left to right. Looking along -x, right is -z.
    float z = (2 - shot) * GAP;
    V mark = row + V{0, me.phase == RANGE ? (float)me.sight_y() * UNIT + recoil * .16f : .0f, z - (me.phase == RANGE ? (float)me.sight_x() * UNIT : 0.f)};
    V to = unit(mark - stand_at);
    // Turn first, then zoom: the way a shooter settles behind the sight.
    float turn_k = ease(clampt(aim * 1.7f, 0.f, 1.f)), zoom = ease(clampt(aim * 1.7f - .7f, 0.f, 1.f));
    eye = mix(eye, stand_at, turn_k);
    V flat = {dir.x, 0, dir.z};
    float from = 0, yaw_to = (float)PI / 2;
    (void)flat, (void)from;
    float yk = yaw_to * turn_k;
    V swing = {-fsin(yk), mixf(dir.y, to.y, turn_k), -fcos(yk)};
    dir = unit(mix(unit(swing), to, ease(clampt(aim * 3 - 1.6f, 0.f, 1.f))));
    float narrow = .0305f / tmin(1.f, aspect);
    fov = (float)js_exp(mixf((float)js_log(fov), (float)js_log(narrow), zoom));
  }
  float half_x = fov * aspect;
  M4 view = looking(eye, dir), proj = projection(fov, aspect, a > .97f ? 1.f : .25f, 420);
  vp = mul(proj, view);

  // ---- Light on the part that matters: round the skier, or round the plates ----
  V centre = a > .6f ? row : me_at + V{0, 1, -5};
  float reach = a > .6f ? 5 : 21;
  M4 lv = looking(centre + day.dir * 40, day.dir * -1);
  // Move the map in whole texels, so shadow edges do not crawl.
  float cell = 2 * reach / 2048;
  V lx = {lv.m[0], lv.m[4], lv.m[8]}, ly = {lv.m[1], lv.m[5], lv.m[9]};
  float sx = dot(lx, centre), sy = dot(ly, centre);
  V snap = lx * (ffloor(sx / cell) * cell - sx) + ly * (ffloor(sy / cell) * cell - sy);
  lv = looking(centre + snap + day.dir * 40, day.dir * -1);
  M4 lp = {{1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -1 / 45.f, 0, 0, 0, -45 / 45.f, 1}};
  svp = mul(lp, lv);

  const float e[36] = {eye.x, eye.y, eye.z, (float)clock_s, day.dir.x, day.dir.y, day.dir.z, day.lamp, day.sun.x, day.sun.y, day.sun.z, day.density,
    day.up.x, day.up.y, day.up.z, 0, day.down.x, day.down.y, day.down.z, 0, day.fog.x, day.fog.y, day.fog.z, day.exposure,
    (float)ca, (float)cb, (float)range_at[0], (float)range_at[1], (float)floor_at[0], (float)floor_at[1], blow, day.snow, (float)bend_mid[0], (float)bend_mid[1], 0, 0};
  for (int i = 0; i < 36; i++) env[i] = e[i];

  // ---- Who and what is out there ----
  thing_n = body_n = 0;
  M4 my_root = stand(me_at, yaw);
  if (aim < .45f) {
    Body &b = add_body(skate(phase, effort), my_root, my_kit, true, true);
    // Snow thrown up by the ski that pushes, and by the poles.
    if (me.pushing && fr(before * 2) > fr(phase * 2) && !still) {
      int side = fr(phase) < .5f ? 1 : 0;
      const M4 &k = b.sk.ski[side];
      for (int i = 0; i < 12; i++) {
        float r1 = unitf(hash2((uint32_t)puff_n, 1)), r2 = unitf(hash2((uint32_t)puff_n, 2)), r3 = unitf(hash2((uint32_t)puff_n, 3));
        V p = point(k, {0, .02f, mixf(-.6f, .6f, r1)});
        puff(p, {(side ? -1.f : 1.f) * (.3f + r2 * .8f), .35f + r3 * .8f, -(float)me.v * .35f});
      }
    }
  }
  double mine = me.leg * me.st.leg + me.d;
  Rival rv = rival_at(me.t);
  double gap = rv.course - mine;
  if (me.t > 0 || true) {
    double rs = me.t <= 0 ? 1.2 : s + gap;
    if (rv.doing == 1) {
      // At the line, two lanes along. Only shown when it is a range that we can see.
      double which = __builtin_floor(rv.course / me.st.leg + .02) * me.st.leg - mine + s;
      for (int k = 0; k < 2; k++)
        if (__builtin_fabs(range_at[k] - which) < 8) {
          M4 root = stand({(float)(bend_mid[k] - LANE + .2), (float)floor_at[k] + (prone ? .06f : 0), (float)(-range_at[k] - 2.9f)}, PI / 2);
          add_body(shooter(prone), root, rival_kit, false, false);
          place(rifle_mesh, at_cheek(root, prone), {1, 1, 1}, 0, 0, .25f, 40);
        }
    } else if (rv.doing == 0 && me.penalty <= 0 && rs > s - 7 && rs < s + 150) {
      V p = on_snow(bend(rs) + 1.75, rs);
      double ph = me.t <= 0 ? 0 : me.t * .82;
      add_body(skate(ph, me.t <= 0 ? .0f : .9f), stand(p, -(bend(rs + 3) - bend(rs - 1)) / 4), rival_kit, true, true);
    }
  }

  auto gate = [&](double at) {
    if (at < s - 12 || at > s + 170) return;
    V p = {(float)bend(at), (float)rise(at), (float)-at};
    place(arch_mesh, stand(p, -(bend(at + 2) - bend(at - 2)) / 4), {1, 1, 1}, 0, 0, .12f, 30);
  };
  gate(4.5);
  if (last && me.penalty <= 0) gate(me.trail + to_end + (me.phase == DONE ? 0 : 0));
  // Boards, lamps and red wands repeat along the way.
  const V paints[4] = {{.02f, .13f, .4f}, {.5f, .04f, .04f}, {.03f, .28f, .2f}, {.75f, .42f, .02f}};
  int k0 = (int)__builtin_floor((s - 14) / 26);
  for (int k = k0; k < k0 + 8; k++) {
    double at = k * 26 + 6;
    if (day.lamp > 0) place(lamp_mesh, stand(on_snow(bend(at) + 5.0, at), 0));
    for (int j = 0; j < 2; j++) {
      double m = at + 9 + j * 11, side = (k + j) & 1 ? 1 : -1;
      place(marker_mesh, stand(on_snow(bend(m) + side * 4.05, m), 0));
    }
  }
  auto crowd = [&](double at, double off, int n, double face, uint32_t salt) {
    for (int i = 0; i < n; i++) {
      double p = at + (i - (n - 1) * .5) * 1.15;
      if (p < s - 8 || p > s + 85) continue;
      Dice die = {hash2(salt, (uint32_t)i)};
      double y = face + die.in(-.35f, .35f);
      Pose q = upright(die, still ? 0 : clock_s);
      add_body(q, stand(on_snow(bend(p) + off + die.in(-.3f, .3f), p), y), fan_kit[(salt + i) % 6], false, false);
    }
  };
  auto boards = [&](double at, double off, int n, uint32_t salt) {
    for (int i = 0; i < n; i++) {
      double p = at + (i - (n - 1) * .5) * 3.05;
      if (p < s - 9 || p > s + 120) continue;
      double sl = (bend(p + 1) - bend(p - 1)) / 2;
      place(board_mesh, stand(on_snow(bend(p) + off, p), (off > 0 ? -PI / 2 : PI / 2) - sl), paints[(salt + i) & 3], 1, 0, .12f, 30);
    }
  };
  if (s < 40) boards(12, 4.6, 5, 0), boards(12, -4.6, 5, 2), crowd(11, 6, 5, PI / 2, seed + 3);
  if (last && me.penalty <= 0) boards(next - 8, 4.6, 6, 1), boards(next - 8, -4.6, 6, 3), crowd(next - 7, 6, 6, PI / 2, seed + 9);
  for (int k = 0; k < 2; k++) {
    if (range_at[k] < s - 40 || range_at[k] > s + 190) continue;
    double r = range_at[k], x = bend_mid[k];
    float f = (float)floor_at[k];
    if (a < .55f) {
      place(shelter_mesh, stand({(float)(x - LANE), f, (float)-r}, 0));
      boards(r, 4.6, 6, 1);
      crowd(r, 6, 6, PI / 2, seed + 21 + k);
    }
    for (int i = 0; i < 5; i++) {
      float z = (float)-r + (i - 2) * 2.9f;
      place(mat_mesh, stand({(float)(x - LANE + .2), f, z}, 0), {1, 1, 1}, 0, 0, .02f, 8);
      place(frame_mesh, stand({(float)(x - LANE - TARGET), f, z}, 0), {1, 1, 1}, i == 2 && k == rk ? 3 : 0, 0, .1f, 20);
    }
    // Wind flags, one near the line and one beside the plates.
    for (int i = 0; i < 2; i++) {
      V p = {(float)(x - LANE - (i ? TARGET + .9 : 5)), f - (i ? .62f : 0), (float)-r - (i ? .0f : 1.45f)};
      if (i) p.z += -1.12f;
      place(flagpole_mesh, stand(p, 0));
      // The cloth streams the way the wind pushes: right of the shooter is -z.
      double turnf = blow >= 0 ? PI / 2 : -PI / 2;
      place(flag_mesh, stand(p + V{0, 1.92f, 0}, turnf), {.75f, .07f, .05f}, 2, .12f + tmin(1.f, fabs1(blow) * 1.3f));
    }
  }
  for (int i = 0; i < SHOTS; i++) {
    float z = (2 - i) * GAP, slide = shooting && i == shot ? -(float)me.plate() * UNIT : 0;
    plate_data[i * 4] = z + slide, plate_data[i * 4 + 1] = .95f, plate_data[i * 4 + 2] = (float)me.radius() * UNIT;
    bool done = i < me.shot || (!shooting && aim > 0);
    plate_data[i * 4 + 3] = done && me.marks[i].hit ? 1.f : 0.f;
    miss_data[i * 4] = z - me.marks[i].x * UNIT, miss_data[i * 4 + 1] = .95f + me.marks[i].y * UNIT, miss_data[i * 4 + 2] = done && !me.marks[i].hit ? 1.f : 0.f, miss_data[i * 4 + 3] = 0;
  }

  float widest = tmax(half_x, fov);
  plant(a > .6f ? R : s, eye, dir, a > .6f ? .99f : fcos(tmin(1.5f, widest * .5f + .25f)), a > .6f ? 26.f : 46.f);

  // ---- Shadows ----
  gl_target(1);
  gl_clear(1, 1, 1, 1);
  trees(true);
  all_things(true);

  // ---- The picture ----
  gl_target(0);
  gl_clear(0, 0, 0, 1);
  gl_tex(3, SHADOW_SLOT);
  gl_state(1, 1, 0, 0, 0);
  use(land);
  gl_u2f(u_at, 0, a > .6f ? (float)R - 30 : (float)(s - (a > 0 ? 6 : 0)));
  draw_mesh(ground_mesh);
  all_things(false);
  trees(false);

  gl_state(1, 0, 0, 0, 0);
  use(sky);
  V rx = {view.m[0], view.m[4], view.m[8]}, uy = {view.m[1], view.m[5], view.m[9]};
  float ty = 1 / proj.m[5], txx = 1 / proj.m[0];
  M4 inv = {{rx.x * txx, rx.y * txx, rx.z * txx, 0, uy.x * ty, uy.y * ty, uy.z * ty, 0, 0, 0, 0, 0, dir.x, dir.y, dir.z, 1}};
  gl_mat4(u_inv, inv.m);
  gl_u4f(u_zen, day.zenith.x, day.zenith.y, day.zenith.z, day.stars);
  gl_u2f(u_cloud, day.cloud, day.clear);
  gl_bind_vao(snow_vao);
  gl_draw(GL_TRIANGLES, 0, 3);

  // ---- Snow in the air ----
  gl_state(1, 0, 1, 0, 0);
  use(snow);
  float px = (float)h / (2 * ty);
  V sc = day.up + day.sun * .3f + V{.9f, .75f, .55f} * (day.lamp * .35f);
  float most = tmax(sc.x, tmax(sc.y, sc.z));
  sc = sc * (1 / tmax(1.f, most));
  gl_u4f(u_col, sc.x, sc.y, sc.z, .85f);
  if (day.snow > 0 && a < .6f && !still) {
    gl_u4f(u_box, blown[0], blown[1], blown[2], 1);
    gl_u1f(u_px, px);
    gl_bind_vao(snow_vao);
    gl_draw(GL_POINTS, 0, (int)(FLAKES * day.snow));
  }
  static float pd[PUFFS * 4];
  int alive = 0;
  for (Puff &p : puffs) {
    if (p.life <= 0) continue;
    p.life -= d * 1.5f;
    p.v.y -= d * 2.6f;
    p.v = p.v * (1 - d * 1.6f);
    p.p = p.p + p.v * d;
    if (p.life <= 0) continue;
    float *q = pd + alive++ * 4;
    q[0] = p.p.x, q[1] = p.p.y, q[2] = p.p.z, q[3] = p.life * .55f;
  }
  if (alive && a < .4f) {
    gl_buffer_data(puff_buf, GL_ARRAY, pd, alive * 16, GL_DYNAMIC);
    gl_u4f(u_box, 0, 0, 0, 0);
    gl_u1f(u_px, px);
    gl_bind_vao(puff_vao);
    gl_draw(GL_POINTS, 0, alive);
  }

  // ---- The sight ----
  float show = ease(clampt(aim * 4 - 2.6f, 0.f, 1.f));
  if (show > 0) {
    gl_state(0, 0, 1, 0, 0);
    gl_use(sight.id);
    float shorter = tmin(1.f, aspect), unit_r = (float)me.radius() * UNIT / (TARGET * .0305f * .5f);
    gl_u4f(u_s, aspect / shorter, 1 / shorter, show, recoil);
    gl_u4f(u_r, unit_r * 1.62f, .02f, tube, 0);
    gl_bind_vao(snow_vao);
    gl_draw(GL_TRIANGLES, 0, 3);
  }
  gl_bind_vao(0);

  // ---- For the page ----
  float out[16] = {(float)me.t, (float)me.hr, (float)me.v, (float)mine, (float)rv.course, (float)rv.doing, (float)me.phase, (float)me.leg, (float)me.shot, (float)me.penalty, (float)me.wind, (float)me.hits, (float)me.misses, (float)me.stars(), me.won ? 1.f : 0.f, (float)me.range_t};
  for (int i = 0; i < 16; i++) hud[i] = out[i];
}
