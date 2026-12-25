import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { SWELL_COPY, type GameLocale } from './copy';
import { isUnlocked, nextStage, parseSave, SAVE_KEY, withClear, writeSave } from './save';
import { GRID, instantiateSim, S, type SwellSim } from './sim';
import { SEAS, setUp, stages, starsFor } from './stages';

/** Which way the bow points, 0 = +z toward +x. */
const yawOf = (s: Float32Array) => { const [x, y, z, w] = s.subarray(S.quat, S.quat + 4); return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); };
/** Wheel that brings the bow to a heading. */
const toward = (s: Float32Array, want: number) => { const off = Math.atan2(Math.sin(want - yawOf(s)), Math.cos(want - yawOf(s))); return Math.max(-1, Math.min(1, -off * 2)); };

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
  it('are 24, six to a sea, each with its own id', () => {
    const all = stages();
    expect(all).toHaveLength(24);
    expect(new Set(all.map((s) => s.id)).size).toBe(24);
    for (let c = 0; c < 4; c += 1) expect(all.filter((s) => s.chapter === c)).toHaveLength(6);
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
    for (const id of ['eye-wall', 'blind-channel']) {
      const stage = stages().find((s) => s.id === id)!;
      const gates = stage.gates!;
      setUp(sim, stage);
      while (sim.state[S.over] === 0) {
        const s = sim.state, g = gates[Math.min(s[S.gate], gates.length - 1)];
        sim.step(1, toward(s, Math.atan2(g[0] - s[S.pos], g[1] - s[S.pos + 2])), 6);
      }
      const s = sim.state;
      if (s[S.over] === 1) expect(starsFor(stage, s[S.seconds], s[S.health], s[S.ran]), id).toBeLessThan(3);
    }
  }, 120_000);
  it('lying side-on to the typhoon wrecks the boat, and to the bay does nothing', () => {
    const lie = (i: number) => {
      const stage = stages().filter((s) => s.kind === 'run')[i];
      setUp(sim, stage, true);
      for (let t = 0; t < 2400 && sim.state[S.over] === 0; t += 1) sim.step(0.25, toward(sim.state, stage.weather.swellDir + Math.PI / 2), 6);
      return sim.state;
    };
    const storm = stages().filter((s) => s.kind === 'run').findIndex((s) => s.id === 'eye-wall');
    expect(lie(storm)[S.over]).toBe(2);
    expect(lie(0)[S.health]).toBe(100);
  }, 120_000);
  it('the side-wave warning is true if nobody acts, and turning to the wave halves the damage', () => {
    let warned = 0, struck = 0;
    const damage = [0, 0];
    for (const id of ['blind-channel', 'eye-wall']) for (const course of [1.1, 3.3, 4.4]) for (const act of [0, 1]) {
      const stage = stages().find((s) => s.id === id)!;
      setUp(sim, stage, true);
      sim.boat(course * 37, course * 51, course);
      let was = 0, since = 99;
      for (let t = 0; t < 600; t += 1) {
        const alarm = sim.state[S.alarm];
        if (alarm && !was) { since = 0; if (!act) warned += 1; }
        was = alarm;
        if (act && since < 4.5) sim.step(0.8, -alarm, 6); else sim.step(0.6, toward(sim.state, course), 6);
        since += 0.1;
        for (const e of sim.events()) if (e.type === 'breaker') {
          damage[act] += e.value;
          if (!act && since < 5.2) { struck += 1; since = 99; }
        }
      }
    }
    expect(warned).toBeGreaterThan(5);
    expect(struck / warned).toBeGreaterThan(0.7);
    expect(damage[1]).toBeLessThan(damage[0] * 0.6);
  }, 120_000);
  it('charging over somebody in the water is seen, and costs a star', () => {
    const stage = stages()[1];
    setUp(sim, stage);
    for (let t = 0; t < 400 && sim.state[S.ran] === 0; t += 1) sim.step(1, toward(sim.state, Math.atan2(sim.souls[0] - sim.state[S.pos], sim.souls[2] - sim.state[S.pos + 2])), 6);
    expect(sim.state[S.ran]).toBe(1);
    expect(sim.souls[4]).toBeLessThan(0.8);
    expect(starsFor(stage, 1, 100, 1)).toBe(2);
  });
});

describe('progress', () => {
  const ids = stages().map((s) => s.id);
  it('opens calls one after another, and the next sea after ten stars', () => {
    let save = parseSave(null);
    expect(nextStage(save)).toBe(0);
    expect(isUnlocked(save, 1)).toBe(false);
    save = withClear(save, ids[0], 2, 50);
    expect(nextStage(save)).toBe(1);
    for (const id of ids.slice(0, 4)) save = withClear(save, id, 3, 50);
    expect(isUnlocked(save, 5)).toBe(false);
    expect(isUnlocked(save, 6)).toBe(true);
  });
  it('keeps the best of stars and time, and survives rubbish', () => {
    let kept = '';
    const save = withClear(withClear(parseSave(null), ids[0], 3, 40), ids[0], 1, 90);
    writeSave(save, { getItem: () => null, setItem: (k, v) => { expect(k).toBe(SAVE_KEY); kept = v; } });
    expect(parseSave(kept)).toEqual({ stars: { [ids[0]]: 3 }, best: { [ids[0]]: 40 } });
    expect(parseSave('{"stars":{"first-light":9,"nope":3},"best":{"first-light":"x"}}')).toEqual({ stars: {}, best: {} });
    expect(parseSave('not json')).toEqual({ stars: {}, best: {} });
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
