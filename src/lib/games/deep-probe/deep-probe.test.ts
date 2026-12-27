import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEEP_COPY, type GameLocale } from './copy';
import { dailyDive, DIVES, emptySave, isUnlocked, nextDive, parseSave, PER_ZONE, readDaily, SAVE_KEY, withClear, writeDaily, writeSave } from './save';
import { instantiateSim, P, S, type DeepSim } from './sim';

let sim: DeepSim;
beforeAll(async () => { sim = await instantiateSim(readFileSync('public/games/deep-probe/sim.wasm')); });

const snapshot = () => ({ plan: Array.from(sim.plan), jobs: sim.jobs(), grid: Array.from(sim.grid().data.slice(0, 400)) });
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('deep probe sea', () => {
  it('builds the same sea from the same seed and keeps flying the same way', () => {
    sim.start(9, 4242); const a = snapshot(); sim.auto(600); const pa = Array.from(sim.state.slice(0, 13));
    sim.start(9, 4242); const b = snapshot(); sim.auto(600); const pb = Array.from(sim.state.slice(0, 13));
    expect(b).toEqual(a);
    expect(pb).toEqual(pa);
  });

  it('draws a different floor and different work for every seed', () => {
    const seen = new Set<string>();
    for (let s = 1; s <= 8; s += 1) {
      sim.start(6, s * 1013);
      seen.add(JSON.stringify([sim.jobs().map((j) => [j.kind, Math.round(j.x), Math.round(j.z)]), Math.round(sim.grid().data[200] * 10)]));
    }
    expect(seen.size).toBe(8);
  });

  it('mixes the kinds of work and the quirks across a run of the same dive', () => {
    const kinds = new Set<string>(), quirks = new Set<number>();
    for (let s = 1; s <= 40; s += 1) {
      sim.start(14, s * 31337);
      for (const j of sim.jobs()) kinds.add(j.kind);
      quirks.add(sim.plan[P.quirk]); quirks.add(sim.plan[P.quirk + 1]);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(4);
    expect(quirks.size).toBeGreaterThanOrEqual(5);
  });

  it('opens new kinds of work layer by layer, each first in the dive it opens', () => {
    const opens: [number, string][] = [[3, 'survey'], [6, 'beacon'], [9, 'float'], [12, 'sensor'], [18, 'tow']];
    for (const [dive, kind] of opens) {
      for (let s = 1; s <= 6; s += 1) {
        sim.start(dive - 1, s * 4241);
        expect(sim.jobs().some((j) => j.kind === kind)).toBe(false);
        sim.start(dive, s * 4241);
        if (kind !== 'sensor') expect(sim.jobs()[0].kind).toBe(kind);
      }
    }
    const late = new Set<string>();
    for (let s = 1; s <= 30; s += 1) { sim.start(27, s * 977); for (const j of sim.jobs()) late.add(j.kind); }
    expect(late.size).toBe(8);
  });

  it('drops a towed crate on a hard knock and lets a drifter bounce off a fast probe', () => {
    const seen = (kind: 'tow' | 'float', dive: number, seed: number) => {
      sim.start(dive, seed);
      const k = sim.jobs().findIndex((j) => j.kind === kind);
      if (k < 0) return false;
      // The autopilot does the careful part: hooking the crate, or closing on the drifter.
      for (let n = 0; n < 60 * 400 && sim.state[S.phase] === 0; n += 1) {
        const j = sim.jobs()[k], st = sim.state;
        if (kind === 'tow' ? j.count > 0 : Math.hypot(j.x - st[S.pos], j.z - st[S.pos + 2]) < 14) break;
        sim.auto(1);
      }
      // Then no care at all: full speed into the floor, or straight at the drifter.
      for (let n = 0; n < 60 * 30 && sim.state[S.phase] === 0; n += 1) {
        const j = sim.jobs()[k], st = sim.state;
        const off = Math.atan2(Math.sin(Math.atan2(j.x - st[S.pos], j.z - st[S.pos + 2]) - st[S.yaw]), Math.cos(Math.atan2(j.x - st[S.pos], j.z - st[S.pos + 2]) - st[S.yaw]));
        if (kind === 'tow') sim.step(1, 0, -1, 1);
        else sim.step(1, Math.max(-1, Math.min(1, -off * 2)), Math.max(-1, Math.min(1, (j.y - st[S.pos + 1]) * 0.5)), 1);
        if (sim.events().some((e) => e.type === (kind === 'tow' ? 'drop' : 'knock'))) return true;
      }
      return false;
    };
    expect([18, 20, 22, 26, 27, 28].some((d) => [1, 2, 3].some((s) => seen('tow', d, s * 7777 + 13)))).toBe(true);
    expect([9, 18, 19, 20, 21, 24].some((d) => [1, 2, 3].some((s) => seen('float', d, s * 7777 + 13)))).toBe(true);
  });

  it('goes deeper, darker and busier dive by dive', () => {
    const at = (i: number) => {
      let base = 0, lamps = 0, tasks = 0;
      for (let s = 1; s <= 6; s += 1) { sim.start(i, s * 97); base += sim.plan[P.base]; lamps += sim.plan[P.lamps]; tasks += sim.plan[P.tasks]; }
      return { base: base / 6, lamps: lamps / 6, tasks: tasks / 6, zone: sim.plan[P.zone] };
    };
    const rows = Array.from({ length: DIVES }, (_, i) => at(i));
    for (let i = 1; i < DIVES; i += 1) expect(rows[i].base, `dive ${i + 1}`).toBeGreaterThan(rows[i - 1].base);
    expect(rows[0].zone).toBe(0);
    expect(rows[DIVES - 1].zone).toBe(4);
    expect(rows[DIVES - 1].tasks).toBeGreaterThan(rows[0].tasks);
    expect(rows[24].lamps).toBeLessThan(rows[0].lamps + 40);
  });

  it('does not let mashing keys win a deep dive', () => {
    let state = 99991;
    const rnd = () => { state = (Math.imul(state, 1103515245) + 12345) >>> 0; return state / 2 ** 32 * 2 - 1; };
    for (const i of [12, 20, 28]) {
      sim.start(i, 555);
      for (let t = 0; t < 60 * 240; t += 30) { sim.step(rnd(), rnd(), rnd(), 30); if (sim.state[S.done] > 0) break; }
      expect(sim.state[S.phase], `dive ${i + 1}`).not.toBe(1);
    }
  });
});

describe('deep probe words', () => {
  const ko = DEEP_COPY.ko;
  it('has every line in all six languages', () => {
    for (const lang of Object.keys(DEEP_COPY) as GameLocale[]) {
      const c = DEEP_COPY[lang];
      expect(Object.keys(c).sort(), lang).toEqual(Object.keys(ko).sort());
      expect(c.zones.length, lang).toBe(5);
      expect(c.animals.length, lang).toBe(ko.animals.length);
      expect(c.quirks.length, lang).toBe(ko.quirks.length);
      expect(c.quirkNotes.length, lang).toBe(ko.quirks.length);
      for (const [k, v] of Object.entries(c)) if (typeof v === 'string') expect(v.trim(), `${lang}.${k}`).not.toBe('');
    }
  });
});

describe('deep probe save', () => {
  it('reads broken saves as fresh and keeps only real stars', () => {
    expect(parseSave('{oops')).toEqual(emptySave());
    const s = parseSave(JSON.stringify({ stars: [3, 9, -1, 2], best: [40, 10, 10, 0] }));
    expect(s.stars.slice(0, 4)).toEqual([3, 0, 0, 2]);
    expect(s.best.slice(0, 4)).toEqual([40, 0, 0, 0]);
  });

  it('opens dives in order and lets a strong zone skip ahead', () => {
    let s = emptySave();
    expect(isUnlocked(s, 0)).toBe(true);
    expect(isUnlocked(s, 1)).toBe(false);
    s = withClear(s, 0, 2, 80);
    expect(isUnlocked(s, 1)).toBe(true);
    expect(nextDive(s)).toBe(1);
    for (let i = 1; i < 4; i += 1) s = withClear(s, i, 3, 60);
    expect(isUnlocked(s, PER_ZONE)).toBe(true);
    const store = memory(); writeSave(s, store);
    expect(parseSave(store.getItem(SAVE_KEY))).toEqual(s);
  });

  it('keeps the best time and the most stars', () => {
    let s = withClear(emptySave(), 3, 1, 120);
    s = withClear(s, 3, 3, 150);
    expect(s.stars[3]).toBe(3);
    expect(s.best[3]).toBe(120);
  });

  it('gives everyone the same middle dive for a day', () => {
    const a = dailyDive(100, '2026-12-26'), b = dailyDive(100, '2026-12-26'), c = dailyDive(101, '2026-12-27');
    expect(a).toEqual(b);
    expect(a.seed).not.toBe(c.seed);
    for (let d = 0; d < 30; d += 1) { const { index } = dailyDive(d, `k${d}`); expect(index).toBeGreaterThanOrEqual(6); expect(index).toBeLessThan(18); }
    const store = memory();
    writeDaily({ date: '2026-12-26', seconds: 90, stars: 2 }, store);
    writeDaily({ date: '2026-12-26', seconds: 120, stars: 3 }, store);
    expect(readDaily('2026-12-26', store)).toEqual({ date: '2026-12-26', seconds: 90, stars: 3 });
    expect(readDaily('2026-12-27', store)).toBeNull();
  });
});
