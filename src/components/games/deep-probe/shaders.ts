// Deep Probe shaders. One light model for everything: a little daylight from far above that fades with depth (with
// caustics in shallow water), the probe's own spotlights, water that eats red first, and murk that closes in.

/** Shared lighting and water. Every fragment shader that draws something solid includes this. */
const WATER = /* glsl */ `
uniform vec3 uCam;
uniform vec3 uLampPos;
uniform vec3 uLampDir;
uniform float uLampRange;
uniform float uSun;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uMurk;
uniform float uTime;
uniform vec4 uPing;   // xyz centre, w radius (negative: none)
uniform float uPingFade;
uniform float uSilt;
uniform vec2 uRes;

float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float caustic(vec2 p) {
  float c = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 q = p * (0.35 + 0.25 * float(i)) + uTime * vec2(0.13, -0.09) * (1.0 + float(i));
    vec2 w = vec2(vnoise(q), vnoise(q + 7.3));
    c += pow(1.0 - abs(sin((q.x + w.x * 2.0) * 3.0) * sin((q.y + w.y * 2.0) * 3.0)), 6.0);
  }
  return c * 0.5;
}
/** Colour of the water looking along a ray: daylight blue above, black below, the lamp's beam lit by the murk. */
vec3 waterColor(vec3 dir, float dist) {
  vec3 base = mix(uDeep, uShallow, clamp(dir.y * 0.5 + 0.5, 0.0, 1.0) * uSun);
  float beam = pow(max(dot(dir, uLampDir), 0.0), 10.0) * (1.0 - exp(-dist / max(uLampRange, 1.0))) * 0.55;
  return base + vec3(0.28, 0.5, 0.56) * beam * (0.45 + 0.8 * uSilt);
}
vec3 lit(vec3 p, vec3 n, vec3 albedo, float shine) {
  vec3 sky = vec3(0.45, 0.72, 0.85) * uSun * (0.3 + 0.7 * max(n.y, 0.0));
  if (uSun > 0.25) sky *= 0.7 + 0.9 * caustic(p.xz) * max(n.y, 0.0) * smoothstep(0.25, 0.9, uSun);
  vec3 L = uLampPos - p; float d = length(L); L /= max(d, 1e-3);
  float cone = smoothstep(0.70, 0.93, dot(-L, uLampDir));
  float fall = exp(-d / max(uLampRange, 1.0) * 1.05) / (1.0 + d * d * 0.002);
  vec3 tint = exp(-vec3(0.11, 0.04, 0.03) * d);
  float diff = max(dot(n, L), 0.0);
  vec3 V = normalize(uCam - p);
  float spec = pow(max(dot(reflect(-L, n), V), 0.0), 24.0) * shine;
  vec3 lamp = (diff * albedo + spec) * cone * fall * tint * vec3(2.1, 1.95, 1.75);
  // The belly light: a wide pool on the floor right under the probe, so height above the bottom reads at a glance.
  vec3 under = albedo * max(n.y, 0.0) * exp(-d / max(uLampRange, 1.0) * 1.6) * tint * smoothstep(-0.2, 0.6, (uLampPos.y - p.y) / max(d, 1e-3)) * 0.55;
  // A soft work light on the chase camera, so what is close stays readable from behind.
  float dc = length(uCam - p);
  vec3 fill = albedo * 0.55 * max(dot(n, V), 0.0) * exp(-dc / 20.0) * exp(-vec3(0.1, 0.035, 0.025) * dc);
  // A faint cold rim so shapes still read in the black water far from the lamps.
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0) * exp(-dc / 80.0) * (1.0 - uSun);
  return albedo * (sky + vec3(0.035, 0.05, 0.065) + vec3(0.035, 0.055, 0.07) * (1.0 - uSun)) + lamp + under + fill + vec3(0.1, 0.22, 0.26) * rim;
}
vec3 fogged(vec3 c, vec3 p) {
  vec3 to = p - uCam; float d = length(to);
  float f = 1.0 - exp(-d / (uMurk * (1.0 - 0.55 * uSilt)));
  vec3 col = mix(c, waterColor(to / max(d, 1e-3), d), f);
  if (uPing.w > 0.0) {
    float r = length(p - uPing.xyz);
    float band = exp(-pow((r - uPing.w) / 1.6, 2.0)) * uPingFade;
    col += vec3(0.2, 0.95, 0.85) * band * 0.9;
  }
  vec2 q = gl_FragCoord.xy / uRes - 0.5;
  return col * (1.0 - dot(q, q) * 0.9);
}
`;

export const TERRAIN_VS = /* glsl */ `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
uniform mat4 uViewProj;
out vec3 vPos; out vec3 vNormal;
void main() { vPos = aPos; vNormal = aNormal; gl_Position = uViewProj * vec4(aPos, 1.0); }
`;
export const TERRAIN_FS = /* glsl */ `
${WATER}
uniform vec3 uSand;
uniform vec3 uRock;
uniform float uOoze;
in vec3 vPos; in vec3 vNormal;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  float slope = 1.0 - n.y;
  float grain = vnoise(vPos.xz * 1.7) * 0.5 + vnoise(vPos.xz * 6.1) * 0.25 + vnoise(vPos.xz * 0.21) * 0.5;
  // Ripple marks in sand, smoothed away into ooze in the deep.
  float ripple = sin(vPos.x * 1.9 + vnoise(vPos.xz * 0.3) * 6.0) * 0.5 + 0.5;
  vec3 sand = uSand * (0.78 + 0.3 * grain) * mix(0.9 + 0.12 * ripple, 1.0, uOoze);
  vec3 rock = uRock * (0.6 + 0.5 * vnoise(vPos.xz * 2.3 + vPos.y));
  vec3 albedo = mix(sand, rock, smoothstep(0.22, 0.45, slope + (grain - 0.6) * 0.2));
  // Marine snow settles as pale specks.
  albedo += vec3(0.25) * step(0.985, hash12(floor(vPos.xz * 9.0)));
  vec3 bump = normalize(n + vec3(vnoise(vPos.xz * 3.0) - 0.5, 0.0, vnoise(vPos.zx * 3.0) - 0.5) * 0.35);
  outColor = vec4(fogged(lit(vPos, bump, albedo, 0.15), vPos), 1.0);
}
`;

export const SOLID_VS = /* glsl */ `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uWobble;
out vec3 vPos; out vec3 vNormal; out vec3 vLocal;
void main() {
  vec3 p = aPos;
  // Rock columns get a lumpy outline from their height.
  if (uWobble > 0.0) { float k = sin(p.y * 2.3 + atan(p.z, p.x) * 3.0) * 0.12 + sin(p.y * 5.1) * 0.06; p.xz *= 1.0 + k * uWobble; }
  vec4 w = uModel * vec4(p, 1.0);
  vPos = w.xyz; vLocal = aPos; vNormal = mat3(uModel) * aNormal;
  gl_Position = uViewProj * w;
}
`;
export const SOLID_FS = /* glsl */ `
${WATER}
uniform vec3 uColor;
uniform vec3 uGlow;
uniform float uShine;
uniform float uStone;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 albedo = uColor;
  if (uStone > 0.0) albedo *= 0.65 + 0.55 * vnoise(vLocal.xz * 3.0 + vLocal.y * 2.0) * uStone;
  vec3 c = lit(vPos, n, albedo, uShine) + uGlow;
  outColor = vec4(fogged(c, vPos), 1.0);
}
`;

/** Glowing things that ignore the light: rings, markers, lamps, jellyfish. Additive. */
export const GLOW_FS = /* glsl */ `
${WATER}
uniform vec3 uColor;
uniform float uAlpha;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
out vec4 outColor;
void main() {
  vec3 to = vPos - uCam; float d = length(to);
  float rim = 1.0 - abs(dot(normalize(vNormal), to / max(d, 1e-3)));
  float fade = exp(-d / (uMurk * 1.6));
  outColor = vec4(uColor * (0.55 + 0.9 * rim) * uAlpha * fade, 1.0);
}
`;

export const FISH_VS = /* glsl */ `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 iPos;
layout(location = 3) in vec3 iTurn; // yaw, pitch, phase
uniform mat4 uViewProj;
uniform float uSize;
out vec3 vPos; out vec3 vNormal; out float vSide;
void main() {
  vec3 p = aPos * uSize;
  // The tail swings more than the head.
  float swing = sin(iTurn.z) * 0.35 * smoothstep(0.0, -1.0, aPos.z);
  p.x += swing * uSize * (-aPos.z);
  float cy = cos(iTurn.x), sy = sin(iTurn.x), cp = cos(iTurn.y), sp = sin(iTurn.y);
  vec3 q = vec3(p.x, p.y * cp + p.z * sp, -p.y * sp + p.z * cp);
  vec3 w = vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy) + iPos;
  vec3 n = aNormal;
  n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
  vPos = w; vNormal = n; vSide = aPos.y;
  gl_Position = uViewProj * vec4(w, 1.0);
}
`;
export const FISH_FS = /* glsl */ `
${WATER}
uniform vec3 uColor;
uniform vec3 uBelly;
uniform vec3 uGlow;
in vec3 vPos; in vec3 vNormal; in float vSide;
out vec4 outColor;
void main() {
  vec3 albedo = mix(uBelly, uColor, smoothstep(-0.05, 0.08, vSide));
  vec3 c = lit(vPos, normalize(vNormal), albedo, 0.9) + uGlow * step(vSide, -0.04);
  outColor = vec4(fogged(c, vPos), 1.0);
}
`;

export const JELLY_VS = /* glsl */ `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 iPos;
layout(location = 3) in vec2 iSize; // size, pulse
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vPos; out vec3 vNormal; out float vTent;
void main() {
  float beat = sin(iSize.y);
  vec3 p = aPos;
  float tent = step(aPos.y, -0.02);
  // The bell squeezes in on a beat; tentacles trail and sway.
  if (tent < 0.5) { p.xz *= 1.0 - 0.18 * max(beat, 0.0); p.y *= 1.0 + 0.15 * max(beat, 0.0); }
  else { p.x += sin(uTime * 1.3 + aPos.y * 3.0 + iPos.x) * 0.15 * -aPos.y; p.z += cos(uTime * 1.1 + aPos.y * 2.0 + iPos.z) * 0.15 * -aPos.y; }
  vec3 w = p * iSize.x + iPos;
  vPos = w; vNormal = aNormal; vTent = tent;
  gl_Position = uViewProj * vec4(w, 1.0);
}
`;
export const JELLY_FS = /* glsl */ `
${WATER}
uniform vec3 uColor;
in vec3 vPos; in vec3 vNormal; in float vTent;
out vec4 outColor;
void main() {
  vec3 to = vPos - uCam; float d = length(to);
  float rim = 1.0 - abs(dot(normalize(vNormal), to / max(d, 1e-3)));
  float fade = exp(-d / (uMurk * 1.4));
  vec3 c = uColor * (0.25 + 1.2 * rim * rim) * (vTent > 0.5 ? 0.6 : 1.0);
  // Lit by the lamp they glow brighter.
  vec3 L = uLampPos - vPos; float dl = length(L);
  c += vec3(0.5, 0.6, 0.7) * smoothstep(0.8, 0.95, dot(-L / max(dl, 1e-3), uLampDir)) * exp(-dl / uLampRange) * 0.6;
  outColor = vec4(c * fade, 1.0);
}
`;

/** Marine snow: specks of drifting matter in a box that follows the camera. Additive points. */
export const SNOW_VS = /* glsl */ `
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform float uTime;
uniform float uBox;
uniform vec3 uDrift;
uniform vec3 uLampPos;
uniform vec3 uLampDir;
uniform float uLampRange;
uniform float uSun;
uniform float uScale;
out float vLight;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  vec3 seed = vec3(h(id * 1.13), h(id * 2.71 + 3.0), h(id * 0.37 + 9.0));
  vec3 p = seed * uBox + uDrift * uTime + vec3(sin(uTime * 0.3 + id) * 0.4, -uTime * 0.05 * (0.5 + seed.y), cos(uTime * 0.27 + id) * 0.4);
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  vec3 L = p - uLampPos; float dl = length(L);
  float cone = smoothstep(0.82, 0.97, dot(L / max(dl, 1e-3), uLampDir)) * exp(-dl / uLampRange * 1.6);
  float d = length(p - uCam);
  vLight = (cone * 1.5 + 0.12 * uSun + 0.05) * smoothstep(uBox * 0.5, uBox * 0.3, d);
  gl_Position = uViewProj * vec4(p, 1.0);
  gl_PointSize = clamp(uScale * (0.6 + seed.z) / max(d, 0.3), 1.0, 6.0);
}
`;
export const SNOW_FS = /* glsl */ `
in float vLight;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.25, 0.0, dot(c, c));
  outColor = vec4(vec3(0.8, 0.88, 0.9) * vLight * a, 1.0);
}
`;

/** Shimmering hot water above a vent: rising specks that fade as they climb. Additive points. */
export const PLUME_VS = /* glsl */ `
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uBase;
uniform float uTime;
uniform float uPower;
uniform float uScale;
out float vLife;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  float life = fract(uTime * (0.12 + 0.05 * h(id)) * uPower + h(id * 3.7));
  float a = h(id * 1.9) * 6.2832, r = (0.3 + life * 2.4) * sqrt(h(id * 5.3));
  vec3 p = uBase + vec3(cos(a + life * 3.0) * r, life * 22.0, sin(a + life * 3.0) * r);
  vLife = life;
  float d = length(p - uCam);
  gl_Position = uViewProj * vec4(p, 1.0);
  gl_PointSize = clamp(uScale * (1.0 + life * 3.0) / max(d, 0.5), 1.0, 14.0);
}
`;
export const PLUME_FS = /* glsl */ `
uniform vec3 uColor;
in float vLife;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.25, 0.0, dot(c, c)) * (1.0 - vLife) * 0.35;
  outColor = vec4(uColor * a, 1.0);
}
`;

/** The far water behind everything: a full-screen pass coloured like the murk in each direction. */
export const BACK_VS = /* glsl */ `
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }
`;
export const BACK_FS = /* glsl */ `
${WATER}
uniform mat4 uInvViewProj;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 a = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(a.xyz / a.w - uCam);
  vec3 c = waterColor(dir, 400.0);
  // Light from the surface far above in shallow water: soft shafts.
  if (uSun > 0.2) c += vec3(0.25, 0.4, 0.45) * uSun * pow(max(dir.y, 0.0), 2.0) * (0.6 + 0.4 * vnoise(vec2(dir.x * 9.0 + uTime * 0.1, dir.z * 9.0)));
  vec2 q = gl_FragCoord.xy / uRes - 0.5;
  outColor = vec4(c * (1.0 - dot(q, q) * 0.9), 1.0);
}
`;

/** A cloud of silt kicked up where the probe hits the bottom: points fly out and settle as uAge runs 0 → 1. */
export const PUFF_VS = /* glsl */ `
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uBase;
uniform float uAge;
uniform float uPower;
uniform float uScale;
out float vFade;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  vec3 dir = normalize(vec3(h(id * 1.7) - 0.5, h(id * 2.3) * 0.8 + 0.1, h(id * 3.1) - 0.5) + 1e-3);
  float go = 1.0 - exp(-uAge * 4.0);
  vec3 p = uBase + dir * go * (1.2 + 2.6 * h(id * 4.7)) * (0.6 + uPower) - vec3(0.0, uAge * uAge * 0.8, 0.0);
  vFade = (1.0 - uAge) * (0.5 + 0.5 * h(id * 6.1));
  float d = length(p - uCam);
  gl_Position = uViewProj * vec4(p, 1.0);
  gl_PointSize = clamp(uScale * (1.0 + go * 2.0) / max(d, 0.5), 1.0, 18.0);
}
`;
export const PUFF_FS = /* glsl */ `
uniform vec3 uColor;
in float vFade;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.25, 0.0, dot(c, c)) * vFade * 0.5;
  outColor = vec4(uColor * a, 1.0);
}
`;
