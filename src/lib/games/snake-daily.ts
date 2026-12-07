// Snake daily garden (2026-12-07, indie bar 5). Everyone gets the same apples on the same
// calendar day: the food sequence comes from a seed made from the device-local date. The daily
// has no augments (they roll with Math.random), so the run is the same board for everyone.
// Goal: eat SNAKE_DAILY_GOAL apples. The fewer moves it takes, the better the clear.

import { dayIndex, todayKey } from "./daily";
import { SNAKE_GRID_SIZE, type SnakePoint, type SnakeState } from "./snake";

export type SnakeMode = "endless" | "daily";

/** Apples to eat for a daily clear (the snake is then SNAKE_DAILY_GOAL + 1 long). */
export const SNAKE_DAILY_GOAL = 25;

export const SNAKE_DAILY_KEY = "oiyo:snake-daily:v1";

/** Seed for a "YYYY-MM-DD" day key: FNV-1a over the key, never 0. */
export function snakeDailySeed(key: string): number {
  let hash = 0x811c9dc5;
  const text = `snake-daily:${key}`;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 1;
}

export function snakeDailyNumber(now: Date = new Date()): number {
  return dayIndex(now) + 1;
}

export function snakeDailyToday(now: Date = new Date()): { key: string; seed: number; number: number } {
  const key = todayKey(now);
  return { key, seed: snakeDailySeed(key), number: snakeDailyNumber(now) };
}

export function snakeApples(state: Pick<SnakeState, "snake">): number {
  return Math.max(0, state.snake.length - 1);
}

export function isSnakeDailyCleared(state: Pick<SnakeState, "snake">): boolean {
  return snakeApples(state) >= SNAKE_DAILY_GOAL;
}

/** True when the cell the head moves into next would end the run: a wall, or any body cell (the rules count the tail too). */
export function isSnakeDangerAhead(state: Pick<SnakeState, "snake" | "direction">, wrap = false): boolean {
  const dir = state.direction;
  if (!dir) return false;
  const head = state.snake[0];
  let x = head.x + dir.x;
  let y = head.y + dir.y;
  if (wrap) {
    x = (x + SNAKE_GRID_SIZE) % SNAKE_GRID_SIZE;
    y = (y + SNAKE_GRID_SIZE) % SNAKE_GRID_SIZE;
  } else if (x < 0 || y < 0 || x >= SNAKE_GRID_SIZE || y >= SNAKE_GRID_SIZE) {
    return true;
  }
  return state.snake.some((p: SnakePoint) => p.x === x && p.y === y);
}

export interface SnakeDailyDay {
  cleared: boolean;
  /** Fewest moves for a clear, or null if not cleared yet. */
  bestMoves: number | null;
  /** Most apples eaten in one daily run. */
  bestApples: number;
  tries: number;
}

export type SnakeDailyRecord = Record<string, SnakeDailyDay>;

type SnakeStorage = Pick<Storage, "getItem" | "setItem">;

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function parseSnakeDaily(raw: string | null): SnakeDailyRecord {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const out: SnakeDailyRecord = {};
    for (const [key, day] of Object.entries(value as Record<string, unknown>)) {
      if (!DAY_KEY.test(key) || !day || typeof day !== "object") continue;
      const d = day as Partial<SnakeDailyDay>;
      const bestMoves = Number.isInteger(d.bestMoves) && (d.bestMoves as number) > 0 ? (d.bestMoves as number) : null;
      const bestApples = Number.isInteger(d.bestApples) ? Math.max(0, Math.min(SNAKE_GRID_SIZE ** 2, d.bestApples as number)) : 0;
      const tries = Number.isInteger(d.tries) ? Math.max(0, d.tries as number) : 0;
      out[key] = { cleared: d.cleared === true && bestMoves !== null, bestMoves, bestApples, tries };
    }
    return out;
  } catch {
    return {};
  }
}

export function loadSnakeDaily(storage: SnakeStorage | undefined = typeof localStorage === "undefined" ? undefined : localStorage): SnakeDailyRecord {
  if (!storage) return {};
  try { return parseSnakeDaily(storage.getItem(SNAKE_DAILY_KEY)); } catch { return {}; }
}

/** Adds one finished daily run; keeps the last 60 days. Returns the new record and that day's entry. */
export function recordSnakeDailyRun(
  record: SnakeDailyRecord,
  key: string,
  run: { apples: number; moves: number; cleared: boolean },
): { record: SnakeDailyRecord; day: SnakeDailyDay; improved: boolean } {
  const prev = record[key] ?? { cleared: false, bestMoves: null, bestApples: 0, tries: 0 };
  const improved = run.cleared && (prev.bestMoves === null || run.moves < prev.bestMoves);
  const day: SnakeDailyDay = {
    cleared: prev.cleared || run.cleared,
    bestMoves: improved ? run.moves : prev.bestMoves,
    bestApples: Math.max(prev.bestApples, run.apples),
    tries: prev.tries + 1,
  };
  const keys = Object.keys(record).filter((k) => k !== key).sort().slice(-59);
  const next: SnakeDailyRecord = {};
  for (const k of keys) next[k] = record[k];
  next[key] = day;
  return { record: next, day, improved };
}

export function storeSnakeDaily(record: SnakeDailyRecord, storage: SnakeStorage | undefined = typeof localStorage === "undefined" ? undefined : localStorage): void {
  if (!storage) return;
  try { storage.setItem(SNAKE_DAILY_KEY, JSON.stringify(record)); } catch { /* best-effort */ }
}
