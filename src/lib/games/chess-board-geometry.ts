// Geometry for the canvas chess board (2026-12-07). Pure, so the board and its tests agree on where a square is.

/**
 * Width of the walnut frame around the squares, in CSS pixels. The hidden button grid is inset by the same amount
 * (Tailwind inset-0.5 on phones, sm:inset-2 from 640 px). On a phone the board runs edge to edge with a 2 px rim, so
 * squares stay at least 44 px down to a 360 px screen; wider screens get the 8 px walnut frame.
 */
export const CHESS_FRAME_PX = 8;
export const CHESS_FRAME_PHONE_PX = 2;
export function chessFramePx(wide: boolean): number {
  return wide ? CHESS_FRAME_PX : CHESS_FRAME_PHONE_PX;
}
/** How long a moved piece slides, and how long a captured piece takes to shatter. */
export const CHESS_SLIDE_MS = 170;
export const CHESS_CAPTURE_MS = 360;

/** Top-left of a board square in pixels, for a board `size` px wide, seen from white (`flipped` false) or black. */
export function chessSquareOrigin(row: number, col: number, size: number, flipped: boolean, frame = CHESS_FRAME_PX): { x: number; y: number; cell: number } {
  const cell = (size - frame * 2) / 8;
  const vr = flipped ? 7 - row : row;
  const vc = flipped ? 7 - col : col;
  return { x: frame + vc * cell, y: frame + vr * cell, cell };
}

/** Where a capture happened. En passant takes the pawn beside the mover, not the pawn on the target square. */
export function chessCaptureSquare(move: { from: readonly [number, number]; to: readonly [number, number] }, enPassant: boolean): [number, number] {
  return enPassant ? [move.from[0], move.to[1]] : [move.to[0], move.to[1]];
}

/** Slide progress with an ease-out, 0 at the start square and 1 on arrival. Reduced motion arrives at once. */
export function chessSlide(elapsedMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 1;
  const t = Math.min(1, Math.max(0, elapsedMs / CHESS_SLIDE_MS));
  return 1 - (1 - t) ** 3;
}

/** File letters and rank numbers along the frame, in the order they are drawn (left to right, top to bottom). */
export function chessFrameLabels(flipped: boolean): { files: string[]; ranks: string[] } {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  return flipped ? { files: files.reverse(), ranks: ranks.reverse() } : { files, ranks };
}
