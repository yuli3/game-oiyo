import {
  WORLD,
  resolveMovement,
  rollSpirit,
  type ElementId,
  type Spirit,
  type TallGrassZone,
  type TreeInstance,
  type Vec2,
} from "./spirit-vale";

/* ────────────────────────────────────────────────────────────────────────────
 * The valley as cells, for keyboard and screen-reader play (2026-12-07).
 *
 * The 3D valley is continuous, but nothing in it needs finer than a few metres:
 * a thicket is 6-10 m across, trees are scenery that only push the wanderer
 * aside. So the walkable square is cut into 15 x 15 cells of about 15 m, each
 * named by what is there (the spawn clearing, a thicket of one element, open
 * meadow, woods, or the rim you cannot climb). A visually hidden role="grid"
 * shows these cells; arrow keys walk the wanderer one cell through the same
 * resolveMovement rule the stick and the keys use, and Enter searches a
 * thicket, which draws the thicket's spirit through the same rollSpirit.
 * Pure and deterministic, so the keyboard path is tested without a browser.
 * ────────────────────────────────────────────────────────────────────────── */

export const VALLEY_GRID_SIZE = 15;
/** Metres per cell side. */
export const VALLEY_CELL = (WORLD.size * 2) / VALLEY_GRID_SIZE;
/** Same limit as resolveMovement: past it the wanderer is pushed back. */
const WALK_LIMIT = WORLD.size - 4;
/** Trees in one cell from which it reads as woods rather than open meadow. */
const WOODS_TREES = 9;

export type ValleyCellKind = "clearing" | "thicket" | "meadow" | "woods" | "rim";

export interface ValleyCell {
  row: number;
  col: number;
  kind: ValleyCellKind;
  /** The thicket's element, for a thicket cell. */
  element: ElementId | null;
  /** Index into the zones array, for a thicket cell. */
  zone: number | null;
  /** Where a keyboard step into this cell aims: the centre, or the thicket inside it. */
  anchor: Vec2;
}

export type GridDirection = "up" | "down" | "left" | "right";

const STEP: Record<GridDirection, { row: number; col: number }> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

export function cellCenter(row: number, col: number): Vec2 {
  return { x: -WORLD.size + (col + 0.5) * VALLEY_CELL, z: -WORLD.size + (row + 0.5) * VALLEY_CELL };
}

/** The cell a world position falls in (row grows with z, the screen's "down"). */
export function cellOf(p: Vec2): { row: number; col: number } {
  const clamp = (v: number) => Math.min(VALLEY_GRID_SIZE - 1, Math.max(0, Math.floor(v)));
  return { row: clamp((p.z + WORLD.size) / VALLEY_CELL), col: clamp((p.x + WORLD.size) / VALLEY_CELL) };
}

function inCell(p: Vec2, row: number, col: number): boolean {
  const c = cellOf(p);
  return c.row === row && c.col === col;
}

/** Name every cell of a seeded valley. */
export function buildValleyGrid(zones: TallGrassZone[], trees: TreeInstance[]): ValleyCell[][] {
  const treeCount = Array.from({ length: VALLEY_GRID_SIZE * VALLEY_GRID_SIZE }, () => 0);
  for (const tree of trees) {
    const c = cellOf(tree);
    treeCount[c.row * VALLEY_GRID_SIZE + c.col] += 1;
  }
  const spawn = cellOf({ x: 0, z: 0 });
  const rows: ValleyCell[][] = [];
  for (let row = 0; row < VALLEY_GRID_SIZE; row += 1) {
    const cells: ValleyCell[] = [];
    for (let col = 0; col < VALLEY_GRID_SIZE; col += 1) {
      const center = cellCenter(row, col);
      const base = { row, col, element: null, zone: null, anchor: center };
      if (Math.hypot(center.x, center.z) > WALK_LIMIT) {
        cells.push({ ...base, kind: "rim" });
        continue;
      }
      if (row === spawn.row && col === spawn.col) {
        cells.push({ ...base, kind: "clearing", anchor: { x: 0, z: 0 } });
        continue;
      }
      // A thicket owns the cell its middle sits in, and any cell whose centre it covers.
      const zone = zones.findIndex(
        (z) => inCell(z, row, col) || Math.hypot(center.x - z.x, center.z - z.z) < z.radius,
      );
      if (zone >= 0) {
        const z = zones[zone];
        const centreInside = Math.hypot(center.x - z.x, center.z - z.z) < z.radius;
        cells.push({ ...base, kind: "thicket", element: z.element, zone, anchor: centreInside ? center : { x: z.x, z: z.z } });
        continue;
      }
      cells.push({ ...base, kind: treeCount[row * VALLEY_GRID_SIZE + col] >= WOODS_TREES ? "woods" : "meadow" });
    }
    rows.push(cells);
  }
  return rows;
}

/** Arrow keys walk; Enter and Space act on the cell. Anything else is not the grid's. */
export function gridKeyAction(key: string): { type: "move"; dir: GridDirection } | { type: "act" } | null {
  switch (key) {
    case "ArrowUp":
      return { type: "move", dir: "up" };
    case "ArrowDown":
      return { type: "move", dir: "down" };
    case "ArrowLeft":
      return { type: "move", dir: "left" };
    case "ArrowRight":
      return { type: "move", dir: "right" };
    case "Enter":
    case " ":
      return { type: "act" };
    default:
      return null;
  }
}

export type GridStep = { moved: true; to: Vec2; cell: ValleyCell } | { moved: false; reason: "rim" };

/**
 * One keyboard step: aim at the neighbouring cell's anchor and let
 * resolveMovement place the wanderer, exactly as a walk would (pushed off trunks,
 * held inside the valley). The rim and the edge of the map refuse the step.
 */
export function stepOnGrid(from: Vec2, dir: GridDirection, grid: ValleyCell[][], trees: TreeInstance[]): GridStep {
  const here = cellOf(from);
  const row = here.row + STEP[dir].row;
  const col = here.col + STEP[dir].col;
  const target = grid[row]?.[col];
  if (!target || target.kind === "rim") return { moved: false, reason: "rim" };
  let to = resolveMovement(from, { x: target.anchor.x - from.x, z: target.anchor.z - from.z }, trees);
  // resolveMovement pushes off one trunk per pass; the free walk settles over
  // the next frames, a single long step settles here the same way.
  for (let i = 0; i < 8; i += 1) to = resolveMovement(to, { x: 0, z: 0 }, trees);
  const landed = cellOf(to);
  return { moved: true, to, cell: grid[landed.row][landed.col] };
}

/** Enter on a thicket: search the grass until its spirit shows itself. Null elsewhere. */
export function searchCell(cell: ValleyCell, zones: TallGrassZone[], roll: () => number): Spirit | null {
  if (cell.kind !== "thicket" || cell.zone === null) return null;
  const zone = zones[cell.zone];
  return zone ? rollSpirit(zone, roll) : null;
}

/** The closest thicket in cell steps (rows down, cols right), for the spoken hint. */
export function nearestThicket(grid: ValleyCell[][], row: number, col: number): { rows: number; cols: number; element: ElementId } | null {
  let best: { rows: number; cols: number; element: ElementId } | null = null;
  let bestDistance = Infinity;
  for (const cells of grid) {
    for (const cell of cells) {
      if (cell.kind !== "thicket" || !cell.element) continue;
      const d = Math.abs(cell.row - row) + Math.abs(cell.col - col);
      if (d > 0 && d < bestDistance) {
        bestDistance = d;
        best = { rows: cell.row - row, cols: cell.col - col, element: cell.element };
      }
    }
  }
  return best;
}
