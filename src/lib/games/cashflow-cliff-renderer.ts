/**
 * Cashflow Cliff — 4-Pass WebGL 2 AAA Hydraulic Finance Renderer (Zero Three.js).
 *
 * Pass 1: Obsidian Control-Room Grid + 4 Volumetric Glass Fluid Tanks (AR Locked, Cash Vault,
 *         Book Profit P&L, Upfront COGS/Tax Drain) with animated wave slosh, caustics, beveled
 *         glass speculars, and glowing hydraulic transfer pipes + holographic chart bezel.
 * Pass 2: Additive Glowing Dual-Curve Divergence Ribbons (Book Profit Emerald vs. Cash Vault
 *         Cyan/Crimson Cliff vs. Locked AR Gold) across the lower oscilloscope chamber.
 * Pass 3: Up to 1,800 GPU Airy-Disk Cashflow Particles streaming through conduits, rising inside
 *         fluid tanks, and bursting on Factoring / Credit Line / Payroll events.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import { TOTAL_DAYS, type CashflowState } from './cashflow-cliff';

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

/** Shared tank geometry in normalized bottom-up UV [0..1]x[0..1] (synced with typography overlay). */
export interface TankRect {
  readonly cx: number;
  readonly cy: number;
  readonly hw: number; // half width
  readonly hh: number; // half height
}

export const TANK_AR: TankRect = { cx: 0.145, cy: 0.65, hw: 0.082, hh: 0.175 };
export const TANK_CASH: TankRect = { cx: 0.395, cy: 0.65, hw: 0.098, hh: 0.19 };
export const TANK_PROFIT: TankRect = { cx: 0.635, cy: 0.65, hw: 0.092, hh: 0.19 };
export const TANK_DRAIN: TankRect = { cx: 0.865, cy: 0.65, hw: 0.078, hh: 0.175 };

export const CHART_RECT = { x0: 0.06, x1: 0.94, y0: 0.075, y1: 0.355 };

/* =========================== PASS 1: HYDRAULIC TANKS & PIPES =========================== */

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

uniform float uTime;
uniform float uAspect;
uniform float uFillAr;       // 0..1
uniform float uFillCash;     // 0..1
uniform float uFillProfit;   // 0..1
uniform float uFillDrain;    // 0..1
uniform float uDanger;       // 0 (healthy) -> 1 (cliff danger)
uniform float uFactorFlash;  // 0..1 AR factoring surge
uniform float uCreditFlash;  // 0..1 Credit line boost
uniform float uDrainFlash;   // 0..1 Payroll / VAT shock
uniform float uThrottle;     // 0 or 1
uniform float uZeroLineY;    // UV y position of 0-cash cliff line in chart

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 renderGlassTank(
  vec2 uv,
  vec2 center,
  vec2 halfSize,
  float fillNorm,
  vec3 liquidCol,
  float pulseBoost,
  float waveAmp
) {
  vec2 p = uv - center;
  vec2 aspP = vec2(p.x * uAspect, p.y);
  vec2 aspB = vec2(halfSize.x * uAspect, halfSize.y);
  float d = sdRoundBox(aspP, aspB, 0.018);

  vec3 outCol = vec3(0.0);

  // Soft outer ambient halo
  float halo = exp(-max(0.0, d) * 28.0) * (0.28 + 0.35 * pulseBoost);
  outCol += liquidCol * halo;

  // Interior glass chamber
  if (d < 0.0) {
    float localX = clamp((p.x + halfSize.x) / (2.0 * halfSize.x), 0.0, 1.0);
    float localY = clamp((p.y + halfSize.y) / (2.0 * halfSize.y), 0.0, 1.0);

    // Subtle dark glass cavity gradient + vertical measurement ticks
    vec3 glassBg = vec3(0.025, 0.038, 0.068) * (0.85 + 0.35 * localY);
    float tick = smoothstep(0.008, 0.0, abs(fract(localY * 5.0) - 0.5)) * step(0.84, localX);
    glassBg += vec3(0.18, 0.28, 0.42) * tick * 0.45;
    outCol += glassBg;

    // Animated sloshing liquid meniscus
    float wave = sin(localX * 9.5 + uTime * 3.8) * waveAmp
               + cos(localX * 16.0 - uTime * 2.7) * (waveAmp * 0.45);
    float surfY = clamp(fillNorm, 0.0, 1.0) + wave;

    if (localY < surfY) {
      float depth = clamp((surfY - localY) / max(0.08, surfY), 0.0, 1.0);
      // Subsurface glowing caustics inside the fluid
      float caustic = 0.5 + 0.5 * sin(localX * 14.0 + localY * 12.0 - uTime * 2.8)
                                * cos(localX * 11.0 - localY * 9.0 + uTime * 2.1);
      vec3 bodyCol = liquidCol * (0.48 + 0.42 * (1.0 - depth) + caustic * 0.26);
      // Cylindrical glass side-refraction highlight
      float cyl = pow(1.0 - abs(localX * 2.0 - 1.0), 0.45);
      float rim = pow(abs(localX * 2.0 - 1.0), 3.0);
      bodyCol = bodyCol * (0.72 + 0.42 * cyl) + mix(liquidCol, vec3(1.0), 0.55) * rim * 0.38;
      // Bright glowing surface meniscus
      float meniscus = exp(-abs(localY - surfY) * 34.0);
      bodyCol += mix(liquidCol, vec3(1.0), 0.72) * meniscus * (0.95 + 0.4 * pulseBoost);
      outCol = bodyCol * (1.0 + pulseBoost * 0.48);
    }

    // Specular glass front reflection strip
    float spec = exp(-pow((localX - 0.16) * 16.0, 2.0)) * 0.22;
    outCol += vec3(0.75, 0.88, 1.0) * spec;
  }

  // Crisp luminous glass rim border
  float border = exp(-abs(d) * 260.0);
  outCol += mix(vec3(0.42, 0.56, 0.78), liquidCol, 0.52) * border * (0.85 + 0.4 * pulseBoost);

  return outCol;
}

vec3 renderPipe(vec2 uv, vec2 a, vec2 b, vec3 colA, vec3 colB, float flowSpeed, float activeBoost) {
  vec2 aspUv = vec2(uv.x * uAspect, uv.y);
  vec2 aspA = vec2(a.x * uAspect, a.y);
  vec2 aspB = vec2(b.x * uAspect, b.y);
  float d = sdSegment(aspUv, aspA, aspB);
  float pipeR = 0.014;

  vec2 ba = aspB - aspA;
  float t = clamp(dot(aspUv - aspA, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
  vec3 tint = mix(colA, colB, t);

  float pulse = 0.58 + 0.42 * sin(t * 24.0 - uTime * flowSpeed);
  float core = exp(-pow(d / (pipeR * 0.7), 2.0));
  float outer = exp(-d * 48.0) * 0.35;
  float wall = exp(-abs(d - pipeR) * 210.0) * 0.45;
  return tint * (core * (0.72 + 0.5 * pulse) + outer) * (1.0 + activeBoost * 0.9) + vec3(0.65, 0.8, 1.0) * wall;
}

void main() {
  vec2 uv = vUv;

  // 1. Deep Financial Control-Room Obsidian Canvas + Subtle Architectural Grid
  vec3 bg = mix(vec3(0.014, 0.022, 0.044), vec3(0.026, 0.036, 0.068), uv.y);
  vec2 gridUv = vec2(uv.x * uAspect, uv.y) * 14.0;
  vec2 gLine = abs(fract(gridUv - 0.5) - 0.5) / fwidth(gridUv);
  float grid = 1.0 - min(min(gLine.x, gLine.y), 1.0);
  bg += vec3(0.08, 0.14, 0.24) * grid * 0.16;

  // Ambient center-stage mood glow (deep midnight obsidian with subtle emerald-cyan / crimson cliff accent)
  vec3 moodCol = mix(vec3(0.04, 0.30, 0.44), vec3(0.55, 0.08, 0.16), uDanger);
  float centerRadial = exp(-length((uv - vec2(0.5, 0.62)) * vec2(1.4, 1.8)) * 1.55);
  bg += moodCol * centerRadial * (0.28 + 0.14 * uDanger * (0.5 + 0.5 * sin(uTime * 7.0)));

  vec3 col = bg;

  // 2. Glowing Hydraulic Pipes connecting the 4 Financial Tanks
  vec3 arCol = vec3(1.0, 0.68, 0.18);
  vec3 cashCol = mix(
    vec3(0.14, 0.88, 0.82),
    mix(vec3(1.0, 0.64, 0.16), vec3(1.0, 0.22, 0.32), smoothstep(0.45, 1.0, uDanger)),
    uDanger
  );
  vec3 profitCol = vec3(0.18, 0.92, 0.54);
  vec3 drainCol = vec3(1.0, 0.30, 0.36);

  // Pipe A: Locked AR Tank -> Cash Vault (delayed cash collection conduit)
  col += renderPipe(
    uv,
    vec2(0.227, 0.65),
    vec2(0.297, 0.65),
    arCol,
    cashCol,
    5.5 + uFactorFlash * 10.0,
    uFactorFlash
  );

  // Pipe B: Overhead translucent bridge cleanly above tank titles showing AR inflates Book Profit P&L
  col += renderPipe(
    uv,
    vec2(0.145, 0.892),
    vec2(0.635, 0.892),
    arCol * 0.55,
    profitCol * 0.6,
    3.5,
    0.0
  ) * 0.38;

  // Pipe C: Cash Vault -> Upfront COGS / Payroll / VAT Drain (lower discharge conduit)
  float drainSpeed = uThrottle > 0.5 ? 3.2 : 7.5;
  col += renderPipe(
    uv,
    vec2(0.493, 0.53),
    vec2(0.787, 0.53),
    cashCol * 0.8,
    drainCol,
    drainSpeed + uDrainFlash * 9.0,
    uDrainFlash * 0.9
  );

  // 3. Four Volumetric Glass Hydraulic Tanks
  col += renderGlassTank(uv, vec2(0.145, 0.65), vec2(0.082, 0.175), uFillAr, arCol, uFactorFlash * 0.9, 0.014);
  col += renderGlassTank(uv, vec2(0.395, 0.65), vec2(0.098, 0.19), uFillCash, cashCol, max(uFactorFlash, uCreditFlash), 0.018);
  col += renderGlassTank(uv, vec2(0.635, 0.65), vec2(0.092, 0.19), uFillProfit, profitCol, 0.12, 0.012);
  col += renderGlassTank(uv, vec2(0.865, 0.65), vec2(0.078, 0.175), uFillDrain, drainCol, uDrainFlash, 0.02);

  // 4. Lower Holographic Oscilloscope Chart Bezel (y = 0.075..0.355)
  vec2 cCenter = vec2(0.5, 0.215);
  vec2 cHalf = vec2(0.44, 0.14);
  vec2 cp = uv - cCenter;
  float cd = sdRoundBox(vec2(cp.x * uAspect, cp.y), vec2(cHalf.x * uAspect, cHalf.y), 0.016);
  if (cd < 0.0) {
    col = mix(col, vec3(0.016, 0.028, 0.054), 0.82);
    // Subtle vertical milestone ticks (Day 15, 30, 45 VAT, 60, 75, 80 VAT)
    float cxNorm = (uv.x - 0.06) / 0.88;
    float d15 = exp(-abs(fract(cxNorm * 6.0) - 0.0) * 140.0);
    col += vec3(0.14, 0.24, 0.38) * d15 * 0.28;
    // Day 45 & Day 80 VAT Bomb vertical crimson markers
    float vat1 = exp(-abs(cxNorm - 0.5) * 260.0);
    float vat2 = exp(-abs(cxNorm - 0.888) * 260.0);
    col += vec3(0.95, 0.26, 0.36) * (vat1 + vat2) * 0.32;

    // 0-Cash Cliff Horizon Line (glowing dashed crimson warning threshold)
    float zDist = abs(uv.y - uZeroLineY);
    float dash = step(0.35, fract(uv.x * 46.0));
    float zeroGlow = exp(-zDist * 190.0) * (0.65 + 0.35 * dash) + exp(-zDist * 32.0) * 0.16;
    col += vec3(1.0, 0.24, 0.32) * zeroGlow * (0.75 + 0.55 * uDanger);
  }
  float cBorder = exp(-abs(cd) * 240.0);
  col += vec3(0.24, 0.42, 0.62) * cBorder * 0.72;

  // Cliff danger subtle edge vignette (preserves deep obsidian OLED contrast)
  if (uDanger > 0.35 || uDrainFlash > 0.05) {
    float vig = smoothstep(0.52, 1.05, length((uv - 0.5) * 1.55));
    float pulse = 0.55 + 0.45 * sin(uTime * 8.0);
    col += vec3(0.95, 0.14, 0.22) * vig * (uDanger * 0.22 * pulse + uDrainFlash * 0.18);
  }

  col = acesTone(col);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: HOLOGRAPHIC CURVE RIBBONS =========================== */

const RIBBON_VS = `#version 300 es
layout(location = 0) in vec2 aUv;
layout(location = 1) in float aSide;
layout(location = 2) in vec3 aColor;

out float vSide;
out vec3 vColor;

void main() {
  vSide = aSide;
  vColor = aColor;
  gl_Position = vec4(aUv * 2.0 - 1.0, 0.0, 1.0);
}
`;

const RIBBON_FS = `#version 300 es
precision highp float;
in float vSide;
in vec3 vColor;
out vec4 fragColor;

void main() {
  float across = 1.0 - abs(vSide);
  float core = pow(max(0.0, across), 2.4);
  float glow = pow(max(0.0, across), 1.1) * 0.52;
  vec3 col = mix(vColor, vec3(1.0), core * 0.68);
  float a = (core * 1.15 + glow) * 0.92;
  fragColor = vec4(col * a, a);
}
`;

/* =========================== PASS 3: HYDRAULIC LIQUIDITY PARTICLES =========================== */

const PARTICLE_VS = `#version 300 es
layout(location = 0) in vec2 aUv;
layout(location = 1) in float aSize;
layout(location = 2) in vec4 aColor;

uniform float uDpr;
out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = vec4(aUv * 2.0 - 1.0, 0.0, 1.0);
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
  float halo = smoothstep(1.0, 0.0, d) * 0.35;
  float lum = core + halo;
  fragColor = vec4(vColor.rgb * lum * vColor.a, lum * vColor.a);
}
`;

const MAX_PARTICLES = 1800;
const MAX_RIBBON_POINTS = 100;

export class CashflowCliffRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;

  private readonly progPass1: WebGLProgram;
  private readonly progRibbon: WebGLProgram;
  private readonly progParticle: WebGLProgram;

  private readonly vaoQuad: WebGLVertexArrayObject;
  private readonly vaoRibbon: WebGLVertexArrayObject;
  private readonly vboRibbon: WebGLBuffer;
  private readonly ribbonBuf = new Float32Array(MAX_RIBBON_POINTS * 2 * 6);

  private readonly vaoParticle: WebGLVertexArrayObject;
  private readonly vboParticle: WebGLBuffer;
  private readonly particleBuf = new Float32Array(MAX_PARTICLES * 7);
  /** Deterministic seeds: [lane, phase, offset, speed] */
  private readonly seeds = new Float32Array(MAX_PARTICLES * 4);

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

    // Pass 2 Ribbon (stride 6 floats: u, v, side, r, g, b)
    this.vaoRibbon = gl.createVertexArray()!;
    this.vboRibbon = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoRibbon);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonBuf.byteLength, gl.DYNAMIC_DRAW);
    const rStride = 6 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, rStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, rStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, rStride, 12);

    // Pass 3 Particles (stride 7 floats: u, v, size, r, g, b, a)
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

    let seed = 0x7a2c9135;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const o = i * 4;
      const r = rand();
      // 0: AR->Cash pipe, 1: Cash->Drain pipe, 2: AR bubbles, 3: Cash bubbles, 4: Profit bubbles, 5: AR->Profit top bridge
      const lane = r < 0.24 ? 0 : r < 0.48 ? 1 : r < 0.62 ? 2 : r < 0.78 ? 3 : r < 0.90 ? 4 : 5;
      this.seeds[o] = lane;
      this.seeds[o + 1] = rand();
      this.seeds[o + 2] = (rand() - 0.5) * 2;
      this.seeds[o + 3] = 0.5 + rand() * 0.9;
    }
  }

  static create(canvas: HTMLCanvasElement): CashflowCliffRenderer | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    if (!p1 || !p2 || !p3) return null;
    return new CashflowCliffRenderer(gl, canvas, p1, p2, p3);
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

  /** Helper mapping chart values into bottom-up UV coordinates inside CHART_RECT. */
  private computeChartBounds(state: CashflowState): { minV: number; maxV: number; zeroY: number } {
    let minV = -25;
    let maxV = 160;
    for (let i = 0; i < state.history.length; i += 1) {
      const h = state.history[i];
      minV = Math.min(minV, h.cash - 12, h.bookProfit - 12);
      maxV = Math.max(maxV, h.cash + 18, h.bookProfit + 18, h.arLocked * 0.72 + 12);
    }
    const zeroNorm = (0 - minV) / Math.max(1, maxV - minV);
    const zeroY = CHART_RECT.y0 + zeroNorm * (CHART_RECT.y1 - CHART_RECT.y0);
    return { minV, maxV, zeroY };
  }

  private drawCurveRibbon(
    pts: readonly { u: number; v: number }[],
    color: readonly [number, number, number],
    halfW: number,
  ): void {
    const gl = this.gl;
    if (pts.length < 2) return;
    const count = Math.min(pts.length, MAX_RIBBON_POINTS);
    let idx = 0;
    for (let i = 0; i < count; i += 1) {
      const cur = pts[i];
      const prev = i > 0 ? pts[i - 1] : cur;
      const next = i < count - 1 ? pts[i + 1] : cur;
      let tx = next.u - prev.u;
      let ty = next.v - prev.v;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const nx = -ty * halfW * 0.55;
      const ny = tx * halfW;

      this.ribbonBuf[idx++] = cur.u + nx;
      this.ribbonBuf[idx++] = cur.v + ny;
      this.ribbonBuf[idx++] = -1;
      this.ribbonBuf[idx++] = color[0];
      this.ribbonBuf[idx++] = color[1];
      this.ribbonBuf[idx++] = color[2];

      this.ribbonBuf[idx++] = cur.u - nx;
      this.ribbonBuf[idx++] = cur.v - ny;
      this.ribbonBuf[idx++] = 1;
      this.ribbonBuf[idx++] = color[0];
      this.ribbonBuf[idx++] = color[1];
      this.ribbonBuf[idx++] = color[2];
    }

    gl.bindVertexArray(this.vaoRibbon);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonBuf.subarray(0, idx));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
  }

  render(state: CashflowState, dt: number): void {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w < 2 || h < 2) return;

    this.animTime += dt;
    const aspect = w / h;

    const fillAr = Math.min(0.95, Math.max(0.06, state.arLocked / 240));
    const fillCash = Math.min(0.96, Math.max(0.0, state.cash / 145));
    const fillProfit = Math.min(0.96, Math.max(0.08, (state.bookProfit + 8) / 95));
    const fillDrain = Math.min(0.92, Math.max(0.14, (state.lastCogsOut * 12 + state.accruedVat) / 75));
    const danger = Math.min(1, Math.max(0, 1 - state.cash / 52));

    const bounds = this.computeChartBounds(state);

    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);

    /* ---------- PASS 1: Volumetric Glass Tanks + Pipes + Chart Bezel ---------- */
    gl.disable(gl.BLEND);
    gl.useProgram(this.progPass1);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uTime'), this.animTime);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uAspect'), aspect);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFillAr'), fillAr);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFillCash'), fillCash);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFillProfit'), fillProfit);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFillDrain'), fillDrain);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uDanger'), danger);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFactorFlash'), state.factoringFlash);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uCreditFlash'), state.creditFlash);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uDrainFlash'), state.drainFlash);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uThrottle'), state.throttleActive ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uZeroLineY'), bounds.zeroY);

    gl.bindVertexArray(this.vaoQuad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* ---------- PASS 2: Holographic Dual-Curve Ribbons (Profit vs. Cash Cliff vs. AR) ---------- */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.progRibbon);

    const mapVal = (val: number) => {
      const n = (val - bounds.minV) / Math.max(1, bounds.maxV - bounds.minV);
      return CHART_RECT.y0 + Math.min(1, Math.max(0, n)) * (CHART_RECT.y1 - CHART_RECT.y0);
    };

    const profitPts: { u: number; v: number }[] = [];
    const cashPts: { u: number; v: number }[] = [];
    const arPts: { u: number; v: number }[] = [];
    for (let i = 0; i < state.history.length; i += 1) {
      const snap = state.history[i];
      const u = CHART_RECT.x0 + (snap.day / TOTAL_DAYS) * (CHART_RECT.x1 - CHART_RECT.x0);
      profitPts.push({ u, v: mapVal(snap.bookProfit) });
      cashPts.push({ u, v: mapVal(snap.cash) });
      arPts.push({ u, v: mapVal(snap.arLocked * 0.7) });
    }

    // 1. Locked AR subtle amber curve
    this.drawCurveRibbon(arPts, [0.95, 0.64, 0.16], 0.0055);
    // 2. Book Profit vibrant emerald curve
    this.drawCurveRibbon(profitPts, [0.16, 0.96, 0.56], 0.0095);
    // 3. Real Cash Vault curve (shifts cyan -> amber -> crimson as it dives!)
    const cashCurveCol: readonly [number, number, number] =
      danger > 0.65 ? [1.0, 0.24, 0.34] : danger > 0.3 ? [1.0, 0.68, 0.2] : [0.2, 0.92, 1.0];
    this.drawCurveRibbon(cashPts, cashCurveCol, 0.011);

    /* ---------- PASS 3: GPU Airy-Disk Hydraulic Cashflow Particles ---------- */
    const budget = this.tier === 'high' ? MAX_PARTICLES : this.tier === 'medium' ? 1050 : 520;
    let pFloat = 0;
    const t = this.animTime;

    for (let i = 0; i < budget; i += 1) {
      const o = i * 4;
      const lane = this.seeds[o];
      const phase = this.seeds[o + 1];
      const offset = this.seeds[o + 2];
      const spd = this.seeds[o + 3];

      let u = 0.5;
      let v = 0.5;
      let size = 4.0;
      let r = 0.3;
      let g = 0.9;
      let b = 1.0;
      let a = 0.7;

      if (lane < 0.5) {
        // AR Tank -> Cash Vault conduit (gold -> cyan)
        const flow = (phase + t * spd * (0.42 + state.factoringFlash * 1.4)) % 1;
        u = 0.227 + flow * 0.07;
        v = 0.65 + offset * 0.011;
        size = 3.4 + (1 - Math.abs(offset)) * 3.0 + state.factoringFlash * 3.0;
        r = 1.0 * (1 - flow) + 0.2 * flow;
        g = 0.72 * (1 - flow) + 0.94 * flow;
        b = 0.22 * (1 - flow) + 0.92 * flow;
        a = Math.sin(flow * Math.PI) * (0.55 + state.factoringFlash * 0.45);
      } else if (lane < 1.5) {
        // Cash Vault -> Upfront COGS / Tax Drain conduit (cyan -> crimson)
        const rate = state.throttleActive ? 0.28 : 0.62;
        const flow = (phase + t * spd * (rate + state.drainFlash * 1.1)) % 1;
        u = 0.493 + flow * 0.294;
        v = 0.53 + offset * 0.011;
        size = 3.0 + (1 - Math.abs(offset)) * 3.2 + state.drainFlash * 2.6;
        r = 0.25 * (1 - flow) + 1.0 * flow;
        g = 0.85 * (1 - flow) + 0.28 * flow;
        b = 0.88 * (1 - flow) + 0.34 * flow;
        a = Math.sin(flow * Math.PI) * (state.throttleActive ? 0.38 : 0.75);
      } else if (lane < 2.5) {
        // Swirling golden bubbles inside Locked AR Tank
        const rise = (phase + t * spd * 0.16) % 1;
        u = TANK_AR.cx + offset * (TANK_AR.hw * 0.82);
        v = TANK_AR.cy - TANK_AR.hh + rise * (TANK_AR.hh * 2 * fillAr);
        size = 2.6 + (1 - rise) * 2.8;
        r = 1.0;
        g = 0.76;
        b = 0.24;
        a = Math.sin(rise * Math.PI) * 0.62;
      } else if (lane < 3.5) {
        // Rising liquidity bubbles inside Cash Vault
        const rise = (phase + t * spd * (0.22 + state.creditFlash * 0.8)) % 1;
        u = TANK_CASH.cx + offset * (TANK_CASH.hw * 0.84);
        v = TANK_CASH.cy - TANK_CASH.hh + rise * (TANK_CASH.hh * 2 * Math.max(0.03, fillCash));
        size = 2.8 + (1 - rise) * 3.2;
        r = danger > 0.6 ? 1.0 : 0.24;
        g = danger > 0.6 ? 0.34 : 0.94;
        b = danger > 0.6 ? 0.4 : 0.92;
        a = Math.sin(rise * Math.PI) * (fillCash > 0.02 ? 0.72 : 0.15);
      } else if (lane < 4.5) {
        // Vibrant emerald growth particles inside Book Profit Tank
        const rise = (phase + t * spd * 0.24) % 1;
        u = TANK_PROFIT.cx + offset * (TANK_PROFIT.hw * 0.82);
        v = TANK_PROFIT.cy - TANK_PROFIT.hh + rise * (TANK_PROFIT.hh * 2 * fillProfit);
        size = 2.6 + (1 - rise) * 2.8;
        r = 0.24;
        g = 0.98;
        b = 0.58;
        a = Math.sin(rise * Math.PI) * 0.68;
      } else {
        // Overhead AR -> Book Profit accrual bridge particles
        const flow = (phase + t * spd * 0.34) % 1;
        u = 0.145 + flow * 0.49;
        v = 0.892 + offset * 0.007;
        size = 2.8 + (1 - Math.abs(offset)) * 2.0;
        r = 1.0 * (1 - flow) + 0.24 * flow;
        g = 0.78 * (1 - flow) + 0.96 * flow;
        b = 0.25 * (1 - flow) + 0.58 * flow;
        a = Math.sin(flow * Math.PI) * 0.48;
      }

      this.particleBuf[pFloat++] = u;
      this.particleBuf[pFloat++] = v;
      this.particleBuf[pFloat++] = size;
      this.particleBuf[pFloat++] = r;
      this.particleBuf[pFloat++] = g;
      this.particleBuf[pFloat++] = b;
      this.particleBuf[pFloat++] = a;
    }

    gl.useProgram(this.progParticle);
    gl.uniform1f(gl.getUniformLocation(this.progParticle, 'uDpr'), this.dpr);
    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleBuf.subarray(0, pFloat));
    gl.drawArrays(gl.POINTS, 0, budget);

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
