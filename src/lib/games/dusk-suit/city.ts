// 노을 슈트 / Dusk Suit: the city. Every district is built from a seed, so the game, the bot test and
// the par-time solver all fly through the same streets. Units are metres, y is up, the map is centred on 0.
// A district is a square grid of blocks with streets between them. Everything solid is an axis-aligned box,
// which keeps collision exact and cheap, and lets the renderer draw the whole city as one instanced mesh.

export type BoxKind = 'tower' | 'roof' | 'bridge' | 'crane' | 'stack' | 'hall';

export interface Box {
  x: number; z: number; // centre of the footprint
  hx: number; hz: number; // half extents
  y0: number; y1: number;
  kind: BoxKind;
  /** 0..1, drives the facade colour and window pattern. */
  style: number;
}

export type DistrictId = 'river' | 'glass' | 'harbor' | 'storm';

export interface DistrictDef {
  id: DistrictId;
  seed: number;
  blocks: number;
  /** Building height range and how strongly heights lean low (higher = more low buildings). */
  hMin: number; hMax: number; skew: number;
  /** Chance a block is one big tower instead of four lots. */
  merge: number;
  /** Chance a lot is left open (a park or a car park). */
  open: number;
  /** Chance a tall tower gets a narrower crown on top. */
  setback: number;
  water: 'river' | 'sea' | 'none';
  wind: number;
}

export const DISTRICTS: Record<DistrictId, DistrictDef> = {
  river: { id: 'river', seed: 11, blocks: 9, hMin: 9, hMax: 46, skew: 1.6, merge: 0.12, open: 0.12, setback: 0.15, water: 'river', wind: 0 },
  glass: { id: 'glass', seed: 29, blocks: 9, hMin: 28, hMax: 210, skew: 1.25, merge: 0.42, open: 0.05, setback: 0.55, water: 'none', wind: 0 },
  harbor: { id: 'harbor', seed: 47, blocks: 9, hMin: 10, hMax: 72, skew: 1.5, merge: 0.3, open: 0.08, setback: 0.25, water: 'sea', wind: 0 },
  storm: { id: 'storm', seed: 83, blocks: 9, hMin: 22, hMax: 180, skew: 1.3, merge: 0.35, open: 0.06, setback: 0.5, water: 'river', wind: 7 },
};

export const STREET = 22; // street width, kerb to kerb
export const BLOCK = 66; // block width
export const PITCH = STREET + BLOCK;
export const CEILING = 420;

/** Mulberry32: small, fast and the same on every machine. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Vec3 { x: number; y: number; z: number }

const CELL = 44;

export class City {
  readonly def: DistrictDef;
  readonly boxes: Box[] = [];
  readonly half: number;
  /** Street centre lines (the same list for x and z). */
  readonly lines: number[] = [];
  /** Water as z (river) or z (sea) bands: [z0, z1]. */
  readonly water: [number, number][] = [];
  /** The open square the flyer starts from. */
  readonly plaza: { x: number; z: number; size: number };
  readonly start: Vec3;
  readonly maxHeight: number;
  private readonly grid = new Map<number, number[]>();
  private readonly cells: number;

  constructor(def: DistrictDef) {
    this.def = def;
    const n = def.blocks;
    this.half = (n * PITCH) / 2;
    for (let i = 0; i <= n; i += 1) this.lines.push(-this.half + i * PITCH);
    const rand = seeded(def.seed);
    const blockMin = (i: number) => this.lines[i] + STREET / 2;

    // Water: a river through the middle row, or the sea along the north edge.
    const riverRow = Math.floor(n / 2);
    const waterRows = new Set<number>();
    if (def.water === 'river') {
      waterRows.add(riverRow);
      this.water.push([this.lines[riverRow] + 8, this.lines[riverRow + 1] - 8]);
    } else if (def.water === 'sea') {
      waterRows.add(0);
      this.water.push([-this.half - 400, this.lines[1] - 8]);
    }
    const plazaI = Math.floor(n / 2);
    const plazaJ = n - 1;
    this.plaza = { x: blockMin(plazaI) + BLOCK / 2, z: blockMin(plazaJ) + BLOCK / 2, size: BLOCK };
    this.start = { x: this.plaza.x, y: 2.2, z: this.plaza.z + 10 };

    const height = () => def.hMin + (def.hMax - def.hMin) * Math.pow(rand(), def.skew);
    const tower = (cx: number, cz: number, hx: number, hz: number, h: number) => {
      const style = rand();
      this.boxes.push({ x: cx, z: cz, hx, hz, y0: 0, y1: h, kind: 'tower', style });
      // A crown: a narrower box on top, so the skyline has steps and spires.
      if (h > def.hMin + (def.hMax - def.hMin) * 0.35 && rand() < def.setback) {
        const k = 0.45 + rand() * 0.25;
        const extra = h * (0.18 + rand() * 0.3);
        this.boxes.push({ x: cx, z: cz, hx: hx * k, hz: hz * k, y0: h, y1: h + extra, kind: 'roof', style });
      }
    };

    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const x0 = blockMin(i);
        const z0 = blockMin(j);
        if (i === plazaI && j === plazaJ) continue;
        if (waterRows.has(j)) continue;
        // The harbour front: cranes and container stacks instead of towers.
        if (def.water === 'sea' && j === 1) {
          this.harbourBlock(x0, z0, rand);
          continue;
        }
        if (rand() < def.merge) {
          const inset = 3 + rand() * 6;
          const hx = BLOCK / 2 - inset;
          tower(x0 + BLOCK / 2, z0 + BLOCK / 2, hx, BLOCK / 2 - (3 + rand() * 6), height() * 1.15);
          continue;
        }
        const lot = BLOCK / 2;
        for (let b = 0; b < 2; b += 1) {
          for (let a = 0; a < 2; a += 1) {
            if (rand() < def.open) continue;
            const gap = 2 + rand() * 3;
            const hx = lot / 2 - gap;
            const hz = lot / 2 - (2 + rand() * 3);
            tower(x0 + lot * a + lot / 2, z0 + lot * b + lot / 2, hx, hz, height());
          }
        }
      }
    }

    // Bridges over the river carry three of the north-south streets. They are low enough to fly under.
    if (def.water === 'river') {
      const [w0, w1] = this.water[0];
      for (const i of [2, 5, 7]) {
        const x = this.lines[i];
        this.boxes.push({ x, z: (w0 + w1) / 2, hx: 9, hz: (w1 - w0) / 2, y0: 8, y1: 10.5, kind: 'bridge', style: 0.5 });
      }
    }

    this.maxHeight = this.boxes.reduce((m, b) => Math.max(m, b.y1), 0);
    this.cells = Math.ceil((this.half * 2 + 800) / CELL);
    this.boxes.forEach((b, index) => {
      const [ia, ib] = this.cellRange(b.x - b.hx, b.x + b.hx);
      const [ja, jb] = this.cellRange(b.z - b.hz, b.z + b.hz);
      for (let j = ja; j <= jb; j += 1) for (let i = ia; i <= ib; i += 1) {
        const key = j * this.cells + i;
        const list = this.grid.get(key);
        if (list) list.push(index); else this.grid.set(key, [index]);
      }
    });
  }

  private harbourBlock(x0: number, z0: number, rand: () => number) {
    // Two gantry cranes on the quay (north side of the block) and container stacks behind them.
    for (let k = 0; k < 2; k += 1) {
      const cx = x0 + 16 + k * 34;
      const cz = z0 + 12;
      const h = 38 + rand() * 12;
      for (const [dx, dz] of [[-7, -6], [7, -6], [-7, 6], [7, 6]]) {
        this.boxes.push({ x: cx + dx, z: cz + dz, hx: 0.9, hz: 0.9, y0: 0, y1: h, kind: 'crane', style: k * 0.5 });
      }
      this.boxes.push({ x: cx, z: cz - 14, hx: 1.6, hz: 28, y0: h, y1: h + 3.2, kind: 'crane', style: k * 0.5 });
    }
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        if (rand() < 0.2) continue;
        const tiers = 1 + Math.floor(rand() * 4);
        this.boxes.push({ x: x0 + 12 + c * 21, z: z0 + 34 + r * 11, hx: 8, hz: 3.6, y0: 0, y1: tiers * 2.6, kind: 'stack', style: rand() });
      }
    }
  }

  private cellRange(a: number, b: number): [number, number] {
    const off = this.half + 400;
    return [Math.max(0, Math.floor((a + off) / CELL)), Math.min(this.cells - 1, Math.floor((b + off) / CELL))];
  }

  /** Indices of boxes whose cells touch the square [x-r, x+r] × [z-r, z+r]. May repeat. */
  near(x: number, z: number, r: number, out: number[] = []): number[] {
    out.length = 0;
    const [ia, ib] = this.cellRange(x - r, x + r);
    const [ja, jb] = this.cellRange(z - r, z + r);
    for (let j = ja; j <= jb; j += 1) for (let i = ia; i <= ib; i += 1) {
      const list = this.grid.get(j * this.cells + i);
      if (list) for (const k of list) out.push(k);
    }
    return out;
  }

  isWater(x: number, z: number): boolean {
    for (const [z0, z1] of this.water) if (z >= z0 && z <= z1) return true;
    return false;
  }

  /** True when nothing solid stands inside the vertical cylinder of radius r at (x, z) from height `above` up. */
  columnClear(x: number, z: number, r: number, above = 0): boolean {
    for (const k of this.near(x, z, r)) {
      const b = this.boxes[k];
      if (b.y1 <= above) continue;
      const dx = Math.max(0, Math.abs(x - b.x) - b.hx);
      const dz = Math.max(0, Math.abs(z - b.z) - b.hz);
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }

  /** Distance from a point to the nearest solid box (capped at `cap`). */
  clearance(p: Vec3, cap = 50): number {
    let best = cap;
    for (const k of this.near(p.x, p.z, cap)) {
      const b = this.boxes[k];
      const dx = Math.max(0, Math.abs(p.x - b.x) - b.hx);
      const dz = Math.max(0, Math.abs(p.z - b.z) - b.hz);
      const dy = Math.max(0, b.y0 - p.y, p.y - b.y1);
      best = Math.min(best, Math.hypot(dx, dy, dz));
    }
    return Math.min(best, p.y);
  }

  /** True when a sphere of radius r can travel the straight line a→b without touching anything. */
  segmentClear(a: Vec3, b: Vec3, r: number): boolean {
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const steps = Math.max(1, Math.ceil(len / Math.max(0.5, r * 0.5)));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
      if (p.y < r || this.clearance(p, r + 1) < r) return false;
    }
    return true;
  }

  /** Highest roof within `pad` metres of the straight line between a and b (ground plan only). */
  highestAlong(a: Vec3, b: Vec3, pad: number): number {
    let top = 0;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(len / 10));
    const seen = new Set<number>();
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      for (const k of this.near(x, z, pad)) {
        if (seen.has(k)) continue;
        const bx = this.boxes[k];
        const dx = Math.max(0, Math.abs(x - bx.x) - bx.hx);
        const dz = Math.max(0, Math.abs(z - bx.z) - bx.hz);
        if (dx * dx + dz * dz <= pad * pad) { seen.add(k); top = Math.max(top, bx.y1); }
      }
    }
    return top;
  }
}

const cache = new Map<DistrictId, City>();
export function cityFor(id: DistrictId): City {
  let c = cache.get(id);
  if (!c) { c = new City(DISTRICTS[id]); cache.set(id, c); }
  return c;
}
