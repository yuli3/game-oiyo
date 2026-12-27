/**
 * Lawn Glide (잔디 미끄럼) — an OIYO original slide-and-mow puzzle (2026-11-30).
 *
 * A robot mower sits on a lawn hemmed in by hedges and flower beds. Swipe and it glides in that direction until
 * something stops it, mowing every square it crosses. Mow the whole lawn before the battery runs out; the fewer
 * glides, the more stars.
 *
 * Pure and deterministic: every lawn is checked by a breadth-first search over (mower square, squares mowed) for its
 * fewest glides (its par), and against human-like and random players.
 */
import { mixSeed, rollFair } from "./stage-variety";

export const LAWN_SLUG = "lawn-glide";
export const STAGE_COUNT = 30;

export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export interface LawnStage {
  stage: number;
  w: number;
  h: number;
  /** 1 = hedge or flower bed, 0 = grass */
  walls: number[];
  start: number;
  /** the fewest glides that mow it all */
  par: number;
  /** one shortest way: the directions in order */
  plan: Dir[];
}

export interface Lawn {
  stage: LawnStage;
  at: number;
  mowed: boolean[];
  left: number; // grass squares not yet mowed
  moves: number;
  battery: number;
  won: boolean;
  over: boolean;
}

export function battery(st: LawnStage): number {
  return st.par + Math.ceil(st.par / 2) + 3;
}

export function newLawn(stage: LawnStage): Lawn {
  const mowed = stage.walls.map((v) => v === 1);
  mowed[stage.start] = true;
  const left = mowed.filter((v) => !v).length;
  return { stage, at: stage.start, mowed, left, moves: 0, battery: battery(stage), won: left === 0, over: left === 0 };
}

/** Where a glide from square `at` in direction d stops, and the squares it crosses (not counting `at`). */
export function glidePath(st: LawnStage, at: number, d: Dir): number[] {
  const out: number[] = [];
  let x = at % st.w;
  let y = Math.floor(at / st.w);
  for (;;) {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h || st.walls[ny * st.w + nx]) break;
    x = nx;
    y = ny;
    out.push(y * st.w + x);
  }
  return out;
}

/** Glides the mower; a direction that can't move it is no glide at all. Returns the squares newly mowed, or −1. */
export function glide(l: Lawn, d: Dir): number {
  if (l.over) return -1;
  const path = glidePath(l.stage, l.at, d);
  if (!path.length) return -1;
  let fresh = 0;
  for (const i of path) if (!l.mowed[i]) {
    l.mowed[i] = true;
    fresh++;
  }
  l.left -= fresh;
  l.at = path[path.length - 1];
  l.moves++;
  if (l.left === 0) {
    l.won = true;
    l.over = true;
  } else if (l.moves >= l.battery) l.over = true;
  return fresh;
}

export function starsFor(l: Lawn): number {
  if (!l.won) return 0;
  if (l.moves <= l.stage.par + 2) return 3;
  if (l.moves <= l.stage.par + 5) return 2;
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
 * Breadth-first search over (mower square, squares mowed) for the fewest glides that mow everything, giving up past
 * `cap` states. Null when there's no way (or the cap was hit).
 */
export function solve(st: LawnStage, cap = 400000): Dir[] | null {
  const cells = st.w * st.h;
  const bit = (i: number) => 1n << BigInt(i);
  let full = 0n;
  for (let i = 0; i < cells; i++) if (!st.walls[i]) full |= bit(i);
  // the squares each glide crosses, from every square and direction
  const paths: number[][][] = [];
  for (let i = 0; i < cells; i++) paths.push(([0, 1, 2, 3] as Dir[]).map((d) => (st.walls[i] ? [] : glidePath(st, i, d))));
  const pmask = paths.map((ps) => ps.map((p) => p.reduce((m, i) => m | bit(i), 0n)));
  const start = bit(st.start);
  const key = (at: number, m: bigint) => `${at}:${m.toString(36)}`;
  const seen = new Map<string, [string, Dir] | null>();
  seen.set(key(st.start, start), null);
  let frontier: Array<[number, bigint]> = [[st.start, start]];
  while (frontier.length) {
    const next: Array<[number, bigint]> = [];
    for (const [at, m] of frontier) {
      for (const d of [0, 1, 2, 3] as Dir[]) {
        const p = paths[at][d];
        if (!p.length) continue;
        const to = p[p.length - 1];
        const nm = m | pmask[at][d];
        const k = key(to, nm);
        if (seen.has(k)) continue;
        seen.set(k, [key(at, m), d]);
        if (nm === full) {
          const plan: Dir[] = [];
          let cur: string | undefined = k;
          for (;;) {
            const prev: [string, Dir] | null | undefined = seen.get(cur);
            if (!prev) break;
            plan.unshift(prev[1]);
            cur = prev[0];
          }
          return plan;
        }
        if (seen.size > cap) return null;
        next.push([to, nm]);
      }
    }
    frontier = next;
  }
  return null;
}

export interface LawnOpts {
  /** chance of a careless glide (any direction that moves) */
  slip?: number;
  seed?: number;
  mode?: "plan" | "human" | "random";
}

/** Plays a lawn: its plan, a player who looks a few glides ahead (and sometimes glides carelessly), or random glides. */
export function pilot(st: LawnStage, opts: LawnOpts = {}): Lawn {
  const { slip = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 4099 + 13);
  const l = newLawn(st);
  if (mode === "plan") {
    for (const d of st.plan) glide(l, d);
    return l;
  }
  const moving = (at: number) => ([0, 1, 2, 3] as Dir[]).filter((d) => glidePath(st, at, d).length > 0);
  if (mode === "random") {
    while (!l.over) {
      const ds = moving(l.at);
      glide(l, ds[Math.floor(rng() * ds.length)]);
    }
    return l;
  }
  // a player who looks three glides ahead for the most new grass, and avoids going back where they've just been
  const visits = new Map<string, number>();
  const score = (at: number, mowed: boolean[], depth: number): number => {
    if (depth === 0) return 0;
    let best = -1;
    for (const d of moving(at)) {
      const p = glidePath(st, at, d);
      const m = mowed.slice();
      let fresh = 0;
      for (const i of p) if (!m[i]) {
        m[i] = true;
        fresh++;
      }
      best = Math.max(best, fresh * (depth + 1) + score(p[p.length - 1], m, depth - 1));
    }
    return Math.max(0, best);
  };
  while (!l.over) {
    const ds = moving(l.at);
    let pick: Dir;
    if (rng() < slip) pick = ds[Math.floor(rng() * ds.length)];
    else {
      let best = -Infinity;
      pick = ds[0];
      for (const d of ds) {
        const p = glidePath(st, l.at, d);
        const m = l.mowed.slice();
        let fresh = 0;
        for (const i of p) if (!m[i]) {
          m[i] = true;
          fresh++;
        }
        const to = p[p.length - 1];
        const k = `${to}:${l.left - fresh}`;
        const v = fresh * 4 + score(to, m, 2) - (visits.get(k) ?? 0) * 6 + rng() * 0.5;
        if (v > best) {
          best = v;
          pick = d;
        }
      }
    }
    glide(l, pick);
    const k = `${l.at}:${l.left}`;
    visits.set(k, (visits.get(k) ?? 0) + 1);
  }
  return l;
}

/** Human-like players: three glides of lookahead, and one glide in six careless. */
export const HUMAN_MOWERS: LawnOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", slip: 1 / 6, seed }));

function shape(stage: number) {
  if (stage < 3) return { w: 5, h: 5, segs: [4, 5], par: [3, 6] };
  if (stage < 8) return { w: 6, h: 6, segs: [6, 8], par: [5, 9] };
  if (stage < 15) return { w: 6, h: 8, segs: [8, 11], par: [7, 12] };
  if (stage < 23) return { w: 7, h: 9, segs: [10, 13], par: [9, 14] };
  return { w: 8, h: 10, segs: [12, 16], par: [11, 17] };
}

/**
 * Carves a lawn out of solid hedge by gliding: each glide clears a run of squares and keeps the square after it as
 * hedge, so the mower really does stop there. Whatever was never cleared stays hedge.
 */
function carve(w: number, h: number, segs: number, rng: () => number): { walls: number[]; start: number } | null {
  const carved = new Array(w * h).fill(false);
  const keep = new Array(w * h).fill(false); // must stay hedge
  let at = Math.floor(rng() * w * h);
  const start = at;
  carved[at] = true;
  let last = -1;
  for (let k = 0; k < segs; k++) {
    let ok = false;
    for (let tries = 0; tries < 20 && !ok; tries++) {
      const d = Math.floor(rng() * 4) as Dir;
      if (d === last || (last >= 0 && d === ((last + 2) % 4))) continue;
      const x = at % w;
      const y = Math.floor(at / w);
      const room = d === 0 ? y : d === 1 ? w - 1 - x : d === 2 ? h - 1 - y : x;
      if (room < 1) continue;
      const len = 1 + Math.floor(rng() * room);
      const cells: number[] = [];
      for (let j = 1; j <= len; j++) cells.push((y + DY[d] * j) * w + x + DX[d] * j);
      if (cells.some((i) => keep[i])) continue;
      const ex = x + DX[d] * (len + 1);
      const ey = y + DY[d] * (len + 1);
      const inside = ex >= 0 && ey >= 0 && ex < w && ey < h;
      if (inside && carved[ey * w + ex]) continue; // it would glide on past the end
      if (inside) keep[ey * w + ex] = true;
      for (const i of cells) carved[i] = true;
      at = cells[cells.length - 1];
      last = d;
      ok = true;
    }
    if (!ok) return null;
  }
  return { walls: carved.map((c) => (c ? 0 : 1)), start };
}

function rollStage(stage: number, variant: number): LawnStage {
  const sh = shape(stage);
  const { w, h } = sh;
  for (let attempt = 0; attempt < 3000; attempt++) {
    const rng = mulberry(mixSeed(512000 + stage * 6151 + attempt * 104729, variant));
    const c = carve(w, h, sh.segs[0] + Math.floor(rng() * (sh.segs[1] - sh.segs[0] + 1)), rng);
    if (!c) continue;
    const grass = c.walls.filter((v) => !v).length;
    if (grass < w * h * 0.45) continue; // a lawn, not a few paths
    const st: LawnStage = { stage, w, h, walls: c.walls, start: c.start, par: 0, plan: [] };
    const plan = solve(st);
    if (!plan || plan.length < sh.par[0] || plan.length > sh.par[1]) continue;
    st.par = plan.length;
    st.plan = plan;
    if (HUMAN_MOWERS.filter((o) => pilot(st, o).won).length < 7) continue;
    if (Array.from({ length: 16 }, (_, k) => k + 1).some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`lawn-glide stage ${stage + 1}: no fair lawn`);
}

/** A fresh layout per play (stage-variety), kept only if it is as fair as the original boards. */
export function buildStage(stage: number, variant = 0): LawnStage {
  return rollFair(variant, (v) => rollStage(stage, v), (st) => [11, 12, 13, 14].every((seed) => pilot(st, { ...HUMAN_MOWERS[0], slip: 0.25, seed }).won) && [1, 2, 3, 4, 5, 6, 21, 22, 23, 24].every((seed) => !pilot(st, { mode: "random", seed }).won));
}

export const LAWN_STAGES: LawnStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
