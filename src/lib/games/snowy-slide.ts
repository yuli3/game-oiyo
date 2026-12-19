// WHY 2026-12-19: Art-First 게임 파이프라인 1호 'Snowy Slide(눈송이 빙판 슬라이드)'의
// 7x7 빙판 슬라이드 퍼즐 코어 엔진. 바위 스토퍼·깨지는 얇은 얼음·방향 부스트·물 빠짐·
// 경로 미리보기·1수 되돌리기(Undo)·BFS 최단 해법 검증을 순수 함수로 분리했어요.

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
export const SNOWY_STAGES: readonly SnowyStageDef[] = [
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

export function createSnowySlideState(stageIndex = 0): SnowySlideState {
  const safeIdx = ((stageIndex % SNOWY_STAGES.length) + SNOWY_STAGES.length) % SNOWY_STAGES.length;
  const stage = SNOWY_STAGES[safeIdx];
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
  const initial = createSnowySlideState(stageIndex);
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
