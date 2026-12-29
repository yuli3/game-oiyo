/**
 * Orbit Fleet (초거대 우주전함 함대 · 새 판) — pure deterministic game rules,
 * procedural 12-stage generator, formation/ring-completion tactics, planetary
 * fracture -> satellite belt transition, continuous close-to-star-system camera
 * math, and distance-based LOD fleet clustering.
 *
 * Scope (per astra-sandboxes.md + N3 brief):
 * - Fleet formation movement (equatorial / polar / cross)
 * - Orbital ring completion across 12 escalating randomized stages
 * - Planetary breakup into a reorganized satellite debris belt on ring closure
 * - Continuous seamless zoom from flagship close-up to full star-system overview
 * - Far-distance cluster batching so mobile stays smooth with 3,000+ ships
 * - Out of scope: star collapse and nebula formation.
 */

export const STAR_FLEET_STAGE_COUNT = 12;
export const STAR_FLEET_MAX_SHIPS = 3200;
export const STAR_FLEET_CLUSTER_CAP = 64;

export type FormationKind = 'equatorial' | 'polar' | 'cross';
export const FORMATIONS: readonly FormationKind[] = ['equatorial', 'polar', 'cross'] as const;

export type FleetRank = 'S' | 'A' | 'B' | 'C';
export type FleetLodTier = 0 | 1 | 2;
export type FleetLodLabel = 'closeup' | 'formation' | 'cluster';

export type FleetPhase = 'active' | 'belt_formed' | 'failed';
export type FleetFailReason = 'hull_breach' | 'out_of_pulses';

export interface RingSectorSpec {
  readonly index: number;
  readonly angleRad: number;
  readonly preferredFormation: FormationKind;
  /** When true (Chapter 2+), wrong formation bounces off the resonance gate. */
  readonly strictFormation: boolean;
}

export interface StarFleetStageSpec {
  readonly stage: number; // 1..12
  readonly chapter: 0 | 1 | 2;
  readonly seed: number;
  readonly planetRadius: number;
  readonly planetTiltRad: number;
  readonly planetPalette: 0 | 1 | 2 | 3; // oceanic, desert-terracotta, ice-slate, volcanic-amber
  readonly ringRadius: number;
  readonly sectorCount: number;
  readonly initialShips: number;
  readonly targetShips: number;
  readonly maxHull: number;
  readonly maxPulses: number;
  readonly hazardCount: number;
  readonly sectors: readonly RingSectorSpec[];
  /**
   * Precomputed hazard sector indices for each pulse `p` (`0..maxPulses+8`).
   * Guaranteed to leave at least one safe sector every pulse so every seed is fair.
   */
  readonly hazardSchedule: readonly (readonly number[])[];
  /** Optional overcharge sector per pulse that grants +1 pulse refund on harmonic lock. */
  readonly bonusSchedule: readonly number[];
}

export type FleetAction =
  | { readonly type: 'formation'; readonly formation: FormationKind }
  | { readonly type: 'deploy'; readonly sector: number }
  | { readonly type: 'stabilize' };

export type FleetLastEvent =
  | 'ready'
  | 'formation_shift'
  | 'sector_locked'
  | 'harmonic_lock'
  | 'overcharge_lock'
  | 'hazard_hit'
  | 'mismatch_bounce'
  | 'stabilized'
  | 'ring_complete'
  | 'failed';

export interface StarFleetRun {
  readonly stage: number;
  readonly seed: number;
  readonly pulse: number;
  readonly pulsesLeft: number;
  readonly hull: number;
  readonly maxHull: number;
  readonly formation: FormationKind;
  readonly locked: readonly boolean[];
  readonly lockedFormation: readonly (FormationKind | null)[];
  readonly ships: number;
  readonly harmonicLocks: number;
  readonly damageTaken: number;
  readonly stabilizedCount: number;
  readonly phase: FleetPhase;
  readonly failReason: FleetFailReason | null;
  readonly beltFormed: boolean;
  readonly score: number;
  readonly rank: FleetRank;
  readonly stars: 0 | 1 | 2 | 3;
  readonly lastEvent: FleetLastEvent;
  readonly lastSector: number | null;
  readonly actions: readonly FleetAction[];
}

/** Deterministic PRNG (Mulberry32). */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(raw: number): number {
  const n = Math.floor(Math.abs(Number.isFinite(raw) ? raw : 1)) % 999999;
  return n === 0 ? 137042 : n;
}

export function freshFleetSeed(now = Date.now(), random = Math.random): number {
  const mixed = ((now & 0xfffff) ^ Math.floor(random() * 0xfffff)) >>> 0;
  return normalizeSeed(mixed + 100001);
}

/** Stage difficulty table: escalates smoothly across 3 chapters (12 stages). */
interface StageCurve {
  readonly chapter: 0 | 1 | 2;
  readonly sectorCount: number;
  readonly initialShips: number;
  readonly targetShips: number;
  readonly maxHull: number;
  readonly pulseMargin: number;
  readonly hazardCount: number;
  readonly strictRatio: number;
}

const STAGE_CURVE: readonly StageCurve[] = [
  // Chapter 1: Vanguard Orbit (전초 궤도)
  { chapter: 0, sectorCount: 4, initialShips: 120, targetShips: 320, maxHull: 4, pulseMargin: 4, hazardCount: 1, strictRatio: 0 },
  { chapter: 0, sectorCount: 5, initialShips: 180, targetShips: 480, maxHull: 4, pulseMargin: 4, hazardCount: 1, strictRatio: 0 },
  { chapter: 0, sectorCount: 6, initialShips: 240, targetShips: 680, maxHull: 4, pulseMargin: 4, hazardCount: 2, strictRatio: 0 },
  { chapter: 0, sectorCount: 6, initialShips: 320, targetShips: 900, maxHull: 4, pulseMargin: 4, hazardCount: 2, strictRatio: 0.34 },
  // Chapter 2: Resonance Ring (공명 포위망)
  { chapter: 1, sectorCount: 7, initialShips: 420, targetShips: 1180, maxHull: 4, pulseMargin: 4, hazardCount: 2, strictRatio: 0.5 },
  { chapter: 1, sectorCount: 8, initialShips: 540, targetShips: 1480, maxHull: 3, pulseMargin: 4, hazardCount: 3, strictRatio: 0.65 },
  { chapter: 1, sectorCount: 8, initialShips: 680, targetShips: 1760, maxHull: 3, pulseMargin: 4, hazardCount: 3, strictRatio: 0.75 },
  { chapter: 1, sectorCount: 9, initialShips: 820, targetShips: 2040, maxHull: 3, pulseMargin: 4, hazardCount: 4, strictRatio: 0.8 },
  // Chapter 3: System Armada (성계 대함대)
  { chapter: 2, sectorCount: 10, initialShips: 960, targetShips: 2360, maxHull: 3, pulseMargin: 4, hazardCount: 4, strictRatio: 0.9 },
  { chapter: 2, sectorCount: 10, initialShips: 1120, targetShips: 2680, maxHull: 3, pulseMargin: 3, hazardCount: 5, strictRatio: 1.0 },
  { chapter: 2, sectorCount: 11, initialShips: 1280, targetShips: 2940, maxHull: 3, pulseMargin: 3, hazardCount: 5, strictRatio: 1.0 },
  { chapter: 2, sectorCount: 12, initialShips: 1440, targetShips: 3200, maxHull: 3, pulseMargin: 3, hazardCount: 6, strictRatio: 1.0 },
];

export function clampStage(stage: number): number {
  if (!Number.isFinite(stage)) return 1;
  return Math.max(1, Math.min(STAR_FLEET_STAGE_COUNT, Math.round(stage)));
}

/**
 * Generates a deterministic, guaranteed-solvable orbital encirclement stage
 * from `(stage, seed)`. Every new seed randomizes formation patterns, planet
 * characteristics, hazard sweep phases, and overcharge resonance windows.
 */
export function generateStarFleetStage(stageInput: number, seedInput: number): StarFleetStageSpec {
  const stage = clampStage(stageInput);
  const seed = normalizeSeed(seedInput);
  const curve = STAGE_CURVE[stage - 1]!;
  const rng = createSeededRng((seed * 2654435761) ^ (stage * 40503));

  const sectors: RingSectorSpec[] = [];
  const strictCount = Math.round(curve.sectorCount * curve.strictRatio);
  const strictIndices = new Set<number>();
  const pool = Array.from({ length: curve.sectorCount }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  for (let i = 0; i < strictCount; i += 1) strictIndices.add(pool[i]!);

  for (let i = 0; i < curve.sectorCount; i += 1) {
    const angleRad = (i / curve.sectorCount) * Math.PI * 2;
    const preferredFormation = FORMATIONS[Math.floor(rng() * FORMATIONS.length)]!;
    sectors.push({
      index: i,
      angleRad,
      preferredFormation,
      strictFormation: strictIndices.has(i),
    });
  }

  const maxPulses = curve.sectorCount + curve.pulseMargin;
  const scheduleLen = maxPulses + 12;
  const hazardSchedule: number[][] = [];
  const bonusSchedule: number[] = [];

  // Two drifting shear fronts ensure hazards rotate predictably (readable!) while
  // changing every run based on seed and leaving safe windows every pulse.
  let frontA = Math.floor(rng() * curve.sectorCount);
  let frontB = (frontA + Math.floor(curve.sectorCount / 2)) % curve.sectorCount;
  const stepA = rng() < 0.5 ? 1 : curve.sectorCount - 1;
  const stepB = rng() < 0.5 ? 2 : curve.sectorCount - 2;

  for (let p = 0; p < scheduleLen; p += 1) {
    const hazards = new Set<number>();
    const cappedHazards = Math.min(curve.hazardCount, curve.sectorCount - 2);
    for (let h = 0; h < cappedHazards; h += 1) {
      const origin = h % 2 === 0 ? frontA : frontB;
      const offset = Math.floor(h / 2);
      hazards.add((origin + offset) % curve.sectorCount);
    }
    const sorted = [...hazards].sort((a, b) => a - b);
    hazardSchedule.push(sorted);

    // Pick a bonus resonance sector among the non-hazard sectors for this pulse.
    const safe = [];
    for (let s = 0; s < curve.sectorCount; s += 1) {
      if (!hazards.has(s)) safe.push(s);
    }
    const bonusSector = safe[Math.floor(rng() * safe.length)] ?? 0;
    bonusSchedule.push(bonusSector);

    frontA = (frontA + stepA) % curve.sectorCount;
    frontB = (frontB + stepB + (p % 3 === 0 ? 1 : 0)) % curve.sectorCount;
  }

  const planetPalette = ((stage - 1 + Math.floor(rng() * 4)) % 4) as 0 | 1 | 2 | 3;
  const planetRadius = 11 + (stage % 3) * 0.8 + rng() * 0.9;
  const planetTiltRad = 0.14 + rng() * 0.34;
  const ringRadius = planetRadius * (2.15 + rng() * 0.25);

  return {
    stage,
    chapter: curve.chapter,
    seed,
    planetRadius,
    planetTiltRad,
    planetPalette,
    ringRadius,
    sectorCount: curve.sectorCount,
    initialShips: curve.initialShips,
    targetShips: curve.targetShips,
    maxHull: curve.maxHull,
    maxPulses,
    hazardCount: curve.hazardCount,
    sectors,
    hazardSchedule,
    bonusSchedule,
  };
}

export function hazardsAtPulse(spec: StarFleetStageSpec, pulse: number): readonly number[] {
  const idx = Math.max(0, Math.min(spec.hazardSchedule.length - 1, pulse));
  return spec.hazardSchedule[idx]!;
}

export function bonusSectorAtPulse(spec: StarFleetStageSpec, pulse: number): number {
  const idx = Math.max(0, Math.min(spec.bonusSchedule.length - 1, pulse));
  return spec.bonusSchedule[idx]!;
}

export function startStarFleetRun(spec: StarFleetStageSpec): StarFleetRun {
  return {
    stage: spec.stage,
    seed: spec.seed,
    pulse: 0,
    pulsesLeft: spec.maxPulses,
    hull: spec.maxHull,
    maxHull: spec.maxHull,
    formation: spec.sectors[0]?.preferredFormation ?? 'equatorial',
    locked: Array(spec.sectorCount).fill(false),
    lockedFormation: Array(spec.sectorCount).fill(null),
    ships: spec.initialShips,
    harmonicLocks: 0,
    damageTaken: 0,
    stabilizedCount: 0,
    phase: 'active',
    failReason: null,
    beltFormed: false,
    score: 0,
    rank: 'C',
    stars: 0,
    lastEvent: 'ready',
    lastSector: null,
    actions: [],
  };
}

export function isFleetAction(v: unknown): v is FleetAction {
  if (!v || typeof v !== 'object') return false;
  const a = v as Record<string, unknown>;
  if (a.type === 'stabilize') return true;
  if (a.type === 'formation') return FORMATIONS.includes(a.formation as FormationKind);
  if (a.type === 'deploy') return Number.isInteger(a.sector) && (a.sector as number) >= 0 && (a.sector as number) < 16;
  return false;
}

export function lockedSectorCount(run: StarFleetRun): number {
  let c = 0;
  for (let i = 0; i < run.locked.length; i += 1) if (run.locked[i]) c += 1;
  return c;
}

export function ringCompletionRatio(run: StarFleetRun): number {
  if (run.locked.length === 0) return 0;
  return lockedSectorCount(run) / run.locked.length;
}

export function computeFleetScoreAndRank(
  spec: StarFleetStageSpec,
  hull: number,
  pulsesLeft: number,
  harmonicLocks: number,
  damageTaken: number,
  ships: number,
  cleared: boolean,
): { score: number; rank: FleetRank; stars: 0 | 1 | 2 | 3 } {
  if (!cleared) {
    const partial = Math.round(harmonicLocks * 90 + ships * 0.12);
    return { score: Math.max(0, partial), rank: 'C', stars: 0 };
  }
  const stageBase = 600 + spec.stage * 110;
  const hullBonus = hull * 180;
  const harmonicRatio = spec.sectorCount > 0 ? harmonicLocks / spec.sectorCount : 0;
  const harmonicBonus = Math.round(harmonicRatio * 650);
  const pulseBonus = pulsesLeft * 120;
  const armadaBonus = Math.round(ships * 0.25);
  const cleanBonus = damageTaken === 0 ? 300 : 0;
  const score = stageBase + hullBonus + harmonicBonus + pulseBonus + armadaBonus + cleanBonus;

  const noDamage = damageTaken === 0;
  const highHarmony = harmonicRatio >= 0.8;
  const goodPace = pulsesLeft >= 2;

  let stars: 1 | 2 | 3 = 1;
  if (noDamage && highHarmony && goodPace) stars = 3;
  else if (noDamage || (highHarmony && pulsesLeft >= 1)) stars = 2;

  let rank: FleetRank = 'C';
  if (stars === 3 && harmonicRatio >= 0.9) rank = 'S';
  else if (stars >= 2) rank = 'A';
  else if (damageTaken <= 1) rank = 'B';

  return { score, rank, stars };
}

/**
 * Applies a player or bot command to the current orbital fleet state.
 * Returns the exact same object reference if the action is illegal in the current state.
 */
export function applyFleetAction(spec: StarFleetStageSpec, run: StarFleetRun, action: FleetAction): StarFleetRun {
  if (run.phase !== 'active') return run;

  if (action.type === 'formation') {
    if (run.formation === action.formation) return run;
    return {
      ...run,
      formation: action.formation,
      lastEvent: 'formation_shift',
      actions: [...run.actions, action],
    };
  }

  if (action.type === 'stabilize') {
    if (run.pulsesLeft <= 0) return run;
    const nextPulses = run.pulsesLeft - 1;
    const nextHull = Math.min(run.maxHull, run.hull + 1);
    const remainingUnlocked = spec.sectorCount - lockedSectorCount(run);
    const outOfPulses = nextPulses < remainingUnlocked;
    const nextPhase: FleetPhase = outOfPulses ? 'failed' : 'active';
    const nextFail: FleetFailReason | null = outOfPulses ? 'out_of_pulses' : null;
    const evalRes = computeFleetScoreAndRank(spec, nextHull, nextPulses, run.harmonicLocks, run.damageTaken, run.ships, false);
    return {
      ...run,
      pulse: run.pulse + 1,
      pulsesLeft: nextPulses,
      hull: nextHull,
      stabilizedCount: run.stabilizedCount + 1,
      phase: nextPhase,
      failReason: nextFail,
      score: evalRes.score,
      rank: evalRes.rank,
      stars: evalRes.stars,
      lastEvent: outOfPulses ? 'failed' : 'stabilized',
      lastSector: null,
      actions: [...run.actions, action],
    };
  }

  // Deploy squadron into an orbital ring sector.
  const sectorIdx = action.sector;
  if (!Number.isInteger(sectorIdx) || sectorIdx < 0 || sectorIdx >= spec.sectorCount) return run;
  if (run.locked[sectorIdx]) return run;
  if (run.pulsesLeft <= 0) return run;

  const sector = spec.sectors[sectorIdx]!;
  const hazards = hazardsAtPulse(spec, run.pulse);
  const inHazard = hazards.includes(sectorIdx);
  const matchesFormation = run.formation === sector.preferredFormation;
  const isBonus = bonusSectorAtPulse(spec, run.pulse) === sectorIdx;

  // Case 1: Deployed directly into a telegraphed gravity shear / solar flare.
  if (inHazard) {
    const damage = spec.chapter >= 2 && !matchesFormation ? 2 : 1;
    const nextHull = Math.max(0, run.hull - damage);
    const nextPulses = run.pulsesLeft - 1;
    const remainingUnlocked = spec.sectorCount - lockedSectorCount(run);
    const breached = nextHull <= 0;
    const outOfPulses = !breached && nextPulses < remainingUnlocked;
    const failed = breached || outOfPulses;
    const evalRes = computeFleetScoreAndRank(
      spec,
      nextHull,
      nextPulses,
      run.harmonicLocks,
      run.damageTaken + damage,
      run.ships,
      false,
    );
    return {
      ...run,
      pulse: run.pulse + 1,
      pulsesLeft: nextPulses,
      hull: nextHull,
      damageTaken: run.damageTaken + damage,
      phase: failed ? 'failed' : 'active',
      failReason: breached ? 'hull_breach' : outOfPulses ? 'out_of_pulses' : null,
      score: evalRes.score,
      rank: evalRes.rank,
      stars: evalRes.stars,
      lastEvent: failed ? 'failed' : 'hazard_hit',
      lastSector: sectorIdx,
      actions: [...run.actions, action],
    };
  }

  // Case 2: Resonance-strict sector deployed with wrong formation -> bounce + hull shock.
  if (sector.strictFormation && !matchesFormation) {
    const nextHull = Math.max(0, run.hull - 1);
    const nextPulses = run.pulsesLeft - 1;
    const remainingUnlocked = spec.sectorCount - lockedSectorCount(run);
    const breached = nextHull <= 0;
    const outOfPulses = !breached && nextPulses < remainingUnlocked;
    const failed = breached || outOfPulses;
    const evalRes = computeFleetScoreAndRank(
      spec,
      nextHull,
      nextPulses,
      run.harmonicLocks,
      run.damageTaken + 1,
      run.ships,
      false,
    );
    return {
      ...run,
      pulse: run.pulse + 1,
      pulsesLeft: nextPulses,
      hull: nextHull,
      damageTaken: run.damageTaken + 1,
      phase: failed ? 'failed' : 'active',
      failReason: breached ? 'hull_breach' : outOfPulses ? 'out_of_pulses' : null,
      score: evalRes.score,
      rank: evalRes.rank,
      stars: evalRes.stars,
      lastEvent: failed ? 'failed' : 'mismatch_bounce',
      lastSector: sectorIdx,
      actions: [...run.actions, action],
    };
  }

  // Case 3: Safe orbital lock!
  const nextLocked = [...run.locked];
  nextLocked[sectorIdx] = true;
  const nextLockedFormation = [...run.lockedFormation];
  nextLockedFormation[sectorIdx] = run.formation;

  const nextLockedCount = lockedSectorCount(run) + 1;
  const nextHarmonic = run.harmonicLocks + (matchesFormation ? 1 : 0);
  const pulseRefund = matchesFormation && isBonus ? 1 : 0;
  const nextPulses = Math.min(spec.maxPulses, run.pulsesLeft - 1 + pulseRefund);

  // Ships grow smoothly from initialShips toward targetShips (+ harmonic surge).
  const progress = nextLockedCount / spec.sectorCount;
  const baseShips = Math.round(spec.initialShips + (spec.targetShips - spec.initialShips) * progress);
  const harmonicSurge = Math.round(nextHarmonic * (spec.chapter === 2 ? 28 : 16));
  const nextShips = Math.min(STAR_FLEET_MAX_SHIPS, Math.max(run.ships, baseShips + harmonicSurge));

  const ringComplete = nextLockedCount >= spec.sectorCount;
  const remainingUnlocked = spec.sectorCount - nextLockedCount;
  const outOfPulses = !ringComplete && nextPulses < remainingUnlocked;

  const nextPhase: FleetPhase = ringComplete ? 'belt_formed' : outOfPulses ? 'failed' : 'active';
  const evalRes = computeFleetScoreAndRank(
    spec,
    run.hull,
    nextPulses,
    nextHarmonic,
    run.damageTaken,
    nextShips,
    ringComplete,
  );

  const lastEvent: FleetLastEvent = ringComplete
    ? 'ring_complete'
    : outOfPulses
      ? 'failed'
      : pulseRefund > 0
        ? 'overcharge_lock'
        : matchesFormation
          ? 'harmonic_lock'
          : 'sector_locked';

  return {
    ...run,
    pulse: run.pulse + 1,
    pulsesLeft: nextPulses,
    locked: nextLocked,
    lockedFormation: nextLockedFormation,
    ships: nextShips,
    harmonicLocks: nextHarmonic,
    phase: nextPhase,
    failReason: outOfPulses ? 'out_of_pulses' : null,
    beltFormed: ringComplete,
    score: evalRes.score,
    rank: evalRes.rank,
    stars: evalRes.stars,
    lastEvent,
    lastSector: sectorIdx,
    actions: [...run.actions, action],
  };
}

/** Replays a saved action sequence through the exact rules; returns null if invalid. */
export function replayFleetActions(spec: StarFleetStageSpec, actions: readonly FleetAction[]): StarFleetRun | null {
  let run = startStarFleetRun(spec);
  for (const a of actions) {
    const next = applyFleetAction(spec, run, a);
    if (next === run) return null;
    run = next;
  }
  return run;
}

/* ── Tactical Solver Bot (uses only player-visible state) ───────────────── */

/**
 * Picks the next legal move using only player-visible sector & hazard telemetry:
 * 1. Find all unlocked sectors not in `hazardsAtPulse(spec, run.pulse)`.
 * 2. Prefer an overcharge resonance sector (`bonusSectorAtPulse`), then sectors
 *    that will fall into hazard on the NEXT pulse (so we capture them before shear arrives),
 *    then strict resonance sectors.
 * 3. Switch formation first if not already matching the chosen sector's `preferredFormation`.
 * 4. If every remaining unlocked sector is currently inside a hazard, stabilize to let hazards sweep past.
 */
export function chooseBotFleetAction(spec: StarFleetStageSpec, run: StarFleetRun): FleetAction | null {
  if (run.phase !== 'active') return null;
  const nowHazards = new Set(hazardsAtPulse(spec, run.pulse));
  const nextHazards = new Set(hazardsAtPulse(spec, run.pulse + 1));
  const bonus = bonusSectorAtPulse(spec, run.pulse);

  const safeUnlocked: number[] = [];
  for (let i = 0; i < spec.sectorCount; i += 1) {
    if (!run.locked[i] && !nowHazards.has(i)) safeUnlocked.push(i);
  }

  if (safeUnlocked.length === 0) {
    return { type: 'stabilize' };
  }

  // Score each safe candidate strictly from visible telemetry.
  let bestSector = safeUnlocked[0]!;
  let bestWeight = -Infinity;
  for (const idx of safeUnlocked) {
    const s = spec.sectors[idx]!;
    let w = 0;
    if (idx === bonus) w += 40;
    if (nextHazards.has(idx)) w += 20;
    if (s.strictFormation) w += 10;
    if (s.preferredFormation === run.formation) w += 5;
    if (w > bestWeight) {
      bestWeight = w;
      bestSector = idx;
    }
  }

  const target = spec.sectors[bestSector]!;
  if (run.formation !== target.preferredFormation) {
    return { type: 'formation', formation: target.preferredFormation };
  }
  return { type: 'deploy', sector: bestSector };
}

export function solveStarFleetStage(spec: StarFleetStageSpec): { run: StarFleetRun; actions: FleetAction[] } {
  let run = startStarFleetRun(spec);
  const actions: FleetAction[] = [];
  let guard = 0;
  while (run.phase === 'active' && guard < spec.maxPulses * 3 + 12) {
    guard += 1;
    const action = chooseBotFleetAction(spec, run);
    if (!action) break;
    const next = applyFleetAction(spec, run, action);
    if (next === run) break;
    actions.push(action);
    run = next;
  }
  return { run, actions };
}

export function playRandomFleetRun(spec: StarFleetStageSpec, rng: () => number): StarFleetRun {
  let run = startStarFleetRun(spec);
  let guard = 0;
  while (run.phase === 'active' && guard < spec.maxPulses * 2 + 8) {
    guard += 1;
    const unlocked: number[] = [];
    for (let i = 0; i < spec.sectorCount; i += 1) if (!run.locked[i]) unlocked.push(i);
    if (unlocked.length === 0) break;
    // Careless player occasionally switches formation randomly, otherwise taps a random unlocked sector.
    if (rng() < 0.2) {
      const f = FORMATIONS[Math.floor(rng() * FORMATIONS.length)]!;
      if (f !== run.formation) {
        run = applyFleetAction(spec, run, { type: 'formation', formation: f });
        continue;
      }
    }
    const pick = unlocked[Math.floor(rng() * unlocked.length)]!;
    run = applyFleetAction(spec, run, { type: 'deploy', sector: pick });
  }
  return run;
}

/* ── Continuous Camera (Close-Up Flagship <-> Full Star System) & LOD ───── */

export const CAMERA_MIN_DIST = 14;
export const CAMERA_MAX_DIST = 340;
export const CAMERA_PRESETS = {
  closeup: 0.06,
  ring: 0.44,
  system: 0.96,
} as const;

/**
 * Exponential continuous camera distance from normalized zoom `t` in `[0, 1]`.
 * - `t = 0`: `14` units (flagship hull close-up)
 * - `t = 0.44`: ~`57` units (orbital ring command view)
 * - `t = 1`: `340` units (entire star system + companion orbits)
 */
export function cameraDistanceForZoom(zoom: number): number {
  const t = Math.max(0, Math.min(1, Number.isFinite(zoom) ? zoom : 0.44));
  return CAMERA_MIN_DIST * Math.pow(CAMERA_MAX_DIST / CAMERA_MIN_DIST, t);
}

export function zoomForCameraDistance(distance: number): number {
  const clamped = Math.max(CAMERA_MIN_DIST, Math.min(CAMERA_MAX_DIST, distance));
  return Math.log(clamped / CAMERA_MIN_DIST) / Math.log(CAMERA_MAX_DIST / CAMERA_MIN_DIST);
}

/**
 * Selects LOD tier purely from camera distance and mobile budget:
 * - LOD 0 (`closeup`): close flagship + nearby escort cruisers rendered with detailed multi-part hulls
 * - LOD 1 (`formation`): mid-range instanced low-poly chevron warships
 * - LOD 2 (`cluster`): star-system scale clustered armada groups (<= 64 clusters for 3,200 ships)
 */
export function selectFleetLod(distance: number, isMobile = false): { tier: FleetLodTier; label: FleetLodLabel } {
  const nearCut = isMobile ? 36 : 44;
  const farCut = isMobile ? 112 : 138;
  if (distance < nearCut) return { tier: 0, label: 'closeup' };
  if (distance < farCut) return { tier: 1, label: 'formation' };
  return { tier: 2, label: 'cluster' };
}

export interface FleetShipKinematics {
  /** Number of logical ships represented. */
  readonly count: number;
  /** Packed stride-6 float array: [x, y, z, dirX, dirZ, formationId] */
  readonly data: Float32Array;
}

export interface FleetClusterBatch {
  readonly tier: FleetLodTier;
  readonly label: FleetLodLabel;
  readonly logicalShips: number;
  readonly detailCount: number;
  readonly hullCount: number;
  readonly clusterCount: number;
  /** Packed stride-6 floats per rendered cluster: [x, y, z, radius, formationId, countNorm] */
  readonly clusters: Float32Array;
}

/**
 * Computes orbital ship coordinates for `shipCount` ships across locked & active
 * squadrons, writing into caller-provided `out` (zero per-frame GC allocations).
 */
export function computeFleetPositions(
  spec: StarFleetStageSpec,
  run: StarFleetRun,
  timeSec: number,
  out: Float32Array,
): number {
  const count = Math.min(run.ships, Math.floor(out.length / 6));
  const lockedIndices: number[] = [];
  for (let i = 0; i < spec.sectorCount; i += 1) if (run.locked[i]) lockedIndices.push(i);
  const sectorSpan = (Math.PI * 2) / spec.sectorCount;
  const activeFormId = FORMATIONS.indexOf(run.formation);

  for (let i = 0; i < count; i += 1) {
    // 72% of ships occupy locked ring sectors (once any are locked); remaining
    // ships fly as the mobile vanguard/reserve squadron around the lead sector.
    const inLockedRing = lockedIndices.length > 0 && (i % 100) < Math.min(92, 42 + lockedIndices.length * 7);
    let angle: number;
    let radius: number;
    let height: number;
    let formId: number;

    if (inLockedRing) {
      const slot = lockedIndices[i % lockedIndices.length]!;
      const f = run.lockedFormation[slot] ?? run.formation;
      formId = FORMATIONS.indexOf(f);
      const localFrac = (((i * 2654435761) >>> 0) % 1000) / 1000;
      const baseAngle = spec.sectors[slot]!.angleRad + (localFrac - 0.5) * sectorSpan * 0.92;
      const speed = 0.16 + (i % 5) * 0.015;
      angle = baseAngle + timeSec * speed;
      const band = (i % 7) - 3;
      radius = spec.ringRadius + band * 0.62;
      height = Math.sin(angle * (formId === 2 ? 2 : 1) + slot) * (formId === 1 ? radius * 0.52 : formId === 2 ? radius * 0.3 : 1.4) + (((i * 17) % 11) - 5) * 0.16;
    } else {
      formId = activeFormId;
      const wedgeIdx = i % 64;
      const row = Math.floor(wedgeIdx / 8);
      const col = (wedgeIdx % 8) - 3.5;
      const leadAngle = timeSec * 0.28 + (run.lastSector ?? 0) * sectorSpan;
      angle = leadAngle - row * 0.055 + col * 0.018;
      radius = spec.ringRadius * 1.18 + Math.abs(col) * 1.05 + (i % 9) * 0.25;
      height = (col * 0.55) + Math.sin(timeSec * 0.8 + i * 0.07) * 0.55;
    }

    const tilt = formId === 1 ? 1.12 : formId === 2 ? (i % 2 === 0 ? 0.58 : -0.58) : spec.planetTiltRad;
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const x = cx;
    const y = height * cosT - cz * sinT;
    const z = height * sinT + cz * cosT;

    // Orbital tangent direction in XZ for hull heading alignment.
    const dirX = -Math.sin(angle);
    const dirZ = Math.cos(angle) * cosT;

    const base = i * 6;
    out[base] = x;
    out[base + 1] = y;
    out[base + 2] = z;
    out[base + 3] = dirX;
    out[base + 4] = dirZ;
    out[base + 5] = formId;
  }
  return count;
}

/**
 * Aggregates far-range ships into <= STAR_FLEET_CLUSTER_CAP orbital armada clusters
 * at LOD 2, or assigns close flagship detail vs mid-range instanced hulls at LOD 0/1.
 * Writes cluster records into `clusterOut` (length >= STAR_FLEET_CLUSTER_CAP * 6).
 */
export function buildFleetLodBatch(
  shipData: Float32Array,
  shipCount: number,
  cameraDistance: number,
  isMobile: boolean,
  clusterOut: Float32Array,
): FleetClusterBatch {
  const { tier, label } = selectFleetLod(cameraDistance, isMobile);
  if (shipCount <= 0) {
    return { tier, label, logicalShips: 0, detailCount: 0, hullCount: 0, clusterCount: 0, clusters: clusterOut };
  }

  if (tier === 0) {
    // Close-up: render lead flagship + escort wing with high-detail multi-part meshes,
    // remaining ships with instanced low-poly hulls.
    const detailCount = Math.min(shipCount, isMobile ? 16 : 24);
    const hullCount = Math.max(0, shipCount - detailCount);
    return { tier, label, logicalShips: shipCount, detailCount, hullCount, clusterCount: 0, clusters: clusterOut };
  }

  if (tier === 1) {
    // Mid-range orbital command: all ships via single instanced hull draw call.
    return { tier, label, logicalShips: shipCount, detailCount: 0, hullCount: shipCount, clusterCount: 0, clusters: clusterOut };
  }

  // Far star-system scale (LOD 2): cluster thousands of ships into <= 64 orbital wing nodes.
  const bucketCount = Math.min(STAR_FLEET_CLUSTER_CAP, Math.max(12, Math.ceil(shipCount / (isMobile ? 64 : 48))));
  const accumX = new Float64Array(bucketCount);
  const accumY = new Float64Array(bucketCount);
  const accumZ = new Float64Array(bucketCount);
  const accumForm = new Float64Array(bucketCount);
  const counts = new Uint32Array(bucketCount);

  for (let i = 0; i < shipCount; i += 1) {
    const base = i * 6;
    const x = shipData[base]!;
    const y = shipData[base + 1]!;
    const z = shipData[base + 2]!;
    const ang = Math.atan2(z, x); // -PI..PI
    const norm = (ang + Math.PI) / (Math.PI * 2);
    const b = Math.min(bucketCount - 1, Math.max(0, Math.floor(norm * bucketCount)));
    accumX[b] += x;
    accumY[b] += y;
    accumZ[b] += z;
    accumForm[b] += shipData[base + 5]!;
    counts[b] += 1;
  }

  let outIdx = 0;
  for (let b = 0; b < bucketCount; b += 1) {
    const n = counts[b]!;
    if (n === 0) continue;
    const o = outIdx * 6;
    clusterOut[o] = accumX[b]! / n;
    clusterOut[o + 1] = accumY[b]! / n;
    clusterOut[o + 2] = accumZ[b]! / n;
    clusterOut[o + 3] = 1.6 + Math.sqrt(n) * 0.38;
    clusterOut[o + 4] = Math.round(accumForm[b]! / n);
    clusterOut[o + 5] = Math.min(1, n / 64);
    outIdx += 1;
  }

  return {
    tier,
    label,
    logicalShips: shipCount,
    detailCount: 0,
    hullCount: 0,
    clusterCount: outIdx,
    clusters: clusterOut,
  };
}

/**
 * Generates deterministic planetary debris shards that break away from the
 * planet crust on ring closure and reorganize into an orbiting satellite belt.
 */
export interface DebrisShardSeed {
  readonly theta: number;
  readonly phi: number;
  readonly targetRadius: number;
  readonly targetInclination: number;
  readonly orbitSpeed: number;
  readonly size: number;
  readonly hotCore: boolean;
}

export function generateDebrisField(spec: StarFleetStageSpec, count: number): DebrisShardSeed[] {
  const rng = createSeededRng((spec.seed ^ 0x51a7f1e7) + spec.stage * 997);
  const shards: DebrisShardSeed[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const band = i % 3;
    const bandBase = spec.planetRadius * (1.35 + band * 0.36);
    shards.push({
      theta,
      phi,
      targetRadius: bandBase + rng() * spec.planetRadius * 0.28,
      targetInclination: (rng() - 0.5) * 0.16,
      orbitSpeed: (0.14 + rng() * 0.18) / (1 + band * 0.25),
      size: 0.28 + Math.pow(rng(), 3) * 1.45,
      hotCore: i % 5 === 0,
    });
  }
  return shards;
}

/** Computes a debris shard's 3D world position at fracture progress `f` in `[0, 1]`. */
export function evaluateDebrisPosition(
  spec: StarFleetStageSpec,
  shard: DebrisShardSeed,
  fractureProgress: number,
  timeSec: number,
): [number, number, number] {
  const f = Math.max(0, Math.min(1, fractureProgress));
  // Smooth ease-out-cubic transition from planet crust shell into flattened satellite belt.
  const ease = 1 - Math.pow(1 - f, 3);
  const r0 = spec.planetRadius * 0.96;
  const sx = r0 * Math.sin(shard.phi) * Math.cos(shard.theta);
  const sy = r0 * Math.cos(shard.phi);
  const sz = r0 * Math.sin(shard.phi) * Math.sin(shard.theta);

  const beltAngle = shard.theta + timeSec * shard.orbitSpeed * (0.25 + 0.75 * ease) + ease * 1.2;
  const bx = Math.cos(beltAngle) * shard.targetRadius;
  const bz = Math.sin(beltAngle) * shard.targetRadius;
  const by = Math.sin(beltAngle * 2 + shard.phi) * shard.targetRadius * shard.targetInclination;

  // Apply planet orbital tilt to the reorganized satellite belt.
  const cosT = Math.cos(spec.planetTiltRad);
  const sinT = Math.sin(spec.planetTiltRad);
  const ty = by * cosT - bz * sinT;
  const tz = by * sinT + bz * cosT;

  return [
    sx + (bx - sx) * ease,
    sy + (ty - sy) * ease,
    sz + (tz - sz) * ease,
  ];
}
