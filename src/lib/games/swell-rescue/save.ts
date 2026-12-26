// Swell Rescue progress: stars and best time per stage. All six calls of a sea are open at once, and the next sea opens
// after two of them, so one hard call never walls you in.
import { stages } from './stages';

export const SAVE_KEY = 'oiyo:swell-rescue:save:v1';
export const MUTE_KEY = 'oiyo:swell-rescue:muted';

/** The call under way when the page closed, so it can be taken up again. */
export const LAST_KEY = 'oiyo:swell-rescue:last:v1';

export interface SwellSave { stars: Record<string, number>; best: Record<string, number> }

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const storage = (): StorageLike | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseSave(raw: string | null): SwellSave {
  const out: SwellSave = { stars: {}, best: {} };
  if (!raw) return out;
  try {
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (!d || typeof d !== 'object') return out;
    const ids = new Set(stages().map((s) => s.id));
    for (const [id, v] of Object.entries((d.stars as Record<string, unknown>) ?? {})) if (ids.has(id) && finite(v) && v >= 1 && v <= 3) out.stars[id] = Math.round(v);
    for (const [id, v] of Object.entries((d.best as Record<string, unknown>) ?? {})) if (ids.has(id) && finite(v) && v > 0) out.best[id] = v;
  } catch { /* a broken save starts fresh; the raw value is left alone */ }
  return out;
}

export function loadSave(store: StorageLike | null = storage()): SwellSave {
  try { return parseSave(store?.getItem(SAVE_KEY) ?? null); } catch { return { stars: {}, best: {} }; }
}

export function writeSave(save: SwellSave, store: StorageLike | null = storage()) {
  try { store?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage: play on */ }
}

export function withClear(save: SwellSave, id: string, stars: number, seconds?: number): SwellSave {
  const best = Math.min(save.best[id] ?? Infinity, seconds ?? Infinity);
  return {
    stars: { ...save.stars, [id]: Math.max(save.stars[id] ?? 0, stars) },
    best: Number.isFinite(best) ? { ...save.best, [id]: best } : save.best,
  };
}

export const totalStars = (save: SwellSave) => Object.values(save.stars).reduce((s, v) => s + v, 0);
export const chapterDone = (save: SwellSave, chapter: number) => stages().filter((s) => s.chapter === chapter && save.stars[s.id]).length;
/** Calls to do in a sea before the next one opens. */
export const TO_OPEN = 2;

export function isUnlocked(save: SwellSave, index: number): boolean {
  const stage = stages()[index];
  if (!stage) return false;
  return stage.chapter === 0 || chapterDone(save, stage.chapter - 1) >= TO_OPEN || chapterDone(save, stage.chapter) > 0;
}

export function readLast(save: SwellSave, store: StorageLike | null = storage()): number | null {
  try {
    const at = stages().findIndex((s) => s.id === store?.getItem(LAST_KEY));
    return at >= 0 && isUnlocked(save, at) ? at : null;
  } catch { return null; }
}
export function writeLast(id: string, store: StorageLike | null = storage()) {
  try { store?.setItem(LAST_KEY, id); } catch { /* as above */ }
}

/** A run in progress, kept every few seconds. */
export const RUN_KEY = 'oiyo:swell-rescue:run:v1';
export interface KeptRun { id: string; run: number[]; /** The number its layout was drawn from and the autopilot's time, when it is not the first layout. */ from?: readonly [number, number] }
export function readRun(save: SwellSave, store: StorageLike | null = storage()): KeptRun | null {
  try {
    const d = JSON.parse(store?.getItem(RUN_KEY) ?? 'null') as Partial<KeptRun> | null;
    if (!d || !Array.isArray(d.run) || !d.run.every(finite)) return null;
    const at = stages().findIndex((s) => s.id === d.id);
    return at >= 0 && isUnlocked(save, at) ? { id: stages()[at].id, run: d.run, ...(Array.isArray(d.from) && d.from.length === 2 && d.from.every(finite) ? { from: d.from } : {}) } : null;
  } catch { return null; }
}
export function writeRun(kept: KeptRun | null, store: StorageLike | null = storage()) {
  try { store?.setItem(RUN_KEY, JSON.stringify(kept)); } catch { /* as above */ }
}

/** Today's call: the best run of that date. */
export const DAILY_KEY = 'oiyo:swell-rescue:daily:v1';
export interface DailyBest { date: string; seconds: number; stars: number }
export function readDaily(date: string, store: StorageLike | null = storage()): DailyBest | null {
  try {
    const d = JSON.parse(store?.getItem(DAILY_KEY) ?? 'null') as Partial<DailyBest> | null;
    return d && d.date === date && finite(d.seconds) && finite(d.stars) ? { date, seconds: d.seconds, stars: Math.max(1, Math.min(3, Math.round(d.stars))) } : null;
  } catch { return null; }
}
export function writeDaily(run: DailyBest, store: StorageLike | null = storage()): DailyBest {
  const old = readDaily(run.date, store);
  const best = old ? { date: run.date, seconds: Math.min(old.seconds, run.seconds), stars: Math.max(old.stars, run.stars) } : run;
  try { store?.setItem(DAILY_KEY, JSON.stringify(best)); } catch { /* as above */ }
  return best;
}

/** The first open stage not yet cleared, else the last open one. */
export function nextStage(save: SwellSave): number {
  const all = stages();
  const fresh = all.findIndex((s, i) => !save.stars[s.id] && isUnlocked(save, i));
  return fresh >= 0 ? fresh : all.length - 1;
}
