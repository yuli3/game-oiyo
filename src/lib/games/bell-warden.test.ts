import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { BELL_COPY } from './bell-warden/copy';
import { SAVE_KEY, allLooks, dayNumber, freshSave, lookOf, makeSeed, noTotals, openBells, parseSave, seedDay, type Save } from './bell-warden/save';
import { BOONS, BOSSES, HALLS, OMENS, Sim, firstCarry } from './bell-warden/sim';
import { powerText, weaponName } from './bell-warden/text';
import { FAMILIES, FIRST, LOOKS, POWERS, UNIQUES, dailyWeapon, forge, rack, rng, rollWeapon, weaponKey, worth } from './bell-warden/weapons';
import { decodeSeed, encodeSeed } from './seed-challenge';
import { locales } from '../i18n';

describe('무기', () => {
  it('겉모습 160가지가 모두 다르고 그림이 있다', () => {
    const all = allLooks(); expect(LOOKS).toBe(160); expect(new Set(all).size).toBe(160);
    for (const k of all) { expect(weaponKey(lookOf(k))).toBe(k); expect(existsSync(`public/games/bell-warden/arms/${k}.webp`), k).toBe(true); }
  });
  it('오늘의 무기는 하루 동안 같고, 한 달이면 스무 가지 넘게 바뀐다', () => {
    const d = dayNumber(new Date(2026, 11, 30, 9)); expect(dayNumber(new Date(2026, 11, 30, 23, 59))).toBe(d); expect(dayNumber(new Date(2026, 11, 31))).toBe(d + 1);
    expect(dailyWeapon(d)).toEqual(dailyWeapon(d)); expect(new Set(Array.from({ length: 30 }, (_, i) => weaponKey(dailyWeapon(d + i)))).size).toBeGreaterThan(20);
  });
  it('첫 무기는 그날의 무기이고 셋은 서로 다르다', () => {
    const d = dayNumber(new Date(2027, 0, 2)); for (let i = 0; i < 40; i += 1) { const s = makeSeed(d, i / 40), r = rack(s, seedDay(s)); expect(seedDay(s)).toBe(d); expect(r[0]).toEqual(dailyWeapon(d)); expect(new Set(r.map(weaponKey)).size).toBe(3); }
  });
  it('도전 링크를 거쳐도 판 번호가 그대로다', () => { for (const r of [0, 0.5, 0.9999]) { const s = makeSeed(dayNumber(new Date(2030, 5, 1)), r); expect(decodeSeed(encodeSeed(s))).toBe(s); } });
  it('벼리면 언제나 더 세지고, 힘은 네 개와 3단계를 넘지 않는다', () => {
    const r = rng(9); for (let i = 0; i < 300; i += 1) { let w = rollWeapon(r, r(), 0); for (let k = 0; k < 6; k += 1) { const f = forge(r, w, 0.4); expect(worth(f.w)).toBeGreaterThan(worth(w)); expect(f.got.length).toBeGreaterThan(0); w = f.w; } expect(w.pow.length).toBeLessThanOrEqual(4); expect(Math.max(...w.pow.map(([, l]) => l))).toBeLessThanOrEqual(3); }
  });
});

describe('판마다 달라지는 것', () => {
  it('방 6종, 징조 8종, 보스 4종이 모두 나온다', () => {
    const h = new Set<string>(), o = new Set<string>(), b = new Set<string>(); for (let s = 1; s < 400; s += 1) { const m = new Sim(s, s % 4, firstCarry(FIRST)); h.add(m.hall); o.add(m.omen); b.add(m.bossKind); }
    expect([h.size, o.size, b.size]).toEqual([HALLS.length, OMENS.length, BOSSES.length]);
  });
});

describe('저장', () => {
  const run: Save = { ...freshSave(), best: 5200, deep: 7, wins: 1, found: ['sword-0-iron', 'u3'], muted: true, run: { seed: 12345, tier: 7, from: 6, carry: firstCarry(rack(12345)[1]), tot: { ...noTotals(), score: 5200, bells: 1 } } };
  it('저장한 그대로 돌아온다', () => { expect(SAVE_KEY).toContain('bell-warden'); expect(parseSave(JSON.stringify(run))).toEqual(run); });
  it('깨지거나 고쳐 쓴 값은 버리고 새로 시작한다', () => {
    for (const bad of [null, '', '{', '[]', '7', '{"run":{"seed":1}}', '{"best":"x","found":[1,"nope"],"run":{"seed":1,"tier":2,"tot":{},"carry":{"w":{"fam":"laser"}}}}']) expect(parseSave(bad)).toEqual(freshSave());
    const cheat = parseSave(JSON.stringify({ ...run, run: { ...run.run, carry: { ...run.run!.carry, hp: 9e9, max: 9e9 } } })); expect(cheat.run!.carry.hp).toBeLessThanOrEqual(200);
  });
  it('세 종마다 다음 시작 자리가 열린다', () => { expect(openBells(0)).toEqual([0]); expect(openBells(3)).toEqual([0, 3]); expect(openBells(12)).toEqual([0, 3, 6, 9]); });
});

describe('여섯 언어 글', () => {
  const shape = (v: unknown): unknown => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, q]) => [k, shape(q)])) : typeof v);
  const words = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(words) : []);
  const holes = (s: string): string => (s.match(/\{\w+\}/g) ?? []).sort().join();
  it('빠진 글이 없고 끼워 넣는 자리도 같다', () => {
    const ko = words(BELL_COPY.ko); for (const l of locales) { expect(shape(BELL_COPY[l]), l).toEqual(shape(BELL_COPY.ko)); words(BELL_COPY[l]).forEach((s, i) => { expect(holes(s), `${l}: ${s}`).toBe(holes(ko[i])); }); }
  });
  it('다른 언어 글자가 섞이지 않는다', () => {
    for (const l of locales) { const t = words(BELL_COPY[l]).join('\n'); if (l !== 'ko') expect(t, l).not.toMatch(/[가-힣]/); if (l !== 'ja') expect(t, l).not.toMatch(/[ぁ-ヿ]/); if (!['ja', 'zh', 'ko'].includes(l)) expect(t, l).not.toMatch(/[一-鿿]/); }
  });
  it('모든 무기와 힘에 이름이 있고, 빈자리가 남지 않는다', () => {
    for (const l of locales) { const c = BELL_COPY[l], names = allLooks().map((k) => weaponName(c, lookOf(k))); expect(new Set(names).size, l).toBe(LOOKS); for (const n of names) expect(n).not.toMatch(/[{}]|undefined/); for (const p of POWERS) for (const n of [1, 2, 3]) expect(powerText(c, p, n), `${l} ${p}`).not.toMatch(/[{}]|undefined|NaN/); expect(Object.keys(c.boons).sort()).toEqual([...BOONS].sort()); expect(c.uniques.length).toBe(UNIQUES.length); expect(Object.keys(c.shapes).sort()).toEqual([...FAMILIES].sort()); }
  });
});
