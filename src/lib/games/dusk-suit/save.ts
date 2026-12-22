// 노을 슈트 / Dusk Suit progress: stars and best time per stage. A stage opens when the one before it is cleared;
// each district's first stage also opens once the previous district has 10 stars, so one hard stage never walls you in.
import { STAGE_DEFS } from './stages';

export const SAVE_KEY = 'oiyo:dusk-suit:save:v1';

export interface SuitSave {
  stars: Record<string, number>;
  best: Record<string, number>;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const storage = (): StorageLike | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseSave(raw: string | null): SuitSave {
  const out: SuitSave = { stars: {}, best: {} };
  if (!raw) return out;
  try {
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (!d || typeof d !== 'object') return out;
    const ids = new Set(STAGE_DEFS.map((s) => s.id));
    for (const [id, v] of Object.entries((d.stars as Record<string, unknown>) ?? {})) if (ids.has(id) && finite(v) && v >= 1 && v <= 3) out.stars[id] = Math.round(v);
    for (const [id, v] of Object.entries((d.best as Record<string, unknown>) ?? {})) if (ids.has(id) && finite(v) && v > 0) out.best[id] = v;
  } catch { /* a broken save starts fresh; the raw value is left alone */ }
  return out;
}

export function loadSave(store: StorageLike | null = storage()): SuitSave {
  try { return parseSave(store?.getItem(SAVE_KEY) ?? null); } catch { return { stars: {}, best: {} }; }
}

export function writeSave(save: SuitSave, store: StorageLike | null = storage()) {
  try { store?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage: play on */ }
}

export function withClear(save: SuitSave, id: string, stars: number, seconds: number): SuitSave {
  const best = save.best[id];
  return {
    stars: { ...save.stars, [id]: Math.max(save.stars[id] ?? 0, stars) },
    best: { ...save.best, [id]: best === undefined ? seconds : Math.min(best, seconds) },
  };
}

export const totalStars = (save: SuitSave) => Object.values(save.stars).reduce((s, v) => s + v, 0);

export function chapterStars(save: SuitSave, chapter: number) {
  return STAGE_DEFS.filter((s) => s.chapter === chapter).reduce((sum, s) => sum + (save.stars[s.id] ?? 0), 0);
}

export function isUnlocked(save: SuitSave, index: number): boolean {
  if (index <= 0) return true;
  const def = STAGE_DEFS[index];
  if (!def) return false;
  if (save.stars[STAGE_DEFS[index - 1].id]) return true;
  const first = STAGE_DEFS.findIndex((s) => s.chapter === def.chapter);
  return first === index && def.chapter > 0 && chapterStars(save, def.chapter - 1) >= 10;
}

/** The first stage not yet cleared that is open, else the last open one. */
export function nextStage(save: SuitSave): number {
  for (let i = 0; i < STAGE_DEFS.length; i += 1) if (isUnlocked(save, i) && !save.stars[STAGE_DEFS[i].id]) return i;
  for (let i = STAGE_DEFS.length - 1; i >= 0; i -= 1) if (isUnlocked(save, i)) return i;
  return 0;
}
