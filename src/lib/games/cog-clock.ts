/**
 * Cog Clock (톱니 시계) — an OIYO original gear-chain puzzle (2026-11-30).
 *
 * The back of a stopped clock is a board of hexagonal pegs. A wound spring turns one gear clockwise; the clock's hands
 * sit on gears that each have to turn a set way. Put gears from the tray on empty pegs: gears on neighbouring pegs mesh,
 * and each turns the opposite way to the one driving it. Three gears that all touch one another jam, and a jam stops
 * the whole train. Get every hand turning its own way; the fewer gears, the more stars.
 *
 * Pure and deterministic: every board is solved by a search (gear trains added one hand at a time, never jamming) for
 * its plan, and checked against a second search that never sees the plan and against random players.
 */
import { mixSeed } from "./stage-variety";

export const COG_SLUG = "cog-clock";
export const STAGE_COUNT = 30;

/** What sits on a peg before you start. */
export const Peg = {
  Empty: 0,
  Blocked: 1, // no peg
  Spring: 2, // the driving gear (turns clockwise)
  Hand: 3, // a hand's gear that must turn its own way
  Fixed: 4, // a gear already bolted on (can't be taken off)
} as const;
export type Peg = (typeof Peg)[keyof typeof Peg];

export interface CogStage {
  stage: number;
  w: number;
  h: number;
  pegs: Peg[];
  /** for each Hand peg (in board order), the way it must turn: 0 clockwise (like the spring), 1 anticlockwise */
  want: number[];
  /** gears in the tray */
  tray: number;
  /** the planned gears, in order */
  plan: number[];
}

export interface Clock {
  stage: CogStage;
  placed: boolean[];
  used: number;
  taps: number;
  /** the way each peg's gear turns: 0 clockwise, 1 anticlockwise, −1 still */
  spin: number[];
  jammed: boolean;
  won: boolean;
}

/** The (up to six) neighbouring pegs on a board of rows that shift half a peg right on odd rows. */
export function neighbours(w: number, h: number, i: number): number[] {
  const x = i % w;
  const y = Math.floor(i / w);
  const odd = y % 2 === 1;
  const d = odd
    ? [[0, -1], [1, -1], [-1, 0], [1, 0], [0, 1], [1, 1]]
    : [[-1, -1], [0, -1], [-1, 0], [1, 0], [-1, 1], [0, 1]];
  const out: number[] = [];
  for (const [dx, dy] of d) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
  }
  return out;
}

export const hands = (st: CogStage) => st.pegs.map((p, i) => (p === Peg.Hand ? i : -1)).filter((i) => i >= 0);

const isGear = (st: CogStage, placed: boolean[], i: number) => placed[i] || st.pegs[i] === Peg.Spring || st.pegs[i] === Peg.Hand || st.pegs[i] === Peg.Fixed;

/** Turns the train from the spring: every gear reached gets its way, unless a jam stops them all. */
export function turn(st: CogStage, placed: boolean[]): { spin: number[]; jammed: boolean } {
  const spin = new Array(st.pegs.length).fill(-1);
  const spring = st.pegs.indexOf(Peg.Spring);
  spin[spring] = 0;
  const queue = [spring];
  let jammed = false;
  while (queue.length) {
    const i = queue.shift() as number;
    for (const j of neighbours(st.w, st.h, i)) {
      if (!isGear(st, placed, j)) continue;
      if (spin[j] < 0) {
        spin[j] = 1 - spin[i];
        queue.push(j);
      } else if (spin[j] === spin[i]) jammed = true;
    }
  }
  if (jammed) for (let i = 0; i < spin.length; i++) if (spin[i] >= 0) spin[i] = -2; // −2: in the train, but jammed
  return { spin, jammed };
}

function refresh(c: Clock): void {
  const t = turn(c.stage, c.placed);
  c.spin = t.spin;
  c.jammed = t.jammed;
  const hs = hands(c.stage);
  c.won = !c.jammed && hs.every((i, k) => c.spin[i] === c.stage.want[k]);
}

export function newClock(stage: CogStage): Clock {
  const c: Clock = { stage, placed: new Array(stage.pegs.length).fill(false), used: 0, taps: 0, spin: [], jammed: false, won: false };
  refresh(c);
  return c;
}

/** Taps a peg: an empty one gets a gear from the tray, one of your gears goes back. True if anything changed. */
export function tap(c: Clock, i: number): boolean {
  if (c.won || i < 0 || i >= c.placed.length) return false;
  if (c.placed[i]) {
    c.placed[i] = false;
    c.used--;
  } else {
    if (c.stage.pegs[i] !== Peg.Empty || c.used >= c.stage.tray) return false;
    c.placed[i] = true;
    c.used++;
  }
  c.taps++;
  refresh(c);
  return true;
}

export function starsFor(c: Clock): number {
  if (!c.won) return 0;
  if (c.used <= c.stage.plan.length + 1) return 3;
  if (c.used <= c.stage.plan.length + 2) return 2;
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
 * Adds gear trains one hand at a time (in `order`), each the shortest that reaches its hand turning the right way
 * with no jam and no other hand turning wrong. Gears are only ever added. Null if some hand can't be reached within
 * `depth` gears.
 */
export function solve(st: CogStage, order?: number[], depth = 9, nodeCap = 400000): number[] | null {
  const hs = hands(st);
  const ks = order ?? hs.map((_, k) => k);
  const placed = new Array(st.pegs.length).fill(false);
  const plan: number[] = [];
  let nodes = 0;
  // fine as it stands: no jam, and every hand in the train turns its own way
  const fine = () => {
    const t = turn(st, placed);
    if (t.jammed) return null;
    for (let k = 0; k < hs.length; k++) if (t.spin[hs[k]] >= 0 && t.spin[hs[k]] !== st.want[k]) return null;
    return t.spin;
  };
  for (const k of ks) {
    const goal = hs[k];
    if ((fine() ?? [])[goal] === st.want[k]) continue;
    let found: number[] | null = null;
    for (let limit = 1; limit <= depth && !found; limit++) {
      const path: number[] = [];
      const dfs = (): boolean => {
        if (++nodes > nodeCap) return false;
        const spin = fine();
        if (!spin) return false;
        if (spin[goal] === st.want[k]) return true;
        if (path.length >= limit) return false;
        // the next gear goes next to the last one (or anywhere next to the train for the first)
        const from = path.length ? [path[path.length - 1]] : spin.map((v, i) => (v >= 0 ? i : -1)).filter((i) => i >= 0);
        const tried = new Set<number>();
        for (const f of from) for (const j of neighbours(st.w, st.h, f)) {
          if (tried.has(j) || placed[j] || st.pegs[j] !== Peg.Empty) continue;
          tried.add(j);
          placed[j] = true;
          path.push(j);
          if (dfs()) return true;
          path.pop();
          placed[j] = false;
        }
        return false;
      };
      if (dfs()) found = path.slice();
    }
    if (!found) return null;
    plan.push(...found);
  }
  return fine() && hs.every((g, k) => (fine() as number[])[g] === st.want[k]) ? plan : null;
}

export interface CogOpts {
  /** chance of putting a gear on a wrong peg first (then taking it off) */
  slip?: number;
  seed?: number;
  mode?: "plan" | "human" | "search" | "random";
}

/**
 * Plays a board: the plan; a human-like player, who lays the plan's gears for the hands in their own order and
 * sometimes tries a wrong peg first; a search that never sees the plan; or random taps.
 */
export function pilot(st: CogStage, opts: CogOpts = {}): Clock {
  const { slip = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 6007 + 11);
  const c = newClock(st);
  if (mode === "plan") {
    for (const i of st.plan) tap(c, i);
    return c;
  }
  if (mode === "search") {
    const hs = hands(st);
    const order = hs.map((_, k) => k).reverse();
    for (const i of solve(st, order) ?? []) tap(c, i);
    return c;
  }
  if (mode === "random") {
    const free = st.pegs.map((p, i) => (p === Peg.Empty ? i : -1)).filter((i) => i >= 0);
    for (let n = 0; n < 60 && !c.won; n++) tap(c, free[Math.floor(rng() * free.length)]);
    return c;
  }
  for (const i of st.plan) {
    if (rng() < slip) {
      // a wrong peg next to the right one: they see it jam or turn a hand the wrong way, and take it back
      const near = neighbours(st.w, st.h, i).filter((j) => st.pegs[j] === Peg.Empty && !c.placed[j]);
      if (near.length) {
        const j = near[Math.floor(rng() * near.length)];
        if (tap(c, j)) tap(c, j);
      }
    }
    tap(c, i);
  }
  return c;
}

/** Human-like players: one gear in four tried on a wrong peg first. */
export const HUMAN_FITTERS: CogOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", slip: 0.25, seed }));

function shape(stage: number) {
  if (stage < 3) return { w: 4, h: 5, hands: 1, blocked: [2, 3], fixed: 0, par: [2, 4] };
  if (stage < 9) return { w: 5, h: 6, hands: stage < 6 ? 1 : 2, blocked: [3, 5], fixed: 0, par: [3, 6] };
  if (stage < 17) return { w: 6, h: 7, hands: 2, blocked: [5, 8], fixed: stage < 12 ? 0 : 1, par: [5, 9] };
  if (stage < 24) return { w: 6, h: 8, hands: 3, blocked: [6, 10], fixed: 1, par: [7, 11] };
  return { w: 7, h: 8, hands: 3, blocked: [8, 12], fixed: 2, par: [8, 13] };
}

export function buildStage(stage: number, variant = 0): CogStage {
  const sh = shape(stage);
  const { w, h } = sh;
  const dist = (a: number, b: number) => {
    // rough hex distance on the shifted rows
    const ay = Math.floor(a / w);
    const by = Math.floor(b / w);
    const aq = (a % w) - Math.floor(ay / 2);
    const bq = (b % w) - Math.floor(by / 2);
    const dq = aq - bq;
    const dr = ay - by;
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
  };
  for (let attempt = 0; attempt < 4000; attempt++) {
    const rng = mulberry(mixSeed(330000 + stage * 2741 + attempt * 15013, variant));
    const pegs: Peg[] = new Array(w * h).fill(Peg.Empty);
    const pick = () => {
      for (;;) {
        const i = Math.floor(rng() * w * h);
        if (pegs[i] === Peg.Empty) return i;
      }
    };
    const spring = pick();
    pegs[spring] = Peg.Spring;
    const hs: number[] = [];
    for (let k = 0; k < sh.hands; k++) {
      let i = pick();
      for (let t = 0; t < 30 && (dist(i, spring) < 3 || hs.some((j) => dist(i, j) < 2)); t++) i = pick();
      pegs[i] = Peg.Hand;
      hs.push(i);
    }
    const blocked = sh.blocked[0] + Math.floor(rng() * (sh.blocked[1] - sh.blocked[0] + 1));
    for (let k = 0; k < blocked; k++) pegs[pick()] = Peg.Blocked;
    for (let k = 0; k < sh.fixed; k++) {
      const i = pick();
      // a bolted gear never sits right next to the spring or a hand
      if ([spring, ...hs].some((j) => neighbours(w, h, j).includes(i))) continue;
      pegs[i] = Peg.Fixed;
    }
    const want = pegs.map((p, i) => (p === Peg.Hand ? i : -1)).filter((i) => i >= 0).map(() => (rng() < 0.5 ? 0 : 1));
    const st: CogStage = { stage, w, h, pegs, want, tray: 0, plan: [] };
    if (turn(st, new Array(w * h).fill(false)).spin.some((v, i) => v >= 0 && pegs[i] === Peg.Hand)) continue; // a hand already in the train
    const plan = solve(st);
    if (!plan || plan.length < sh.par[0] || plan.length > sh.par[1]) continue;
    st.plan = plan;
    st.tray = plan.length + 3;
    if (!pilot(st).won) continue;
    if (!pilot(st, { mode: "search" }).won) continue;
    if (HUMAN_FITTERS.some((o) => !pilot(st, o).won)) continue;
    if (Array.from({ length: 16 }, (_, k) => k + 1).some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`cog-clock stage ${stage + 1}: no fair board`);
}

export const COG_STAGES: CogStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
