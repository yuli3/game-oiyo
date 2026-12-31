/**
 * Bullwhip Port — 4-Pass WebGL 2 AAA Maritime Logistics & Bullwhip Wave Renderer.
 *
 * Pass 1: Midnight Naval Command Deck + 4 Volumetric Supply-Chain Tier Modules
 *         (Factory -> Mega Container Port -> Regional Distributor -> Retail Store) with live
 *         volumetric container fill gauges, Suez blockage crimson warning rings, overhead POS
 *         optical data-sync bus, and lower Bullwhip Wave Oscilloscope (GLSL ES 3.00).
 * Pass 2: Additive Glowing Maritime Shipping Lanes + Parabolic Emergency Air Freight Arc +
 *         3-Channel Bullwhip Wave Ribbons (Retail Cyan, Distributor Gold, Factory Crimson Whip).
 * Pass 3: Up to 1,200 GPU Airy-Disk Container Cargo Packets, Anchored Waiting-Ship Beacons,
 *         Supersonic Air-Freight Contrail Sparks, and POS Sync Pulses.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import type { PortState } from './bullwhip-port';

export interface PortRect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export interface PortLayout {
  readonly tierRects: readonly [PortRect, PortRect, PortRect, PortRect];
  readonly scopeRect: PortRect;
}

export const LANDSCAPE_PORT_LAYOUT: PortLayout = {
  tierRects: [
    { x0: 0.032, x1: 0.232, y0: 0.48, y1: 0.875 },
    { x0: 0.278, x1: 0.478, y0: 0.48, y1: 0.875 },
    { x0: 0.522, x1: 0.722, y0: 0.48, y1: 0.875 },
    { x0: 0.768, x1: 0.968, y0: 0.48, y1: 0.875 },
  ],
  scopeRect: { x0: 0.032, x1: 0.968, y0: 0.042, y1: 0.405 },
};

export const PORTRAIT_PORT_LAYOUT: PortLayout = {
  tierRects: [
    { x0: 0.045, x1: 0.475, y0: 0.675, y1: 0.895 },
    { x0: 0.525, x1: 0.955, y0: 0.675, y1: 0.895 },
    { x0: 0.045, x1: 0.475, y0: 0.415, y1: 0.635 },
    { x0: 0.525, x1: 0.955, y0: 0.415, y1: 0.635 },
  ],
  scopeRect: { x0: 0.045, x1: 0.955, y0: 0.04, y1: 0.365 },
};

export function getPortLayout(isPortrait: boolean): PortLayout {
  return isPortrait ? PORTRAIT_PORT_LAYOUT : LANDSCAPE_PORT_LAYOUT;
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

/* =========================== PASS 1: 4-TIER MARITIME LOGISTICS DECK =========================== */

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
uniform vec4 uTierRects[4];   // (x0, y0, x1, y1)
uniform vec4 uTierStats[4];   // (invFill 0..1.5, backlogNorm 0..1, orderNorm 0..1, danger 0..1)
uniform vec4 uScopeRect;      // (x0, y0, x1, y1)
uniform float uCanalBlocked;  // 0/1
uniform float uPosShared;     // 0/1
uniform float uAirTimer;      // >0 when emergency air freight arc active
uniform float uAlertLevel;    // 0..1

float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);

  // Midnight Naval Logistics Command Deck
  vec2 ctr = (uv - vec2(0.5, 0.55)) * vec2(aspect, 1.0);
  float rDist = length(ctr);
  vec3 col = mix(vec3(0.016, 0.044, 0.080), vec3(0.006, 0.013, 0.028), smoothstep(0.0, 1.05, rDist));

  // Subtle nautical coordinate grid
  vec2 g = abs(fract(uv * vec2(32.0, 20.0)) - 0.5);
  col += vec3(0.018, 0.056, 0.095) * smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.36;

  // Crimson congestion vignette when Suez Canal blocked or gridlock high
  if (uAlertLevel > 0.01) {
    float edge = smoothstep(0.44, 1.0, rDist);
    float strobe = 0.55 + 0.45 * sin(uTime * 7.5);
    col += vec3(0.36, 0.04, 0.06) * edge * uAlertLevel * strobe * 0.55;
  }

  // Overhead POS Real-Time Telemetry Bus (shines bright cyan when POS data shared!)
  if (uPosShared > 0.5) {
    float busY = 0.905;
    float dBus = abs(uv.y - busY);
    float pulse = 0.65 + 0.35 * sin(uv.x * 26.0 - uTime * 9.0);
    if (uv.x > 0.10 && uv.x < 0.90) {
      col += vec3(0.14, 0.96, 0.88) * (exp(-dBus * 240.0) * 1.2 + exp(-dBus * 45.0) * 0.35) * pulse;
    }
  }

  // 4 Volumetric Supply-Chain Tier Modules
  for (int i = 0; i < 4; i++) {
    vec4 rc = uTierRects[i];
    vec4 st = uTierStats[i];
    vec2 c = 0.5 * (rc.xy + rc.zw);
    vec2 h = 0.5 * (rc.zw - rc.xy);
    float d = sdRoundRect(uv - c, h, 0.014);

    float invFill = clamp(st.x, 0.0, 1.0);
    float backlog = st.y;
    float danger = st.w;
    bool isPortBlocked = (i == 1 && uCanalBlocked > 0.5);

    vec3 accent = vec3(0.16, 0.84, 1.0);
    if (isPortBlocked || danger > 0.65) {
      accent = vec3(1.0, 0.22, 0.30);
    } else if (backlog > 0.22 || danger > 0.35) {
      accent = vec3(1.0, 0.68, 0.18);
    } else if (uPosShared > 0.5) {
      accent = vec3(0.14, 0.96, 0.68);
    }

    float halo = exp(-max(d, 0.0) * 65.0);
    float pulse = isPortBlocked ? (0.65 + 0.45 * sin(uTime * 9.5)) : 0.72;
    col += accent * halo * 0.35 * pulse;

    if (d <= 0.002) {
      vec2 loc = (uv - rc.xy) / max(rc.zw - rc.xy, vec2(0.0001));
      vec3 bg = mix(vec3(0.010, 0.024, 0.048), vec3(0.006, 0.013, 0.028), loc.y);

      // Volumetric Container Stack Fill Tank (bottom 62% of tier box)
      float fillTop = 0.08 + invFill * 0.54;
      if (loc.x > 0.08 && loc.x < 0.92 && loc.y > 0.08 && loc.y < 0.62) {
        // Container cell slots
        vec2 cell = fract(vec2((loc.x - 0.08) / 0.84 * 6.0, (loc.y - 0.08) / 0.54 * 6.0));
        float cellBorder = smoothstep(0.08, 0.14, cell.x) * smoothstep(0.08, 0.14, 1.0 - cell.x) *
                           smoothstep(0.10, 0.18, cell.y) * smoothstep(0.10, 0.18, 1.0 - cell.y);
        if (loc.y < fillTop) {
          float wave = sin(loc.x * 16.0 + uTime * 3.0 + float(i)) * 0.01;
          float surfaceGlow = exp(-abs(loc.y - (fillTop + wave)) * 65.0);
          bg += accent * (0.28 * cellBorder + surfaceGlow * 0.95);
        } else {
          bg += vec3(0.03, 0.07, 0.12) * cellBorder * 0.45;
        }
      }

      // Canal blockage warning diagonal stripes inside Mega Port header
      if (isPortBlocked && loc.y > 0.72) {
        float stripe = step(0.5, fract((loc.x * 10.0 + loc.y * 4.0) - uTime * 1.4));
        bg += vec3(0.35, 0.05, 0.08) * stripe * 0.45;
      }

      // Crisp bezel border
      float border = smoothstep(-0.0045, -0.0005, d);
      bg = mix(bg, accent * 0.92, border * 0.82);
      col = mix(col, bg, smoothstep(0.002, -0.001, d));
    }
  }

  // Lower Bullwhip Wave Oscilloscope Backdrop
  vec2 sCenter = 0.5 * (uScopeRect.xy + uScopeRect.zw);
  vec2 sHalf = 0.5 * (uScopeRect.zw - uScopeRect.xy);
  float dScope = sdRoundRect(uv - sCenter, sHalf, 0.014);
  if (dScope <= 0.002) {
    vec2 loc = (uv - uScopeRect.xy) / max(uScopeRect.zw - uScopeRect.xy, vec2(0.0001));
    vec3 bg = vec3(0.007, 0.016, 0.034);
    vec2 sg = abs(fract(loc * vec2(20.0, 5.0)) - 0.5);
    bg += vec3(0.02, 0.06, 0.11) * smoothstep(0.46, 0.5, max(sg.x, sg.y)) * 0.6;

    // Steady baseline 100 TEU demand reference rail
    float baseY = 0.14 + (100.0 / 420.0) * 0.72;
    float dash = step(0.42, fract(loc.x * 36.0));
    bg += vec3(0.24, 0.68, 0.88) * exp(-abs(loc.y - baseY) * 180.0) * dash * 0.65;

    float border = smoothstep(-0.004, -0.0005, dScope);
    bg = mix(bg, vec3(0.20, 0.52, 0.74), border * 0.72);
    col = mix(col, bg, smoothstep(0.002, -0.001, dScope));
  }

  col = col / (1.0 + col * 0.22);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: ADDITIVE LANES, AIR ARC & BULLWHIP WAVES =========================== */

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

/* =========================== PASS 3: GPU CONTAINER & AIR FREIGHT PARTICLES =========================== */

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

interface CargoParticle {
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

export class BullwhipPortRenderer {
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
  private particles: CargoParticle[] = [];

  private uRes: WebGLUniformLocation | null;
  private uTime: WebGLUniformLocation | null;
  private uTierRects: WebGLUniformLocation | null;
  private uTierStats: WebGLUniformLocation | null;
  private uScopeRect: WebGLUniformLocation | null;
  private uCanalBlocked: WebGLUniformLocation | null;
  private uPosShared: WebGLUniformLocation | null;
  private uAirTimer: WebGLUniformLocation | null;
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
    if (!p1 || !p2 || !p3) throw new Error('Failed to compile Bullwhip Port shaders');
    this.pass1Prog = p1;
    this.ribbonProg = p2;
    this.particleProg = p3;

    this.uRes = gl.getUniformLocation(p1, 'uRes');
    this.uTime = gl.getUniformLocation(p1, 'uTime');
    this.uTierRects = gl.getUniformLocation(p1, 'uTierRects');
    this.uTierStats = gl.getUniformLocation(p1, 'uTierStats');
    this.uScopeRect = gl.getUniformLocation(p1, 'uScopeRect');
    this.uCanalBlocked = gl.getUniformLocation(p1, 'uCanalBlocked');
    this.uPosShared = gl.getUniformLocation(p1, 'uPosShared');
    this.uAirTimer = gl.getUniformLocation(p1, 'uAirTimer');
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

  public emitBurst(kind: 'air' | 'pos' | 'order', isPortrait: boolean): void {
    const layout = getPortLayout(isPortrait);
    const fac = layout.tierRects[0];
    const ret = layout.tierRects[3];
    const count = kind === 'air' ? 85 : 55;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      if (kind === 'air') {
        const t = i / count;
        const x0 = 0.5 * (fac.x0 + fac.x1);
        const x1 = 0.5 * (ret.x0 + ret.x1);
        const y0 = fac.y1 - 0.03;
        const y1 = ret.y1 - 0.03;
        const x = x0 + (x1 - x0) * t;
        const arcY = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 0.08;
        this.particles.push({
          x,
          y: arcY,
          vx: (Math.random() - 0.3) * 0.05,
          vy: (Math.random() - 0.5) * 0.04,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.6,
          size: 5.5 + Math.random() * 5,
          r: 1.0,
          g: 0.84,
          b: 0.22,
        });
      } else {
        const rc = layout.tierRects[i % 4];
        this.particles.push({
          x: 0.5 * (rc.x0 + rc.x1) + (Math.random() - 0.5) * 0.08,
          y: 0.5 * (rc.y0 + rc.y1) + (Math.random() - 0.5) * 0.08,
          vx: (Math.random() - 0.5) * 0.12,
          vy: (Math.random() - 0.5) * 0.12,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.45,
          size: 5 + Math.random() * 4.5,
          r: kind === 'pos' ? 0.14 : 0.3,
          g: kind === 'pos' ? 0.98 : 0.85,
          b: kind === 'pos' ? 0.84 : 1.0,
        });
      }
    }
  }

  public render(
    state: PortState,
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

    const layout = getPortLayout(isPortrait);
    const rectArr = new Float32Array(16);
    const statArr = new Float32Array(16);

    for (let i = 0; i < 4; i++) {
      const rc = layout.tierRects[i];
      rectArr[i * 4 + 0] = rc.x0;
      rectArr[i * 4 + 1] = rc.y0;
      rectArr[i * 4 + 2] = rc.x1;
      rectArr[i * 4 + 3] = rc.y1;

      const tr = state.tiers[i];
      const invFill = Math.min(1.0, tr.inventory / (tr.targetInventory * 1.9));
      const backlogNorm = Math.min(1.0, tr.backlog / 120);
      const orderNorm = Math.min(1.0, tr.orderRate / 420);
      const overstockDanger = Math.max(0, (tr.inventory - tr.targetInventory * 1.8) / 220);
      const danger = Math.min(1.0, backlogNorm + overstockDanger);

      statArr[i * 4 + 0] = invFill;
      statArr[i * 4 + 1] = backlogNorm;
      statArr[i * 4 + 2] = orderNorm;
      statArr[i * 4 + 3] = danger;
    }

    const alertLevel =
      state.alertCode === 'canal-jam'
        ? 0.92
        : state.alertCode === 'bullwhip' || state.alertCode === 'stockout'
          ? 0.55
          : 0.0;

    // Pass 1: 4-Tier Maritime Pipeline + Bullwhip Scope Backdrop
    gl.disable(gl.BLEND);
    gl.useProgram(this.pass1Prog);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uTime, this.animTime);
    gl.uniform4fv(this.uTierRects, rectArr);
    gl.uniform4fv(this.uTierStats, statArr);
    gl.uniform4f(
      this.uScopeRect,
      layout.scopeRect.x0,
      layout.scopeRect.y0,
      layout.scopeRect.x1,
      layout.scopeRect.y1,
    );
    gl.uniform1f(this.uCanalBlocked, state.canalBlocked ? 1.0 : 0.0);
    gl.uniform1f(this.uPosShared, state.posShared ? 1.0 : 0.0);
    gl.uniform1f(this.uAirTimer, state.airFlightTimer);
    gl.uniform1f(this.uAlertLevel, alertLevel);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2: Additive Shipping Corridor Beams + Emergency Air Freight Arc + Bullwhip Curves
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.ribbonProg);
    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonBuf);

    // 2A. Emergency Golden Parabolic Air-Freight Arc (Factory -> Retail)
    if (state.airFlightTimer > 0.01) {
      const fac = layout.tierRects[0];
      const ret = layout.tierRects[3];
      const x0 = 0.5 * (fac.x0 + fac.x1);
      const x1 = 0.5 * (ret.x0 + ret.x1);
      const y0 = fac.y1 - 0.01;
      const y1 = ret.y1 - 0.01;
      const segs = 28;
      let ptr = 0;
      const alpha = Math.min(1, state.airFlightTimer);
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 0.075;
        this.ribbonData[ptr++] = x;
        this.ribbonData[ptr++] = y + 0.005;
        this.ribbonData[ptr++] = 1.0;
        this.ribbonData[ptr++] = 0.86;
        this.ribbonData[ptr++] = 0.24;
        this.ribbonData[ptr++] = alpha;

        this.ribbonData[ptr++] = x;
        this.ribbonData[ptr++] = y - 0.005;
        this.ribbonData[ptr++] = 1.0;
        this.ribbonData[ptr++] = 0.55;
        this.ribbonData[ptr++] = 0.1;
        this.ribbonData[ptr++] = alpha * 0.45;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, ptr));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (segs + 1) * 2);
    }

    // 2B. Lower 3-Channel Bullwhip Wave Oscilloscope
    const hist = state.history;
    if (hist.length >= 2) {
      const sr = layout.scopeRect;
      const sx0 = sr.x0 + 0.02;
      const sx1 = sr.x1 - 0.02;
      const sy0 = sr.y0 + (sr.y1 - sr.y0) * 0.14;
      const syH = (sr.y1 - sr.y0) * 0.72;
      const maxWave = 420;
      const halfT = isPortrait ? 0.004 : 0.0048;

      const drawWave = (
        getter: (pt: (typeof hist)[number]) => number,
        cr: number,
        cg: number,
        cb: number,
      ) => {
        let ptr = 0;
        for (let i = 0; i < hist.length; i++) {
          const x = sx0 + (sx1 - sx0) * (i / Math.max(hist.length - 1, 1));
          const val = Math.max(0, Math.min(1, getter(hist[i]) / maxWave));
          const y = sy0 + syH * val;
          this.ribbonData[ptr++] = x;
          this.ribbonData[ptr++] = y + halfT;
          this.ribbonData[ptr++] = cr;
          this.ribbonData[ptr++] = cg;
          this.ribbonData[ptr++] = cb;
          this.ribbonData[ptr++] = 0.94;

          this.ribbonData[ptr++] = x;
          this.ribbonData[ptr++] = y - halfT;
          this.ribbonData[ptr++] = cr * 0.35;
          this.ribbonData[ptr++] = cg * 0.35;
          this.ribbonData[ptr++] = cb * 0.35;
          this.ribbonData[ptr++] = 0.45;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, ptr));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, hist.length * 2);
      };

      drawWave((pt) => pt.retailDemand, 0.16, 0.96, 0.68);
      drawWave((pt) => pt.distOrder, 1.0, 0.76, 0.22);
      drawWave((pt) => pt.factoryOrder, 1.0, 0.22, 0.32);
    }

    // Pass 3: Continuous Maritime Container Cargo Packets & Anchored Waiting-Ship Beacons
    const budget = tier === 'high' ? 950 : tier === 'medium' ? 480 : 180;
    const spawnProb = tier === 'low' ? 0.3 : 0.78;
    if (!state.paused && state.status === 'running' && this.particles.length < budget) {
      // Stream container packets across each corridor
      for (let c = 0; c < 3; c++) {
        if (Math.random() > spawnProb * 0.65) continue;
        const a = layout.tierRects[c];
        const b = layout.tierRects[c + 1];
        const sx = a.x1;
        const sy = 0.5 * (a.y0 + a.y1) + (Math.random() - 0.5) * 0.08;
        const ex = b.x0;
        const ey = 0.5 * (b.y0 + b.y1) + (Math.random() - 0.5) * 0.08;
        const jammed = c === 1 && state.canalBlocked;
        const travel = jammed ? 1.6 : 0.55 + Math.random() * 0.35;
        this.particles.push({
          x: sx,
          y: sy,
          vx: (ex - sx) / travel,
          vy: (ey - sy) / travel,
          life: 0,
          maxLife: travel,
          size: 5 + Math.random() * 3.5,
          r: jammed ? 1.0 : state.posShared ? 0.16 : 0.22,
          g: jammed ? 0.34 : state.posShared ? 0.96 : 0.85,
          b: jammed ? 0.26 : state.posShared ? 0.72 : 1.0,
        });
      }

      // Anchored waiting ships pulsing outside Mega Port when shipsWaiting > 8
      if (state.shipsWaiting > 8 && Math.random() < Math.min(0.85, state.shipsWaiting / 30)) {
        const portRc = layout.tierRects[1];
        this.particles.push({
          x: portRc.x0 - 0.015 - Math.random() * 0.03,
          y: portRc.y0 + 0.04 + Math.random() * (portRc.y1 - portRc.y0 - 0.08),
          vx: (Math.random() - 0.5) * 0.008,
          vy: (Math.random() - 0.5) * 0.01,
          life: 0,
          maxLife: 0.7 + Math.random() * 0.5,
          size: 5.5 + Math.random() * 3,
          r: 1.0,
          g: state.canalBlocked ? 0.24 : 0.72,
          b: state.canalBlocked ? 0.3 : 0.18,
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
