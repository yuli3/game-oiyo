// Rumor Network save (2026-12-08): stars and best score per stage, the run in progress, today's daily, and the
// mute choice, under one key. Everything read back is validated; a run is stored as its actions and replayed
// through the rules on load, so a save that no longer fits the network is dropped instead of trusted.
import { RUMOR_DAY_PATTERN, RUMOR_STAGE_COUNT, isRumorAction, type RumorAction } from './rumor-network';

export const RUMOR_SAVE_KEY = 'oiyo:rumor-network:v1';

export type RumorSavedRun =
  | { mode: 'stage'; stage: number; actions: RumorAction[] }
  | { mode: 'daily'; day: string; actions: RumorAction[] };

export interface RumorSave {
  v: 1;
  /** Stars per stage (index 0 = stage 1), 0 = not cleared. */
  stars: number[];
  /** Best score per stage. */
  best: number[];
  muted: boolean;
  run: RumorSavedRun | null;
  /** The best daily result per date, newest 30 kept. */
  daily: Record<string, { stars: number; score: number }>;
}

export function emptyRumorSave(): RumorSave {
  return { v: 1, stars: Array(RUMOR_STAGE_COUNT).fill(0), best: Array(RUMOR_STAGE_COUNT).fill(0), muted: false, run: null, daily: {} };
}

const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

function parseRun(raw: unknown): RumorSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.actions) || r.actions.length > 64 || !r.actions.every(isRumorAction)) return null;
  const actions = r.actions.map((a: RumorAction) => (a.t === 's' ? { t: 's' as const, n: a.n } : { t: 'c' as const, f: a.f }));
  if (r.mode === 'stage') {
    const stage = int(r.stage, 1, RUMOR_STAGE_COUNT);
    return stage === null ? null : { mode: 'stage', stage, actions };
  }
  if (r.mode === 'daily' && typeof r.day === 'string' && RUMOR_DAY_PATTERN.test(r.day)) return { mode: 'daily', day: r.day, actions };
  return null;
}

/** Reads anything and returns a valid save, keeping every part that checks out. */
export function parseRumorSave(raw: unknown): RumorSave {
  const save = emptyRumorSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;
  for (let i = 0; i < RUMOR_STAGE_COUNT; i += 1) {
    save.stars[i] = Array.isArray(r.stars) ? int(r.stars[i], 0, 3) ?? 0 : 0;
    save.best[i] = Array.isArray(r.best) ? int(r.best[i], 0, 1000) ?? 0 : 0;
  }
  save.muted = r.muted === true;
  save.run = parseRun(r.run);
  if (r.daily && typeof r.daily === 'object') {
    for (const [day, value] of Object.entries(r.daily as Record<string, unknown>)) {
      if (!RUMOR_DAY_PATTERN.test(day) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const stars = int(v.stars, 1, 3);
      const score = int(v.score, 0, 1000);
      if (stars !== null && score !== null) save.daily[day] = { stars, score };
    }
  }
  return save;
}

/** The highest stage the player may open: one past the last cleared stage in a row from stage 1. */
export function rumorUnlockedStage(save: RumorSave): number {
  let n = 1;
  while (n < RUMOR_STAGE_COUNT && save.stars[n - 1]! > 0) n += 1;
  return n;
}

/** Records a cleared stage, keeping the better stars and score. */
export function recordRumorStage(save: RumorSave, stage: number, stars: number, score: number): RumorSave {
  const i = stage - 1;
  if (i < 0 || i >= RUMOR_STAGE_COUNT) return save;
  const next = { ...save, stars: [...save.stars], best: [...save.best] };
  next.stars[i] = Math.max(next.stars[i]!, stars);
  next.best[i] = Math.max(next.best[i]!, score);
  return next;
}

export function recordRumorDaily(save: RumorSave, day: string, stars: number, score: number): RumorSave {
  const old = save.daily[day];
  const entry = { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) };
  const days = Object.keys({ ...save.daily, [day]: entry }).sort().slice(-30);
  const daily: RumorSave['daily'] = {};
  for (const d of days) daily[d] = d === day ? entry : save.daily[d]!;
  return { ...save, daily };
}

export function totalRumorStars(save: RumorSave): number {
  return save.stars.reduce((s, v) => s + v, 0);
}

export function loadRumorSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): RumorSave {
  try {
    const text = storage?.getItem(RUMOR_SAVE_KEY);
    return text ? parseRumorSave(JSON.parse(text)) : emptyRumorSave();
  } catch {
    return emptyRumorSave();
  }
}

export function storeRumorSave(save: RumorSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(RUMOR_SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage */ }
}

function safeStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}
