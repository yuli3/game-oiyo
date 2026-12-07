// Gomoku board geometry and tap rules (2026-12-07, indie bar 6).
// The board is a square cut into 15 x 15 equal cells, one per intersection, so the canvas lines and the button
// grid laid over it share the same centres. A phone screen gives each point about 24 px, under the 44 px a
// finger needs, so a touch tap first shows where the stone would go and a second tap on the same point places
// it. A mouse click or the keyboard places at once.

import { GOMOKU_SIZE } from "./gomoku";

/** Centre of point `index` on a board `size` px wide. */
export function gomokuPointCenter(index: number, size: number): { x: number; y: number } {
  const cell = size / GOMOKU_SIZE;
  return { x: ((index % GOMOKU_SIZE) + 0.5) * cell, y: (Math.floor(index / GOMOKU_SIZE) + 0.5) * cell };
}

/** The four handicap points and the centre (tengen), drawn as dots. */
export const GOMOKU_STAR_POINTS: readonly number[] = [3 * 15 + 3, 3 * 15 + 11, 7 * 15 + 7, 11 * 15 + 3, 11 * 15 + 11];

/** Column letters and row numbers for the board edge, as the grid's labels read them (A1 top left). */
export function gomokuCoordinate(index: number): string {
  return `${String.fromCharCode(65 + (index % GOMOKU_SIZE))}${Math.floor(index / GOMOKU_SIZE) + 1}`;
}

export type GomokuPointer = "mouse" | "touch" | "pen" | "keyboard";

/**
 * What a tap on `index` does. Touch and pen aim first: the first tap shows the stone, a second tap on the same
 * point places it, a tap elsewhere moves the aim. A mouse click or Enter places at once.
 */
export function gomokuTapAction(aim: number | null, index: number, pointer: GomokuPointer): "place" | "aim" {
  if (pointer === "mouse" || pointer === "keyboard") return "place";
  return aim === index ? "place" : "aim";
}

/** Stone drop: falls from a little above with a slight overshoot, 140 ms; reduced motion lands at once. */
export const GOMOKU_DROP_MS = 140;
export function gomokuDrop(elapsed: number, reduced: boolean): { lift: number; scale: number; done: boolean } {
  if (reduced || elapsed >= GOMOKU_DROP_MS) return { lift: 0, scale: 1, done: true };
  const t = Math.max(0, elapsed) / GOMOKU_DROP_MS;
  const ease = 1 - (1 - t) ** 3;
  return { lift: 1 - ease, scale: 1 + 0.18 * (1 - ease) - 0.04 * Math.sin(t * Math.PI), done: false };
}

/** Zoom levels the board offers on touch, smallest first. */
export const GOMOKU_ZOOM_LEVELS = [2, 2.5, 3] as const;
export type GomokuZoomLevel = (typeof GOMOKU_ZOOM_LEVELS)[number];

/** The smallest zoom that makes a point at least 48 px (44 px target plus margin), up to 3x. */
export function gomokuZoomScale(boardPx: number): GomokuZoomLevel {
  const cell = boardPx / GOMOKU_SIZE;
  return GOMOKU_ZOOM_LEVELS.find((k) => cell * k >= 48) ?? 3;
}

/**
 * CSS transform-origin for the touch zoom (scale k). It sits on the tapped
 * point, so the point stays under the finger, but is clamped so the whole
 * zoomed point stays on screen at the board's edges: scaling about O maps
 * x to k*x - (k-1)*O.
 */
export function gomokuZoomOrigin(index: number | null, k: number = 2): string {
  if (index === null) return '50% 50%';
  const axis = (line: number) => {
    const a = (line / GOMOKU_SIZE) * 100;
    const b = ((line + 1) / GOMOKU_SIZE) * 100;
    const centre = (a + b) / 2;
    const low = (k * b - 100) / (k - 1);
    const high = (k * a) / (k - 1);
    return Math.min(Math.max(centre, low), high).toFixed(3);
  };
  return `${axis(index % GOMOKU_SIZE)}% ${axis(Math.floor(index / GOMOKU_SIZE))}%`;
}
