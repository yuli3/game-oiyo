/**
 * Orbit Fleet Custom Raw WebGL2 3D Renderer (Zero Three.js / Zero Unity / Zero SVG ships).
 *
 * Implements:
 * - WebGPU capability probe + universal WebGL2 ES 3.00 execution + FrameBudgetGovernor
 * - Procedural TERRA-inspired planet with tectonic fracture seams (no star collapse, no nebula)
 * - 720 instanced 3D polyhedral planetary debris shards reorganizing into an orbital satellite belt
 * - 3-tier distance LOD warship fleet (LOD 0 detailed multi-part cruisers -> LOD 1 instanced
 *   chevron hulls up to 3,200 ships -> LOD 2 clustered armada groups <= 64 instances at star-system scale)
 * - Seamless exponential camera zoom from flagship close-up (14u) to full star system (340u)
 * - Interactive 3D orbital ring arcs with hazard telegraphing & click/tap picking
 */
import { probeGraphicsBackend, type GraphicsBackend } from '../../../lib/games/gravity-atlas/backend';
import { FrameBudgetGovernor, type FrameBudgetMetrics } from '../../../lib/games/gravity-atlas/frame-governor';
import {
  STAR_FLEET_CLUSTER_CAP,
  STAR_FLEET_MAX_SHIPS,
  bonusSectorAtPulse,
  buildFleetLodBatch,
  cameraDistanceForZoom,
  computeFleetPositions,
  evaluateDebrisPosition,
  generateDebrisField,
  hazardsAtPulse,
  ringCompletionRatio,
  type DebrisShardSeed,
  type FleetLodLabel,
  type FleetLodTier,
  type StarFleetRun,
  type StarFleetStageSpec,
} from '../../../lib/games/star-fleet';
import { lookAtMat4, multiplyMat4, perspectiveMat4, pickRingSectorFromNdc, type Vec3 } from './math3d';

export interface RendererTelemetry {
  backend: GraphicsBackend;
  lodTier: FleetLodTier;
  lodLabel: FleetLodLabel;
  cameraDistance: number;
  logicalShips: number;
  renderedInstances: number;
  drawCalls: number;
  fps: number;
  frameBudget: FrameBudgetMetrics;
  fractureProgress: number;
}

export interface OrbitFleetRendererOptions {
  canvas: HTMLCanvasElement;
  isMobile: boolean;
  reducedMotion: boolean;
  onTelemetry?: (t: RendererTelemetry) => void;
  onLodChange?: (tier: FleetLodTier) => void;
}

interface MeshBuffers {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  indexCount: number;
}

const DEBRIS_COUNT_DESKTOP = 680;
const DEBRIS_COUNT_MOBILE = 420;
const STAR_COUNT = 2200;

/* ── Procedural 3D Geometry Builders (zero external models) ─────────────── */

function buildUvSphere(latSteps: number, lonSteps: number): { verts: Float32Array; indices: Uint16Array } {
  const verts: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= latSteps; y += 1) {
    const v = y / latSteps;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let x = 0; x <= lonSteps; x += 1) {
      const u = x / lonSteps;
      const theta = u * Math.PI * 2;
      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);
      verts.push(nx, ny, nz);
    }
  }
  const stride = lonSteps + 1;
  for (let y = 0; y < latSteps; y += 1) {
    for (let x = 0; x < lonSteps; x += 1) {
      const a = y * stride + x;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

/** Faceted polyhedral asteroid/crust shard (pos3 + normal3 per vertex). */
function buildFacetedRock(): { verts: Float32Array; indices: Uint16Array } {
  const pts: Vec3[] = [
    [0, 1, 0],
    [0.92, 0.25, 0.35],
    [-0.18, 0.3, 0.94],
    [-0.88, 0.18, 0.1],
    [-0.35, 0.22, -0.88],
    [0.72, 0.14, -0.68],
    [0.12, -0.96, 0.08],
  ];
  const tris: [number, number, number][] = [
    [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 1],
    [6, 2, 1], [6, 3, 2], [6, 4, 3], [6, 5, 4], [6, 1, 5],
  ];
  return packFlatMesh(pts, tris);
}

/** LOD 1 low-poly warship chevron cruiser (pos3 + normal3 + shade1). */
function buildChevronShipMesh(): { verts: Float32Array; indices: Uint16Array } {
  const pts: Vec3[] = [
    [0, 0.18, 1.45], // bow tip
    [0.58, -0.05, -0.55], // starboard wing
    [-0.58, -0.05, -0.55], // port wing
    [0, 0.42, -0.35], // dorsal bridge ridge
    [0, -0.22, -0.75], // ventral keel
    [0.32, 0.08, -1.05], // starboard thruster
    [-0.32, 0.08, -1.05], // port thruster
  ];
  const tris: [number, number, number][] = [
    [0, 3, 1], [0, 2, 3], [0, 1, 4], [0, 4, 2],
    [3, 5, 1], [3, 2, 6], [3, 6, 5],
    [4, 1, 5], [4, 6, 2], [4, 5, 6],
  ];
  return packFlatMesh(pts, tris);
}

/** LOD 0 detailed multi-part flagship/cruiser mesh (prow + bridge + twin nacelles + engine block). */
function buildDetailedBattleshipMesh(): { verts: Float32Array; indices: Uint16Array } {
  const verts: number[] = [];
  const indices: number[] = [];
  let baseVert = 0;

  const pushBox = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, tint: number) => {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const faces: { n: Vec3; c: [Vec3, Vec3, Vec3, Vec3] }[] = [
      { n: [0, 0, 1], c: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
      { n: [0, 0, -1], c: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
      { n: [1, 0, 0], c: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
      { n: [-1, 0, 0], c: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
      { n: [0, 1, 0], c: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
      { n: [0, -1, 0], c: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
    ];
    for (const f of faces) {
      for (const p of f.c) {
        verts.push(cx + p[0], cy + p[1], cz + p[2], f.n[0], f.n[1], f.n[2], tint);
      }
      indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
      baseVert += 4;
    }
  };

  // Main armored hull spine
  pushBox(0, 0, 0.2, 0.72, 0.42, 3.6, 0.9);
  // Tapered forward prow
  pushBox(0, 0.04, 2.25, 0.44, 0.28, 1.15, 1.0);
  // Dorsal command superstructure & bridge deck
  pushBox(0, 0.46, -0.55, 0.46, 0.52, 1.25, 1.15);
  pushBox(0, 0.78, -0.65, 0.62, 0.16, 0.34, 1.35);
  // Twin armored side nacelles + sensor fins
  for (const side of [-1, 1]) {
    pushBox(side * 0.68, -0.04, -0.15, 0.36, 0.3, 2.35, 0.78);
    pushBox(side * 0.72, 0.18, -0.1, 0.28, 0.08, 1.85, 1.25);
    // Glowing ion thruster nozzle block (tint >= 1.9 triggers emissive glow in shader)
    pushBox(side * 0.64, -0.04, -1.48, 0.26, 0.22, 0.34, 2.2);
  }
  // Central main drive thruster
  pushBox(0, -0.02, -1.72, 0.42, 0.26, 0.36, 2.4);

  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

function packFlatMesh(pts: Vec3[], tris: [number, number, number][]): { verts: Float32Array; indices: Uint16Array } {
  const verts: number[] = [];
  const indices: number[] = [];
  let vi = 0;
  for (const [ia, ib, ic] of tris) {
    const a = pts[ia]!;
    const b = pts[ib]!;
    const c = pts[ic]!;
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    for (const p of [a, b, c]) {
      const tint = p[2] < -0.8 ? 2.1 : 1.0;
      verts.push(p[0], p[1], p[2], nx, ny, nz, tint);
    }
    indices.push(vi, vi + 1, vi + 2);
    vi += 3;
  }
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

/* ── GLSL ES 3.00 Shaders ───────────────────────────────────────────────── */

const STARFIELD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPosSize;
layout(location=1) in vec3 aColor;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uDpr;
out vec3 vColor;
out float vTwinkle;
void main() {
  gl_Position = uViewProj * vec4(aPosSize.xyz, 1.0);
  vTwinkle = 0.72 + 0.28 * sin(uTime * 1.4 + aPosSize.x * 0.13 + aPosSize.y * 0.21);
  vColor = aColor;
  gl_PointSize = clamp(aPosSize.w * uDpr, 1.2, 6.0);
}`;

const STARFIELD_FS = `#version 300 es
precision mediump float;
in vec3 vColor;
in float vTwinkle;
out vec4 outColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  float core = exp(-r2 * 18.0);
  outColor = vec4(vColor * vTwinkle * (0.45 + core * 0.9), clamp(core * 1.15, 0.0, 1.0));
}`;

const PLANET_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj;
uniform float uRadius;
uniform float uSpin;
uniform float uTilt;
uniform float uFracture;
out vec3 vLocal;
out vec3 vWorldPos;
out vec3 vWorldNormal;
void main() {
  float cs = cos(uSpin), sn = sin(uSpin);
  vec3 spun = vec3(aPos.x * cs - aPos.z * sn, aPos.y, aPos.x * sn + aPos.z * cs);
  float ct = cos(uTilt), st = sin(uTilt);
  vec3 tilted = vec3(spun.x, spun.y * ct - spun.z * st, spun.y * st + spun.z * ct);
  float shrink = mix(1.0, 0.28, smoothstep(0.18, 0.95, uFracture));
  vec3 world = tilted * (uRadius * shrink);
  vLocal = aPos;
  vWorldPos = world;
  vWorldNormal = normalize(tilted);
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const PLANET_FS = `#version 300 es
precision highp float;
in vec3 vLocal;
in vec3 vWorldPos;
in vec3 vWorldNormal;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uRingRatio;
uniform float uFracture;
uniform int uPalette;
out vec4 outColor;

float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += noise3(p) * a;
    p = p * 2.08 + 1.3;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 n = normalize(vWorldNormal);
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  float ndl = dot(n, normalize(uSunDir));
  float light = 0.12 + 1.05 * smoothstep(-0.18, 0.85, ndl);
  float rim = pow(1.0 - max(0.0, dot(viewDir, n)), 3.0);

  vec3 p = normalize(vLocal);
  float elev = fbm(p * 3.8 + 2.4);
  float detail = fbm(p * 11.5 + elev * 2.2);
  float land = smoothstep(0.47, 0.53, elev + (detail - 0.5) * 0.12);
  float clouds = smoothstep(0.56, 0.76, fbm(p * vec3(5.0, 9.0, 5.0) + vec3(uTime * 0.03, 0.0, 0.0)));

  vec3 seaCol = vec3(0.04, 0.21, 0.44);
  vec3 landCol = mix(vec3(0.16, 0.36, 0.28), vec3(0.76, 0.58, 0.38), detail);
  vec3 atmoCol = vec3(0.24, 0.72, 1.0);

  if (uPalette == 1) {
    seaCol = vec3(0.28, 0.16, 0.12);
    landCol = mix(vec3(0.68, 0.36, 0.22), vec3(0.88, 0.68, 0.46), detail);
    atmoCol = vec3(0.95, 0.62, 0.34);
  } else if (uPalette == 2) {
    seaCol = vec3(0.11, 0.24, 0.36);
    landCol = mix(vec3(0.62, 0.74, 0.84), vec3(0.92, 0.96, 1.0), detail);
    atmoCol = vec3(0.55, 0.86, 1.0);
  } else if (uPalette == 3) {
    seaCol = vec3(0.14, 0.15, 0.2);
    landCol = mix(vec3(0.32, 0.26, 0.28), vec3(0.72, 0.46, 0.26), detail);
    atmoCol = vec3(0.42, 0.74, 0.96);
  }

  vec3 surf = mix(seaCol, landCol, land);
  surf = mix(surf, vec3(0.94, 0.97, 1.0), clouds * 0.55);
  vec3 col = surf * light;

  // Atmosphere rim glow
  col += atmoCol * rim * (0.28 + 0.95 * max(0.0, ndl + 0.25));

  // Tectonic fracture seams awaken as ring nears completion and glow bright during breakup
  float seam = abs(fbm(p * 6.5 + detail * 0.7) - 0.5);
  float crackPower = clamp(uRingRatio * 0.35 + uFracture * 2.1, 0.0, 2.4);
  float crackMask = smoothstep(0.055, 0.004, seam) * crackPower;
  col += vec3(1.0, 0.52, 0.14) * crackMask * 1.35;

  // During late breakup, the inner remnant core cools into a dim shattered nucleus
  float alpha = 1.0 - smoothstep(0.55, 0.98, uFracture) * 0.72;
  outColor = vec4(col, alpha);
}`;

const SHIP_INSTANCED_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aTint;
// Per-instance: iPosScale = (x, y, z, scale), iDirForm = (dirX, dirZ, formId, highlight)
layout(location=3) in vec4 iPosScale;
layout(location=4) in vec4 iDirForm;
uniform mat4 uViewProj;
out vec3 vNormal;
out float vTint;
out float vFormId;
out float vHighlight;
void main() {
  vec2 fwd2 = normalize(iDirForm.xy + vec2(0.0001, 0.0));
  vec3 fwd = vec3(fwd2.x, 0.0, fwd2.y);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(up, fwd));
  mat3 rot = mat3(right, up, fwd);
  vec3 world = iPosScale.xyz + rot * (aPos * iPosScale.w);
  vNormal = normalize(rot * aNormal);
  vTint = aTint;
  vFormId = iDirForm.z;
  vHighlight = iDirForm.w;
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const SHIP_INSTANCED_FS = `#version 300 es
precision mediump float;
in vec3 vNormal;
in float vTint;
in float vFormId;
in float vHighlight;
uniform vec3 uSunDir;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  float ndl = max(0.0, dot(n, normalize(uSunDir)));
  vec3 baseHull = vec3(0.68, 0.78, 0.88);
  vec3 accent = vFormId < 0.5
    ? vec3(0.32, 0.88, 1.0)
    : (vFormId < 1.5 ? vec3(1.0, 0.78, 0.36) : vec3(0.56, 0.95, 0.74));

  // Thruster glow faces (aTint > 1.8)
  if (vTint > 1.8) {
    outColor = vec4(accent * 1.45, 1.0);
    return;
  }
  vec3 hull = mix(baseHull * vTint, accent, 0.24 + vHighlight * 0.25);
  vec3 lit = hull * (0.28 + 0.95 * ndl) + accent * 0.14;
  outColor = vec4(lit, 1.0);
}`;

const CLUSTER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aClusterPosRad; // x, y, z, radius
layout(location=1) in vec2 aClusterMeta;   // formId, densityNorm
uniform mat4 uViewProj;
uniform float uViewportH;
out float vFormId;
out float vDensity;
void main() {
  vec4 clip = uViewProj * vec4(aClusterPosRad.xyz, 1.0);
  gl_Position = clip;
  float px = (aClusterPosRad.w * uViewportH * 1.15) / max(1.0, clip.w);
  gl_PointSize = clamp(px, 6.0, 42.0);
  vFormId = aClusterMeta.x;
  vDensity = aClusterMeta.y;
}`;

const CLUSTER_FS = `#version 300 es
precision mediump float;
in float vFormId;
in float vDensity;
out vec4 outColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  vec3 accent = vFormId < 0.5
    ? vec3(0.34, 0.90, 1.0)
    : (vFormId < 1.5 ? vec3(1.0, 0.80, 0.38) : vec3(0.56, 0.95, 0.74));
  float core = exp(-r * r * 5.2);
  float halo = smoothstep(1.0, 0.15, r) * 0.45;
  vec3 col = mix(accent, vec3(0.96, 0.99, 1.0), core * 0.65) * (0.8 + vDensity * 0.6);
  outColor = vec4(col, clamp((core + halo) * 0.9, 0.0, 1.0));
}`;

const DEBRIS_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aTint;
layout(location=3) in vec4 iPosScale;
layout(location=4) in vec2 iSpinHot; // angle, hotFlag
uniform mat4 uViewProj;
out vec3 vNormal;
out float vHot;
void main() {
  float c = cos(iSpinHot.x), s = sin(iSpinHot.x);
  mat3 rot = mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
  vec3 world = iPosScale.xyz + rot * (aPos * iPosScale.w);
  vNormal = normalize(rot * aNormal);
  vHot = iSpinHot.y;
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const DEBRIS_FS = `#version 300 es
precision mediump float;
in vec3 vNormal;
in float vHot;
uniform vec3 uSunDir;
uniform float uFracture;
out vec4 outColor;
void main() {
  float ndl = max(0.0, dot(normalize(vNormal), normalize(uSunDir)));
  vec3 rock = vec3(0.46, 0.44, 0.42) * (0.22 + 0.95 * ndl);
  vec3 ember = vec3(1.0, 0.56, 0.18) * vHot * (1.0 - smoothstep(0.35, 1.0, uFracture) * 0.55);
  outColor = vec4(rock + ember, 1.0);
}`;

const LINE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
uniform mat4 uViewProj;
out vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const LINE_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 outColor;
void main() {
  outColor = vColor;
}`;

/* ── Shader Compilation Helper ──────────────────────────────────────────── */

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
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

/* ── Renderer Class ─────────────────────────────────────────────────────── */

export class OrbitFleetRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly isMobile: boolean;
  private readonly reducedMotion: boolean;
  private readonly onTelemetry?: (t: RendererTelemetry) => void;
  private readonly onLodChange?: (tier: FleetLodTier) => void;
  private readonly governor = new FrameBudgetGovernor({ initialScale: 1, minSlowScale: 0.6, minCrawlScale: 0.4 });

  private backend: GraphicsBackend = 'webgl2';
  private spec: StarFleetStageSpec | null = null;
  private run: StarFleetRun | null = null;
  private selectedSector = 0;

  private zoom = 0.44;
  private targetZoom = 0.44;
  private yaw = 0.42;
  private pitch = 0.36;
  private fractureProgress = 0;
  private lastLodTier: FleetLodTier = 1;

  private rafId = 0;
  private lastNow = 0;
  private elapsed = 0;
  private telemetryAccum = 0;
  private disposed = false;

  // Pre-allocated simulation & GPU staging buffers (zero per-frame GC).
  private readonly shipKinematics = new Float32Array(STAR_FLEET_MAX_SHIPS * 6);
  private readonly shipPosScale = new Float32Array(STAR_FLEET_MAX_SHIPS * 4);
  private readonly shipDirForm = new Float32Array(STAR_FLEET_MAX_SHIPS * 4);
  private readonly clusterRaw = new Float32Array(STAR_FLEET_CLUSTER_CAP * 6);
  private readonly clusterPosRad = new Float32Array(STAR_FLEET_CLUSTER_CAP * 4);
  private readonly clusterMeta = new Float32Array(STAR_FLEET_CLUSTER_CAP * 2);

  private debrisSeeds: DebrisShardSeed[] = [];
  private readonly debrisMax: number;
  private readonly debrisPosScale: Float32Array;
  private readonly debrisSpinHot: Float32Array;

  private readonly proj = new Float32Array(16);
  private readonly view = new Float32Array(16);
  private readonly viewProj = new Float32Array(16);
  private lastEye: Vec3 = [0, 20, 60];
  private lastTarget: Vec3 = [0, 0, 0];
  private lastAspect = 1.6;
  private readonly fovYRad = (48 * Math.PI) / 180;

  // WebGL resources
  private progStars!: WebGLProgram;
  private progPlanet!: WebGLProgram;
  private progShips!: WebGLProgram;
  private progClusters!: WebGLProgram;
  private progDebris!: WebGLProgram;
  private progLines!: WebGLProgram;

  private starVao!: WebGLVertexArrayObject;
  private planetMesh!: MeshBuffers;
  private detailShipMesh!: MeshBuffers;
  private chevronShipMesh!: MeshBuffers;
  private debrisMesh!: MeshBuffers;

  private shipInstPosBuf!: WebGLBuffer;
  private shipInstDirBuf!: WebGLBuffer;
  private clusterVao!: WebGLVertexArrayObject;
  private clusterPosBuf!: WebGLBuffer;
  private clusterMetaBuf!: WebGLBuffer;
  private debrisInstPosBuf!: WebGLBuffer;
  private debrisInstSpinBuf!: WebGLBuffer;
  private lineVao!: WebGLVertexArrayObject;
  private lineBuf!: WebGLBuffer;
  private lineData = new Float32Array(16000);

  private constructor(gl: WebGL2RenderingContext, opts: OrbitFleetRendererOptions) {
    this.canvas = opts.canvas;
    this.gl = gl;
    this.isMobile = opts.isMobile;
    this.reducedMotion = opts.reducedMotion;
    this.onTelemetry = opts.onTelemetry;
    this.onLodChange = opts.onLodChange;
    this.debrisMax = opts.isMobile ? DEBRIS_COUNT_MOBILE : DEBRIS_COUNT_DESKTOP;
    this.debrisPosScale = new Float32Array(this.debrisMax * 4);
    this.debrisSpinHot = new Float32Array(this.debrisMax * 2);

    this.initResources();
    this.resize();
  }

  static async create(opts: OrbitFleetRendererOptions): Promise<OrbitFleetRenderer | null> {
    const cap = await probeGraphicsBackend();
    const gl = opts.canvas.getContext('webgl2', {
      alpha: false,
      antialias: !opts.isMobile,
      depth: true,
      powerPreference: 'high-performance',
    });
    if (!gl) return null;
    const renderer = new OrbitFleetRenderer(gl, opts);
    renderer.backend = cap.backend === 'none' ? 'webgl2' : cap.backend;
    if (cap.softwareRenderer) renderer.governor.lock(0.55);
    return renderer;
  }

  private initResources(): void {
    const gl = this.gl;
    this.progStars = createProgram(gl, STARFIELD_VS, STARFIELD_FS)!;
    this.progPlanet = createProgram(gl, PLANET_VS, PLANET_FS)!;
    this.progShips = createProgram(gl, SHIP_INSTANCED_VS, SHIP_INSTANCED_FS)!;
    this.progClusters = createProgram(gl, CLUSTER_VS, CLUSTER_FS)!;
    this.progDebris = createProgram(gl, DEBRIS_VS, DEBRIS_FS)!;
    this.progLines = createProgram(gl, LINE_VS, LINE_FS)!;

    // 1. Starfield + Host Sun Glow Point
    this.starVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.starVao);
    const starPos = new Float32Array((STAR_COUNT + 1) * 4);
    const starCol = new Float32Array((STAR_COUNT + 1) * 3);
    let seed = 133791;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < STAR_COUNT; i += 1) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = 480 + rand() * 260;
      starPos[i * 4] = r * s * Math.cos(th);
      starPos[i * 4 + 1] = r * u;
      starPos[i * 4 + 2] = r * s * Math.sin(th);
      starPos[i * 4 + 3] = 1.2 + Math.pow(rand(), 4) * 3.1;
      const warm = rand();
      starCol[i * 3] = warm > 0.7 ? 1.0 : 0.72 + warm * 0.25;
      starCol[i * 3 + 1] = 0.8 + warm * 0.16;
      starCol[i * 3 + 2] = warm < 0.35 ? 1.0 : 0.78;
    }
    // Host star landmark at system edge
    starPos[STAR_COUNT * 4] = -240;
    starPos[STAR_COUNT * 4 + 1] = 62;
    starPos[STAR_COUNT * 4 + 2] = -180;
    starPos[STAR_COUNT * 4 + 3] = 6.0;
    starCol[STAR_COUNT * 3] = 1.0;
    starCol[STAR_COUNT * 3 + 1] = 0.86;
    starCol[STAR_COUNT * 3 + 2] = 0.62;

    const starPosBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, starPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, starPos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

    const starColBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, starColBuf);
    gl.bufferData(gl.ARRAY_BUFFER, starCol, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    // 2. Planet sphere
    const sph = buildUvSphere(this.isMobile ? 28 : 44, this.isMobile ? 36 : 56);
    this.planetMesh = this.uploadSimpleMesh(sph.verts, sph.indices);

    // 3. Ship instanced buffers + LOD0 detailed mesh + LOD1 chevron mesh
    this.shipInstPosBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.shipPosScale.byteLength, gl.DYNAMIC_DRAW);

    this.shipInstDirBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstDirBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.shipDirForm.byteLength, gl.DYNAMIC_DRAW);

    const detailGeo = buildDetailedBattleshipMesh();
    this.detailShipMesh = this.uploadInstancedShipMesh(detailGeo.verts, detailGeo.indices);

    const chevronGeo = buildChevronShipMesh();
    this.chevronShipMesh = this.uploadInstancedShipMesh(chevronGeo.verts, chevronGeo.indices);

    // 4. LOD2 Far Armada Clusters
    this.clusterVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.clusterVao);
    this.clusterPosBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.clusterPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.clusterPosRad.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

    this.clusterMetaBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.clusterMetaBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.clusterMeta.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    // 5. Instanced Planetary Debris Shards
    this.debrisInstPosBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisInstPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.debrisPosScale.byteLength, gl.DYNAMIC_DRAW);

    this.debrisInstSpinBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisInstSpinBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.debrisSpinHot.byteLength, gl.DYNAMIC_DRAW);

    const rockGeo = buildFacetedRock();
    this.debrisMesh = this.uploadInstancedDebrisMesh(rockGeo.verts, rockGeo.indices);

    // 6. Orbital Ring Arcs & Star-System Reference Orbits
    this.lineVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.lineVao);
    this.lineBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.lineData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);

    gl.bindVertexArray(null);
  }

  private uploadSimpleMesh(verts: Float32Array, indices: Uint16Array): MeshBuffers {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: indices.length };
  }

  private uploadInstancedShipMesh(verts: Float32Array, indices: Uint16Array): MeshBuffers {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstPosBuf);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(3, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstDirBuf);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(4, 1);

    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: indices.length };
  }

  private uploadInstancedDebrisMesh(verts: Float32Array, indices: Uint16Array): MeshBuffers {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisInstPosBuf);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(3, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisInstSpinBuf);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(4, 1);

    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: indices.length };
  }

  syncState(spec: StarFleetStageSpec, run: StarFleetRun, selectedSector: number): void {
    const stageChanged = !this.spec || this.spec.stage !== spec.stage || this.spec.seed !== spec.seed;
    this.spec = spec;
    this.run = run;
    this.selectedSector = selectedSector;
    if (stageChanged) {
      this.debrisSeeds = generateDebrisField(spec, this.debrisMax);
      this.fractureProgress = run.beltFormed ? 1 : 0;
    } else if (!run.beltFormed) {
      this.fractureProgress = 0;
    }
  }

  setZoom(nextZoom: number): void {
    this.targetZoom = Math.max(0, Math.min(1, nextZoom));
  }

  getZoom(): number {
    return this.targetZoom;
  }

  orbitCamera(deltaYaw: number, deltaPitch: number): void {
    this.yaw += deltaYaw;
    this.pitch = Math.max(-1.15, Math.min(1.15, this.pitch + deltaPitch));
  }

  pickSector(clientX: number, clientY: number): number | null {
    if (!this.spec) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    return pickRingSectorFromNdc(
      ndcX,
      ndcY,
      this.lastEye,
      this.lastTarget,
      this.fovYRad,
      this.lastAspect,
      this.spec.planetTiltRad,
      this.spec.ringRadius,
      this.spec.sectorCount,
    );
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2) * this.governor.scale;
    const w = Math.max(1, Math.round((rect.width || 375) * dpr));
    const h = Math.max(1, Math.round((rect.height || 300) * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    this.lastAspect = w / Math.max(1, h);
  }

  start(): void {
    if (this.rafId || this.disposed) return;
    this.lastNow = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const rawDt = Math.max(0.001, (now - this.lastNow) / 1000);
      this.lastNow = now;
      const dt = Math.min(0.08, rawDt);
      if (this.governor.recordFrame(rawDt)) this.resize();
      this.renderFrame(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private renderFrame(dt: number): void {
    const gl = this.gl;
    const spec = this.spec;
    const run = this.run;
    if (!spec || !run) return;

    const motionScale = this.reducedMotion ? 0.25 : 1.0;
    this.elapsed += dt * motionScale;

    // Smooth continuous exponential zoom interpolation
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 8.5);
    const camDist = cameraDistanceForZoom(this.zoom);

    // Planetary breakup -> satellite debris belt progression on ring closure
    if (run.beltFormed && this.fractureProgress < 1) {
      this.fractureProgress = Math.min(1, this.fractureProgress + dt * (this.reducedMotion ? 0.8 : 0.34));
    }

    // Compute orbital ship kinematics & distance-based LOD batch
    const shipCount = computeFleetPositions(spec, run, this.elapsed, this.shipKinematics);
    const lodBatch = buildFleetLodBatch(this.shipKinematics, shipCount, camDist, this.isMobile, this.clusterRaw);
    if (lodBatch.tier !== this.lastLodTier) {
      this.lastLodTier = lodBatch.tier;
      this.onLodChange?.(lodBatch.tier);
    }

    // Seamless camera target blend:
    // At zoom=0 (flagship close-up) focus glides toward the lead flagship at the orbital ring;
    // as zoom pulls back toward 0.3..1.0 it smoothly centers on the planet & star system.
    const closeupFocus = Math.max(0, 1 - this.zoom / 0.28);
    const leadX = shipCount > 0 ? this.shipKinematics[0]! : spec.ringRadius;
    const leadY = shipCount > 0 ? this.shipKinematics[1]! : 0;
    const leadZ = shipCount > 0 ? this.shipKinematics[2]! : 0;
    const target: Vec3 = [leadX * closeupFocus, leadY * closeupFocus, leadZ * closeupFocus];
    const cosP = Math.cos(this.pitch);
    const eye: Vec3 = [
      target[0] + Math.sin(this.yaw) * cosP * camDist,
      target[1] + Math.sin(this.pitch) * camDist,
      target[2] + Math.cos(this.yaw) * cosP * camDist,
    ];
    this.lastEye = eye;
    this.lastTarget = target;

    perspectiveMat4(this.proj, this.fovYRad, this.lastAspect, 0.4, 1600);
    lookAtMat4(this.view, eye, target, [0, 1, 0]);
    multiplyMat4(this.viewProj, this.proj, this.view);

    const sunDir: Vec3 = [-0.74, 0.36, -0.56];
    let drawCalls = 0;

    gl.clearColor(0.015, 0.025, 0.055, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    // 1. Starfield (additive points, no depth write)
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.progStars);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progStars, 'uViewProj'), false, this.viewProj);
    gl.uniform1f(gl.getUniformLocation(this.progStars, 'uTime'), this.elapsed);
    gl.uniform1f(gl.getUniformLocation(this.progStars, 'uDpr'), Math.min(window.devicePixelRatio || 1, 2));
    gl.bindVertexArray(this.starVao);
    gl.drawArrays(gl.POINTS, 0, STAR_COUNT + 1);
    drawCalls += 1;

    // 2. Orbital Ring Sector Guides + Star-System Companion Orbits (lines)
    const lineVerts = this.buildRingAndSystemLines(spec, run, camDist);
    if (lineVerts > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progLines);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progLines, 'uViewProj'), false, this.viewProj);
      gl.bindVertexArray(this.lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, lineVerts * 7));
      gl.drawArrays(gl.LINES, 0, lineVerts);
      drawCalls += 1;
    }

    // 3. Procedural Planet (with tectonic fracture seams)
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progPlanet);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progPlanet, 'uViewProj'), false, this.viewProj);
    gl.uniform1f(gl.getUniformLocation(this.progPlanet, 'uRadius'), spec.planetRadius);
    gl.uniform1f(gl.getUniformLocation(this.progPlanet, 'uSpin'), this.elapsed * 0.08);
    gl.uniform1f(gl.getUniformLocation(this.progPlanet, 'uTilt'), spec.planetTiltRad);
    gl.uniform1f(gl.getUniformLocation(this.progPlanet, 'uFracture'), this.fractureProgress);
    gl.uniform3fv(gl.getUniformLocation(this.progPlanet, 'uCameraPos'), eye);
    gl.uniform3fv(gl.getUniformLocation(this.progPlanet, 'uSunDir'), sunDir);
    gl.uniform1f(gl.getUniformLocation(this.progPlanet, 'uTime'), this.elapsed);
    gl.uniform1f(gl.getUniformLocation(this.progPlanet, 'uRingRatio'), ringCompletionRatio(run));
    gl.uniform1i(gl.getUniformLocation(this.progPlanet, 'uPalette'), spec.planetPalette);
    gl.bindVertexArray(this.planetMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.planetMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    drawCalls += 1;

    // 4. Planetary Fracture -> Satellite Debris Belt (instanced 3D polyhedral shards)
    if (this.fractureProgress > 0.01 && this.debrisSeeds.length > 0) {
      const count = this.debrisSeeds.length;
      for (let i = 0; i < count; i += 1) {
        const s = this.debrisSeeds[i]!;
        const [dx, dy, dz] = evaluateDebrisPosition(spec, s, this.fractureProgress, this.elapsed);
        this.debrisPosScale[i * 4] = dx;
        this.debrisPosScale[i * 4 + 1] = dy;
        this.debrisPosScale[i * 4 + 2] = dz;
        this.debrisPosScale[i * 4 + 3] = s.size * (0.35 + 0.65 * Math.min(1, this.fractureProgress * 2.2));
        this.debrisSpinHot[i * 2] = this.elapsed * (0.4 + s.orbitSpeed * 3) + i;
        this.debrisSpinHot[i * 2 + 1] = s.hotCore ? 1 : 0;
      }
      gl.disable(gl.BLEND);
      gl.useProgram(this.progDebris);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progDebris, 'uViewProj'), false, this.viewProj);
      gl.uniform3fv(gl.getUniformLocation(this.progDebris, 'uSunDir'), sunDir);
      gl.uniform1f(gl.getUniformLocation(this.progDebris, 'uFracture'), this.fractureProgress);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisInstPosBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.debrisPosScale.subarray(0, count * 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.debrisInstSpinBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.debrisSpinHot.subarray(0, count * 2));
      gl.bindVertexArray(this.debrisMesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.debrisMesh.indexCount, gl.UNSIGNED_SHORT, 0, count);
      drawCalls += 1;
    }

    // 5. Distance-Based LOD Warship Fleet
    let renderedInstances = 0;
    if (lodBatch.tier === 2) {
      // LOD 2 (Far Star-System Scale): Clustered armada swarms (<= 64 glowing wing groups)
      const cCount = lodBatch.clusterCount;
      for (let i = 0; i < cCount; i += 1) {
        const src = i * 6;
        this.clusterPosRad[i * 4] = this.clusterRaw[src]!;
        this.clusterPosRad[i * 4 + 1] = this.clusterRaw[src + 1]!;
        this.clusterPosRad[i * 4 + 2] = this.clusterRaw[src + 2]!;
        this.clusterPosRad[i * 4 + 3] = this.clusterRaw[src + 3]!;
        this.clusterMeta[i * 2] = this.clusterRaw[src + 4]!;
        this.clusterMeta[i * 2 + 1] = this.clusterRaw[src + 5]!;
      }
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.progClusters);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progClusters, 'uViewProj'), false, this.viewProj);
      gl.uniform1f(gl.getUniformLocation(this.progClusters, 'uViewportH'), this.canvas.height);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.clusterPosBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.clusterPosRad.subarray(0, cCount * 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.clusterMetaBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.clusterMeta.subarray(0, cCount * 2));
      gl.bindVertexArray(this.clusterVao);
      gl.drawArrays(gl.POINTS, 0, cCount);
      gl.depthMask(true);
      renderedInstances = cCount;
      drawCalls += 1;
    } else {
      // LOD 0 (Detailed flagship/cruisers) + LOD 1 (Instanced chevron fleet)
      gl.disable(gl.BLEND);
      gl.useProgram(this.progShips);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progShips, 'uViewProj'), false, this.viewProj);
      gl.uniform3fv(gl.getUniformLocation(this.progShips, 'uSunDir'), sunDir);

      // Pack all active ships once
      const detailCount = lodBatch.detailCount;
      for (let i = 0; i < shipCount; i += 1) {
        const s = i * 6;
        const isFlagship = i === 0;
        const scale = i < detailCount ? (isFlagship ? 1.15 : 0.68) : 0.42;
        this.shipPosScale[i * 4] = this.shipKinematics[s]!;
        this.shipPosScale[i * 4 + 1] = this.shipKinematics[s + 1]!;
        this.shipPosScale[i * 4 + 2] = this.shipKinematics[s + 2]!;
        this.shipPosScale[i * 4 + 3] = scale;
        this.shipDirForm[i * 4] = this.shipKinematics[s + 3]!;
        this.shipDirForm[i * 4 + 1] = this.shipKinematics[s + 4]!;
        this.shipDirForm[i * 4 + 2] = this.shipKinematics[s + 5]!;
        this.shipDirForm[i * 4 + 3] = isFlagship ? 1.0 : 0.0;
      }

      if (detailCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstPosBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.shipPosScale.subarray(0, detailCount * 4));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstDirBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.shipDirForm.subarray(0, detailCount * 4));
        gl.bindVertexArray(this.detailShipMesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, this.detailShipMesh.indexCount, gl.UNSIGNED_SHORT, 0, detailCount);
        drawCalls += 1;
        renderedInstances += detailCount;
      }

      const chevronCount = lodBatch.hullCount;
      if (chevronCount > 0) {
        const startOffset = detailCount;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstPosBuf);
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          0,
          this.shipPosScale.subarray(startOffset * 4, (startOffset + chevronCount) * 4),
        );
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstDirBuf);
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          0,
          this.shipDirForm.subarray(startOffset * 4, (startOffset + chevronCount) * 4),
        );
        gl.bindVertexArray(this.chevronShipMesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, this.chevronShipMesh.indexCount, gl.UNSIGNED_SHORT, 0, chevronCount);
        drawCalls += 1;
        renderedInstances += chevronCount;
      }
    }

    gl.bindVertexArray(null);

    // Emit throttled telemetry (~4 Hz) so React HUD stays silky smooth
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.25) {
      this.telemetryAccum = 0;
      const metrics = this.governor.metrics();
      const fps = metrics.p50Ms > 0 ? Math.min(120, Math.round(1000 / metrics.p50Ms)) : 60;
      this.onTelemetry?.({
        backend: this.backend,
        lodTier: lodBatch.tier,
        lodLabel: lodBatch.label,
        cameraDistance: Math.round(camDist),
        logicalShips: shipCount,
        renderedInstances,
        drawCalls,
        fps,
        frameBudget: metrics,
        fractureProgress: this.fractureProgress,
      });
    }
  }

  /** Builds 3D orbital ring sector arcs + star-system outer orbit lines. */
  private buildRingAndSystemLines(spec: StarFleetStageSpec, run: StarFleetRun, camDist: number): number {
    let cursor = 0;
    const pushSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, g: number, b: number, a: number) => {
      if (cursor + 14 > this.lineData.length) return;
      this.lineData[cursor++] = ax;
      this.lineData[cursor++] = ay;
      this.lineData[cursor++] = az;
      this.lineData[cursor++] = r;
      this.lineData[cursor++] = g;
      this.lineData[cursor++] = b;
      this.lineData[cursor++] = a;
      this.lineData[cursor++] = bx;
      this.lineData[cursor++] = by;
      this.lineData[cursor++] = bz;
      this.lineData[cursor++] = r;
      this.lineData[cursor++] = g;
      this.lineData[cursor++] = b;
      this.lineData[cursor++] = a;
    };

    const cosT = Math.cos(spec.planetTiltRad);
    const sinT = Math.sin(spec.planetTiltRad);
    const toWorld = (x: number, z: number): Vec3 => [x, -z * sinT, z * cosT];

    const nowHazards = new Set(hazardsAtPulse(spec, run.pulse));
    const bonusIdx = bonusSectorAtPulse(spec, run.pulse);
    const span = (Math.PI * 2) / spec.sectorCount;
    const subSteps = 10;

    for (let i = 0; i < spec.sectorCount; i += 1) {
      const locked = run.locked[i] === true;
      const hazard = !run.beltFormed && nowHazards.has(i);
      const isSelected = !run.beltFormed && i === this.selectedSector;
      const isBonus = !run.beltFormed && !locked && !hazard && i === bonusIdx;

      let r = 0.35, g = 0.62, b = 0.85, a = 0.42;
      if (locked) { r = 0.98; g = 0.82; b = 0.38; a = 0.92; }
      else if (hazard) { r = 1.0; g = 0.38; b = 0.24; a = 0.92; }
      else if (isBonus) { r = 0.45; g = 0.96; b = 0.72; a = 0.92; }
      else if (isSelected) { r = 0.42; g = 0.92; b = 1.0; a = 0.95; }

      const startAng = spec.sectors[i]!.angleRad - span * 0.44;
      const endAng = spec.sectors[i]!.angleRad + span * 0.44;
      const radii = isSelected || hazard || locked ? [spec.ringRadius - 0.85, spec.ringRadius + 0.85] : [spec.ringRadius];

      for (const rad of radii) {
        for (let s = 0; s < subSteps; s += 1) {
          const a0 = startAng + ((endAng - startAng) * s) / subSteps;
          const a1 = startAng + ((endAng - startAng) * (s + 1)) / subSteps;
          const p0 = toWorld(Math.cos(a0) * rad, Math.sin(a0) * rad);
          const p1 = toWorld(Math.cos(a1) * rad, Math.sin(a1) * rad);
          pushSeg(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], r, g, b, a);
        }
      }
    }

    // Outer star-system ecliptic orbits fade in smoothly as camera zooms out beyond 70 units
    const sysAlpha = Math.max(0, Math.min(0.42, (camDist - 68) / 140));
    if (sysAlpha > 0.01) {
      const orbitRadii = [82, 138, 210];
      const segs = 48;
      for (const rad of orbitRadii) {
        for (let s = 0; s < segs; s += 1) {
          const a0 = (s / segs) * Math.PI * 2;
          const a1 = ((s + 1) / segs) * Math.PI * 2;
          pushSeg(
            Math.cos(a0) * rad, 0, Math.sin(a0) * rad,
            Math.cos(a1) * rad, 0, Math.sin(a1) * rad,
            0.38, 0.56, 0.78, sysAlpha,
          );
        }
      }
    }

    return cursor / 7;
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
  }
}
