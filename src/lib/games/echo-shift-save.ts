// Echo Shift save (2026-12-14): stars and fewest turns per floor, the run in progress, daily results and the mute
// choice, under one key. Everything read back is validated; a run is stored as its moves and replayed through the
// rules on load, so a save that no longer fits the floor is dropped instead of trusted.
import { ECHO_DAY_PATTERN, ECHO_STAGE_COUNT, isEchoMove } from './echo-shift';

export const ECHO_SAVE_KEY = 'oiyo:echo-shift:v1';

export type EchoSavedRun = { mode: 'stage'; stage: number; moves: string } | { mode: 'daily'; day: string; moves: string };

export interface EchoSave {
  v: 1;
  /** Stars per floor (index 0 = floor 1), 0 = not cleared. */
  stars: number[];
  /** Fewest turns per floor, 0 = not cleared. */
  best: number[];
  muted: boolean;
  run: EchoSavedRun | null;
  /** The best daily result per date, newest 30 kept. */
  daily: Record<string, { stars: number; turns: number }>;
}

export function emptyEchoSave(): EchoSave {
  return { v: 1, stars: Array(ECHO_STAGE_COUNT).fill(0), best: Array(ECHO_STAGE_COUNT).fill(0), muted: false, run: null, daily: {} };
}

const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);
const validMoves = (m: unknown): m is string => typeof m === 'string' && m.length <= 400 && [...m].every(isEchoMove);

function parseRun(raw: unknown): EchoSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!validMoves(r.moves)) return null;
  if (r.mode === 'stage') {
    const stage = int(r.stage, 1, ECHO_STAGE_COUNT);
    return stage === null ? null : { mode: 'stage', stage, moves: r.moves };
  }
  if (r.mode === 'daily' && typeof r.day === 'string' && ECHO_DAY_PATTERN.test(r.day)) return { mode: 'daily', day: r.day, moves: r.moves };
  return null;
}

/** Reads anything and returns a valid save, keeping every part that checks out. */
export function parseEchoSave(raw: unknown): EchoSave {
  const save = emptyEchoSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;
  for (let i = 0; i < ECHO_STAGE_COUNT; i += 1) {
    save.stars[i] = Array.isArray(r.stars) ? int(r.stars[i], 0, 3) ?? 0 : 0;
    save.best[i] = Array.isArray(r.best) ? int(r.best[i], 0, 400) ?? 0 : 0;
  }
  save.muted = r.muted === true;
  save.run = parseRun(r.run);
  if (r.daily && typeof r.daily === 'object') {
    for (const [day, value] of Object.entries(r.daily as Record<string, unknown>)) {
      if (!ECHO_DAY_PATTERN.test(day) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const stars = int(v.stars, 1, 3);
      const turns = int(v.turns, 1, 400);
      if (stars !== null && turns !== null) save.daily[day] = { stars, turns };
    }
  }
  return save;
}

/** The highest floor the player may open: one past the last cleared floor in a row from floor 1. */
export function echoUnlockedStage(save: EchoSave): number {
  let n = 1;
  while (n < ECHO_STAGE_COUNT && save.stars[n - 1]! > 0) n += 1;
  return n;
}

/** Records an escape, keeping the better stars and the fewer turns. */
export function recordEchoStage(save: EchoSave, stage: number, stars: number, turns: number): EchoSave {
  const i = stage - 1;
  if (i < 0 || i >= ECHO_STAGE_COUNT) return save;
  const next = { ...save, stars: [...save.stars], best: [...save.best] };
  next.stars[i] = Math.max(next.stars[i]!, stars);
  next.best[i] = next.best[i]! > 0 ? Math.min(next.best[i]!, turns) : turns;
  return next;
}

export function recordEchoDaily(save: EchoSave, day: string, stars: number, turns: number): EchoSave {
  const old = save.daily[day];
  const entry = { stars: Math.max(old?.stars ?? 0, stars), turns: old ? Math.min(old.turns, turns) : turns };
  const days = Object.keys({ ...save.daily, [day]: entry }).sort().slice(-30);
  const daily: EchoSave['daily'] = {};
  for (const d of days) daily[d] = d === day ? entry : save.daily[d]!;
  return { ...save, daily };
}

export function totalEchoStars(save: EchoSave): number {
  return save.stars.reduce((s, v) => s + v, 0);
}

export function loadEchoSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): EchoSave {
  try {
    const text = storage?.getItem(ECHO_SAVE_KEY);
    return text ? parseEchoSave(JSON.parse(text)) : emptyEchoSave();
  } catch {
    return emptyEchoSave();
  }
}

export function storeEchoSave(save: EchoSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(ECHO_SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage */ }
}

function safeStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}
