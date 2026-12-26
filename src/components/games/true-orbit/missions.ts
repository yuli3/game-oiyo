/** Every mission of True Orbit: where it starts, what counts as done, and what the player may set. No words here (see copy.ts). */
import type { BodyId, PatchId } from './core';

export type Axis = 'fwd' | 'up' | 'out';
export interface BurnDef {
  /** Seconds after the start: earliest, latest, and where the slider begins. */
  t: [number, number, number];
  /** m/s: least, most. The sliders begin at 0. */
  fwd: [number, number];
  up?: [number, number];
  out?: [number, number];
  /** The smallest moves of the sliders, seconds and m/s, where the usual ones are too coarse. */
  step?: [number, number];
}
export type GoalDef =
  | { kind: 'orbit'; body: BodyId; pe: [number, number]; ap: [number, number] }
  | { kind: 'flyby'; body: BodyId; height: [number, number] }
  | { kind: 'meet'; within: number }
  /** Degrees between the orbit and the world's equator. */
  | { kind: 'tilt'; body: BodyId; inc: [number, number] };

export type Start =
  | { kind: 'orbit'; pe: number; ap: number; inc: number; node: number; angle: number }
  | { kind: 'towards'; alt: number; target: BodyId; arrive: string; angle: number }
  | { kind: 'departure'; alt: number; target: BodyId; arrive: string; angle: number }
  | { kind: 'state'; r: [number, number, number]; v: [number, number, number] };

interface Base {
  id: string;
  chapter: 'earth' | 'moon' | 'planets';
  /** UTC. */
  date: string;
  body: BodyId;
  /** Worlds whose pictures are needed. */
  worlds: BodyId[];
  /** Made up for the voyage (see voyage.ts), not one of the fifteen real ones. */
  voyage?: VoyageTag;
}
export interface VoyageTag {
  stage: number;
  family: Family;
  twists: Twist[];
  /** Landings: the probe that came down nearby. */
  near?: string;
  /** Kilometres from there. */
  km?: number;
}
export type Family =
  | 'raise' | 'brake' | 'apsis' | 'round' | 'shape' | 'tilt' | 'meet' | 'moonshot' | 'capture' | 'moonorbit' | 'aim' | 'transfer' | 'moon' | 'mars';
/** What makes a voyage mission harder than its plain form. */
export type Twist = 'tank' | 'fast' | 'rough' | 'dark' | 'leak' | 'alone' | 'push' | 'slow' | 'blind' | 'move' | 'pad';
/** How the engine behaves while a burn is cut by hand. */
export interface BurnRules {
  /** Either side of the aim that counts as exact. */
  zone: number;
  /** 1 is the usual pace of the gauge. */
  pace: number;
  /** The push comes and goes. */
  rough?: boolean;
  /** The gauge goes dark on the way. */
  dark?: boolean;
  /** A gauge that creeps near the end, for flights where a little goes a long way: how much of the usual miss a late cut makes. */
  fine?: number;
  /** Share of the first burn that leaks out after the cut. */
  leak?: number;
}
export interface FlightMission extends Base {
  kind: 'flight';
  start: Start;
  target?: { alt: number; ahead: number };
  goals: GoalDef[];
  burns: BurnDef[];
  span: number;
  /** m/s, all burns: at or under this earns the fuel star. */
  par: number;
  /** World the path is drawn around, and how far the eye starts from it (km). */
  frame: BodyId;
  eye: number;
  /** Pitch of the first view, radians. */
  tilt?: number;
  /** m/s: there is no more than this on board. */
  tank?: number;
  rules?: BurnRules;
  /** A plan that works, found when the mission was made. */
  answer?: [number, number, number, number][];
}
export interface LandingMission extends Base {
  kind: 'landing';
  body: 'moon' | 'mars';
  /** Finer ground, where there is any. */
  patch?: PatchId;
  lat: number;
  lon: number;
  back: number;
  alt: number;
  heading: number;
  speed: number;
  sink: number;
  /** How full the tanks are, 0-1. Apollo 11 came down the last stretch with little to spare. */
  fuel?: number;
  /** Metres: touching down inside earns the aim star. */
  ring: number;
  faults?: Faults;
}
export interface Faults {
  /** A thruster stuck open: m/s2 east and north, and how much it swells. */
  push?: [number, number, number];
  /** How quickly the craft still turns, 1 is healthy. */
  agile?: number;
  /** The height is only measured once in so many seconds. */
  blind?: number;
  /** No autopilot. */
  alone?: boolean;
  /** Only a landing inside the ring counts. */
  pad?: boolean;
  /** At this height (m) the target moves by this much (m east, north). */
  move?: { at: number; east: number; north: number };
}
export type Mission = FlightMission | LandingMission;

const H = 3600;
const D = 86400;

export const MISSIONS: Mission[] = [
  {
    id: 'raise', kind: 'flight', chapter: 'earth', date: '2026-12-26T03:00:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: { kind: 'orbit', pe: 200, ap: 200, inc: 38, node: 300, angle: 0 },
    goals: [{ kind: 'orbit', body: 'earth', pe: [150, 260], ap: [900, 1100] }],
    burns: [{ t: [0, 1.5 * H, 600], fwd: [0, 500] }],
    span: 3 * H, par: 260, frame: 'earth', eye: 23000, tilt: 0.75,
  },
  {
    id: 'round', kind: 'flight', chapter: 'earth', date: '1998-11-20T07:00:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: { kind: 'orbit', pe: 200, ap: 200, inc: 51.6, node: 200, angle: 0 },
    goals: [{ kind: 'orbit', body: 'earth', pe: [385, 430], ap: [385, 430] }],
    burns: [{ t: [0, 1.5 * H, 600], fwd: [0, 200] }, { t: [0.4 * H, 3 * H, 2 * H], fwd: [0, 200] }],
    span: 4.6 * H, par: 135, frame: 'earth', eye: 23000, tilt: 0.75,
  },
  {
    id: 'home', kind: 'flight', chapter: 'earth', date: '2026-12-26T09:00:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: { kind: 'orbit', pe: 408, ap: 408, inc: 51.6, node: 120, angle: 0 },
    goals: [{ kind: 'orbit', body: 'earth', pe: [40, 70], ap: [385, 430] }],
    burns: [{ t: [0, 1.5 * H, 600], fwd: [-200, 50] }],
    span: 2 * H, par: 110, frame: 'earth', eye: 23000, tilt: 0.75,
  },
  {
    id: 'meet', kind: 'flight', chapter: 'earth', date: '2026-12-26T14:00:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: { kind: 'orbit', pe: 300, ap: 300, inc: 51.6, node: 40, angle: 0 },
    target: { alt: 408, ahead: 9 },
    goals: [{ kind: 'meet', within: 10 }],
    burns: [{ t: [0, 3 * H, 1200], fwd: [0, 60] }],
    span: 5 * H, par: 40, frame: 'earth', eye: 23000, tilt: 0.75,
  },
  {
    id: 'still', kind: 'flight', chapter: 'earth', date: '1964-08-19T12:15:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: { kind: 'orbit', pe: 250, ap: 250, inc: 2, node: 0, angle: 0 },
    goals: [{ kind: 'orbit', body: 'earth', pe: [35000, 36600], ap: [35000, 36600] }],
    burns: [{ t: [0, 1.6 * H, 1200], fwd: [0, 3200] }, { t: [4 * H, 9 * H, 6.5 * H], fwd: [0, 2500] }],
    span: 34 * H, par: 3950, frame: 'earth', eye: 130000, tilt: 0.9,
  },
  {
    id: 'tli', kind: 'flight', chapter: 'moon', date: '1969-07-16T15:00:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: { kind: 'towards', alt: 185, target: 'moon', arrive: '1969-07-19T17:22:00Z', angle: -180 },
    goals: [{ kind: 'flyby', body: 'moon', height: [50, 3000] }],
    burns: [{ t: [0, 3 * H, 1 * H], fwd: [0, 3400] }],
    span: 4.5 * D, par: 3180, frame: 'earth', eye: 900000, tilt: 1.0,
  },
  {
    id: 'apollo13', kind: 'flight', chapter: 'moon', date: '1970-04-14T10:00:00Z', body: 'earth', worlds: ['earth', 'moon'],
    start: {
      kind: 'state',
      r: [-235982.7210292, 261680.0410608, 15680.0954429],
      v: [-0.689000938329, 0.498797138102, 0.0230292473001],
    },
    goals: [{ kind: 'flyby', body: 'moon', height: [100, 5000] }, { kind: 'flyby', body: 'earth', height: [20, 120] }],
    burns: [{ t: [0, 12 * H, 2 * H], fwd: [-20, 20], out: [-20, 20] }],
    span: 5.5 * D, par: 8, frame: 'earth', eye: 950000, tilt: 1.0,
  },
  {
    id: 'loi', kind: 'flight', chapter: 'moon', date: '1969-07-19T16:00:00Z', body: 'moon', worlds: ['moon', 'earth'],
    start: {
      kind: 'state',
      r: [11534.77188295, -22828.89862448, -1797.691067183],
      v: [-0.690022480043, 0.960462822316, 0.0767607711195],
    },
    goals: [{ kind: 'orbit', body: 'moon', pe: [60, 160], ap: [80, 400] }],
    burns: [{ t: [0, 8 * H, 3 * H], fwd: [-1200, 0] }],
    span: 14 * H, par: 910, frame: 'moon', eye: 16000, tilt: 0.7,
  },
  {
    id: 'eagle', kind: 'landing', chapter: 'moon', date: '1969-07-20T20:15:00Z', body: 'moon', worlds: ['moon', 'earth'],
    patch: 'apollo11', lat: 0.674, lon: 23.473, back: 900, alt: 320, heading: 270, speed: 22, sink: 6, ring: 40, fuel: 0.5,
  },
  {
    id: 'hadley', kind: 'landing', chapter: 'moon', date: '1971-07-30T22:14:00Z', body: 'moon', worlds: ['moon', 'earth'],
    patch: 'apollo15', lat: 26.132, lon: 3.634, back: 1900, alt: 900, heading: 275, speed: 34, sink: 14, ring: 40,
  },
  {
    id: 'mars', kind: 'flight', chapter: 'planets', date: '2026-11-04T00:00:00Z', body: 'earth', worlds: ['earth', 'mars', 'moon'],
    start: { kind: 'departure', alt: 300, target: 'mars', arrive: '2027-08-21T00:00:00Z', angle: -200 },
    goals: [{ kind: 'flyby', body: 'mars', height: [200, 60000] }],
    burns: [
      { t: [0, 1.6 * H, 0.4 * H], fwd: [0, 4000] },
      { t: [20 * D, 200 * D, 60 * D], fwd: [-150, 150], up: [-150, 150], out: [-150, 150] },
    ],
    span: 330 * D, par: 3760, frame: 'sun', eye: 6.2e8, tilt: 1.1,
  },
  {
    id: 'jezero', kind: 'landing', chapter: 'planets', date: '2021-02-18T20:54:00Z', body: 'mars', worlds: ['mars'],
    patch: 'jezero', lat: 18.445, lon: 77.451, back: 700, alt: 1100, heading: 290, speed: 18, sink: 40, ring: 60,
  },
  {
    id: 'voyager', kind: 'flight', chapter: 'planets', date: '1979-05-10T00:00:00Z', body: 'jupiter',
    worlds: ['jupiter', 'saturn', 'io', 'europa', 'ganymede', 'callisto'],
    start: {
      kind: 'state',
      r: [3074926.281501, -41258317.46552, 3755694.551923],
      v: [-0.265216071156, 7.88297571333, -0.743075045502],
    },
    goals: [
      { kind: 'flyby', body: 'jupiter', height: [300000, 1500000] },
      { kind: 'flyby', body: 'saturn', height: [40000, 2500000] },
    ],
    burns: [{ t: [0, 20 * D, 1 * D], fwd: [-25, 25], up: [-25, 25], out: [-25, 25] }],
    span: 880 * D, par: 24, frame: 'sun', eye: 3.4e9, tilt: 1.15,
  },
  {
    id: 'cassini', kind: 'flight', chapter: 'planets', date: '2004-07-01T12:00:00Z', body: 'saturn',
    worlds: ['saturn', 'titan', 'enceladus'],
    start: {
      kind: 'state',
      r: [-414430.9100592, -1090.589632721, 29856.86944503],
      v: [12.9307967657, 6.04095046171, -1.06751195541],
    },
    goals: [{ kind: 'orbit', body: 'saturn', pe: [5000, 120000], ap: [3.0e6, 1.2e7] }],
    burns: [{ t: [0, 14 * H, 3 * H], fwd: [-1500, 0] }],
    span: 3 * D, par: 700, frame: 'saturn', eye: 900000, tilt: 0.6,
  },
  {
    id: 'pluto', kind: 'flight', chapter: 'planets', date: '2015-06-14T00:00:20Z', body: 'sun', worlds: ['pluto', 'charon'],
    start: {
      kind: 'state',
      r: [1183168352.997, -4737242839.43, 162871526.7613],
      v: [5.5246695071, -13.4285546176, 0.535508182305],
    },
    goals: [{ kind: 'flyby', body: 'pluto', height: [10000, 15000] }],
    burns: [{ t: [0, 20 * D, 2 * D], fwd: [-10, 10], up: [-10, 10], out: [-10, 10] }],
    span: 31.5 * D, par: 8, frame: 'pluto', eye: 160000, tilt: 0.7,
  },
];

export const CHAPTERS = ['earth', 'moon', 'planets'] as const;
export const missionById = (id: string) => MISSIONS.find((m) => m.id === id);
