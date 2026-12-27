/**
 * Stretch Bridge (쭉쭉 다리) — an OIYO original hold-to-grow bridge game (2026-11-30).
 *
 * A hamster stands on a tower of stacked biscuits with a breadstick in its paws. Hold to make the breadstick grow
 * upward, let go and it tips over forward: if its tip lands on the next tower, the hamster scurries across. Too short
 * or too long and it tumbles, costing a heart; the gap is tried again. Later towers are narrower, and some slide back
 * and forth. Landing in a tower's middle strip is a perfect.
 *
 * Pure and deterministic: fixed 1/120 s ticks. Every gap's plan (press and let-go ticks) is found by search on the same
 * ticks a player gets, and every stage is checked against human-like and random players.
 */
import { mixSeed } from "./stage-variety";

export const STRETCH_SLUG = "stretch-bridge";
export const STAGE_COUNT = 30;
export const DT = 1 / 120;
export const HEARTS = 3;
/** ticks the stick takes to tip over */
export const FALL = 36;
/** ticks the hamster takes to cross, or to tumble */
export const WALK = 60;
/** the half width of a tower's perfect strip */
export const PERFECT = 4;
/** where the hamster's tower edge sits on screen */
export const EDGE = 90;

export interface Gap {
  /** from the tower edge to the next tower's left side, and its width */
  dist: number;
  width: number;
  /** a sliding tower: how far either way, and how fast (radians a tick); 0 if it stays put */
  sway: number;
  speed: number;
}

export interface StretchStage {
  stage: number;
  /** how fast the stick grows, px a tick */
  grow: number;
  gaps: Gap[];
  /** per gap: [press tick, let-go tick], counted from when the gap is ready */
  plan: Array<[number, number]>;
}

export type Phase = "ready" | "grow" | "fall" | "walk" | "tumble" | "done";

export interface Run {
  stage: StretchStage;
  gap: number;
  phase: Phase;
  tick: number; // ticks into this phase
  readyTick: number; // ticks since the gap became ready (a sliding tower moves with it)
  stick: number;
  hearts: number;
  falls: number;
  perfects: number;
  last: "" | "short" | "long" | "good" | "perfect";
  won: boolean;
  over: boolean;
}

export function newRun(stage: StretchStage): Run {
  return { stage, gap: 0, phase: "ready", tick: 0, readyTick: 0, stick: 0, hearts: HEARTS, falls: 0, perfects: 0, last: "", won: false, over: false };
}

/** Where the next tower's left side is, `t` ticks after the gap became ready. */
export function towerLeft(g: Gap, t: number): number {
  return g.dist + (g.sway ? Math.sin(t * g.speed) * g.sway : 0);
}

/** Presses (down) or lets go: pressing on a ready gap starts the stick; letting go tips it. */
export function press(r: Run, down: boolean): void {
  if (r.over) return;
  if (down && r.phase === "ready") {
    r.phase = "grow";
    r.tick = 0;
  } else if (!down && r.phase === "grow") {
    r.phase = "fall";
    r.tick = 0;
  }
}

/** One 1/120 s tick. */
export function step(r: Run): void {
  if (r.over) return;
  r.tick++;
  const g = r.stage.gaps[r.gap];
  if (r.phase === "ready" || r.phase === "grow" || r.phase === "fall") r.readyTick++;
  if (r.phase === "grow") r.stick = Math.min(400, r.stick + r.stage.grow);
  else if (r.phase === "fall" && r.tick >= FALL) {
    // the tip lands: on the tower, short of it, or past it
    const left = towerLeft(g, r.readyTick);
    const tip = r.stick;
    if (tip < left) r.last = "short";
    else if (tip > left + g.width) r.last = "long";
    else r.last = Math.abs(tip - (left + g.width / 2)) <= PERFECT ? "perfect" : "good";
    if (r.last === "perfect") r.perfects++;
    r.phase = r.last === "short" || r.last === "long" ? "tumble" : "walk";
    r.tick = 0;
  } else if (r.phase === "walk" && r.tick >= WALK) {
    r.gap++;
    if (r.gap >= r.stage.gaps.length) {
      r.won = true;
      r.over = true;
      r.phase = "done";
      return;
    }
    r.phase = "ready";
    r.tick = 0;
    r.readyTick = 0;
    r.stick = 0;
  } else if (r.phase === "tumble" && r.tick >= WALK) {
    r.hearts--;
    r.falls++;
    if (r.hearts <= 0) {
      r.over = true;
      r.phase = "done";
      return;
    }
    r.phase = "ready";
    r.tick = 0;
    r.readyTick = 0;
    r.stick = 0;
  }
}

export function starsFor(r: Run): number {
  if (!r.won) return 0;
  return r.falls === 0 ? 3 : r.falls === 1 ? 2 : 1;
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
 * Where the tip lands against the tower, for a press at tick d and a let-go at tick u (from ready): the stick grows
 * for u − d ticks, and lands FALL ticks after the let-go.
 */
export function landing(st: StretchStage, g: Gap, d: number, u: number): number {
  const stick = Math.min(400, (u - d) * st.grow);
  const left = towerLeft(g, u + FALL);
  return stick - (left + g.width / 2); // 0 is the middle
}

/** The plan for one gap: press at once (or wait for a sliding tower), let go when the tip will land in the middle. */
export function planGap(st: StretchStage, g: Gap): [number, number] | null {
  let best: [number, number] | null = null;
  let err = Infinity;
  for (let d = 0; d <= (g.sway ? 180 : 0); d += 6) {
    for (let u = d + 1; u < d + 600; u++) {
      const e = Math.abs(landing(st, g, d, u));
      if (e < err) {
        err = e;
        best = [d, u];
      }
    }
    if (err <= 1) break;
  }
  return best && err <= PERFECT ? best : null;
}

export interface StretchOpts {
  /** spread of the let-go moment, in ticks either way */
  timing?: number;
  /** how far off a player's guess of the stick's length is, as a share of it either way */
  judge?: number;
  seed?: number;
  mode?: "plan" | "human" | "random";
}

/** Plays a stage: the plan's exact ticks; a human-like player, whose let-go is a few ticks off; or random holds. */
export function pilot(st: StretchStage, opts: StretchOpts = {}): Run {
  const { timing = 0, judge = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 4241 + 9);
  const r = newRun(st);
  let acts: Array<[number, boolean]> = [];
  let key = -1;
  for (let guard = 0; guard < 200000 && !r.over; guard++) {
    if (r.phase === "ready" && r.readyTick === 0 && key !== r.gap * 10 + r.falls) {
      key = r.gap * 10 + r.falls;
      const [d, u] = st.plan[r.gap];
      if (mode === "plan") acts = [[d, true], [u, false]];
      else if (mode === "human") {
        const slip = Math.round((rng() * 2 - 1) * timing + (u - d) * (rng() * 2 - 1) * judge);
        acts = [[d, true], [Math.max(d + 1, u + slip), false]];
      } else {
        const d0 = Math.floor(rng() * 60);
        acts = [[d0, true], [d0 + 5 + Math.floor(rng() * 300), false]];
      }
    }
    if (r.phase === "ready" || r.phase === "grow") for (const [t, down] of acts) if (t === r.readyTick) press(r, down);
    step(r);
  }
  return r;
}

/** Human-like players: misjudge the length by up to 8 %, and let go within ±4 ticks (about 33 ms) of that. */
export const HUMAN_BUILDERS: StretchOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", timing: 4, judge: 0.08, seed }));

function shape(stage: number) {
  return {
    gaps: Math.min(12, 4 + Math.floor(stage / 3)),
    grow: Math.round((1.4 + 0.03 * stage) * 100) / 100,
    width: [Math.max(22, 64 - stage * 1.4), Math.max(30, 84 - stage * 1.6)],
    dist: [40, Math.min(170, 110 + stage * 2)], // the next tower always fits on screen
    sway: stage < 14 ? 0 : stage < 22 ? 0.25 : 0.45, // share of gaps whose tower slides
  };
}

export function buildStage(stage: number, variant = 0): StretchStage {
  const sh = shape(stage);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry(mixSeed(441000 + stage * 2903 + attempt * 6151, variant));
    const gaps: Gap[] = [];
    for (let k = 0; k < sh.gaps; k++) {
      const moving = rng() < sh.sway;
      gaps.push({
        dist: Math.round(sh.dist[0] + rng() * (sh.dist[1] - sh.dist[0])),
        width: Math.round(sh.width[0] + rng() * (sh.width[1] - sh.width[0])),
        sway: moving ? Math.round(14 + rng() * 16) : 0,
        speed: moving ? Math.round((0.02 + rng() * 0.015) * 10000) / 10000 : 0,
      });
    }
    const plan = gaps.map((g) => planGap({ stage, grow: sh.grow, gaps, plan: [] }, g));
    if (plan.some((p) => !p)) continue;
    const st: StretchStage = { stage, grow: sh.grow, gaps, plan: plan as Array<[number, number]> };
    const planned = pilot(st);
    if (!planned.won || planned.falls) continue;
    if (HUMAN_BUILDERS.filter((o) => pilot(st, o).won).length < 7) continue;
    if (Array.from({ length: 16 }, (_, k) => k + 1).some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`stretch-bridge stage ${stage + 1}: no fair run`);
}

export const STRETCH_STAGES: StretchStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
