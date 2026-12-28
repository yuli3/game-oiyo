// Biathlon core, shared by rules, models and drawing. Freestanding C++20: no libc, no engine.
#pragma once
#include <stddef.h>
#include <stdint.h>

extern "C" {
// The page: exact maths, and a thin table of WebGL2 calls. Handles are small integers, 0 is none.
double js_log(double);
double js_exp(double);

int gl_program(const char *vs, const char *fs);
void gl_use(int prog);
int gl_loc(int prog, const char *name);
void gl_u1i(int loc, int v);
void gl_u1f(int loc, float x);
void gl_u2f(int loc, float x, float y);
void gl_u3f(int loc, float x, float y, float z);
void gl_u4f(int loc, float x, float y, float z, float w);
void gl_u4fv(int loc, const float *p, int count);
void gl_mat4(int loc, const float *p);
int gl_buffer();
void gl_buffer_data(int buf, int target, const void *p, int bytes, int usage);
int gl_vao();
void gl_bind_vao(int vao);
void gl_attrib(int buf, int loc, int size, int stride, int offset, int divisor);
void gl_index(int buf);
void gl_draw(int mode, int first, int count);
void gl_draw_index(int mode, int count, int copies);
void gl_tex(int unit, int slot);
void gl_tex_data(int slot, int w, int h, const void *p);
void gl_target(int id); // 0 screen, 1 shadow map, 2 tree portraits
void gl_mips(int slot);
void gl_clear(float r, float g, float b, float a);
void gl_state(int depth_test, int depth_write, int blend, int cull, int cover);
}

#define EXPORT extern "C" __attribute__((visibility("default")))

constexpr double PI = 3.14159265358979323846;
static inline double dsqrt(double x) { return __builtin_sqrt(x); }
static inline float fsqrt(float x) { return __builtin_sqrtf(x); }
static inline float ffloor(float x) { return __builtin_floorf(x); }
static inline float fabs1(float x) { return __builtin_fabsf(x); }
template <class T> static inline T tmin(T a, T b) { return a < b ? a : b; }
template <class T> static inline T tmax(T a, T b) { return a > b ? a : b; }
template <class T> static inline T clampt(T x, T a, T b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float smooth(float a, float b, float x) {
  float t = clampt((x - a) / (b - a), 0.f, 1.f);
  return t * t * (3 - 2 * t);
}
// Sine good to about 1e-9, so that heights worked out here match the ones in the shaders.
static inline double dsin(double x) {
  double k = __builtin_floor(x / PI + 0.5);
  double r = x - k * PI, q = r * r;
  double s = r * (1 + q * (-1.0 / 6 + q * (1.0 / 120 + q * (-1.0 / 5040 + q * (1.0 / 362880 + q * (-1.0 / 39916800 + q / 6227020800.0))))));
  return ((long long)k & 1) ? -s : s;
}
static inline double dcos(double x) { return dsin(x + PI / 2); }
static inline float fsin(float x) { return (float)dsin(x); }
static inline float fcos(float x) { return (float)dcos(x); }

struct V {
  float x, y, z;
};
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return fsqrt(dot(a, a)); }
static inline V unit(V a) {
  float l = len(a);
  return l > 1e-9f ? a * (1 / l) : V{0, 1, 0};
}
static inline V mix(V a, V b, float t) { return a + (b - a) * t; }

// Column-major, as WebGL wants it.
struct M4 {
  float m[16];
};
static inline M4 mul(const M4 &a, const M4 &b) {
  M4 r;
  for (int c = 0; c < 4; c++)
    for (int i = 0; i < 4; i++) {
      float s = 0;
      for (int k = 0; k < 4; k++) s += a.m[k * 4 + i] * b.m[c * 4 + k];
      r.m[c * 4 + i] = s;
    }
  return r;
}
static inline M4 frame(V x, V y, V z, V o) { return {{x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, o.x, o.y, o.z, 1}}; }
static inline V point(const M4 &m, V p) {
  return {m.m[0] * p.x + m.m[4] * p.y + m.m[8] * p.z + m.m[12], m.m[1] * p.x + m.m[5] * p.y + m.m[9] * p.z + m.m[13], m.m[2] * p.x + m.m[6] * p.y + m.m[10] * p.z + m.m[14]};
}
static inline V turn(const M4 &m, V p) {
  return {m.m[0] * p.x + m.m[4] * p.y + m.m[8] * p.z, m.m[1] * p.x + m.m[5] * p.y + m.m[9] * p.z, m.m[2] * p.x + m.m[6] * p.y + m.m[10] * p.z};
}

static inline uint32_t hash(uint32_t x) {
  x ^= x >> 16;
  x *= 0x7feb352dU;
  x ^= x >> 15;
  x *= 0x846ca68bU;
  return x ^ (x >> 16);
}
static inline uint32_t hash2(uint32_t a, uint32_t b) { return hash(a * 0x9e3779b1U ^ hash(b + 0x85ebca6bU)); }
static inline float unitf(uint32_t h) { return (h >> 8) * (1.f / 16777216.f); }
struct Dice {
  uint32_t s;
  float next() { return unitf(s = hash(s + 0x6d2b79f5U)); }
  float in(float a, float b) { return a + (b - a) * next(); }
};

constexpr int GL_ARRAY = 34962, GL_ELEMENT = 34963, GL_STATIC = 35044, GL_DYNAMIC = 35048;
constexpr int GL_TRIANGLES = 4, GL_STRIP = 5, GL_POINTS = 0;

// ---- rules.cpp ----
constexpr int STAGES = 30, SHOTS = 5;
enum Chapter { PRONE, WIND, GUSTS, STANDING, MOVING };
enum Phase { SKI, RANGE, DONE };
enum Event { EV_RANGE = 1, EV_HIT = 2, EV_MISS = 4, EV_LEAVE = 8, EV_FINISH = 16, EV_STROKE = 32 };

struct Stage {
  int index, legs, k;
  double leg, radius, goal;
  uint32_t seed;
  Chapter chapter;
};
struct Mark {
  float x, y;
  int hit;
};
struct Racer {
  Stage st;
  double t, d, v, hr, penalty, range_t, tx, ty, wind, trail;
  Phase phase;
  int leg, shot, hits, misses;
  bool pushing, won;
  uint32_t rng;
  Mark marks[SHOTS];

  void start(const Stage &s, uint32_t seed);
  void push(bool on) { pushing = on && phase == SKI; }
  int fire();
  int step(double dt);
  double radius() const;
  double plate() const;
  double sight_x() const;
  double sight_y() const;
  // Distance of the sight from the middle of the target.
  double off() const;
  int stars() const;

 private:
  double rand();
  double gauss();
  void new_wind();
};
extern Racer me;
// Where the rival is at a given time: metres of course done, and whether shooting (1) or in the penalty loop (2).
struct Rival {
  double course;
  int doing;
};
Rival rival_at(double t);
