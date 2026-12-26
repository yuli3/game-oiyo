/** A voyage as it stands: how far, what is left, what has been fitted. Kept apart from the making of missions, which is heavy. */
import type { Family, Mission } from './missions';

export const STAGES = 30;
/** A camp after every fifth stage: supplies are made up and a new part is fitted. */
export const CAMP = 5;

// ---- Lots --------------------------------------------------------------------------------------------------------

export interface Dice {
  (): number;
  in(a: number, b: number): number;
  pick<T>(list: readonly T[]): T;
}
/** The same numbers in, the same lots out. */
export function dice(...seed: number[]): Dice {
  let a = 0x9e3779b9;
  for (const s of seed) a = Math.imul(a ^ (s >>> 0), 0x85ebca6b) ^ (a >>> 13);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next();
  return Object.assign(next, { in: (p: number, q: number) => p + (q - p) * next(), pick: <T>(l: readonly T[]) => l[Math.floor(next() * l.length)] });
}

/** From which stage to which a kind of journey can come up. */
export const SPAN: Record<Family, [number, number]> = {
  raise: [1, 9], brake: [2, 14], apsis: [3, 20], round: [3, 30], meet: [4, 30], moonshot: [5, 30], capture: [6, 30], tilt: [8, 30], shape: [10, 30],
  aim: [12, 30], transfer: [14, 30], moonorbit: [17, 30], moon: [1, 30], mars: [3, 30],
};
export const FAMILIES = Object.keys(SPAN) as Family[];
const LANDINGS: readonly Family[] = ['moon', 'mars'];
export const isLanding = (f: Family) => LANDINGS.includes(f);

/** Parts fitted at the camps, and how many of each. */
export type Perk = 'hull' | 'crew' | 'tank' | 'guide' | 'maps';
export type Perks = Record<Perk, number>;
export const PERKS: readonly Perk[] = ['hull', 'crew', 'tank', 'guide', 'maps'];
export const NO_PERKS: Perks = { hull: 0, crew: 0, tank: 0, guide: 0, maps: 0 };

export interface Run {
  seed: number;
  /** The stage to fly next, 1 to 30; 31 when all are done. */
  stage: number;
  /** How often this stage's missions have been drawn anew. */
  roll: number;
  /** Craft, helps and new draws left. */
  craft: number;
  helps: number;
  rolls: number;
  perks: Perks;
  /** The kind flown last does not come up again at once. */
  last: Family | null;
  /** Stars won at each stage. */
  stars: number[];
  /** A part is waiting to be chosen. */
  camp: boolean;
  /** A craft is out on a mission: turning back now, or closing the page, loses it. */
  out?: true;
}
export const supplies = (p: Perks) => ({ craft: 3 + p.hull, helps: 2 + p.crew, rolls: 2 + p.maps });
export const newRun = (seed: number): Run => ({ seed: seed >>> 0, stage: 1, roll: 0, ...supplies(NO_PERKS), perks: { ...NO_PERKS }, last: null, stars: [], camp: false });

/** Three parts to choose from at a camp. */
export function parts(run: Run): Perk[] {
  const d = dice(run.seed, run.stage, 777);
  const bag = [...PERKS];
  while (bag.length > 3) bag.splice(Math.floor(d() * bag.length), 1);
  return bag;
}
const home = ({ out: _, ...run }: Run): Run => run;
export function won(run: Run, m: Mission, stars: number): Run {
  const stage = run.stage + 1;
  const camp = run.stage % CAMP === 0 && stage <= STAGES;
  // A flawless one earns a help back.
  const helps = Math.min(supplies(run.perks).helps, run.helps + (stars === 3 ? 1 : 0));
  return { ...home(run), stage, roll: 0, helps, ...(camp ? supplies(run.perks) : {}), last: m.voyage?.family ?? null, stars: Object.assign([...run.stars], { [run.stage - 1]: stars }), camp };
}
export const fitted = (run: Run, perk: Perk): Run => {
  const perks = { ...run.perks, [perk]: run.perks[perk] + 1 };
  return { ...run, perks, ...supplies(perks), camp: false };
};
export const lost = (run: Run): Run => ({ ...home(run), craft: Math.max(0, run.craft - 1) });
export const redrawn = (run: Run): Run => (run.rolls > 0 ? { ...run, rolls: run.rolls - 1, roll: run.roll + 1 } : run);
/** The stage a lost run can be taken up again from: the last camp it passed. */
export const lastCamp = (stage: number) => Math.floor((Math.min(stage, STAGES) - 1) / CAMP) * CAMP + 1;
/** Out again from the last camp with fresh craft and new missions. The parts stay. */
export const again = (run: Run, seed: number): Run => ({ ...run, seed: seed >>> 0, stage: lastCamp(run.stage), roll: 0, ...supplies(run.perks), last: null, stars: run.stars.slice(0, lastCamp(run.stage) - 1), camp: false });
export const starsIn = (run: Run) => run.stars.reduce((s, n) => s + n, 0);
const whole = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
/** A run as it was kept, or nothing if it does not hold together. */
export function readRun(v: unknown): Run | undefined {
  const r = v as Run | null | undefined;
  if (!r || typeof r !== 'object' || !r.perks || !Array.isArray(r.stars)) return undefined;
  const fine =
    whole(r.seed, 0, 0xffffffff) && whole(r.stage, 1, STAGES + 1) && whole(r.roll, 0, 99) && [r.craft, r.helps, r.rolls].every((n) => whole(n, 0, 20)) &&
    PERKS.every((p) => whole(r.perks[p], 0, 6)) && (r.last === null || FAMILIES.includes(r.last)) && r.stars.length === r.stage - 1 && r.stars.every((n) => whole(n, 0, 3));
  if (!fine) return undefined;
  const { hull, crew, tank, guide, maps } = r.perks;
  return { seed: r.seed, stage: r.stage, roll: r.roll, craft: r.craft, helps: r.helps, rolls: r.rolls, perks: { hull, crew, tank, guide, maps }, last: r.last, stars: r.stars, camp: r.camp === true, ...(r.out === true ? { out: true as const } : {}) };
}
