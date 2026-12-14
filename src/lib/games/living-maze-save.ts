// Living Maze save (2026-12-14): stars and best score per stage, the run in progress, daily results, the walls the
// player has already observed (the maze remembers you), and the mute choice, under one key. Everything read back
// is validated; a run is stored as its actions and replayed through the rules on load, so a save that no longer
// fits the maze is dropped instead of trusted.
import { LIVING_DAY_PATTERN, LIVING_STAGE_COUNT, isLivingAction, type LivingAction } from './living-maze';

export const LIVING_SAVE_KEY = 'oiyo:living-maze:v1';

export type LivingSavedRun =
  | { mode: 'stage'; stage: number; actions: LivingAction[] }
  | { mode: 'daily'; day: string; actions: LivingAction[] };

export interface LivingSave {
  v: 1;
  /** Stars per stage (index 0 = stage 1), 0 = not cleared. */
  stars: number[];
  /** Best score per stage. */
  best: number[];
  muted: boolean;
  run: LivingSavedRun | null;
  /** The best daily result per date, newest 30 kept. */
  daily: Record<string, { stars: number; score: number }>;
  /** Walls observed per maze ("s3", "d2026-12-14"), as a bit per wall. */
  seen: Record<string, number>;
}

export const LIVING_MAX_ACTIONS = 96;
const MAZE_KEY = /^(s([1-9]|1[0-2])|d\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))$/;

export function emptyLivingSave(): LivingSave {
  return { v: 1, stars: Array(LIVING_STAGE_COUNT).fill(0), best: Array(LIVING_STAGE_COUNT).fill(0), muted: false, run: null, daily: {}, seen: {} };
}

const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

function copyAction(a: LivingAction): LivingAction {
  if (a.t === 'm') return { t: 'm', d: a.d };
  if (a.t === 'o' || a.t === 'l') return { t: a.t, g: a.g };
  return { t: a.t };
}

function parseRun(raw: unknown): LivingSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.actions) || r.actions.length > LIVING_MAX_ACTIONS || !r.actions.every(isLivingAction)) return null;
  const actions = (r.actions as LivingAction[]).map(copyAction);
  if (r.mode === 'stage') {
    const stage = int(r.stage, 1, LIVING_STAGE_COUNT);
    return stage === null ? null : { mode: 'stage', stage, actions };
  }
  if (r.mode === 'daily' && typeof r.day === 'string' && LIVING_DAY_PATTERN.test(r.day)) return { mode: 'daily', day: r.day, actions };
  return null;
}

/** Reads anything and returns a valid save, keeping every part that checks out. */
export function parseLivingSave(raw: unknown): LivingSave {
  const save = emptyLivingSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;
  for (let i = 0; i < LIVING_STAGE_COUNT; i += 1) {
    save.stars[i] = Array.isArray(r.stars) ? int(r.stars[i], 0, 3) ?? 0 : 0;
    save.best[i] = Array.isArray(r.best) ? int(r.best[i], 0, 1000) ?? 0 : 0;
  }
  save.muted = r.muted === true;
  save.run = parseRun(r.run);
  if (r.daily && typeof r.daily === 'object') {
    for (const [day, value] of Object.entries(r.daily as Record<string, unknown>)) {
      if (!LIVING_DAY_PATTERN.test(day) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const stars = int(v.stars, 1, 3);
      const score = int(v.score, 0, 1000);
      if (stars !== null && score !== null) save.daily[day] = { stars, score };
    }
  }
  if (r.seen && typeof r.seen === 'object') {
    for (const [key, value] of Object.entries(r.seen as Record<string, unknown>)) {
      const bits = int(value, 1, 0xffff);
      if (MAZE_KEY.test(key) && bits !== null) save.seen[key] = bits;
    }
  }
  return save;
}

/** The highest stage the player may open: one past the last cleared stage in a row from stage 1. */
export function livingUnlockedStage(save: LivingSave): number {
  let n = 1;
  while (n < LIVING_STAGE_COUNT && save.stars[n - 1]! > 0) n += 1;
  return n;
}

/** Records a cleared stage, keeping the better stars and score. */
export function recordLivingStage(save: LivingSave, stage: number, stars: number, score: number): LivingSave {
  const i = stage - 1;
  if (i < 0 || i >= LIVING_STAGE_COUNT) return save;
  const next = { ...save, stars: [...save.stars], best: [...save.best] };
  next.stars[i] = Math.max(next.stars[i]!, stars);
  next.best[i] = Math.max(next.best[i]!, score);
  return next;
}

export function recordLivingDaily(save: LivingSave, day: string, stars: number, score: number): LivingSave {
  const old = save.daily[day];
  const entry = { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) };
  const days = Object.keys({ ...save.daily, [day]: entry }).sort().slice(-30);
  const daily: LivingSave['daily'] = {};
  for (const d of days) daily[d] = d === day ? entry : save.daily[d]!;
  return { ...save, daily };
}

/** Remembers observed walls of one maze. Daily memories older than the newest 7 are dropped. */
export function rememberLivingWalls(save: LivingSave, key: string, known: readonly boolean[]): LivingSave {
  if (!MAZE_KEY.test(key)) return save;
  let bits = save.seen[key] ?? 0;
  known.forEach((k, i) => { if (k && i < 16) bits |= 1 << i; });
  if (!bits || bits === save.seen[key]) return save;
  const seen = { ...save.seen, [key]: bits };
  const days = Object.keys(seen).filter((k) => k.startsWith('d')).sort();
  for (const d of days.slice(0, Math.max(0, days.length - 7))) delete seen[d];
  return { ...save, seen };
}

/** Whether wall g of maze `key` was observed before. */
export function livingWallSeen(save: LivingSave, key: string, g: number): boolean {
  return ((save.seen[key] ?? 0) >> g) % 2 === 1;
}

export function totalLivingStars(save: LivingSave): number {
  return save.stars.reduce((s, v) => s + v, 0);
}

export function loadLivingSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): LivingSave {
  try {
    const text = storage?.getItem(LIVING_SAVE_KEY);
    return text ? parseLivingSave(JSON.parse(text)) : emptyLivingSave();
  } catch {
    return emptyLivingSave();
  }
}

export function storeLivingSave(save: LivingSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(LIVING_SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage */ }
}

function safeStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}
