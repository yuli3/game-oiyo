// Echo Shift. The prototype's rules (v1, one fixed vault) live in echo-shift-prototype.ts and are re-exported here
// unchanged, so public/prototypes/echo-shift.html (built from echo-shift-client.ts) keeps building and playing.
export * from './echo-shift-prototype';

// ─── v2: the stage game (2026-12-14, indie-bar rebuild) ───────────────────────────────────────────────────────────
// Hook: you are blind in the dark; every sonar ping that shows you the floor also tells the hunters where you are.
//
// Kept from the prototype: a dark floor where you only feel the four tiles around you; a soft pulse lights the tiles
// within three steps and is heard by any hunter within three steps; a loud pulse lights the whole floor and is heard
// by every hunter; hunters are blind and walk toward the last sound they heard; take the relic, then reach the exit,
// inside a turn limit. Walking into a hunter, or a hunter walking into you, ends the run.
// Added: hunters that walk patrol routes while nothing is heard; glass tiles that crack under your feet (a noise
// heard within four steps, with no light); 15 generated floors in three chapters (one hunter → patrols → glass), a
// daily floor from the local date, and stars for an escape, for finishing within par turns and for never being heard.
// Everything here is pure (no DOM, seeded), so the bot test plays the same functions as the page.

/** One move: step up/down/left/right, wait, soft pulse, loud pulse. One character each, so a run saves as a string. */
export type EchoMove = 'u' | 'd' | 'l' | 'r' | 'w' | 's' | 'L';
export const ECHO_MOVES: readonly EchoMove[] = ['u', 'd', 'l', 'r', 'w', 's', 'L'];
export const ECHO_STAGE_COUNT = 15;
export const ECHO_CHAPTER_SIZE = 5;
/** Tiles: 0 floor, 1 wall, 2 glass. */
export const TILE_FLOOR = 0;
export const TILE_WALL = 1;
export const TILE_GLASS = 2;
export const SOFT_RADIUS = 3;
export const GLASS_RADIUS = 4;
const SOFT_ALERT = 4;
const LOUD_ALERT = 7;
const GLASS_ALERT = 5;
const SOFT_LIGHT = 2;
const LOUD_LIGHT = 3;

/** Art direction "sonar vault: wet basalt and phosphor teal". Kept equal to the --color-sonar-* tokens in global.css. */
export const SONAR_VAULT = {
  abyss: '#05090c',
  basalt: '#17232a',
  slate: '#2c3e47',
  wet: '#5b7f8a',
  phosphor: '#3fe8c4',
  mist: '#d2f5ec',
  amber: '#f5b84a',
  alarm: '#ff6f5e',
  glass: '#9cd8ff',
} as const;

export interface EchoHunterPlan {
  /** Patrol route as cell indices; consecutive cells (and last → first) are neighbours. */
  route: readonly number[];
  /** Where on the route the hunter starts (turn 0 = route[phase]). */
  phase: number;
}

export interface EchoFloor {
  /** "s1".."s15" or "d2026-12-14". */
  key: string;
  /** 0, 1 or 2; a daily plays as chapter 2. */
  chapter: number;
  w: number;
  h: number;
  /** Row-major tiles (TILE_*). */
  tiles: readonly number[];
  start: number;
  relic: number;
  exit: number;
  hunters: readonly EchoHunterPlan[];
  /** The run is lost when this many turns pass. */
  limit: number;
  /** Escape within this many turns for the par star. */
  par: number;
  /** Fewest turns the silent bot needs (it sees everything). */
  best: number;
}

export interface EchoHunter {
  pos: number;
  /** Turns of pursuit left; 0 = patrolling. */
  alert: number;
  /** Cell of the last noise heard, or -1. */
  target: number;
}

export type EchoNoise = 'soft' | 'loud' | 'glass' | null;

export interface EchoRun {
  floorKey: string;
  turn: number;
  player: number;
  carrying: boolean;
  phase: 'playing' | 'escaped' | 'caught' | 'expired';
  hunters: readonly EchoHunter[];
  /** Cells lit by the last pulse, and the last turn they stay lit. */
  lit: readonly number[];
  litUntil: number;
  /** Per cell, the last turn it was seen (-1 = never): the board draws fading afterimages from it. */
  seen: readonly number[];
  pulses: number;
  /** How many times a hunter heard you (0 for the unheard star). */
  heard: number;
  /** The nearest hunter as the last pulse heard it come back. */
  echo: { dx: number; dy: number; dist: number } | null;
  moves: string;
  /** What the last move did, for sound, haptics and the status line. */
  last: { move: EchoMove | null; bumped: boolean; noise: EchoNoise; alerted: number; tookRelic: boolean };
}

// ─── geometry ────────────────────────────────────────────────────────────────────────────────────────────────────

export const echoXY = (floor: Pick<EchoFloor, 'w'>, cell: number) => ({ x: cell % floor.w, y: Math.floor(cell / floor.w) });
const cellAt = (floor: Pick<EchoFloor, 'w' | 'h'>, x: number, y: number) => (x < 0 || y < 0 || x >= floor.w || y >= floor.h ? -1 : y * floor.w + x);
export function echoDistance(floor: Pick<EchoFloor, 'w'>, a: number, b: number): number {
  const p = echoXY(floor, a);
  const q = echoXY(floor, b);
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
}
const STEP: Record<string, [number, number]> = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
function neighbour(floor: Pick<EchoFloor, 'w' | 'h'>, cell: number, move: EchoMove): number {
  const d = STEP[move];
  if (!d) return cell;
  const { x, y } = echoXY(floor, cell);
  return cellAt(floor, x + d[0], y + d[1]);
}
export function echoWalkable(floor: Pick<EchoFloor, 'w' | 'h' | 'tiles'>, cell: number): boolean {
  return cell >= 0 && cell < floor.tiles.length && floor.tiles[cell] !== TILE_WALL;
}
function neighbours(floor: Pick<EchoFloor, 'w' | 'h' | 'tiles'>, cell: number): number[] {
  const out: number[] = [];
  for (const m of ['u', 'd', 'l', 'r'] as const) {
    const n = neighbour(floor, cell, m);
    if (echoWalkable(floor, n)) out.push(n);
  }
  return out;
}

/** The first step of a shortest walk from `from` to `to` (through floor and glass), or `from` if there is none. */
function pursue(floor: EchoFloor, from: number, to: number): number {
  if (from === to || to < 0) return from;
  const first = new Map<number, number>();
  const queue: number[] = [];
  for (const n of neighbours(floor, from)) {
    if (n === to) return n;
    if (!first.has(n)) { first.set(n, n); queue.push(n); }
  }
  first.set(from, from);
  for (let i = 0; i < queue.length; i += 1) {
    const c = queue[i]!;
    for (const n of neighbours(floor, c)) {
      if (first.has(n)) continue;
      first.set(n, first.get(c)!);
      if (n === to) return first.get(n)!;
      queue.push(n);
    }
  }
  return from;
}

/** Where a patrolling hunter is scheduled to be at a turn. */
export function echoPatrolCell(plan: EchoHunterPlan, turn: number): number {
  return plan.route[(plan.phase + turn) % plan.route.length]!;
}

// ─── the run ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** True when the cell is felt (the four tiles around you) or lit by a pulse that has not faded yet. */
export function echoSees(floor: EchoFloor, run: EchoRun, cell: number): boolean {
  if (cell === run.player || echoDistance(floor, cell, run.player) <= 1) return true;
  return run.turn <= run.litUntil && run.lit.includes(cell);
}

function markSeen(floor: EchoFloor, run: Omit<EchoRun, 'seen'> & { seen: number[] }) {
  for (let c = 0; c < floor.tiles.length; c += 1) if (echoSees(floor, run as EchoRun, c)) run.seen[c] = run.turn;
}

export function startEchoRun(floor: EchoFloor): EchoRun {
  const run = {
    floorKey: floor.key,
    turn: 0,
    player: floor.start,
    carrying: false,
    phase: 'playing' as const,
    hunters: floor.hunters.map((h) => ({ pos: echoPatrolCell(h, 0), alert: 0, target: -1 })),
    lit: [] as number[],
    litUntil: -1,
    seen: Array<number>(floor.tiles.length).fill(-1),
    pulses: 0,
    heard: 0,
    echo: null,
    moves: '',
    last: { move: null, bumped: false, noise: null, alerted: 0, tookRelic: false },
  };
  markSeen(floor, run);
  return run;
}

export function isEchoMove(m: unknown): m is EchoMove {
  return typeof m === 'string' && (ECHO_MOVES as readonly string[]).includes(m);
}

/** Plays one move. An illegal move (or any move after the run ended) returns the same run object. */
export function advanceEcho(floor: EchoFloor, run: EchoRun, move: EchoMove): EchoRun {
  if (run.phase !== 'playing' || run.floorKey !== floor.key || !isEchoMove(move)) return run;
  const turn = run.turn + 1;
  let player = run.player;
  let bumped = false;
  if (STEP[move]) {
    const n = neighbour(floor, player, move);
    if (echoWalkable(floor, n)) player = n;
    else bumped = true;
  }
  const noise: EchoNoise = move === 's' ? 'soft' : move === 'L' ? 'loud' : STEP[move] && !bumped && floor.tiles[player] === TILE_GLASS ? 'glass' : null;
  let alerted = 0;
  const hunters = run.hunters.map((h, i) => {
    let alert = Math.max(0, h.alert - 1);
    let target = h.target;
    const hears = noise === 'loud' || (noise === 'soft' && echoDistance(floor, h.pos, player) <= SOFT_RADIUS) || (noise === 'glass' && echoDistance(floor, h.pos, player) <= GLASS_RADIUS);
    if (hears) {
      alert = noise === 'loud' ? LOUD_ALERT : noise === 'glass' ? GLASS_ALERT : SOFT_ALERT;
      target = player;
      alerted += 1;
    }
    if (alert <= 0) target = -1;
    const goal = alert > 0 && target >= 0 ? target : echoPatrolCell(floor.hunters[i]!, turn);
    return { pos: pursue(floor, h.pos, goal), alert, target };
  });
  const tookRelic = !run.carrying && player === floor.relic;
  const carrying = run.carrying || tookRelic;
  const caught = run.hunters.some((h) => h.pos === player) || hunters.some((h) => h.pos === player);
  const phase: EchoRun['phase'] = caught ? 'caught' : carrying && player === floor.exit ? 'escaped' : turn >= floor.limit ? 'expired' : 'playing';
  let lit = run.lit;
  let litUntil = run.litUntil;
  let echo = run.echo;
  if (noise === 'soft' || noise === 'loud') {
    const nowLit: number[] = [];
    for (let c = 0; c < floor.tiles.length; c += 1) if (noise === 'loud' || echoDistance(floor, c, player) <= SOFT_RADIUS) nowLit.push(c);
    lit = nowLit;
    litUntil = turn + (noise === 'loud' ? LOUD_LIGHT : SOFT_LIGHT);
    let near: EchoHunter | null = null;
    for (const h of hunters) if (!near || echoDistance(floor, h.pos, player) < echoDistance(floor, near.pos, player)) near = h;
    if (near) {
      const a = echoXY(floor, near.pos);
      const b = echoXY(floor, player);
      echo = { dx: a.x - b.x, dy: a.y - b.y, dist: echoDistance(floor, near.pos, player) };
    }
  }
  const next = {
    ...run,
    turn,
    player,
    carrying,
    phase,
    hunters,
    lit,
    litUntil,
    seen: [...run.seen],
    pulses: run.pulses + (noise === 'soft' || noise === 'loud' ? 1 : 0),
    heard: run.heard + alerted,
    echo,
    moves: run.moves + move,
    last: { move, bumped, noise, alerted, tookRelic },
  };
  markSeen(floor, next);
  return next;
}

/** Rebuilds a run from saved moves; null when any move does not fit (a corrupt or foreign save). */
export function replayEcho(floor: EchoFloor, moves: unknown): EchoRun | null {
  if (typeof moves !== 'string' || moves.length > floor.limit) return null;
  let run = startEchoRun(floor);
  for (const m of moves) {
    if (!isEchoMove(m) || run.phase !== 'playing') return null;
    run = advanceEcho(floor, run, m);
  }
  return run;
}

/** 0 for a lost run; otherwise a star for the escape, one for par and one for never being heard. */
export function echoStars(floor: EchoFloor, run: EchoRun): number {
  if (run.phase !== 'escaped') return 0;
  return 1 + (run.turn <= floor.par ? 1 : 0) + (run.heard === 0 ? 1 : 0);
}

/** Which one-step move goes from the player toward a tapped cell (the longer axis first), or null for the same cell. */
export function echoMoveToward(floor: Pick<EchoFloor, 'w'>, from: number, to: number): EchoMove | null {
  const a = echoXY(floor, from);
  const b = echoXY(floor, to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'r' : 'l';
  return dy > 0 ? 'd' : 'u';
}

// ─── the silent bot ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The fewest-turn plan that escapes without a single pulse and without any hunter hearing a step on glass. The bot
 * sees the whole floor (it is a proof that the floor can be cleared, not a player). While nothing is heard every
 * hunter keeps to its patrol schedule, so the search runs over (cell, relic, turn) with the schedule; the page and the
 * bot test then replay the plan through advanceEcho.
 */
export function echoSolve(floor: EchoFloor, limit = floor.limit): EchoMove[] | null {
  const cells = floor.tiles.length;
  const at = (t: number) => floor.hunters.map((h) => echoPatrolCell(h, t));
  const key = (c: number, carry: number, t: number) => (t * 2 + carry) * cells + c;
  const prev = new Map<number, number>();
  const how = new Map<number, EchoMove>();
  let frontier = [key(floor.start, 0, 0)];
  prev.set(frontier[0]!, -1);
  for (let t = 0; t < limit; t += 1) {
    const now = at(t);
    const then = at(t + 1);
    const next: number[] = [];
    for (const k of frontier) {
      const c = k % cells;
      const carry = Math.floor(k / cells) % 2;
      for (const m of ['u', 'd', 'l', 'r', 'w'] as const) {
        const n = m === 'w' ? c : neighbour(floor, c, m);
        if (!echoWalkable(floor, n)) continue;
        if (now.includes(n) || then.includes(n)) continue;
        if (m !== 'w' && floor.tiles[n] === TILE_GLASS && now.some((h) => echoDistance(floor, h, n) <= GLASS_RADIUS)) continue;
        const nc = carry || n === floor.relic ? 1 : 0;
        const nk = key(n, nc, t + 1);
        if (prev.has(nk)) continue;
        prev.set(nk, k);
        how.set(nk, m);
        if (nc && n === floor.exit) {
          const plan: EchoMove[] = [];
          for (let p = nk; prev.get(p)! >= 0; p = prev.get(p)!) plan.push(how.get(p)!);
          return plan.reverse();
        }
        next.push(nk);
      }
    }
    if (!next.length) return null;
    frontier = next;
  }
  return null;
}

/** Shortest walk start → relic → exit as if there were no hunters (what a player who ignores them would walk). */
function walkIgnoringHunters(floor: EchoFloor): EchoMove[] | null {
  const leg = (from: number, to: number): EchoMove[] | null => {
    const prev = new Map<number, [number, EchoMove]>([[from, [-1, 'w']]]);
    const queue = [from];
    for (let i = 0; i < queue.length; i += 1) {
      const c = queue[i]!;
      if (c === to) {
        const path: EchoMove[] = [];
        for (let p = to; prev.get(p)![0] >= 0; p = prev.get(p)![0]) path.push(prev.get(p)![1]);
        return path.reverse();
      }
      for (const m of ['u', 'd', 'l', 'r'] as const) {
        const n = neighbour(floor, c, m);
        if (echoWalkable(floor, n) && !prev.has(n)) { prev.set(n, [c, m]); queue.push(n); }
      }
    }
    return null;
  };
  const a = leg(floor.start, floor.relic);
  const b = leg(floor.relic, floor.exit);
  return a && b ? [...a, ...b] : null;
}

// ─── floors ──────────────────────────────────────────────────────────────────────────────────────────────────────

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
export function echoHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface EchoRecipe {
  w: number;
  h: number;
  /** Share of inner tiles that become wall. */
  walls: number;
  /** Share of inner floor tiles that become glass. */
  glass: number;
  hunters: number;
  /** 'pace' walks a straight corridor back and forth; 'loop' walks around a block. */
  route: 'pace' | 'loop';
  /** When true, the walk that ignores the hunters must run into one (the hunters guard the way). */
  guard: boolean;
  /** Extra turns over the bot's best: par, then the limit. */
  parSlack: number;
  limitSlack: number;
}

/** The difficulty curve: one hunter, then patrols around blocks, then glass underfoot; larger floors, tighter par. */
export const ECHO_RECIPES: readonly EchoRecipe[] = [
  { w: 9, h: 9, walls: 0.16, glass: 0, hunters: 1, route: 'pace', guard: false, parSlack: 0.6, limitSlack: 1.6 },
  { w: 9, h: 9, walls: 0.2, glass: 0, hunters: 1, route: 'pace', guard: true, parSlack: 0.6, limitSlack: 1.5 },
  { w: 11, h: 9, walls: 0.2, glass: 0, hunters: 1, route: 'loop', guard: true, parSlack: 0.55, limitSlack: 1.5 },
  { w: 11, h: 9, walls: 0.22, glass: 0, hunters: 1, route: 'loop', guard: true, parSlack: 0.5, limitSlack: 1.4 },
  { w: 11, h: 11, walls: 0.22, glass: 0, hunters: 1, route: 'loop', guard: true, parSlack: 0.5, limitSlack: 1.4 },
  { w: 11, h: 9, walls: 0.2, glass: 0, hunters: 2, route: 'loop', guard: true, parSlack: 0.5, limitSlack: 1.4 },
  { w: 11, h: 11, walls: 0.2, glass: 0, hunters: 2, route: 'loop', guard: true, parSlack: 0.45, limitSlack: 1.35 },
  { w: 11, h: 11, walls: 0.22, glass: 0, hunters: 2, route: 'loop', guard: true, parSlack: 0.45, limitSlack: 1.3 },
  { w: 13, h: 11, walls: 0.22, glass: 0, hunters: 2, route: 'loop', guard: true, parSlack: 0.4, limitSlack: 1.3 },
  { w: 13, h: 11, walls: 0.24, glass: 0, hunters: 3, route: 'loop', guard: true, parSlack: 0.4, limitSlack: 1.3 },
  { w: 11, h: 11, walls: 0.2, glass: 0.14, hunters: 2, route: 'loop', guard: true, parSlack: 0.45, limitSlack: 1.3 },
  { w: 13, h: 11, walls: 0.2, glass: 0.16, hunters: 2, route: 'loop', guard: true, parSlack: 0.4, limitSlack: 1.3 },
  { w: 13, h: 11, walls: 0.22, glass: 0.18, hunters: 3, route: 'loop', guard: true, parSlack: 0.4, limitSlack: 1.25 },
  { w: 13, h: 13, walls: 0.22, glass: 0.18, hunters: 3, route: 'loop', guard: true, parSlack: 0.35, limitSlack: 1.25 },
  { w: 13, h: 13, walls: 0.24, glass: 0.2, hunters: 3, route: 'loop', guard: true, parSlack: 0.35, limitSlack: 1.2 },
];
const DAILY_RECIPE: EchoRecipe = { w: 13, h: 11, walls: 0.22, glass: 0.16, hunters: 3, route: 'loop', guard: true, parSlack: 0.4, limitSlack: 1.3 };

function connected(w: number, h: number, tiles: number[]): boolean {
  const open = tiles.map((t, i) => (t !== TILE_WALL ? i : -1)).filter((i) => i >= 0);
  if (!open.length) return false;
  const seen = new Set([open[0]!]);
  const queue = [open[0]!];
  const f = { w, h, tiles };
  for (let i = 0; i < queue.length; i += 1) for (const n of neighbours(f, queue[i]!)) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  return seen.size === open.length;
}

function carve(recipe: EchoRecipe, rand: () => number): number[] {
  const { w, h } = recipe;
  const tiles = Array.from({ length: w * h }, (_, i) => {
    const x = i % w;
    const y = Math.floor(i / w);
    return x === 0 || y === 0 || x === w - 1 || y === h - 1 ? TILE_WALL : TILE_FLOOR;
  });
  const goal = Math.round((w - 2) * (h - 2) * recipe.walls);
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < goal; tries += 1) {
    const horizontal = rand() < 0.5;
    const len = 2 + Math.floor(rand() * 3);
    const x0 = 2 + Math.floor(rand() * (w - 4));
    const y0 = 2 + Math.floor(rand() * (h - 4));
    const cells: number[] = [];
    for (let k = 0; k < len; k += 1) {
      const x = horizontal ? x0 + k : x0;
      const y = horizontal ? y0 : y0 + k;
      if (x >= w - 1 || y >= h - 1) break;
      const c = y * w + x;
      if (tiles[c] === TILE_FLOOR) cells.push(c);
    }
    if (!cells.length) continue;
    cells.forEach((c) => { tiles[c] = TILE_WALL; });
    if (connected(w, h, tiles)) placed += cells.length;
    else cells.forEach((c) => { tiles[c] = TILE_FLOOR; });
  }
  return tiles;
}

function nearestOpen(w: number, h: number, tiles: number[], x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let c = 0; c < tiles.length; c += 1) {
    if (tiles[c] === TILE_WALL) continue;
    const d = Math.abs((c % w) - x) + Math.abs(Math.floor(c / w) - y);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

/** Patrol routes that fit the floor: straight corridors walked back and forth, or the ring around a block. */
function routes(w: number, h: number, tiles: number[], kind: 'pace' | 'loop'): number[][] {
  const out: number[][] = [];
  const open = (x: number, y: number) => x > 0 && y > 0 && x < w - 1 && y < h - 1 && tiles[y * w + x] !== TILE_WALL;
  if (kind === 'pace') {
    for (let y = 1; y < h - 1; y += 1)
      for (let x = 1; x < w - 1; x += 1)
        for (const [dx, dy] of [[1, 0], [0, 1]] as const)
          for (const len of [3, 4, 5]) {
            const line: number[] = [];
            for (let k = 0; k < len && open(x + dx * k, y + dy * k); k += 1) line.push((y + dy * k) * w + x + dx * k);
            if (line.length === len) out.push([...line, ...line.slice(1, -1).reverse()]);
          }
  } else {
    for (let y = 1; y < h - 2; y += 1)
      for (let x = 1; x < w - 2; x += 1)
        for (let bw = 2; bw <= 4; bw += 1)
          for (let bh = 2; bh <= 4; bh += 1) {
            if (x + bw > w - 1 || y + bh > h - 1) continue;
            const ring: number[] = [];
            for (let k = 0; k < bw; k += 1) ring.push(y * w + x + k);
            for (let k = 1; k < bh; k += 1) ring.push((y + k) * w + x + bw - 1);
            for (let k = bw - 2; k >= 0; k -= 1) ring.push((y + bh - 1) * w + x + k);
            for (let k = bh - 2; k >= 1; k -= 1) ring.push((y + k) * w + x);
            if (ring.every((c) => tiles[c] !== TILE_WALL) && ring.length >= 4 && ring.length <= 12) out.push(ring);
          }
  }
  return out;
}

const floorCache = new Map<string, EchoFloor>();

function generate(key: string, chapter: number, recipe: EchoRecipe): EchoFloor {
  const cached = floorCache.get(key);
  if (cached) return cached;
  let fallback: EchoFloor | null = null;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const rand = mulberry32(echoHash(`${key}#${attempt}`));
    const { w, h } = recipe;
    const tiles = carve(recipe, rand);
    // Start, relic and exit in three corners: you cross the floor for the relic and come back another way.
    const corners = [[1, h - 2], [w - 2, h - 2], [w - 2, 1], [1, 1]] as const;
    const turnBy = Math.floor(rand() * 4);
    const flip = rand() < 0.5 ? 1 : 3;
    const corner = (k: number) => corners[(turnBy + k) % 4]!;
    const start = nearestOpen(w, h, tiles, corner(0)[0], corner(0)[1]);
    const relic = nearestOpen(w, h, tiles, corner(2)[0], corner(2)[1]);
    const exit = nearestOpen(w, h, tiles, corner(flip)[0], corner(flip)[1]);
    if (start === relic || start === exit || relic === exit) continue;
    const base = { w, h, tiles };
    // Glass, never on the three marked tiles.
    if (recipe.glass > 0) {
      const inner = tiles.map((t, c) => (t === TILE_FLOOR && c !== start && c !== relic && c !== exit ? c : -1)).filter((c) => c >= 0);
      const goal = Math.round(inner.length * recipe.glass);
      for (let k = 0; k < goal * 3 && tiles.filter((t) => t === TILE_GLASS).length < goal; k += 1) {
        // Glass comes in short strips, like a cracked skylight set into the floor.
        let c = inner[Math.floor(rand() * inner.length)]!;
        const dir = (['u', 'd', 'l', 'r'] as const)[Math.floor(rand() * 4)]!;
        for (let s = 0; s < 3; s += 1) {
          if (tiles[c] === TILE_FLOOR && c !== start && c !== relic && c !== exit) tiles[c] = TILE_GLASS;
          const n = neighbour(base, c, dir);
          if (!echoWalkable(base, n)) break;
          c = n;
        }
      }
    }
    // Hunters: routes kept away from the start, preferring routes that cross the hunter-free walk.
    const draft: EchoFloor = { key, chapter, w, h, tiles, start, relic, exit, hunters: [], limit: 999, par: 999, best: 0 };
    const naive = walkIgnoringHunters(draft);
    if (!naive) continue;
    const onWalk = new Set<number>();
    let pos = start;
    for (const m of naive) { pos = neighbour(draft, pos, m); onWalk.add(pos); }
    const options = routes(w, h, tiles, recipe.route).filter((r) => r.every((c) => echoDistance(draft, c, start) > 3 && c !== exit));
    if (options.length < recipe.hunters) continue;
    const hunters: EchoHunterPlan[] = [];
    const used = new Set<number>();
    for (let k = 0; k < recipe.hunters; k += 1) {
      const pool = options.filter((r) => !r.some((c) => used.has(c)));
      if (!pool.length) break;
      const crossing = pool.filter((r) => r.some((c) => onWalk.has(c)));
      const from = crossing.length && rand() < 0.85 ? crossing : pool;
      const route = from[Math.floor(rand() * from.length)]!;
      route.forEach((c) => used.add(c));
      hunters.push({ route, phase: Math.floor(rand() * route.length) });
    }
    if (hunters.length < recipe.hunters) continue;
    const floor: EchoFloor = { ...draft, hunters };
    const plan = echoSolve(floor, 200);
    if (!plan) continue;
    const best = plan.length;
    const done: EchoFloor = { ...floor, best, par: best + Math.ceil(best * recipe.parSlack) + 2, limit: best + Math.ceil(best * recipe.limitSlack) + 8 };
    fallback ??= done;
    if (recipe.guard) {
      // The walk that ignores the hunters must be caught or heard: the hunters guard the way.
      let run = startEchoRun(done);
      for (const m of naive) run = advanceEcho(done, run, m);
      if (run.phase === 'escaped' && run.heard === 0) continue;
    }
    if (best < naive.length + (recipe.guard ? 1 : 0)) continue;
    floorCache.set(key, done);
    return done;
  }
  // Never reached for the shipped floors (the tests build all of them); kept so a daily never throws.
  const last = fallback ?? generate(`${key}~`, chapter, ECHO_RECIPES[0]!);
  const floor = { ...last, key, chapter };
  floorCache.set(key, floor);
  return floor;
}

/** Floor n (1-based, 1..15). */
export function echoStage(n: number): EchoFloor {
  const i = Math.max(1, Math.min(ECHO_STAGE_COUNT, Math.trunc(Number.isFinite(n) ? n : 1)));
  return generate(`s${i}`, Math.floor((i - 1) / ECHO_CHAPTER_SIZE), ECHO_RECIPES[i - 1]!);
}

export const ECHO_DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The daily floor for a local date "YYYY-MM-DD", or null for anything else. */
export function echoDailyStage(day: string): EchoFloor | null {
  if (typeof day !== 'string' || !ECHO_DAY_PATTERN.test(day)) return null;
  return generate(`d${day}`, 2, DAILY_RECIPE);
}
