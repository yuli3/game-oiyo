/**
 * Orbit Fleet persistent save module (`oiyo:orbit-fleet:v1`).
 *
 * Preserves per-stage stars, best score, best rank (S/A/B/C), total formed
 * satellite belts, mute choice, and an active in-progress run (stored as
 * stage + seed + replayable action list, validated on load through rules).
 */
import {
  STAR_FLEET_STAGE_COUNT,
  isFleetAction,
  normalizeSeed,
  type FleetAction,
  type FleetRank,
} from './star-fleet';

export const STAR_FLEET_SAVE_KEY = 'oiyo:orbit-fleet:v1';
const MAX_ACTIONS = 96;
const MAX_SCORE = 50000;
const RANKS: readonly FleetRank[] = ['C', 'B', 'A', 'S'] as const;

export interface StarFleetSavedRun {
  readonly stage: number;
  readonly seed: number;
  readonly actions: readonly FleetAction[];
}

export interface StarFleetSave {
  readonly v: 1;
  readonly stars: number[];
  readonly bestScore: number[];
  readonly bestRank: (FleetRank | null)[];
  readonly beltsFormed: number;
  readonly muted: boolean;
  readonly run: StarFleetSavedRun | null;
}

export function emptyStarFleetSave(): StarFleetSave {
  return {
    v: 1,
    stars: Array(STAR_FLEET_STAGE_COUNT).fill(0),
    bestScore: Array(STAR_FLEET_STAGE_COUNT).fill(0),
    bestRank: Array(STAR_FLEET_STAGE_COUNT).fill(null),
    beltsFormed: 0,
    muted: false,
    run: null,
  };
}

function intInRange(v: unknown, lo: number, hi: number): number | null {
  return Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null;
}

function rankValue(rank: FleetRank | null): number {
  return rank ? RANKS.indexOf(rank) + 1 : 0;
}

function parseRank(v: unknown): FleetRank | null {
  return typeof v === 'string' && RANKS.includes(v as FleetRank) ? (v as FleetRank) : null;
}

function parseSavedRun(raw: unknown): StarFleetSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const stage = intInRange(r.stage, 1, STAR_FLEET_STAGE_COUNT);
  const seed = intInRange(r.seed, 1, 999999);
  if (stage === null || seed === null) return null;
  if (!Array.isArray(r.actions) || r.actions.length > MAX_ACTIONS || !r.actions.every(isFleetAction)) return null;
  const actions: FleetAction[] = r.actions.map((a) => {
    if (a.type === 'formation') return { type: 'formation', formation: a.formation };
    if (a.type === 'deploy') return { type: 'deploy', sector: a.sector };
    return { type: 'stabilize' };
  });
  return { stage, seed: normalizeSeed(seed), actions };
}

/** Validates arbitrary parsed JSON and returns a safe StarFleetSave. */
export function parseStarFleetSave(raw: unknown): StarFleetSave {
  const save = emptyStarFleetSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;

  const stars = [...save.stars];
  const bestScore = [...save.bestScore];
  const bestRank = [...save.bestRank];

  for (let i = 0; i < STAR_FLEET_STAGE_COUNT; i += 1) {
    stars[i] = Array.isArray(r.stars) ? (intInRange(r.stars[i], 0, 3) ?? 0) : 0;
    bestScore[i] = Array.isArray(r.bestScore) ? (intInRange(r.bestScore[i], 0, MAX_SCORE) ?? 0) : 0;
    bestRank[i] = Array.isArray(r.bestRank) ? parseRank(r.bestRank[i]) : null;
  }

  return {
    v: 1,
    stars,
    bestScore,
    bestRank,
    beltsFormed: intInRange(r.beltsFormed, 0, 100000) ?? 0,
    muted: r.muted === true,
    run: parseSavedRun(r.run),
  };
}

export function unlockedStarFleetStage(save: StarFleetSave): number {
  let n = 1;
  while (n < STAR_FLEET_STAGE_COUNT && (save.stars[n - 1] ?? 0) > 0) n += 1;
  return n;
}

export function totalStarFleetStars(save: StarFleetSave): number {
  return save.stars.reduce((acc, s) => acc + s, 0);
}

export function clearedStarFleetStages(save: StarFleetSave): number {
  return save.stars.filter((s) => s > 0).length;
}

export function recordStarFleetClear(
  save: StarFleetSave,
  stage: number,
  stars: 1 | 2 | 3,
  score: number,
  rank: FleetRank,
): StarFleetSave {
  const i = stage - 1;
  if (i < 0 || i >= STAR_FLEET_STAGE_COUNT) return save;
  const nextStars = [...save.stars];
  const nextBest = [...save.bestScore];
  const nextRank = [...save.bestRank];
  nextStars[i] = Math.max(nextStars[i] ?? 0, stars);
  nextBest[i] = Math.max(nextBest[i] ?? 0, Math.min(MAX_SCORE, Math.max(0, Math.round(score))));
  const oldRank = nextRank[i] ?? null;
  nextRank[i] = rankValue(rank) >= rankValue(oldRank) ? rank : oldRank;
  return {
    ...save,
    stars: nextStars,
    bestScore: nextBest,
    bestRank: nextRank,
    beltsFormed: save.beltsFormed + 1,
    run: null,
  };
}

export function withStarFleetRun(save: StarFleetSave, run: StarFleetSavedRun | null): StarFleetSave {
  return { ...save, run };
}

export function withStarFleetMuted(save: StarFleetSave, muted: boolean): StarFleetSave {
  return { ...save, muted };
}

export function parseChallengeParams(search: string): { stage: number | null; seed: number | null } {
  const params = new URLSearchParams(search);
  const rawStage = params.get('stage');
  const rawSeed = params.get('seed');
  const stageNum = rawStage !== null && /^\d+$/.test(rawStage) ? Number(rawStage) : null;
  const seedNum = rawSeed !== null && /^\d+$/.test(rawSeed) ? Number(rawSeed) : null;
  const stage = stageNum !== null && stageNum >= 1 && stageNum <= STAR_FLEET_STAGE_COUNT ? stageNum : null;
  const seed = seedNum !== null && seedNum >= 1 && seedNum <= 999999 ? normalizeSeed(seedNum) : null;
  return { stage, seed };
}

export function buildChallengeUrl(origin: string, pathname: string, stage: number, seed: number): string {
  const url = new URL(pathname, origin || 'https://game.oiyo.net');
  url.searchParams.set('stage', String(stage));
  url.searchParams.set('seed', String(normalizeSeed(seed)));
  return url.toString();
}

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadStarFleetSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): StarFleetSave {
  try {
    const raw = storage?.getItem(STAR_FLEET_SAVE_KEY);
    return raw ? parseStarFleetSave(JSON.parse(raw)) : emptyStarFleetSave();
  } catch {
    return emptyStarFleetSave();
  }
}

export function storeStarFleetSave(save: StarFleetSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(STAR_FLEET_SAVE_KEY, JSON.stringify(save));
  } catch {
    /* ignore quota / private-mode storage errors */
  }
}
