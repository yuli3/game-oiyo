/**
 * Skyline ATC — 4-Pass WebGL 2 AAA Phosphor Aviation Radar & Doppler Weather Renderer.
 *
 * Pass 1: Authentic P31 emerald-cyan CRT radar scope (range rings, compass bezel, rotating 360°
 *         phosphor sweep afterglow, volumetric NEXRAD FBM Doppler thunderstorm cells, concrete
 *         runways with glowing ILS localizer cones, and pulsing TCAS separation conflict halos).
 * Pass 2: Tapered additive phosphor flight trails & active user-drawn vector waypoint ribbons.
 * Pass 3: GPU Airy-disk particles — ALSF-2 sequenced approach rabbit strobes racing down each
 *         ILS glideslope, phosphor radar motes, and safe-touchdown celebration sparks.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import type { AtcState } from './skyline-atc';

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

/** Shared world-to-clip mapping so WebGL radar and HiDPI aviation data-block overlay align pixel-for-pixel. */
export function computeRadarScale(width: number, height: number): { scaleX: number; scaleY: number } {
  const aspect = width / Math.max(1, height);
  const worldR = 1.03;
  return aspect >= 1
    ? { scaleX: worldR * aspect, scaleY: worldR }
    : { scaleX: worldR, scaleY: worldR / aspect };
}

/* =========================== PASS 1: PHOSPHOR RADAR & DOPPLER WEATHER =========================== */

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

uniform vec2 uScale;
uniform float uTime;
uniform float uSweepAngle;
uniform float uStormScale;
uniform vec4 uRunwayPos[2];     // (x, y, heading, length)
uniform vec2 uRunwayIls[2];     // (ilsLength, ilsHalfAngle)
uniform int uRunwayCount;
uniform vec4 uStorms[3];        // (x, y, radius, intensity)
uniform int uStormCount;
uniform vec4 uConflicts[4];     // (x, y, level, 0)
uniform int uConflictCount;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.06;
    a *= 0.5;
  }
  return v;
}

vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uScale;
  float r = length(p);
  float theta = atan(p.y, p.x);

  // 1. Deep Obsidian P31 Aviation Radar Glass Base
  vec3 col = mix(vec3(0.008, 0.026, 0.034), vec3(0.016, 0.048, 0.056), exp(-r * 1.15));

  // Subtle TRACON airspace sector topography contours
  float sectorNoise = fbm(p * 3.1 + vec2(1.7, -0.8));
  float contour = exp(-abs(fract(sectorNoise * 6.0) - 0.5) * 45.0) * smoothstep(1.02, 0.2, r);
  col += vec3(0.04, 0.22, 0.20) * contour * 0.16;

  // 2. Rotating 360-degree Phosphor Radar Sweep Arm & Persistence Wake
  float lag = mod(theta - uSweepAngle + TAU * 4.0, TAU);
  float sweepLine = exp(-lag * 95.0) * smoothstep(1.0, 0.94, r);
  float sweepWake = exp(-lag * 2.75) * smoothstep(1.0, 0.92, r);
  col += vec3(0.10, 0.82, 0.62) * sweepWake * 0.24;
  col += vec3(0.55, 1.0, 0.88) * sweepLine * 0.72;

  // 3. Concentric Nautical-Mile Range Rings (10, 20, 30, 38 NM) & Compass Spokes
  float ringRadii[4] = float[4](0.25, 0.50, 0.75, 0.96);
  for (int i = 0; i < 4; i++) {
    float rr = ringRadii[i];
    float dr = abs(r - rr);
    float crisp = exp(-dr * (i == 3 ? 240.0 : 280.0));
    float soft = exp(-dr * 48.0) * 0.14;
    float boost = 0.65 + 0.55 * sweepWake;
    col += vec3(0.14, 0.78, 0.64) * (crisp * (i == 3 ? 0.68 : 0.38) + soft) * boost;
  }

  // 12 radial compass spokes (every 30 deg) + fine perimeter bezel ticks
  float spokeAng = abs(fract((theta + PI) / (TAU / 12.0) + 0.5) - 0.5);
  float spoke = exp(-spokeAng * r * 140.0) * smoothstep(0.06, 0.16, r) * smoothstep(0.97, 0.95, r);
  col += vec3(0.12, 0.62, 0.54) * spoke * 0.22;

  if (r > 0.935 && r < 0.98) {
    float tickAng = abs(fract((theta + PI) / (TAU / 36.0) + 0.5) - 0.5);
    float tick = exp(-tickAng * 120.0);
    col += vec3(0.24, 0.88, 0.74) * tick * 0.45;
  }

  // 4. Volumetric Animated NEXRAD Doppler Thunderstorm Cells
  if (uStormScale > 0.05) {
    for (int i = 0; i < 3; i++) {
      if (i >= uStormCount) break;
      vec4 st = uStorms[i];
      vec2 sp = p - st.xy;
      float sr = max(0.05, st.z * uStormScale);
      float distNorm = length(sp) / sr;
      if (distNorm < 1.55) {
        float turb = fbm(sp * 9.5 + vec2(uTime * 0.16, -uTime * 0.12) + float(i) * 4.3);
        float density = (1.18 - distNorm + (turb - 0.46) * 0.75) * st.w;
        if (density > 0.18) {
          // Authentic NEXRAD dBZ weather radar bands: green -> yellow -> orange -> pulsing crimson core
          vec3 wCol = vec3(0.08, 0.62, 0.30);
          wCol = mix(wCol, vec3(0.94, 0.82, 0.16), smoothstep(0.36, 0.58, density));
          wCol = mix(wCol, vec3(0.98, 0.44, 0.12), smoothstep(0.58, 0.78, density));
          wCol = mix(wCol, vec3(1.0, 0.14, 0.28), smoothstep(0.76, 0.96, density));
          float scanBoost = 0.76 + 0.48 * sweepWake;
          float bandEdge = smoothstep(0.18, 0.34, density);
          col += wCol * bandEdge * 0.52 * scanBoost;
        }
      }
    }
  }

  // 5. Runways & Glowing ILS Localizer Approach Funnels
  for (int i = 0; i < 2; i++) {
    if (i >= uRunwayCount) break;
    vec4 rw = uRunwayPos[i];
    vec2 ils = uRunwayIls[i];
    vec2 dir = vec2(cos(rw.z), sin(rw.z));
    vec2 perp = vec2(-dir.y, dir.x);
    vec2 rel = p - rw.xy;

    // Coordinates along landing direction (ahead >= 0 = runway strip, back = -ahead >= 0 = ILS funnel)
    float ahead = dot(rel, dir);
    float side = dot(rel, perp);
    float back = -ahead;

    // Glowing ILS Approach Cone extending behind threshold
    if (back > 0.0 && back < ils.x) {
      float halfCone = max(0.012, back * tan(ils.y));
      float normSide = abs(side) / halfCone;
      if (normSide < 1.2) {
        float fadeOut = smoothstep(ils.x, ils.x * 0.15, back);
        float fill = smoothstep(1.0, 0.15, normSide) * 0.22 * fadeOut;
        float edge = exp(-abs(abs(side) - halfCone) * 260.0) * 0.55 * fadeOut;
        float centerline = exp(-abs(side) * 320.0) * step(0.35, fract(back * 26.0)) * 0.65 * fadeOut;
        col += vec3(0.16, 0.95, 0.72) * (fill + edge + centerline);
      }
    }

    // Concrete Runway Strip (ahead in [0..rw.w])
    if (ahead > -0.01 && ahead < rw.w + 0.01 && abs(side) < 0.022) {
      float inStrip = smoothstep(0.015, 0.011, abs(side)) * smoothstep(-0.005, 0.004, ahead) * smoothstep(rw.w + 0.005, rw.w - 0.004, ahead);
      vec3 tarmac = vec3(0.09, 0.14, 0.18);
      float cLine = exp(-abs(side) * 460.0) * step(0.4, fract(ahead * 45.0));
      float thresh = smoothstep(0.022, 0.0, ahead) * exp(-abs(side) * 140.0);
      vec3 rwyCol = tarmac + vec3(0.45, 1.0, 0.85) * (cLine * 0.7 + thresh * 1.1);
      col = mix(col, rwyCol, inStrip);
      // Runway perimeter glow
      float rim = exp(-abs(abs(side) - 0.013) * 320.0) * smoothstep(-0.004, 0.004, ahead) * smoothstep(rw.w + 0.004, rw.w - 0.004, ahead);
      col += vec3(0.32, 0.96, 0.82) * rim * 0.65;
    }
  }

  // 6. Pulsing TCAS Separation Caution / Conflict Rings
  for (int i = 0; i < 4; i++) {
    if (i >= uConflictCount) break;
    vec4 cf = uConflicts[i];
    float d = length(p - cf.xy);
    bool isCrit = cf.z > 1.5;
    float pulse = 0.55 + 0.45 * sin(uTime * (isCrit ? 12.0 : 6.0));
    float ring1 = exp(-abs(d - 0.068) * 130.0);
    float ring2 = exp(-abs(d - fract(uTime * 1.1) * 0.13) * 85.0) * (1.0 - fract(uTime * 1.1));
    vec3 alertCol = isCrit ? vec3(1.0, 0.16, 0.26) : vec3(1.0, 0.72, 0.18);
    col += alertCol * (ring1 * 1.15 + ring2 * 0.85) * pulse;
  }

  // Outer radar scope frame dark mask beyond r = 0.99
  col *= 1.0 - smoothstep(0.965, 1.06, r) * 0.42;
  col = acesTone(col);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: FLIGHT TRAILS & VECTOR PATHS =========================== */

const RIBBON_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSide;
layout(location = 2) in vec4 aColor;

uniform vec2 uInvScale;
out float vSide;
out vec4 vColor;

void main() {
  vSide = aSide;
  vColor = aColor;
  gl_Position = vec4(aPos * uInvScale, 0.0, 1.0);
}
`;

const RIBBON_FS = `#version 300 es
precision highp float;
in float vSide;
in vec4 vColor;
out vec4 fragColor;

void main() {
  float across = 1.0 - abs(vSide);
  float core = pow(max(0.0, across), 2.2);
  float glow = pow(max(0.0, across), 1.1) * 0.45;
  vec3 col = mix(vColor.rgb, vec3(1.0), core * 0.55);
  float a = (core + glow) * vColor.a;
  fragColor = vec4(col * a, a);
}
`;

/* =========================== PASS 3: ALSF-2 STROBES & SPARKS =========================== */

const PARTICLE_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in vec4 aColor;

uniform vec2 uInvScale;
uniform float uDpr;
out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = vec4(aPos * uInvScale, 0.0, 1.0);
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
  float core = exp(-d * d * 7.8);
  float halo = smoothstep(1.0, 0.0, d) * 0.36;
  float lum = core + halo;
  fragColor = vec4(vColor.rgb * lum * vColor.a, lum * vColor.a);
}
`;

const MAX_RIBBON_FLOATS = 4096 * 7;
const MAX_PARTICLES = 1200;

export class SkylineAtcRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;

  private readonly progPass1: WebGLProgram;
  private readonly progRibbon: WebGLProgram;
  private readonly progParticle: WebGLProgram;

  private readonly vaoQuad: WebGLVertexArrayObject;
  private readonly vaoRibbon: WebGLVertexArrayObject;
  private readonly vboRibbon: WebGLBuffer;
  private readonly ribbonBuf = new Float32Array(MAX_RIBBON_FLOATS);

  private readonly vaoParticle: WebGLVertexArrayObject;
  private readonly vboParticle: WebGLBuffer;
  private readonly particleBuf = new Float32Array(MAX_PARTICLES * 7);
  private readonly ambientSeeds = new Float32Array(800 * 3);

  private tier: ResolvedQualityTier = 'high';
  private dpr = 1;
  private animTime = 0;

  private constructor(
    gl: WebGL2RenderingContext,
    canvas: HTMLCanvasElement,
    progPass1: WebGLProgram,
    progRibbon: WebGLProgram,
    progParticle: WebGLProgram,
  ) {
    this.gl = gl;
    this.canvas = canvas;
    this.progPass1 = progPass1;
    this.progRibbon = progRibbon;
    this.progParticle = progParticle;

    // Pass 1 Quad
    this.vaoQuad = gl.createVertexArray()!;
    gl.bindVertexArray(this.vaoQuad);
    const qb = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Pass 2 Ribbon (stride 7 floats: x, y, side, r, g, b, a)
    this.vaoRibbon = gl.createVertexArray()!;
    this.vboRibbon = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoRibbon);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonBuf.byteLength, gl.DYNAMIC_DRAW);
    const rStride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, rStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, rStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, rStride, 12);

    // Pass 3 Particles (stride 7 floats: x, y, size, r, g, b, a)
    this.vaoParticle = gl.createVertexArray()!;
    this.vboParticle = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleBuf.byteLength, gl.DYNAMIC_DRAW);
    const pStride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, pStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, pStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, pStride, 12);

    gl.bindVertexArray(null);

    let seed = 0x9e3779b9;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 800; i += 1) {
      this.ambientSeeds[i * 3] = rand() * Math.PI * 2;
      this.ambientSeeds[i * 3 + 1] = 0.08 + Math.sqrt(rand()) * 0.87;
      this.ambientSeeds[i * 3 + 2] = rand();
    }
  }

  static create(canvas: HTMLCanvasElement): SkylineAtcRenderer | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    if (!p1 || !p2 || !p3) return null;
    return new SkylineAtcRenderer(gl, canvas, p1, p2, p3);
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

  private drawPolyline(
    pts: readonly { x: number; y: number }[],
    halfW: number,
    r: number,
    g: number,
    b: number,
    aStart: number,
    aEnd: number,
  ): void {
    const gl = this.gl;
    if (pts.length < 2) return;
    let idx = 0;
    const n = pts.length;
    for (let i = 0; i < n; i += 1) {
      if (idx + 14 > MAX_RIBBON_FLOATS) break;
      const cur = pts[i];
      const prev = i > 0 ? pts[i - 1] : cur;
      const next = i < n - 1 ? pts[i + 1] : cur;
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const nx = -ty * halfW;
      const ny = tx * halfW;
      const t = i / (n - 1);
      const a = aStart + (aEnd - aStart) * t;

      this.ribbonBuf[idx++] = cur.x + nx;
      this.ribbonBuf[idx++] = cur.y + ny;
      this.ribbonBuf[idx++] = -1;
      this.ribbonBuf[idx++] = r;
      this.ribbonBuf[idx++] = g;
      this.ribbonBuf[idx++] = b;
      this.ribbonBuf[idx++] = a;

      this.ribbonBuf[idx++] = cur.x - nx;
      this.ribbonBuf[idx++] = cur.y - ny;
      this.ribbonBuf[idx++] = 1;
      this.ribbonBuf[idx++] = r;
      this.ribbonBuf[idx++] = g;
      this.ribbonBuf[idx++] = b;
      this.ribbonBuf[idx++] = a;
    }

    gl.bindVertexArray(this.vaoRibbon);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonBuf.subarray(0, idx));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, idx / 7);
  }

  render(state: AtcState, dt: number): void {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w < 2 || h < 2) return;

    this.animTime += dt;
    const { scaleX, scaleY } = computeRadarScale(w, h);
    const invScaleX = 1 / scaleX;
    const invScaleY = 1 / scaleY;

    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);

    /* ---------- PASS 1: P31 Radar Scope + Sweep + Doppler Storms + ILS Funnels ---------- */
    gl.disable(gl.BLEND);
    gl.useProgram(this.progPass1);
    gl.uniform2f(gl.getUniformLocation(this.progPass1, 'uScale'), scaleX, scaleY);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uTime'), this.animTime);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uSweepAngle'), state.sweepAngle);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uStormScale'), state.stormIntensityScale);

    const rCount = Math.min(2, state.runways.length);
    const rPos = new Float32Array(8);
    const rIls = new Float32Array(4);
    for (let i = 0; i < rCount; i += 1) {
      const rw = state.runways[i];
      rPos[i * 4] = rw.x;
      rPos[i * 4 + 1] = rw.y;
      rPos[i * 4 + 2] = rw.heading;
      rPos[i * 4 + 3] = rw.length;
      rIls[i * 2] = rw.ilsLength;
      rIls[i * 2 + 1] = rw.ilsHalfAngle;
    }
    gl.uniform4fv(gl.getUniformLocation(this.progPass1, 'uRunwayPos'), rPos);
    gl.uniform2fv(gl.getUniformLocation(this.progPass1, 'uRunwayIls'), rIls);
    gl.uniform1i(gl.getUniformLocation(this.progPass1, 'uRunwayCount'), rCount);

    const sCount = Math.min(3, state.storms.length);
    const sArr = new Float32Array(12);
    for (let i = 0; i < sCount; i += 1) {
      const st = state.storms[i];
      sArr[i * 4] = st.x;
      sArr[i * 4 + 1] = st.y;
      sArr[i * 4 + 2] = st.radius;
      sArr[i * 4 + 3] = st.intensity;
    }
    gl.uniform4fv(gl.getUniformLocation(this.progPass1, 'uStorms'), sArr);
    gl.uniform1i(gl.getUniformLocation(this.progPass1, 'uStormCount'), sCount);

    const cCount = Math.min(4, state.conflicts.length);
    const cArr = new Float32Array(16);
    for (let i = 0; i < cCount; i += 1) {
      const cf = state.conflicts[i];
      cArr[i * 4] = cf.x;
      cArr[i * 4 + 1] = cf.y;
      cArr[i * 4 + 2] = cf.level;
    }
    gl.uniform4fv(gl.getUniformLocation(this.progPass1, 'uConflicts'), cArr);
    gl.uniform1i(gl.getUniformLocation(this.progPass1, 'uConflictCount'), cCount);

    gl.bindVertexArray(this.vaoQuad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* ---------- PASS 2: Aircraft Phosphor Trails & Active Waypoint Paths (Additive) ---------- */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.progRibbon);
    gl.uniform2f(gl.getUniformLocation(this.progRibbon, 'uInvScale'), invScaleX, invScaleY);

    for (let i = 0; i < state.aircraft.length; i += 1) {
      const ac = state.aircraft[i];
      const isMayday = ac.kind === 'mayday';
      const isIls = ac.ilsRunwayId !== null;
      const isSel = ac.id === state.selectedId;

      // Glowing history breadcrumb trail
      if (ac.trail.length >= 2) {
        const cr = isMayday ? 1.0 : isIls ? 0.18 : 0.24;
        const cg = isMayday ? 0.36 : isIls ? 0.98 : 0.88;
        const cb = isMayday ? 0.28 : isIls ? 0.62 : 1.0;
        this.drawPolyline(ac.trail, isSel ? 0.008 : 0.006, cr, cg, cb, 0.04, 0.78);
      }

      // Active assigned flight path waypoints
      if (ac.waypoints.length > 0) {
        const path = [{ x: ac.x, y: ac.y }, ...ac.waypoints];
        const cr = isIls ? 0.28 : 0.56;
        const cg = isIls ? 1.0 : 0.94;
        const cb = isIls ? 0.72 : 1.0;
        this.drawPolyline(path, isSel ? 0.0075 : 0.005, cr, cg, cb, 0.72, 0.45);
      }
    }

    /* ---------- PASS 3: ALSF-2 Approach Rabbit Strobes + Phosphor Motes + Touchdowns ---------- */
    let pIdx = 0;
    let pCount = 0;
    const pushPt = (x: number, y: number, size: number, r: number, g: number, b: number, a: number) => {
      if (pCount >= MAX_PARTICLES) return;
      this.particleBuf[pIdx++] = x;
      this.particleBuf[pIdx++] = y;
      this.particleBuf[pIdx++] = size;
      this.particleBuf[pIdx++] = r;
      this.particleBuf[pIdx++] = g;
      this.particleBuf[pIdx++] = b;
      this.particleBuf[pIdx++] = a;
      pCount += 1;
    };

    // 1. Sequenced ALSF-2 Approach Rabbit Lights racing down each ILS corridor toward touchdown!
    for (let i = 0; i < state.runways.length; i += 1) {
      const rw = state.runways[i];
      const backX = -Math.cos(rw.heading);
      const backY = -Math.sin(rw.heading);
      const numLights = 10;
      const rabbitPhase = (this.animTime * 1.45) % 1;
      for (let k = 0; k < numLights; k += 1) {
        const frac = (k + 0.5) / numLights; // 0 = threshold, 1 = outer marker
        const dist = frac * rw.ilsLength;
        const lx = rw.x + backX * dist;
        const ly = rw.y + backY * dist;
        // Strobe pulse travels from outer marker (frac=1) toward threshold (frac=0)
        const pulseDist = Math.abs((1 - frac) - rabbitPhase);
        const strobe = Math.exp(-pulseDist * pulseDist * 95);
        pushPt(lx, ly, 3.6 + strobe * 6.5, 0.45 + strobe * 0.55, 0.98, 0.85 + strobe * 0.15, 0.35 + strobe * 0.65);
      }
    }

    // 2. Touchdown emerald spark bursts
    for (let i = 0; i < state.touchdownBursts.length; i += 1) {
      const tb = state.touchdownBursts[i];
      const progress = 1 - tb.life / 0.9;
      for (let k = 0; k < 24; k += 1) {
        const ang = (k / 24) * Math.PI * 2;
        const rad = 0.01 + progress * 0.095;
        pushPt(
          tb.x + Math.cos(ang) * rad,
          tb.y + Math.sin(ang) * rad,
          5.5 * (1 - progress * 0.6),
          0.32,
          1.0,
          0.74,
          (1 - progress) * 0.9,
        );
      }
    }

    // 3. Ambient phosphor radar dust motes illuminated dynamically by the sweeping beam!
    const moteBudget = this.tier === 'high' ? 620 : this.tier === 'medium' ? 360 : 180;
    for (let i = 0; i < moteBudget; i += 1) {
      const ang = this.ambientSeeds[i * 3];
      const rad = this.ambientSeeds[i * 3 + 1];
      const ph = this.ambientSeeds[i * 3 + 2];
      let lag = (ang - state.sweepAngle) % (Math.PI * 2);
      if (lag < 0) lag += Math.PI * 2;
      const wake = Math.exp(-lag * 2.2);
      const a = 0.08 + wake * 0.52 * (0.6 + 0.4 * Math.sin(this.animTime * 2.5 + ph * 20));
      pushPt(Math.cos(ang) * rad, Math.sin(ang) * rad, 2.2 + wake * 2.6, 0.24, 0.92, 0.78, a);
    }

    gl.useProgram(this.progParticle);
    gl.uniform2f(gl.getUniformLocation(this.progParticle, 'uInvScale'), invScaleX, invScaleY);
    gl.uniform1f(gl.getUniformLocation(this.progParticle, 'uDpr'), this.dpr);
    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleBuf.subarray(0, pIdx));
    gl.drawArrays(gl.POINTS, 0, pCount);

    gl.bindVertexArray(null);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.progPass1);
    gl.deleteProgram(this.progRibbon);
    gl.deleteProgram(this.progParticle);
    gl.deleteVertexArray(this.vaoQuad);
    gl.deleteVertexArray(this.vaoRibbon);
    gl.deleteVertexArray(this.vaoParticle);
    gl.deleteBuffer(this.vboRibbon);
    gl.deleteBuffer(this.vboParticle);
  }
}
