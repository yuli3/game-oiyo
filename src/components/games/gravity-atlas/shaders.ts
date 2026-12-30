// Gravity Atlas shaders. Nothing on screen is a picture: every world, sun, ring, nebula and the black hole is computed
// per pixel from noise. GLSL ES 3.0 through three's ShaderMaterial.

export const NOISE = /* glsl */ `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(17.1, 3.7, 9.2);
    a *= 0.5;
  }
  return s;
}
float fbm3(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(17.1, 3.7, 9.2);
    a *= 0.5;
  }
  return s;
}
float ridged(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * (1.0 - abs(2.0 * vnoise(p) - 1.0));
    p = p * 2.1 + vec3(5.3, 11.7, 2.9);
    a *= 0.5;
  }
  return s;
}
vec3 hueShift(vec3 c, float h) {
  const vec3 k = vec3(0.57735);
  float ca = cos(h * 6.2831853);
  float sa = sin(h * 6.2831853);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
}
`;

/** Baked once per system into a cube map: stars, a galactic band and a nebula in the system's colours. */
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
export const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform vec3 uTintC;
uniform float uSeed;
${NOISE}
void main() {
  vec3 dir = normalize(vDir);
  vec3 axis = normalize(vec3(0.35, 0.86, 0.36));
  float band = exp(-pow(dot(dir, axis) * 2.6, 2.0));
  vec3 q = dir * 1.6 + uSeed * 7.0;
  float n1 = fbm(q + fbm(q * 2.0) * 0.9);
  float n2 = fbm(dir * 3.4 + n1 * 2.2 + uSeed * 3.0);
  float cloud = smoothstep(0.42, 0.86, n1 * 1.25 + band * 0.22) * (0.45 + 0.55 * band);
  float lane = smoothstep(0.52, 0.7, fbm(dir * 5.5 + 40.0 + uSeed));
  vec3 neb = mix(uTintA, uTintB, smoothstep(0.3, 0.75, n2));
  neb = mix(neb, uTintC, smoothstep(0.62, 0.9, n1 * n2 * 2.2));
  vec3 col = vec3(0.004, 0.006, 0.014);
  col += neb * cloud * (1.0 - 0.75 * lane * band) * 0.24;
  float haze = fbm3(dir * 60.0) * band;
  col += vec3(0.85, 0.82, 1.0) * haze * haze * 0.07;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Stars are computed per pixel every frame (never baked), so they stay pin sharp at any zoom. */
export const STARS = /* glsl */ `
uniform float uSeed;
vec3 starHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
vec3 starLayer(vec3 dir, float scale, float density, float size) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec3 h = starHash(cell + uSeed * 13.0);
  float lum = step(1.0 - density, h.z);
  vec3 at = cell + 0.25 + 0.5 * starHash(cell * 1.7 + 4.0);
  float d = length(p - at);
  float b = pow(starHash(cell + 9.0).y, 7.0) * 4.0 + 0.22;
  vec3 tint = mix(vec3(1.0, 0.74, 0.52), vec3(0.64, 0.8, 1.0), h.x);
  float core = smoothstep(size, 0.0, d);
  return lum * b * tint * core * core;
}
vec3 starField(vec3 dir) {
  vec3 axis = normalize(vec3(0.35, 0.86, 0.36));
  float band = exp(-pow(dot(dir, axis) * 2.6, 2.0));
  vec3 col = starLayer(dir, 140.0, 0.2, 0.2) * 0.7;
  col += starLayer(dir, 260.0, 0.3, 0.24) * (0.3 + 0.7 * band);
  col += starLayer(dir, 55.0, 0.06, 0.12) * 1.8;
  return col;
}
`;

export const SKYBOX_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform samplerCube uSky;
${STARS}
void main() {
  vec3 dir = normalize(vDir);
  gl_FragColor = vec4(textureCube(uSky, dir).rgb + starField(dir), 1.0);
}
`;

export const BODY_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vNormalW;
varying vec3 vWorld;
varying mat3 vRot;
void main() {
  vObj = normalize(position);
  vRot = mat3(modelMatrix);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const LIGHTS = /* glsl */ `
uniform vec4 uLightPos[2];
uniform vec3 uLightCol[2];
vec3 lightDir(int i, vec3 world) {
  return uLightPos[i].w > 0.5 ? normalize(uLightPos[i].xyz - world) : normalize(uLightPos[i].xyz);
}
`;

/** kind: 0 terra, 1 moon, 2 gas, 3 ice, 4 lava, 5 desert. */
export const PLANET_FRAG = /* glsl */ `
precision highp float;
varying vec3 vObj;
varying vec3 vNormalW;
varying vec3 vWorld;
varying mat3 vRot;
uniform int uKind;
uniform float uSeed;
uniform float uTime;
uniform float uDetail;
${LIGHTS}
${NOISE}

float craters(vec3 p, float scale) {
  vec3 q = p * scale;
  vec3 cell = floor(q);
  float h = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = cell + vec3(float(x), float(y), float(z));
    vec3 r = hash33(c + uSeed);
    if (r.z < 0.55) continue;
    float size = 0.22 + 0.3 * r.x;
    float d = length(q - (c + 0.5 + (r - 0.5) * 0.5)) / size;
    h += (smoothstep(0.0, 1.0, d) - 1.0) * 0.6 * (1.0 - step(1.0, d)) + exp(-pow((d - 1.0) * 5.0, 2.0)) * 0.22;
  }
  return h;
}

float height(vec3 p) {
  vec3 s = p + uSeed * 3.17;
  if (uKind == 0) return fbm(s * 1.7 + fbm3(s * 3.0) * 0.5) + 0.22 * ridged(s * 4.0) - 0.12;
  if (uKind == 1) return 0.5 + 0.35 * fbm(s * 3.0) + 0.5 * craters(p, 3.0) + 0.25 * craters(p, 7.0);
  if (uKind == 3) return 0.5 + 0.25 * fbm(s * 2.4) - 0.35 * pow(ridged(s * 2.2), 6.0);
  if (uKind == 4) return 0.5 + 0.3 * fbm(s * 3.0) - 0.5 * pow(ridged(s * 2.6), 5.0);
  if (uKind == 5) return 0.4 * fbm(s * 2.2) + 0.5 * ridged(s * 1.6 + fbm3(s * 5.0) * 0.3);
  return 0.5;
}

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float h = height(p);

  // Relief: bend the normal by the slope of the height field (not for gas, and flat under water).
  float bump = uKind == 2 ? 0.0 : (uKind == 1 ? 1.6 : 0.9) * uDetail;
  if (uKind == 0 && h < 0.5) bump = 0.0;
  if (bump > 0.0) {
    float e = 0.012;
    vec3 t1 = normalize(cross(p, vec3(0.0, 1.0, 0.0) + p.zxy * 0.01));
    vec3 t2 = cross(p, t1);
    float hx = height(normalize(p + t1 * e)) - h;
    float hy = height(normalize(p + t2 * e)) - h;
    vec3 grad = (t1 * hx + t2 * hy) / e;
    vec3 gw = normalize(vRot[0]) * grad.x + normalize(vRot[1]) * grad.y + normalize(vRot[2]) * grad.z;
    N = normalize(N - gw * 0.09 * bump);
  }

  vec3 albedo = vec3(0.5);
  vec3 emissive = vec3(0.0);
  float spec = 0.0;
  float gloss = 30.0;
  float cloud = 0.0;
  float cloudShadow = 0.0;
  float land = 1.0;
  vec3 atmo = vec3(0.0);

  if (uKind == 0) {
    float sea = 0.5;
    land = smoothstep(sea - 0.004, sea + 0.004, h);
    float lat = abs(p.y);
    vec3 deep = vec3(0.012, 0.06, 0.2);
    vec3 shallow = vec3(0.03, 0.26, 0.42);
    vec3 ocean = mix(deep, shallow, smoothstep(sea - 0.16, sea, h));
    float e = (h - sea) / 0.4;
    float dry = fbm3(p * 3.0 + 9.0 + uSeed);
    vec3 ground = mix(vec3(0.07, 0.24, 0.07), vec3(0.3, 0.33, 0.12), smoothstep(0.35, 0.65, dry));
    ground = mix(ground, vec3(0.5, 0.4, 0.24), smoothstep(0.55, 0.8, dry) * (1.0 - smoothstep(0.3, 0.7, lat)));
    ground = mix(ground, vec3(0.35, 0.3, 0.27), smoothstep(0.35, 0.7, e));
    ground = mix(ground, vec3(0.92, 0.95, 1.0), smoothstep(0.7, 0.95, e + lat * 0.5));
    float ice = smoothstep(0.8, 0.9, lat + 0.08 * fbm3(p * 8.0));
    albedo = mix(mix(ocean, ground, land), vec3(0.9, 0.94, 1.0), ice);
    spec = (1.0 - land) * (1.0 - ice) * 0.9;
    gloss = 90.0;
    vec3 cp = p * 2.6 + vec3(uTime * 0.012, 0.0, uTime * 0.004);
    cloud = smoothstep(0.5, 0.74, fbm(cp + fbm3(cp * 2.0 + uTime * 0.01) * 0.8));
    // Cloud shadows use a coarser, slower field than the cloud tops: the shadow
    // under a band stays soft and drifts independently instead of painting the
    // surface with the same fine streak as the cloud (2026-12-30).
    float shadowNoise = fbm(p * 1.45 + vec3(uTime * 0.006, 0.0, uTime * 0.003) + uSeed * 11.0);
    cloudShadow = smoothstep(0.42, 0.72, shadowNoise) * (0.45 + 0.55 * cloud);
    atmo = vec3(0.25, 0.5, 1.0);
  } else if (uKind == 1) {
    float tone = fbm(p * 2.0 + uSeed);
    albedo = mix(vec3(0.2, 0.2, 0.22), vec3(0.62, 0.6, 0.58), smoothstep(0.2, 0.9, h));
    albedo *= 0.75 + 0.5 * tone;
  } else if (uKind == 2) {
    float turb = fbm(vec3(p.x * 2.4, p.y * 9.0, p.z * 2.4) + uSeed * 9.0 + vec3(uTime * 0.01, 0.0, 0.0));
    float swirl = fbm3(vec3(p.x * 6.0, p.y * 16.0, p.z * 6.0) + turb * 2.0);
    float lat = p.y + 0.07 * (turb - 0.5) + 0.02 * (swirl - 0.5);
    float bands = 0.5 + 0.5 * sin(lat * 21.0 + sin(lat * 7.0 + uSeed * 20.0) * 2.0);
    vec3 a = hueShift(vec3(0.82, 0.62, 0.4), uSeed);
    vec3 b = hueShift(vec3(0.46, 0.27, 0.16), uSeed);
    vec3 c = hueShift(vec3(0.95, 0.88, 0.74), uSeed);
    albedo = mix(a, b, smoothstep(0.25, 0.75, bands));
    albedo = mix(albedo, c, smoothstep(0.55, 0.9, swirl) * 0.5);
    // The great storm.
    vec3 sp = p - normalize(vec3(0.6, -0.32, 0.72));
    float storm = smoothstep(0.26, 0.05, length(sp * vec3(1.0, 2.1, 1.0)));
    albedo = mix(albedo, hueShift(vec3(0.85, 0.3, 0.16), uSeed), storm * (0.6 + 0.4 * swirl));
    albedo *= 0.8 + 0.3 * smoothstep(1.0, 0.3, abs(p.y));
    atmo = hueShift(vec3(1.0, 0.75, 0.5), uSeed) * 0.6;
  } else if (uKind == 3) {
    float crack = pow(ridged(p * 2.2 + uSeed * 3.17), 6.0);
    albedo = mix(vec3(0.78, 0.9, 0.98), vec3(0.42, 0.66, 0.86), fbm(p * 3.0 + uSeed));
    albedo = mix(albedo, vec3(0.1, 0.28, 0.5), smoothstep(0.25, 0.7, crack));
    spec = 0.7;
    gloss = 50.0;
    atmo = vec3(0.5, 0.8, 1.0) * 0.4;
  } else if (uKind == 4) {
    float crack = pow(ridged(p * 2.6 + uSeed * 3.17), 5.0);
    float glow = smoothstep(0.22, 0.75, crack);
    albedo = mix(vec3(0.05, 0.04, 0.045), vec3(0.16, 0.1, 0.08), fbm(p * 5.0));
    float pulse = 0.75 + 0.25 * sin(uTime * 0.9 + fbm3(p * 3.0) * 12.0);
    emissive = mix(vec3(1.6, 0.25, 0.02), vec3(2.6, 1.5, 0.3), glow) * glow * pulse;
    atmo = vec3(1.0, 0.35, 0.1) * 0.7;
  } else {
    float tone = fbm(p * 2.5 + uSeed);
    albedo = mix(vec3(0.72, 0.42, 0.2), vec3(0.88, 0.7, 0.44), smoothstep(0.3, 0.8, h));
    albedo = mix(albedo, vec3(0.42, 0.2, 0.12), smoothstep(0.55, 0.85, tone));
    albedo = mix(albedo, vec3(0.95, 0.93, 0.9), smoothstep(0.86, 0.95, abs(p.y) + 0.06 * tone));
    atmo = vec3(1.0, 0.7, 0.45) * 0.55;
  }

  vec3 lit = vec3(0.0);
  vec3 glint = vec3(0.0);
  float day = 0.0;
  vec3 rim = vec3(0.0);
  vec3 N0 = normalize(vNormalW);
  // Thick cloud clusters dim the surface and its glint; the ambient drops a
  // little too, like an overcast day. The cloud tops are mixed back in below.
  float lightKill = 1.0 - 0.72 * cloudShadow;
  vec3 ambient = vec3(0.012, 0.014, 0.022) * (1.0 - 0.45 * cloudShadow);
  for (int i = 0; i < 2; i++) {
    vec3 L = lightDir(i, vWorld);
    float nl = dot(N, L);
    float soft = smoothstep(-0.12, 0.3, dot(N0, L));
    float d = max(nl, 0.0) * soft;
    lit += uLightCol[i] * d * lightKill;
    vec3 H = normalize(L + V);
    glint += uLightCol[i] * pow(max(dot(N, H), 0.0), gloss) * spec * soft * lightKill;
    float lum = dot(uLightCol[i], vec3(0.3333));
    day = max(day, soft * min(lum, 1.0));
    rim += uLightCol[i] * smoothstep(-0.25, 0.5, dot(N0, L));
  }
  vec3 col = albedo * (lit + ambient) + glint;
  // Clouds sit above the surface: they take the light and throw a soft shade.
  col = mix(col * (1.0 - 0.35 * cloud), vec3(0.96, 0.97, 1.0) * (lit + 0.02), cloud * 0.92);
  // The night side of an inhabited world: city lights along the coasts.
  if (uKind == 0) {
    float town = smoothstep(0.52, 0.75, fbm3(p * 7.0 + uSeed * 5.0)) * step(0.72, hash13(floor(p * 90.0)));
    float coast = land * (1.0 - smoothstep(0.5, 0.62, h));
    col += vec3(1.7, 1.05, 0.42) * town * coast * (1.0 - cloud) * (1.0 - smoothstep(0.0, 0.18, day)) * 1.3;
  }
  col += emissive;
  // Air: a bright limb on the lit side.
  float fres = pow(1.0 - max(dot(N0, V), 0.0), 3.2);
  col += atmo * rim * fres * 0.85;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** A shell just outside the surface: the glow of the air against space. */
export const ATMO_FRAG = /* glsl */ `
precision highp float;
varying vec3 vNormalW;
varying vec3 vWorld;
uniform vec3 uColor;
${LIGHTS}
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float edge = max(dot(-N, V), 0.0);
  float glow = pow(edge, 2.2) * smoothstep(0.0, 0.5, edge);
  vec3 light = vec3(0.0);
  for (int i = 0; i < 2; i++) light += uLightCol[i] * smoothstep(-0.45, 0.6, dot(-N, lightDir(i, vWorld)) * -1.0 + 0.0);
  gl_FragColor = vec4(uColor * glow * (light + 0.02) * 0.9, 1.0);
}
`;

export const STAR_FRAG = /* glsl */ `
precision highp float;
varying vec3 vObj;
varying vec3 vNormalW;
varying vec3 vWorld;
uniform float uTime;
uniform vec3 uColor;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  vec3 V = normalize(cameraPosition - vWorld);
  float mu = max(dot(normalize(vNormalW), V), 0.0);
  float t = uTime * 0.05;
  float cells = fbm(p * 9.0 + vec3(t, t * 0.7, -t));
  float flow = fbm(p * 2.6 + cells * 0.7 + vec3(-t * 0.3, t * 0.2, t * 0.25));
  float spots = smoothstep(0.3, 0.16, fbm3(p * 3.2 + 12.0 + t * 0.1));
  float heat = 0.55 + 0.9 * cells * flow * 2.0 - 0.6 * spots;
  vec3 hot = mix(uColor, vec3(1.0, 0.98, 0.92), 0.4);
  vec3 col = mix(uColor * 0.7, hot, smoothstep(0.3, 1.2, heat)) * (0.62 + heat * 0.5);
  // Limb darkening, and a thin hot edge where the corona begins.
  col *= mix(0.45, 1.0, pow(mu, 0.55));
  col += uColor * pow(1.0 - mu, 4.0) * 1.6;
  gl_FragColor = vec4(col, 1.0);
}
`;

/** A camera-facing card behind a star: corona and streamers. */
export const CORONA_VERT = /* glsl */ `
varying vec2 vUv;
uniform float uSize;
void main() {
  vUv = uv * 2.0 - 1.0;
  vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  centre.xy += vUv * uSize;
  gl_Position = projectionMatrix * centre;
}
`;
export const CORONA_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uColor;
uniform float uTime;
uniform float uInner;
${NOISE}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float a = atan(vUv.y, vUv.x);
  float rays = fbm3(vec3(cos(a) * 3.0, sin(a) * 3.0, uTime * 0.04 + r * 1.5));
  float fine = fbm3(vec3(cos(a) * 9.0, sin(a) * 9.0, uTime * 0.07 - r * 3.0));
  float d = max(r - uInner, 0.0) / (1.0 - uInner);
  float glow = exp(-d * 7.0) * 0.45 + exp(-d * 20.0) * 1.1;
  glow *= 0.55 + 0.75 * rays + 0.3 * fine * exp(-d * 4.0);
  glow *= smoothstep(1.0, 0.72, r);
  gl_FragColor = vec4(uColor * glow, 1.0);
}
`;

export const RING_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const RING_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorld;
varying vec3 vLocal;
uniform float uInner;
uniform float uOuter;
uniform float uPlanet;
uniform vec3 uCentre;
uniform vec3 uColor;
uniform float uSeed;
${LIGHTS}
${NOISE}
void main() {
  float r = length(vLocal.xy);
  float t = (r - uInner) / (uOuter - uInner);
  if (t < 0.0 || t > 1.0) discard;
  float bands = fbm(vec3(t * 26.0, uSeed * 9.0, 1.0)) * 0.7 + 0.5 * vnoise(vec3(t * 140.0, 3.0, uSeed));
  float gaps = smoothstep(0.0, 0.03, abs(t - 0.58)) * smoothstep(0.0, 0.012, abs(t - 0.27));
  float alpha = smoothstep(0.3, 0.95, bands) * gaps * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.9, t);
  vec3 L = lightDir(0, vWorld);
  // The giant's shadow across its own rings.
  vec3 oc = vWorld - uCentre;
  float b = dot(oc, L);
  float c = dot(oc, oc) - uPlanet * uPlanet;
  float disc = b * b - c;
  float shadow = (disc > 0.0 && -b + sqrt(disc) > 0.0 && b < 0.0) ? 1.0 - smoothstep(0.0, uPlanet * 0.5, sqrt(disc)) * 0.96 : 1.0;
  if (b > 0.0) shadow = 1.0;
  vec3 col = mix(uColor * 0.55, uColor * 1.25, vnoise(vec3(t * 9.0, uSeed, 0.0)));
  col *= uLightCol[0] * (0.45 + 0.55 * abs(L.y)) * shadow + 0.012;
  gl_FragColor = vec4(col, alpha * 0.9);
}
`;

/**
 * The black hole. Each pixel's light ray is marched through the hole's gravity (the classic -3/2 h^2 r / r^5 bending
 * of a Schwarzschild photon), so the starfield smears into an Einstein ring and the far side of the disc of hot gas
 * rises over the top of the shadow. Lengths are in Schwarzschild radii.
 */
export const HOLE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorld;
uniform vec3 uCentre;
uniform float uRs;
uniform float uExtent;
uniform float uDiscIn;
uniform float uDiscOut;
uniform float uTime;
uniform samplerCube uSky;
${NOISE}
${STARS}
#ifndef STEPS
#define STEPS 90
#endif

vec4 discColour(vec3 hit, vec3 v) {
  float r = length(hit.xz);
  if (r < uDiscIn || r > uDiscOut) return vec4(0.0);
  float t = (r - uDiscIn) / (uDiscOut - uDiscIn);
  float a = atan(hit.z, hit.x);
  // Gas nearer the hole circles faster. Two noise layers, offset in time and cross-faded, shear without winding up.
  float omega = 2.2 * pow(uDiscIn / r, 1.5);
  float streak = 0.0;
  for (int k = 0; k < 2; k++) {
    float ph = fract(uTime * 0.035 + float(k) * 0.5);
    float w = 1.0 - abs(2.0 * ph - 1.0);
    float ang = a + omega * ph * 9.0;
    streak += w * fbm(vec3(cos(ang) * r * 0.75, sin(ang) * r * 0.75, r * 0.9 + float(k) * 7.0));
  }
  float lanes = 0.5 + 0.5 * sin(r * 5.2 + streak * 6.0);
  float dens = smoothstep(0.24, 0.8, streak) * (0.5 + 0.5 * lanes);
  float heat = pow(uDiscIn / r, 1.4);
  vec3 col = mix(vec3(0.85, 0.16, 0.03), vec3(1.0, 0.56, 0.16), smoothstep(0.08, 0.45, heat));
  col = mix(col, vec3(1.0, 0.94, 0.82), smoothstep(0.45, 1.0, heat));
  // Doppler beaming: the side turning toward the eye is brighter and bluer.
  vec3 tangent = vec3(-sin(a), 0.0, cos(a));
  float beta = 0.52 * sqrt(uDiscIn / r);
  float dop = 1.0 / (1.0 + beta * dot(tangent, normalize(v)));
  col = mix(col, col * vec3(0.8, 0.95, 1.25), clamp((dop - 1.0) * 1.2, 0.0, 1.0));
  float bright = (0.28 + 1.9 * heat) * pow(dop, 3.0);
  float alpha = dens * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.55, t);
  return vec4(col * bright, clamp(alpha * 1.25, 0.0, 1.0));
}

void main() {
  vec3 ro = (cameraPosition - uCentre) / uRs;
  vec3 rd = normalize(vWorld - cameraPosition);
  float rmax = uExtent / uRs;
  float b = dot(ro, rd);
  float c = dot(ro, ro) - rmax * rmax;
  float disc = b * b - c;
  if (disc < 0.0) discard;
  vec3 p = ro + rd * max(-b - sqrt(disc), 0.0);
  vec3 v = rd;
  float impact = length(cross(ro, rd));
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  vec4 acc = vec4(0.0);
  bool swallowed = false;
  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p);
    if (r2 < 1.0) { swallowed = true; break; }
    if (r2 > rmax * rmax * 1.05 && dot(p, v) > 0.0) break;
    float r = sqrt(r2);
    float dt = clamp(0.11 * r, 0.04, 1.6);
    // Take smaller steps while skimming the disc plane so thin gas is not stepped over.
    dt = min(dt, max(abs(p.y) * 0.6, 0.05) + 0.02 * r);
    vec3 accel = -1.5 * h2 * p / (r2 * r2 * r);
    vec3 pn = p + v * dt + 0.5 * accel * dt * dt;
    vec3 vn = v + accel * dt;
    if (p.y * pn.y < 0.0) {
      float f = p.y / (p.y - pn.y);
      vec4 dc = discColour(mix(p, pn, f) * uRs, v);
      acc.rgb += (1.0 - acc.a) * dc.rgb * dc.a;
      acc.a += (1.0 - acc.a) * dc.a;
    }
    p = pn;
    v = vn;
  }
  vec3 sky = swallowed ? vec3(0.0) : textureCube(uSky, normalize(v)).rgb + starField(normalize(v));
  // A whisper of light hugging the shadow: the photon ring.
  float ring = swallowed ? 0.0 : exp(-pow((impact - 2.6) * 3.0, 2.0)) * 0.5;
  vec3 col = acc.rgb + (1.0 - acc.a) * (sky + vec3(1.0, 0.8, 0.55) * ring);
  float edge = 1.0 - smoothstep(0.72, 0.98, impact / rmax);
  // Far from the hole the bending is too slight to see: let whatever is really behind (a star, a planet) show through.
  float bent = swallowed ? 1.0 : 1.0 - smoothstep(5.0, 11.0, impact);
  gl_FragColor = vec4(col, edge * max(acc.a, bent));
}
`;

/** Dust: tens of thousands of points whose positions come straight out of the wasm memory every frame. */
export const DUST_VERT = /* glsl */ `
attribute vec4 aState;
uniform float uSize;
uniform float uPixel;
uniform float uThickness;
uniform vec3 uColdCol;
uniform vec3 uHotCol;
uniform float uSpeedRef;
varying vec3 vCol;
varying float vFade;
float h11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  float lift = (h11(id) - 0.5) * 2.0 * uThickness;
  vec4 mv = modelViewMatrix * vec4(aState.x, lift, -aState.y, 1.0);
  gl_Position = projectionMatrix * mv;
  float speed = length(aState.zw);
  float heat = clamp(speed / uSpeedRef, 0.0, 1.4);
  vCol = mix(uColdCol, uHotCol, smoothstep(0.35, 1.1, heat)) * (0.45 + 0.9 * h11(id + 7.0));
  float size = uSize * (0.5 + h11(id + 3.0)) * uPixel / max(-mv.z, 0.001);
  vFade = clamp(size, 0.0, 1.0);
  gl_PointSize = clamp(size, 1.0, 14.0);
}
`;
export const DUST_FRAG = /* glsl */ `
precision highp float;
varying vec3 vCol;
varying float vFade;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(d));
  gl_FragColor = vec4(vCol * a * a * (0.35 + 0.65 * vFade), 1.0);
}
`;

/** Flat ribbons on the orbital plane: the planned path, trails, zone rings. Width is set in screen terms. */
export const RIBBON_VERT = /* glsl */ `
attribute vec2 aSide;
attribute float aEdge;
attribute float aAlong;
uniform float uWidth;
varying float vAcross;
varying float vAlong;
void main() {
  vAcross = aEdge;
  vAlong = aAlong;
  vec3 pos = position + vec3(aSide.x, 0.0, aSide.y) * uWidth * aEdge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;
export const RIBBON_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uDash;
uniform float uFlow;
uniform float uFadeHead;
uniform float uFadeTail;
uniform float uLength;
varying float vAcross;
varying float vAlong;
void main() {
  float core = 1.0 - abs(vAcross);
  float a = smoothstep(0.0, 0.7, core);
  if (uDash > 0.0) a *= smoothstep(0.35, 0.5, fract(vAlong / uDash - uFlow));
  float t = vAlong / max(uLength, 0.0001);
  a *= mix(1.0, t, uFadeHead) * mix(1.0, 1.0 - t, uFadeTail);
  gl_FragColor = vec4(uColor * (0.7 + 0.8 * core), 1.0) * a * uOpacity;
}
`;

export const PLUME_FRAG = /* glsl */ `
precision highp float;
varying vec3 vObj;
varying vec3 vNormalW;
varying vec3 vWorld;
uniform float uPower;
uniform float uTime;
void main() {
  float along = clamp(vObj.y * 0.5 + 0.5, 0.0, 1.0);
  float flick = 0.8 + 0.2 * sin(uTime * 60.0 + along * 20.0);
  vec3 col = mix(vec3(0.3, 0.7, 2.6), vec3(2.6, 2.2, 1.8), along * along);
  gl_FragColor = vec4(col * along * flick * uPower, 1.0);
}
`;
