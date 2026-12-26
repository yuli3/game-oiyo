/**
 * Fair Slice (반반 자르기) — an OIYO original one-cut slicing game (2026-11-30).
 *
 * Toast, pizza, cheese and cake come to the board one at a time. Swipe one straight cut across each so its two sides
 * come out in the asked share — half and half at first, then a third or a quarter — without cutting through the
 * cherries on top. A cut outside the band costs a heart and that one comes back; the fewer misses, the more stars.
 *
 * Pure and deterministic: every round's planned cut is found by bisection on the same area sums a player gets, and every
 * stage is checked against human-like cutters (a few pixels and degrees off) and random cutters.
 */
import { mixSeed, rollFair } from "./stage-variety";

export const SLICE_SLUG = "fair-slice";
export const STAGE_COUNT = 30;
export const HEARTS = 3;
/** the board's centre, where every food sits */
export const CX = 180;
export const CY = 300;

export type Pt = [number, number];

export interface Round {
  /** the outline, as x, y pairs */
  shape: number[];
  /** which food it is (art only) */
  food: number;
  /** the smaller side's share to aim for: 1/2, 1/3 or 1/4 */
  share: number;
  /** cherries not to cut: x, y, r triples */
  toppings: number[];
  /** the planned cut, as a swipe from (x0, y0) to (x1, y1) */
  plan: [number, number, number, number];
}

export interface SliceStage {
  stage: number;
  tol: number;
  rounds: Round[];
}

export interface Board {
  stage: SliceStage;
  round: number;
  hearts: number;
  misses: number;
  /** how far off each finished round's cut was (share points) */
  errors: number[];
  last: "" | "good" | "off" | "cherry";
  won: boolean;
  over: boolean;
}

export function newBoard(stage: SliceStage): Board {
  return { stage, round: 0, hearts: HEARTS, misses: 0, errors: [], last: "", won: false, over: false };
}

export function area(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}

export const points = (flat: number[]): Pt[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]] as Pt);

/** The part of a polygon on the left of the line a→b (Sutherland–Hodgman against one half-plane). */
function clipLeft(poly: Pt[], a: Pt, b: Pt): Pt[] {
  const side = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp >= 0) !== (sq >= 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/** The two pieces a cut through a and b leaves (left of a→b first), for drawing. */
export function pieces(shape: number[], a: Pt, b: Pt): [Pt[], Pt[]] {
  const poly = points(shape);
  return [clipLeft(poly, a, b), clipLeft(poly, b, a)];
}

/** The share of the shape's area on the smaller side of the line through a and b (0 if it misses). */
export function splitShare(shape: number[], a: Pt, b: Pt): number {
  const poly = points(shape);
  const all = area(poly);
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return 0;
  const left = clipLeft(poly, a, b);
  const l = left.length >= 3 ? area(left) : 0;
  return Math.min(l, all - l) / all;
}

/** Whether the line through a and b passes through any cherry. */
export function hitsTopping(toppings: number[], a: Pt, b: Pt, margin = 0): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1e-6) return false;
  for (let i = 0; i < toppings.length; i += 3) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - toppings[i + 1]) - (a[0] - toppings[i]) * (b[1] - a[1])) / len;
    if (d < toppings[i + 2] + margin) return true;
  }
  return false;
}

/** Cuts the current round along the line through a and b. Returns false when the line misses the food. */
export function cut(bd: Board, a: Pt, b: Pt): boolean {
  if (bd.over) return false;
  const r = bd.stage.rounds[bd.round];
  const share = splitShare(r.shape, a, b);
  if (share < 0.01) return false;
  const err = Math.abs(share - r.share);
  const cherry = hitsTopping(r.toppings, a, b);
  if (!cherry && err <= bd.stage.tol) {
    bd.last = "good";
    bd.errors.push(err);
    bd.round++;
    if (bd.round >= bd.stage.rounds.length) {
      bd.won = true;
      bd.over = true;
    }
    return true;
  }
  bd.last = cherry ? "cherry" : "off";
  bd.hearts--;
  bd.misses++;
  if (bd.hearts <= 0) bd.over = true;
  return true;
}

export function starsFor(bd: Board): number {
  if (!bd.won) return 0;
  return bd.misses === 0 ? 3 : bd.misses === 1 ? 2 : 1;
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

/** The foods: name key and outline maker (unit size, centred). */
export const FOODS = ["toast", "pizza", "cheese", "sandwich", "cookie", "cake", "melon", "pie", "cracker", "tart", "jelly", "waffle"];

function outline(kind: number): Pt[] {
  const ring = (n: number, r: (a: number) => number, start = -Math.PI / 2): Pt[] =>
    Array.from({ length: n }, (_, i) => {
      const a = start + (i / n) * Math.PI * 2;
      return [Math.cos(a) * r(a), Math.sin(a) * r(a)] as Pt;
    });
  switch (kind) {
    case 0: return [[-1, -1], [1, -1], [1, 1], [-1, 1]]; // toast
    case 1: return ring(32, () => 1.05); // pizza
    case 2: return [[0, -1.15], [1.1, 0.85], [-1.1, 0.85]]; // cheese wedge
    case 3: return [[-1.25, -0.75], [1.25, -0.75], [1.25, 0.75], [-1.25, 0.75]]; // sandwich
    case 4: return ring(10, (a) => (Math.round(((a + Math.PI / 2) / (Math.PI * 2)) * 10) % 2 ? 0.55 : 1.1)); // star cookie
    case 5: return Array.from({ length: 40 }, (_, i) => {
      const t = (i / 40) * Math.PI * 2;
      return [0.068 * 16 * Math.sin(t) ** 3, -0.068 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] as Pt;
    }); // heart cake
    case 6: return [...Array.from({ length: 17 }, (_, i) => [Math.cos(Math.PI + (i / 16) * Math.PI) * 1.2, Math.sin(Math.PI + (i / 16) * Math.PI) * 1.2 + 0.45] as Pt)]; // melon slice (half disc)
    case 7: return ring(6, () => 1.08); // hexagon pie
    case 8: return [[-1, -1.1], [0.2, -1.1], [0.2, -0.1], [1.1, -0.1], [1.1, 1], [-1, 1]]; // L cracker
    case 9: return [[-0.7, -0.9], [0.7, -0.9], [1.2, 0.9], [-1.2, 0.9]]; // trapezoid tart
    case 10: return [[-0.4, -1.2], [0.4, -1.2], [0.4, -0.4], [1.2, -0.4], [1.2, 0.4], [0.4, 0.4], [0.4, 1.2], [-0.4, 1.2], [-0.4, 0.4], [-1.2, 0.4], [-1.2, -0.4], [-0.4, -0.4]]; // cross jelly
    default: return ring(5, () => 1.1); // pentagon waffle
  }
}

const SIMPLE = [0, 1, 2, 3];
const MIDDLE = [0, 1, 2, 3, 6, 7, 9, 11];
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** Where the infinite line through p in direction (dx, dy) crosses the board's box (so a swipe stays on screen). */
function onBoard(p: Pt, dx: number, dy: number): [number, number, number, number] {
  const box = [16, 90, 344, 510];
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const [o, d, lo, hi] of [[p[0], dx, box[0], box[2]], [p[1], dy, box[1], box[3]]]) {
    if (Math.abs(d) < 1e-9) continue;
    const a = (lo - o) / d;
    const b = (hi - o) / d;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  const r = (v: number) => Math.round(v * 10) / 10;
  return [r(p[0] + dx * t0), r(p[1] + dy * t0), r(p[0] + dx * t1), r(p[1] + dy * t1)];
}

/** Finds a cut at angle θ that leaves exactly `share` on one side (bisection on the offset), or null. */
export function cutAt(shape: number[], share: number, theta: number): [number, number, number, number] | null {
  const dx = Math.cos(theta);
  const dy = Math.sin(theta);
  const nx = -dy;
  const ny = dx;
  const left = (off: number) => {
    const p: Pt = [CX + nx * off, CY + ny * off];
    const poly = points(shape);
    const l = clipLeft(poly, p, [p[0] + dx, p[1] + dy]);
    return (l.length >= 3 ? area(l) : 0) / area(poly);
  };
  // the left side shrinks as the line moves along the normal; find where it equals the share
  let lo = -200;
  let hi = 200;
  const falling = left(lo) > left(hi);
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if ((left(mid) > share) === falling) lo = mid;
    else hi = mid;
  }
  const off = (lo + hi) / 2;
  const p: Pt = [CX + nx * off, CY + ny * off];
  const c = onBoard(p, dx, dy);
  const got = splitShare(shape, [c[0], c[1]], [c[2], c[3]]);
  return Math.abs(got - share) < 0.004 ? c : null;
}

export interface SliceOpts {
  /** how far a cut can land from the planned line: pixels sideways, and degrees */
  offset?: number;
  angle?: number;
  seed?: number;
  mode?: "plan" | "human" | "random";
}

/** Plays a stage: the planned cuts; a human-like cutter, a few pixels and degrees off each time; or random cuts. */
export function pilot(st: SliceStage, opts: SliceOpts = {}): Board {
  const { offset = 0, angle = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 5003 + 17);
  const bd = newBoard(st);
  for (let guard = 0; guard < 60 && !bd.over; guard++) {
    const r = st.rounds[bd.round];
    const [x0, y0, x1, y1] = r.plan;
    if (mode === "plan") {
      cut(bd, [x0, y0], [x1, y1]);
      continue;
    }
    if (mode === "random") {
      const a = rng() * Math.PI;
      const p: Pt = [CX + (rng() * 2 - 1) * 110, CY + (rng() * 2 - 1) * 110];
      cut(bd, p, [p[0] + Math.cos(a), p[1] + Math.sin(a)]);
      continue;
    }
    // aim at the planned line, a little off: turned about its middle, shifted sideways
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const th = Math.atan2(y1 - y0, x1 - x0) + ((rng() * 2 - 1) * angle * Math.PI) / 180;
    const sh = (rng() * 2 - 1) * offset;
    const p: Pt = [mx - Math.sin(th) * sh, my + Math.cos(th) * sh];
    cut(bd, p, [p[0] + Math.cos(th), p[1] + Math.sin(th)]);
  }
  return bd;
}

/** Human-like cutters: within 8 px and 5° of the right cut. */
export const HUMAN_CUTTERS: SliceOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", offset: 8, angle: 5, seed }));

function shapeOf(stage: number) {
  return {
    rounds: stage < 10 ? 3 : stage < 20 ? 4 : 5,
    shares: stage < 8 ? [0.5] : stage < 18 ? [0.5, 1 / 3] : [0.5, 1 / 3, 0.25],
    foods: stage < 4 ? SIMPLE : stage < 12 ? MIDDLE : ALL,
    toppings: stage < 12 ? [0, 0] : stage < 22 ? [1, 2] : [2, 3],
    tol: Math.round(Math.max(0.035, 0.065 - 0.001 * stage) * 1000) / 1000,
  };
}

function rollStage(stage: number, variant: number): SliceStage {
  const sh = shapeOf(stage);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry(mixSeed(615000 + stage * 3373 + attempt * 7349, variant));
    const rounds: Round[] = [];
    let ok = true;
    for (let k = 0; k < sh.rounds && ok; k++) {
      const food = sh.foods[Math.floor(rng() * sh.foods.length)];
      const size = 95 + rng() * 30;
      const rot = rng() * Math.PI * 2;
      const pts = outline(food).map(([x, y]) => {
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        return [Math.round((CX + (x * c - y * s) * size) * 10) / 10, Math.round((CY + (x * s + y * c) * size) * 10) / 10] as Pt;
      });
      const shape = pts.flat();
      const share = sh.shares[Math.floor(rng() * sh.shares.length)];
      // cherries inside the food, not too close to each other
      const toppings: number[] = [];
      const nt = sh.toppings[0] + Math.floor(rng() * (sh.toppings[1] - sh.toppings[0] + 1));
      for (let t = 0; t < 60 && toppings.length / 3 < nt; t++) {
        const x = CX + (rng() * 2 - 1) * size * 0.6;
        const y = CY + (rng() * 2 - 1) * size * 0.6;
        const inside = splitShare(shape, [x, y], [x + 1, y]) > 0.05 && splitShare(shape, [x, y], [x, y + 1]) > 0.05;
        const apart = Array.from({ length: toppings.length / 3 }, (_, j) => Math.hypot(toppings[3 * j] - x, toppings[3 * j + 1] - y)).every((d) => d > 40);
        if (inside && apart) toppings.push(Math.round(x), Math.round(y), 9);
      }
      // the planned cut: a random angle that leaves the share and stays well clear of the cherries
      let plan: [number, number, number, number] | null = null;
      const angles = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI).sort(() => rng() - 0.5);
      for (const th of angles) {
        const c = cutAt(shape, share, th);
        if (c && !hitsTopping(toppings, [c[0], c[1]], [c[2], c[3]], 14)) {
          plan = c;
          break;
        }
      }
      if (!plan) ok = false;
      else rounds.push({ shape, food, share, toppings, plan });
    }
    if (!ok) continue;
    const st: SliceStage = { stage, tol: sh.tol, rounds };
    const planned = pilot(st);
    if (!planned.won || planned.misses) continue;
    if (HUMAN_CUTTERS.filter((o) => pilot(st, o).won).length < 7) continue;
    if (Array.from({ length: 16 }, (_, k) => k + 1).some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`fair-slice stage ${stage + 1}: no fair board`);
}

/** A fresh layout per play (stage-variety), kept only if it is as fair as the original boards. */
export function buildStage(stage: number, variant = 0): SliceStage {
  return rollFair(variant, (v) => rollStage(stage, v), (st) => [11, 12, 13, 14].every((seed) => pilot(st, { ...HUMAN_CUTTERS[0], offset: 9, seed }).won));
}

export const SLICE_STAGES: SliceStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
