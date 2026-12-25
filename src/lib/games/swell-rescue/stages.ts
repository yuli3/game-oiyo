// 너울 구조대 / Swell Rescue: four seas, six calls each. Metres; the lifeboat starts at the origin heading +z.
import type { SwellSim, Weather } from './sim';
import par from './par.json';

export type SeaId = 'bay' | 'swell' | 'winter' | 'typhoon';
export type Kind = 'run' | 'rescue' | 'tow';

export interface Sea { id: SeaId; weather: Weather; /** Times the autopilot's time that a person stays warm. */ mercy: number }
const deg = Math.PI / 180;
export const SEAS: readonly Sea[] = [
  { id: 'bay', mercy: 3, weather: { wind: 4, windDir: 40 * deg, fetch: 15, swell: 0.4, period: 7, swellDir: 200 * deg, seed: 11 } },
  { id: 'swell', mercy: 2.5, weather: { wind: 7, windDir: 150 * deg, fetch: 60, swell: 2.4, period: 11, swellDir: 195 * deg, seed: 23 } },
  { id: 'winter', mercy: 2.1, weather: { wind: 15, windDir: 215 * deg, fetch: 140, swell: 2.2, period: 10, swellDir: 170 * deg, seed: 37 } },
  { id: 'typhoon', mercy: 2.3, weather: { wind: 25, windDir: 160 * deg, fetch: 260, swell: 5, period: 13, swellDir: 205 * deg, seed: 53 } },
];

type P = readonly [number, number];
type R = readonly [number, number, number];
interface Def {
  id: string;
  sea: SeaId;
  kind: Kind;
  gates?: readonly P[];
  people?: readonly P[];
  rafts?: readonly P[];
  rocks?: readonly R[];
  home?: P;
  tow?: readonly [number, number, number];
  /** Three-star time as a share of the autopilot's, and the hull it asks for, where care should beat speed. */
  slack?: number;
  sound?: number;
  /** Which waves of that weather, when the usual ones do not suit the call. */
  seed?: number;
}

const DEFS: readonly Def[] = [
  { id: 'first-light', sea: 'bay', kind: 'run', gates: [[0, 90], [-35, 190], [15, 300]] },
  { id: 'fallen-hat', sea: 'bay', kind: 'rescue', people: [[45, 170]], home: [-60, 40] },
  { id: 'rock-garden', sea: 'bay', kind: 'run', gates: [[30, 90], [-30, 170], [40, 250], [-20, 340], [30, 430]], rocks: [[0, 130, 13], [5, 212, 14], [8, 297, 14], [2, 385, 13], [78, 170, 14], [-78, 270, 13]] },
  { id: 'three-kayaks', sea: 'bay', kind: 'rescue', people: [[-90, 160], [70, 230], [20, 330]], rocks: [[-20, 200, 12], [50, 290, 9]], home: [0, 60] },
  { id: 'drifting-raft', sea: 'bay', kind: 'rescue', rafts: [[60, 300]], people: [[-70, 240]], rocks: [[10, 220, 16], [-25, 300, 10], [70, 235, 11]], home: [-40, 40] },
  { id: 'first-line', sea: 'bay', kind: 'tow', tow: [30, 170, 2.6], rocks: [[95, 210, 14], [110, 150, 11]], home: [-60, -60] },

  { id: 'long-hills', sea: 'swell', kind: 'run', gates: [[0, 130], [60, 250], [0, 380], [-80, 480]] },
  { id: 'behind-the-crest', sea: 'swell', kind: 'rescue', people: [[-60, 260], [80, 330]], home: [0, 80] },
  { id: 'lee-side', sea: 'swell', kind: 'run', gates: [[-50, 110], [40, 210], [120, 320], [40, 430], [-60, 520], [-140, 420]], rocks: [[0, 160, 13], [78, 268, 14], [90, 385, 12], [-10, 480, 12], [-95, 475, 10]] },
  { id: 'capsized-yacht', sea: 'swell', kind: 'rescue', rafts: [[110, 360]], people: [[70, 400], [140, 420], [100, 450]], rocks: [[40, 300, 15]], home: [-30, 100] },
  { id: 'scattered', sea: 'swell', kind: 'rescue', people: [[-150, 220], [-60, 380], [90, 440], [170, 260]], rocks: [[-90, 300, 13], [130, 350, 14], [10, 250, 11]], home: [0, 60] },
  { id: 'dead-engine', sea: 'swell', kind: 'tow', tow: [-60, 230, 0.6], rocks: [[-130, 260, 16], [-120, 310, 13], [0, 120, 12]], home: [110, 60] },

  { id: 'grey-water', sea: 'winter', kind: 'run', gates: [[40, 130], [-30, 260], [50, 390], [0, 520]] },
  { id: 'short-minutes', sea: 'winter', kind: 'rescue', people: [[-100, 250], [-20, 340]], home: [60, 80] },
  { id: 'teeth', sea: 'winter', kind: 'run', gates: [[-40, 110], [30, 200], [-30, 300], [60, 390], [150, 320], [220, 420]], rocks: [[0, 155, 14], [5, 250, 15], [12, 345, 14], [110, 372, 13], [180, 360, 14], [-85, 210, 16]] },
  { id: 'crab-boat', sea: 'winter', kind: 'rescue', rafts: [[-130, 330], [90, 420]], people: [[-20, 390]], rocks: [[-70, 270, 15], [40, 340, 14]], home: [0, 70] },
  { id: 'ice-spray', sea: 'winter', kind: 'rescue', people: [[180, 160], [130, 330], [-20, 420], [-150, 300], [-170, 150]], rocks: [[90, 240, 15], [-70, 340, 14], [-90, 220, 13]], home: [0, 80] },
  { id: 'hold-the-line', sea: 'winter', kind: 'tow', tow: [90, 280, 3.4], rocks: [[170, 250, 18], [160, 330, 15], [20, 170, 13]], home: [-120, 60] },

  { id: 'eye-wall', sea: 'typhoon', seed: 5, slack: 1.42, sound: 70, kind: 'run', gates: [[0, 150], [70, 290], [-20, 430], [60, 570]] },
  { id: 'red-flare', sea: 'typhoon', kind: 'rescue', people: [[90, 320]], rafts: [[-70, 380]], home: [0, 90] },
  { id: 'blind-channel', sea: 'typhoon', kind: 'run', gates: [[50, 130], [-30, 250], [60, 370], [-40, 480], [40, 600]], rocks: [[8, 190, 16], [12, 312, 17], [8, 425, 16], [0, 540, 15], [120, 260, 20], [-115, 370, 19]] },
  { id: 'coastguard-down', sea: 'typhoon', kind: 'rescue', rafts: [[150, 300]], people: [[60, 420], [110, 460], [-90, 380]], rocks: [[70, 260, 16], [0, 340, 17]], home: [-20, 80] },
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
}

export const GATE_HALF = 14;
export const HOME_RADIUS = 22;
export const TOW_HOME_RADIUS = 34;

let cache: Stage[] | null = null;
export function stages(): readonly Stage[] {
  cache ??= DEFS.map((d, index) => {
    const chapter = SEAS.findIndex((s) => s.id === d.sea);
    const sea = SEAS[chapter];
    const bot = (par as Record<string, number>)[d.id] ?? 120;
    const people = (d.people?.length ?? 0) + (d.rafts?.length ?? 0) > 0;
    return {
      ...d, index, chapter, bot,
      weather: { ...sea.weather, seed: d.seed ?? sea.weather.seed + index },
      par: Math.ceil(bot * (d.slack ?? 1.12)),
      limit: Math.ceil(bot * 4),
      warmth: people ? Math.ceil(Math.max(75, bot * sea.mercy)) : 0,
    };
  });
  return cache;
}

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
  if (stage.home) sim.home(stage.home[0], stage.home[1], stage.kind === 'tow' ? TOW_HOME_RADIUS : HOME_RADIUS);
  sim.rules(endless ? 0 : stage.limit, true);
}
