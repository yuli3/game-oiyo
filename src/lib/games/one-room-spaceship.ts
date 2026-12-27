import {
  SHIP_AUGMENTS, SHIP_CHAOS_DEFS, SHIP_CHAOS_CHANCE, SHIP_CHAOS_DAILY_CHANCE,
  SHIP_CHAOS_FIRST_BEAT, SHIP_CHAOS_GAP, SHIP_CHAOS_WARN, SHIP_PACKS,
  type ShipAffect, type ShipChaosType, type ShipLoadout,
} from './one-room-spaceship-config';

export type System = 'oxygen' | 'cooling' | 'power' | 'thrust';
export const SYSTEMS: readonly System[] = ['oxygen', 'cooling', 'power', 'thrust'];
export function shipIncident(elapsed: number): System | null {
  const block = Math.floor(elapsed / 10);
  return block === 1 || block === 7 ? 'cooling' : block === 3 ? 'power' : block === 5 ? 'oxygen' : null;
}
export type ShipState = Readonly<{
  elapsed: number; oxygen: number; heat: number; power: number; distance: number;
  primary: System; secondary: System; crew: 'computer' | 'human'; status: 'ready' | 'flying' | 'lost' | 'arrived';
}>;
export function createShip(crew: ShipState['crew'] = 'computer'): ShipState {
  return {elapsed: 0, oxygen: 75, heat: 25, power: 75, distance: 0,
    primary: 'thrust', secondary: 'oxygen', crew, status: 'ready'};
}
export function crewChoice(s: ShipState): System {
  const risk: Record<System, number> = {
    oxygen: 70 - s.oxygen, cooling: s.heat - 30,
    power: 65 - s.power, thrust: (s.elapsed / 90 * 65 - s.distance) * 2,
  };
  return SYSTEMS.filter(k => k !== s.primary).sort((a, b) => risk[b] - risk[a])[0]!;
}
export function assignShip(s: ShipState, primary: System): ShipState {
  if (s.status === 'lost' || s.status === 'arrived') return s;
  if (s.primary === primary) return s;
  if (s.crew === 'human' && s.secondary === primary) return s;
  const next = {...s, primary};
  return s.crew === 'human' ? next : {...next, secondary: crewChoice(next)};
}
export function assignCrew(s: ShipState, secondary: System): ShipState {
  if (s.crew !== 'human' || s.primary === secondary || s.status === 'lost' || s.status === 'arrived') return s;
  return {...s, secondary};
}
export function startShip(s: ShipState): ShipState {
  return s.status === 'ready' ? {...s, status: 'flying'} : s;
}
/** One deterministic second. Crew also reallocates when the captain changes stations. */
export function stepShip(s: ShipState): ShipState {
  if (s.status !== 'flying') return s;
  const secondary = s.crew === 'computer' && s.elapsed % 10 === 0 ? crewChoice(s) : s.secondary;
  const active = (k: System) => s.primary === k || secondary === k;
  const storm = Math.floor(s.elapsed / 10) % 3 === 1;
  const incident = shipIncident(s.elapsed);
  const missed = s.elapsed % 10 === 9 && incident !== null && s.primary !== incident;
  const oxygen = Math.min(100, s.oxygen + (active('oxygen') ? 2.6 : -1.3)) - (missed && incident === 'oxygen' ? 80 : 0);
  const heat = Math.max(0, s.heat + (active('cooling') ? -3.8 : 1.4) + (active('thrust') ? .8 : 0) + (storm ? .5 : 0)) + (missed && incident === 'cooling' ? 85 : 0);
  const power = Math.min(100, s.power + (active('power') ? 3.4 : -1.1)) - (missed && incident === 'power' ? 80 : 0);
  const distance = s.distance + (active('thrust') ? 1.3 : .15);
  const elapsed = s.elapsed + 1;
  const lost = oxygen <= 0 || heat >= 100 || power <= 0;
  return {...s, elapsed, oxygen, heat, power, distance, secondary,
    status: lost ? 'lost' : elapsed >= 90 ? (distance >= 65 ? 'arrived' : 'lost') : 'flying'};
}

// ─── v2: the stage game (2026-12-14, indie-bar rebuild) ──────────────────────────────────────────────────────────
// The prototype above (v1, one fixed 90-second voyage) stays as it was: public/prototypes/one-room-spaceship.html
// still runs its bundled copy, and one-room-spaceship-client.ts still records its arrivals. The game page now plays
// the stage game below.
//
// The idea is the prototype's: one cramped cabin, four systems (oxygen, cooling, power, thrust), two people. The
// captain stands at one station and the crew at another; every system nobody is at drifts toward failure. An
// incident is announced with a countdown, and it is fixed only if the captain is at that station when the countdown
// ends. Reach home before the voyage clock runs out. What v2 adds:
//   - the captain is worth more at a station than the crew (a captain at the helm flies faster), so who stands where
//     is the whole game;
//   - thrust is not free: a running engine heats the cabin and draws power;
//   - chapters: shakedown flights, then ion storms that heat the cabin, then night shifts when the crew sleeps;
//   - 12 stages on a difficulty curve and a daily voyage from the local date;
//   - stars for a flight with no missed incident and no red alarm.
// Everything here is pure (no DOM, seeded), so the bot test flies the same functions as the page.

export const SHIP_RULESET = 'one-room-spaceship-v2';
export const SHIP_STAGE_COUNT = 12;
export const SHIP_CHAPTER_SIZE = 4;
/** One beat of the voyage on the page, in milliseconds. The rules count beats, never time. */
export const SHIP_BEAT_MS = 750;

/** Art direction "olive enamel cabin with brass fittings, the home planet in the window". Kept equal to the --color-ship-* tokens. */
export const OLIVE_CABIN = {
  void: '#0b120f',
  hull: '#1b261f',
  enamel: '#3e5236',
  brass: '#c9a35a',
  lamp: '#ecd98b',
  cream: '#edf1da',
  alarm: '#e2603f',
  flare: '#ff9f7f',
  coolant: '#7cc8c2',
} as const;

export type ShipCrewMode = 'computer' | 'partner';
export type ShipCause = 'oxygen' | 'heat' | 'power' | 'time';

/** Whose gauges the screen shows in Duo's split view (the prototype's role gauge view). */
export type ShipViewRole = 'captain' | 'crew';

/**
 * Systems whose readings are hidden on this screen. In Duo with split view on, each player sees only their own
 * gauges and the two talk to share the rest, as in the prototype: the captain's screen hides cooling and power,
 * the crew's screen hides oxygen and the route. Everything shows again once the flight ends.
 */
export function shipHiddenSystems(crewMode: ShipCrewMode, split: boolean, role: ShipViewRole, phase: ShipRun['phase']): System[] {
  if (crewMode !== 'partner' || !split || phase === 'won' || phase === 'lost') return [];
  return role === 'captain' ? ['cooling', 'power'] : ['oxygen', 'thrust'];
}

export interface ShipIncidentPlan {
  system: System;
  /** Beat the alarm is announced. */
  warn: number;
  /** Beat the countdown ends: the captain must be at `system` during the beat that ends here. */
  due: number;
}

export interface ShipStage {
  /** "s1".."s12" or "d2026-12-14". */
  key: string;
  /** 0, 1 or 2; a daily flies as chapter 2. */
  chapter: number;
  /** Beats on the voyage clock. */
  beats: number;
  /** Route to cover to get home. */
  target: number;
  /** How fast unattended systems drift (1 = the first flights). */
  drain: number;
  incidents: readonly ShipIncidentPlan[];
  /** Ion storms: [from, to) beats that heat the cabin. */
  storms: readonly (readonly [number, number])[];
  /** Night shifts: [from, to) beats when the crew is asleep and only the captain works. */
  breaks: readonly (readonly [number, number])[];
  /** The computer crew rethinks its station every this many beats, and whenever the captain moves. */
  crewEvery: number;
}

/** A move: at beat b, the captain (c) or the partner crew (w) takes a station. */
export type ShipAction = { b: number; c: System } | { b: number; w: System };

export interface ShipRun {
  stageKey: string;
  crewMode: ShipCrewMode;
  beat: number;
  oxygen: number;
  heat: number;
  power: number;
  distance: number;
  captain: System;
  crew: System | null;
  phase: 'ready' | 'flying' | 'won' | 'lost';
  cause: ShipCause | null;
  fixed: number;
  missed: number;
  /** True once any gauge entered the red (oxygen or power under 20, heat over 80). */
  redAlert: boolean;
  /** Whether the captain moved during the current beat (the computer crew answers at once). */
  moved: boolean;
  actions: readonly ShipAction[];
  /** The chosen pack. Absent for the daily and for saves made before G2. */
  loadout?: ShipLoadout;
  /** Automatic incident repairs left (prism augments). */
  autoFixRemaining?: number;
  /** Automatic chaos repairs left (prism augments). */
  chaosAutoFixRemaining?: number;
  /** Chaos types handled or missed this flight, in order. */
  chaosCleared?: readonly ShipChaosType[];
  chaosMissed?: readonly ShipChaosType[];
}

/** What one beat did, for the board's effects and the status line. */
export interface ShipBeatReport {
  fixed: System[];
  missed: System[];
  warned: System[];
  red: System[];
  /** Chaos events announced, handled and missed at this beat. */
  chaosWarned: ShipChaosType[];
  chaosFixed: ShipChaosType[];
  chaosMissed: ShipChaosType[];
}

/** A chaos event is announced at `at` and resolved at `due` (two beats later). */
export interface ShipChaosEvent {
  type: ShipChaosType;
  at: number;
  due: number;
}

/** The numbers a pack changes. Defaults are the base ship; a pack multiplies/adds to them. */
export interface ShipMods {
  oxygen: number;
  heat: number;
  power: number;
  drain: number;
  captain: number;
  crew: number;
  storm: number;
  thrust: number;
  /** Computer crew rethink interval; null keeps the stage's own. */
  crewThink: number | null;
  /** Extra warning beats for every incident. */
  warn: number;
  autoFix: number;
  autoFixChaos: number;
  recover: number;
  /** Multiplier applied to chaos damage; 1 is full, 0.7 is 30% less. */
  chaosSeverity: number;
}

export const SHIP_MODS_BASE: ShipMods = {
  oxygen: 1, heat: 1, power: 1, drain: 1, captain: 1, crew: 1, storm: 1, thrust: 1,
  crewThink: null, warn: 0, autoFix: 0, autoFixChaos: 0, recover: 0, chaosSeverity: 1,
};

/** Apply one data effect to the modifier set. Percent effects use value/100. */
function applyAffect(mods: ShipMods, effect: ShipAffect): void {
  switch (effect.kind) {
    case 'oxygen': mods.oxygen *= 1 + effect.value / 100; break;
    case 'heat': mods.heat *= 1 - effect.value / 100; break;
    case 'power': mods.power *= 1 + effect.value / 100; break;
    case 'drain': mods.drain *= 1 - effect.value / 100; break;
    case 'captain': mods.captain *= 1 + effect.value / 100; break;
    case 'crew': mods.crew *= 1 + effect.value / 100; break;
    case 'storm': mods.storm *= 1 - effect.value / 100; break;
    case 'crewThink': mods.crewThink = Math.min(mods.crewThink ?? effect.value, effect.value); break;
    case 'thrust': mods.thrust *= 1 + effect.value / 100; break;
    case 'warn': mods.warn += effect.value; break;
    case 'autoFix': mods.autoFix += effect.value; break;
    case 'autoFixChaos': mods.autoFixChaos += effect.value; break;
    case 'recover': mods.recover += effect.value; break;
    case 'chaosSeverity': mods.chaosSeverity *= effect.value; break;
  }
}

/** The modifier set for a loadout, or the base ship for no pack (daily and old saves). */
export function shipMods(loadout: ShipLoadout | null | undefined): ShipMods {
  const mods: ShipMods = { ...SHIP_MODS_BASE };
  if (!loadout) return mods;
  const pack = SHIP_PACKS[loadout.packId];
  for (const id of pack.augments) {
    const augment = SHIP_AUGMENTS[id];
    for (const effect of augment.effects) applyAffect(mods, effect);
  }
  return mods;
}

export const SHIP_RED = { low: 15, high: 85 } as const;
const PENALTY = { oxygen: 50, heat: 50, power: 50, thrust: 10 } as const;
const STORM_HEAT = 1.3;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a: a stable 32-bit seed from a string. */
export function shipHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface ShipRecipe {
  beats: number;
  drain: number;
  incidents: number;
  /** Beats of warning before an incident is due. */
  warn: number;
  storms: readonly [number, number];
  breaks: readonly [number, number];
  crewEvery: number;
  /** Whether engine alarms happen (from chapter 2: the captain must leave the helm and come back). */
  thrustAlarms?: boolean;
  /** Target as a share of the farthest a careful flight can get (lower = more room for error). */
  tight: number;
}

/** The difficulty curve: longer voyages, faster drift, more and shorter alarms, storms, then a sleeping crew. */
export const SHIP_RECIPES: readonly ShipRecipe[] = [
  { beats: 40, drain: 1.2, incidents: 1, warn: 8, storms: [0, 0], breaks: [0, 0], crewEvery: 3, tight: 0.86 },
  { beats: 44, drain: 1.35, incidents: 2, warn: 7, storms: [0, 0], breaks: [0, 0], crewEvery: 3, tight: 0.88 },
  { beats: 48, drain: 1.6, incidents: 2, warn: 6, storms: [0, 0], breaks: [0, 0], crewEvery: 4, tight: 0.9 },
  { beats: 52, drain: 1.75, incidents: 3, warn: 6, storms: [0, 0], breaks: [0, 0], crewEvery: 4, tight: 0.9 },
  { beats: 52, drain: 1.75, incidents: 2, warn: 5, storms: [1, 8], breaks: [0, 0], crewEvery: 5, tight: 0.9 },
  { beats: 56, drain: 1.8, incidents: 3, warn: 5, storms: [1, 10], breaks: [0, 0], crewEvery: 5, tight: 0.91 },
  { beats: 58, drain: 1.85, incidents: 3, warn: 4, storms: [2, 7], breaks: [0, 0], crewEvery: 6, tight: 0.92 },
  { beats: 62, drain: 1.9, incidents: 4, warn: 4, storms: [2, 9], breaks: [0, 0], crewEvery: 6, tight: 0.93 },
  { beats: 58, drain: 1.9, incidents: 3, warn: 4, storms: [1, 7], breaks: [1, 6], crewEvery: 6, tight: 0.92 },
  { beats: 62, drain: 2.0, incidents: 4, warn: 4, storms: [2, 7], breaks: [1, 8], crewEvery: 6, tight: 0.93 },
  { beats: 66, drain: 2.05, incidents: 4, warn: 3, storms: [2, 8], breaks: [2, 6], crewEvery: 7, tight: 0.94 },
  { beats: 70, drain: 2.1, incidents: 5, warn: 3, storms: [2, 9], breaks: [2, 7], crewEvery: 7, tight: 0.95 },
];
const DAILY_RECIPE: ShipRecipe = { beats: 62, drain: 2, incidents: 4, warn: 4, storms: [2, 7], breaks: [1, 7], crewEvery: 6, tight: 0.93 };

function windows(rand: () => number, beats: number, count: number, len: number, taken: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < count; k += 1) {
    for (let tries = 0; tries < 30; tries += 1) {
      const from = 6 + Math.floor(rand() * Math.max(1, beats - len - 10));
      const span: [number, number] = [from, from + len];
      if ([...taken, ...out].some(([a, b]) => from < b + 3 && span[1] > a - 3)) continue;
      out.push(span);
      break;
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

function incidentPlan(rand: () => number, recipe: ShipRecipe): ShipIncidentPlan[] {
  const out: ShipIncidentPlan[] = [];
  const first = 8;
  const last = recipe.beats - 4;
  const gap = (last - first) / recipe.incidents;
  let previous: System | null = null;
  for (let i = 0; i < recipe.incidents; i += 1) {
    const due = Math.round(first + gap * (i + 0.5 + (rand() - 0.5) * 0.5)) + recipe.warn;
    const options = SYSTEMS.filter((s) => s !== previous && (recipe.thrustAlarms || s !== 'thrust'));
    const system = options[Math.floor(rand() * options.length)]!;
    previous = system;
    out.push({ system, warn: Math.max(1, due - recipe.warn), due: Math.min(recipe.beats - 1, due) });
  }
  return out;
}

/** The computer crew goes where things are worst; with every gauge comfortable it helps the engine. */
export function shipCrewChoice(run: Pick<ShipRun, 'oxygen' | 'heat' | 'power' | 'captain'>): System {
  const risk: Record<System, number> = { oxygen: 55 - run.oxygen, cooling: run.heat - 45, power: 55 - run.power, thrust: 0 };
  let best: System = 'thrust';
  let score = -Infinity;
  for (const s of SYSTEMS) {
    if (s === run.captain) continue;
    if (risk[s] > score) { best = s; score = risk[s]; }
  }
  return best;
}

const inWindow = (beat: number, list: readonly (readonly [number, number])[]) => list.some(([a, b]) => beat >= a && beat < b);

export function shipStorm(stage: ShipStage, beat: number): boolean { return inWindow(beat, stage.storms); }
export function shipCrewAsleep(stage: ShipStage, beat: number): boolean { return inWindow(beat, stage.breaks); }

/** Incidents whose alarm is sounding at this beat (announced, not yet due). */
export function shipAlarms(stage: ShipStage, beat: number): readonly ShipIncidentPlan[] {
  return stage.incidents.filter((i) => beat >= i.warn && beat < i.due);
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * The chaos schedule for a flight. A pack run has an 18% chance of one or two
 * events; the daily has none (SHIP_CHAOS_DAILY_CHANCE). The schedule is a pure
 * function of the stage and pack, so a save replays the same banners.
 */
export function shipChaosEvents(stage: ShipStage, loadout: ShipLoadout | null | undefined, daily = false): ShipChaosEvent[] {
  if (!loadout) return [];
  const chance = daily ? SHIP_CHAOS_DAILY_CHANCE : SHIP_CHAOS_CHANCE;
  const rand = mulberry32(shipHash(`${stage.key}:${loadout.packId}:chaos`));
  if (rand() > chance) return [];
  const count = rand() < 0.35 ? 2 : 1;
  const types = shuffle(SHIP_CHAOS_DEFS.map((d) => d.id), rand).slice(0, count);
  const events: ShipChaosEvent[] = [];
  let cursor = SHIP_CHAOS_FIRST_BEAT;
  for (const type of types) {
    const at = Math.min(cursor, stage.beats - SHIP_CHAOS_WARN - 4);
    const due = at + SHIP_CHAOS_WARN;
    if (due >= stage.beats - 2) break;
    events.push({ type, at, due });
    cursor = due + SHIP_CHAOS_GAP;
  }
  return events.sort((a, b) => a.at - b.at);
}

function blankRun(
  stage: Pick<ShipStage, 'key'>,
  crewMode: ShipCrewMode,
  loadout?: ShipLoadout | null,
): ShipRun {
  const mods = shipMods(loadout);
  return {
    stageKey: stage.key, crewMode, beat: 0, oxygen: 75, heat: 25, power: 75, distance: 0,
    captain: 'thrust', crew: crewMode === 'computer' ? 'oxygen' : 'cooling', phase: 'ready', cause: null,
    fixed: 0, missed: 0, redAlert: false, moved: false, actions: [],
    loadout: loadout ?? undefined,
    autoFixRemaining: mods.autoFix,
    chaosAutoFixRemaining: mods.autoFixChaos,
    chaosCleared: [],
    chaosMissed: [],
  };
}

export function startShipRun(
  stage: ShipStage,
  crewMode: ShipCrewMode = 'computer',
  loadout?: ShipLoadout | null,
): ShipRun {
  return blankRun(stage, crewMode, loadout);
}

/** Leaves the dock: the voyage clock starts, and a prism pack recovers the gauges once. */
export function launchShip(stage: ShipStage, run: ShipRun): ShipRun {
  if (run.stageKey !== stage.key || run.phase !== 'ready') return run;
  const mods = shipMods(run.loadout);
  if (mods.recover <= 0) return { ...run, phase: 'flying' };
  return {
    ...run,
    phase: 'flying',
    oxygen: Math.min(100, run.oxygen + mods.recover),
    power: Math.min(100, run.power + mods.recover),
    heat: Math.max(0, run.heat - mods.recover),
  };
}

/** Whether a station is free for the captain right now. */
export function canTakeStation(run: ShipRun, system: System): boolean {
  if (run.phase !== 'flying' && run.phase !== 'ready') return false;
  if (run.captain === system) return false;
  return !(run.crewMode === 'partner' && run.crew === system);
}

/** Whether the partner crew may take a station right now. */
export function canCrewTake(stage: ShipStage, run: ShipRun, system: System): boolean {
  if (run.crewMode !== 'partner' || (run.phase !== 'flying' && run.phase !== 'ready')) return false;
  if (shipCrewAsleep(stage, run.beat)) return false;
  return run.captain !== system && run.crew !== system;
}

/** The captain takes a station. An illegal move returns the same run object. */
export function takeStation(stage: ShipStage, run: ShipRun, system: System): ShipRun {
  if (run.stageKey !== stage.key || !SYSTEMS.includes(system) || !canTakeStation(run, system)) return run;
  const next: ShipRun = { ...run, captain: system, moved: true, actions: [...run.actions, { b: run.beat, c: system }] };
  if (run.crewMode === 'computer' && run.crew === system) return { ...next, crew: shipCrewChoice(next) };
  return next;
}

/** The partner crew takes a station. */
export function crewTakeStation(stage: ShipStage, run: ShipRun, system: System): ShipRun {
  if (run.stageKey !== stage.key || !SYSTEMS.includes(system) || !canCrewTake(stage, run, system)) return run;
  return { ...run, crew: system, actions: [...run.actions, { b: run.beat, w: system }] };
}

/** One beat of the voyage. Pure: returns the next run and what happened. */
export function stepShipBeat(stage: ShipStage, run: ShipRun): { run: ShipRun; report: ShipBeatReport } {
  const report: ShipBeatReport = { fixed: [], missed: [], warned: [], red: [], chaosWarned: [], chaosFixed: [], chaosMissed: [] };
  if (run.stageKey !== stage.key || run.phase !== 'flying') return { run, report };
  const b = run.beat;
  const mods = shipMods(run.loadout);
  const chaos = shipChaosEvents(stage, run.loadout, false);
  const asleep = shipCrewAsleep(stage, b);
  let crew = run.crew;
  if (run.crewMode === 'computer') crew = asleep ? null : b % stage.crewEvery === 0 || crew === null || crew === run.captain ? shipCrewChoice(run) : crew;
  else if (asleep) crew = null;
  else if (crew === null) crew = shipCrewChoice(run);
  const cap = (k: System) => run.captain === k;
  const hand = (k: System) => crew === k;
  const d = stage.drain * mods.drain;
  const thrusting = cap('thrust') || hand('thrust');
  let oxygen = run.oxygen + ((cap('oxygen') ? 3.6 : hand('oxygen') ? 2 : -1.7 * d) * mods.oxygen);
  let heat = run.heat + ((cap('cooling') ? -4.6 : hand('cooling') ? -2.6 : 1.6 * d) + (thrusting ? 0.9 : 0) + (shipStorm(stage, b) ? STORM_HEAT * mods.storm : 0)) * mods.heat;
  let power = run.power + ((cap('power') ? 4 : hand('power') ? 2.3 : -1.4 * d) * mods.power) - (thrusting ? 0.7 : 0);
  let distance = run.distance + ((cap('thrust') ? 1.6 : hand('thrust') ? 1.1 : 0.2) * mods.thrust);
  const beat = b + 1;

  // Chaos is announced two beats early and resolved at `due`. The captain's console answers it;
  // a prism augment can answer one for them. Damage is scaled by the pack's chaos severity.
  const cleared = new Set(run.chaosCleared ?? []);
  const missedTypes = new Set(run.chaosMissed ?? []);
  let autoFix = run.autoFixRemaining ?? 0;
  let chaosAutoFix = run.chaosAutoFixRemaining ?? 0;
  const applyValues = (
    values: Readonly<Partial<Record<'heat' | 'oxygen' | 'power' | 'distance', number>>>,
    sign: number,
  ) => {
    for (const [key, value] of Object.entries(values)) {
      if (typeof value !== 'number') continue;
      const delta = value * sign;
      if (key === 'heat') heat = Math.max(0, heat + delta);
      else if (key === 'oxygen') oxygen = Math.min(100, oxygen + delta);
      else if (key === 'power') power = Math.min(100, power + delta);
      else distance = Math.max(0, distance + delta);
    }
  };
  for (const event of chaos) {
    if (event.at === beat) report.chaosWarned.push(event.type);
    if (event.due !== beat) continue;
    const def = SHIP_CHAOS_DEFS.find((d) => d.id === event.type)!;
    const held = def.system === null || run.captain === def.system;
    const auto = !held && chaosAutoFix > 0;
    if (held || auto) {
      if (auto) chaosAutoFix -= 1;
      applyValues(def.fix, 1);
      cleared.add(event.type);
      report.chaosFixed.push(event.type);
    } else {
      applyValues(def.penalty, -mods.chaosSeverity);
      missedTypes.add(event.type);
      report.chaosMissed.push(event.type);
    }
  }

  let fixed = run.fixed;
  let missed = run.missed;
  for (const inc of stage.incidents) {
    if (inc.warn === beat) report.warned.push(inc.system);
    if (inc.due !== beat) continue;
    if (run.captain === inc.system || autoFix > 0) {
      if (run.captain !== inc.system) autoFix -= 1;
      fixed += 1;
      report.fixed.push(inc.system);
    } else {
      missed += 1;
      report.missed.push(inc.system);
      if (inc.system === 'oxygen') oxygen -= PENALTY.oxygen;
      if (inc.system === 'cooling') heat += PENALTY.heat;
      if (inc.system === 'power') power -= PENALTY.power;
      if (inc.system === 'thrust') distance = Math.max(0, distance - PENALTY.thrust);
    }
  }
  oxygen = Math.min(100, oxygen);
  power = Math.min(100, power);
  heat = Math.max(0, heat);
  if (oxygen < SHIP_RED.low) report.red.push('oxygen');
  if (heat > SHIP_RED.high) report.red.push('cooling');
  if (power < SHIP_RED.low) report.red.push('power');
  const cause: ShipCause | null = oxygen <= 0 ? 'oxygen' : heat >= 100 ? 'heat' : power <= 0 ? 'power' : null;
  const won = !cause && distance >= stage.target;
  const phase: ShipRun['phase'] = cause ? 'lost' : won ? 'won' : beat >= stage.beats ? 'lost' : 'flying';
  return {
    run: {
      ...run, beat, crew, oxygen: Math.max(0, oxygen), heat: Math.min(100, heat), power: Math.max(0, power), distance,
      phase, cause: phase === 'lost' ? cause ?? 'time' : null, fixed, missed, redAlert: run.redAlert || report.red.length > 0, moved: false,
      autoFixRemaining: autoFix,
      chaosAutoFixRemaining: chaosAutoFix,
      chaosCleared: [...cleared],
      chaosMissed: [...missedTypes],
    },
    report,
  };
}

/** Applies the saved moves for the current beat, then steps it (the order the page uses). */
export function advanceShip(stage: ShipStage, run: ShipRun, moves: readonly ShipAction[] = []): { run: ShipRun; report: ShipBeatReport } {
  let r = run;
  for (const a of moves) r = applyShipAction(stage, r, a);
  return stepShipBeat(stage, r);
}

export function applyShipAction(stage: ShipStage, run: ShipRun, action: ShipAction): ShipRun {
  return 'c' in action ? takeStation(stage, run, action.c) : crewTakeStation(stage, run, action.w);
}

export function isShipAction(a: unknown): a is ShipAction {
  if (!a || typeof a !== 'object') return false;
  const o = a as Record<string, unknown>;
  if (!Number.isInteger(o.b) || (o.b as number) < 0 || (o.b as number) > 400) return false;
  const keys = Object.keys(o);
  if (keys.length !== 2) return false;
  if ('c' in o) return SYSTEMS.includes(o.c as System);
  if ('w' in o) return SYSTEMS.includes(o.w as System);
  return false;
}

/**
 * Rebuilds a run from saved moves up to `beat` (a run in progress survives a refresh). Null when any move is not
 * legal where it was saved, a move lies past `beat`, or the run would already be over: a corrupt or foreign save.
 */
export function replayShip(
  stage: ShipStage,
  crewMode: ShipCrewMode,
  actions: readonly unknown[],
  beat: number,
  loadout?: ShipLoadout | null,
): ShipRun | null {
  if (!Number.isInteger(beat) || beat < 0 || beat >= stage.beats) return null;
  let run = startShipRun(stage, crewMode, loadout);
  if (beat === 0 && actions.length === 0) return run;
  run = launchShip(stage, run);
  let i = 0;
  for (let b = 0; b <= beat; b += 1) {
    while (i < actions.length) {
      const a = actions[i];
      if (!isShipAction(a)) return null;
      if (a.b < b) return null;
      if (a.b > b) break;
      const next = applyShipAction(stage, run, a);
      if (next === run) return null;
      run = next;
      i += 1;
    }
    if (b === beat) break;
    run = stepShipBeat(stage, run).run;
    if (run.phase !== 'flying') return null;
  }
  return i === actions.length ? run : null;
}

/** 1-3 stars for a flight home: one for arriving, one for missing no incident, one for never hitting the red. */
export function shipStars(run: ShipRun): number {
  if (run.phase !== 'won') return 0;
  const stars = 1 + (run.missed === 0 ? 1 : 0) + (run.redAlert ? 0 : 1);
  return (run.chaosMissed?.length ?? 0) > 0 ? Math.min(stars, 2) : stars;
}

export function shipScore(stage: ShipStage, run: ShipRun): number {
  if (run.phase !== 'won') return 0;
  const missedChaos = run.chaosMissed?.length ?? 0;
  return Math.max(10, 100 + 4 * (stage.beats - run.beat) + 15 * run.fixed - 25 * run.missed - 30 * missedChaos - (run.redAlert ? 20 : 0));
}

// ── The careful flight: a beam search over the captain's station each beat. The generator uses it to set how far
// home is, the bot test uses it to fly every stage, and nothing on the page depends on it but the target. ────────

interface Node { run: ShipRun; plan: ShipAction[] }

function margin(run: ShipRun): number {
  return Math.min(run.oxygen, 100 - run.heat, run.power);
}

function nodeScore(n: Node, careful: boolean): number {
  const r = n.run;
  const m = margin(r);
  return r.distance * 2 + Math.min(m, 45) * 0.35 - (careful ? (r.redAlert ? 400 : 0) + r.missed * 400 + (r.chaosMissed?.length ?? 0) * 2000 : r.missed * 20);
}

/**
 * Best flight found from `from` (default: launch): with `target` Infinity, the farthest route reached by the end of
 * the clock; otherwise the plan that gets home first. `careful` keeps out of the red and misses no incident.
 */
export function shipSearch(stage: ShipStage, opts: { careful?: boolean; width?: number; from?: ShipRun } = {}): { run: ShipRun; plan: ShipAction[] } | null {
  const careful = opts.careful ?? true;
  const width = opts.width ?? 60;
  let start = opts.from ?? launchShip(stage, startShipRun(stage));
  if (start.phase === 'ready') start = launchShip(stage, start);
  let beam: Node[] = [{ run: start, plan: [] }];
  let bestDone: Node | null = null;
  let lastAlive: Node | null = null;
  while (beam.length) {
    const next: Node[] = [];
    const seen = new Set<string>();
    for (const node of beam) {
      for (const s of SYSTEMS) {
        const moved = s === node.run.captain ? node.run : takeStation(stage, node.run, s);
        if (moved === node.run && s !== node.run.captain) continue;
        const plan = moved === node.run ? node.plan : [...node.plan, { b: node.run.beat, c: s }];
        const { run } = stepShipBeat(stage, moved);
        if (careful && (run.redAlert || run.missed > 0)) continue;
        if (run.phase === 'won') {
          const n = { run, plan };
          if (!bestDone || run.beat < bestDone.run.beat || (run.beat === bestDone.run.beat && nodeScore(n, careful) > nodeScore(bestDone, careful))) bestDone = n;
          continue;
        }
        if (run.phase === 'lost') {
          if (run.cause === 'time') { const n = { run, plan }; if (!lastAlive || run.distance > lastAlive.run.distance) lastAlive = n; }
          continue;
        }
        const key = `${run.captain}${run.crew}|${Math.round(run.oxygen / 3)}|${Math.round(run.heat / 3)}|${Math.round(run.power / 3)}|${Math.round(run.distance * 2)}|${run.chaosMissed?.length ?? 0}${run.chaosCleared?.length ?? 0}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ run, plan });
      }
    }
    if (bestDone) return bestDone;
    next.sort((a, b) => nodeScore(b, careful) - nodeScore(a, careful));
    beam = next.slice(0, width);
  }
  return lastAlive;
}

const stageCache = new Map<string, ShipStage>();

function generate(key: string, chapter: number, recipe: ShipRecipe): ShipStage {
  const cached = stageCache.get(key);
  if (cached) return cached;
  let fallback: ShipStage | null = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const rand = mulberry32(shipHash(`${key}#${attempt}`));
    const incidents = incidentPlan(rand, recipe);
    const storms = windows(rand, recipe.beats, recipe.storms[0], recipe.storms[1], []);
    const breaks = windows(rand, recipe.beats, recipe.breaks[0], recipe.breaks[1], storms);
    const draft: ShipStage = { key, chapter, beats: recipe.beats, target: Infinity, drain: recipe.drain, incidents, storms, breaks, crewEvery: recipe.crewEvery };
    // How far home is: a share of the farthest any surviving flight gets, but never past what a three-star flight
    // (no missed alarm, never in the red) reaches, so every stage can be flown perfectly.
    const far = shipSearch(draft, { careful: false });
    const clean = shipSearch(draft, { careful: true });
    if (!far || far.run.cause !== 'time' || !clean || clean.run.cause !== 'time') continue;
    const stage: ShipStage = { ...draft, target: Math.max(10, Math.floor(Math.min(far.run.distance * recipe.tight, clean.run.distance * 0.9))) };
    fallback ??= stage;
    stageCache.set(key, stage);
    return stage;
  }
  // Not reached for the shipped stages (the tests build all of them); kept so a daily never throws.
  const stage = fallback ?? { key, chapter, beats: recipe.beats, target: Math.floor(recipe.beats * 0.9), drain: 0.9, incidents: [], storms: [], breaks: [], crewEvery: 3 };
  stageCache.set(key, stage);
  return stage;
}

/** Stage n (1-based, 1..12). */
export function shipStage(n: number): ShipStage {
  const i = Math.max(1, Math.min(SHIP_STAGE_COUNT, Math.trunc(Number.isFinite(n) ? n : 1)));
  return generate(`s${i}`, Math.floor((i - 1) / SHIP_CHAPTER_SIZE), SHIP_RECIPES[i - 1]!);
}

export const SHIP_DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The daily voyage for a local date "YYYY-MM-DD", or null for anything else. */
export function shipDailyStage(day: string): ShipStage | null {
  if (typeof day !== 'string' || !SHIP_DAY_PATTERN.test(day)) return null;
  return generate(`d${day}`, 2, DAILY_RECIPE);
}

/** The plan a careful captain flies from here: a three-star flight if one is found, else any flight home (null: none). */
export function shipSolve(stage: ShipStage, from?: ShipRun): ShipAction[] | null {
  const careful = shipSearch(stage, { careful: true, from });
  if (careful && careful.run.phase === 'won') return careful.plan;
  const found = shipSearch(stage, { careful: false, from });
  return found && found.run.phase === 'won' ? found.plan : null;
}
