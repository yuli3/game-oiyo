/** Progress in True Orbit: stars and best numbers per mission, and the plan being worked on. */
import { MISSIONS } from './missions';
import type { Burn } from './sim';

export const SAVE_KEY = 'oiyo:true-orbit:save:v1';

export interface Draft {
  mission: string;
  burns: Burn[];
  helped: boolean;
}
export interface OrbitSave {
  /** Which of the three stars, as bits 1, 2, 4: a later run can add the one that is missing. */
  stars: Record<string, number>;
  /** Least m/s spent, or for a landing the gentlest touchdown, m/s. */
  best: Record<string, number>;
  draft?: Draft;
}
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const storage = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const table = (v: unknown, ok: (n: number) => boolean) => {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object')
    for (const m of MISSIONS) {
      const n = (v as Record<string, unknown>)[m.id];
      if (num(n) && ok(n)) out[m.id] = n;
    }
  return out;
};

export function parseSave(raw: string | null): OrbitSave {
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw ?? '{}') ?? {};
  } catch {
    d = {};
  }
  const out: OrbitSave = { stars: table(d.stars, (n) => n >= 1 && n <= 7 && n === Math.floor(n)), best: table(d.best, (n) => n >= 0) };
  const q = d.draft as Partial<Draft> | undefined;
  const m = MISSIONS.find((k) => k.id === q?.mission);
  if (q && m && Array.isArray(q.burns)) {
    const n = m.kind === 'flight' ? m.burns.length : 0;
    if (q.burns.length === n && q.burns.every((b) => Array.isArray(b) && b.length === 4 && b.every(num)))
      out.draft = { mission: m.id, burns: q.burns, helped: q.helped === true };
  }
  return out;
}
export const loadSave = (s: Store | null = storage()): OrbitSave => {
  try {
    return parseSave(s?.getItem(SAVE_KEY) ?? null);
  } catch {
    return parseSave(null);
  }
};
export function writeSave(save: OrbitSave, s: Store | null = storage()) {
  try {
    s?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private mode or full: play on without saving.
  }
}
export function withResult(save: OrbitSave, id: string, stars: readonly boolean[], value: number): OrbitSave {
  const bits = stars.reduce((s, on, i) => s | (on ? 1 << i : 0), 0);
  const old = save.best[id];
  return {
    stars: { ...save.stars, [id]: (save.stars[id] ?? 0) | bits },
    best: { ...save.best, [id]: old === undefined ? value : Math.min(old, value) },
  };
}
export const starsOf = (save: OrbitSave, id: string) => [1, 2, 4].map((b) => ((save.stars[id] ?? 0) & b) !== 0);
export const totalStars = (save: OrbitSave) => MISSIONS.reduce((s, m) => s + starsOf(save, m.id).filter(Boolean).length, 0);

/** A mission opens after the one before it; the first of each chapter and the Eagle's landing are always open. */
export function isOpen(save: OrbitSave, index: number): boolean {
  const m = MISSIONS[index];
  if (!m) return false;
  const before = MISSIONS[index - 1];
  return !before || m.id === 'eagle' || before.chapter !== m.chapter || !!save.stars[before.id];
}
export function nextMission(save: OrbitSave): number {
  const i = MISSIONS.findIndex((m, k) => isOpen(save, k) && !save.stars[m.id]);
  return i < 0 ? MISSIONS.length - 1 : i;
}
