#include "core.h"
// C++ owns geometry, camera and drawing. The browser bridge only forwards WebGL
// calls.
static const char *vs = R"(#version 300 es
precision highp float;
layout(location=0) in vec3 position;layout(location=1) in vec3 normal;layout(location=2) in vec3 colour;
uniform mat4 vp;out vec3 p;out vec3 n;out vec3 c;
void main(){p=position;n=normal;c=colour;gl_Position=vp*vec4(position,1.);})";
static const char *fs = R"(#version 300 es
precision highp float;
in vec3 p;in vec3 n;in vec3 c;uniform vec3 eye;out vec4 pixel;
void main(){
 float sun=max(dot(n,normalize(vec3(-.5,.85,.35))),0.);
 vec3 col=c;
 if(p.y>3. && abs(n.y)<.1 && max(c.r,max(c.g,c.b))>.4){
  vec2 uv=abs(n.x)>.5?p.zy:p.xy;
  vec2 cell=fract(uv/3.2);
  float window=step(.18,cell.x)*step(cell.x,.77)*step(.22,cell.y)*step(cell.y,.8);
  col=mix(col,vec3(.13,.22,.28),window*.85);
  col*=.92+.08*sin(p.y*32.);
 }
 if(abs(n.y)>.9 && p.y<.01){
  float grain=fract(sin(dot(floor(p.xz*38.),vec2(12.9898,78.233)))*43758.5453);
  col*=.87+grain*.2;
  if(abs(p.x)<.12 && mod(p.z+100.,7.)<3.)col=vec3(.83,.76,.5);
 }
 vec3 lit=col*(.43+.65*sun);
 float fog=clamp((distance(eye,p)-35.)/100.,0.,.85);
 pixel=vec4(mix(lit,vec3(.62,.70,.78),fog),1.);
})";
struct Vertex {
  V p, n, c;
};
static Vertex vertices[24000];
static int count, staticCount, buffer, vao, program, uVP, uEye;
static void tri(V a, V b, V c, V n, V colour) {
  vertices[count++] = {a, n, colour};
  vertices[count++] = {b, n, colour};
  vertices[count++] = {c, n, colour};
}
static void quad(V a, V b, V c, V d, V n, V colour) {
  tri(a, b, c, n, colour);
  tri(a, c, d, n, colour);
}
static void cube(V p, V size, V colour,
                 M4 rotation = frame({1, 0, 0}, {0, 1, 0}, {0, 0, 1},
                                     {0, 0, 0})) {
  V corners[8];
  for (int i = 0; i < 8; i++)
    corners[i] = p + turn(rotation, {(i & 1 ? .5f : -.5f) * size.x,
                                     (i & 2 ? .5f : -.5f) * size.y,
                                     (i & 4 ? .5f : -.5f) * size.z});
  const int faces[6][4] = {{0, 4, 6, 2}, {1, 3, 7, 5}, {0, 1, 5, 4},
                           {2, 6, 7, 3}, {0, 2, 3, 1}, {4, 5, 7, 6}};
  const V normals[6] = {{-1, 0, 0}, {1, 0, 0},  {0, -1, 0},
                        {0, 1, 0},  {0, 0, -1}, {0, 0, 1}};
  for (int f = 0; f < 6; f++)
    quad(corners[faces[f][0]], corners[faces[f][1]], corners[faces[f][2]],
         corners[faces[f][3]], turn(rotation, normals[f]), colour);
}
static void world() {
  count = 0;
  cube({0, -.15, 0}, {110, .3, 110}, {.36, .39, .41});
  for (int i = 0; i < 16; i++) {
    const auto &b = boxes[i];
    V col = i < 8    ? V{.56f + (i % 3) * .05f, .58f + (i % 2) * .04f, .56f}
            : i < 10 ? V{.45, .38, .28}
                     : V{.7, .69, .65};
    V p = {(b.x0 + b.x1) / 2, b.height / 2, (b.z0 + b.z1) / 2},
      size = {b.x1 - b.x0, b.height, b.z1 - b.z0};
    cube(p, size, col);
    if (i < 8) {
      cube(p + V{0, b.height / 2 + .2f, 0}, {size.x + .4f, .4f, size.z + .4f},
           {.25, .26, .27});
      cube({p.x, .5f, p.z}, {size.x + .6f, 1, size.z + .6f}, {.32, .33, .34});
    }
  }
  // The centre ring is world geometry, so perspective and depth stay correct
  // while moving.
  for (int i = 0; i < 64; i++) {
    float a = i * 2 * PI / 64, b = (i + 1) * 2 * PI / 64;
    quad({fsin(a) * 5, .02, fcos(a) * 5}, {fsin(b) * 5, .02, fcos(b) * 5},
         {fsin(b) * 4.55f, .02, fcos(b) * 4.55f},
         {fsin(a) * 4.55f, .02, fcos(a) * 4.55f}, {0, 1, 0}, {.85, .68, .25});
  }
  for (int side = -1; side <= 1; side += 2)
    for (int i = 0; i < 5; i++) {
      float z = -15 + i * 7;
      cube({side * 18.f, 2.3f, z}, {.13, 4.6, .13}, {.18, .2, .22});
      cube({side * 18.f, 4.6f, z}, {1.6, .15, .3}, {.7, .74, .7});
    }
  staticCount = count;
}
EXPORT void scene_init() {
  program = gl_program(vs, fs);
  buffer = gl_buffer();
  vao = gl_vao();
  gl_bind_vao(vao);
  gl_buffer_data(buffer, GL_ARRAY, nullptr, sizeof(vertices), GL_DYNAMIC);
  gl_attrib(buffer, 0, 3, sizeof(Vertex), 0, 0);
  gl_attrib(buffer, 1, 3, sizeof(Vertex), sizeof(V), 0);
  gl_attrib(buffer, 2, 3, sizeof(Vertex), sizeof(V) * 2, 0);
  world();
}
EXPORT void scene_ready() {
  uVP = gl_loc(program, "vp");
  uEye = gl_loc(program, "eye");
}
EXPORT void render(int width, int height) {
  if (width <= 0 || height <= 0)
    return;
  auto &g = game;
  count = staticCount;
  for (int i = 0; i < 6; i++) {
    const auto &b = g.bots[i];
    if (b.hp <= 0 || b.deadUntil > g.t)
      continue;
    V p = b.pos;
    float sway = fsin(g.t * 7 + i * 1.37f) * .1f;
    cube(p + V{-.16f, .43f, sway}, {.22, .85, .26}, {.18, .2, .22});
    cube(p + V{.16, .43, -sway}, {.22, .85, .26}, {.18, .2, .22});
    cube(p + V{0, 1.13, 0}, {.65, .62, .38}, {.62, .2, .18});
    cube(p + V{0, 1.15, .21}, {.48, .43, .08}, {.21, .23, .24});
    cube(p + V{0, 1.66, 0}, {.34, .38, .33}, {.78, .61, .47});
    cube(p + V{0, 1.85, 0}, {.4, .12, .38}, {.21, .23, .24});
    cube(p + V{-.4f, 1.13f, .12f}, {.18, .5, .22}, {.6, .2, .18});
    cube(p + V{.4f, 1.13f, .12f}, {.18, .5, .22}, {.6, .2, .18});
    cube(p + V{0, 1.23, .5}, {.12, .14, .75}, {.12, .13, .14});
  }
  V f = forward(), right = unit(cross(f, {0, 1, 0})) * -1, up = cross(f, right),
    eye = g.player;
  if (g.respawn > g.t) {
    eye.y += 6;
    f = unit(V{f.x, -1.7f, f.z});
    right = unit(cross(f, {0, 1, 0})) * -1;
    up = cross(f, right);
  }
  M4 camera = frame(right, up, f, {0, 0, 0});
  // View model uses the same camera basis as hit-scan; ADS centres the sight.
  if (g.respawn <= g.t) {
    V grip = eye + f * .38f + right * (g.ads ? 0.f : .17f) +
             up * (g.ads ? -.085f : -.16f - (g.reloading ? .1f : 0));
    cube(grip, {.05, .065, .32}, {.12, .13, .14}, camera);
    cube(grip + f * .24f + up * .012f, {.022, .022, .2}, {.17, .18, .19},
         camera);
    cube(grip - up * .065f + f * .05f, {.035, .09, .05}, {.3, .26, .2}, camera);
    cube(grip + up * .048f - f * .04f, {.03, .03, .08}, {.1, .12, .14}, camera);
    if (g.muzzle > 0)
      cube(grip + f * .36f + up * .012f, {.08, .08, .02}, {1, .85, .4}, camera);
  }
  M4 view = {{right.x, up.x, -f.x, 0, right.y, up.y, -f.y, 0, right.z, up.z,
              -f.z, 0, -dot(right, eye), -dot(up, eye), dot(f, eye), 1}};
  float fov = g.ads ? weapons[g.weapon].fov : 72;
  if (width < height)
    fov = tmin(100.f, fov * 1.25f);
  float half = fov * PI / 360, s = fcos(half) / fsin(half),
        aspect = width / (float)height, n = .04f, far = 180;
  M4 projection = {{s / aspect, 0, 0, 0, 0, s, 0, 0, 0, 0,
                    -(far + n) / (far - n), -1, 0, 0, -2 * far * n / (far - n),
                    0}},
     vp = mul(projection, view);
  gl_target(0);
  gl_clear(.62, .70, .78, 1);
  gl_state(1, 1, 0, 0, 0);
  gl_use(program);
  gl_mat4(uVP, vp.m);
  gl_u3f(uEye, eye.x, eye.y, eye.z);
  gl_bind_vao(vao);
  gl_buffer_data(buffer, GL_ARRAY, vertices, count * sizeof(Vertex),
                 GL_DYNAMIC);
  gl_draw(GL_TRIANGLES, 0, count);
}
