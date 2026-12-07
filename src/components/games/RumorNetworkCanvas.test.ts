import { describe, expect, it } from 'vitest';
import { createRumorPainter, type RumorPaintInput } from './RumorNetworkCanvas';
import { RUMOR_STAGE_COUNT, applyRumorAction, rumorDailyStage, rumorSolve, rumorStage, sendRumor, startRumorRun, rumorChoices } from '../../lib/games/rumor-network';

/** A 2D context that accepts every call and counts them: enough to run the painter without a browser. */
function stubContext() {
  const calls = { fill: 0, stroke: 0, text: 0, errors: [] as string[] };
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    createLinearGradient: () => gradient,
    createRadialGradient: (...args: number[]) => {
      if (args.some((v) => !Number.isFinite(v) || v < 0 && args.indexOf(v) % 3 === 2)) calls.errors.push(`bad gradient ${args.join(',')}`);
      return gradient;
    },
    fill: () => { calls.fill += 1; },
    stroke: () => { calls.stroke += 1; },
    fillText: () => { calls.text += 1; },
    ellipse: (...args: number[]) => { if (args.slice(2, 4).some((v) => v < 0)) calls.errors.push('negative ellipse radius'); },
    arc: (...args: number[]) => { if (args[2]! < 0) calls.errors.push('negative arc radius'); },
  };
  const ctx = new Proxy(target, {
    get: (t, k: string) => (k in t ? t[k] : () => undefined),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('rumor network canvas painter', () => {
  it('paints every stage through a whole solved run, with every effect, without errors', () => {
    for (let i = 1; i <= RUMOR_STAGE_COUNT; i += 1) {
      const stage = rumorStage(i);
      let run = startRumorRun(stage);
      const input: RumorPaintInput = { stage, run, names: stage.personas.map((p) => p), focusNode: 1, pressedNode: 1, reducedMotion: i % 2 === 0 };
      const painter = createRumorPainter(() => input);
      painter.f.size = { w: 343, h: 381 };
      const { ctx, calls } = stubContext();
      let serial = 0;
      for (const action of rumorSolve(stage)!) {
        const from = run.node;
        run = applyRumorAction(stage, run, action);
        input.run = run;
        const kind = action.t === 'c' ? 'check' : run.phase === 'won' ? 'clear' : 'warp';
        painter.onEvent({ kind, from, node: run.node, serial: ++serial });
        for (let k = 0; k < 30; k += 1) painter.frame(ctx, 16);
      }
      for (let k = 0; k < 120; k += 1) painter.frame(ctx, 16);
      expect(run.phase).toBe('won');
      expect(calls.errors, stage.key).toEqual([]);
      expect(calls.text, stage.key).toBeGreaterThan(stage.personas.length);
      expect(painter.f.note).toBeNull();
    }
  });

  it('paints a lost daily run and its effects settle', () => {
    const stage = rumorDailyStage('2026-12-08')!;
    let run = startRumorRun(stage);
    while (run.phase === 'playing') run = sendRumor(stage, run, rumorChoices(stage, run)[0]!);
    const input: RumorPaintInput = { stage, run, names: stage.personas.map(() => 'A very long name that will not fit'), focusNode: null, pressedNode: null, reducedMotion: false };
    const painter = createRumorPainter(() => input);
    painter.f.size = { w: 343, h: 381 };
    const { ctx, calls } = stubContext();
    painter.onEvent({ kind: run.phase === 'lost' ? 'fail' : 'clear', from: 0, node: run.node, serial: 1 });
    painter.onEvent({ kind: 'deny', from: 0, node: 0, serial: 2 });
    for (let k = 0; k < 200; k += 1) painter.frame(ctx, 16);
    expect(calls.errors).toEqual([]);
    expect(painter.f.particles).toHaveLength(0);
    expect(painter.f.rings).toHaveLength(0);
    painter.reset();
    expect(painter.f.note).toBeNull();
  });

  it('skips painting while the board has no size', () => {
    const stage = rumorStage(1);
    const painter = createRumorPainter(() => ({ stage, run: startRumorRun(stage), names: [], focusNode: null, pressedNode: null, reducedMotion: false }));
    const { ctx, calls } = stubContext();
    painter.frame(ctx, 16);
    expect(calls.fill).toBe(0);
  });
});
