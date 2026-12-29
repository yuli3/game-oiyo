/**
 * Phantom Jam — 4-Pass WebGL 2 AAA Midnight Aerial Expressway VFX Renderer (Zero Three.js).
 *
 * Pass 1: Midnight aerial city grid + 3-lane circular expressway asphalt deck + glowing dashed
 *         lane dividers + smooth 36-sector velocity/brake shockwave heatmap + center telemetry core.
 * Pass 2: Additive volumetric headlight cones + long-exposure crimson brake-light / cyan AV trails.
 * Pass 3: Up to 1,400 GPU Airy-disk particles (slipstream motes, crimson jam-wave sparks, and
 *         pulsing cyan V2X LiDAR halos around Autonomous Pacemaker vehicles).
 * Pass 4: Procedural top-down illuminated vehicles (windshield sheen, twin headlights, flaring
 *         crimson brake taillights, and glowing electric-cyan AV roof LiDAR beacons).
 */

import type { ResolvedQualityTier } from './engine/quality-tier';
import {
  RING_LENGTH_M,
  SECTOR_COUNT,
  vehicleToWorld,
  type JamState,
} from './phantom-jam';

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

export function computeHighwayScale(width: number, height: number): { scaleX: number; scaleY: number } {
  const aspect = width / Math.max(1, height);
  const worldR = 0.94;
  return aspect >= 1
    ? { scaleX: worldR * aspect, scaleY: worldR }
    : { scaleX: worldR, scaleY: worldR / aspect };
}

/* =========================== PASS 1: AERIAL EXPRESSWAY & HEATMAP =========================== */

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
uniform float uFlowNorm;
uniform float uSectorSpeeds[36];
uniform float uSectorBraking[36];

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float sampleSector(float arr[36], float angle) {
  float norm = mod(angle + TAU, TAU) / TAU;
  float f = norm * 36.0;
  int i0 = int(floor(f)) % 36;
  int i1 = (i0 + 1) % 36;
  float frac = fract(f);
  return mix(arr[i0], arr[i1], frac);
}

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uScale;
  float r = length(p);
  float theta = atan(p.y, p.x);

  // 1. Midnight Aerial Metropolitan Grid Backdrop
  vec3 col = vec3(0.011, 0.017, 0.031);
  vec2 cityUv = p * 9.5;
  vec2 cell = floor(cityUv);
  vec2 f = fract(cityUv);
  vec2 roadLine = abs(f - 0.5);
  float street = smoothstep(0.45, 0.495, max(roadLine.x, roadLine.y));
  col += vec3(0.025, 0.045, 0.075) * street * 0.55;

  // Tiny shimmering metropolitan skyscraper lights outside the expressway deck
  if (r > 0.84 || r < 0.42) {
    vec2 winUv = p * 44.0;
    vec2 wCell = floor(winUv);
    float rnd = hash21(wCell);
    if (rnd > 0.87 && max(roadLine.x, roadLine.y) < 0.42) {
      vec2 wf = fract(winUv) - 0.5;
      float glow = exp(-dot(wf, wf) * 18.0) * smoothstep(0.87, 0.99, rnd);
      vec3 winTint = mix(vec3(0.32, 0.72, 1.0), vec3(1.0, 0.76, 0.36), hash21(wCell + 9.2));
      col += winTint * glow * 0.35 * smoothstep(0.38, 0.42, abs(r - 0.64));
    }
  }

  // Sample smooth 36-sector highway speed & crimson brake shockwave intensity
  float secSpd = sampleSector(uSectorSpeeds, theta);
  float secBrk = sampleSector(uSectorBraking, theta);

  // Heatmap color: vibrant emerald/cyan (free-flow > 72%) -> amber -> pulsing crimson (phantom jam!)
  vec3 flowCol = mix(vec3(1.0, 0.14, 0.24), vec3(1.0, 0.68, 0.16), smoothstep(0.22, 0.56, secSpd));
  flowCol = mix(flowCol, vec3(0.10, 0.94, 0.78), smoothstep(0.56, 0.78, secSpd));
  flowCol = mix(flowCol, vec3(1.0, 0.12, 0.22), clamp(secBrk * 1.15, 0.0, 1.0));
  float jamPulse = 0.78 + 0.22 * sin(uTime * 8.0 - theta * 4.0);

  // 2. 3-Lane Circular Expressway Deck (r in [0.48..0.80])
  float deckInner = 0.485;
  float deckOuter = 0.795;
  if (r >= deckInner - 0.07 && r <= deckOuter + 0.07) {
    // Soft ambient underglow around expressway edges tinted by live traffic speed
    float distDeck = max(0.0, max(deckInner - r, r - deckOuter));
    float underglow = exp(-distDeck * 32.0);
    col += flowCol * underglow * (0.28 + secBrk * 0.45 * jamPulse);

    if (r >= deckInner && r <= deckOuter) {
      // Dark wet-asphalt deck base with subtle speed-heatmap surface sheen
      float grain = hash21(floor(p * 180.0)) * 0.02;
      vec3 asphalt = vec3(0.036, 0.044, 0.062) + grain;
      asphalt += flowCol * (0.14 + secBrk * 0.38 * jamPulse);

      // Dashed reflective lane dividers at r = 0.59 and r = 0.69
      float dash = step(0.42, fract((theta + PI) * 14.0));
      float div1 = exp(-abs(r - 0.59) * 320.0) * dash;
      float div2 = exp(-abs(r - 0.69) * 320.0) * dash;
      asphalt += vec3(0.75, 0.88, 1.0) * (div1 + div2) * 0.58;

      // Subtle directional flow chevrons embedded in center lane
      float chev = exp(-abs(r - 0.64) * 120.0) * exp(-abs(fract((theta + PI) * 6.0 - uTime * 0.18) - 0.5) * 40.0);
      asphalt += flowCol * chev * 0.22;

      col = asphalt;
    }

    // Illuminated concrete inner & outer highway guardrails
    float railIn = exp(-abs(r - deckInner) * 260.0);
    float railOut = exp(-abs(r - deckOuter) * 260.0);
    col += mix(vec3(0.45, 0.88, 1.0), flowCol, 0.55) * (railIn + railOut) * 0.95;
  }

  // 3. Center Holographic Traffic Command Core (r < 0.38)
  if (r < 0.40) {
    vec3 coreTint = mix(vec3(1.0, 0.24, 0.32), vec3(0.16, 0.94, 0.78), uFlowNorm);
    float coreRing = exp(-abs(r - 0.34) * 180.0);
    float innerRing = exp(-abs(r - 0.28) * 240.0) * 0.35;
    float radialGlow = exp(-r * 5.2) * 0.22;
    col += coreTint * (coreRing * 0.72 + innerRing + radialGlow);
  }

  col = acesTone(col);
  fragColor = vec4(col, 1.0);
}
`;

/* =========================== PASS 2: HEADLIGHT CONES & LIGHT TRAILS =========================== */

const LIGHT_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aColor;

uniform vec2 uInvScale;
out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = vec4(aPos * uInvScale, 0.0, 1.0);
}
`;

const LIGHT_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  fragColor = vec4(vColor.rgb * vColor.a, vColor.a);
}
`;

/* =========================== PASS 3: SLIPSTREAM & V2X LIDAR PARTICLES =========================== */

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
  float core = exp(-d * d * 7.5);
  float halo = smoothstep(1.0, 0.0, d) * 0.36;
  float lum = core + halo;
  fragColor = vec4(vColor.rgb * lum * vColor.a, lum * vColor.a);
}
`;

/* =========================== PASS 4: STYLIZED TOP-DOWN VEHICLES =========================== */

const CAR_VS = `#version 300 es
layout(location = 0) in vec2 aQuad;     // [-1..1]
layout(location = 1) in vec2 aCenter;
layout(location = 2) in float aHeading;
layout(location = 3) in vec4 aFlags;    // (isAv, braking01, speed01, pulse)

uniform vec2 uInvScale;
out vec2 vLocal;
out vec4 vFlags;

void main() {
  vLocal = aQuad;
  vFlags = aFlags;
  // Car box half-dimensions (length along +X = 0.030, width along Y = 0.0155)
  vec2 local = vec2(aQuad.x * 0.032, aQuad.y * 0.018);
  float c = cos(aHeading);
  float s = sin(aHeading);
  vec2 world = aCenter + vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  gl_Position = vec4(world * uInvScale, 0.0, 1.0);
}
`;

const CAR_FS = `#version 300 es
precision highp float;

in vec2 vLocal;
in vec4 vFlags;
out vec4 fragColor;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float isAv = vFlags.x;
  float braking = vFlags.y;
  float speedNorm = vFlags.z;
  float pulse = vFlags.w;

  // Sleek top-down chassis SDF inside [-0.72..0.72] x [-0.54..0.54]
  float dBody = sdRoundBox(vLocal, vec2(0.68, 0.50), 0.16);
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // Soft neon halo for AV Pacemakers or hard-braking vehicles
  if (isAv > 0.5) {
    float avRing = exp(-abs(length(vLocal * vec2(1.0, 1.15)) - (0.78 + 0.14 * pulse)) * 18.0);
    col += vec3(0.18, 0.96, 1.0) * avRing * 1.15;
    alpha = max(alpha, avRing * 0.85);
  }

  // Twin rear crimson brake taillight flares (vLocal.x near -0.68)
  vec2 tailL = vLocal - vec2(-0.68, 0.30);
  vec2 tailR = vLocal - vec2(-0.68, -0.30);
  float tailGlow = (exp(-dot(tailL, tailL) * 28.0) + exp(-dot(tailR, tailR) * 28.0)) * (0.35 + braking * 1.65);
  col += vec3(1.0, 0.12, 0.22) * tailGlow;
  alpha = max(alpha, clamp(tailGlow * 0.9, 0.0, 1.0));

  // Twin front headlight glints (vLocal.x near +0.68)
  vec2 headL = vLocal - vec2(0.68, 0.28);
  vec2 headR = vLocal - vec2(0.68, -0.28);
  float headGlow = (exp(-dot(headL, headL) * 32.0) + exp(-dot(headR, headR) * 32.0)) * 0.95;
  vec3 headCol = isAv > 0.5 ? vec3(0.45, 0.98, 1.0) : vec3(1.0, 0.95, 0.82);
  col += headCol * headGlow;
  alpha = max(alpha, clamp(headGlow * 0.85, 0.0, 1.0));

  if (dBody < 0.04) {
    float mask = smoothstep(0.04, -0.04, dBody);
    vec3 bodyBase = isAv > 0.5
      ? vec3(0.12, 0.82, 0.96)
      : mix(vec3(0.82, 0.32, 0.34), vec3(0.76, 0.84, 0.94), speedNorm);
    // Darker tinted cabin windshield & roof glass
    float cabin = smoothstep(0.05, -0.05, sdRoundBox(vLocal - vec2(0.04, 0.0), vec2(0.32, 0.33), 0.10));
    vec3 paint = mix(bodyBase, vec3(0.08, 0.14, 0.24), cabin * 0.72);
    // Autonomous Pacemaker glowing roof LiDAR beacon
    if (isAv > 0.5) {
      float lidar = exp(-dot(vLocal, vLocal) * 42.0);
      paint += vec3(0.75, 1.0, 1.0) * lidar * (1.2 + 0.5 * pulse);
    }
    col = mix(col, paint, mask);
    alpha = max(alpha, mask);
  }

  if (alpha < 0.01) discard;
  fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

const MAX_LIGHT_VERTS = 64 * 12; // 64 cars * (6 headlight verts + 6 trail verts)
const MAX_PARTICLES = 1200;
const MAX_CARS = 64;

export class PhantomJamRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;

  private readonly progPass1: WebGLProgram;
  private readonly progLight: WebGLProgram;
  private readonly progParticle: WebGLProgram;
  private readonly progCar: WebGLProgram;

  private readonly vaoQuad: WebGLVertexArrayObject;
  private readonly vaoLight: WebGLVertexArrayObject;
  private readonly vboLight: WebGLBuffer;
  private readonly lightBuf = new Float32Array(MAX_LIGHT_VERTS * 6);

  private readonly vaoParticle: WebGLVertexArrayObject;
  private readonly vboParticle: WebGLBuffer;
  private readonly particleBuf = new Float32Array(MAX_PARTICLES * 7);
  private readonly ambientSeeds = new Float32Array(900 * 4);

  private readonly vaoCar: WebGLVertexArrayObject;
  private readonly vboCar: WebGLBuffer;
  private readonly carBuf = new Float32Array(MAX_CARS * 6 * 9);

  private tier: ResolvedQualityTier = 'high';
  private dpr = 1;
  private animTime = 0;

  private constructor(
    gl: WebGL2RenderingContext,
    canvas: HTMLCanvasElement,
    progPass1: WebGLProgram,
    progLight: WebGLProgram,
    progParticle: WebGLProgram,
    progCar: WebGLProgram,
  ) {
    this.gl = gl;
    this.canvas = canvas;
    this.progPass1 = progPass1;
    this.progLight = progLight;
    this.progParticle = progParticle;
    this.progCar = progCar;

    // Pass 1 Quad
    this.vaoQuad = gl.createVertexArray()!;
    gl.bindVertexArray(this.vaoQuad);
    const qb = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Pass 2 Lights (stride 6 floats: x, y, r, g, b, a)
    this.vaoLight = gl.createVertexArray()!;
    this.vboLight = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoLight);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboLight);
    gl.bufferData(gl.ARRAY_BUFFER, this.lightBuf.byteLength, gl.DYNAMIC_DRAW);
    const lStride = 6 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, lStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, lStride, 8);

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

    // Pass 4 Cars (stride 9 floats: qx, qy, cx, cy, heading, isAv, braking, speed01, pulse)
    this.vaoCar = gl.createVertexArray()!;
    this.vboCar = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoCar);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboCar);
    gl.bufferData(gl.ARRAY_BUFFER, this.carBuf.byteLength, gl.DYNAMIC_DRAW);
    const cStride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, cStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, cStride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, cStride, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, cStride, 20);

    gl.bindVertexArray(null);

    let seed = 0x1337c0de;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 900; i += 1) {
      this.ambientSeeds[i * 4] = rand();            // angle norm 0..1
      this.ambientSeeds[i * 4 + 1] = rand();        // radial slot 0..1
      this.ambientSeeds[i * 4 + 2] = 0.4 + rand() * 0.9; // speed
      this.ambientSeeds[i * 4 + 3] = rand();        // phase
    }
  }

  static create(canvas: HTMLCanvasElement): PhantomJamRenderer | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const p1 = linkProgram(gl, PASS1_VS, PASS1_FS);
    const p2 = linkProgram(gl, LIGHT_VS, LIGHT_FS);
    const p3 = linkProgram(gl, PARTICLE_VS, PARTICLE_FS);
    const p4 = linkProgram(gl, CAR_VS, CAR_FS);
    if (!p1 || !p2 || !p3 || !p4) return null;
    return new PhantomJamRenderer(gl, canvas, p1, p2, p3, p4);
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

  render(state: JamState, dt: number): void {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w < 2 || h < 2) return;

    this.animTime += dt;
    const { scaleX, scaleY } = computeHighwayScale(w, h);
    const invScaleX = 1 / scaleX;
    const invScaleY = 1 / scaleY;
    const vLimitMs = Math.max(5, state.speedLimitKmh / 3.6);

    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);

    /* ---------- PASS 1: Midnight Aerial City + 3-Lane Expressway + Live Velocity Heatmap ---------- */
    gl.disable(gl.BLEND);
    gl.useProgram(this.progPass1);
    gl.uniform2f(gl.getUniformLocation(this.progPass1, 'uScale'), scaleX, scaleY);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uTime'), this.animTime);
    gl.uniform1f(gl.getUniformLocation(this.progPass1, 'uFlowNorm'), state.flowScore / 100);
    gl.uniform1fv(gl.getUniformLocation(this.progPass1, 'uSectorSpeeds'), state.sectorSpeeds);
    gl.uniform1fv(gl.getUniformLocation(this.progPass1, 'uSectorBraking'), state.sectorBraking);

    gl.bindVertexArray(this.vaoQuad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* ---------- PASS 2: Headlight Cones & Long-Exposure Crimson/Cyan Light Trails (Additive) ---------- */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    let lIdx = 0;
    let lVerts = 0;
    const pushTri = (
      x0: number, y0: number, r0: number, g0: number, b0: number, a0: number,
      x1: number, y1: number, r1: number, g1: number, b1: number, a1: number,
      x2: number, y2: number, r2: number, g2: number, b2: number, a2: number,
    ) => {
      if (lVerts + 3 > MAX_LIGHT_VERTS) return;
      this.lightBuf[lIdx++] = x0; this.lightBuf[lIdx++] = y0; this.lightBuf[lIdx++] = r0; this.lightBuf[lIdx++] = g0; this.lightBuf[lIdx++] = b0; this.lightBuf[lIdx++] = a0;
      this.lightBuf[lIdx++] = x1; this.lightBuf[lIdx++] = y1; this.lightBuf[lIdx++] = r1; this.lightBuf[lIdx++] = g1; this.lightBuf[lIdx++] = b1; this.lightBuf[lIdx++] = a1;
      this.lightBuf[lIdx++] = x2; this.lightBuf[lIdx++] = y2; this.lightBuf[lIdx++] = r2; this.lightBuf[lIdx++] = g2; this.lightBuf[lIdx++] = b2; this.lightBuf[lIdx++] = a2;
      lVerts += 3;
    };

    const carCount = Math.min(MAX_CARS, state.vehicles.length);
    for (let i = 0; i < carCount; i += 1) {
      const car = state.vehicles[i];
      const pos = vehicleToWorld(car);
      const fx = Math.cos(pos.heading);
      const fy = Math.sin(pos.heading);
      const rx = -fy;
      const ry = fx;
      const spdNorm = Math.min(1, car.v / vLimitMs);
      const braking = car.acc < -1.0 || car.brakeTapTimer > 0 ? 1 : car.v * 3.6 < 30 ? 0.82 : 0;

      // 1. Forward volumetric headlight fan cone
      const coneLen = car.isAv ? 0.115 : 0.082;
      const coneW = car.isAv ? 0.044 : 0.032;
      const hr = car.isAv ? 0.22 : 1.0;
      const hg = car.isAv ? 0.96 : 0.92;
      const hb = car.isAv ? 1.0 : 0.72;
      const ha = car.isAv ? 0.42 : 0.26;
      const noseX = pos.x + fx * 0.02;
      const noseY = pos.y + fy * 0.02;
      pushTri(
        noseX, noseY, hr, hg, hb, ha,
        noseX + fx * coneLen + rx * coneW, noseY + fy * coneLen + ry * coneW, hr, hg, hb, 0.0,
        noseX + fx * coneLen - rx * coneW, noseY + fy * coneLen - ry * coneW, hr, hg, hb, 0.0,
      );

      // 2. Long-exposure highway rear light trail (crimson brake streak or cyan/emerald cruise streak!)
      const trailLen = 0.045 + spdNorm * 0.095 + braking * 0.05;
      const trailW = 0.014 + braking * 0.008;
      const tr = braking > 0.3 ? 1.0 : car.isAv ? 0.18 : 0.16;
      const tg = braking > 0.3 ? 0.14 : car.isAv ? 0.94 : 0.86;
      const tb = braking > 0.3 ? 0.22 : car.isAv ? 1.0 : 0.76;
      const ta = braking > 0.3 ? 0.65 : car.isAv ? 0.52 : 0.28;
      const tailX = pos.x - fx * 0.022;
      const tailY = pos.y - fy * 0.022;
      const endX = tailX - fx * trailLen;
      const endY = tailY - fy * trailLen;
      pushTri(
        tailX + rx * trailW * 0.7, tailY + ry * trailW * 0.7, tr, tg, tb, ta,
        tailX - rx * trailW * 0.7, tailY - ry * trailW * 0.7, tr, tg, tb, ta,
        endX, endY, tr, tg, tb, 0.0,
      );
    }

    gl.useProgram(this.progLight);
    gl.uniform2f(gl.getUniformLocation(this.progLight, 'uInvScale'), invScaleX, invScaleY);
    gl.bindVertexArray(this.vaoLight);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboLight);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lightBuf.subarray(0, lIdx));
    gl.drawArrays(gl.TRIANGLES, 0, lVerts);

    /* ---------- PASS 3: GPU Airy-Disk Slipstream & AV V2X Sensor Particles ---------- */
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

    // 1. Expanding V2X Autonomous LiDAR pulse ring dots around every AV Pacemaker
    for (let i = 0; i < carCount; i += 1) {
      const car = state.vehicles[i];
      if (!car.isAv) continue;
      const pos = vehicleToWorld(car);
      const pulse = (this.animTime * 0.85 + i * 0.37) % 1;
      const rad = 0.032 + pulse * 0.095;
      for (let k = 0; k < 16; k += 1) {
        const ang = (k / 16) * Math.PI * 2 + this.animTime * 0.6;
        pushPt(
          pos.x + Math.cos(ang) * rad,
          pos.y + Math.sin(ang) * rad,
          3.4 * (1 - pulse * 0.5),
          0.22,
          0.98,
          1.0,
          (1 - pulse) * 0.72,
        );
      }
    }

    // 2. Expressway airflow / brake-heat particles following live sector velocities
    const moteBudget = this.tier === 'high' ? 860 : this.tier === 'medium' ? 500 : 250;
    for (let i = 0; i < moteBudget; i += 1) {
      const o = i * 4;
      const baseAng = this.ambientSeeds[o];
      const radSlot = this.ambientSeeds[o + 1];
      const spdSeed = this.ambientSeeds[o + 2];
      const ph = this.ambientSeeds[o + 3];

      const ang = (baseAng + this.animTime * 0.065 * spdSeed) % 1;
      const theta = ang * Math.PI * 2;
      const sec = Math.floor(ang * SECTOR_COUNT) % SECTOR_COUNT;
      const sSpd = state.sectorSpeeds[sec];
      const sBrk = state.sectorBraking[sec];
      const rad = 0.50 + radSlot * 0.28;
      const isJam = sBrk > 0.32 || sSpd < 0.38;

      pushPt(
        Math.cos(theta) * rad,
        Math.sin(theta) * rad,
        isJam ? 4.4 : 2.6,
        isJam ? 1.0 : 0.22,
        isJam ? 0.20 : 0.92,
        isJam ? 0.28 : 0.84,
        (isJam ? 0.72 : 0.34) * (0.65 + 0.35 * Math.sin(this.animTime * 4.0 + ph * 18)),
      );
    }

    gl.useProgram(this.progParticle);
    gl.uniform2f(gl.getUniformLocation(this.progParticle, 'uInvScale'), invScaleX, invScaleY);
    gl.uniform1f(gl.getUniformLocation(this.progParticle, 'uDpr'), this.dpr);
    gl.bindVertexArray(this.vaoParticle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboParticle);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particleBuf.subarray(0, pIdx));
    gl.drawArrays(gl.POINTS, 0, pCount);

    /* ---------- PASS 4: Top-Down Stylized Vehicles (Alpha Blended) ---------- */
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    let cIdx = 0;
    const corners: readonly [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
    const pulseWave = 0.5 + 0.5 * Math.sin(this.animTime * 5.5);

    for (let i = 0; i < carCount; i += 1) {
      const car = state.vehicles[i];
      const pos = vehicleToWorld(car);
      const isAv = car.isAv ? 1 : 0;
      const braking = car.acc < -1.0 || car.brakeTapTimer > 0 ? 1 : car.v * 3.6 < 30 ? 0.75 : 0;
      const spdNorm = Math.min(1, car.v / vLimitMs);

      for (let c = 0; c < 6; c += 1) {
        this.carBuf[cIdx++] = corners[c][0];
        this.carBuf[cIdx++] = corners[c][1];
        this.carBuf[cIdx++] = pos.x;
        this.carBuf[cIdx++] = pos.y;
        this.carBuf[cIdx++] = pos.heading;
        this.carBuf[cIdx++] = isAv;
        this.carBuf[cIdx++] = braking;
        this.carBuf[cIdx++] = spdNorm;
        this.carBuf[cIdx++] = pulseWave;
      }
    }

    gl.useProgram(this.progCar);
    gl.uniform2f(gl.getUniformLocation(this.progCar, 'uInvScale'), invScaleX, invScaleY);
    gl.bindVertexArray(this.vaoCar);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboCar);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.carBuf.subarray(0, cIdx));
    gl.drawArrays(gl.TRIANGLES, 0, carCount * 6);

    gl.bindVertexArray(null);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.progPass1);
    gl.deleteProgram(this.progLight);
    gl.deleteProgram(this.progParticle);
    gl.deleteProgram(this.progCar);
    gl.deleteVertexArray(this.vaoQuad);
    gl.deleteVertexArray(this.vaoLight);
    gl.deleteVertexArray(this.vaoParticle);
    gl.deleteVertexArray(this.vaoCar);
    gl.deleteBuffer(this.vboLight);
    gl.deleteBuffer(this.vboParticle);
    gl.deleteBuffer(this.vboCar);
  }
}

export { RING_LENGTH_M };
