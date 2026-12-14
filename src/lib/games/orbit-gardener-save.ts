// Orbit Gardener save (2026-12-14): stars and best score per stage, the garden being planted, today's daily, and
// the mute choice, under one key. A garden that is turning also stores the whole day it reached (resumed on load). Everything read back is validated; the garden in progress is stored as flowers
// per planet and checked against the stage on load, so a save that no longer fits is dropped instead of trusted.
import { GARDEN_DAY_PATTERN, GARDEN_STAGE_COUNT, GARDEN_WORLD_COUNT } from './orbit-gardener';

export const GARDEN_SAVE_KEY = 'oiyo:orbit-gardener:v1';

/** `orbitDay` is set while the garden is turning: the whole day it had reached, so a refresh resumes the orbit. */
export type GardenSavedRun =
  | { mode: 'stage'; stage: number; plan: number[]; orbitDay?: number }
  | { mode: 'daily'; day: string; plan: number[]; orbitDay?: number };

export interface GardenSave {
  v: 1;
  /** Stars per stage (index 0 = stage 1), 0 = not cleared. */
  stars: number[];
  /** Best score per stage. */
  best: number[];
  muted: boolean;
  /** The garden being planted (flowers per planet), checked against its stage when it is loaded. */
  run: GardenSavedRun | null;
  /** The best daily result per date, newest 30 kept. */
  daily: Record<string, { stars: number; score: number }>;
}

export function emptyGardenSave(): GardenSave {
  return { v: 1, stars: Array(GARDEN_STAGE_COUNT).fill(0), best: Array(GARDEN_STAGE_COUNT).fill(0), muted: false, run: null, daily: {} };
}

const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

function parseRun(raw: unknown): GardenSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.plan) || r.plan.length !== GARDEN_WORLD_COUNT || !r.plan.every((v) => int(v, 0, 20) !== null)) return null;
  const plan = (r.plan as number[]).map(Number);
  const orbitDay = int(r.orbitDay, 0, 999);
  const extra = orbitDay === null ? {} : { orbitDay };
  if (r.mode === 'stage') {
    const stage = int(r.stage, 1, GARDEN_STAGE_COUNT);
    return stage === null ? null : { mode: 'stage', stage, plan, ...extra };
  }
  if (r.mode === 'daily' && typeof r.day === 'string' && GARDEN_DAY_PATTERN.test(r.day)) return { mode: 'daily', day: r.day, plan, ...extra };
  return null;
}

/** Reads anything and returns a valid save, keeping every part that checks out. */
export function parseGardenSave(raw: unknown): GardenSave {
  const save = emptyGardenSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;
  for (let i = 0; i < GARDEN_STAGE_COUNT; i += 1) {
    save.stars[i] = Array.isArray(r.stars) ? int(r.stars[i], 0, 3) ?? 0 : 0;
    save.best[i] = Array.isArray(r.best) ? int(r.best[i], 0, 999) ?? 0 : 0;
  }
  save.muted = r.muted === true;
  save.run = parseRun(r.run);
  if (r.daily && typeof r.daily === 'object') {
    for (const [day, value] of Object.entries(r.daily as Record<string, unknown>)) {
      if (!GARDEN_DAY_PATTERN.test(day) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const stars = int(v.stars, 1, 3);
      const score = int(v.score, 0, 999);
      if (stars !== null && score !== null) save.daily[day] = { stars, score };
    }
  }
  return save;
}

/** The highest stage the player may open: one past the last cleared stage in a row from stage 1. */
export function gardenUnlockedStage(save: GardenSave): number {
  let n = 1;
  while (n < GARDEN_STAGE_COUNT && save.stars[n - 1]! > 0) n += 1;
  return n;
}

/** Records a harvested stage, keeping the better stars and score. */
export function recordGardenStage(save: GardenSave, stage: number, stars: number, score: number): GardenSave {
  const i = stage - 1;
  if (i < 0 || i >= GARDEN_STAGE_COUNT) return save;
  const next = { ...save, stars: [...save.stars], best: [...save.best] };
  next.stars[i] = Math.max(next.stars[i]!, stars);
  next.best[i] = Math.max(next.best[i]!, score);
  return next;
}

export function recordGardenDaily(save: GardenSave, day: string, stars: number, score: number): GardenSave {
  const old = save.daily[day];
  const entry = { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) };
  const days = Object.keys({ ...save.daily, [day]: entry }).sort().slice(-30);
  const daily: GardenSave['daily'] = {};
  for (const d of days) daily[d] = d === day ? entry : save.daily[d]!;
  return { ...save, daily };
}

export function totalGardenStars(save: GardenSave): number {
  return save.stars.reduce((s, v) => s + v, 0);
}

export function loadGardenSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): GardenSave {
  try {
    const text = storage?.getItem(GARDEN_SAVE_KEY);
    return text ? parseGardenSave(JSON.parse(text)) : emptyGardenSave();
  } catch {
    return emptyGardenSave();
  }
}

export function storeGardenSave(save: GardenSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(GARDEN_SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage */ }
}

function safeStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}
