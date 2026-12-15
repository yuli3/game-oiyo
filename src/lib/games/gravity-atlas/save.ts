// Gravity Atlas progress: stars and best fuel per mission, plus the flight in progress.
// A flight is saved as its burn list. The physics is deterministic, so replaying the burns restores it exactly.
import { MISSIONS, type ReferenceBurn } from './missions';

export const SAVE_KEY = 'oiyo:gravity-atlas:save:v1';

export interface SavedFlight {
  mission: string;
  step: number;
  burns: ReferenceBurn[];
}

export interface AtlasSave {
  stars: Record<string, number>;
  /** Least delta-v spent on a cleared flight. */
  best: Record<string, number>;
  flight?: SavedFlight;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const storage = (): StorageLike | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseSave(raw: string | null): AtlasSave {
  const empty: AtlasSave = { stars: {}, best: {} };
  if (!raw) return empty;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return empty;
    const d = data as Record<string, unknown>;
    const ids = new Set(MISSIONS.map((m) => m.id));
    const out: AtlasSave = { stars: {}, best: {} };
    for (const [id, v] of Object.entries((d.stars as Record<string, unknown>) ?? {})) if (ids.has(id) && isFiniteNumber(v) && v >= 1 && v <= 3) out.stars[id] = Math.round(v);
    for (const [id, v] of Object.entries((d.best as Record<string, unknown>) ?? {})) if (ids.has(id) && isFiniteNumber(v) && v >= 0) out.best[id] = v;
    const f = d.flight as Record<string, unknown> | undefined;
    if (f && typeof f.mission === 'string' && ids.has(f.mission) && isFiniteNumber(f.step) && f.step >= 0 && Array.isArray(f.burns)) {
      const burns = (f.burns as unknown[]).filter((b): b is ReferenceBurn => {
        const x = b as Record<string, unknown> | null;
        return Boolean(x) && isFiniteNumber(x!.step) && isFiniteNumber(x!.dvx) && isFiniteNumber(x!.dvy);
      });
      if (burns.length === f.burns.length && burns.length <= 64) out.flight = { mission: f.mission, step: Math.round(f.step), burns };
    }
    return out;
  } catch {
    return empty;
  }
}

export function loadSave(store: StorageLike | null = storage()): AtlasSave {
  try { return parseSave(store?.getItem(SAVE_KEY) ?? null); } catch { return { stars: {}, best: {} }; }
}

export function writeSave(save: AtlasSave, store: StorageLike | null = storage()): void {
  try { store?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full: play on without saving */ }
}

export function withClear(save: AtlasSave, mission: string, stars: number, used: number): AtlasSave {
  const best = save.best[mission];
  return {
    stars: { ...save.stars, [mission]: Math.max(save.stars[mission] ?? 0, stars) },
    best: { ...save.best, [mission]: best === undefined ? used : Math.min(best, used) },
  };
}

export function withFlight(save: AtlasSave, flight: SavedFlight | undefined): AtlasSave {
  const next: AtlasSave = { stars: save.stars, best: save.best };
  if (flight) next.flight = flight;
  return next;
}

export const totalStars = (save: AtlasSave) => Object.values(save.stars).reduce((sum, s) => sum + s, 0);

/** A mission opens when the one before it is cleared. A chapter also opens once four missions of the last are cleared. */
export function isUnlocked(save: AtlasSave, index: number): boolean {
  if (index <= 0) return true;
  const mission = MISSIONS[index];
  if (!mission) return false;
  if (save.stars[MISSIONS[index - 1].id]) return true;
  const firstOfChapter = MISSIONS[index - 1].chapter !== mission.chapter;
  if (!firstOfChapter) return false;
  return MISSIONS.filter((m) => m.chapter === mission.chapter - 1 && save.stars[m.id]).length >= 4;
}

/** The first mission that is open and not yet cleared; the last mission when all are done. */
export function nextMission(save: AtlasSave): number {
  const at = MISSIONS.findIndex((m, i) => isUnlocked(save, i) && !save.stars[m.id]);
  return at < 0 ? MISSIONS.length - 1 : at;
}
