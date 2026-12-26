import { shortestWins } from "./variety-search";
/**
 * Puzzle forge (stage-variety): builds a fresh goal for a small step puzzle at a set shortest distance from a
 * random start, with exactly one shortest line, the same promise the hand-made stages make. Runs in the page,
 * so it stays a plain breadth-first search over a few thousand states at most.
 */
export interface Reached<S> {
  state: S;
  key: string;
  ways: number;
}

/** Every state whose shortest distance from `start` is exactly `depth`, with how many shortest lines reach it. */
export function statesAtDistance<S, A>(
  start: S,
  acts: readonly A[],
  step: (state: S, act: A) => S,
  key: (state: S) => string,
  depth: number,
  alive: (state: S) => boolean = () => true,
): Reached<S>[] {
  const dist = new Map<string, number>([[key(start), 0]]);
  const ways = new Map<string, number>([[key(start), 1]]);
  const seen = new Map<string, S>([[key(start), start]]);
  let frontier: S[] = [start];
  for (let d = 0; d < depth; d += 1) {
    const next: S[] = [];
    for (const cur of frontier) {
      const k = key(cur);
      const w = ways.get(k) ?? 0;
      if (!alive(cur)) continue;
      for (const act of acts) {
        const after = step(cur, act);
        if (after === cur) continue;
        const nk = key(after);
        const nd = dist.get(nk);
        if (nd === undefined) {
          dist.set(nk, d + 1);
          ways.set(nk, w);
          seen.set(nk, after);
          next.push(after);
        } else if (nd === d + 1) {
          ways.set(nk, (ways.get(nk) ?? 0) + w);
        }
      }
    }
    frontier = next;
  }
  return frontier.map((state) => ({ state, key: key(state), ways: ways.get(key(state)) ?? 0 }));
}

/** Small deterministic generator for the forge, so one variant always forges the same board. */
export function forgeRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Tries random starts until one has a goal at exactly `depth` with a single shortest line, and returns the start
 * and that goal state, or null after `tries` starts (the caller then keeps its hand-made stage).
 */
export function forgeUnique<S, A>(
  rand: () => number,
  makeStart: (rand: () => number) => S | null,
  acts: readonly A[],
  step: (state: S, act: A) => S,
  key: (state: S) => string,
  depth: number,
  alive?: (state: S) => boolean,
  tries = 40,
): { start: S; goal: S } | null {
  for (let t = 0; t < tries; t += 1) {
    const start = makeStart(rand);
    if (start === null) continue;
    const lone = statesAtDistance(start, acts, step, key, depth, alive).filter((r) => r.ways === 1);
    if (lone.length) return { start, goal: lone[Math.floor(rand() * lone.length)].state };
  }
  return null;
}

/**
 * Tries random whole puzzles (start and goal together) until one is won in exactly `par` moves by a single
 * shortest line, and returns it, or null after `tries` (the caller then keeps its hand-made stage).
 */
export function forgeSolvable<S, A>(
  rand: () => number,
  make: (rand: () => number) => S | null,
  acts: readonly A[],
  step: (state: S, act: A) => S,
  key: (state: S) => string,
  outcome: (state: S) => "play" | "win" | "lose",
  par: number,
  tries = 400,
): S | null {
  for (let t = 0; t < tries; t += 1) {
    const start = make(rand);
    if (start === null || outcome(start) !== "play") continue;
    const r = shortestWins(start, acts, step, key, outcome);
    if (r.length === par && r.ways === 1) return start;
  }
  return null;
}

/**
 * Lengths of the shortest winning lines, each state visited once: the count the hand-made stage tests use when
 * they promise "one shortest line" (an empty list means no win within the cap).
 */
export function firstShortest<S, A>(
  start: S,
  acts: readonly A[],
  step: (state: S, act: A) => S,
  key: (state: S) => string,
  outcome: (state: S) => "play" | "win" | "lose",
): number[] {
  const seen = new Set<string>([key(start)]);
  const queue: { state: S; depth: number }[] = [{ state: start, depth: 0 }];
  const wins: number[] = [];
  let limit = Number.POSITIVE_INFINITY;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (cur.depth >= limit) continue;
    for (const act of acts) {
      const next = step(cur.state, act);
      if (next === cur.state) continue;
      const depth = cur.depth + 1;
      const o = outcome(next);
      if (o === "win") {
        if (depth < limit) [limit, wins.length] = [depth, 0];
        if (depth === limit) wins.push(depth);
        continue;
      }
      if (o !== "play" || depth >= limit || seen.has(key(next))) continue;
      seen.add(key(next));
      queue.push({ state: next, depth });
    }
  }
  return wins;
}
