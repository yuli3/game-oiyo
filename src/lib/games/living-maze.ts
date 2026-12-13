// Living Maze rules. v1 (the static prototype, one 5x5 maze) lives in living-maze-prototype.ts and is re-exported
// here so older imports and its tests keep working; public/prototypes/living-maze.html still runs its bundled copy.
export * from './living-maze-prototype';

// ─── v2: the stage game (2026-12-14, indie-bar rebuild) ─────────────────────────────────────────────────────────
// The idea is the prototype's: the maze is alive. You do not break walls, you bargain with them. A living wall
// beside you can be observed for free (its whisper tells you what it wants), offered 2 light, waited out, or
// shouted at. Waiting calms you (tension -1); a refused offering and a shout raise tension; at 6 tension, or when
// the turns run out, the expedition ends. What v2 adds:
//   - four temperaments: the Moth wall wants light, the Sleeper wants two quiet waits in a row, the Echo wall opens
//     only to a shout, and the Tide wall breathes open and shut on its own (two turns open, two shut);
//   - a shout still slams every other open wall shut (never the one you stand in), so the order you open them in
//     is the puzzle; glow-moss on the floor gives 2 light back;
//   - the maze remembers you: a wall you have observed stays known on a retry (the page keeps that memory);
//   - 12 hand-built stages in three chapters on a difficulty curve, and a daily maze from the local date.
// Everything here is pure (no DOM, seeded), so the bot test plays the same functions as the page.

export type LivingKind = 'moth' | 'sleeper' | 'echo' | 'tide';
export const LIVING_KINDS: readonly LivingKind[] = ['moth', 'sleeper', 'echo', 'tide'];
export const LIVING_STAGE_COUNT = 12;
export const LIVING_CHAPTER_SIZE = 4;
export const LIVING_STRESS_MAX = 6;
export const LIVING_OFFER = 2;
export const LIVING_MOSS = 2;
/** A Tide wall is open for the first half of every 4-turn breath. */
export const LIVING_TIDE_PERIOD = 4;
export const LIVING_W = 7;
export const LIVING_H = 7;

/** Art direction "moss-lit catacomb: wet slate and glow-moss". Kept equal to the --color-maze-* tokens. */
export const WET_SLATE = {
  night: '#0c1416',
  slate: '#1c2a2b',
  stone: '#3b4f4a',
  bone: '#e8eedb',
  moss: '#86cf8e',
  glow: '#f2d38a',
  rose: '#e2786b',
  lilac: '#b4a6e4',
  copper: '#e39a62',
  tide: '#6bb8d4',
} as const;

export interface LivingPoint { readonly x: number; readonly y: number }
export interface LivingGate extends LivingPoint { readonly kind: LivingKind; /** Tide walls only: turns into the breath at turn 0. */ readonly phase: number }

export interface LivingStage {
  /** "s1".."s12" or "d2026-12-14". */
  key: string;
  /** 0, 1 or 2; a daily plays as chapter 2. */
  chapter: number;
  /** Row strings: '#' rock, '.' floor (gates, moss, start and exit are listed apart). */
  rock: readonly string[];
  start: LivingPoint;
  exit: LivingPoint;
  gates: readonly LivingGate[];
  moss: readonly LivingPoint[];
  /** Light at the start. */
  light: number;
  /** Turns the expedition may take. */
  limit: number;
  /** Fewest turns any escape needs. */
  par: number;
}

export type LivingDir = 0 | 1 | 2 | 3;
export type LivingAction =
  | { t: 'm'; d: LivingDir }
  | { t: 'o'; g: number }
  | { t: 'l'; g: number }
  | { t: 'w' }
  | { t: 's' };

export type LivingEventKind = 'start' | 'move' | 'moss' | 'observe' | 'open' | 'refuse' | 'wait' | 'hush' | 'shout' | 'won' | 'stress' | 'time';
export interface LivingEvent {
  kind: LivingEventKind;
  /** Gates this turn opened. */
  opened: readonly number[];
  /** Gates a shout slammed shut. */
  slammed: readonly number[];
  /** The gate the action was aimed at (observe, offer), or -1. */
  gate: number;
}

export interface LivingRun {
  stageKey: string;
  x: number;
  y: number;
  light: number;
  stress: number;
  turns: number;
  /** Open state of Moth, Sleeper and Echo walls (a Tide wall's own breath decides it). */
  open: readonly boolean[];
  known: readonly boolean[];
  /** Quiet waits in a row. */
  hush: number;
  /** Glow-moss already picked. */
  taken: readonly boolean[];
  refusals: number;
  shouts: number;
  phase: 'playing' | 'won' | 'lost';
  event: LivingEvent;
  actions: readonly LivingAction[];
}

export const LIVING_DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// ─── Stages ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Legend: '#' rock · '.' floor · S start · E exit · * glow-moss · M Moth · Z Sleeper · C Echo (call) · T Tide wall
// open at turn 0 · t Tide wall shut at turn 0. Every map is 7×7; par is worked out by the solver below.

interface StageSpec { map: readonly string[]; light: number; slack: number }

const STAGE_SPECS: readonly StageSpec[] = [
  // Chapter 1, the Listening Halls: walls that want light, walls that want quiet.
  { light: 2, slack: 7, map: [
    '#######',
    '#######',
    'S..#...',
    '##.#.#.',
    '#..M.#E',
    '#######',
    '#######',
  ] },
  { light: 0, slack: 7, map: [
    '#######',
    '#S....#',
    '#####.#',
    '#E.Z..#',
    '#######',
    '#######',
    '#######',
  ] },
  { light: 2, slack: 7, map: [
    'S......',
    '#M###Z#',
    '.......',
    '###M###',
    '......E',
    '#######',
    '#######',
  ] },
  { light: 4, slack: 6, map: [
    'S.M...#',
    '.####.#',
    '.#..Z..',
    '.#.##M#',
    '...#..E',
    '##.#.##',
    '..M....',
  ] },
  // Chapter 2, the Echo Vaults: walls that open only to a shout, and a shout slams the others shut.
  { light: 0, slack: 7, map: [
    '#######',
    '#######',
    '#.....S',
    '#.#####',
    '#..C..E',
    '#######',
    '#######',
  ] },
  { light: 2, slack: 6, map: [
    'S.M.#.E',
    '###.#C#',
    '....#..',
    '.##.##.',
    '.#.....',
    '.#.####',
    '...*...',
  ] },
  { light: 0, slack: 6, map: [
    'S.#*..E',
    '.##.###',
    '...M...',
    '.#####.',
    '.#*..C.',
    '.#.###.',
    '...Z...',
  ] },
  { light: 0, slack: 6, map: [
    'S.....*',
    '#M###C#',
    '.......',
    '###C###',
    '.......',
    '#####Z#',
    'E......',
  ] },
  // Chapter 3, the Tide Galleries: walls that breathe on their own; everything you have learned at once.
  { light: 0, slack: 6, map: [
    'S......',
    '#####.#',
    '.....T.',
    '.#####.',
    '.......',
    '.######',
    '..t...E',
  ] },
  { light: 2, slack: 5, map: [
    'S.....*',
    '#M###T#',
    '.......',
    '#####M#',
    '.......',
    '#Z###C#',
    'E......',
  ] },
  { light: 0, slack: 5, map: [
    'S..C..*',
    '#####t#',
    '*......',
    '#Z#####',
    '.......',
    '####C#M',
    'E......',
  ] },
  { light: 0, slack: 5, map: [
    'S.t...*',
    '##.##M#',
    '*......',
    '##C#Z##',
    '.....T.',
    '#M###.#',
    'E..C..*',
  ] },
];

const KIND_OF: Record<string, LivingKind> = { M: 'moth', Z: 'sleeper', C: 'echo', T: 'tide', t: 'tide' };

function parseStage(key: string, chapter: number, spec: StageSpec): Omit<LivingStage, 'par' | 'limit'> {
  let start: LivingPoint = { x: 0, y: 0 };
  let exit: LivingPoint = { x: LIVING_W - 1, y: LIVING_H - 1 };
  const gates: LivingGate[] = [];
  const moss: LivingPoint[] = [];
  const rock = spec.map.map((row, y) =>
    Array.from(row)
      .map((ch, x) => {
        if (ch === 'S') start = { x, y };
        else if (ch === 'E') exit = { x, y };
        else if (ch === '*') moss.push({ x, y });
        else if (KIND_OF[ch]) gates.push({ x, y, kind: KIND_OF[ch]!, phase: ch === 't' ? 2 : 0 });
        return ch === '#' ? '#' : '.';
      })
      .join(''),
  );
  return { key, chapter, rock, start, exit, gates, moss, light: spec.light };
}

const stageCache = new Map<string, LivingStage>();

function finishStage(base: Omit<LivingStage, 'par' | 'limit'>, slack: number): LivingStage | null {
  const draft: LivingStage = { ...base, par: 0, limit: 99 };
  const plan = solveFrom(draft, startLivingRun(draft), 60);
  if (!plan) return null;
  const par = plan.length;
  return { ...base, par, limit: par + slack };
}

/** Stage n (1-based, 1..12). */
export function livingStage(n: number): LivingStage {
  const i = Math.max(1, Math.min(LIVING_STAGE_COUNT, Math.trunc(Number.isFinite(n) ? n : 1)));
  const key = `s${i}`;
  const cached = stageCache.get(key);
  if (cached) return cached;
  const spec = STAGE_SPECS[i - 1]!;
  const stage = finishStage(parseStage(key, Math.floor((i - 1) / LIVING_CHAPTER_SIZE), spec), spec.slack);
  // Every shipped stage is solvable (the bot test plays all of them); the fallback only keeps a typo from throwing.
  const safe = stage ?? { ...parseStage(key, 0, { light: 0, slack: 0, map: ['S.....E', ...Array(6).fill('#######')] }), par: 6, limit: 14 };
  stageCache.set(key, safe);
  return safe;
}

// ─── Daily ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The daily takes a chapter 2-3 stage, mirrors it, re-rolls the temperaments of its walls and moves the moss to
// other dead ends, from a seed made of the local date. The solver checks every candidate; the first that is
// solvable and asks enough of the player is the day's maze, the same for everyone.

export const LIVING_DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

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
export function livingHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mirror(spec: StageSpec, flipX: boolean, flipY: boolean): string[] {
  const rows = flipY ? [...spec.map].reverse() : [...spec.map];
  return rows.map((r) => (flipX ? Array.from(r).reverse().join('') : r));
}

/** The daily maze for a local date "YYYY-MM-DD", or null for anything else. */
export function livingDailyStage(day: string): LivingStage | null {
  if (typeof day !== 'string' || !LIVING_DAY_PATTERN.test(day)) return null;
  const key = `d${day}`;
  const cached = stageCache.get(key);
  if (cached) return cached;
  let fallback: LivingStage | null = null;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const rand = mulberry32(livingHash(`${key}#${attempt}`));
    const source = STAGE_SPECS[4 + Math.floor(rand() * 8)]!;
    const rows = mirror(source, rand() < 0.5, rand() < 0.5);
    const letters = rows.map((r) => Array.from(r));
    const gateCells: [number, number][] = [];
    const floors: [number, number][] = [];
    letters.forEach((row, y) => row.forEach((ch, x) => {
      if (KIND_OF[ch]) gateCells.push([x, y]);
      if (ch === '*') row[x] = '.';
      if (row[x] === '.') floors.push([x, y]);
    }));
    for (const [x, y] of gateCells) {
      const r = rand();
      letters[y]![x] = r < 0.3 ? 'M' : r < 0.55 ? 'Z' : r < 0.8 ? 'C' : rand() < 0.5 ? 'T' : 't';
    }
    // Moss goes to dead ends (floor with one open neighbour), up to two of them.
    const deadEnds = floors.filter(([x, y]) => LIVING_DIRS.filter(([dx, dy]) => (letters[y + dy]?.[x + dx] ?? '#') !== '#').length === 1);
    const mossCount = Math.min(deadEnds.length, 1 + Math.floor(rand() * 2));
    for (let k = 0; k < mossCount; k += 1) {
      const [x, y] = deadEnds.splice(Math.floor(rand() * deadEnds.length), 1)[0]!;
      letters[y]![x] = '*';
    }
    const spec: StageSpec = { map: letters.map((r) => r.join('')), light: rand() < 0.5 ? 2 : 0, slack: 5 };
    const stage = finishStage(parseStage(key, 2, spec), spec.slack);
    if (!stage) continue;
    if (!fallback) fallback = stage;
    const kinds = new Set(stage.gates.map((g) => g.kind));
    if (stage.par < 14 || kinds.size < 3) continue;
    stageCache.set(key, stage);
    return stage;
  }
  const stage = fallback ?? livingStage(LIVING_STAGE_COUNT);
  stageCache.set(key, stage);
  return stage;
}

// ─── Play ───────────────────────────────────────────────────────────────────────────────────────────────────────

const NO_EVENT: LivingEvent = { kind: 'start', opened: [], slammed: [], gate: -1 };

export function startLivingRun(stage: LivingStage): LivingRun {
  return {
    stageKey: stage.key,
    x: stage.start.x,
    y: stage.start.y,
    light: stage.light,
    stress: 0,
    turns: 0,
    open: stage.gates.map(() => false),
    known: stage.gates.map(() => false),
    hush: 0,
    taken: stage.moss.map(() => false),
    refusals: 0,
    shouts: 0,
    phase: 'playing',
    event: NO_EVENT,
    actions: [],
  };
}

/** True when a Tide wall's own breath has it open at `turns`. */
export function tideOpen(gate: LivingGate, turns: number): boolean {
  return (turns + gate.phase) % LIVING_TIDE_PERIOD < LIVING_TIDE_PERIOD / 2;
}

export function gateIndexAt(stage: LivingStage, x: number, y: number): number {
  return stage.gates.findIndex((g) => g.x === x && g.y === y);
}

/** Whether gate g lets you through right now. A wall never closes on the player standing in it. */
export function gateOpen(stage: LivingStage, run: Pick<LivingRun, 'x' | 'y' | 'open' | 'turns'>, g: number): boolean {
  const gate = stage.gates[g];
  if (!gate) return false;
  if (gate.x === run.x && gate.y === run.y) return true;
  return gate.kind === 'tide' ? tideOpen(gate, run.turns) : run.open[g] === true;
}

export type LivingTile = 'rock' | 'floor' | 'exit' | 'gate' | 'moss';

export function livingTile(stage: LivingStage, x: number, y: number): LivingTile {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= LIVING_W || y >= LIVING_H) return 'rock';
  if (stage.rock[y]![x] === '#') return 'rock';
  if (stage.exit.x === x && stage.exit.y === y) return 'exit';
  if (gateIndexAt(stage, x, y) >= 0) return 'gate';
  if (stage.moss.some((m) => m.x === x && m.y === y)) return 'moss';
  return 'floor';
}

/** Living walls beside the player (not diagonal), in direction order up, right, down, left. */
export function adjacentGates(stage: LivingStage, run: Pick<LivingRun, 'x' | 'y'>): number[] {
  const out: number[] = [];
  for (const [dx, dy] of LIVING_DIRS) {
    const g = gateIndexAt(stage, run.x + dx, run.y + dy);
    if (g >= 0) out.push(g);
  }
  return out;
}

/** Whether a step in direction d is open (rock, the edge and shut walls block it). */
export function canStep(stage: LivingStage, run: LivingRun, d: number): boolean {
  if (run.phase !== 'playing' || !Number.isInteger(d) || d < 0 || d > 3) return false;
  const [dx, dy] = LIVING_DIRS[d]!;
  const x = run.x + dx;
  const y = run.y + dy;
  const tile = livingTile(stage, x, y);
  if (tile === 'rock') return false;
  if (tile === 'gate') return gateOpen(stage, run, gateIndexAt(stage, x, y));
  return true;
}

function adjacentTo(run: Pick<LivingRun, 'x' | 'y'>, gate: LivingPoint): boolean {
  return Math.abs(run.x - gate.x) + Math.abs(run.y - gate.y) === 1;
}

export function canObserve(stage: LivingStage, run: LivingRun, g: number): boolean {
  const gate = stage.gates[g];
  return run.phase === 'playing' && !!gate && adjacentTo(run, gate) && !run.known[g];
}

export function canOffer(stage: LivingStage, run: LivingRun, g: number): boolean {
  const gate = stage.gates[g];
  return run.phase === 'playing' && !!gate && adjacentTo(run, gate) && !gateOpen(stage, run, g) && run.light >= LIVING_OFFER;
}

function settle(stage: LivingStage, prev: LivingRun, next: LivingRun, action: LivingAction): LivingRun {
  const turns = prev.turns + 1;
  let phase: LivingRun['phase'] = 'playing';
  let kind = next.event.kind;
  if (next.stress >= LIVING_STRESS_MAX) { phase = 'lost'; kind = 'stress'; }
  else if (next.x === stage.exit.x && next.y === stage.exit.y) { phase = 'won'; kind = 'won'; }
  else if (turns >= stage.limit) { phase = 'lost'; kind = 'time'; }
  return { ...next, turns, phase, event: { ...next.event, kind }, actions: [...prev.actions, action] };
}

/** Plays one action. An illegal action returns the same run object (the page uses that to refuse a tap). */
export function applyLivingAction(stage: LivingStage, run: LivingRun, action: LivingAction): LivingRun {
  if (run.stageKey !== stage.key || run.phase !== 'playing' || !isLivingAction(action)) return run;
  switch (action.t) {
    case 'o': {
      if (!canObserve(stage, run, action.g)) return run;
      const known = run.known.map((k, i) => k || i === action.g);
      // Free: no turn passes and the quiet is not broken.
      return { ...run, known, event: { kind: 'observe', opened: [], slammed: [], gate: action.g }, actions: [...run.actions, action] };
    }
    case 'm': {
      if (!canStep(stage, run, action.d)) return run;
      const [dx, dy] = LIVING_DIRS[action.d]!;
      const x = run.x + dx;
      const y = run.y + dy;
      const m = stage.moss.findIndex((p) => p.x === x && p.y === y);
      const picks = m >= 0 && !run.taken[m];
      return settle(stage, run, {
        ...run,
        x,
        y,
        hush: 0,
        light: picks ? run.light + LIVING_MOSS : run.light,
        taken: picks ? run.taken.map((v, i) => v || i === m) : run.taken,
        event: { kind: picks ? 'moss' : 'move', opened: [], slammed: [], gate: -1 },
      }, action);
    }
    case 'l': {
      if (!canOffer(stage, run, action.g)) return run;
      const gate = stage.gates[action.g]!;
      const known = run.known.map((k, i) => k || i === action.g);
      const light = run.light - LIVING_OFFER;
      if (gate.kind === 'moth') {
        return settle(stage, run, { ...run, light, known, hush: 0, open: run.open.map((o, i) => o || i === action.g), event: { kind: 'open', opened: [action.g], slammed: [], gate: action.g } }, action);
      }
      return settle(stage, run, { ...run, light, known, hush: 0, stress: run.stress + 2, refusals: run.refusals + 1, event: { kind: 'refuse', opened: [], slammed: [], gate: action.g } }, action);
    }
    case 'w': {
      const hush = run.hush + 1;
      const opened: number[] = [];
      const open = run.open.map((o, i) => {
        const gate = stage.gates[i]!;
        if (!o && hush >= 2 && gate.kind === 'sleeper' && adjacentTo(run, gate)) { opened.push(i); return true; }
        return o;
      });
      const waiting = !opened.length && stage.gates.some((g, i) => g.kind === 'sleeper' && !run.open[i] && adjacentTo(run, g));
      return settle(stage, run, { ...run, hush, open, stress: Math.max(0, run.stress - 1), event: { kind: opened.length ? 'open' : waiting ? 'hush' : 'wait', opened, slammed: [], gate: -1 } }, action);
    }
    case 's': {
      const opened: number[] = [];
      const slammed: number[] = [];
      const open = run.open.map((o, i) => {
        const gate = stage.gates[i]!;
        if (gate.kind === 'tide') return false;
        if (gate.kind === 'echo' && adjacentTo(run, gate)) { if (!o) opened.push(i); return true; }
        if (gate.x === run.x && gate.y === run.y) return o;
        if (o) slammed.push(i);
        return false;
      });
      return settle(stage, run, { ...run, open, hush: 0, stress: run.stress + 3, shouts: run.shouts + 1, event: { kind: 'shout', opened, slammed, gate: -1 } }, action);
    }
  }
  return run;
}

export function isLivingAction(a: unknown): a is LivingAction {
  if (!a || typeof a !== 'object') return false;
  const o = a as Record<string, unknown>;
  if (o.t === 'm') return Number.isInteger(o.d) && (o.d as number) >= 0 && (o.d as number) <= 3;
  if (o.t === 'o' || o.t === 'l') return Number.isInteger(o.g) && (o.g as number) >= 0 && (o.g as number) < 16;
  return o.t === 'w' || o.t === 's';
}

/** Rebuilds a run from saved actions; null if any action is not legal (a corrupt or foreign save). */
export function replayLivingActions(stage: LivingStage, actions: readonly unknown[]): LivingRun | null {
  let run = startLivingRun(stage);
  for (const a of actions) {
    if (!isLivingAction(a)) return null;
    const next = applyLivingAction(stage, run, a);
    if (next === run) return null;
    run = next;
  }
  return run;
}

// ─── Solver ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Breadth-first over (place, light, tension, breath, open walls, quiet, moss), so the first escape found takes the
// fewest turns. The bot test and the stage builder use it; observing is free, so plans skip it.

function solveFrom(stage: LivingStage, from: LivingRun, maxDepth: number): LivingAction[] | null {
  if (from.phase === 'won') return [];
  if (from.phase !== 'playing') return null;
  const keyOf = (r: LivingRun) => {
    let bits = 0;
    r.open.forEach((o, i) => { if (o) bits |= 1 << i; });
    let moss = 0;
    r.taken.forEach((o, i) => { if (o) moss |= 1 << i; });
    return `${r.x},${r.y},${r.light},${r.stress},${r.turns % LIVING_TIDE_PERIOD},${bits},${Math.min(2, r.hush)},${moss}`;
  };
  // Search without the turn limit; the limit only cuts the depth.
  const roomy: LivingStage = { ...stage, limit: Number.MAX_SAFE_INTEGER };
  const seen = new Set<string>([keyOf(from)]);
  let layer: { run: LivingRun; plan: LivingAction[] }[] = [{ run: from, plan: [] }];
  const budget = Math.min(maxDepth, stage.limit - from.turns);
  for (let depth = 0; depth < budget && layer.length; depth += 1) {
    const next: typeof layer = [];
    for (const { run, plan } of layer) {
      const options: LivingAction[] = [{ t: 'm', d: 0 }, { t: 'm', d: 1 }, { t: 'm', d: 2 }, { t: 'm', d: 3 }, { t: 'w' }, { t: 's' }];
      adjacentGates(roomy, run).forEach((g) => { if (roomy.gates[g]!.kind === 'moth') options.push({ t: 'l', g }); });
      for (const a of options) {
        const after = applyLivingAction(roomy, run, a);
        if (after === run || after.phase === 'lost') continue;
        const p = [...plan, a];
        if (after.phase === 'won') return p;
        const k = keyOf(after);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ run: after, plan: p });
      }
    }
    layer = next;
  }
  return null;
}

/** The fewest-turn escape from the current run, or null when it can no longer be won. */
export function livingSolve(stage: LivingStage, run: LivingRun = startLivingRun(stage)): LivingAction[] | null {
  return solveFrom(stage, run, 80);
}

/** 1-3 stars for an escape: a star off for taking more turns than par, and one for any refused offering. */
export function livingStars(stage: LivingStage, run: LivingRun): number {
  if (run.phase !== 'won') return 0;
  return 3 - (run.turns > stage.par ? 1 : 0) - (run.refusals > 0 ? 1 : 0);
}

export function livingScore(stage: LivingStage, run: LivingRun): number {
  if (run.phase !== 'won') return 0;
  return Math.max(10, 100 + 5 * (stage.limit - run.turns) + 5 * run.light - 15 * run.refusals);
}
