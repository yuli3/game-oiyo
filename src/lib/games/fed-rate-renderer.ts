/**
 * Fed Rate & Inflation Rally — 4-Pass WebGL 2 AAA Wall Street / FOMC Macro-Telemetry Renderer.
 *
 * Pass 1: Midnight Obsidian FOMC Command Deck + 3 Volumetric Holographic Macro Panes:
 *         (A) Live 6-Tenor U.S. Treasury Yield Curve Surface (Emerald normal / Crimson inverted)
 *         (B) Dual-Mandate Phillips Curve Phase Radar with Emerald Soft-Landing Bullseye (2%/4%)
 *         (C) Lower Multi-Channel FOMC Oscilloscope with dashed 2.0% CPI Target Rail (GLSL ES 3.00).
 * Pass 2: Additive Glowing Ribbons for Phillips Curve Comet Trail + Multi-Channel Macro Curves
 *         (Fed Funds Cyan, CPI Crimson, Unemployment Gold).
 * Pass 3: Up to 1,200 GPU Airy-Disk Liquidity & Policy Shock Particles (Golden QE/Cut inflows,
 *         Icy Cyan Hawkish +50bp Tightening pulses, Crimson Inversion/Bank-Stress embers).
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import { CPI_TARGET, UNEMP_TARGET, type FedState } from './fed-rate';

export interface MacroRect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export interface FedLayout {
  readonly yieldRect: MacroRect;
  readonly phillipsRect: MacroRect;
  readonly scopeRect: MacroRect;
}

export const LANDSCAPE_LAYOUT: FedLayout = {
  yieldRect: { x0: 0.032, x1: 0.488, y0: 0.445, y1: 0.905 },
  phillipsRect: { x0: 0.512, x1: 0.968, y0: 0.445, y1: 0.905 },
  scopeRect: { x0: 0.032, x1: 0.968, y0: 0.042, y1: 0.405 },
};

export const PORTRAIT_LAYOUT: FedLayout = {
  yieldRect: { x0: 0.045, x1: 0.955, y0: 0.65, y1: 0.905 },
  phillipsRect: { x0: 0.045, x1: 0.955, y0: 0.355, y1: 0.615 },
  scopeRect: { x0: 0.045, x1: 0.955, y0: 0.04, y1: 0.32 },
};

export function getFedLayout(isPortrait: boolean): FedLayout {
  return isPortrait ? PORTRAIT_LAYOUT : LANDSCAPE_LAYOUT;
}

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

/* =========================== PASS 1: 3-PANE FOMC MACRO DECK =========================== */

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

uniform vec2 uRes;
uniform float uTime;
uniform vec4 uYieldRect;     // (x0, y0, x1, y1)
uniform vec4 uPhillipsRect;  // (x0, y0, x1, y1)
uniform vec4 uScopeRect;     // (x0, y0, x1, y1)
uniform float uYields[6];    // 3M, 1Y, 2Y, 5Y, 10Y, 30Y (normalized 0..1 of 0..10%)
uniform float uSpread;       // 10Y - 2Y (%)
uniform vec2 uPhillipsCur;   // current (cpiNorm, unempNorm) in [0..1]
uniform vec2 uBullseye;      // target (cpi=2% norm, unemp=4% norm)
uniform float uCpiTargetY;   // 2.0% rail inside scope [0..1]
uniform vec3 uFlashes;       // (hikeFlash, cutFlash, speechFlash)
uniform float uAlertLevel;   // 0..1

float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Smooth piecewise-hermite interpolation across the 6 Treasury yield tenors
float evalYield(float t) {
  float x = clamp(t, 0.0, 1.0) * 5.0;
  int idx = int(floor(x));
  float f = fract(x);
  float s = f * f * (3.0 - 2.0 * f);
  if (idx >= 5) return uYields[5];
  float a = uYields[idx];
  float b = uYields[idx + 1];
  return mix(a, b, s);
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);

  // Midnight Obsidian Wall Street Command Deck
  vec2 ctr = (uv - vec2(0.5, 0.52)) * vec2(aspect, 1.0);
  float rDist = length(ctr);
  vec3 col = mix(vec3(0.018, 0.042, 0.076), vec3(0.006, 0.013, 0.028), smoothstep(0.0, 1.05, rDist));

  // Subtle macro grid
  vec2 g = abs(fract(uv * vec2(36.0, 22.0)) - 0.5);
  col += vec3(0.016, 0.048, 0.082) * smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.35;

  // Policy shock ambient wash (Cyan Hike / Gold Cut / Crimson Alert)
  col += vec3(0.04, 0.24, 0.36) * uFlashes.x * 0.28;
  col += vec3(0.32, 0.22, 0.04) * uFlashes.y * 0.28;
  if (uAlertLevel > 0.01) {
    float edge = smoothstep(0.42, 1.0, rDist);
    float strobe = 0.55 + 0.45 * sin(uTime * 7.0);
    col += vec3(0.34, 0.04, 0.06) * edge * uAlertLevel * strobe * 0.55;
  }

  // ==================== PANE A: U.S. TREASURY YIELD CURVE ====================
  {
    vec2 c = 0.5 * (uYieldRect.xy + uYieldRect.zw);
    vec2 h = 0.5 * (uYieldRect.zw - uYieldRect.xy);
    float d = sdRoundRect(uv - c, h, 0.014);
    bool inverted = uSpread < -0.05;
    vec3 accent = inverted ? vec3(1.0, 0.24, 0.32) : vec3(0.14, 0.94, 0.64);

    col += accent * exp(-max(d, 0.0) * 65.0) * (inverted ? 0.36 : 0.22);

    if (d <= 0.002) {
      vec2 loc = (uv - uYieldRect.xy) / max(uYieldRect.zw - uYieldRect.xy, vec2(0.0001));
      vec3 bg = vec3(0.008, 0.018, 0.036);
      vec2 yg = abs(fract(loc * vec2(10.0, 5.0)) - 0.5);
      bg += vec3(0.02, 0.06, 0.11) * smoothstep(0.46, 0.5, max(yg.x, yg.y)) * 0.65;

      if (loc.x > 0.07 && loc.x < 0.93 && loc.y > 0.14 && loc.y < 0.84) {
        float tx = (loc.x - 0.07) / 0.86;
        float yVal = 0.16 + evalYield(tx) * 0.64;
        float distC = abs(loc.y - yVal);

        // Volumetric translucent curtain under the yield curve
        if (loc.y < yVal) {
          float depth = clamp((yVal - loc.y) / 0.55, 0.0, 1.0);
          bg += accent * (0.26 * (1.0 - depth) + 0.04);
        }
        // Luminous core spline + outer bloom
        bg += accent * (exp(-distC * 125.0) * 1.65 + exp(-distC * 24.0) * 0.45);

        // 6 glowing tenor maturity anchor dots
        for (int k = 0; k < 6; k++) {
          float kx = 0.07 + (float(k) / 5.0) * 0.86;
          float ky = 0.16 + uYields[k] * 0.64;
          float kd = length((loc - vec2(kx, ky)) * vec2(1.4, 1.0));
          bg += (accent + vec3(0.45)) * exp(-kd * 65.0) * 1.1;
        }
      }

      float border = smoothstep(-0.0045, -0.0005, d);
      bg = mix(bg, accent * 0.85, border * 0.78);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  // ==================== PANE B: DUAL-MANDATE PHILLIPS RADAR ====================
  {
    vec2 c = 0.5 * (uPhillipsRect.xy + uPhillipsRect.zw);
    vec2 h = 0.5 * (uPhillipsRect.zw - uPhillipsRect.xy);
    float d = sdRoundRect(uv - c, h, 0.014);
    vec3 accent = vec3(0.22, 0.82, 1.0);

    col += accent * exp(-max(d, 0.0) * 75.0) * 0.22;

    if (d <= 0.002) {
      vec2 loc = (uv - uPhillipsRect.xy) / max(uPhillipsRect.zw - uPhillipsRect.xy, vec2(0.0001));
      vec3 bg = vec3(0.008, 0.018, 0.036);
      vec2 pg = abs(fract(loc * vec2(10.0, 6.0)) - 0.5);
      bg += vec3(0.02, 0.06, 0.11) * smoothstep(0.46, 0.5, max(pg.x, pg.y)) * 0.6;

      // Subtle quadrant heat tints: Stagflation (top-right crimson) vs Soft Landing (bullseye emerald)
      float stagMask = smoothstep(0.45, 0.95, loc.x) * smoothstep(0.45, 0.95, loc.y);
      bg += vec3(0.24, 0.03, 0.05) * stagMask * 0.55;

      // Emerald Soft-Landing Bullseye centered at (CPI 2.0%, Unemp 4.0%)
      vec2 db = (loc - uBullseye) * vec2(1.35, 1.0);
      float rb = length(db);
      bg += vec3(0.06, 0.36, 0.24) * exp(-rb * 7.5) * 0.65;
      bg += vec3(0.16, 1.0, 0.64) * exp(-abs(rb - 0.11) * 140.0) * 1.1;
      bg += vec3(0.16, 1.0, 0.64) * exp(-abs(rb - 0.22) * 140.0) * 0.45;
      // Crosshair axes through bullseye
      float crossH = exp(-abs(loc.y - uBullseye.y) * 260.0);
      float crossV = exp(-abs(loc.x - uBullseye.x) * 260.0);
      bg += vec3(0.16, 0.85, 0.58) * (crossH + crossV) * 0.2;

      // Blazing live economy cursor beacon
      vec2 dp = (loc - uPhillipsCur) * vec2(1.35, 1.0);
      float rp = length(dp);
      bool inZone = rb < 0.14;
      vec3 curCol = inZone ? vec3(0.18, 1.0, 0.68) : vec3(1.0, 0.58, 0.20);
      float pulse = 0.85 + 0.25 * sin(uTime * 6.5);
      bg += curCol * exp(-rp * 18.0) * 0.85 * pulse;
      bg += (curCol + vec3(0.55)) * exp(-rp * 70.0) * 1.6;

      float border = smoothstep(-0.0045, -0.0005, d);
      bg = mix(bg, accent * 0.8, border * 0.72);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  // ==================== PANE C: LOWER FOMC MACRO OSCILLOSCOPE ====================
  {
    vec2 c = 0.5 * (uScopeRect.xy + uScopeRect.zw);
    vec2 h = 0.5 * (uScopeRect.zw - uScopeRect.xy);
    float d = sdRoundRect(uv - c, h, 0.014);
    if (d <= 0.002) {
      vec2 loc = (uv - uScopeRect.xy) / max(uScopeRect.zw - uScopeRect.xy, vec2(0.0001));
      vec3 bg = vec3(0.007, 0.016, 0.032);
      vec2 sg = abs(fract(loc * vec2(20.0, 5.0)) - 0.5);
      bg += vec3(0.02, 0.06, 0.11) * smoothstep(0.46, 0.5, max(sg.x, sg.y)) * 0.6;

      // Dashed 2.0% CPI Target Rail
      float railD = abs(loc.y - uCpiTargetY);
      float dash = step(0.42, fract(loc.x * 38.0));
      bg += vec3(0.16, 0.96, 0.64) * exp(-railD * 180.0) * dash * 0.95;

      float border = smoothstep(-0.004, -0.0005, d);
      bg = mix(bg, vec3(0.22, 0.52, 0.72), border * 0.72);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  col = col / (1.0 + col * 0.22);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: ADDITIVE RIBBONS =========================== */

const RIBBON_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aCol;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}
`;

const RIBBON_FS = `#version 300 es
precision mediump float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  fragColor = vCol;
}
`;

/* =========================== PASS 3: GPU AIRY-DISK LIQUIDITY PARTICLES =========================== */

const PARTICLE_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in vec4 aCol;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = aSize;
}
`;

const PARTICLE_FS = `#version 300 es
precision mediump float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.0);
  float halo = exp(-r2 * 1.9) * 0.45;
  fragColor = vec4(vCol.rgb * (core + halo), vCol.a * (core + halo));
}
`;

interface MacroParticle {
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

const MAX_PARTICLES = 1200;

export function cpiToNorm(cpi: number): number {
  return Math.max(0.05, Math.min(0.95, (cpi + 0.5) / 11.5));
}

export function unempToNorm(unemp: number): number {
  return Math.max(0.05, Math.min(0.95, (unemp - 2.0) / 9.0));
}

export class FedRateRenderer {
  private gl: WebGL2RenderingContext;
  private pass1Prog: WebGLProgram;
  private ribbonProg: WebGLProgram;
  private particleProg: WebGLProgram;

  private quadVao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;

  private ribbonVao: WebGLVertexArrayObject;
  private ribbonBuf: WebGLBuffer;
  private ribbonData = new Float32Array(512 * 6);

  private particleVao: WebGLVertexArrayObject;
  private particleBuf: WebGLBuffer;
  private particleData = new Float32Array(MAX_PARTICLES * 7);
  private particles: MacroParticle[] = [];

  private uRes: WebGLUniformLocation | null;
  private uTime: WebGLUniformLocation | null;
  private uYieldRect: WebGLUniformLocation | null;
  private uPhillipsRect: WebGLUniformLocation | null;
  private uScopeRect: WebGLUniformLocation | null;
  private uYields: WebGLUniformLocation | null;
  private uSpread: WebGLUniformLocation | null;
  private uPhillipsCur: WebGLUniformLocation | null;
  private uBullseye: WebGLUniformLocation | null;
  private uCpiTargetY: WebGLUniformLocation | null;
  private uFlashes: WebGLUniformLocation | null;
  private uAlertLevel: WebGLUniformLocation | null;

  private animTime = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;

    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    if (!p1 || !p2 || !p3) throw new Error('Failed to compile Fed Rate shaders');
    this.pass1Prog = p1;
    this.ribbonProg = p2;
    this.particleProg = p3;

    this.uRes = gl.getUniformLocation(p1, 'uRes');
    this.uTime = gl.getUniformLocation(p1, 'uTime');
    this.uYieldRect = gl.getUniformLocation(p1, 'uYieldRect');
    this.uPhillipsRect = gl.getUniformLocation(p1, 'uPhillipsRect');
    this.uScopeRect = gl.getUniformLocation(p1, 'uScopeRect');
    this.uYields = gl.getUniformLocation(p1, 'uYields');
    this.uSpread = gl.getUniformLocation(p1, 'uSpread');
    this.uPhillipsCur = gl.getUniformLocation(p1, 'uPhillipsCur');
    this.uBullseye = gl.getUniformLocation(p1, 'uBullseye');
    this.uCpiTargetY = gl.getUniformLocation(p1, 'uCpiTargetY');
    this.uFlashes = gl.getUniformLocation(p1, 'uFlashes');
    this.uAlertLevel = gl.getUniformLocation(p1, 'uAlertLevel');

    this.quadVao = gl.createVertexArray()!;
    this.quadBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.ribbonVao = gl.createVertexArray()!;
    this.ribbonBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);

    this.particleVao = gl.createVertexArray()!;
    this.particleBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 28, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 28, 12);

    gl.bindVertexArray(null);
  }

  public emitPolicyBurst(kind: 'hike' | 'cut' | 'qe' | 'qt', isPortrait: boolean): void {
    const layout = getFedLayout(isPortrait);
    const rc = layout.yieldRect;
    const cx = 0.5 * (rc.x0 + rc.x1);
    const cy = 0.5 * (rc.y0 + rc.y1);
    const count = 65;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 0.16 * (0.45 + Math.random() * 0.85);
      const isWarm = kind === 'cut' || kind === 'qe';
      this.particles.push({
        x: cx + (Math.random() - 0.5) * (rc.x1 - rc.x0) * 0.6,
        y: cy + (Math.random() - 0.5) * (rc.y1 - rc.y0) * 0.4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + (isWarm ? 0.06 : -0.05),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.55,
        size: 5 + Math.random() * 6,
        r: isWarm ? 1.0 : 0.22,
        g: isWarm ? 0.82 : 0.88,
        b: isWarm ? 0.22 : 1.0,
      });
    }
  }

  public render(
    state: FedState,
    dt: number,
    isPortrait: boolean,
    tier: ResolvedQualityTier,
    dpr: number,
  ): void {
    if (this.disposed) return;
    const gl = this.gl;
    const w = gl.canvas.width;
    const h = gl.canvas.height;
    gl.viewport(0, 0, w, h);
    this.animTime += Math.min(dt, 0.05);

    const layout = getFedLayout(isPortrait);
    const yieldsNorm = new Float32Array(
      state.yieldCurve.map((y) => Math.max(0.02, Math.min(0.98, y / 10.0))),
    );
    const phillipsCurX = cpiToNorm(state.cpi);
    const phillipsCurY = unempToNorm(state.unemp);
    const bullX = cpiToNorm(CPI_TARGET);
    const bullY = unempToNorm(UNEMP_TARGET);
    const cpiTargetY = 0.14 + (CPI_TARGET / 11.5) * 0.72;
    const alertLevel =
      state.alertCode === 'bank-run' || state.alertCode === 'spiral'
        ? 0.9
        : state.alertCode === 'inversion' || state.alertCode === 'recession'
          ? 0.55
          : 0.0;

    // Pass 1: 3-Pane FOMC Macro Command Deck
    gl.disable(gl.BLEND);
    gl.useProgram(this.pass1Prog);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uTime, this.animTime);
    gl.uniform4f(
      this.uYieldRect,
      layout.yieldRect.x0,
      layout.yieldRect.y0,
      layout.yieldRect.x1,
      layout.yieldRect.y1,
    );
    gl.uniform4f(
      this.uPhillipsRect,
      layout.phillipsRect.x0,
      layout.phillipsRect.y0,
      layout.phillipsRect.x1,
      layout.phillipsRect.y1,
    );
    gl.uniform4f(
      this.uScopeRect,
      layout.scopeRect.x0,
      layout.scopeRect.y0,
      layout.scopeRect.x1,
      layout.scopeRect.y1,
    );
    gl.uniform1fv(this.uYields, yieldsNorm);
    gl.uniform1f(this.uSpread, state.spread10y2y);
    gl.uniform2f(this.uPhillipsCur, phillipsCurX, phillipsCurY);
    gl.uniform2f(this.uBullseye, bullX, bullY);
    gl.uniform1f(this.uCpiTargetY, cpiTargetY);
    gl.uniform3f(this.uFlashes, state.hikeFlash, state.cutFlash, state.speechFlash);
    gl.uniform1f(this.uAlertLevel, alertLevel);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2: Additive Phillips Comet Trail + Lower Multi-Channel Macro Curves
    const hist = state.history;
    if (hist.length >= 2) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.ribbonProg);
      gl.bindVertexArray(this.ribbonVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonBuf);

      // 2A. Phillips Curve Comet Trail inside Pane B
      const pr = layout.phillipsRect;
      const tailStart = Math.max(0, hist.length - 48);
      let pPtr = 0;
      const countP = hist.length - tailStart;
      for (let i = tailStart; i < hist.length; i++) {
        const t = (i - tailStart) / Math.max(countP - 1, 1);
        const px = pr.x0 + cpiToNorm(hist[i].cpi) * (pr.x1 - pr.x0);
        const py = pr.y0 + unempToNorm(hist[i].unemp) * (pr.y1 - pr.y0);
        const halfT = 0.002 + t * 0.0032;
        const alpha = 0.12 + t * 0.85;
        this.ribbonData[pPtr++] = px;
        this.ribbonData[pPtr++] = py + halfT;
        this.ribbonData[pPtr++] = 1.0;
        this.ribbonData[pPtr++] = 0.65;
        this.ribbonData[pPtr++] = 0.22;
        this.ribbonData[pPtr++] = alpha;

        this.ribbonData[pPtr++] = px;
        this.ribbonData[pPtr++] = py - halfT;
        this.ribbonData[pPtr++] = 0.2;
        this.ribbonData[pPtr++] = 0.85;
        this.ribbonData[pPtr++] = 1.0;
        this.ribbonData[pPtr++] = alpha * 0.6;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, pPtr));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, countP * 2);

      // 2B. Lower 3-Channel Macro Oscilloscope (Fed Funds Cyan / CPI Crimson / Unemp Gold)
      const sr = layout.scopeRect;
      const sx0 = sr.x0 + 0.02;
      const sx1 = sr.x1 - 0.02;
      const sy0 = sr.y0 + (sr.y1 - sr.y0) * 0.14;
      const syH = (sr.y1 - sr.y0) * 0.72;
      const halfS = isPortrait ? 0.004 : 0.0048;

      const drawCurve = (
        getter: (pt: (typeof hist)[number]) => number,
        cr: number,
        cg: number,
        cb: number,
      ) => {
        let ptr = 0;
        for (let i = 0; i < hist.length; i++) {
          const x = sx0 + (sx1 - sx0) * (i / Math.max(hist.length - 1, 1));
          const val = Math.max(0, Math.min(1, getter(hist[i]) / 11.5));
          const y = sy0 + syH * val;
          this.ribbonData[ptr++] = x;
          this.ribbonData[ptr++] = y + halfS;
          this.ribbonData[ptr++] = cr;
          this.ribbonData[ptr++] = cg;
          this.ribbonData[ptr++] = cb;
          this.ribbonData[ptr++] = 0.94;

          this.ribbonData[ptr++] = x;
          this.ribbonData[ptr++] = y - halfS;
          this.ribbonData[ptr++] = cr * 0.35;
          this.ribbonData[ptr++] = cg * 0.35;
          this.ribbonData[ptr++] = cb * 0.35;
          this.ribbonData[ptr++] = 0.45;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, ptr));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, hist.length * 2);
      };

      drawCurve((pt) => pt.unemp, 1.0, 0.78, 0.22);
      drawCurve((pt) => pt.fedFunds, 0.18, 0.88, 1.0);
      drawCurve((pt) => pt.cpi, 1.0, 0.24, 0.34);
    }

    // Pass 3: Continuous Ambient QE / QT / Inversion Sparks
    const budget = tier === 'high' ? 950 : tier === 'medium' ? 480 : 180;
    const spawnProb = tier === 'low' ? 0.25 : 0.72;
    if (!state.paused && state.status === 'running' && this.particles.length < budget && Math.random() < spawnProb) {
      const yr = layout.yieldRect;
      if (state.balanceMode === 'qe') {
        this.particles.push({
          x: yr.x0 + 0.04 + Math.random() * (yr.x1 - yr.x0 - 0.08),
          y: yr.y0 + 0.04,
          vx: (Math.random() - 0.5) * 0.02,
          vy: 0.07 + Math.random() * 0.07,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.5,
          size: 4.5 + Math.random() * 4,
          r: 1.0,
          g: 0.82,
          b: 0.22,
        });
      } else if (state.spread10y2y < -0.05) {
        this.particles.push({
          x: yr.x0 + 0.05 + Math.random() * (yr.x1 - yr.x0 - 0.1),
          y: yr.y0 + 0.1 + Math.random() * (yr.y1 - yr.y0 - 0.2),
          vx: (Math.random() - 0.5) * 0.05,
          vy: (Math.random() - 0.5) * 0.05,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.4,
          size: 4.5 + Math.random() * 4,
          r: 1.0,
          g: 0.24,
          b: 0.32,
        });
      }
    }

    let pCount = 0;
    const safeDt = Math.min(dt, 0.05);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += safeDt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      const alpha = Math.sin((pt.life / pt.maxLife) * Math.PI) * 0.92;
      const base = pCount * 7;
      this.particleData[base + 0] = pt.x;
      this.particleData[base + 1] = pt.y;
      this.particleData[base + 2] = pt.size * dpr;
      this.particleData[base + 3] = pt.r;
      this.particleData[base + 4] = pt.g;
      this.particleData[base + 5] = pt.b;
      this.particleData[base + 6] = alpha;
      pCount++;
    }

    if (pCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.particleProg);
      gl.bindVertexArray(this.particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleData.subarray(0, pCount * 7));
      gl.drawArrays(gl.POINTS, 0, pCount);
    }

    gl.bindVertexArray(null);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    gl.deleteProgram(this.pass1Prog);
    gl.deleteProgram(this.ribbonProg);
    gl.deleteProgram(this.particleProg);
    gl.deleteBuffer(this.quadBuf);
    gl.deleteBuffer(this.ribbonBuf);
    gl.deleteBuffer(this.particleBuf);
    gl.deleteVertexArray(this.quadVao);
    gl.deleteVertexArray(this.ribbonVao);
    gl.deleteVertexArray(this.particleVao);
  }
}
