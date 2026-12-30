/**
 * Isometric City v2 — Custom WebGL 2 PBR 3D City Renderer (zero Three.js / R3F).
 *
 * Uses the frozen OIYO Engine v2.0 math/mesh primitives (`src/lib/games/engine/pbr-3d.ts`),
 * `FrameBudgetGovernor`, `probeGraphicsBackend`, and `createShake` to render:
 *  - 1024x1024 (desktop) / 512x512 (mobile) light-space PCF soft shadow map
 *  - Cook-Torrance GGX PBR + ACES Filmic tone mapping + atmospheric horizon fog
 *  - Dynamic sun/moon arc, golden hour, dusk streetlights, and lit apartment/office windows
 *  - Multi-part 3D architectural buildings (Lv 1-3 residential, commercial, park, civic, power)
 *  - Wet-sheen rain asphalt, animated waterfront reflections, A* 3D vehicles & pedestrians
 *  - Exact orthographic ray-plane picking + pulsing onboarding beacon for mobile first-minute UX
 */

import type { FussKind } from "./isometric-city-fuss";
import { FrameBudgetGovernor } from "./gravity-atlas/frame-governor";
import { createShake } from "./juice";
import {
  buildBoxMesh,
  buildDiscMesh,
  invertMat4,
  lookAtMat4,
  mergeMeshes,
  multiplyMat4,
  orthoMat4,
  revolveProfile,
  type MeshData,
} from "./engine/pbr-3d";
import {
  GRID_SIZE,
  createMobilityRoutes,
  getCell,
  hasAdjacentRoad,
  isBuilding,
  placementReason,
  type BuildTool,
  type BuildableKind,
  type CityCell,
  type CityState,
  type GridPoint,
  type Weather,
} from "./isometric-city";

export const CELL_SIZE = 2.0;
export const WORLD_SIZE = GRID_SIZE * CELL_SIZE;
const HALF_WORLD = WORLD_SIZE / 2;

export interface CityCameraState {
  yaw: number;
  pitch: number;
  zoom: number; // world half-height in meters
  panX: number;
  panZ: number;
}

export interface CityLightingState {
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  sunDir: [number, number, number];
  sunColor: [number, number, number];
  sunIntensity: number;
  ambientSky: [number, number, number];
  ambientGround: [number, number, number];
  nightFactor: number;
  wetness: number;
  fogDensity: number;
}

const FUSS_SIZE: Record<FussKind, number> = { ducks: 1.75, ufo: 1.5, cat: 2, ghost: 1.9, robot: 2, whale: 1.5 };

type DrawInstance = (
  mesh: GpuMesh,
  ox: number,
  oy: number,
  oz: number,
  sx: number,
  sy: number,
  sz: number,
  yaw: number,
  color: readonly [number, number, number, number],
  rough: number,
  metal: number,
  emissive: number,
  seed: number,
  matKind: number,
  shadowPass: boolean,
) => void;

export interface CityRenderInput {
  city: CityState;
  tool: BuildTool;
  hovered: GridPoint | null;
  selected: GridPoint | null;
  hintCell: GridPoint | null;
  coarse: boolean;
  reducedMotion: boolean;
  /** 찾아온 손님. shown 은 0(없음)에서 1(다 나타남). */
  fuss?: { kind: FussKind; at: GridPoint; shown: number } | null;
}

interface GpuMesh {
  vao: WebGLVertexArrayObject | null;
  vboPos: WebGLBuffer;
  vboNorm: WebGLBuffer;
  ibo: WebGLBuffer;
  count: number;
}

interface VehicleAgent {
  route: GridPoint[];
  progress: number;
  speed: number;
  color: [number, number, number];
  isBus: boolean;
}

interface PedestrianAgent {
  route: GridPoint[];
  progress: number;
  speed: number;
  sideOffset: number;
  color: [number, number, number];
}

// ─── Pure Grid / Camera / Picking Math (Exported & Tested) ───────────────────

export function gridToWorld(x: number, z: number): { x: number; z: number } {
  return {
    x: (x - (GRID_SIZE - 1) / 2) * CELL_SIZE,
    z: (z - (GRID_SIZE - 1) / 2) * CELL_SIZE,
  };
}

export function buildCityCameraMatrices(
  cam: CityCameraState,
  aspect: number,
  outView = new Float32Array(16),
  outProj = new Float32Array(16),
  outViewProj = new Float32Array(16),
): { eye: [number, number, number]; view: Float32Array; proj: Float32Array; viewProj: Float32Array } {
  const dist = 56;
  const horiz = Math.cos(cam.pitch) * dist;
  const eye: [number, number, number] = [
    cam.panX + Math.sin(cam.yaw) * horiz,
    Math.sin(cam.pitch) * dist,
    cam.panZ + Math.cos(cam.yaw) * horiz,
  ];
  const target: [number, number, number] = [cam.panX, 0.4, cam.panZ];
  lookAtMat4(eye, target, [0, 1, 0], outView);
  const halfH = Math.max(7, Math.min(30, cam.zoom));
  const halfW = halfH * Math.max(0.4, aspect);
  orthoMat4(-halfW, halfW, -halfH, halfH, 1, 160, outProj);
  multiplyMat4(outProj, outView, outViewProj);
  return { eye, view: outView, proj: outProj, viewProj: outViewProj };
}

export function screenToCityCell(
  ndcX: number,
  ndcY: number,
  invViewProj: ArrayLike<number>,
  planeY = 0.08,
): GridPoint | null {
  const unproject = (z: number): [number, number, number] => {
    const x = invViewProj[0] * ndcX + invViewProj[4] * ndcY + invViewProj[8] * z + invViewProj[12];
    const y = invViewProj[1] * ndcX + invViewProj[5] * ndcY + invViewProj[9] * z + invViewProj[13];
    const zz = invViewProj[2] * ndcX + invViewProj[6] * ndcY + invViewProj[10] * z + invViewProj[14];
    const w = invViewProj[3] * ndcX + invViewProj[7] * ndcY + invViewProj[11] * z + invViewProj[15];
    const invW = Math.abs(w) > 1e-8 ? 1 / w : 1;
    return [x * invW, y * invW, zz * invW];
  };
  const nearPt = unproject(-1);
  const farPt = unproject(1);
  const dy = farPt[1] - nearPt[1];
  if (Math.abs(dy) < 1e-6) return null;
  const t = (planeY - nearPt[1]) / dy;
  const wx = nearPt[0] + (farPt[0] - nearPt[0]) * t;
  const wz = nearPt[2] + (farPt[2] - nearPt[2]) * t;
  const gx = Math.floor((wx + HALF_WORLD) / CELL_SIZE);
  const gz = Math.floor((wz + HALF_WORLD) / CELL_SIZE);
  if (gx < 0 || gz < 0 || gx >= GRID_SIZE || gz >= GRID_SIZE) return null;
  return { x: gx, z: gz };
}

function mix3(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export function computeCityLighting(minuteOfDay: number, weather: Weather): CityLightingState {
  const hour = (minuteOfDay / 60) % 24;
  // Sun elevation peaks at noon (12:00), dips below horizon before 6:00 and after 19:00.
  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const rawElev = Math.sin(sunAngle);
  const nightFactor = Math.max(0, Math.min(1, (-rawElev + 0.14) / 0.42));
  const goldenFactor = Math.max(0, 1 - Math.abs(rawElev - 0.16) / 0.32) * (1 - nightFactor * 0.7);

  // Sun vector sweeps east -> south -> west; at night, cool moon sits high-northwest.
  const sunElev = Math.max(0.28, rawElev * 0.85 + 0.22);
  const sunAz = (hour / 24) * Math.PI * 1.4 - 0.5;
  const sx = nightFactor > 0.7 ? -0.55 : Math.cos(sunAz) * 0.82;
  const sy = nightFactor > 0.7 ? 0.88 : sunElev;
  const sz = nightFactor > 0.7 ? -0.45 : Math.sin(sunAz) * 0.52 + 0.35;
  const sLen = Math.hypot(sx, sy, sz) || 1;
  const sunDir: [number, number, number] = [sx / sLen, sy / sLen, sz / sLen];

  let skyTop = mix3([0.32, 0.57, 0.86], [0.04, 0.07, 0.16], nightFactor);
  let skyHorizon = mix3([0.74, 0.85, 0.94], [0.09, 0.14, 0.25], nightFactor);
  skyTop = mix3(skyTop, [0.46, 0.44, 0.62], goldenFactor * 0.6);
  skyHorizon = mix3(skyHorizon, [0.97, 0.68, 0.46], goldenFactor * 0.82);

  let sunColor = mix3([1.06, 0.98, 0.88], [0.45, 0.58, 0.84], nightFactor);
  sunColor = mix3(sunColor, [1.15, 0.74, 0.42], goldenFactor * 0.85);

  let sunIntensity = (1 - nightFactor) * 2.45 + nightFactor * 0.72;
  let ambientSky = mix3([0.52, 0.66, 0.82], [0.14, 0.19, 0.32], nightFactor);
  let ambientGround = mix3([0.28, 0.31, 0.24], [0.07, 0.08, 0.12], nightFactor);

  let wetness = 0;
  let fogDensity = 0.0022;
  if (weather === "rain") {
    skyTop = mix3(skyTop, [0.22, 0.29, 0.36], 0.58);
    skyHorizon = mix3(skyHorizon, [0.42, 0.49, 0.54], 0.62);
    sunIntensity *= 0.62;
    wetness = 0.9;
    fogDensity = 0.011;
  } else if (weather === "fog") {
    skyHorizon = mix3(skyHorizon, [0.76, 0.8, 0.82], 0.65 * (1 - nightFactor * 0.65));
    sunIntensity *= 0.78;
    wetness = 0.2;
    fogDensity = 0.019;
  }

  return {
    skyTop,
    skyHorizon,
    sunDir,
    sunColor,
    sunIntensity,
    ambientSky,
    ambientGround,
    nightFactor,
    wetness,
    fogDensity,
  };
}

// ─── Multi-Part Procedural Architectural Mesh Library ────────────────────────

export interface CityMeshLibrary {
  readonly box: MeshData;
  readonly disc: MeshData;
  readonly cylinder: MeshData;
  readonly treeCanopy: MeshData;
  readonly pitchedRoof: MeshData;
  readonly coolingTower: MeshData;
  readonly dome: MeshData;
  /** 지름 1, 가운데가 원점인 공. 손님들의 둥근 몸. */
  readonly ball: MeshData;
  readonly cone: MeshData;
}

function buildPitchedRoofMesh(): MeshData {
  // Simple architectural hipped / gabled roof cap centered on XZ, y in [0, 0.45].
  const base = buildBoxMesh(1.38, 0.12, 1.38, 0, 0.06, 0);
  const mid = buildBoxMesh(1.06, 0.14, 1.06, 0, 0.19, 0);
  const ridge = buildBoxMesh(0.68, 0.14, 0.68, 0, 0.33, 0);
  const cap = buildBoxMesh(0.28, 0.09, 0.28, 0, 0.44, 0);
  return mergeMeshes([base, mid, ridge, cap]);
}

export function buildCityMeshLibrary(): CityMeshLibrary {
  const box = buildBoxMesh(1, 1, 1, 0, 0.5, 0);
  const ball = revolveProfile(
    Array.from({ length: 15 }, (_, i): [number, number] => {
      const a = (i / 14) * Math.PI;
      return [Math.max(0.004, Math.sin(a) * 0.5), -Math.cos(a) * 0.5];
    }),
    24,
  );
  const cone = revolveProfile([[0.5, 0], [0.3, 0.45], [0.02, 1]], 16);
  const disc = buildDiscMesh(0.5, 24);
  const cylinder = revolveProfile(
    [
      [0.01, 0],
      [0.5, 0],
      [0.5, 1.0],
      [0.01, 1.0],
    ],
    18,
  );
  const treeCanopy = revolveProfile(
    [
      [0.02, 0.0],
      [0.36, 0.14],
      [0.48, 0.38],
      [0.42, 0.68],
      [0.24, 0.9],
      [0.01, 1.0],
    ],
    14,
  );
  const coolingTower = revolveProfile(
    [
      [0.48, 0.0],
      [0.42, 0.28],
      [0.32, 0.62],
      [0.35, 0.92],
      [0.38, 1.0],
      [0.3, 1.0],
      [0.27, 0.92],
    ],
    20,
  );
  const dome = revolveProfile(
    [
      [0.5, 0.0],
      [0.49, 0.22],
      [0.42, 0.5],
      [0.28, 0.78],
      [0.12, 0.95],
      [0.01, 1.0],
    ],
    18,
  );
  return {
    box,
    ball,
    cone,
    disc,
    cylinder,
    treeCanopy,
    pitchedRoof: buildPitchedRoofMesh(),
    coolingTower,
    dome,
  };
}

// ─── GLSL Shaders (Shadow Map Pass + Photorealistic PBR Urban Pass) ──────────

const SHADOW_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightViewProj;
uniform vec3 uOffset;
uniform vec3 uScale;
uniform float uYaw;
void main() {
  vec3 sp = aPos * uScale;
  float c = cos(uYaw), s = sin(uYaw);
  vec3 rp = vec3(sp.x * c - sp.z * s, sp.y, sp.x * s + sp.z * c);
  gl_Position = uLightViewProj * vec4(rp + uOffset, 1.0);
}
`;

const SHADOW_FRAG = /* glsl */ `#version 300 es
precision highp float;
void main() {}
`;

const CITY_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;

uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform vec3 uOffset;
uniform vec3 uScale;
uniform float uYaw;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vLocalPos;
out vec4 vLightSpacePos;
out vec2 vScreenUv;

void main() {
  vec3 sp = aPos * uScale;
  float c = cos(uYaw), s = sin(uYaw);
  vec3 rp = vec3(sp.x * c - sp.z * s, sp.y, sp.x * s + sp.z * c);
  vec3 rn = normalize(vec3(aNormal.x * c - aNormal.z * s, aNormal.y, aNormal.x * s + aNormal.z * c));
  vec3 world = rp + uOffset;
  vWorldPos = world;
  vNormal = rn;
  vLocalPos = aPos;
  vLightSpacePos = uLightViewProj * vec4(world, 1.0);
  vec4 clip = uViewProj * vec4(world, 1.0);
  vScreenUv = (clip.xy / max(0.0001, clip.w)) * 0.5 + 0.5;
  gl_Position = clip;
}
`;

const CITY_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vLocalPos;
in vec4 vLightSpacePos;
in vec2 vScreenUv;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uSkyHorizon;
uniform float uNight;
uniform float uWetness;
uniform float uFogDensity;
uniform float uTime;

uniform vec4 uColor;
uniform vec4 uPbr;      // x=roughness, y=metallic, z=emissiveStrength, w=seed
uniform int uMatKind;   // 0=water, 1=grass, 2=concrete, 3=road, 4=residential, 5=glassTower, 6=foliage, 7=roof/trim, 8=emissive, 9=overlay
uniform sampler2D uShadowMap;
uniform float uShadowEnabled;

out vec4 outColor;

const float PI = 3.14159265;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float D_GGX(float NdotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  return a2 / max(0.0001, PI * d * d);
}

float G_SchlickGGX(float NdotV, float rough) {
  float r = rough + 1.0;
  float k = (r * r) / 8.0;
  return NdotV / max(0.0001, NdotV * (1.0 - k) + k);
}

vec3 F_Schlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

float calcShadow(vec4 lightPos, float NdotL) {
  if (uShadowEnabled < 0.5) return 1.0;
  vec3 proj = lightPos.xyz / max(0.0001, lightPos.w);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;
  float bias = max(0.0022 * (1.0 - NdotL), 0.0009);
  vec2 texel = vec2(1.0 / 1024.0);
  float lit = 0.0;
  for (int x = -1; x <= 1; x += 1) {
    for (int y = -1; y <= 1; y += 1) {
      float depth = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel * 1.45).r;
      lit += (proj.z - bias <= depth) ? 1.0 : 0.0;
    }
  }
  return mix(0.24, 1.0, lit / 9.0);
}

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  // Overlay / beacon / rain streak.
  if (uMatKind == 9) {
    outColor = uColor;
    return;
  }

  // Pure emissive lantern / headlight / spire beacon.
  if (uMatKind == 8) {
    vec3 glow = uColor.rgb * (1.2 + uPbr.z * 1.8);
    vec3 ldr = pow(acesFilmic(glow), vec3(1.0 / 2.2));
    outColor = vec4(ldr, uColor.a);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  // 색표는 화면색 기준이라 빛 계산 전에 펴 준다. 그대로 쓰면 온통 허옇게 뜬다.
  vec3 base = pow(uColor.rgb, vec3(1.75));
  float rough = clamp(uPbr.x, 0.08, 0.98);
  float metallic = clamp(uPbr.y, 0.0, 1.0);
  vec3 emissive = vec3(0.0);
  float ao = 1.0;

  if (uMatKind == 0) {
    // Shimmering waterfront with dual wave ripples.
    vec2 p1 = vWorldPos.xz * 0.42 + vec2(uTime * 0.25, uTime * 0.14);
    vec2 p2 = vWorldPos.xz * 0.78 - vec2(uTime * 0.18, uTime * 0.22);
    float w1 = noise2(p1) - 0.5;
    float w2 = noise2(p2) - 0.5;
    N = normalize(vec3((w1 + w2) * 0.14, 1.0, (w1 - w2) * 0.14));
    rough = mix(0.14, 0.24, uWetness);
    metallic = 0.06;
    float shore = smoothstep(18.0, 21.5, max(abs(vWorldPos.x), abs(vWorldPos.z)));
    base = mix(base * 1.18, base * 0.78, shore);
  } else if (uMatKind == 1) {
    // Landscaped city turf with subtle parcel grid lines & grass texture.
    float g = noise2(vWorldPos.xz * 2.8);
    float fine = noise2(vWorldPos.xz * 12.0);
    vec2 tileUv = fract((vWorldPos.xz + 18.0) / 2.0);
    float border = smoothstep(0.45, 0.495, max(abs(tileUv.x - 0.5), abs(tileUv.y - 0.5)));
    base *= mix(0.92, 1.07, g) * mix(0.96, 1.04, fine);
    base = mix(base, base * 0.87, border * 0.45);
    rough = mix(0.92, 0.65, uWetness * 0.4);
  } else if (uMatKind == 2) {
    // Architectural concrete / granite curb.
    float speck = noise2(vWorldPos.xz * 8.5 + vWorldPos.y * 4.0);
    base *= mix(0.93, 1.05, speck);
    rough = mix(rough, 0.35, uWetness * 0.6);
  } else if (uMatKind == 3) {
    // Wet-capable urban asphalt.
    float grain = noise2(vWorldPos.xz * 14.0);
    base *= mix(0.9, 1.08, grain);
    rough = mix(0.84, 0.22, uWetness);
    float puddle = smoothstep(0.55, 0.78, noise2(vWorldPos.xz * 1.4));
    rough = mix(rough, 0.12, puddle * uWetness);
  } else if (uMatKind == 4 || uMatKind == 5) {
    // Architectural facade with procedural stories, mullions, and warmly lit windows at dusk/night!
    bool isWall = abs(N.y) < 0.45;
    if (isWall) {
      float wallU = abs(N.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
      float wallV = vWorldPos.y;
      float cols = uMatKind == 5 ? 3.2 : 2.5;
      float rows = uMatKind == 5 ? 2.4 : 2.1;
      vec2 cellId = floor(vec2(wallU * cols, wallV * rows));
      vec2 f = fract(vec2(wallU * cols, wallV * rows));
      float padX = uMatKind == 5 ? 0.12 : 0.2;
      float padY = uMatKind == 5 ? 0.16 : 0.22;
      bool inWindow = wallV > 0.32 && f.x > padX && f.x < (1.0 - padX) && f.y > padY && f.y < (1.0 - padY);
      float floorSlab = smoothstep(0.08, 0.0, f.y);
      if (inWindow) {
        float winRand = hash21(cellId + vec2(uPbr.w, 13.7));
        float litThreshold = mix(0.88, 0.26, uNight);
        float isLit = step(litThreshold, winRand);
        vec3 glassTint = uMatKind == 5 ? vec3(0.24, 0.36, 0.44) : vec3(0.18, 0.24, 0.3);
        vec3 warmGlow = uMatKind == 5
          ? mix(vec3(0.95, 0.88, 0.68), vec3(0.65, 0.88, 1.0), step(0.65, winRand))
          : mix(vec3(1.0, 0.82, 0.5), vec3(1.0, 0.92, 0.72), winRand);
        base = glassTint;
        rough = 0.12;
        metallic = uMatKind == 5 ? 0.55 : 0.18;
        emissive = warmGlow * isLit * mix(0.12, 1.65, uNight);
      } else {
        float masonry = noise2(vec2(wallU * 5.0, wallV * 5.0));
        base *= mix(0.93, 1.05, masonry) * (1.0 - floorSlab * 0.12);
        rough = uMatKind == 5 ? 0.32 : 0.78;
      }
      // Subtle grounded crevice AO near street level.
      ao *= mix(0.72, 1.0, smoothstep(0.0, 0.75, vWorldPos.y));
    } else {
      // Roof surface with subtle gravel / membrane texture.
      float roofTex = noise2(vWorldPos.xz * 6.0);
      base *= mix(0.82, 0.96, roofTex);
      rough = mix(0.76, 0.35, uWetness * 0.5);
    }
  } else if (uMatKind == 6) {
    // Dappled tree canopy foliage.
    float leaf = noise2(vWorldPos.xz * 7.0 + vWorldPos.y * 5.0);
    base *= mix(0.82, 1.16, leaf);
    rough = 0.88;
  } else if (uMatKind == 7) {
    // Roof trim, awnings, copper, solar panels.
    float tex = noise2(vWorldPos.xz * 9.0);
    base *= mix(0.94, 1.06, tex);
    rough = mix(rough, 0.25, uWetness * 0.4);
  }

  vec3 L = normalize(uSunDir);
  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 0.001);
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  vec3 F0 = mix(vec3(0.04), base, metallic);
  vec3 F = F_Schlick(HdotV, F0);
  float D = D_GGX(NdotH, rough);
  float G = G_SchlickGGX(NdotV, rough) * G_SchlickGGX(NdotL, rough);
  vec3 spec = (D * G * F) / max(0.001, 4.0 * NdotV * NdotL);
  vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);

  float shadow = calcShadow(vLightSpacePos, NdotL);
  // Soft backlit foliage wrap.
  float diffuseTerm = uMatKind == 6 ? clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0) : NdotL;
  vec3 direct = (kD * base / PI * diffuseTerm + spec) * uSunColor * uSunIntensity * shadow;

  // Hemisphere sky/ground IBL + sky reflection for glass & water.
  vec3 hemi = mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5);
  vec3 R = reflect(-V, N);
  vec3 envRefl = mix(uAmbientGround, uSkyHorizon * 1.15, clamp(R.y * 0.7 + 0.4, 0.0, 1.0));
  vec3 F_env = F_Schlick(NdotV, F0);
  vec3 ibl = (kD * base * hemi * 0.92 + envRefl * F_env * mix(0.9, 0.14, rough)) * ao;

  // Subtle warm streetlamp uplight on lower facades and roads at night.
  float streetGlow = uNight * (1.0 - smoothstep(0.0, 2.2, vWorldPos.y)) * 0.14;
  vec3 nightBounce = vec3(1.0, 0.76, 0.42) * streetGlow * base;

  vec3 hdr = direct + ibl + emissive + nightBounce;

  // Atmospheric distance haze.
  float dist = length(vWorldPos - uCameraPos);
  float fog = 1.0 - exp(-pow(max(0.0, dist - 34.0) * uFogDensity, 1.6));
  hdr = mix(hdr, uSkyHorizon, clamp(fog, 0.0, 0.72));

  // Subtle editorial vignette.
  vec2 centered = vScreenUv - 0.5;
  hdr *= clamp(1.0 - dot(centered, centered) * 0.22, 0.82, 1.0);

  vec3 ldr = acesFilmic(hdr);
  ldr = pow(max(ldr, vec3(0.0)), vec3(1.0 / 2.2));
  outColor = vec4(ldr, uColor.a);
}
`;

// ─── WebGL2 City Renderer Class ──────────────────────────────────────────────

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("Failed to create WebGL shader");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || "shader compile error";
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error("Failed to create WebGL program");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "program link error";
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

const CAR_PALETTE: readonly [number, number, number][] = [
  [0.92, 0.91, 0.88], // pearl white
  [0.24, 0.34, 0.48], // slate blue
  [0.95, 0.74, 0.22], // city cab yellow
  [0.64, 0.24, 0.22], // burgundy
  [0.32, 0.36, 0.38], // graphite
  [0.25, 0.48, 0.38], // sage green
];

const RES_PALETTE: readonly [number, number, number][] = [
  [0.84, 0.72, 0.58], // warm limestone
  [0.78, 0.56, 0.44], // terracotta brick
  [0.88, 0.82, 0.72], // cream stucco
  [0.72, 0.62, 0.54], // sandstone
];

const COM_PALETTE: readonly [number, number, number][] = [
  [0.44, 0.56, 0.62], // steel blue glass
  [0.52, 0.6, 0.64], // silver glass
  [0.4, 0.52, 0.54], // teal curtain wall
];

export class IsometricCityRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly shadowProgram: WebGLProgram;
  private readonly shadowFbo: WebGLFramebuffer | null;
  private readonly shadowTex: WebGLTexture | null;
  private readonly shadowSize: number;
  private readonly shadowReady: boolean;

  private readonly uViewProj: WebGLUniformLocation | null;
  private readonly uLightViewProj: WebGLUniformLocation | null;
  private readonly uOffset: WebGLUniformLocation | null;
  private readonly uScale: WebGLUniformLocation | null;
  private readonly uYaw: WebGLUniformLocation | null;
  private readonly uCameraPos: WebGLUniformLocation | null;
  private readonly uSunDir: WebGLUniformLocation | null;
  private readonly uSunColor: WebGLUniformLocation | null;
  private readonly uSunIntensity: WebGLUniformLocation | null;
  private readonly uAmbientSky: WebGLUniformLocation | null;
  private readonly uAmbientGround: WebGLUniformLocation | null;
  private readonly uSkyHorizon: WebGLUniformLocation | null;
  private readonly uNight: WebGLUniformLocation | null;
  private readonly uWetness: WebGLUniformLocation | null;
  private readonly uFogDensity: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private readonly uColor: WebGLUniformLocation | null;
  private readonly uPbr: WebGLUniformLocation | null;
  private readonly uMatKind: WebGLUniformLocation | null;
  private readonly uShadowMap: WebGLUniformLocation | null;
  private readonly uShadowEnabled: WebGLUniformLocation | null;

  private readonly suLightViewProj: WebGLUniformLocation | null;
  private readonly suOffset: WebGLUniformLocation | null;
  private readonly suScale: WebGLUniformLocation | null;
  private readonly suYaw: WebGLUniformLocation | null;

  private readonly meshes: Record<keyof CityMeshLibrary, GpuMesh>;
  private readonly governor = new FrameBudgetGovernor({ initialScale: 1 });
  private readonly shake = createShake();

  private readonly view = new Float32Array(16);
  private readonly proj = new Float32Array(16);
  private readonly viewProj = new Float32Array(16);
  private readonly invViewProj = new Float32Array(16);
  private readonly lightView = new Float32Array(16);
  private readonly lightProj = new Float32Array(16);
  private readonly lightViewProj = new Float32Array(16);

  public camera: CityCameraState = {
    yaw: Math.PI * 0.25,
    pitch: 0.62,
    zoom: 13.5,
    panX: 0,
    panZ: 0,
  };

  private lastRevision = -1;
  private vehicles: VehicleAgent[] = [];
  private pedestrians: PedestrianAgent[] = [];
  private buildRiseMap = new Map<string, number>();
  private lastFrameMs = 0;
  /** 사진을 찍는 동안만 쓰는 그림 크기. */
  private photoSize: { w: number; h: number } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, coarse: boolean) {
    const gl = canvas.getContext("webgl2", {
      antialias: !coarse,
      alpha: false,
      powerPreference: coarse ? "default" : "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.shadowSize = coarse ? 512 : 1024;
    if (coarse) this.camera.zoom = 12.5;

    this.program = linkProgram(gl, CITY_VERT, CITY_FRAG);
    this.shadowProgram = linkProgram(gl, SHADOW_VERT, SHADOW_FRAG);

    this.uViewProj = gl.getUniformLocation(this.program, "uViewProj");
    this.uLightViewProj = gl.getUniformLocation(this.program, "uLightViewProj");
    this.uOffset = gl.getUniformLocation(this.program, "uOffset");
    this.uScale = gl.getUniformLocation(this.program, "uScale");
    this.uYaw = gl.getUniformLocation(this.program, "uYaw");
    this.uCameraPos = gl.getUniformLocation(this.program, "uCameraPos");
    this.uSunDir = gl.getUniformLocation(this.program, "uSunDir");
    this.uSunColor = gl.getUniformLocation(this.program, "uSunColor");
    this.uSunIntensity = gl.getUniformLocation(this.program, "uSunIntensity");
    this.uAmbientSky = gl.getUniformLocation(this.program, "uAmbientSky");
    this.uAmbientGround = gl.getUniformLocation(this.program, "uAmbientGround");
    this.uSkyHorizon = gl.getUniformLocation(this.program, "uSkyHorizon");
    this.uNight = gl.getUniformLocation(this.program, "uNight");
    this.uWetness = gl.getUniformLocation(this.program, "uWetness");
    this.uFogDensity = gl.getUniformLocation(this.program, "uFogDensity");
    this.uTime = gl.getUniformLocation(this.program, "uTime");
    this.uColor = gl.getUniformLocation(this.program, "uColor");
    this.uPbr = gl.getUniformLocation(this.program, "uPbr");
    this.uMatKind = gl.getUniformLocation(this.program, "uMatKind");
    this.uShadowMap = gl.getUniformLocation(this.program, "uShadowMap");
    this.uShadowEnabled = gl.getUniformLocation(this.program, "uShadowEnabled");

    this.suLightViewProj = gl.getUniformLocation(this.shadowProgram, "uLightViewProj");
    this.suOffset = gl.getUniformLocation(this.shadowProgram, "uOffset");
    this.suScale = gl.getUniformLocation(this.shadowProgram, "uScale");
    this.suYaw = gl.getUniformLocation(this.shadowProgram, "uYaw");

    const lib = buildCityMeshLibrary();
    this.meshes = {
      box: this.uploadMesh(lib.box),
      disc: this.uploadMesh(lib.disc),
      cylinder: this.uploadMesh(lib.cylinder),
      treeCanopy: this.uploadMesh(lib.treeCanopy),
      pitchedRoof: this.uploadMesh(lib.pitchedRoof),
      coolingTower: this.uploadMesh(lib.coolingTower),
      dome: this.uploadMesh(lib.dome),
      ball: this.uploadMesh(lib.ball),
      cone: this.uploadMesh(lib.cone),
    };

    // Light-space depth shadow map FBO.
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    let ready = false;
    if (tex && fbo) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24,
        this.shadowSize,
        this.shadowSize,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    this.shadowTex = tex;
    this.shadowFbo = fbo;
    this.shadowReady = ready;
  }

  private uploadMesh(mesh: MeshData): GpuMesh {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vboPos = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const vboNorm = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vboPos, vboNorm, ibo, count: mesh.indices.length };
  }

  public triggerPunch(intensity = 0.25): void {
    this.shake.kick(intensity, 180);
  }

  public pickCell(clientX: number, clientY: number): GridPoint | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    return screenToCityCell(ndcX, ndcY, this.invViewProj, 0.08);
  }

  /** 칸 위 h 높이의 점이 화면 어디에 있는지. 말풍선 자리. */
  public projectCell(x: number, z: number, h: number): { x: number; y: number } | null {
    const p = gridToWorld(x, z);
    const m = this.viewProj;
    const w = m[3]! * p.x + m[7]! * h + m[11]! * p.z + m[15]!;
    if (w <= 0) return null;
    const nx = (m[0]! * p.x + m[4]! * h + m[8]! * p.z + m[12]!) / w;
    const ny = (m[1]! * p.x + m[5]! * h + m[9]! * p.z + m[13]!) / w;
    return { x: (nx * 0.5 + 0.5) * this.canvas.clientWidth, y: (0.5 - ny * 0.5) * this.canvas.clientHeight };
  }

  /** 도시 전체가 들어오게 물러나 한 장 찍는다. 그린 직후라야 그림이 남아 있어서 같은 호출 안에서 복사한다. */
  public snapshot(input: CityRenderInput, width: number, height: number): HTMLCanvasElement | null {
    const kept = { ...this.camera };
    const shot = document.createElement("canvas");
    shot.width = width;
    shot.height = height;
    const ctx = shot.getContext("2d");
    if (!ctx) return null;
    try {
      // 건물이 모인 곳을 가운데 두고 꽉 차게 잡는다.
      const spots = input.city.cells.filter((cell) => isBuilding(cell.kind)).map((cell) => gridToWorld(cell.x, cell.z));
      const n = Math.max(1, spots.length);
      const panX = spots.reduce((sum, q) => sum + q.x, 0) / n;
      const panZ = spots.reduce((sum, q) => sum + q.z, 0) / n;
      const reach = Math.sqrt(spots.reduce((sum, q) => sum + (q.x - panX) ** 2 + (q.z - panZ) ** 2, 0) / n);
      this.camera = { yaw: Math.PI * 0.25, pitch: 0.55, zoom: Math.max(6, Math.min(14, reach * 1.05 + 1.5)), panX, panZ };
      this.photoSize = { w: width, h: height };
      this.render({ ...input, hovered: null, selected: null, hintCell: null }, this.lastFrameMs);
      ctx.drawImage(this.canvas, 0, 0, width, height);
      return shot;
    } finally {
      this.camera = kept;
      this.photoSize = null;
    }
  }

  private syncAgents(city: CityState, coarse: boolean): void {
    if (city.revision === this.lastRevision && this.vehicles.length > 0) return;
    this.lastRevision = city.revision;

    const vehicleCount = coarse ? 20 : 38;
    const pedCount = coarse ? 14 : 30;
    const vRoutes = createMobilityRoutes(city, vehicleCount, 2026);
    this.vehicles = vRoutes.map((route, i) => ({
      route,
      progress: (i * 0.37) % Math.max(1, route.length - 1),
      speed: 1.45 + (i % 5) * 0.28,
      color: CAR_PALETTE[i % CAR_PALETTE.length]!,
      isBus: i % 7 === 0,
    }));

    const pRoutes = createMobilityRoutes(city, pedCount, 8801);
    this.pedestrians = pRoutes.map((route, i) => ({
      route,
      progress: (i * 0.53) % Math.max(1, route.length - 1),
      speed: 0.42 + (i % 4) * 0.09,
      sideOffset: i % 2 === 0 ? 0.72 : -0.72,
      color: [
        0.3 + ((i * 37) % 60) / 100,
        0.28 + ((i * 53) % 55) / 100,
        0.34 + ((i * 71) % 55) / 100,
      ],
    }));
  }

  public render(input: CityRenderInput, nowMs: number): void {
    const gl = this.gl;
    const dtSec = this.lastFrameMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
    this.lastFrameMs = nowMs;
    this.governor.recordFrame(dtSec);

    // Resize drawing buffer cleanly with DPR & FrameBudgetGovernor.
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(input.coarse ? 1.5 : 2, window.devicePixelRatio || 1) * this.governor.scale;
    const w = this.photoSize?.w ?? Math.max(1, Math.round(rect.width * dpr));
    const h = this.photoSize?.h ?? Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    this.syncAgents(input.city, input.coarse);
    const lighting = computeCityLighting(input.city.minuteOfDay, input.city.weather);

    // Advance smooth agents (paused if speed === 0 or reducedMotion is set).
    const simStep = input.reducedMotion ? 0 : dtSec * Math.max(0.35, input.city.speed === 0 ? 0 : input.city.speed * 0.7);
    if (simStep > 0) {
      for (const v of this.vehicles) {
        const span = Math.max(1, v.route.length - 1);
        v.progress = (v.progress + simStep * v.speed) % span;
      }
      for (const p of this.pedestrians) {
        const span = Math.max(1, p.route.length - 1);
        p.progress = (p.progress + simStep * p.speed) % span;
      }
    }

    // Update building rise animation.
    const liveKeys = new Set<string>();
    for (const cell of input.city.cells) {
      if (!isBuilding(cell.kind)) continue;
      const key = `${cell.x}:${cell.z}:${cell.kind}:${cell.level}`;
      liveKeys.add(key);
      const cur = this.buildRiseMap.get(key);
      if (cur === undefined) {
        this.buildRiseMap.set(key, input.reducedMotion || cell.placedAt === 0 ? 1 : 0.08);
      } else if (cur < 1) {
        this.buildRiseMap.set(key, Math.min(1, cur + dtSec * 3.8));
      }
    }
    for (const k of this.buildRiseMap.keys()) {
      if (!liveKeys.has(k)) this.buildRiseMap.delete(k);
    }

    // Camera matrices with subtle shake offset.
    const shakeOff = input.reducedMotion ? { x: 0, y: 0 } : this.shake.sample(nowMs);
    const camState: CityCameraState = {
      ...this.camera,
      panX: this.camera.panX + shakeOff.x * 0.03,
      panZ: this.camera.panZ + shakeOff.y * 0.03,
    };
    const { eye } = buildCityCameraMatrices(camState, w / Math.max(1, h), this.view, this.proj, this.viewProj);
    invertMat4(this.viewProj, this.invViewProj);

    // Sun shadow matrix.
    const sunEye: [number, number, number] = [
      lighting.sunDir[0] * 42,
      lighting.sunDir[1] * 42,
      lighting.sunDir[2] * 42,
    ];
    lookAtMat4(sunEye, [0, 0, 0], [0, 1, 0], this.lightView);
    orthoMat4(-27, 27, -27, 27, 6, 95, this.lightProj);
    multiplyMat4(this.lightProj, this.lightView, this.lightViewProj);

    const drawInstance: DrawInstance = (
      mesh: GpuMesh,
      ox: number,
      oy: number,
      oz: number,
      sx: number,
      sy: number,
      sz: number,
      yaw: number,
      color: readonly [number, number, number, number],
      rough: number,
      metal: number,
      emissive: number,
      seed: number,
      matKind: number,
      shadowPass: boolean,
    ) => {
      gl.bindVertexArray(mesh.vao);
      if (shadowPass) {
        gl.uniform3f(this.suOffset, ox, oy, oz);
        gl.uniform3f(this.suScale, sx, sy, sz);
        gl.uniform1f(this.suYaw, yaw);
      } else {
        gl.uniform3f(this.uOffset, ox, oy, oz);
        gl.uniform3f(this.uScale, sx, sy, sz);
        gl.uniform1f(this.uYaw, yaw);
        gl.uniform4f(this.uColor, color[0], color[1], color[2], color[3]);
        gl.uniform4f(this.uPbr, rough, metal, emissive, seed);
        gl.uniform1i(this.uMatKind, matKind);
      }
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    };

    const drawBuildingsAndTraffic = (shadowPass: boolean) => {
      const night = lighting.nightFactor;
      for (const cell of input.city.cells) {
        if (cell.kind === "grass" && !hasAdjacentRoad(input.city, cell.x, cell.z)) this.drawWildTrees(cell, shadowPass, drawInstance);
        if (cell.kind === "hill") {
          this.drawHill(cell, input.city, shadowPass, drawInstance);
          continue;
        }
        if (!isBuilding(cell.kind)) continue;
        const pos = gridToWorld(cell.x, cell.z);
        const key = `${cell.x}:${cell.z}:${cell.kind}:${cell.level}`;
        const rise = this.buildRiseMap.get(key) ?? 1;
        this.drawBuilding(cell, pos.x, pos.z, rise, night, shadowPass, drawInstance);
      }

      // Draw animated 3D vehicles along A* routes.
      for (const v of this.vehicles) {
        if (v.route.length < 2) continue;
        const idx = Math.floor(v.progress);
        const frac = v.progress - idx;
        const a = v.route[idx]!;
        const b = v.route[Math.min(v.route.length - 1, idx + 1)]!;
        const wa = gridToWorld(a.x, a.z);
        const wb = gridToWorld(b.x, b.z);
        const dx = wb.x - wa.x;
        const dz = wb.z - wa.z;
        const yaw = Math.atan2(dx, dz);
        // Right-hand lane offset perpendicular to heading.
        const len = Math.hypot(dx, dz) || 1;
        const rx = (-dz / len) * 0.32;
        const rz = (dx / len) * 0.32;
        const vx = wa.x + dx * frac + rx;
        const vz = wa.z + dz * frac + rz;

        const bodyLen = v.isBus ? 0.92 : 0.62;
        const bodyW = v.isBus ? 0.36 : 0.32;
        const bodyH = v.isBus ? 0.34 : 0.18;
        drawInstance(
          this.meshes.box,
          vx,
          0.16,
          vz,
          bodyW,
          bodyH,
          bodyLen,
          yaw,
          [v.color[0], v.color[1], v.color[2], 1],
          0.26,
          0.35,
          0,
          0,
          7,
          shadowPass,
        );
        if (!v.isBus) {
          drawInstance(
            this.meshes.box,
            vx,
            0.34,
            vz,
            0.27,
            0.14,
            0.34,
            yaw,
            [0.24, 0.31, 0.38, 1],
            0.14,
            0.4,
            0,
            0,
            7,
            shadowPass,
          );
        }
        // Headlights & taillights glow warmly at dusk/night.
        if (!shadowPass && night > 0.25) {
          const fx = (dx / len) * (bodyLen * 0.52);
          const fz = (dz / len) * (bodyLen * 0.52);
          drawInstance(
            this.meshes.box,
            vx + fx,
            0.22,
            vz + fz,
            bodyW * 0.72,
            0.07,
            0.06,
            yaw,
            [1.0, 0.94, 0.72, 1],
            0.2,
            0,
            1.4 * night,
            0,
            8,
            false,
          );
          drawInstance(
            this.meshes.box,
            vx - fx,
            0.22,
            vz - fz,
            bodyW * 0.72,
            0.06,
            0.05,
            yaw,
            [1.0, 0.18, 0.14, 1],
            0.2,
            0,
            1.1 * night,
            0,
            8,
            false,
          );
        }
      }

      // Draw 3D sidewalk pedestrians (non-shadow for crispness + perf).
      if (!shadowPass) {
        for (const p of this.pedestrians) {
          if (p.route.length < 2) continue;
          const idx = Math.floor(p.progress);
          const frac = p.progress - idx;
          const a = p.route[idx]!;
          const b = p.route[Math.min(p.route.length - 1, idx + 1)]!;
          const wa = gridToWorld(a.x, a.z);
          const wb = gridToWorld(b.x, b.z);
          const dx = wb.x - wa.x;
          const dz = wb.z - wa.z;
          const len = Math.hypot(dx, dz) || 1;
          const sx = (-dz / len) * p.sideOffset;
          const sz = (dx / len) * p.sideOffset;
          const px = wa.x + dx * frac + sx;
          const pz = wa.z + dz * frac + sz;
          const bob = Math.abs(Math.sin(nowMs * 0.008 + p.progress * 6)) * 0.03;
          drawInstance(
            this.meshes.cylinder,
            px,
            0.16 + bob,
            pz,
            0.11,
            0.24,
            0.11,
            0,
            [p.color[0], p.color[1], p.color[2], 1],
            0.75,
            0,
            0,
            0,
            7,
            false,
          );
        }
      }
    };

    // ── Pass 1: Light-space depth shadow map ──
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    if (this.shadowReady && this.shadowFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.shadowProgram);
      gl.uniformMatrix4fv(this.suLightViewProj, false, this.lightViewProj);
      drawBuildingsAndTraffic(true);
      if (input.fuss) this.drawFuss(input.fuss, nowMs, input.reducedMotion, drawInstance, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ── Pass 2: Main photorealistic PBR city pass ──
    gl.viewport(0, 0, w, h);
    gl.clearColor(lighting.skyHorizon[0], lighting.skyHorizon[1], lighting.skyHorizon[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uViewProj, false, this.viewProj);
    gl.uniformMatrix4fv(this.uLightViewProj, false, this.lightViewProj);
    gl.uniform3f(this.uCameraPos, eye[0], eye[1], eye[2]);
    gl.uniform3f(this.uSunDir, lighting.sunDir[0], lighting.sunDir[1], lighting.sunDir[2]);
    gl.uniform3f(this.uSunColor, lighting.sunColor[0], lighting.sunColor[1], lighting.sunColor[2]);
    gl.uniform1f(this.uSunIntensity, lighting.sunIntensity);
    gl.uniform3f(this.uAmbientSky, lighting.ambientSky[0], lighting.ambientSky[1], lighting.ambientSky[2]);
    gl.uniform3f(this.uAmbientGround, lighting.ambientGround[0], lighting.ambientGround[1], lighting.ambientGround[2]);
    gl.uniform3f(this.uSkyHorizon, lighting.skyHorizon[0], lighting.skyHorizon[1], lighting.skyHorizon[2]);
    gl.uniform1f(this.uNight, lighting.nightFactor);
    gl.uniform1f(this.uWetness, lighting.wetness);
    gl.uniform1f(this.uFogDensity, lighting.fogDensity);
    gl.uniform1f(this.uTime, nowMs * 0.001);

    if (this.shadowReady && this.shadowTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(this.uShadowMap, 0);
      gl.uniform1f(this.uShadowEnabled, 1.0);
    } else {
      gl.uniform1f(this.uShadowEnabled, 0.0);
    }

    // Waterfront ocean plane around the city island.
    const waterColor = mix3([0.16, 0.42, 0.56], [0.06, 0.14, 0.24], lighting.nightFactor);
    drawInstance(
      this.meshes.box,
      0,
      -1.2,
      0,
      140,
      0.5,
      140,
      0,
      [waterColor[0], waterColor[1], waterColor[2], 1],
      0.16,
      0.08,
      0,
      0,
      0,
      false,
    );

    // Concrete seawall foundation slab & landscaped island turf.
    drawInstance(
      this.meshes.box,
      0,
      -0.88,
      0,
      WORLD_SIZE + 1.2,
      0.86,
      WORLD_SIZE + 1.2,
      0,
      [0.48, 0.49, 0.46, 1],
      0.86,
      0,
      0,
      0,
      2,
      false,
    );
    drawInstance(
      this.meshes.box,
      0,
      -0.02,
      0,
      WORLD_SIZE,
      0.08,
      WORLD_SIZE,
      0,
      [0.43, 0.56, 0.34, 1],
      0.92,
      0,
      0,
      0,
      1,
      false,
    );

    // Rivers & canals carved across the island on Stage 5+.
    this.drawRivers(input.city, lighting.nightFactor, drawInstance);

    // Roads, bridges, crosswalks, curbs, and streetlights.
    this.drawRoads(input.city, lighting.nightFactor, input.coarse, drawInstance);

    // Multi-part buildings + living 3D vehicles + pedestrians.
    drawBuildingsAndTraffic(false);
    if (input.fuss) this.drawFuss(input.fuss, nowMs, input.reducedMotion, drawInstance, false);

    // ── Translucent overlays: hover build ghost, selection frame, first-minute hint beacon, rain ──
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    // Onboarding pulsing golden beacon on the suggested first build lot!
    if (input.hintCell) {
      const hp = gridToWorld(input.hintCell.x, input.hintCell.z);
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);
      drawInstance(
        this.meshes.box,
        hp.x,
        0.1,
        hp.z,
        1.86,
        0.14 + pulse * 0.22,
        1.86,
        0,
        [1.0, 0.82, 0.25, 0.28 + pulse * 0.24],
        0.4,
        0,
        1,
        0,
        9,
        false,
      );
      drawInstance(
        this.meshes.cylinder,
        hp.x,
        0.14,
        hp.z,
        0.42 + pulse * 0.16,
        1.45 + pulse * 0.4,
        0.42 + pulse * 0.16,
        0,
        [1.0, 0.88, 0.38, 0.22 + pulse * 0.18],
        0.4,
        0,
        1,
        0,
        9,
        false,
      );
    }

    if (input.hovered) {
      const ok = placementReason(input.city, input.tool, input.hovered.x, input.hovered.z) === "ok";
      const wp = gridToWorld(input.hovered.x, input.hovered.z);
      const ghostH = input.tool === "road" || input.tool === "bulldoze" ? 0.14 : 1.05;
      drawInstance(
        this.meshes.box,
        wp.x,
        0.09,
        wp.z,
        1.82,
        ghostH,
        1.82,
        0,
        ok ? [0.42, 0.94, 0.56, 0.38] : [0.98, 0.38, 0.32, 0.42],
        0.5,
        0,
        0,
        0,
        9,
        false,
      );
    }

    if (input.selected) {
      const sp = gridToWorld(input.selected.x, input.selected.z);
      drawInstance(
        this.meshes.box,
        sp.x,
        0.09,
        sp.z,
        1.94,
        0.12,
        1.94,
        0,
        [1.0, 0.88, 0.34, 0.55],
        0.3,
        0,
        0,
        0,
        9,
        false,
      );
    }

    // Subtle 3D rain streaks when weather === "rain".
    if (input.city.weather === "rain" && !input.reducedMotion) {
      const drops = input.coarse ? 45 : 95;
      const tSec = nowMs * 0.001;
      for (let i = 0; i < drops; i += 1) {
        const rx = (((i * 73.13) % WORLD_SIZE) - HALF_WORLD);
        const rz = (((i * 41.79) % WORLD_SIZE) - HALF_WORLD);
        const ry = 14 - ((tSec * 18 + i * 1.37) % 14);
        drawInstance(
          this.meshes.box,
          rx,
          ry,
          rz,
          0.035,
          0.85,
          0.035,
          0,
          [0.82, 0.9, 0.98, 0.34],
          0.2,
          0,
          0,
          0,
          9,
          false,
        );
      }
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  /** 찾아온 손님. 둥근 덩어리를 모아 크게 만들고, 늘 보는 사람 쪽을 쳐다본다. */
  private drawFuss(fuss: NonNullable<CityRenderInput["fuss"]>, nowMs: number, still: boolean, draw: DrawInstance, shadow: boolean): void {
    const p = gridToWorld(fuss.at.x, fuss.at.z);
    const t = still ? 0 : nowMs * 0.001;
    // 건물 사이에서도 눈에 띄게 크게.
    const g = Math.max(0.01, fuss.shown) * FUSS_SIZE[fuss.kind];
    const { box, ball, cone, cylinder } = this.meshes;
    type Rgb = readonly [number, number, number];
    /** 앞(+z)을 보는 몸 하나의 자리. 돌리고 옮긴 뒤 조각을 붙인다. */
    const body = (ox: number, oy: number, oz: number, turn: number, size = 1) => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const k = g * size;
      return (mesh: GpuMesh, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Rgb, glow = 0) =>
        draw(
          mesh, p.x + ox * g + (x * c - z * s) * k, 0.1 + oy * g + y * k, p.z + oz * g + (x * s + z * c) * k,
          sx * k, sy * k, sz * k, turn, [color[0], color[1], color[2], 1], 0.55, 0, glow, 0, glow > 0 ? 8 : 7, shadow,
        );
    };
    const face = -this.camera.yaw;
    const ink: Rgb = [0.05, 0.05, 0.07];
    const white: Rgb = [1, 1, 1];
    if (fuss.kind === "ducks") {
      for (let i = 0; i < 6; i += 1) {
        const a = t * 0.55 - (i === 0 ? 0 : 0.35 + i * 0.52);
        const size = i === 0 ? 1.05 : 0.5;
        const hop = Math.abs(Math.sin(t * 6 + i * 1.3)) * 0.07;
        const at = body(Math.cos(a) * 1.05, hop, Math.sin(a) * 1.05, a + Math.sin(t * 6 + i) * 0.12, size);
        const c: Rgb = i === 0 ? [0.97, 0.96, 0.92] : [1, 0.82, 0.22];
        const wing: Rgb = i === 0 ? [0.85, 0.85, 0.82] : [0.95, 0.68, 0.14];
        at(ball, 0, 0.36, 0, 0.74, 0.62, 1, c);
        at(ball, 0, 0.52, -0.48, 0.34, 0.26, 0.4, c);
        at(ball, 0.36, 0.42, -0.06, 0.16, 0.36, 0.62, wing);
        at(ball, -0.36, 0.42, -0.06, 0.16, 0.36, 0.62, wing);
        at(ball, 0, 0.86, 0.36, 0.5, 0.5, 0.48, c);
        at(ball, 0, 0.8, 0.66, 0.28, 0.12, 0.32, [1, 0.5, 0.1]);
        at(ball, 0.19, 0.93, 0.5, 0.09, 0.12, 0.09, ink);
        at(ball, -0.19, 0.93, 0.5, 0.09, 0.12, 0.09, ink);
      }
    } else if (fuss.kind === "ufo") {
      const y = 3.3 + Math.sin(t * 1.6) * 0.22;
      const ship = body(0, y, 0, t * 0.7);
      ship(ball, 0, 0, 0, 3, 0.62, 3, [0.68, 0.73, 0.8]);
      ship(ball, 0, 0.12, 0, 2.1, 0.62, 2.1, [0.5, 0.55, 0.66]);
      ship(ball, 0, 0.36, 0, 1.25, 1.05, 1.25, [0.4, 0.92, 0.85], 0.35);
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        ship(ball, Math.cos(a) * 1.34, -0.02, Math.sin(a) * 1.34, 0.2, 0.2, 0.2, i % 2 ? [1, 0.42, 0.72] : [1, 0.88, 0.35], 1.2);
      }
      const at = body(0, Math.abs(Math.sin(t * 3)) * 0.12, 0, face);
      const green: Rgb = [0.42, 0.82, 0.36];
      if (!shadow) at(cylinder, 0, 0, 0, 1.5, 0.03, 1.5, [0.6, 1, 0.85], 0.5);
      at(ball, 0, 0.42, 0, 0.5, 0.72, 0.42, green);
      at(ball, 0, 1.12, 0, 1, 0.82, 0.78, green);
      at(ball, 0.23, 1.12, 0.31, 0.27, 0.36, 0.2, ink);
      at(ball, -0.23, 1.12, 0.31, 0.27, 0.36, 0.2, ink);
      at(ball, 0.27, 1.2, 0.4, 0.08, 0.1, 0.05, white, 0.6);
      at(ball, -0.19, 1.2, 0.4, 0.08, 0.1, 0.05, white, 0.6);
      for (const side of [1, -1]) {
        at(cylinder, side * 0.22, 1.42, 0, 0.06, 0.36, 0.06, green);
        at(ball, side * 0.22, 1.84, 0, 0.17, 0.17, 0.17, [1, 0.88, 0.35], 0.9);
        at(ball, side * 0.36, 0.52 + (side > 0 ? Math.sin(t * 7) * 0.1 : 0), 0.08, 0.34, 0.16, 0.16, green);
      }
    } else if (fuss.kind === "cat") {
      const at = body(0, 0, 0, face);
      const c: Rgb = [0.92, 0.54, 0.2];
      const dark: Rgb = [0.7, 0.34, 0.1];
      const pale: Rgb = [0.99, 0.93, 0.84];
      const nod = Math.sin(t * 1.5) * 0.04;
      const blink = still || Math.sin(t * 0.9) < 0.96 ? 1 : 0.12;
      at(ball, 0, 0.82, -0.12, 1.55, 1.8, 1.45, c);
      at(ball, 0, 0.72, 0.22, 1.05, 1.3, 1, pale);
      for (const side of [1, -1]) {
        at(ball, side * 0.36, 0.16, 0.72, 0.46, 0.34, 0.56, pale);
        at(cone, side * 0.47, 2.36 + nod, 0.08, 0.56, 0.62, 0.4, c);
        at(cone, side * 0.47, 2.38 + nod, 0.17, 0.32, 0.4, 0.26, [0.95, 0.6, 0.6]);
        at(ball, side * 0.17, 1.78 + nod, 0.66, 0.42, 0.34, 0.32, pale);
        at(ball, side * 0.38, 2.08 + nod, 0.6, 0.27, 0.34 * blink, 0.18, ink);
        if (blink === 1) at(ball, side * 0.38 + 0.06, 2.16 + nod, 0.68, 0.09, 0.1, 0.06, white, 0.6);
        at(ball, side * 0.68, 1.02, -0.2, 0.22, 0.2, 0.8, dark);
        at(ball, side * 0.66, 0.74, -0.2, 0.26, 0.2, 0.8, dark);
      }
      at(ball, 0, 2 + nod, 0.1, 1.55, 1.2, 1.15, c);
      at(ball, 0, 1.9 + nod, 0.8, 0.17, 0.12, 0.1, [0.95, 0.42, 0.48]);
      for (const x of [-0.2, 0, 0.2]) at(ball, x, 2.48 + nod, 0.3, 0.1, 0.2, 0.42, dark);
      for (let i = 0; i < 7; i += 1) {
        const sway = Math.sin(t * 2 - i * 0.45) * 0.05 * i;
        at(ball, 0.72 + i * 0.12 + sway, 0.2 + i * i * 0.032, -0.72, 0.36, 0.36, 0.36, i % 2 ? dark : c);
      }
    } else if (fuss.kind === "ghost") {
      const at = body(0, 0.9 + Math.sin(t * 1.8) * 0.18, 0, face + Math.sin(t * 0.9) * 0.12);
      const c: Rgb = [0.93, 0.95, 1];
      at(ball, 0, 1.45, 0, 1.3, 1.3, 1.15, c, 0.12);
      at(cylinder, 0, 0.35, 0, 1.3, 1.1, 1.15, c, 0.12);
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2;
        at(ball, Math.cos(a) * 0.5, 0.34 + Math.sin(t * 4 + i * 1.4) * 0.05, Math.sin(a) * 0.44, 0.42, 0.46, 0.38, c, 0.12);
      }
      for (const side of [1, -1]) {
        at(ball, side * 0.23, 1.52, 0.5, 0.2, 0.32, 0.16, ink);
        at(ball, side * 0.42, 1.24, 0.46, 0.22, 0.12, 0.1, [1, 0.66, 0.7]);
      }
      at(ball, 0, 1.18, 0.56, 0.16, 0.2, 0.1, ink);
      at(ball, -0.74, 1, 0.24, 0.42, 0.28, 0.32, c, 0.12);
      at(ball, 0.72, 1.02, 0.32, 0.42, 0.28, 0.32, c, 0.12);
      // 손에 든 민원 서류.
      at(box, 0.86, 1.02 + Math.sin(t * 5) * 0.05, 0.42, 0.5, 0.64, 0.05, [1, 0.95, 0.7]);
      for (let i = 0; i < 3; i += 1) at(box, 0.86, 1.18 + i * 0.14 + Math.sin(t * 5) * 0.05, 0.46, 0.34, 0.04, 0.03, [0.5, 0.45, 0.4]);
    } else if (fuss.kind === "robot") {
      const at = body(0, 0, 0, face + Math.sin(t * 1.1) * 0.1);
      const shell: Rgb = [0.9, 0.92, 0.9];
      const steel: Rgb = [0.34, 0.4, 0.46];
      const lean = Math.sin(t * 2.2) * 0.04;
      const alarm = Math.sin(t * 6) > 0 ? 1 : 0.1;
      for (const side of [1, -1]) {
        at(ball, side * 0.36, 0.22, 0.04, 0.4, 0.5, 0.66, steel);
        at(ball, side * 0.74, 1.04, 0, 0.3, 0.3, 0.3, steel);
        at(ball, side * 0.8, 0.72, 0.1, 0.24, 0.66, 0.26, shell);
        at(ball, side * 0.24 + lean, 1.98, 0.5, 0.19, 0.22, 0.1, [0.35, 1, 0.95], 1.1);
      }
      at(ball, 0, 0.88, 0, 1.3, 1.25, 1, shell);
      at(cylinder, 0, 1.38, 0, 0.4, 0.24, 0.4, steel);
      at(ball, lean, 1.95, 0, 1.25, 0.95, 0.95, shell);
      at(ball, lean, 1.96, 0.16, 1, 0.62, 0.72, ink);
      at(cylinder, lean, 2.38, 0, 0.07, 0.34, 0.07, steel);
      at(ball, lean, 2.8, 0, 0.24, 0.24, 0.24, [1, 0.3, 0.25], 1.4 * alarm);
      // 배에 붙은 배터리: 한 칸만 남아 깜박인다.
      at(box, 0, 0.76, 0.42, 0.68, 0.32, 0.12, ink);
      at(box, -0.23, 0.81, 0.5, 0.13, 0.22, 0.08, [1, 0.32, 0.22], 1.3 * alarm);
      for (const x of [-0.06, 0.1, 0.26]) at(box, x, 0.81, 0.5, 0.13, 0.22, 0.08, [0.2, 0.22, 0.25]);
    } else {
      const at = body(0, 4.1 + Math.sin(t * 0.8) * 0.3, 0, face + 0.75 + Math.sin(t * 0.4) * 0.2);
      const c: Rgb = [0.26, 0.45, 0.7];
      const flap = Math.sin(t * 2) * 0.2;
      at(ball, 0, 0, 0, 2, 1.55, 3.4, c);
      at(ball, 0, -0.2, 0.18, 1.8, 1.24, 3.06, [0.9, 0.94, 0.97]);
      at(ball, 0, 0.16, -1.65, 0.8, 0.6, 1.5, c);
      for (const side of [1, -1]) {
        at(ball, side * 0.5, 0.36 + flap, -2.35, 1.1, 0.2, 0.62, c);
        at(ball, side * 1.1, -0.35 - flap * 0.6, 0.35, 1, 0.17, 0.56, c);
        at(ball, side * 0.83, 0.12, 0.98, 0.2, 0.24, 0.24, ink);
        at(ball, side * 0.9, 0.18, 1.04, 0.07, 0.08, 0.08, white, 0.6);
      }
      for (let i = 0; i < 8; i += 1) {
        const q = (t * 0.8 + i / 8) % 1;
        const a = i * 2.4;
        at(ball, Math.cos(a) * q * 0.7, 0.8 + q * 2.6 * (1.15 - q), 0.5 + Math.sin(a) * q * 0.7, 0.2, 0.2, 0.2, [0.78, 0.93, 1], 0.3);
      }
    }
  }

  /** Stage 5+ 강·운하: 물길과 돌 제방을 타일 이음새 없이 이어 그린다. */
  private drawRivers(city: CityState, night: number, draw: DrawInstance): void {
    const riverColor = mix3([0.18, 0.52, 0.66], [0.07, 0.19, 0.3], night);
    for (const cell of city.cells) {
      if (cell.kind !== "water") continue;
      const p = gridToWorld(cell.x, cell.z);
      const wL = getCell(city, cell.x - 1, cell.z)?.kind === "water";
      const wR = getCell(city, cell.x + 1, cell.z)?.kind === "water";
      const wU = getCell(city, cell.x, cell.z - 1)?.kind === "water";
      const wD = getCell(city, cell.x, cell.z + 1)?.kind === "water";

      // Stone embankment rim beneath and around land-facing edges.
      draw(this.meshes.box, p.x, 0.055, p.z, 1.98, 0.045, 1.98, 0, [0.54, 0.53, 0.49, 1], 0.86, 0, 0, 0, 2, false);
      // Seamless animated water surface joining adjacent river cells.
      const sx = 1.66 + (wL ? 0.18 : 0) + (wR ? 0.18 : 0);
      const sz = 1.66 + (wU ? 0.18 : 0) + (wD ? 0.18 : 0);
      const ox = p.x + (wR ? 0.09 : 0) - (wL ? 0.09 : 0);
      const oz = p.z + (wD ? 0.09 : 0) - (wU ? 0.09 : 0);
      draw(
        this.meshes.box,
        ox,
        0.075,
        oz,
        sx,
        0.04,
        sz,
        0,
        [riverColor[0], riverColor[1], riverColor[2], 1],
        0.14,
        0.08,
        0,
        cell.x * 13 + cell.z * 29,
        0,
        false,
      );
    }
  }

  /** Stage 5+ 언덕: 바위 받침과 풀 덮인 능선, 소나무로 지을 수 없는 고지대를 드러낸다. */
  private drawHill(cell: CityCell, city: CityState, shadowPass: boolean, draw: DrawInstance): void {
    const p = gridToWorld(cell.x, cell.z);
    const seed = (cell.x * 37 + cell.z * 83) % 97;
    const hL = getCell(city, cell.x - 1, cell.z)?.kind === "hill";
    const hR = getCell(city, cell.x + 1, cell.z)?.kind === "hill";
    const hU = getCell(city, cell.x, cell.z - 1)?.kind === "hill";
    const hD = getCell(city, cell.x, cell.z + 1)?.kind === "hill";

    const baseW = 1.84 + (hL ? 0.1 : 0) + (hR ? 0.1 : 0);
    const baseD = 1.84 + (hU ? 0.1 : 0) + (hD ? 0.1 : 0);
    const baseOx = p.x + (hR ? 0.05 : 0) - (hL ? 0.05 : 0);
    const baseOz = p.z + (hD ? 0.05 : 0) - (hU ? 0.05 : 0);
    const baseH = 0.56 + (seed % 3) * 0.06;

    // Granite rocky base.
    draw(this.meshes.box, baseOx, 0.06, baseOz, baseW, baseH, baseD, 0, [0.51, 0.49, 0.44, 1], 0.9, 0, 0, seed, 2, shadowPass);
    // Mid grassy plateau.
    draw(this.meshes.box, p.x, 0.06 + baseH, p.z, 1.56, 0.34, 1.56, 0, [0.37, 0.55, 0.28, 1], 0.92, 0, 0, seed, 1, shadowPass);
    // Summit mound.
    const peakOx = (((seed % 5) - 2) * 0.07);
    const peakOz = ((((seed * 3) % 5) - 2) * 0.07);
    const peakH = 0.32 + ((seed >> 2) % 3) * 0.08;
    draw(this.meshes.box, p.x + peakOx, 0.4 + baseH, p.z + peakOz, 0.98, peakH, 0.98, 0, [0.41, 0.59, 0.3, 1], 0.92, 0, 0, seed, 1, shadowPass);

    // Alpine pine trees on the ridge.
    const topY = 0.4 + baseH + peakH;
    draw(this.meshes.cylinder, p.x + peakOx - 0.12, topY, p.z + peakOz - 0.08, 0.09, 0.26, 0.09, 0, [0.36, 0.25, 0.17, 1], 0.9, 0, 0, seed, 7, shadowPass);
    draw(this.meshes.cone, p.x + peakOx - 0.12, topY + 0.18, p.z + peakOz - 0.08, 0.58, 0.78, 0.58, 0, [0.21, 0.43, 0.22, 1], 0.88, 0, 0, seed, 6, shadowPass);
    if (seed % 2 === 0) {
      draw(this.meshes.cylinder, p.x + 0.42, 0.4 + baseH, p.z + 0.38, 0.08, 0.22, 0.08, 0, [0.36, 0.25, 0.17, 1], 0.9, 0, 0, seed, 7, shadowPass);
      draw(this.meshes.cone, p.x + 0.42, 0.56 + baseH, p.z + 0.38, 0.46, 0.62, 0.46, 0, [0.24, 0.46, 0.24, 1], 0.88, 0, 0, seed, 6, shadowPass);
    }
  }

  private drawRoads(
    city: CityState,
    night: number,
    coarse: boolean,
    draw: DrawInstance,
  ): void {
    const riverColor = mix3([0.18, 0.52, 0.66], [0.07, 0.19, 0.3], night);
    for (const cell of city.cells) {
      if (cell.kind !== "road") continue;
      const p = gridToWorld(cell.x, cell.z);
      const hasL = getCell(city, cell.x - 1, cell.z)?.kind === "road";
      const hasR = getCell(city, cell.x + 1, cell.z)?.kind === "road";
      const hasU = getCell(city, cell.x, cell.z - 1)?.kind === "road";
      const hasD = getCell(city, cell.x, cell.z + 1)?.kind === "road";
      const waterL = getCell(city, cell.x - 1, cell.z)?.kind === "water";
      const waterR = getCell(city, cell.x + 1, cell.z)?.kind === "water";
      const waterU = getCell(city, cell.x, cell.z - 1)?.kind === "water";
      const waterD = getCell(city, cell.x, cell.z + 1)?.kind === "water";
      const bridgeNS = waterU || waterD;
      const bridgeEW = waterL || waterR;
      const isBridge = bridgeNS || bridgeEW;
      const horiz = hasL || hasR;
      const vert = hasU || hasD;
      const cross = horiz && vert;

      // River channel flowing underneath a bridge road tile.
      if (isBridge) {
        draw(this.meshes.box, p.x, 0.07, p.z, 2.02, 0.035, 2.02, 0, [riverColor[0], riverColor[1], riverColor[2], 1], 0.14, 0.08, 0, 0, 0, false);
      }

      const deckY = isBridge ? 0.1 : 0.05;
      const asphaltY = isBridge ? 0.15 : 0.1;
      const paintY = isBridge ? 0.202 : 0.152;

      // Sidewalk granite pad (or raised bridge deck).
      draw(this.meshes.box, p.x, deckY, p.z, 1.98, 0.06, 1.98, 0, [0.64, 0.63, 0.6, 1], 0.85, 0, 0, 0, 2, false);
      // Dark urban asphalt surface.
      draw(this.meshes.box, p.x, asphaltY, p.z, 1.62, 0.05, 1.62, 0, [0.22, 0.24, 0.27, 1], 0.82, 0, 0, 0, 3, false);

      // Bridge guardrails along water-facing edges.
      if (waterU) draw(this.meshes.box, p.x, deckY + 0.05, p.z - 0.9, 1.96, 0.22, 0.12, 0, [0.76, 0.75, 0.71, 1], 0.72, 0, 0, 0, 2, false);
      if (waterD) draw(this.meshes.box, p.x, deckY + 0.05, p.z + 0.9, 1.96, 0.22, 0.12, 0, [0.76, 0.75, 0.71, 1], 0.72, 0, 0, 0, 2, false);
      if (waterL) draw(this.meshes.box, p.x - 0.9, deckY + 0.05, p.z, 0.12, 0.22, 1.96, 0, [0.76, 0.75, 0.71, 1], 0.72, 0, 0, 0, 2, false);
      if (waterR) draw(this.meshes.box, p.x + 0.9, deckY + 0.05, p.z, 0.12, 0.22, 1.96, 0, [0.76, 0.75, 0.71, 1], 0.72, 0, 0, 0, 2, false);

      // Painted yellow center dashes on straight streets or white zebra crosswalks on intersections.
      if (!cross) {
        for (const offset of [-0.45, 0.45]) {
          draw(
            this.meshes.box,
            horiz ? p.x + offset : p.x,
            paintY,
            horiz ? p.z : p.z + offset,
            horiz ? 0.34 : 0.06,
            0.01,
            horiz ? 0.06 : 0.34,
            0,
            [0.94, 0.78, 0.32, 1],
            0.55,
            0,
            0,
            0,
            7,
            false,
          );
        }
      } else {
        for (const stripe of [-0.48, -0.16, 0.16, 0.48]) {
          draw(
            this.meshes.box,
            p.x + stripe,
            paintY,
            p.z + 0.64,
            0.12,
            0.01,
            0.24,
            0,
            [0.9, 0.9, 0.86, 1],
            0.65,
            0,
            0,
            0,
            7,
            false,
          );
        }
      }

      // Streetlights at spaced intersections / avenue corners.
      if ((cell.x + cell.z) % 3 === 0 && (!coarse || cross)) {
        const lx = p.x + 0.84;
        const lz = p.z + 0.84;
        draw(this.meshes.cylinder, lx, 0.11, lz, 0.06, 0.95, 0.06, 0, [0.22, 0.25, 0.28, 1], 0.4, 0.7, 0, 0, 7, false);
        draw(
          this.meshes.box,
          lx - 0.1,
          1.04,
          lz,
          0.22,
          0.07,
          0.1,
          0,
          night > 0.2 ? [1.0, 0.84, 0.46, 1] : [0.78, 0.8, 0.82, 1],
          0.25,
          0,
          night > 0.2 ? 1.5 * night : 0,
          0,
          night > 0.2 ? 8 : 7,
          false,
        );
      }
    }
  }

  /** 길에 닿지 않아 아직 지을 수 없는 땅에만 나무를 세운다. 나무가 없는 빈 땅 = 지을 수 있는 땅. */
  private drawWildTrees(
    cell: CityCell,
    shadowPass: boolean,
    draw: (
      mesh: GpuMesh,
      ox: number,
      oy: number,
      oz: number,
      sx: number,
      sy: number,
      sz: number,
      yaw: number,
      color: readonly [number, number, number, number],
      rough: number,
      metal: number,
      emissive: number,
      seed: number,
      matKind: number,
      shadowPass: boolean,
    ) => void,
  ): void {
    const h = (cell.x * 73 + cell.z * 151 + ((cell.x * cell.z) % 7) * 37) % 100;
    if (h >= 80) return;
    const p = gridToWorld(cell.x, cell.z);
    const count = h < 45 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const tx = p.x + (((h * 13 + i * 47) % 100) / 100 - 0.5) * 1.1;
      const tz = p.z + (((h * 29 + i * 61) % 100) / 100 - 0.5) * 1.1;
      const sc = 0.62 + ((h + i * 11) % 10) * 0.03;
      draw(this.meshes.cylinder, tx, 0.05, tz, 0.09, 0.36 * sc, 0.09, 0, [0.4, 0.29, 0.2, 1], 0.9, 0, 0, h, 7, shadowPass);
      draw(this.meshes.treeCanopy, tx, 0.05 + 0.3 * sc, tz, 0.7 * sc, 0.85 * sc, 0.7 * sc, 0, [0.3 + (h % 5) * 0.03, 0.52, 0.27, 1], 0.88, 0, 0, h, 6, shadowPass);
    }
  }

  private drawBuilding(
    cell: CityCell,
    wx: number,
    wz: number,
    rise: number,
    night: number,
    shadowPass: boolean,
    draw: (
      mesh: GpuMesh,
      ox: number,
      oy: number,
      oz: number,
      sx: number,
      sy: number,
      sz: number,
      yaw: number,
      color: readonly [number, number, number, number],
      rough: number,
      metal: number,
      emissive: number,
      seed: number,
      matKind: number,
      shadowPass: boolean,
    ) => void,
  ): void {
    const seed = (cell.x * 17 + cell.z * 31 + cell.level * 7) % 97;
    const baseY = 0.07;

    if (cell.kind === "residential") {
      const tone = RES_PALETTE[(cell.x + cell.z) % RES_PALETTE.length]!;
      const h = (1.05 + cell.level * 0.92 + (seed % 3) * 0.18) * rise;
      // Stone garden plinth.
      draw(this.meshes.box, wx, baseY, wz, 1.72, 0.14 * rise, 1.72, 0, [0.58, 0.6, 0.56, 1], 0.88, 0, 0, seed, 2, shadowPass);
      // Main residential shaft with procedural lit windows.
      draw(this.meshes.box, wx, baseY + 0.12 * rise, wz, 1.38, h, 1.38, 0, [tone[0], tone[1], tone[2], 1], 0.78, 0, 0, seed, 4, shadowPass);
      if (cell.level === 1) {
        // Warm terracotta / slate pitched townhouse roof.
        draw(
          this.meshes.pitchedRoof,
          wx,
          baseY + 0.12 * rise + h,
          wz,
          1.05,
          0.95 * rise,
          1.05,
          0,
          [0.56, 0.28, 0.22, 1],
          0.74,
          0,
          0,
          seed,
          7,
          shadowPass,
        );
      } else if (cell.level === 2) {
        // Mid-rise terrace cornice + rooftop penthouse.
        draw(this.meshes.box, wx, baseY + 0.12 * rise + h, wz, 1.48, 0.12 * rise, 1.48, 0, [0.76, 0.75, 0.72, 1], 0.7, 0, 0, seed, 2, shadowPass);
        draw(this.meshes.box, wx - 0.16, baseY + 0.24 * rise + h, wz - 0.14, 0.72, 0.42 * rise, 0.72, 0, [0.62, 0.66, 0.64, 1], 0.68, 0, 0, seed + 3, 4, shadowPass);
      } else {
        // Luxury stepped Lv3 residential tower with warm rooftop crown.
        draw(this.meshes.box, wx, baseY + 0.12 * rise + h, wz, 1.02, 1.15 * rise, 1.02, 0, [tone[0] * 1.04, tone[1] * 1.03, tone[2] * 1.02, 1], 0.72, 0, 0, seed + 5, 4, shadowPass);
        draw(this.meshes.box, wx, baseY + 1.27 * rise + h, wz, 0.64, 0.24 * rise, 0.64, 0, [0.32, 0.36, 0.38, 1], 0.45, 0.3, 0, seed, 7, shadowPass);
      }
      return;
    }

    if (cell.kind === "commercial") {
      const tone = COM_PALETTE[(cell.x * 3 + cell.z) % COM_PALETTE.length]!;
      const h = (1.35 + cell.level * 1.38 + (seed % 4) * 0.22) * rise;
      // Dark granite retail podium.
      draw(this.meshes.box, wx, baseY, wz, 1.76, 0.48 * rise, 1.76, 0, [0.3, 0.33, 0.36, 1], 0.52, 0.12, 0, seed, 2, shadowPass);
      // Curtain-wall glass tower.
      draw(this.meshes.box, wx, baseY + 0.46 * rise, wz, 1.44, h, 1.44, 0, [tone[0], tone[1], tone[2], 1], 0.2, 0.45, 0, seed, 5, shadowPass);
      if (cell.level >= 2) {
        draw(this.meshes.box, wx, baseY + 0.46 * rise + h, wz, 1.08, 0.75 * rise, 1.08, 0, [tone[0] * 1.08, tone[1] * 1.08, tone[2] * 1.1, 1], 0.18, 0.55, 0, seed + 11, 5, shadowPass);
      }
      if (cell.level >= 3) {
        // Architectural crown + illuminated beacon spire.
        const topY = baseY + 1.21 * rise + h;
        draw(this.meshes.box, wx, topY, wz, 0.66, 0.52 * rise, 0.66, 0, [0.72, 0.78, 0.82, 1], 0.25, 0.65, 0, seed, 7, shadowPass);
        draw(this.meshes.cylinder, wx, topY + 0.52 * rise, wz, 0.08, 0.95 * rise, 0.08, 0, [0.85, 0.88, 0.92, 1], 0.2, 0.8, 0, seed, 7, shadowPass);
        if (!shadowPass && night > 0.2) {
          draw(this.meshes.box, wx, topY + 1.45 * rise, wz, 0.14, 0.14, 0.14, 0, [1.0, 0.34, 0.28, 1], 0.2, 0, 1.8 * night, 0, 8, false);
        }
      }
      return;
    }

    if (cell.kind === "park") {
      // Stone terrace border + lush lawn.
      draw(this.meshes.box, wx, baseY, wz, 1.82, 0.1 * rise, 1.82, 0, [0.68, 0.67, 0.62, 1], 0.86, 0, 0, seed, 2, shadowPass);
      draw(this.meshes.box, wx, baseY + 0.09 * rise, wz, 1.62, 0.06 * rise, 1.62, 0, [0.34, 0.58, 0.28, 1], 0.92, 0, 0, seed, 1, shadowPass);
      // Central reflecting pond (Lv2+) or pavilion gazebo (Lv3).
      if (cell.level >= 2 && !shadowPass) {
        draw(this.meshes.box, wx, baseY + 0.14 * rise, wz, 0.72, 0.04, 0.72, 0, [0.22, 0.58, 0.72, 1], 0.12, 0.1, 0, seed, 0, false);
      }
      if (cell.level >= 3) {
        draw(this.meshes.dome, wx, baseY + 0.56 * rise, wz, 0.72, 0.36 * rise, 0.72, 0, [0.72, 0.54, 0.36, 1], 0.6, 0.1, 0, seed, 7, shadowPass);
      }
      // Multi-tree grove.
      const trees: [number, number, number][] =
        cell.level === 1
          ? [[-0.44, -0.38, 0.95], [0.42, 0.36, 1.05], [-0.36, 0.44, 0.85]]
          : [[-0.5, -0.5, 1.05], [0.5, -0.48, 0.98], [-0.48, 0.5, 1.12], [0.5, 0.5, 0.95]];
      for (const [tx, tz, sc] of trees) {
        draw(this.meshes.cylinder, wx + tx, baseY + 0.12 * rise, wz + tz, 0.12, 0.42 * sc * rise, 0.12, 0, [0.38, 0.26, 0.18, 1], 0.9, 0, 0, seed, 7, shadowPass);
        draw(this.meshes.treeCanopy, wx + tx, baseY + 0.42 * sc * rise, wz + tz, 0.76 * sc, 0.82 * sc * rise, 0.76 * sc, 0, [0.26, 0.52, 0.24, 1], 0.88, 0, 0, seed, 6, shadowPass);
      }
      return;
    }

    if (cell.kind === "civic") {
      const h = (1.1 + cell.level * 0.55) * rise;
      // Grand limestone steps & main civic hall.
      draw(this.meshes.box, wx, baseY, wz, 1.82, 0.24 * rise, 1.82, 0, [0.76, 0.74, 0.69, 1], 0.75, 0, 0, seed, 2, shadowPass);
      draw(this.meshes.box, wx, baseY + 0.22 * rise, wz, 1.48, h, 1.24, 0, [0.88, 0.84, 0.76, 1], 0.72, 0, 0, seed, 4, shadowPass);
      // Classical dome or clocktower crown.
      draw(this.meshes.dome, wx, baseY + 0.22 * rise + h, wz, 0.96, 0.68 * rise, 0.96, 0, [0.34, 0.56, 0.52, 1], 0.38, 0.45, 0, seed, 7, shadowPass);
      if (cell.level >= 2) {
        draw(this.meshes.box, wx, baseY + 0.22 * rise + h, wz - 0.5, 0.42, (0.9 + cell.level * 0.35) * rise, 0.42, 0, [0.84, 0.8, 0.72, 1], 0.65, 0, 0, seed + 2, 4, shadowPass);
      }
      return;
    }

    if (cell.kind === "power") {
      // Industrial clean-energy station: concrete pad + turbine hall + solar array + cooling stacks.
      draw(this.meshes.box, wx, baseY, wz, 1.82, 0.16 * rise, 1.82, 0, [0.46, 0.48, 0.5, 1], 0.85, 0, 0, seed, 2, shadowPass);
      draw(this.meshes.box, wx - 0.32, baseY + 0.14 * rise, wz, 0.92, (0.85 + cell.level * 0.32) * rise, 1.32, 0, [0.64, 0.68, 0.72, 1], 0.58, 0.2, 0, seed, 4, shadowPass);
      // Deep-blue solar roof panel sheen.
      draw(this.meshes.box, wx - 0.32, baseY + (0.99 + cell.level * 0.32) * rise, wz, 0.86, 0.08 * rise, 1.22, 0, [0.12, 0.26, 0.48, 1], 0.16, 0.65, 0, seed, 7, shadowPass);
      // Cylindrical cooling towers.
      const towerH = (1.35 + cell.level * 0.55) * rise;
      draw(this.meshes.coolingTower, wx + 0.46, baseY + 0.14 * rise, wz - 0.34, 0.74, towerH, 0.74, 0, [0.76, 0.76, 0.74, 1], 0.78, 0, 0, seed, 2, shadowPass);
      if (cell.level >= 2) {
        draw(this.meshes.coolingTower, wx + 0.46, baseY + 0.14 * rise, wz + 0.38, 0.66, towerH * 0.9, 0.66, 0, [0.74, 0.75, 0.73, 1], 0.78, 0, 0, seed, 2, shadowPass);
      }
      if (!shadowPass) {
        draw(this.meshes.box, wx + 0.46, baseY + 0.18 * rise + towerH, wz - 0.34, 0.16, 0.12, 0.16, 0, [0.35, 0.95, 0.62, 1], 0.2, 0, 1.4, 0, 8, false);
      }
    }
  }

  public dispose(): void {
    const gl = this.gl;
    for (const m of Object.values(this.meshes)) {
      gl.deleteVertexArray(m.vao);
      gl.deleteBuffer(m.vboPos);
      gl.deleteBuffer(m.vboNorm);
      gl.deleteBuffer(m.ibo);
    }
    if (this.shadowTex) gl.deleteTexture(this.shadowTex);
    if (this.shadowFbo) gl.deleteFramebuffer(this.shadowFbo);
    gl.deleteProgram(this.program);
    gl.deleteProgram(this.shadowProgram);
  }
}
