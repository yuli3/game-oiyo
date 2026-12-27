/**
 * Fresh boards for the five-plot step puzzles (quiet-hunt, screen-kingdom, subway-conductor, emotion-weather).
 *
 * A seed below FORGE_BASE still names one of the hand-made boards, so old links and tests keep working.
 * A seed at or above it is `FORGE_BASE + run * RUN + round`: `run` is the random part, `round` counts the
 * boards solved in this run and sets how many moves the board needs (3, then 4, 5 and 6). Every forged
 * board is won by exactly one shortest line, the promise the hand-made boards make.
 */
import { forgeRandom, forgeSolvable } from "./puzzle-forge";

export const FORGE_BASE = 1000;
export const RUN = 64;

export function isForged(seed: number): boolean {
  return Number.isFinite(seed) && Math.trunc(seed) >= FORGE_BASE;
}

/** Moves the board at this seed needs: 3 for the first two boards of a run, rising to 6. */
export function forgePar(seed: number): number {
  const round = (Math.trunc(seed) - FORGE_BASE) % RUN;
  return Math.min(6, 3 + Math.floor(round / 2));
}

/** First board of a new run, from any 32-bit roll. */
export function startRun(roll: number): number {
  return FORGE_BASE + ((roll >>> 0) % 1_000_000) * RUN;
}

/** The board after this one: the next round of the same run, or a new run from a hand-made seed. */
export function nextForgeSeed(seed: number, mix: (n: number) => number): number {
  const s = Number.isFinite(seed) ? Math.trunc(seed) : 0;
  if (s < FORGE_BASE) return startRun(mix(s + 1));
  const round = (s - FORGE_BASE) % RUN;
  return round + 1 < RUN ? s + 1 : startRun(mix(s));
}

/**
 * Walks `par` random legal moves from a random start, takes where it lands as the goal, and keeps the board only
 * when that goal is reached by exactly one shortest line of `par` moves. Returns null if no board is found.
 */
export function forgeStrip<S, A>(opts: {
  seed: number;
  par: number;
  start: (rand: () => number) => S | null;
  acts: readonly A[];
  step: (state: S, act: A) => S;
  /** The start with `end` as its goal. */
  aim: (start: S, end: S) => S | null;
  key: (state: S) => string;
  outcome: (state: S) => "play" | "win" | "lose";
}): S | null {
  const { par, acts, step } = opts;
  const rand = forgeRandom(Math.imul(opts.seed >>> 0, 0x9e3779b1) ^ 0x5bd1e995);
  return forgeSolvable(
    rand,
    (r) => {
      const start = opts.start(r);
      if (start === null) return null;
      let cur: S = start;
      for (let i = 0; i < par; i += 1) {
        const open = acts.filter((a) => step(cur, a) !== cur);
        if (!open.length) return null;
        cur = step(cur, open[Math.floor(r() * open.length)]);
      }
      return opts.aim(start, cur);
    },
    acts,
    step,
    opts.key,
    opts.outcome,
    par,
    600,
  );
}
