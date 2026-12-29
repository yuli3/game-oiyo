/**
 * OIYO Cosmos WebGL 2 AAA VFX Renderer (zero Three.js, 0KB external textures).
 *
 * Four-pass GPU pipeline running at 60fps:
 *  1. Volumetric Deep-Space Nebula & Parallax Starfield backdrop shader
 *  2. Camera-facing 3D Volumetric Glowing Plasma Ribbon meshes (Kepler elliptical helices,
 *     Moon sub-helix, Sun's vertical Galactic Bobbing sine wave, Laniakea Great Attractor filaments)
 *  3. 14,000+ GPU Additive Airy-Disk Point-Sprite Particles (solar wind, 3D Milky Way spiral disk,
 *     Laniakea supercluster galaxies, and Milky Way × Andromeda tidal merger)
 *  4. Procedural Ray-Shaded 3D Celestial Bodies (boiling turbulent Sun + anamorphic flare,
 *     atmospheric rim-lit Earth, banded Jupiter, tilted multi-ring Saturn, glowing Halley Comet)
 */

import {
  HELICAL_PLANETS,
  buildGalaxyStars,
  galaxyMergerStarPos,
  helicalPlanetPosition,
  moonOffsetPosition,
  sunGalacticPosition,
  type CosmicMode,
  type CosmicScale,
  type GalaxyStar,
  type Vec3,
} from './event-horizon';
import type { ResolvedQualityTier } from './engine/quality-tier';

export interface CosmosRenderParams {
  readonly mode: Exclude<CosmicMode, 'blackhole'>;
  readonly scale: CosmicScale;
  readonly helical: boolean;
  readonly bobbing: boolean;
  readonly solarMass: number;
  readonly flightSpeed: number;
  readonly mergerGyr: number;
  readonly autoOrbit: boolean;
  readonly playing: boolean;
  readonly reducedMotion: boolean;
  readonly quality: ResolvedQualityTier;
}

// ---------- SHARED MAT4 / CAMERA HELPERS ----------

interface Mat4Basis {
  vp: Float32Array;
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  fwd: Vec3;
}

function buildCamera(az: number, el: number, dist: number, aspect: number, target: Vec3): Mat4Basis {
  const cosE = Math.cos(el);
  const eyeX = target.x + Math.sin(az) * cosE * dist;
  const eyeY = target.y + Math.sin(el) * dist;
  const eyeZ = target.z + Math.cos(az) * cosE * dist;

  let fx = target.x - eyeX;
  let fy = target.y - eyeY;
  let fz = target.z - eyeZ;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen; fy /= fLen; fz /= fLen;

  let rx = -fz;
  let rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen; rz /= rLen;

  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;

  const near = 0.2;
  const far = 260.0;
  const fovY = 0.78;
  const f = 1 / Math.tan(fovY * 0.5);
  const nf = 1 / (near - far);

  const vw0 = -(rx * eyeX + rz * eyeZ);
  const vw1 = -(ux * eyeX + uy * eyeY + uz * eyeZ);
  const vw2 = fx * eyeX + fy * eyeY + fz * eyeZ;

  const p00 = f / Math.max(0.25, aspect);
  const p11 = f;
  const p22 = (far + near) * nf;
  const p32 = 2 * far * near * nf;

  const vp = new Float32Array(16);
  vp[0] = p00 * rx;  vp[1] = p11 * ux;  vp[2] = p22 * -fx; vp[3] = fx;
  vp[4] = 0;         vp[5] = p11 * uy;  vp[6] = p22 * -fy; vp[7] = fy;
  vp[8] = p00 * rz;  vp[9] = p11 * uz;  vp[10] = p22 * -fz; vp[11] = fz;
  vp[12] = p00 * vw0; vp[13] = p11 * vw1; vp[14] = p22 * vw2 + p32; vp[15] = -vw2;

  return {
    vp,
    eye: { x: eyeX, y: eyeY, z: eyeZ },
    right: { x: rx, y: 0, z: rz },
    up: { x: ux, y: uy, z: uz },
    fwd: { x: fx, y: fy, z: fz },
  };
}

// ---------- SHADER 1: DEEP SPACE VOLUMETRIC NEBULA BACKDROP ----------

const BG_VERT = /* glsl */ `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = P[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.999, 1.0);
}
`;

const BG_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uRes;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTime;
uniform float uSceneTint; // 0=solar, 1=galactic, 2=supercluster, 3=merger
out vec4 outColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i += 1) {
    v += a * noise2(p);
    p = r * p * 2.06;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / max(vec2(1.0), uRes)) * 2.0 - 1.0;
  ndc.x *= uRes.x / max(1.0, uRes.y);
  vec3 dir = normalize(uCamFwd * 1.45 + uCamRight * ndc.x + uCamUp * ndc.y);

  float phi = atan(dir.z, dir.x);
  float theta = asin(clamp(dir.y, -1.0, 1.0));
  float galLat = dot(dir, normalize(vec3(0.24, 0.90, -0.35)));
  float band = exp(-galLat * galLat * 7.5);

  float n1 = fbm(vec2(phi * 2.4, theta * 3.8));
  float n2 = fbm(vec2(phi * 5.2 + 1.7, theta * 6.5 - 0.9));
  float dust = smoothstep(0.36, 0.72, fbm(vec2(phi * 4.5 + 0.8, galLat * 12.0)));

  vec3 deepBg = vec3(0.006, 0.009, 0.022);
  vec3 nebBlue = vec3(0.055, 0.095, 0.21) * n1;
  vec3 nebViolet = vec3(0.14, 0.055, 0.19) * pow(n2, 1.85);
  vec3 nebGold = vec3(0.16, 0.10, 0.055) * smoothstep(0.42, 0.86, n1 * n2);
  vec3 nebula = band * (nebBlue + nebViolet + nebGold) * (1.0 - dust * 0.68 * exp(-galLat * galLat * 34.0));

  // Subtle cosmic web glow when in Supercluster scale
  if (uSceneTint > 1.5 && uSceneTint < 2.5) {
    float web = pow(abs(sin(phi * 4.0 + n1 * 3.2) * cos(theta * 5.0 - n2 * 2.6)), 6.0);
    nebula += vec3(0.08, 0.14, 0.28) * web * 0.65;
  }

  vec3 col = deepBg + nebula;

  // Crisp multi-scale parallax stars
  for (int layer = 0; layer < 2; layer += 1) {
    float scale = (layer == 0) ? 145.0 : 285.0;
    vec3 p = dir * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float rnd = hash31(id + float(layer) * 19.3);
    if (rnd > (layer == 0 ? 0.990 : 0.985)) {
      vec3 j = vec3(hash31(id + 1.1), hash31(id + 2.3), hash31(id + 3.7)) - 0.5;
      float d = length(f - j * 0.48);
      float tw = 0.82 + 0.18 * sin(uTime * 2.4 + rnd * 120.0);
      float b = smoothstep(0.19, 0.015, d) * pow(fract(rnd * 73.1), 1.4) * tw;
      vec3 sc = mix(vec3(1.0, 0.80, 0.58), vec3(0.72, 0.88, 1.0), hash31(id + 9.4));
      col += sc * b * (layer == 0 ? 1.85 : 0.78);
    }
  }

  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.42;
  col *= clamp(vig, 0.65, 1.0);
  outColor = vec4(pow(max(col, vec3(0.0)), vec3(1.0 / 2.1)), 1.0);
}
`;

// ---------- SHADER 2: VOLUMETRIC 3D GLOWING PLASMA RIBBON ----------

const RIBBON_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aDir;
layout(location = 2) in float aSide;   // -1 or +1
layout(location = 3) in float aAge;    // 0 at planet head, 1 at tail
layout(location = 4) in float aWidth;
layout(location = 5) in vec3 aColor;

uniform mat4 uVP;
uniform vec2 uRes;

out float vSide;
out float vAge;
out vec3 vColor;

void main() {
  vec4 clipA = uVP * vec4(aPos, 1.0);
  vec4 clipB = uVP * vec4(aPos + aDir, 1.0);
  vec2 ndcA = clipA.xy / max(0.05, clipA.w);
  vec2 ndcB = clipB.xy / max(0.05, clipB.w);
  vec2 seg = (ndcB - ndcA) * vec2(uRes.x / max(1.0, uRes.y), 1.0);
  float sLen = length(seg);
  vec2 perp = sLen > 1e-5 ? vec2(-seg.y, seg.x) / sLen : vec2(0.0, 1.0);
  perp.x *= uRes.y / max(1.0, uRes.x);

  // Perspective-attenuated glowing ribbon width (tapers smoothly toward tail)
  float taper = mix(1.0, 0.25, aAge);
  float pxScale = (aWidth * taper) / max(0.8, clipA.w * 0.08);
  vec2 offset = perp * aSide * (pxScale / max(1.0, uRes.y)) * 2.0 * clipA.w;
  gl_Position = clipA + vec4(offset, 0.0, 0.0);

  vSide = aSide;
  vAge = aAge;
  vColor = aColor;
}
`;

const RIBBON_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vSide;
in float vAge;
in vec3 vColor;
uniform float uTime;
out vec4 outColor;

void main() {
  float across = abs(vSide);
  // Incandescent white-hot inner core + soft chromatic plasma bloom
  float core = exp(-across * across * 24.0);
  float glow = exp(-across * across * 3.8);
  float fade = pow(clamp(1.0 - vAge, 0.0, 1.0), 1.25);
  // Luminous energy pulses racing along the helical trajectory!
  float pulse = 0.80 + 0.35 * sin(vAge * 26.0 - uTime * 5.2);
  vec3 col = mix(vColor * 1.15, vec3(1.0, 0.99, 0.96), core * 0.82) * pulse;
  float alpha = clamp((glow * 0.62 + core * 0.78) * fade, 0.0, 1.0);
  outColor = vec4(col * alpha, alpha);
}
`;

// ---------- SHADER 3: GPU ADDITIVE AIRY-DISK PARTICLE & STAR ENGINE ----------

const PARTICLE_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in float aSize;
layout(location = 3) in float aAlpha;

uniform mat4 uVP;
uniform float uPointScale;

out vec3 vColor;
out float vAlpha;

void main() {
  vec4 clip = uVP * vec4(aPos, 1.0);
  gl_Position = clip;
  float dist = max(1.5, clip.w);
  gl_PointSize = clamp((aSize * uPointScale) / dist, 1.5, 42.0);
  vColor = aColor;
  vAlpha = aAlpha;
}
`;

const PARTICLE_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
out vec4 outColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  // Optical Airy-disk glow + subtle 4-point telescope diffraction sparkle
  float core = exp(-r2 * 10.5);
  float halo = exp(-r2 * 3.2) * 0.55;
  float crossSpike = exp(-abs(p.x) * 14.0 - r2 * 2.5) + exp(-abs(p.y) * 14.0 - r2 * 2.5);
  float intensity = (core + halo + crossSpike * 0.16) * vAlpha;
  vec3 col = mix(vColor, vec3(1.0, 0.98, 0.95), core * 0.65);
  outColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
}
`;

// ---------- SHADER 4: PROCEDURAL RAY-SHADED 3D PLANETS & BOILING SUN CORONA ----------

const BODY_VERT = /* glsl */ `#version 300 es
precision highp float;
const vec2 QUAD[6] = vec2[6](
  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
  vec2(-1.0, -1.0), vec2(1.0,  1.0), vec2(-1.0, 1.0)
);
uniform mat4 uVP;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uBodyPos;
uniform float uBillboardRadius;

out vec2 vLocal;

void main() {
  vec2 q = QUAD[gl_VertexID];
  vLocal = q;
  vec3 world = uBodyPos + (uCamRight * q.x + uCamUp * q.y) * uBillboardRadius;
  gl_Position = uVP * vec4(world, 1.0);
}
`;

const BODY_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vLocal;
uniform float uTime;
uniform int uBodyType; // 0=Sun, 1=Mercury/Moon, 2=Venus, 3=Earth, 4=Mars, 5=Jupiter, 6=Saturn, 7=Comet, 8=GalaxyCore
uniform vec3 uBaseColor;
uniform vec3 uLightDir; // normalized direction toward the Sun in camera space
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i += 1) {
    v += a * noise2(p);
    p *= 2.08;
    a *= 0.5;
  }
  return v;
}

void main() {
  float r = length(vLocal);

  // TYPE 0: Blazing Boiling 3D Sun + Turbulent Corona + Cinema Anamorphic Lens Flare!
  if (uBodyType == 0) {
    float sphereR = 0.30;
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // Volumetric solar corona & radial plasma streamers (smooth circular falloff to 0 at quad edge!)
    float edgeMask = smoothstep(1.0, 0.58, r);
    float ang = atan(vLocal.y, vLocal.x);
    float rays = 0.72 + 0.28 * fbm(vec2(ang * 5.0 + uTime * 0.35, r * 3.5 - uTime * 0.45));
    float corona = exp(-max(0.0, r - sphereR * 0.72) * 5.0) * rays * edgeMask;
    // Horizontal cinema anamorphic lens flare streak!
    float flare = exp(-abs(vLocal.y) * 28.0) * exp(-abs(vLocal.x) * 2.8) * smoothstep(1.0, 0.75, abs(vLocal.x)) * 0.85;
    col += vec3(1.00, 0.58, 0.14) * corona * 1.45 + vec3(1.0, 0.88, 0.62) * flare;
    alpha = clamp(corona * 1.1 + flare * 0.9, 0.0, 1.0);

    if (r < sphereR) {
      vec2 sp = vLocal / sphereR;
      float nz = sqrt(max(0.0, 1.0 - dot(sp, sp)));
      float gran = fbm(sp * 5.2 + vec2(uTime * 0.28, -uTime * 0.18));
      float limb = pow(nz, 0.48);
      vec3 photo = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.98, 0.88), clamp(limb * 0.72 + gran * 0.55, 0.0, 1.0));
      col = photo * 1.55;
      alpha = 1.0;
    }
    if (alpha < 0.005) discard;
    outColor = vec4(col, alpha);
    return;
  }

  // TYPE 8: Blazing Galactic Bulge / Great Attractor Luminous Core
  if (uBodyType == 8) {
    float g = exp(-r * r * 5.8);
    float core = exp(-r * r * 24.0);
    float flare = exp(-abs(vLocal.y) * 18.0) * exp(-abs(vLocal.x) * 2.6) * 0.45;
    vec3 col = mix(uBaseColor * 1.1, vec3(1.0, 0.97, 0.90), core) * (g + core * 1.4) + uBaseColor * flare;
    float a = clamp(g * 0.92 + core + flare * 0.5, 0.0, 1.0);
    if (a < 0.005) discard;
    outColor = vec4(col, a);
    return;
  }

  // TYPE 7: Icy Halley Comet Glowing Cyan Coma
  if (uBodyType == 7) {
    float coma = exp(-r * r * 6.5);
    float core = exp(-r * r * 36.0);
    vec3 col = mix(vec3(0.22, 0.88, 1.0), vec3(1.0), core) * (coma * 1.2 + core * 1.6);
    float a = clamp(coma + core, 0.0, 1.0);
    if (a < 0.01) discard;
    outColor = vec4(col, a);
    return;
  }

  // PROCEDURAL RAY-SHADED 3D PLANET SPHERE + OPTIONAL SATURN MULTI-BAND RING!
  float sphereR = (uBodyType == 6) ? 0.36 : 0.58;
  vec3 outRgb = vec3(0.0);
  float outA = 0.0;

  // Back/Front Tilted Saturn Multi-Band Translucent Ring with Cassini Division!
  float ringAlpha = 0.0;
  vec3 ringCol = vec3(0.0);
  bool ringInFront = false;
  if (uBodyType == 6) {
    float rot = 0.34;
    vec2 rp = vec2(vLocal.x * cos(rot) - vLocal.y * sin(rot), vLocal.x * sin(rot) + vLocal.y * cos(rot));
    vec2 ell = vec2(rp.x, rp.y * 3.15);
    float rr = length(ell);
    if (rr > sphereR * 1.28 && rr < 0.96) {
      float band = 0.55 + 0.45 * sin(rr * 46.0);
      float cassini = smoothstep(0.02, 0.055, abs(rr - 0.72));
      ringAlpha = smoothstep(sphereR * 1.28, sphereR * 1.42, rr) * (1.0 - smoothstep(0.88, 0.96, rr)) * cassini * (0.55 + band * 0.4);
      ringCol = mix(vec3(0.76, 0.64, 0.44), vec3(1.0, 0.93, 0.76), band);
      ringInFront = rp.y < 0.0;
    }
  }

  // Soft outer atmospheric bloom around sphere
  float atmoHalo = exp(-max(0.0, r - sphereR * 0.88) * 6.5) * 0.42;
  vec3 atmoTint = (uBodyType == 3) ? vec3(0.28, 0.78, 1.0) : uBaseColor;
  outRgb += atmoTint * atmoHalo;
  outA = max(outA, atmoHalo);

  if (ringAlpha > 0.01 && !ringInFront) {
    outRgb = mix(outRgb, ringCol, ringAlpha);
    outA = max(outA, ringAlpha);
  }

  if (r < sphereR) {
    vec2 sp = vLocal / sphereR;
    float nz = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 N = normalize(vec3(sp.x, sp.y, nz));
    vec3 L = normalize(uLightDir);
    float ndl = max(0.0, dot(N, L));
    float fresnel = pow(1.0 - nz, 2.8);

    // Spherical UV for animated rotating planetary texture!
    float lon = atan(N.x, N.z) + uTime * 0.35;
    float lat = asin(clamp(N.y, -1.0, 1.0));
    vec3 albedo = uBaseColor;
    float spec = 0.0;

    if (uBodyType == 3) {
      // 3D Earth: deep blue ocean specular + emerald continents + white swirling clouds!
      float cont = fbm(vec2(lon * 1.8, lat * 2.4));
      float clouds = smoothstep(0.52, 0.78, fbm(vec2(lon * 2.6 + uTime * 0.15, lat * 3.0)));
      vec3 ocean = vec3(0.06, 0.32, 0.74);
      vec3 land = mix(vec3(0.14, 0.56, 0.30), vec3(0.68, 0.58, 0.36), smoothstep(0.58, 0.78, cont));
      albedo = mix(ocean, land, smoothstep(0.49, 0.56, cont));
      albedo = mix(albedo, vec3(0.96, 0.98, 1.0), clouds * 0.82);
      vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
      spec = pow(max(0.0, dot(N, H)), 26.0) * (1.0 - smoothstep(0.49, 0.56, cont)) * (1.0 - clouds) * 0.65;
    } else if (uBodyType == 5 || uBodyType == 6) {
      // Banded Gas Giant (Jupiter / Saturn) turbulent cloud belts!
      float turb = fbm(vec2(lon * 2.2, lat * 6.0));
      float bands = sin(lat * 14.0 + turb * 3.4) * 0.5 + 0.5;
      vec3 cDark = (uBodyType == 5) ? vec3(0.66, 0.36, 0.20) : vec3(0.74, 0.62, 0.40);
      vec3 cLight = (uBodyType == 5) ? vec3(0.98, 0.88, 0.74) : vec3(0.99, 0.93, 0.76);
      albedo = mix(cDark, cLight, bands);
    } else {
      // Rocky planet / Venus / Mars subtle surface texture
      float surf = fbm(vec2(lon * 2.8, lat * 3.2));
      albedo = uBaseColor * (0.72 + surf * 0.55);
    }

    vec3 lit = albedo * (0.20 + ndl * 0.95) + vec3(1.0) * spec;
    lit += atmoTint * fresnel * (uBodyType == 3 ? 0.95 : 0.42);
    outRgb = lit;
    outA = 1.0;
  }

  if (ringAlpha > 0.01 && ringInFront) {
    outRgb = mix(outRgb, ringCol, ringAlpha);
    outA = max(outA, ringAlpha);
  }

  if (outA < 0.01) discard;
  outColor = vec4(outRgb, clamp(outA, 0.0, 1.0));
}
`;

// ---------- HELPER: COMPILE PROGRAM ----------

function compileProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

// ---------- PRECOMPUTED DETERMINISTIC STAR FIELDS ----------

interface MilkyStar {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  size: number;
  alpha: number;
  armAngle: number;
  rad: number;
}

function createMilkyWayDisk(count: number, radiusScale: number): MilkyStar[] {
  let seed = 0x7711a5c3;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const out: MilkyStar[] = [];
  const arms = 4;
  for (let i = 0; i < count; i += 1) {
    const u = Math.pow(rnd(), 1.65);
    const rad = 0.4 + u * radiusScale;
    const arm = i % arms;
    const angle = rad * (2.65 / (radiusScale * 0.12 + 1)) + (arm / arms) * Math.PI * 2 + (rnd() - 0.5) * (0.42 + u * 0.9);
    const y = (rnd() - 0.5) * (0.45 + (1 - u) * 1.45);
    const isCore = u < 0.24;
    const isPink = !isCore && rnd() > 0.84;
    out.push({
      x: Math.cos(angle) * rad,
      y,
      z: Math.sin(angle) * rad,
      r: isCore ? 1.0 : isPink ? 0.96 : 0.48 + rnd() * 0.35,
      g: isCore ? 0.84 : isPink ? 0.46 : 0.74 + rnd() * 0.22,
      b: isCore ? 0.55 : isPink ? 0.88 : 1.0,
      size: isCore ? 2.2 + rnd() * 2.2 : 1.2 + rnd() * 2.1,
      alpha: isCore ? 0.78 : 0.45 + rnd() * 0.42,
      armAngle: angle,
      rad,
    });
  }
  return out;
}

export class CosmosWebGlRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly bgProg: WebGLProgram;
  private readonly ribbonProg: WebGLProgram;
  private readonly particleProg: WebGLProgram;
  private readonly bodyProg: WebGLProgram;

  private readonly emptyVao: WebGLVertexArrayObject | null;
  private readonly ribbonVao: WebGLVertexArrayObject | null;
  private readonly ribbonVbo: WebGLBuffer | null;
  private readonly particleVao: WebGLVertexArrayObject | null;
  private readonly particleVbo: WebGLBuffer | null;

  // Dynamic reusable GPU staging buffers (zero per-frame GC allocation!)
  private readonly particleData = new Float32Array(16000 * 8); // 8 floats/particle

  private readonly milkyDisk: MilkyStar[];
  private readonly mergerStars: GalaxyStar[];
  private readonly windSeeds: Float32Array;

  private params: CosmosRenderParams;
  private az = 0.58;
  private targetAz = 0.58;
  private el = 0.32;
  private targetEl = 0.32;
  private dist = 16.2;
  private targetDist = 16.2;

  private simTime = 18.0; // Pre-warmed so helical wave & planets are already in full mid-flight!
  private mergerGyr: number;
  private rafId = 0;
  private lastMs = 0;
  private disposed = false;
  private onGyrTick?: (gyr: number) => void;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    bgProg: WebGLProgram,
    ribbonProg: WebGLProgram,
    particleProg: WebGLProgram,
    bodyProg: WebGLProgram,
    initial: CosmosRenderParams,
    onGyrTick?: (gyr: number) => void,
  ) {
    this.gl = gl;
    this.bgProg = bgProg;
    this.ribbonProg = ribbonProg;
    this.particleProg = particleProg;
    this.bodyProg = bodyProg;
    this.params = initial;
    this.mergerGyr = initial.mergerGyr;
    this.onGyrTick = onGyrTick;

    this.emptyVao = gl.createVertexArray();

    // Ribbon VAO (12 floats = 48 bytes stride)
    this.ribbonVao = gl.createVertexArray();
    this.ribbonVbo = gl.createBuffer();
    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
    const rStride = 12 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, rStride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, rStride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, rStride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, rStride, 28);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, rStride, 32);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 3, gl.FLOAT, false, rStride, 36);
    gl.bindVertexArray(null);

    // Particle VAO (8 floats = 32 bytes stride)
    this.particleVao = gl.createVertexArray();
    this.particleVbo = gl.createBuffer();
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleData.byteLength, gl.DYNAMIC_DRAW);
    const pStride = 8 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, pStride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, pStride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, pStride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, pStride, 28);
    gl.bindVertexArray(null);

    this.milkyDisk = createMilkyWayDisk(9000, 22.0);
    this.mergerStars = buildGalaxyStars(6500); // 13,000 glowing stars!

    // Deterministic solar-wind / asteroid dust seeds
    this.windSeeds = new Float32Array(2600 * 4);
    let s = 0x1234abcd;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 2600; i += 1) {
      this.windSeeds[i * 4] = rnd();
      this.windSeeds[i * 4 + 1] = rnd();
      this.windSeeds[i * 4 + 2] = rnd();
      this.windSeeds[i * 4 + 3] = rnd();
    }

    this.applyCameraPresetForScale(initial.mode, initial.scale);
    this.resize();
    this.rafId = window.requestAnimationFrame((ts) => this.frame(ts));
  }

  static create(
    canvas: HTMLCanvasElement,
    initial: CosmosRenderParams,
    onGyrTick?: (gyr: number) => void,
  ): CosmosWebGlRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const bgProg = compileProgram(gl, BG_VERT, BG_FRAG);
    const ribbonProg = compileProgram(gl, RIBBON_VERT, RIBBON_FRAG);
    const particleProg = compileProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
    const bodyProg = compileProgram(gl, BODY_VERT, BODY_FRAG);
    if (!bgProg || !ribbonProg || !particleProg || !bodyProg) return null;
    return new CosmosWebGlRenderer(canvas, gl, bgProg, ribbonProg, particleProg, bodyProg, initial, onGyrTick);
  }

  private applyCameraPresetForScale(mode: CosmosRenderParams['mode'], scale: CosmicScale): void {
    if (mode === 'galaxy') {
      this.targetAz = 0.45;
      this.targetEl = 0.48;
      this.targetDist = 17.5;
      return;
    }
    if (scale === 'solar') {
      this.targetAz = 0.85;
      this.targetEl = 0.28;
      this.targetDist = 15.8;
    } else if (scale === 'galactic') {
      this.targetAz = 0.52;
      this.targetEl = 0.56;
      this.targetDist = 34.0;
    } else {
      this.targetAz = 0.62;
      this.targetEl = 0.42;
      this.targetDist = 30.0;
    }
  }

  setParams(next: CosmosRenderParams): void {
    const scaleChanged = next.scale !== this.params.scale || next.mode !== this.params.mode;
    if (Math.abs(next.mergerGyr - this.mergerGyr) > 0.15) {
      this.mergerGyr = next.mergerGyr;
    }
    this.params = next;
    if (scaleChanged) {
      this.applyCameraPresetForScale(next.mode, next.scale);
    }
  }

  orbit(dAz: number, dEl: number): void {
    this.targetAz += dAz;
    this.targetEl = Math.max(-1.15, Math.min(1.25, this.targetEl + dEl));
  }

  zoom(delta: number): void {
    this.targetDist = Math.max(6.5, Math.min(62.0, this.targetDist + delta));
  }

  resetCamera(): void {
    this.applyCameraPresetForScale(this.params.mode, this.params.scale);
  }

  resize(): void {
    if (this.disposed) return;
    const dprCap = this.params.quality === 'high' ? 2.0 : this.params.quality === 'medium' ? 1.35 : 0.9;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  private drawBackdrop(cam: Mat4Basis, timeSec: number, tint: number): void {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.useProgram(this.bgProg);
    gl.uniform2f(gl.getUniformLocation(this.bgProg, 'uRes'), this.canvas.width, this.canvas.height);
    gl.uniform3f(gl.getUniformLocation(this.bgProg, 'uCamFwd'), cam.fwd.x, cam.fwd.y, cam.fwd.z);
    gl.uniform3f(gl.getUniformLocation(this.bgProg, 'uCamRight'), cam.right.x, cam.right.y, cam.right.z);
    gl.uniform3f(gl.getUniformLocation(this.bgProg, 'uCamUp'), cam.up.x, cam.up.y, cam.up.z);
    gl.uniform1f(gl.getUniformLocation(this.bgProg, 'uTime'), timeSec);
    gl.uniform1f(gl.getUniformLocation(this.bgProg, 'uSceneTint'), tint);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private drawBodyBillboard(
    cam: Mat4Basis,
    pos: Vec3,
    radius: number,
    bodyType: number,
    rgb: readonly [number, number, number],
    sunPos: Vec3,
    timeSec: number,
  ): void {
    const gl = this.gl;
    gl.useProgram(this.bodyProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.bodyProg, 'uVP'), false, cam.vp);
    gl.uniform3f(gl.getUniformLocation(this.bodyProg, 'uCamRight'), cam.right.x, cam.right.y, cam.right.z);
    gl.uniform3f(gl.getUniformLocation(this.bodyProg, 'uCamUp'), cam.up.x, cam.up.y, cam.up.z);
    gl.uniform3f(gl.getUniformLocation(this.bodyProg, 'uBodyPos'), pos.x, pos.y, pos.z);
    gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uBillboardRadius'), radius);
    gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uTime'), timeSec);
    gl.uniform1i(gl.getUniformLocation(this.bodyProg, 'uBodyType'), bodyType);
    gl.uniform3f(gl.getUniformLocation(this.bodyProg, 'uBaseColor'), rgb[0], rgb[1], rgb[2]);

    // Convert world Sun light vector into camera-facing billboard basis
    let lx = sunPos.x - pos.x;
    let ly = sunPos.y - pos.y;
    let lz = sunPos.z - pos.z;
    const lLen = Math.hypot(lx, ly, lz) || 1;
    lx /= lLen; ly /= lLen; lz /= lLen;
    const cx = lx * cam.right.x + ly * cam.right.y + lz * cam.right.z;
    const cy = lx * cam.up.x + ly * cam.up.y + lz * cam.up.z;
    const cz = -(lx * cam.fwd.x + ly * cam.fwd.y + lz * cam.fwd.z);
    gl.uniform3f(gl.getUniformLocation(this.bodyProg, 'uLightDir'), cx, cy, cz);

    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  private renderRibbons(cam: Mat4Basis, strips: ReadonlyArray<{ pts: readonly Vec3[]; rgb: readonly [number, number, number]; width: number }>, timeSec: number): void {
    const gl = this.gl;
    // Build interleaved 12-float triangles cleanly for crisp additive volumetric ribbons
    let totalTris = 0;
    for (let s = 0; s < strips.length; s += 1) {
      if (strips[s].pts.length >= 2) totalTris += (strips[s].pts.length - 1) * 2;
    }
    if (totalTris === 0) return;

    const vertsNeeded = totalTris * 3;
    const buf = new Float32Array(vertsNeeded * 12);
    let ptr = 0;

    const put = (p: Vec3, d: Vec3, side: number, age: number, w: number, rgb: readonly [number, number, number]) => {
      buf[ptr++] = p.x; buf[ptr++] = p.y; buf[ptr++] = p.z;
      buf[ptr++] = d.x; buf[ptr++] = d.y; buf[ptr++] = d.z;
      buf[ptr++] = side; buf[ptr++] = age; buf[ptr++] = w;
      buf[ptr++] = rgb[0]; buf[ptr++] = rgb[1]; buf[ptr++] = rgb[2];
    };

    for (let s = 0; s < strips.length; s += 1) {
      const st = strips[s];
      const pts = st.pts;
      if (pts.length < 2) continue;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const dir = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
        const ageA = i / (pts.length - 1);
        const ageB = (i + 1) / (pts.length - 1);
        // Quad as 2 triangles (A-, A+, B-) and (A+, B+, B-)
        put(a, dir, -1, ageA, st.width, st.rgb);
        put(a, dir, 1, ageA, st.width, st.rgb);
        put(b, dir, -1, ageB, st.width, st.rgb);

        put(a, dir, 1, ageA, st.width, st.rgb);
        put(b, dir, 1, ageB, st.width, st.rgb);
        put(b, dir, -1, ageB, st.width, st.rgb);
      }
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE); // Pure luminous optical additive blending!
    gl.useProgram(this.ribbonProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.ribbonProg, 'uVP'), false, cam.vp);
    gl.uniform2f(gl.getUniformLocation(this.ribbonProg, 'uRes'), this.canvas.width, this.canvas.height);
    gl.uniform1f(gl.getUniformLocation(this.ribbonProg, 'uTime'), timeSec);

    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STREAM_DRAW);
    const stride = 12 * 4;
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 24);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 28);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 32);
    gl.vertexAttribPointer(5, 3, gl.FLOAT, false, stride, 36);
    gl.drawArrays(gl.TRIANGLES, 0, vertsNeeded);
    gl.bindVertexArray(null);
  }

  private renderParticles(cam: Mat4Basis, count: number): void {
    if (count <= 0) return;
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.particleProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.particleProg, 'uVP'), false, cam.vp);
    gl.uniform1f(gl.getUniformLocation(this.particleProg, 'uPointScale'), Math.min(this.canvas.width, this.canvas.height) * 0.082);

    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleData.subarray(0, count * 8));
    gl.drawArrays(gl.POINTS, 0, count);
    gl.bindVertexArray(null);
  }

  private frame(nowMs: number): void {
    if (this.disposed) return;
    const dt = this.lastMs > 0 ? Math.min(0.05, (nowMs - this.lastMs) / 1000) : 0.016;
    this.lastMs = nowMs;

    if (this.params.autoOrbit && !this.params.reducedMotion) {
      this.targetAz += dt * 0.14;
    }

    const k = Math.min(1, dt * 6.5);
    this.az += (this.targetAz - this.az) * k;
    this.el += (this.targetEl - this.el) * k;
    this.dist += (this.targetDist - this.dist) * k;

    if (this.params.playing && !this.params.reducedMotion) {
      this.simTime += dt;
      if (this.params.mode === 'galaxy') {
        this.mergerGyr += dt * 0.36;
        if (this.mergerGyr > 7.0) this.mergerGyr = 0;
        this.onGyrTick?.(this.mergerGyr);
      }
    }

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const t = this.simTime;
    const pMult = this.params.quality === 'high' ? 1.0 : this.params.quality === 'medium' ? 0.65 : 0.38;

    if (this.params.mode === 'galaxy') {
      // MODE 3: 13,000-Star Hubble-Grade Milky Way × Andromeda Merger
      const cam = buildCamera(this.az, this.el, this.dist, aspect, { x: 0, y: 0, z: 0 });
      this.drawBackdrop(cam, t, 3);

      const count = Math.min(this.mergerStars.length, Math.floor(13000 * pMult));
      const pBuf = this.particleData;
      for (let i = 0; i < count; i += 1) {
        const st = this.mergerStars[i];
        const pos = galaxyMergerStarPos(st, this.mergerGyr);
        const o = i * 8;
        pBuf[o] = pos.x; pBuf[o + 1] = pos.y; pBuf[o + 2] = pos.z;
        if (st.galaxy === 0) {
          pBuf[o + 3] = st.temp < 0.38 ? 1.0 : 0.48;
          pBuf[o + 4] = st.temp < 0.38 ? 0.84 : 0.78;
          pBuf[o + 5] = st.temp < 0.38 ? 0.52 : 1.0;
        } else {
          pBuf[o + 3] = st.temp < 0.38 ? 1.0 : 0.76;
          pBuf[o + 4] = st.temp < 0.38 ? 0.72 : 0.58;
          pBuf[o + 5] = st.temp < 0.38 ? 0.44 : 1.0;
        }
        pBuf[o + 6] = st.size * 1.15;
        pBuf[o + 7] = st.temp < 0.3 ? 0.85 : 0.62;
      }
      this.renderParticles(cam, count);

      // Blazing Galactic Cores (Milky Way gold + Andromeda sapphire-gold)
      const c0 = galaxyMergerStarPos({ galaxy: 0, baseR: 0.01, baseAngle: 0, armOffset: 0, zJitter: 0, size: 1, temp: 0 }, this.mergerGyr);
      const c1 = galaxyMergerStarPos({ galaxy: 1, baseR: 0.01, baseAngle: 0, armOffset: 0, zJitter: 0, size: 1, temp: 0 }, this.mergerGyr);
      this.gl.enable(this.gl.BLEND);
      this.gl.blendFunc(this.gl.ONE, this.gl.ONE);
      this.drawBodyBillboard(cam, c0, 3.2, 8, [1.0, 0.76, 0.38], c0, t);
      this.drawBodyBillboard(cam, c1, 3.6, 8, [0.58, 0.78, 1.0], c1, t);
    } else if (this.params.scale === 'solar') {
      // SCALE 1: Keplerian Elliptical Helices + Moon Sub-Helix + Sun Vertical Galactic Bobbing + Solar Wind VFX!
      const sunNow = sunGalacticPosition(t, this.params.helical, this.params.bobbing, this.params.flightSpeed);
      const cam = buildCamera(this.az, this.el, this.dist, aspect, { x: 0, y: 0, z: -2.2 });
      this.drawBackdrop(cam, t, 0);

      // 1. Solar wind & stardust streaming smoothly past the moving Solar System
      const windCount = Math.floor(1800 * pMult);
      const pBuf = this.particleData;
      for (let i = 0; i < windCount; i += 1) {
        const s0 = this.windSeeds[i * 4];
        const s1 = this.windSeeds[i * 4 + 1];
        const s2 = this.windSeeds[i * 4 + 2];
        const s3 = this.windSeeds[i * 4 + 3];
        const o = i * 8;
        if (i < windCount * 0.55) {
          // Ionized solar wind halo spiraling outward from the blazing Sun
          const age = (s0 + t * (0.28 + s1 * 0.25)) % 1;
          const r = 0.65 + age * 8.5;
          const ang = s2 * Math.PI * 2 + age * 2.2;
          const elev = (s3 - 0.5) * 2.6;
          pBuf[o] = Math.cos(ang) * r;
          pBuf[o + 1] = Math.sin(ang) * r * (this.params.helical ? 0.85 : 0.16) + elev * 0.4;
          pBuf[o + 2] = this.params.helical ? -age * 16.5 * this.params.flightSpeed : Math.sin(ang) * r;
          pBuf[o + 3] = 1.0; pBuf[o + 4] = 0.76 + s1 * 0.2; pBuf[o + 5] = 0.36 + s2 * 0.5;
          pBuf[o + 6] = (1.1 + s3 * 1.4) * (1 - age * 0.5);
          pBuf[o + 7] = (1 - age) * 0.58;
        } else {
          // Passing interstellar galactic dust streaks moving along -Z
          const zWrap = ((s2 * 36 - t * (this.params.helical ? 5.2 * this.params.flightSpeed : 0.4)) % 36 + 36) % 36 - 24;
          pBuf[o] = (s0 - 0.5) * 28;
          pBuf[o + 1] = (s1 - 0.5) * 20;
          pBuf[o + 2] = zWrap;
          pBuf[o + 3] = 0.58; pBuf[o + 4] = 0.82; pBuf[o + 5] = 1.0;
          pBuf[o + 6] = 1.0 + s3 * 1.5;
          pBuf[o + 7] = 0.42;
        }
      }
      this.renderParticles(cam, windCount);

      // 2. Volumetric 3D Glowing Plasma Ribbons (Sun Bobbing Wave + 7 Elliptical Planets + Moon Sub-Helix!)
      const strips: Array<{ pts: Vec3[]; rgb: readonly [number, number, number]; width: number }> = [];
      const steps = this.params.helical ? 92 : 76;
      const span = this.params.helical ? 6.8 : 4.8;

      if (this.params.helical) {
        // Blazing Golden Sun Bobbing Galactic Sine-Wave Spine!
        const sunPts: Vec3[] = [];
        for (let s = 0; s <= steps; s += 1) {
          const ts = t - (s / steps) * span;
          const sp = sunGalacticPosition(ts, true, this.params.bobbing, this.params.flightSpeed);
          sunPts.push({ x: sp.x - sunNow.x, y: sp.y - sunNow.y, z: sp.z - sunNow.z });
        }
        strips.push({ pts: sunPts, rgb: [1.0, 0.72, 0.24], width: 12.0 });
      }

      for (let pIdx = 0; pIdx < HELICAL_PLANETS.length; pIdx += 1) {
        const pl = HELICAL_PLANETS[pIdx];
        const pts: Vec3[] = [];
        for (let s = 0; s <= steps; s += 1) {
          const ts = t - (s / steps) * span;
          const sp = sunGalacticPosition(ts, this.params.helical, this.params.bobbing, this.params.flightSpeed);
          const rel = helicalPlanetPosition(pl, ts, this.params.helical, this.params.solarMass);
          pts.push({
            x: sp.x - sunNow.x + rel.x,
            y: sp.y - sunNow.y + rel.y,
            z: sp.z - sunNow.z + rel.z,
          });
        }
        strips.push({ pts, rgb: pl.rgb, width: pl.id === 'comet' ? 11.0 : pl.id === 'earth' ? 9.5 : 7.2 });

        // Earth's Moon Secondary Helix spiraling tightly around Earth's blue ribbon!
        if (pl.id === 'earth') {
          const moonPts: Vec3[] = [];
          const mSteps = 72;
          const mSpan = this.params.helical ? 3.2 : 1.4;
          for (let ms = 0; ms <= mSteps; ms += 1) {
            const ts = t - (ms / mSteps) * mSpan;
            const sp = sunGalacticPosition(ts, this.params.helical, this.params.bobbing, this.params.flightSpeed);
            const eRel = helicalPlanetPosition(pl, ts, this.params.helical, this.params.solarMass);
            const mRel = moonOffsetPosition(ts, this.params.helical);
            moonPts.push({
              x: sp.x - sunNow.x + eRel.x + mRel.x,
              y: sp.y - sunNow.y + eRel.y + mRel.y,
              z: sp.z - sunNow.z + eRel.z + mRel.z,
            });
          }
          strips.push({ pts: moonPts, rgb: [0.82, 0.94, 1.0], width: 4.5 });
        }
      }
      this.renderRibbons(cam, strips, t);

      // 3. Depth-sorted Ray-Shaded 3D Planets + Moon + Blazing Boiling Sun Corona!
      const sunOrigin: Vec3 = { x: 0, y: 0, z: 0 };
      const bodies: Array<{ depth: number; pos: Vec3; r: number; type: number; rgb: readonly [number, number, number]; additive: boolean }> = [
        { depth: Math.hypot(cam.eye.x, cam.eye.y, cam.eye.z), pos: sunOrigin, r: 2.55, type: 0, rgb: [1.0, 0.82, 0.35], additive: true },
      ];
      for (let pIdx = 0; pIdx < HELICAL_PLANETS.length; pIdx += 1) {
        const pl = HELICAL_PLANETS[pIdx];
        const pos = helicalPlanetPosition(pl, t, this.params.helical, this.params.solarMass);
        const depth = Math.hypot(pos.x - cam.eye.x, pos.y - cam.eye.y, pos.z - cam.eye.z);
        bodies.push({
          depth,
          pos,
          r: pl.hasRing ? pl.size * 3.1 : pl.size * 1.9,
          type: pl.shaderType,
          rgb: pl.rgb,
          additive: pl.shaderType === 7,
        });
        if (pl.id === 'earth') {
          const mo = moonOffsetPosition(t, this.params.helical);
          const mp = { x: pos.x + mo.x, y: pos.y + mo.y, z: pos.z + mo.z };
          bodies.push({
            depth: Math.hypot(mp.x - cam.eye.x, mp.y - cam.eye.y, mp.z - cam.eye.z),
            pos: mp,
            r: 0.24,
            type: 1,
            rgb: [0.88, 0.92, 0.96],
            additive: false,
          });
        }
      }
      bodies.sort((a, b) => b.depth - a.depth);
      const gl = this.gl;
      gl.enable(gl.BLEND);
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        gl.blendFunc(b.additive ? gl.ONE : gl.SRC_ALPHA, b.additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        this.drawBodyBillboard(cam, b.pos, b.r, b.type, b.rgb, sunOrigin, t);
      }
    } else if (this.params.scale === 'galactic') {
      // SCALE 2: Solar System Bobbing UP & DOWN in a 3D Sine Wave Through the Rotating 3D Milky Way Spiral Disk!
      const cam = buildCamera(this.az, this.el, this.dist, aspect, { x: 0, y: 0, z: 0 });
      this.drawBackdrop(cam, t, 1);

      // 1. Rotating 3D Milky Way Spiral Disk (9,000+ GPU stars!)
      const mCount = Math.min(this.milkyDisk.length, Math.floor(9000 * pMult));
      const pBuf = this.particleData;
      for (let i = 0; i < mCount; i += 1) {
        const ms = this.milkyDisk[i];
        const rot = t * (0.14 / Math.sqrt(ms.rad * 0.2 + 0.5));
        const a = ms.armAngle + rot;
        const o = i * 8;
        pBuf[o] = Math.cos(a) * ms.rad;
        pBuf[o + 1] = ms.y;
        pBuf[o + 2] = Math.sin(a) * ms.rad;
        pBuf[o + 3] = ms.r; pBuf[o + 4] = ms.g; pBuf[o + 5] = ms.b;
        pBuf[o + 6] = ms.size;
        pBuf[o + 7] = ms.alpha;
      }
      this.renderParticles(cam, mCount);

      // 2. Solar System's Full 230-Myr Galactic Orbit Ring bobbing UP & DOWN (6 cycles/orbit!) + Local Mini Planet Helix!
      const orbitR = 13.8;
      const sunGalAng = t * 0.32 * this.params.flightSpeed;
      const sunPos = {
        x: Math.cos(sunGalAng) * orbitR,
        y: Math.sin(sunGalAng * 5.0) * 2.55,
        z: Math.sin(sunGalAng) * orbitR,
      };

      const strips: Array<{ pts: Vec3[]; rgb: readonly [number, number, number]; width: number }> = [];
      // Full sinusoidal bobbing Galactic Orbit Ribbon
      const galPts: Vec3[] = [];
      const gSteps = 140;
      for (let i = 0; i <= gSteps; i += 1) {
        const ang = sunGalAng - (i / gSteps) * Math.PI * 1.85;
        galPts.push({
          x: Math.cos(ang) * orbitR,
          y: Math.sin(ang * 5.0) * 2.55,
          z: Math.sin(ang) * orbitR,
        });
      }
      strips.push({ pts: galPts, rgb: [1.0, 0.78, 0.28], width: 13.5 });

      // Flat translucent Galactic Midplane reference circle so the vertical UP/DOWN bobbing pops visually!
      const planePts: Vec3[] = [];
      for (let i = 0; i <= 80; i += 1) {
        const ang = (i / 80) * Math.PI * 2;
        planePts.push({ x: Math.cos(ang) * orbitR, y: 0, z: Math.sin(ang) * orbitR });
      }
      strips.push({ pts: planePts, rgb: [0.32, 0.76, 1.0], width: 4.5 });

      // Mini Earth & Jupiter helical coils hugging the bobbing Solar System!
      for (const mini of [
        { r: 0.95, freq: 24, rgb: [0.25, 0.85, 1.0] as const, w: 6.0 },
        { r: 1.55, freq: 14, rgb: [0.98, 0.72, 0.42] as const, w: 6.5 },
      ]) {
        const mPts: Vec3[] = [];
        for (let i = 0; i <= 70; i += 1) {
          const ang = sunGalAng - (i / 70) * 1.15;
          const phase = ang * mini.freq;
          const cx = Math.cos(ang) * orbitR;
          const cy = Math.sin(ang * 5.0) * 2.55;
          const cz = Math.sin(ang) * orbitR;
          // Radial & vertical offset perpendicular to galactic orbit tangent
          const radOff = Math.cos(phase) * mini.r;
          const yOff = Math.sin(phase) * mini.r;
          mPts.push({
            x: cx + Math.cos(ang) * radOff,
            y: cy + yOff,
            z: cz + Math.sin(ang) * radOff,
          });
        }
        strips.push({ pts: mPts, rgb: mini.rgb, width: mini.w });
      }
      this.renderRibbons(cam, strips, t);

      // Blazing Sagittarius A* Galactic Core + Glowing Solar System Beacon!
      this.gl.enable(this.gl.BLEND);
      this.gl.blendFunc(this.gl.ONE, this.gl.ONE);
      this.drawBodyBillboard(cam, { x: 0, y: 0, z: 0 }, 5.6, 8, [1.0, 0.78, 0.42], { x: 0, y: 0, z: 0 }, t);
      this.drawBodyBillboard(cam, sunPos, 2.2, 0, [1.0, 0.92, 0.55], sunPos, t);
    } else {
      // SCALE 3: Milky Way + Andromeda + Local Group Streaming Along Laniakea Cosmic Web at 600 km/s Toward Great Attractor!
      const cam = buildCamera(this.az, this.el, this.dist, aspect, { x: 0, y: 0, z: 0 });
      this.drawBackdrop(cam, t, 2);

      const attractor: Vec3 = { x: 14.0, y: 2.2, z: -3.5 };
      const flowPhase = (t * 0.14 * this.params.flightSpeed) % 1;

      // Flowing Milky Way & Andromeda spiral galaxy centers gliding along cosmic web rivers toward Great Attractor!
      const riverPt = (u: number, laneY: number, laneZ: number): Vec3 => {
        const x = -16.0 + u * 30.0;
        const converge = Math.pow(1 - u, 1.25);
        const y = attractor.y * u + laneY * converge + Math.sin(u * 5.0) * 1.4 * converge;
        const z = attractor.z * u + laneZ * converge + Math.cos(u * 4.0) * 2.2 * converge;
        return { x, y, z };
      };

      const mwU = 0.26 + flowPhase * 0.42;
      const mwPos = riverPt(mwU, -3.5, 4.2);
      const androPos = riverPt(mwU + 0.08, 2.8, -4.6);
      const virgoPos = riverPt(0.55, 6.2, 5.4);

      // 1. Luminous Laniakea Supercluster Cosmic Web Streamlines converging on Great Attractor!
      const strips: Array<{ pts: Vec3[]; rgb: readonly [number, number, number]; width: number }> = [];
      const lanes = [
        { ly: -3.5, lz: 4.2, rgb: [0.35, 0.85, 1.0] as const, w: 11.0 }, // Milky Way river
        { ly: 2.8, lz: -4.6, rgb: [0.80, 0.52, 1.0] as const, w: 10.0 }, // Andromeda river
        { ly: 6.2, lz: 5.4, rgb: [0.42, 0.65, 1.0] as const, w: 8.0 },   // Virgo river
        { ly: -7.2, lz: -5.5, rgb: [0.95, 0.56, 0.34] as const, w: 7.5 },
        { ly: 0.4, lz: 9.2, rgb: [0.38, 0.78, 0.96] as const, w: 7.0 },
        { ly: -5.0, lz: 8.6, rgb: [0.68, 0.46, 0.98] as const, w: 6.5 },
      ];
      for (let li = 0; li < lanes.length; li += 1) {
        const ln = lanes[li];
        const pts: Vec3[] = [];
        for (let s = 0; s <= 48; s += 1) {
          pts.push(riverPt(s / 48, ln.ly, ln.lz));
        }
        strips.push({ pts, rgb: ln.rgb, width: ln.w });
      }
      this.renderRibbons(cam, strips, t);

      // 2. Moving 3D Milky Way (3,200 stars) + Moving Andromeda (3,200 stars) + Laniakea Filament Galaxy Clusters!
      const pBuf = this.particleData;
      let pCount = 0;
      const perGal = Math.floor(3000 * pMult);

      // Rotating 3D Milky Way moving along its Laniakea river!
      for (let i = 0; i < perGal; i += 1) {
        const ms = this.milkyDisk[i];
        const a = ms.armAngle + t * 0.45;
        const r = ms.rad * 0.16;
        const lx = Math.cos(a) * r;
        const ly = ms.y * 0.14;
        const lz = Math.sin(a) * r;
        // Tilt Milky Way disk cleanly in 3D space
        const tilt = 0.52;
        const o = pCount * 8;
        pBuf[o] = mwPos.x + lx;
        pBuf[o + 1] = mwPos.y + ly * Math.cos(tilt) - lz * Math.sin(tilt);
        pBuf[o + 2] = mwPos.z + ly * Math.sin(tilt) + lz * Math.cos(tilt);
        pBuf[o + 3] = ms.r; pBuf[o + 4] = ms.g; pBuf[o + 5] = ms.b;
        pBuf[o + 6] = ms.size * 0.95;
        pBuf[o + 7] = ms.alpha;
        pCount += 1;
      }

      // Rotating 3D Andromeda moving along its converging cosmic river!
      for (let i = 0; i < perGal; i += 1) {
        const ms = this.milkyDisk[i + 3000];
        const a = ms.armAngle - t * 0.38;
        const r = ms.rad * 0.18;
        const lx = Math.cos(a) * r;
        const ly = ms.y * 0.14;
        const lz = Math.sin(a) * r;
        const tilt = -0.78;
        const o = pCount * 8;
        pBuf[o] = androPos.x + lx;
        pBuf[o + 1] = androPos.y + ly * Math.cos(tilt) - lz * Math.sin(tilt);
        pBuf[o + 2] = androPos.z + ly * Math.sin(tilt) + lz * Math.cos(tilt);
        pBuf[o + 3] = 0.85; pBuf[o + 4] = 0.65; pBuf[o + 5] = 1.0;
        pBuf[o + 6] = ms.size * 0.95;
        pBuf[o + 7] = ms.alpha * 0.9;
        pCount += 1;
      }

      // 2,000+ Laniakea Supercluster Galaxies streaming along the filaments toward Great Attractor!
      const webCount = Math.floor(2000 * pMult);
      for (let i = 0; i < webCount; i += 1) {
        const ln = lanes[i % lanes.length];
        const s0 = this.windSeeds[i * 4];
        const s1 = this.windSeeds[i * 4 + 1];
        const s2 = this.windSeeds[i * 4 + 2];
        const s3 = this.windSeeds[i * 4 + 3];
        const u = (s0 + t * 0.08 * this.params.flightSpeed) % 1;
        const base = riverPt(u, ln.ly, ln.lz);
        const spread = (1 - u * 0.65) * 2.8;
        const o = pCount * 8;
        pBuf[o] = base.x + (s1 - 0.5) * spread;
        pBuf[o + 1] = base.y + (s2 - 0.5) * spread;
        pBuf[o + 2] = base.z + (s3 - 0.5) * spread;
        pBuf[o + 3] = 0.85 + u * 0.15; pBuf[o + 4] = 0.72 + s1 * 0.25; pBuf[o + 5] = 1.0 - u * 0.35;
        pBuf[o + 6] = 1.2 + s3 * 2.2;
        pBuf[o + 7] = 0.68;
        pCount += 1;
      }
      this.renderParticles(cam, pCount);

      // Blazing Great Attractor + Milky Way Core + Andromeda Core + Virgo Cluster!
      this.gl.enable(this.gl.BLEND);
      this.gl.blendFunc(this.gl.ONE, this.gl.ONE);
      this.drawBodyBillboard(cam, attractor, 6.2, 8, [1.0, 0.62, 0.24], attractor, t);
      this.drawBodyBillboard(cam, mwPos, 2.4, 8, [0.45, 0.88, 1.0], mwPos, t);
      this.drawBodyBillboard(cam, androPos, 2.6, 8, [0.85, 0.58, 1.0], androPos, t);
      this.drawBodyBillboard(cam, virgoPos, 2.8, 8, [1.0, 0.86, 0.52], virgoPos, t);
    }

    this.rafId = window.requestAnimationFrame((ts) => this.frame(ts));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    const gl = this.gl;
    if (this.ribbonVbo) gl.deleteBuffer(this.ribbonVbo);
    if (this.ribbonVao) gl.deleteVertexArray(this.ribbonVao);
    if (this.particleVbo) gl.deleteBuffer(this.particleVbo);
    if (this.particleVao) gl.deleteVertexArray(this.particleVao);
    if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
    gl.deleteProgram(this.bgProg);
    gl.deleteProgram(this.ribbonProg);
    gl.deleteProgram(this.particleProg);
    gl.deleteProgram(this.bodyProg);
  }
}
