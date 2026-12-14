import { describe, expect, it } from 'vitest';
import { createShipPainter, shipConsoleRect, type ShipPaintInput, type ShipBoardEventKind } from './OneRoomSpaceshipCanvas';
import { SHIP_STAGE_COUNT, SYSTEMS, advanceShip, launchShip, shipDailyStage, shipSolve, shipStage, startShipRun, stepShipBeat } from '../../lib/games/one-room-spaceship';

/** A 2D context that accepts every call and counts them: enough to run the painter without a browser. */
function stubContext() {
  const calls = { fill: 0, text: 0, errors: [] as string[] };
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
    fillText: (text: string, x: number, y: number) => {
      calls.text += 1;
      if (!Number.isFinite(x) || !Number.isFinite(y)) calls.errors.push(`bad text position ${text}`);
    },
    arc: (...args: number[]) => { if (!(args[2]! >= 0)) calls.errors.push('negative arc radius'); },
  };
  const ctx = new Proxy(target, {
    get: (t, k: string) => (k in t ? t[k] : () => undefined),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const LABELS = { oxygen: 'Oxygen', cooling: 'Cooling', power: 'Power', thrust: 'Engine' } as const;
const WORDS = { captain: 'Captain', crew: 'Crew', asleep: 'Asleep', route: 'Route' };

describe('one-room spaceship canvas painter', () => {
  it('lays the four consoles out as a 2x2 below the window, covering the board', () => {
    let area = 0;
    for (const s of SYSTEMS) {
      const r = shipConsoleRect(s, 340, 374);
      expect(r.y).toBeGreaterThanOrEqual(374 * 0.3 - 0.001);
      area += r.w * r.h;
    }
    expect(area).toBeCloseTo(340 * 374 * 0.7);
  });

  it('paints every stage through a whole solved flight, with every effect, without errors', () => {
    const kinds: ShipBoardEventKind[] = ['station', 'launch', 'alarm', 'fix', 'miss', 'deny', 'fail', 'clear'];
    for (let i = 1; i <= SHIP_STAGE_COUNT; i += 1) {
      const stage = shipStage(i);
      const plan = shipSolve(stage)!;
      let run = startShipRun(stage);
      const input: ShipPaintInput = { stage, run, labels: LABELS, words: WORDS, paused: false, focus: 'oxygen', pressed: 'power', reducedMotion: i % 2 === 0 };
      const painter = createShipPainter(() => input);
      painter.f.size = { w: 343, h: 377 };
      const { ctx, calls } = stubContext();
      painter.frame(ctx, 16);
      run = launchShip(stage, run);
      let serial = 0;
      while (run.phase === 'flying') {
        run = advanceShip(stage, run, plan.filter((a) => a.b === run.beat)).run;
        input.run = run;
        painter.onEvent({ kind: kinds[serial % kinds.length]!, system: SYSTEMS[serial % 4]!, serial: ++serial });
        for (let k = 0; k < 4; k += 1) painter.frame(ctx, 16);
      }
      for (let k = 0; k < 200; k += 1) painter.frame(ctx, 16);
      expect(run.phase, stage.key).toBe('won');
      expect(calls.errors, stage.key).toEqual([]);
      expect(calls.text, stage.key).toBeGreaterThan(8);
      expect(painter.busy(), stage.key).toBe(false);
    }
  });

  it('draws a dash in place of every hidden reading (Duo split view)', () => {
    const stage = shipStage(1);
    const run = launchShip(stage, startShipRun(stage, 'partner'));
    for (const hidden of [['cooling', 'power'], ['oxygen', 'thrust'], []] as const) {
      const input: ShipPaintInput = { stage, run, labels: LABELS, words: WORDS, paused: false, focus: null, pressed: null, reducedMotion: true, hidden };
      const painter = createShipPainter(() => input);
      painter.f.size = { w: 343, h: 377 };
      const texts: string[] = [];
      const { ctx, calls } = stubContext();
      const fillText = ctx.fillText.bind(ctx);
      (ctx as unknown as { fillText: (t: string, x: number, y: number) => void }).fillText = (t, x, y) => { texts.push(t); fillText(t, x, y); };
      painter.frame(ctx, 16);
      expect(calls.errors).toEqual([]);
      expect(texts.filter((t) => t === '—').length, hidden.join(',')).toBe(hidden.length + (hidden.includes('thrust' as never) ? 1 : 0));
    }
  });

  it('stops asking for frames on the title card, while paused and with reduced motion; runs while flying', () => {
    const stage = shipStage(5);
    const input: ShipPaintInput = { stage, run: startShipRun(stage), labels: LABELS, words: WORDS, paused: false, focus: null, pressed: null, reducedMotion: false };
    const painter = createShipPainter(() => input);
    painter.f.size = { w: 343, h: 377 };
    const { ctx } = stubContext();
    painter.frame(ctx, 16);
    expect(painter.busy()).toBe(false);
    input.run = launchShip(stage, input.run);
    expect(painter.busy()).toBe(true);
    input.paused = true;
    for (let k = 0; k < 120; k += 1) painter.frame(ctx, 16);
    expect(painter.busy()).toBe(false);
    input.paused = false;
    input.reducedMotion = true;
    input.run = stepShipBeat(stage, input.run).run;
    painter.frame(ctx, 16);
    expect(painter.busy()).toBe(false);
  });

  it('paints a lost daily flight with long labels and the effects settle', () => {
    const stage = shipDailyStage('2026-12-14')!;
    let run = launchShip(stage, startShipRun(stage, 'partner'));
    while (run.phase === 'flying') run = stepShipBeat(stage, run).run;
    const long = { oxygen: 'A very long system name', cooling: 'Another long one', power: 'Power supply main', thrust: 'Main drive engine' };
    const input: ShipPaintInput = { stage, run, labels: long, words: { ...WORDS, route: 'A long route word' }, paused: false, focus: null, pressed: null, reducedMotion: false };
    const painter = createShipPainter(() => input);
    painter.f.size = { w: 300, h: 330 };
    const { ctx, calls } = stubContext();
    painter.onEvent({ kind: 'fail', system: 'cooling', serial: 1 });
    for (let k = 0; k < 200; k += 1) painter.frame(ctx, 16);
    expect(run.phase).toBe('lost');
    expect(calls.errors).toEqual([]);
    expect(painter.busy()).toBe(false);
  });
});
