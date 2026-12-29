/**
 * ER Triage — 4-Pass WebGL 2 AAA Medical Telemetry & Multi-Lead ECG Command Deck Renderer.
 *
 * Pass 1: Midnight Surgical Command Deck + 4 Volumetric ICU/Trauma Bay CRT Monitors with
 *         analytic P-QRS-T / V-Fib / Brady / Flatline ECG waveforms, sweeping phosphor head
 *         with exponential afterglow, live cyan SpO2 plethysmograph wave, perfusion thermal
 *         bezel glow, and 200J defibrillator electric plasma arc shader (GLSL ES 3.00).
 * Pass 2: Additive Glowing Hospital Golden-Hour Survival Index Ribbon in the lower strip.
 * Pass 3: Up to 1,500 GPU Airy-Disk Medical Telemetry Particles (O2 micro-bubbles, O-Neg blood
 *         perfusion droplets, golden Epinephrine surge sparks, and 200J Defib discharge arcs).
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import { BAY_COUNT, type CardiacRhythm, type ErState } from './er-triage';

export interface BayRect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** Bottom-up normalized UV [0..1]x[0..1] layouts shared 1:1 with HiDPI overlay & hit testing. */
export const LANDSCAPE_BAY_RECTS: readonly BayRect[] = [
  { x0: 0.032, x1: 0.486, y0: 0.59, y1: 0.915 },
  { x0: 0.514, x1: 0.968, y0: 0.59, y1: 0.915 },
  { x0: 0.032, x1: 0.486, y0: 0.235, y1: 0.56 },
  { x0: 0.514, x1: 0.968, y0: 0.235, y1: 0.56 },
];

export const PORTRAIT_BAY_RECTS: readonly BayRect[] = [
  { x0: 0.045, x1: 0.955, y0: 0.745, y1: 0.905 },
  { x0: 0.045, x1: 0.955, y0: 0.565, y1: 0.725 },
  { x0: 0.045, x1: 0.955, y0: 0.385, y1: 0.545 },
  { x0: 0.045, x1: 0.955, y0: 0.205, y1: 0.365 },
];

export const LANDSCAPE_RIBBON_RECT: BayRect = { x0: 0.032, x1: 0.968, y0: 0.042, y1: 0.195 };
export const PORTRAIT_RIBBON_RECT: BayRect = { x0: 0.045, x1: 0.955, y0: 0.04, y1: 0.175 };

export function getBayRects(isPortrait: boolean): readonly BayRect[] {
  return isPortrait ? PORTRAIT_BAY_RECTS : LANDSCAPE_BAY_RECTS;
}

export function getRibbonRect(isPortrait: boolean): BayRect {
  return isPortrait ? PORTRAIT_RIBBON_RECT : LANDSCAPE_RIBBON_RECT;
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

function rhythmToCode(r: CardiacRhythm): number {
  switch (r) {
    case 'sinus':
      return 0;
    case 'tachy':
      return 1;
    case 'vfib':
      return 2;
    case 'brady':
      return 3;
    case 'flatline':
      return 4;
  }
}

/* =========================== PASS 1: 4-BAY MULTI-LEAD ECG COMMAND DECK =========================== */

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
uniform int uSelectedBay;
uniform vec4 uBayRects[4];   // (x0, y0, x1, y1)
uniform vec4 uBayMeta[4];    // (occupied 0/1, stability 0..1, rhythmCode 0..4, shockFlash 0..1)
uniform vec4 uBayVitals[4];  // (hr bpm, spo2 0..1, sbp norm 0..1, ktas 1..4)
uniform vec4 uBayBoosts[4];  // (o2Active, bloodActive, epiActive, reserved)
uniform vec4 uRibbonRect;    // (x0, y0, x1, y1)
uniform float uAlertLevel;   // 0..1

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

// Authentic analytic P-QRS-T cardiac waveform (phase in [0, 1])
float pqrstWave(float ph) {
  float p = 0.11 * exp(-pow((ph - 0.16) / 0.042, 2.0));
  float q = -0.14 * exp(-pow((ph - 0.285) / 0.015, 2.0));
  float r = 0.88 * exp(-pow((ph - 0.32) / 0.014, 2.0));
  float s = -0.26 * exp(-pow((ph - 0.355) / 0.017, 2.0));
  float t = 0.24 * exp(-pow((ph - 0.56) / 0.068, 2.0));
  return p + q + r + s + t;
}

// Chaotic ventricular fibrillation (V-Fib) waveform
float vfibWave(float x, float t, float seed) {
  float a = sin(x * 38.0 + t * 11.0 + seed * 3.1) * 0.34;
  float b = sin(x * 71.0 - t * 17.0 + seed * 5.7) * 0.24;
  float c = cos(x * 113.0 + t * 23.0) * 0.14;
  float env = 0.65 + 0.35 * sin(x * 11.0 + t * 3.2);
  return (a + b + c) * env;
}

// Arterial SpO2 plethysmograph pulse wave with dicrotic notch
float plethWave(float ph) {
  float sys = 0.72 * exp(-pow((ph - 0.24) / 0.095, 2.0));
  float dic = 0.34 * exp(-pow((ph - 0.44) / 0.13, 2.0));
  return (sys + dic) * 0.75 - 0.18;
}

float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 uv = vUv;

  // Midnight surgical command deck backdrop
  vec2 ctr = uv - vec2(0.5, 0.55);
  float rDist = length(ctr * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
  vec3 col = mix(vec3(0.022, 0.052, 0.096), vec3(0.008, 0.016, 0.036), smoothstep(0.0, 0.95, rDist));

  // Subtle global millimeter telemetry grid
  vec2 gMinor = abs(fract(uv * vec2(48.0, 28.0)) - 0.5);
  float minorLine = smoothstep(0.47, 0.5, max(gMinor.x, gMinor.y));
  col += vec3(0.02, 0.06, 0.10) * minorLine * 0.35;

  // Alert peripheral vignette strobe when V-Fib / Code Blue active
  if (uAlertLevel > 0.01) {
    float edge = smoothstep(0.42, 0.92, rDist);
    float strobe = 0.55 + 0.45 * sin(uTime * 8.5);
    col += vec3(0.32, 0.03, 0.05) * edge * uAlertLevel * strobe * 0.55;
  }

  // Render 4 ICU/Trauma Bay CRT Modules
  for (int i = 0; i < 4; i++) {
    vec4 rc = uBayRects[i];
    vec2 center = 0.5 * (rc.xy + rc.zw);
    vec2 halfSz = 0.5 * (rc.zw - rc.xy);
    vec2 p = uv - center;
    float dBox = sdRoundRect(p, halfSz, 0.014);

    vec4 meta = uBayMeta[i];
    vec4 vit = uBayVitals[i];
    vec4 bst = uBayBoosts[i];
    bool occupied = meta.x > 0.5;
    float stab = meta.y;
    int rhythm = int(meta.z + 0.5);
    float shock = meta.w;
    bool selected = (i == uSelectedBay);

    // Status accent color
    vec3 statusCol = vec3(0.18, 0.42, 0.62); // empty standby blue
    if (occupied) {
      if (rhythm == 2 || rhythm == 4 || stab < 0.34) {
        statusCol = vec3(1.0, 0.22, 0.28); // Code Blue / V-Fib crimson
      } else if (stab < 0.62 || vit.w <= 2.1) {
        statusCol = vec3(1.0, 0.66, 0.18); // Emergent amber
      } else {
        statusCol = vec3(0.12, 0.94, 0.62); // Stabilizing emerald
      }
    }

    // Exterior bezel perfusion halo
    float halo = exp(-max(dBox, 0.0) * (selected ? 52.0 : 85.0));
    float pulseBoost = (occupied && (rhythm == 2 || stab < 0.34))
      ? (0.65 + 0.45 * sin(uTime * 10.0 + float(i)))
      : 0.65;
    col += statusCol * halo * (selected ? 0.55 : 0.24) * pulseBoost;

    if (dBox <= 0.002) {
      vec2 loc = (uv - rc.xy) / max(rc.zw - rc.xy, vec2(0.0001));

      // Interior dark medical CRT glass
      vec3 bayBg = mix(vec3(0.012, 0.028, 0.052), vec3(0.006, 0.014, 0.028), loc.y);
      // ECG graph paper inside the waveform region (left 70% of bay)
      vec2 ecgGrid = abs(fract(loc * vec2(20.0, 10.0)) - 0.5);
      float gFine = smoothstep(0.45, 0.5, max(ecgGrid.x, ecgGrid.y));
      vec2 ecgMajor = abs(fract(loc * vec2(4.0, 2.0)) - 0.5);
      float gBold = smoothstep(0.47, 0.5, max(ecgMajor.x, ecgMajor.y));
      bayBg += statusCol * (gFine * 0.045 + gBold * 0.09);

      // Active therapy corner tints
      if (bst.x > 0.5) {
        bayBg += vec3(0.0, 0.16, 0.24) * exp(-length(loc - vec2(0.18, 0.25)) * 2.4) * 0.55;
      }
      if (bst.y > 0.5) {
        bayBg += vec3(0.24, 0.04, 0.08) * exp(-length(loc - vec2(0.45, 0.25)) * 2.4) * 0.55;
      }
      if (bst.z > 0.5) {
        bayBg += vec3(0.24, 0.18, 0.02) * exp(-length(loc - vec2(0.65, 0.25)) * 2.4) * 0.55;
      }

      if (occupied) {
        // Waveform sweep zone: x in [0.03, 0.67], ECG y centered at 0.54, Pleth y centered at 0.27
        if (loc.x > 0.025 && loc.x < 0.68) {
          float wx = (loc.x - 0.025) / 0.655;
          float sweepSpeed = 0.26;
          float beamX = fract(uTime * sweepSpeed + float(i) * 0.23);
          float age = fract(beamX - wx); // 0 at leading head, ->1 oldest
          float trailFade = smoothstep(0.98, 0.88, age) * exp(-age * 1.45);
          // Erase narrow gap right ahead of sweeping CRT beam
          float eraseGap = smoothstep(0.0, 0.045, fract(wx - beamX));
          float vis = trailFade * eraseGap;

          float bpm = max(vit.x, 30.0);
          float cyclesPerScreen = clamp(bpm / 36.0, 1.2, 5.2);
          // Keep waveform stationary on screen as beam overwrites it
          float ecgVal = 0.0;
          if (rhythm == 2) {
            ecgVal = vfibWave(wx, uTime * 0.7, float(i));
          } else if (rhythm == 4) {
            ecgVal = 0.0;
          } else {
            float ph = fract(wx * cyclesPerScreen + float(i) * 0.17);
            ecgVal = pqrstWave(ph);
          }

          float ecgY = 0.51 + ecgVal * 0.24;
          float distEcg = abs(loc.y - ecgY);
          float coreLine = exp(-distEcg * 145.0);
          float glowLine = exp(-distEcg * 26.0);
          vec3 ecgCol = (rhythm == 2 || rhythm == 4)
            ? vec3(1.0, 0.22, 0.26)
            : (rhythm == 1 ? vec3(1.0, 0.78, 0.22) : vec3(0.14, 1.0, 0.62));

          bayBg += ecgCol * (coreLine * 1.55 + glowLine * 0.45) * vis;

          // Bright white-hot CRT sweep head dot
          float headDist = length(vec2((wx - beamX) * 1.8, (loc.y - ecgY) * 1.2));
          bayBg += (ecgCol + vec3(0.65)) * exp(-headDist * 45.0) * 1.25;

          // Secondary Cyan SpO2 Plethysmograph trace (when not flatline)
          if (rhythm != 4) {
            float plethAmp = mix(0.03, 0.10, clamp((vit.y - 0.65) / 0.35, 0.0, 1.0));
            float pVal = (rhythm == 2)
              ? sin(wx * 26.0 + uTime * 5.0) * 0.22
              : plethWave(fract(wx * cyclesPerScreen - 0.12 + float(i) * 0.17));
            float plethY = 0.25 + pVal * plethAmp * 1.6;
            float distPleth = abs(loc.y - plethY);
            vec3 plethCol = vec3(0.12, 0.86, 1.0);
            bayBg += plethCol * (exp(-distPleth * 165.0) * 1.1 + exp(-distPleth * 30.0) * 0.32) * vis;
          }
        }

        // Right-side dark glass telemetry readout backing (guarantees crisp vital legibility)
        float rightMask = smoothstep(0.66, 0.70, loc.x);
        bayBg = mix(bayBg, vec3(0.006, 0.015, 0.032), rightMask * 0.86);

        // Defibrillator 200J Electric Plasma Arc VFX
        if (shock > 0.01) {
          float boltY = 0.50 + 0.16 * sin(loc.x * 26.0 + uTime * 55.0) * sin(loc.x * 11.0 - uTime * 38.0);
          float boltD = abs(loc.y - boltY);
          float arc = exp(-boltD * 58.0) * 2.2 + exp(-boltD * 14.0) * 0.8;
          vec3 arcCol = vec3(0.45, 0.94, 1.0);
          bayBg += arcCol * arc * shock;
          bayBg += vec3(0.28, 0.72, 1.0) * shock * 0.35;
        }
      } else {
        // Standby bay subtle crosshair scan
        float scan = exp(-abs(loc.x - fract(uTime * 0.18 + float(i) * 0.3)) * 18.0);
        bayBg += vec3(0.08, 0.22, 0.34) * scan * 0.28;
      }

      // Crisp inner bezel frame
      float border = smoothstep(-0.0055, -0.0005, dBox);
      bayBg = mix(bayBg, statusCol * (selected ? 1.35 : 0.75), border * 0.88);
      col = mix(col, bayBg, smoothstep(0.002, -0.001, dBox));
    }
  }

  // Lower Hospital Golden-Hour Survival Index Strip
  vec2 rCenter = 0.5 * (uRibbonRect.xy + uRibbonRect.zw);
  vec2 rHalf = 0.5 * (uRibbonRect.zw - uRibbonRect.xy);
  float dRib = sdRoundRect(uv - rCenter, rHalf, 0.012);
  if (dRib <= 0.002) {
    vec2 rLoc = (uv - uRibbonRect.xy) / max(uRibbonRect.zw - uRibbonRect.xy, vec2(0.0001));
    vec3 ribBg = vec3(0.008, 0.018, 0.036);
    vec2 rg = abs(fract(rLoc * vec2(24.0, 4.0)) - 0.5);
    ribBg += vec3(0.02, 0.07, 0.12) * smoothstep(0.46, 0.5, max(rg.x, rg.y)) * 0.6;
    // Critical 40% danger threshold rail
    float dangerLine = exp(-abs(rLoc.y - 0.40) * 140.0);
    ribBg += vec3(0.85, 0.18, 0.24) * dangerLine * 0.35;
    float rBorder = smoothstep(-0.004, -0.0005, dRib);
    ribBg = mix(ribBg, vec3(0.18, 0.42, 0.62), rBorder * 0.65);
    col = mix(col, ribBg, smoothstep(0.002, -0.001, dRib));
  }

  // Filmic ACES-inspired subtle highlight compression
  col = col / (1.0 + col * 0.22);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: GOLDEN-HOUR SURVIVAL RIBBON =========================== */

const RIBBON_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aCol;
out vec3 vCol;
void main() {
  vCol = aCol;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}
`;

const RIBBON_FS = `#version 300 es
precision mediump float;
in vec3 vCol;
out vec4 fragColor;
void main() {
  fragColor = vec4(vCol, 0.92);
}
`;

/* =========================== PASS 3: GPU AIRY-DISK TELEMETRY PARTICLES =========================== */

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
  float core = exp(-r2 * 5.2);
  float halo = exp(-r2 * 1.9) * 0.45;
  fragColor = vec4(vCol.rgb * (core + halo), vCol.a * (core + halo));
}
`;

interface TelemetryParticle {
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

const MAX_PARTICLES = 1500;

export class ErTriageRenderer {
  private gl: WebGL2RenderingContext;
  private pass1Prog: WebGLProgram;
  private ribbonProg: WebGLProgram;
  private particleProg: WebGLProgram;

  private quadVao: WebGLVertexArrayObject;
  private quadBuf: WebGLBuffer;

  private ribbonVao: WebGLVertexArrayObject;
  private ribbonBuf: WebGLBuffer;
  private ribbonData = new Float32Array(256 * 5);

  private particleVao: WebGLVertexArrayObject;
  private particleBuf: WebGLBuffer;
  private particleData = new Float32Array(MAX_PARTICLES * 7);
  private particles: TelemetryParticle[] = [];

  private uRes: WebGLUniformLocation | null;
  private uTime: WebGLUniformLocation | null;
  private uSelectedBay: WebGLUniformLocation | null;
  private uBayRects: WebGLUniformLocation | null;
  private uBayMeta: WebGLUniformLocation | null;
  private uBayVitals: WebGLUniformLocation | null;
  private uBayBoosts: WebGLUniformLocation | null;
  private uRibbonRect: WebGLUniformLocation | null;
  private uAlertLevel: WebGLUniformLocation | null;

  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL2 unavailable');
    }
    this.gl = gl;

    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, RIBBON_VS, RIBBON_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    if (!p1 || !p2 || !p3) {
      throw new Error('Failed to compile ER Triage WebGL2 shaders');
    }
    this.pass1Prog = p1;
    this.ribbonProg = p2;
    this.particleProg = p3;

    this.uRes = gl.getUniformLocation(p1, 'uRes');
    this.uTime = gl.getUniformLocation(p1, 'uTime');
    this.uSelectedBay = gl.getUniformLocation(p1, 'uSelectedBay');
    this.uBayRects = gl.getUniformLocation(p1, 'uBayRects');
    this.uBayMeta = gl.getUniformLocation(p1, 'uBayMeta');
    this.uBayVitals = gl.getUniformLocation(p1, 'uBayVitals');
    this.uBayBoosts = gl.getUniformLocation(p1, 'uBayBoosts');
    this.uRibbonRect = gl.getUniformLocation(p1, 'uRibbonRect');
    this.uAlertLevel = gl.getUniformLocation(p1, 'uAlertLevel');

    // Fullscreen quad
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

    // Ribbon VAO
    this.ribbonVao = gl.createVertexArray()!;
    this.ribbonBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.ribbonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);

    // Particle VAO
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

  /** Burst GPU telemetry particles inside a bay when player triggers Defib / O2 / Blood / Epi. */
  public emitBurst(
    bayIndex: number,
    kind: 'defib' | 'oxygen' | 'blood' | 'epi' | 'stabilized',
    isPortrait: boolean,
  ): void {
    const rect = getBayRects(isPortrait)[bayIndex];
    if (!rect) return;
    const cx = 0.5 * (rect.x0 + rect.x1);
    const cy = 0.5 * (rect.y0 + rect.y1);
    const count = kind === 'defib' ? 95 : kind === 'stabilized' ? 75 : 48;

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const spd = (kind === 'defib' ? 0.24 : 0.14) * (0.4 + Math.random() * 0.9);
      let r = 0.2;
      let g = 0.9;
      let b = 1.0;
      if (kind === 'blood') {
        r = 1.0;
        g = 0.22;
        b = 0.32;
      } else if (kind === 'epi') {
        r = 1.0;
        g = 0.82;
        b = 0.22;
      } else if (kind === 'stabilized') {
        r = 0.18;
        g = 1.0;
        b = 0.65;
      } else if (kind === 'defib') {
        r = 0.65;
        g = 0.95;
        b = 1.0;
      }
      this.particles.push({
        x: cx + (Math.random() - 0.5) * (rect.x1 - rect.x0) * 0.5,
        y: cy + (Math.random() - 0.5) * (rect.y1 - rect.y0) * 0.4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.75,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.55,
        size: kind === 'defib' ? 7 + Math.random() * 8 : 5 + Math.random() * 6,
        r,
        g,
        b,
      });
    }
  }

  public render(
    state: ErState,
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

    const bayRects = getBayRects(isPortrait);
    const ribbonRect = getRibbonRect(isPortrait);

    // Pack bay uniforms
    const rectArr = new Float32Array(16);
    const metaArr = new Float32Array(16);
    const vitArr = new Float32Array(16);
    const boostArr = new Float32Array(16);

    for (let i = 0; i < BAY_COUNT; i++) {
      const rc = bayRects[i];
      rectArr[i * 4 + 0] = rc.x0;
      rectArr[i * 4 + 1] = rc.y0;
      rectArr[i * 4 + 2] = rc.x1;
      rectArr[i * 4 + 3] = rc.y1;

      const p = state.bays[i];
      if (p) {
        metaArr[i * 4 + 0] = 1;
        metaArr[i * 4 + 1] = p.stability / 100;
        metaArr[i * 4 + 2] = rhythmToCode(p.rhythm);
        metaArr[i * 4 + 3] = p.shockFlash;

        vitArr[i * 4 + 0] = p.hr;
        vitArr[i * 4 + 1] = p.spo2 / 100;
        vitArr[i * 4 + 2] = p.sbp / 130;
        vitArr[i * 4 + 3] = p.ktas;

        boostArr[i * 4 + 0] = p.oxygenBoostTimer > 0 ? 1 : 0;
        boostArr[i * 4 + 1] = p.bloodBoostTimer > 0 ? 1 : 0;
        boostArr[i * 4 + 2] = p.epiBoostTimer > 0 ? 1 : 0;
        boostArr[i * 4 + 3] = 0;
      }
    }

    const alertLevel =
      state.alertCode === 'vfib' ? 1.0 : state.alertCode === 'code-blue' ? 0.72 : 0.0;

    // Pass 1: 4-Bay Multi-Lead ECG & Telemetry Deck
    gl.disable(gl.BLEND);
    gl.useProgram(this.pass1Prog);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uTime, state.timeSec);
    gl.uniform1i(this.uSelectedBay, state.selectedBay);
    gl.uniform4fv(this.uBayRects, rectArr);
    gl.uniform4fv(this.uBayMeta, metaArr);
    gl.uniform4fv(this.uBayVitals, vitArr);
    gl.uniform4fv(this.uBayBoosts, boostArr);
    gl.uniform4f(
      this.uRibbonRect,
      ribbonRect.x0,
      ribbonRect.y0,
      ribbonRect.x1,
      ribbonRect.y1,
    );
    gl.uniform1f(this.uAlertLevel, alertLevel);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2: Hospital Golden-Hour Survival Index Ribbon (Additive Triangle Strip)
    const hist = state.survivalHistory;
    if (hist.length >= 2) {
      let ptr = 0;
      const xPad = 0.02;
      const rx0 = ribbonRect.x0 + xPad;
      const rx1 = ribbonRect.x1 - xPad;
      const ry0 = ribbonRect.y0 + 0.015;
      const ry1 = ribbonRect.y1 - 0.022;
      const halfThick = isPortrait ? 0.0045 : 0.0055;

      for (let i = 0; i < hist.length; i++) {
        const t = i / (hist.length - 1);
        const val = Math.max(0, Math.min(1, hist[i] / 100));
        const x = rx0 + (rx1 - rx0) * t;
        const y = ry0 + (ry1 - ry0) * val;
        const r = val < 0.45 ? 1.0 : val < 0.7 ? 1.0 : 0.14;
        const g = val < 0.45 ? 0.24 : val < 0.7 ? 0.72 : 0.96;
        const b = val < 0.45 ? 0.3 : val < 0.7 ? 0.2 : 0.65;

        this.ribbonData[ptr++] = x;
        this.ribbonData[ptr++] = y + halfThick;
        this.ribbonData[ptr++] = r;
        this.ribbonData[ptr++] = g;
        this.ribbonData[ptr++] = b;

        this.ribbonData[ptr++] = x;
        this.ribbonData[ptr++] = y - halfThick;
        this.ribbonData[ptr++] = r * 0.4;
        this.ribbonData[ptr++] = g * 0.4;
        this.ribbonData[ptr++] = b * 0.4;
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.ribbonProg);
      gl.bindVertexArray(this.ribbonVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ribbonData.subarray(0, ptr));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, hist.length * 2);
    }

    // Pass 3: Continuous Ambient Therapy + Discharge Particles
    const budget = tier === 'high' ? 1200 : tier === 'medium' ? 600 : 240;
    const spawnChance = tier === 'low' ? 0.25 : 0.75;

    for (let i = 0; i < BAY_COUNT; i++) {
      const p = state.bays[i];
      if (!p) continue;
      const rc = bayRects[i];
      if (this.particles.length < budget && Math.random() < spawnChance) {
        if (p.oxygenBoostTimer > 0) {
          this.particles.push({
            x: rc.x0 + 0.03 + Math.random() * (rc.x1 - rc.x0) * 0.55,
            y: rc.y0 + 0.02,
            vx: (Math.random() - 0.5) * 0.02,
            vy: 0.06 + Math.random() * 0.08,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.6,
            size: 4 + Math.random() * 4,
            r: 0.14,
            g: 0.9,
            b: 1.0,
          });
        } else if (p.bloodBoostTimer > 0) {
          this.particles.push({
            x: rc.x0 + 0.03 + Math.random() * (rc.x1 - rc.x0) * 0.55,
            y: rc.y1 - 0.02,
            vx: (Math.random() - 0.5) * 0.02,
            vy: -(0.06 + Math.random() * 0.08),
            life: 0,
            maxLife: 0.8 + Math.random() * 0.5,
            size: 4.5 + Math.random() * 4,
            r: 1.0,
            g: 0.22,
            b: 0.34,
          });
        } else if (p.rhythm === 'vfib') {
          this.particles.push({
            x: rc.x0 + 0.04 + Math.random() * (rc.x1 - rc.x0) * 0.58,
            y: 0.5 * (rc.y0 + rc.y1) + (Math.random() - 0.5) * 0.08,
            vx: (Math.random() - 0.5) * 0.09,
            vy: (Math.random() - 0.5) * 0.09,
            life: 0,
            maxLife: 0.35 + Math.random() * 0.35,
            size: 5 + Math.random() * 5,
            r: 1.0,
            g: 0.24,
            b: 0.28,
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
