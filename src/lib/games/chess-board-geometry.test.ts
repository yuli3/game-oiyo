import { describe, expect, it } from 'vitest';
import { CHESS_FRAME_PHONE_PX, CHESS_FRAME_PX, CHESS_SLIDE_MS, chessFramePx, chessCaptureSquare, chessFrameLabels, chessSlide, chessSquareOrigin } from './chess-board-geometry';
import { chessMoveCue } from './chess-sfx';

describe('chess board geometry', () => {
  it('puts a8 top-left for white and h1 top-left for black', () => {
    const size = 8 * 40 + CHESS_FRAME_PX * 2;
    expect(chessSquareOrigin(0, 0, size, false)).toEqual({ x: CHESS_FRAME_PX, y: CHESS_FRAME_PX, cell: 40 });
    expect(chessSquareOrigin(7, 7, size, true)).toEqual({ x: CHESS_FRAME_PX, y: CHESS_FRAME_PX, cell: 40 });
    expect(chessSquareOrigin(7, 7, size, false)).toEqual({ x: CHESS_FRAME_PX + 280, y: CHESS_FRAME_PX + 280, cell: 40 });
  });

  it('keeps 44 px squares on a 360 px phone with the thin phone rim', () => {
    expect(chessFramePx(false)).toBe(CHESS_FRAME_PHONE_PX);
    expect(chessFramePx(true)).toBe(CHESS_FRAME_PX);
    // a 360 px screen leaves a 358 px edge-to-edge board
    expect(chessSquareOrigin(0, 0, 358, false, chessFramePx(false)).cell).toBeGreaterThanOrEqual(44);
  });

  it('labels the frame from the viewer side', () => {
    expect(chessFrameLabels(false).files[0]).toBe('a');
    expect(chessFrameLabels(false).ranks[0]).toBe('8');
    expect(chessFrameLabels(true).files[0]).toBe('h');
    expect(chessFrameLabels(true).ranks[0]).toBe('1');
  });

  it('finds the pawn taken en passant beside the mover', () => {
    expect(chessCaptureSquare({ from: [3, 4], to: [2, 3] }, true)).toEqual([3, 3]);
    expect(chessCaptureSquare({ from: [3, 4], to: [2, 3] }, false)).toEqual([2, 3]);
  });

  it('eases the slide and skips it under reduced motion', () => {
    expect(chessSlide(0, false)).toBe(0);
    expect(chessSlide(CHESS_SLIDE_MS / 2, false)).toBeGreaterThan(0.5);
    expect(chessSlide(CHESS_SLIDE_MS * 2, false)).toBe(1);
    expect(chessSlide(0, true)).toBe(1);
  });
});

describe('chess sound plan', () => {
  const base = { captured: false, check: false, mate: false, castle: false, promotion: false };
  it('gives each kind of move its own cue, the most dramatic first', () => {
    expect(chessMoveCue(base)).toBe('move');
    expect(chessMoveCue({ ...base, captured: true })).toBe('capture');
    expect(chessMoveCue({ ...base, castle: true })).toBe('castle');
    expect(chessMoveCue({ ...base, promotion: true, captured: true })).toBe('promote');
    expect(chessMoveCue({ ...base, check: true, captured: true })).toBe('check');
    expect(chessMoveCue({ ...base, mate: true, check: true })).toBe('mate');
  });
});
