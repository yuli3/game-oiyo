// A local chess rating against the AI (2026-12-07, indie bar 5: something to come back for).
// Elo against a fixed strength per AI level, kept in this browser only. It moves only in vs-AI games, so a
// player climbs by beating the stronger levels; a draw against a stronger level still gains a little.

import type { AiLevel } from "./ai/types";

export const CHESS_RATING_KEY = "oiyo:chess-rating:v1";
export const CHESS_RATING_START = 800;
/** Strength each AI level plays at, on the same scale. */
export const CHESS_AI_RATING: Record<AiLevel, number> = { 1: 600, 2: 1000, 3: 1400 };
const K = 32;
const FLOOR = 100;

export interface ChessRating {
  rating: number;
  games: number;
  best: number;
  /** Last AI level the player picked, so a finished game does not drop them back to the default. */
  level?: AiLevel;
}

export function freshChessRating(): ChessRating {
  return { rating: CHESS_RATING_START, games: 0, best: CHESS_RATING_START };
}

/** Rating change for one game against `level`; score 1 win, 0.5 draw, 0 loss. */
export function chessRatingDelta(rating: number, level: AiLevel, score: 0 | 0.5 | 1): number {
  const expected = 1 / (1 + 10 ** ((CHESS_AI_RATING[level] - rating) / 400));
  return Math.round(K * (score - expected));
}

export function applyChessResult(current: ChessRating, level: AiLevel, score: 0 | 0.5 | 1): { next: ChessRating; delta: number } {
  const delta = chessRatingDelta(current.rating, level, score);
  const rating = Math.max(FLOOR, current.rating + delta);
  return { next: { ...current, rating, games: current.games + 1, best: Math.max(current.best, rating) }, delta: rating - current.rating };
}

export function parseChessRating(raw: string | null): ChessRating {
  if (!raw) return freshChessRating();
  try {
    const v = JSON.parse(raw) as Partial<ChessRating>;
    if (typeof v.rating !== "number" || !Number.isFinite(v.rating) || typeof v.games !== "number" || typeof v.best !== "number") {
      return freshChessRating();
    }
    const parsed: ChessRating = { rating: Math.max(FLOOR, Math.round(v.rating)), games: Math.max(0, Math.floor(v.games)), best: Math.max(FLOOR, Math.round(v.best)) };
    if (v.level === 1 || v.level === 2 || v.level === 3) parsed.level = v.level;
    return parsed;
  } catch {
    return freshChessRating();
  }
}

export function loadChessRating(): ChessRating {
  try { return parseChessRating(window.localStorage.getItem(CHESS_RATING_KEY)); } catch { return freshChessRating(); }
}

export function storeChessRating(value: ChessRating): void {
  try { window.localStorage.setItem(CHESS_RATING_KEY, JSON.stringify(value)); } catch { /* private mode */ }
}
