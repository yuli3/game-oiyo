import { describe, expect, it } from 'vitest';
import { createEchoPainter, type EchoBoardEventKind, type EchoPaintInput } from './EchoShiftCanvas';
import { ECHO_STAGE_COUNT, advanceEcho, echoDailyStage, echoSolve, echoStage, startEchoRun, type EchoRun } from '../../lib/games/echo-shift';

/** A 2D context that accepts every call and counts them: enough to run the painter without a browser. */
function stubContext() {
  const calls = { fill: 0, fillRect: 0, stroke: 0, errors: [] as string[] };
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {
    createLinearGradient: () => gradient,
    createRadialGradient: (...args: number[]) => {
      if (args.some((v) => !Number.isFinite(v)) || args[2]! < 0 || args[5]! < 0) calls.errors.push(`bad gradient ${args.join(',')}`);
      return gradient;
    },
    fill: () => { calls.fill += 1; },
    fillRect: () => { calls.fillRect += 1; },
    stroke: () => { calls.stroke += 1; },
    ellipse: (...args: number[]) => { if (args.slice(2, 4).some((v) => v < 0)) calls.errors.push('negative ellipse radius'); },
    arc: (...args: number[]) => { if (!(args[2]! >= 0)) calls.errors.push('negative arc radius'); },
  };
  const ctx = new Proxy(target, {
    get: (t, k: string) => (k in t ? t[k] : () => undefined),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

function kindOf(prev: EchoRun, next: EchoRun): EchoBoardEventKind {
  if (next.phase !== 'playing') return next.phase;
  if (next.last.tookRelic) return 'relic';
  if (next.last.noise === 'soft' || next.last.noise === 'loud' || next.last.noise === 'glass') return next.last.noise;
  return next.last.bumped ? 'bump' : prev.player === next.player ? 'heard' : 'step';
}

describe('echo shift canvas painter', () => {
  it('paints every floor through a whole solved run, on a phone and with a mouse, without errors, and goes still', () => {
    for (let i = 1; i <= ECHO_STAGE_COUNT; i += 1) {
      const floor = echoStage(i);
      let run = startEchoRun(floor);
      const input: EchoPaintInput = { floor, run, minCell: i % 2 ? 44 : 28, focus: i % 3 === 0, pressedCell: floor.start, reducedMotion: i % 4 === 0 };
      const painter = createEchoPainter(() => input);
      painter.f.size = { w: 343, h: 343 };
      const { ctx, calls } = stubContext();
      let serial = 0;
      const plan = ['s', 'L', ...echoSolve(floor)!] as const;
      for (const m of plan) {
        const next = advanceEcho(floor, run, m);
        if (next.phase === 'caught') break;
        const event = { kind: kindOf(run, next), serial: ++serial, fromPlayer: run.player, fromHunters: run.hunters.map((h) => h.pos), heard: next.last.alerted > 0 };
        run = next;
        input.run = run;
        painter.onEvent(event);
        for (let k = 0; k < 20; k += 1) painter.frame(ctx, 16);
      }
      for (let k = 0; k < 120; k += 1) painter.frame(ctx, 16);
      expect(calls.errors, floor.key).toEqual([]);
      expect(calls.fillRect, floor.key).toBeGreaterThan(20);
      expect(painter.busy(), floor.key).toBe(false);
    }
  });

  it('keeps tiles at least 44 px on touch and pans the camera to keep the player on screen', () => {
    const floor = echoStage(15);
    let run = startEchoRun(floor);
    const input: EchoPaintInput = { floor, run, minCell: 44, focus: false, pressedCell: null, reducedMotion: true };
    const painter = createEchoPainter(() => input);
    painter.f.size = { w: 343, h: 343 };
    const { ctx } = stubContext();
    expect(painter.layout().cell).toBeGreaterThanOrEqual(44);
    for (const m of echoSolve(floor)!) {
      run = advanceEcho(floor, run, m);
      input.run = run;
      painter.frame(ctx, 16);
      const cell = painter.layout().cell;
      const px = (run.player % floor.w + 0.5) * cell - painter.f.cam!.x;
      const py = (Math.floor(run.player / floor.w) + 0.5) * cell - painter.f.cam!.y;
      expect(px).toBeGreaterThan(0);
      expect(px).toBeLessThan(343);
      expect(py).toBeGreaterThan(0);
      expect(py).toBeLessThan(343);
      expect(painter.cellAt(px, py)).toBe(run.player);
    }
    // With a mouse the whole floor fits.
    input.minCell = 20;
    expect(painter.layout().fitsX && painter.layout().fitsY).toBe(true);
  });

  it('with reduced motion an event needs no frames after the one draw', () => {
    const floor = echoDailyStage('2026-12-14')!;
    const run = advanceEcho(floor, startEchoRun(floor), 'L');
    const input: EchoPaintInput = { floor, run, minCell: 44, focus: false, pressedCell: null, reducedMotion: true };
    const painter = createEchoPainter(() => input);
    painter.f.size = { w: 343, h: 343 };
    painter.onEvent({ kind: 'loud', serial: 1, fromPlayer: floor.start, fromHunters: [], heard: true });
    painter.frame(stubContext().ctx, 16);
    expect(painter.busy()).toBe(false);
    expect(painter.f.rings).toHaveLength(0);
    // Motion on: the same event animates, then settles.
    input.reducedMotion = false;
    painter.onEvent({ kind: 'loud', serial: 2, fromPlayer: floor.start, fromHunters: [], heard: true });
    expect(painter.busy()).toBe(true);
    for (let k = 0; k < 100; k += 1) painter.frame(stubContext().ctx, 16);
    expect(painter.busy()).toBe(false);
  });

  it('skips painting while the board has no size', () => {
    const floor = echoStage(1);
    const painter = createEchoPainter(() => ({ floor, run: startEchoRun(floor), minCell: 44, focus: false, pressedCell: null, reducedMotion: false }));
    const { ctx, calls } = stubContext();
    painter.frame(ctx, 16);
    expect(calls.fillRect).toBe(0);
  });
});
