/**
 * Candy Mobile (사탕 모빌) — an OIYO original balance puzzle (2026-11-30).
 *
 * A mobile of sticks hangs over a cot. Hang every candy from the tray on its hooks so that every stick hangs level: on
 * each stick, the weights times their distance from the string add up the same on both sides, and a stick hanging from
 * a hook counts as everything below it. The sticks tilt toward the heavier side as you go. The fewer moves, the more
 * stars.
 *
 * Pure and deterministic: every mobile is built from a balanced hanging that is then taken down into the tray, and is
 * checked against a search that never sees that answer, human-like players and random players.
 */
import { mixSeed } from "./stage-variety";

export const MOBILE_SLUG = "candy-mobile";
export const STAGE_COUNT = 30;

export interface Stick {
  /** the hooks' distances from the string (negative = left) */
  hooks: number[];
  /** the stick it hangs from (−1: the ceiling) and at which distance on it */
  parent: number;
  at: number;
}

export interface MobileStage {
  stage: number;
  sticks: Stick[];
  /** candies already hung (can't be moved): [hook id, weight] */
  fixed: Array<[number, number]>;
  /** the candies to hang */
  tray: number[];
  /** one answer: [tray slot, hook id] */
  plan: Array<[number, number]>;
}

/** Every hook on the mobile: its stick and distance, and whether a stick hangs there instead. */
export interface Hook {
  stick: number;
  d: number;
  /** the stick hanging from it, or −1 */
  child: number;
}

export function hooksOf(st: MobileStage): Hook[] {
  const out: Hook[] = [];
  st.sticks.forEach((s, k) => {
    for (const d of s.hooks) out.push({ stick: k, d, child: st.sticks.findIndex((c) => c.parent === k && c.at === d) });
  });
  return out;
}

export interface Mobile {
  stage: MobileStage;
  hooks: Hook[];
  /** the candy weight on each hook (0: none) */
  on: number[];
  /** which tray slot each hook's candy came from (−1: fixed or none) */
  from: number[];
  used: boolean[];
  /** the tray slot picked up, or −1 */
  held: number;
  moves: number;
  won: boolean;
}

export function newMobile(stage: MobileStage): Mobile {
  const hooks = hooksOf(stage);
  const m: Mobile = { stage, hooks, on: hooks.map(() => 0), from: hooks.map(() => -1), used: stage.tray.map(() => false), held: -1, moves: 0, won: false };
  for (const [h, w] of stage.fixed) m.on[h] = w;
  return m;
}

/** The weight hanging below a stick (every candy on it and on the sticks below it). */
export function weightBelow(m: Pick<Mobile, "stage" | "hooks" | "on">, stick: number): number {
  let w = 0;
  m.hooks.forEach((h, i) => {
    if (h.stick !== stick) return;
    w += h.child >= 0 ? weightBelow(m, h.child) : m.on[i];
  });
  return w;
}

/** A stick's turning: Σ distance × weight (positive leans right). */
export function torque(m: Pick<Mobile, "stage" | "hooks" | "on">, stick: number): number {
  let t = 0;
  m.hooks.forEach((h, i) => {
    if (h.stick !== stick) return;
    t += h.d * (h.child >= 0 ? weightBelow(m, h.child) : m.on[i]);
  });
  return t;
}

const isFixed = (m: Mobile, h: number) => m.stage.fixed.some(([f]) => f === h);

function check(m: Mobile): void {
  m.won = m.used.every(Boolean) && m.stage.sticks.every((_, k) => torque(m, k) === 0);
}

/** Taps a candy in the tray: picks it up (or puts it back down). */
export function pick(m: Mobile, slot: number): boolean {
  if (m.won || slot < 0 || slot >= m.used.length || m.used[slot]) return false;
  m.held = m.held === slot ? -1 : slot;
  return true;
}

/** Taps a hook: hangs the held candy there, or takes a hung one back to the tray. */
export function hang(m: Mobile, h: number): boolean {
  if (m.won || h < 0 || h >= m.hooks.length || m.hooks[h].child >= 0 || isFixed(m, h)) return false;
  if (m.on[h] && m.held < 0) {
    m.used[m.from[h]] = false;
    m.on[h] = 0;
    m.from[h] = -1;
    m.moves++;
    check(m);
    return true;
  }
  if (m.held < 0) return false;
  if (m.on[h]) {
    // swap: the old one goes back to the tray
    m.used[m.from[h]] = false;
  }
  m.on[h] = m.stage.tray[m.held];
  m.from[h] = m.held;
  m.used[m.held] = true;
  m.held = -1;
  m.moves++;
  check(m);
  return true;
}

export function starsFor(m: Mobile): number {
  if (!m.won) return 0;
  const n = m.stage.tray.length;
  if (m.moves <= n + 2) return 3;
  if (m.moves <= n + 5) return 2;
  return 1;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Searches for a way to hang the whole tray level, without looking at the plan: candies heaviest first onto free hooks,
 * backing up when a stick whose hooks are all decided isn't level. Returns the answers found (up to `max`).
 */
export function solve(st: MobileStage, max = 1, order?: number[], cap = 300000): Array<Array<[number, number]>> {
  const m = newMobile(st);
  const free = order ?? m.hooks.map((h, i) => (h.child < 0 && !isFixed(m, i) ? i : -1)).filter((i) => i >= 0);
  const slots = st.tray.map((_, i) => i).sort((a, b) => st.tray[b] - st.tray[a] || a - b);
  // a stick is decided once every free hook on it, and on every stick below it, is taken
  const below = (k: number): number[] => [k, ...st.sticks.flatMap((s, j) => (s.parent === k ? below(j) : []))];
  const groups = st.sticks.map((_, k) => {
    const ks = new Set(below(k));
    return free.filter((i) => ks.has(m.hooks[i].stick));
  });
  const out: Array<Array<[number, number]>> = [];
  const placed: Array<[number, number]> = [];
  let nodes = 0;
  const go = (n: number, minPos: number): void => {
    if (out.length >= max || ++nodes > cap) return;
    if (n === slots.length) {
      if (st.sticks.every((_, k) => torque(m, k) === 0)) out.push(placed.slice());
      return;
    }
    const s = slots[n];
    const w = st.tray[s];
    // identical candies are interchangeable: hang them on hooks in rising order only
    const same = n > 0 && st.tray[slots[n - 1]] === w;
    for (let p = same ? minPos + 1 : 0; p < free.length; p++) {
      const h = free[p];
      if (m.on[h]) continue;
      m.on[h] = w;
      placed.push([s, h]);
      const bad = st.sticks.some((_, k) => groups[k].every((i) => m.on[i]) && torque(m, k) !== 0);
      if (!bad) go(n + 1, p);
      placed.pop();
      m.on[h] = 0;
    }
  };
  go(0, -1);
  return out;
}

export interface MobileOpts {
  /** chance of hanging a candy on a wrong hook first (then taking it back) */
  slip?: number;
  seed?: number;
  mode?: "plan" | "human" | "search" | "random";
}

/** Plays a mobile: the plan; a human-like player, who hangs the plan's candies in their own order and sometimes on a wrong hook first; a search that never sees the plan; or random taps. */
export function pilot(st: MobileStage, opts: MobileOpts = {}): Mobile {
  const { slip = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 9973 + 5);
  const m = newMobile(st);
  const put = (s: number, h: number) => {
    pick(m, s);
    hang(m, h);
  };
  if (mode === "plan") {
    for (const [s, h] of st.plan) put(s, h);
    return m;
  }
  const free = m.hooks.map((h, i) => (h.child < 0 && !isFixed(m, i) ? i : -1)).filter((i) => i >= 0);
  if (mode === "search") {
    const order = free.slice().reverse();
    for (const [s, h] of solve(st, 1, order)[0] ?? []) put(s, h);
    return m;
  }
  if (mode === "random") {
    for (let n = 0; n < 24 && !m.won; n++) {
      const slots = st.tray.map((_, i) => i).filter((i) => !m.used[i]);
      if (slots.length && rng() < 0.75) put(slots[Math.floor(rng() * slots.length)], free[Math.floor(rng() * free.length)]);
      else hang(m, free[Math.floor(rng() * free.length)]); // take one back
    }
    return m;
  }
  const order = st.plan.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (const [s, h] of order) {
    if (rng() < slip) {
      const wrong = free.filter((i) => !m.on[i] && i !== h);
      if (wrong.length) {
        const j = wrong[Math.floor(rng() * wrong.length)];
        put(s, j);
        hang(m, j); // sees the stick tip, takes it back
      }
    }
    put(s, h);
  }
  return m;
}

/** Human-like players: their own order, and one candy in four tried on a wrong hook first. */
export const HUMAN_HANGERS: MobileOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", slip: 0.25, seed }));

function shape(stage: number) {
  if (stage < 3) return { reach: 3, subs: [] as number[], candies: [3, 3], fixed: 0, maxW: 3 };
  if (stage < 9) return { reach: 3, subs: [], candies: [3, 4], fixed: stage < 5 ? 0 : 1, maxW: 4 };
  if (stage < 17) return { reach: 3, subs: [2], candies: [4, 5], fixed: 1, maxW: 4 };
  if (stage < 24) return { reach: 3, subs: [2, 2], candies: [5, 6], fixed: 1, maxW: 4 };
  return { reach: 4, subs: [2, 3], candies: [6, 7], fixed: 2, maxW: 5 };
}

const spread = (r: number) => [...Array.from({ length: r }, (_, i) => -(r - i)), ...Array.from({ length: r }, (_, i) => i + 1)];

export function buildStage(stage: number, variant = 0): MobileStage {
  const sh = shape(stage);
  for (let attempt = 0; attempt < 20000; attempt++) {
    const rng = mulberry(mixSeed(270000 + stage * 4231 + attempt * 9001, variant));
    const sticks: Stick[] = [{ hooks: spread(sh.reach), parent: -1, at: 0 }];
    // sub-sticks hang from hooks on opposite sides of the main stick
    const sides = [-1, 1].sort(() => rng() - 0.5);
    sh.subs.forEach((r, k) => {
      const side = sides[k % 2];
      // far enough out that the small stick swings clear of the middle (as drawn: 24 px a hook step on a small
      // stick, up to 40 on the main one)
      const unit = Math.min(40, 150 / sh.reach);
      const least = Math.ceil((r * 24 + 12) / unit);
      if (least > sh.reach) return;
      const at = side * (least + Math.floor(rng() * (sh.reach - least + 1)));
      if (sticks.some((s) => s.parent === 0 && s.at === at)) return;
      sticks.push({ hooks: spread(r), parent: 0, at });
    });
    if (sticks.length !== sh.subs.length + 1) continue;
    const st: MobileStage = { stage, sticks, fixed: [], tray: [], plan: [] };
    const hooks = hooksOf(st);
    const free = hooks.map((h, i) => (h.child < 0 ? i : -1)).filter((i) => i >= 0);
    const count = sh.candies[0] + Math.floor(rng() * (sh.candies[1] - sh.candies[0] + 1)) + sh.fixed;
    // build a level hanging stick by stick, the lowest first: random candies on all but one chosen hook, and the
    // last one's weight is whatever levels the stick (kept only if it's a whole candy we have)
    const on = hooks.map(() => 0);
    const probe = { stage: st, hooks, on };
    const per = sticks.map(() => 1);
    for (let k = sticks.length; k < count; k++) per[Math.floor(rng() * sticks.length)]++;
    let ok = true;
    for (let k = sticks.length - 1; k >= 0 && ok; k--) {
      const mine = free.filter((i) => hooks[i].stick === k);
      const childT = torque(probe, k);
      let done = false;
      for (let t = 0; t < 60 && !done; t++) {
        for (const i of mine) on[i] = 0;
        const pickN = Math.min(mine.length, per[k] + (childT === 0 ? 1 : 0));
        const chosen = mine.slice().sort(() => rng() - 0.5).slice(0, pickN);
        for (const i of chosen.slice(0, -1)) on[i] = 1 + Math.floor(rng() * sh.maxW);
        const last = chosen[chosen.length - 1];
        const T = torque(probe, k);
        const w = -T / hooks[last].d;
        if (Number.isInteger(w) && w >= 1 && w <= sh.maxW) {
          on[last] = w;
          done = true;
        }
      }
      if (!done) ok = false;
    }
    if (!ok) continue;
    if (!sticks.every((_, k) => torque(probe, k) === 0 && weightBelow(probe, k) > 0)) continue;
    if (!sticks.every((_, k) => hooks.some((h, i) => h.stick === k && h.d < 0 && (on[i] || h.child >= 0)) && hooks.some((h, i) => h.stick === k && h.d > 0 && (on[i] || h.child >= 0)))) continue;
    const hung = on.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
    const fixedHooks = hung.slice().sort(() => rng() - 0.5).slice(0, sh.fixed);
    st.fixed = fixedHooks.map((h) => [h, on[h]] as [number, number]);
    const rest = hung.filter((h) => !fixedHooks.includes(h)).sort(() => rng() - 0.5);
    st.tray = rest.map((h) => on[h]);
    st.plan = rest.map((h, s) => [s, h] as [number, number]);
    // a puzzle, not a giveaway: not too many answers
    const answers = solve(st, 40);
    if (!answers.length || answers.length >= 40) continue;
    if (!pilot(st).won) continue;
    if (!pilot(st, { mode: "search" }).won) continue;
    if (HUMAN_HANGERS.some((o) => !pilot(st, o).won)) continue;
    if (Array.from({ length: 16 }, (_, k) => k + 1).some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`candy-mobile stage ${stage + 1}: no fair mobile`);
}

export const MOBILE_STAGES: MobileStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
