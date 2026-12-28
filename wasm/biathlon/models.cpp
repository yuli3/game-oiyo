// The skier (one smooth skin grown round a skeleton), spruces, and everything that stands by the trail.
#include "models.h"

Mesh ski_mesh, pole_mesh, rifle_mesh, board_mesh, lamp_mesh, arch_mesh, shelter_mesh, mat_mesh, flag_mesh, flagpole_mesh, frame_mesh, marker_mesh;
Mesh tree_mesh[2], person_mesh;
int tree_instances;

namespace {
constexpr int MAX_V = 14000, MAX_I = 60000;
float vtx[MAX_V * 10];
uint16_t idx[MAX_I];
int nv, ni;

void reset() { nv = ni = 0; }
void put9(V p, V n, float a, float b, float c) {
  float *f = vtx + nv++ * 9;
  f[0] = p.x, f[1] = p.y, f[2] = p.z, f[3] = n.x, f[4] = n.y, f[5] = n.z, f[6] = a, f[7] = b, f[8] = c;
}
void tri(int a, int b, int c) {
  idx[ni++] = (uint16_t)a;
  idx[ni++] = (uint16_t)b;
  idx[ni++] = (uint16_t)c;
}
Mesh upload(const int *sizes, int parts) {
  int stride = 0;
  for (int i = 0; i < parts; i++) stride += sizes[i];
  Mesh m;
  m.vao = gl_vao();
  gl_bind_vao(m.vao);
  int vb = gl_buffer(), ib = gl_buffer(), at = 0;
  gl_buffer_data(vb, GL_ARRAY, vtx, nv * stride * 4, GL_STATIC);
  for (int i = 0; i < parts; i++) {
    gl_attrib(vb, i, sizes[i], stride * 4, at * 4, 0);
    at += sizes[i];
  }
  gl_index(ib);
  gl_buffer_data(ib, GL_ELEMENT, idx, ni * 2, GL_STATIC);
  gl_bind_vao(0);
  m.count = ni;
  return m;
}
constexpr int PROP[3] = {3, 3, 3}, TREE[4] = {3, 3, 2, 1}, PERSON[3] = {3, 3, 4};

// ---- Boxes and rods ----
using Col = V;
void box(V c, V h, Col col, float yaw = 0, float pitch = 0) {
  float cy = fcos(yaw), sy = fsin(yaw), cp = fcos(pitch), sp = fsin(pitch);
  auto rot = [&](V p) {
    V q = {p.x, p.y * cp - p.z * sp, p.y * sp + p.z * cp};
    return V{q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy};
  };
  for (int f = 0; f < 6; f++) {
    int ax = f / 2;
    float s = f & 1 ? -1.f : 1.f;
    V n = {ax == 0 ? s : 0, ax == 1 ? s : 0, ax == 2 ? s : 0};
    V u = ax == 0 ? V{0, 1, 0} : ax == 1 ? V{0, 0, 1} : V{1, 0, 0};
    V w = cross(n, u);
    int b = nv;
    for (int k = 0; k < 4; k++) {
      float a = k == 1 || k == 2 ? 1.f : -1.f, e = k >= 2 ? 1.f : -1.f;
      V p = n + u * a + w * e;
      put9(c + rot({p.x * h.x, p.y * h.y, p.z * h.z}), rot(n), col.x, col.y, col.z);
    }
    tri(b, b + 1, b + 2);
    tri(b, b + 2, b + 3);
  }
}
void rod(V a, V b, float ra, float rb, Col col, int sides = 8, bool caps = true) {
  V d = unit(b - a), u = unit(cross(d, fabs1(d.y) > .9f ? V{1, 0, 0} : V{0, 1, 0})), w = cross(d, u);
  int s = nv;
  for (int i = 0; i <= sides; i++) {
    float t = (float)(2 * PI * i / sides);
    V n = u * fcos(t) + w * fsin(t);
    put9(a + n * ra, n, col.x, col.y, col.z);
    put9(b + n * rb, n, col.x, col.y, col.z);
  }
  for (int i = 0; i < sides; i++) {
    int q = s + i * 2;
    tri(q, q + 1, q + 3);
    tri(q, q + 3, q + 2);
  }
  if (!caps) return;
  for (int e = 0; e < 2; e++) {
    int m = nv;
    put9(e ? b : a, e ? d : d * -1, col.x, col.y, col.z);
    for (int i = 0; i <= sides; i++) {
      float t = (float)(2 * PI * i / sides);
      put9((e ? b : a) + (u * fcos(t) + w * fsin(t)) * (e ? rb : ra), e ? d : d * -1, col.x, col.y, col.z);
    }
    for (int i = 0; i < sides; i++) tri(m, e ? m + 1 + i : m + 2 + i, e ? m + 2 + i : m + 1 + i);
  }
}
const Col BLACK = {.03f, .032f, .036f}, STEEL = {.42f, .44f, .47f}, WHITE = {.86f, .87f, .88f}, WOOD = {.34f, .2f, .1f}, RED = {.62f, .05f, .04f}, BLUE = {.03f, .16f, .42f}, YELLOW = {.85f, .55f, .04f};

void props() {
  // Ski, 1.86 m, forward is -z, the boot stands at the origin.
  reset();
  constexpr int N = 22;
  for (int i = 0; i <= N; i++) {
    float t = (float)i / N, z = mixf(.78f, -1.08f, t);
    float tip = smooth(.86f, 1, t), y = .012f + .13f * tip * tip + .02f * smooth(.06f, 0, t) - .0f;
    float w = .0215f * (1 - .75f * smooth(.93f, 1, t)) * (1 - .3f * smooth(.04f, 0, t));
    float th = .013f * (1 - .6f * tip);
    Col c = t > .8f || t < .12f ? RED : t > .42f && t < .6f ? BLACK : V{.8f, .81f, .83f};
    put9({-w, y + th, z}, {0, 1, 0}, c.x, c.y, c.z);
    put9({w, y + th, z}, {0, 1, 0}, c.x, c.y, c.z);
    put9({-w, y + th, z}, {-1, 0, 0}, .02f, .02f, .02f);
    put9({-w, y - th, z}, {-1, 0, 0}, .02f, .02f, .02f);
    put9({w, y + th, z}, {1, 0, 0}, .02f, .02f, .02f);
    put9({w, y - th, z}, {1, 0, 0}, .02f, .02f, .02f);
  }
  for (int i = 0; i < N; i++) {
    int a = i * 6, b = a + 6;
    tri(a, a + 1, b + 1), tri(a, b + 1, b);
    tri(a + 2, b + 2, b + 3), tri(a + 2, b + 3, a + 3);
    tri(a + 4, a + 5, b + 5), tri(a + 4, b + 5, b + 4);
  }
  box({0, .035f, -.05f}, {.024f, .02f, .17f}, BLACK);
  ski_mesh = upload(PROP, 3);

  // Pole, 1.46 m, from the hand down -y.
  reset();
  rod({0, .08f, 0}, {0, -.09f, 0}, .015f, .013f, BLACK);
  rod({0, -.09f, 0}, {0, -1.38f, 0}, .0085f, .0055f, {.75f, .76f, .78f}, 6);
  rod({0, -1.38f, 0}, {0, -1.46f, 0}, .005f, .002f, STEEL, 5);
  box({0, -1.375f, .02f}, {.026f, .004f, .034f}, RED);
  pole_mesh = upload(PROP, 3);

  // Rifle on the back: barrel up along +y, the stock towards the hip. The origin sits between the shoulder blades.
  reset();
  Col stock = {.46f, .26f, .11f};
  rod({0, .06f, .03f}, {0, .56f, .03f}, .012f, .0095f, BLACK, 8);
  rod({0, .52f, .03f}, {0, .57f, .03f}, .016f, .016f, BLACK, 8);
  box({0, .05f, .025f}, {.02f, .13f, .024f}, BLACK);
  box({0, .08f, .0f}, {.021f, .16f, .02f}, stock);
  box({0, -.16f, .002f}, {.02f, .09f, .03f}, stock, 0, .12f);
  box({0, -.31f, .005f}, {.021f, .08f, .055f}, stock);
  box({0, -.39f, .005f}, {.022f, .012f, .062f}, BLACK);
  box({0, .02f, .068f}, {.011f, .035f, .012f}, BLACK);
  for (int i = 0; i < 4; i++) box({0, .16f + i * .035f, -.028f}, {.012f, .011f, .012f}, {.7f, .1f, .06f});
  rifle_mesh = upload(PROP, 3);

  // A long low board beside the trail; white is painted over with the tint.
  reset();
  box({0, .42f, 0}, {1.45f, .4f, .025f}, WHITE);
  box({0, .8f, .002f}, {1.45f, .03f, .03f}, {.5f, .5f, .5f});
  for (int s = -1; s <= 1; s += 2) box({s * 1.1f, .35f, .16f}, {.02f, .42f, .02f}, STEEL, 0, .32f);
  board_mesh = upload(PROP, 3);

  reset();
  rod({0, -.4f, 0}, {0, 6.4f, 0}, .075f, .05f, {.2f, .21f, .22f});
  rod({0, 6.3f, 0}, {-.9f, 6.5f, 0}, .035f, .03f, {.2f, .21f, .22f});
  box({-.95f, 6.47f, 0}, {.26f, .05f, .16f}, {3.2f, 2.7f, 2.0f});
  lamp_mesh = upload(PROP, 3);

  // The gate over the start and the finish.
  reset();
  for (int s = -1; s <= 1; s += 2) {
    box({s * 4.6f, 2, 0}, {.42f, 2.3f, .42f}, BLUE);
    box({s * 4.6f, .5f, .43f}, {.36f, .34f, .01f}, WHITE);
  }
  box({0, 4.25f, 0}, {5.02f, .62f, .42f}, BLUE);
  for (int y = 0; y < 3; y++)
    for (int x = 0; x < 34; x++)
      box({(x - 16.5f) * .29f, 3.98f + y * .27f, .425f}, {.145f, .135f, .006f}, (x + y) & 1 ? BLACK : WHITE);
  arch_mesh = upload(PROP, 3);

  // The roofed shooting line, five lanes wide, seen from the trail.
  reset();
  for (int i = 0; i <= 5; i++) box({0, 1.35f, (i - 2.5f) * 2.9f}, {.07f, 1.45f, .07f}, WOOD);
  box({-.2f, 2.86f, 0}, {1.35f, .06f, 7.6f}, {.2f, .12f, .07f}, 0, 0);
  box({-.2f, 2.98f, 0}, {1.4f, .07f, 7.7f}, WHITE);
  for (int i = 0; i < 5; i++) {
    box({.06f, 2.62f, (i - 2) * 2.9f}, {.02f, .17f, .3f}, WHITE);
    box({.085f, 2.62f, (i - 2) * 2.9f}, {.01f, .11f, .035f + .02f * (i & 1)}, BLACK);
  }
  shelter_mesh = upload(PROP, 3);
  reset();
  box({0, .03f, 0}, {.95f, .035f, .75f}, {.05f, .2f, .12f});
  mat_mesh = upload(PROP, 3);

  // A strip of cloth, bent by the wind in the shader.
  reset();
  for (int i = 0; i <= 12; i++)
    for (int k = 0; k < 2; k++) put9({i * .075f, k * .34f, 0}, {0, 0, 1}, .9f, .9f, .9f);
  for (int i = 0; i < 12; i++) {
    int a = i * 2;
    tri(a, a + 2, a + 3), tri(a, a + 3, a + 1);
    tri(a, a + 3, a + 2), tri(a, a + 1, a + 3);
  }
  flag_mesh = upload(PROP, 3);
  reset();
  rod({0, -.3f, 0}, {0, 2.3f, 0}, .022f, .016f, WHITE);
  flagpole_mesh = upload(PROP, 3);

  // The stand that carries one row of five targets, facing +x.
  reset();
  for (int s = -1; s <= 1; s += 2) box({-.06f, .28f, s * .7f}, {.03f, .42f, .03f}, STEEL);
  box({-.05f, .95f, 0}, {.045f, .29f, .97f}, {.72f, .73f, .74f});
  box({-.02f, 1.255f, 0}, {.09f, .02f, 1.0f}, STEEL);
  box({-.03f, 1.5f, 0}, {.02f, .17f, .2f}, YELLOW);
  frame_mesh = upload(PROP, 3);

  reset();
  rod({0, -.2f, 0}, {0, 1.1f, 0}, .022f, .02f, RED, 6);
  rod({0, .9f, 0}, {0, 1.02f, 0}, .024f, .024f, WHITE, 6);
  marker_mesh = upload(PROP, 3);
}

// ---- The person ----
enum J { PELVIS, SPINE, NECK, CROWN, SH_R, SH_L, EL_R, EL_L, WR_R, WR_L, HIP_R, HIP_L, KN_R, KN_L, AN_R, AN_L, TOE_R, TOE_L, JOINTS };
const V BIND[JOINTS] = {{0, .96f, 0}, {0, 1.12f, 0}, {0, 1.5f, .015f}, {0, 1.76f, 0}, {.185f, 1.44f, .02f}, {-.185f, 1.44f, .02f}, {.4f, 1.245f, .02f}, {-.4f, 1.245f, .02f},
  {.6f, 1.065f, .02f}, {-.6f, 1.065f, .02f}, {.095f, .93f, 0}, {-.095f, .93f, 0}, {.12f, .5f, 0}, {-.12f, .5f, 0}, {.14f, .09f, .03f}, {-.14f, .09f, .03f}, {.14f, .05f, -.16f}, {-.14f, .05f, -.16f}};
const uint8_t BONE_A[BONES] = {PELVIS, SPINE, NECK, SH_R, SH_L, EL_R, EL_L, HIP_R, HIP_L, KN_R, KN_L, AN_R, AN_L};
const uint8_t BONE_B[BONES] = {SPINE, NECK, CROWN, EL_R, EL_L, WR_R, WR_L, KN_R, KN_L, AN_R, AN_L, TOE_R, TOE_L};
const int8_t PARENT[BONES] = {-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8, 9, 10};

float cone(V p, V a, V b, float ra, float rb) {
  V ba = b - a, pa = p - a;
  float h = clampt(dot(pa, ba) / dot(ba, ba), 0.f, 1.f);
  return len(pa - ba * h) - mixf(ra, rb, h);
}
float blob(V p, V c, V r) {
  V q = p - c;
  V k = {q.x / r.x, q.y / r.y, q.z / r.z}, k2 = {k.x / r.x, k.y / r.y, k.z / r.z};
  float a = len(k);
  return a < 1e-4f ? -r.x : a * (a - 1) / len(k2);
}
float melt(float a, float b, float k) {
  float h = tmax(k - fabs1(a - b), 0.f) / k;
  return tmin(a, b) - h * h * k * .25f;
}
// Distance to the flesh of one bone.
float part(int b, V p) {
  float s = b % 2 ? 1.f : -1.f; // odd bones from 3 on are the right side
  auto at = [&](float x, float y, float z) { return V{s * x, y, z}; };
  switch (b) {
    case 0: return melt(blob(p, {0, .95f, .012f}, {.165f, .13f, .115f}), melt(blob(p, {.075f, .91f, .055f}, {.095f, .1f, .09f}), blob(p, {-.075f, .91f, .055f}, {.095f, .1f, .09f}), .04f), .06f);
    case 1: return melt(blob(p, {0, 1.34f, .012f}, {.185f, .19f, .118f}), melt(blob(p, {0, 1.13f, .0f}, {.142f, .16f, .098f}), cone(p, {-.13f, 1.44f, .02f}, {.13f, 1.44f, .02f}, .062f, .062f), .06f), .09f);
    case 2: return melt(cone(p, {0, 1.47f, .02f}, {0, 1.6f, .0f}, .056f, .052f), melt(blob(p, {0, 1.675f, -.005f}, {.079f, .115f, .1f}), blob(p, {0, 1.73f, .012f}, {.092f, .075f, .108f}), .02f), .03f);
    case 3: case 4: return melt(cone(p, at(.185f, 1.44f, .02f), at(.4f, 1.245f, .02f), .062f, .044f), blob(p, at(.185f, 1.435f, .02f), {.075f, .07f, .075f}), .04f);
    case 5: case 6: return melt(cone(p, at(.4f, 1.245f, .02f), at(.6f, 1.065f, .02f), .045f, .031f), melt(blob(p, at(.655f, 1.012f, .015f), {.05f, .062f, .042f}), cone(p, at(.45f, 1.2f, .024f), at(.5f, 1.155f, .024f), .046f, .042f), .03f), .025f);
    case 7: case 8: return melt(cone(p, at(.095f, .92f, .01f), at(.12f, .5f, 0), .092f, .057f), blob(p, at(.108f, .74f, -.02f), {.083f, .19f, .08f}), .05f);
    case 9: case 10: return melt(cone(p, at(.12f, .5f, 0), at(.14f, .12f, .03f), .056f, .037f), blob(p, at(.128f, .36f, .032f), {.05f, .125f, .055f}), .04f);
    default: return melt(cone(p, at(.14f, .06f, .05f), at(.14f, .048f, -.14f), .046f, .036f), cone(p, at(.14f, .06f, .035f), at(.14f, .19f, .03f), .05f, .051f), .035f);
  }
}
float flesh(V p) {
  float d = 9;
  for (int b = 0; b < BONES; b++) {
    float q = part(b, p);
    // Legs do not melt into each other, nor arms into the body beyond the shoulder.
    d = melt(d, q, b >= 7 ? (p.y > .84f ? .045f : .012f) : .035f);
  }
  return d;
}

constexpr float CELL = .0215f;
constexpr int GX = 72, GY = 90, GZ = 24;
float field[GX * GY * GZ];
int slot_of[GX * GY * GZ];

void person() {
  reset();
  V o = {-GX * CELL / 2, -.03f, -.27f};
  auto pos = [&](int x, int y, int z) { return V{o.x + x * CELL, o.y + y * CELL, o.z + z * CELL}; };
  auto id = [](int x, int y, int z) { return (z * GY + y) * GX + x; };
  for (int z = 0; z < GZ; z++)
    for (int y = 0; y < GY; y++)
      for (int x = 0; x < GX; x++) field[id(x, y, z)] = flesh(pos(x, y, z));
  // Surface nets: one point in every cell the skin passes through, joined across the edges it crosses.
  for (int z = 0; z < GZ - 1; z++)
    for (int y = 0; y < GY - 1; y++)
      for (int x = 0; x < GX - 1; x++) {
        float c[8];
        int inside = 0;
        for (int k = 0; k < 8; k++) {
          c[k] = field[id(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2))];
          inside += c[k] < 0;
        }
        slot_of[id(x, y, z)] = -1;
        if (!inside || inside == 8) continue;
        V s = {0, 0, 0};
        int n = 0;
        for (int a = 0; a < 8; a++)
          for (int e = 1; e < 8; e <<= 1) {
            int b = a | e;
            if (b == a || (c[a] < 0) == (c[b] < 0)) continue;
            float t = c[a] / (c[a] - c[b]);
            V pa = {(float)(a & 1), (float)(a >> 1 & 1), (float)(a >> 2)}, pb = {(float)(b & 1), (float)(b >> 1 & 1), (float)(b >> 2)};
            s = s + mix(pa, pb, t);
            n++;
          }
        s = s * (1.f / n);
        V p = {o.x + (x + s.x) * CELL, o.y + (y + s.y) * CELL, o.z + (z + s.z) * CELL};
        const float E = .004f;
        V g = unit({flesh({p.x + E, p.y, p.z}) - flesh({p.x - E, p.y, p.z}), flesh({p.x, p.y + E, p.z}) - flesh({p.x, p.y - E, p.z}), flesh({p.x, p.y, p.z + E}) - flesh({p.x, p.y, p.z - E})});
        p = p - g * flesh(p);
        int best = 0;
        float d[BONES];
        for (int b = 0; b < BONES; b++) {
          d[b] = part(b, p);
          if (d[b] < d[best]) best = b;
        }
        int second = best;
        float sd = 9;
        for (int b = 0; b < BONES; b++)
          if (b != best && (PARENT[b] == best || PARENT[best] == b) && d[b] < sd) sd = d[b], second = b;
        float w = clampt(.5f + (sd - d[best]) / .09f, .5f, 1.f);
        slot_of[id(x, y, z)] = nv;
        float *f = vtx + nv++ * 10;
        f[0] = p.x, f[1] = p.y, f[2] = p.z, f[3] = g.x, f[4] = g.y, f[5] = g.z;
        f[6] = 0, f[7] = (float)best, f[8] = (float)second, f[9] = w;
      }
  auto quad = [&](int a, int b, int c, int d, bool flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tri(a, c, b), tri(a, d, c);
    else tri(a, b, c), tri(a, c, d);
  };
  for (int z = 1; z < GZ - 1; z++)
    for (int y = 1; y < GY - 1; y++)
      for (int x = 1; x < GX - 1; x++) {
        bool in = field[id(x, y, z)] < 0;
        if (in != (field[id(x + 1, y, z)] < 0)) quad(slot_of[id(x, y - 1, z - 1)], slot_of[id(x, y, z - 1)], slot_of[id(x, y, z)], slot_of[id(x, y - 1, z)], !in);
        if (in != (field[id(x, y + 1, z)] < 0)) quad(slot_of[id(x - 1, y, z - 1)], slot_of[id(x - 1, y, z)], slot_of[id(x, y, z)], slot_of[id(x, y, z - 1)], !in);
        if (in != (field[id(x, y, z + 1)] < 0)) quad(slot_of[id(x - 1, y - 1, z)], slot_of[id(x, y - 1, z)], slot_of[id(x, y, z)], slot_of[id(x - 1, y, z)], !in);
      }
  person_mesh = upload(PERSON, 3);
}

M4 basis(V a, V b, V ref) {
  V y = unit(b - a), z = unit(ref - y * dot(ref, y));
  return frame(cross(y, z), y, z, a);
}
V bind_ref(int b) { return b >= 11 ? V{0, 1, 0} : b >= 3 && b <= 6 ? V{0, 0, 1} : V{0, 0, -1}; }
// Undo a frame made of unit vectors.
M4 inverse(const M4 &m) {
  M4 r = {{m.m[0], m.m[4], m.m[8], 0, m.m[1], m.m[5], m.m[9], 0, m.m[2], m.m[6], m.m[10], 0, 0, 0, 0, 1}};
  V o = turn(r, {m.m[12], m.m[13], m.m[14]});
  r.m[12] = -o.x, r.m[13] = -o.y, r.m[14] = -o.z;
  return r;
}
M4 unbind[BONES];

V bend_at(V a, V &c, float l1, float l2, V toward) {
  V d = c - a;
  float L = len(d), most = (l1 + l2) * .999f;
  if (L > most) {
    c = a + d * (most / L);
    d = c - a;
    L = most;
  }
  V u = unit(d), side = unit(toward - u * dot(toward, u));
  float x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = fsqrt(tmax(0.f, l1 * l1 - x * x));
  return a + u * x + side * h;
}

// ---- Spruce ----
constexpr int TS = 256;
uint8_t tex[TS * TS * 4 * 1];
void dab(float x, float y, float r, float g, float b, float a) {
  int xi = (int)x, yi = (int)y;
  if (xi < 0 || yi < 0 || xi >= TS || yi >= TS) return;
  uint8_t *p = tex + (yi * TS + xi) * 4;
  p[0] = (uint8_t)(clampt(r, 0.f, 1.f) * 255), p[1] = (uint8_t)(clampt(g, 0.f, 1.f) * 255), p[2] = (uint8_t)(clampt(b, 0.f, 1.f) * 255), p[3] = (uint8_t)(a * 255);
}
void branch_picture() {
  for (int i = 0; i < TS * TS; i++) tex[i * 4] = 46, tex[i * 4 + 1] = 60, tex[i * 4 + 2] = 48, tex[i * 4 + 3] = 0;
  Dice die = {77};
  auto needles = [&](float x, float y, float dx, float dy, float shade, float size) {
    for (int s = -1; s <= 1; s += 2) {
      float a = die.in(.55f, .95f) * s, c = fcos(a), n = fsin(a), nx = dx * c - dy * n, ny = dx * n + dy * c, L = die.in(6, 11) * size;
      float g = shade * die.in(.75f, 1.2f);
      for (float t = 0; t < L; t += .6f) dab(x + nx * t, y + ny * t, .17f * g + .02f, .29f * g + .03f, .17f * g + .02f, 1);
    }
  };
  auto snow = [&](float x, float y, float r) {
    for (float j = -r; j <= r; j++)
      for (float i = -r; i <= r; i++) {
        float q = (i * i + j * j) / (r * r);
        if (q > 1 || (q > .55f && die.next() < .4f)) continue;
        float l = .97f - .16f * smooth(-r, r, j) - .06f * die.next();
        dab(x + i, y + j, l * .955f, l * .975f, l, 1);
      }
  };
  auto width = [](float u) { return 118 * smooth(-.12f, .22f, u) * (1 - .82f * u); };
  for (int pass = 0; pass < 2; pass++)
    for (float u = .02f; u < .97f; u += .026f) {
      float x0 = u * TS, y0 = TS / 2.f + 3 * fsin(u * 9);
      for (float t = 0; t < 1; t += .1f) dab(x0 + t * 7, y0, .25f, .17f, .12f, 1), dab(x0 + t * 7, y0 + 1, .19f, .13f, .1f, 1);
      for (int s = -1; s <= 1; s += 2) {
        float L = width(u) * die.in(.72f, 1.05f), a = die.in(.72f, 1.0f), dx = fcos(a), dy = fsin(a) * s;
        float shade = pass ? die.in(.95f, 1.35f) : die.in(.5f, .8f);
        for (float t = 0; t < L; t += 2.1f) needles(x0 + dx * t, y0 + dy * t + t * t * .0006f, dx, dy, shade * (.75f + .4f * t / L), 1 - .35f * t / L);
        if (pass && die.next() < .62f) {
          float from = die.in(.1f, .5f) * L, to = tmin(L, from + die.in(.2f, .55f) * L);
          for (float t = from; t < to; t += 3) snow(x0 + dx * t + die.in(-1, 1), y0 + dy * t + die.in(-2, 1), die.in(2.2f, 5.2f) * (1 - .4f * t / L));
        }
      }
      if (pass && die.next() < .7f) snow(x0, y0 - 2, die.in(3, 6.5f));
    }
  gl_tex_data(BRANCH_SLOT, TS, TS, tex);
}
void leaf4(V p, V n, float u, float v, float shade) { // tree vertex
  float *f = vtx + nv++ * 9;
  f[0] = p.x, f[1] = p.y, f[2] = p.z, f[3] = n.x, f[4] = n.y, f[5] = n.z, f[6] = u, f[7] = v, f[8] = shade;
}
void spruce(int kind) {
  reset();
  Dice die = {kind ? 991U : 313U};
  float R0 = kind ? TREE_R : TREE_R * .76f;
  // Trunk: uv outside the picture means bark.
  for (int i = 0; i <= 7; i++) {
    float t = (float)(2 * PI * i / 7);
    V n = {fcos(t), 0, fsin(t)};
    leaf4(n * .17f + V{0, -.6f, 0}, n, -1, 0, .7f);
    leaf4(n * .02f + V{0, 8.6f, 0}, n, -1, 1, .5f);
  }
  for (int i = 0; i < 7; i++) tri(i * 2, i * 2 + 1, i * 2 + 3), tri(i * 2, i * 2 + 3, i * 2 + 2);
  const int rows = 19;
  for (int w = 0; w < rows; w++) {
    float t = (float)w / (rows - 1), y0 = mixf(.75f, 8.35f, fsqrt(t) * .35f + t * .65f);
    float r0 = R0 * (1 - .93f * (y0 / TREE_H)) + .07f;
    int n = t > .8f ? 5 : 7;
    for (int k = 0; k < n; k++) {
      float a = (float)(2 * PI) * (k + die.in(-.3f, .3f)) / n + w * 1.1f, r = r0 * die.in(.72f, 1.12f), droop = die.in(.18f, .34f) * (1 - .5f * t);
      V out = {fcos(a), 0, fsin(a)}, side = {-out.z, 0, out.x};
      float half = r * .42f + .1f, tilt = die.in(-.35f, .35f), y = y0 + die.in(-.13f, .13f);
      for (int c = 0; c < 2; c++) {
        // One card lies along the branch, one hangs from it.
        V across = c ? unit(V{side.x * .25f, -1, side.z * .25f}) : unit(side + V{0, tilt, 0});
        float h = c ? half * .62f : half;
        int b = nv;
        for (int s = 0; s < 3; s++) {
          float q = s * .5f;
          V p = out * (r * q) + V{0, y - droop * r * (q * 1.5f - q * q * .55f), 0};
          for (int e = 0; e < 2; e++) {
            float g = e ? 1.f : -1.f;
            V at = p + across * (h * (c ? (e ? 1.f : -.12f) : g));
            V nn = unit(out * (.35f + q) + V{0, c ? .55f : 1.f, 0} + across * (.25f * g));
            leaf4(at, nn, .01f + q * .97f, c ? (e ? .99f : .42f) : .5f + g * .49f, (.28f + .72f * q) * (.75f + .25f * t));
          }
        }
        for (int s = 0; s < 2; s++) tri(b + s * 2, b + s * 2 + 1, b + s * 2 + 3), tri(b + s * 2, b + s * 2 + 3, b + s * 2 + 2);
      }
    }
  }
  for (int c = 0; c < 3; c++) { // the leader at the top
    float a = c * 1.047f;
    V side = {fcos(a), 0, fsin(a)};
    int b = nv;
    leaf4({-side.x * .2f, 8.0f, -side.z * .2f}, {0, 1, 0}, .5f, .2f, 1);
    leaf4({side.x * .2f, 8.0f, side.z * .2f}, {0, 1, 0}, .5f, .8f, 1);
    leaf4({side.x * .03f, 9, side.z * .03f}, {0, 1, 0}, .99f, .54f, 1);
    leaf4({-side.x * .03f, 9, -side.z * .03f}, {0, 1, 0}, .99f, .46f, 1);
    tri(b, b + 1, b + 2), tri(b, b + 2, b + 3);
  }
  tree_mesh[kind] = upload(TREE, 4);
  gl_bind_vao(tree_mesh[kind].vao);
  gl_attrib(tree_instances, 4, 4, 32, 0, 1);
  gl_attrib(tree_instances, 5, 4, 32, 16, 1);
  gl_bind_vao(0);
}
} // namespace

void solve(const Pose &p, const M4 &root, Skeleton &out) {
  V j[JOINTS];
  auto up = [&](float a) { return unit(V{fsin(p.roll), fcos(a), -fsin(a)}); };
  V u1 = up(p.lean), u2 = up(p.lean + p.bend), u3 = up((p.lean + p.bend) * .3f - p.look);
  V right = unit(V{fcos(p.twist) * fcos(p.roll), -fsin(p.roll), -fsin(p.twist)});
  V hips = unit(V{fcos(p.roll * .5f), -fsin(p.roll * .5f), 0});
  j[PELVIS] = p.pelvis;
  j[SPINE] = p.pelvis + u1 * .16f;
  j[NECK] = j[SPINE] + u2 * .38f;
  j[CROWN] = j[NECK] + u3 * .26f;
  V front = cross(u2, right); // out of the chest
  for (int s = 0; s < 2; s++) {
    float g = s ? -1.f : 1.f;
    j[SH_R + s] = j[NECK] + right * (g * .185f) - u2 * .06f;
    j[HIP_R + s] = p.pelvis + hips * (g * .095f) - u1 * .03f;
    j[WR_R + s] = p.hand[s];
    j[EL_R + s] = bend_at(j[SH_R + s], j[WR_R + s], .29f, .27f, {p.elbow.x * g, p.elbow.y, p.elbow.z});
    j[AN_R + s] = p.foot[s];
    j[KN_R + s] = bend_at(j[HIP_R + s], j[AN_R + s], .431f, .4117f, {g * .22f, .1f, -1});
    float y = p.foot_yaw[s], q = p.foot_pitch[s];
    j[TOE_R + s] = j[AN_R + s] + V{fsin(y) * fcos(q), -fsin(q) - .2f, -fcos(y) * fcos(q)} * .19f;
  }
  for (int b = 0; b < BONES; b++) {
    V a = j[BONE_A[b]], c = j[BONE_B[b]], ref;
    if (b == 0) ref = cross(u1, hips);
    else if (b == 1) ref = front;
    else if (b == 2) ref = cross(u3, V{1, 0, 0});
    else if (b <= 6) {
      int s = (b - 3) & 1;
      ref = j[EL_R + s] - (j[SH_R + s] + j[WR_R + s]) * .5f;
    } else if (b <= 10) {
      int s = (b - 7) & 1;
      ref = j[KN_R + s] - (j[HIP_R + s] + j[AN_R + s]) * .5f + V{0, 0, -.02f};
    } else ref = {0, 1, 0};
    out.bone[b] = mul(root, mul(basis(a, c, ref), unbind[b]));
    for (int r = 0; r < 3; r++)
      for (int c2 = 0; c2 < 4; c2++) out.rows[b * 12 + r * 4 + c2] = out.bone[b].m[c2 * 4 + r];
  }
  for (int s = 0; s < 2; s++) {
    float y = p.foot_yaw[s], q = p.foot_pitch[s];
    V z = unit(V{-fsin(y) * fcos(q), fsin(q), fcos(y) * fcos(q)}), x = unit(cross(V{0, 1, 0}, z)), yy = cross(z, x);
    out.ski[s] = mul(root, frame(x, yy, z, j[AN_R + s] - yy * .1f));
    V dir = unit(p.pole[s]) * -1, px = unit(cross(dir, V{0, 0, 1})), pz = cross(px, dir);
    V hand = j[WR_R + s] + unit(j[WR_R + s] - j[EL_R + s]) * .07f;
    out.pole[s] = mul(root, frame(px, dir, pz, hand));
  }
  V back = front * -1;
  out.rifle = mul(root, frame(cross(u2, back), u2, back, j[SPINE] + u2 * .24f + back * .125f));
}

void models_init() {
  for (int b = 0; b < BONES; b++) unbind[b] = inverse(basis(BIND[BONE_A[b]], BIND[BONE_B[b]], bind_ref(b)));
  tree_instances = gl_buffer();
  branch_picture();
  spruce(0);
  spruce(1);
  props();
  person();
}
