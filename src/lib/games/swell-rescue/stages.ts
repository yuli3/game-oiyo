// 너울 구조대 / Swell Rescue: four seas, six calls each. Metres; the lifeboat starts at the origin heading +z.
import { S, type SwellSim, type Weather } from './sim';
import par from './par.json';
import days from './daily.json';

export type SeaId = 'bay' | 'swell' | 'winter' | 'typhoon';
export type Kind = 'run' | 'rescue' | 'tow' | 'fire' | 'spill' | 'search';
export const KINDS: readonly Kind[] = ['run', 'rescue', 'fire', 'spill', 'search', 'tow'];

export interface Sea { id: SeaId; weather: Weather; /** Times the autopilot's time that a person stays warm. */ mercy: number }
const deg = Math.PI / 180;
export const SEAS: readonly Sea[] = [
  { id: 'bay', mercy: 3, weather: { wind: 4, windDir: 40 * deg, fetch: 15, swell: 0.4, period: 7, swellDir: 200 * deg, seed: 11 } },
  { id: 'swell', mercy: 2.5, weather: { wind: 7, windDir: 150 * deg, fetch: 60, swell: 2.4, period: 11, swellDir: 195 * deg, seed: 23 } },
  { id: 'winter', mercy: 2.1, weather: { wind: 15, windDir: 215 * deg, fetch: 140, swell: 2.2, period: 10, swellDir: 170 * deg, seed: 37 } },
  { id: 'typhoon', mercy: 2.3, weather: { wind: 25, windDir: 160 * deg, fetch: 260, swell: 5, period: 13, swellDir: 205 * deg, seed: 53 } },
];

export type P = readonly [number, number];
export type R = readonly [number, number, number];
/** The light of a call, when it is not the usual one of its sea. */
export type Sky = SeaId | 'fog' | 'night' | 'whiteout' | 'dark' | { hour: number; storm: number };
/** What makes a call of the endless watch harder than its number says. */
export type Twist = 'night' | 'fog' | 'reef' | 'rush' | 'crowd';

export interface Def {
  id: string;
  sea: SeaId;
  kind: Kind;
  gates?: readonly P[];
  people?: readonly P[];
  rafts?: readonly P[];
  rocks?: readonly R[];
  home?: P;
  tow?: readonly [number, number, number];
  /** What was spilled: middle, how far it has spread, and metres of barrier aboard. `post` is the buoy the barrier starts from. */
  spill?: { at: P; wide: number; boom: number; post: P; /** Boxes off a ship instead of oil. */ goods?: true };
  /** Three-star time as a share of the autopilot's, and the hull it asks for, where care should beat speed. */
  slack?: number;
  sound?: number;
  /** Which waves of that weather, when the usual ones do not suit the call. */
  seed?: number;
  sky?: Sky;
  /** Somebody reported only after everyone else is aboard. */
  late?: P;
}

export const DEFS: readonly Def[] = [
  { id: 'first-light', sea: 'bay', kind: 'run', gates: [[0, 90], [-35, 190], [15, 300]] },
  { id: 'fallen-hat', sea: 'bay', kind: 'rescue', people: [[45, 170]], home: [-60, 40] },
  { id: 'galley-fire', sea: 'bay', kind: 'fire', tow: [20, 190, 1.7] },
  { id: 'spilled-oil', sea: 'bay', kind: 'spill', spill: { at: [10, 190], wide: 26, boom: 430, post: [-20, 145] } },
  { id: 'morning-fog', sea: 'bay', kind: 'search', people: [[-110, 210], [90, 330]], home: [0, 50] },
  { id: 'first-line', sea: 'bay', kind: 'tow', tow: [30, 170, 2.6], rocks: [[95, 210, 14], [110, 150, 11]], home: [-60, -60] },

  { id: 'lee-side', sea: 'swell', kind: 'run', gates: [[-50, 110], [40, 210], [120, 320], [40, 430], [-60, 520], [-140, 420]], rocks: [[0, 160, 13], [78, 268, 14], [90, 385, 12], [-10, 480, 12], [-95, 475, 10]] },
  { id: 'lost-boxes', sea: 'swell', kind: 'spill', spill: { at: [-30, 230], wide: 30, boom: 450, post: [10, 180], goods: true }, rocks: [[70, 290, 12]] },
  { id: 'capsized-yacht', sea: 'swell', kind: 'rescue', rafts: [[110, 360]], people: [[70, 400], [140, 420], [100, 450]], rocks: [[40, 300, 15]], home: [-30, 100] },
  { id: 'engine-room', sea: 'swell', kind: 'fire', tow: [-70, 260, 0.4], people: [[-20, 330], [-120, 320]], home: [40, 90] },
  { id: 'night-whistle', sea: 'swell', kind: 'search', people: [[150, 240], [-60, 380], [-170, 200]], home: [0, 60] },
  { id: 'dead-engine', sea: 'swell', kind: 'tow', tow: [-60, 230, 0.6], rocks: [[-130, 260, 16], [-120, 310, 13], [0, 120, 12]], home: [110, 60] },

  { id: 'teeth', sea: 'winter', kind: 'run', gates: [[-40, 110], [30, 200], [-30, 300], [60, 390], [150, 320], [220, 420]], rocks: [[0, 155, 14], [5, 250, 15], [12, 345, 14], [110, 372, 13], [180, 360, 14], [-85, 210, 16]] },
  { id: 'snow-blind', sea: 'winter', kind: 'search', people: [[-120, 230], [30, 350]], rocks: [[-60, 300, 13]], home: [30, 60] },
  { id: 'black-tide', sea: 'winter', kind: 'spill', spill: { at: [40, 260], wide: 30, boom: 460, post: [0, 215] }, rocks: [[-50, 330, 13]] },
  { id: 'crab-boat', sea: 'winter', kind: 'rescue', rafts: [[-130, 330], [90, 420]], people: [[-20, 390]], rocks: [[-70, 270, 15], [40, 340, 14]], home: [0, 70] },
  { id: 'fire-and-ice', sea: 'winter', kind: 'fire', tow: [60, 270, 2.2], rocks: [[0, 190, 13]] },
  { id: 'hold-the-line', sea: 'winter', kind: 'tow', tow: [90, 280, 3.4], rocks: [[170, 250, 18], [160, 330, 15], [20, 170, 13]], home: [-120, 60] },

  { id: 'eye-wall', sea: 'typhoon', seed: 5, slack: 1.42, sound: 70, kind: 'run', gates: [[0, 150], [70, 290], [-20, 430], [60, 570]] },
  { id: 'lightning-strike', sea: 'typhoon', kind: 'fire', tow: [-40, 270, 1.2], people: [[50, 330]], home: [0, 90] },
  { id: 'split-tanker', sea: 'typhoon', kind: 'spill', spill: { at: [30, 260], wide: 30, boom: 500, post: [-10, 210] } },
  { id: 'dark-water', sea: 'typhoon', kind: 'search', people: [[-120, 260], [80, 340]], home: [0, 80] },
  { id: 'all-hands', sea: 'typhoon', seed: 60, kind: 'rescue', rafts: [[-160, 260], [140, 400]], people: [[-80, 420], [20, 500], [190, 240]], rocks: [[-60, 320, 17], [80, 330, 18], [110, 200, 15]], home: [0, 80] },
  { id: 'last-tow', sea: 'typhoon', kind: 'tow', tow: [-80, 330, 2.2], rocks: [[-170, 330, 20], [-150, 400, 18], [-30, 200, 15], [90, 250, 16]], home: [120, 60] },
];

export interface Stage extends Def {
  index: number;
  chapter: number;
  weather: Weather;
  /** The autopilot's time in seconds; the three-star time is a little longer. */
  bot: number;
  par: number;
  /** Seconds before the run is called off, and before a person in the water is lost to the cold (0 = none). */
  limit: number;
  warmth: number;
  /** Seconds before the burning trawler is lost (0 = no fire). */
  burn: number;
  /** The date this is the call of the day for; its waves and layout are its own, so it is kept apart from the stage it grew from. */
  daily?: string;
  /** Set when the layout and the waves were drawn afresh from a number (calls.ts). */
  drawn?: number;
  /** The call of the endless watch this is, from 1, and what is hard about it. */
  level?: number;
  twists?: readonly Twist[];
}

export const GATE_HALF = 14;
export const HOME_RADIUS = 22;
export const TOW_HOME_RADIUS = 34;

let cache: Stage[] | null = null;
export function stages(): readonly Stage[] {
  cache ??= DEFS.map((d, index) => build(d, index, (par as Record<string, number>)[d.id] ?? 120));
  return cache;
}

export function build(d: Def, index: number, bot: number): Stage {
  const chapter = SEAS.findIndex((s) => s.id === d.sea);
  const sea = SEAS[chapter];
  const people = (d.people?.length ?? 0) + (d.rafts?.length ?? 0) > 0;
  return {
    ...d, index, chapter, bot,
    weather: { ...sea.weather, seed: d.seed ?? sea.weather.seed + index },
    par: Math.ceil(bot * (d.slack ?? 1.12)),
    limit: Math.ceil(bot * 4),
    burn: d.kind === 'fire' ? Math.ceil(Math.max(chapter === 0 ? 100 : 80, bot * sea.mercy * 0.62)) : 0,
    warmth: people ? Math.ceil(Math.max(75, bot * sea.mercy)) : 0,
  };
}

/** A call of the day: a stage, whether it is flipped left to right, the seed of its waves, and the autopilot's time. */
export type Day = readonly [stage: number, flipped: number, seed: number, bot: number];
export function dayStage([at, flipped, seed, bot]: Day, date: string): Stage {
  const d = DEFS[at], k = flipped ? -1 : 1;
  const flip = <T extends readonly number[]>(p: T) => [p[0] * k, ...p.slice(1)] as unknown as T;
  const s = build({
    ...d, seed, slack: Math.max(1.2, d.slack ?? 0),
    gates: d.gates?.map(flip), people: d.people?.map(flip), rafts: d.rafts?.map(flip), rocks: d.rocks?.map(flip), home: d.home && flip(d.home),
    tow: d.tow && [d.tow[0] * k, d.tow[1], d.tow[2] * k], spill: d.spill && { ...d.spill, at: flip(d.spill.at), post: flip(d.spill.post) },
  }, at, bot);
  return { ...s, daily: date, weather: { ...s.weather, windDir: s.weather.windDir * k, swellDir: s.weather.swellDir * k } };
}
/** The autopilot has cleared every one of these (scripts/swell-rescue/daily.ts); the list starts over after eight weeks. */
export const DAYS = days as unknown as readonly Day[];
export const stageOfDay = (day: number, date: string) => dayStage(DAYS[((day % DAYS.length) + DAYS.length) % DAYS.length], date);

/** Direction a boat should cross gate i: along the way from the last mark to the next. */
export function gateYaw(gates: readonly P[], i: number): number {
  const a = i > 0 ? gates[i - 1] : ([0, 0] as const);
  const b = i + 1 < gates.length ? gates[i + 1] : gates[i];
  return Math.atan2(b[0] - a[0], b[1] - a[1]);
}

/** Hull three stars ask for. Calm seas leave no excuse for scraping rocks. */
export const starHull = (stage: Pick<Stage, 'chapter' | 'sound'>) => stage.sound ?? [80, 80, 60, 50][stage.chapter];
/** What three stars ask for: a quick run, a sound hull, and nobody run into. */
export function starChecks(stage: Pick<Stage, 'par' | 'chapter' | 'sound'>, seconds: number, health: number, ran: number) {
  return { time: seconds <= stage.par, hull: health >= starHull(stage), clean: ran === 0 };
}
export function starsFor(stage: Pick<Stage, 'par' | 'chapter' | 'sound'>, seconds: number, health: number, ran = 0): 1 | 2 | 3 {
  const c = starChecks(stage, seconds, health, ran);
  if (c.time && c.hull && c.clean) return 3;
  return seconds <= stage.par * 1.5 ? 2 : 1;
}

export const PATCHES = 14;
/** Where the spill lies at the start: a sunflower of patches, a little lopsided. */
export function patches([x, z]: P, wide: number): [number, number][] {
  return Array.from({ length: PATCHES }, (_, i) => {
    const r = wide * Math.sqrt((i + 0.4) / PATCHES), a = i * 2.39996 + x;
    return [x + Math.sin(a) * r * 1.12, z + Math.cos(a) * r * 0.88];
  });
}

/** More people turn up once everyone in sight is aboard. Call after every few steps, in play and for the autopilot alike; true once it has happened. */
export function lateCall(sim: SwellSim, stage: Stage, endless = false): boolean {
  if (!stage.late || sim.state[S.left] > 0 || sim.state[S.over]) return false;
  sim.soul(stage.late[0], stage.late[1], false, endless ? 1e6 : stage.warmth);
  return true;
}

/** Put a stage into the core. `endless` drops the cold and the clock (used to find the autopilot's time). */
export function setUp(sim: SwellSim, stage: Stage, endless = false) {
  sim.reset(stage.weather);
  sim.boat(0, 0, 0);
  for (const [x, z, r] of stage.rocks ?? []) sim.rock(x, z, r);
  const gates = stage.gates ?? [];
  gates.forEach(([x, z], i) => sim.gate(x, z, gateYaw(gates, i), GATE_HALF));
  const warmth = endless ? 1e6 : stage.warmth;
  for (const [x, z] of stage.rafts ?? []) sim.soul(x, z, true, warmth);
  for (const [x, z] of stage.people ?? []) sim.soul(x, z, false, warmth);
  if (stage.tow) sim.tow(...stage.tow);
  if (stage.kind === 'fire') sim.fire(endless ? 1e6 : stage.burn);
  if (stage.kind === 'search') sim.search();
  if (stage.spill) {
    const { at, wide, boom, post } = stage.spill;
    sim.slick(post[0], post[1], boom);
    for (const [x, z] of patches(at, wide)) sim.spill(x, z);
  }
  if (stage.home) sim.home(stage.home[0], stage.home[1], stage.kind === 'tow' ? TOW_HOME_RADIUS : HOME_RADIUS);
  sim.rules(endless ? 0 : stage.limit, true);
}
