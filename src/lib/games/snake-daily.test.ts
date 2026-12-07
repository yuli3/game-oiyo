import { describe, expect, it } from 'vitest';
import { createSnakeGame, steerSnake, tickSnakeWithCause, SNAKE_GRID_SIZE, type SnakeDirection, type SnakePoint, type SnakeState } from './snake';
import {
  isSnakeDailyCleared,
  isSnakeDangerAhead,
  parseSnakeDaily,
  recordSnakeDailyRun,
  snakeApples,
  snakeDailySeed,
  snakeDailyToday,
  SNAKE_DAILY_GOAL,
} from './snake-daily';
import { parseSnakeSave, SNAKE_SAVE_KEY, storeSnakeSave } from './snake-save';

const DIRS: SnakeDirection[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const key = (p: SnakePoint) => p.y * SNAKE_GRID_SIZE + p.x;
const inside = (p: SnakePoint) => p.x >= 0 && p.y >= 0 && p.x < SNAKE_GRID_SIZE && p.y < SNAKE_GRID_SIZE;

/** Shortest path (excluding the head) from the head to `goal`, treating the whole body as walls (the rules kill a head that enters the tail's cell). */
function bfsPath(snake: SnakePoint[], goal: SnakePoint): SnakePoint[] | null {
  const blocked = new Set(snake.map(key));
  const head = snake[0];
  const prev = new Map<number, SnakePoint | null>([[key(head), null]]);
  const queue: SnakePoint[] = [head];
  while (queue.length) {
    const p = queue.shift()!;
    if (p !== head && p.x === goal.x && p.y === goal.y) {
      const path: SnakePoint[] = [];
      for (let c: SnakePoint | null = p; c && c !== head; c = prev.get(key(c)) ?? null) path.unshift(c);
      return path;
    }
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      if (!inside(n) || prev.has(key(n))) continue;
      if (blocked.has(key(n)) && !(n.x === goal.x && n.y === goal.y)) continue;
      prev.set(key(n), p);
      queue.push(n);
    }
  }
  return null;
}

const blockedFirst = (snake: SnakePoint[], cell: SnakePoint) => snake.some((p) => p.x === cell.x && p.y === cell.y);
const stepTo = (head: SnakePoint, next: SnakePoint): SnakeDirection => ({ x: next.x - head.x, y: next.y - head.y });

/** The usual safe greedy snake bot: take the shortest path to the apple only if the tail is still reachable after it; otherwise chase the tail. */
function botStep(s: SnakeState): SnakeDirection | null {
  const toFood = bfsPath(s.snake, s.food);
  if (toFood) {
    let body = s.snake;
    toFood.forEach((cell, i) => {
      const eating = i === toFood.length - 1;
      body = [cell, ...(eating ? body : body.slice(0, -1))];
    });
    if (body.length < 4 || bfsPath(body, body[body.length - 1])) return stepTo(s.snake[0], toFood[0]);
  }
  if (s.snake.length > 1) {
    const toTail = bfsPath(s.snake, s.snake[s.snake.length - 1]);
    if (toTail && toTail.length > 1 && !blockedFirst(s.snake, toTail[0])) return stepTo(s.snake[0], toTail[0]);
  }
  if (toFood) return stepTo(s.snake[0], toFood[0]);
  return DIRS.find((d) => !isSnakeDangerAhead({ snake: s.snake, direction: d })) ?? null;
}

function play(seed: number, choose: (s: SnakeState, rng: () => number) => SnakeDirection | null, rngSeed = 7): { cleared: boolean; apples: number; moves: number } {
  let rng = rngSeed >>> 0;
  const rand = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 0x100000000);
  let state = createSnakeGame(seed);
  let moves = 0;
  while (moves < 5000) {
    const dir = choose(state, rand);
    if (dir) state = steerSnake(state, dir);
    const result = tickSnakeWithCause(state);
    state = result.state;
    moves += 1;
    if (state.status === 'over') return { cleared: false, apples: snakeApples(state), moves };
    if (isSnakeDailyCleared(state)) return { cleared: true, apples: snakeApples(state), moves };
  }
  return { cleared: false, apples: snakeApples(state), moves };
}

const greedyBot = botStep;

const randomPlayer = (s: SnakeState, rand: () => number) => {
  // A player mashing directions: a new random turn about a third of the time.
  if (s.direction && rand() > 0.33) return null;
  return DIRS[Math.floor(rand() * 4)];
};

const SAMPLE_DAYS = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(2026, 11, 1 + i);
  return snakeDailyToday(d);
});

describe('snake daily garden', () => {
  it('gives every day its own seed, and the same seed all day', () => {
    const seeds = new Set(SAMPLE_DAYS.map((d) => d.seed));
    expect(seeds.size).toBe(SAMPLE_DAYS.length);
    expect(snakeDailyToday(new Date(2026, 11, 7, 0, 1)).seed).toBe(snakeDailyToday(new Date(2026, 11, 7, 23, 59)).seed);
    expect(snakeDailySeed('2026-12-07')).toBe(snakeDailyToday(new Date(2026, 11, 7)).seed);
    expect(createSnakeGame(snakeDailySeed('2026-12-07'))).toEqual(createSnakeGame(snakeDailySeed('2026-12-07')));
  });

  it('a bot clears the daily goal on every sampled day', () => {
    for (const day of SAMPLE_DAYS) {
      const run = play(day.seed, greedyBot);
      expect(run.cleared, `${day.key} ${JSON.stringify(run)}`).toBe(true);
      expect(run.apples).toBe(SNAKE_DAILY_GOAL);
    }
  });

  it('random play fails the daily', () => {
    const runs = SAMPLE_DAYS.map((day, i) => play(day.seed, randomPlayer, 100 + i));
    const fails = runs.filter((r) => !r.cleared).length;
    expect(fails).toBeGreaterThanOrEqual(SAMPLE_DAYS.length - 1);
  });

  it('sees danger one step ahead', () => {
    const atWall = { snake: [{ x: SNAKE_GRID_SIZE - 1, y: 5 }], direction: { x: 1, y: 0 } };
    expect(isSnakeDangerAhead(atWall)).toBe(true);
    expect(isSnakeDangerAhead(atWall, true)).toBe(false);
    const body = { snake: [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }, { x: 6, y: 4 }], direction: { x: 1, y: 0 } };
    expect(isSnakeDangerAhead(body)).toBe(true);
    expect(isSnakeDangerAhead({ snake: [{ x: 5, y: 5 }], direction: { x: 1, y: 0 } })).toBe(false);
  });

  it('records the best clear per day and keeps bad data out', () => {
    let { record, day, improved } = recordSnakeDailyRun({}, '2026-12-07', { apples: 9, moves: 120, cleared: false });
    expect(day).toEqual({ cleared: false, bestMoves: null, bestApples: 9, tries: 1 });
    expect(improved).toBe(false);
    ({ record, day, improved } = recordSnakeDailyRun(record, '2026-12-07', { apples: 25, moves: 400, cleared: true }));
    expect(improved).toBe(true);
    ({ record, day, improved } = recordSnakeDailyRun(record, '2026-12-07', { apples: 25, moves: 450, cleared: true }));
    expect(improved).toBe(false);
    expect(day).toEqual({ cleared: true, bestMoves: 400, bestApples: 25, tries: 3 });
    expect(parseSnakeDaily(JSON.stringify(record))).toEqual(record);
    expect(parseSnakeDaily('{"bad":{"cleared":true},"2026-12-01":{"cleared":true,"bestMoves":-3,"bestApples":"x"}}')).toEqual({
      '2026-12-01': { cleared: false, bestMoves: null, bestApples: 0, tries: 0 },
    });
    expect(parseSnakeDaily('not json')).toEqual({});
  });
});

describe('snake save with the run mode', () => {
  const store = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), data };
  };

  it('keeps the daily key and moves, and old saves still load as endless', () => {
    const s = store();
    const state = createSnakeGame(42);
    storeSnakeSave(state, 1000, s, { mode: 'daily', dailyKey: '2026-12-07', moves: 12 });
    expect(parseSnakeSave(s.data.get(SNAKE_SAVE_KEY)!, 2000)?.run).toEqual({ mode: 'daily', dailyKey: '2026-12-07', moves: 12 });
    const legacy = JSON.stringify({ version: 1, state, savedAtEpochMs: 1000 });
    expect(parseSnakeSave(legacy, 2000)?.run).toBeUndefined();
    const broken = JSON.stringify({ version: 1, state, savedAtEpochMs: 1000, run: { mode: 'daily', dailyKey: 'today' } });
    expect(parseSnakeSave(broken, 2000)?.state).toEqual(state);
    expect(parseSnakeSave(broken, 2000)?.run).toBeUndefined();
  });
});
