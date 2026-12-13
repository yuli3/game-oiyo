import { describe, expect, it } from 'vitest';
import { createGardenPainter, drawFlower, popScale, type GardenPaintInput } from './OrbitGardenerCanvas';
import { GARDEN_STAGE_COUNT, emptyPlan, gardenDailyStage, gardenStage, launchGarden, plantFlower, solveGarden, type GardenPlan } from '../../lib/games/orbit-gardener';

/** A 2D context that accepts every call and counts them: enough to run the painter without a browser. */
function stubContext() {
  const calls = { fill: 0, stroke: 0, text: 0, errors: [] as string[] };
  const gradient = { addColorStop: () => undefined };
  const radial = (...args: number[]) => {
    if (args.some((v) => !Number.isFinite(v)) || args[2]! < 0 || args[5]! < 0) calls.errors.push(`bad gradient ${args.join(',')}`);
    return gradient;
  };
  const target: Record<string, unknown> = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    createLinearGradient: () => gradient,
    createRadialGradient: radial,
    fill: () => { calls.fill += 1; },
    stroke: () => { calls.stroke += 1; },
    fillText: () => { calls.text += 1; },
    ellipse: (...args: number[]) => { if (args.slice(2, 4).some((v) => !(v >= 0))) calls.errors.push('negative ellipse radius'); },
    arc: (...args: number[]) => { if (!(args[2]! >= 0)) calls.errors.push('negative arc radius'); },
  };
  const ctx = new Proxy(target, {
    get: (t, k: string) => (k in t ? t[k] : () => undefined),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('orbit gardener canvas painter', () => {
  it('never hands the canvas a negative radius while a flower pops in (the lost build threw here)', () => {
    const { ctx, calls } = stubContext();
    for (let k = 0; k <= 1.2; k += 0.01) drawFlower(ctx, 10, 10, 4, popScale(k), '#fff', '#000');
    drawFlower(ctx, 10, 10, 4, -0.5, '#fff', '#000');
    drawFlower(ctx, 10, 10, 4, NaN, '#fff', '#000');
    drawFlower(ctx, 10, 10, 0, 1, '#fff', '#000');
    expect(popScale(0)).toBeLessThanOrEqual(0);
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => popScale(i / 50)))).toBeGreaterThan(1);
    expect(popScale(1)).toBe(1);
    expect(calls.errors).toEqual([]);
  });

  it('paints every stage through planting, a whole run and the harvest, with every effect, without errors', () => {
    for (let i = 1; i <= GARDEN_STAGE_COUNT; i += 1) {
      const stage = gardenStage(i);
      const target = solveGarden(stage)!;
      const input: GardenPaintInput = { stage, plan: emptyPlan(stage), day: 0, phase: 'planning', outcome: null, selected: 0, names: ['Moss', 'Tide', 'Dune'], reducedMotion: i % 2 === 0 };
      const painter = createGardenPainter(() => input);
      painter.f.size = { w: 343, h: 309 };
      const { ctx, calls } = stubContext();
      let serial = 0;
      target.forEach((n, w) => {
        for (let k = 0; k < n; k += 1) {
          input.plan = plantFlower(stage, input.plan, w);
          input.selected = w;
          painter.onEvent({ kind: 'plant', worlds: [w], serial: ++serial });
          for (let f = 0; f < 6; f += 1) painter.frame(ctx, 16);
        }
      });
      const outcome = launchGarden(stage, input.plan);
      input.outcome = outcome;
      input.phase = 'running';
      painter.onEvent({ kind: 'launch', worlds: [], serial: ++serial });
      for (let d = 0; d <= stage.days; d += 2) { input.day = d; painter.frame(ctx, 16); }
      painter.onEvent({ kind: 'pass', worlds: [0, 1], serial: ++serial });
      input.phase = 'over';
      painter.onEvent({ kind: 'harvest', worlds: [0, 1, 2], serial: ++serial });
      for (let k = 0; k < 150; k += 1) painter.frame(ctx, 16);
      expect(outcome.fate, stage.key).toBe('harvest');
      expect(calls.errors, stage.key).toEqual([]);
      expect(calls.text, stage.key).toBeGreaterThan(3);
      expect(painter.busy(), stage.key).toBe(false);
    }
  });

  it('paints every kind of failure on a daily and its effects settle', () => {
    const stage = gardenDailyStage('2026-12-14')!;
    const { ctx, calls } = stubContext();
    for (const kind of ['collision', 'withered', 'scorched', 'struck', 'deny', 'prune', 'select'] as const) {
      const plan: GardenPlan = [stage.worlds[0]!.cap, 0, 0];
      const input: GardenPaintInput = { stage, plan, day: 12, phase: 'over', outcome: { fate: 'collision', day: 12, culprits: [0, 1], pass: 0, passes: [] }, selected: 1, names: ['A very long planet name', 'B', 'C'], reducedMotion: false };
      const painter = createGardenPainter(() => input);
      painter.f.size = { w: 343, h: 309 };
      painter.onEvent({ kind, worlds: [0, 1], serial: 1 });
      for (let k = 0; k < 200; k += 1) painter.frame(ctx, 16);
      expect(painter.f.particles, kind).toHaveLength(0);
      expect(painter.f.rings, kind).toHaveLength(0);
    }
    expect(calls.errors).toEqual([]);
  });

  it('finds the planet under a tap and skips painting while the board has no size', () => {
    const stage = gardenStage(1);
    const input: GardenPaintInput = { stage, plan: [2, 2, 2], day: 0, phase: 'planning', outcome: null, selected: 0, names: [], reducedMotion: false };
    const painter = createGardenPainter(() => input);
    const { ctx, calls } = stubContext();
    painter.frame(ctx, 16);
    expect(calls.fill).toBe(0);
    painter.f.size = { w: 343, h: 309 };
    // Stage 1's inner planet starts at angle 0: to the right of the sun.
    const k = 309 / 2 / (184 + 12 + 6);
    expect(painter.hit(343 / 2 + 68 * k, 309 / 2)).toBe(0);
    expect(painter.hit(343 / 2, 309 / 2)).toBe(-1);
  });
});
