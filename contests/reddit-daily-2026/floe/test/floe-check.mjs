import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'node:http';
import { mockApp } from '../dev/mock.mjs';
import { cleanTitle } from '../src/server/app.js';
import { EPOCH_UTC, applyMove, dailyLevels, dayNumber, parseLevel, shareText, slidePath, solve, stars, verifySolution } from '../src/shared/floe.js';

const DAY1 = EPOCH_UTC + 3600_000;

test('day number starts at 1 on 1 Dec 2026 UTC and rolls at midnight UTC', () => {
  assert.equal(dayNumber(EPOCH_UTC), 1);
  assert.equal(dayNumber(EPOCH_UTC + 86400000 - 1), 1);
  assert.equal(dayNumber(EPOCH_UTC + 86400000), 2);
});

test('sliding stops at rocks, edges and snow, and collects fish on the way', () => {
  const lv = parseLevel('P.f.#/...../..s../...../.....');
  assert.deepEqual(slidePath(lv, 0, 'R'), [1, 2, 3]);
  assert.deepEqual(slidePath(lv, 0, 'L'), []);
  assert.equal(applyMove(lv, { pos: 0, mask: 0 }, 'R').mask, 1);
  assert.deepEqual(slidePath(lv, 2, 'D'), [7, 12]); // lands on snow
});

test('daily floes are deterministic, solvable and hit their par targets for 120 days', () => {
  for (let day = 1; day <= 120; day++) {
    const a = dailyLevels(day);
    assert.deepEqual(a, dailyLevels(day));
    assert.deepEqual(a.map((l) => l.par), [5, 8, 11], `day ${day}`);
    for (const l of a) {
      const lv = parseLevel(l.code);
      const s = solve(lv);
      assert.equal(s.par, l.par);
      assert.equal(verifySolution(lv, s.solution).ok, true);
    }
  }
  assert.notDeepEqual(dailyLevels(1), dailyLevels(2));
});

test('verifySolution rejects dead moves, extra moves, junk and unfinished runs', () => {
  const lv = parseLevel('P.f../...../...../...../.....');
  assert.equal(verifySolution(lv, 'R').ok, true);
  assert.equal(verifySolution(lv, 'RD').ok, false); // kept moving after the last fish
  assert.equal(verifySolution(lv, 'LR').ok, false); // dead move into the edge
  assert.equal(verifySolution(lv, 'D').ok, false);
  assert.equal(verifySolution(lv, 'X').ok, false);
  assert.equal(verifySolution(lv, '').ok, false);
});

test('parseLevel refuses bad shapes', () => {
  assert.equal(parseLevel('P.f/.../...'), null); // too small
  assert.equal(parseLevel('P.f../...../...../....'), null); // ragged
  assert.equal(parseLevel('PPf../...../...../...../.....'), null); // two penguins
  assert.equal(parseLevel('P..../...../...../...../.....'), null); // no fish
  assert.equal(parseLevel('P.f.x/...../...../...../.....'), null);
});

test('stars and share text', () => {
  assert.deepEqual([stars(5, 5), stars(7, 5), stars(8, 5)], [3, 2, 1]);
  const text = shareText('Floe #1', [{ stars: 3 }, { stars: 2 }, { stars: 1 }], 27, 24, 83000);
  assert.match(text, /Floe #1/);
  assert.match(text, /27 slides \(\+3 over par\) in 1:23/);
});

test('cleanTitle strips markup and falls back', () => {
  assert.equal(cleanTitle('  <b>Zig</b>   zag [x](y) '), 'bZigb zag xy');
  assert.equal(cleanTitle(''), 'Untitled floe');
  assert.equal(cleanTitle('a'.repeat(80)).length, 40);
});

// ---------- server ----------
async function call(app, method, path, body) {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  } finally {
    server.close();
  }
}
void request;

function solutionsFor(day) {
  return dailyLevels(day).map((l) => solve(parseLevel(l.code)).solution);
}

test('finish: verifies, ranks first finish only, keeps a streak', async () => {
  const { app, state } = mockApp({ user: 'alice', postData: { day: 1 }, now: DAY1 });
  await call(app, 'POST', '/api/start', {});
  state.now = DAY1 + 65_000;
  const bad = await call(app, 'POST', '/api/finish', { solutions: ['R', 'R', 'R'] });
  assert.equal(bad.status, 400);
  const ok = await call(app, 'POST', '/api/finish', { solutions: solutionsFor(1) });
  assert.equal(ok.json.saved, true);
  assert.equal(ok.json.result.moves, 24);
  assert.equal(ok.json.result.ms, 65_000);
  assert.equal(ok.json.board.rank, 1);
  assert.deepEqual(ok.json.board.hist, { 0: 1 });
  assert.deepEqual(ok.json.streak, { cur: 1, best: 1, last: 1 });
  const again = await call(app, 'POST', '/api/finish', { solutions: solutionsFor(1) });
  assert.equal(again.json.already, true);
  assert.equal(again.json.board.total, 1);
  const init = await call(app, 'GET', '/api/init');
  assert.equal(init.json.mine.moves, 24);
});

test('leaderboard orders by slides, then time', async () => {
  const { app, state, redis } = mockApp({ user: 'slow_perfect', postData: { day: 1 }, now: DAY1 });
  await call(app, 'POST', '/api/start', {});
  state.now = DAY1 + 300_000;
  await call(app, 'POST', '/api/finish', { solutions: solutionsFor(1) });
  await redis.zAdd('lb:d:1', { member: 'fast_sloppy', score: 26 * 10_000_000 + 20_000 }, { member: 'fast_perfect', score: 24 * 10_000_000 + 30_000 });
  const b = await call(app, 'GET', '/api/board');
  assert.deepEqual(b.json.top.map((t) => t.name), ['fast_perfect', 'slow_perfect', 'fast_sloppy']);
  assert.equal(b.json.rank, 2);
});

test('signed-out players get a result but are not ranked', async () => {
  const { app } = mockApp({ user: undefined, postData: { day: 1 }, now: DAY1 });
  const r = await call(app, 'POST', '/api/finish', { solutions: solutionsFor(1), ms: 42_000 });
  assert.equal(r.json.saved, false);
  assert.equal(r.json.board.total, 0);
  assert.equal((await call(app, 'POST', '/api/carve', { code: 'x' })).status, 401);
});

test('streak grows on consecutive days and resets after a gap', async () => {
  const { app, state } = mockApp({ user: 'bob', postData: {}, now: DAY1 });
  for (const day of [1, 2, 4]) {
    state.now = EPOCH_UTC + (day - 1) * 86400000 + 5000;
    state.postData = { day };
    const r = await call(app, 'POST', '/api/finish', { solutions: solutionsFor(day) });
    assert.equal(r.json.streak.cur, day === 2 ? 2 : 1, `day ${day}`);
  }
  // an archive post does not touch the streak
  state.postData = { day: 3 };
  const old = await call(app, 'POST', '/api/finish', { solutions: solutionsFor(3) });
  assert.equal(old.json.streak.last, 4);
});

test('carve: rejects unsolvable and trivial floes, posts good ones, limits to three a day', async () => {
  const { app, state } = mockApp({ user: 'carver', now: DAY1 });
  assert.equal((await call(app, 'POST', '/api/carve', { code: 'P#f../##.../...../...../.....' })).json.error, 'unsolvable');
  assert.equal((await call(app, 'POST', '/api/carve', { code: 'P.f../...../...../...../.....' })).json.error, 'too-easy');
  const code = dailyLevels(9)[0].code;
  const ok = await call(app, 'POST', '/api/carve', { code, title: 'Zigzag <Bay>' });
  assert.equal(ok.json.ok, true);
  assert.equal(state.posts[0].postData.title, 'Zigzag Bay');
  assert.equal(state.posts[0].postData.by, 'carver');
  assert.match(state.posts[0].title, /carved by u\/carver \(par 5\)/);
  // quota: the two rejects above did not count, so two more pass and the next is refused
  assert.equal((await call(app, 'POST', '/api/carve', { code })).status, 200);
  assert.equal((await call(app, 'POST', '/api/carve', { code })).status, 200);
  assert.equal((await call(app, 'POST', '/api/carve', { code })).status, 429);
});

test('community floe posts play their own level with their own board', async () => {
  const code = dailyLevels(9)[0].code;
  const { app } = mockApp({ user: 'dana', postId: 't3_abc', postData: { code, by: 'carver', title: 'Zigzag Bay' }, now: DAY1 });
  const init = await call(app, 'GET', '/api/init');
  assert.equal(init.json.puzzle.kind, 'community');
  assert.equal(init.json.puzzle.id, 'p:t3_abc');
  assert.equal(init.json.puzzle.levels.length, 1);
  const r = await call(app, 'POST', '/api/finish', { solutions: [solve(parseLevel(code)).solution] });
  assert.equal(r.json.saved, true);
  assert.equal(r.json.streak.cur, 0);
});

test('share posts one comment as the player', async () => {
  const { app, state } = mockApp({ user: 'erin', postData: { day: 1 }, now: DAY1 });
  assert.equal((await call(app, 'POST', '/api/share', {})).status, 400);
  await call(app, 'POST', '/api/finish', { solutions: solutionsFor(1) });
  assert.equal((await call(app, 'POST', '/api/share', {})).json.posted, true);
  assert.equal((await call(app, 'POST', '/api/share', {})).json.already, true);
  assert.equal(state.comments.length, 1);
  assert.equal(state.comments[0].runAs, 'USER');
});

test('daily post is created once per day per subreddit', async () => {
  const { app, state } = mockApp({ user: 'mod', now: DAY1 });
  assert.equal((await call(app, 'POST', '/internal/cron/daily', {})).json.created, true);
  assert.equal((await call(app, 'POST', '/internal/on-app-install', {})).json.created, false);
  assert.equal(state.posts.length, 1);
  assert.deepEqual(state.posts[0].postData, { day: 1 });
  state.now = DAY1 + 86400000;
  assert.equal((await call(app, 'POST', '/internal/cron/daily', {})).json.day, 2);
  assert.equal(state.posts.length, 2);
});
