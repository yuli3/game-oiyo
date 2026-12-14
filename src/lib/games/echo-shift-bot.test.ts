import { describe, expect, it } from 'vitest';
import {
  ECHO_MOVES, ECHO_STAGE_COUNT, advanceEcho, echoDailyStage, echoSolve, echoStage, echoStars, startEchoRun,
  type EchoFloor, type EchoMove, type EchoRun,
} from './echo-shift';

// Bot proof (indie bar 8, "Bot clear" CI gate): a bot that sees the whole floor clears every floor through the same
// rule functions the page uses (advanceEcho), with all three stars, and a player pressing at random fails.

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function play(floor: EchoFloor, plan: readonly EchoMove[]): EchoRun {
  let run = startEchoRun(floor);
  for (const m of plan) {
    const next = advanceEcho(floor, run, m);
    expect(next, `${floor.key} ${m} at turn ${run.turn}`).not.toBe(run);
    run = next;
  }
  return run;
}

function playRandom(floor: EchoFloor, rand: () => number, moves: readonly EchoMove[] = ECHO_MOVES): EchoRun {
  let run = startEchoRun(floor);
  while (run.phase === 'playing') run = advanceEcho(floor, run, moves[Math.floor(rand() * moves.length)]!);
  return run;
}

describe('echo shift bot proof', () => {
  const floors = Array.from({ length: ECHO_STAGE_COUNT }, (_, i) => echoStage(i + 1));

  it('a bot clears every floor with three stars through the same rule functions', () => {
    for (const f of floors) {
      const plan = echoSolve(f);
      expect(plan, f.key).not.toBeNull();
      const run = play(f, plan!);
      expect(run.phase, f.key).toBe('escaped');
      expect(run.heard, f.key).toBe(0);
      expect(run.turn, f.key).toBe(f.best);
      expect(echoStars(f, run), f.key).toBe(3);
    }
  });

  it('random play fails on every floor, and almost always overall', () => {
    const rand = mulberry(20261214);
    let fails = 0;
    let total = 0;
    for (const f of floors) {
      let floorFails = 0;
      for (let k = 0; k < 150; k += 1) {
        const run = playRandom(f, rand);
        if (run.phase !== 'escaped') floorFails += 1;
      }
      expect(floorFails, f.key).toBeGreaterThan(135);
      fails += floorFails;
      total += 150;
    }
    expect(fails / total).toBeGreaterThan(0.97);
  });

  it('a silent wanderer (random steps, never a pulse) also fails almost always, mostly out of turns', () => {
    const rand = mulberry(7);
    const out = { escaped: 0, caught: 0, expired: 0, playing: 0 };
    for (const f of floors) for (let k = 0; k < 60; k += 1) out[playRandom(f, rand, ['u', 'd', 'l', 'r', 'w']).phase] += 1;
    const total = floors.length * 60;
    expect(out.escaped / total).toBeLessThan(0.05);
    expect(out.expired).toBeGreaterThan(out.caught * 0.5);
  });

  it('the hunters guard the way: walking the shortest route while pulsing loud gets you caught on most floors', () => {
    let caught = 0;
    for (const f of floors) {
      const plan = echoSolve(f)!;
      let run = startEchoRun(f);
      for (const m of plan) {
        run = advanceEcho(f, run, 'L');
        if (run.phase !== 'playing') break;
        run = advanceEcho(f, run, m);
        if (run.phase !== 'playing') break;
      }
      if (run.phase === 'caught' || run.phase === 'expired') caught += 1;
    }
    expect(caught).toBeGreaterThanOrEqual(Math.ceil(floors.length * 0.6));
  });

  it('builds a daily from a local date, the same for everyone, and a bot clears a month of them', () => {
    expect(echoDailyStage('2026-13-01')).toBeNull();
    expect(echoDailyStage('20261214')).toBeNull();
    const a = echoDailyStage('2026-12-14')!;
    expect(echoDailyStage('2026-12-14')).toEqual(a);
    expect(a.key).toBe('d2026-12-14');
    for (let d = 1; d <= 31; d += 1) {
      const f = echoDailyStage(`2027-01-${String(d).padStart(2, '0')}`)!;
      expect(f.hunters.length, f.key).toBe(3);
      expect(f.tiles.includes(2), f.key).toBe(true);
      const run = play(f, echoSolve(f)!);
      expect(run.phase, f.key).toBe('escaped');
      expect(echoStars(f, run), f.key).toBe(3);
    }
  });
});
