/**
 * Pulsar Tidal — 4-Pass WebGL 2 AAA VFX Renderer (Zero Three.js, Zero External Textures).
 *
 * Pass 1: Procedural Supernova Remnant Nebula + 3D Curved Magnetic Dipole Field Arches +
 *         3 Beat-Pulsing Orbital Shells + Volumetric Twin Relativistic Gamma-Ray Jets +
 *         Starquake/Radio Shockwaves (GLSL ES 3.00 full-screen shader).
 * Pass 2: Tapered Additive Orbital Plasma Ribbon tracing the probe's curved trajectory.
 * Pass 3: Up to 3,200 GPU Airy-Disk Synchrotron Particles (jet streams, dipole electrons, burst FX).
 * Pass 4: Procedural Ray-Shaded Central Neutron Star (seamless smoothstep corona + anamorphic flare),
 *         Tidal-Stretched Probe/Moon with Phase-Shift Shield, and Golden Resonance Crystal Nodes.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import {
  ORBIT_RADII,
  getPreset,
  type PulsarState,
} from './pulsar-tidal';

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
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

/* =========================== PASS 1: COSMIC FIELD & JETS =========================== */

const PASS1_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const PASS1_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uScale;        // maps clip [-1,1] -> world coords
uniform vec2 uShake;        // world camera shake offset
uniform float uTime;
uniform float uBeamAngle;
uniform float uBeamHalf;
uniform float uObliquity;
uniform float uBeatPhase;
uniform float uActiveRing;
uniform float uHitFlash;
uniform vec3 uCoreCol;
uniform vec3 uBeamCol;
uniform vec3 uNebulaA;
uniform vec3 uNebulaB;
uniform vec3 uShockCol;
uniform vec4 uSwData[6];    // (ox, oy, radius, intensity)
uniform float uSwKind[6];   // 0=beat, 1=starquake, 2=dodge
uniform int uSwCount;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.04;
    a *= 0.5;
  }
  return v;
}

float angleDiff(float a, float b) {
  float d = mod(a - b + PI, TAU) - PI;
  return abs(d);
}

vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 clip = vUv * 2.0 - 1.0;
  vec2 p = clip * uScale + uShake;
  float r = length(p);
  float theta = atan(p.y, p.x);

  // Beat pulse envelope (crisp attack, smooth exponential decay)
  float beatPulse = exp(-uBeatPhase * 5.2);

  // 1. Deep space supernova remnant nebula (Crab Nebula fibrous filaments)
  vec3 col = vec3(0.007, 0.011, 0.024);
  vec2 nebP = p * 1.9 + vec2(cos(uTime * 0.04), sin(uTime * 0.035)) * 0.22;
  float n1 = fbm(nebP);
  float n2 = fbm(nebP * 2.15 + vec2(n1 * 1.4, -uTime * 0.05));
  float filament = pow(max(0.0, 1.0 - abs(n2 * 2.0 - 1.0)), 3.2);
  float radialFade = exp(-r * 0.88);
  col += uNebulaA * (n1 * 0.36 + filament * 0.44) * (0.42 + 0.58 * radialFade);
  col += uNebulaB * pow(max(0.0, n2 - 0.34), 2.1) * 0.52 * smoothstep(1.65, 0.22, r);

  // Subtle supernova outer shell halo around r ~ 0.92
  float shellHalo = exp(-pow((r - 0.94) * 3.8, 2.0)) * (0.55 + 0.45 * n1);
  col += mix(uNebulaA, uNebulaB, n2) * shellHalo * 0.24;

  // 2. Multi-scale crisp parallax starfield
  vec2 starGrid = p * 26.0;
  vec2 starCell = floor(starGrid);
  vec2 starF = fract(starGrid) - 0.5;
  float rnd = hash21(starCell);
  if (rnd > 0.82) {
    vec2 jitter = (vec2(hash21(starCell + 11.7), hash21(starCell + 29.3)) - 0.5) * 0.65;
    float d = length(starF - jitter);
    float tw = 0.65 + 0.35 * sin(uTime * (2.0 + rnd * 5.0) + rnd * 40.0);
    float star = exp(-d * 24.0) * tw * smoothstep(0.82, 0.99, rnd);
    vec3 starTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.88, 0.72), hash21(starCell + 4.1));
    col += starTint * star * 1.15;
  }

  // 3. Curved 3D Magnetic Dipole Field Lines (r = L * sin^2(phi) around magnetic axis)
  float phi = theta - uBeamAngle;
  float sinPhi = sin(phi);
  float sin2 = sinPhi * sinPhi;
  float dipoleGlow = 0.0;
  for (int i = 0; i < 5; i++) {
    float L = 0.30 + float(i) * 0.19;
    float targetR = L * max(0.04, sin2);
    float distCurve = abs(r - targetR);
    float flow = 0.55 + 0.45 * sin(phi * 6.0 - uTime * (4.5 - float(i) * 0.4) + float(i));
    float line = exp(-distCurve * (46.0 - float(i) * 4.0)) * smoothstep(0.06, 0.18, r);
    dipoleGlow += line * flow * (0.28 - float(i) * 0.032);
  }
  vec3 dipoleCol = mix(uBeamCol, vec3(0.68, 0.52, 1.0), 0.35 + 0.25 * sin(uObliquity));
  col += dipoleCol * dipoleGlow * (0.85 + 0.35 * beatPulse);

  // 4. Three Concentric Resonant Orbital Shells (r = 0.34, 0.56, 0.78)
  float rings[3] = float[3](0.34, 0.56, 0.78);
  for (int i = 0; i < 3; i++) {
    float rr = rings[i];
    float dr = abs(r - rr);
    bool isActive = abs(float(i) - uActiveRing) < 0.25;
    float wave = 0.78 + 0.22 * sin(theta * (12.0 + float(i) * 6.0) - uTime * (2.8 - float(i) * 0.5));
    float sharp = exp(-dr * (isActive ? 175.0 : 210.0));
    float soft = exp(-dr * (isActive ? 32.0 : 48.0));
    vec3 ringTint = (i == 0)
      ? mix(vec3(1.0, 0.72, 0.32), uBeamCol, 0.35)
      : mix(uBeamCol, vec3(0.82, 0.92, 1.0), 0.45);
    float amp = isActive ? (0.68 + 0.38 * beatPulse) : (0.24 + 0.14 * beatPulse);
    col += ringTint * (sharp * 0.85 + soft * 0.28) * wave * amp;
  }

  // 5. Twin Volumetric Relativistic Gamma-Ray Lighthouse Beams (uBeamAngle & uBeamAngle + PI)
  float dBeam1 = angleDiff(theta, uBeamAngle);
  float dBeam2 = angleDiff(theta, uBeamAngle + PI);
  float dBeam = min(dBeam1, dBeam2);

  // Beam slightly flares outward with distance, keeping crisp silhouette near center
  float angWidth = uBeamHalf * (0.78 + 0.26 * smoothstep(0.08, 0.95, r));
  float outerCone = exp(-pow(dBeam / (angWidth * 1.32), 2.0));
  float innerCore = exp(-pow(dBeam / (angWidth * 0.36), 2.0));
  float plasmaEdge = exp(-pow((dBeam - angWidth * 0.72) / (angWidth * 0.22), 2.0)) * 0.35;

  // High-speed relativistic shock knots streaming outward along both jets
  float jetNoise = fbm(vec2(r * 7.5 - uTime * 7.2, dBeam * 14.0));
  float jetKnots = 0.68 + 0.62 * jetNoise;
  float radialBeamEnv = smoothstep(0.03, 0.13, r) * exp(-r * 0.62);

  vec3 beamSpectrum = uBeamCol * (outerCone * 1.08 + plasmaEdge)
                    + mix(uCoreCol, vec3(1.0), 0.65) * (innerCore * 1.75);
  // Subtle hot violet-cyan chromatic rim on the beam edges
  vec3 chromaRim = vec3(0.45, 0.28, 1.0) * exp(-pow((dBeam - angWidth * 1.15) / (angWidth * 0.35), 2.0)) * 0.42;
  col += (beamSpectrum * jetKnots + chromaRim) * radialBeamEnv * (0.86 + 0.32 * beatPulse);

  // 6. Expanding Starquake / Radio Beat / Perfect-Dodge Shockwave Rings
  for (int i = 0; i < 6; i++) {
    if (i >= uSwCount) break;
    vec4 sw = uSwData[i];
    float kind = uSwKind[i];
    float swDist = length(p - sw.xy);
    float diff = swDist - sw.z;
    if (kind > 1.5) {
      // Player PERFECT harmonic dodge ring
      float ring = exp(-pow(diff * 42.0, 2.0)) * sw.w;
      col += vec3(0.42, 0.98, 1.0) * ring * 1.45;
    } else if (kind > 0.5) {
      // Magnetar Starquake crustal shockwave (sharp fiery leading edge + trailing plasma glow)
      float front = exp(-pow(diff * 52.0, 2.0));
      float wake = smoothstep(-0.14, 0.0, diff) * step(diff, 0.015) * 0.48;
      float ripple = 0.75 + 0.25 * sin(theta * 18.0 + uTime * 9.0);
      col += mix(uShockCol, vec3(1.0, 0.92, 0.72), front * 0.65) * (front * 1.65 + wake) * ripple * sw.w;
    } else {
      // Subtle radio-telescope beat pulse
      float ring = exp(-pow(diff * 58.0, 2.0)) * sw.w;
      col += uBeamCol * ring * 0.42;
    }
  }

  // Soft central gravitational halo behind the neutron star
  float centerGlow = exp(-r * 6.5) * (0.65 + 0.45 * beatPulse);
  col += mix(uBeamCol, uCoreCol, 0.6) * centerGlow * 0.95;

  // Hit flash red vignette feedback
  if (uHitFlash > 0.01) {
    float vig = smoothstep(0.35, 1.35, r);
    col += vec3(1.0, 0.16, 0.24) * vig * uHitFlash * 0.65;
  }

  // Gentle edge vignette + ACES filmic tone mapping
  col *= 1.0 - smoothstep(0.95, 1.85, r) * 0.28;
  col = acesTone(col);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: ORBITAL PLASMA RIBBON =========================== */

const RIBBON_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSide;
layout(location = 2) in float aAlpha;
layout(location = 3) in float aHeat;

uniform vec2 uInvScale;
uniform vec2 uShake;

out float vSide;
out float vAlpha;
out float vHeat;

void main() {
  vSide = aSide;
  vAlpha = aAlpha;
  vHeat = aHeat;
  vec2 clip = (aPos - uShake) * uInvScale;
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

const RIBBON_FS = `#version 300 es
precision highp float;
in float vSide;
in float vAlpha;
in float vHeat;
out vec4 fragColor;

uniform vec3 uBeamCol;

void main() {
  float across = 1.0 - abs(vSide);
  float core = pow(max(0.0, across), 2.0);
  float glow = pow(max(0.0, across), 1.1) * 0.65;
  vec3 outerTint = mix(vec3(0.28, 0.92, 1.0), vec3(1.0, 0.66, 0.22), vHeat);
  vec3 col = mix(outerTint, vec3(1.0, 0.99, 0.94), core * 0.78);
  float a = (core * 1.35 + glow) * vAlpha * 1.15;
  fragColor = vec4(col * a, a);
}
`;

/* =========================== PASS 3: SYNCHROTRON PARTICLES =========================== */

const PARTICLE_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in vec4 aColor;

uniform vec2 uInvScale;
uniform vec2 uShake;
uniform float uDpr;

out vec4 vColor;

void main() {
  vColor = aColor;
  vec2 clip = (aPos - uShake) * uInvScale;
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = aSize * uDpr;
}
`;

const PARTICLE_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 7.5);
  float halo = smoothstep(1.0, 0.0, d) * 0.36;
  float lum = core + halo;
  fragColor = vec4(vColor.rgb * lum * vColor.a, lum * vColor.a);
}
`;

/* =========================== PASS 4: RAY-SHADED CELESTIAL SPRITES =========================== */

const SPRITE_VS = `#version 300 es
layout(location = 0) in vec2 aQuad;      // [-1,1] quad corners
layout(location = 1) in vec2 aCenter;    // world center
layout(location = 2) in vec2 aSize;      // (rx, ry) world half-size
layout(location = 3) in float aAngle;    // world rotation
layout(location = 4) in float aKind;     // 0=neutron star, 1=tidal probe, 2=resonance node
layout(location = 5) in vec4 aParams;    // custom per-kind params

uniform vec2 uInvScale;
uniform vec2 uShake;

out vec2 vLocal;
out float vKind;
out vec4 vParams;

void main() {
  vLocal = aQuad;
  vKind = aKind;
  vParams = aParams;

  float c = cos(aAngle);
  float s = sin(aAngle);
  vec2 scaled = aQuad * aSize;
  vec2 rot = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
  vec2 world = aCenter + rot;
  vec2 clip = (world - uShake) * uInvScale;
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

const SPRITE_FS = `#version 300 es
precision highp float;

in vec2 vLocal;
in float vKind;
in vec4 vParams;
out vec4 fragColor;

uniform float uTime;
uniform vec3 uCoreCol;
uniform vec3 uBeamCol;

void main() {
  float d = length(vLocal);
  // Seamless outer quad fade — eliminates any faint square seam!
  float quadMask = smoothstep(1.0, 0.56, d);
  if (quadMask <= 0.001) discard;

  if (vKind < 0.5) {
    // KIND 0: Central Neutron Star Pulsar (ray-shaded 3D sphere + polar hotspots + corona + anamorphic flare)
    float beatPulse = vParams.x;
    float spinAng = vParams.y;
    float sphereR = 0.21;
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // Seamless outer corona & equatorial plasma halo
    float corona = exp(-d * 4.4) * (1.15 + 0.55 * beatPulse) * quadMask;
    col += mix(uBeamCol, uCoreCol, 0.55) * corona * 1.45;
    alpha = max(alpha, corona);

    // Crisp horizontal anamorphic cinema lens flare + magnetic pole flare
    float hFlare = exp(-abs(vLocal.y) * 28.0) * exp(-abs(vLocal.x) * 1.65) * (0.95 + 0.7 * beatPulse) * quadMask;
    float vFlare = exp(-abs(vLocal.x) * 34.0) * exp(-abs(vLocal.y) * 3.8) * (0.55 + 0.35 * beatPulse) * quadMask;
    col += mix(uBeamCol, vec3(1.0), 0.72) * (hFlare * 1.35 + vFlare * 0.75);
    alpha = max(alpha, (hFlare + vFlare) * 0.9);

    if (d < sphereR) {
      vec2 sp = vLocal / sphereR;
      float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
      vec3 n = vec3(sp.x, sp.y, z);
      // Magnetic pole direction aligns with beam axis
      vec3 poleDir = normalize(vec3(cos(spinAng), sin(spinAng), 0.32));
      // Smooth organic magnetospheric plasma bands & polar hotspots (no regular grid pattern)
      float swirl = sin(sp.y * 8.0 + sin(sp.x * 5.5 + uTime * 3.2) * 1.3 + uTime * 2.4);
      float polarGlow = pow(abs(dot(n, poleDir)), 2.2);
      float limb = pow(1.0 - z, 1.75);
      vec3 surf = mix(uBeamCol * 0.55, vec3(0.96, 0.99, 1.0), 0.38 + polarGlow * 0.62);
      surf += uCoreCol * smoothstep(0.15, 0.95, swirl) * 0.24 + vec3(1.0) * limb * 0.78;
      col = mix(col, surf * 1.32, smoothstep(sphereR, sphereR * 0.82, d));
      alpha = 1.0;
    }

    fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    return;
  }

  if (vKind < 1.5) {
    // KIND 1: Tidal-Stretched Orbital Probe / Moon (elongated along X axis toward neutron star)
    float tidalHeat = vParams.x;      // 0 (outer) -> 1 (inner Roche limit)
    float phaseShield = vParams.y;    // 0..1 active Phase-Shift barrier
    float hitFlash = vParams.z;

    float bodyR = 0.28;
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // Soft atmospheric tidal glow
    vec3 glowTint = mix(vec3(0.32, 0.88, 1.0), vec3(1.0, 0.56, 0.18), tidalHeat);
    float aura = exp(-d * 4.2) * (0.75 + 0.35 * tidalHeat) * quadMask;
    col += glowTint * aura * 1.15;
    alpha = max(alpha, aura);

    // Phase-Shift invulnerability harmonic shield ring
    if (phaseShield > 0.02) {
      float shieldRing = exp(-pow((d - 0.56) * 20.0, 2.0)) * phaseShield * quadMask;
      float innerFill = smoothstep(0.58, 0.25, d) * phaseShield * 0.38;
      col += vec3(0.55, 0.98, 1.0) * (shieldRing * 2.1 + innerFill);
      alpha = max(alpha, shieldRing + innerFill);
    }

    // Ray-shaded 3D tidal-heated moon sphere
    if (d < bodyR) {
      vec2 sp = vLocal / bodyR;
      float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
      vec3 n = vec3(sp.x, sp.y, z);
      // Light comes from the central neutron star at -X in local radial-aligned space!
      vec3 lightDir = normalize(vec3(-0.88, 0.18, 0.44));
      float diff = max(0.0, dot(n, lightDir));
      float rim = pow(1.0 - z, 2.4);
      // Tidal tectonic cracks glow molten orange at high strain near Roche limit
      float crack = pow(max(0.0, sin(sp.x * 11.0 + uTime * 2.2) * cos(sp.y * 9.0)), 4.0) * tidalHeat;
      vec3 baseAlbedo = mix(vec3(0.24, 0.62, 0.94), vec3(0.92, 0.44, 0.18), tidalHeat * 0.68);
      vec3 lit = baseAlbedo * (0.32 + diff * 1.15)
               + vec3(1.0, 0.86, 0.52) * crack * 1.4
               + mix(uCoreCol, vec3(1.0, 0.72, 0.32), tidalHeat) * rim * 0.95;
      if (hitFlash > 0.05) {
        lit = mix(lit, vec3(1.0, 0.22, 0.3), hitFlash * 0.75);
      }
      col = mix(col, lit, smoothstep(bodyR, bodyR * 0.8, d));
      alpha = 1.0;
    }

    fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    return;
  }

  // KIND 2: Golden Resonance Collector Crystal Node
  float lifeNorm = vParams.x;
  float pulse = 0.82 + 0.18 * sin(uTime * 6.5 + vParams.y * 6.28);
  vec2 rotP = vLocal;
  float diamond = abs(rotP.x) + abs(rotP.y);
  float crystal = smoothstep(0.36, 0.12, diamond);
  float ring = exp(-pow((d - 0.44) * 18.0, 2.0)) * 0.75;
  float crossStar = (exp(-abs(rotP.x) * 20.0) * exp(-abs(rotP.y) * 3.5)
                   + exp(-abs(rotP.y) * 20.0) * exp(-abs(rotP.x) * 3.5)) * 0.55;
  float halo = exp(-d * 4.5) * 0.75;

  vec3 gold = mix(vec3(1.0, 0.68, 0.16), vec3(1.0, 0.97, 0.82), crystal * 0.82);
  float fadeInOut = smoothstep(0.0, 0.12, lifeNorm);
  float a = (crystal * 1.3 + ring + crossStar + halo) * pulse * quadMask * fadeInOut;
  fragColor = vec4(gold * a * 1.25, clamp(a, 0.0, 1.0));
}
`;

interface DynamicBurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

const MAX_AMBIENT_PARTICLES = 2800;
const MAX_BURST_PARTICLES = 400;
const MAX_RIBBON_VERTS = 128;
const MAX_SPRITES = 12;

export class PulsarTidalRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;

  private readonly progPass1: WebGLProgram;
  private readonly progRibbon: WebGLProgram;
  private readonly progParticle: WebGLProgram;
  private readonly progSprite: WebGLProgram;

  private readonly vaoQuad: WebGLVertexArrayObject;
  private readonly vaoRibbon: WebGLVertexArrayObject;
  private readonly vboRibbon: WebGLBuffer;
  private readonly ribbonData = new Float32Array(MAX_RIBBON_VERTS * 5);

  private readonly vaoParticle: WebGLVertexArrayObject;
  private readonly vboParticle: WebGLBuffer;
  private readonly particleData = new Float32Array((MAX_AMBIENT_PARTICLES + MAX_BURST_PARTICLES) * 7);
  /** Static seeds for deterministic GPU synchrotron jet & dipole particles: [kind, phase, spread, speed, radiusScale] */
  private readonly ambientSeeds = new Float32Array(MAX_AMBIENT_PARTICLES * 5);
  private readonly burstPool: DynamicBurstParticle[] = [];

  private readonly vaoSprite: WebGLVertexArrayObject;
  private readonly vboSprite: WebGLBuffer;
  private readonly spriteData = new Float32Array(MAX_SPRITES * 6 * 12);

  private tier: ResolvedQualityTier = 'high';
  private dpr = 1;

  private constructor(
    gl: WebGL2RenderingContext,
    canvas: HTMLCanvasElement,
    progPass1: WebGLProgram,
    progRibbon: WebGLProgram,
    progParticle: WebGLProgram,
    progSprite: WebGLProgram,
  ) {
    this.gl = gl;
    this.canvas = canvas;
    this.progPass1 = progPass1;
    this.progRibbon = progRibbon;
    this.progParticle = progParticle;
    this.progSprite = progSprite;

    // Pass 1 Fullscreen Quad VAO
    this.vaoQuad = gl.createVertexArray()!;
    gl.bindVertexArray(this.vaoQuad);
    const qBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, qBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Pass 2 Ribbon VAO (stride 5 floats: x, y, side, alpha, heat)
    this.vaoRibbon = gl.createVertexArray()!;
    this.vboRibbon = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoRibbon);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonData.byteLength, gl.DYNAMIC_DRAW);
    const rStride = 5 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, rStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, rStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, rStride, 12);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, rStride, 16);

    // Pass 3 Particles VAO (stride 7 floats: x, y, size, r, g, b, a)
    this.vaoParticle = gl.createVertexArray()!;
    this.vboParticle = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleData.byteLength, gl.DYNAMIC_DRAW);
    const pStride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, pStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, pStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, pStride, 12);

    // Pass 4 Sprites VAO (stride 12 floats: qx, qy, cx, cy, sx, sy, angle, kind, p0, p1, p2, p3)
    this.vaoSprite = gl.createVertexArray()!;
    this.vboSprite = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoSprite);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboSprite);
    gl.bufferData(gl.ARRAY_BUFFER, this.spriteData.byteLength, gl.DYNAMIC_DRAW);
    const sStride = 12 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, sStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, sStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, sStride, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, sStride, 24);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, sStride, 28);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, sStride, 32);

    gl.bindVertexArray(null);

    // Deterministic seeded synchrotron ambient particles (60% twin jet streams, 25% dipole arches, 15% nebula dust)
    let seed = 0x2f6e2b1;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < MAX_AMBIENT_PARTICLES; i += 1) {
      const o = i * 5;
      const u = rand();
      const kind = u < 0.58 ? 0 : u < 0.84 ? 1 : 2;
      this.ambientSeeds[o] = kind;
      this.ambientSeeds[o + 1] = rand();            // phase 0..1
      this.ambientSeeds[o + 2] = (rand() - 0.5) * 2; // spread -1..1
      this.ambientSeeds[o + 3] = 0.45 + rand() * 0.95; // speed
      this.ambientSeeds[o + 4] = rand();            // shell / arm selector
    }
  }

  static create(canvas: HTMLCanvasElement): PulsarTidalRenderer | null {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return null;

    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    const p4 = linkProgram(gl, SPRITE_VS, SPRITE_FS);
    if (!p1 || !p2 || !p3 || !p4) return null;

    return new PulsarTidalRenderer(gl, canvas, p1, p2, p3, p4);
  }

  getContext(): WebGL2RenderingContext {
    return this.gl;
  }

  setQualityTier(tier: ResolvedQualityTier): void {
    this.tier = tier;
  }

  resize(dprCap: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    this.dpr = dpr;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** Consumes burst events from simulation state and spawns GPU spark bursts. */
  private consumeBursts(state: PulsarState, dt: number): void {
    while (state.bursts.length > 0) {
      const ev = state.bursts.shift()!;
      const count = ev.kind === 'perfect' ? 42 : ev.kind === 'resonance' ? 28 : ev.kind === 'hit' ? 32 : 14;
      for (let i = 0; i < count; i += 1) {
        if (this.burstPool.length >= MAX_BURST_PARTICLES) {
          this.burstPool.shift();
        }
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        const spd = (ev.kind === 'perfect' ? 0.52 : ev.kind === 'hit' ? 0.46 : 0.34) * (0.45 + Math.random() * 0.85);
        let r = 0.42;
        let g = 0.96;
        let b = 1.0;
        if (ev.kind === 'resonance') {
          r = 1.0;
          g = 0.82;
          b = 0.28;
        } else if (ev.kind === 'hit') {
          r = 1.0;
          g = 0.25;
          b = 0.32;
        } else if (ev.kind === 'perfect') {
          r = i % 2 === 0 ? 0.46 : 1.0;
          g = i % 2 === 0 ? 0.98 : 0.92;
          b = i % 2 === 0 ? 1.0 : 0.45;
        }
        const maxLife = 0.45 + Math.random() * 0.35;
        this.burstPool.push({
          x: ev.x,
          y: ev.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: maxLife,
          maxLife,
          size: ev.kind === 'perfect' ? 7.5 : 5.5,
          r,
          g,
          b,
        });
      }
    }

    for (let i = this.burstPool.length - 1; i >= 0; i -= 1) {
      const bp = this.burstPool[i];
      bp.life -= dt;
      if (bp.life <= 0) {
        this.burstPool.splice(i, 1);
      } else {
        bp.x += bp.vx * dt;
        bp.y += bp.vy * dt;
        bp.vx *= 1 - dt * 2.4;
        bp.vy *= 1 - dt * 2.4;
      }
    }
  }

  render(state: PulsarState, dt: number): void {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w < 2 || h < 2) return;

    this.consumeBursts(state, dt);

    const aspect = w / h;
    // Frame the full r=0.78 outer ring with generous breathing room on both 16:9 desktop and 9:16 vertical Shorts
    const worldRadius = 0.96;
    const scaleX = aspect >= 1 ? worldRadius * aspect : worldRadius;
    const scaleY = aspect >= 1 ? worldRadius : worldRadius / aspect;
    const invScaleX = 1 / scaleX;
    const invScaleY = 1 / scaleY;

    const shakeX = state.shakeAmp > 0.0005 ? Math.sin(state.elapsedSec * 72) * state.shakeAmp : 0;
    const shakeY = state.shakeAmp > 0.0005 ? Math.cos(state.elapsedSec * 61) * state.shakeAmp : 0;

    const preset = getPreset(state.presetId);
    const pal = preset.palette;

    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);

    /* ---------- PASS 1: Supernova Nebula + Dipole Field + Rings + Volumetric Gamma Jets ---------- */
    gl.disable(gl.BLEND);
    gl.useProgram(this.progPass1);
    gl.uniform2f(gl.getUniformLocation(this.progPass1, 'uScale'), scaleX, scaleY);
    gl.uniform2f(gl.getUniformLocation(this.progPass1, 'uShake'), shakeX, shakeY);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uTime'), state.elapsedSec);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uBeamAngle'), state.beamAngle);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uBeamHalf'), state.beamHalfAngle);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uObliquity'), state.magneticObliquity);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uBeatPhase'), state.beatPhase);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uActiveRing'), state.ringIndex);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uHitFlash'), state.hitFlashTimer * 2.0);
    gl.uniform3fv(gl.getUniformLocation(this.progPass1, 'uCoreCol'), pal.core);
    gl.uniform3fv(gl.getUniformLocation(this.progPass1, 'uBeamCol'), pal.beam);
    gl.uniform3fv(gl.getUniformLocation(this.progPass1, 'uNebulaA'), pal.nebulaA);
    gl.uniform3fv(gl.getUniformLocation(this.progPass1, 'uNebulaB'), pal.nebulaB);
    gl.uniform3fv(gl.getUniformLocation(this.progPass1, 'uShockCol'), pal.shock);

    const swCount = Math.min(6, state.shockwaves.length);
    const swData = new Float32Array(24);
    const swKind = new Float32Array(6);
    for (let i = 0; i < swCount; i += 1) {
      const sw = state.shockwaves[state.shockwaves.length - 1 - i];
      swData[i * 4] = sw.originX;
      swData[i * 4 + 1] = sw.originY;
      swData[i * 4 + 2] = sw.radius;
      swData[i * 4 + 3] = sw.intensity;
      swKind[i] = sw.kind === 'dodge' ? 2 : sw.kind === 'starquake' ? 1 : 0;
    }
    gl.uniform4fv(gl.getUniformLocation(this.progPass1, 'uSwData'), swData);
    gl.uniform1fv(gl.getUniformLocation(this.progPass1, 'uSwKind'), swKind);
    gl.uniform1i(gl.getUniformLocation(this.progPass1, 'uSwCount'), swCount);

    gl.bindVertexArray(this.vaoQuad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* ---------- PASS 2: Tapered Orbital Plasma Ribbon (Additive) ---------- */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    const trail = state.trail;
    if (trail.length >= 2) {
      const maxPts = Math.min(trail.length, MAX_RIBBON_VERTS / 2);
      let vIdx = 0;
      for (let i = 0; i < maxPts; i += 1) {
        const cur = trail[trail.length - maxPts + i];
        const prev = i > 0 ? trail[trail.length - maxPts + i - 1] : cur;
        const next = i < maxPts - 1 ? trail[trail.length - maxPts + i + 1] : cur;
        let tx = next.x - prev.x;
        let ty = next.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        tx /= len;
        ty /= len;
        const nx = -ty;
        const ny = tx;
        const tNorm = i / (maxPts - 1);
        const halfW = 0.008 + tNorm * 0.034;
        const alpha = tNorm * 0.98;

        // Left vertex
        this.ribbonData[vIdx++] = cur.x + nx * halfW;
        this.ribbonData[vIdx++] = cur.y + ny * halfW;
        this.ribbonData[vIdx++] = -1;
        this.ribbonData[vIdx++] = alpha;
        this.ribbonData[vIdx++] = cur.ringNorm;

        // Right vertex
        this.ribbonData[vIdx++] = cur.x - nx * halfW;
        this.ribbonData[vIdx++] = cur.y - ny * halfW;
        this.ribbonData[vIdx++] = 1;
        this.ribbonData[vIdx++] = alpha;
        this.ribbonData[vIdx++] = cur.ringNorm;
      }

      gl.useProgram(this.progRibbon);
      gl.uniform2f(gl.getUniformLocation(this.progRibbon, 'uInvScale'), invScaleX, invScaleY);
      gl.uniform2f(gl.getUniformLocation(this.progRibbon, 'uShake'), shakeX, shakeY);
      gl.uniform3fv(gl.getUniformLocation(this.progRibbon, 'uBeamCol'), pal.beam);

      gl.bindVertexArray(this.vaoRibbon);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, vIdx));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, maxPts * 2);
    }

    /* ---------- PASS 3: GPU Airy-Disk Synchrotron Particles (Additive) ---------- */
    const ambientBudget =
      this.tier === 'high' ? MAX_AMBIENT_PARTICLES : this.tier === 'medium' ? 1500 : 750;
    let pFloat = 0;
    let pCount = 0;
    const tSec = state.elapsedSec;
    const beatBoost = 1 + Math.exp(-state.beatPhase * 5.0) * 0.45;

    for (let i = 0; i < ambientBudget; i += 1) {
      const o = i * 5;
      const kind = this.ambientSeeds[o];
      const phase = this.ambientSeeds[o + 1];
      const spread = this.ambientSeeds[o + 2];
      const speed = this.ambientSeeds[o + 3];
      const sel = this.ambientSeeds[o + 4];

      let x = 0;
      let y = 0;
      let size = 3.2;
      let cr = pal.beam[0];
      let cg = pal.beam[1];
      let cb = pal.beam[2];
      let ca = 0.65;

      if (kind < 0.5) {
        // Relativistic twin pulsar jet particles streaming radially outward
        const progress = (phase + tSec * speed * 0.72) % 1;
        const rad = 0.08 + progress * 1.25;
        const poleOffset = sel > 0.5 ? Math.PI : 0;
        const coneAng = state.beamAngle + poleOffset + spread * state.beamHalfAngle * (0.45 + progress * 1.15);
        x = Math.cos(coneAng) * rad;
        y = Math.sin(coneAng) * rad;
        size = (2.4 + (1 - Math.abs(spread)) * 4.2) * (1 - progress * 0.45) * beatBoost;
        const hot = 1 - Math.abs(spread);
        cr = pal.beam[0] * (1 - hot * 0.5) + pal.core[0] * hot * 0.65;
        cg = pal.beam[1] * (1 - hot * 0.5) + pal.core[1] * hot * 0.65;
        cb = pal.beam[2] * (1 - hot * 0.5) + pal.core[2] * hot * 0.65;
        ca = Math.sin(progress * Math.PI) * (0.45 + hot * 0.45);
      } else if (kind < 1.5) {
        // Magnetic dipole field electrons streaming along r = L * sin^2(phi)
        const L = 0.30 + Math.floor(sel * 5) * 0.19;
        const localPhi = ((phase + tSec * speed * 0.22) % 1) * Math.PI * 2;
        const sinP = Math.sin(localPhi);
        const rad = L * sinP * sinP;
        const worldAng = state.beamAngle + localPhi;
        x = Math.cos(worldAng) * rad;
        y = Math.sin(worldAng) * rad;
        size = 2.6 + (1 - Math.abs(spread)) * 2.2;
        cr = pal.beam[0] * 0.7 + 0.3;
        cg = pal.beam[1] * 0.7 + 0.25;
        cb = pal.beam[2] * 0.85 + 0.15;
        ca = Math.abs(sinP) * 0.48;
      } else {
        // Supernova remnant outer ambient dust motes
        const rad = 0.28 + sel * 1.05;
        const ang = phase * Math.PI * 2 + tSec * 0.09 * (1.2 - sel * 0.7);
        x = Math.cos(ang) * rad;
        y = Math.sin(ang) * rad;
        size = 2.0 + (sel * 2.8);
        const warm = spread > 0;
        cr = warm ? pal.nebulaB[0] + 0.22 : pal.nebulaA[0] + 0.25;
        cg = warm ? pal.nebulaB[1] + 0.2 : pal.nebulaA[1] + 0.35;
        cb = warm ? pal.nebulaB[2] + 0.12 : pal.nebulaA[2] + 0.38;
        ca = 0.24 + 0.18 * Math.sin(tSec * 2.2 + phase * 18);
      }

      this.particleData[pFloat++] = x;
      this.particleData[pFloat++] = y;
      this.particleData[pFloat++] = size;
      this.particleData[pFloat++] = cr;
      this.particleData[pFloat++] = cg;
      this.particleData[pFloat++] = cb;
      this.particleData[pFloat++] = ca;
      pCount += 1;
    }

    // Interactive burst particles
    for (let i = 0; i < this.burstPool.length; i += 1) {
      const bp = this.burstPool[i];
      const lifeRatio = Math.max(0, bp.life / bp.maxLife);
      this.particleData[pFloat++] = bp.x;
      this.particleData[pFloat++] = bp.y;
      this.particleData[pFloat++] = bp.size * (0.4 + lifeRatio * 0.8);
      this.particleData[pFloat++] = bp.r;
      this.particleData[pFloat++] = bp.g;
      this.particleData[pFloat++] = bp.b;
      this.particleData[pFloat++] = lifeRatio * 0.95;
      pCount += 1;
    }

    gl.useProgram(this.progParticle);
    gl.uniform2f(gl.getUniformLocation(this.progParticle, 'uInvScale'), invScaleX, invScaleY);
    gl.uniform2f(gl.getUniformLocation(this.progParticle, 'uShake'), shakeX, shakeY);
    gl.uniform1f(gl.getUniformLocation(this.progParticle, 'uDpr'), this.dpr);

    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleData.subarray(0, pFloat));
    gl.drawArrays(gl.POINTS, 0, pCount);

    /* ---------- PASS 4: Ray-Shaded Neutron Star + Tidal Probe + Resonance Nodes ---------- */
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let sFloat = 0;
    let spriteCount = 0;
    const pushSprite = (
      cx: number,
      cy: number,
      sx: number,
      sy: number,
      angle: number,
      kind: number,
      p0: number,
      p1: number,
      p2: number,
      p3: number,
    ) => {
      if (spriteCount >= MAX_SPRITES) return;
      const corners: readonly [number, number][] = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ];
      for (let c = 0; c < 6; c += 1) {
        this.spriteData[sFloat++] = corners[c][0];
        this.spriteData[sFloat++] = corners[c][1];
        this.spriteData[sFloat++] = cx;
        this.spriteData[sFloat++] = cy;
        this.spriteData[sFloat++] = sx;
        this.spriteData[sFloat++] = sy;
        this.spriteData[sFloat++] = angle;
        this.spriteData[sFloat++] = kind;
        this.spriteData[sFloat++] = p0;
        this.spriteData[sFloat++] = p1;
        this.spriteData[sFloat++] = p2;
        this.spriteData[sFloat++] = p3;
      }
      spriteCount += 1;
    };

    // 1. Golden Resonance Collector Nodes
    for (let i = 0; i < state.nodes.length; i += 1) {
      const node = state.nodes[i];
      const nr = ORBIT_RADII[node.ringIndex];
      const nx = Math.cos(node.angle) * nr;
      const ny = Math.sin(node.angle) * nr;
      pushSprite(
        nx,
        ny,
        0.078,
        0.078,
        state.elapsedSec * 1.4 + node.id,
        2,
        node.ttl / node.maxTtl,
        (node.id % 7) / 7,
        0,
        0,
      );
    }

    // 2. Central Neutron Star Pulsar Core
    const beatPulse = Math.exp(-state.beatPhase * 5.0);
    pushSprite(0, 0, 0.38, 0.38, 0, 0, beatPulse, state.beamAngle, 0, 0);

    // 3. Tidal-Stretched Player Probe / Moon (elongated radially toward central pulsar!)
    const px = Math.cos(state.probeAngle) * state.probeRadius;
    const py = Math.sin(state.probeAngle) * state.probeRadius;
    const tidalHeat = Math.min(1, Math.max(0, (state.tidalStrain - 1.2) / 7.2));
    const stretchX = 0.125 * (1 + tidalHeat * 0.38);
    const stretchY = 0.125 * (1 - tidalHeat * 0.12);
    const shieldNorm = Math.max(
      Math.min(1, state.phaseShiftTimer / 0.26),
      state.graceTimer > 0 ? 0.38 : 0,
    );
    pushSprite(
      px,
      py,
      stretchX,
      stretchY,
      state.probeAngle,
      1,
      tidalHeat,
      shieldNorm,
      Math.min(1, state.hitFlashTimer * 2.2),
      0,
    );

    gl.useProgram(this.progSprite);
    gl.uniform2f(gl.getUniformLocation(this.progSprite, 'uInvScale'), invScaleX, invScaleY);
    gl.uniform2f(gl.getUniformLocation(this.progSprite, 'uShake'), shakeX, shakeY);
    gl.uniform1f(gl.getUniformLocation(this.progSprite, 'uTime'), state.elapsedSec);
    gl.uniform3fv(gl.getUniformLocation(this.progSprite, 'uCoreCol'), pal.core);
    gl.uniform3fv(gl.getUniformLocation(this.progSprite, 'uBeamCol'), pal.beam);

    gl.bindVertexArray(this.vaoSprite);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboSprite);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.spriteData.subarray(0, sFloat));
    gl.drawArrays(gl.TRIANGLES, 0, spriteCount * 6);

    gl.bindVertexArray(null);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.progPass1);
    gl.deleteProgram(this.progRibbon);
    gl.deleteProgram(this.progParticle);
    gl.deleteProgram(this.progSprite);
    gl.deleteVertexArray(this.vaoQuad);
    gl.deleteVertexArray(this.vaoRibbon);
    gl.deleteVertexArray(this.vaoParticle);
    gl.deleteVertexArray(this.vaoSprite);
    gl.deleteBuffer(this.vboRibbon);
    gl.deleteBuffer(this.vboParticle);
    gl.deleteBuffer(this.vboSprite);
  }
}
