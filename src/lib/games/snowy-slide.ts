// WHY 2026-12-19: Art-First 게임 파이프라인 1호 'Snowy Slide(눈송이 빙판 슬라이드)'의
// 7x7 빙판 슬라이드 퍼즐 코어 엔진. 바위 스토퍼·깨지는 얇은 얼음·방향 부스트·물 빠짐·
// 경로 미리보기·1수 되돌리기(Undo)·BFS 최단 해법 검증을 순수 함수로 분리했어요.

import { mixSeed } from "./stage-variety";

export const SNOWY_BOARD_SIZE = 7;

export type SnowyDir = "up" | "down" | "left" | "right";

export type SnowyTile =
  | "ice"
  | "rock"
  | "water"
  | "cracked"
  | "goal"
  | "boost-up"
  | "boost-down"
  | "boost-left"
  | "boost-right";

export interface GridPos {
  row: number;
  col: number;
}

export interface SnowyStageDef {
  id: number;
  nameKo: string;
  nameEn: string;
  par: number;
  layout: readonly string[]; // 7 strings of length 7
}

export interface SnowySlideStep {
  path: GridPos[];
  shattered: GridPos[];
  outcome: "stopped" | "goal" | "water" | "blocked";
  hitRockAt: GridPos | null;
}

export interface SnowySnapshot {
  bear: GridPos;
  grid: SnowyTile[][];
  moves: number;
  status: "playing" | "cleared" | "splashed";
}

export interface SnowySlideState extends SnowySnapshot {
  stageIndex: number;
  par: number;
  /** The board this play started from (rolled fresh per play), so a retry replays the same one. */
  layout: readonly string[];
  history: SnowySnapshot[];
  lastStep: SnowySlideStep | null;
  lastDir: SnowyDir;
}

export const DIR_DELTA: Record<SnowyDir, GridPos> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

const CHAR_TO_TILE: Record<string, SnowyTile> = {
  ".": "ice",
  S: "ice",
  "#": "rock",
  X: "water",
  C: "cracked",
  G: "goal",
  "^": "boost-up",
  v: "boost-down",
  "<": "boost-left",
  ">": "boost-right",
};

function boostDirOf(tile: SnowyTile): SnowyDir | null {
  if (tile === "boost-up") return "up";
  if (tile === "boost-down") return "down";
  if (tile === "boost-left") return "left";
  if (tile === "boost-right") return "right";
  return null;
}

// 10 handcrafted 7x7 glacier stages; every stage is BFS-verified solvable in snowy-slide.test.ts.
const HAND_STAGES: readonly SnowyStageDef[] = [
  {
    id: 1,
    nameKo: "첫 미끄러짐",
    nameEn: "First Glide",
    par: 2,
    layout: [
      "#######",
      "#S...##",
      "#.....#",
      "#.....#",
      "#...G.#",
      "#....##",
      "#######",
    ],
  },
  {
    id: 2,
    nameKo: "바위 코너링",
    nameEn: "Boulder Corner",
    par: 2,
    layout: [
      "#######",
      "#S..#.#",
      "#.....#",
      "###...#",
      "#....##",
      "#..G..#",
      "#######",
    ],
  },
  {
    id: 3,
    nameKo: "빙판 지그재그",
    nameEn: "Glacier Zigzag",
    par: 2,
    layout: [
      "#######",
      "#S...##",
      "###...#",
      "#....##",
      "##....#",
      "#.#.G.#",
      "#######",
    ],
  },
  {
    id: 4,
    nameKo: "얇은 얼음 주의",
    nameEn: "Thin Ice Ahead",
    par: 5,
    layout: [
      "#######",
      "#S.C.##",
      "##....#",
      "#.....#",
      "##...##",
      "#G..#.#",
      "#######",
    ],
  },
  {
    id: 5,
    nameKo: "북극해 틈새",
    nameEn: "Arctic Gap",
    par: 4,
    layout: [
      "#######",
      "#S..#.#",
      "#..X..#",
      "#.....#",
      "##....#",
      "#..G..#",
      "#######",
    ],
  },
  {
    id: 6,
    nameKo: "화살표 부스트",
    nameEn: "Chevron Boost",
    par: 3,
    layout: [
      "#######",
      "#S..v.#",
      "###...#",
      "#.....#",
      "#..G.<#",
      "#.....#",
      "#######",
    ],
  },
  {
    id: 7,
    nameKo: "깨지는 다리",
    nameEn: "Cracking Bridge",
    par: 3,
    layout: [
      "#######",
      "#S.C.##",
      "###...#",
      "#..C..#",
      "#X...##",
      "#.#G..#",
      "#######",
    ],
  },
  {
    id: 8,
    nameKo: "회오리 빙판",
    nameEn: "Ice Vortex",
    par: 2,
    layout: [
      "#######",
      "#S...v#",
      "###...#",
      "#..>..#",
      "#..#..#",
      "#G.^.<#",
      "#######",
    ],
  },
  {
    id: 9,
    nameKo: "얼음 미로",
    nameEn: "Frost Labyrinth",
    par: 3,
    layout: [
      "#######",
      "#S..#.#",
      "###...#",
      "#...C##",
      "##..X.#",
      "#G..#.#",
      "#######",
    ],
  },
  {
    id: 10,
    nameKo: "황금 물고기 사냥",
    nameEn: "Golden Fish Run",
    par: 4,
    layout: [
      "#######",
      "#S.C.v#",
      "###...#",
      "#..#..#",
      "#..CC##",
      "#.G...#",
      "#######",
    ],
  },
];

export function cloneGrid(grid: readonly (readonly SnowyTile[])[]): SnowyTile[][] {
  return grid.map((row) => [...row]);
}

export function createSnowySlideState(stageIndex = 0, variant = 0): SnowySlideState {
  const safeIdx = ((stageIndex % SNOWY_STAGES.length) + SNOWY_STAGES.length) % SNOWY_STAGES.length;
  const stage = snowyStageDef(safeIdx, variant);
  return snowyStateFrom(safeIdx, stage.layout, stage.par);
}

/** A fresh start on a given board (retry keeps the board, a new play rolls a new one). */
export function snowyStateFrom(stageIndex: number, layout: readonly string[], par: number): SnowySlideState {
  const safeIdx = stageIndex;
  const stage = { layout, par };
  const grid: SnowyTile[][] = [];
  let bear: GridPos = { row: 1, col: 1 };

  for (let r = 0; r < SNOWY_BOARD_SIZE; r++) {
    const rowStr = stage.layout[r] ?? "#######";
    const row: SnowyTile[] = [];
    for (let c = 0; c < SNOWY_BOARD_SIZE; c++) {
      const ch = rowStr[c] ?? "#";
      if (ch === "S") bear = { row: r, col: c };
      row.push(CHAR_TO_TILE[ch] ?? "ice");
    }
    grid.push(row);
  }

  return {
    stageIndex: safeIdx,
    par: stage.par,
    layout: stage.layout,
    bear,
    grid,
    moves: 0,
    status: "playing",
    history: [],
    lastStep: null,
    lastDir: "right",
  };
}

export function simulateSlide(
  grid: readonly (readonly SnowyTile[])[],
  start: GridPos,
  dir: SnowyDir,
): { nextGrid: SnowyTile[][]; end: GridPos; step: SnowySlideStep } {
  const nextGrid = cloneGrid(grid);
  let curRow = start.row;
  let curCol = start.col;
  let curDir = dir;

  const path: GridPos[] = [{ row: curRow, col: curCol }];
  const shattered: GridPos[] = [];
  const visitedBoosts = new Set<string>();
  let steps = 0;

  while (steps < 64) {
    steps += 1;
    const d = DIR_DELTA[curDir];
    const nr = curRow + d.row;
    const nc = curCol + d.col;

    // Sliding off the 7x7 glacier drops into the surrounding arctic sea.
    if (nr < 0 || nr >= SNOWY_BOARD_SIZE || nc < 0 || nc >= SNOWY_BOARD_SIZE) {
      if (nextGrid[curRow][curCol] === "cracked") {
        nextGrid[curRow][curCol] = "water";
        shattered.push({ row: curRow, col: curCol });
      }
      return {
        nextGrid,
        end: { row: curRow, col: curCol },
        step: { path, shattered, outcome: "water", hitRockAt: null },
      };
    }

    const nextTile = nextGrid[nr][nc];
    if (nextTile === "rock") {
      return {
        nextGrid,
        end: { row: curRow, col: curCol },
        step: {
          path,
          shattered,
          outcome: path.length > 1 ? "stopped" : "blocked",
          hitRockAt: { row: nr, col: nc },
        },
      };
    }

    // Leaving a cracked ice tile shatters it into an open water hole behind the bear.
    if (nextGrid[curRow][curCol] === "cracked") {
      nextGrid[curRow][curCol] = "water";
      shattered.push({ row: curRow, col: curCol });
    }

    curRow = nr;
    curCol = nc;
    path.push({ row: curRow, col: curCol });

    if (nextTile === "water") {
      return {
        nextGrid,
        end: { row: curRow, col: curCol },
        step: { path, shattered, outcome: "water", hitRockAt: null },
      };
    }

    if (nextTile === "goal") {
      return {
        nextGrid,
        end: { row: curRow, col: curCol },
        step: { path, shattered, outcome: "goal", hitRockAt: null },
      };
    }

    const redirect = boostDirOf(nextTile);
    if (redirect) {
      const key = `${curRow},${curCol},${redirect}`;
      if (visitedBoosts.has(key)) {
        return {
          nextGrid,
          end: { row: curRow, col: curCol },
          step: { path, shattered, outcome: "stopped", hitRockAt: null },
        };
      }
      visitedBoosts.add(key);
      curDir = redirect;
    }
  }

  return {
    nextGrid,
    end: { row: curRow, col: curCol },
    step: { path, shattered, outcome: "stopped", hitRockAt: null },
  };
}

export function previewSlidePath(state: SnowySlideState, dir: SnowyDir): SnowySlideStep {
  return simulateSlide(state.grid, state.bear, dir).step;
}

export function applySnowySlide(state: SnowySlideState, dir: SnowyDir): SnowySlideState {
  if (state.status !== "playing") return state;
  const { nextGrid, end, step } = simulateSlide(state.grid, state.bear, dir);
  if (step.outcome === "blocked") {
    return { ...state, lastDir: dir, lastStep: step };
  }

  const prevSnap: SnowySnapshot = {
    bear: { ...state.bear },
    grid: cloneGrid(state.grid),
    moves: state.moves,
    status: state.status,
  };

  const nextStatus = step.outcome === "goal" ? "cleared" : step.outcome === "water" ? "splashed" : "playing";

  return {
    ...state,
    bear: end,
    grid: nextGrid,
    moves: state.moves + 1,
    status: nextStatus,
    history: [...state.history, prevSnap],
    lastStep: step,
    lastDir: dir,
  };
}

export function undoSnowySlide(state: SnowySlideState): SnowySlideState {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  return {
    ...state,
    bear: { ...prev.bear },
    grid: cloneGrid(prev.grid),
    moves: prev.moves,
    status: prev.status,
    history: state.history.slice(0, -1),
    lastStep: null,
  };
}

export function computeSnowyStars(moves: number, par: number): 1 | 2 | 3 {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

export function solveSnowyStageBfs(stageIndex: number, maxDepth = 12): number | null {
  return solveSnowyLayout(SNOWY_STAGES[stageIndex].layout, maxDepth);
}

export function solveSnowyLayout(layout: readonly string[], maxDepth = 12): number | null {
  const initial = snowyStateFrom(0, layout, 0);
  const encode = (s: SnowySlideState) =>
    `${s.bear.row},${s.bear.col}|${s.grid.map((row) => row.join(",")).join(";")}`;

  const visited = new Set<string>([encode(initial)]);
  const queue: Array<{ state: SnowySlideState; depth: number }> = [{ state: initial, depth: 0 }];
  const dirs: readonly SnowyDir[] = ["up", "down", "left", "right"];

  while (queue.length > 0) {
    const { state, depth } = queue.shift()!;
    if (depth >= maxDepth) continue;
    for (const dir of dirs) {
      const next = applySnowySlide(state, dir);
      if (next.moves === state.moves) continue;
      if (next.status === "cleared") return depth + 1;
      if (next.status === "splashed") continue;
      const key = encode(next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: next, depth: depth + 1 });
      }
    }
  }
  return null;
}

export function runSnowySlideAudit(): {
  totalStages: number;
  solvableStages: number;
  shortestMoves: Array<{ id: number; par: number; optimal: number | null }>;
} {
  const shortestMoves = SNOWY_STAGES.map((stage, idx) => ({
    id: stage.id,
    par: stage.par,
    optimal: solveSnowyStageBfs(idx, 12),
  }));
  const solvableStages = shortestMoves.filter((s) => s.optimal !== null).length;
  return { totalStages: SNOWY_STAGES.length, solvableStages, shortestMoves };
}

// ---------------------------------------------------------------------------
// 30 stages, a new board every play (세운 2026-12-26: "계속 랜덤하게, 점점 어렵게").
// Stages 1-10 are the hand-made boards, turned or mirrored at random each play (the solution
// turns with them, so par holds). Stages 11-30 are rolled from scratch: more rocks, then thin
// ice, then boosts, then water holes, and the shortest solution grows from 3 to 8 slides.

export const SNOWY_HAND_COUNT = HAND_STAGES.length;
export const SNOWY_STAGE_COUNT = 30;

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TURN: Record<string, string> = { "^": ">", ">": "v", v: "<", "<": "^" };
const MIRROR: Record<string, string> = { "<": ">", ">": "<" };

/** One of the 8 symmetries of the square board (0 = as drawn); boost arrows turn with the board. */
export function transformLayout(layout: readonly string[], k: number): string[] {
  const n = SNOWY_BOARD_SIZE;
  let g = layout.map((row) => row.split(""));
  for (let r = 0; r < (k & 3); r++) g = g.map((_, i) => g.map((row) => TURN[row[i]] ?? row[i]).reverse());
  if (k & 4) g = g.map((row) => row.map((ch) => MIRROR[ch] ?? ch).reverse());
  return g.slice(0, n).map((row) => row.join(""));
}

/** Shortest-solution window for a rolled stage (index 10-29). */
export function snowyMoveWindow(stageIndex: number): [number, number] {
  const lo = Math.min(7, 3 + Math.floor((stageIndex - SNOWY_HAND_COUNT) / 4));
  return [lo, lo + 1];
}

export function rollSnowyLayout(stageIndex: number, seed: number): SnowyStageDef | null {
  const lv = stageIndex - SNOWY_HAND_COUNT; // 0..19
  const [lo, hi] = snowyMoveWindow(stageIndex);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry(seed * 7919 + attempt * 104729 + stageIndex * 31);
    const g: string[][] = Array.from({ length: SNOWY_BOARD_SIZE }, (_, r) =>
      Array.from({ length: SNOWY_BOARD_SIZE }, (_, c) => (r === 0 || c === 0 || r === SNOWY_BOARD_SIZE - 1 || c === SNOWY_BOARD_SIZE - 1 ? "#" : ".")),
    );
    const cells: Array<[number, number]> = [];
    for (let r = 1; r < SNOWY_BOARD_SIZE - 1; r++) for (let c = 1; c < SNOWY_BOARD_SIZE - 1; c++) cells.push([r, c]);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const take = () => cells.pop()!;
    const [sr, sc] = take();
    g[sr][sc] = "S";
    const [gr, gc] = take();
    g[gr][gc] = "G";
    const rocks = 3 + Math.floor(rng() * 4);
    for (let i = 0; i < rocks; i++) { const [r, c] = take(); g[r][c] = "#"; }
    // a gap in the outer wall lets a careless slide go into the sea
    if (lv >= 4 && rng() < 0.6) {
      const side = Math.floor(rng() * 4), at = 1 + Math.floor(rng() * (SNOWY_BOARD_SIZE - 2));
      const [r, c] = side === 0 ? [0, at] : side === 1 ? [SNOWY_BOARD_SIZE - 1, at] : side === 2 ? [at, 0] : [at, SNOWY_BOARD_SIZE - 1];
      g[r][c] = ".";
    }
    const cracked = lv >= 3 ? 1 + Math.floor(rng() * (1 + lv / 6)) : 0;
    for (let i = 0; i < cracked; i++) { const [r, c] = take(); g[r][c] = "C"; }
    const boosts = lv >= 7 ? Math.floor(rng() * (1 + lv / 7)) : 0;
    for (let i = 0; i < boosts; i++) { const [r, c] = take(); g[r][c] = "^>v<"[Math.floor(rng() * 4)]; }
    const holes = lv >= 11 ? 1 + Math.floor(rng() * 2) : 0;
    for (let i = 0; i < holes; i++) { const [r, c] = take(); g[r][c] = "X"; }
    const layout = g.map((row) => row.join(""));
    const best = solveSnowyLayout(layout, hi);
    if (best === null || best < lo) continue;
    return { id: stageIndex + 1, nameKo: `빙원 ${stageIndex + 1}`, nameEn: `Ice Field ${stageIndex + 1}`, par: best, layout };
  }
  return null;
}

function fixedRolled(stageIndex: number): SnowyStageDef {
  for (let seed = 1; seed < 200; seed++) {
    const d = rollSnowyLayout(stageIndex, 6100 + stageIndex * 53 + seed);
    if (d) return d;
  }
  throw new Error(`snowy-slide stage ${stageIndex + 1}: no board`);
}

export const SNOWY_STAGES: readonly SnowyStageDef[] = [
  ...HAND_STAGES,
  ...Array.from({ length: SNOWY_STAGE_COUNT - HAND_STAGES.length }, (_, i) => fixedRolled(HAND_STAGES.length + i)),
];

/** The board for one play: variant 0 is the fixed board, any other variant a fresh one. */
export function snowyStageDef(stageIndex: number, variant = 0): SnowyStageDef {
  const fixed = SNOWY_STAGES[stageIndex];
  if (!variant) return fixed;
  if (stageIndex < SNOWY_HAND_COUNT) return { ...fixed, layout: transformLayout(fixed.layout, variant % 8) };
  // long puzzles are rare on a 7x7 board: try a few seeds before falling back to the fixed board
  for (let k = 0; k < 6; k++) {
    const d = rollSnowyLayout(stageIndex, mixSeed(stageIndex * 977 + 13 + k * 7, variant));
    if (d) return d;
  }
  return fixed;
}
