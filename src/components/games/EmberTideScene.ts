/**
 * Ember & Tide renderer: one full-screen fragment shader per scene, drawn with three.js.
 *
 * - Fire: a night photo of a fire pit (made for OIYO with Cloudflare Workers AI) relit by a
 *   procedural flame — domain-warped noise, a blackbody-like colour ramp, flame-test powder
 *   colours, rising sparks, smoke, heat haze, a falling log and a toasting marshmallow.
 * - Sea: a photo sky (also made for OIYO) above a shader ocean. The water reflects that same
 *   sky through wave normals (so the sun or moon draws its own glitter path), rolls breakers
 *   in to a swash on the sand, and carries the rings of a skipping stone.
 */
import {
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  type Texture,
} from "three";
import { SWASH_PERIOD } from "../../lib/games/ember-tide";

export interface FirePhoto {
  src: string;
  /** Image uv (v up) of the middle of the fire's base. */
  pit: [number, number];
  /** Half-width of the fire in image uv. */
  width: number;
}

export interface SkyPhoto {
  src: string;
  /** Image v (up) of the horizon line. */
  horizon: number;
  /** Radians of sky across the photo and above its horizon (keep the photo's aspect). */
  span: [number, number];
  /** Azimuth and elevation of the sun or moon (radians). */
  light: [number, number];
  lightColor: [number, number, number];
  ambient: [number, number, number];
  sand: [number, number, number];
  night: boolean;
}

export const MAX_RIPPLES = 12;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const COMMON = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash1(float n) { return fract(sin(n) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
float fbm3(vec2 p) {
  float v = 0.0; float a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
vec3 shoulder(vec3 c) {
  vec3 hi = 1.0 - 0.22 * exp(-(c - 0.78) / 0.22);
  return mix(c, hi, step(0.78, c));
}
vec3 grade(vec3 col, vec2 frag) {
  // Film grain and a soft lens vignette.
  float g = hash(frag * uRes + fract(uTime * 7.3) * 100.0) - 0.5;
  col += g * 0.018;
  vec2 q = frag - 0.5;
  col *= 1.0 - dot(q, q) * 0.4;
  return col;
}
`;

const FIRE_FRAG = /* glsl */ `
${COMMON}
uniform sampler2D uBg;
uniform vec2 uPit;
uniform float uPitW;
uniform float uIntensity;
uniform vec3 uTint;
uniform float uTintMix;
uniform float uFlare;
uniform vec4 uMallow;   // x: slide-in 0..1, y: toast shade 0..1, z: burning 0..1, w: unused
uniform vec2 uLog;      // x: drop progress 0..1, y: visible 0..1
uniform vec2 uFocus;

vec2 coverUv(vec2 frag) {
  float sa = uRes.x / uRes.y;
  vec2 k = vec2(min(1.0, sa), min(1.0, 1.0 / sa));
  vec2 c = clamp(uFocus, k * 0.5, 1.0 - k * 0.5);
  return c + (frag - 0.5) * k;
}

// Flame density at p (x across, y up, in fire half-widths). seed varies tongues.
float flame(vec2 p, float t, float h) {
  float H = 2.5 * h;
  if (p.y < -0.25 || abs(p.x) > 1.5 || p.y > H + 0.5) return 0.0;
  float y = clamp(p.y / H, 0.0, 1.0);
  vec2 q = p;
  // Sway grows with height.
  q.x += (fbm3(vec2(p.y * 1.1 - t * 0.8, 3.1)) - 0.5) * 0.9 * y;
  float w = 0.95 * pow(1.0 - y, 0.75) + 0.04;
  float edge = 1.0 - abs(q.x) / w;
  float n1 = fbm(vec2(q.x * 2.1, p.y * 1.5 - t * 2.5));
  float n2 = fbm3(vec2(q.x * 4.6 + 7.0, p.y * 3.4 - t * 4.2));
  float d = edge * 0.95 + (n1 - 0.5) * 1.5 + (n2 - 0.5) * 0.75 - y * 0.6 + 0.1;
  d *= smoothstep(-0.2, 0.1, p.y) * smoothstep(-0.15, 0.25, edge);
  return clamp(d, 0.0, 1.0);
}

vec3 fireRamp(float T) {
  vec3 c = vec3(1.0, 0.24, 0.04) * smoothstep(0.0, 0.32, T) * 1.4;
  c += vec3(0.25, 0.5, 0.1) * smoothstep(0.25, 0.65, T) * 1.5;
  c += vec3(0.1, 0.25, 0.55) * smoothstep(0.62, 1.0, T) * 1.3;
  return c;
}

vec3 tinted(vec3 c, float T, float baseMask) {
  float lum = dot(c, vec3(0.3, 0.55, 0.15));
  vec3 powder = uTint * lum * 1.7 + vec3(1.0) * smoothstep(0.82, 1.0, T) * 0.5;
  c = mix(c, powder, uTintMix * (0.35 + 0.65 * smoothstep(0.05, 0.5, T)));
  // Real fires burn blue at the base where the gas meets air.
  c += vec3(0.02, 0.1, 0.6) * baseMask * 0.12 * (1.0 - uTintMix * 0.5);
  return c;
}

float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }

void main() {
  vec2 frag = gl_FragCoord.xy / uRes;
  vec2 uv = coverUv(frag);
  float t = uTime;
  float I = uIntensity + uFlare * 0.45;
  vec2 p = (uv - uPit) / uPitW;

  // Heat haze above the flames.
  float haze = smoothstep(0.3, 1.4, p.y) * (1.0 - smoothstep(2.2 * I, 4.8 * I, p.y)) * (1.0 - smoothstep(0.6, 1.8, abs(p.x)));
  vec2 hz = vec2(noise(p * 5.0 - vec2(0.0, t * 3.0)), noise(p * 5.0 + 9.0 - vec2(0.0, t * 3.4))) - 0.5;
  vec3 bg = texture2D(uBg, uv + hz * 0.006 * uPitW * 4.0 * haze).rgb;

  // Fire light: flickers with the flames, falls off with distance from them.
  float flick = 0.82 + 0.12 * noise(vec2(t * 7.0, 1.3)) + 0.08 * noise(vec2(t * 17.0, 4.1)) + uFlare * 0.25;
  vec2 lc = p - vec2(0.0, 0.7 * I);
  float fall = 1.0 / (1.0 + dot(lc, lc) * 0.09);
  vec3 lightCol = mix(vec3(1.0, 0.52, 0.22), uTint * 0.9 + 0.1, uTintMix * 0.75);
  vec3 col = bg * (0.78 + lightCol * fall * 0.7 * flick * (0.55 + 0.45 * I));
  // Ground right under the fire glows hot.
  col += vec3(1.0, 0.3, 0.06) * exp(-dot(p - vec2(0.0, 0.05), (p - vec2(0.0, 0.05)) * vec2(1.6, 12.0))) * 0.18 * I;

  // A log falling into the pit.
  if (uLog.y > 0.001) {
    float e = uLog.x * uLog.x;
    vec2 lp = vec2(0.15, mix(3.6, 0.22, e));
    float ang = mix(0.5, 0.18, e);
    vec2 q = p - lp;
    q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q;
    float d = sdBox(q, vec2(0.78, 0.14), 0.12);
    if (d < 0.02) {
      float bark = fbm(vec2(q.x * 9.0, q.y * 30.0));
      float round = 1.0 - pow(clamp(abs(q.y) / 0.14, 0.0, 1.0), 2.0);
      vec3 wood = mix(vec3(0.09, 0.055, 0.035), vec3(0.24, 0.15, 0.09), bark) * (0.35 + 0.65 * round);
      wood *= 0.4 + lightCol * 1.4 * fall * flick;
      wood += vec3(1.0, 0.35, 0.05) * smoothstep(0.65, 1.0, uLog.x) * smoothstep(0.55, 0.8, bark) * 0.6;
      col = mix(col, wood, smoothstep(0.02, -0.01, d) * uLog.y);
    }
  }

  // Flames: two overlapping layers so tongues cross each other.
  float d1 = flame(p, t, I);
  float d2 = flame(vec2(p.x * 1.25 + 0.18, p.y * 1.1), t * 1.13 + 7.0, I * 0.82);
  float d3 = flame(vec2(p.x * 1.6 - 0.3, p.y * 1.3), t * 0.9 + 19.0, I * 0.6);
  float dens = max(d1, max(d2 * 0.9, d3 * 0.8));
  float T = pow(dens, 1.3) * (0.72 + 0.32 * (1.0 - clamp(p.y / (2.5 * I), 0.0, 1.0)));
  float baseMask = smoothstep(0.18, 0.0, p.y) * smoothstep(0.0, 0.25, dens) * (1.0 - smoothstep(0.2, 0.8, dens));
  vec3 fl = tinted(fireRamp(T), T, baseMask);
  col += fl * smoothstep(0.06, 0.24, dens) * 0.95;
  // Bloom-like halo around the flames.
  vec2 hp = p - vec2(0.0, 0.9 * I);
  col += lightCol * exp(-dot(hp, hp * vec2(1.0, 0.45)) * 0.9) * 0.16 * I * flick;

  // Smoke drifting up above the flame tips.
  float sy = p.y - 2.2 * I;
  if (sy > -0.6 && sy < 6.0) {
    vec2 sp = vec2(p.x + sin(p.y * 0.6 + t * 0.3) * 0.4, p.y);
    float s = fbm(sp * vec2(1.4, 0.8) - vec2(0.0, t * 0.55));
    float m = smoothstep(0.5, 0.85, s) * smoothstep(-0.6, 0.8, sy) * (1.0 - smoothstep(2.0, 6.0, sy)) * (1.0 - smoothstep(0.6, 2.2, abs(sp.x)));
    col = mix(col, vec3(0.32, 0.3, 0.29) * (0.25 + fall * 0.8), m * 0.22);
  }

  // Sparks rising from the embers.
  for (int i = 0; i < 26; i++) {
    float fi = float(i);
    float period = 1.4 + hash1(fi * 3.1) * 2.2;
    float life = fract(t / period + hash1(fi * 7.7));
    float burst = uFlare * step(fi, 14.0);
    float rise = (1.8 + hash1(fi * 1.9) * 3.4) * (0.7 + 0.4 * I + burst * 0.6);
    vec2 sp = vec2((hash1(fi * 5.3) - 0.5) * 1.1, 0.25);
    sp.y += life * rise;
    sp.x += sin(life * 5.0 + fi * 2.3) * 0.25 * life + (noise(vec2(fi, t * 0.6)) - 0.5) * 0.6 * life;
    vec2 dv = p - sp;
    dv.y *= 0.45;
    float b = (1.0 - life) * (1.0 - life) * (0.55 + 0.45 * hash1(fi * 9.1)) * (0.5 + 0.5 * I + burst);
    float spark = exp(-dot(dv, dv) * 2200.0 * (0.5 + hash1(fi)));
    vec3 sc = mix(vec3(1.0, 0.55, 0.15), uTint * 0.6 + 0.4, uTintMix * 0.6);
    col += sc * spark * b * 2.2;
  }

  // Toasting marshmallow on a stick, slid in from the right.
  if (uMallow.x > 0.001) {
    vec2 target = vec2(0.32, 1.75);
    vec2 dir = normalize(vec2(1.0, 0.62));
    vec2 m = target + dir * (1.0 - uMallow.x) * 7.0;
    m.y += sin(t * 1.7) * 0.03;
    vec2 q = p - m;
    vec2 ax = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
    // Stick.
    float ds = sdSeg(p, m - dir * 0.28, m + dir * 9.0) - 0.035;
    if (ds < 0.01) {
      float across = clamp(dot(q, vec2(-dir.y, dir.x)) / 0.035, -1.0, 1.0);
      vec3 stick = vec3(0.32, 0.22, 0.13) * (0.5 + 0.5 * (1.0 - across * across));
      float tipChar = smoothstep(0.6, -0.2, dot(q, dir));
      stick = mix(stick, vec3(0.05, 0.03, 0.02), tipChar);
      stick *= 0.35 + lightCol * fall * 1.4 * flick;
      col = mix(col, stick, smoothstep(0.01, -0.005, ds));
    }
    float dm = sdBox(ax, vec2(0.22, 0.18), 0.09);
    if (dm < 0.02) {
      float s = uMallow.y;
      float mott = fbm(ax * 14.0 + 3.0);
      float shade = clamp(s + (mott - 0.5) * 0.22 * smoothstep(0.1, 0.4, s), 0.0, 1.0);
      vec3 c0 = vec3(0.97, 0.95, 0.9);
      vec3 c1 = vec3(0.95, 0.72, 0.38);
      vec3 c2 = vec3(0.5, 0.27, 0.1);
      vec3 c3 = vec3(0.05, 0.035, 0.03);
      vec3 mc = shade < 0.4 ? mix(c0, c1, shade / 0.4) : (shade < 0.7 ? mix(c1, c2, (shade - 0.4) / 0.3) : mix(c2, c3, (shade - 0.7) / 0.3));
      float across = clamp(ax.y / 0.18, -1.0, 1.0);
      float round = sqrt(max(0.0, 1.0 - across * across));
      // Lit from the fire below: the side facing down is brighter and warmer.
      float under = clamp(-dot(normalize(q + vec2(0.0001)), vec2(0.0, 1.0)) * 0.5 + 0.5, 0.0, 1.0);
      vec3 lit = mc * (0.3 + 0.55 * round) * (0.5 + lightCol * fall * 1.5 * flick * (0.6 + 0.6 * under));
      lit += vec3(1.0, 0.85, 0.7) * pow(round, 8.0) * 0.08 * (1.0 - shade);
      col = mix(col, lit, smoothstep(0.015, -0.005, dm));
    }
    if (uMallow.z > 0.001) {
      vec2 fp = (p - (m + vec2(0.0, 0.12))) / 0.3;
      float df = flame(fp, t * 1.6 + 31.0, 0.55);
      float Tm = pow(df, 1.2);
      col += tinted(fireRamp(Tm), Tm, 0.0) * smoothstep(0.0, 0.2, df) * uMallow.z;
    }
  }

  col = grade(col, frag);
  gl_FragColor = vec4(shoulder(max(col, 0.0)), 1.0);
}
`;

const SEA_FRAG = /* glsl */ `
${COMMON}
uniform sampler2D uSky;
uniform float uHorizon;
uniform vec2 uLight;   // azimuth, elevation (radians)
uniform vec2 uSpan;    // radians of sky across the photo, and above its horizon
uniform vec3 uLightCol;
uniform vec3 uAmbient;
uniform vec3 uSand;
uniform float uNight;
uniform float uReach;
uniform float uPhase;
uniform vec4 uRipples[${MAX_RIPPLES}]; // x, z, start time, strength
uniform vec4 uStone; // frag x, frag y, radius (frag height units), visible

const float EYE = 2.4;
const float PITCH = 0.1;
uniform float uTanF;

vec3 rayDir(vec2 frag) {
  float sa = uRes.x / uRes.y;
  vec2 ndc = (frag - 0.5) * 2.0;
  vec3 d = normalize(vec3(ndc.x * uTanF * sa, ndc.y * uTanF, 1.0));
  float c = cos(PITCH), s = sin(PITCH);
  return normalize(vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c));
}

vec3 lightDir() {
  float a = uLight.x, e = uLight.y;
  return normalize(vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)));
}

vec3 sky(vec3 d) {
  float e = asin(clamp(d.y, -1.0, 1.0));
  float a = atan(d.x, d.z);
  float v = uHorizon + 0.003 + clamp(e, 0.0, uSpan.y) / uSpan.y * (0.995 - uHorizon);
  float u = 0.5 + a / uSpan.x;
  u = 1.0 - abs(1.0 - mod(u, 2.0)); // mirror-repeat past the photo's edges
  vec3 c = texture2D(uSky, vec2(u, v)).rgb;
  if (uNight > 0.5) {
    // The moon is drawn here (painted out of the photo) so it can sit low over the sea.
    vec3 L = lightDir();
    float ang = acos(clamp(dot(d, L), -1.0, 1.0));
    float R = 0.0125;
    vec3 tang = normalize(cross(L, vec3(0.0, 1.0, 0.0)));
    vec3 bit = cross(tang, L);
    vec2 mp = vec2(dot(d, tang), dot(d, bit)) / R;
    float mare = fbm3(mp * 1.6 + 4.0);
    float limb = sqrt(max(0.0, 1.0 - dot(mp, mp)));
    vec3 disk = vec3(1.0, 0.98, 0.92) * (0.78 + 0.22 * limb) * (0.82 + 0.25 * smoothstep(0.35, 0.65, mare));
    c = mix(c, disk * 1.25, smoothstep(R * 1.04, R * 0.96, ang));
    c += uLightCol * (exp(-ang / 0.05) * 0.35 + exp(-ang / 0.2) * 0.12);
  }
  return c;
}

// Water height gradient (dh/dx, dh/dz) and height at a point on the sea.
vec3 waves(vec2 p, float t, float dist) {
  vec3 acc = vec3(0.0);
  // dir.x, dir.y, wavelength, amplitude
  vec4 W[13];
  W[0] = vec4(0.05, -1.0, 14.0, 0.22);
  W[1] = vec4(-0.3, -0.95, 8.5, 0.11);
  W[2] = vec4(0.45, -0.89, 5.7, 0.07);
  W[3] = vec4(-0.7, -0.7, 3.4, 0.035);
  W[4] = vec4(0.8, -0.6, 2.1, 0.02);
  W[5] = vec4(-0.2, 0.98, 1.3, 0.014);
  W[6] = vec4(0.95, 0.3, 0.8, 0.009);
  W[7] = vec4(-0.6, 0.8, 0.52, 0.006);
  W[8] = vec4(0.3, -0.95, 0.34, 0.004);
  W[9] = vec4(0.99, -0.1, 0.61, 0.005);
  W[10] = vec4(-0.85, -0.5, 0.43, 0.0035);
  W[11] = vec4(0.5, 0.86, 0.27, 0.0025);
  W[12] = vec4(-0.15, -0.99, 0.21, 0.002);
  for (int i = 0; i < 13; i++) {
    vec2 dir = normalize(W[i].xy);
    float k = 6.2832 / W[i].z;
    float w = sqrt(9.81 * k);
    float fade = exp(-dist * 0.012 / W[i].z);
    float a = W[i].w * fade;
    float ph = dot(dir, p) * k - w * t;
    acc.z += a * sin(ph);
    acc.xy += a * k * dir * cos(ph);
  }
  // Fine ripples from noise, faded with distance to keep the far sea from shimmering.
  float fine = exp(-dist * 0.06);
  vec2 q = p * 2.2 + vec2(t * 0.5, -t * 0.7);
  float n0 = fbm3(q);
  float nx = fbm3(q + vec2(0.04, 0.0));
  float nz = fbm3(q + vec2(0.0, 0.04));
  acc.xy += vec2(nx - n0, nz - n0) / 0.04 * 0.022 * fine;
  return acc;
}

void main() {
  vec2 frag = gl_FragCoord.xy / uRes;
  float t = uTime;
  vec3 rd = rayDir(frag);
  vec3 col;
  vec3 L = lightDir();

  if (rd.y >= 0.0) {
    col = sky(rd);
  } else {
    float dist = EYE / -rd.y;
    vec3 P = vec3(0.0, EYE, 0.0) + rd * dist;
    vec2 xz = P.xz;
    // Breakers roll in toward the rocks once per swash cycle (the sound follows the same clock).
    float runK = uPhase;
    float breaker = mix(34.0, 2.0, runK) + (fbm3(vec2(xz.x * 0.1, 1.7)) - 0.5) * 4.0;
    float bfade = smoothstep(0.0, 0.12, runK) * (1.0 - smoothstep(0.75, 1.0, runK));

    vec3 g = waves(xz, t, dist);
    vec2 grad = g.xy;
    // The breaker: a travelling swell with a steeper front face.
    float bf = xz.y - breaker;
    float bw = bf < 0.0 ? 1.2 : 2.6;
    float bump = exp(-bf * bf / (bw * bw)) * bfade;
    grad.y += -bf / (bw * bw) * 2.0 * bump * 0.4;
    // Rings from the stones.
    float splash = 0.0;
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      vec4 rp = uRipples[i];
      if (rp.w <= 0.0) continue;
      float age = t - rp.z;
      if (age < 0.0 || age > 6.0) continue;
      vec2 dv = xz - rp.xy;
      float r = length(dv) + 0.0001;
      float R = 0.25 + age * 1.1;
      float x = r - R;
      float env = exp(-x * x * 5.0) * exp(-age * 0.55) * rp.w / (1.0 + R * 0.8);
      grad += dv / r * cos(x * 14.0) * env * 2.2;
      splash += exp(-age * 4.0) * exp(-r * r * 6.0) * rp.w;
    }
    vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
    float cosI = max(dot(n, -rd), 0.0);
    float fres = 0.02 + 0.98 * pow(1.0 - cosI, 5.0);
    vec3 rr = reflect(rd, n);
    rr.y = abs(rr.y);
    vec3 refl = sky(rr);
    // Sun / moon glint.
    float spec = pow(max(dot(rr, L), 0.0), uNight > 0.5 ? 900.0 : 600.0);
    refl += uLightCol * spec * (uNight > 0.5 ? 6.0 : 14.0);
    vec3 deep = vec3(0.006, 0.035, 0.05) * (uAmbient * 2.2 + uLightCol * 0.35);
    // Light through thin wave crests and the breaker's lip.
    float crest = clamp(g.z * 2.0 + bump * 0.7, 0.0, 1.0);
    vec3 body = deep + uAmbient * 0.22 + vec3(0.02, 0.09, 0.08) * crest * uLightCol * (0.4 + 0.6 * max(L.y + 0.3, 0.0));
    col = mix(body, refl, fres);
    // Foam: the breaker's whitewater trailing behind its crest, and splashes.
    float fn = fbm(xz * vec2(0.9, 2.4) + vec2(0.0, t * 0.2));
    float white = smoothstep(-0.6, 0.4, bf) * smoothstep(6.0, 0.6, bf) * bfade;
    float wwFoam = white * smoothstep(0.42, 0.66, fn);
    float streak = smoothstep(0.62, 0.72, fbm(xz * vec2(0.35, 1.6) - vec2(0.0, t * 0.08))) * 0.25;
    float foam = clamp(wwFoam + streak * smoothstep(40.0, 5.0, dist) + splash * 1.6, 0.0, 1.0) * exp(-dist * 0.015);
    vec3 foamCol = vec3(0.9, 0.92, 0.93) * (uAmbient * 1.5 + uLightCol * 0.7);
    col = mix(col, foamCol, foam * 0.8);
    // Haze toward the horizon.
    vec3 hz = sky(normalize(vec3(rd.x, 0.002, rd.z)));
    col = mix(col, hz, 1.0 - exp(-dist * 0.0045));
  }

  // The flying stone.
  if (uStone.w > 0.0) {
    vec2 d = (frag - uStone.xy) * vec2(uRes.x / uRes.y, 1.0);
    float r = uStone.z;
    float e = length(d / vec2(1.0, 0.62)) / r;
    if (e < 1.15) {
      float shade = 0.35 + 0.65 * clamp(1.0 - length(d / r - vec2(-0.3, 0.35)), 0.0, 1.0);
      vec3 stone = vec3(0.32, 0.31, 0.3) * shade * (uAmbient * 2.0 + uLightCol * 0.8);
      col = mix(col, stone, smoothstep(1.05, 0.9, e) * uStone.w);
    }
  }

  col = grade(col, frag);
  gl_FragColor = vec4(shoulder(max(col, 0.0)), 1.0);
}
`;

export interface FireUniforms {
  intensity: number;
  tint: [number, number, number];
  tintMix: number;
  flare: number;
  mallow: [number, number, number];
  log: [number, number];
}

export interface SeaUniforms {
  reach: number;
  phase: number;
  ripples: { x: number; z: number; t: number; strength: number }[];
  stone: [number, number, number, number];
}

const FIRE_DEFAULT: FireUniforms = { intensity: 0.9, tint: [1, 1, 1], tintMix: 0, flare: 0, mallow: [0, 0, 0], log: [0, 0] };

export class EmberTideRenderer {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mesh: Mesh;
  private fireMat: ShaderMaterial;
  private seaMat: ShaderMaterial;
  private loader = new TextureLoader();
  private textures = new Map<string, Texture>();
  private scale = 1;
  private slowFrames = 0;
  private fastFrames = 0;
  private tanF = 0.4663;
  private adaptive = true;
  mode: "fire" | "sea" = "fire";

  constructor(private canvas: HTMLCanvasElement, fire: FirePhoto) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.renderer.setClearColor(0x050403, 1);
    this.adaptive = !/[?&]ember-hq\b/.test(location.search);
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.scale = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
    const res = new Vector2(1, 1);
    this.fireMat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FIRE_FRAG,
      uniforms: {
        uRes: { value: res },
        uTime: { value: 0 },
        uBg: { value: null },
        uPit: { value: new Vector2(...fire.pit) },
        uPitW: { value: fire.width },
        uFocus: { value: new Vector2(fire.pit[0], fire.pit[1] + fire.width * 0.9) },
        uIntensity: { value: 0.9 },
        uTint: { value: new Vector3(1, 1, 1) },
        uTintMix: { value: 0 },
        uFlare: { value: 0 },
        uMallow: { value: new Vector4(0, 0, 0, 0) },
        uLog: { value: new Vector2(0, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });
    const ripples = Array.from({ length: MAX_RIPPLES }, () => new Vector4(0, 0, -100, 0));
    this.seaMat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: SEA_FRAG,
      uniforms: {
        uRes: { value: res },
        uTime: { value: 0 },
        uSky: { value: null },
        uHorizon: { value: 0.33 },
        uLight: { value: new Vector2(0, 0.05) },
        uSpan: { value: new Vector2(1.45, 0.86) },
        uLightCol: { value: new Vector3(1, 0.6, 0.35) },
        uAmbient: { value: new Vector3(0.4, 0.33, 0.36) },
        uSand: { value: new Vector3(0.72, 0.6, 0.46) },
        uNight: { value: 0 },
        uReach: { value: 0 },
        uPhase: { value: 0 },
        uRipples: { value: ripples },
        uStone: { value: new Vector4(0, 0, 0, 0) },
        uTanF: { value: 0.4663 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.fireMat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.fireMat.uniforms.uBg.value = this.texture(fire.src);
  }

  private texture(src: string, onLoad?: () => void): Texture {
    const hit = this.textures.get(src);
    if (hit) return hit;
    const tex = this.loader.load(src, onLoad);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;
    this.textures.set(src, tex);
    return tex;
  }

  preload(src: string): void {
    this.texture(src);
  }

  setSky(sky: SkyPhoto): void {
    const u = this.seaMat.uniforms;
    u.uSky.value = this.texture(sky.src);
    u.uHorizon.value = sky.horizon;
    (u.uLight.value as Vector2).set(...sky.light);
    (u.uSpan.value as Vector2).set(...sky.span);
    (u.uLightCol.value as Vector3).set(...sky.lightColor);
    (u.uAmbient.value as Vector3).set(...sky.ambient);
    (u.uSand.value as Vector3).set(...sky.sand);
    u.uNight.value = sky.night ? 1 : 0;
  }

  setMode(mode: "fire" | "sea"): void {
    this.mode = mode;
    this.mesh.material = mode === "fire" ? this.fireMat : this.seaMat;
  }

  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.scale);
    this.renderer.setSize(w, h, false);
    const res = this.fireMat.uniforms.uRes.value as Vector2;
    res.set(Math.floor(w * this.scale), Math.floor(h * this.scale));
    // Tall screens widen the view so the sea keeps a natural field of view across.
    this.tanF = Math.min(1.1, Math.max(0.4663, 0.62 / (w / h)));
    this.seaMat.uniforms.uTanF.value = this.tanF;
  }

  /** Project a sea point (metres; x right, y up, z ahead of the eye) to frag 0..1. */
  project(x: number, y: number, z: number): [number, number] | null {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    const sa = w / h;
    const pitch = 0.1;
    const tanF = this.tanF;
    const dy = y - 2.4;
    const c = Math.cos(pitch), s = Math.sin(pitch);
    // Inverse of the shader's pitch rotation.
    const cy = dy * c + z * s;
    const cz = -dy * s + z * c;
    if (cz <= 0.05) return null;
    return [0.5 + (x / cz / (tanF * sa)) * 0.5, 0.5 + (cy / cz / tanF) * 0.5];
  }

  /** Metres-per-frag-height at a distance, for sizing the stone. */
  sizeAt(z: number): number {
    return 1 / (2 * this.tanF * Math.max(0.5, z));
  }

  render(time: number, dtMs: number, fire: FireUniforms = FIRE_DEFAULT, sea?: SeaUniforms): void {
    if (this.mode === "fire") {
      const u = this.fireMat.uniforms;
      u.uTime.value = time;
      u.uIntensity.value = fire.intensity;
      (u.uTint.value as Vector3).set(...fire.tint);
      u.uTintMix.value = fire.tintMix;
      u.uFlare.value = fire.flare;
      (u.uMallow.value as Vector4).set(fire.mallow[0], fire.mallow[1], fire.mallow[2], 0);
      (u.uLog.value as Vector2).set(fire.log[0], fire.log[1]);
    } else {
      const u = this.seaMat.uniforms;
      u.uTime.value = time;
      if (sea) {
        u.uReach.value = sea.reach;
        u.uPhase.value = sea.phase;
        const arr = u.uRipples.value as Vector4[];
        for (let i = 0; i < MAX_RIPPLES; i++) {
          const r = sea.ripples[i];
          if (r) arr[i].set(r.x, r.z, r.t, r.strength);
          else arr[i].set(0, 0, -100, 0);
        }
        (u.uStone.value as Vector4).set(...sea.stone);
      }
    }
    this.seaMat.uniforms.uRes.value = this.fireMat.uniforms.uRes.value;
    this.renderer.render(this.scene, this.camera);
    this.adapt(dtMs);
  }

  /** Drop the render scale on slow devices, raise it back when there is headroom. */
  private adapt(dtMs: number): void {
    if (!this.adaptive) return;
    if (dtMs > 40) {
      this.slowFrames++;
      this.fastFrames = 0;
    } else if (dtMs < 20) {
      this.fastFrames++;
      this.slowFrames = Math.max(0, this.slowFrames - 1);
    }
    const cap = Math.min(window.devicePixelRatio || 1, 1.5);
    if (this.slowFrames > 45 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * 0.8);
      this.slowFrames = 0;
      this.resize();
    } else if (this.fastFrames > 240 && this.scale < cap) {
      this.scale = Math.min(cap, this.scale * 1.12);
      this.fastFrames = 0;
      this.resize();
    }
  }

  dispose(): void {
    this.fireMat.dispose();
    this.seaMat.dispose();
    this.mesh.geometry.dispose();
    for (const tex of this.textures.values()) tex.dispose();
    this.renderer.dispose();
  }
}

export { SWASH_PERIOD };
