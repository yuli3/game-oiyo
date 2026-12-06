// Geometry for the Minesweeper canvas board (2026-12-03). Pure, so the sizing rules and the tap-to-cell maths are
// tested without a canvas.

/** Space around the cells inside the board frame, in CSS px. */
export const BOARD_PAD = 10;
/** Touch cells never shrink below this (indie bar 6: 44 px targets); a wider board scrolls instead. */
export const TOUCH_MIN_CELL = 44;
export const MOUSE_MIN_CELL = 26;
export const MAX_CELL = 48;

/** Cell size for a board `cols` wide in `available` CSS px. */
export function boardCellSize(available: number, cols: number, coarsePointer: boolean): number {
  const fit = Math.floor((Math.max(0, available) - BOARD_PAD * 2) / Math.max(1, cols));
  const min = coarsePointer ? TOUCH_MIN_CELL : MOUSE_MIN_CELL;
  return Math.max(min, Math.min(MAX_CELL, fit));
}

export function boardPixelSize(cols: number, rows: number, cell: number): { width: number; height: number } {
  return { width: cols * cell + BOARD_PAD * 2, height: rows * cell + BOARD_PAD * 2 };
}

/** The cell under a point given in board CSS px, or null outside the cells. */
export function cellAt(px: number, py: number, cols: number, rows: number, cell: number): { x: number; y: number } | null {
  const x = Math.floor((px - BOARD_PAD) / cell);
  const y = Math.floor((py - BOARD_PAD) / cell);
  if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
  return { x, y };
}

/** A press that travelled further than this (CSS px) was a scroll, not a tap. */
export const TAP_SLOP = 10;
export const LONG_PRESS_MS = 320;

export function isTap(dx: number, dy: number): boolean {
  return dx * dx + dy * dy <= TAP_SLOP * TAP_SLOP;
}

/**
 * Rings of a flood: the Chebyshev distance of each newly opened cell from the tapped one. The board animates each ring
 * a beat after the last, and the cascade sound plays one tick per ring.
 */
export function floodRings(opened: readonly { x: number; y: number }[], origin: { x: number; y: number }): Map<string, number> {
  const rings = new Map<string, number>();
  for (const { x, y } of opened) rings.set(`${x}:${y}`, Math.max(Math.abs(x - origin.x), Math.abs(y - origin.y)));
  return rings;
}
