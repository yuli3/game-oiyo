/**
 * Ten Pairs (10 짝꿍) — an OIYO original number-matching puzzle (2026-11-30).
 *
 * A grid of digits. Tap two that are the same or add up to 10 and they're crossed out — if nothing but crossed-out
 * squares lies between them along a row, a column or a diagonal, or if one comes straight after the other in reading
 * order (wrapping from a row's end to the next row's start). A row crossed out completely is taken away. Clear the
 * whole grid; undo as often as you like, but the fewer undos, the more stars.
 *
 * Pure and deterministic: every grid is built backwards from an empty one by slipping in pairs that sit next to each
 * other in reading order, so crossing them out in the opposite order always clears it. Checked against human-like
 * players (who search with undo) and random players (who don't).
 */

export const TEN_SLUG = "ten-pairs";
export const STAGE_COUNT = 30;

export interface TenStage {
  stage: number;
  w: number;
  /** the digits in reading order (rows of w) */
  digits: number[];
  /** one way to clear it: pairs of indices into `digits`, in order */
  plan: Array<[number, number]>;
}

export interface Grid {
  stage: TenStage;
  /** crossed out? (by index into the stage's digits) */
  gone: boolean[];
  /** the cleared pairs so far, for undo */
  history: Array<[number, number]>;
  undos: number;
  moves: number;
  won: boolean;
}

export function newGrid(stage: TenStage): Grid {
  return { stage, gone: stage.digits.map(() => false), history: [], undos: 0, moves: 0, won: false };
}

export const matches = (a: number, b: number) => a === b || a + b === 10;

/**
 * Where each digit sits now: whole crossed-out rows are taken away, so later rows move up. Returns, for each index,
 * its [row, column] (or null if its row is gone).
 */
export function layout(g: Pick<Grid, "stage" | "gone">): Array<[number, number] | null> {
  const { w, digits } = g.stage;
  const rows = Math.ceil(digits.length / w);
  const out: Array<[number, number] | null> = digits.map(() => null);
  let r = 0;
  for (let row = 0; row < rows; row++) {
    const idx = Array.from({ length: w }, (_, c) => row * w + c).filter((i) => i < digits.length);
    if (idx.every((i) => g.gone[i])) continue;
    for (const i of idx) out[i] = [r, i % w];
    r++;
  }
  return out;
}

/** Whether two digits can be paired now: they match, and nothing uncrossed lies between them in one of the ways. */
function cellsOf(at: Array<[number, number] | null>): Map<number, number> {
  const cell = new Map<number, number>();
  at.forEach((p, i) => {
    if (p) cell.set(p[0] * 64 + p[1], i);
  });
  return cell;
}

export function canPair(g: Pick<Grid, "stage" | "gone">, a: number, b: number, at = layout(g), cell = cellsOf(at)): boolean {
  const { digits } = g.stage;
  if (a === b || g.gone[a] || g.gone[b] || !matches(digits[a], digits[b])) return false;
  // reading order: nothing uncrossed between them
  const [lo, hi] = a < b ? [a, b] : [b, a];
  let clear = true;
  for (let i = lo + 1; i < hi && clear; i++) if (!g.gone[i]) clear = false;
  if (clear) return true;
  const pa = at[a];
  const pb = at[b];
  if (!pa || !pb) return false;
  const dr = pb[0] - pa[0];
  const dc = pb[1] - pa[1];
  if (!(dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc))) return false;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  const sr = Math.sign(dr);
  const sc = Math.sign(dc);
  for (let k = 1; k < steps; k++) {
    const i = cell.get((pa[0] + sr * k) * 64 + pa[1] + sc * k);
    if (i !== undefined && !g.gone[i]) return false;
  }
  return true;
}

/** Every pair that can be crossed out now. */
export function allPairs(g: Pick<Grid, "stage" | "gone">): Array<[number, number]> {
  const at = layout(g);
  const cell = cellsOf(at);
  const live = g.stage.digits.map((_, i) => i).filter((i) => !g.gone[i]);
  const out: Array<[number, number]> = [];
  for (let x = 0; x < live.length; x++) for (let y = x + 1; y < live.length; y++) if (canPair(g, live[x], live[y], at, cell)) out.push([live[x], live[y]]);
  return out;
}

export function pair(g: Grid, a: number, b: number): boolean {
  if (g.won || !canPair(g, a, b)) return false;
  g.gone[a] = true;
  g.gone[b] = true;
  g.history.push([a, b]);
  g.moves++;
  if (g.gone.every(Boolean)) g.won = true;
  return true;
}

export function undo(g: Grid): boolean {
  if (g.won || !g.history.length) return false;
  const [a, b] = g.history.pop() as [number, number];
  g.gone[a] = false;
  g.gone[b] = false;
  g.undos++;
  return true;
}

export function starsFor(g: Grid): number {
  if (!g.won) return 0;
  if (g.undos <= 3) return 3;
  if (g.undos <= 10) return 2;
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

export interface TenOpts {
  seed?: number;
  /** how many undos a player will make before giving up */
  patience?: number;
  /** chance of taking whatever pair catches the eye instead of thinking */
  hasty?: number;
  mode?: "plan" | "human" | "random";
}

/**
 * Plays a grid: the plan; a human-like player, who prefers pairs that sit together and backs up with undo at a dead
 * end (trying something else there); or a random player who never undoes.
 */
export function pilot(st: TenStage, opts: TenOpts = {}): Grid {
  const { seed = 1, patience = 40, hasty = 0, mode = "plan" } = opts;
  const rng = mulberry(seed * 3301 + 29);
  const g = newGrid(st);
  if (mode === "plan") {
    for (const [a, b] of st.plan) pair(g, a, b);
    return g;
  }
  if (mode === "random") {
    for (;;) {
      const ps = allPairs(g);
      if (!ps.length || g.won) return g;
      const [a, b] = ps[Math.floor(rng() * ps.length)];
      pair(g, a, b);
    }
  }
  // depth-first with undo: at each step, the untried pairs in this player's order of preference
  const tried: Array<Set<string>> = [new Set()];
  for (let guard = 0; guard < 4000 && !g.won; guard++) {
    const depth = g.history.length;
    while (tried.length <= depth) tried.push(new Set());
    const ps = allPairs(g).filter(([a, b]) => !tried[depth].has(`${a},${b}`));
    if (!ps.length) {
      if (g.undos >= patience || !undo(g)) return g;
      tried.length = depth; // forget choices below this point
      continue;
    }
    // reading-order neighbours look the most natural; ties and haste are random
    const score = ([a, b]: [number, number]) => (Math.abs(a - b) === 1 ? 2 : 0) + (rng() < hasty ? 3 : 0) + rng();
    let best = ps[0];
    let bs = -1;
    for (const p of ps) {
      const s = score(p);
      if (s > bs) {
        bs = s;
        best = p;
      }
    }
    tried[depth].add(`${best[0]},${best[1]}`);
    pair(g, best[0], best[1]);
  }
  return g;
}

/** Human-like players: prefer neighbouring pairs, sometimes grab whatever catches the eye, and undo at dead ends. */
export const HUMAN_PAIRERS: TenOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", hasty: 0.3, patience: 40, seed }));

function shape(stage: number) {
  if (stage < 3) return { w: 5, rows: 4 };
  if (stage < 8) return { w: 6, rows: 4 };
  if (stage < 15) return { w: 7, rows: 4 };
  if (stage < 23) return { w: 8, rows: 5 };
  return { w: 9, rows: 6 };
}

export function buildStage(stage: number): TenStage {
  const sh = shape(stage);
  const n = sh.w * sh.rows;
  for (let attempt = 0; attempt < 600; attempt++) {
    const rng = mulberry(160000 + stage * 4973 + attempt * 7919);
    // slip pairs into a growing line, each pair side by side when it goes in; undoing that is a way to clear it
    const line: Array<{ d: number; id: number }> = [];
    const pairs: Array<[number, number]> = [];
    for (let k = 0; k < n / 2; k++) {
      const a = 1 + Math.floor(rng() * 9);
      const b = rng() < 0.2 ? a : 10 - a;
      const at = Math.floor(rng() * (line.length + 1));
      line.splice(at, 0, { d: a, id: 2 * k }, { d: b, id: 2 * k + 1 });
      pairs.push([2 * k, 2 * k + 1]);
    }
    const digits = line.map((x) => x.d);
    const pos = new Map(line.map((x, i) => [x.id, i]));
    const plan = pairs.reverse().map(([p, q]) => [pos.get(p)!, pos.get(q)!].sort((x, y) => x - y) as [number, number]);
    const st: TenStage = { stage, w: sh.w, digits, plan };
    if (!pilot(st).won) continue;
    // not a giveaway: a careless player gets stuck
    // (the smallest grids are meant to be gentle, so a lucky random player may get through one now and then)
    if (Array.from({ length: 32 }, (_, k) => k + 1).filter((seed) => pilot(st, { mode: "random", seed }).won).length > (stage < 8 ? 6 : 4)) continue;
    if (HUMAN_PAIRERS.filter((o) => pilot(st, o).won).length < 7) continue;
    return st;
  }
  throw new Error(`ten-pairs stage ${stage + 1}: no fair grid`);
}

export { TEN_STAGES } from "./ten-pairs-stages";
