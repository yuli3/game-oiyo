/**
 * Grid Blackout — 4-Pass WebGL 2 AAA National Power Grid & 60.00Hz Oscilloscope Renderer.
 *
 * Pass 1: Midnight Topographic Power-Grid Dispatch Map + 7 Volumetric Substation Reactor Nodes +
 *         345kV Glowing High-Voltage Transmission Corridors + Lower Live 60.00Hz AC Sine Wave
 *         Oscilloscope with 59.00Hz/61.00Hz Blackout Rails (GLSL ES 3.00).
 * Pass 2: Additive Glowing Frequency History Trace Ribbon inside the lower oscilloscope.
 * Pass 3: Up to 1,500 GPU Airy-Disk High-Voltage Electron Packets streaming along 345kV lines
 *         proportional to live MW + crimson overload arc sparks during frequency collapse.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import {
  BLACKOUT_HIGH_HZ,
  BLACKOUT_LOW_HZ,
  NOMINAL_HZ,
  type GridState,
} from './grid-blackout';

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

export interface GridNodePos {
  readonly u: number;
  readonly v: number;
}

/** Shared node coordinates in bottom-up normalized UV [0..1]x[0..1] synced with HiDPI overlay. */
export const GRID_NODES = {
  nuclear: { u: 0.14, v: 0.80 },
  solar: { u: 0.14, v: 0.62 },
  gas: { u: 0.14, v: 0.44 },
  ess: { u: 0.31, v: 0.44 },
  bus: { u: 0.50, v: 0.63 },
  metro: { u: 0.86, v: 0.80 },
  ai: { u: 0.86, v: 0.62 },
  fab: { u: 0.86, v: 0.44 },
} as const;

export const SCOPE_RECT = { x0: 0.06, x1: 0.94, y0: 0.065, y1: 0.295 };

/* =========================== PASS 1: 345kV GRID & 60Hz OSCILLOSCOPE =========================== */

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
uniform float uFreqHz;       // 58.5 .. 61.5
uniform float uDanger;       // 0 (healthy 60Hz) -> 1 (near blackout)
uniform float uNucLevel;     // 0..1
uniform float uNucTrip;      // 0 or 1
uniform float uSolarLevel;   // 0..1
uniform float uGasLevel;     // 0..1
uniform float uEssLevel;     // -1..1 (+discharge, -charge)
uniform float uHydroOn;      // 0 or 1
uniform float uMetroLevel;   // 0..1
uniform float uMetroShed;    // 0 or 1
uniform float uAiLevel;      // 0..1
uniform float uFabLevel;     // 0..1
uniform float uBlackout;     // 0 or 1

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 renderLine(vec2 uv, vec2 a, vec2 b, vec3 colA, vec3 colB, float powerNorm, float speed) {
  vec2 aspUv = vec2(uv.x * uAspect, uv.y);
  vec2 aspA = vec2(a.x * uAspect, a.y);
  vec2 aspB = vec2(b.x * uAspect, b.y);
  float d = sdSegment(aspUv, aspA, aspB);
  vec2 ba = aspB - aspA;
  float t = clamp(dot(aspUv - aspA, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
  vec3 tint = mix(colA, colB, t);

  float pulse = 0.52 + 0.48 * sin(t * 26.0 - uTime * speed);
  float thick = 0.0055 + powerNorm * 0.0075;
  float core = exp(-pow(d / thick, 2.0));
  float halo = exp(-d * 48.0) * 0.34;
  return tint * (core * (0.65 + 0.65 * pulse) + halo) * (0.28 + 0.92 * powerNorm);
}

vec3 renderSubstation(vec2 uv, vec2 center, float radius, vec3 tint, float level, float alert) {
  vec2 p = vec2((uv.x - center.x) * uAspect, uv.y - center.y);
  float d = length(p);
  vec3 col = vec3(0.0);

  // Soft outer aura
  float aura = exp(-d * 18.0) * (0.25 + 0.55 * level + 0.45 * alert);
  col += tint * aura;

  // Inner dark reactor housing + luminous fill ring
  if (d < radius) {
    float n = d / radius;
    col = mix(vec3(0.02, 0.036, 0.065), tint * 0.42, (1.0 - n * n) * (0.35 + 0.65 * level));
    float innerRing = exp(-abs(n - 0.64) * 26.0) * (0.45 + 0.55 * level);
    col += tint * innerRing;
  }

  // Crisp glowing perimeter ring
  float rim = exp(-abs(d - radius) * 210.0);
  float pulse = 0.72 + 0.28 * sin(uTime * (4.0 + alert * 9.0));
  col += mix(tint, vec3(1.0), 0.35) * rim * (0.75 + 0.55 * pulse);

  return col;
}

void main() {
  vec2 uv = vUv;

  // 1. Deep Obsidian National Grid Control-Room Canvas + Subtle Contour Grid
  vec3 bg = mix(vec3(0.010, 0.018, 0.036), vec3(0.018, 0.030, 0.056), uv.y);
  vec2 gridUv = vec2(uv.x * uAspect, uv.y) * 13.0;
  vec2 gLine = abs(fract(gridUv - 0.5) - 0.5) / fwidth(gridUv);
  float grid = 1.0 - min(min(gLine.x, gLine.y), 1.0);
  bg += vec3(0.06, 0.14, 0.24) * grid * 0.15;

  // Subtle ambient frequency glow behind the central 345kV bus
  vec3 busCol = mix(
    vec3(0.14, 0.94, 0.78),
    mix(vec3(1.0, 0.68, 0.16), vec3(1.0, 0.16, 0.28), smoothstep(0.42, 1.0, uDanger)),
    uDanger
  );
  if (uBlackout > 0.5) busCol = vec3(1.0, 0.12, 0.20);
  float busGlow = exp(-length(vec2((uv.x - 0.5) * uAspect, uv.y - 0.63)) * 2.6);
  bg += busCol * busGlow * (0.26 + 0.18 * uDanger * (0.5 + 0.5 * sin(uTime * 10.0)));

  vec3 col = bg;

  // Node colors
  vec3 nucCol = uNucTrip > 0.5 ? vec3(1.0, 0.22, 0.30) : vec3(0.45, 0.58, 1.0);
  vec3 solCol = vec3(1.0, 0.76, 0.20);
  vec3 gasCol = vec3(1.0, 0.48, 0.16);
  vec3 essCol = uEssLevel > 0.05 ? vec3(0.22, 0.96, 1.0) : uEssLevel < -0.05 ? vec3(0.72, 0.44, 1.0) : vec3(0.38, 0.56, 0.72);
  vec3 metroCol = uMetroShed > 0.5 ? vec3(1.0, 0.42, 0.22) : vec3(0.26, 0.88, 1.0);
  vec3 aiCol = vec3(0.86, 0.36, 1.0);
  vec3 fabCol = vec3(0.22, 0.92, 0.64);

  // 2. 345kV Glowing High-Voltage Transmission Corridors (Generators -> Central Bus -> Load Regions)
  float liveMult = uBlackout > 0.5 ? 0.12 : 1.0;
  col += renderLine(uv, vec2(0.14, 0.80), vec2(0.50, 0.63), nucCol, busCol, uNucLevel * liveMult, 6.0);
  col += renderLine(uv, vec2(0.14, 0.62), vec2(0.50, 0.63), solCol, busCol, uSolarLevel * liveMult, 5.5);
  col += renderLine(uv, vec2(0.14, 0.44), vec2(0.50, 0.63), gasCol, busCol, (uGasLevel + uHydroOn * 0.25) * liveMult, 6.8);
  col += renderLine(uv, vec2(0.31, 0.44), vec2(0.50, 0.63), essCol, busCol, (0.18 + abs(uEssLevel) * 0.85) * liveMult, uEssLevel >= 0.0 ? 8.5 : -7.0);

  col += renderLine(uv, vec2(0.50, 0.63), vec2(0.86, 0.80), busCol, metroCol, uMetroLevel * liveMult, 6.2);
  col += renderLine(uv, vec2(0.50, 0.63), vec2(0.86, 0.62), busCol, aiCol, uAiLevel * liveMult, 7.6);
  col += renderLine(uv, vec2(0.50, 0.63), vec2(0.86, 0.44), busCol, fabCol, uFabLevel * liveMult, 5.8);

  // 3. Substation & Power-Plant Reactor Nodes
  col += renderSubstation(uv, vec2(0.14, 0.80), 0.056, nucCol, uNucLevel, uNucTrip);
  col += renderSubstation(uv, vec2(0.14, 0.62), 0.056, solCol, uSolarLevel, 0.0);
  col += renderSubstation(uv, vec2(0.14, 0.44), 0.056, gasCol, uGasLevel, uHydroOn * 0.5);
  col += renderSubstation(uv, vec2(0.31, 0.44), 0.052, essCol, 0.35 + abs(uEssLevel) * 0.65, abs(uEssLevel) * 0.5);

  // Central 345kV National Synchronous Frequency Core
  col += renderSubstation(uv, vec2(0.50, 0.63), 0.095, busCol, 0.85, uDanger);

  col += renderSubstation(uv, vec2(0.86, 0.80), 0.056, metroCol, uMetroShed > 0.5 ? 0.25 : uMetroLevel, uMetroShed);
  col += renderSubstation(uv, vec2(0.86, 0.62), 0.056, aiCol, uAiLevel, smoothstep(0.65, 1.0, uAiLevel));
  col += renderSubstation(uv, vec2(0.86, 0.44), 0.056, fabCol, uFabLevel, 0.0);

  // 4. Lower 60.00Hz Live AC Sine-Wave Oscilloscope Chamber (y = 0.065 .. 0.295)
  vec2 sCenter = vec2(0.50, 0.18);
  vec2 sHalf = vec2(0.44, 0.115);
  vec2 sp = uv - sCenter;
  float sd = sdRoundBox(vec2(sp.x * uAspect, sp.y), vec2(sHalf.x * uAspect, sHalf.y), 0.015);
  if (sd < 0.0) {
    col = mix(col, vec3(0.014, 0.024, 0.048), 0.86);

    // 60.00 Hz center emerald reference line
    float midLine = exp(-abs(uv.y - 0.18) * 260.0);
    col += vec3(0.16, 0.78, 0.64) * midLine * 0.34;

    // 59.00 Hz (bottom) & 61.00 Hz (top) crimson blackout rails
    float railLow = exp(-abs(uv.y - 0.092) * 200.0);
    float railHigh = exp(-abs(uv.y - 0.268) * 200.0);
    float dash = step(0.38, fract(uv.x * 48.0));
    col += vec3(1.0, 0.20, 0.30) * (railLow + railHigh) * (0.55 + 0.45 * dash) * (0.6 + 0.55 * uDanger);

    // Live AC 60Hz glowing sine wave (wavelength & color visibly react to live uFreqHz!)
    float xNorm = (uv.x - 0.06) / 0.88;
    float waveFreq = 18.0 + (uFreqHz - 60.0) * 8.0;
    float jitter = uDanger * 0.006 * sin(xNorm * 85.0 + uTime * 22.0);
    float waveY = 0.18 + sin(xNorm * waveFreq - uTime * (9.5 + (uFreqHz - 60.0) * 4.0)) * 0.046 * liveMult + jitter;
    float dWave = abs(uv.y - waveY);
    float waveCore = exp(-dWave * 210.0);
    float waveGlow = exp(-dWave * 36.0) * 0.25;
    col += busCol * (waveCore * 0.85 + waveGlow);
  }
  float sBorder = exp(-abs(sd) * 230.0);
  col += vec3(0.24, 0.48, 0.68) * sBorder * 0.72;

  // Subtle crimson blackout danger edge vignette
  if (uDanger > 0.42 || uBlackout > 0.5) {
    float vig = smoothstep(0.52, 1.06, length((uv - 0.5) * 1.55));
    float pulse = 0.55 + 0.45 * sin(uTime * 9.0);
    col += vec3(1.0, 0.14, 0.22) * vig * (uDanger * 0.24 * pulse + uBlackout * 0.28);
  }

  col = acesTone(col);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: FREQUENCY HISTORY RIBBON =========================== */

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
  float glow = pow(max(0.0, across), 1.1) * 0.45;
  vec3 col = mix(vColor, vec3(1.0), core * 0.62);
  float a = (core + glow) * 0.92;
  fragColor = vec4(col * a, a);
}
`;

/* =========================== PASS 3: HIGH-VOLTAGE ELECTRON PARTICLES =========================== */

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
  float halo = smoothstep(1.0, 0.0, d) * 0.36;
  float lum = core + halo;
  fragColor = vec4(vColor.rgb * lum * vColor.a, lum * vColor.a);
}
`;

const MAX_RIBBON_PTS = 80;
const MAX_PARTICLES = 1500;

export class GridBlackoutRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;

  private readonly progPass1: WebGLProgram;
  private readonly progRibbon: WebGLProgram;
  private readonly progParticle: WebGLProgram;

  private readonly vaoQuad: WebGLVertexArrayObject;
  private readonly vaoRibbon: WebGLVertexArrayObject;
  private readonly vboRibbon: WebGLBuffer;
  private readonly ribbonBuf = new Float32Array(MAX_RIBBON_PTS * 2 * 6);

  private readonly vaoParticle: WebGLVertexArrayObject;
  private readonly vboParticle: WebGLBuffer;
  private readonly particleBuf = new Float32Array(MAX_PARTICLES * 7);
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

    let seed = 0x60006000;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const o = i * 4;
      this.seeds[o] = Math.floor(rand() * 8); // 0..6 = 7 power corridors, 7 = bus overload sparks
      this.seeds[o + 1] = rand();
      this.seeds[o + 2] = (rand() - 0.5) * 2;
      this.seeds[o + 3] = 0.5 + rand() * 0.9;
    }
  }

  static create(canvas: HTMLCanvasElement): GridBlackoutRenderer | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    if (!p1 || !p2 || !p3) return null;
    return new GridBlackoutRenderer(gl, canvas, p1, p2, p3);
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

  render(state: GridState, dt: number): void {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w < 2 || h < 2) return;

    this.animTime += dt;
    const aspect = w / h;
    const drift = Math.abs(state.frequencyHz - NOMINAL_HZ);
    const danger = Math.min(1, drift / 0.85);
    const isBlackout = state.status === 'blackout_low' || state.status === 'blackout_high';

    const nucLevel = Math.min(1, state.nuclearMw / 1650);
    const solarLevel = Math.min(1, state.solarMw / 1350);
    const gasLevel = Math.min(1, state.gasMw / 1800);
    const essLevel = state.essMw / 650; // -1..1
    const metroLevel = Math.min(1, state.metroMw / 2200);
    const aiLevel = Math.min(1, state.aiDcMw / 1450);
    const fabLevel = Math.min(1, state.fabMw / 950);

    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);

    /* ---------- PASS 1: National 345kV Power Grid & Live 60Hz Sine Oscilloscope ---------- */
    gl.disable(gl.BLEND);
    gl.useProgram(this.progPass1);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uTime'), this.animTime);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uAspect'), aspect);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFreqHz'), state.frequencyHz);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uDanger'), danger);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uNucLevel'), nucLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uNucTrip'), state.nuclearTripped ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uSolarLevel'), solarLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uGasLevel'), gasLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uEssLevel'), essLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uHydroOn'), state.hydroActiveSec > 0 ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uMetroLevel'), metroLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uMetroShed'), state.loadShedActive ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uAiLevel'), aiLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFabLevel'), fabLevel);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uBlackout'), isBlackout ? 1 : 0);

    gl.bindVertexArray(this.vaoQuad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* ---------- PASS 2: Frequency History Trace Ribbon inside Lower Oscilloscope ---------- */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    const hist = state.freqHistory;
    if (hist.length >= 2) {
      const count = Math.min(hist.length, MAX_RIBBON_PTS);
      let idx = 0;
      const halfW = 0.0085;
      for (let i = 0; i < count; i += 1) {
        const hz = hist[hist.length - count + i];
        const u = SCOPE_RECT.x0 + (i / Math.max(1, count - 1)) * (SCOPE_RECT.x1 - SCOPE_RECT.x0);
        const norm = (hz - (BLACKOUT_LOW_HZ - 0.3)) / (BLACKOUT_HIGH_HZ + 0.3 - (BLACKOUT_LOW_HZ - 0.3));
        const v = SCOPE_RECT.y0 + Math.min(1, Math.max(0, norm)) * (SCOPE_RECT.y1 - SCOPE_RECT.y0);
        const localDanger = Math.min(1, Math.abs(hz - NOMINAL_HZ) / 0.85);
        const cr = localDanger > 0.55 ? 1.0 : localDanger > 0.25 ? 1.0 : 0.22;
        const cg = localDanger > 0.55 ? 0.22 : localDanger > 0.25 ? 0.76 : 0.98;
        const cb = localDanger > 0.55 ? 0.30 : localDanger > 0.25 ? 0.22 : 0.84;

        this.ribbonBuf[idx++] = u;
        this.ribbonBuf[idx++] = v + halfW;
        this.ribbonBuf[idx++] = -1;
        this.ribbonBuf[idx++] = cr;
        this.ribbonBuf[idx++] = cg;
        this.ribbonBuf[idx++] = cb;

        this.ribbonBuf[idx++] = u;
        this.ribbonBuf[idx++] = v - halfW;
        this.ribbonBuf[idx++] = 1;
        this.ribbonBuf[idx++] = cr;
        this.ribbonBuf[idx++] = cg;
        this.ribbonBuf[idx++] = cb;
      }

      gl.useProgram(this.progRibbon);
      gl.bindVertexArray(this.vaoRibbon);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vboRibbon);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonBuf.subarray(0, idx));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
    }

    /* ---------- PASS 3: High-Voltage Electron Packets & Overload Arc Sparks ---------- */
    const lines: readonly {
      from: GridNodePos;
      to: GridNodePos;
      power: number;
      col: readonly [number, number, number];
      reverse?: boolean;
    }[] = [
      { from: GRID_NODES.nuclear, to: GRID_NODES.bus, power: nucLevel, col: [0.52, 0.66, 1.0] },
      { from: GRID_NODES.solar, to: GRID_NODES.bus, power: solarLevel, col: [1.0, 0.80, 0.24] },
      { from: GRID_NODES.gas, to: GRID_NODES.bus, power: gasLevel + (state.hydroActiveSec > 0 ? 0.25 : 0), col: [1.0, 0.54, 0.20] },
      {
        from: GRID_NODES.ess,
        to: GRID_NODES.bus,
        power: Math.abs(essLevel),
        col: essLevel >= 0 ? [0.24, 0.98, 1.0] : [0.76, 0.46, 1.0],
        reverse: essLevel < 0,
      },
      { from: GRID_NODES.bus, to: GRID_NODES.metro, power: state.loadShedActive ? 0.25 : metroLevel, col: [0.28, 0.92, 1.0] },
      { from: GRID_NODES.bus, to: GRID_NODES.ai, power: aiLevel, col: [0.90, 0.42, 1.0] },
      { from: GRID_NODES.bus, to: GRID_NODES.fab, power: fabLevel, col: [0.26, 0.96, 0.68] },
    ];

    const budget = this.tier === 'high' ? MAX_PARTICLES : this.tier === 'medium' ? 880 : 420;
    let pIdx = 0;
    const t = this.animTime;
    const liveMult = isBlackout ? 0.1 : 1.0;

    for (let i = 0; i < budget; i += 1) {
      const o = i * 4;
      const lane = this.seeds[o];
      const phase = this.seeds[o + 1];
      const offset = this.seeds[o + 2];
      const spd = this.seeds[o + 3];

      let u = 0.5;
      let v = 0.63;
      let size = 3.5;
      let r = 0.3;
      let g = 0.9;
      let b = 1.0;
      let a = 0.0;

      if (lane < 7) {
        const ln = lines[lane];
        const flow = (phase + t * spd * (0.38 + ln.power * 0.52)) % 1;
        const f = ln.reverse ? 1 - flow : flow;
        const dx = ln.to.u - ln.from.u;
        const dy = ln.to.v - ln.from.v;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        u = ln.from.u + dx * f + nx * offset * 0.008;
        v = ln.from.v + dy * f + ny * offset * 0.008;
        size = 2.8 + ln.power * 3.4;
        r = ln.col[0];
        g = ln.col[1];
        b = ln.col[2];
        a = Math.sin(flow * Math.PI) * ln.power * 0.85 * liveMult;
      } else {
        // Bus overload / arc sparks radiating from Central 345kV Bus when frequency drifts!
        const spark = (phase + t * spd * 1.1) % 1;
        const ang = offset * Math.PI + t * 0.5;
        const rad = 0.04 + spark * (0.09 + danger * 0.10);
        u = GRID_NODES.bus.u + (Math.cos(ang) * rad) / aspect;
        v = GRID_NODES.bus.v + Math.sin(ang) * rad;
        size = 2.6 + danger * 4.4;
        r = danger > 0.4 ? 1.0 : 0.24;
        g = danger > 0.4 ? 0.26 : 0.96;
        b = danger > 0.4 ? 0.32 : 0.88;
        a = (1 - spark) * (0.18 + danger * 0.82);
      }

      this.particleBuf[pIdx++] = u;
      this.particleBuf[pIdx++] = v;
      this.particleBuf[pIdx++] = size;
      this.particleBuf[pIdx++] = r;
      this.particleBuf[pIdx++] = g;
      this.particleBuf[pIdx++] = b;
      this.particleBuf[pIdx++] = a;
    }

    gl.useProgram(this.progParticle);
    gl.uniform1f(gl.getUniformLocation(this.progParticle, 'uDpr'), this.dpr);
    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleBuf.subarray(0, pIdx));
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
