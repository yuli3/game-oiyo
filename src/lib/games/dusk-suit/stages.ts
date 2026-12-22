// 노을 슈트 / Dusk Suit: the 24 stages. Each stage is a district, a kind and a seed; the goals are placed by
// code on the real streets and rooftops, and every placement is checked so the goal can be reached from above
// (a clear column) or along its street (a clear corridor). Par times come from the autopilot (scripts/dusk-suit/solve.ts).
import { cityFor, PITCH, seeded, type City, type DistrictId, type Vec3 } from './city';
import PAR from './par.json';

export type StageKind = 'rings' | 'rescue' | 'chase';

export interface StageDef {
  id: string;
  chapter: number;
  district: DistrictId;
  kind: StageKind;
  seed: number;
  /** Rings to pass, or people to carry. */
  count: number;
  /** Ring heights (rings) or roof heights (rescue) to pick from, metres. */
  lo: number;
  hi: number;
  /** Chase only: the drone's speed, m/s. */
  speed?: number;
}

export type Goal =
  | { type: 'ring'; p: Vec3; r: number }
  | { type: 'pickup'; p: Vec3; r: number }
  | { type: 'drop'; p: Vec3; r: number }
  | { type: 'tag'; path: Vec3[]; speed: number; r: number };

export interface Stage extends StageDef {
  index: number;
  goals: Goal[];
  par: number;
  limit: number;
}

export const CHAPTERS: DistrictId[] = ['river', 'glass', 'harbor', 'storm'];

const S = (id: string, chapter: number, kind: StageKind, seed: number, count: number, lo: number, hi: number, speed?: number): StageDef => ({
  id, chapter, district: CHAPTERS[chapter], kind, seed, count, lo, hi, speed,
});

export const STAGE_DEFS: StageDef[] = [
  S('first-lift', 0, 'rings', 101, 3, 6, 14),
  S('bridge-line', 0, 'rings', 102, 5, 8, 26),
  S('first-call', 0, 'rescue', 103, 1, 10, 40),
  S('river-run', 0, 'rings', 104, 7, 6, 34),
  S('kite-thief', 0, 'chase', 105, 1, 14, 22, 15),
  S('two-roofs', 0, 'rescue', 106, 2, 10, 46),

  S('glass-door', 1, 'rings', 201, 5, 16, 60),
  S('canyon', 1, 'rings', 202, 7, 12, 90),
  S('tower-call', 1, 'rescue', 203, 1, 60, 140),
  S('spire-hop', 1, 'rings', 204, 8, 30, 150),
  S('mirror-drone', 1, 'chase', 205, 1, 18, 40, 19),
  S('high-shift', 1, 'rescue', 206, 3, 40, 220),

  S('quay-lights', 2, 'rings', 301, 6, 8, 40),
  S('crane-weave', 2, 'rings', 302, 8, 10, 60),
  S('container-call', 2, 'rescue', 303, 2, 12, 70),
  S('gull-drone', 2, 'chase', 304, 1, 12, 30, 20),
  S('harbour-loop', 2, 'rings', 305, 10, 8, 66),
  S('night-ferry', 2, 'rescue', 306, 3, 12, 80),

  S('first-gust', 3, 'rings', 401, 6, 14, 60),
  S('storm-call', 3, 'rescue', 402, 2, 30, 150),
  S('rain-canyon', 3, 'rings', 403, 9, 12, 120),
  S('storm-drone', 3, 'chase', 404, 1, 16, 34, 21),
  S('blackout', 3, 'rescue', 405, 3, 24, 200),
  S('last-light', 3, 'rings', 406, 12, 10, 170),
];

const RING_R = 6.5;
const SPOT_R = 4.5;

function placeRings(city: City, def: StageDef, rand: () => number): Goal[] {
  const n = city.lines.length;
  const goals: Extract<Goal, { type: 'ring' }>[] = [];
  // Walk the street grid from the intersection nearest the start, 1-3 blocks at a time, never doubling back.
  let i = Math.round((city.start.x + city.half) / PITCH);
  let j = Math.round((city.start.z + city.half) / PITCH);
  let last = -1;
  let tries = 0;
  while (goals.length < def.count && tries < 4000) {
    tries += 1;
    const dir = Math.floor(rand() * 4);
    if (last >= 0 && (dir + 2) % 4 === last) continue;
    const len = 1 + Math.floor(rand() * 3);
    const ni = i + (dir === 0 ? len : dir === 2 ? -len : 0);
    const nj = j + (dir === 1 ? len : dir === 3 ? -len : 0);
    if (ni < 1 || nj < 1 || ni > n - 2 || nj > n - 2) continue;
    const x = city.lines[ni], z = city.lines[nj];
    const y = def.lo + (def.hi - def.lo) * rand();
    const p = { x, y, z };
    if (!city.columnClear(x, z, RING_R + 1.5)) continue;
    if (goals.some((g) => Math.hypot(g.p.x - x, g.p.z - z) < 1)) continue;
    goals.push({ type: 'ring', p, r: RING_R });
    i = ni; j = nj; last = dir;
  }
  return goals;
}

function roofs(city: City, lo: number, hi: number) {
  // Tops that are flat, wide enough to stand on, in the height band, with open sky above.
  return city.boxes.filter((b) => (b.kind === 'tower' || b.kind === 'roof') && b.y1 >= lo && b.y1 <= hi && Math.min(b.hx, b.hz) >= 7
    && city.columnClear(b.x, b.z, SPOT_R + 1, b.y1 + 0.01));
}

function placeRescue(city: City, def: StageDef, rand: () => number): Goal[] {
  const pool = roofs(city, def.lo, def.hi);
  const goals: Goal[] = [];
  const used = new Set<number>();
  const pick = (far: Vec3, min: number) => {
    for (let t = 0; t < 400; t += 1) {
      const k = Math.floor(rand() * pool.length);
      const b = pool[k];
      if (used.has(k) || Math.hypot(b.x - far.x, b.z - far.z) < min) continue;
      used.add(k);
      return { x: b.x, y: b.y1 + 1.2, z: b.z };
    }
    throw new Error(`no roof for ${def.id}`);
  };
  let from: Vec3 = city.start;
  const plaza = { x: city.plaza.x, y: 1.2, z: city.plaza.z - 12 };
  for (let k = 0; k < def.count; k += 1) {
    const up = pick(from, 140);
    goals.push({ type: 'pickup', p: up, r: SPOT_R });
    // Odd trips land in the plaza (the ambulance waits there), even ones on a hospital roof.
    const down = k % 2 === 0 ? plaza : pick(up, 160);
    goals.push({ type: 'drop', p: down, r: SPOT_R });
    from = down;
  }
  return goals;
}

function placeChase(city: City, def: StageDef, rand: () => number): Goal[] {
  const n = city.lines.length;
  for (let t = 0; t < 2000; t += 1) {
    const w = 2 + Math.floor(rand() * 2);
    const h = 2 + Math.floor(rand() * 2);
    const i0 = 1 + Math.floor(rand() * (n - 2 - w));
    const j0 = 1 + Math.floor(rand() * (n - 2 - h));
    const y = def.lo + (def.hi - def.lo) * rand();
    const corners = [[i0, j0], [i0 + w, j0], [i0 + w, j0 + h], [i0, j0 + h]].map(([a, b]) => ({ x: city.lines[a], y, z: city.lines[b] }));
    // The loop must be a clear street corridor all the way round, and its corners clear to the sky.
    if (!corners.every((c) => city.columnClear(c.x, c.z, 8))) continue;
    if (!corners.every((c, k) => city.segmentClear(c, corners[(k + 1) % 4], 4))) continue;
    const d = Math.hypot(corners[0].x - city.start.x, corners[0].z - city.start.z);
    if (d > PITCH * 4.5) continue;
    return [{ type: 'tag', path: corners, speed: def.speed ?? 16, r: 6 }];
  }
  throw new Error(`no loop for ${def.id}`);
}

export function goalsFor(def: StageDef): Goal[] {
  const city = cityFor(def.district);
  const rand = seeded(def.seed);
  if (def.kind === 'rings') return placeRings(city, def, rand);
  if (def.kind === 'rescue') return placeRescue(city, def, rand);
  return placeChase(city, def, rand);
}

/** Seconds the bot took, per stage id, written by scripts/dusk-suit/solve.ts. */
export const PAR_TIMES: Record<string, number> = PAR as Record<string, number>;

export const limitFor = (par: number) => Math.round(par * 2.4 + 25);

let built: Stage[] | null = null;
export function stages(): Stage[] {
  if (!built) {
    built = STAGE_DEFS.map((def, index) => {
      const par = PAR_TIMES[def.id] ?? 90;
      return { ...def, index, goals: goalsFor(def), par, limit: limitFor(par) };
    });
  }
  return built;
}

/** Stars for a clear: three at or under par, two within 40% over, one otherwise. */
export function starsFor(seconds: number, par: number): 1 | 2 | 3 {
  if (seconds <= par + 1e-9) return 3;
  if (seconds <= par * 1.4) return 2;
  return 1;
}

/** Where the drone is after `t` seconds on its loop. */
export function dronePos(goal: Extract<Goal, { type: 'tag' }>, t: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const path = goal.path;
  const lens = path.map((a, k) => { const b = path[(k + 1) % path.length]; return Math.hypot(b.x - a.x, b.z - a.z); });
  const total = lens.reduce((s, v) => s + v, 0);
  let d = ((t * goal.speed) % total + total) % total;
  let k = 0;
  while (d > lens[k]) { d -= lens[k]; k += 1; }
  const a = path[k], b = path[(k + 1) % path.length];
  const u = d / lens[k];
  out.x = a.x + (b.x - a.x) * u;
  out.z = a.z + (b.z - a.z) * u;
  out.y = a.y + Math.sin(t * 1.7) * 1.2;
  return out;
}
