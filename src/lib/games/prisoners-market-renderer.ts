/**
 * Prisoner's Market — 4-Pass WebGL 2 AAA Game-Theory War Room & Nash Matrix Renderer.
 *
 * Pass 1: Midnight Obsidian Strategic War Room + 3 Volumetric Holographic Panes:
 *         (A) 6-Firm Hexagonal Oligopoly Arena with dynamic Market-Share radii, golden Moat rings,
 *             and live Cooperate (Emerald) / Defect (Crimson) halos
 *         (B) Live 2x2 Interactive Nash Equilibrium Payoff Matrix (CC / CD / DC / DD quadrant glow)
 *         (C) Lower Multi-Firm Cumulative Profit Oscilloscope (GLSL ES 3.00).
 * Pass 2: Additive Pairwise Strategic Beams across the 6-firm ring (Emerald C-C, Amber D-C,
 *         Crimson D-D) + 3-Channel Profit Ribbons (Your Corp Cyan, Tit-for-Tat Emerald, Shark Crimson).
 * Pass 3: Up to 1,100 GPU Airy-Disk Capital Dividend & Dumping Siphon Particles.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import type { MarketState } from './prisoners-market';

export interface ArenaRect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export interface MarketLayout {
  readonly arenaRect: ArenaRect;
  readonly matrixRect: ArenaRect;
  readonly scopeRect: ArenaRect;
}

export const LANDSCAPE_MARKET_LAYOUT: MarketLayout = {
  arenaRect: { x0: 0.032, x1: 0.545, y0: 0.43, y1: 0.905 },
  matrixRect: { x0: 0.568, x1: 0.968, y0: 0.43, y1: 0.905 },
  scopeRect: { x0: 0.032, x1: 0.968, y0: 0.042, y1: 0.392 },
};

export const PORTRAIT_MARKET_LAYOUT: MarketLayout = {
  arenaRect: { x0: 0.045, x1: 0.955, y0: 0.59, y1: 0.905 },
  matrixRect: { x0: 0.045, x1: 0.955, y0: 0.34, y1: 0.565 },
  scopeRect: { x0: 0.045, x1: 0.955, y0: 0.04, y1: 0.31 },
};

export function getMarketLayout(isPortrait: boolean): MarketLayout {
  return isPortrait ? PORTRAIT_MARKET_LAYOUT : LANDSCAPE_MARKET_LAYOUT;
}

/** 6 firm coordinates in bottom-up UV inside arenaRect (index 0 = YOU at top 12 o'clock). */
export function getFirmNodeUv(
  firmIndex: number,
  isPortrait: boolean,
): { u: number; v: number } {
  const rc = getMarketLayout(isPortrait).arenaRect;
  const cx = 0.5 * (rc.x0 + rc.x1);
  const cy = 0.5 * (rc.y0 + rc.y1) - 0.015;
  const rx = (rc.x1 - rc.x0) * 0.33;
  const ry = (rc.y1 - rc.y0) * 0.35;
  const ang = Math.PI * 0.5 - (firmIndex * Math.PI * 2) / 6;
  return {
    u: cx + Math.cos(ang) * rx,
    v: cy + Math.sin(ang) * ry,
  };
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

/* =========================== PASS 1: 6-FIRM ARENA & 2x2 NASH MATRIX =========================== */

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
uniform vec4 uArenaRect;
uniform vec4 uMatrixRect;
uniform vec4 uScopeRect;
uniform vec4 uFirmPos[6];   // (u, v, radius, isDefect 0/1)
uniform vec4 uFirmFx[6];    // (coopFlash, betrayFlash, moatLevel 0..3, isFocus 0/1)
uniform int uActiveCell;    // 0=CC, 1=CD, 2=DC, 3=DD
uniform float uCoopRate;    // 0..1
uniform float uAlertLevel;  // 0..1

float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);

  // Midnight Obsidian Game-Theory War Room
  vec2 ctr = (uv - vec2(0.5, 0.55)) * vec2(aspect, 1.0);
  float rDist = length(ctr);
  vec3 col = mix(vec3(0.018, 0.040, 0.075), vec3(0.006, 0.012, 0.028), smoothstep(0.0, 1.05, rDist));

  vec2 g = abs(fract(uv * vec2(34.0, 22.0)) - 0.5);
  col += vec3(0.016, 0.046, 0.082) * smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.34;

  if (uAlertLevel > 0.01) {
    float edge = smoothstep(0.42, 1.0, rDist);
    float strobe = 0.55 + 0.45 * sin(uTime * 7.5);
    col += vec3(0.34, 0.03, 0.06) * edge * uAlertLevel * strobe * 0.55;
  }

  // ==================== PANE A: 6-FIRM OLIGOPOLY ARENA ====================
  {
    vec2 c = 0.5 * (uArenaRect.xy + uArenaRect.zw);
    vec2 h = 0.5 * (uArenaRect.zw - uArenaRect.xy);
    float d = sdRoundRect(uv - c, h, 0.014);
    vec3 arenaAccent = mix(vec3(1.0, 0.24, 0.32), vec3(0.14, 0.94, 0.64), uCoopRate);

    if (d <= 0.002) {
      vec2 loc = (uv - uArenaRect.xy) / max(uArenaRect.zw - uArenaRect.xy, vec2(0.0001));
      vec3 bg = vec3(0.007, 0.016, 0.034);
      vec2 ac = (loc - vec2(0.5, 0.47)) * vec2(1.4, 1.0);
      float ar = length(ac);
      // Concentric strategic radar rings
      bg += arenaAccent * exp(-abs(ar - 0.36) * 140.0) * 0.25;
      bg += arenaAccent * exp(-abs(ar - 0.18) * 140.0) * 0.18;
      // Central Industry Margin Core
      bg += arenaAccent * exp(-ar * 12.0) * 0.28;

      // Render 6 Volumetric Corporate Nodes inside Arena
      for (int i = 0; i < 6; i++) {
        vec4 fp = uFirmPos[i];
        vec4 fx = uFirmFx[i];
        vec2 dp = (uv - fp.xy) * vec2(aspect, 1.0);
        float dist = length(dp);
        float rad = fp.z;
        bool isDef = fp.w > 0.5;
        bool isFocus = fx.w > 0.5;

        vec3 nCol = (i == 0)
          ? (isDef ? vec3(1.0, 0.38, 0.22) : vec3(0.18, 0.88, 1.0))
          : (isDef ? vec3(1.0, 0.20, 0.30) : vec3(0.14, 0.96, 0.64));

        // Node volumetric aura + flash boost
        float aura = 0.28 + fx.x * 0.45 + fx.y * 0.55;
        bg += nCol * exp(-dist / (rad * 2.8)) * aura;

        // Core disc + specular
        float core = smoothstep(rad * 1.05, rad * 0.65, dist);
        bg = mix(bg, nCol * 1.2 + vec3(0.32) * exp(-dist / max(rad * 0.42, 0.001)), core * 0.92);

        // Golden Brand R&D Moat Shield Ring (for moatLevel >= 1)
        if (fx.z >= 0.5) {
          float moatD = abs(dist - rad * 1.55);
          bg += vec3(1.0, 0.82, 0.22) * exp(-moatD * 300.0) * (0.7 + fx.z * 0.25);
        }

        // Focused Rival Reticle Ring
        if (isFocus) {
          float fD = abs(dist - rad * 1.95);
          float ang = atan(dp.y, dp.x) + uTime * 1.8;
          float dash = smoothstep(0.0, 0.25, sin(ang * 4.0));
          bg += vec3(0.55, 0.95, 1.0) * exp(-fD * 340.0) * (0.4 + 0.85 * dash);
        }
      }

      float border = smoothstep(-0.0045, -0.0005, d);
      bg = mix(bg, arenaAccent * 0.85, border * 0.72);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  // ==================== PANE B: 2x2 NASH PAYOFF MATRIX HOLOGRAM ====================
  {
    vec2 c = 0.5 * (uMatrixRect.xy + uMatrixRect.zw);
    vec2 h = 0.5 * (uMatrixRect.zw - uMatrixRect.xy);
    float d = sdRoundRect(uv - c, h, 0.014);

    if (d <= 0.002) {
      vec2 loc = (uv - uMatrixRect.xy) / max(uMatrixRect.zw - uMatrixRect.xy, vec2(0.0001));
      vec3 bg = vec3(0.008, 0.018, 0.036);

      // 2x2 grid inside [0.16..0.94] x [0.10..0.78]
      if (loc.x > 0.16 && loc.x < 0.94 && loc.y > 0.10 && loc.y < 0.78) {
        vec2 ml = vec2((loc.x - 0.16) / 0.78, (loc.y - 0.10) / 0.68);
        // Top row = Your C (ml.y > 0.5), Bottom row = Your D (ml.y <= 0.5)
        // Left col = Rival C (ml.x < 0.5), Right col = Rival D (ml.x >= 0.5)
        int cellIdx = (ml.y > 0.5 ? 0 : 2) + (ml.x < 0.5 ? 0 : 1);
        vec3 cellCol = cellIdx == 0
          ? vec3(0.14, 0.96, 0.64)   // CC Emerald Mutual Coop
          : (cellIdx == 1
            ? vec3(0.95, 0.48, 0.20) // CD Orange Sucker
            : (cellIdx == 2
              ? vec3(0.22, 0.86, 1.0) // DC Cyan Temptation
              : vec3(1.0, 0.20, 0.30))); // DD Crimson Price War Nash

        bool isActive = (cellIdx == uActiveCell);
        vec2 sub = fract(ml * 2.0);
        float pad = smoothstep(0.04, 0.08, sub.x) * smoothstep(0.04, 0.08, 1.0 - sub.x) *
                    smoothstep(0.05, 0.10, sub.y) * smoothstep(0.05, 0.10, 1.0 - sub.y);

        float glow = isActive ? (0.34 + 0.12 * sin(uTime * 6.5)) : 0.09;
        bg += cellCol * glow * pad;
        // Bright active cell frame
        if (isActive) {
          float edgeX = min(sub.x, 1.0 - sub.x);
          float edgeY = min(sub.y, 1.0 - sub.y);
          float frame = exp(-min(edgeX, edgeY) * 48.0);
          bg += cellCol * frame * 1.1;
        }
      }

      float border = smoothstep(-0.0045, -0.0005, d);
      bg = mix(bg, vec3(0.24, 0.64, 0.88), border * 0.72);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  // ==================== PANE C: LOWER PROFIT & COOP OSCILLOSCOPE ====================
  {
    vec2 c = 0.5 * (uScopeRect.xy + uScopeRect.zw);
    vec2 h = 0.5 * (uScopeRect.zw - uScopeRect.xy);
    float d = sdRoundRect(uv - c, h, 0.014);
    if (d <= 0.002) {
      vec2 loc = (uv - uScopeRect.xy) / max(uScopeRect.zw - uScopeRect.xy, vec2(0.0001));
      vec3 bg = vec3(0.007, 0.016, 0.032);
      vec2 sg = abs(fract(loc * vec2(20.0, 5.0)) - 0.5);
      bg += vec3(0.02, 0.06, 0.11) * smoothstep(0.46, 0.5, max(sg.x, sg.y)) * 0.6;
      float border = smoothstep(-0.004, -0.0005, d);
      bg = mix(bg, vec3(0.20, 0.52, 0.74), border * 0.72);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  col = col / (1.0 + col * 0.22);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: ADDITIVE BEAMS & PROFIT RIBBONS =========================== */

const LINE_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aCol;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}
`;

const LINE_FS = `#version 300 es
precision mediump float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  fragColor = vCol;
}
`;

/* =========================== PASS 3: GPU CAPITAL & SIPHON PARTICLES =========================== */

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

interface ArenaParticle {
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

const MAX_PARTICLES = 1100;

export class PrisonersMarketRenderer {
  private gl: WebGL2RenderingContext;
  private pass1Prog: WebGLProgram;
  private lineProg: WebGLProgram;
  private particleProg: WebGLProgram;

  private quadVao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;

  private lineVao: WebGLVertexArrayObject;
  private lineBuf: WebGLBuffer;
  private lineData = new Float32Array(512 * 6);

  private particleVao: WebGLVertexArrayObject;
  private particleBuf: WebGLBuffer;
  private particleData = new Float32Array(MAX_PARTICLES * 7);
  private particles: ArenaParticle[] = [];

  private uRes: WebGLUniformLocation | null;
  private uTime: WebGLUniformLocation | null;
  private uArenaRect: WebGLUniformLocation | null;
  private uMatrixRect: WebGLUniformLocation | null;
  private uScopeRect: WebGLUniformLocation | null;
  private uFirmPos: WebGLUniformLocation | null;
  private uFirmFx: WebGLUniformLocation | null;
  private uActiveCell: WebGLUniformLocation | null;
  private uCoopRate: WebGLUniformLocation | null;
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
    const p2 = linkProgram(gl, LINE_VS, LINE_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    if (!p1 || !p2 || !p3) throw new Error('Failed to compile Prisoners Market shaders');
    this.pass1Prog = p1;
    this.lineProg = p2;
    this.particleProg = p3;

    this.uRes = gl.getUniformLocation(p1, 'uRes');
    this.uTime = gl.getUniformLocation(p1, 'uTime');
    this.uArenaRect = gl.getUniformLocation(p1, 'uArenaRect');
    this.uMatrixRect = gl.getUniformLocation(p1, 'uMatrixRect');
    this.uScopeRect = gl.getUniformLocation(p1, 'uScopeRect');
    this.uFirmPos = gl.getUniformLocation(p1, 'uFirmPos');
    this.uFirmFx = gl.getUniformLocation(p1, 'uFirmFx');
    this.uActiveCell = gl.getUniformLocation(p1, 'uActiveCell');
    this.uCoopRate = gl.getUniformLocation(p1, 'uCoopRate');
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

    this.lineVao = gl.createVertexArray()!;
    this.lineBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.lineData.byteLength, gl.DYNAMIC_DRAW);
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

  public emitRoundSparks(state: MarketState, isPortrait: boolean): void {
    for (const pair of state.latestPairs) {
      if (pair.a !== 0 && pair.b !== 0) continue;
      const pA = getFirmNodeUv(pair.a, isPortrait);
      const pB = getFirmNodeUv(pair.b, isPortrait);
      const mutualC = pair.moveA === 'C' && pair.moveB === 'C';
      const mutualD = pair.moveA === 'D' && pair.moveB === 'D';
      const count = 12;
      for (let k = 0; k < count; k++) {
        if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
        const reverse = pair.moveA === 'C' && pair.moveB === 'D';
        const src = reverse ? pB : pA;
        const dst = reverse ? pA : pB;
        const travel = 0.45 + Math.random() * 0.45;
        this.particles.push({
          x: src.u + (Math.random() - 0.5) * 0.015,
          y: src.v + (Math.random() - 0.5) * 0.015,
          vx: (dst.u - src.u) / travel,
          vy: (dst.v - src.v) / travel,
          life: 0,
          maxLife: travel,
          size: 5 + Math.random() * 4,
          r: mutualC ? 0.14 : mutualD ? 1.0 : 1.0,
          g: mutualC ? 0.98 : mutualD ? 0.22 : 0.72,
          b: mutualC ? 0.65 : mutualD ? 0.3 : 0.18,
        });
      }
    }
  }

  public emitMoatBurst(isPortrait: boolean): void {
    const pos = getFirmNodeUv(0, isPortrait);
    for (let i = 0; i < 60; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = (Math.PI * 2 * i) / 60;
      const spd = 0.14 * (0.5 + Math.random() * 0.7);
      this.particles.push({
        x: pos.u,
        y: pos.v,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.4,
        size: 5.5 + Math.random() * 4.5,
        r: 1.0,
        g: 0.84,
        b: 0.22,
      });
    }
  }

  public render(
    state: MarketState,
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

    const layout = getMarketLayout(isPortrait);
    const firmPos = new Float32Array(24);
    const firmFx = new Float32Array(24);

    for (let i = 0; i < 6; i++) {
      const f = state.firms[i];
      const uv = getFirmNodeUv(i, isPortrait);
      const baseR = isPortrait ? 0.024 : 0.026;
      const scale = Math.max(0.75, Math.min(1.42, Math.sqrt(f.marketSharePct / 16.7)));
      firmPos[i * 4 + 0] = uv.u;
      firmPos[i * 4 + 1] = uv.v;
      firmPos[i * 4 + 2] = baseR * scale;
      firmPos[i * 4 + 3] = f.lastMove === 'D' ? 1 : 0;

      firmFx[i * 4 + 0] = f.coopFlash;
      firmFx[i * 4 + 1] = f.betrayFlash;
      firmFx[i * 4 + 2] = f.moatLevel;
      firmFx[i * 4 + 3] = i === state.focusRival ? 1 : 0;
    }

    const activeCellIdx =
      state.activeCell === 'CC'
        ? 0
        : state.activeCell === 'CD'
          ? 1
          : state.activeCell === 'DC'
            ? 2
            : 3;
    const alertLevel =
      state.alertCode === 'price-war' || state.alertCode === 'grim-wrath' ? 0.85 : 0.0;

    // Pass 1: 6-Firm Arena + 2x2 Nash Payoff Matrix + Lower Oscilloscope Backdrop
    gl.disable(gl.BLEND);
    gl.useProgram(this.pass1Prog);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uTime, this.animTime);
    gl.uniform4f(
      this.uArenaRect,
      layout.arenaRect.x0,
      layout.arenaRect.y0,
      layout.arenaRect.x1,
      layout.arenaRect.y1,
    );
    gl.uniform4f(
      this.uMatrixRect,
      layout.matrixRect.x0,
      layout.matrixRect.y0,
      layout.matrixRect.x1,
      layout.matrixRect.y1,
    );
    gl.uniform4f(
      this.uScopeRect,
      layout.scopeRect.x0,
      layout.scopeRect.y0,
      layout.scopeRect.x1,
      layout.scopeRect.y1,
    );
    gl.uniform4fv(this.uFirmPos, firmPos);
    gl.uniform4fv(this.uFirmFx, firmFx);
    gl.uniform1i(this.uActiveCell, activeCellIdx);
    gl.uniform1f(this.uCoopRate, state.coopRatePct / 100);
    gl.uniform1f(this.uAlertLevel, alertLevel);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2A: Additive Pairwise Strategic Interaction Beams across the 6-firm hexagon
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.lineProg);
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);

    let lPtr = 0;
    for (const pair of state.latestPairs) {
      const pA = getFirmNodeUv(pair.a, isPortrait);
      const pB = getFirmNodeUv(pair.b, isPortrait);
      const involvesPlayer = pair.a === 0 || pair.b === 0;
      const mutualC = pair.moveA === 'C' && pair.moveB === 'C';
      const mutualD = pair.moveA === 'D' && pair.moveB === 'D';

      const r = mutualC ? 0.14 : mutualD ? 1.0 : 1.0;
      const g = mutualC ? 0.96 : mutualD ? 0.22 : 0.72;
      const b = mutualC ? 0.64 : mutualD ? 0.30 : 0.18;
      const alpha = involvesPlayer ? 0.85 : 0.26;

      this.lineData[lPtr++] = pA.u;
      this.lineData[lPtr++] = pA.v;
      this.lineData[lPtr++] = r;
      this.lineData[lPtr++] = g;
      this.lineData[lPtr++] = b;
      this.lineData[lPtr++] = alpha;

      this.lineData[lPtr++] = pB.u;
      this.lineData[lPtr++] = pB.v;
      this.lineData[lPtr++] = r;
      this.lineData[lPtr++] = g;
      this.lineData[lPtr++] = b;
      this.lineData[lPtr++] = alpha;
    }
    if (lPtr > 0) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, lPtr));
      gl.drawArrays(gl.LINES, 0, lPtr / 6);
    }

    // Pass 2B: Lower 3-Firm Cumulative Capital Oscilloscope Ribbons
    const hist = state.history;
    if (hist.length >= 2) {
      const sr = layout.scopeRect;
      const sx0 = sr.x0 + 0.02;
      const sx1 = sr.x1 - 0.02;
      const sy0 = sr.y0 + (sr.y1 - sr.y0) * 0.12;
      const syH = (sr.y1 - sr.y0) * 0.74;
      let maxCap = 450;
      for (const pt of hist) {
        maxCap = Math.max(maxCap, pt.playerCap, pt.tftCap, pt.sharkCap);
      }
      const halfT = isPortrait ? 0.004 : 0.0048;

      const drawCap = (
        getter: (pt: (typeof hist)[number]) => number,
        cr: number,
        cg: number,
        cb: number,
      ) => {
        let ptr = 0;
        for (let i = 0; i < hist.length; i++) {
          const x = sx0 + (sx1 - sx0) * (i / Math.max(hist.length - 1, 1));
          const val = Math.max(0, Math.min(1, getter(hist[i]) / (maxCap * 1.08)));
          const y = sy0 + syH * val;
          this.lineData[ptr++] = x;
          this.lineData[ptr++] = y + halfT;
          this.lineData[ptr++] = cr;
          this.lineData[ptr++] = cg;
          this.lineData[ptr++] = cb;
          this.lineData[ptr++] = 0.94;

          this.lineData[ptr++] = x;
          this.lineData[ptr++] = y - halfT;
          this.lineData[ptr++] = cr * 0.35;
          this.lineData[ptr++] = cg * 0.35;
          this.lineData[ptr++] = cb * 0.35;
          this.lineData[ptr++] = 0.45;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, ptr));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, hist.length * 2);
      };

      drawCap((pt) => pt.sharkCap, 1.0, 0.24, 0.32);
      drawCap((pt) => pt.tftCap, 0.14, 0.96, 0.64);
      drawCap((pt) => pt.playerCap, 0.20, 0.88, 1.0);
    }

    // Pass 3: GPU Capital Dividend & Dumping Siphon Particles
    const budget = tier === 'high' ? 900 : tier === 'medium' ? 450 : 180;
    if (!state.paused && state.status === 'running' && this.particles.length < budget && Math.random() < 0.45) {
      const pair = state.latestPairs[Math.floor(Math.random() * Math.max(1, state.latestPairs.length))];
      if (pair) {
        const pA = getFirmNodeUv(pair.a, isPortrait);
        const pB = getFirmNodeUv(pair.b, isPortrait);
        const mutualC = pair.moveA === 'C' && pair.moveB === 'C';
        const mutualD = pair.moveA === 'D' && pair.moveB === 'D';
        const travel = 0.75 + Math.random() * 0.5;
        this.particles.push({
          x: pA.u,
          y: pA.v,
          vx: (pB.u - pA.u) / travel,
          vy: (pB.v - pA.v) / travel,
          life: 0,
          maxLife: travel,
          size: 4.5 + Math.random() * 3,
          r: mutualC ? 0.14 : mutualD ? 1.0 : 1.0,
          g: mutualC ? 0.96 : mutualD ? 0.22 : 0.72,
          b: mutualC ? 0.64 : mutualD ? 0.30 : 0.18,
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
      const alpha = Math.sin((pt.life / pt.maxLife) * Math.PI) * 0.94;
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
    gl.deleteProgram(this.lineProg);
    gl.deleteProgram(this.particleProg);
    gl.deleteBuffer(this.quadBuf);
    gl.deleteBuffer(this.lineBuf);
    gl.deleteBuffer(this.particleBuf);
    gl.deleteVertexArray(this.quadVao);
    gl.deleteVertexArray(this.lineVao);
    gl.deleteVertexArray(this.particleVao);
  }
}
