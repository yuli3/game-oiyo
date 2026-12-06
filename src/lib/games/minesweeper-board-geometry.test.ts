import { describe, expect, it } from 'vitest';
import { BOARD_PAD, TOUCH_MIN_CELL, boardCellSize, boardPixelSize, cellAt, floodRings, isTap } from './minesweeper-board-geometry';
import { cascadeTickCount, cascadeTickHz } from './minesweeper-sfx';

describe('minesweeper board geometry', () => {
  it('keeps touch cells at 44 px or more and lets a wide board scroll', () => {
    expect(boardCellSize(375, 16, true)).toBe(TOUCH_MIN_CELL);
    expect(boardCellSize(375, 30, true)).toBe(TOUCH_MIN_CELL);
    expect(boardCellSize(375, 8, true)).toBe(44);
    expect(boardPixelSize(16, 16, 44).width).toBeGreaterThan(375);
  });

  it('fits the board to the width with a mouse, between 26 and 48 px', () => {
    expect(boardCellSize(900, 16, false)).toBe(48);
    expect(boardCellSize(600, 16, false)).toBe(Math.floor((600 - BOARD_PAD * 2) / 16));
    expect(boardCellSize(300, 30, false)).toBe(26);
  });

  it('maps a point to its cell and ignores the frame', () => {
    expect(cellAt(BOARD_PAD + 1, BOARD_PAD + 1, 10, 10, 40)).toEqual({ x: 0, y: 0 });
    expect(cellAt(BOARD_PAD + 40 * 3 + 5, BOARD_PAD + 40 * 2 + 39, 10, 10, 40)).toEqual({ x: 3, y: 2 });
    expect(cellAt(BOARD_PAD - 1, 50, 10, 10, 40)).toBeNull();
    expect(cellAt(BOARD_PAD + 400, 50, 10, 10, 40)).toBeNull();
  });

  it('tells a tap from a scroll', () => {
    expect(isTap(3, 4)).toBe(true);
    expect(isTap(8, 7)).toBe(false);
  });

  it('numbers flood rings outward from the tap', () => {
    const rings = floodRings([{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 5, y: 0 }], { x: 2, y: 2 });
    expect(rings.get('2:2')).toBe(0);
    expect(rings.get('3:2')).toBe(1);
    expect(rings.get('5:0')).toBe(3);
  });
});

describe('minesweeper sound plan', () => {
  it('plays one cascade tick per ring, at most eight, climbing in pitch', () => {
    expect(cascadeTickCount(0)).toBe(0);
    expect(cascadeTickCount(3)).toBe(3);
    expect(cascadeTickCount(40)).toBe(8);
    for (let i = 1; i < 8; i += 1) expect(cascadeTickHz(i)).toBeGreaterThan(cascadeTickHz(i - 1));
  });
});
