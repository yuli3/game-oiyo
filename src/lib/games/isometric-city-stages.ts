import {
  BUILD_COST,
  GRID_SIZE,
  SAVE_VERSION,
  cellIndex,
  citySummary,
  connectedRoadCount,
  getCell,
  hasAdjacentRoad,
  homesByPark,
  inBounds,
  isBuilding,
  isTerrain,
  neighbors,
  placeCell,
  simulateCity,
  upgradeCell,
  upgradeCost,
  weatherAt,
  type BuildTool,
  type BuildableKind,
  type CellKind,
  type CityCell,
  type CityState,
  type GridPoint,
  type PlaceResult,
} from "./isometric-city";
import { freshVariant, turnCell } from "./stage-variety";
import {
  FUSS_AFTER_MINUTES,
  FUSS_FUNDS,
  FUSS_SCORE,
  FUSS_WISH,
  comboTip,
  countKind,
  fussProgress,
  isGoodNeighborSpot,
  planFuss,
  type CityFuss,
} from "./isometric-city-fuss";

/**
 * Progressive 12-stage urban planning campaign for Isometric City v2.
 * Each play rolls a fresh seed (or replays a shared ?stage=N&seed=S challenge link),
 * producing a randomized, fully connected starter district with escalating targets
 * and a strict day budget so planning matters while Stage 1 remains clearable in <1 min.
 */

export const CITY_STAGE_COUNT = 12;
export const CITY_MAX_SEED = 999_999;

export type StageChapter = 0 | 1 | 2;
export type StageRank = "S" | "A" | "B" | "C" | "F";
export type StageTerrainKind =
  | "open"
  | "broken-road"
  | "river"
  | "hills"
  | "split-river"
  | "twin-hills"
  | "canal-island"
  | "crater-roads"
  | "grand-estuary";

export const THREE_STAR_THRESHOLDS = {
  happiness: 75,
  timeLeftPercent: 35,
  powerPercent: 99,
} as const;

export interface ThreeStarStatus {
  readonly happiness: number;
  readonly happinessGap: number;
  readonly happinessMet: boolean;
  readonly timeLeftPercent: number;
  readonly timeLeftGap: number;
  readonly timeLeftMet: boolean;
  readonly powerPercent: number;
  readonly powerGap: number;
  readonly powerMet: boolean;
  readonly allMet: boolean;
}

export type StageObjectiveMetric =
  | "population"
  | "jobs"
  | "happiness"
  | "parkHomes"
  | "parkLevels"
  | "civicLevels"
  | "powerPlants"
  | "maxLevelBuildings"
  | "hourlyBalance"
  | "powerRatio";

export interface StageObjective {
  readonly metric: StageObjectiveMetric;
  readonly target: number;
}

export interface CityStageBlueprint {
  readonly stage: number;
  readonly chapter: StageChapter;
  readonly terrain: StageTerrainKind;
  readonly dayLimit: number;
  readonly startingFunds: number;
  readonly startingPop: number;
  readonly startMinute: number;
  readonly starterCounts: {
    readonly residential: number;
    readonly commercial: number;
    readonly park: number;
    readonly civic: number;
    readonly power: number;
    readonly lv2Res?: number;
  };
  readonly objectives: readonly StageObjective[];
}

export interface CityStageSpec extends CityStageBlueprint {
  readonly seed: number;
  readonly hintCell: GridPoint;
}

export interface CityStageRun {
  readonly spec: CityStageSpec;
  readonly city: CityState;
  readonly phase: "playing" | "cleared" | "failed";
  readonly elapsedMinutes: number;
  readonly actions: number;
  readonly builtCount: number;
  readonly upgradedCount: number;
  readonly score: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly rank: StageRank;
  readonly failReason: "time" | null;
  /** 이 단계에 찾아오는 엉뚱한 손님. */
  readonly fuss: CityFuss;
  /** 이웃 덕을 보는 자리에 잇달아 지은 수. */
  readonly combo: number;
}

export const CITY_STAGE_BLUEPRINTS: readonly CityStageBlueprint[] = [
  {
    stage: 1,
    chapter: 0,
    terrain: "open",
    dayLimit: 4,
    startingFunds: 3_200,
    startingPop: 92,
    startMinute: 8 * 60,
    starterCounts: { residential: 4, commercial: 3, park: 1, civic: 0, power: 1 },
    objectives: [
      { metric: "population", target: 165 },
      { metric: "parkLevels", target: 2 },
    ],
  },
  {
    stage: 2,
    chapter: 0,
    terrain: "open",
    dayLimit: 5,
    startingFunds: 3_800,
    startingPop: 110,
    startMinute: 9 * 60 + 30,
    starterCounts: { residential: 5, commercial: 2, park: 1, civic: 0, power: 1 },
    objectives: [
      { metric: "population", target: 210 },
      { metric: "jobs", target: 180 },
      { metric: "happiness", target: 65 },
    ],
  },
  {
    stage: 3,
    chapter: 0,
    terrain: "open",
    dayLimit: 4,
    startingFunds: 4_400,
    startingPop: 118,
    startMinute: 11 * 60,
    starterCounts: { residential: 5, commercial: 3, park: 1, civic: 0, power: 1 },
    objectives: [
      { metric: "population", target: 250 },
      { metric: "parkLevels", target: 5 },
      { metric: "parkHomes", target: 5 },
      { metric: "happiness", target: 74 },
    ],
  },
  {
    stage: 4,
    chapter: 0,
    terrain: "open",
    dayLimit: 5,
    startingFunds: 5_200,
    startingPop: 138,
    startMinute: 15 * 60 + 30,
    starterCounts: { residential: 6, commercial: 4, park: 2, civic: 0, power: 1 },
    objectives: [
      { metric: "population", target: 310 },
      { metric: "jobs", target: 260 },
      { metric: "powerPlants", target: 2 },
      { metric: "powerRatio", target: 100 },
    ],
  },
  {
    stage: 5,
    chapter: 1,
    terrain: "broken-road",
    dayLimit: 4,
    startingFunds: 6_000,
    startingPop: 152,
    startMinute: 16 * 60 + 45,
    starterCounts: { residential: 6, commercial: 4, park: 2, civic: 0, power: 1, lv2Res: 1 },
    objectives: [
      { metric: "population", target: 360 },
      { metric: "maxLevelBuildings", target: 2 },
      { metric: "happiness", target: 72 },
    ],
  },
  {
    stage: 6,
    chapter: 1,
    terrain: "river",
    dayLimit: 5,
    startingFunds: 6_400,
    startingPop: 162,
    startMinute: 7 * 60 + 15,
    starterCounts: { residential: 6, commercial: 4, park: 2, civic: 0, power: 1 },
    objectives: [
      { metric: "population", target: 420 },
      { metric: "civicLevels", target: 2 },
      { metric: "jobs", target: 340 },
      { metric: "parkHomes", target: 8 },
      { metric: "happiness", target: 76 },
    ],
  },
  {
    stage: 7,
    chapter: 1,
    terrain: "hills",
    dayLimit: 4,
    startingFunds: 5_800,
    startingPop: 174,
    startMinute: 17 * 60 + 30,
    starterCounts: { residential: 7, commercial: 4, park: 2, civic: 1, power: 1 },
    objectives: [
      { metric: "population", target: 480 },
      { metric: "hourlyBalance", target: 65 },
      { metric: "happiness", target: 74 },
      { metric: "powerRatio", target: 100 },
    ],
  },
  {
    stage: 8,
    chapter: 1,
    terrain: "split-river",
    dayLimit: 7,
    startingFunds: 6_800,
    startingPop: 184,
    startMinute: 13 * 60,
    starterCounts: { residential: 7, commercial: 4, park: 2, civic: 1, power: 1 },
    objectives: [
      { metric: "population", target: 540 },
      { metric: "jobs", target: 460 },
      { metric: "maxLevelBuildings", target: 4 },
      { metric: "happiness", target: 75 },
    ],
  },
  {
    stage: 9,
    chapter: 2,
    terrain: "twin-hills",
    dayLimit: 5,
    startingFunds: 7_400,
    startingPop: 196,
    startMinute: 6 * 60 + 40,
    starterCounts: { residential: 7, commercial: 5, park: 2, civic: 1, power: 1 },
    objectives: [
      { metric: "population", target: 620 },
      { metric: "parkLevels", target: 8 },
      { metric: "parkHomes", target: 11 },
      { metric: "happiness", target: 82 },
      { metric: "powerRatio", target: 100 },
    ],
  },
  {
    stage: 10,
    chapter: 2,
    terrain: "canal-island",
    dayLimit: 7,
    startingFunds: 8_200,
    startingPop: 210,
    startMinute: 18 * 60 + 15,
    starterCounts: { residential: 8, commercial: 5, park: 2, civic: 1, power: 2 },
    objectives: [
      { metric: "population", target: 720 },
      { metric: "maxLevelBuildings", target: 7 },
      { metric: "parkHomes", target: 13 },
      { metric: "happiness", target: 78 },
    ],
  },
  {
    stage: 11,
    chapter: 2,
    terrain: "crater-roads",
    dayLimit: 6.5,
    startingFunds: 8_800,
    startingPop: 224,
    startMinute: 20 * 60,
    starterCounts: { residential: 8, commercial: 5, park: 3, civic: 1, power: 2 },
    objectives: [
      { metric: "population", target: 840 },
      { metric: "powerPlants", target: 3 },
      { metric: "civicLevels", target: 4 },
      { metric: "parkHomes", target: 13 },
      { metric: "happiness", target: 80 },
    ],
  },
  {
    stage: 12,
    chapter: 2,
    terrain: "grand-estuary",
    dayLimit: 7.5,
    startingFunds: 9_600,
    startingPop: 242,
    startMinute: 17 * 60,
    starterCounts: { residential: 8, commercial: 6, park: 3, civic: 2, power: 2, lv2Res: 2 },
    objectives: [
      { metric: "population", target: 980 },
      { metric: "jobs", target: 720 },
      { metric: "maxLevelBuildings", target: 10 },
      { metric: "happiness", target: 84 },
      { metric: "parkHomes", target: 9 },
    ],
  },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function normalizeSeed(seed?: number | null): number {
  if (typeof seed === "number" && Number.isFinite(seed) && seed > 0) {
    return (Math.floor(seed) % CITY_MAX_SEED) || 1;
  }
  return (freshVariant() % CITY_MAX_SEED) + 1;
}

export function clampStageNumber(stage: number): number {
  if (!Number.isFinite(stage)) return 1;
  return Math.max(1, Math.min(CITY_STAGE_COUNT, Math.floor(stage)));
}

export function getStageBlueprint(stageNumber: number): CityStageBlueprint {
  return CITY_STAGE_BLUEPRINTS[clampStageNumber(stageNumber) - 1]!;
}

/**
 * True when no building or hill sits directly in front of `(x, z)` from the default camera
 * (`yaw = +45°`, looking from `+x, +z` toward the center), so an onboarding beacon stays clearly visible.
 */
export function isCellFrontClear(city: CityState, x: number, z: number, strict = true): boolean {
  const immediate: readonly [number, number][] = [[1, 0], [0, 1], [1, 1]];
  for (const [dx, dz] of immediate) {
    const front = getCell(city, x + dx, z + dz);
    if (!front) continue;
    if (isBuilding(front.kind) || front.kind === "hill") return false;
    if (strict && front.kind === "grass" && !hasAdjacentRoad(city, front.x, front.z)) return false;
  }
  if (strict) {
    const further: readonly [number, number][] = [[2, 2], [2, 1], [1, 2]];
    for (const [dx, dz] of further) {
      const front = getCell(city, x + dx, z + dz);
      if (front && (isBuilding(front.kind) || front.kind === "hill")) return false;
    }
  }
  return true;
}

/**
 * Picks a glowing roadside lot for onboarding Step 2 ("put a park next to a home").
 * Prefers an unobstructed road-adjacent empty grass lot touching the most recently built home.
 */
export function findOnboardingParkCell(city: CityState, preferredNear?: GridPoint | null): GridPoint | null {
  let best: GridPoint | null = null;
  let bestScore = -Infinity;
  const nearTarget =
    preferredNear && getCell(city, preferredNear.x, preferredNear.z)?.kind === "residential"
      ? preferredNear
      : null;

  for (let z = 1; z < GRID_SIZE - 1; z += 1) {
    for (let x = 1; x < GRID_SIZE - 1; x += 1) {
      const cell = getCell(city, x, z);
      if (cell?.kind !== "grass" || !hasAdjacentRoad(city, x, z)) continue;

      let homes = 0;
      let touchesPreferred = false;
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dz === 0) continue;
          const nb = getCell(city, x + dx, z + dz);
          if (nb?.kind === "residential") {
            homes += 1;
            if (nearTarget && nb.x === nearTarget.x && nb.z === nearTarget.z) touchesPreferred = true;
          }
        }
      }

      let score = -(Math.abs(x - 8.5) + Math.abs(z - 8.5)) * 3;
      if (touchesPreferred) score += 520;
      score += Math.min(3, homes) * 180;
      if (isCellFrontClear(city, x, z, true)) score += 320;
      else if (isCellFrontClear(city, x, z, false)) score += 140;
      if (getCell(city, x + 1, z)?.kind === "road" || getCell(city, x, z + 1)?.kind === "road") score += 20;

      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
  }
  return best;
}

/**
 * Generates a deterministic starter city for `(stageNumber, seed)`.
 * Stages 1-4 stay open plains for smooth onboarding; Stages 5-12 introduce rivers, hills,
 * and broken roads that change the spatial puzzle while keeping the same `(stage, seed)` identical.
 */
export function buildStageSetup(stageNumber: number, seed?: number): { spec: CityStageSpec; city: CityState } {
  const blueprint = getStageBlueprint(stageNumber);
  const resolvedSeed = normalizeSeed(seed);
  const rand = mulberry32((blueprint.stage * 2654435761) ^ (resolvedSeed * 1597334677));
  const turn = Math.floor(rand() * 8) & 7;

  const cells: CityCell[] = Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => ({
    x: idx % GRID_SIZE,
    z: Math.floor(idx / GRID_SIZE),
    kind: "grass",
    level: 0,
    placedAt: 0,
  }));

  const putTurned = (kind: CellKind, x: number, z: number, level = 1) => {
    if (!inBounds(x, z)) return;
    const at = turnCell(cellIndex(x, z), GRID_SIZE, turn);
    const tx = at % GRID_SIZE;
    const tz = Math.floor(at / GRID_SIZE);
    cells[at] = { x: tx, z: tz, kind, level: kind === "grass" || isTerrain(kind) ? 0 : level, placedAt: 0 };
  };

  const getTurnedKind = (x: number, z: number): CellKind | undefined => {
    if (!inBounds(x, z)) return undefined;
    const at = turnCell(cellIndex(x, z), GRID_SIZE, turn);
    return cells[at]?.kind;
  };

  // Pick 3 vertical and 3 horizontal arterial avenues with randomized offsets while keeping clean blocks.
  const vLines = [
    2 + Math.floor(rand() * 2),
    7 + Math.floor(rand() * 3),
    13 + Math.floor(rand() * 3),
  ];
  const hLines = [
    2 + Math.floor(rand() * 2),
    7 + Math.floor(rand() * 3),
    13 + Math.floor(rand() * 3),
  ];

  for (const x of vLines) {
    for (let z = 0; z < GRID_SIZE; z += 1) putTurned("road", x, z);
  }
  for (const z of hLines) {
    for (let x = 0; x < GRID_SIZE; x += 1) putTurned("road", x, z);
  }

  // Optional short connector street on higher stages for extra visual variety.
  if (blueprint.stage >= 3 && rand() > 0.35) {
    const midX = vLines[0] + 2;
    if (midX < vLines[1] - 1) {
      for (let z = hLines[0]; z <= hLines[1]; z += 1) putTurned("road", midX, z);
    }
  }

  // Stage 5+ natural & infrastructure terrain conditions (rivers, hills, broken roads).
  const [v0, v1, v2] = vLines as [number, number, number];
  const [h0, h1, h2] = hLines as [number, number, number];

  const carveVerticalRiver = (baseX: number, bridgeZs: readonly number[], bend = true) => {
    for (let z = 0; z < GRID_SIZE; z += 1) {
      if (bridgeZs.includes(z)) continue;
      let rx = baseX;
      if (bend && z > h1 + 1) rx = Math.min(v2 - 1, baseX + 1);
      else if (bend && z < h0) rx = Math.max(v0 + 1, baseX - 1);
      if (vLines.includes(rx)) rx = baseX;
      putTurned("water", rx, z, 0);
    }
  };

  const carveHillPatch = (x1: number, z1: number, x2: number, z2: number) => {
    for (let z = Math.max(1, z1); z <= Math.min(GRID_SIZE - 2, z2); z += 1) {
      for (let x = Math.max(1, x1); x <= Math.min(GRID_SIZE - 2, x2); x += 1) {
        if (getTurnedKind(x, z) === "grass") putTurned("hill", x, z, 0);
      }
    }
  };

  const roadGapKeys = new Set<number>();
  const cutHorizontalGap = (z: number, startX: number, count: number) => {
    for (let i = 0; i < count; i += 1) {
      const gx = startX + i;
      if (gx > v1 && gx < v2 && getTurnedKind(gx, z) === "road") {
        putTurned("grass", gx, z, 0);
        roadGapKeys.add(turnCell(cellIndex(gx, z), GRID_SIZE, turn));
      }
    }
  };

  const rightRiverX = Math.floor((v1 + v2) / 2);
  const leftRiverX = Math.floor((v0 + v1) / 2);
  const gapLen = Math.min(2, Math.max(1, v2 - v1 - 1));

  switch (blueprint.terrain) {
    case "broken-road":
      // Sever all 3 horizontal crossings between v1 and v2 into repairable grass gaps.
      cutHorizontalGap(h0, v1 + 1, gapLen);
      cutHorizontalGap(h1, v1 + 1, gapLen);
      cutHorizontalGap(h2, v1 + 1, gapLen);
      break;
    case "river":
      // Winding river cuts across the eastern corridor with bridges at h0 and h2.
      carveVerticalRiver(rightRiverX, [h0, h2], true);
      break;
    case "hills":
      // Two opposing hillside ridges push development into sculpted pockets.
      carveHillPatch(v0 + 1, h0 + 1, Math.min(v1 - 1, v0 + 2), Math.min(h1 - 1, h0 + 3));
      carveHillPatch(Math.max(v1 + 1, v2 - 2), h1 + 1, v2 - 1, Math.min(h2 - 1, h1 + 3));
      break;
    case "split-river":
      // River cuts h0 & h2 leaving a single bridge on h1, plus a broken approach gap before the bridge.
      carveVerticalRiver(rightRiverX, [h1], false);
      cutHorizontalGap(h1, v1 + 1, Math.max(1, rightRiverX - v1 - 1));
      if (rightRiverX === v1 + 1) cutHorizontalGap(h1, rightRiverX + 1, 1);
      break;
    case "twin-hills":
      // North & south ridges frame a busy central valley corridor.
      carveHillPatch(v0 + 1, 1, Math.min(v1 - 1, v0 + 3), h0 - 1);
      carveHillPatch(v1 + 1, h0 + 1, Math.min(v2 - 1, v1 + 2), Math.min(h1 - 1, h0 + 2));
      carveHillPatch(v0 + 1, h2 + 1, Math.min(v1 - 1, v0 + 3), GRID_SIZE - 2);
      carveHillPatch(Math.max(v1 + 1, v2 - 2), h1 + 1, v2 - 1, Math.min(h2 - 1, h1 + 2));
      break;
    case "canal-island":
      // Twin vertical canals frame a central island with crossings on h1.
      carveVerticalRiver(leftRiverX, [h0, h1], false);
      carveVerticalRiver(rightRiverX, [h1, h2], false);
      break;
    case "crater-roads":
      // Central rocky outcrop plus severed eastern avenues.
      carveHillPatch(v0 + 1, h0 + 1, Math.min(v1 - 1, v0 + 2), Math.min(h1 - 1, h0 + 2));
      carveHillPatch(v0 + 1, h1 + 1, Math.min(v1 - 1, v0 + 2), Math.min(h2 - 1, h1 + 2));
      cutHorizontalGap(h0, v1 + 1, gapLen);
      cutHorizontalGap(h1, v1 + 1, gapLen);
      cutHorizontalGap(h2, v1 + 1, gapLen);
      break;
    case "grand-estuary":
      // Finale combines river, hillside ridge, and a broken bridge approach.
      carveVerticalRiver(rightRiverX, [h1], false);
      carveHillPatch(v0 + 1, h0 + 1, Math.min(v1 - 1, v0 + 2), Math.min(h1 - 1, h0 + 2));
      carveHillPatch(v0 + 1, h1 + 2, Math.min(v1 - 1, v0 + 2), Math.min(h2 - 1, h1 + 3));
      cutHorizontalGap(h1, v1 + 1, Math.max(1, rightRiverX - v1 - 1));
      if (rightRiverX === v1 + 1) cutHorizontalGap(h1, rightRiverX + 1, 1);
      break;
    case "open":
      break;
  }

  const baseState: CityState = {
    version: SAVE_VERSION,
    cells,
    funds: blueprint.startingFunds,
    population: blueprint.startingPop,
    day: 1,
    minuteOfDay: blueprint.startMinute,
    speed: 2,
    weather: weatherAt(1, blueprint.startMinute),
    revision: 0,
  };

  // Collect all grass lots adjacent to roads, preferring central lots first.
  const candidates: GridPoint[] = [];
  for (let z = 1; z < GRID_SIZE - 1; z += 1) {
    for (let x = 1; x < GRID_SIZE - 1; x += 1) {
      const cell = getCell(baseState, x, z);
      if (cell?.kind === "grass" && hasAdjacentRoad(baseState, x, z)) {
        candidates.push({ x, z });
      }
    }
  }

  // Shuffle deterministically, keeping central lots toward the front.
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  candidates.sort((a, b) => {
    const da = Math.abs(a.x - 8.5) + Math.abs(a.z - 8.5) + rand() * 3.5;
    const db = Math.abs(b.x - 8.5) + Math.abs(b.z - 8.5) + rand() * 3.5;
    return da - db;
  });

  // Keep broken-road gaps clear of starter buildings so players and bots can always reconnect the network.
  const used = new Set<number>(roadGapKeys);
  const takeLot = (preferEdge = false): GridPoint | null => {
    if (preferEdge) {
      for (let i = candidates.length - 1; i >= 0; i -= 1) {
        const pt = candidates[i]!;
        const idx = cellIndex(pt.x, pt.z);
        if (!used.has(idx)) {
          used.add(idx);
          return pt;
        }
      }
    }
    for (const pt of candidates) {
      const idx = cellIndex(pt.x, pt.z);
      if (!used.has(idx)) {
        used.add(idx);
        return pt;
      }
    }
    return null;
  };

  const assign = (kind: BuildableKind, count: number, level = 1, preferEdge = false) => {
    for (let i = 0; i < count; i += 1) {
      const pt = takeLot(preferEdge);
      if (!pt) break;
      const idx = cellIndex(pt.x, pt.z);
      cells[idx] = { x: pt.x, z: pt.z, kind, level, placedAt: 0 };
    }
  };

  const sc = blueprint.starterCounts;
  const lv2Res = Math.min(sc.lv2Res ?? 0, sc.residential);
  assign("power", sc.power, 1, true);
  assign("residential", lv2Res, 2, false);
  assign("residential", sc.residential - lv2Res, 1, false);
  assign("commercial", sc.commercial, 1, false);
  assign("park", sc.park, 1, false);
  assign("civic", sc.civic, 1, false);

  // Pick a prominent, unobstructed road-adjacent empty grass lot near the center so no building hides the beacon.
  const openLots = candidates.filter((pt) => !used.has(cellIndex(pt.x, pt.z)));
  let hintCell: GridPoint = openLots[0] ?? { x: 4, z: 4 };
  let bestHintScore = -Infinity;
  for (const pt of openLots) {
    let score = -(Math.abs(pt.x - 8.5) + Math.abs(pt.z - 8.5)) * 4;
    if (isCellFrontClear(baseState, pt.x, pt.z, true)) score += 1_000;
    else if (isCellFrontClear(baseState, pt.x, pt.z, false)) score += 400;
    if (getCell(baseState, pt.x + 1, pt.z)?.kind === "road" || getCell(baseState, pt.x, pt.z + 1)?.kind === "road") {
      score += 25;
    }
    // Bonus when a neighboring empty roadside lot is also front-clear for onboarding Step 2 (park).
    const hasOpenNeighbor = neighbors(pt).some(
      (nb) =>
        getCell(baseState, nb.x, nb.z)?.kind === "grass" &&
        hasAdjacentRoad(baseState, nb.x, nb.z) &&
        isCellFrontClear(baseState, nb.x, nb.z, false),
    );
    if (hasOpenNeighbor) score += 70;
    if (score > bestHintScore) {
      bestHintScore = score;
      hintCell = pt;
    }
  }

  // Guarantee initial weather is clear on Stage 1 for bright first-minute readability.
  const city: CityState = {
    ...baseState,
    weather: blueprint.stage === 1 ? "clear" : baseState.weather,
  };

  const spec: CityStageSpec = {
    ...blueprint,
    seed: resolvedSeed,
    hintCell,
  };

  return { spec, city };
}

export function stageObjectiveValue(city: CityState, metric: StageObjectiveMetric): number {
  const summary = citySummary(city);
  switch (metric) {
    case "population":
      return summary.population;
    case "jobs":
      return summary.jobs;
    case "happiness":
      return summary.happiness;
    case "hourlyBalance":
      return Math.round(summary.hourlyBalance);
    case "powerRatio":
      return Math.round(summary.powerRatio * 100);
    case "parkHomes":
      return homesByPark(city);
    case "parkLevels":
    case "civicLevels":
    case "powerPlants":
    case "maxLevelBuildings": {
      let total = 0;
      for (const cell of city.cells) {
        if (!isBuilding(cell.kind)) continue;
        if (metric === "parkLevels" && cell.kind === "park") total += cell.level;
        else if (metric === "civicLevels" && cell.kind === "civic") total += cell.level;
        else if (metric === "powerPlants" && cell.kind === "power") total += 1;
        else if (metric === "maxLevelBuildings" && cell.level >= 3) total += 1;
      }
      return total;
    }
  }
}

export function isObjectiveMet(city: CityState, objective: StageObjective): boolean {
  return stageObjectiveValue(city, objective.metric) >= objective.target;
}

export function allStageObjectivesMet(city: CityState, spec: CityStageSpec): boolean {
  return spec.objectives.every((obj) => isObjectiveMet(city, obj));
}

export function stageDayLimitMinutes(spec: CityStageSpec): number {
  return spec.dayLimit * 1_440;
}

export function getThreeStarStatus(run: Pick<CityStageRun, "spec" | "city" | "elapsedMinutes">): ThreeStarStatus {
  const summary = citySummary(run.city);
  const limitMinutes = stageDayLimitMinutes(run.spec);
  const timeLeftRatio = Math.max(0, Math.min(1, (limitMinutes - run.elapsedMinutes) / limitMinutes));

  const happinessMet = summary.happiness >= THREE_STAR_THRESHOLDS.happiness;
  const happinessGap = happinessMet ? 0 : THREE_STAR_THRESHOLDS.happiness - summary.happiness;

  const timeLeftMet = timeLeftRatio >= THREE_STAR_THRESHOLDS.timeLeftPercent / 100;
  const timeLeftPercent = timeLeftMet
    ? Math.round(timeLeftRatio * 100)
    : Math.min(THREE_STAR_THRESHOLDS.timeLeftPercent - 1, Math.floor(timeLeftRatio * 100));
  const timeLeftGap = timeLeftMet ? 0 : Math.max(1, THREE_STAR_THRESHOLDS.timeLeftPercent - timeLeftPercent);

  const powerMet = summary.powerRatio >= THREE_STAR_THRESHOLDS.powerPercent / 100;
  const powerPercent = powerMet
    ? Math.round(summary.powerRatio * 100)
    : Math.min(THREE_STAR_THRESHOLDS.powerPercent - 1, Math.floor(summary.powerRatio * 100));
  const powerGap = powerMet ? 0 : Math.max(1, THREE_STAR_THRESHOLDS.powerPercent - powerPercent);

  return {
    happiness: summary.happiness,
    happinessGap,
    happinessMet,
    timeLeftPercent,
    timeLeftGap,
    timeLeftMet,
    powerPercent,
    powerGap,
    powerMet,
    allMet: happinessMet && timeLeftMet && powerMet,
  };
}

export function scoreStageClear(run: Pick<CityStageRun, "spec" | "city" | "elapsedMinutes">): {
  score: number;
  stars: 1 | 2 | 3;
  rank: Exclude<StageRank, "F">;
} {
  const summary = citySummary(run.city);
  const limitMinutes = stageDayLimitMinutes(run.spec);
  const timeLeftRatio = Math.max(0, Math.min(1, (limitMinutes - run.elapsedMinutes) / limitMinutes));
  const base = 1_000 + run.spec.stage * 250;
  const popBonus = Math.round(summary.population * 1.4);
  const happyBonus = Math.round(summary.happiness * 12);
  const fundsBonus = Math.round(Math.min(run.city.funds, 30_000) * 0.08);
  const speedBonus = Math.round(timeLeftRatio * 1_600);
  const score = base + popBonus + happyBonus + fundsBonus + speedBonus;

  const threeStar = getThreeStarStatus(run);
  let stars: 1 | 2 | 3 = 1;
  if (threeStar.allMet) {
    stars = 3;
  } else if (timeLeftRatio >= 0.15 && summary.happiness >= 65) {
    stars = 2;
  }

  let rank: Exclude<StageRank, "F"> = "C";
  if (stars === 3 && timeLeftRatio >= 0.42) rank = "S";
  else if (stars === 3 || (stars === 2 && timeLeftRatio >= 0.22)) rank = "A";
  else if (stars >= 2 || timeLeftRatio >= 0.08) rank = "B";

  return { score, stars, rank };
}

export function startStageRun(stageNumber: number, seed?: number): CityStageRun {
  const { spec, city } = buildStageSetup(stageNumber, seed);
  return {
    spec,
    city,
    phase: "playing",
    fuss: planFuss(spec.stage, spec.seed, city),
    combo: 0,
    elapsedMinutes: 0,
    actions: 0,
    builtCount: 0,
    upgradedCount: 0,
    score: 0,
    stars: 0,
    rank: "F",
    failReason: null,
  };
}

/** 손님이 올 때가 됐는지, 부탁을 다 들어줬는지 본다. 단계를 깨는 조건에는 끼지 않는다. */
function advanceFuss(run: CityStageRun): CityStageRun {
  const { fuss } = run;
  if (fuss.state === "waiting" && run.elapsedMinutes >= FUSS_AFTER_MINUTES && run.builtCount >= 2) {
    return { ...run, fuss: { ...fuss, state: "active", base: countKind(run.city, FUSS_WISH[fuss.kind].build) } };
  }
  if (fuss.state === "active" && fussProgress(fuss, run.city) >= FUSS_WISH[fuss.kind].count) {
    return {
      ...run,
      fuss: { ...fuss, state: "done" },
      city: { ...run.city, funds: run.city.funds + FUSS_FUNDS },
    };
  }
  return run;
}

function evaluateRunPhase(before: CityStageRun): CityStageRun {
  if (before.phase !== "playing") return before;
  const run = advanceFuss(before);
  if (allStageObjectivesMet(run.city, run.spec)) {
    const scored = scoreStageClear(run);
    return {
      ...run,
      phase: "cleared",
      score: scored.score + (run.fuss.state === "done" ? FUSS_SCORE : 0),
      stars: scored.stars,
      rank: scored.rank,
      failReason: null,
    };
  }
  if (run.elapsedMinutes >= stageDayLimitMinutes(run.spec)) {
    return {
      ...run,
      phase: "failed",
      score: Math.max(0, Math.round(citySummary(run.city).population * 2)),
      stars: 0,
      rank: "F",
      failReason: "time",
    };
  }
  return run;
}

export function applyStagePlace(
  run: CityStageRun,
  tool: BuildTool,
  x: number,
  z: number,
): { run: CityStageRun; result: PlaceResult } {
  if (run.phase !== "playing") {
    return { run, result: { ok: false, reason: "bounds", state: run.city, cost: 0 } };
  }
  const result = placeCell(run.city, tool, x, z);
  if (!result.ok) return { run, result };
  const combo =
    tool === "road" || tool === "bulldoze" ? run.combo : isGoodNeighborSpot(run.city, tool, x, z) ? run.combo + 1 : 0;
  const tip = combo > run.combo ? comboTip(combo) : 0;
  const next: CityStageRun = {
    ...run,
    combo,
    city: tip > 0 ? { ...result.state, funds: result.state.funds + tip } : result.state,
    actions: run.actions + 1,
    builtCount: tool === "bulldoze" ? run.builtCount : run.builtCount + 1,
  };
  return { run: evaluateRunPhase(next), result };
}

export function applyStageUpgrade(
  run: CityStageRun,
  x: number,
  z: number,
): { run: CityStageRun; result: PlaceResult } {
  if (run.phase !== "playing") {
    return { run, result: { ok: false, reason: "bounds", state: run.city, cost: 0 } };
  }
  const result = upgradeCell(run.city, x, z);
  if (!result.ok) return { run, result };
  const next: CityStageRun = {
    ...run,
    city: result.state,
    actions: run.actions + 1,
    upgradedCount: run.upgradedCount + 1,
  };
  return { run: evaluateRunPhase(next), result };
}

export function tickStageRun(run: CityStageRun, realSeconds: number): CityStageRun {
  if (run.phase !== "playing" || run.city.speed === 0 || realSeconds <= 0) return run;
  const gameMinutes = realSeconds * run.city.speed * 10;
  const nextCity = simulateCity(run.city, realSeconds);
  return evaluateRunPhase({
    ...run,
    city: nextCity,
    elapsedMinutes: run.elapsedMinutes + gameMinutes,
  });
}

export function buildChallengeQuery(stageNumber: number, seed: number): string {
  return `?stage=${clampStageNumber(stageNumber)}&seed=${normalizeSeed(seed)}`;
}

export function parseChallengeQuery(search: string): { stage: number | null; seed: number | null } {
  try {
    const params = new URLSearchParams(search);
    const rawStage = params.get("stage");
    const rawSeed = params.get("seed");
    const stageNum = rawStage ? Number(rawStage) : Number.NaN;
    const seedNum = rawSeed ? Number(rawSeed) : Number.NaN;
    const stage = Number.isInteger(stageNum) && stageNum >= 1 && stageNum <= CITY_STAGE_COUNT ? stageNum : null;
    const seed = Number.isInteger(seedNum) && seedNum >= 1 && seedNum <= CITY_MAX_SEED ? seedNum : null;
    return { stage, seed };
  } catch {
    return { stage: null, seed: null };
  }
}

/**
 * Rule-driven urban planner bot used in `isometric-city-bot.test.ts` to verify every
 * stage across randomized seeds is clearable through the exact same rules players use.
 */
export function chooseCityBotAction(run: CityStageRun, placement: "smart" | "careless" = "smart"):
  | { type: "place"; tool: BuildableKind; x: number; z: number }
  | { type: "upgrade"; x: number; z: number }
  | { type: "wait" } {
  if (run.phase !== "playing") return { type: "wait" };
  const { city, spec } = run;
  const summary = citySummary(city);

  const touchesPark = (x: number, z: number): boolean => {
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) if (getCell(city, x + dx, z + dz)?.kind === "park") return true;
    }
    return false;
  };

  const lotValue = (tool: BuildableKind, x: number, z: number): number => {
    if (placement === "careless") return 0;
    const around = { residential: 0, park: 0, commercial: 0, power: 0 };
    let homesWithoutPark = 0;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const kind = getCell(city, x + dx, z + dz)?.kind;
        if (kind && kind in around && (dx !== 0 || dz !== 0)) around[kind as keyof typeof around] += 1;
        if (kind === "residential" && (dx !== 0 || dz !== 0) && !touchesPark(x + dx, z + dz)) homesWithoutPark += 1;
      }
    }
    if (tool === "residential") return Math.min(2, around.park) * 30 + Math.min(1, around.commercial) * 12 - around.power * 80;
    if (tool === "commercial") return Math.min(3, around.residential) * 30;
    if (tool === "park") return homesWithoutPark * 40 + around.residential * 10;
    if (tool === "civic") return Math.min(4, around.residential) * 25;
    if (tool === "power") return -around.residential * 80 - around.commercial * 5;
    return 0;
  };

  const findEmptyLot = (tool: BuildableKind): GridPoint | null => {
    let best: GridPoint | null = null;
    let bestScore = -Infinity;
    for (let z = 0; z < GRID_SIZE; z += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const cell = getCell(city, x, z);
        if (cell?.kind !== "grass" || !hasAdjacentRoad(city, x, z)) continue;
        // Prefer central well-connected lots.
        const dist = Math.abs(x - 8.5) + Math.abs(z - 8.5);
        const s = 30 - dist + lotValue(tool, x, z);
        if (s > bestScore) {
          bestScore = s;
          best = { x, z };
        }
      }
    }
    return best;
  };

  const tryPlace = (tool: BuildableKind): { type: "place"; tool: BuildableKind; x: number; z: number } | null => {
    if (city.funds < BUILD_COST[tool]) return null;
    const lot = findEmptyLot(tool);
    if (!lot) return null;
    return { type: "place", tool, x: lot.x, z: lot.z };
  };

  const tryUpgrade = (
    preferredKinds: readonly BuildableKind[],
    preferHigherLevel = false,
  ): { type: "upgrade"; x: number; z: number } | null => {
    let best: CityCell | null = null;
    let bestKey = Infinity;
    for (const cell of city.cells) {
      if (!isBuilding(cell.kind) || cell.level >= 3) continue;
      if (!preferredKinds.includes(cell.kind)) continue;
      const cost = upgradeCost(cell);
      const key = preferHigherLevel ? (3 - cell.level) * 100_000 + cost : cost;
      if (key < bestKey) {
        best = cell;
        bestKey = key;
      }
    }
    if (!best) return null;
    return upgradeCost(best) <= city.funds ? { type: "upgrade", x: best.x, z: best.z } : null;
  };

  /** Finds the shortest grass tile stepping from the main road network toward disconnected roads. */
  const findRoadBridgeStep = (): GridPoint | null => {
    const visited = new Set<number>();
    const components: number[][] = [];
    for (const cell of city.cells) {
      if (cell.kind !== "road") continue;
      const startKey = cellIndex(cell.x, cell.z);
      if (visited.has(startKey)) continue;
      visited.add(startKey);
      const comp: number[] = [];
      const queue = [cell];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        comp.push(cellIndex(cur.x, cur.z));
        for (const nb of neighbors(cur)) {
          const nk = cellIndex(nb.x, nb.z);
          if (visited.has(nk) || getCell(city, nb.x, nb.z)?.kind !== "road") continue;
          visited.add(nk);
          queue.push(getCell(city, nb.x, nb.z)!);
        }
      }
      components.push(comp);
    }
    if (components.length <= 1) return null;
    components.sort((a, b) => b.length - a.length);
    const mainSet = new Set(components[0]!);
    const dist = new Map<number, number>();
    const bfs: GridPoint[] = [];
    for (let i = 1; i < components.length; i += 1) {
      for (const k of components[i]!) {
        dist.set(k, 0);
        bfs.push({ x: k % GRID_SIZE, z: Math.floor(k / GRID_SIZE) });
      }
    }
    let best: GridPoint | null = null;
    let bestDist = Infinity;
    while (bfs.length > 0) {
      const cur = bfs.shift()!;
      const curD = dist.get(cellIndex(cur.x, cur.z))!;
      if (curD >= 6 || curD >= bestDist) continue;
      for (const nb of neighbors(cur)) {
        const nk = cellIndex(nb.x, nb.z);
        const nbCell = getCell(city, nb.x, nb.z);
        if (!nbCell || nbCell.kind !== "grass" || dist.has(nk)) continue;
        const nextD = curD + 1;
        dist.set(nk, nextD);
        if (neighbors(nb).some((adj) => mainSet.has(cellIndex(adj.x, adj.z)))) {
          if (nextD < bestDist) {
            bestDist = nextD;
            best = nb;
          }
        } else {
          bfs.push(nb);
        }
      }
    }
    return best;
  };

  // 1. Secure power before brownouts (only spend on new plant when headroom is genuinely low or required).
  const powerObjective = spec.objectives.find((o) => o.metric === "powerPlants");
  const needPowerCount = powerObjective && stageObjectiveValue(city, "powerPlants") < powerObjective.target;
  if (summary.powerCapacity < summary.powerDemand + 18 || (needPowerCount && city.funds >= BUILD_COST.power)) {
    const p = tryPlace("power");
    if (p) return p;
    const u = tryUpgrade(["power"]);
    if (u) return u;
    if (summary.powerCapacity <= summary.powerDemand) return { type: "wait" };
  }

  // 1b. Reconnect broken roads early on severed-network stages to drop congestion and open far-bank lots.
  if (placement === "smart" && connectedRoadCount(city) < summary.roadCells && city.funds >= BUILD_COST.road) {
    const bridgeStep = findRoadBridgeStep();
    if (bridgeStep) return { type: "place", tool: "road", x: bridgeStep.x, z: bridgeStep.z };
  }

  // 2. Check target goals and prioritize bottlenecks.
  const targetPop = spec.objectives.find((o) => o.metric === "population")?.target ?? 0;
  const targetJobs = spec.objectives.find((o) => o.metric === "jobs")?.target ?? 0;
  const targetParks = spec.objectives.find((o) => o.metric === "parkLevels")?.target ?? 0;
  const targetCivic = spec.objectives.find((o) => o.metric === "civicLevels")?.target ?? 0;
  const targetHappy = spec.objectives.find((o) => o.metric === "happiness")?.target ?? 65;
  const targetMaxLv = spec.objectives.find((o) => o.metric === "maxLevelBuildings")?.target ?? 0;
  const targetBalance = spec.objectives.find((o) => o.metric === "hourlyBalance")?.target ?? 0;

  const needPopCap = Math.max(targetPop + 55, targetBalance > 0 ? targetBalance * 4.5 : 0);
  const needJobs = Math.max(targetJobs, Math.ceil((needPopCap - 36) / 1.72) + 25);

  // 3. Keep happiness above 64 so population growth stays in the fast regime (>= 62).
  if (summary.happiness < 64) {
    const p = tryPlace("park");
    return p ?? { type: "wait" };
  }

  // 4. Grow population capacity & jobs in balance early (cheapest Lv1 lots first for maximum growth per dollar).
  const needMorePop = summary.populationCapacity < needPopCap;
  const needMoreJobs = summary.jobs < needJobs;
  if (needMorePop && summary.jobs * 1.68 + 36 >= summary.populationCapacity) {
    const r = tryPlace("residential") ?? tryUpgrade(["residential"], targetMaxLv > 0);
    return r ?? { type: "wait" };
  }

  if (needMoreJobs) {
    const c = tryPlace("commercial") ?? tryUpgrade(["commercial"], targetMaxLv > 0);
    return c ?? { type: "wait" };
  }

  // 5. Meet park & civic & happiness targets.
  if (targetParks > 0 && stageObjectiveValue(city, "parkLevels") < targetParks) {
    return tryPlace("park") ?? tryUpgrade(["park"], targetMaxLv > 0) ?? { type: "wait" };
  }
  const targetParkHomes = spec.objectives.find((o) => o.metric === "parkHomes")?.target ?? 0;
  if (stageObjectiveValue(city, "parkHomes") < targetParkHomes) {
    if (placement === "careless") return tryPlace("park") ?? { type: "wait" };
    // Increase homes-by-park either by placing a park beside unparked homes or a home beside an existing park.
    let bestParkLot: GridPoint | null = null;
    let bestParkGain = 0;
    let bestHomeLot: GridPoint | null = null;
    let bestHomeScore = -Infinity;
    for (let z = 0; z < GRID_SIZE; z += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const cell = getCell(city, x, z);
        if (cell?.kind !== "grass" || !hasAdjacentRoad(city, x, z)) continue;
        let unparkedHomes = 0;
        let nearParks = 0;
        let nearPower = 0;
        for (let dz = -1; dz <= 1; dz += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dz === 0) continue;
            const nb = getCell(city, x + dx, z + dz);
            if (nb?.kind === "residential" && !touchesPark(nb.x, nb.z)) unparkedHomes += 1;
            if (nb?.kind === "park") nearParks += 1;
            if (nb?.kind === "power") nearPower += 1;
          }
        }
        if (unparkedHomes > bestParkGain) {
          bestParkGain = unparkedHomes;
          bestParkLot = { x, z };
        }
        if (nearParks > 0) {
          const score = nearParks * 30 - nearPower * 80 - (Math.abs(x - 8.5) + Math.abs(z - 8.5));
          if (score > bestHomeScore) {
            bestHomeScore = score;
            bestHomeLot = { x, z };
          }
        }
      }
    }
    if (bestParkLot && bestParkGain >= 1 && city.funds >= BUILD_COST.park) {
      return { type: "place", tool: "park", x: bestParkLot.x, z: bestParkLot.z };
    }
    if (bestHomeLot && city.funds >= BUILD_COST.residential) {
      return { type: "place", tool: "residential", x: bestHomeLot.x, z: bestHomeLot.z };
    }
    if (bestParkLot || bestHomeLot) return { type: "wait" };
    return tryPlace("park") ?? { type: "wait" };
  }
  if (targetCivic > 0 && stageObjectiveValue(city, "civicLevels") < targetCivic) {
    return tryPlace("civic") ?? tryUpgrade(["civic"], targetMaxLv > 0) ?? { type: "wait" };
  }
  if (summary.happiness < targetHappy) {
    return tryPlace("park") ?? tryPlace("civic") ?? tryUpgrade(["park", "civic"], targetMaxLv > 0) ?? { type: "wait" };
  }

  // 6. Meet Level-3 skyscraper / building targets (always push Lv2 -> Lv3 first, cheapest kinds like park/res first).
  if (targetMaxLv > 0 && stageObjectiveValue(city, "maxLevelBuildings") < targetMaxLv) {
    return tryUpgrade(["park", "residential", "commercial", "civic"], true) ?? { type: "wait" };
  }

  // 7. Extra residential / commercial buffer to push population past target rapidly.
  if (summary.population < targetPop && summary.populationCapacity < targetPop * 1.45) {
    const r = tryPlace("residential") ?? tryUpgrade(["residential"]);
    if (r) return r;
  }
  if (targetBalance > 0 && summary.hourlyBalance < targetBalance) {
    if (summary.jobs * 1.65 + 36 < summary.populationCapacity) {
      const c = tryPlace("commercial") ?? tryUpgrade(["commercial"]);
      if (c) return c;
    } else {
      const r = tryPlace("residential") ?? tryUpgrade(["residential"]);
      if (r) return r;
    }
  }

  // 8. Ensure road network remains connected if somehow disconnected.
  if (connectedRoadCount(city) < summary.roadCells) {
    const road = tryPlace("road");
    if (road) return road;
  }

  return { type: "wait" };
}
