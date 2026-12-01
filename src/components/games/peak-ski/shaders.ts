// Peak Ski shaders (2026-12-01). One atmosphere model is shared by the sky, the mountain and the props,
// so a ridge 20 km away fades into exactly the colour of the sky behind it.

export const ATMOSPHERE = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSkyTop;
uniform vec3 uSkyHor;
uniform float uFogDen;
uniform float uFogBase;

vec3 skyColor(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uSkyHor, uSkyTop, pow(up, 0.45));
  float s = max(dot(d, uSun), 0.0);
  // Warm halo round the sun, strongest along the horizon.
  c += uSunCol * (pow(s, 6.0) * 0.16 + pow(s, 40.0) * 0.3) * (1.0 - up * 0.6);
  return c;
}

vec3 applyFog(vec3 col, vec3 wpos) {
  vec3 v = wpos - cameraPosition;
  float d = length(v);
  float mid = (cameraPosition.y + wpos.y) * 0.5;
  float den = uFogDen * exp(-(mid - uFogBase) / 1500.0);
  float f = 1.0 - exp(-d * den);
  vec3 dir = v / max(d, 1.0);
  vec3 haze = skyColor(normalize(vec3(dir.x, 0.03 + max(dir.y, 0.0) * 0.4, dir.z)));
  return mix(col, haze, clamp(f, 0.0, 1.0));
}
`;

export const NOISE = /* glsl */ `
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// Value noise with analytic derivatives: x = value, yz = gradient.
vec3 noised(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
              du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noised(p).x; p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

export const TERRAIN_VERT = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const TERRAIN_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW;
varying vec3 vN;
uniform sampler2D uLight;
uniform float uSize;
uniform vec3 uHole;       // x, z, half size: the close-up patch covers this square
uniform float uGeoNormal; // 1 on built snow shapes (jumps), which shade by their own geometry
uniform float uSnowline;
uniform float uTreeline;
uniform float uGlacier;
uniform vec3 uRockA;
uniform vec3 uRockB;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform float uSunPower;
uniform float uDetail;
${ATMOSPHERE}
${NOISE}

void main() {
  if (uHole.z > 0.0 && abs(vW.x - uHole.x) < uHole.z && abs(vW.z - uHole.y) < uHole.z) discard;
  vec2 uv = vW.xz / uSize + 0.5;
  vec4 L = texture2D(uLight, uv);
  vec3 n = vec3(L.r * 2.0 - 1.0, 0.0, L.g * 2.0 - 1.0);
  n.y = sqrt(max(1.0 - n.x * n.x - n.z * n.z, 0.04));
  if (uGeoNormal > 0.5) n = normalize(vN); // only built shapes carry normals; the mountain has none
  float dist = length(vW - cameraPosition);
  float near = 1.0 - smoothstep(40.0, 320.0, dist);
  float mid = 1.0 - smoothstep(500.0, 5000.0, dist);

  vec3 nA = noised(vW.xz * 0.004 + 3.1);
  vec3 nB = noised(vW.xz * 0.021);
  vec3 nC = noised(vW.xz * 0.11 + 9.0);
  float slope = n.y;
  // Fine noise turns to static on far slopes seen edge-on: let it settle to its mean there.
  float fineFar = smoothstep(500.0, 2600.0, dist);
  nC.x = mix(nC.x, 0.5, fineFar);
  float rock = smoothstep(0.69, 0.57, slope + (nB.x - 0.5) * 0.14 + (nC.x - 0.5) * 0.06);
  rock *= 1.0 - uGeoNormal;

  // Snow relief: rolling drifts, wind-cut ridges, grain. Rock gets blockier relief.
  vec2 g = vec2(0.0);
  g += nB.yz * 0.021 * 3.6 * mid;
  g += nC.yz * 0.11 * 0.55 * mid;
  if (uDetail > 0.5) {
    vec3 nD = noised(vec2(vW.x * 0.7 + vW.z * 0.25, vW.z * 0.28 - vW.x * 0.1) + 4.0); // sastrugi, stretched downwind
    vec3 nE = noised(vW.xz * 3.1);
    g += vec2(nD.y * 0.7 + nD.z * -0.1, nD.y * 0.25 + nD.z * 0.28) * 0.2 * near;
    g += nE.yz * 3.1 * 0.012 * near * near;
  }
  vec3 nr = noised(vW.xz * 0.045 + vW.y * 0.02);
  nr.x = mix(nr.x, 0.5, smoothstep(1500.0, 7000.0, dist));
  g = mix(g, g * 2.2 + nr.yz * 0.5 + nC.yz * 0.25, rock);
  vec3 nd = normalize(vec3(n.x - g.x, n.y, n.z - g.y));

  // Surfaces.
  vec3 snow = vec3(0.93, 0.955, 1.0) * (0.86 + 0.08 * nA.x + 0.06 * nC.x);
  float strata = sin(vW.y * 0.055 + nA.x * 9.0 + nB.x * 3.0) * 0.5 + 0.5;
  vec3 rockCol = mix(uRockA, uRockB, clamp(nr.x * 0.7 + strata * 0.45, 0.0, 1.0)) * (0.75 + 0.5 * nC.x);
  float ledge = smoothstep(0.80, 0.93, nd.y) * 0.75; // snow caught on rock ledges
  rockCol = mix(rockCol, snow, ledge);
  vec3 albedo = mix(snow, rockCol, rock);

  // Crevasses follow the contours of a glacier: thin blue cracks every twenty-odd metres of fall.
  float gl = uGlacier * smoothstep(2250.0, 2500.0, vW.y) * smoothstep(3900.0, 3500.0, vW.y);
  if (gl > 0.0) {
    float zone = smoothstep(0.58, 0.74, nA.x) * smoothstep(0.35, 0.6, nC.x + nB.x * 0.4) * smoothstep(0.97, 0.93, slope) * (1.0 - rock);
    float band = abs(fract(vW.y / 27.0 + nB.x * 2.2 + nC.x * 0.5) - 0.5);
    float crack = smoothstep(0.07, 0.015, band) * zone * gl * smoothstep(60.0, 260.0, dist);
    albedo = mix(albedo, vec3(0.2, 0.42, 0.62), crack * 0.6);
    float seracs = smoothstep(0.62, 0.8, nA.x) * gl * (1.0 - rock);
    albedo = mix(albedo, vec3(0.72, 0.86, 0.98), seracs * 0.35 * smoothstep(0.4, 0.7, nC.x));
  }

  // Far forest: beyond the planted trees the woods are a dark mottled carpet, frosted on top.
  float wood = smoothstep(uTreeline + 40.0, uTreeline - 160.0, vW.y + (nB.x - 0.5) * 220.0) * smoothstep(0.66, 0.8, slope) * smoothstep(170.0, 430.0, dist);
  float canopy = mix(noised(vW.xz * 0.16).x, nB.x * 0.6 + 0.2, smoothstep(350.0, 1400.0, dist));
  vec3 woodCol = mix(vec3(0.045, 0.075, 0.06), vec3(0.62, 0.68, 0.74), smoothstep(0.45, 0.95, canopy) * 0.7);
  albedo = mix(albedo, woodCol, wood * (0.72 + 0.28 * nB.x));
  // Valley floors under the snowline thin out to winter earth and meadow.
  float bare = smoothstep(uSnowline + 120.0, uSnowline - 180.0, vW.y + (nB.x - 0.5) * 160.0) * (1.0 - wood);
  albedo = mix(albedo, mix(vec3(0.2, 0.2, 0.14), vec3(0.33, 0.31, 0.24), nC.x), bare * 0.8);
  float snowy = (1.0 - rock * (1.0 - ledge)) * (1.0 - wood) * (1.0 - bare * 0.8);

  // Light.
  float sh = L.b;
  float ao = mix(1.0, L.a, 0.9);
  float ndl = dot(nd, uSun);
  float wrap = max((ndl + 0.3) / 1.3, 0.0);
  float diff = mix(max(ndl, 0.0), wrap, snowy * 0.55);
  vec3 amb = mix(uGroundAmb, uSkyAmb, nd.y * 0.5 + 0.5) * ao;
  vec3 col = albedo * (uSunCol * uSunPower * diff * sh + amb);

  vec3 V = normalize(cameraPosition - vW);
  vec3 H = normalize(V + uSun);
  float ndh = max(dot(nd, H), 0.0);
  col += uSunCol * pow(ndh, 48.0) * 0.22 * sh * snowy;
  // Glitter: single grains catching the sun, flickering as the view moves.
  if (uDetail > 0.5) {
    // Every few centimetres a crystal with its own tilt: it flashes only when it mirrors the sun into the eye.
    vec2 gp = vW.xz * 22.0, gc = floor(gp);
    vec2 jit = vec2(hash21(gc + 3.7), hash21(gc + 9.1));
    vec3 tilt = normalize(nd + (vec3(hash21(gc + 17.3), 0.5, hash21(gc + 29.9)) - 0.5) * 1.5);
    float flash = pow(max(dot(tilt, H), 0.0), 220.0) * smoothstep(0.3, 0.08, length(fract(gp) - 0.25 - jit * 0.5));
    col += uSunCol * flash * 7.0 * (1.0 - smoothstep(4.0, 38.0, dist)) * sh * snowy;
  }
  // Snow glows a little towards the sky at grazing angles.
  col += uSkyAmb * pow(1.0 - max(dot(nd, V), 0.0), 4.0) * 0.18 * snowy;

  col = applyFog(col, vW);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  gl_Position = p.xyww;
}
`;

export const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uCloud;
uniform float uTime;
${ATMOSPHERE}
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float s = max(dot(d, uSun), 0.0);
  col += uSunCol * (smoothstep(0.99955, 0.9998, s) * 14.0 + pow(s, 900.0) * 2.5);
  if (d.y > 0.0) {
    // High cirrus, drawn out along the wind.
    vec2 p = d.xz / (d.y + 0.22) * 1.5 + vec2(uTime * 0.004, 0.0);
    float c = fbm(vec2(p.x * 0.9, p.y * 2.6) + fbm(p * 0.7) * 1.4);
    float cover = smoothstep(1.0 - uCloud * 0.62, 1.05, c + 0.42) * smoothstep(0.0, 0.16, d.y);
    vec3 lit = mix(uSkyHor * 1.05 + 0.06, uSunCol * 1.25, pow(s, 3.0) * 0.6 + 0.25);
    col = mix(col, lit, cover * 0.85);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Trees and boulders: instanced, lit like the snow, darkened where the mountain's shadow falls.
export const PROP_VERT = /* glsl */ `
attribute float aPart; // 0 trunk or bare rock, 1 foliage
varying vec3 vW;
varying vec3 vN;
varying float vPart;
varying float vSh;
varying float vSeed;
uniform sampler2D uLight;
uniform float uSize;
uniform float uTime;
uniform float uSway;
void main() {
  vec4 base = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vSeed = fract(base.x * 0.137 + base.z * 0.291);
  vec3 p = position;
  float bend = uSway * p.y * p.y * 0.0016;
  p.x += sin(uTime * 1.3 + vSeed * 6.28) * bend;
  p.z += cos(uTime * 1.1 + vSeed * 4.0) * bend * 0.6;
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vPart = aPart;
  vSh = texture2D(uLight, base.xz / uSize + 0.5).b;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const PROP_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW;
varying vec3 vN;
varying float vPart;
varying float vSh;
varying float vSeed;
uniform vec3 uBase;
uniform vec3 uTrunk;
uniform float uSnowCap;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform float uSunPower;
${ATMOSPHERE}
${NOISE}
void main() {
  vec3 n = normalize(vN);
  float nz = noised(vW.xz * 1.7 + vW.y * 0.9).x;
  vec3 base = mix(uTrunk, uBase * (0.75 + 0.5 * vSeed), vPart);
  float cap = smoothstep(0.3, 0.72, n.y + (nz - 0.5) * 0.75) * uSnowCap;
  vec3 albedo = mix(base, vec3(0.93, 0.955, 1.0), cap);
  float ndl = dot(n, uSun);
  float diff = mix(max(ndl, 0.0), max((ndl + 0.35) / 1.35, 0.0), 0.6);
  vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5);
  vec3 col = albedo * (uSunCol * uSunPower * diff * vSh + amb * 0.9);
  col = applyFog(col, vW);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Long tree shadows on the snow: one soft quad per tree, laid along the sun.
export const SHADOW_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
varying float vSh;
uniform sampler2D uLight;
uniform float uSize;
void main() {
  vUv = uv;
  #ifdef USE_INSTANCING
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #else
  vec4 w = modelMatrix * vec4(position, 1.0);
  #endif
  vW = w.xyz;
  vSh = texture2D(uLight, w.xz / uSize + 0.5).b;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const SHADOW_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vW;
varying float vSh;
uniform vec3 uShade;
uniform float uShape; // 0 conifer silhouette, 1 round blob
uniform float uAlpha;
${ATMOSPHERE}
void main() {
  float a;
  if (uShape < 0.5) {
    float w = abs(vUv.x - 0.5) * 2.0;
    float taper = 1.0 - vUv.y * 0.9;
    a = smoothstep(taper, taper * 0.35, w) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
  } else {
    float r = length(vUv - 0.5) * 2.0;
    a = smoothstep(1.0, 0.25, r);
  }
  a *= uAlpha * smoothstep(0.25, 0.8, vSh);
  if (a < 0.01) discard;
  gl_FragColor = vec4(applyFog(uShade, vW), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const SPRAY_VERT = /* glsl */ `
attribute vec2 aLife; // x: 0 new .. 1 dead, y: size in metres
varying float vLife;
uniform float uPx;
void main() {
  vLife = aLife.x;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aLife.x >= 1.0 ? 0.0 : aLife.y * (0.6 + aLife.x * 1.6) * uPx / max(-mv.z, 0.5);
}
`;

export const SPRAY_FRAG = /* glsl */ `
precision highp float;
varying float vLife;
uniform vec3 uTint;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.1, r) * (1.0 - vLife) * (1.0 - vLife) * 0.6;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uTint, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Diamond dust: ice crystals hanging in the air round the camera. They give the eye something to
// measure speed against on a featureless snowfield.
export const DUST_VERT = /* glsl */ `
attribute float aSeed;
varying float vTw;
uniform float uTime;
uniform float uPx;
uniform vec3 uBox;
void main() {
  vec3 drift = vec3(uTime * 0.9, -uTime * 0.5, uTime * 0.35) * (0.6 + aSeed);
  vec3 p = mod(position + drift - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(-mv.z, 0.5);
  vTw = (0.5 + 0.5 * sin(uTime * (3.0 + aSeed * 5.0) + aSeed * 40.0)) * smoothstep(uBox.z * 0.5, uBox.z * 0.25, d) * smoothstep(0.6, 3.0, d);
  gl_PointSize = (0.018 + aSeed * 0.022) * uPx / d;
}
`;

export const DUST_FRAG = /* glsl */ `
precision highp float;
varying float vTw;
uniform vec3 uTint;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, r) * vTw;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uTint, a * 0.55);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const TRACK_VERT = /* glsl */ `
attribute float aFade;
varying float vFade;
varying vec3 vW;
void main() {
  vFade = aFade;
  vW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const TRACK_FRAG = /* glsl */ `
precision highp float;
varying float vFade;
varying vec3 vW;
uniform vec3 uShade;
${ATMOSPHERE}
void main() {
  if (vFade < 0.01) discard;
  gl_FragColor = vec4(applyFog(uShade, vW), vFade * 0.24);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// The gate to aim for: a curtain of light between the poles and a beam you can see from far up the hill.
export const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BEAM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uTint;
uniform float uAlpha;
uniform float uTime;
void main() {
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
  float up = pow(1.0 - vUv.y, 1.6);
  float pulse = 0.75 + 0.25 * sin(uTime * 5.0 - vUv.y * 9.0);
  gl_FragColor = vec4(uTint, edge * (0.25 + 0.75 * up) * pulse * uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
