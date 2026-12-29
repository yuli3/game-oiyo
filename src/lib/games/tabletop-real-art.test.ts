import { describe, expect, it } from 'vitest';
import { paintFelt, paintInlayBoard, paintKayaBoard, paintStone, paintStoneShadow, valueNoise2 } from './tabletop-real-art';

describe('real-board art (kaya board, slate and shell stones)', () => {
  it('value noise stays in [0, 1] and is deterministic', () => {
    for (let i = 0; i < 200; i += 1) {
      const v = valueNoise2(i * 0.37, i * 0.91, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(valueNoise2(i * 0.37, i * 0.91, 3)).toBe(v);
    }
  });

  it('paints an opaque, warm kaya board with visible grain', () => {
    const n = 96;
    const px = new Uint8ClampedArray(n * n * 4);
    paintKayaBoard(px, n, n);
    let minG = 255;
    let maxG = 0;
    for (let i = 0; i < px.length; i += 4) {
      expect(px[i + 3]).toBe(255);
      // wood: red above green above blue
      expect(px[i]).toBeGreaterThan(px[i + 2]);
      minG = Math.min(minG, px[i + 1]);
      maxG = Math.max(maxG, px[i + 1]);
    }
    expect(maxG - minG).toBeGreaterThan(25);
  });

  it('paints round stones: transparent corners, opaque centre, slate dark and shell light', () => {
    const d = 40;
    const slate = new Uint8ClampedArray(d * d * 4);
    const shell = new Uint8ClampedArray(d * d * 4);
    paintStone(slate, d, 'slate');
    paintStone(shell, d, 'shell');
    const centre = ((d / 2) * d + d / 2) * 4;
    expect(slate[3]).toBe(0);
    expect(shell[3]).toBe(0);
    expect(slate[centre + 3]).toBe(255);
    expect(shell[centre + 3]).toBe(255);
    expect(slate[centre]).toBeLessThan(90);
    expect(shell[centre]).toBeGreaterThan(170);
  });

  it('shadow is darkest under the stone and fades out at the edge', () => {
    const side = 48;
    const px = new Uint8ClampedArray(side * side * 4);
    paintStoneShadow(px, side, 20);
    const centre = ((side / 2) * side + side / 2) * 4;
    expect(px[centre + 3]).toBeGreaterThan(80);
    expect(px[3]).toBeLessThan(10);
  });

  it('paints green baize for reversi', () => {
    const n = 64;
    const px = new Uint8ClampedArray(n * n * 4);
    paintFelt(px, n, n);
    for (let i = 0; i < px.length; i += 4) {
      expect(px[i + 1]).toBeGreaterThan(px[i]);
      expect(px[i + 1]).toBeGreaterThan(px[i + 2]);
    }
  });

  it('paints an inlaid board whose odd squares are darker (walnut) than even ones (maple)', () => {
    const n = 128;
    const px = new Uint8ClampedArray(n * n * 4);
    paintInlayBoard(px, n);
    const at = (r: number, c: number) => {
      const i = ((r * 16 + 8) * n + (c * 16 + 8)) * 4;
      return px[i] + px[i + 1] + px[i + 2];
    };
    expect(at(0, 0)).toBeGreaterThan(at(0, 1) + 120);
    expect(at(3, 3)).toBeGreaterThan(at(3, 4) + 120);
  });
});
