// Shared by the C++ side of True Orbit. Freestanding: no libc, maths comes from the Rust half of the module.
#pragma once
#include <stddef.h>
#include <stdint.h>

extern "C" {
double m_sin(double);
double m_cos(double);
double m_tan(double);
double m_asin(double);
double m_acos(double);
double m_atan2(double, double);
double m_exp(double);
double m_log(double);
double m_pow(double, double);

// Rust: worlds, craft, paths.
extern double WORLD[];
extern double CRAFT[];
size_t path_seen_from(size_t focus);
const double *path_ptr();
size_t orbit_of(size_t body, double t, size_t n);
double body_radius(size_t i);

// The page: a thin table of WebGL2 calls. Handles are small integers.
int gl_program(const char *vs, const char *fs);
void gl_use(int prog);
int gl_loc(int prog, const char *name);
void gl_u1i(int loc, int v);
void gl_u1f(int loc, float x);
void gl_u2f(int loc, float x, float y);
void gl_u3f(int loc, float x, float y, float z);
void gl_u4f(int loc, float x, float y, float z, float w);
void gl_u3fv(int loc, const float *p, int count);
void gl_u4fv(int loc, const float *p, int count);
void gl_mat4(int loc, const float *p);
int gl_buffer();
void gl_buffer_data(int buf, int target, const void *p, int bytes, int usage);
void gl_buffer_sub(int buf, int offset, const void *p, int bytes);
int gl_vao();
void gl_bind_vao(int vao);
void gl_attrib(int buf, int loc, int size, int stride, int offset);
void gl_index(int buf);
void gl_draw(int mode, int first, int count);
void gl_draw_index(int mode, int count);
void gl_tex(int unit, int slot);
void gl_tex_data(int slot, int w, int h, int channels, const void *p);
void gl_target(int id);
void gl_clear(int color, int depth);
void gl_depth(int test, int write);
void gl_blend(int mode);
void gl_cull(int on);
}

static inline double m_sqrt(double x) { return __builtin_sqrt(x); }
static inline double m_floor(double x) { return __builtin_floor(x); }
static inline double m_abs(double x) { return __builtin_fabs(x); }
template <class T> static inline T tmin(T a, T b) { return a < b ? a : b; }
template <class T> static inline T tmax(T a, T b) { return a > b ? a : b; }
static inline double clampd(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
static inline double mixd(double a, double b, double t) { return a + (b - a) * t; }
static inline double smooth(double a, double b, double x) {
  double t = clampd((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
constexpr double PI = 3.14159265358979323846;

struct V {
  double x, y, z;
};
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator-(V a) { return {-a.x, -a.y, -a.z}; }
static inline V operator*(V a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static inline double dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline double len(V a) { return m_sqrt(dot(a, a)); }
static inline V unit(V a) {
  double l = len(a);
  return l > 0 ? a * (1 / l) : V{0, 0, 1};
}
static inline V load(const double *p) { return {p[0], p[1], p[2]}; }

constexpr int N_BODIES = 19;
constexpr int MOON = 10, MARS = 4, EARTH = 3, SATURN = 6, JUPITER = 5, SUN = 0;
static inline V body_pos(int i) { return load(WORLD + i * 12); }
// Inertial to body-fixed axes and back.
static inline V to_body(int i, V v) {
  const double *w = WORLD + i * 12;
  return {dot(load(w + 3), v), dot(load(w + 6), v), dot(load(w + 9), v)};
}
static inline V from_body(int i, V v) {
  const double *w = WORLD + i * 12;
  return load(w + 3) * v.x + load(w + 6) * v.y + load(w + 9) * v.z;
}

constexpr int GL_ARRAY = 34962, GL_ELEMENT = 34963, GL_STATIC = 35044, GL_DYNAMIC = 35048;
constexpr int GL_TRIANGLES = 4, GL_STRIP = 5, GL_POINTS = 0;

// Everything a pass needs to know about the eye, inertial axes, km.
struct Eye {
  V pos, right, up, back;
  double tan_x, tan_y; // half-angles
  double pixel;        // angle of one pixel
  int w, h;
};

// terrain.cpp
double ground_height(int body, V dir, double spacing);
bool terrain_ready_for(int body);
void terrain_init();
// Bring chunks up to date for an eye at `cam` (body-fixed, km). Returns how many wanted chunks are still missing.
int terrain_update(int body, V cam, V fwd, double tan_half, V sun, int max_builds);
void terrain_draw(int program, V cam, int loc_center, int loc_detail);

// Loose rocks round `near` (body-fixed, km), drawn with the ground program.
void rocks_draw(int body, V cam, V near, V sun, int loc_center, int loc_detail);

// craft.cpp
void craft_init();
void craft_draw(int kind);
