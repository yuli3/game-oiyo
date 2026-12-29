// Small helpers that turn rules into words. Kept apart from the six copies so the page ships one language only.
import type { BellCopy } from './copy/ko';
import type { Power, Weapon } from './weapons';
export const fill = (s: string, o: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => String(o[k] ?? ''));
/** the two numbers a power shows at a given level; they mirror sim.ts and weapons.ts */
export function powerNumbers(k: Power, l: number): { n: number; m: number } {
  const n: Partial<Record<Power, number>> = { cinder: 3 + 3 * l, ring: 9 + 6 * l, wave: 10 + 9 * l, drink: 2 + 2 * l, thirst: 40 * l, gale: 7 * l, giant: 9 * l, keen: 7 * l, crack: 25 * l, moonlit: 5 + 13 * l, sunlit: 12 * l, echo: 10 * l, glass: 16 * l, rush: 4 + 11 * l, ward: 40 * l, bonfire: 18 + 14 * l };
  return { n: n[k] ?? 0, m: k === 'ring' ? 7 - l : k === 'glass' ? 8 * l : 0 };
}
export const powerName = (c: BellCopy, k: Power, l: number): string => `${c.powers[k][0]}${l > 1 ? ` ${'I'.repeat(l)}` : ''}`;
export const powerText = (c: BellCopy, k: Power, l: number): string => fill(c.powers[k][1], powerNumbers(k, l));
export const weaponName = (c: BellCopy, w: Weapon): string => `${w.uniq != null ? c.uniques[w.uniq] : fill(c.name, { f: c.finish[w.finish], s: c.shapes[w.fam][w.shape] })}${w.plus ? ` +${w.plus}` : ''}`;
