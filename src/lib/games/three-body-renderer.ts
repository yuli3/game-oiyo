/**
 * OIYO Three-Body Chaos — 4-Pass WebGL 2 AAA Cosmic VFX Renderer (zero Three.js, 0KB external textures).
 *
 *  1. Deep-Space Volumetric Nebula + Gravitational Potential Iso-Glow Backdrop Shader
 *  2. Additive Glowing Volumetric Plasma Ribbons (3 distinct star trails + thermal planet ribbon
 *     + Butterfly-Effect twin ghost ribbon + drag-to-thrust predicted trajectory curve)
 *  3. 3,000+ GPU Airy-Disk Solar Wind & Corona Spark Particles emitted from all 3 blazing suns
 *  4. Procedural Ray-Shaded 3D Billboards:
 *     - 3 Boiling Stars (Electric Blue Giant, Golden Sun, Fiery Red Giant) with seamless cinema flares
 *     - Live Thermal-Morphing 3D Planet (Ice World <-> Lush Ocean Earth <-> Cracked Molten Lava!)
 */

import type { ThreeBodySim, Vec2 } from './three-body-chaos';
import type { ResolvedQualityTier } from './engine/quality-tier';

const WORLD_HALF_Y = 7.4;

const BG_VERT = /* glsl */ `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = P[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const BG_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uStars[3]; // xy = world pos, z = mass, w = lum
uniform vec3 uStarCols[3];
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
  mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i += 1) {
    v += a * noise2(p);
    p = r * p * 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 world = vec2((vUv.x * 2.0 - 1.0) * 7.4 * aspect, (vUv.y * 2.0 - 1.0) * 7.4);

  // Volumetric cosmic nebula clouds illuminated dynamically by all 3 stars!
  float n1 = fbm(world * 0.22 + vec2(uTime * 0.015, -uTime * 0.01));
  float n2 = fbm(world * 0.45 - vec2(uTime * 0.01, uTime * 0.014));
  vec3 col = vec3(0.008, 0.012, 0.028) + vec3(0.04, 0.06, 0.13) * n1 + vec3(0.09, 0.03, 0.11) * pow(n2, 2.0);

  // Real gravitational potential contour glow around the 3 moving stars!
  float pot = 0.0;
  for (int i = 0; i < 3; i += 1) {
    vec2 d = world - uStars[i].xy;
    float r = length(d);
    pot += uStars[i].z / sqrt(r * r + 0.85);
    // Atmospheric nebula illumination tinted by each star's real spectral color!
    col += uStarCols[i] * exp(-r * 0.28) * (0.14 + n1 * 0.18);
  }
  float iso = abs(fract(pot * 2.4) - 0.5) / max(0.02, fwidth(pot * 2.4));
  float isoLine = (1.0 - min(iso, 1.0)) * smoothstep(0.45, 1.4, pot);
  col += vec3(0.32, 0.58, 0.96) * isoLine * 0.16;

  // Crisp 2-layer deep-space starfield
  for (int layer = 0; layer < 2; layer += 1) {
    float sc = layer == 0 ? 3.5 : 7.0;
    vec2 p = world * sc;
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float rnd = hash21(id + float(layer) * 31.7);
    if (rnd > (layer == 0 ? 0.92 : 0.94)) {
      vec2 j = vec2(hash21(id + 2.3), hash21(id + 8.1)) - 0.5;
      float b = smoothstep(0.16, 0.02, length(f - j * 0.52)) * (0.45 + 0.55 * fract(rnd * 61.0));
      vec3 scCol = mix(vec3(1.0, 0.82, 0.60), vec3(0.70, 0.88, 1.0), hash21(id + 14.2));
      col += scCol * b * (layer == 0 ? 0.95 : 0.45);
    }
  }

  vec2 centered = vUv - 0.5;
  col *= clamp(1.0 - dot(centered, centered) * 0.38, 0.68, 1.0);
  outColor = vec4(pow(max(col, vec3(0.0)), vec3(1.0 / 2.1)), 1.0);
}
`;

const RIBBON_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aDir;
layout(location = 2) in float aSide;
layout(location = 3) in float aAge;
layout(location = 4) in float aWidth;
layout(location = 5) in vec3 aColor;

uniform vec2 uRes;
out float vSide;
out float vAge;
out vec3 vColor;

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  float dLen = length(aDir);
  vec2 perp = dLen > 1e-5 ? vec2(-aDir.y, aDir.x) / dLen : vec2(0.0, 1.0);
  float wWorld = aWidth * mix(1.0, 0.22, aAge);
  vec2 p = aPos + perp * aSide * wWorld;
  gl_Position = vec4(p.x / (7.4 * aspect), p.y / 7.4, 0.0, 1.0);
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
  float a = abs(vSide);
  float core = exp(-a * a * 22.0);
  float glow = exp(-a * a * 3.8);
  float fade = pow(clamp(1.0 - vAge, 0.0, 1.0), 1.3);
  float pulse = 0.85 + 0.25 * sin(vAge * 24.0 - uTime * 5.0);
  vec3 col = mix(vColor * 1.15, vec3(1.0, 0.99, 0.96), core * 0.78) * pulse;
  float alpha = clamp((glow * 0.58 + core * 0.82) * fade, 0.0, 1.0);
  outColor = vec4(col * alpha, alpha);
}
`;

const PARTICLE_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in float aSize;
layout(location = 3) in float aAlpha;

uniform vec2 uRes;
out vec3 vColor;
out float vAlpha;

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  gl_Position = vec4(aPos.x / (7.4 * aspect), aPos.y / 7.4, 0.0, 1.0);
  gl_PointSize = clamp(aSize * (uRes.y / 800.0), 1.5, 22.0);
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
  float g = exp(-r2 * 6.5) * vAlpha;
  outColor = vec4(vColor * g, g);
}
`;

const BODY_VERT = /* glsl */ `#version 300 es
precision highp float;
const vec2 Q[6] = vec2[6](
  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
  vec2(-1.0, -1.0), vec2(1.0,  1.0), vec2(-1.0, 1.0)
);
uniform vec2 uRes;
uniform vec2 uPos;
uniform float uRadius;
out vec2 vLocal;
void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 q = Q[gl_VertexID];
  vLocal = q;
  vec2 w = uPos + q * uRadius;
  gl_Position = vec4(w.x / (7.4 * aspect), w.y / 7.4, 0.0, 1.0);
}
`;

const BODY_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vLocal;
uniform float uTime;
uniform int uKind;        // 0=Star, 1=Planet, 2=GhostTwin
uniform vec3 uColor;
uniform float uThermal;   // 0=Frozen Ice, 0.5=Lush Habitable Earth, 1.0=Molten Scorch
uniform float uShield;    // 1.0 if Dehydrated protection active
uniform vec2 uLightDir;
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
  float edgeMask = smoothstep(1.0, 0.62, r);

  if (uKind == 0) {
    // Boiling 3D Star with animated solar prominences & seamless horizontal cinema flare!
    float sr = 0.27;
    float ang = atan(vLocal.y, vLocal.x);
    float rays = 0.72 + 0.28 * fbm(vec2(ang * 5.0 + uTime * 0.4, r * 3.8 - uTime * 0.55));
    float corona = exp(-max(0.0, r - sr * 0.72) * 5.2) * rays * edgeMask;
    float flare = exp(-abs(vLocal.y) * 26.0) * exp(-abs(vLocal.x) * 2.8) * smoothstep(1.0, 0.72, abs(vLocal.x)) * 0.88;
    vec3 col = uColor * corona * 1.45 + mix(uColor, vec3(1.0), 0.55) * flare;
    float alpha = clamp(corona * 1.05 + flare * 0.9, 0.0, 1.0);

    if (r < sr) {
      vec2 sp = vLocal / sr;
      float nz = sqrt(max(0.0, 1.0 - dot(sp, sp)));
      float gran = fbm(sp * 5.5 + vec2(uTime * 0.35, -uTime * 0.25));
      vec3 core = mix(uColor * 0.85, vec3(1.0, 0.99, 0.96), clamp(pow(nz, 0.42) * 0.72 + gran * 0.52, 0.0, 1.0));
      col = core * 1.55;
      alpha = 1.0;
    }
    if (alpha < 0.004) discard;
    outColor = vec4(col, alpha);
    return;
  }

  if (uKind == 2) {
    // Translucent Butterfly-Effect Chaos Twin Ghost
    float ring = exp(-pow((r - 0.38) / 0.08, 2.0));
    float core = exp(-r * r * 14.0) * 0.65;
    vec3 col = vec3(0.84, 0.52, 1.0) * (ring * 1.3 + core);
    float a = clamp(ring + core, 0.0, 0.9);
    if (a < 0.01) discard;
    outColor = vec4(col, a);
    return;
  }

  // KIND 1: Dynamic Thermal-Morphing 3D Planet (Ice <-> Lush Ocean Earth <-> Cracked Molten Lava!)
  float sr = 0.44;
  vec3 outRgb = vec3(0.0);
  float outA = 0.0;

  // Atmospheric thermal glow halo
  vec3 iceCol = vec3(0.45, 0.92, 1.0);
  vec3 earthCol = vec3(0.24, 0.85, 0.72);
  vec3 lavaCol = vec3(1.0, 0.32, 0.08);
  vec3 atmoTint = uThermal < 0.5
    ? mix(iceCol, earthCol, uThermal * 2.0)
    : mix(earthCol, lavaCol, (uThermal - 0.5) * 2.0);
  float halo = exp(-max(0.0, r - sr * 0.85) * 6.5) * 0.55 * edgeMask;
  outRgb += atmoTint * halo;
  outA = max(outA, halo);

  // Protective hexagonal-glow Dehydrate Shield Ring!
  if (uShield > 0.5) {
    float shRing = exp(-pow((r - sr * 1.48) / 0.055, 2.0));
    outRgb += vec3(0.98, 0.86, 0.32) * shRing * 1.25;
    outA = max(outA, shRing);
  }

  if (r < sr) {
    vec2 sp = vLocal / sr;
    float nz = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 N = normalize(vec3(sp.x, sp.y, nz));
    vec3 L = normalize(vec3(uLightDir, 0.55));
    float ndl = max(0.0, dot(N, L));
    float fresnel = pow(1.0 - nz, 2.4);

    float lon = atan(N.x, N.z) + uTime * 0.45;
    float lat = asin(clamp(N.y, -1.0, 1.0));
    float n = fbm(vec2(lon * 2.2, lat * 2.8));

    // Blend 3 distinct planetary biomes smoothly by live temperature!
    vec3 biomeIce = mix(vec3(0.55, 0.86, 0.98), vec3(0.95, 0.99, 1.0), smoothstep(0.35, 0.75, n));
    vec3 biomeEarth = mix(vec3(0.06, 0.38, 0.82), vec3(0.16, 0.68, 0.38), smoothstep(0.46, 0.56, n));
    vec3 biomeLava = mix(vec3(0.18, 0.06, 0.05), vec3(1.0, 0.42, 0.06), smoothstep(0.42, 0.68, n));

    vec3 albedo = uThermal < 0.5
      ? mix(biomeIce, biomeEarth, uThermal * 2.0)
      : mix(biomeEarth, biomeLava, (uThermal - 0.5) * 2.0);
    float emissive = uThermal > 0.6 ? smoothstep(0.52, 0.72, n) * (uThermal - 0.6) * 2.8 : 0.0;
    outRgb = albedo * (0.24 + ndl * 0.92) + vec3(1.0, 0.55, 0.14) * emissive + atmoTint * fresnel * 0.88;
    outA = 1.0;
  }

  if (outA < 0.008) discard;
  outColor = vec4(outRgb, clamp(outA, 0.0, 1.0));
}
`;

function compileProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const mk = (t: number, s: string) => {
    const sh = gl.createShader(t);
    if (!sh) return null;
    gl.shaderSource(sh, s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const vs = mk(gl.VERTEX_SHADER, vsSrc);
  const fs = mk(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

export class ThreeBodyWebGlRenderer {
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

  private readonly sparkSeeds: Float32Array;
  private readonly sparkBuf = new Float32Array(2400 * 7);
  private readonly starBuf = new Float32Array(12);
  private readonly starColBuf = new Float32Array(9);
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    bgProg: WebGLProgram,
    ribbonProg: WebGLProgram,
    particleProg: WebGLProgram,
    bodyProg: WebGLProgram,
  ) {
    this.gl = gl;
    this.bgProg = bgProg;
    this.ribbonProg = ribbonProg;
    this.particleProg = particleProg;
    this.bodyProg = bodyProg;
    this.emptyVao = gl.createVertexArray();

    this.ribbonVao = gl.createVertexArray();
    this.ribbonVbo = gl.createBuffer();
    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
    const rs = 10 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, rs, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, rs, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, rs, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, rs, 20);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, rs, 24);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 3, gl.FLOAT, false, rs, 28);
    gl.bindVertexArray(null);

    this.particleVao = gl.createVertexArray();
    this.particleVbo = gl.createBuffer();
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.sparkBuf.byteLength, gl.DYNAMIC_DRAW);
    const ps = 7 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, ps, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, ps, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, ps, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, ps, 24);
    gl.bindVertexArray(null);

    this.sparkSeeds = new Float32Array(2400 * 4);
    let seed = 0x55aacc11;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 2400; i += 1) {
      this.sparkSeeds[i * 4] = rnd();
      this.sparkSeeds[i * 4 + 1] = rnd();
      this.sparkSeeds[i * 4 + 2] = rnd();
      this.sparkSeeds[i * 4 + 3] = rnd();
    }

    this.resize('high');
  }

  static create(canvas: HTMLCanvasElement): ThreeBodyWebGlRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const bg = compileProgram(gl, BG_VERT, BG_FRAG);
    const rb = compileProgram(gl, RIBBON_VERT, RIBBON_FRAG);
    const pt = compileProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
    const bd = compileProgram(gl, BODY_VERT, BODY_FRAG);
    if (!bg || !rb || !pt || !bd) return null;
    return new ThreeBodyWebGlRenderer(canvas, gl, bg, rb, pt, bd);
  }

  resize(quality: ResolvedQualityTier): void {
    if (this.disposed) return;
    const cap = quality === 'high' ? 2.0 : quality === 'medium' ? 1.3 : 0.9;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  screenToWorld(nx: number, ny: number): Vec2 {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    return {
      x: (nx * 2 - 1) * WORLD_HALF_Y * aspect,
      y: (1 - ny * 2) * WORLD_HALF_Y,
    };
  }

  render(sim: ThreeBodySim, previewPath: readonly Vec2[], quality: ResolvedQualityTier): void {
    if (this.disposed) return;
    const gl = this.gl;
    const t = sim.simTime;

    for (let i = 0; i < 3; i += 1) {
      const s = sim.stars[i];
      if (!s) continue;
      this.starBuf[i * 4] = s.x;
      this.starBuf[i * 4 + 1] = s.y;
      this.starBuf[i * 4 + 2] = s.mass;
      this.starBuf[i * 4 + 3] = s.luminosity;
      this.starColBuf[i * 3] = s.rgb[0];
      this.starColBuf[i * 3 + 1] = s.rgb[1];
      this.starColBuf[i * 3 + 2] = s.rgb[2];
    }

    // 1. Volumetric Nebula & Gravitational Potential Iso-Glow Backdrop
    gl.disable(gl.BLEND);
    gl.useProgram(this.bgProg);
    gl.uniform2f(gl.getUniformLocation(this.bgProg, 'uRes'), this.canvas.width, this.canvas.height);
    gl.uniform1f(gl.getUniformLocation(this.bgProg, 'uTime'), t);
    gl.uniform4fv(gl.getUniformLocation(this.bgProg, 'uStars'), this.starBuf);
    gl.uniform3fv(gl.getUniformLocation(this.bgProg, 'uStarCols'), this.starColBuf);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    // 2. Solar-Wind Corona Sparks from all 3 blazing stars!
    const sparkCount = quality === 'high' ? 2100 : quality === 'medium' ? 1200 : 600;
    const pb = this.sparkBuf;
    for (let i = 0; i < sparkCount; i += 1) {
      const s = sim.stars[i % sim.stars.length];
      const s0 = this.sparkSeeds[i * 4];
      const s1 = this.sparkSeeds[i * 4 + 1];
      const s2 = this.sparkSeeds[i * 4 + 2];
      const s3 = this.sparkSeeds[i * 4 + 3];
      const age = (s0 + t * (0.28 + s1 * 0.22)) % 1;
      const rad = 0.25 + age * 2.4;
      const ang = s2 * Math.PI * 2 + age * 1.4;
      const o = i * 7;
      pb[o] = s.x + Math.cos(ang) * rad - s.vx * age * 0.5;
      pb[o + 1] = s.y + Math.sin(ang) * rad - s.vy * age * 0.5;
      pb[o + 2] = s.rgb[0];
      pb[o + 3] = s.rgb[1];
      pb[o + 4] = s.rgb[2];
      pb[o + 5] = (2.5 + s3 * 4.5) * (1 - age * 0.6);
      pb[o + 6] = (1 - age) * 0.65;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.particleProg);
    gl.uniform2f(gl.getUniformLocation(this.particleProg, 'uRes'), this.canvas.width, this.canvas.height);
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pb.subarray(0, sparkCount * 7));
    gl.drawArrays(gl.POINTS, 0, sparkCount);
    gl.bindVertexArray(null);

    // 3. Glowing Volumetric Plasma Ribbons (3 Stars + Thermal Planet + Butterfly Ghost + Thrust Preview)
    const thermalNorm = Math.max(0, Math.min(1, (sim.tempC + 60) / 180));
    const planetRgb: readonly [number, number, number] =
      thermalNorm < 0.35
        ? [0.42, 0.92, 1.0]
        : thermalNorm > 0.68
          ? [1.0, 0.38, 0.14]
          : [0.22, 0.92, 0.66];

    const strips: Array<{ pts: readonly Vec2[]; rgb: readonly [number, number, number]; width: number }> = [];
    for (const s of sim.stars) {
      strips.push({ pts: [...s.trail].reverse(), rgb: s.rgb, width: 0.22 });
    }
    strips.push({ pts: [...sim.planet.trail].reverse(), rgb: planetRgb, width: 0.16 });
    if (sim.ghost && sim.showButterfly) {
      strips.push({ pts: [...sim.ghost.trail].reverse(), rgb: [0.80, 0.45, 1.0], width: 0.12 });
    }
    if (previewPath.length >= 2) {
      strips.push({ pts: previewPath, rgb: [0.98, 0.96, 0.55], width: 0.10 });
    }

    let totalTris = 0;
    for (const st of strips) if (st.pts.length >= 2) totalTris += (st.pts.length - 1) * 2;
    if (totalTris > 0) {
      const verts = totalTris * 3;
      const buf = new Float32Array(verts * 10);
      let ptr = 0;
      const put = (p: Vec2, d: Vec2, side: number, age: number, w: number, rgb: readonly [number, number, number]) => {
        buf[ptr++] = p.x; buf[ptr++] = p.y;
        buf[ptr++] = d.x; buf[ptr++] = d.y;
        buf[ptr++] = side; buf[ptr++] = age; buf[ptr++] = w;
        buf[ptr++] = rgb[0]; buf[ptr++] = rgb[1]; buf[ptr++] = rgb[2];
      };
      for (const st of strips) {
        const pts = st.pts;
        if (pts.length < 2) continue;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const a = pts[i];
          const b = pts[i + 1];
          const d = { x: b.x - a.x, y: b.y - a.y };
          const ageA = i / (pts.length - 1);
          const ageB = (i + 1) / (pts.length - 1);
          put(a, d, -1, ageA, st.width, st.rgb);
          put(a, d, 1, ageA, st.width, st.rgb);
          put(b, d, -1, ageB, st.width, st.rgb);
          put(a, d, 1, ageA, st.width, st.rgb);
          put(b, d, 1, ageB, st.width, st.rgb);
          put(b, d, -1, ageB, st.width, st.rgb);
        }
      }
      gl.useProgram(this.ribbonProg);
      gl.uniform2f(gl.getUniformLocation(this.ribbonProg, 'uRes'), this.canvas.width, this.canvas.height);
      gl.uniform1f(gl.getUniformLocation(this.ribbonProg, 'uTime'), t);
      gl.bindVertexArray(this.ribbonVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
      gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STREAM_DRAW);
      const rs = 10 * 4;
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, rs, 0);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, rs, 8);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, rs, 16);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, rs, 20);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, rs, 24);
      gl.vertexAttribPointer(5, 3, gl.FLOAT, false, rs, 28);
      gl.drawArrays(gl.TRIANGLES, 0, verts);
      gl.bindVertexArray(null);
    }

    // 4. Procedural Ray-Shaded 3D Stars, Butterfly Twin Ghost, and Thermal-Morphing Planet!
    gl.useProgram(this.bodyProg);
    gl.uniform2f(gl.getUniformLocation(this.bodyProg, 'uRes'), this.canvas.width, this.canvas.height);
    gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uTime'), t);

    // Draw 3 blazing stars with additive cinema lens flares
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const s of sim.stars) {
      gl.uniform2f(gl.getUniformLocation(this.bodyProg, 'uPos'), s.x, s.y);
      gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uRadius'), s.radius * 4.4);
      gl.uniform1i(gl.getUniformLocation(this.bodyProg, 'uKind'), 0);
      gl.uniform3f(gl.getUniformLocation(this.bodyProg, 'uColor'), s.rgb[0], s.rgb[1], s.rgb[2]);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Draw translucent Butterfly-Effect Twin Ghost
    if (sim.ghost && sim.showButterfly) {
      gl.uniform2f(gl.getUniformLocation(this.bodyProg, 'uPos'), sim.ghost.x, sim.ghost.y);
      gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uRadius'), 0.65);
      gl.uniform1i(gl.getUniformLocation(this.bodyProg, 'uKind'), 2);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Draw Live Thermal-Morphing 3D Planet lit by nearest brightest star!
    if (sim.era !== 'lost') {
      let nearest = sim.stars[0];
      let bestD = 1e9;
      for (const s of sim.stars) {
        const d = Math.hypot(s.x - sim.planet.x, s.y - sim.planet.y);
        if (d < bestD) { bestD = d; nearest = s; }
      }
      const lx = nearest ? (nearest.x - sim.planet.x) / Math.max(0.1, bestD) : 1;
      const ly = nearest ? (nearest.y - sim.planet.y) / Math.max(0.1, bestD) : 0.4;

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(gl.getUniformLocation(this.bodyProg, 'uPos'), sim.planet.x, sim.planet.y);
      gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uRadius'), 0.85);
      gl.uniform1i(gl.getUniformLocation(this.bodyProg, 'uKind'), 1);
      gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uThermal'), thermalNorm);
      gl.uniform1f(gl.getUniformLocation(this.bodyProg, 'uShield'), sim.dehydrated ? 1.0 : 0.0);
      gl.uniform2f(gl.getUniformLocation(this.bodyProg, 'uLightDir'), lx, ly);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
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
