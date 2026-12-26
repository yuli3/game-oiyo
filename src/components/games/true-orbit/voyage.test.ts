import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { headlessCore, PATCHES, useDem, usePatch, type Core, type PatchId } from './core';
import type { FlightMission, LandingMission, Mission } from './missions';
import { again, dice, FAMILIES, fitted, lastCamp, lost, newRun, NO_PERKS, parts, PERKS, readRun, redrawn, STAGES, starsIn, won, type Run } from './run';
import { parseSave } from './save';
import { blankBurns, cutBurn, cutError, mend, openFlight, planFlight, scoreFlight, scoreLanding, type Burn } from './sim';
import { offers, PLACES, rehearse, rescue, rulesAt, settle } from './voyage';
import { PLACE_SOURCES } from './sources';
import { VOYAGE } from './voyage-copy';

const files = path.resolve(process.cwd(), 'public/games/true-orbit');
const unzip = (name: string) => new Uint8Array(gunzipSync(fs.readFileSync(path.join(files, name))));
let core: Core;
beforeAll(async () => {
  core = await headlessCore(fs.readFileSync(path.join(files, 'core.wasm')));
  useDem(core, 'moon', unzip('moon_dem.bin'));
  useDem(core, 'mars', unzip('mars_dem.bin'));
  for (const id of Object.keys(PATCHES) as PatchId[]) usePatch(core, id, unzip(`${id}.bin`));
});

const at = (seed: number, stage: number): Run => ({ ...newRun(seed), stage });
/** Does what a player can do with a mission; true when it ends well. */
function play(m: Mission): boolean {
  if (m.kind === 'landing') {
    const s = settle(core, m);
    const r = rehearse(core, s);
    return r.ok && scoreLanding(s, core, true).done;
  }
  openFlight(core, m);
  const answer = m.answer as Burn[];
  const leak = m.rules?.leak ?? 0;
  let burns = answer;
  if (leak) {
    burns = [cutBurn(answer[0], leak), ...answer.slice(1)];
    if (!planFlight(core, m, burns).met) for (const step of mend(core, m, burns, 1)) burns = step.burns;
  }
  return scoreFlight(m, planFlight(core, m, burns), false).done;
}

describe('true orbit: the voyage', () => {
  it.each(Array.from({ length: 6 }, (_, k) => 1001 + k * 7717))('seed %i: all thirty stages offer two missions, and both can be done', (seed) => {
    let run = newRun(seed);
    const seen = new Set<string>();
    while (run.stage <= STAGES) {
      const two = offers(core, run);
      expect(two, `stage ${run.stage}`).toHaveLength(2);
      for (const m of two) {
        expect(play(m), `stage ${run.stage} ${m.voyage!.family} ${m.voyage!.twists}`).toBe(true);
        if (m.kind === 'flight') {
          openFlight(core, m);
          expect(planFlight(core, m, blankBurns(m)).met, `stage ${run.stage} ${m.voyage!.family} does itself`).toBe(false);
        }
      }
      const pick = two[run.stage % 2];
      expect(pick.voyage!.family).not.toBe(run.last);
      seen.add(pick.voyage!.family);
      run = won(run, pick, 2);
      if (run.camp) run = fitted(run, parts(run)[0]);
    }
    expect(seen.size).toBeGreaterThanOrEqual(8);
    expect(starsIn(run)).toBe(60);
  }, 60_000);

  it('opens differently, and a leak always matters', () => {
    const first = new Set<string>();
    for (let seed = 1; seed < 13; seed++) {
      first.add(offers(core, at(seed * 53, 1)).map((m) => m.voyage!.family).join());
      for (const m of offers(core, at(seed * 53, 16))) {
        if (m.kind !== 'flight' || !m.rules!.leak) continue;
        openFlight(core, m);
        const [one, ...rest] = m.answer as Burn[];
        expect(planFlight(core, m, [cutBurn(one, m.rules!.leak), ...rest]).met).toBe(false);
      }
    }
    expect(first.size).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it('a late cut on the way to another planet can be put right', () => {
    let [n, saved] = [0, 0];
    for (let seed = 1; n < 6; seed++)
      for (const m of offers(core, at(seed * 17, 22))) {
        if (m.kind !== 'flight' || m.voyage!.family !== 'transfer') continue;
        openFlight(core, m);
        const [one, ...rest] = m.answer as Burn[];
        const off = [cutBurn(one, cutError(1.12, false, m.rules)), ...rest];
        if (planFlight(core, m, off).met) continue;
        n++;
        for (const s of rescue(core, m, off, 1)) if (s.result.met) { saved++; break; }
      }
    expect(saved / n).toBeGreaterThan(0.6);
  }, 60_000);

  it.each([[101, 22], [2828, 17], [6262, 23], [6060, 21], [34037, 18]])('a slip on the way to a moon can be put right: seed %i, stage %i', (seed, stage) => {
    const m = offers(core, at(seed, stage)).find((q) => q.voyage!.family === 'moonorbit') as FlightMission;
    openFlight(core, m);
    const [one, ...rest] = m.answer as Burn[];
    let saved = 0;
    for (const x of [0.85, 0.91, 1.09, 1.16])
      for (const s of rescue(core, m, [cutBurn(one, cutError(x, false, m.rules)), ...rest], 1)) if (s.result.met) { saved++; break; }
    // Now and then the tanks really are a few m/s short.
    expect(saved).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('says where every landing place was read', () => {
    expect(Object.keys(PLACE_SOURCES).sort()).toEqual(Object.keys(PLACES).sort());
    for (const u of Object.values(PLACE_SOURCES)) expect(u).toMatch(/^https:\/\//);
  });

  it('gives the same missions for the same number and other ones for another', () => {
    for (const stage of [1, 9, 18, 27]) {
      expect(offers(core, at(5, stage))).toEqual(offers(core, at(5, stage)));
      const many = [5, 6, 7, 8].map((s) => JSON.stringify(offers(core, at(s, stage))));
      expect(new Set(many).size).toBe(4);
      expect(JSON.stringify(offers(core, redrawn(at(5, stage))))).not.toBe(many[0]);
    }
  }, 60_000);

  it('gets harder all the way', () => {
    for (let s = 2; s <= STAGES; s++) {
      const [a, b] = [rulesAt(s - 1), rulesAt(s)];
      expect(b.twists).toBeGreaterThanOrEqual(a.twists);
      for (const k of ['slack', 'zone', 'spare', 'spareLanding'] as const) expect(b[k]).toBeLessThan(a[k]);
      expect(b.ring).toBeLessThanOrEqual(a.ring);
    }
    const width = (stage: number) => {
      let [n, sum] = [0, 0];
      for (let seed = 1; seed < 16; seed++)
        for (const m of offers(core, at(seed * 31, stage)))
          if (m.kind === 'flight') { n++; sum += m.rules!.zone / m.rules!.pace; }
      return sum / n;
    };
    expect(width(28)).toBeLessThan(width(3) * 0.65);
  }, 60_000);

  it('random sliders and a random hand do not get through', () => {
    let [tries, hits] = [0, 0];
    for (let seed = 1; seed < 9; seed++)
      for (const stage of [6, 15, 26]) {
        const m = offers(core, at(seed * 97, stage)).find((q): q is FlightMission => q.kind === 'flight')!;
        const d = dice(seed, stage);
        openFlight(core, m);
        for (let k = 0; k < 6; k++) {
          tries++;
          const burns = m.burns.map((b) => [d.in(b.t[0], b.t[1]), d.in(...b.fwd), b.up ? d.in(...b.up) : 0, b.out ? d.in(...b.out) : 0] as Burn);
          if (planFlight(core, m, burns).met) hits++;
        }
      }
    expect(hits / tries).toBeLessThan(0.1);
  }, 60_000);

  it('little fuel is less fuel, on Mars too, and a spare tank is worth something', () => {
    for (const stage of [12, 20, 28]) {
      const m = [...Array(60).keys()].map((k) => offers(core, at(k * 13 + 1, stage)).find((q): q is LandingMission => q.kind === 'landing' && q.body === 'mars' && q.voyage!.twists.includes('tank'))).find((q) => q)!;
      const plenty = { ...m, voyage: { ...m.voyage!, twists: m.voyage!.twists.filter((t) => t !== 'tank') } };
      const fuel = settle(core, m).fuel!;
      expect(fuel, `stage ${stage}`).toBeLessThan(settle(core, plenty).fuel! - 0.02);
      expect(settle(core, m, { ...NO_PERKS, tank: 2 }).fuel!).toBeGreaterThan(fuel);
    }

    const short = [...Array(40).keys()].map((k) => offers(core, at(k * 13 + 1, 22)).find((m): m is LandingMission => m.kind === 'landing' && m.voyage!.twists.includes('tank'))).filter((m) => !!m).slice(0, 3);
    expect(short.length).toBe(3);
    for (const m of short) expect(settle(core, m, { ...NO_PERKS, tank: 3 }).fuel!).toBeGreaterThanOrEqual(settle(core, m).fuel!);
  }, 60_000);
});

describe('true orbit: a run', () => {
  const m = { voyage: { stage: 1, family: 'raise', twists: [] } } as unknown as Mission;
  it('goes on, loses craft, and starts again from the last station', () => {
    let run = newRun(3);
    for (let s = 1; s <= 7; s++) {
      run = won(run, m, 3);
      expect(run.camp).toBe(s === 5);
      if (run.camp) run = fitted(run, 'hull');
    }
    expect(run.craft).toBe(4);
    for (let k = 0; k < 5; k++) run = lost(run);
    expect(run.craft).toBe(0);
    const back = again(run, 4);
    expect([back.stage, back.craft, back.perks.hull, starsIn(back)]).toEqual([lastCamp(8), 4, 1, 15]);
    expect(lastCamp(30)).toBe(26);
  });
  it('is kept in the save, and thrown out when it is broken', () => {
    const run = won(newRun(9), m, 2);
    expect(lost({ ...run, out: true })).toEqual({ ...run, craft: 2 });
    expect(readRun({ ...run, out: true })?.out).toBe(true);
    const kept = { stars: { raise: 3 }, best: { raise: 200 }, voyage: run, deep: 4 };
    expect(parseSave(JSON.stringify(kept))).toEqual(kept);
    expect(parseSave(JSON.stringify({ ...kept, deep: 99 })).deep).toBeUndefined();
    for (const bad of [{ stage: 99 }, { craft: -1 }, { perks: {} }, { last: 'x' }, { stars: [9] }, { seed: 'a' }]) expect(readRun({ ...run, ...bad })).toBeUndefined();
  });
  it('has every word in six languages', () => {
    const keys = (o: object, q = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${q}${k}.`) : [`${q}${k}${(String(v).match(/\{\w+\}/g) ?? []).sort().join('')}`]));
    const want = keys(VOYAGE.ko).sort();
    expect(Object.keys(VOYAGE).sort()).toEqual(['en', 'es', 'fr', 'ja', 'ko', 'zh']);
    for (const v of Object.values(VOYAGE)) {
      expect(keys(v).sort()).toEqual(want);
      for (const f of FAMILIES) expect(v.family[f][0]).toBeTruthy();
      for (const p of PERKS) expect(v.perk[p][1]).toBeTruthy();
      expect(Object.keys(v.place).sort()).toEqual(Object.keys(PLACES).sort());
    }
  });
});
