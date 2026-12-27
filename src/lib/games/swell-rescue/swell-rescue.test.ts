import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { SWELL_COPY, type GameLocale } from './copy';
import { isUnlocked, nextStage, parseSave, readDaily, readRun, SAVE_KEY, withClear, writeDaily, writeRun, writeSave } from './save';
import { GRID, instantiateSim, S, type SwellSim } from './sim';
import { DAYS, KINDS, SEAS, setUp, stageOfDay, stages, starsFor, type Stage } from './stages';

/** Which way the bow points, 0 = +z toward +x. */
const yawOf = (s: Float32Array) => { const [x, y, z, w] = s.subarray(S.quat, S.quat + 4); return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); };
/** Wheel that brings the bow to a heading. */
const toward = (s: Float32Array, want: number, gain = 2) => { const off = Math.atan2(Math.sin(want - yawOf(s)), Math.cos(want - yawOf(s))); return Math.max(-1, Math.min(1, -off * gain)); };

const called = (id: string) => stages().find((s) => s.id === id)!;
let sim: SwellSim;
beforeAll(async () => { sim = await instantiateSim(readFileSync('public/games/swell-rescue/sim.wasm')); });

describe('the sea (C++)', () => {
  it('stands as high as its spectrum says', () => {
    for (const sea of SEAS) {
      sim.reset(sea.weather);
      const h = sim.displacement(0);
      let sum = 0, n = 0;
      for (let i = 1; i < h.length; i += 4) { sum += h[i] ** 2; n += 1; }
      expect(n).toBe(GRID[0] * GRID[0]);
      const ratio = (4 * Math.sqrt(sum / n)) / sim.significant();
      expect(ratio, sea.id).toBeGreaterThan(0.75);
      expect(ratio, sea.id).toBeLessThan(1.2);
    }
  });
  it('gets higher from sea to sea', () => {
    const heights = SEAS.map((s) => { sim.reset(s.weather); return sim.significant(); });
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
  });
  it('comes out the same every time from the same weather', () => {
    const run = () => { setUp(sim, stages()[8]); sim.auto(600); return [...sim.state.subarray(S.pos, S.pos + 3)]; };
    expect(run()).toEqual(run());
  });
});

describe('the boat (Rust)', () => {
  it('floats level at rest in the bay', () => {
    sim.reset({ ...SEAS[0].weather, wind: 1, swell: 0 });
    sim.boat(0, 0, 0); sim.rules(0, false);
    sim.step(0, 0, 900);
    expect(Math.abs(sim.state[S.pos + 1])).toBeLessThan(0.35);
    expect(Math.abs(sim.state[S.quat])).toBeLessThan(0.05);
    expect(Math.abs(sim.state[S.quat + 2])).toBeLessThan(0.05);
  });
  it('turns to starboard when told to, and comes to a stop', () => {
    sim.reset(SEAS[0].weather);
    sim.boat(0, 0, 0); sim.rules(0, false);
    sim.step(1, 0, 360);
    expect(sim.state[S.speed]).toBeGreaterThan(8);
    sim.step(1, 1, 120);
    expect(sim.state[S.quat + 1]).toBeLessThan(-0.1);
    sim.step(0, 0, 1500);
    expect(sim.state[S.speed]).toBeLessThan(2.5);
  });
});

describe('the calls', () => {
  it('are 24, six to a sea, and each sea asks for all six jobs', () => {
    const all = stages();
    expect(all).toHaveLength(24);
    expect(new Set(all.map((s) => s.id)).size).toBe(24);
    for (let c = 0; c < 4; c += 1) expect(all.filter((s) => s.chapter === c).map((s) => s.kind).sort()).toEqual([...KINDS].sort());
  });
  it('are lost if nobody goes', () => {
    const stage = stages()[1];
    setUp(sim, stage);
    sim.step(0, 0, Math.ceil(stage.warmth + 2) * 60);
    expect(sim.state[S.over]).toBe(2);
  }, 60_000);
});

describe('the storm punishes carelessness', () => {
  it('full throttle all the way never earns three stars in the typhoon', () => {
    for (const [id, gain] of [['eye-wall', 1], ['eye-wall', 2], ['eye-wall', 6]] as const) {
      const stage = called(id);
      const gates = stage.gates!;
      setUp(sim, stage);
      while (sim.state[S.over] === 0) {
        const s = sim.state, g = gates[Math.min(s[S.gate], gates.length - 1)];
        sim.step(1, toward(s, Math.atan2(g[0] - s[S.pos], g[1] - s[S.pos + 2]), gain), 6);
      }
      const s = sim.state;
      if (s[S.over] === 1) expect(starsFor(stage, s[S.seconds], s[S.health], s[S.ran]), id).toBeLessThan(3);
    }
  }, 120_000);
  it('lying side-on to the typhoon wrecks the boat, and to the bay does nothing', () => {
    const lie = (id: string) => {
      const stage = stages().find((s) => s.id === id)!;
      setUp(sim, stage, true);
      for (let t = 0; t < 2400 && sim.state[S.over] === 0; t += 1) sim.step(0.25, toward(sim.state, stage.weather.swellDir + Math.PI / 2), 6);
      return sim.state;
    };
    expect(lie('all-hands')[S.over]).toBe(2);
    expect(lie('eye-wall')[S.health]).toBeLessThan(60);
    expect(lie('first-light')[S.health]).toBe(100);
  }, 120_000);
  it('the side-wave warning comes in time, is true if nobody acts, and doing what it says halves the damage', () => {
    let warned = 0, struck = 0, foreseen = 0;
    const damage = [0, 0];
    for (const id of ['dark-water', 'eye-wall']) for (const course of [1.1, 3.3, 4.4]) for (const act of [0, 1]) {
      const stage = stages().find((s) => s.id === id)!;
      setUp(sim, stage, true);
      sim.boat(course * 37, course * 51, course);
      let on = 0, off = 9, hit = false;
      for (let t = 0; t < 600; t += 1) {
        const turn = sim.state[S.alarm];
        if (turn) { if (!on) { hit = false; if (!act) warned += 1; } on += 0.1; off = 0; } else { on = 0; off += 0.1; }
        if (act && turn) sim.step(0.7, sim.state[S.steady] ? 0 : -turn, 6); else sim.step(0.6, toward(sim.state, course), 6);
        for (const e of sim.events()) if (e.type === 'breaker') {
          damage[act] += e.value;
          if (act) continue;
          if (on > 1 || (!on && off < 1)) foreseen += e.value;
          if ((on || off < 1) && !hit) { hit = true; struck += 1; }
        }
      }
    }
    expect(warned).toBeGreaterThan(5);
    expect(struck / warned).toBeGreaterThan(0.7);
    expect(foreseen / damage[0]).toBeGreaterThan(0.7);
    expect(damage[1]).toBeLessThan(damage[0] * 0.5);
  }, 120_000);
  it('a kept run is taken up where it was, and one that does not fit is refused', () => {
    const tow = called('last-tow');
    for (const stage of ['last-tow', 'all-hands', 'lightning-strike', 'split-tanker', 'dark-water'].map(called)) {
      setUp(sim, stage);
      sim.auto(1800);
      const kept = JSON.parse(JSON.stringify(sim.save())) as number[], before = [...sim.state], souls = [...sim.souls];
      setUp(sim, stage);
      expect(sim.load(kept, stage.weather)).toBe(true);
      expect(Math.abs(sim.state[S.seconds] - before[S.seconds])).toBeLessThan(0.1);
      for (const k of [0, 1, 2]) expect(sim.state[S.pos + k]).toBeCloseTo(before[S.pos + k], 3);
      for (const k of [S.health, S.gate, S.hooked, S.left, S.toll, S.toll + 1, S.toll + 2, S.job, S.flames, S.flames + 1, S.flames + 2, S.hulk, S.oil, S.boom, S.drum, S.laying, S.closed, S.unseen]) expect(sim.state[k]).toBeCloseTo(before[k], 3);
      expect([...sim.souls].filter((_, i) => i % 8 === 3)).toEqual(souls.filter((_, i) => i % 8 === 3));
      sim.step(0, 0, 60);
      expect(sim.state[S.health]).toBeGreaterThan(before[S.health] - 25);
    }
    const kept = sim.save();
    setUp(sim, tow);
    expect(sim.load(kept, tow.weather)).toBe(false);
    expect(sim.load([], tow.weather)).toBe(false);
  }, 60_000);
  it('charging over somebody in the water is seen, and costs a star', () => {
    const stage = stages()[1];
    setUp(sim, stage);
    for (let t = 0; t < 400 && sim.state[S.ran] === 0; t += 1) sim.step(1, toward(sim.state, Math.atan2(sim.souls[0] - sim.state[S.pos], sim.souls[2] - sim.state[S.pos + 2])), 6);
    expect(sim.state[S.ran]).toBe(1);
    expect(sim.souls[4]).toBeLessThan(0.8);
    expect(starsFor(stage, 1, 100, 1)).toBe(2);
  });
});

describe('a fire', () => {
  const events = (stage: Stage, steps: number, drive: (t: number) => [number, number]) => {
    setUp(sim, stage);
    const seen: string[] = [];
    for (let t = 0; t < steps && sim.state[S.over] === 0; t += 1) { sim.step(...drive(t), 6); seen.push(...sim.events().map((e) => e.type)); }
    return seen;
  };
  it('goes out one seat at a time while the jet stays on it, and burns the boat through if nobody comes', () => {
    const stage = called('galley-fire');
    setUp(sim, stage);
    const left: number[] = [];
    while (!sim.auto(6)) for (const e of sim.events()) if (e.type === 'doused') left.push(e.value);
    for (const e of sim.events()) if (e.type === 'doused') left.push(e.value);
    expect(left).toEqual([2, 1, 0]);
    expect(sim.state[S.over]).toBe(1);
    expect(events(stage, (stage.burn + 5) * 10, () => [0, 0])).toContain('burnt');
    expect(sim.state[S.over]).toBe(2);
  }, 60_000);
  it('scorches a boat that comes too close', () => {
    const stage = called('galley-fire');
    let near = 99;
    events(stage, 600, () => { const s = sim.state, dx = s[S.towPos] - s[S.pos], dz = s[S.towPos + 2] - s[S.pos + 2]; near = Math.hypot(dx, dz); return [near > 45 ? 0.7 : near > 14 ? 0.15 : 0, toward(s, Math.atan2(dx, dz))]; });
    expect(sim.state[S.scorch]).toBeGreaterThan(1);
  }, 60_000);
});

describe('a spill', () => {
  const stage = () => called('spilled-oil');
  /** Go to the post at a crawl, then do something with the barrier. */
  const lay = (drive: (t: number) => [number, number]) => {
    setUp(sim, stage(), true);
    const [px, pz] = stage().spill!.post, seen: string[] = [];
    let t = 0;
    for (let i = 0; i < 2400 && !seen.some((e) => ['closed', 'torn', 'short', 'missed'].includes(e)); i += 1) {
      const s = sim.state, dx = px - s[S.pos], dz = pz - s[S.pos + 2];
      if (s[S.laying]) { sim.step(...drive(t), 6); t += 1; } else sim.step(Math.hypot(dx, dz) > 40 ? 0.6 : 0.3, toward(s, Math.atan2(dx, dz)), 6);
      seen.push(...sim.events().map((e) => e.type));
    }
    return seen;
  };
  it('tears the barrier if it is dragged out at full speed', () => expect(lay(() => [1, 0])).toContain('torn'), 60_000);
  it('runs out of barrier if nobody turns back', () => expect(lay(() => [0.2, 0])).toContain('short'), 60_000);
  it('does not count a ring that leaves oil outside', () => {
    const seen = lay(() => [0.4, 1]);
    expect(seen).not.toContain('closed');
    expect(sim.state[S.closed]).toBe(0);
  }, 60_000);
});

describe('a search', () => {
  const heard = (throttle: number) => {
    setUp(sim, called('morning-fog'), true);
    let n = 0, clear = 0;
    for (let t = 0; t < 200; t += 1) { sim.step(throttle, 1, 6); for (const e of sim.events()) if (e.type === 'heard') { n += 1; clear += sim.state[S.quiet]; } }
    return [n, clear];
  };
  it('gives a whistle only to a quiet boat, roughly from where the person is', () => {
    expect(heard(0.8)[1]).toBe(0);
    const [n, clear] = heard(0);
    expect(n).toBeGreaterThan(3);
    expect(clear).toBe(n);
    const s = sim.state, bearings = called('morning-fog').people!.map(([x, z]) => Math.atan2(x - s[S.pos], z - s[S.pos + 2]));
    expect(Math.min(...bearings.map((b) => Math.abs(b - s[S.earTo])))).toBeLessThan(0.35);
    expect(s[S.unseen]).toBe(2);
  }, 60_000);
  it('shows people once the boat is near', () => {
    const stage = called('morning-fog'), [x, z] = stage.people![0];
    setUp(sim, stage, true);
    const seen: string[] = [];
    for (let t = 0; t < 900 && !seen.includes('found'); t += 1) { const s = sim.state; sim.step(0.6, toward(s, Math.atan2(x - s[S.pos], z - s[S.pos + 2])), 6); seen.push(...sim.events().map((e) => e.type)); }
    expect(seen).toContain('found');
    expect(Math.hypot(x - sim.state[S.pos], z - sim.state[S.pos + 2])).toBeLessThan(55);
  }, 60_000);
});

describe('the call of the day', () => {
  it('is another job every day for eight weeks, then starts over', () => {
    expect(DAYS).toHaveLength(56);
    const kinds = DAYS.map((d) => stages()[d[0]].kind);
    for (let i = 1; i < kinds.length; i += 1) expect(kinds[i], `day ${i}`).not.toBe(kinds[i - 1]);
    expect(new Set(kinds).size).toBe(6);
    expect(stageOfDay(56 + 3, 'x')).toEqual(stageOfDay(3, 'x'));
    expect(stageOfDay(-1, 'x')).toEqual(stageOfDay(55, 'x'));
    expect(stages().every((s) => !s.daily)).toBe(true);
  });
  it('can be done with three stars', () => {
    for (const day of [1, 20, 41]) {
      const stage = stageOfDay(day, 'x');
      setUp(sim, stage);
      let r = 0;
      for (let t = 0; t < stage.limit + 1 && !r; t += 1) r = sim.auto(60);
      expect(r, `day ${day}`).toBe(1);
      expect(starsFor(stage, sim.state[S.seconds], sim.state[S.health], sim.state[S.ran]), `day ${day}`).toBe(3);
    }
  }, 120_000);
  it('keeps the best of that date only', () => {
    let kept: string | null = null;
    const store = { getItem: () => kept, setItem: (_: string, v: string) => { kept = v; } };
    writeDaily({ date: '2026-12-26', seconds: 80, stars: 2 }, store);
    expect(writeDaily({ date: '2026-12-26', seconds: 90, stars: 3 }, store)).toEqual({ date: '2026-12-26', seconds: 80, stars: 3 });
    expect(readDaily('2026-12-27', store)).toBeNull();
    kept = '{"date":"2026-12-26","seconds":"x"}';
    expect(readDaily('2026-12-26', store)).toBeNull();
    kept = 'junk';
    expect(readDaily('2026-12-26', store)).toBeNull();
  });
});

describe('progress', () => {
  const ids = stages().map((s) => s.id);
  it('opens a whole sea at once, and the next one after two calls', () => {
    let save = parseSave(null);
    expect(nextStage(save)).toBe(0);
    expect(ids.map((_, i) => isUnlocked(save, i)).filter(Boolean)).toHaveLength(6);
    save = withClear(save, ids[0], 2, 50);
    expect(nextStage(save)).toBe(1);
    expect(isUnlocked(save, 6)).toBe(false);
    save = withClear(save, ids[4], 1, 50);
    expect(isUnlocked(save, 6)).toBe(true);
    expect(isUnlocked(save, 11)).toBe(true);
    expect(isUnlocked(save, 12)).toBe(false);
    // Whoever got somewhere under the old rules keeps it.
    expect(isUnlocked(withClear(parseSave(null), ids[19], 1, 50), 18)).toBe(true);
  });
  it('keeps the best of stars and time, and survives rubbish', () => {
    let kept = '';
    const save = withClear(withClear(parseSave(null), ids[0], 3, 40), ids[0], 1, 90);
    writeSave(save, { getItem: () => null, setItem: (k, v) => { expect(k).toBe(SAVE_KEY); kept = v; } });
    expect(parseSave(kept)).toEqual({ stars: { [ids[0]]: 3 }, best: { [ids[0]]: 40 } });
    expect(parseSave('{"stars":{"first-light":9,"nope":3},"best":{"first-light":"x"}}')).toEqual({ stars: {}, best: {} });
    expect(parseSave('not json')).toEqual({ stars: {}, best: {} });
  });
  it('hands back a kept run only for a call that is open, and forgets it when told', () => {
    let kept: string | null = null;
    const store = { getItem: () => kept, setItem: (_: string, v: string) => { kept = v; } };
    const save = parseSave(null);
    writeRun({ id: ids[0], run: [1, 2] }, store);
    expect(readRun(save, store)).toEqual({ id: ids[0], run: [1, 2] });
    writeRun({ id: ids[9], run: [1, 2] }, store);
    expect(readRun(save, store)).toBeNull();
    kept = '{"id":"first-light","run":["x"]}';
    expect(readRun(save, store)).toBeNull();
    writeRun(null, store);
    expect(readRun(save, store)).toBeNull();
  });
});

describe('words', () => {
  it('cover every call and sea in six languages, with the same blanks', () => {
    const blanks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    const en = SWELL_COPY.en;
    for (const lang of Object.keys(SWELL_COPY) as GameLocale[]) {
      const c = SWELL_COPY[lang];
      expect(Object.keys(c).sort(), lang).toEqual(Object.keys(en).sort());
      expect(Object.keys(c.stage), lang).toEqual(ids());
      for (const [k, v] of Object.entries(en)) if (typeof v === 'string') expect(blanks(c[k as 'title']), `${lang}.${k}`).toBe(blanks(v));
      expect(c.beaufort, lang).toHaveLength(13);
    }
  });
  const ids = () => stages().map((s) => s.id);
});
