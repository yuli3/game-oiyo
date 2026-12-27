/**
 * Fizz Fill (탄산 가득) — an OIYO original pour-to-the-line timing game (2026-11-30).
 *
 * Glasses slide under a soda tap one at a time. Hold to pour, let go to stop. Fizzy drinks pour with a head of foam
 * that settles back into the drink, and the tap drips on a moment after you let go, so you have to stop early. Settle
 * every glass inside the line's band without the foam spilling over the rim. A spill or an overfill costs a heart and
 * the glass starts again; topping up a glass that's short is always fine.
 *
 * Pure and deterministic: fixed 1/120 s ticks. Every stage's plan (when to press and when to let go, in ticks) is
 * found by search on the same steps a player gets, and every stage is checked against human-like and random pourers.
 */
import { mixSeed } from "./stage-variety";

export const FIZZ_SLUG = "fizz-fill";
export const STAGE_COUNT = 30;
export const DT = 1 / 120;
export const HEARTS = 3;
/** ticks a new glass takes to slide in under the tap */
export const SLIDE = 60;
/** ticks a full glass sits in the light before the next one */
export const SERVE = 48;
/** foam takes this much more room than the drink it came from */
export const FOAM_X = 2.2;
/** the share of settling foam that turns back into drink */
export const CONV = 0.35;
/** foam below this counts as settled */
export const SETTLED = 0.004;

export interface Cup {
  drink: number; // which drink (art and colour)
  line: number; // the target level, 0–1 of the glass
  tol: number; // how far either side of the line still counts
  rate: number; // glass-fulls a second while pouring
  foamy: number; // the share of the stream that comes out as foam
  settle: number; // how fast foam settles, per second
  lag: number; // ticks the tap keeps dripping after you let go
}

export interface FizzStage {
  stage: number;
  cups: Cup[];
  /** per glass, the planned pours as [press tick, let-go tick], counted from when the glass is ready */
  plan: Array<Array<[number, number]>>;
}

export type Phase = "slide" | "ready" | "serve" | "done";

export interface Bar {
  stage: FizzStage;
  cup: number;
  phase: Phase;
  tick: number; // ticks into this phase
  liquid: number;
  foam: number;
  holding: boolean;
  drip: number; // ticks of drip left
  hearts: number;
  spills: number;
  /** what went wrong with the last glass, if anything */
  last: "" | "spill" | "over" | "good";
  won: boolean;
  over: boolean;
}

export function newBar(stage: FizzStage): Bar {
  return { stage, cup: 0, phase: "slide", tick: 0, liquid: 0, foam: 0, holding: false, drip: 0, hearts: HEARTS, spills: 0, last: "", won: false, over: false };
}

/** Whether the tap is running (held, or still dripping). */
export const flowing = (b: Bar) => b.holding || b.drip > 0;

/** Presses or lets go of the tap; only counts while a glass is under it. */
export function press(b: Bar, down: boolean): void {
  if (b.over || b.phase !== "ready") {
    b.holding = false;
    return;
  }
  if (b.holding && !down) b.drip = b.stage.cups[b.cup].lag;
  if (down) b.drip = 0;
  b.holding = down;
}

function fail(b: Bar, why: "spill" | "over"): void {
  b.hearts--;
  b.spills++;
  b.last = why;
  b.holding = false;
  b.drip = 0;
  if (b.hearts <= 0) {
    b.over = true;
    b.phase = "done";
    return;
  }
  b.liquid = 0;
  b.foam = 0;
  b.phase = "slide";
  b.tick = 0;
}

/** One 1/120 s tick. */
export function step(b: Bar): void {
  if (b.over) return;
  b.tick++;
  if (b.phase === "slide") {
    if (b.tick >= SLIDE) {
      b.phase = "ready";
      b.tick = 0;
    }
    return;
  }
  if (b.phase === "serve") {
    if (b.tick >= SERVE) {
      b.cup++;
      b.liquid = 0;
      b.foam = 0;
      if (b.cup >= b.stage.cups.length) {
        b.won = true;
        b.over = true;
        b.phase = "done";
      } else {
        b.phase = "slide";
        b.tick = 0;
      }
    }
    return;
  }
  const c = b.stage.cups[b.cup];
  if (flowing(b)) {
    b.liquid += c.rate * (1 - c.foamy) * DT;
    b.foam += c.rate * c.foamy * FOAM_X * DT;
    if (!b.holding) b.drip--;
  }
  const d = b.foam * c.settle * DT;
  b.foam -= d;
  b.liquid += d * CONV;
  if (b.liquid + b.foam > 1) return fail(b, "spill");
  if (b.liquid > c.line + c.tol) return fail(b, "over");
  if (!flowing(b) && b.foam < SETTLED && b.liquid >= c.line - c.tol) {
    b.last = "good";
    b.phase = "serve";
    b.tick = 0;
    b.holding = false;
  }
}

export function starsFor(b: Bar): number {
  if (!b.won) return 0;
  return b.spills === 0 ? 3 : b.spills === 1 ? 2 : 1;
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

/** Steps a glass `ticks` times with the tap running for the first `flow` of them (exactly as step() does). */
function run(c: Cup, liquid: number, foam: number, flow: number, ticks: number): { liquid: number; foam: number; peak: number } {
  let L = liquid;
  let F = foam;
  let peak = L + F;
  for (let k = 0; k < ticks; k++) {
    if (k < flow) {
      L += c.rate * (1 - c.foamy) * DT;
      F += c.rate * c.foamy * FOAM_X * DT;
    }
    const d = F * c.settle * DT;
    F -= d;
    L += d * CONV;
    peak = Math.max(peak, L + F);
  }
  return { liquid: L, foam: F, peak };
}

/** Holds the tap for `ticks` (it drips on for the glass's lag) and lets the foam settle. */
function trial(c: Cup, liquid: number, foam: number, ticks: number): { liquid: number; peak: number } {
  const flow = ticks + c.lag;
  const r = run(c, liquid, foam, flow, flow);
  const s = run(c, r.liquid, r.foam, 0, settleTicks(c, r.foam));
  return { liquid: s.liquid, peak: Math.max(r.peak, s.peak) };
}

/** How long foam from this state takes to settle with the tap off, in ticks. */
function settleTicks(c: Cup, foam: number): number {
  return Math.max(0, Math.ceil(Math.log(SETTLED / Math.max(foam, SETTLED)) / Math.log(1 - c.settle * DT)) + 1);
}

/** The pour (in ticks) that settles closest to `target` from this state without spilling, or −1. */
export function pourFor(c: Cup, liquid: number, foam: number, target: number): number {
  // the settled level only rises with a longer pour, and so does the peak: search on it
  let lo = 1;
  let hi = 1200;
  if (trial(c, liquid, foam, lo).liquid > target + c.tol) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (trial(c, liquid, foam, mid).liquid >= target) hi = mid;
    else lo = mid + 1;
  }
  let best = -1;
  let err = Infinity;
  for (const t of [lo - 1, lo]) {
    if (t < 1) continue;
    const r = trial(c, liquid, foam, t);
    if (r.peak > 1) continue;
    const e = Math.abs(r.liquid - target);
    if (e < err) {
      err = e;
      best = t;
    }
  }
  return best;
}

/**
 * Plans a glass: one pour if it fits; otherwise pour to just short of the rim, wait for the foam to settle, and pour
 * again (as often as it takes). Null if no plan lands in the band.
 */
export function planCup(c: Cup): Array<[number, number]> | null {
  const pours: Array<[number, number]> = [];
  let L = 0;
  let F = 0;
  let at = 0;
  for (let n = 0; n < 4; n++) {
    const t = pourFor(c, L, F, c.line);
    if (t > 0) {
      const r = trial(c, L, F, t);
      if (Math.abs(r.liquid - c.line) <= c.tol * 0.4) {
        pours.push([at, at + t]);
        return pours;
      }
    }
    // a safe first pour: the longest that peaks under 92 % of the glass and stays well short of the line
    let lo = 0;
    let hi = 1200;
    const ok = (t: number) => {
      const r = trial(c, L, F, t);
      return r.peak <= 0.92 && r.liquid <= c.line - c.tol * 2;
    };
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ok(mid)) lo = mid;
      else hi = mid - 1;
    }
    const safe = lo;
    if (safe < 6) return null;
    pours.push([at, at + safe]);
    // replay it, then wait for the foam to mostly settle (and a beat more) before the next pour
    const r = run(c, L, F, safe + c.lag, safe + c.lag);
    const wait = Math.max(0, Math.ceil(Math.log(0.05 / Math.max(r.foam, 0.05)) / Math.log(1 - c.settle * DT))) + 12;
    const s2 = run(c, r.liquid, r.foam, 0, wait);
    L = s2.liquid;
    F = s2.foam;
    at += safe + c.lag + wait;
  }
  return null;
}

export interface FizzOpts {
  /** spread of a player's let-go moment, in ticks (either way) */
  timing?: number;
  /** a player stops this many ticks early on purpose, then tops up */
  caution?: number;
  seed?: number;
  mode?: "plan" | "human" | "random";
}

/**
 * Plays a stage: the plan's exact ticks; a human-like player, who aims a little short with some spread and tops up;
 * or random presses and holds.
 */
export function pilot(st: FizzStage, opts: FizzOpts = {}): Bar {
  const { timing = 0, caution = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 7919 + 3);
  const b = newBar(st);
  let acts: Array<[number, boolean]> = []; // (tick in this glass's ready phase, down)
  let cupSeen = -1;
  let tries = 0;
  for (let guard = 0; guard < 400000 && !b.over; guard++) {
    if (b.phase === "ready") {
      if (cupSeen !== b.cup * 10 + b.spills) {
        cupSeen = b.cup * 10 + b.spills;
        acts = [];
        tries = 0;
        if (mode === "plan") for (const [d, u] of st.plan[b.cup]) acts.push([d, true], [u, false]);
        else if (mode === "random") {
          let t = Math.floor(rng() * 40);
          for (let k = 0; k < 3; k++) {
            const hold = 20 + Math.floor(rng() * 220);
            acts.push([t, true], [t + hold, false]);
            t += hold + 30 + Math.floor(rng() * 120);
          }
        }
      }
      if (mode === "human" && !flowing(b) && acts.every(([t]) => t < b.tick) && b.foam < 0.06 && tries < 6) {
        // look at the glass and pour toward the line, stopping a little short
        const c = st.cups[b.cup];
        const aim = c.line - (tries === 0 ? caution / 1000 : 0);
        let t = pourFor(c, b.liquid, b.foam, aim);
        if (t < 0) {
          // too fizzy for one go: pour to a safe level first
          t = pourFor(c, b.liquid, b.foam, Math.min(aim, b.liquid + 0.35));
        }
        if (t > 0) {
          const slip = Math.round((rng() * 2 - 1) * timing);
          const wait = 6 + Math.floor(rng() * 18);
          acts.push([b.tick + wait, true], [b.tick + wait + Math.max(1, t + slip), false]);
        }
        tries++;
      }
      for (const [t, down] of acts) if (t === b.tick) press(b, down);
    }
    step(b);
  }
  return b;
}

/** Human-like pourers: let go within ±5 ticks (about 40 ms) of the right moment, aiming a touch short. */
export const HUMAN_POURERS: FizzOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", timing: 5, caution: 15, seed }));

/** The drinks: name key, liquid colour, foam colour, and how fizzy each is (multiplies the stage's base). */
export const DRINKS = [
  { key: "lemonade", liquid: "#ffe066", foam: "#fff9db", fizz: 0.6 },
  { key: "cola", liquid: "#8a4b2a", foam: "#f1e3d3", fizz: 1.15 },
  { key: "melon", liquid: "#69db7c", foam: "#ebfbee", fizz: 1.0 },
  { key: "grape", liquid: "#9c36b5", foam: "#f3d9fa", fizz: 0.9 },
  { key: "peach", liquid: "#ffa8a8", foam: "#fff5f5", fizz: 0.8 },
  { key: "berry", liquid: "#e64980", foam: "#ffdeeb", fizz: 1.05 },
];

function shape(stage: number) {
  return {
    cups: Math.min(5, 2 + Math.floor(stage / 7)),
    rate: 0.3 + 0.01 * stage,
    foamy: Math.min(0.5, 0.22 + 0.01 * stage),
    settle: Math.max(0.9, 1.7 - 0.028 * stage),
    tol: Math.max(0.035, 0.07 - 0.0012 * stage),
    lag: 5 + Math.floor(stage / 6),
  };
}

export function buildStage(stage: number, variant = 0): FizzStage {
  const sh = shape(stage);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry(mixSeed(880000 + stage * 3571 + attempt * 6007, variant));
    const cups: Cup[] = [];
    for (let k = 0; k < sh.cups; k++) {
      // the first stages stay on the gentle drinks; fizzier ones join later
      const drink = Math.floor(rng() * Math.min(DRINKS.length, 2 + Math.floor(stage / 4)));
      const line = Math.round((0.5 + rng() * (stage < 6 ? 0.25 : 0.4)) * 100) / 100;
      cups.push({
        drink,
        line,
        tol: Math.round(sh.tol * 1000) / 1000,
        rate: Math.round(sh.rate * (0.9 + rng() * 0.2) * 1000) / 1000,
        foamy: Math.round(Math.min(0.6, sh.foamy * DRINKS[drink].fizz) * 1000) / 1000,
        settle: Math.round(sh.settle * 1000) / 1000,
        lag: sh.lag,
      });
    }
    const plan = cups.map(planCup);
    if (plan.some((p) => !p)) continue;
    const st: FizzStage = { stage, cups, plan: plan as Array<Array<[number, number]>> };
    const planned = pilot(st);
    if (!planned.won || planned.spills) continue;
    if (HUMAN_POURERS.filter((o) => pilot(st, o).won).length < 7) continue;
    if ([1, 2, 3, 4, 5, 6, 7, 8].some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`fizz-fill stage ${stage + 1}: no fair bar`);
}

export const FIZZ_STAGES: FizzStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
