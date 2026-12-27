/**
 * Shortest-solution search for the turned-board proofs (stage-variety tests). Counts every shortest
 * winning action sequence (through shared states too), and returns its length, the count and one example.
 * Used by the `*.variety.test.ts` proofs and by the puzzle forge (puzzle-forge.ts) when a page forges a board.
 */
export interface Shortest<A> {
  length: number;
  ways: number;
  example: A[] | null;
}

export function shortestWins<S, A>(
  start: S,
  acts: readonly A[],
  step: (state: S, act: A) => S,
  key: (state: S) => string,
  outcome: (state: S) => "play" | "win" | "lose",
): Shortest<A> {
  const dist = new Map<string, number>([[key(start), 0]]);
  const ways = new Map<string, number>([[key(start), 1]]);
  const via = new Map<string, A[]>([[key(start), []]]);
  const queue: S[] = [start];
  let best = Number.POSITIVE_INFINITY;
  let total = 0;
  let example: A[] | null = null;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const k = key(cur);
    const d = dist.get(k) ?? 0;
    if (d >= best) continue;
    const w = ways.get(k) ?? 0;
    for (const act of acts) {
      const next = step(cur, act);
      if (next === cur) continue;
      const o = outcome(next);
      if (o === "lose") continue;
      if (o === "win") {
        if (d + 1 < best) [best, total, example] = [d + 1, 0, [...(via.get(k) ?? []), act]];
        total += w;
        continue;
      }
      const nk = key(next);
      const nd = dist.get(nk);
      if (nd === undefined) {
        dist.set(nk, d + 1);
        ways.set(nk, w);
        via.set(nk, [...(via.get(k) ?? []), act]);
        queue.push(next);
      } else if (nd === d + 1) {
        ways.set(nk, (ways.get(nk) ?? 0) + w);
      }
    }
  }
  return { length: best, ways: total, example };
}
