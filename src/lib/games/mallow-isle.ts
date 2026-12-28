import { mixSeed } from "./stage-variety";

export const MALLOW_ISLE_SAVE_KEY = "oiyo:mallow-isle:v1";
export const TERRAIN_SIZE = 25;
export const TERRAIN_STEP = 1.2;
export const ISLAND_RADIUS = 13.4;

export type SculptMode = "raise" | "lower";
export type DecorationType = "tree" | "flowers" | "bench";

export interface Decoration {
  id: string;
  type: DecorationType;
  x: number;
  z: number;
  rotation: number;
  variant: number;
}

export interface MallowIsleSave {
  version: 1;
  heights: number[];
  decorations: Decoration[];
  cozy: number;
  sculpted: number;
}

export interface PlayerPose {
  x: number;
  z: number;
  heading: number;
}

const DEFAULT_DECORATIONS: Decoration[] = [
  { id: "tree-welcome", type: "tree", x: -5.6, z: 2.5, rotation: 0.2, variant: 0 },
  { id: "tree-cottage", type: "tree", x: 5.8, z: -1.7, rotation: 1.1, variant: 1 },
  { id: "tree-hill", type: "tree", x: -2.7, z: -6.5, rotation: 2.4, variant: 2 },
  { id: "flowers-path-a", type: "flowers", x: -1.8, z: 3.8, rotation: 0.5, variant: 0 },
  { id: "flowers-path-b", type: "flowers", x: 1.6, z: 3.1, rotation: 1.7, variant: 1 },
  { id: "flowers-pond", type: "flowers", x: 6.6, z: 4.2, rotation: 2.2, variant: 2 },
  { id: "bench-overlook", type: "bench", x: -6.8, z: -3.7, rotation: 0.8, variant: 0 },
];

const indexOf = (x: number, z: number) => z * TERRAIN_SIZE + x;
const half = (TERRAIN_SIZE - 1) / 2;

export function terrainWorldPosition(gridX: number, gridZ: number): [number, number] {
  return [(gridX - half) * TERRAIN_STEP, (gridZ - half) * TERRAIN_STEP];
}

function seededNoise(x: number, z: number): number {
  const value = Math.sin(x * 12.9898 + z * 78.233 + 41.17) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * The island's starting shape. `variant` (stage-variety) slides the rolling hills to new places; 0 is the
 * original island. The shoreline and the raised middle are the same on every island.
 */
export function createIslandTerrain(variant = 0): number[] {
  const k = variant ? mixSeed(4_421, variant) : 0;
  const [p1, p2, p3] = variant ? [(k % 628) / 100, (Math.floor(k / 628) % 628) / 100, (Math.floor(k / 394_384) % 628) / 100] : [-0.7, 0.4, 0];
  const heights: number[] = [];
  for (let z = 0; z < TERRAIN_SIZE; z += 1) {
    for (let x = 0; x < TERRAIN_SIZE; x += 1) {
      const [worldX, worldZ] = terrainWorldPosition(x, z);
      const distance = Math.hypot(worldX * 0.96, worldZ * 1.04);
      const shore = Math.max(0, 1 - (distance / ISLAND_RADIUS) ** 2.65);
      const broadHills =
        Math.sin(worldX * 0.24 + p1) * 0.28 +
        Math.cos(worldZ * 0.21 + p2) * 0.22 +
        Math.sin((worldX + worldZ) * 0.14 + p3) * 0.18;
      const texture = (seededNoise(x, z) - 0.5) * 0.08;
      heights.push(Number((-0.55 + shore * (2.35 + broadHills) + texture * shore).toFixed(4)));
    }
  }
  return heights;
}

export function sampleTerrainHeight(heights: number[], worldX: number, worldZ: number): number {
  if (heights.length !== TERRAIN_SIZE * TERRAIN_SIZE) return 0;
  const localX = worldX / TERRAIN_STEP + half;
  const localZ = worldZ / TERRAIN_STEP + half;
  const x0 = Math.max(0, Math.min(TERRAIN_SIZE - 1, Math.floor(localX)));
  const z0 = Math.max(0, Math.min(TERRAIN_SIZE - 1, Math.floor(localZ)));
  const x1 = Math.min(TERRAIN_SIZE - 1, x0 + 1);
  const z1 = Math.min(TERRAIN_SIZE - 1, z0 + 1);
  const tx = Math.max(0, Math.min(1, localX - x0));
  const tz = Math.max(0, Math.min(1, localZ - z0));
  const a = heights[indexOf(x0, z0)] ?? 0;
  const b = heights[indexOf(x1, z0)] ?? a;
  const c = heights[indexOf(x0, z1)] ?? a;
  const d = heights[indexOf(x1, z1)] ?? c;
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

export function sculptTerrain(
  heights: number[],
  worldX: number,
  worldZ: number,
  mode: SculptMode,
  radius = 2.25,
  strength = 0.18,
): number[] {
  if (heights.length !== TERRAIN_SIZE * TERRAIN_SIZE) return heights;
  if (Math.hypot(worldX, worldZ) > ISLAND_RADIUS - 1.1) return heights;
  const direction = mode === "raise" ? 1 : -1;
  let changed = false;
  const next = heights.map((height, index) => {
    const gridX = index % TERRAIN_SIZE;
    const gridZ = Math.floor(index / TERRAIN_SIZE);
    const [x, z] = terrainWorldPosition(gridX, gridZ);
    const distance = Math.hypot(x - worldX, z - worldZ);
    if (distance >= radius) return height;
    const edge = Math.hypot(x, z);
    if (edge > ISLAND_RADIUS - 0.7) return height;
    const falloff = (1 + Math.cos(Math.PI * distance / radius)) * 0.5;
    const adjusted = Math.max(0.18, Math.min(4.2, height + direction * strength * falloff));
    if (Math.abs(adjusted - height) > 0.0001) changed = true;
    return Number(adjusted.toFixed(4));
  });
  return changed ? next : heights;
}

export type PlaceDecorationFailure = "full" | "shore" | "crowded";
export function explainPlaceDecoration(current: Decoration[], type: DecorationType, x: number, z: number): PlaceDecorationFailure | null {
  if (current.length >= 72) return "full";
  if (Math.hypot(x, z) > ISLAND_RADIUS - 1.3) return "shore";
  const minDistance = type === "tree" ? 1.45 : type === "bench" ? 1.2 : 0.75;
  if (current.some((item) => Math.hypot(item.x - x, item.z - z) < minDistance)) return "crowded";
  return null;
}

export function placeDecoration(
  current: Decoration[],
  type: DecorationType,
  x: number,
  z: number,
  id: string,
): Decoration[] {
  if (explainPlaceDecoration(current, type, x, z)) return current;
  const variant = Math.abs(Math.floor((x * 17 + z * 31) * 10)) % 3;
  const rotation = ((Math.abs(x * 13 + z * 19) % 6.28) + 6.28) % 6.28;
  return [...current, { id, type, x, z, rotation, variant }];
}

export function eraseDecoration(current: Decoration[], x: number, z: number, radius = 1.15): Decoration[] {
  let nearestIndex = -1;
  let nearestDistance = radius;
  current.forEach((item, index) => {
    const distance = Math.hypot(item.x - x, item.z - z);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestIndex < 0 ? current : current.filter((_, index) => index !== nearestIndex);
}

export function decorationComfort(decorations: Decoration[]): number {
  return decorations.reduce((total, item) => {
    if (item.type === "tree") return total + 8;
    if (item.type === "bench") return total + 12;
    return total + 4;
  }, 0);
}

export function cozyScore(save: Pick<MallowIsleSave, "decorations" | "sculpted">): number {
  return Math.min(100, 18 + decorationComfort(save.decorations) + Math.min(20, save.sculpted * 2));
}

/** Steer as the player sees it: forward walks away from the camera, which stands at (sin yaw, cos yaw) from the rabbit. */
export function steerPlayer(pose: PlayerPose, right: number, forward: number, cameraYaw: number, delta: number): PlayerPose {
  return movePlayer(pose, right, -forward, cameraYaw, delta);
}

export function movePlayer(
  pose: PlayerPose,
  inputX: number,
  inputZ: number,
  cameraYaw: number,
  delta: number,
): PlayerPose {
  const length = Math.hypot(inputX, inputZ);
  if (length < 0.01) return pose;
  const normalizedX = inputX / Math.max(1, length);
  const normalizedZ = inputZ / Math.max(1, length);
  const cos = Math.cos(cameraYaw);
  const sin = Math.sin(cameraYaw);
  const worldX = normalizedX * cos + normalizedZ * sin;
  const worldZ = normalizedZ * cos - normalizedX * sin;
  const distance = Math.min(0.16, Math.max(0, delta)) * 4.35;
  let x = pose.x + worldX * distance;
  let z = pose.z + worldZ * distance;
  const radius = Math.hypot(x, z);
  const maxRadius = ISLAND_RADIUS - 1.1;
  if (radius > maxRadius) {
    x = x / radius * maxRadius;
    z = z / radius * maxRadius;
  }
  return { x, z, heading: Math.atan2(worldX, worldZ) };
}

function validDecoration(value: unknown): value is Decoration {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Decoration>;
  return typeof item.id === "string"
    && (item.type === "tree" || item.type === "flowers" || item.type === "bench")
    && Number.isFinite(item.x)
    && Number.isFinite(item.z)
    && Number.isFinite(item.rotation)
    && Number.isInteger(item.variant)
    && Math.hypot(item.x ?? 99, item.z ?? 99) <= ISLAND_RADIUS;
}

/** A fresh island. `variant` (stage-variety) reshapes the hills and turns the starting trees, flowers and bench; 0 is the original. */
export function createDefaultMallowSave(variant = 0): MallowIsleSave {
  const turn = variant ? (mixSeed(8_311, variant) % 628) / 100 : 0;
  const mirror = variant ? (mixSeed(8_311, variant) >>> 12) % 2 === 1 : false;
  const decorations = DEFAULT_DECORATIONS.map((item) => {
    if (!variant) return { ...item };
    const x = mirror ? -item.x : item.x;
    return {
      ...item,
      x: Number((x * Math.cos(turn) - item.z * Math.sin(turn)).toFixed(3)),
      z: Number((x * Math.sin(turn) + item.z * Math.cos(turn)).toFixed(3)),
      rotation: Number((item.rotation + turn).toFixed(3)),
    };
  });
  const base = { version: 1 as const, heights: createIslandTerrain(variant), decorations, sculpted: 0, cozy: 0 };
  return { ...base, cozy: cozyScore(base) };
}

export function parseMallowSave(raw: string | null): MallowIsleSave {
  if (!raw) return createDefaultMallowSave();
  try {
    const parsed = JSON.parse(raw) as Partial<MallowIsleSave>;
    if (
      parsed.version !== 1
      || !Array.isArray(parsed.heights)
      || parsed.heights.length !== TERRAIN_SIZE * TERRAIN_SIZE
      || !parsed.heights.every((value) => Number.isFinite(value) && value >= -0.7 && value <= 4.3)
      || !Array.isArray(parsed.decorations)
      || parsed.decorations.length > 72
      || !parsed.decorations.every(validDecoration)
      || !Number.isInteger(parsed.sculpted)
      || (parsed.sculpted ?? -1) < 0
    ) {
      return createDefaultMallowSave();
    }
    const next = {
      version: 1 as const,
      heights: parsed.heights as number[],
      decorations: parsed.decorations as Decoration[],
      sculpted: Math.min(500, parsed.sculpted ?? 0),
      cozy: 0,
    };
    return { ...next, cozy: cozyScore(next) };
  } catch {
    return createDefaultMallowSave();
  }
}

/**
 * Reads the island the player left (2026-12-07). The scene calls this when it mounts, so a reload brings back the
 * sculpted ground and decorations; a missing, blocked or invalid save gives the starting island.
 */
export function loadMallowIsle(): MallowIsleSave {
  try {
    return parseMallowSave(window.localStorage.getItem(MALLOW_ISLE_SAVE_KEY));
  } catch {
    return createDefaultMallowSave();
  }
}

/** Writes the island under the same v1 key. Blocked storage (private mode) only means it is not remembered. */
export function storeMallowIsle(save: MallowIsleSave): void {
  try {
    window.localStorage.setItem(MALLOW_ISLE_SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage blocked or full: keep playing in memory.
  }
}

export type IsleTool = SculptMode | DecorationType | "erase";
export type IsleActionResult = "shaped" | "placed" | "erased" | "shore" | "crowded" | "full" | "none";

/**
 * One press of a tool at a point on the island (2026-12-07). The component and the goal bot
 * both play through this, so the bot proves the goals with the rules the player has.
 * "none" means nothing was there to tidy; "shore", "crowded" and "full" mean the move was blocked.
 */
export function applyIsleTool(
  save: MallowIsleSave,
  tool: IsleTool,
  x: number,
  z: number,
  id: string,
): { save: MallowIsleSave; result: IsleActionResult } {
  if (tool === "raise" || tool === "lower") {
    const heights = sculptTerrain(save.heights, x, z, tool);
    if (heights === save.heights) return { save, result: "shore" };
    const next = { ...save, heights, sculpted: Math.min(500, save.sculpted + 1) };
    return { save: { ...next, cozy: cozyScore(next) }, result: "shaped" };
  }
  if (tool === "erase") {
    const decorations = eraseDecoration(save.decorations, x, z);
    if (decorations === save.decorations) return { save, result: "none" };
    const next = { ...save, decorations };
    return { save: { ...next, cozy: cozyScore(next) }, result: "erased" };
  }
  const reason = explainPlaceDecoration(save.decorations, tool, x, z);
  if (reason) return { save, result: reason === "shore" ? "shore" : reason };
  const next = { ...save, decorations: placeDecoration(save.decorations, tool, x, z, id) };
  return { save: { ...next, cozy: cozyScore(next) }, result: "placed" };
}
