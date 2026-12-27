// The two machines, built from plain solids at start-up. Metres; z is up (thrust), x forward.
#include "core.h"

namespace {
constexpr int MAX = 26000;
float buf[MAX * 8];
int count = 0;
int vao[4], first_count[4];

enum Mat { GOLD, WHITE, DARK, CELL, ALU, NOZZLE, BLACK, GLASS, RED };

void vert(V p, V n, int m, double ao) {
  if (count >= MAX) return;
  float *o = buf + count++ * 8;
  o[0] = (float)p.x;
  o[1] = (float)p.y;
  o[2] = (float)p.z;
  o[3] = (float)n.x;
  o[4] = (float)n.y;
  o[5] = (float)n.z;
  o[6] = (float)m;
  o[7] = (float)ao;
}
void quad(V a, V b, V c, V d, int m, double ao = 1) {
  V n = unit(cross(b - a, c - a));
  vert(a, n, m, ao);
  vert(b, n, m, ao);
  vert(c, n, m, ao);
  vert(a, n, m, ao);
  vert(c, n, m, ao);
  vert(d, n, m, ao);
}
struct Frame {
  V o, x, y, z;
  V at(double a, double b, double c) const { return o + x * a + y * b + z * c; }
};
const Frame WORLD_FRAME{{0, 0, 0}, {1, 0, 0}, {0, 1, 0}, {0, 0, 1}};

void box(const Frame &f, V lo, V hi, int m, double ao = 1) {
  auto p = [&](int i) { return f.at(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z); };
  quad(p(0), p(2), p(3), p(1), m, ao);
  quad(p(4), p(5), p(7), p(6), m, ao);
  quad(p(0), p(1), p(5), p(4), m, ao);
  quad(p(2), p(6), p(7), p(3), m, ao);
  quad(p(0), p(4), p(6), p(2), m, ao);
  quad(p(1), p(3), p(7), p(5), m, ao);
}
// Turned solid between two rings. `flat_faces` keeps a prism look.
void ring(const Frame &f, double z0, double r0, double z1, double r1, int seg, int m, double ao = 1, bool flat_faces = false, double turn = 0) {
  for (int i = 0; i < seg; i++) {
    double a = (i + turn) * 2 * PI / seg, b = (i + 1 + turn) * 2 * PI / seg;
    V ca = f.x * m_cos(a) + f.y * m_sin(a), cb = f.x * m_cos(b) + f.y * m_sin(b);
    V p0 = f.o + ca * r0 + f.z * z0, p1 = f.o + cb * r0 + f.z * z0, p2 = f.o + cb * r1 + f.z * z1, p3 = f.o + ca * r1 + f.z * z1;
    if (flat_faces) {
      quad(p0, p1, p2, p3, m, ao);
      continue;
    }
    double dz = z1 - z0, dr = r1 - r0, l = m_sqrt(dz * dz + dr * dr);
    if (l < 1e-9) l = 1;
    V na = unit(ca * (dz / l) - f.z * (dr / l)), nb = unit(cb * (dz / l) - f.z * (dr / l));
    vert(p0, na, m, ao);
    vert(p1, nb, m, ao);
    vert(p2, nb, m, ao);
    vert(p0, na, m, ao);
    vert(p2, nb, m, ao);
    vert(p3, na, m, ao);
  }
}
void disc(const Frame &f, double z, double r, int seg, int m, double ao = 1, double turn = 0) {
  for (int i = 0; i < seg; i++) {
    double a = (i + turn) * 2 * PI / seg, b = (i + 1 + turn) * 2 * PI / seg;
    vert(f.at(0, 0, z), f.z, m, ao);
    vert(f.at(m_cos(a) * r, m_sin(a) * r, z), f.z, m, ao);
    vert(f.at(m_cos(b) * r, m_sin(b) * r, z), f.z, m, ao);
  }
}
Frame along(V a, V b) {
  V z = unit(b - a);
  V x = unit(cross(m_abs(z.z) > 0.9 ? V{1, 0, 0} : V{0, 0, 1}, z));
  return {a, x, cross(z, x), z};
}
void rod(V a, V b, double r, int m, double ao = 1) { ring(along(a, b), 0, r, len(b - a), r, 8, m, ao); }
void ball(V c, double r, int m, int seg = 14) {
  for (int j = 0; j < seg / 2; j++) {
    double a = -PI / 2 + j * 2 * PI / seg, b = a + 2 * PI / seg;
    for (int i = 0; i < seg; i++) {
      double u = i * 2 * PI / seg, v = u + 2 * PI / seg;
      auto p = [&](double la, double lo) { return V{m_cos(la) * m_cos(lo), m_cos(la) * m_sin(lo), m_sin(la)}; };
      V q[4] = {p(a, u), p(a, v), p(b, v), p(b, u)};
      int order[6] = {0, 1, 2, 0, 2, 3};
      for (int k : order) vert(c + q[k] * r, q[k], m, 1);
    }
  }
}
void dish(V c, V dir, double r, int m) {
  Frame f = along(c, c + dir);
  double z0 = 0, r0 = 0;
  for (int i = 1; i <= 6; i++) {
    double r1 = r * i / 6, z1 = r1 * r1 / (r * 1.7);
    ring(f, z0, r0, z1, r1, 28, m);
    z0 = z1;
    r0 = r1;
  }
  rod(c, c + unit(dir) * (r * 0.72), 0.03, DARK);
  ball(c + unit(dir) * (r * 0.72), r * 0.09, DARK, 8);
  for (int i = 0; i < 3; i++) {
    double a = i * 2 * PI / 3;
    rod(f.at(m_cos(a) * r * 0.8, m_sin(a) * r * 0.8, r * 0.37), c + unit(dir) * (r * 0.72), 0.015, DARK);
  }
}
void thrusters(V c, double yaw) {
  V o{m_cos(yaw), m_sin(yaw), 0}, s{-m_sin(yaw), m_cos(yaw), 0}, z{0, 0, 1};
  box({c, o, s, z}, {-0.12, -0.12, -0.12}, {0.12, 0.12, 0.12}, ALU);
  V dirs[4] = {o, s, -s, z};
  for (V d : dirs) ring(along(c + d * 0.1, c + d * 0.4), 0, 0.03, 0.24, 0.10, 10, NOZZLE);
  ring(along(c - z * 0.1, c - z * 0.4), 0, 0.03, 0.24, 0.10, 10, NOZZLE);
}

// After the Apollo lunar module: eight-sided foil base on four legs, angular cabin on top. Origin: 3.4 m over the feet.
void eagle() {
  Frame f = WORLD_FRAME;
  double turn = 0.5;
  // Base.
  ring(f, -1.55, 2.15, 0.05, 2.15, 8, GOLD, 0.9, true, turn);
  disc(f, 0.05, 2.15, 8, BLACK, 0.8, turn);
  Frame under{{0, 0, 0}, {1, 0, 0}, {0, -1, 0}, {0, 0, -1}};
  disc(under, 1.55, 2.15, 8, BLACK, 0.4, turn);
  for (int i = 0; i < 8; i++) {
    double a = (i + 0.5) * PI / 4;
    V p{m_cos(a) * 2.17, m_sin(a) * 2.17, 0};
    rod({p.x, p.y, -1.55}, {p.x, p.y, 0.05}, 0.045, i & 1 ? GOLD : BLACK);
  }
  for (int i = 0; i < 4; i++) {
    double a = i * PI / 2 + PI / 4;
    Frame b{{m_cos(a) * 2.0, m_sin(a) * 2.0, -0.75}, {m_cos(a), m_sin(a), 0}, {-m_sin(a), m_cos(a), 0}, {0, 0, 1}};
    box(b, {-0.1, -0.62, -0.55}, {0.09, 0.62, 0.6}, i == 1 ? WHITE : i == 2 ? BLACK : GOLD, 0.9);
  }
  // Engine bell.
  ring(f, -1.55, 0.28, -1.9, 0.42, 24, NOZZLE, 0.7);
  ring(f, -1.9, 0.42, -2.55, 0.74, 24, NOZZLE, 0.7);
  // Legs with foil sleeves, braces and pads.
  for (int i = 0; i < 4; i++) {
    double a = i * PI / 2;
    V o{m_cos(a), m_sin(a), 0}, s{-m_sin(a), m_cos(a), 0};
    V hip = o * 2.25 + V{0, 0, -0.1}, foot = o * 4.2 + V{0, 0, -3.2}, knee = hip + (foot - hip) * 0.58;
    rod(hip, knee, 0.13, GOLD);
    rod(knee, foot, 0.085, ALU);
    rod(o * 1.95 + s * 0.85 + V{0, 0, -1.45}, knee, 0.055, GOLD);
    rod(o * 1.95 - s * 0.85 + V{0, 0, -1.45}, knee, 0.055, GOLD);
    rod(o * 2.05 + s * 0.8 + V{0, 0, 0}, hip + (foot - hip) * 0.3, 0.045, BLACK);
    rod(o * 2.05 - s * 0.8 + V{0, 0, 0}, hip + (foot - hip) * 0.3, 0.045, BLACK);
    Frame pad{foot, {1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
    ring(pad, -0.2, 0.30, 0.0, 0.47, 22, GOLD);
    disc(pad, -0.06, 0.45, 22, GOLD);
    if (i == 0) {
      // Ladder and porch.
      for (int k = 0; k < 9; k++) {
        V c = hip + (foot - hip) * (0.06 + k * 0.066) + V{0.14, 0, 0.1};
        rod(c + s * 0.24, c - s * 0.24, 0.018, ALU);
      }
      V t = hip + (foot - hip) * 0.02 + V{0.14, 0, 0.1}, u = hip + (foot - hip) * 0.62 + V{0.14, 0, 0.1};
      rod(t + s * 0.24, u + s * 0.24, 0.022, ALU);
      rod(t - s * 0.24, u - s * 0.24, 0.022, ALU);
      box(f, {2.05, -0.42, 0.02}, {2.85, 0.42, 0.08}, ALU);
    }
  }
  // Cabin: a drum lying across, with a faceted face.
  Frame drum{{-0.25, -1.17, 1.45}, {1, 0, 0}, {0, 0, 1}, {0, 1, 0}};
  ring(drum, 0, 1.17, 2.34, 1.17, 28, ALU);
  Frame dl{{-0.25, -1.17, 1.45}, {1, 0, 0}, {0, 0, -1}, {0, -1, 0}};
  disc(dl, 0, 1.17, 28, ALU);
  Frame dr{{-0.25, 1.17, 1.45}, {1, 0, 0}, {0, 0, 1}, {0, 1, 0}};
  disc(dr, 0, 1.17, 28, ALU);
  V a0{1.42, -0.62, 0.32}, a1{1.42, 0.62, 0.32}, b0{1.55, -0.62, 1.35}, b1{1.55, 0.62, 1.35}, c0{1.05, -0.62, 2.45}, c1{1.05, 0.62, 2.45};
  V d0{0.55, -1.2, 0.35}, d1{0.55, 1.2, 0.35}, e0{0.62, -1.25, 1.35}, e1{0.62, 1.25, 1.35}, g0{0.35, -1.0, 2.5}, g1{0.35, 1.0, 2.5};
  quad(a0, a1, b1, b0, ALU);
  quad(b0, b1, c1, c0, WHITE);
  quad(d0, a0, b0, e0, ALU);
  quad(a1, d1, e1, b1, ALU);
  quad(e0, b0, c0, g0, BLACK);
  quad(b1, e1, g1, c1, BLACK);
  quad(c0, c1, g1, g0, ALU);
  quad(d0, d1, a1, a0, BLACK);
  // Triangular windows and the square hatch.
  auto pane = [&](double s) {
    V p{1.50, s * 0.60, 1.55}, q{1.22, s * 0.60, 2.15}, r{0.98, s * 0.93, 1.62};
    V n{0.03, s * 0.02, 0.01};
    p = p + n;
    q = q + n;
    r = r + n;
    V nn = unit(cross(q - p, r - p));
    vert(p, nn, GLASS, 1);
    vert(q, nn, GLASS, 1);
    vert(r, nn, GLASS, 1);
  };
  pane(1);
  pane(-1);
  box(f, {1.44, -0.4, 0.38}, {1.52, 0.4, 1.12}, BLACK);
  // Rear bay, tanks, docking tunnel.
  box(f, {-2.0, -0.95, 0.45}, {-1.2, 0.95, 2.25}, WHITE);
  ball({-0.35, 1.72, 0.95}, 0.62, GOLD, 18);
  ball({-0.35, -1.72, 0.95}, 0.62, GOLD, 18);
  box(f, {-1.2, -1.35, 0.06}, {0.9, 1.35, 0.42}, BLACK, 0.7);
  Frame tun{{-0.1, 0, 2.55}, {1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
  ring(tun, -0.1, 0.46, 0.28, 0.42, 22, ALU);
  disc(tun, 0.28, 0.42, 22, DARK);
  thrusters({0.95, 1.75, 1.45}, PI / 4);
  thrusters({0.95, -1.75, 1.45}, -PI / 4);
  thrusters({-1.55, 1.65, 1.45}, 3 * PI / 4);
  thrusters({-1.55, -1.65, 1.45}, -3 * PI / 4);
  for (int s = -1; s <= 1; s += 2) {
    rod({0.5, s * 1.1, 1.3}, {0.95, s * 1.7, 1.45}, 0.04, ALU);
    rod({-1.2, s * 1.0, 1.3}, {-1.55, s * 1.6, 1.45}, 0.04, ALU);
  }
  rod({0.2, 0.9, 2.4}, {0.45, 1.25, 3.25}, 0.03, ALU);
  dish({0.45, 1.25, 3.25}, {0.7, 0.3, 0.6}, 0.36, WHITE);
  rod({0.9, 0, 2.45}, {1.05, 0, 3.0}, 0.03, ALU);
  dish({1.05, 0, 3.0}, {0.9, 0, 0.35}, 0.30, GOLD);
}

// A deep-space probe: foil bus, big dish, two solar wings, engine at the back. z is forward along the motion.
void probe() {
  Frame f = WORLD_FRAME;
  ring(f, -1.5, 1.05, 1.0, 1.05, 8, GOLD, 1, true, 0.5);
  disc(f, 1.0, 1.05, 8, WHITE, 1, 0.5);
  Frame back{{0, 0, 0}, {1, 0, 0}, {0, -1, 0}, {0, 0, -1}};
  disc(back, 1.5, 1.05, 8, BLACK, 1, 0.5);
  for (int i = 0; i < 8; i++) {
    double a = (i + 0.5) * PI / 4;
    rod({m_cos(a) * 1.06, m_sin(a) * 1.06, -1.5}, {m_cos(a) * 1.06, m_sin(a) * 1.06, 1.0}, 0.04, ALU);
  }
  for (int i = 0; i < 4; i++) {
    double a = i * PI / 2 + PI / 4;
    Frame b{{m_cos(a) * 1.0, m_sin(a) * 1.0, -0.2 + 0.35 * (i & 1)}, {m_cos(a), m_sin(a), 0}, {-m_sin(a), m_cos(a), 0}, {0, 0, 1}};
    box(b, {-0.05, -0.32, -0.45}, {0.16, 0.32, 0.4}, i & 1 ? WHITE : ALU);
  }
  dish({0, 0, 1.05}, {0, 0, 1}, 1.75, WHITE);
  ring(f, -1.5, 0.22, -1.75, 0.3, 24, DARK);
  ring(f, -1.75, 0.18, -2.5, 0.62, 28, NOZZLE, 0.8);
  for (int s = -1; s <= 1; s += 2) {
    V y{0, (double)s, 0};
    rod(y * 1.0, y * 2.0, 0.07, ALU);
    for (int k = 0; k < 3; k++) {
      double a = 2.05 + k * 2.12;
      Frame w{{0, 0, 0}, {0, 0, 1}, y, {(double)-s, 0, 0}};
      box(w, {-0.95, a, -0.025}, {0.95, a + 2.0, 0.025}, CELL);
      box(w, {-1.0, a - 0.05, -0.035}, {1.0, a, 0.035}, ALU);
    }
  }
  rod({1.0, 0, -0.6}, {3.6, 0.6, -0.9}, 0.03, WHITE);
  box({{3.6, 0.6, -0.9}, {1, 0, 0}, {0, 1, 0}, {0, 0, 1}}, {-0.12, -0.12, -0.12}, {0.12, 0.12, 0.12}, GOLD);
  for (int i = 0; i < 4; i++) thrusters({m_cos(i * PI / 2) * 1.12, m_sin(i * PI / 2) * 1.12, -1.2}, i * PI / 2);
}

// After the rocket stage that lowered Curiosity and Perseverance, with the rover folded underneath.
void skycrane() {
  Frame f = WORLD_FRAME;
  ring(f, 0.35, 1.25, 0.75, 1.25, 8, WHITE, 1, true, 0.5);
  disc(f, 0.75, 1.25, 8, ALU, 1, 0.5);
  Frame under{{0, 0, 0}, {1, 0, 0}, {0, -1, 0}, {0, 0, -1}};
  disc(under, -0.35, 1.25, 8, BLACK, 0.6, 0.5);
  for (int i = 0; i < 3; i++) {
    double a = i * 2 * PI / 3 + 0.5;
    ball({m_cos(a) * 0.72, m_sin(a) * 0.72, 0.85}, 0.42, GOLD, 16);
  }
  ball({0, 0, 0.95}, 0.33, ALU, 14);
  for (int i = 0; i < 4; i++) {
    double a = i * PI / 2 + PI / 4;
    V o{m_cos(a), m_sin(a), 0}, s{-m_sin(a), m_cos(a), 0};
    rod(o * 1.15 + V{0, 0, 0.55}, o * 1.95 + V{0, 0, 0.6}, 0.09, ALU);
    for (int k = -1; k <= 1; k += 2) {
      V m = o * 1.95 + s * (0.3 * k) + V{0, 0, 0.6};
      Frame n = along(m, m + V{o.x * 0.42, o.y * 0.42, -1});
      ring(n, -0.15, 0.13, 0.05, 0.13, 14, DARK);
      ring(n, 0.05, 0.07, 0.55, 0.22, 16, NOZZLE);
    }
  }
  // Rover body, mast, wheels.
  box(f, {-0.85, -0.6, -0.95}, {0.85, 0.6, -0.35}, WHITE);
  box(f, {-1.25, -0.35, -0.75}, {-0.85, 0.35, -0.2}, DARK);
  rod({0.6, 0.42, -0.35}, {0.6, 0.42, 0.25}, 0.05, WHITE);
  box(f, {0.5, 0.25, 0.1}, {0.72, 0.6, 0.3}, WHITE);
  for (int s = -1; s <= 1; s += 2) {
    rod({-0.95, s * 0.8, -1.35}, {0.2, s * 0.72, -0.75}, 0.045, ALU);
    rod({0.2, s * 0.72, -0.75}, {1.05, s * 0.85, -1.5}, 0.045, ALU);
    rod({0.02, s * 0.8, -1.45}, {-0.35, s * 0.76, -1.05}, 0.045, ALU);
    for (int k = -1; k <= 1; k++) {
      Frame w{{k * 1.05, s * 0.78, -1.85}, {1, 0, 0}, {0, 0, 1}, {0, (double)s, 0}};
      ring(w, 0, 0.27, 0.4, 0.27, 20, ALU);
      disc(w, 0.32, 0.27, 20, DARK);
      ring(w, 0.3, 0.05, 0.42, 0.05, 10, ALU);
      rod({k * 1.05, s * 0.85, -1.85}, {k * 0.95, s * 0.8, -1.4}, 0.04, ALU);
    }
  }
}

void bake(int i, void (*make)()) {
  count = 0;
  make();
  int b = gl_buffer();
  gl_buffer_data(b, GL_ARRAY, buf, count * 32, GL_STATIC);
  vao[i] = gl_vao();
  gl_bind_vao(vao[i]);
  gl_attrib(b, 0, 3, 32, 0);
  gl_attrib(b, 1, 3, 32, 12);
  gl_attrib(b, 2, 2, 32, 24);
  gl_bind_vao(0);
  first_count[i] = count;
}
} // namespace

void craft_init() {
  bake(1, probe);
  bake(2, eagle);
  bake(3, skycrane);
}
void craft_draw(int kind) {
  gl_bind_vao(vao[kind]);
  gl_draw(GL_TRIANGLES, 0, first_count[kind]);
  gl_bind_vao(0);
}
