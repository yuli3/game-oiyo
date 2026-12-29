import type { AimMode as Mode, AimDifficulty as Diff } from "./aim-trainer";

// The screen and autoplay must use identical settings so measurements cannot silently drift.
export const MODE_CFG: Record<Mode, { emoji: string; base: number; grid: number; ttl: number; speed: number }> = {
  gridshot: { emoji: "🎯", base: 62, grid: 4, ttl: 0, speed: 0 },
  flick: { emoji: "⚡", base: 54, grid: 1, ttl: 0, speed: 0 },
  precision: { emoji: "🔬", base: 34, grid: 1, ttl: 1100, speed: 0 },
  tracking: { emoji: "🛰️", base: 74, grid: 1, ttl: 0, speed: 150 },
  recovery: { emoji: "👁️", base: 54, grid: 1, ttl: 0, speed: 0 },
  // Flash dodge draws its own view (AimFlashField); the numbers here only satisfy the shared shape.
  flash: { emoji: "💥", base: 54, grid: 1, ttl: 0, speed: 0 },
};

export const DIFF_CFG: Record<Diff, { size: number; speed: number; grid: number; ttl: number }> = {
  easy: { size: 1.35, speed: 0.7, grid: -1, ttl: 1.5 },
  normal: { size: 1.0, speed: 1.0, grid: 0, ttl: 1.0 },
  hard: { size: 0.75, speed: 1.45, grid: 1, ttl: 0.72 },
  expert: { size: 0.55, speed: 1.95, grid: 2, ttl: 0.52 },
};

