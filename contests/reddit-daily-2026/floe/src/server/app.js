// Floe server routes. Storage and Reddit calls are injected so the same code runs on Devvit
// and in the local mock (dev/mock.mjs) and tests.
import express from 'express';
import {
  dailyLevels,
  dayLabel,
  dayNumber,
  parseLevel,
  shareText,
  solve,
  stars,
  verifySolution,
} from '../shared/floe.js';

const MAX_MS = 9_999_999; // time part of the leaderboard score; ~2h46m
const SCORE_BASE = 10_000_000;
const DAY_SECONDS = 86400;

export function cleanTitle(raw) {
  const t = String(raw ?? '')
    .replace(/[^\p{L}\p{N} '!?.,:-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return t || 'Untitled floe';
}

// deps: { redis, reddit, getContext(): {userId, postId, subredditName, postData}, now(): number }
export function createApp(deps) {
  const { redis, reddit } = deps;
  const now = deps.now ?? (() => Date.now());
  const app = express();
  app.use(express.json({ limit: '8kb' }));

  // Which puzzle does this post hold? Daily posts carry {day}; community floes carry {code, by, title}.
  function puzzleOf(ctx) {
    const pd = ctx.postData ?? {};
    if (typeof pd.code === 'string') {
      const lv = parseLevel(pd.code);
      const solved = lv && solve(lv);
      if (solved) {
        return {
          id: `p:${ctx.postId}`,
          kind: 'community',
          title: cleanTitle(pd.title),
          by: typeof pd.by === 'string' ? pd.by : undefined,
          levels: [{ code: pd.code, par: solved.par, name: cleanTitle(pd.title) }],
        };
      }
    }
    const day = Number.isInteger(pd.day) && pd.day > 0 ? pd.day : dayNumber(now());
    return {
      id: `d:${day}`,
      kind: 'daily',
      day,
      title: `Floe #${day}`,
      date: dayLabel(day),
      isToday: day === dayNumber(now()),
      levels: dailyLevels(day),
    };
  }

  async function username() {
    try {
      return (await reddit.getCurrentUsername()) || undefined;
    } catch {
      return undefined;
    }
  }

  async function standing(pid, name) {
    const total = await redis.zCard(`lb:${pid}`);
    const top = await redis.zRange(`lb:${pid}`, 0, 9);
    const hist = await redis.hGetAll(`hist:${pid}`);
    let rank;
    if (name) {
      const r = await redis.zRank(`lb:${pid}`, name);
      if (r !== undefined && r !== null) rank = r + 1;
    }
    return {
      total,
      rank,
      top: top.map((m) => ({
        name: m.member,
        moves: Math.floor(m.score / SCORE_BASE),
        ms: m.score % SCORE_BASE,
      })),
      hist: Object.fromEntries(Object.entries(hist).map(([k, v]) => [k, Number(v)])),
    };
  }

  async function streakOf(name) {
    const s = await redis.hGetAll(`streak:${name}`);
    return { cur: Number(s.cur ?? 0), best: Number(s.best ?? 0), last: Number(s.last ?? 0) };
  }

  app.get('/api/init', async (_req, res) => {
    const ctx = deps.getContext();
    const puzzle = puzzleOf(ctx);
    const name = await username();
    let mine;
    let streak = { cur: 0, best: 0, last: 0 };
    if (name) {
      const raw = await redis.get(`res:${puzzle.id}:${name}`);
      if (raw) mine = JSON.parse(raw);
      streak = await streakOf(name);
      // A streak only stays alive if yesterday or today was played.
      if (streak.last < dayNumber(now()) - 1) streak.cur = 0;
    }
    res.json({
      puzzle,
      username: name,
      mine,
      streak,
      today: dayNumber(now()),
      board: await standing(puzzle.id, name),
    });
  });

  // The clock starts the first time a signed-in player opens the floes.
  app.post('/api/start', async (_req, res) => {
    const puzzle = puzzleOf(deps.getContext());
    const name = await username();
    if (!name) return res.json({ ok: true, anonymous: true });
    const key = `start:${puzzle.id}:${name}`;
    let started = await redis.get(key);
    if (!started) {
      started = String(now());
      await redis.set(key, started);
      await redis.expire(key, DAY_SECONDS * 14);
    }
    res.json({ ok: true, startedAt: Number(started) });
  });

  app.post('/api/finish', async (req, res) => {
    const ctx = deps.getContext();
    const puzzle = puzzleOf(ctx);
    const solutions = req.body?.solutions;
    if (!Array.isArray(solutions) || solutions.length !== puzzle.levels.length) {
      return res.status(400).json({ error: 'bad-solutions' });
    }
    const results = [];
    for (let i = 0; i < puzzle.levels.length; i++) {
      const lv = parseLevel(puzzle.levels[i].code);
      const v = verifySolution(lv, solutions[i]);
      if (!v.ok) return res.status(400).json({ error: 'not-solved', level: i });
      results.push({ moves: v.moves, par: puzzle.levels[i].par, stars: stars(v.moves, puzzle.levels[i].par) });
    }
    const moves = results.reduce((a, r) => a + r.moves, 0);
    const par = results.reduce((a, r) => a + r.par, 0);
    const name = await username();
    if (!name) {
      // Signed-out players get their result, but it is not ranked.
      const clientMs = Math.min(MAX_MS, Math.max(0, Number(req.body?.ms) || 0));
      return res.json({ saved: false, result: { results, moves, par, ms: clientMs }, board: await standing(puzzle.id) });
    }
    const resKey = `res:${puzzle.id}:${name}`;
    const existing = await redis.get(resKey);
    if (existing) {
      // First finish is the one that counts.
      return res.json({
        saved: false,
        already: true,
        result: JSON.parse(existing),
        streak: await streakOf(name),
        board: await standing(puzzle.id, name),
      });
    }
    const started = Number(await redis.get(`start:${puzzle.id}:${name}`)) || now();
    const ms = Math.min(MAX_MS, Math.max(1000, now() - started));
    const result = { results, moves, par, ms, at: now() };
    await redis.set(resKey, JSON.stringify(result));
    await redis.zAdd(`lb:${puzzle.id}`, { member: name, score: moves * SCORE_BASE + ms });
    await redis.hIncrBy(`hist:${puzzle.id}`, String(moves - par), 1);

    let streak = await streakOf(name);
    if (puzzle.kind === 'daily' && puzzle.isToday && streak.last !== puzzle.day) {
      const cur = streak.last === puzzle.day - 1 ? streak.cur + 1 : 1;
      streak = { cur, best: Math.max(cur, streak.best), last: puzzle.day };
      await redis.hSet(`streak:${name}`, {
        cur: String(streak.cur),
        best: String(streak.best),
        last: String(streak.last),
      });
    }
    res.json({ saved: true, result, streak, board: await standing(puzzle.id, name) });
  });

  app.get('/api/board', async (_req, res) => {
    const puzzle = puzzleOf(deps.getContext());
    res.json(await standing(puzzle.id, await username()));
  });

  // Post your result as a comment under the puzzle (as yourself). Falls back to plain text the
  // client can copy when commenting as the user is not available.
  app.post('/api/share', async (_req, res) => {
    const ctx = deps.getContext();
    const puzzle = puzzleOf(ctx);
    const name = await username();
    if (!name) return res.status(401).json({ error: 'signed-out' });
    const raw = await redis.get(`res:${puzzle.id}:${name}`);
    if (!raw) return res.status(400).json({ error: 'not-finished' });
    const r = JSON.parse(raw);
    const text = shareText(puzzle.title, r.results, r.moves, r.par, r.ms);
    const sharedKey = `shared:${puzzle.id}:${name}`;
    if (await redis.get(sharedKey)) return res.json({ posted: false, already: true, text });
    try {
      await reddit.submitComment({ id: ctx.postId, text: text.replaceAll('\n', '\n\n'), runAs: 'USER' });
      await redis.set(sharedKey, '1');
      await redis.expire(sharedKey, DAY_SECONDS * 30);
      res.json({ posted: true, text });
    } catch (err) {
      console.error('share comment failed', err);
      res.json({ posted: false, text });
    }
  });

  // Carve your own floe: the server checks it can be solved, then posts it to the community.
  app.post('/api/carve', async (req, res) => {
    const ctx = deps.getContext();
    const name = await username();
    if (!name) return res.status(401).json({ error: 'signed-out' });
    const level = parseLevel(req.body?.code);
    if (!level) return res.status(400).json({ error: 'bad-level' });
    const solved = solve(level);
    if (!solved) return res.status(400).json({ error: 'unsolvable' });
    if (solved.par < 3) return res.status(400).json({ error: 'too-easy', par: solved.par });
    const quotaKey = `carved:${dayNumber(now())}:${name}`;
    const used = await redis.incrBy(quotaKey, 1);
    await redis.expire(quotaKey, DAY_SECONDS * 2);
    if (used > 3) return res.status(429).json({ error: 'daily-limit' });
    const title = cleanTitle(req.body?.title);
    try {
      const post = await reddit.submitCustomPost({
        subredditName: ctx.subredditName,
        title: `${title} · a floe carved by u/${name} (par ${solved.par})`,
        entry: 'default',
        postData: { code: level.code, by: name, title },
        textFallback: { text: `A Floe puzzle carved by u/${name}. Collect every fish in ${solved.par} slides.` },
      });
      res.json({ ok: true, par: solved.par, postId: post.id, url: post.url ?? post.permalink });
    } catch (err) {
      console.error('carve post failed', err);
      res.status(500).json({ error: 'post-failed' });
    }
  });

  // ---------- internal: daily post ----------
  async function ensureDailyPost(subredditName) {
    const day = dayNumber(now());
    const key = `dailypost:${subredditName}:${day}`;
    const have = await redis.get(key);
    if (have) return { created: false, postId: have, day };
    const post = await reddit.submitCustomPost({
      subredditName,
      title: `Floe #${day} · ${dayLabel(day)} · three floes, fewest slides wins`,
      entry: 'default',
      postData: { day },
      textFallback: { text: `Floe #${day}: slide the penguin, collect every fish, beat par. A new set every day.` },
    });
    await redis.set(key, post.id);
    await redis.expire(key, DAY_SECONDS * 3);
    return { created: true, postId: post.id, day };
  }

  app.post('/internal/cron/daily', async (_req, res) => {
    const { subredditName } = deps.getContext();
    try {
      res.json({ status: 'ok', ...(await ensureDailyPost(subredditName)) });
    } catch (err) {
      console.error('daily post failed', err);
      res.status(500).json({ status: 'error' });
    }
  });

  app.post('/internal/on-app-install', async (_req, res) => {
    const { subredditName } = deps.getContext();
    try {
      res.json({ status: 'ok', ...(await ensureDailyPost(subredditName)) });
    } catch (err) {
      console.error('install post failed', err);
      res.status(500).json({ status: 'error' });
    }
  });

  app.post('/internal/menu/post-daily', async (_req, res) => {
    const { subredditName } = deps.getContext();
    try {
      const r = await ensureDailyPost(subredditName);
      res.json({
        showToast: r.created ? `Posted Floe #${r.day}` : `Floe #${r.day} is already posted`,
        navigateTo: `https://reddit.com/r/${subredditName}/comments/${String(r.postId).replace(/^t3_/, '')}`,
      });
    } catch (err) {
      console.error('menu post failed', err);
      res.json({ showToast: 'Could not post today’s Floe' });
    }
  });

  return app;
}
