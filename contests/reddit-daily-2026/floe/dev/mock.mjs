// Local stand-in for Reddit: in-memory redis + fake Reddit API, serving the built web view.
// Usage: node build.mjs && node dev/mock.mjs [port]   (env MOCK_USER=name, MOCK_DAY=n, MOCK_CODE=level)
import express from 'express';
import { createApp } from '../src/server/app.js';
import { EPOCH_UTC } from '../src/shared/floe.js';

export function fakeRedis() {
  const kv = new Map();
  const z = new Map();
  const h = new Map();
  const zs = (k) => z.get(k) ?? z.set(k, new Map()).get(k);
  const hs = (k) => h.get(k) ?? h.set(k, new Map()).get(k);
  return {
    async get(k) { return kv.get(k); },
    async set(k, v) { kv.set(k, String(v)); return 'OK'; },
    async expire() {},
    async incrBy(k, n) { const v = Number(kv.get(k) ?? 0) + n; kv.set(k, String(v)); return v; },
    async zAdd(k, ...ms) { for (const m of ms) zs(k).set(m.member, m.score); return ms.length; },
    async zCard(k) { return zs(k).size; },
    async zRange(k, a, b) {
      const all = [...zs(k)].map(([member, score]) => ({ member, score })).sort((x, y) => x.score - y.score || (x.member < y.member ? -1 : 1));
      return all.slice(a, b + 1);
    },
    async zRank(k, m) {
      const all = [...zs(k)].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1)).map((e) => e[0]);
      const i = all.indexOf(m);
      return i < 0 ? undefined : i;
    },
    async hGetAll(k) { return Object.fromEntries(hs(k)); },
    async hSet(k, fv) { for (const [f, v] of Object.entries(fv)) hs(k).set(f, String(v)); return 1; },
    async hIncrBy(k, f, n) { const v = Number(hs(k).get(f) ?? 0) + n; hs(k).set(f, String(v)); return v; },
  };
}

export function fakeReddit(state) {
  return {
    async getCurrentUsername() { return state.user; },
    async submitComment(o) { state.comments.push(o); return { id: 't1_x' }; },
    async submitCustomPost(o) { const id = `t3_mock${state.posts.length + 1}`; state.posts.push({ id, ...o }); return { id, url: `https://reddit.com/r/${o.subredditName}/comments/${id.slice(3)}` }; },
  };
}

export function mockApp(opts = {}) {
  const state = { user: opts.user, comments: [], posts: [], postData: opts.postData ?? {}, now: opts.now };
  const redis = opts.redis ?? fakeRedis();
  const app = createApp({
    redis,
    reddit: fakeReddit(state),
    now: () => state.now ?? Date.now(),
    getContext: () => ({ userId: 't2_mock', postId: opts.postId ?? 't3_mockpost', subredditName: 'floe_dev', postData: state.postData }),
  });
  return { app, state, redis };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const postData = process.env.MOCK_CODE ? { code: process.env.MOCK_CODE, by: 'ice_carver', title: 'Zigzag Bay' } : process.env.MOCK_DAY ? { day: Number(process.env.MOCK_DAY) } : {};
  const { app, redis } = mockApp({ user: process.env.MOCK_USER === '' ? undefined : (process.env.MOCK_USER ?? 'you_the_penguin'), postData });
  if (process.env.MOCK_CROWD) {
    // A believable crowd so the result screen has something to show.
    const day = postData.day ?? Math.floor((Date.now() - EPOCH_UTC) / 86400000) + 1;
    const names = ['snoo_slider', 'fishfinder', 'iceberg_ahead', 'waddle_on', 'par_or_bust', 'krillseeker', 'aurora_ann', 'flipperfast', 'cold_feet', 'glacier_gus', 'sardine_sam', 'brr_its_me'];
    names.forEach((n, i) => {
      const over = [0, 0, 1, 1, 2, 2, 2, 3, 4, 5, 7, 9][i];
      redis.zAdd(`lb:d:${day}`, { member: n, score: (24 + over) * 10_000_000 + 60_000 + i * 17_300 });
      redis.hIncrBy(`hist:d:${day}`, String(over), 1);
    });
  }
  const root = express();
  root.use(app);
  root.use(express.static(new URL('../dist/client', import.meta.url).pathname));
  const port = Number(process.argv[2] ?? 5178);
  root.listen(port, () => console.log(`Floe mock on http://localhost:${port}`));
}
