/**
 * Cone Catch (콘 받기) — an OIYO original catch-and-stack game (2026-11-30).
 *
 * Scoops of ice cream drop from the parlour's machine. Slide the cone under them and stack the order on the card, in
 * the order it asks for. A scoop of the wrong flavour, or a chilli pepper, costs a heart; scoops you let fall are just
 * gone. Fill every order before the machine runs dry; the fewer hearts lost, the more stars.
 *
 * Pure and deterministic: fixed 1/120 s ticks. Every stage is built forward from a planned cone path — each scoop the
 * order needs drops within easy reach of where the cone will be, and every other drop lands well clear of it — and is
 * checked against human-like players (late to react, a little off) and random players.
 */

export const CONE_SLUG = "cone-catch";
export const STAGE_COUNT = 30;
export const DT = 1 / 120;
export const HEARTS = 3;
export const W = 360;
/** where scoops appear, and where the cone catches them */
export const DROP_Y = 90;
export const CATCH_Y = 440;
/** how close the cone's middle must be to a scoop to catch it */
export const CATCH_R = 24;
/** how fast the cone slides, px a second */
export const CONE_V = 320;
export const CHILLI = -1;

export interface Drop {
  tick: number; // when it appears
  x: number;
  f: number; // flavour, or CHILLI
}

export interface ConeStage {
  stage: number;
  /** px a second */
  fall: number;
  flavours: number;
  order: number[];
  drops: Drop[];
  /** the planned cone: [tick, target x] from then on */
  plan: Array<[number, number]>;
  /** when each scoop the order needs drops (its index in drops) */
  needs: number[];
}

export interface Scoop {
  x: number;
  y: number;
  f: number;
}

export interface Parlour {
  stage: ConeStage;
  tick: number;
  x: number; // the cone
  target: number | null; // where the finger is, while held
  next: number; // the next drop to appear
  falling: Scoop[];
  got: number; // order items stacked
  hearts: number;
  lost: number;
  last: "" | "good" | "wrong" | "chilli";
  won: boolean;
  over: boolean;
}

export function newParlour(stage: ConeStage): Parlour {
  return { stage, tick: 0, x: W / 2, target: null, next: 0, falling: [], got: 0, hearts: HEARTS, lost: 0, last: "", won: false, over: false };
}

/** Holds the finger at x (or lifts it: null). */
export function steer(p: Parlour, x: number | null): void {
  p.target = x === null ? null : Math.max(20, Math.min(W - 20, x));
}

/** Ticks from appearing to reaching the cone. */
export const fallTicks = (st: ConeStage) => Math.ceil(((CATCH_Y - DROP_Y) / st.fall) * 120);

/** One 1/120 s tick. */
export function step(p: Parlour): void {
  if (p.over) return;
  p.tick++;
  const st = p.stage;
  if (p.target !== null) {
    const d = p.target - p.x;
    const v = CONE_V * DT;
    p.x += Math.abs(d) <= v ? d : Math.sign(d) * v;
  }
  while (p.next < st.drops.length && st.drops[p.next].tick <= p.tick) {
    const d = st.drops[p.next++];
    p.falling.push({ x: d.x, y: DROP_Y, f: d.f });
  }
  const keep: Scoop[] = [];
  for (const s of p.falling) {
    const y0 = s.y;
    s.y += st.fall * DT;
    if (y0 < CATCH_Y && s.y >= CATCH_Y && Math.abs(s.x - p.x) <= CATCH_R) {
      if (s.f === st.order[p.got]) {
        p.got++;
        p.last = "good";
        if (p.got >= st.order.length) {
          p.won = true;
          p.over = true;
        }
      } else {
        p.hearts--;
        p.lost++;
        p.last = s.f === CHILLI ? "chilli" : "wrong";
        if (p.hearts <= 0) p.over = true;
      }
      continue;
    }
    if (s.y < 600) keep.push(s);
  }
  p.falling = keep;
  // the machine has run dry and nothing is left in the air
  if (!p.over && p.next >= st.drops.length && !p.falling.length) p.over = true;
}

export function starsFor(p: Parlour): number {
  if (!p.won) return 0;
  return p.lost === 0 ? 3 : p.lost === 1 ? 2 : 1;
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

export interface ConeOpts {
  /** ticks late a player starts toward each scoop */
  react?: number;
  /** how far off a player lines up, px either way */
  aim?: number;
  seed?: number;
  mode?: "plan" | "human" | "random";
}

/** Plays a stage: the planned cone; a human-like player, a bit late and a bit off each time; or a random finger. */
export function pilot(st: ConeStage, opts: ConeOpts = {}): Parlour {
  const { react = 0, aim = 0, seed = 1, mode = "plan" } = opts;
  const rng = mulberry(seed * 8111 + 41);
  const p = newParlour(st);
  // a person can't head for a scoop before it shows up: they start a moment after both the last catch and its drop
  const needAt = st.needs.map((i) => st.drops[i].tick);
  const plan = mode === "human"
    ? st.plan.map(([t, x], i) => [Math.max(t, needAt[i]) + Math.round(react * (0.6 + rng() * 0.8)), x + (rng() * 2 - 1) * aim] as [number, number])
    : st.plan;
  let k = 0;
  let nextRandom = 0;
  for (let guard = 0; guard < 200000 && !p.over; guard++) {
    if (mode === "random") {
      if (p.tick >= nextRandom) {
        steer(p, 20 + rng() * (W - 40));
        nextRandom = p.tick + 30 + Math.floor(rng() * 60);
      }
    } else while (k < plan.length && plan[k][0] <= p.tick) steer(p, plan[k++][1]);
    step(p);
  }
  return p;
}

/** Human-like players: start toward each scoop once it shows up, up to 0.35 s late, and line up within 12 px. */
export const HUMAN_CATCHERS: ConeOpts[] = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ mode: "human", react: 30, aim: 12, seed }));

function shape(stage: number) {
  return {
    flavours: Math.min(5, 3 + Math.floor(stage / 10)),
    order: Math.min(9, 3 + Math.floor(stage / 4)),
    fall: Math.round(150 + stage * 6.5),
    gap: Math.max(34, 70 - stage), // ticks between drops
    chilli: stage < 6 ? 0 : stage < 16 ? 0.15 : 0.25,
    near: Math.max(4, 70 - stage * 3), // how far clear of the planned cone a stray drop lands
    reach: Math.min(0.9, 0.45 + stage * 0.016), // how much of the cone's speed the order's scoops ask for
  };
}

export function buildStage(stage: number): ConeStage {
  const sh = shape(stage);
  for (let attempt = 0; attempt < 600; attempt++) {
    const rng = mulberry(930000 + stage * 4421 + attempt * 5953);
    const order = Array.from({ length: sh.order }, () => Math.floor(rng() * sh.flavours));
    const st: ConeStage = { stage, fall: sh.fall, flavours: sh.flavours, order, drops: [], plan: [], needs: [] };
    const ft = fallTicks(st);
    // 1. the scoops the order needs: every second or third slot, each within easy reach of the last
    const need: Array<{ tick: number; x: number }> = [];
    let slot = 60;
    let px = W / 2;
    let pland = 0;
    for (let k = 0; k < order.length; k++) {
      slot += sh.gap * (k === 0 ? 0 : 2 + (rng() < 0.4 ? 1 : 0));
      const land = slot + ft;
      const reach = Math.min(((land - pland) / 120) * CONE_V * sh.reach, 200);
      const x = Math.round(Math.max(30, Math.min(W - 30, px + (rng() * 2 - 1) * reach)));
      need.push({ tick: slot, x });
      px = x;
      pland = land;
    }
    // the planned cone heads for each needed scoop as soon as the one before it is caught
    st.plan = need.map((d, k) => [k === 0 ? 0 : need[k - 1].tick + ft + 1, d.x] as [number, number]);
    const coneAt = (t: number) => {
      let x0 = W / 2;
      let t0 = 0;
      let x1 = need[0].x;
      for (let k = 0; k < need.length; k++) {
        const start = k === 0 ? 0 : need[k - 1].tick + ft + 1;
        if (start > t) break;
        x0 = k === 0 ? W / 2 : need[k - 1].x;
        t0 = start;
        x1 = need[k].x;
      }
      const go = ((t - t0) / 120) * CONE_V;
      return Math.abs(x1 - x0) <= go ? x1 : x0 + Math.sign(x1 - x0) * go;
    };
    // 2. strays in the other slots: another flavour, or a chilli, landing well clear of the cone (even a late one)
    const used = new Set(need.map((d) => d.tick));
    const drops: Drop[] = need.map((d, k) => ({ tick: d.tick, x: d.x, f: order[k] }));
    let ok = true;
    for (let t = 60 + sh.gap; t <= slot + sh.gap * 3 && ok; t += sh.gap) {
      if (used.has(t)) continue;
      const land = t + ft;
      const near = (stage < 12 ? [0, 20, 40] : stage < 20 ? [0, 20] : [0]).map((lag) => coneAt(land - lag));
      let placed = false;
      let x = 0;
      for (let tries = 0; tries < 24 && !placed; tries++) {
        x = Math.round(30 + rng() * (W - 60));
        placed = near.every((c) => Math.abs(x - c) >= CATCH_R + sh.near);
      }
      if (!placed) continue; // no room clear of the cone: leave the slot empty
      // never the flavour the order wants next at that moment (it would be a free catch)
      const wanting = need.findIndex((d) => d.tick + ft >= land);
      let f = Math.floor(rng() * sh.flavours);
      if (wanting >= 0 && f === order[wanting]) f = (f + 1) % sh.flavours;
      drops.push({ tick: t, x, f: rng() < sh.chilli ? CHILLI : f });
    }
    if (!ok) continue;
    st.drops = drops.sort((p, q) => p.tick - q.tick);
    st.needs = need.map((d) => st.drops.findIndex((x) => x.tick === d.tick));
    const planned = pilot(st);
    if (!planned.won || planned.lost) continue;
    if (HUMAN_CATCHERS.filter((o) => pilot(st, o).won).length < 7) continue;
    if (Array.from({ length: 16 }, (_, k) => k + 1).some((seed) => pilot(st, { mode: "random", seed }).won)) continue;
    return st;
  }
  throw new Error(`cone-catch stage ${stage + 1}: no fair parlour`);
}
export const CONE_STAGES: ConeStage[] = Array.from({ length: STAGE_COUNT }, (_, i) => buildStage(i));
