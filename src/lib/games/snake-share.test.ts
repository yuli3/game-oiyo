import { describe, expect, it } from 'vitest';
import { createSnakeGame, steerSnake, tickSnakeWithCause, type SnakeState } from './snake';
import {
  buildSnakeDailyShareUrl,
  compareSnakeTarget,
  isSnakeDayKey,
  parseSnakeDailyShare,
  parseSnakeShareMoves,
  planSnakeRun,
  snakeDailyForKey,
  snakeDailySeed,
  snakeDailyToday,
  SNAKE_DAILY_GOAL,
} from './snake-daily';

/** The first `count` apple positions of a seed: eat each apple by teleporting the head next to it (rules unchanged). */
function appleSequence(seed: number, count: number): string[] {
  let state: SnakeState = createSnakeGame(seed);
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(`${state.food.x},${state.food.y}`);
    const { food } = state;
    const head = { x: food.x === 0 ? 1 : food.x - 1, y: food.y };
    state = steerSnake({ ...state, snake: [head], direction: null, status: 'ready' }, { x: food.x === 0 ? -1 : 1, y: 0 });
    state = tickSnakeWithCause(state).state;
  }
  return out;
}

describe('snake daily share link', () => {
  const page = 'https://game.oiyo.net/ko/snake-game/';

  it('opens the sender\'s daily: same seed and apples, no augments, and the move count to beat', () => {
    const url = buildSnakeDailyShareUrl(page, '2026-12-07', 73);
    expect(url).toBe('https://game.oiyo.net/ko/snake-game/?garden=2026-12-07&beat=73&play=quick');

    const share = parseSnakeDailyShare(new URL(url).search);
    expect(share).toEqual({ key: '2026-12-07', seed: snakeDailySeed('2026-12-07'), number: snakeDailyForKey('2026-12-07').number, targetMoves: 73 });

    // A friend opens it on another local day: the run is still the sender's garden.
    const plan = planSnakeRun('daily', { share, endlessSeed: 999, now: new Date(2026, 11, 9) });
    expect(plan).toMatchObject({ mode: 'daily', dailyKey: '2026-12-07', augments: false, targetMoves: 73 });
    expect(plan.dailyNumber).toBe(snakeDailyToday(new Date(2026, 11, 7)).number);

    const sender = snakeDailyToday(new Date(2026, 11, 7));
    expect(plan.seed).toBe(sender.seed);
    expect(appleSequence(plan.seed, SNAKE_DAILY_GOAL)).toEqual(appleSequence(sender.seed, SNAKE_DAILY_GOAL));
  });

  it('a daily without a link is today\'s garden with nothing to beat; endless keeps augments', () => {
    const now = new Date(2026, 11, 7, 15);
    expect(planSnakeRun('daily', { endlessSeed: 5, now })).toMatchObject({ dailyKey: '2026-12-07', augments: false, targetMoves: null, seed: snakeDailySeed('2026-12-07') });
    expect(planSnakeRun('endless', { endlessSeed: 5, share: parseSnakeDailyShare('?garden=2026-12-07&beat=40') })).toMatchObject({ mode: 'endless', augments: true, seed: 5, targetMoves: null });
  });

  it('ignores bad values: a bad day means no shared daily, a bad move count means nothing to beat', () => {
    for (const bad of ['?garden=2026-02-30', '?garden=abc', '?garden=1999-01-01', '?garden=2026-1-07', '?beat=40', '']) {
      expect(parseSnakeDailyShare(bad)).toBeNull();
    }
    for (const beat of ['abc', '-5', '3', '24', '12.5', '1e3', '9999999', '']) {
      expect(parseSnakeDailyShare(`?garden=2026-12-07&beat=${beat}`)?.targetMoves).toBeNull();
    }
    expect(parseSnakeShareMoves('25')).toBe(25);
    expect(isSnakeDayKey('2028-02-29')).toBe(true);
    expect(isSnakeDayKey('2027-02-29')).toBe(false);
  });

  it('builds without a move count when the run did not clear, and drops any old query', () => {
    expect(buildSnakeDailyShareUrl(`${page}?seed=ABC#top`, '2026-12-07', null)).toBe(`${page}?garden=2026-12-07&play=quick`);
    expect(buildSnakeDailyShareUrl(page, '2026-12-07', 3)).toBe(`${page}?garden=2026-12-07&play=quick`);
  });

  it('compares a finished daily with the friend\'s move count (fewer wins)', () => {
    expect(compareSnakeTarget({ cleared: true, moves: 60 }, 73)).toBe('beat');
    expect(compareSnakeTarget({ cleared: true, moves: 73 }, 73)).toBe('tie');
    expect(compareSnakeTarget({ cleared: true, moves: 90 }, 73)).toBe('miss');
    expect(compareSnakeTarget({ cleared: false, moves: 10 }, 73)).toBe('miss');
    expect(compareSnakeTarget({ cleared: true, moves: 60 }, null)).toBeNull();
  });
});
