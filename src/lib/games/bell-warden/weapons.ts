// Weapons are put together from a family (how it swings), a shape (how it looks), a finish (what it is made of)
// and one to three powers. A number always builds the same weapon, so links and saves only carry numbers.
export type Rand = () => number;
export const rng = (s: number): Rand => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const mix = (a: number, b: number): number => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
};

export type Swing = 'right' | 'left' | 'over' | 'thrust' | 'spin' | 'rise';
/** t: whole blow, hit: when it lands, r: reach, arc: half angle, step: how fast the knight steps in, brk: how much it cracks a warden */
export interface Blow { sw: Swing; t: number; hit: number; dmg: number; r: number; arc: number; step: number; brk?: number }
export const FAMILIES = ['sword', 'great', 'dagger', 'spear', 'axe', 'mace', 'scythe', 'flail'] as const;
export type Family = (typeof FAMILIES)[number];
const b = (sw: Swing, t: number, hit: number, dmg: number, r: number, arc: number, step: number, brk = 1): Blow => ({ sw, t, hit, dmg, r, arc, step, brk });
export const MOVES: Record<Family, Blow[]> = {
  sword: [b('right', 0.4, 0.13, 13, 2.5, 1.35, 3.2), b('left', 0.4, 0.12, 15, 2.5, 1.35, 3.2), b('over', 0.62, 0.24, 28, 2.9, 1.0, 5)],
  great: [b('right', 0.62, 0.26, 25, 3.2, 1.55, 3), b('left', 0.64, 0.27, 27, 3.2, 1.55, 3), b('over', 0.92, 0.42, 54, 3.5, 0.95, 4.6, 1.15)],
  dagger: [b('right', 0.25, 0.08, 9, 2.1, 1.1, 4.4), b('left', 0.25, 0.08, 9, 2.1, 1.1, 4.4), b('rise', 0.27, 0.09, 10, 2.1, 1.1, 4.4), b('thrust', 0.42, 0.15, 19, 2.6, 0.7, 7)],
  spear: [b('thrust', 0.42, 0.15, 15, 3.9, 0.36, 3.6), b('thrust', 0.4, 0.14, 16, 3.9, 0.36, 3.6), b('spin', 0.62, 0.26, 25, 3.3, 3.2, 2)],
  axe: [b('right', 0.52, 0.2, 18, 2.6, 1.6, 3.2, 1.25), b('left', 0.52, 0.2, 19, 2.6, 1.6, 3.2, 1.25), b('spin', 0.74, 0.32, 33, 2.9, 3.2, 3.4, 1.25)],
  mace: [b('over', 0.52, 0.23, 17, 2.4, 0.95, 3.4, 1.6), b('right', 0.5, 0.21, 17, 2.4, 1.3, 3, 1.6), b('over', 0.78, 0.36, 36, 3.0, 3.2, 4.4, 1.7)],
  scythe: [b('left', 0.55, 0.22, 17, 3.35, 2.1, 2.4), b('right', 0.55, 0.22, 18, 3.35, 2.1, 2.4), b('spin', 0.76, 0.33, 29, 3.6, 3.2, 2.2)],
  flail: [b('right', 0.5, 0.22, 16, 3.3, 1.0, 2.6, 1.2), b('left', 0.5, 0.22, 17, 3.3, 1.0, 2.6, 1.2), b('rise', 0.72, 0.32, 33, 3.6, 0.9, 3.4, 1.3)],
};
export const SHAPES = 3;
export const FINISHES = ['iron', 'bronze', 'bone', 'obsidian', 'moon', 'ember'] as const;
export type Finish = (typeof FINISHES)[number];
export const POWERS = ['cinder', 'ring', 'wave', 'bleed', 'drink', 'thirst', 'gale', 'giant', 'keen', 'crack', 'moonlit', 'sunlit', 'echo', 'glass', 'pull', 'rush', 'ward', 'bonfire'] as const;
export type Power = (typeof POWERS)[number];
export interface Weapon { fam: Family; shape: number; finish: Finish; rar: 0 | 1 | 2 | 3; plus: number; pow: [Power, number][]; uniq?: number }

/** named weapons: a fixed mix that the forge would never put together by itself */
export const UNIQUES: { fam: Family; shape: number; finish: Finish; pow: [Power, number][] }[] = [
  { fam: 'sword', shape: 2, finish: 'moon', pow: [['moonlit', 3], ['wave', 1], ['ward', 1]] },
  { fam: 'sword', shape: 1, finish: 'ember', pow: [['cinder', 2], ['sunlit', 2], ['bonfire', 1]] },
  { fam: 'great', shape: 0, finish: 'bronze', pow: [['ring', 3], ['crack', 2], ['giant', 1]] },
  { fam: 'great', shape: 2, finish: 'obsidian', pow: [['glass', 3], ['keen', 1], ['drink', 1]] },
  { fam: 'dagger', shape: 1, finish: 'bone', pow: [['bleed', 3], ['gale', 2], ['rush', 1]] },
  { fam: 'dagger', shape: 2, finish: 'moon', pow: [['echo', 3], ['keen', 2], ['ward', 1]] },
  { fam: 'spear', shape: 0, finish: 'iron', pow: [['giant', 3], ['wave', 1], ['crack', 1]] },
  { fam: 'spear', shape: 2, finish: 'ember', pow: [['bonfire', 3], ['cinder', 1], ['thirst', 1]] },
  { fam: 'axe', shape: 1, finish: 'bone', pow: [['drink', 3], ['bleed', 2], ['glass', 1]] },
  { fam: 'axe', shape: 2, finish: 'bronze', pow: [['pull', 2], ['ring', 2], ['sunlit', 1]] },
  { fam: 'mace', shape: 0, finish: 'iron', pow: [['crack', 3], ['ring', 1], ['ward', 1]] },
  { fam: 'mace', shape: 2, finish: 'ember', pow: [['cinder', 3], ['crack', 1], ['thirst', 1]] },
  { fam: 'scythe', shape: 0, finish: 'moon', pow: [['pull', 3], ['moonlit', 2], ['drink', 1]] },
  { fam: 'scythe', shape: 1, finish: 'obsidian', pow: [['wave', 3], ['bleed', 1], ['giant', 1]] },
  { fam: 'flail', shape: 1, finish: 'bronze', pow: [['ring', 3], ['echo', 1], ['thirst', 2]] },
  { fam: 'flail', shape: 2, finish: 'bone', pow: [['rush', 3], ['gale', 2], ['pull', 1]] },
];
export const MAX_POWER = 3;
/** the plain sword every new knight carries before the rack is opened */
export const FIRST: Weapon = { fam: 'sword', shape: 0, finish: 'iron', rar: 0, plus: 0, pow: [['ward', 1]] };

const pick = <T,>(r: Rand, a: readonly T[]): T => a[(r() * a.length) | 0];
/** luck 0..1 moves the odds towards rarer weapons */
export function rollWeapon(r: Rand, luck = 0, plus = 0, not?: Family): Weapon {
  const roll = r();
  if (roll < 0.025 + luck * 0.13) {
    const uniq = (r() * UNIQUES.length) | 0, u = UNIQUES[uniq];
    return { ...u, pow: u.pow.map(([k, l]) => [k, l]), rar: 3, plus, uniq };
  }
  const rar = (roll < 0.16 + luck * 0.34 ? 2 : roll < 0.55 + luck * 0.35 ? 1 : 0) as 0 | 1 | 2;
  let fam = pick(r, FAMILIES);
  if (fam === not) fam = pick(r, FAMILIES);
  const left = [...POWERS], pow: [Power, number][] = [];
  for (let i = 0; i <= rar; i += 1) pow.push([left.splice((r() * left.length) | 0, 1)[0], 1 + (r() < 0.18 + luck * 0.4 ? 1 : 0)]);
  return { fam, shape: (r() * SHAPES) | 0, finish: pick(r, FINISHES), rar, plus, pow };
}
export type Forged = { k: 'plus'; n: number } | { k: 'up'; p: Power; n: number } | { k: 'new'; p: Power } | { k: 'finish'; f: Finish };
/** the anvil decides, not the player: harder edge, a stronger power, a new power or another metal */
export function forge(r: Rand, w: Weapon, luck = 0): { w: Weapon; got: Forged[] } {
  const out: Weapon = { ...w, pow: w.pow.map(([k, l]) => [k, l]) }, got: Forged[] = [];
  const n = 1 + (r() < 0.22 + luck * 0.4 ? 1 : 0);
  for (let i = 0; i < n; i += 1) {
    const x = r(), weak = out.pow.filter(([, l]) => l < MAX_POWER);
    if (x < 0.3 && weak.length) { const q = pick(r, weak); q[1] += 1; got.push({ k: 'up', p: q[0], n: q[1] }); }
    else if (x < 0.52 && out.pow.length < 4) { const p = pick(r, POWERS.filter((k) => !out.pow.some(([o]) => o === k))); out.pow.push([p, 1]); got.push({ k: 'new', p }); }
    else if (x < 0.6 && out.uniq == null) { const f = pick(r, FINISHES.filter((k) => k !== out.finish)); const was = worth(out), p0 = out.plus; out.finish = f; do out.plus += 1; while (worth(out) <= was); got.push({ k: 'finish', f }, { k: 'plus', n: out.plus - p0 }); } // a new metal never leaves the weapon weaker
    else { const k = r() < 0.25 ? 2 : 1; out.plus += k; got.push({ k: 'plus', n: k }); }
  }
  return { w: out, got };
}
export const level = (w: Weapon, p: Power): number => w.pow.find(([k]) => k === p)?.[1] ?? 0;
export interface Stats { dmg: number; speed: number; reach: number; crit: number; brk: number; lit: number; dark: number; taken: number; flare: number }
export function stats(w: Weapon): Stats {
  const l = (p: Power) => level(w, p), f = w.finish;
  return {
    dmg: (1 + 0.1 * w.plus) * (1 + 0.16 * l('glass')) * (f === 'obsidian' ? 1.12 : 1),
    speed: 1 + 0.07 * l('gale'),
    reach: 1 + 0.09 * l('giant') - (f === 'obsidian' ? 0.06 : 0),
    crit: 0.12 + 0.07 * l('keen') + (f === 'bone' ? 0.08 : 0) + (w.fam === 'dagger' ? 0.1 : 0),
    brk: (1 + 0.25 * l('crack')) * (f === 'bronze' ? 1.2 : 1),
    lit: 1.5 + 0.12 * l('sunlit') + (f === 'ember' ? 0.1 : 0),
    dark: 0.75 + (l('moonlit') ? 0.05 + 0.13 * l('moonlit') : 0) + (f === 'moon' ? 0.12 : 0),
    taken: 1 + 0.08 * l('glass'),
    flare: 1 + 0.4 * l('thirst'),
  };
}
/** rough worth, used by the bot and by the arrow on the cards */
export function worth(w: Weapon): number {
  const s = stats(w), m = MOVES[w.fam], dps = m.reduce((a, x) => a + x.dmg, 0) / m.reduce((a, x) => a + x.t, 0);
  const extra = w.pow.reduce((a, [k, l]) => a + (['cinder', 'ring', 'wave', 'bleed', 'echo', 'bonfire', 'rush'].includes(k) ? 0.09 : ['drink', 'ward', 'pull'].includes(k) ? 0.05 : 0.01) * l, 0);
  return dps * s.dmg * s.speed * (1 + (s.crit - 0.12) * 0.7) * ((s.lit * 0.6 + s.dark * 0.4) / 1.2) * (1 + (s.reach - 1) * 0.5) * (1 + (s.brk - 1) * 0.25) * (1 + extra);
}
export const weaponKey = (w: Weapon): string => (w.uniq != null ? `u${w.uniq}` : `${w.fam}-${w.shape}-${w.finish}`);
/** every look there is to find: 8 families x 3 shapes x 6 finishes, and the named ones */
export const LOOKS = FAMILIES.length * SHAPES * FINISHES.length + UNIQUES.length;
/** the weapon of the day is the same for everyone who opens the game on that date */
export const dailyWeapon = (day: number): Weapon => rollWeapon(rng(mix(day, 77031)), 0.75, 1);
export const rack = (seed: number, day?: number): Weapon[] => {
  const r = rng(mix(seed, 4111)), out: Weapon[] = day == null ? [] : [dailyWeapon(day)];
  for (let k = 0; out.length < 3 && k < 40; k += 1) { const w = rollWeapon(r, 0.05); if (!out.some((o) => o.fam === w.fam)) out.push(w); }
  return out;
};
