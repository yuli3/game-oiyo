// Deep Probe progress: stars and best time per dive. A dive opens when the one before it is cleared; the first dive of
// each layer also opens once the layer above has 10 stars, so one hard dive never walls you in.
export const DIVES = 30;
export const PER_ZONE = 6;
export const SAVE_KEY = 'oiyo:deep-probe:save:v1';
export const MUTE_KEY = 'oiyo:deep-probe:muted';
export const DAILY_KEY = 'oiyo:deep-probe:daily:v1';

export interface DeepSave { stars: number[]; best: number[] }
export interface DailyBest { date: string; seconds: number; stars: number }

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const storage = (): StorageLike | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const emptySave = (): DeepSave => ({ stars: Array(DIVES).fill(0), best: Array(DIVES).fill(0) });

export function parseSave(raw: string | null): DeepSave {
  const out = emptySave();
  if (!raw) return out;
  try {
    const d = JSON.parse(raw) as Partial<Record<keyof DeepSave, unknown>> | null;
    if (!d || typeof d !== 'object') return out;
    const stars = Array.isArray(d.stars) ? d.stars : [], best = Array.isArray(d.best) ? d.best : [];
    for (let i = 0; i < DIVES; i += 1) {
      const s = stars[i] as unknown, b = best[i] as unknown;
      if (finite(s) && s >= 1 && s <= 3) out.stars[i] = Math.round(s);
      if (finite(b) && b > 0 && out.stars[i] > 0) out.best[i] = b;
    }
  } catch { /* a broken save starts fresh; the raw value is left alone */ }
  return out;
}

export function loadSave(store: StorageLike | null = storage()): DeepSave {
  try { return parseSave(store?.getItem(SAVE_KEY) ?? null); } catch { return emptySave(); }
}
export function writeSave(save: DeepSave, store: StorageLike | null = storage()) {
  try { store?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage: play on */ }
}

export function withClear(save: DeepSave, index: number, stars: number, seconds: number): DeepSave {
  const next = { stars: [...save.stars], best: [...save.best] };
  next.stars[index] = Math.max(next.stars[index], Math.max(1, Math.min(3, Math.round(stars))));
  next.best[index] = next.best[index] > 0 ? Math.min(next.best[index], seconds) : seconds;
  return next;
}

export const totalStars = (save: DeepSave) => save.stars.reduce((s, v) => s + v, 0);
export const zoneOf = (index: number) => Math.floor(index / PER_ZONE);
export const zoneStars = (save: DeepSave, zone: number) => save.stars.slice(zone * PER_ZONE, zone * PER_ZONE + PER_ZONE).reduce((s, v) => s + v, 0);

export function isUnlocked(save: DeepSave, index: number): boolean {
  if (index < 0 || index >= DIVES) return false;
  if (index === 0 || save.stars[index - 1] > 0) return true;
  return index % PER_ZONE === 0 && zoneStars(save, zoneOf(index) - 1) >= 10;
}

/** The first open dive not yet cleared, else the last open one. */
export function nextDive(save: DeepSave): number {
  for (let i = 0; i < DIVES; i += 1) if (!save.stars[i] && isUnlocked(save, i)) return i;
  for (let i = DIVES - 1; i >= 0; i -= 1) if (isUnlocked(save, i)) return i;
  return 0;
}

/** Today's dive: a twilight or midnight dive (7–18) and a sea fixed by the date, the same for everyone. */
export function dailyDive(day: number, key: string): { index: number; seed: number } {
  let h = 2166136261;
  for (const ch of `deep-probe:${key}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return { index: 6 + (((day % 12) + 12) % 12), seed: h >>> 0 };
}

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

/** A fresh sea for every dive. */
export const freshSeed = () => (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
