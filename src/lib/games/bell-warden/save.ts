// What the browser keeps: how deep, which weapons were found, settings, and a run to come back to.
import { BOONS, CHECKPOINTS, type Boon, type BossKind, type Carry } from './sim';
import { FAMILIES, FINISHES, LOOKS, POWERS, SHAPES, UNIQUES, type Weapon } from './weapons';
export const SAVE_KEY = 'oiyo:bell-warden:v1';
export interface Totals { score: number; bells: number; time: number; kills: number; hurt: number; best: number; perfect: number }
export interface Run { seed: number; tier: number; carry: Carry; tot: Totals; from: number }
export interface Save { best: number; deep: number; wins: number; found: string[]; muted: boolean; calm: boolean; run: Run | null }
export const noTotals = (): Totals => ({ score: 0, bells: 0, time: 0, kills: 0, hurt: 0, best: 0, perfect: 0 });
export const freshSave = (): Save => ({ best: 0, deep: 0, wins: 0, found: [], muted: false, calm: false, run: null });

const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v: unknown, lo: number, hi: number, d: number): number => Math.floor(num(v, lo, hi, d));
const isIn = <T extends string>(a: readonly T[], v: unknown): v is T => typeof v === 'string' && (a as readonly string[]).includes(v);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function readWeapon(v: unknown): Weapon | null {
  const o = obj(v); if (!o || !isIn(FAMILIES, o.fam) || !isIn(FINISHES, o.finish) || !Array.isArray(o.pow)) return null;
  const pow: Weapon['pow'] = [];
  for (const q of o.pow as unknown[]) { if (!Array.isArray(q) || !isIn(POWERS, q[0]) || pow.some(([k]) => k === q[0])) return null; pow.push([q[0], int(q[1], 1, 3, 1)]); }
  const w: Weapon = { fam: o.fam, shape: int(o.shape, 0, SHAPES - 1, 0), finish: o.finish, rar: int(o.rar, 0, 3, 0) as Weapon['rar'], plus: int(o.plus, 0, 99, 0), pow: pow.slice(0, 4) };
  if (typeof o.uniq === 'number' && UNIQUES[o.uniq]) w.uniq = o.uniq;
  return w;
}
function readRun(v: unknown): Run | null {
  const o = obj(v), c = obj(o?.carry), t = obj(o?.tot), w = readWeapon(c?.w);
  if (!o || !c || !t || !w || typeof o.seed !== 'number' || typeof o.tier !== 'number') return null;
  const max = int(c.max, 100, 200, 100), boons = Array.isArray(c.boons) ? [...new Set((c.boons as unknown[]).filter((b): b is Boon => isIn(BOONS, b)))] : [];
  const carry: Carry = { w, boons, hp: int(c.hp, 1, max, max), max, flare: num(c.flare, 0, 100, 0), revived: c.revived === true };
  if (isIn(['warden', 'knight', 'saint', 'hound'] as const, c.last)) carry.last = c.last as BossKind;
  const T = noTotals(); for (const k of Object.keys(T) as (keyof Totals)[]) T[k] = num(t[k], 0, 1e9, 0);
  return { seed: int(o.seed, 0, 4294967295, 1), tier: int(o.tier, 0, 999, 0), carry, tot: T, from: int(o.from, 0, 999, 0) };
}
/** broken or old data never throws: whatever cannot be read falls back to a fresh value */
export function parseSave(raw: string | null): Save {
  const d = freshSave(); let o: Record<string, unknown> | null = null;
  try { o = obj(JSON.parse(raw ?? 'null')); } catch { return d; }
  if (!o) return d;
  return { best: int(o.best, 0, 1e9, 0), deep: int(o.deep, 0, 999, 0), wins: int(o.wins, 0, 1e6, 0), found: Array.isArray(o.found) ? [...new Set((o.found as unknown[]).filter((k): k is string => typeof k === 'string' && ALL_LOOKS.has(k)))] : [], muted: o.muted === true, calm: o.calm === true, run: readRun(o.run) };
}
const ALL_LOOKS = new Set<string>([...FAMILIES.flatMap((f) => Array.from({ length: SHAPES }, (_, s) => FINISHES.map((m) => `${f}-${s}-${m}`)).flat()), ...UNIQUES.map((_, i) => `u${i}`)]);
if (ALL_LOOKS.size !== LOOKS) throw new Error('bell-warden: armory size');
/** the armory key back to something that can be drawn */
export function lookOf(key: string): Weapon {
  if (key[0] === 'u') { const i = +key.slice(1); return { ...UNIQUES[i], rar: 3, plus: 0, uniq: i }; }
  const [fam, shape, finish] = key.split('-'); return { fam, shape: +shape, finish, rar: 0, plus: 0, pow: [] } as unknown as Weapon;
}
export const allLooks = (): string[] => [...ALL_LOOKS];
export const loadSave = (): Save => { try { return parseSave(localStorage.getItem(SAVE_KEY)); } catch { return freshSave(); } };
export const writeSave = (s: Save): void => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode: play on without saving */ } };
/** bells you may start from: the first, and every checkpoint already reached */
export const openBells = (deep: number): number[] => CHECKPOINTS.filter((c) => c <= deep);

/** days since 1970 on the player's own calendar */
export const dayNumber = (d: Date): number => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
/** the date is part of the number, so a shared link brings back that day's weapon as well */
export const makeSeed = (day: number, r: number): number => day * 10000 + Math.floor(r * 10000);
export const seedDay = (seed: number): number => Math.floor(seed / 10000);

/** one bell: deeper is worth more, clean and quick a little more */
export const bellScore = (tier: number, hurt: number, time: number): number => 1000 + 120 * tier + Math.max(0, 300 - hurt * 30) + Math.max(0, Math.round(240 - time));
/** a bell that was not silenced still counts for how far the fight got */
export const partScore = (tier: number, wave: number, bossLeft: number | null): number => Math.round((bossLeft == null ? 100 * Math.max(0, wave - 1) : 200 + 500 * (1 - bossLeft)) * (1 + 0.12 * tier));
