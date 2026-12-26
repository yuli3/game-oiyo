/**
 * Random boards for Hitori and Light Up. Each board is built from a seed and a
 * level, and only boards with exactly one solution are kept, so a fresh board
 * every play is still a fair logic puzzle. Higher levels use bigger grids and
 * fewer clues.
 */
import { mulberry32 } from './daily';

type Rand = () => number;

function shuffle<T>(rand: Rand, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/* ---------------- Hitori ---------------- */

export function hitoriSizeForLevel(level: number): number {
  if (level <= 2) return 5;
  if (level <= 6) return 6;
  if (level <= 12) return 7;
  return 8;
}

function whitesConnected(dark: boolean[][]): boolean {
  const n = dark.length;
  let start = -1, whites = 0;
  for (let i = 0; i < n * n; i++) if (!dark[Math.floor(i / n)][i % n]) { whites++; if (start < 0) start = i; }
  if (start < 0) return false;
  const seen = new Uint8Array(n * n);
  const stack = [start];
  seen[start] = 1;
  let count = 0;
  while (stack.length) {
    const i = stack.pop()!;
    count++;
    const r = Math.floor(i / n), c = i % n;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= n || nc >= n || dark[nr][nc]) continue;
      const j = nr * n + nc;
      if (!seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  return count === whites;
}

/** Counts Hitori solutions, stopping at `limit`. */
export function countHitoriSolutions(values: number[][], limit = 2): number {
  const n = values.length;
  // 0 unknown, 1 white, 2 dark
  const cell = new Uint8Array(n * n);
  let found = 0;
  const at = (r: number, c: number) => cell[r * n + c];

  const consistent = (r: number, c: number): boolean => {
    const v = cell[r * n + c];
    if (v === 2) {
      for (const [dr, dc] of DIRS) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nc >= 0 && nr < n && nc < n && at(nr, nc) === 2) return false;
      }
      return true;
    }
    const value = values[r][c];
    for (let k = 0; k < n; k++) {
      if (k !== c && at(r, k) === 1 && values[r][k] === value) return false;
      if (k !== r && at(k, c) === 1 && values[k][c] === value) return false;
    }
    return true;
  };

  const step = (i: number) => {
    if (found >= limit) return;
    if (i === n * n) {
      const dark = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => at(r, c) === 2));
      if (whitesConnected(dark)) found++;
      return;
    }
    const r = Math.floor(i / n), c = i % n;
    const value = values[r][c];
    let dupe = false;
    for (let k = 0; k < n && !dupe; k++) {
      if (k !== c && values[r][k] === value) dupe = true;
      if (k !== r && values[k][c] === value) dupe = true;
    }
    for (const choice of dupe ? [1, 2] : [1]) {
      cell[i] = choice;
      if (consistent(r, c)) {
        // a dark cell must not cut off the white cell above-left region early: cheap check on completed rows
        step(i + 1);
      }
      cell[i] = 0;
      if (found >= limit) return;
    }
  };
  step(0);
  return found;
}

export type HitoriBoard = { size: number; values: number[][]; solution: boolean[][] };

export function forgeHitori(seed: number, level: number): HitoriBoard {
  const n = hitoriSizeForLevel(level);
  const rand = mulberry32((seed ^ Math.imul(level, 0x9e3779b1)) >>> 0);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rows = shuffle(rand, Array.from({ length: n }, (_, i) => i));
    const cols = shuffle(rand, Array.from({ length: n }, (_, i) => i));
    const symbols = shuffle(rand, Array.from({ length: n }, (_, i) => i + 1));
    const latin = rows.map((r) => cols.map((c) => symbols[(r + c) % n]));
    const dark = Array.from({ length: n }, () => Array(n).fill(false));
    const target = Math.round(n * n * (0.22 + Math.min(level, 20) * 0.004));
    let shaded = 0;
    for (const i of shuffle(rand, Array.from({ length: n * n }, (_, k) => k))) {
      if (shaded >= target) break;
      const r = Math.floor(i / n), c = i % n;
      if (DIRS.some(([dr, dc]) => dark[r + dr]?.[c + dc])) continue;
      dark[r][c] = true;
      if (!whitesConnected(dark)) { dark[r][c] = false; continue; }
      shaded++;
    }
    const values = latin.map((row) => [...row]);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!dark[r][c]) continue;
      const peers: number[] = [];
      for (let k = 0; k < n; k++) {
        if (k !== c && !dark[r][k]) peers.push(latin[r][k]);
        if (k !== r && !dark[k][c]) peers.push(latin[k][c]);
      }
      values[r][c] = peers[Math.floor(rand() * peers.length)];
    }
    if (countHitoriSolutions(values, 2) === 1) return { size: n, values, solution: dark };
  }
  throw new Error('hitori forge failed');
}

/* ---------------- Light Up ---------------- */

/** null = open cell, -1 = plain wall, 0..4 = numbered wall. */
export type AkariGrid = Array<Array<number | null>>;

export function lightUpSizeForLevel(level: number): number {
  if (level <= 2) return 6;
  if (level <= 5) return 7;
  if (level <= 9) return 8;
  if (level <= 14) return 9;
  return 10;
}

/** Counts Light Up solutions, stopping at `limit`. */
export function countLightUpSolutions(grid: AkariGrid, limit = 2): number {
  const h = grid.length, w = grid[0].length;
  const open: number[] = [];
  for (let i = 0; i < h * w; i++) if (grid[Math.floor(i / w)][i % w] === null) open.push(i);
  // for each open cell, the open cells that see it (including itself)
  const sees = new Map<number, number[]>();
  for (const i of open) {
    const r = Math.floor(i / w), c = i % w;
    const list = [i];
    for (const [dr, dc] of DIRS) {
      let nr = r + dr, nc = c + dc;
      while (nr >= 0 && nc >= 0 && nr < h && nc < w && grid[nr][nc] === null) { list.push(nr * w + nc); nr += dr; nc += dc; }
    }
    sees.set(i, list);
  }
  const clues: Array<{ need: number; around: number[] }> = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const v = grid[r][c];
    if (v === null || v < 0) continue;
    const around: number[] = [];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nc >= 0 && nr < h && nc < w && grid[nr][nc] === null) around.push(nr * w + nc);
    }
    clues.push({ need: v, around });
  }
  // state per cell: 0 free, 1 bulb, 2 blocked (no bulb)
  const state = new Uint8Array(h * w);
  const litCount = new Uint16Array(h * w);
  let found = 0;

  const canBulb = (i: number) => state[i] === 0 && litCount[i] === 0;
  const place = (i: number, d: number) => { for (const j of sees.get(i)!) litCount[j] += d; };

  const cluesOk = (): boolean => {
    for (const { need, around } of clues) {
      let bulbs = 0, maybe = 0;
      for (const j of around) { if (state[j] === 1) bulbs++; else if (canBulb(j)) maybe++; }
      if (bulbs > need || bulbs + maybe < need) return false;
    }
    return true;
  };

  const solve = () => {
    if (found >= limit) return;
    if (!cluesOk()) return;
    // pick the unlit open cell with fewest places that could light it
    let best = -1, bestOpts: number[] | null = null;
    for (const i of open) {
      if (litCount[i] > 0) continue;
      const opts = sees.get(i)!.filter(canBulb);
      if (opts.length === 0) return;
      if (!bestOpts || opts.length < bestOpts.length) { best = i; bestOpts = opts; if (opts.length === 1) break; }
    }
    if (best < 0) {
      for (const { need, around } of clues) if (around.filter((j) => state[j] === 1).length !== need) return;
      found++;
      return;
    }
    const blocked: number[] = [];
    for (const j of bestOpts!) {
      state[j] = 1; place(j, 1);
      solve();
      place(j, -1); state[j] = 2; blocked.push(j);
      if (found >= limit) break;
    }
    for (const j of blocked) state[j] = 0;
  };
  solve();
  return found;
}

export type LightUpBoard = { size: number; grid: AkariGrid; solution: boolean[][] };

export function forgeLightUp(seed: number, level: number): LightUpBoard {
  const n = lightUpSizeForLevel(level);
  const rand = mulberry32((seed ^ Math.imul(level + 101, 0x85ebca6b)) >>> 0);
  for (let attempt = 0; attempt < 300; attempt++) {
    const grid: AkariGrid = Array.from({ length: n }, () => Array<number | null>(n).fill(null));
    const wallRate = 0.17 + rand() * 0.06;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      // mirror walls for the classic symmetric look
      if (r * n + c > (n - 1 - r) * n + (n - 1 - c)) continue;
      if (rand() < wallRate) { grid[r][c] = -1; grid[n - 1 - r][n - 1 - c] = -1; }
    }
    const bulbs = Array.from({ length: n }, () => Array(n).fill(false));
    const lit = Array.from({ length: n }, () => Array(n).fill(false));
    for (const i of shuffle(rand, Array.from({ length: n * n }, (_, k) => k))) {
      const r = Math.floor(i / n), c = i % n;
      if (grid[r][c] !== null || lit[r][c]) continue;
      bulbs[r][c] = true; lit[r][c] = true;
      for (const [dr, dc] of DIRS) {
        let nr = r + dr, nc = c + dc;
        while (grid[nr]?.[nc] === null) { lit[nr][nc] = true; nr += dr; nc += dc; }
      }
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (grid[r][c] === null) continue;
      grid[r][c] = DIRS.filter(([dr, dc]) => bulbs[r + dr]?.[c + dc]).length;
    }
    if (countLightUpSolutions(grid, 2) !== 1) continue;
    // remove clues while the answer stays unique; higher levels strip more
    const keepShare = Math.max(0.15, 0.55 - level * 0.025);
    const walls = shuffle(rand, Array.from({ length: n * n }, (_, k) => k).filter((i) => grid[Math.floor(i / n)][i % n] !== null));
    const minKeep = Math.round(walls.length * keepShare);
    let numbered = walls.length;
    for (const i of walls) {
      if (numbered <= minKeep) break;
      const r = Math.floor(i / n), c = i % n;
      const was = grid[r][c];
      grid[r][c] = -1;
      if (countLightUpSolutions(grid, 2) === 1) numbered--;
      else grid[r][c] = was;
    }
    return { size: n, grid, solution: bulbs };
  }
  throw new Error('light up forge failed');
}
