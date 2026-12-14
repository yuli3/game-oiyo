import { describe, expect, it } from 'vitest';
import { createWhalePainter, whaleBoardRect, type WhalePaintInput } from './WhaleCityCanvas';
import {
  WHALE_STAGE_COUNT, applyWhaleAction, meetWhaleWave, startWhaleRun, whaleDailyStage, whaleSolve, whaleStage, type WhaleWave,
} from '../../lib/games/whale-city';

const NAMES: Record<WhaleWave, string> = { breath: 'Breath', left: 'Roll left', right: 'Roll right', dive: 'Dive', deep: 'A very long deep dive name', spout: 'Spout' };

/** A 2D context that accepts every call and counts them: enough to run the painter without a browser. */
function stubContext() {
  const calls = { fill: 0, stroke: 0, text: 0, fonts: [] as string[], errors: [] as string[] };
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    createLinearGradient: (...args: number[]) => {
      if (args.some((v) => !Number.isFinite(v))) calls.errors.push(`bad linear gradient ${args.join(',')}`);
      return gradient;
    },
    createRadialGradient: (...args: number[]) => {
      if (args.some((v) => !Number.isFinite(v)) || args[2]! < 0 || args[5]! < 0) calls.errors.push(`bad gradient ${args.join(',')}`);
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
    set: (t, k: string, v) => { if (k === 'font') calls.fonts.push(String(v)); t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

function input(stageN: number, reducedMotion: boolean): WhalePaintInput {
  const stage = whaleStage(stageN);
  return { stage, run: startWhaleRun(stage), waveNames: NAMES, nextLabel: 'Next', selected: null, focusSlot: 4, pressedSlot: 2, reducedMotion };
}

describe('whale city canvas painter', () => {
  it('paints every stage through a whole solved voyage, with every effect, without errors', () => {
    for (let n = 1; n <= WHALE_STAGE_COUNT; n += 1) {
      const live = input(n, n % 2 === 0);
      const painter = createWhalePainter(() => live);
      painter.f.size = { w: 343, h: 343 };
      const { ctx, calls } = stubContext();
      let serial = 0;
      for (const action of whaleSolve(live.stage)!) {
        const from = action.t === 'm' ? live.run.pieces[action.id]!.slot : undefined;
        live.selected = action.t === 'm' || action.t === 'b' ? action.id : null;
        live.run = applyWhaleAction(live.stage, live.run, action)!;
        const kind = action.t === 'm' ? 'move' : action.t === 'b' ? 'brace' : action.t === 's' ? 'soothe' : 'wave';
        const slot = action.t === 'm' ? action.to : 4;
        painter.onEvent({ kind, slot, from, serial: ++serial });
        for (let k = 0; k < 20; k += 1) painter.frame(ctx, 16);
      }
      for (let k = 0; k < 120; k += 1) painter.frame(ctx, 16);
      expect(live.run.phase, live.stage.key).toBe('arrived');
      expect(calls.errors, live.stage.key).toEqual([]);
      // Three chart cards with a label each, every frame.
      expect(calls.text, live.stage.key).toBeGreaterThan(3);
      // Chart and HUD-like text on the board is never under 12 px.
      for (const font of calls.fonts) expect(Number(/(\d+)px/.exec(font)?.[1] ?? 99)).toBeGreaterThanOrEqual(12);
      expect(painter.f.particles).toHaveLength(0);
      expect(painter.f.rings).toHaveLength(0);
    }
  });

  it('paints a lost daily voyage (houses going under) and its effects settle', () => {
    const stage = whaleDailyStage('2026-12-14')!;
    const live: WhalePaintInput = { stage, run: startWhaleRun(stage), waveNames: NAMES, nextLabel: 'Next', selected: 0, focusSlot: null, pressedSlot: null, reducedMotion: false };
    const painter = createWhalePainter(() => live);
    painter.f.size = { w: 320, h: 300 };
    const { ctx, calls } = stubContext();
    let serial = 0;
    while (live.run.phase === 'sailing') {
      live.run = meetWhaleWave(stage, live.run);
      painter.onEvent({ kind: 'wave', slot: 4, serial: ++serial });
      for (let k = 0; k < 10; k += 1) painter.frame(ctx, 16);
    }
    painter.onEvent({ kind: 'deny', slot: 0, serial: ++serial });
    expect(live.run.phase).toBe('lost');
    expect(painter.f.particles.length).toBeGreaterThan(0);
    for (let k = 0; k < 200; k += 1) painter.frame(ctx, 16);
    expect(calls.errors).toEqual([]);
    expect(painter.f.particles).toHaveLength(0);
    expect(painter.f.rings).toHaveLength(0);
    expect(painter.f.sinking).toHaveLength(0);
  });

  it('under reduced motion, events leave nothing to animate and the board never shakes', () => {
    const live = input(6, true);
    const painter = createWhalePainter(() => live);
    painter.f.size = { w: 343, h: 343 };
    const { ctx } = stubContext();
    live.run = meetWhaleWave(live.stage, meetWhaleWave(live.stage, live.run));
    for (const kind of ['select', 'move', 'brace', 'soothe', 'deny', 'start', 'wave'] as const) painter.onEvent({ kind, slot: 3, from: 0, serial: 1 });
    expect(live.run.last?.hit.length).toBeGreaterThan(0);
    expect(painter.f.particles).toHaveLength(0);
    expect(painter.f.rings).toHaveLength(0);
    expect(painter.f.slide).toBeNull();
    expect(painter.f.wave).toBeNull();
    expect(painter.f.sinking).toHaveLength(0);
    expect(painter.f.shake.sample(16)).toEqual({ x: 0, y: 0 });
    painter.frame(ctx, 0);
    expect(painter.f.clock).toBe(0);
  });

  it('places the board where the grid overlay sits (left-1/8 right-1/8 top-5/16 bottom-1/16)', () => {
    expect(whaleBoardRect(320, 320)).toEqual({ x: 40, y: 100, w: 240, h: 200 });
  });

  it('skips painting while the board has no size', () => {
    const live = input(1, false);
    const painter = createWhalePainter(() => live);
    const { ctx, calls } = stubContext();
    painter.frame(ctx, 16);
    expect(calls.fill).toBe(0);
  });
});
