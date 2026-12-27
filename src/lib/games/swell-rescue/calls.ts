// Calls drawn afresh from a number: the endless watch, which gets harder with every call, and new layouts for the 24
// stages. The same number always gives the same call. Nothing drawn here is played until the autopilot has done it first
// (`prove`), in a worker while the player is out on the call before (scout.ts), or beforehand for the reserve (reserve.json).
import { S, type SwellSim, type Weather } from './sim';
import { build, DEFS, KINDS, lateCall, setUp, starHull, type Def, type Kind, type P, type R, type SeaId, type Sky, type Stage, type Twist } from './stages';

/** Calls until the sea is as bad as it gets. After that only the time gets shorter. */
export const FULL_WATCH = 30;
const TAU = Math.PI * 2;
const SEA_IDS: readonly SeaId[] = ['bay', 'swell', 'winter', 'typhoon'];

export type Draw = () => number;
/** Mulberry32: small, fast, and the same everywhere. */
export function draws(seed: number): Draw {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const freshSeed = () => Math.floor(Math.random() * 0x7fffffff) + 1;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const polar = (from: P, angle: number, d: number): P => [Math.round(from[0] + Math.sin(angle) * d), Math.round(from[1] + Math.cos(angle) * d)];
/** Metres from a point to the straight way between two others. */
function offWay(p: readonly number[], a: P, b: P) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}
const START: P = [0, 0];

/** 0 on the first call .. 1 on the thirtieth and after. */
export const hardness = (level: number) => (Math.min(level, FULL_WATCH) - 1) / (FULL_WATCH - 1);

function weatherAt(t: number, r: Draw): Weather {
  const windDir = r() * TAU;
  return {
    wind: mix(4, 24, t) * mix(0.92, 1.08, r()), windDir, fetch: 15 * Math.pow(17, t),
    swell: mix(0.4, 4.7, t) * mix(0.9, 1.1, r()), period: mix(7, 13, t), swellDir: windDir + mix(-1.1, 1.1, r()), seed: 1 + Math.floor(r() * 1e6),
  };
}

/** Rocks on the way to somewhere, clear of everything the boat has to stop at. `lane` keeps a way free for a tow. */
function rocksAmong(r: Draw, n: number, marks: readonly P[], room: number, lane?: readonly [P, P]): R[] {
  const out: R[] = [];
  for (let tries = 0; out.length < n && tries < 80; tries += 1) {
    const to = marks[Math.floor(r() * marks.length)], from = r() < 0.5 ? START : marks[Math.floor(r() * marks.length)];
    const at = polar([mix(from[0], to[0], r()), mix(from[1], to[1], r())], r() * TAU, r() * 45);
    const size = Math.round(mix(10, 17, r()));
    if (far(at, START) < size + 48 || marks.some((m) => far(at, m) < size + room) || out.some((o) => far(at, o) < size + o[2] + 30)) continue;
    if (lane && offWay(at, lane[0], lane[1]) < size + 30) continue;
    out.push([at[0], at[1], size]);
  }
  return out;
}

/** Points in a sector ahead, no two closer than `apart`. */
function scatter(r: Draw, n: number, way: number, wide: number, near: number, away: number, apart: number): P[] {
  const out: P[] = [];
  for (let tries = 0; out.length < n && tries < 80; tries += 1) {
    const p = polar(START, way + mix(-wide, wide, r()), mix(near, away, r()));
    if (out.every((o) => far(o, p) >= apart)) out.push(p);
  }
  return out;
}

function layout(kind: Kind, t: number, r: Draw, twists: readonly Twist[]): Partial<Def> {
  const way = mix(-0.7, 0.7, r()), reef = twists.includes('reef') ? 3 : 0, crowd = twists.includes('crowd') ? 2 : 0;
  const some = (most: number) => Math.round(most * mix(0.5, 1, r()));
  const home = () => polar(START, way + Math.PI + mix(-1.6, 1.6, r()), mix(45, 95, r()));
  if (kind === 'run') {
    const gates: P[] = [polar(START, way * 0.5, mix(95, 125, r()))];
    const n = 3 + Math.round(t * 4 + r());
    let heading = way, side = r() < 0.5 ? -1 : 1;
    for (let tries = 0; gates.length < n && tries < 60; tries += 1) {
      const next = heading + side * mix(0.35, 0.8 + t * 0.45, r());
      const p = polar(gates[gates.length - 1], next, mix(95, 135, r()));
      side = -side;
      if (Math.abs(next - way) > 1.9 || gates.some((g) => far(g, p) < 80) || far(p, START) < 80) continue;
      heading = next;
      gates.push(p);
    }
    return { gates, rocks: rocksAmong(r, some(4 * t) + reef, gates, 27) };
  }
  if (kind === 'rescue') {
    const all = scatter(r, 1 + Math.round(t * 2.4 + r()) + crowd, way, 1, 130, 230 + t * 190, 50), at = home();
    const rafts = all.filter((_, i) => i % 3 === 1 || (all.length === 1 && r() < 0.3));
    return { people: all.filter((p) => !rafts.includes(p)), rafts, home: at, rocks: rocksAmong(r, some(3 * t) + reef, [...all, at], 40) };
  }
  if (kind === 'search') {
    const people = scatter(r, 2 + (r() < t ? 1 : 0) + (crowd ? 1 : 0), way, 1.1, 190, 300 + t * 50, 120), at = home();
    return { people, home: at, rocks: rocksAmong(r, some(2 * t) + reef, [...people, at], 42) };
  }
  if (kind === 'fire') {
    const hulk = polar(START, way, mix(170, 240 + t * 60, r()));
    const people = r() < t * 1.2 || crowd ? scatter(r, 1 + Math.round(r() * t) + (crowd ? 1 : 0), way, 0.9, 140, 340, 60).filter((p) => far(p, hulk) > 55) : [];
    const at = home();
    return { tow: [hulk[0], hulk[1], r() * TAU], rocks: rocksAmong(r, some(2 * t) + reef, [hulk, ...people, at], 62), ...(people.length ? { people, home: at } : {}) };
  }
  if (kind === 'spill') {
    const wide = Math.round(mix(24, 31, r())), at = polar(START, way, mix(180, 280, r()));
    const post = polar(at, way + Math.PI + mix(-1, 1, r()), wide * 2.05);
    return { spill: { at, wide, post, boom: Math.round(mix(360, 305, t) + wide * 6), ...(r() < 0.4 ? { goods: true as const } : {}) }, rocks: rocksAmong(r, some(1.5 * t) + reef, [at], 98) };
  }
  const hulk = polar(START, way, mix(170, 260 + t * 70, r()));
  const at = polar(START, way + Math.PI * (r() < 0.5 ? 1 : -1) * mix(0.35, 0.9, r()), mix(60, 125, r()));
  return { tow: [hulk[0], hulk[1], r() * TAU], home: at, rocks: rocksAmong(r, some(3 * t) + reef, [hulk, at], 58, [hulk, at]) };
}

/** Which job a number stands for, so that a caller can pass over the ones just done. */
export const kindOf = (seed: number): Kind => KINDS[Math.floor(draws(seed)() * KINDS.length)];

function twistsFor(kind: Kind, level: number, r: Draw): Twist[] {
  if (level < 4) return [];
  const pool: Twist[] = ['night', 'fog', 'reef', 'rush'];
  if (kind === 'rescue' || kind === 'search' || kind === 'fire') pool.push('crowd');
  const out: Twist[] = [];
  const n = (r() < 0.45 + level * 0.02 ? 1 : 0) + (r() < (level - 10) * 0.035 ? 1 : 0);
  while (out.length < n) {
    const pick = pool[Math.floor(r() * pool.length)];
    if (out.includes(pick) || (pick === 'night' && out.includes('fog')) || (pick === 'fog' && out.includes('night'))) continue;
    out.push(pick);
  }
  return out;
}

function skyFor(t: number, twists: readonly Twist[], r: Draw): Sky {
  const snow = r() < 0.4;
  if (twists.includes('fog')) return t > 0.35 && snow ? 'whiteout' : 'fog';
  if (twists.includes('night')) return t > 0.6 ? 'dark' : 'night';
  if (t > 0.72) return r() < 0.6 ? 'typhoon' : { hour: mix(8, 16, r()), storm: 0.92 };
  if (t > 0.35 && snow) return 'winter';
  // The low sun of early morning and late afternoon as often as the high one.
  const hour = r() < 0.5 ? (r() < 0.5 ? mix(6.7, 7.8, r()) : mix(16.2, 17.3, r())) : mix(9, 15, r());
  return { hour, storm: Math.min(0.85, t * mix(0.5, 1.2, r())) };
}

/** A call of the endless watch. `bot` is the autopilot's time for it. */
export function makeCall(level: number, seed: number, bot = 120): Stage {
  const r = draws(seed), kind = KINDS[Math.floor(r() * KINDS.length)], t = hardness(level);
  const twists = twistsFor(kind, level, r), sea = SEA_IDS[Math.min(3, Math.floor(t * 4))];
  const weather = weatherAt(t, r), sky = skyFor(t, twists, r), plan = layout(kind, t, r, twists);
  const met = [...(plan.people ?? []), ...(plan.rafts ?? [])];
  const late = (kind === 'rescue' || kind === 'search') && level > 5 && r() < 0.35 ? scatter(r, 6, 0, Math.PI, 120, 260, 40).find((p) => met.every((m) => far(m, p) > 70) && far(p, plan.home!) > 60 && (plan.rocks ?? []).every((k) => far(k, p) > k[2] + 40)) : undefined;
  const s = build({ id: 'call', sea, kind, sky, late, ...plan }, level - 1, bot);
  // From patient to pressing over the thirty calls, and a little shorter still with each one after.
  const mercy = mix(3.2, 1.95, t) * Math.pow(0.985, Math.max(0, level - FULL_WATCH)) * (twists.includes('rush') ? 0.8 : 1);
  const lasting = Math.max(1.45, mercy);
  return {
    ...s, weather, level, twists, drawn: seed,
    par: Math.ceil(bot * 1.2),
    limit: Math.ceil(Math.max(60, bot * (lasting + 0.5))),
    warmth: s.warmth ? Math.ceil(Math.max(70, bot * lasting)) : 0,
    burn: s.burn ? Math.ceil(Math.max(mix(100, 72, t), bot * lasting * 0.62)) : 0,
  };
}

const OPEN_SKY: readonly string[] = ['morning-fog', 'night-whistle'];
/** One of the 24 stages with everything moved: the whole chart turned and stretched, each mark nudged, other waves, another hour. */
export function redraw(index: number, seed: number, bot = 120): Stage {
  const d = DEFS[index], r = draws(seed), chapter = Math.floor(index / KINDS.length);
  const k = r() < 0.5 ? -1 : 1, turn = mix(-0.5, 0.5, r()), size = mix(0.9, 1.15, r());
  const sin = Math.sin(turn) * size, cos = Math.cos(turn) * size;
  const move = <T extends readonly number[]>(p: T, nudge: number): T => {
    const x = p[0] * k, a = r() * TAU, by = r() * nudge;
    return [Math.round(x * cos + p[1] * sin + Math.sin(a) * by), Math.round(p[1] * cos - x * sin + Math.cos(a) * by), ...p.slice(2)] as unknown as T;
  };
  const spill = d.spill && (() => {
    // The barrier only fits a spill of its own size, so the pair moves as one.
    const at = move(d.spill.at, 25), x = (d.spill.post[0] - d.spill.at[0]) * k, z = d.spill.post[1] - d.spill.at[1];
    return { ...d.spill, at, post: [Math.round(at[0] + x * Math.cos(turn) + z * Math.sin(turn)), Math.round(at[1] + z * Math.cos(turn) - x * Math.sin(turn))] as const };
  })();
  const tow = d.tow && (() => { const [x, z] = move([d.tow[0], d.tow[1]], 25); return [x, z, d.tow[2] * k + turn + mix(-0.6, 0.6, r())] as const; })();
  const s = build({
    ...d, tow, spill, slack: Math.max(1.2, d.slack ?? 0),
    gates: d.gates?.map((p) => move(p, 9)), people: d.people?.map((p) => move(p, 24)), rafts: d.rafts?.map((p) => move(p, 24)), rocks: d.rocks?.map((p) => move(p, 6)), home: d.home && move(d.home, 14),
    sky: chapter > 1 || OPEN_SKY.includes(d.id) ? d.sky : { hour: mix(6.8, 17.3, r()), storm: mix(0.03, 0.4, r()) },
  }, index, bot);
  const w = s.weather, swing = mix(-0.5, 0.5, r());
  return { ...s, drawn: seed, weather: { ...w, windDir: w.windDir * k + turn + swing, swellDir: w.swellDir * k + turn + swing, seed: 1 + Math.floor(r() * 1e6) } };
}

/** What to draw: a call of the watch, passing over the jobs just done, or one of the stages. */
export type Wish = { level: number; not: readonly Kind[] } | { stage: number };
export const drawn = (wish: Wish, seed: number, bot?: number) => ('level' in wish ? makeCall(wish.level, seed, bot) : redraw(wish.stage, seed, bot));
export const wishKey = (w: Wish) => ('level' in w ? `call ${w.level}` : `stage ${w.stage}`);

/** The autopilot tries a call, a second of sea at a time; done when it returns a number. Null: not to be played. */
export function* prove(sim: SwellSim, stage: Stage): Generator<void, number | null> {
  setUp(sim, stage, true);
  let late = false;
  for (let i = 0; i < 230; i += 1) {
    const code = sim.auto(60);
    late ||= lateCall(sim, stage, true);
    const s = sim.state;
    if (code === 2) return null;
    if (code === 1) return s[S.ran] === 0 && s[S.health] >= Math.max([88, 80, 65, 55][stage.chapter], starHull(stage) + 5) ? Math.round(s[S.seconds] * 10) / 10 : null;
    yield;
  }
  return null;
}
