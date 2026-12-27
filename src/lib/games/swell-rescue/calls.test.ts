import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FULL_WATCH, kindOf, makeCall, prove, redraw } from './calls';
import reserve from './reserve.json';
import { fromReserve, Scout, stageFrom, type Found } from './scout';
import { instantiateSim, S, type SwellSim } from './sim';
import { KINDS, lateCall, setUp, stages, type Stage } from './stages';
import { afterLoss, afterWin, CHANCES, fit, FITS, gearOf, newWatch, readWatch, withFits, writeWatch, writeWatchBest, type Watch } from './watch';

let sim: SwellSim;
beforeAll(async () => { sim = await instantiateSim(readFileSync('public/games/swell-rescue/sim.wasm')); });
const flat = { harm: 1, thrust: 1, hands: 1, hose: 1, rope: 1 };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('calls drawn from a number', () => {
  const batch = (level: number) => Array.from({ length: 120 }, (_, i) => makeCall(level, 5000 + i * 13));
  it('are the same from the same number and different from another', () => {
    expect(makeCall(12, 77)).toEqual(makeCall(12, 77));
    expect(new Set(batch(12).map((s) => JSON.stringify([s.gates, s.people, s.rafts, s.tow, s.spill]))).size).toBe(120);
    expect(new Set(batch(12).map((s) => s.kind)).size).toBe(6);
    expect(makeCall(12, 77).kind).toBe(kindOf(77));
  });
  it('get harder from call to call: more wind, bigger swell, less time to spare, more twists', () => {
    const at = [1, 8, 15, 22, 30].map((n) => { const b = batch(n); return [mean(b.map((s) => s.weather.wind)), mean(b.map((s) => s.weather.swell)), -mean(b.map((s) => s.limit)), mean(b.map((s) => s.twists!.length))]; });
    for (let i = 1; i < at.length; i += 1) for (const k of [0, 1, 2, 3]) expect(at[i][k], `${i} ${k}`).toBeGreaterThan(at[i - 1][k]);
    expect(mean(batch(45).map((s) => s.limit))).toBeLessThan(mean(batch(30).map((s) => s.limit)));
  });
  it('always give the job something to do, clear of the rocks', () => {
    for (const level of [1, 10, 20, 30]) for (const s of batch(level)) {
      const marks = [...(s.gates ?? []), ...(s.people ?? []), ...(s.rafts ?? []), ...(s.home ? [s.home] : []), ...(s.late ? [s.late] : [])];
      if (s.kind === 'run') expect(s.gates!.length).toBeGreaterThan(2);
      if (s.kind === 'rescue' || s.kind === 'search') expect((s.people?.length ?? 0) + (s.rafts?.length ?? 0)).toBeGreaterThan(0);
      if (s.kind === 'fire' || s.kind === 'tow') expect(s.tow).toBeDefined();
      for (const [x, z, r] of s.rocks ?? []) for (const m of marks) expect(Math.hypot(x - m[0], z - m[1]) - r, `${level} ${s.drawn}`).toBeGreaterThan(24);
    }
  });
  it('move everything in a stage, and keep what it asks for', () => {
    for (let i = 0; i < 24; i += 1) {
      const a = stages()[i], b = redraw(i, 321 + i);
      expect([b.id, b.kind, b.index]).toEqual([a.id, a.kind, a.index]);
      expect(b.people?.length).toBe(a.people?.length);
      expect([b.gates, b.people, b.rafts, b.tow, b.spill]).not.toEqual([a.gates, a.people, a.rafts, a.tow, a.spill]);
      expect(b.weather.seed).not.toBe(a.weather.seed);
    }
  });
});

describe('the reserve', () => {
  const sail = (stage: Stage) => {
    setUp(sim, stage);
    let r = 0, late = false;
    for (let t = 0; t < stage.limit + 1 && !r; t += 1) { r = sim.auto(60); late ||= lateCall(sim, stage); }
    return [r, sim.state[S.ran], sim.state[S.health] > 45];
  };
  it('has every job for all thirty calls and four layouts of all stages', () => {
    expect(reserve.calls).toHaveLength(FULL_WATCH);
    for (const row of reserve.calls) expect(row.map(([seed]) => kindOf(seed))).toEqual([...KINDS]);
    expect(reserve.stages).toHaveLength(24);
    for (const row of reserve.stages) expect(new Set(row.map(([seed]) => seed)).size).toBe(4);
  });
  // A sample across jobs and levels; scripts/swell-rescue/reserve.ts tried them all.
  it.each([1, 7, 14, 21, 26, 30])('call %i can be done inside the clock and the cold', (level) => {
    const kind = level % 6;
    expect(sail(stageFrom({ level, not: [] }, reserve.calls[level - 1][kind] as unknown as Found))).toEqual([1, 0, true]);
  }, 120_000);
  it.each([2, 9, 23])('new layout of stage %i can be done', (stage) => {
    expect(sail(stageFrom({ stage }, reserve.stages[stage][1] as unknown as Found))).toEqual([1, 0, true]);
  }, 120_000);
  it('somebody reported late has to be fetched too', () => {
    const [level, found] = reserve.calls.flatMap((row, i) => row.map((f) => [i + 1, f as unknown as Found] as const)).find(([n, f]) => makeCall(n, f[0]).late)!;
    const stage = makeCall(level, ...found), first = (stage.people?.length ?? 0) + (stage.rafts?.length ?? 0);
    expect(sail(stage)).toEqual([1, 0, true]);
    expect([sim.state[S.souls], sim.state[S.left]]).toEqual([first + 1, 0]);
    expect(lateCall(sim, stage)).toBe(false);
  }, 120_000);
  it('a call left half way is taken up where it was, with somebody reported late too', () => {
    const [level, found] = reserve.calls.flatMap((row, i) => row.map((f) => [i + 1, f as unknown as Found] as const)).find(([n, f]) => makeCall(n, f[0]).late)!;
    const stage = makeCall(level, ...found);
    setUp(sim, stage);
    let steps = 0;
    while (!lateCall(sim, stage) && steps < 30_000) { sim.auto(5); steps += 5; }
    const run = sim.save(), hull = sim.state[S.health];
    setUp(sim, stage);
    expect(sim.load(run, stage.weather)).toBe(false);
    sim.soul(stage.late![0], stage.late![1], false, stage.warmth);
    expect(sim.load(run, stage.weather)).toBe(true);
    expect([sim.state[S.left], sim.state[S.health]]).toEqual([1, hull]);
  }, 60_000);
  it('passes over the jobs just done and the call just played', () => {
    for (let i = 0; i < 60; i += 1) {
      const [seed] = fromReserve({ level: 40, not: ['run', 'fire'] }, reserve.calls[29][1][0]);
      expect(['run', 'fire', 'rescue']).not.toContain(kindOf(seed));
    }
  });
});

describe('the scout', () => {
  it('hands over what the worker found, once, and something from the reserve otherwise', () => {
    const asked: string[] = [];
    const hands = { postMessage: (m: { key: string }) => { asked.push(m.key); }, terminate: () => {}, onmessage: null as ((e: MessageEvent) => void) | null, onerror: null };
    const scout = new Scout(() => hands);
    scout.want({ level: 3, not: [] }); scout.want({ level: 3, not: [] });
    expect(asked).toEqual(['call 3']);
    hands.onmessage!({ data: { key: 'call 3', found: [4242, 61] } } as MessageEvent);
    expect(scout.take({ level: 3, not: [] })).toEqual([4242, 61]);
    expect(reserve.calls[2].map((f) => f[0])).toContain(scout.take({ level: 3, not: [] })[0]);
    hands.onmessage!({ data: { key: 'call 3', found: [4242, 61] } } as MessageEvent);
    expect(scout.take({ level: 3, not: [kindOf(4242)] })).not.toEqual([4242, 61]);
    expect(new Scout(() => { throw new Error('no workers'); }).take({ stage: 5 })).toHaveLength(2);
  });
  it('turns down a call the autopilot cannot finish', () => {
    const far: Stage = { ...makeCall(1, 1), kind: 'run', gates: [[0, 9000]], people: undefined, rafts: undefined, tow: undefined, spill: undefined, home: undefined, rocks: undefined, late: undefined };
    let step = prove(sim, far).next();
    const trial = prove(sim, far);
    do step = trial.next(); while (!step.done);
    expect(step.value).toBeNull();
  }, 60_000);
});

describe('the endless watch', () => {
  it('carries the hull over, mends more after a quick call, and offers three things to fit', () => {
    const w = afterWin(newWatch(), 'fire', 40, true, () => 0.5);
    expect([w.done, w.hull, w.past, w.call]).toEqual([1, 60, ['fire'], null]);
    expect(new Set(w.offer).size).toBe(3);
    expect(afterWin(newWatch(), 'run', 40, false).offer).toContain('repair');
    expect(afterWin(newWatch(), 'run', 100, true).offer).not.toContain('spare');
  });
  it('fits only what was offered, and never more than the boat carries', () => {
    let w: Watch = { ...newWatch(), hull: 50, offer: ['repair', 'armour', 'net'] };
    expect(fit(w, 'engine')).toBe(w);
    expect(fit(w, 'repair').hull).toBe(95);
    for (let i = 0; i < 40; i += 1) { w = afterWin(w, 'run', 90, true); if (w.offer) w = fit(w, w.offer.find((f) => f !== 'repair' && f !== 'spare') ?? w.offer[0]); }
    expect(w.fits).toEqual({ engine: 3, armour: 3, net: 3, blanket: 3, pump: 2, rope: 2 });
    expect(w.offer).toBeNull();
    expect(gearOf(w).harm).toBeCloseTo(0.512);
  });
  it('ends with the third lost call', () => {
    let w = newWatch();
    for (let i = 0; i < CHANCES; i += 1) w = afterLoss({ ...w, hull: 3 }, 'tow');
    expect([w.chances, w.hull, w.done]).toEqual([0, 75, 0]);
  });
  it('comes back after a reload, and rubbish does not', () => {
    let kept: string | null = null;
    const store = { getItem: () => kept, setItem: (_: string, v: string) => { kept = v; } };
    const w: Watch = { done: 6, hull: 63, chances: 2, fits: { net: 2 }, past: ['tow', 'run'], call: [99, 80.5], offer: ['repair', 'net', 'pump'], run: [1.5, 2], record: true };
    writeWatch(w, store);
    expect(readWatch(store)).toEqual(w);
    for (const bad of ['junk', 'null', '{"done":-1}', '{"done":2,"hull":500,"chances":2}']) { kept = bad; expect(readWatch(store)).toBeNull(); }
    kept = '{"done":2,"hull":50,"chances":2,"fits":{"net":9,"x":1},"past":["no"],"call":["a",1],"offer":["zz"]}';
    expect(readWatch(store)).toEqual({ done: 2, hull: 50, chances: 2, fits: {}, past: [], call: null, offer: null, run: null, record: false });
    kept = null;
    expect(writeWatchBest(4, store)).toBe(4);
    expect(writeWatchBest(2, store)).toBe(4);
  });
  it('knows every fitting', () => expect(FITS).toHaveLength(8));
});

describe('fittings in the core (Rust)', () => {
  const boat = (gear: Partial<typeof flat>, hull = 100) => { sim.reset({ ...stages()[0].weather, wind: 1, swell: 0 }); sim.boat(0, 0, 0); sim.gear(hull, { ...flat, ...gear }); sim.rules(0, true); };
  it('a stronger engine is faster, a tougher hull loses less, and the hull starts where it was left', () => {
    const speed = (thrust: number) => { boat({ thrust }); sim.step(1, 0, 900); return sim.state[S.speed]; };
    expect(speed(1.54) / speed(1)).toBeGreaterThan(1.1);
    const crash = (harm: number) => { boat({ harm }, 80); sim.rock(0, 60, 12); sim.gate(0, -900, 0, 14); expect(sim.state[S.health]).toBe(80); sim.step(1, 0, 500); return 80 - sim.state[S.health]; };
    const plain = crash(1);
    expect(plain).toBeGreaterThan(5);
    expect(crash(0.5)).toBeCloseTo(plain / 2, 1);
  });
  it('better gloves pick people up at a speed that was too fast before, and blankets keep them warm longer', () => {
    const w = { ...newWatch(), fits: { net: 3, blanket: 2, rope: 1 } };
    const s = withFits(stages()[1], w);
    expect(s.warmth).toBeGreaterThan(stages()[1].warmth * 1.3);
    expect(withFits(stages()[3], w).spill!.boom).toBeGreaterThan(430);
    setUp(sim, s);
    sim.gear(100, gearOf(w));
    sim.step(0, 0, 6);
    expect(sim.state[S.nearMost]).toBeCloseTo(3 * 1.75);
  });
});
