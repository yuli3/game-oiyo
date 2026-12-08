import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createHitstop, createShake, JUICE } from './juice';
import { snakeFeel, snakeKeyDirection } from './snake-feel';

describe('snake feel (juice.ts numbers)', () => {
  it('death and the daily clear stop for 60-90 ms and shake', () => {
    for (const kind of ['death', 'clear'] as const) {
      const feel = snakeFeel({ kind });
      expect(feel.hitstopMs).toBe(JUICE.hitstop.boss);
      expect(feel.hitstopMs).toBeGreaterThanOrEqual(60);
      expect(feel.hitstopMs).toBeLessThanOrEqual(90);
      expect(feel.shakePx).toBeGreaterThan(0);
    }
    expect(snakeFeel({ kind: 'clear' }).shakePx).toBe(JUICE.shake.heavy);
    expect(snakeFeel({ kind: 'death' })).toEqual({ hitstopMs: JUICE.hitstop.boss, shakePx: JUICE.shake.fail, shakeMs: JUICE.shake.failMs });
  });

  it('a combo shakes on its 3rd apple and stops + shakes hard on its 5th and 8th, once per step', () => {
    const feels = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((combo) => snakeFeel({ kind: 'eat', combo }));
    expect(feels.map((f) => f.hitstopMs)).toEqual([0, 0, 0, 0, JUICE.hitstop.boss, 0, 0, JUICE.hitstop.boss, 0]);
    expect(feels.map((f) => f.shakePx)).toEqual([0, 0, JUICE.shake.light, 0, JUICE.shake.heavy, 0, 0, JUICE.shake.heavy, 0]);
  });

  it('reduced motion: the same events neither stop nor shake the board', () => {
    const feel = snakeFeel({ kind: 'clear' });
    const hitstop = createHitstop({ reducedMotion: () => true });
    const shake = createShake({ reducedMotion: () => true });
    hitstop.trigger(feel.hitstopMs);
    shake.kick(feel.shakePx, feel.shakeMs);
    expect(hitstop.consume(16)).toBe(16);
    expect(shake.sample(16, () => 1)).toEqual({ x: 0, y: 0 });

    const moving = createHitstop();
    moving.trigger(feel.hitstopMs);
    expect(moving.consume(16)).toBe(0);
  });

  it('the board opts out of the shared default juice because it does its own', () => {
    const component = readFileSync(new URL('../../components/games/SnakeGame.tsx', import.meta.url), 'utf8');
    expect(component).toContain('data-juice="off"');
    expect(component).toContain('snakeFeel({ kind: \'clear\' })');
    expect(component).not.toContain('recoilShake');
  });
});

describe('snake keyboard', () => {
  it('arrow keys and WASD steer; other keys do nothing', () => {
    expect(snakeKeyDirection('ArrowUp')).toEqual({ x: 0, y: -1 });
    expect(snakeKeyDirection('w')).toEqual({ x: 0, y: -1 });
    expect(snakeKeyDirection('S')).toEqual({ x: 0, y: 1 });
    expect(snakeKeyDirection('ArrowLeft')).toEqual({ x: -1, y: 0 });
    expect(snakeKeyDirection('d')).toEqual({ x: 1, y: 0 });
    expect(snakeKeyDirection('Enter')).toBeNull();
    expect(snakeKeyDirection('x')).toBeNull();
  });

  it('a polite live line announces the run for screen readers', () => {
    const component = readFileSync(new URL('../../components/games/SnakeGame.tsx', import.meta.url), 'utf8');
    expect(component).toMatch(/className="sr-only" role="status" aria-live="polite">\{liveLine\}/);
  });
});
