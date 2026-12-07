// Snake daily garden (2026-12-07, indie bar 5). Today's garden comes from a seed made from the
// device-local date (the site's daily convention), so the same date always gives the same apples;
// a share link carries the date so a friend plays exactly that garden. The daily has no augments
// (they roll with Math.random), so the run is the same board for both.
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

// ─── Daily share link (2026-12-07, court fix 1) ───────────────────────────────────────────────────────────────────
// A shared daily link carries the sender's day key (the seed is derived from it, so the friend gets the same apples)
// and, after a clear, the sender's move count to beat: `?garden=YYYY-MM-DD&beat=73`. Opening it starts that daily
// (25-apple clear, no augments) even when the friend's local date differs. Bad values are ignored: a bad day key
// means no shared daily at all, a bad move count means a shared daily with nothing to beat.

export const SNAKE_SHARE_DAY_PARAM = "garden";
export const SNAKE_SHARE_MOVES_PARAM = "beat";
/** Upper bound for a shared move count: far above any real clear on a 20 x 20 board. */
export const SNAKE_SHARE_MAX_MOVES = 20_000;

export interface SnakeDailyShare {
  key: string;
  seed: number;
  number: number;
  /** The sender's move count for a clear, or null when the link carries none (or a bad one). */
  targetMoves: number | null;
}

/** True for a real calendar day "YYYY-MM-DD" between 2024-01-01 and 2099-12-31. */
export function isSnakeDayKey(key: string): boolean {
  if (!DAY_KEY.test(key)) return false;
  const [y, m, d] = key.split("-").map(Number);
  if (y < 2024 || y > 2099) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Daily number for a day key (#1 is 2024-01-01), the same count snakeDailyToday() shows. */
export function snakeDailyNumberForKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return snakeDailyNumber(new Date(y, m - 1, d));
}

export function snakeDailyForKey(key: string): { key: string; seed: number; number: number } {
  return { key, seed: snakeDailySeed(key), number: snakeDailyNumberForKey(key) };
}

/** A clear needs at least one move per apple, so anything below the goal (or not a whole number) is not a real count. */
export function parseSnakeShareMoves(raw: string | null): number | null {
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= SNAKE_DAILY_GOAL && n <= SNAKE_SHARE_MAX_MOVES ? n : null;
}

export function parseSnakeDailyShare(search: string | URLSearchParams): SnakeDailyShare | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const key = params.get(SNAKE_SHARE_DAY_PARAM);
  if (!key || !isSnakeDayKey(key)) return null;
  return { ...snakeDailyForKey(key), targetMoves: parseSnakeShareMoves(params.get(SNAKE_SHARE_MOVES_PARAM)) };
}

/** Share link for a daily: `pageUrl` is the page without a query (origin + path). Moves only for a clear. */
export function buildSnakeDailyShareUrl(pageUrl: string, key: string, moves?: number | null): string {
  const params = new URLSearchParams();
  params.set(SNAKE_SHARE_DAY_PARAM, key);
  if (moves !== undefined && moves !== null && parseSnakeShareMoves(String(moves)) !== null) {
    params.set(SNAKE_SHARE_MOVES_PARAM, String(moves));
  }
  // The page opens on the Unity 3D tab; the daily lives in the quick-play tab (UnityMainShell ?play=quick).
  params.set('play', 'quick');
  return `${pageUrl.split(/[?#]/)[0]}?${params.toString()}`;
}

export interface SnakeRunPlan {
  mode: SnakeMode;
  /** Day key for a daily run, "" for endless. */
  dailyKey: string;
  dailyNumber: number;
  seed: number;
  /** Augment drafts roll in endless only. */
  augments: boolean;
  /** Move count to beat (a shared daily), or null. */
  targetMoves: number | null;
}

/**
 * What a new run plays. A daily run uses the shared day from a link when there is one, else today's.
 * `endlessSeed` is the seed for an endless run (a ?seed= challenge, or a fresh one).
 */
export function planSnakeRun(mode: SnakeMode, opts: { share?: SnakeDailyShare | null; endlessSeed: number; now?: Date }): SnakeRunPlan {
  if (mode === "daily") {
    const day = opts.share ?? { ...snakeDailyToday(opts.now), targetMoves: null };
    return { mode, dailyKey: day.key, dailyNumber: day.number, seed: day.seed, augments: false, targetMoves: day.targetMoves };
  }
  return { mode, dailyKey: "", dailyNumber: 0, seed: opts.endlessSeed >>> 0, augments: true, targetMoves: null };
}

/** How a finished daily compares with the shared target: fewer moves win. */
export function compareSnakeTarget(run: { cleared: boolean; moves: number }, targetMoves: number | null): "beat" | "tie" | "miss" | null {
  if (targetMoves === null) return null;
  if (!run.cleared) return "miss";
  if (run.moves < targetMoves) return "beat";
  return run.moves === targetMoves ? "tie" : "miss";
}
