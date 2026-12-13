import { describe, expect, it } from 'vitest';
import { createLivingPainter, type LivingBoardEventKind, type LivingPaintInput } from './LivingMazeCanvas';
import { LIVING_STAGE_COUNT, applyLivingAction, livingDailyStage, livingSolve, livingStage, startLivingRun, type LivingRun } from '../../lib/games/living-maze';

/** A 2D context that accepts every call and counts them: enough to run the painter without a browser. */
function stubContext() {
  const calls = { fill: 0, fillRect: 0, stroke: 0, errors: [] as string[] };
  const gradient = { addColorStop: (o: number, c: string) => { if (!(o >= 0 && o <= 1) || /NaN|undefined/.test(c)) calls.errors.push(`bad stop ${o} ${c}`); } };
  const target: Record<string, unknown> = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    createLinearGradient: (...args: number[]) => { if (args.some((v) => !Number.isFinite(v))) calls.errors.push('bad linear gradient'); return gradient; },
    createRadialGradient: (...args: number[]) => {
      if (args.some((v) => !Number.isFinite(v)) || args[2]! < 0 || args[5]! < 0) calls.errors.push(`bad radial gradient ${args.join(',')}`);
      return gradient;
    },
    fill: () => { calls.fill += 1; },
    fillRect: () => { calls.fillRect += 1; },
    stroke: () => { calls.stroke += 1; },
    ellipse: (...args: number[]) => { if (args.slice(2, 4).some((v) => v < 0)) calls.errors.push('negative ellipse radius'); },
    arc: (...args: number[]) => { if (args[2]! < 0) calls.errors.push('negative arc radius'); },
  };
  const ctx = new Proxy(target, {
    get: (t, k: string) => (k in t ? t[k] : () => undefined),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

function kindOf(prev: LivingRun, next: LivingRun): LivingBoardEventKind {
  if (next.phase === 'won') return 'clear';
  if (next.phase === 'lost') return 'fail';
  const k = next.event.kind;
  if (k === 'won' || k === 'stress' || k === 'time' || k === 'start') return 'move';
  return k === 'open' && next.x !== prev.x ? 'move' : k;
}

describe('living maze canvas painter', () => {
  it('paints every stage through a whole solved run, with every effect, without errors', () => {
    for (let i = 1; i <= LIVING_STAGE_COUNT; i += 1) {
      const stage = livingStage(i);
      let run = startLivingRun(stage);
      const input: LivingPaintInput = { stage, run, known: stage.gates.map((_, g) => g % 2 === 0), focus: { x: 1, y: 1 }, pressed: { x: 0, y: 0 }, target: 0, reducedMotion: i % 2 === 0 };
      const painter = createLivingPainter(() => input);
      painter.f.size = { w: 343, h: 343 };
      const { ctx, calls } = stubContext();
      let serial = 0;
      for (const action of livingSolve(stage)!) {
        const prev = run;
        run = applyLivingAction(stage, run, action);
        input.run = run;
        painter.onEvent({ kind: kindOf(prev, run), from: prev, to: run, opened: run.event.opened, slammed: run.event.slammed, gate: 0, serial: ++serial });
        for (let k = 0; k < 12; k += 1) painter.frame(ctx, 16);
      }
      for (let k = 0; k < 120; k += 1) painter.frame(ctx, 16);
      expect(run.phase).toBe('won');
      expect(calls.errors, stage.key).toEqual([]);
      expect(calls.fillRect, stage.key).toBeGreaterThan(49);
      expect(painter.f.slide).toBeNull();
      expect(painter.busy()).toBe(false);
    }
  });

  it('paints a lost daily run with shouts, slams and refusals, and its effects settle', () => {
    const stage = livingDailyStage('2026-12-14')!;
    let run = startLivingRun(stage);
    const input: LivingPaintInput = { stage, run, known: stage.gates.map(() => true), focus: null, pressed: null, target: -1, reducedMotion: false };
    const painter = createLivingPainter(() => input);
    painter.f.size = { w: 320, h: 320 };
    const { ctx, calls } = stubContext();
    for (const kind of ['refuse', 'shout', 'hush', 'observe', 'deny', 'moss'] as const) {
      painter.onEvent({ kind, from: run, to: run, opened: [0], slammed: [1], gate: 0, serial: 1 });
      painter.frame(ctx, 16);
    }
    run = applyLivingAction(stage, applyLivingAction(stage, run, { t: 's' }), { t: 's' });
    input.run = run;
    expect(run.phase).toBe('lost');
    painter.onEvent({ kind: 'fail', from: run, to: run, opened: [], slammed: [], gate: -1, serial: 2 });
    for (let k = 0; k < 200; k += 1) painter.frame(ctx, 16);
    expect(calls.errors).toEqual([]);
    expect(painter.f.particles).toHaveLength(0);
    expect(painter.f.rings).toHaveLength(0);
    painter.reset();
    expect(painter.f.close).toBeNull();
  });

  it('skips painting while the board has no size', () => {
    const stage = livingStage(1);
    const painter = createLivingPainter(() => ({ stage, run: startLivingRun(stage), known: [], focus: null, pressed: null, target: -1, reducedMotion: false }));
    const { ctx, calls } = stubContext();
    painter.frame(ctx, 16);
    expect(calls.fillRect).toBe(0);
  });
});
