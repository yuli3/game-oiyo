/**
 * Petal Rings (꽃잎 맞추기) — an OIYO original ring-turning puzzle (2026-11-30).
 *
 * A flower is made of rings of coloured petals around its middle. Tap a ring and it turns one petal clockwise —
 * and so do the rings tied to it (shown by a ribbon), some of them the other way. Line the rings up so that every
 * spoke from the middle out is a single colour. The fewer turns, the more stars.
 *
 * Pure and deterministic: every flower is scrambled from a lined-up one by random taps, and a breadth-first search over
 * every ring's turn gives its par. Checked against human-like players (a few turns of lookahead) and random tappers.
 */

export const PETAL_SLUG = "petal-rings";
export const STAGE_COUNT = 30;

export interface PetalStage {
  stage: number;
  /** petals per ring */
  k: number;
  /** the colour pattern every ring shares, k long (repeats every `period` petals) */
  pattern: number[];
  period: number;
  /** what tapping ring r turns: for each ring, a turn (+1 clockwise, −1 the other way, 0 none) */
  links: number[][];
  /** each ring's starting turn (how far clockwise it sits from lined up) */
  start: number[];
  par: number;
  /** a shortest way: rings to tap, in order */
  plan: number[];
}

export interface Flower {
  stage: PetalStage;
  turn: number[];
  moves: number;
  limit: number;
  won: boolean;
  over: boolean;
}

export const limitFor = (st: PetalStage) => st.par * 2 + 4;

/** Lined up: every ring turned the same, give or take whole repeats of the pattern. */
export function lined(st: PetalStage, turn: number[]): boolean {
  return turn.every((t) => ((t - turn[0]) % st.period + st.period) % st.period === 0);
}

export function newFlower(stage: PetalStage): Flower {
  return { stage, turn: stage.start.slice(), moves: 0, limit: limitFor(stage), won: lined(stage, stage.start), over: false };
}

/** The colour of ring r's petal at spoke a. */
export function petal(st: PetalStage, turn: number[], r: number, a: number): number {
  return st.pattern[(((a - turn[r]) % st.k) + st.k) % st.k];
}

export function tap(f: Flower, r: number): boolean {
  if (f.over || r < 0 || r >= f.turn.length) return false;
  f.stage.links[r].forEach((d, j) => {
    f.turn[j] = (((f.turn[j] + d) % f.stage.k) + f.stage.k) % f.stage.k;
  });
  f.moves++;
  if (lined(f.stage, f.turn)) {
    f.won = true;
    f.over = true;
  } else if (f.moves >= f.limit) f.over = true;
  return true;
}

export function starsFor(f: Flower): number {
  if (!f.won) return 0;
  if (f.moves <= f.stage.par + 2) return 3;
  if (f.moves <= f.stage.par + 6) return 2;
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

const key = (turn: number[]) => turn.join(",");

/** Breadth-first search from the start over every ring's turn, for the fewest taps that line it up. */
export function solve(st: PetalStage): number[] | null {
  const seen = new Map<string, [string, number] | null>();
  seen.set(key(st.start), null);
  let frontier = [st.start.slice()];
  if (lined(st, st.start)) return [];
  while (frontier.length) {
    const next: number[][] = [];
    for (const t of frontier) {
      for (let r = 0; r < t.length; r++) {
        const u = t.map((v, j) => (((v + st.links[r][j]) % st.k) + st.k) % st.k);
        const ku = key(u);
        if (seen.has(ku)) continue;
        seen.set(ku, [key(t), r]);
        if (lined(st, u)) {
          const plan: number[] = [];
          let cur: string = ku;
          for (;;) {
            const p = seen.get(cur);
            if (!p) break;
            plan.unshift(p[1]);
            cur = p[0];
          }
          return plan;
        }
        next.push(u);
      }
    }
    frontier = next;
  }
  return null;
}

export interface PetalOpts {
  /** chance of a careless tap */
  slip?: number;
  seed?: number;
  mode?: "plan" | "human" | "random";
}

/** How far the rings are from lined up: for each ring, the turns it is away from ring 0 (in the short direction). */
function mismatch(st: PetalStage, t: number[]): number {
  let m = 0;
  for (let r = 1; r < t.length; r++) {
    const d = (((t[r] - t[0]) % st.period) + st.period) % st.period;
    m += Math.min(d, st.period - d);
  }
  return m;
}

/** Plays a flower: its plan; a human-like player who looks two taps ahead; or random taps. */
export function pilot(st: PetalStage, opts: PetalOpts = {}): Flower {
  const { slip = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 2711 + 31);
  const f = newFlower(st);
  if (mode === "plan") {
    for (const r of st.plan) tap(f, r);
    return f;
  }
  const n = st.start.length;
  if (mode === "random") {
    while (!f.over) tap(f, Math.floor(rng() * n));
    return f;
  }
  const after = (t: number[], r: number) => t.map((v, j) => (((v + st.links[r][j]) % st.k) + st.k) % st.k);
  const visits = new Map<string, number>();
  while (!f.over) {
    let pick = 0;
    if (rng() < slip) pick = Math.floor(rng() * n);
    else {
      let best = Infinity;
      for (let r = 0; r < n; r++) {
        const u = after(f.turn, r);
        let v = mismatch(st, u) * 3;
        // and the best tap after it
        let second = Infinity;
        for (let q = 0; q < n; q++) second = Math.min(second, mismatch(st, after(u, q)));
        v += second + (visits.get(key(u)) ?? 0) * 4 + rng() * 0.5;
        if (lined(st, u)) v = -1;
        if (v < best) {
          best = v;
          pick = r;
        }
      }
    }
    tap(f, pick);
    visits.set(key(f.turn), (visits.get(key(f.turn)) ?? 0) + 1);
  }
  return f;
}

/** Human-like players: two taps of lookahead, and one tap in six careless. */
export const HUMAN_TURNERS: PetalOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", slip: 1 / 6, seed }));

function shape(stage: number) {
  // rings, petals, colours in the pattern, how the taps are tied, how far to scramble, and the par band
  if (stage < 3) return { rings: 3, k: 6, colours: 3, tie: 0, scramble: 5, par: [3, 5] };
  if (stage < 8) return { rings: 3, k: 6, colours: 3, tie: 1, scramble: 6, par: [3, 6] };
  if (stage < 15) return { rings: 3, k: 8, colours: 4, tie: 2, scramble: 8, par: [4, 8] };
  if (stage < 23) return { rings: 4, k: 8, colours: 4, tie: 2, scramble: 10, par: [6, 10] };
  return { rings: 5, k: 8, colours: 4, tie: 3, scramble: 14, par: [7, 12] };
}

export function buildStage(stage: number): PetalStage {
  const sh = shape(stage);
  for (let attempt = 0; attempt < 2000; attempt++) {
    const rng = mulberry(720000 + stage * 3907 + attempt * 6311);
    const n = sh.rings;
    // the shared pattern: every colour at least once, and no turn short of a full one looks the same
    const pattern = Array.from({ length: sh.k }, (_, a) => (a < sh.colours ? a : Math.floor(rng() * sh.colours))).sort(() => rng() - 0.5);
    const period = Array.from({ length: sh.k }, (_, p) => p + 1).find((p) => sh.k % p === 0 && pattern.every((c, a) => c === pattern[(a + p) % sh.k])) ?? sh.k;
    if (period !== sh.k) continue;
    // ties: none at first; then a ring drags its outer neighbour; then some the other way, or the one inside it too
    const links: number[][] = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, j) => (j === r ? 1 : 0)));
    if (sh.tie >= 1) for (let r = 0; r < n - 1; r++) if (rng() < 0.6) links[r][r + 1] = sh.tie >= 2 && rng() < 0.5 ? -1 : 1;
    if (sh.tie >= 3) for (let r = 1; r < n; r++) if (rng() < 0.3) links[r][r - 1] = rng() < 0.5 ? -1 : 1;
    const start = Array.from({ length: n }, () => 0);
    for (let s = 0; s < sh.scramble; s++) {
      const r = Math.floor(rng() * n);
      links[r].forEach((d, j) => (start[j] = (((start[j] + d) % sh.k) + sh.k) % sh.k));
    }
    const st: PetalStage = { stage, k: sh.k, pattern, period, links, start, par: 0, plan: [] };
    if (lined(st, start)) continue;
    const plan = solve(st);
    if (!plan || plan.length < sh.par[0] || plan.length > sh.par[1]) continue;
    st.par = plan.length;
    st.plan = plan;
    if (HUMAN_TURNERS.filter((o) => pilot(st, o).won).length < 7) continue;
    // (the first flowers are meant to be gentle, so a lucky random tapper may get one now and then)
    if (Array.from({ length: 16 }, (_, k) => k + 1).filter((seed) => pilot(st, { mode: "random", seed }).won).length > (stage < 5 ? 4 : 1)) continue;
    return st;
  }
  throw new Error(`petal-rings stage ${stage + 1}: no fair flower`);
}

export const PETAL_STAGES: PetalStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
