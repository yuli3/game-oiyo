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
  buildFleetLodBatch,
  cameraDistanceForZoom,
  computeFleetPositions,
  evaluateDebrisPosition,
  generateDebrisField,
  restingPose,
  ringCompletionRatio,
  zoomForCameraDistance,
  type DebrisShardSeed,
  type FleetPose,
  type FleetRoute,
  type StormSpec,
  type FleetLodLabel,
  type FleetLodTier,
  type StarFleetRun,
  type StarFleetStageSpec,
} from '../../../lib/games/star-fleet';
import { lookAtMat4, multiplyMat4, perspectiveMat4, type Vec3 } from './math3d';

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
  /** 칸마다 화면 위치(무대 기준 px)를 프레임마다 알려 준다. 글자표가 고리를 따라다닌다. */
  onLayout?: (sector: number, x: number, y: number, visible: boolean) => void;
  /** 비행(또는 대기)이 끝나 규칙 상태와 화면이 같아졌을 때. */
  onSettled?: () => void;
}

export type FleetView = 'close' | 'ring' | 'system' | 'finale';
const VIEW_PITCH: Record<FleetView, number> = { close: 0.42, ring: 1.02, system: 0.62, finale: 0.5 };
const FORMATION_RGB: readonly Vec3[] = [[0.36, 0.88, 1.0], [1.0, 0.8, 0.36], [0.5, 0.96, 0.66]];
const STORM_POINTS = 44;
const MAX_STORMS = 4;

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
function buildDetailedBattleshipMesh(hero = false): { verts: Float32Array; indices: Uint16Array } {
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

  /** 단면을 이어 만든 선체. 단면은 `[z, 반폭, 위, 아래]`이고 위아래를 깎은 육각이다. */
  const pushLoft = (cx: number, cy: number, sections: readonly [number, number, number, number][], tint: number) => {
    const loop = ([z, w, top, low]: readonly [number, number, number, number]): Vec3[] => [
      [cx + w * 0.42, cy + top, z], [cx + w, cy + (top - low) * 0.12, z], [cx + w * 0.5, cy - low, z],
      [cx - w * 0.5, cy - low, z], [cx - w, cy + (top - low) * 0.12, z], [cx - w * 0.42, cy + top, z],
    ];
    const tri = (a: Vec3, b: Vec3, c: Vec3) => {
      const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(n[0], n[1], n[2]);
      if (l < 1e-7) return;
      for (const p of [a, b, c]) verts.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, tint);
      indices.push(baseVert, baseVert + 1, baseVert + 2);
      baseVert += 3;
    };
    const loops = sections.map(loop);
    for (let k = 0; k + 1 < loops.length; k += 1) {
      const p = loops[k]!;
      const q = loops[k + 1]!;
      for (let e = 0; e < 6; e += 1) {
        const f = (e + 1) % 6;
        tri(p[e]!, p[f]!, q[f]!);
        tri(p[e]!, q[f]!, q[e]!);
      }
    }
    for (const [ring, flip] of [[loops[0]!, false], [loops[loops.length - 1]!, true]] as const) {
      for (let e = 1; e < 5; e += 1) flip ? tri(ring[0]!, ring[e]!, ring[e + 1]!) : tri(ring[0]!, ring[e + 1]!, ring[e]!);
    }
  };

  // 뱃머리로 갈수록 좁아지는 긴 선체
  pushLoft(0, 0, [[-1.75, 0.34, 0.2, 0.18], [-1.4, 0.5, 0.3, 0.26], [-0.2, 0.46, 0.27, 0.24], [1.3, 0.3, 0.2, 0.17], [2.5, 0.13, 0.11, 0.09], [3.05, 0.02, 0.02, 0.02]], 0.9);
  // 등에 얹힌 갑판과 함교 탑
  pushLoft(0, 0.24, [[-1.35, 0.2, 0.1, 0.06], [-1.2, 0.27, 0.2, 0.06], [0.1, 0.2, 0.13, 0.06], [0.95, 0.08, 0.03, 0.06]], 1.1);
  pushLoft(0, 0.44, [[-1.05, 0.1, 0.2, 0.04], [-0.95, 0.15, 0.34, 0.04], [-0.55, 0.12, 0.26, 0.04], [-0.35, 0.05, 0.04, 0.04]], 1.3);
  pushBox(0, 0.72, -0.8, 0.42, 0.05, 0.1, 1.3);
  // 배 밑 용골
  pushLoft(0, -0.22, [[-1.1, 0.12, 0.05, 0.16], [0.5, 0.09, 0.05, 0.2], [1.5, 0.03, 0.03, 0.03]], 0.75);
  for (const side of [-1, 1]) {
    // 양옆 엔진통과 그것을 잇는 날개
    pushBox(side * 0.6, 0.0, -0.85, 0.5, 0.06, 0.7, 0.85);
    pushLoft(side * 0.88, 0, [[-1.6, 0.13, 0.12, 0.12], [-1.35, 0.18, 0.16, 0.16], [0.1, 0.15, 0.13, 0.13], [0.7, 0.04, 0.04, 0.04]], 0.82);
    // 갑판 포탑 줄
    for (const z of [-0.1, 0.45, 0.95]) pushBox(side * (0.27 - z * 0.05), 0.25 - z * 0.03, z, 0.1, 0.07, 0.16, 1.25);
    // 분사구와 뒤로 뻗는 불꽃 (tint >= 1.9는 스스로 빛난다)
    pushLoft(side * 0.88, 0, [[-1.72, 0.1, 0.09, 0.09], [-1.6, 0.11, 0.1, 0.1]], 2.2);
    pushLoft(side * 0.88, 0, [[-2.5, 0.01, 0.01, 0.01], [-1.72, 0.07, 0.06, 0.06]], 3);
  }
  pushLoft(0, 0, [[-1.95, 0.24, 0.13, 0.12], [-1.75, 0.27, 0.15, 0.14]], 2.4);
  pushLoft(0, 0, [[-3.2, 0.01, 0.01, 0.01], [-1.95, 0.17, 0.09, 0.09]], 3);

  if (hero) {
    // 기함만: 선체를 따라 작은 구조물을 촘촘히 붙인다. 작은 것이 많아야 배가 커 보인다.
    const hull: readonly [number, number, number, number][] = [[-1.7, 0.38, 0.22, 0.2], [-1.4, 0.5, 0.3, 0.26], [-0.2, 0.46, 0.27, 0.24], [1.3, 0.3, 0.2, 0.17], [2.5, 0.13, 0.11, 0.09]];
    let state = 20261229;
    const rnd = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let k = 0; k < 190; k += 1) {
      const z = -1.6 + 3.9 * Math.pow(rnd(), 1.15);
      const at = Math.max(0, hull.findIndex((h) => h[0] > z) - 1);
      const [a, b] = [hull[at]!, hull[at + 1]!];
      const f = (z - a[0]) / (b[0] - a[0]);
      const [w, top, low] = [1, 2, 3].map((j) => a[j]! + (b[j]! - a[j]!) * f) as Vec3;
      const side = rnd() < 0.5 ? -1 : 1;
      const mid = (top - low) * 0.12;
      const t = 0.12 + rnd() * 0.76;
      const face = rnd();
      const [x, y] = face < 0.3 ? [w * 0.4 * t, top] : face < 0.72 ? [w * (0.42 + 0.58 * t), top + (mid - top) * t] : [w * (1 - 0.5 * t), mid + (-low - mid) * t];
      const size = 0.35 + 0.65 * (w / 0.5);
      pushBox(side * x, y, z, (0.03 + rnd() * 0.06) * size, (0.03 + rnd() * 0.035) * size, (0.05 + rnd() * rnd() * 0.3) * size, 0.7 + rnd() * 0.65);
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 26; k += 1) {
        const a = rnd() * Math.PI * 2;
        pushBox(side * 0.88 + Math.cos(a) * 0.15, Math.sin(a) * 0.13, -1.3 + rnd() * 1.4, 0.04 + rnd() * 0.04, 0.04 + rnd() * 0.03, 0.06 + rnd() * 0.2, 0.7 + rnd() * 0.5);
      }
    }
    // 함교 안테나와 뱃머리 포신
    for (const [x, y, z, h] of [[0.08, 0.95, -0.85, 0.3], [-0.06, 0.92, -0.72, 0.22], [0, 1.0, -0.95, 0.42]] as const) pushBox(x, y, z, 0.012, h, 0.012, 1.3);
    for (const side of [-1, 1]) pushBox(side * 0.07, 0.02, 2.75, 0.03, 0.03, 0.7, 1.2);
  }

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
  float light = 0.2 + 1.05 * smoothstep(-0.18, 0.85, ndl);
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
out vec3 vLocal;
out vec3 vLocalN;
out vec3 vWorld;
out float vTint;
out float vFormId;
out float vHighlight;
void main() {
  vLocal = aPos;
  vLocalN = aNormal;
  vec2 fwd2 = normalize(iDirForm.xy + vec2(0.0001, 0.0));
  vec3 fwd = vec3(fwd2.x, 0.0, fwd2.y);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(up, fwd));
  mat3 rot = mat3(right, up, fwd);
  vec3 world = iPosScale.xyz + rot * (aPos * iPosScale.w);
  vNormal = normalize(rot * aNormal);
  vWorld = world;
  vTint = aTint;
  vFormId = iDirForm.z;
  vHighlight = iDirForm.w;
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const SHIP_INSTANCED_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vLocal;
in vec3 vLocalN;
in vec3 vWorld;
in float vTint;
in float vFormId;
in float vHighlight;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  vec3 n = normalize(vNormal);
  float ndl = max(0.0, dot(n, normalize(uSunDir)));
  vec3 accent = vFormId < 0.5
    ? vec3(0.32, 0.88, 1.0)
    : (vFormId < 1.5 ? vec3(1.0, 0.72, 0.3) : vec3(0.5, 0.95, 0.7));

  // Drive plume, then the nozzle itself
  if (vTint > 2.7) {
    float k = smoothstep(-3.2, -1.7, vLocal.z);
    // 옆에서 볼수록 옅게: 딱딱한 원뿔이 아니라 뜨거운 기체로 보인다.
    float core = pow(abs(dot(n, normalize(uCameraPos - vWorld))), 1.6);
    outColor = vec4(mix(accent * (0.25 + 0.5 * core), vec3(1.0), k * k * (0.25 + 0.75 * core)) * (0.35 + 0.65 * k), 1.0);
    return;
  }
  if (vTint > 1.8) {
    outColor = vec4(mix(accent, vec3(1.0), 0.45) * 1.2, 1.0);
    return;
  }
  // Panel seams, plate tone and lit windows; they fade out before they turn into noise.
  vec2 uv = vec2(vLocal.z, abs(vLocalN.y) > 0.6 ? vLocal.x : vLocal.y);
  float px = max(length(fwidth(vLocal)), 0.0001);
  float seen = 1.0 - smoothstep(0.03, 0.09, px);
  vec2 cell = uv * vec2(4.2, 7.0);
  vec2 q = abs(fract(cell) - 0.5);
  float seam = smoothstep(0.44, 0.49, max(q.x, q.y));
  float plate = hash(floor(cell));
  vec2 wc = uv * vec2(16.0, 13.0);
  vec2 w = abs(fract(wc) - 0.5);
  float win = step(0.8, hash(floor(wc))) * step(w.x, 0.3) * step(w.y, 0.18) * step(abs(n.y), 0.75);

  vec3 hull = vec3(0.4, 0.47, 0.56) * vTint * (1.0 + (plate - 0.5) * 0.35 * seen);
  float stripe = smoothstep(0.03, 0.0, abs(abs(vLocal.x) - 0.2) - 0.03) * step(0.5, n.y);
  hull = mix(hull, accent, max(stripe * 0.7, 0.16 + vHighlight * 0.05));
  hull *= 1.0 - seam * 0.5 * seen;
  // 잔 패널 한 겹 더, 이음매를 따라 살짝 꺾인 면
  vec2 fine = uv * vec2(17.0, 29.0);
  vec2 fq = abs(fract(fine) - 0.5);
  float fineSeam = smoothstep(0.4, 0.48, max(fq.x, fq.y)) * (1.0 - smoothstep(0.006, 0.02, px));
  float finePlate = hash(floor(fine) + 7.0);
  hull *= 1.0 - fineSeam * 0.28;
  hull *= 1.0 + (finePlate - 0.5) * 0.22 * seen;
  vec3 bumped = normalize(n + (vec3(plate, finePlate, hash(floor(cell) + 3.0)) - 0.5) * 0.16 * seen);
  // 금속: 해 반사, 옆으로 볼 때 밝아지는 가장자리, 행성에서 되비친 빛, 엔진이 뒤쪽 선체에 드리우는 빛
  vec3 v = normalize(uCameraPos - vWorld);
  vec3 sun = normalize(uSunDir);
  float gloss = mix(14.0, 90.0, hash(floor(cell) + 11.0));
  float shine = pow(max(0.0, dot(bumped, normalize(sun + v))), gloss) * (gloss + 8.0) / 34.0;
  float rim = pow(1.0 - max(0.0, dot(bumped, v)), 4.0);
  vec3 r = reflect(-v, bumped);
  vec3 sky = mix(vec3(0.03, 0.05, 0.1), vec3(0.32, 0.42, 0.58), smoothstep(-0.2, 0.9, r.y)) + vec3(0.5, 0.46, 0.4) * pow(max(0.0, dot(r, sun)), 5.0);
  vec3 toPlanet = normalize(-vWorld);
  vec3 bounce = vec3(0.62, 0.34, 0.2) * max(0.0, dot(bumped, toPlanet)) * 0.42;
  float aft = exp(-max(0.0, vLocal.z + 1.75) * 2.6);
  float bump = max(0.0, dot(bumped, sun));
  vec3 lit = hull * (vec3(0.1, 0.12, 0.17) + vec3(1.3, 1.22, 1.08) * bump + bounce) + accent * 0.04;
  lit += (sky * (0.16 + 0.6 * rim) + vec3(1.0, 0.94, 0.84) * shine * step(0.001, ndl) * 0.55) * (1.0 - seam * 0.7);
  lit += accent * aft * (0.18 + 0.5 * max(0.0, -vLocalN.z));
  lit += mix(vec3(1.0, 0.82, 0.52), vec3(0.75, 0.92, 1.0), step(0.7, hash(floor(wc) + 5.0))) * win * seen * (1.15 - 0.6 * ndl);
  // Far away the hull must still read as the colour of its formation.
  outColor = vec4(mix(mix(hull, accent, 0.35) * (0.4 + 0.9 * ndl) + accent * 0.14, lit, seen), 1.0);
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
  gl_PointSize = clamp(px, 6.0, 72.0);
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
    : (vFormId < 1.5 ? vec3(1.0, 0.80, 0.38) : (vFormId < 2.5 ? vec3(0.56, 0.95, 0.74) : vec3(1.0, 0.34, 0.16)));
  float core = exp(-r * r * 5.2);
  float halo = smoothstep(1.0, 0.15, r) * 0.45;
  vec3 col = mix(accent, vFormId > 2.5 ? vec3(1.0, 0.82, 0.5) : vec3(0.96, 0.99, 1.0), core * 0.65) * (0.8 + vDensity * 0.6);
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
  private route: FleetRoute | null = null;
  private onLayout?: OrbitFleetRendererOptions['onLayout'];
  private onSettled?: () => void;
  private view3d: FleetView = 'ring';
  private flight: { fromTurn: number; toTurn: number; route: FleetRoute | null; at: number; secs: number; before: StarFleetRun; follow: boolean } | null = null;
  private shake = 0;
  /** 기함 곁에서 시작해 고리 전체로 물러나는 장면(초). 새 판마다 한 번. */
  private introLeft = 0;
  /** 0 고리 전체, 1 기함 바로 곁. */
  private chase = 0;
  /** 판이 화면 일부를 덮을 때 그림을 비어 있는 쪽으로 민다(-1~1 화면 비율). */
  private shift: [number, number] = [0, 0];
  private shiftGoal: [number, number] = [0, 0];
  private showcase = false;
  private chaseDir = 1;
  /** 방금 이은 칸에서 고리를 따라 번지는 빛. */
  private surge: { angle: number; at: number } | null = null;

  private zoom = 0.5;
  private targetZoom = 0.5;
  private shownZoom = 0.5;
  private yaw = 0;
  private pitch = 1.02;
  private targetPitch = 1.02;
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
  private readonly clusterPosRad = new Float32Array((STAR_FLEET_CLUSTER_CAP + STORM_POINTS * MAX_STORMS) * 4);
  private readonly clusterMeta = new Float32Array((STAR_FLEET_CLUSTER_CAP + STORM_POINTS * MAX_STORMS) * 2);

  private debrisSeeds: DebrisShardSeed[] = [];
  private readonly debrisMax: number;
  private readonly debrisPosScale: Float32Array;
  private readonly debrisSpinHot: Float32Array;

  private readonly proj = new Float32Array(16);
  private readonly view = new Float32Array(16);
  private readonly viewProj = new Float32Array(16);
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
  private heroShipMesh!: MeshBuffers;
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
  private lineData = new Float32Array(7 * 6 * 900);

  private constructor(gl: WebGL2RenderingContext, opts: OrbitFleetRendererOptions) {
    this.canvas = opts.canvas;
    this.gl = gl;
    this.isMobile = opts.isMobile;
    this.reducedMotion = opts.reducedMotion;
    this.onTelemetry = opts.onTelemetry;
    this.onLodChange = opts.onLodChange;
    this.onLayout = opts.onLayout;
    this.onSettled = opts.onSettled;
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
      antialias: true,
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
    const heroGeo = buildDetailedBattleshipMesh(true);
    this.heroShipMesh = this.uploadInstancedShipMesh(heroGeo.verts, heroGeo.indices);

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

  /** `route`는 출발 전 미리보기로 고리 위에 그릴 길이다. */
  syncState(spec: StarFleetStageSpec, run: StarFleetRun, route: FleetRoute | null): void {
    const before = this.run;
    const sameBoard = this.spec !== null && this.spec.stage === spec.stage && this.spec.seed === spec.seed;
    this.spec = spec;
    this.run = run;
    this.route = route;
    if (!sameBoard) {
      this.debrisSeeds = generateDebrisField(spec, this.debrisMax);
      this.fractureProgress = run.beltFormed ? 1 : 0;
      this.flight = null;
      this.yaw = Math.PI / 2 - spec.sectors[spec.startSector]!.angleRad;
      this.setView('ring');
      this.surge = null;
      this.introLeft = this.reducedMotion || run.pulse > 0 ? 0 : 1.9;
      this.chase = this.introLeft > 0 ? 1 : 0;
      this.chaseDir = 1;
    } else if (before && run.pulse > before.pulse) {
      const turns = run.pulse - before.pulse;
      // 첫 비행과 고리를 닫는 마지막 비행은 기함을 따라간다. 나머지는 판을 읽기 쉽게 멀리서 본다.
      const follow = !this.reducedMotion && this.view3d === 'ring' && run.lastRoute !== null && (before.pulse === 0 || run.beltFormed);
      const secs = this.reducedMotion ? 0.12 : follow ? Math.min(2.9, 1.7 + turns * 0.2) : Math.min(2.2, 0.25 + turns * 0.27);
      this.introLeft = 0;
      if (run.lastRoute) this.chaseDir = run.lastRoute.dir;
      this.flight = { fromTurn: before.pulse, toTurn: run.pulse, route: run.lastRoute, at: 0, secs, before, follow };
    } else if (run.pulse === 0) {
      this.flight = null;
      this.fractureProgress = 0;
    }
  }

  /** 화면을 만지면 시작 장면을 건너뛴다. */
  skipCinema(): void {
    this.introLeft = 0;
  }

  isFlying(): boolean {
    return this.flight !== null;
  }

  /** 첫 화면·결과 화면: 덮이지 않은 자리로 그림을 옮기고, `showcase`면 기함을 가까이 비춘다. */
  setStageRoom(x: number, y: number, showcase: boolean): void {
    this.shiftGoal = [x, y];
    this.showcase = showcase;
  }

  setView(view: FleetView): void {
    this.view3d = view;
    this.targetPitch = VIEW_PITCH[view];
    if (view === 'close') this.targetZoom = 0.1;
    else if (view === 'system') this.targetZoom = 0.94;
    else {
      const fit = this.ringFitDistance();
      this.targetZoom = zoomForCameraDistance(view === 'finale' ? fit * 1.12 : fit);
    }
  }

  /** 고리 전체와 그 위 글자표가 화면 안에 들어오는 거리. */
  private ringFitDistance(): number {
    const r = this.spec?.ringRadius ?? 27;
    const tan = Math.tan(this.fovYRad / 2);
    const wide = (r * 1.2) / (tan * this.lastAspect);
    const tall = (r * 1.32) / tan;
    return Math.max(wide, tall) + r * 0.18;
  }

  nudgeZoom(delta: number): void {
    this.targetZoom = Math.max(0, Math.min(1, this.targetZoom + delta));
  }

  orbitCamera(deltaYaw: number, deltaPitch: number): void {
    this.yaw += deltaYaw;
    this.targetPitch = Math.max(0.15, Math.min(1.4, this.targetPitch + deltaPitch));
  }

  private flightTurn(): number {
    if (!this.flight) return this.run?.pulse ?? 0;
    const f = Math.min(1, this.flight.at / this.flight.secs);
    return this.flight.fromTurn + (this.flight.toTurn - this.flight.fromTurn) * f;
  }

  private pose(spec: StarFleetStageSpec, run: StarFleetRun): FleetPose {
    const f = this.flight;
    if (!f || !f.route) return restingPose(spec, run);
    const moved = Math.max(0, this.flightTurn() - f.fromTurn - (f.route.refit ? 1 : 0));
    const span = (Math.PI * 2) / spec.sectorCount;
    return {
      angle: spec.sectors[f.route.from]!.angleRad + f.route.dir * span * Math.min(f.route.steps, moved),
      dir: f.route.dir,
      formation: restingPose(spec, run).formation,
      pending: f.route.to,
    };
  }

  /** 폭풍의 고리 위 각도. 턴 사이에는 다음 칸으로 부드럽게 넘어간다. */
  private stormAngle(spec: StarFleetStageSpec, storm: StormSpec, turn: number): number {
    const t0 = Math.floor(turn);
    const a = Math.floor(t0 / storm.every);
    const b = Math.floor((t0 + 1) / storm.every);
    const cell = storm.start + storm.dir * (a + (b - a) * (turn - t0));
    return (cell / spec.sectorCount) * Math.PI * 2;
  }

  /** 칸이 화면 어디에 있는지 알려 준다. */
  private publishLayout(spec: StarFleetStageSpec): void {
    if (!this.onLayout) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const m = this.viewProj;
    const cosT = Math.cos(spec.planetTiltRad);
    const sinT = Math.sin(spec.planetTiltRad);
    for (const s of spec.sectors) {
      const x = Math.cos(s.angleRad) * spec.ringRadius;
      const lz = Math.sin(s.angleRad) * spec.ringRadius;
      const y = -lz * sinT;
      const z = lz * cosT;
      const cw = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      const cx = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / cw;
      const cy = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / cw;
      const shown = cw > 0 && Math.abs(cx) < 1 && Math.abs(cy) < 1 && this.shownZoom > 0.3 && this.shownZoom < 0.8;
      this.onLayout(s.index, ((cx + 1) / 2) * w, ((1 - cy) / 2) * h, shown);
    }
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
    const aspect = w / Math.max(1, h);
    if (Math.abs(aspect - this.lastAspect) > 0.01) {
      this.lastAspect = aspect;
      if (this.view3d === 'ring' || this.view3d === 'finale') this.setView(this.view3d);
    }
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

    if (this.flight) {
      this.flight.at += dt;
      if (this.flight.at >= this.flight.secs) {
        if (run.damageTaken > this.flight.before.damageTaken) this.shake = this.reducedMotion ? 0 : 1;
        if (this.flight.route) this.surge = { angle: spec.sectors[this.flight.route.to]!.angleRad, at: 0 };
        this.flight = null;
        this.onSettled?.();
      }
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.pitch += (this.targetPitch - this.pitch) * Math.min(1, dt * 5);
    const pose = this.pose(spec, run);
    const landed = this.flight === null;

    // Smooth continuous exponential zoom interpolation
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 8.5);
    this.introLeft = Math.max(0, this.introLeft - dt);
    if (this.surge && (this.surge.at += dt) > 1.3) this.surge = null;
    const near = this.showcase || this.introLeft > 0.9 || (this.flight !== null && this.flight.follow && this.flight.at < this.flight.secs * 0.72);
    this.chase += ((near ? 1 : 0) - this.chase) * Math.min(1, dt * (near ? 4.5 : 3.4));
    if (this.chase < 0.002) this.chase = 0;
    const chase = this.chase * this.chase * (3 - 2 * this.chase);
    const zoom = this.zoom + (0.05 - this.zoom) * chase;
    this.shownZoom = zoom;
    const camDist = cameraDistanceForZoom(zoom) * (1 - 0.42 * chase);

    // Planetary breakup -> satellite debris belt progression on ring closure
    if (landed && run.beltFormed && this.fractureProgress < 1) {
      this.fractureProgress = Math.min(1, this.fractureProgress + dt * (this.reducedMotion ? 0.8 : 0.34));
    }

    // Compute orbital ship kinematics & distance-based LOD batch
    const shipCount = computeFleetPositions(spec, run, this.elapsed, this.shipKinematics, pose);
    const lodBatch = buildFleetLodBatch(this.shipKinematics, shipCount, camDist, this.isMobile, this.clusterRaw);
    if (lodBatch.tier !== this.lastLodTier) {
      this.lastLodTier = lodBatch.tier;
      this.onLodChange?.(lodBatch.tier);
    }

    // Seamless camera target blend:
    // At zoom=0 (flagship close-up) focus glides toward the lead flagship at the orbital ring;
    // as zoom pulls back toward 0.3..1.0 it smoothly centers on the planet & star system.
    const closeupFocus = Math.max(0, Math.max(1 - zoom / 0.28, chase));
    const leadX = shipCount > 0 ? this.shipKinematics[0]! : spec.ringRadius;
    const leadY = shipCount > 0 ? this.shipKinematics[1]! : 0;
    const leadZ = shipCount > 0 ? this.shipKinematics[2]! : 0;
    const target: Vec3 = [leadX * closeupFocus, leadY * closeupFocus, leadZ * closeupFocus];
    // 기함을 볼 때는 고리 바깥 뒤쪽에 서서 함선 너머로 행성이 차오르게 한다.
    const outward = Math.PI / 2 - (pose.angle - this.chaseDir * 1.05);
    const turnBy = Math.atan2(Math.sin(outward - this.yaw), Math.cos(outward - this.yaw));
    const yaw = this.yaw + turnBy * chase;
    const pitch = this.pitch + (0.2 - this.pitch) * chase;
    const cosP = Math.cos(pitch);
    const eye: Vec3 = [
      target[0] + Math.sin(yaw) * cosP * camDist + Math.sin(this.elapsed * 61) * this.shake * 0.7,
      target[1] + Math.sin(pitch) * camDist,
      target[2] + Math.cos(yaw) * cosP * camDist,
    ];

    perspectiveMat4(this.proj, this.fovYRad, this.lastAspect, 0.4, 1600);
    for (const k of [0, 1] as const) this.shift[k] += (this.shiftGoal[k] - this.shift[k]) * Math.min(1, dt * 3.5);
    this.proj[8] = -this.shift[0];
    this.proj[9] = -this.shift[1];
    lookAtMat4(this.view, eye, target, [0, 1, 0]);
    multiplyMat4(this.viewProj, this.proj, this.view);
    this.publishLayout(spec);

    // 해는 늘 카메라 왼쪽 위에서 비춘다: 어느 칸에서 시작해도 행성이 어둡지 않다.
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    const sunDir: Vec3 = [-0.55 * cy + 0.5 * sy, 0.62, 0.55 * sy + 0.5 * cy];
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
    const lineVerts = this.buildRingRibbons(spec, run, camDist, pose);
    if (lineVerts > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progLines);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progLines, 'uViewProj'), false, this.viewProj);
      gl.bindVertexArray(this.lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, lineVerts * 7));
      gl.drawArrays(gl.TRIANGLES, 0, lineVerts);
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
      gl.uniform3fv(gl.getUniformLocation(this.progShips, 'uCameraPos'), eye);

      // Pack all active ships once
      const closeness = 1 - Math.max(0, Math.min(1, (zoom - 0.08) / 0.2));
      const detailCount = lodBatch.detailCount;
      for (let i = 0; i < shipCount; i += 1) {
        const s = i * 6;
        const isFlagship = i === 0;
        const far = i < detailCount ? (isFlagship ? (lodBatch.tier === 1 ? 1.5 : 1.15) : 0.68) : 0.5;
        // 가까이서 보면 호위함은 작고 넓게 흩어져 기함이 얼마나 큰지 드러난다. 멀리서는 잘 보이게 키운다.
        const escort = i > 0 && i < 72;
        const scale = far + ((isFlagship ? 0.95 : escort ? 0.15 : 0.13) - far) * closeness;
        const spread = escort ? 1 + 1.5 * closeness : 1;
        const lift = escort ? ((i * 7) % 11 - 5) * 0.2 * closeness : 0;
        this.shipPosScale[i * 4] = leadX + (this.shipKinematics[s]! - leadX) * spread;
        this.shipPosScale[i * 4 + 1] = leadY + (this.shipKinematics[s + 1]! - leadY) * spread + lift + (i < 72 ? 0.7 * closeness : 0);
        this.shipPosScale[i * 4 + 2] = leadZ + (this.shipKinematics[s + 2]! - leadZ) * spread;
        this.shipPosScale[i * 4 + 3] = scale;
        this.shipDirForm[i * 4] = this.shipKinematics[s + 3]!;
        this.shipDirForm[i * 4 + 1] = this.shipKinematics[s + 4]!;
        this.shipDirForm[i * 4 + 2] = this.shipKinematics[s + 5]!;
        this.shipDirForm[i * 4 + 3] = isFlagship ? 1.0 : 0.0;
      }

      // 가까울 때의 기함만 구조물을 촘촘히 붙인 선체로 그린다.
      const heroCount = detailCount > 0 && closeness > 0.05 ? 1 : 0;
      for (const [mesh, from, count] of [[this.heroShipMesh, 0, heroCount], [this.detailShipMesh, heroCount, detailCount - heroCount]] as const) {
        if (count <= 0) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstPosBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.shipPosScale.subarray(from * 4, (from + count) * 4));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstDirBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.shipDirForm.subarray(from * 4, (from + count) * 4));
        gl.bindVertexArray(mesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, count);
        drawCalls += 1;
        renderedInstances += count;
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

    if (!run.beltFormed || !landed) {
      this.drawStorms(spec, this.flightTurn());
      drawCalls += 1;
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

  /** 붉은 폭풍 구름: 칸 하나를 덮는 소용돌이 점들. */
  private drawStorms(spec: StarFleetStageSpec, turn: number): void {
    const gl = this.gl;
    const cosT = Math.cos(spec.planetTiltRad);
    const sinT = Math.sin(spec.planetTiltRad);
    const reach = Math.min(8.5, ((Math.PI * spec.ringRadius) / spec.sectorCount) * 0.95);
    let c = 0;
    for (const storm of spec.storms.slice(0, MAX_STORMS)) {
      const ang = this.stormAngle(spec, storm, turn);
      const ox = Math.cos(ang) * spec.ringRadius;
      const oz = Math.sin(ang) * spec.ringRadius;
      for (let i = 0; i < STORM_POINTS; i += 1) {
        const f = (i + 0.5) / STORM_POINTS;
        const spin = i * 2.399963 - this.elapsed * (storm.every === 1 ? 3.2 : 1.7) * storm.dir * (1.3 - f);
        const r = Math.sqrt(f) * reach;
        const x = ox + Math.cos(spin) * r;
        const z = oz + Math.sin(spin) * r;
        const h = 0.6 + Math.sin(i * 1.7 + this.elapsed * 2) * 0.8 * (1 - f);
        this.clusterPosRad[c * 4] = x;
        this.clusterPosRad[c * 4 + 1] = h * cosT - z * sinT;
        this.clusterPosRad[c * 4 + 2] = h * sinT + z * cosT;
        this.clusterPosRad[c * 4 + 3] = 3.4 + (1 - f) * 2.2;
        this.clusterMeta[c * 2] = 3;
        this.clusterMeta[c * 2 + 1] = 0;
        c += 1;
      }
    }
    if (c === 0) return;
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.progClusters);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progClusters, 'uViewProj'), false, this.viewProj);
    gl.uniform1f(gl.getUniformLocation(this.progClusters, 'uViewportH'), this.canvas.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.clusterPosBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.clusterPosRad.subarray(0, c * 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.clusterMetaBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.clusterMeta.subarray(0, c * 2));
    gl.bindVertexArray(this.clusterVao);
    gl.drawArrays(gl.POINTS, 0, c);
    gl.depthMask(true);
  }

  /** 고리 칸, 미리보기 길, 폭풍 화살표, 바깥 궤도를 굵은 띠(삼각형)로 만든다. */
  private buildRingRibbons(spec: StarFleetStageSpec, run: StarFleetRun, camDist: number, pose: FleetPose): number {
    let cursor = 0;
    const data = this.lineData;
    const cosT = Math.cos(spec.planetTiltRad);
    const sinT = Math.sin(spec.planetTiltRad);
    const vert = (ang: number, rad: number, flat: boolean, c: Vec3, a: number) => {
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      data[cursor++] = x;
      data[cursor++] = flat ? 0 : -z * sinT;
      data[cursor++] = flat ? z : z * cosT;
      data[cursor++] = c[0];
      data[cursor++] = c[1];
      data[cursor++] = c[2];
      data[cursor++] = a;
    };
    const band = (a0: number, a1: number, r0: number, r1: number, c: Vec3, alpha: number, steps: number, flat = false) => {
      if (cursor + steps * 42 > data.length) return;
      for (let i = 0; i < steps; i += 1) {
        const p = a0 + ((a1 - a0) * i) / steps;
        const q = a0 + ((a1 - a0) * (i + 1)) / steps;
        vert(p, r0, flat, c, alpha); vert(p, r1, flat, c, alpha); vert(q, r1, flat, c, alpha);
        vert(p, r0, flat, c, alpha); vert(q, r1, flat, c, alpha); vert(q, r0, flat, c, alpha);
      }
    };
    /** 고리 방향을 가리키는 화살촉 하나. */
    const arrow = (ang: number, dir: number, rad: number, size: number, c: Vec3, alpha: number) => {
      if (cursor + 21 > data.length) return;
      const d = (size * dir) / rad;
      vert(ang + d, rad, false, c, alpha);
      vert(ang - d * 0.5, rad + size * 0.8, false, c, alpha);
      vert(ang - d * 0.5, rad - size * 0.8, false, c, alpha);
    };

    const R = spec.ringRadius;
    const span = (Math.PI * 2) / spec.sectorCount;
    const turn = this.flightTurn();
    const beat = 0.5 + 0.5 * Math.sin(this.elapsed * 5);

    if (this.fractureProgress < 0.6) {
      const fade = 1 - this.fractureProgress / 0.6;
      for (const s of spec.sectors) {
        const locked = run.locked[s.index] === true && pose.pending !== s.index;
        const c = FORMATION_RGB[['equatorial', 'polar', 'cross'].indexOf(s.preferredFormation)]!;
        const a0 = s.angleRad - span * 0.46;
        const a1 = s.angleRad + span * 0.46;
        band(a0, a1, R - 1.5, R + 1.5, c, (locked ? 0.3 : 0.1) * fade, 8);
        band(a0, a1, R - 1.72, R - 1.5, c, (locked ? 0.95 : 0.45) * fade, 8);
        band(a0, a1, R + 1.5, R + 1.72, c, (locked ? 0.95 : 0.45) * fade, 8);
        if (!locked && s.deadline !== null && !run.burst[s.index]) {
          const left = s.deadline - turn;
          band(a0, a1, R + 1.95, R + 2.25, [1, 0.45, 0.25], (left <= 2 ? 0.4 + 0.6 * beat : 0.75) * fade, 8);
        }
      }
    }

    // 이은 칸에서 양쪽으로 번지는 빛의 앞머리.
    if (this.surge) {
      const k = this.surge.at / 1.3;
      const glow = (1 - k) ** 1.4;
      const reach = (1 - (1 - k) ** 2.2) * Math.PI;
      for (const d of [-1, 1]) {
        for (let i = 0; i < 6; i += 1) {
          const head = Math.max(0, reach - i * 0.07);
          const tail = Math.max(0, reach - (i + 1) * 0.07);
          band(this.surge.angle + d * tail, this.surge.angle + d * head, R - 1.7, R + 1.7, [1, 0.95, 0.8], glow * (1 - i / 6) * 0.95, 2);
        }
      }
    }

    const danger: Vec3 = [1, 0.42, 0.24];
    if (!run.beltFormed) {
      for (const storm of spec.storms) {
        const ang = this.stormAngle(spec, storm, turn);
        // 화살표는 다음 턴에 움직일 폭풍에만 붙는다. 없으면 한 턴 쉰다.
        if (storm.every === 1 || (Math.floor(turn) + 1) % storm.every === 0) {
          arrow(ang + storm.dir * span * 0.5, storm.dir, R - 3.6, 2.1, danger, 0.95);
        }
      }
    }

    const route = this.flight ? null : this.route;
    if (route && run.phase === 'active') {
      const from = spec.sectors[route.from]!.angleRad;
      const c: Vec3 = route.hits.length + route.bursts.length > 0 ? danger : [0.92, 0.98, 1];
      const total = route.steps * span;
      band(from, from + route.dir * total, R + 2.75, R + 3.05, c, 0.6, Math.max(4, route.steps * 6));
      const marks = Math.max(2, route.steps * 2);
      for (let i = 0; i < marks; i += 1) {
        const f = ((i + (this.reducedMotion ? 0.5 : this.elapsed * 0.9)) % marks) / marks;
        arrow(from + route.dir * total * f, route.dir, R + 2.9, 1.15, c, 0.95);
      }
    }

    // Outer star-system ecliptic orbits fade in smoothly as camera zooms out.
    const sysAlpha = Math.max(0, Math.min(0.42, (camDist - 110) / 140));
    if (sysAlpha > 0.01) {
      for (const rad of [82, 138, 210]) band(0, Math.PI * 2, rad, rad + 0.5, [0.38, 0.56, 0.78], sysAlpha, 64, true);
    }
    return cursor / 7;
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
  }
}
