// 고철 기사단 (Scrap Knights): turn-based squad tactics where every mech is five swappable parts.
//
// Rules in one place, no DOM. A run is 12 battles on freshly generated harbour-yard maps. Each mech is a head, a
// core, two arms (each arm carries its own weapon) and legs; every part has its own hit points. Shoot an arm off and
// that weapon is gone; break the legs and the mech crawls one cell a turn; break the head and every weapon loses a
// cell of reach and the rivet gun can no longer pick a part. Hits on a part that is already gone land on the core,
// and a mech is down when its core breaks. After a won battle each wrecked enemy drops one of its parts that is still
// whole (two, a warden three), so killing cleanly (through the core) keeps the loot, while stripping limbs is safer but leaves less. A mech
// of ours that goes down loses its broken limbs to the scrap heap; junk fills the slot until a better part is fitted.
//
// Randomness comes from one seeded generator kept in the state as a number, so a seed replays exactly.

export const STAGE_COUNT = 12;
export const BOARD_W = 7;
export const BOARD_H = 9;
export const SQUAD_SIZE = 4;
export const HANGAR_LIMIT = 14;

export type Slot = 'head' | 'core' | 'arm' | 'legs';
export type PartKey = 'head' | 'core' | 'armL' | 'armR' | 'legs';
export const PART_KEYS: readonly PartKey[] = ['head', 'core', 'armL', 'armR', 'legs'];
export type WeaponKind = 'rivet' | 'scatter' | 'hammer' | 'mortar';
export type Trait = 'hover' | 'regen';

export interface Weapon {
  kind: WeaponKind;
  /** Damage of one hit. Scatter fires `hits` of these, each on a random part. */
  dmg: number;
  hits?: number;
  min: number;
  max: number;
}

export interface PartDef {
  id: string;
  slot: Slot;
  /** 0 = scrap-heap junk that fills an empty slot, 1..4 = salvage tiers. */
  tier: number;
  hp: number;
  weight: number;
  weapon?: Weapon;
  /** legs */
  move?: number;
  capacity?: number;
  /** head: extra reach for rivet and mortar, extra rivet damage */
  scope?: number;
  aim?: number;
  /** core: every hit on the core loses this much (never below 1) */
  armor?: number;
  trait?: Trait;
}

const P = (d: PartDef) => d;

/** 52 parts. Ids are model codes, the same in every language; the UI adds the localised slot or weapon name. */
export const PARTS: readonly PartDef[] = [
  // heads
  P({ id: 'H-01', slot: 'head', tier: 0, hp: 2, weight: 1 }),
  P({ id: 'H-10', slot: 'head', tier: 1, hp: 3, weight: 1 }),
  P({ id: 'H-12', slot: 'head', tier: 1, hp: 2, weight: 1, scope: 1 }),
  P({ id: 'H-20', slot: 'head', tier: 2, hp: 4, weight: 2 }),
  P({ id: 'H-23', slot: 'head', tier: 2, hp: 3, weight: 2, aim: 1 }),
  P({ id: 'H-27', slot: 'head', tier: 2, hp: 4, weight: 2, scope: 1 }),
  P({ id: 'H-31', slot: 'head', tier: 3, hp: 5, weight: 2, scope: 1 }),
  P({ id: 'H-34', slot: 'head', tier: 3, hp: 4, weight: 3, aim: 1, scope: 1 }),
  P({ id: 'H-40', slot: 'head', tier: 4, hp: 7, weight: 3 }),
  P({ id: 'H-45', slot: 'head', tier: 4, hp: 5, weight: 3, aim: 2 }),
  P({ id: 'H-48', slot: 'head', tier: 4, hp: 5, weight: 3, scope: 2 }),
  // cores
  P({ id: 'C-01', slot: 'core', tier: 0, hp: 7, weight: 3 }),
  P({ id: 'C-10', slot: 'core', tier: 1, hp: 10, weight: 3 }),
  P({ id: 'C-14', slot: 'core', tier: 1, hp: 9, weight: 2 }),
  P({ id: 'C-20', slot: 'core', tier: 2, hp: 13, weight: 4 }),
  P({ id: 'C-22', slot: 'core', tier: 2, hp: 12, weight: 3, armor: 1 }),
  P({ id: 'C-26', slot: 'core', tier: 2, hp: 11, weight: 3, trait: 'regen' }),
  P({ id: 'C-30', slot: 'core', tier: 3, hp: 16, weight: 5 }),
  P({ id: 'C-33', slot: 'core', tier: 3, hp: 15, weight: 4, armor: 1 }),
  P({ id: 'C-37', slot: 'core', tier: 3, hp: 14, weight: 4, trait: 'regen' }),
  P({ id: 'C-40', slot: 'core', tier: 4, hp: 20, weight: 6, armor: 1 }),
  P({ id: 'C-44', slot: 'core', tier: 4, hp: 18, weight: 5, armor: 2 }),
  // arms: rivet gun (aimed), scatter gun (spread), hammer (shove), mortar (lobbed, splashes)
  P({ id: 'R-01', slot: 'arm', tier: 0, hp: 2, weight: 1, weapon: { kind: 'rivet', dmg: 2, min: 2, max: 3 } }),
  P({ id: 'R-10', slot: 'arm', tier: 1, hp: 3, weight: 2, weapon: { kind: 'rivet', dmg: 3, min: 2, max: 4 } }),
  P({ id: 'R-15', slot: 'arm', tier: 1, hp: 2, weight: 2, weapon: { kind: 'rivet', dmg: 3, min: 3, max: 5 } }),
  P({ id: 'R-20', slot: 'arm', tier: 2, hp: 4, weight: 2, weapon: { kind: 'rivet', dmg: 4, min: 2, max: 4 } }),
  P({ id: 'R-25', slot: 'arm', tier: 2, hp: 3, weight: 2, weapon: { kind: 'rivet', dmg: 3, min: 2, max: 5 } }),
  P({ id: 'R-30', slot: 'arm', tier: 3, hp: 5, weight: 3, weapon: { kind: 'rivet', dmg: 5, min: 2, max: 5 } }),
  P({ id: 'R-36', slot: 'arm', tier: 3, hp: 4, weight: 3, weapon: { kind: 'rivet', dmg: 4, min: 3, max: 6 } }),
  P({ id: 'R-40', slot: 'arm', tier: 4, hp: 6, weight: 3, weapon: { kind: 'rivet', dmg: 6, min: 2, max: 5 } }),
  P({ id: 'S-10', slot: 'arm', tier: 1, hp: 4, weight: 2, weapon: { kind: 'scatter', dmg: 1, hits: 3, min: 1, max: 2 } }),
  P({ id: 'S-20', slot: 'arm', tier: 2, hp: 5, weight: 3, weapon: { kind: 'scatter', dmg: 1, hits: 5, min: 1, max: 2 } }),
  P({ id: 'S-30', slot: 'arm', tier: 3, hp: 6, weight: 3, weapon: { kind: 'scatter', dmg: 2, hits: 3, min: 1, max: 2 } }),
  P({ id: 'S-40', slot: 'arm', tier: 4, hp: 7, weight: 4, weapon: { kind: 'scatter', dmg: 2, hits: 4, min: 1, max: 3 } }),
  P({ id: 'M-10', slot: 'arm', tier: 1, hp: 5, weight: 3, weapon: { kind: 'hammer', dmg: 4, min: 1, max: 1 } }),
  P({ id: 'M-20', slot: 'arm', tier: 2, hp: 6, weight: 3, weapon: { kind: 'hammer', dmg: 5, min: 1, max: 1 } }),
  P({ id: 'M-30', slot: 'arm', tier: 3, hp: 7, weight: 4, weapon: { kind: 'hammer', dmg: 7, min: 1, max: 1 } }),
  P({ id: 'M-40', slot: 'arm', tier: 4, hp: 9, weight: 5, weapon: { kind: 'hammer', dmg: 9, min: 1, max: 1 } }),
  P({ id: 'A-10', slot: 'arm', tier: 1, hp: 3, weight: 3, weapon: { kind: 'mortar', dmg: 3, min: 3, max: 5 } }),
  P({ id: 'A-20', slot: 'arm', tier: 2, hp: 4, weight: 3, weapon: { kind: 'mortar', dmg: 4, min: 3, max: 5 } }),
  P({ id: 'A-30', slot: 'arm', tier: 3, hp: 4, weight: 4, weapon: { kind: 'mortar', dmg: 5, min: 3, max: 6 } }),
  P({ id: 'A-40', slot: 'arm', tier: 4, hp: 5, weight: 4, weapon: { kind: 'mortar', dmg: 6, min: 3, max: 6 } }),
  // legs
  P({ id: 'L-01', slot: 'legs', tier: 0, hp: 3, weight: 0, move: 3, capacity: 7 }),
  P({ id: 'L-10', slot: 'legs', tier: 1, hp: 4, weight: 0, move: 3, capacity: 9 }),
  P({ id: 'L-13', slot: 'legs', tier: 1, hp: 3, weight: 0, move: 4, capacity: 8 }),
  P({ id: 'L-20', slot: 'legs', tier: 2, hp: 5, weight: 0, move: 3, capacity: 11 }),
  P({ id: 'L-24', slot: 'legs', tier: 2, hp: 4, weight: 0, move: 4, capacity: 9, trait: 'hover' }),
  P({ id: 'L-30', slot: 'legs', tier: 3, hp: 6, weight: 0, move: 4, capacity: 12 }),
  P({ id: 'L-33', slot: 'legs', tier: 3, hp: 5, weight: 0, move: 5, capacity: 10 }),
  P({ id: 'L-36', slot: 'legs', tier: 3, hp: 7, weight: 0, move: 3, capacity: 15 }),
  P({ id: 'L-40', slot: 'legs', tier: 4, hp: 7, weight: 0, move: 4, capacity: 14 }),
  P({ id: 'L-44', slot: 'legs', tier: 4, hp: 6, weight: 0, move: 5, capacity: 12, trait: 'hover' }),
];

const PART_INDEX = new Map(PARTS.map((p) => [p.id, p]));
export function part(id: string): PartDef {
  const p = PART_INDEX.get(id);
  if (!p) throw new Error(`unknown part ${id}`);
  return p;
}
export const JUNK: Record<Slot, string> = { head: 'H-01', core: 'C-01', arm: 'R-01', legs: 'L-01' };
export function slotOf(key: PartKey): Slot {
  return key === 'armL' || key === 'armR' ? 'arm' : key;
}

// ─── random ────────────────────────────────────────────────────────────────

/** One mulberry32 step on a stored state: returns [value in [0,1), next state]. */
export function step(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}
class Rng {
  constructor(public state: number) {}
  next(): number {
    const [v, s] = step(this.state);
    this.state = s;
    return v;
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(xs: readonly T[]): T {
    return xs[this.int(xs.length)];
  }
}
function hashSeed(...xs: number[]): number {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    h ^= x >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
  }
  return h | 0;
}

// ─── mechs ─────────────────────────────────────────────────────────────────

export type Loadout = Record<PartKey, string>;
export interface PartState { id: string; hp: number }
export interface Mech {
  id: string;
  side: 'player' | 'enemy';
  /** index into the squad for player mechs, a call sign for enemies */
  name: string;
  boss?: boolean;
  x: number;
  y: number;
  parts: Record<PartKey, PartState>;
  moved: boolean;
  acted: boolean;
  /** enemies sit idle until they spot one of ours (5 cells), get hit, or a nearby friend raises the alarm; the turn
   * the alarm goes up they only turn to face us (a "!" shows), so a careful approach earns one free volley; a mech
   * that gets hit wakes at once and fires back the same turn */
  alert?: number;
}

export function buildMech(id: string, side: Mech['side'], name: string, loadout: Loadout, x: number, y: number, hpScale = 1): Mech {
  const parts = {} as Record<PartKey, PartState>;
  for (const k of PART_KEYS) parts[k] = { id: loadout[k], hp: Math.round(part(loadout[k]).hp * hpScale) };
  return { id, side, name, x, y, parts, moved: false, acted: false };
}
export function maxHp(m: Mech, key: PartKey): number {
  return Math.round(part(m.parts[key].id).hp * (m.side === 'player' ? 1 : m.boss ? BOSS_HP : ENEMY_HP));
}
export function alive(m: Mech): boolean {
  return m.parts.core.hp > 0;
}
export function loadoutWeight(l: Loadout): number {
  return part(l.head).weight + part(l.core).weight + part(l.armL).weight + part(l.armR).weight;
}
export function loadoutCapacity(l: Loadout): number {
  return part(l.legs).capacity ?? 7;
}
/** Move points: the legs' move, less one per 3 points of overload; broken legs crawl 1. */
export function movePoints(m: Mech): number {
  if (m.parts.legs.hp <= 0) return 1;
  const l = loadoutOf(m);
  const over = loadoutWeight(l) - loadoutCapacity(l);
  const base = part(l.legs).move ?? 3;
  return Math.max(1, base - (over > 0 ? Math.ceil(over / 3) : 0));
}
export function loadoutOf(m: Mech): Loadout {
  return { head: m.parts.head.id, core: m.parts.core.id, armL: m.parts.armL.id, armR: m.parts.armR.id, legs: m.parts.legs.id };
}
export function hovers(m: Mech): boolean {
  return m.parts.legs.hp > 0 && part(m.parts.legs.id).trait === 'hover';
}
/** The weapon on an arm with what the head adds or takes away, or null when the arm is broken. */
export function weaponOf(m: Mech, arm: 'armL' | 'armR'): Weapon | null {
  if (m.parts[arm].hp <= 0) return null;
  const w = part(m.parts[arm].id).weapon;
  if (!w) return null;
  const head = m.parts.head.hp > 0 ? part(m.parts.head.id) : null;
  const reach = w.kind === 'rivet' || w.kind === 'mortar' ? (head?.scope ?? 0) : 0;
  const lost = head ? 0 : 1;
  const max = Math.max(w.min, w.max + reach - lost);
  const dmg = w.dmg + (w.kind === 'rivet' ? (head?.aim ?? 0) : 0);
  return { ...w, dmg, max };
}
export function canAim(m: Mech): boolean {
  return m.parts.head.hp > 0;
}

// ─── board ─────────────────────────────────────────────────────────────────

export type Tile = 'floor' | 'wall' | 'rubble';
export interface Battle {
  seed: number;
  stage: number;
  rng: number;
  tiles: Tile[];
  mechs: Mech[];
  turn: number;
  /** ids of enemies that went down, with the parts they dropped (decided when they fall) */
  salvage: string[];
}
const BOSS_HP = 1.2;
/** Enemy parts are a little thinner than ours: they come in numbers. */
export const ENEMY_HP = 0.75;

export function idx(x: number, y: number): number {
  return y * BOARD_W + x;
}
export function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
}
export function mechAt(b: Battle, x: number, y: number): Mech | undefined {
  return b.mechs.find((m) => alive(m) && m.x === x && m.y === y);
}
export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/** True when no wall stands on the cells strictly between the two (Bresenham). */
export function lineOfSight(b: Battle, ax: number, ay: number, bx: number, by: number): boolean {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay) && b.tiles[idx(x, y)] === 'wall') return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/** Cells a mech can reach this turn with their cost (Dijkstra; rubble costs 2 unless hovering). */
export function reachable(b: Battle, m: Mech, points = movePoints(m)): Map<number, number> {
  const best = new Map<number, number>([[idx(m.x, m.y), 0]]);
  const queue: [number, number, number][] = [[m.x, m.y, 0]];
  const hover = hovers(m);
  while (queue.length) {
    queue.sort((a, c) => a[2] - c[2]);
    const [x, y, cost] = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) continue;
      const t = b.tiles[idx(nx, ny)];
      if (t === 'wall') continue;
      const other = mechAt(b, nx, ny);
      if (other && other.side !== m.side) continue;
      const c = cost + (t === 'rubble' && !hover ? 2 : 1);
      if (c > points) continue;
      const k = idx(nx, ny);
      if ((best.get(k) ?? Infinity) <= c) continue;
      best.set(k, c);
      queue.push([nx, ny, c]);
    }
  }
  // friends can be passed through but not stood on
  for (const k of [...best.keys()]) {
    const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
    const o = mechAt(b, x, y);
    if (o && o.id !== m.id) best.delete(k);
  }
  return best;
}

export function inRange(b: Battle, w: Weapon, fx: number, fy: number, tx: number, ty: number): boolean {
  const d = dist(fx, fy, tx, ty);
  if (d < w.min || d > w.max) return false;
  return w.kind === 'mortar' || lineOfSight(b, fx, fy, tx, ty);
}

export function targetsFrom(b: Battle, m: Mech, arm: 'armL' | 'armR', fx = m.x, fy = m.y): Mech[] {
  const w = weaponOf(m, arm);
  if (!w) return [];
  return b.mechs.filter((t) => alive(t) && t.side !== m.side && inRange(b, w, fx, fy, t.x, t.y));
}

// ─── stage generation ──────────────────────────────────────────────────────

/** Enemy count per stage (index 0 = stage 1). Stages 6 and 12 bring a warden boss on top. */
export const ENEMY_COUNT = [2, 2, 3, 3, 3, 2, 3, 3, 4, 4, 4, 3] as const;
export function enemyTier(stage: number): number {
  return 1 + ((stage - 1) * 2.3) / (STAGE_COUNT - 1);
}
export function isBossStage(stage: number): boolean {
  return stage === 6 || stage === STAGE_COUNT;
}

function partsOf(slot: Slot, tier: number): PartDef[] {
  return PARTS.filter((p) => p.slot === slot && p.tier === tier);
}
function randomLoadout(rng: Rng, tier: number): Loadout {
  const t = () => Math.max(1, Math.min(4, Math.round(tier + (rng.next() - 0.5) * 1.2)));
  const l: Loadout = {
    head: rng.pick(partsOf('head', t())).id,
    core: rng.pick(partsOf('core', t())).id,
    armL: rng.pick(partsOf('arm', t())).id,
    armR: rng.pick(partsOf('arm', t())).id,
    legs: rng.pick(partsOf('legs', t())).id,
  };
  return l;
}

const PLAYER_SPAWNS: readonly [number, number][] = [[1, 8], [5, 8], [2, 7], [4, 7], [3, 8]];

function connected(tiles: Tile[], from: [number, number], to: [number, number]): boolean {
  const seen = new Set<number>([idx(...from)]);
  const q = [from];
  while (q.length) {
    const [x, y] = q.pop()!;
    if (x === to[0] && y === to[1]) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny) || tiles[idx(nx, ny)] === 'wall' || seen.has(idx(nx, ny))) continue;
      seen.add(idx(nx, ny));
      q.push([nx, ny]);
    }
  }
  return false;
}

/** A fresh yard for one stage of one run: walls, rubble, enemy squad. Same seed and stage, same yard. */
export function createBattle(seed: number, stage: number, squad: readonly Loadout[], squadHp?: readonly (Record<PartKey, number> | null)[]): Battle {
  const rng = new Rng(hashSeed(seed, stage, 0x5c4a));
  let tiles: Tile[] = [];
  const enemySpots: [number, number][] = [];
  for (let attempt = 0; attempt < 50; attempt += 1) {
    tiles = Array.from({ length: BOARD_W * BOARD_H }, () => 'floor' as Tile);
    const walls = 4 + rng.int(3) + Math.floor(stage / 3);
    const rubble = 3 + rng.int(4) + Math.floor(stage / 4);
    const free = () => {
      for (;;) {
        const x = rng.int(BOARD_W), y = 1 + rng.int(BOARD_H - 3);
        if (tiles[idx(x, y)] === 'floor') return [x, y] as const;
      }
    };
    for (let i = 0; i < walls; i += 1) {
      const [x, y] = free();
      tiles[idx(x, y)] = 'wall';
      // half the walls grow a second block so cover reads as short walls, not dots
      if (rng.next() < 0.5) {
        const [dx, dy] = rng.pick([[1, 0], [0, 1]] as const);
        if (inside(x + dx, y + dy) && y + dy < BOARD_H - 2) tiles[idx(x + dx, y + dy)] = 'wall';
      }
    }
    for (let i = 0; i < rubble; i += 1) {
      const [x, y] = free();
      tiles[idx(x, y)] = 'rubble';
    }
    const ok = PLAYER_SPAWNS.slice(0, SQUAD_SIZE).every((s) => tiles[idx(...s)] !== 'wall') && [[3, 0], [1, 0], [5, 0]].every(([x, y]) => connected(tiles, [x, y], [3, 8]));
    if (ok) break;
  }
  const count = ENEMY_COUNT[stage - 1] + (isBossStage(stage) ? 1 : 0);
  const rows = [0, 1, 2];
  while (enemySpots.length < count) {
    const x = rng.int(BOARD_W), y = rng.pick(rows);
    if (tiles[idx(x, y)] === 'wall' || enemySpots.some(([a, c]) => a === x && c === y)) continue;
    tiles[idx(x, y)] = 'floor';
    if (!connected(tiles, [x, y], [3, 8])) continue;
    enemySpots.push([x, y]);
  }
  const mechs: Mech[] = [];
  squad.forEach((l, i) => {
    const [x, y] = PLAYER_SPAWNS[i];
    tiles[idx(x, y)] = 'floor';
    const m = buildMech(`p${i}`, 'player', String(i), l, x, y);
    const hp = squadHp?.[i];
    if (hp) for (const k of PART_KEYS) m.parts[k].hp = Math.min(m.parts[k].hp, hp[k]);
    mechs.push(m);
  });
  const tier = enemyTier(stage);
  enemySpots.forEach(([x, y], i) => {
    const boss = isBossStage(stage) && i === 0;
    const l = randomLoadout(rng, boss ? Math.min(4, tier + 0.6) : tier);
    const m = buildMech(`e${i}`, 'enemy', boss ? 'W' : String.fromCharCode(65 + i), l, x, y, boss ? BOSS_HP : ENEMY_HP);
    if (boss) m.boss = true;
    mechs.push(m);
  });
  return { seed, stage, rng: rng.state, tiles, mechs, turn: 1, salvage: [] };
}

// ─── actions ───────────────────────────────────────────────────────────────

export type BattleEvent =
  | { type: 'move'; id: string; from: [number, number]; to: [number, number] }
  | { type: 'shot'; id: string; kind: WeaponKind; from: [number, number]; to: [number, number] }
  | { type: 'hit'; id: string; part: PartKey; dmg: number; broke: boolean }
  | { type: 'push'; id: string; from: [number, number]; to: [number, number]; crash: boolean }
  | { type: 'down'; id: string; loot?: string }
  | { type: 'repair'; id: string; part: PartKey };

function clone(b: Battle): Battle {
  return { ...b, tiles: b.tiles.slice(), salvage: b.salvage.slice(), mechs: b.mechs.map((m) => ({ ...m, parts: Object.fromEntries(PART_KEYS.map((k) => [k, { ...m.parts[k] }])) as Mech['parts'] })) };
}

export function moveMech(b0: Battle, id: string, x: number, y: number): { battle: Battle; events: BattleEvent[] } {
  const b = clone(b0);
  const m = b.mechs.find((q) => q.id === id)!;
  if (m.moved || m.acted || !alive(m)) return { battle: b0, events: [] };
  if (!reachable(b, m).has(idx(x, y))) return { battle: b0, events: [] };
  const from: [number, number] = [m.x, m.y];
  m.x = x;
  m.y = y;
  m.moved = true;
  return { battle: b, events: from[0] === x && from[1] === y ? [] : [{ type: 'move', id, from, to: [x, y] }] };
}

function damage(b: Battle, rng: Rng, t: Mech, key: PartKey, dmg: number, events: BattleEvent[]): void {
  if (!alive(t)) return;
  let k = key;
  if (t.parts[k].hp <= 0) k = 'core';
  let d = dmg;
  if (k === 'core') d = Math.max(1, d - (part(t.parts.core.id).armor ?? 0));
  const before = t.parts[k].hp;
  t.parts[k].hp = Math.max(0, before - d);
  events.push({ type: 'hit', id: t.id, part: k, dmg: before - t.parts[k].hp, broke: before > 0 && t.parts[k].hp === 0 });
  if (!alive(t)) {
    // the wreck stays as rubble; an enemy drops one part that is still whole (a warden drops two)
    b.tiles[idx(t.x, t.y)] = 'rubble';
    let loot: string | undefined;
    if (t.side === 'enemy') {
      const whole = (['head', 'armL', 'armR', 'legs'] as PartKey[]).filter((q) => t.parts[q].hp > 0).map((q) => t.parts[q].id);
      for (let n = 0; n < (t.boss ? 3 : 2) && whole.length; n += 1) {
        const i = rng.int(whole.length);
        loot = whole.splice(i, 1)[0];
        b.salvage.push(loot);
      }
    }
    events.push({ type: 'down', id: t.id, loot });
  }
}

function randomPart(rng: Rng): PartKey {
  // the core is the biggest target: 2 in 6
  return (['head', 'core', 'core', 'armL', 'armR', 'legs'] as PartKey[])[rng.int(6)];
}

/** Fire one arm at a target. `aim` picks the part for a rivet gun when the head still works. */
export function attack(b0: Battle, id: string, arm: 'armL' | 'armR', targetId: string, aim?: PartKey): { battle: Battle; events: BattleEvent[] } {
  const b = clone(b0);
  const m = b.mechs.find((q) => q.id === id)!;
  const t = b.mechs.find((q) => q.id === targetId);
  const w = weaponOf(m, arm);
  if (!t || !w || m.acted || !alive(m) || !alive(t) || t.side === m.side || !inRange(b, w, m.x, m.y, t.x, t.y)) return { battle: b0, events: [] };
  const rng = new Rng(b.rng);
  const events: BattleEvent[] = [{ type: 'shot', id, kind: w.kind, from: [m.x, m.y], to: [t.x, t.y] }];
  if (w.kind === 'rivet') {
    damage(b, rng, t, aim && canAim(m) ? aim : randomPart(rng), w.dmg, events);
  } else if (w.kind === 'scatter') {
    for (let i = 0; i < (w.hits ?? 3); i += 1) damage(b, rng, t, randomPart(rng), w.dmg, events);
  } else if (w.kind === 'hammer') {
    damage(b, rng, t, randomPart(rng), w.dmg, events);
    if (alive(t)) {
      const dx = Math.sign(t.x - m.x), dy = Math.sign(t.y - m.y);
      const nx = t.x + dx, ny = t.y + dy;
      const blocked = !inside(nx, ny) || b.tiles[idx(nx, ny)] === 'wall' || !!mechAt(b, nx, ny);
      if (blocked) {
        events.push({ type: 'push', id: t.id, from: [t.x, t.y], to: [t.x, t.y], crash: true });
        damage(b, rng, t, 'core', 2, events);
      } else {
        events.push({ type: 'push', id: t.id, from: [t.x, t.y], to: [nx, ny], crash: false });
        t.x = nx;
        t.y = ny;
      }
    }
  } else {
    damage(b, rng, t, randomPart(rng), w.dmg, events);
    // splash: one point on everything next to the blast, friend or foe
    for (const o of b.mechs) {
      if (o.id !== t.id && alive(o) && dist(o.x, o.y, t.x, t.y) === 1) damage(b, rng, o, randomPart(rng), 1, events);
    }
  }
  m.acted = true;
  m.moved = true;
  b.rng = rng.state;
  return { battle: b, events };
}

export function waitMech(b0: Battle, id: string): Battle {
  const b = clone(b0);
  const m = b.mechs.find((q) => q.id === id)!;
  m.moved = true;
  m.acted = true;
  return b;
}

export function outcome(b: Battle): 'win' | 'lose' | null {
  if (!b.mechs.some((m) => m.side === 'player' && alive(m))) return 'lose';
  if (!b.mechs.some((m) => m.side === 'enemy' && alive(m))) return 'win';
  return null;
}

function regen(b: Battle, side: Mech['side'], events: BattleEvent[]): void {
  for (const m of b.mechs) {
    if (m.side !== side || !alive(m) || part(m.parts.core.id).trait !== 'regen') continue;
    let worst: PartKey | null = null;
    for (const k of PART_KEYS) {
      const p = m.parts[k];
      if (p.hp > 0 && p.hp < maxHp(m, k) && (!worst || p.hp / maxHp(m, k) < m.parts[worst].hp / maxHp(m, worst))) worst = k;
    }
    if (worst) {
      m.parts[worst].hp += 1;
      events.push({ type: 'repair', id: m.id, part: worst });
    }
  }
}

// ─── choosing moves (enemy AI, and the test bot) ───────────────────────────

export interface Plan { id: string; to: [number, number]; arm?: 'armL' | 'armR'; target?: string; aim?: PartKey; score: number }

/** Rough worth of hitting a target with a weapon from a cell: expected damage, broken parts, kills. */
function shotValue(t: Mech, w: Weapon, aimed: boolean, smart: boolean): { score: number; aim?: PartKey } {
  const armor = part(t.parts.core.id).armor ?? 0;
  const coreHit = (d: number) => Math.max(1, d - armor);
  if (w.kind === 'rivet' && aimed) {
    // aim: a kill through the core beats everything, then breaking a weapon arm, then the core
    if (t.parts.core.hp <= coreHit(w.dmg)) return { score: 40 + t.parts.core.hp, aim: 'core' };
    // green crews just fire at the hull: no aimed part
    if (!smart) return { score: coreHit(w.dmg) * 0.6 + w.dmg * 0.4 };
    let best: { score: number; aim?: PartKey } = { score: coreHit(w.dmg) + (1 - t.parts.core.hp / 20) * 2, aim: 'core' };
    for (const k of ['armL', 'armR', 'legs', 'head'] as PartKey[]) {
      const p = t.parts[k];
      if (p.hp <= 0) continue;
      if (p.hp <= w.dmg) {
        const wv = k === 'legs' ? 4 : k === 'head' ? 3 : (part(p.id).weapon?.dmg ?? 0) * ((part(p.id).weapon?.hits ?? 1)) + 3;
        if (wv + p.hp > best.score) best = { score: wv + p.hp, aim: k };
      }
    }
    return best;
  }
  const hits = w.kind === 'scatter' ? (w.hits ?? 3) : 1;
  const per = w.dmg;
  // a random part: about a third of the hits land on the core
  const expectedCore = (hits * coreHit(per)) / 3 + (w.kind === 'hammer' ? 0.6 : 0);
  const kill = t.parts.core.hp <= expectedCore + 0.5 ? 30 : 0;
  return { score: hits * per * 0.8 + expectedCore + kill };
}

/** How many hostile weapons could reach a cell next turn: a cheap danger map. */
function danger(b: Battle, side: Mech['side'], x: number, y: number): number {
  let n = 0;
  for (const e of b.mechs) {
    if (e.side === side || !alive(e)) continue;
    const reach = movePoints(e);
    for (const arm of ['armL', 'armR'] as const) {
      const w = weaponOf(e, arm);
      if (w && dist(e.x, e.y, x, y) <= reach + w.max) n += w.dmg * (w.hits ?? 1);
    }
  }
  return n;
}

/** The best move-and-shoot for one mech, searching every reachable cell, arm and target. */
export function bestPlan(b: Battle, m: Mech, opts: { smart: boolean; caution: number }): Plan {
  const cells = m.moved ? new Map([[idx(m.x, m.y), 0]]) : reachable(b, m);
  const foes = b.mechs.filter((t) => alive(t) && t.side !== m.side);
  let best: Plan | null = null;
  for (const k of cells.keys()) {
    const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
    const risk = opts.caution * danger(b, m.side, x, y) * 0.1;
    for (const arm of ['armL', 'armR'] as const) {
      const w = weaponOf(m, arm);
      if (!w) continue;
      for (const t of foes) {
        if (!inRange(b, w, x, y, t.x, t.y)) continue;
        // a mortar also splashes friends next to the target
        let friendly = 0;
        if (w.kind === 'mortar') for (const o of b.mechs) if (o.side === m.side && alive(o) && o.id !== m.id && dist(o.x, o.y, t.x, t.y) === 1) friendly += 2;
        if (w.kind === 'mortar' && dist(x, y, t.x, t.y) <= 1) friendly += 2;
        const v = shotValue(t, w, canAim(m), opts.smart);
        const score = v.score - risk - friendly + (t.boss ? 1 : 0);
        if (!best || score > best.score) best = { id: m.id, to: [x, y], arm, target: t.id, aim: v.aim, score };
      }
    }
  }
  if (best) return best;
  // nothing in range: close in on the nearest foe, keeping some distance for long guns
  const longest = Math.max(...(['armL', 'armR'] as const).map((a) => weaponOf(m, a)?.max ?? 1), 1);
  const want = Math.max(1, longest - 1);
  let move: Plan = { id: m.id, to: [m.x, m.y], score: -Infinity };
  for (const k of cells.keys()) {
    const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
    let near = Infinity;
    for (const t of foes) near = Math.min(near, Math.abs(dist(x, y, t.x, t.y) - want));
    const score = -near * 3 - opts.caution * danger(b, m.side, x, y) * 0.05;
    if (score > move.score) move = { id: m.id, to: [x, y], score };
  }
  return move;
}

export function applyPlan(b: Battle, plan: Plan): { battle: Battle; events: BattleEvent[] } {
  const m = b.mechs.find((q) => q.id === plan.id)!;
  let battle = b;
  const events: BattleEvent[] = [];
  if (!m.moved && (plan.to[0] !== m.x || plan.to[1] !== m.y)) {
    const r = moveMech(battle, plan.id, plan.to[0], plan.to[1]);
    battle = r.battle;
    events.push(...r.events);
  }
  if (plan.arm && plan.target) {
    const r = attack(battle, plan.id, plan.arm, plan.target, plan.aim);
    battle = r.battle;
    events.push(...r.events);
  }
  if (!battle.mechs.find((q) => q.id === plan.id)!.acted) battle = waitMech(battle, plan.id);
  return { battle, events };
}

/** Enemy AI gets sharper with the stage: from stage 4 it aims at arms it can break, from stage 8 it weighs danger. */
export function enemyOpts(stage: number) {
  return { smart: stage >= 4, caution: stage >= 8 ? 1 : 0 };
}

export const SPOT_RANGE = 5;
/** Wake enemies that see one of ours or were hit, then let the alarm spread to friends within 3 cells. */
export function raiseAlarm(b: Battle): void {
  const players = b.mechs.filter((m) => m.side === 'player' && alive(m));
  for (const e of b.mechs) {
    if (e.side !== 'enemy' || !alive(e) || e.alert) continue;
    const hurt = PART_KEYS.some((k) => e.parts[k].hp < maxHp(e, k));
    // a hit wakes it at once (it fires back this enemy phase); being seen only turns it to face us
    if (hurt) e.alert = b.turn - 1;
    else if (players.some((p) => dist(p.x, p.y, e.x, e.y) <= SPOT_RANGE && lineOfSight(b, p.x, p.y, e.x, e.y))) e.alert = b.turn;
  }
  for (let pass = 0; pass < 3; pass += 1) {
    for (const e of b.mechs) {
      if (e.side !== 'enemy' || !alive(e) || e.alert) continue;
      if (b.mechs.some((o) => o.side === 'enemy' && o.alert && alive(o) && dist(o.x, o.y, e.x, e.y) <= 3)) e.alert = b.turn;
    }
  }
}

/** Start of the enemy phase: regen, fresh actions, the alarm check. Returns the enemies that will act, in order. */
export function beginEnemyPhase(b0: Battle): { battle: Battle; events: BattleEvent[]; order: string[] } {
  const b = clone(b0);
  const events: BattleEvent[] = [];
  regen(b, 'enemy', events);
  for (const m of b.mechs) if (m.side === 'enemy') { m.moved = false; m.acted = false; }
  raiseAlarm(b);
  const order = b.mechs.filter((m) => m.side === 'enemy' && alive(m) && m.alert && m.alert < b.turn).map((m) => m.id);
  return { battle: b, events, order };
}

/** One enemy's move and shot (nothing if it is down or the battle is over). */
export function enemyAct(b: Battle, id: string): { battle: Battle; events: BattleEvent[] } {
  const m = b.mechs.find((q) => q.id === id);
  if (!m || !alive(m) || outcome(b)) return { battle: b, events: [] };
  return applyPlan(b, bestPlan(b, m, enemyOpts(b.stage)));
}

/** End of the enemy phase: the turn counter moves on and our mechs get their actions back. */
export function beginPlayerTurn(b0: Battle): { battle: Battle; events: BattleEvent[] } {
  const b = clone(b0);
  const events: BattleEvent[] = [];
  b.turn += 1;
  regen(b, 'player', events);
  for (const m of b.mechs) if (m.side === 'player') { m.moved = false; m.acted = false; }
  return { battle: b, events };
}

/** Ends the player's turn: every alerted enemy moves and fires in turn, then a new player turn starts. */
export function endTurn(b0: Battle): { battle: Battle; events: BattleEvent[] } {
  const start = beginEnemyPhase(b0);
  let b = start.battle;
  const events = [...start.events];
  for (const id of start.order) {
    const r = enemyAct(b, id);
    b = r.battle;
    events.push(...r.events);
  }
  const next = beginPlayerTurn(b);
  return { battle: next.battle, events: [...events, ...next.events] };
}

// ─── the run: squad, hangar, stages ────────────────────────────────────────

export interface RunState {
  v: 1;
  seed: number;
  /** the next stage to fight, 1..12; STAGE_COUNT + 1 once the run is won */
  stage: number;
  squad: Loadout[];
  hangar: string[];
  status: 'hangar' | 'won' | 'lost';
  /** salvage picked up in the last battle, for the hangar screen */
  lastLoot: string[];
  /** a supply crate after each won battle: three parts, take one */
  supply: string[];
  /** squad mechs that went down last battle: their rebuilt core starts the next one at 60% */
  wounded?: boolean[];
}

export const START_SQUAD: readonly Loadout[] = [
  { head: 'H-10', core: 'C-10', armL: 'R-10', armR: 'M-10', legs: 'L-10' },
  { head: 'H-12', core: 'C-14', armL: 'R-10', armR: 'S-10', legs: 'L-13' },
  { head: 'H-10', core: 'C-10', armL: 'A-10', armR: 'R-15', legs: 'L-10' },
  { head: 'H-10', core: 'C-14', armL: 'R-10', armR: 'S-10', legs: 'L-13' },
];

export function createRun(seed: number): RunState {
  const rng = new Rng(hashSeed(seed, 0x51ab));
  // two random tier-1 spares so no two runs start the same
  const spares = PARTS.filter((p) => p.tier === 1);
  return { v: 1, seed, stage: 1, squad: START_SQUAD.map((l) => ({ ...l })), hangar: [rng.pick(spares).id, rng.pick(spares).id], status: 'hangar', lastLoot: [], supply: [] };
}

export const WOUNDED_CORE = 0.6;
export function startBattle(run: RunState): Battle {
  const hp = run.squad.map((l, i) => {
    if (!run.wounded?.[i]) return null;
    const r = Object.fromEntries(PART_KEYS.map((k) => [k, part(l[k]).hp])) as Record<PartKey, number>;
    r.core = Math.ceil(part(l.core).hp * WOUNDED_CORE);
    return r;
  });
  return createBattle(run.seed, run.stage, run.squad, hp);
}

function trimHangar(h: string[]): string[] {
  const sorted = h.slice().sort((a, b) => part(b).tier - part(a).tier);
  return sorted.slice(0, HANGAR_LIMIT);
}

/** After a battle: broken parts are lost (junk fills the slot), salvage goes to the hangar, the run moves on. */
export function finishBattle(run: RunState, b: Battle): RunState {
  const result = outcome(b);
  if (result !== 'win') return { ...run, status: 'lost', lastLoot: [], supply: [] };
  const squad = run.squad.map((l, i) => {
    const m = b.mechs.find((q) => q.id === `p${i}`)!;
    const next = { ...l };
    // the yard crew mends what still stands; a mech that went down loses its broken limbs and head to the scrap heap
    // (the core is rebuilt), so a clean battle keeps the squad whole and a costly one leaves junk to replace
    if (!alive(m)) for (const k of PART_KEYS) if (k !== 'core' && m.parts[k].hp <= 0) next[k] = JUNK[slotOf(k)];
    return next;
  });
  const stage = run.stage + 1;
  return {
    ...run,
    stage,
    squad,
    hangar: trimHangar([...run.hangar, ...b.salvage]),
    status: stage > STAGE_COUNT ? 'won' : 'hangar',
    lastLoot: b.salvage.slice(),
    supply: stage > STAGE_COUNT ? [] : supplyCrate(run.seed, stage),
    wounded: run.squad.map((_, i) => !alive(b.mechs.find((q) => q.id === `p${i}`)!)),
  };
}

/** Three parts a notch above the coming enemies' tier, one per slot family, different every stage and run. */
export function supplyCrate(seed: number, stage: number): string[] {
  const rng = new Rng(hashSeed(seed, stage, 0xc7a7e));
  const tier = Math.max(1, Math.min(4, Math.round(enemyTier(stage) + 0.3)));
  const slots: Slot[] = ['core', 'arm', rng.pick(['head', 'legs'] as Slot[])];
  const out: string[] = [];
  for (const slot of slots) {
    const pool = partsOf(slot, tier).filter((p) => !out.includes(p.id));
    out.push(rng.pick(pool.length ? pool : partsOf(slot, tier)).id);
  }
  return out;
}

/** What a part would add to the squad: its score over the weakest part of the same kind now fitted. */
export function upgradeGain(run: RunState, id: string): number {
  const slot = part(id).slot;
  let worst = Infinity;
  for (const l of run.squad) for (const k of PART_KEYS) if (slotOf(k) === slot) worst = Math.min(worst, partScore(l[k]));
  return partScore(id) - worst;
}

export function takeSupply(run: RunState, id: string): RunState {
  if (!run.supply.includes(id)) return run;
  return { ...run, hangar: trimHangar([...run.hangar, id]), supply: [] };
}

/** Fit a hangar part into a slot; the part it replaces goes back to the hangar (junk is thrown away). */
export function equip(run: RunState, mech: number, key: PartKey, partId: string): RunState {
  const i = run.hangar.indexOf(partId);
  if (i < 0 || part(partId).slot !== slotOf(key)) return run;
  const hangar = run.hangar.slice();
  hangar.splice(i, 1);
  const old = run.squad[mech][key];
  if (part(old).tier > 0) hangar.push(old);
  const squad = run.squad.map((l, j) => (j === mech ? { ...l, [key]: partId } : l));
  return { ...run, squad, hangar };
}

/** A part's rough worth in a slot; used by auto-fit and to sort the hangar list. */
export function partScore(id: string): number {
  const p = part(id);
  let s = p.hp * 0.6;
  if (p.weapon) s += p.weapon.dmg * (p.weapon.hits ?? 1) * 1.6 + (p.weapon.max - p.weapon.min) * 0.6 + (p.weapon.kind === 'rivet' ? 1.5 : 0);
  if (p.slot === 'legs') s += (p.move ?? 3) * 2.2 + (p.capacity ?? 7) * 0.4 + (p.trait === 'hover' ? 1.5 : 0);
  if (p.slot === 'core') s += (p.armor ?? 0) * 3 + (p.trait === 'regen' ? 2.5 : 0);
  if (p.slot === 'head') s += (p.scope ?? 0) * 2 + (p.aim ?? 0) * 2.5;
  return s - p.weight * 0.3;
}

/** Fit the best hangar parts everywhere they beat what is fitted, without overloading the legs too much. */
export function autoFit(run0: RunState): RunState {
  let run = run0;
  for (let pass = 0; pass < 3; pass += 1) {
    for (let m = 0; m < run.squad.length; m += 1) {
      for (const key of ['legs', 'core', 'armL', 'armR', 'head'] as PartKey[]) {
        const cur = run.squad[m][key];
        let bestId: string | null = null;
        let bestGain = 0.5;
        for (const id of new Set(run.hangar)) {
          if (part(id).slot !== slotOf(key)) continue;
          const trial = { ...run.squad[m], [key]: id };
          const over = loadoutWeight(trial) - loadoutCapacity(trial);
          const gain = partScore(id) - partScore(cur) - Math.max(0, over) * 1.2;
          // keep at least one rivet gun per mech so its head can aim
          const rivets = (['armL', 'armR'] as const).filter((a) => part(trial[a]).weapon?.kind === 'rivet').length;
          if (rivets === 0) continue;
          if (gain > bestGain) { bestGain = gain; bestId = id; }
        }
        if (bestId) run = equip(run, m, key, bestId);
      }
    }
  }
  return run;
}

export function runScore(run: RunState): number {
  return Math.min(STAGE_COUNT, run.stage - 1);
}

/** Plain-text view of a battle for tests and the render_game_to_text hook. */
export function battleText(b: Battle): string {
  const rows: string[] = [];
  for (let y = 0; y < BOARD_H; y += 1) {
    let r = '';
    for (let x = 0; x < BOARD_W; x += 1) {
      const m = mechAt(b, x, y);
      const t = b.tiles[idx(x, y)];
      r += m ? (m.side === 'player' ? String(Number(m.name) + 1) : m.name) : t === 'wall' ? '#' : t === 'rubble' ? ':' : '.';
    }
    rows.push(r);
  }
  const hp = b.mechs.map((m) => `${m.id} ${PART_KEYS.map((k) => `${k}:${m.parts[k].hp}`).join(' ')}`);
  return [`stage ${b.stage} turn ${b.turn}`, ...rows, ...hp].join('\n');
}
