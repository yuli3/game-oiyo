// City on a Whale save (2026-12-14): stars and best score per stage, the voyage in progress, daily results and the
// mute choice, under one key. Everything read back is validated; a voyage is stored as its actions and replayed
// through the rules on load, so a save that no longer fits the stage is dropped instead of trusted.
import { WHALE_DAY_PATTERN, WHALE_STAGE_COUNT, isWhaleAction, type WhaleAction } from './whale-city';

export const WHALE_SAVE_KEY = 'oiyo:whale-city:v1';
const MAX_ACTIONS = 64;
const MAX_SCORE = 2000;

export type WhaleSavedRun =
  | { mode: 'stage'; stage: number; actions: WhaleAction[] }
  | { mode: 'daily'; day: string; actions: WhaleAction[] };

export interface WhaleSave {
  v: 1;
  /** Stars per stage (index 0 = stage 1), 0 = not reached harbour yet. */
  stars: number[];
  /** Best score per stage. */
  best: number[];
  muted: boolean;
  run: WhaleSavedRun | null;
  /** The best daily result per date, newest 30 kept. */
  daily: Record<string, { stars: number; score: number }>;
}

export function emptyWhaleSave(): WhaleSave {
  return { v: 1, stars: Array(WHALE_STAGE_COUNT).fill(0), best: Array(WHALE_STAGE_COUNT).fill(0), muted: false, run: null, daily: {} };
}

const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

function copyAction(a: WhaleAction): WhaleAction {
  if (a.t === 'm') return { t: 'm', id: a.id, to: a.to };
  if (a.t === 'b') return { t: 'b', id: a.id };
  return { t: a.t };
}

function parseRun(raw: unknown): WhaleSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.actions) || r.actions.length > MAX_ACTIONS || !r.actions.every(isWhaleAction)) return null;
  const actions = (r.actions as WhaleAction[]).map(copyAction);
  if (r.mode === 'stage') {
    const stage = int(r.stage, 1, WHALE_STAGE_COUNT);
    return stage === null ? null : { mode: 'stage', stage, actions };
  }
  if (r.mode === 'daily' && typeof r.day === 'string' && WHALE_DAY_PATTERN.test(r.day)) return { mode: 'daily', day: r.day, actions };
  return null;
}

/** Reads anything and returns a valid save, keeping every part that checks out. */
export function parseWhaleSave(raw: unknown): WhaleSave {
  const save = emptyWhaleSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;
  for (let i = 0; i < WHALE_STAGE_COUNT; i += 1) {
    save.stars[i] = Array.isArray(r.stars) ? int(r.stars[i], 0, 3) ?? 0 : 0;
    save.best[i] = Array.isArray(r.best) ? int(r.best[i], 0, MAX_SCORE) ?? 0 : 0;
  }
  save.muted = r.muted === true;
  save.run = parseRun(r.run);
  if (r.daily && typeof r.daily === 'object') {
    for (const [day, value] of Object.entries(r.daily as Record<string, unknown>)) {
      if (!WHALE_DAY_PATTERN.test(day) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const stars = int(v.stars, 1, 3);
      const score = int(v.score, 0, MAX_SCORE);
      if (stars !== null && score !== null) save.daily[day] = { stars, score };
    }
  }
  return save;
}

/** The highest stage the player may open: one past the last stage reached in a row from stage 1. */
/**
 * Which voyage the page opens on, and whether the voyage in progress comes back. A ?voyage= day or ?stage= link wins;
 * without one the saved voyage's own stage or day is used. The saved voyage comes back only when the page opens on
 * that same stage or day (a refresh keeps the link in the address bar), and only if `canResume` accepts its actions;
 * otherwise a link-less page falls back to the highest unlocked stage.
 */
export type WhaleOpenMode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };
export function whaleOpenVoyage(
  save: WhaleSave,
  link: { stage: number | null; day: string | null },
  canResume: (mode: WhaleOpenMode, actions: WhaleAction[]) => boolean,
): { mode: WhaleOpenMode; resume: WhaleAction[] | null } {
  const saved = save.run;
  let mode: WhaleOpenMode = { kind: 'stage', n: whaleUnlockedStage(save) };
  const linked = link.day !== null || link.stage !== null;
  if (link.day !== null) mode = { kind: 'daily', day: link.day };
  else if (link.stage !== null) mode = { kind: 'stage', n: link.stage };
  else if (saved) mode = saved.mode === 'stage' ? { kind: 'stage', n: saved.stage } : { kind: 'daily', day: saved.day };
  const same = saved !== null && ((saved.mode === 'stage' && mode.kind === 'stage' && saved.stage === mode.n) || (saved.mode === 'daily' && mode.kind === 'daily' && saved.day === mode.day));
  if (saved && same && canResume(mode, saved.actions)) return { mode, resume: saved.actions };
  if (!linked) mode = { kind: 'stage', n: whaleUnlockedStage(save) };
  return { mode, resume: null };
}

export function whaleUnlockedStage(save: WhaleSave): number {
  let n = 1;
  while (n < WHALE_STAGE_COUNT && save.stars[n - 1]! > 0) n += 1;
  return n;
}

/** Records a stage brought to harbour, keeping the better stars and score. */
export function recordWhaleStage(save: WhaleSave, stage: number, stars: number, score: number): WhaleSave {
  const i = stage - 1;
  if (i < 0 || i >= WHALE_STAGE_COUNT) return save;
  const next = { ...save, stars: [...save.stars], best: [...save.best] };
  next.stars[i] = Math.max(next.stars[i]!, stars);
  next.best[i] = Math.max(next.best[i]!, score);
  return next;
}

export function recordWhaleDaily(save: WhaleSave, day: string, stars: number, score: number): WhaleSave {
  const old = save.daily[day];
  const entry = { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) };
  const days = Object.keys({ ...save.daily, [day]: entry }).sort().slice(-30);
  const daily: WhaleSave['daily'] = {};
  for (const d of days) daily[d] = d === day ? entry : save.daily[d]!;
  return { ...save, daily };
}

export function totalWhaleStars(save: WhaleSave): number {
  return save.stars.reduce((s, v) => s + v, 0);
}

export function loadWhaleSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): WhaleSave {
  try {
    const text = storage?.getItem(WHALE_SAVE_KEY);
    return text ? parseWhaleSave(JSON.parse(text)) : emptyWhaleSave();
  } catch {
    return emptyWhaleSave();
  }
}

export function storeWhaleSave(save: WhaleSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(WHALE_SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage */ }
}

function safeStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}
