/**
 * Epidemic Net — 4-Pass WebGL 2 AAA Bio-Telemetry Network & "Flatten the Curve" Renderer.
 *
 * Pass 1: Midnight Bio-Command Radar Backdrop + 22 Volumetric City/Airport/Hub Nodes with
 *         real-time S/E/I/R/V chromatic shading, hexagonal Quarantine Shields, Ring-Vaccine
 *         emerald shockwaves, Contact-Trace cyan sonar sweeps, and lower ICU Curve Oscilloscope.
 * Pass 2: Additive Glowing Transit Corridors (dimmed when severed by Quarantine, pulsing crimson
 *         when transmitting) + Live SEIR-V Curves (Infected, Exposed, Vaccinated) inside the scope.
 * Pass 3: Up to 1,400 GPU Airy-Disk Viral Transmission Packets flying along open transit routes +
 *         emerald vaccine bursts & cyan contact-trace particles.
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import type { EpiState } from './epidemic-net';

export interface ScopeRect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export const LANDSCAPE_CURVE_RECT: ScopeRect = { x0: 0.032, x1: 0.968, y0: 0.042, y1: 0.255 };
export const PORTRAIT_CURVE_RECT: ScopeRect = { x0: 0.045, x1: 0.955, y0: 0.04, y1: 0.24 };

export function getCurveRect(isPortrait: boolean): ScopeRect {
  return isPortrait ? PORTRAIT_CURVE_RECT : LANDSCAPE_CURVE_RECT;
}

/** Remap node UV cleanly for landscape vs 9:16 portrait so nodes never clip edges. */
export function getNodeUv(u: number, v: number, isPortrait: boolean): { u: number; v: number } {
  if (!isPortrait) {
    return { u, v };
  }
  // Compress horizontally slightly & expand vertically into upper [0.30..0.89] band on 9:16
  return {
    u: 0.08 + u * 0.84,
    v: 0.30 + ((v - 0.34) / 0.56) * 0.58,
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

/* =========================== PASS 1: BIO-COMMAND MAP & 22 NODES =========================== */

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
uniform int uSelectedNode;
uniform int uNodeCount;
uniform vec4 uNodePosRole[24];  // (u, v, radius, quarantined 0/1)
uniform vec4 uNodeSeir[24];     // (e, i, vax, r)
uniform vec4 uNodeFx[24];       // (vaxFlash, traceFlash, traceActive, reserved)
uniform vec4 uCurveRect;        // (x0, y0, x1, y1)
uniform float uIcuCeilingNorm;  // normalized y inside curve rect for 100% ICU bed ceiling
uniform float uAlertLevel;      // 0..1

float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Regular hexagon SDF for Quarantine containment shields
float sdHexagon(vec2 p, float r) {
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);

  // Midnight WHO/CDC Bio-Telemetry Radar Backdrop
  vec2 ctr = (uv - vec2(0.5, 0.61)) * vec2(aspect, 1.0);
  float rDist = length(ctr);
  vec3 col = mix(vec3(0.020, 0.048, 0.088), vec3(0.007, 0.015, 0.032), smoothstep(0.0, 1.0, rDist));

  // Concentric radar range rings in map zone
  if (uv.y > uCurveRect.w + 0.015) {
    float ring = abs(fract(rDist * 4.5) - 0.5);
    col += vec3(0.025, 0.085, 0.13) * smoothstep(0.47, 0.5, ring) * 0.45;
    vec2 g = abs(fract(uv * vec2(28.0, 18.0)) - 0.5);
    col += vec3(0.016, 0.055, 0.09) * smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.35;
    // Rotating subtle bio-sonar sweep
    float ang = atan(ctr.y, ctr.x);
    float sweepAng = mod(-uTime * 0.42, 6.2831853) - 3.1415926;
    float da = mod(sweepAng - ang + 6.2831853, 6.2831853);
    float beam = exp(-da * 4.5) * smoothstep(0.95, 0.05, rDist);
    col += vec3(0.04, 0.22, 0.28) * beam * 0.26;
  }

  // Crimson alert vignette when ICU > 100%
  if (uAlertLevel > 0.01) {
    float edge = smoothstep(0.45, 1.05, rDist);
    float strobe = 0.55 + 0.45 * sin(uTime * 7.5);
    col += vec3(0.36, 0.03, 0.06) * edge * uAlertLevel * strobe * 0.6;
  }

  // Volumetric Bio-Field & 22 Transit Nodes
  for (int i = 0; i < 24; i++) {
    if (i >= uNodeCount) break;
    vec4 pr = uNodePosRole[i];
    vec4 seir = uNodeSeir[i];
    vec4 fx = uNodeFx[i];

    vec2 d = (uv - pr.xy) * vec2(aspect, 1.0);
    float dist = length(d);
    float rad = pr.z;

    float eFrac = seir.x;
    float iFrac = seir.y;
    float vFrac = seir.z;
    float rFrac = seir.w;
    bool quar = pr.w > 0.5;
    bool sel = (i == uSelectedNode);

    // Chromatic node state: cyan clean -> amber exposed -> crimson infected -> emerald immune
    vec3 baseCol = vec3(0.18, 0.72, 0.96);
    baseCol = mix(baseCol, vec3(0.12, 0.92, 0.60), clamp(vFrac + rFrac * 0.65, 0.0, 1.0));
    baseCol = mix(baseCol, vec3(1.0, 0.70, 0.16), clamp(eFrac * 2.8, 0.0, 1.0));
    baseCol = mix(baseCol, vec3(1.0, 0.18, 0.28), clamp(iFrac * 3.4, 0.0, 1.0));

    // Ambient bio-contagion / immunity territory aura
    float auraStrength = 0.14 + iFrac * 0.58 + eFrac * 0.24 + vFrac * 0.22;
    float pulse = (iFrac > 0.08) ? (0.82 + 0.28 * sin(uTime * 6.5 + float(i))) : 1.0;
    col += baseCol * exp(-dist / (rad * 3.4)) * auraStrength * pulse;

    // Crisp node core disc + white hot inner specular
    float core = smoothstep(rad * 1.05, rad * 0.65, dist);
    float innerSpec = exp(-dist / max(rad * 0.42, 0.001));
    col = mix(col, baseCol * 1.25 + vec3(0.35) * innerSpec, core * 0.92);

    // Thin outer orbital ring
    float ringD = abs(dist - rad * 1.48);
    col += baseCol * exp(-ringD * 420.0) * (sel ? 1.5 : 0.65);

    // Selected tactical reticle ring
    if (sel) {
      float selRing = abs(dist - rad * 2.05);
      float ang = atan(d.y, d.x) + uTime * 1.6;
      float dashes = smoothstep(0.0, 0.25, sin(ang * 4.0));
      col += vec3(0.55, 0.95, 1.0) * exp(-selRing * 380.0) * (0.45 + 0.85 * dashes);
    }

    // Hexagonal amber Quarantine Containment Shield
    if (quar) {
      float hexD = abs(sdHexagon(d, rad * 2.2));
      col += vec3(1.0, 0.72, 0.14) * exp(-hexD * 340.0) * 1.35;
      col += vec3(1.0, 0.60, 0.10) * exp(-hexD * 75.0) * 0.35;
    }

    // Ring-Vaccine expanding emerald shockwave
    if (fx.x > 0.01) {
      float waveR = rad * (1.2 + (1.0 - fx.x) * 8.5);
      float wD = abs(dist - waveR);
      col += vec3(0.16, 1.0, 0.68) * exp(-wD * 220.0) * fx.x * 1.7;
    }

    // Contact-Trace expanding cyan sonar sweep
    if (fx.y > 0.01 || fx.z > 0.5) {
      float tWave = fx.y > 0.01 ? (1.0 - fx.y) : fract(uTime * 0.75 + float(i) * 0.2);
      float tR = rad * (1.2 + tWave * 5.2);
      float tD = abs(dist - tR);
      float tAlpha = fx.y > 0.01 ? fx.y * 1.4 : 0.45 * (1.0 - tWave);
      col += vec3(0.22, 0.92, 1.0) * exp(-tD * 260.0) * tAlpha;
    }
  }

  // Lower "Flatten the Curve" SEIR + ICU Bed Ceiling Monitor Pane
  vec2 cCenter = 0.5 * (uCurveRect.xy + uCurveRect.zw);
  vec2 cHalf = 0.5 * (uCurveRect.zw - uCurveRect.xy);
  float dCurve = sdRoundRect(uv - cCenter, cHalf, 0.012);
  if (dCurve <= 0.002) {
    vec2 loc = (uv - uCurveRect.xy) / max(uCurveRect.zw - uCurveRect.xy, vec2(0.0001));
    vec3 bg = vec3(0.007, 0.017, 0.034);
    vec2 cg = abs(fract(loc * vec2(20.0, 5.0)) - 0.5);
    bg += vec3(0.02, 0.07, 0.12) * smoothstep(0.46, 0.5, max(cg.x, cg.y)) * 0.55;

    // Danger zone tint above ICU 100% Ceiling
    if (loc.y > uIcuCeilingNorm) {
      bg += vec3(0.18, 0.02, 0.04) * (0.28 + uAlertLevel * 0.45);
    }

    // Dashed 100% ICU Capacity Ceiling Rail
    float railD = abs(loc.y - uIcuCeilingNorm);
    float dash = step(0.42, fract(loc.x * 36.0));
    vec3 railCol = uAlertLevel > 0.5 ? vec3(1.0, 0.26, 0.34) : vec3(1.0, 0.64, 0.22);
    bg += railCol * exp(-railD * 180.0) * dash * 1.1;

    float border = smoothstep(-0.004, -0.0005, dCurve);
    bg = mix(bg, vec3(0.18, 0.48, 0.68), border * 0.72);
    col = mix(col, bg, smoothstep(0.002, -0.001, dCurve));
  }

  col = col / (1.0 + col * 0.22);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: ADDITIVE EDGES & SEIR CURVES =========================== */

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

/* =========================== PASS 3: GPU AIRY-DISK BIO PARTICLES =========================== */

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
  float halo = exp(-r2 * 1.8) * 0.45;
  fragColor = vec4(vCol.rgb * (core + halo), vCol.a * (core + halo));
}
`;

interface BioParticle {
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

const MAX_PARTICLES = 1400;

export class EpidemicNetRenderer {
  private gl: WebGL2RenderingContext;
  private pass1Prog: WebGLProgram;
  private lineProg: WebGLProgram;
  private particleProg: WebGLProgram;

  private quadVao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;

  private lineVao: WebGLVertexArrayObject;
  private lineBuf: WebGLBuffer;
  private lineData = new Float32Array(2048 * 6);

  private particleVao: WebGLVertexArrayObject;
  private particleBuf: WebGLBuffer;
  private particleData = new Float32Array(MAX_PARTICLES * 7);
  private particles: BioParticle[] = [];

  private uRes: WebGLUniformLocation | null;
  private uTime: WebGLUniformLocation | null;
  private uSelectedNode: WebGLUniformLocation | null;
  private uNodeCount: WebGLUniformLocation | null;
  private uNodePosRole: WebGLUniformLocation | null;
  private uNodeSeir: WebGLUniformLocation | null;
  private uNodeFx: WebGLUniformLocation | null;
  private uCurveRect: WebGLUniformLocation | null;
  private uIcuCeilingNorm: WebGLUniformLocation | null;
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
    if (!p1 || !p2 || !p3) throw new Error('Failed to compile Epidemic Net shaders');
    this.pass1Prog = p1;
    this.lineProg = p2;
    this.particleProg = p3;

    this.uRes = gl.getUniformLocation(p1, 'uRes');
    this.uTime = gl.getUniformLocation(p1, 'uTime');
    this.uSelectedNode = gl.getUniformLocation(p1, 'uSelectedNode');
    this.uNodeCount = gl.getUniformLocation(p1, 'uNodeCount');
    this.uNodePosRole = gl.getUniformLocation(p1, 'uNodePosRole');
    this.uNodeSeir = gl.getUniformLocation(p1, 'uNodeSeir');
    this.uNodeFx = gl.getUniformLocation(p1, 'uNodeFx');
    this.uCurveRect = gl.getUniformLocation(p1, 'uCurveRect');
    this.uIcuCeilingNorm = gl.getUniformLocation(p1, 'uIcuCeilingNorm');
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

  public emitNodeBurst(
    state: EpiState,
    nodeId: number,
    kind: 'vax' | 'trace' | 'quarantine',
    isPortrait: boolean,
  ): void {
    const n = state.nodes[nodeId];
    if (!n) return;
    const pos = getNodeUv(n.u, n.v, isPortrait);
    const count = kind === 'vax' ? 75 : 52;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.25;
      const spd = (kind === 'vax' ? 0.16 : 0.12) * (0.45 + Math.random() * 0.85);
      const r = kind === 'vax' ? 0.14 : kind === 'trace' ? 0.2 : 1.0;
      const g = kind === 'vax' ? 1.0 : kind === 'trace' ? 0.92 : 0.72;
      const b = kind === 'vax' ? 0.65 : kind === 'trace' ? 1.0 : 0.18;
      this.particles.push({
        x: pos.u,
        y: pos.v,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * (isPortrait ? 0.65 : 1.0),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.55,
        size: 5 + Math.random() * 5,
        r,
        g,
        b,
      });
    }
  }

  public render(
    state: EpiState,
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

    const curveRect = getCurveRect(isPortrait);
    const maxCurvePct = Math.max(35, state.icuCapacityInfectedPct * 1.65);
    const icuCeilingNorm = Math.min(0.86, Math.max(0.28, state.icuCapacityInfectedPct / maxCurvePct));

    // Pack 24-slot node uniforms
    const posRole = new Float32Array(24 * 4);
    const seirArr = new Float32Array(24 * 4);
    const fxArr = new Float32Array(24 * 4);

    for (let i = 0; i < state.nodes.length && i < 24; i++) {
      const n = state.nodes[i];
      const pos = getNodeUv(n.u, n.v, isPortrait);
      const baseRad =
        n.role === 'airport'
          ? 0.023
          : n.role === 'hub'
            ? 0.021
            : n.role === 'metro'
              ? 0.0155
              : 0.0125;
      posRole[i * 4 + 0] = pos.u;
      posRole[i * 4 + 1] = pos.v;
      posRole[i * 4 + 2] = isPortrait ? baseRad * 0.85 : baseRad;
      posRole[i * 4 + 3] = n.quarantined ? 1 : 0;

      seirArr[i * 4 + 0] = n.e;
      seirArr[i * 4 + 1] = n.i;
      seirArr[i * 4 + 2] = n.vax;
      seirArr[i * 4 + 3] = n.r;

      fxArr[i * 4 + 0] = n.vaxFlash;
      fxArr[i * 4 + 1] = n.traceFlash;
      fxArr[i * 4 + 2] = n.traceTimer > 0 ? 1 : 0;
      fxArr[i * 4 + 3] = 0;
    }

    const alertLevel = state.icuLoadPct > 100 ? 1.0 : state.icuLoadPct > 80 ? 0.45 : 0.0;

    // Pass 1: Bio-Command Map + 22 Volumetric Nodes + Curve Scope Backdrop
    gl.disable(gl.BLEND);
    gl.useProgram(this.pass1Prog);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uTime, this.animTime);
    gl.uniform1i(this.uSelectedNode, state.selectedNode);
    gl.uniform1i(this.uNodeCount, state.nodes.length);
    gl.uniform4fv(this.uNodePosRole, posRole);
    gl.uniform4fv(this.uNodeSeir, seirArr);
    gl.uniform4fv(this.uNodeFx, fxArr);
    gl.uniform4f(this.uCurveRect, curveRect.x0, curveRect.y0, curveRect.x1, curveRect.y1);
    gl.uniform1f(this.uIcuCeilingNorm, icuCeilingNorm);
    gl.uniform1f(this.uAlertLevel, alertLevel);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2A: Additive Glowing Transit Corridors (GL_LINES)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.lineProg);
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);

    let lPtr = 0;
    for (const edge of state.edges) {
      const a = state.nodes[edge.from];
      const b = state.nodes[edge.to];
      const pA = getNodeUv(a.u, a.v, isPortrait);
      const pB = getNodeUv(b.u, b.v, isPortrait);
      const severed = a.quarantined || b.quarantined;
      const hot = Math.max(a.i, b.i);
      const warm = Math.max(a.e, b.e);
      const vaxed = Math.min(a.vax, b.vax);

      let r = 0.14;
      let g = 0.48;
      let bl = 0.68;
      let alpha = 0.34;
      if (severed) {
        r = 0.45;
        g = 0.32;
        bl = 0.12;
        alpha = 0.16;
      } else if (hot > 0.06) {
        r = 1.0;
        g = 0.22;
        bl = 0.3;
        alpha = Math.min(0.95, 0.35 + hot * 2.2);
      } else if (warm > 0.06) {
        r = 1.0;
        g = 0.72;
        bl = 0.18;
        alpha = Math.min(0.85, 0.3 + warm * 2.0);
      } else if (vaxed > 0.3) {
        r = 0.14;
        g = 0.92;
        bl = 0.62;
        alpha = 0.45;
      }

      this.lineData[lPtr++] = pA.u;
      this.lineData[lPtr++] = pA.v;
      this.lineData[lPtr++] = r;
      this.lineData[lPtr++] = g;
      this.lineData[lPtr++] = bl;
      this.lineData[lPtr++] = alpha;

      this.lineData[lPtr++] = pB.u;
      this.lineData[lPtr++] = pB.v;
      this.lineData[lPtr++] = r;
      this.lineData[lPtr++] = g;
      this.lineData[lPtr++] = bl;
      this.lineData[lPtr++] = alpha;
    }

    if (lPtr > 0) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, lPtr));
      gl.drawArrays(gl.LINES, 0, lPtr / 6);
    }

    // Pass 2B: Live SEIR Curves inside lower oscilloscope (Infected Crimson + Exposed Amber + Vax Emerald)
    const hist = state.history;
    if (hist.length >= 2) {
      const rx0 = curveRect.x0 + 0.018;
      const rx1 = curveRect.x1 - 0.018;
      const ry0 = curveRect.y0 + 0.016;
      const ry1 = curveRect.y1 - 0.022;
      const halfT = isPortrait ? 0.004 : 0.0048;

      const drawRibbon = (
        getter: (pt: (typeof hist)[number]) => number,
        scaleMax: number,
        cr: number,
        cg: number,
        cb: number,
      ) => {
        let p = 0;
        for (let i = 0; i < hist.length; i++) {
          const x = rx0 + (rx1 - rx0) * (i / Math.max(hist.length - 1, 1));
          const val = Math.max(0, Math.min(1, getter(hist[i]) / scaleMax));
          const y = ry0 + (ry1 - ry0) * val;
          this.lineData[p++] = x;
          this.lineData[p++] = y + halfT;
          this.lineData[p++] = cr;
          this.lineData[p++] = cg;
          this.lineData[p++] = cb;
          this.lineData[p++] = 0.94;

          this.lineData[p++] = x;
          this.lineData[p++] = y - halfT;
          this.lineData[p++] = cr * 0.35;
          this.lineData[p++] = cg * 0.35;
          this.lineData[p++] = cb * 0.35;
          this.lineData[p++] = 0.45;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, p));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, hist.length * 2);
      };

      drawRibbon((pt) => pt.vaxPct, 100, 0.14, 0.96, 0.64);
      drawRibbon((pt) => pt.exposedPct, maxCurvePct, 1.0, 0.72, 0.18);
      drawRibbon((pt) => pt.infectedPct, maxCurvePct, 1.0, 0.2, 0.3);
    }

    // Pass 3: GPU Viral Transmission Packets streaming along active infected corridors
    const budget = tier === 'high' ? 1100 : tier === 'medium' ? 560 : 220;
    const spawnMult = tier === 'low' ? 0.25 : 0.8;

    if (!state.paused && state.status === 'running') {
      for (const edge of state.edges) {
        if (this.particles.length >= budget) break;
        const a = state.nodes[edge.from];
        const b = state.nodes[edge.to];
        if (a.quarantined || b.quarantined) continue;
        const flowAB = a.i + a.e * 0.4;
        const flowBA = b.i + b.e * 0.4;
        const dominant = Math.max(flowAB, flowBA);
        if (dominant > 0.04 && Math.random() < dominant * 1.45 * spawnMult) {
          const src = flowAB >= flowBA ? a : b;
          const dst = flowAB >= flowBA ? b : a;
          const pSrc = getNodeUv(src.u, src.v, isPortrait);
          const pDst = getNodeUv(dst.u, dst.v, isPortrait);
          const isInfected = src.i >= src.e;
          const travel = 0.65 + Math.random() * 0.5;
          this.particles.push({
            x: pSrc.u,
            y: pSrc.v,
            vx: (pDst.u - pSrc.u) / travel,
            vy: (pDst.v - pSrc.v) / travel,
            life: 0,
            maxLife: travel,
            size: (isInfected ? 5.5 : 4.2) + Math.random() * 3,
            r: 1.0,
            g: isInfected ? 0.22 : 0.72,
            b: isInfected ? 0.3 : 0.18,
          });
        }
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
      const alpha = Math.sin((pt.life / pt.maxLife) * Math.PI) * 0.95;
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
