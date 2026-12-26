// The endless watch of Swell Rescue: one lifeboat, call after call, each drawn afresh and harder than the last. The hull
// carries over, a call done lets you fit one thing to the boat, and three lost calls end it.
import type { Gear } from './sim';
import { KINDS, type Kind, type Stage } from './stages';

export const FITS = ['repair', 'engine', 'armour', 'net', 'blanket', 'pump', 'rope', 'spare'] as const;
export type Fit = (typeof FITS)[number];
/** How many of each the boat can carry. */
const MOST: Record<Fit, number> = { repair: Infinity, engine: 3, armour: 3, net: 3, blanket: 3, pump: 2, rope: 2, spare: Infinity };
export const CHANCES = 3;
/** Hull of the boat you are sent out in after losing one, and what the crew mend between calls. */
export const SPARE_HULL = 75;
export const MEND = 8, QUICK_MEND = 20, REPAIR = 45;

export interface Watch {
  /** Calls done. The one under way is number done + 1. */
  done: number;
  hull: number;
  chances: number;
  fits: Partial<Record<Fit, number>>;
  /** The last jobs, so that the next one is another. */
  past: Kind[];
  /** The call to go to: its number and the autopilot's time. */
  call: readonly [seed: number, bot: number] | null;
  /** What can be fitted now; null while a call is on. */
  offer: Fit[] | null;
  /** The call under way as it was left, so that walking away is neither a loss nor a fresh try. */
  run: number[] | null;
  /** This watch has gone further than any before it. */
  record: boolean;
}

export const newWatch = (): Watch => ({ done: 0, hull: 100, chances: CHANCES, fits: {}, past: [], call: null, offer: null, run: null, record: false });
export const fitted = (w: Watch, f: Fit) => w.fits[f] ?? 0;

export function offers(w: Watch, random: () => number = Math.random): Fit[] {
  const can = FITS.filter((f) => fitted(w, f) < MOST[f] && (f !== 'repair' || w.hull < 92) && (f !== 'spare' || w.chances < CHANCES));
  // A battered boat can always be mended.
  const out: Fit[] = w.hull < 60 ? ['repair'] : [];
  const rest = can.filter((f) => !out.includes(f));
  while (out.length < 3 && rest.length) out.push(...rest.splice(Math.floor(random() * rest.length), 1));
  return out;
}

export function afterWin(w: Watch, kind: Kind, hull: number, quick: boolean, random?: () => number): Watch {
  const next: Watch = { ...w, done: w.done + 1, hull: Math.min(100, Math.round(hull) + (quick ? QUICK_MEND : MEND)), past: [kind, ...w.past].slice(0, 2), call: null, run: null };
  const offer = offers(next, random);
  return { ...next, offer: offer.length ? offer : null };
}
export function afterLoss(w: Watch, kind: Kind): Watch {
  return { ...w, chances: w.chances - 1, hull: Math.max(SPARE_HULL, w.hull), past: [kind, ...w.past].slice(0, 2), call: null, offer: null, run: null };
}
export function fit(w: Watch, f: Fit): Watch {
  if (!w.offer?.includes(f)) return w;
  if (f === 'repair') return { ...w, hull: Math.min(100, w.hull + REPAIR), offer: null };
  if (f === 'spare') return { ...w, chances: Math.min(CHANCES, w.chances + 1), offer: null };
  return { ...w, fits: { ...w.fits, [f]: fitted(w, f) + 1 }, offer: null };
}

export const gearOf = (w: Watch): Gear => ({
  harm: Math.pow(0.8, fitted(w, 'armour')), thrust: 1 + 0.18 * fitted(w, 'engine'), hands: 1 + 0.25 * fitted(w, 'net'), hose: 1 + 0.4 * fitted(w, 'pump'), rope: 1 + 0.35 * fitted(w, 'rope'),
});
/** The call with what the crew have aboard: longer to live, a longer barrier. */
export function withFits(stage: Stage, w: Watch): Stage {
  const last = 1 + 0.18 * fitted(w, 'blanket');
  return {
    ...stage, warmth: Math.ceil(stage.warmth * last), burn: Math.ceil(stage.burn * last), limit: Math.ceil(stage.limit * last),
    spill: stage.spill && { ...stage.spill, boom: Math.round(stage.spill.boom * (1 + 0.1 * fitted(w, 'rope'))) },
  };
}

export const WATCH_KEY = 'oiyo:swell-rescue:watch:v1';
export const WATCH_BEST_KEY = 'oiyo:swell-rescue:watch-best:v1';
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const storage = (): StorageLike | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const whole = (v: unknown, from: number, to: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to;

export function readWatch(store: StorageLike | null = storage()): Watch | null {
  try {
    const d = JSON.parse(store?.getItem(WATCH_KEY) ?? 'null') as Partial<Watch> | null;
    if (!d || !whole(d.done, 0, 9999) || !whole(d.hull, 1, 100) || !whole(d.chances, 1, CHANCES)) return null;
    const fits: Watch['fits'] = {};
    for (const f of FITS) { const n = d.fits?.[f]; if (whole(n, 1, 3)) fits[f] = Math.min(n, MOST[f]); }
    const past = Array.isArray(d.past) ? d.past.filter((k) => KINDS.includes(k)).slice(0, 2) : [];
    const call = Array.isArray(d.call) && whole(d.call[0], 1, 0x7fffffff) && typeof d.call[1] === 'number' && d.call[1] > 0 && d.call[1] < 400 ? ([d.call[0], d.call[1]] as const) : null;
    const offer = Array.isArray(d.offer) ? d.offer.filter((f) => FITS.includes(f)).slice(0, 3) : null;
    const run = call && Array.isArray(d.run) && d.run.length <= 192 && d.run.every(Number.isFinite) ? d.run : null;
    return { done: d.done, hull: d.hull, chances: d.chances, fits, past, call, offer: offer?.length ? offer : null, run, record: d.record === true };
  } catch { return null; }
}
export function writeWatch(w: Watch | null, store: StorageLike | null = storage()) {
  try { store?.setItem(WATCH_KEY, JSON.stringify(w)); } catch { /* private mode or full storage: play on */ }
}
export function readWatchBest(store: StorageLike | null = storage()): number {
  try { const n: unknown = JSON.parse(store?.getItem(WATCH_BEST_KEY) ?? '0'); return whole(n, 0, 9999) ? n : 0; } catch { return 0; }
}
export function writeWatchBest(done: number, store: StorageLike | null = storage()): number {
  const best = Math.max(done, readWatchBest(store));
  try { store?.setItem(WATCH_BEST_KEY, JSON.stringify(best)); } catch { /* as above */ }
  return best;
}
