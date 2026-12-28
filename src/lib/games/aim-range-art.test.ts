import { describe, expect, it } from 'vitest';
import { addBulletHole, MAX_HOLES, paintPaperTarget, paintRangeWall, type BulletHole } from './aim-range-art';

const luma = (d: Uint8ClampedArray, i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

describe('aim range art', () => {
  it('paints an opaque wall that stays much darker than a paper target', () => {
    const w = 240;
    const h = 160;
    const wall = new Uint8ClampedArray(w * h * 4);
    paintRangeWall(wall, w, h);
    let brightest = 0;
    for (let i = 0; i < wall.length; i += 4) {
      expect(wall[i + 3]).toBe(255);
      brightest = Math.max(brightest, luma(wall, i));
    }
    const d = 64;
    const paper = new Uint8ClampedArray(d * d * 4);
    paintPaperTarget(paper, d);
    const rim = luma(paper, (32 * d + 5) * 4);
    expect(rim).toBeGreaterThan(190);
    expect(brightest).toBeLessThan(rim - 50);
  });

  it('prints a red ten inside a black bull and leaves the corners clear', () => {
    const d = 64;
    const paper = new Uint8ClampedArray(d * d * 4);
    paintPaperTarget(paper, d);
    const at = (x: number, y: number) => Array.from(paper.slice((y * d + x) * 4, (y * d + x) * 4 + 4));
    const ten = at(32, 32);
    expect(ten[0]).toBeGreaterThan(150);
    expect(ten[1]).toBeLessThan(80);
    expect(Math.max(...at(32 + 15, 32).slice(0, 3))).toBeLessThan(70);
    expect(at(0, 0)[3]).toBe(0);
  });

  it('keeps only the newest holes', () => {
    let holes: BulletHole[] = [];
    for (let k = 0; k < MAX_HOLES + 5; k += 1) holes = addBulletHole(holes, { x: k, y: 0, seed: k });
    expect(holes).toHaveLength(MAX_HOLES);
    expect(holes[0].x).toBe(5);
  });
});
