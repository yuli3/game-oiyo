import { describe, expect, it } from "vitest";
import {
  SPIRITS,
  WORLD,
  generateTallGrassZones,
  generateTrees,
  mulberry32,
  tallGrassZoneAt,
  type Vec2,
} from "./spirit-vale";
import { createBattle, resolveTurn, skillsFor } from "./spirit-vale-battle";
import { grownSpirit } from "./spirit-vale-evolution";
import {
  VALLEY_GRID_SIZE,
  buildValleyGrid,
  cellOf,
  gridKeyAction,
  nearestThicket,
  searchCell,
  stepOnGrid,
  type GridDirection,
  type ValleyCell,
} from "./spirit-vale-grid";
import { dailyValleySeed } from "./spirit-vale-save";

function valley(seed: number) {
  const zones = generateTallGrassZones(seed);
  const trees = generateTrees(seed, zones);
  return { zones, trees, grid: buildValleyGrid(zones, trees) };
}

const SEEDS = [7, 4242, 913_377, dailyValleySeed("2026-12-07"), dailyValleySeed("2027-01-01"), dailyValleySeed("2026-06-15")];
const KEYS: Record<GridDirection, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };

/**
 * A keyboard-only player: breadth-first over arrow-key presses, reading only
 * what the grid tells a screen reader (each cell's kind), until a thicket.
 * Returns the keys pressed and where the wanderer stands.
 */
function walkToThicket(v: ReturnType<typeof valley>): { keys: string[]; at: Vec2; cell: ValleyCell } | null {
  const start = { x: 0, z: 0 };
  const seen = new Set<string>([`${cellOf(start).row},${cellOf(start).col}`]);
  const queue: { at: Vec2; keys: string[] }[] = [{ at: start, keys: [] }];
  while (queue.length) {
    const { at, keys } = queue.shift()!;
    for (const key of ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"]) {
      const action = gridKeyAction(key);
      if (!action || action.type !== "move") continue;
      const step = stepOnGrid(at, action.dir, v.grid, v.trees);
      if (!step.moved) continue;
      const id = `${step.cell.row},${step.cell.col}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const next = { at: step.to, keys: [...keys, key] };
      if (step.cell.kind === "thicket") return { ...next, cell: step.cell };
      queue.push(next);
    }
  }
  return null;
}

describe("spirit vale keyboard grid", () => {
  it("names every cell: one spawn clearing, thickets where the zones are, rim outside the walk limit", () => {
    for (const seed of SEEDS) {
      const { zones, grid } = valley(seed);
      expect(grid).toHaveLength(VALLEY_GRID_SIZE);
      for (const row of grid) expect(row).toHaveLength(VALLEY_GRID_SIZE);
      const cells = grid.flat();
      expect(cells.filter((c) => c.kind === "clearing")).toHaveLength(1);
      expect(cells.find((c) => c.kind === "clearing")?.anchor).toEqual({ x: 0, z: 0 });
      // Every thicket in the 3D valley shows up on the grid.
      for (const zone of zones) {
        const c = cellOf(zone);
        expect(grid[c.row][c.col].kind).toBe("thicket");
      }
      // A thicket cell's anchor stands inside its thicket, so the walk's own rule agrees it is grass.
      for (const cell of cells.filter((c) => c.kind === "thicket")) {
        expect(tallGrassZoneAt(cell.anchor.x, cell.anchor.z, zones)).not.toBeNull();
      }
      // Corners are the rim; the clearing's neighbours are not.
      expect(grid[0][0].kind).toBe("rim");
      expect(cells.filter((c) => c.kind === "meadow" || c.kind === "woods").length).toBeGreaterThan(100);
    }
  });

  it("maps arrows to steps and Enter/Space to the cell's action, and ignores other keys", () => {
    expect(gridKeyAction("ArrowUp")).toEqual({ type: "move", dir: "up" });
    expect(gridKeyAction("ArrowLeft")).toEqual({ type: "move", dir: "left" });
    expect(gridKeyAction("Enter")).toEqual({ type: "act" });
    expect(gridKeyAction(" ")).toEqual({ type: "act" });
    expect(gridKeyAction("w")).toBeNull();
    expect(gridKeyAction("Tab")).toBeNull();
  });

  it("a keyboard-only player reaches a thicket from the spawn and Enter starts an encounter", () => {
    for (const seed of SEEDS) {
      const v = valley(seed);
      const path = walkToThicket(v);
      expect(path, `seed ${seed}`).not.toBeNull();
      expect(path!.keys.length).toBeLessThanOrEqual(14);
      // The wanderer really stands in tall grass, by the same test the free walk uses.
      expect(tallGrassZoneAt(path!.at.x, path!.at.z, v.zones)).not.toBeNull();
      const act = gridKeyAction("Enter");
      expect(act).toEqual({ type: "act" });
      const spirit = searchCell(path!.cell, v.zones, mulberry32(seed ^ 0xbeef));
      expect(spirit).not.toBeNull();
      expect(SPIRITS.some((s) => s.id === spirit!.id)).toBe(true);
    }
  });

  it("every thicket is reachable by arrow keys alone", () => {
    for (const seed of SEEDS) {
      const v = valley(seed);
      const reached = new Set<string>();
      const start = { x: 0, z: 0 };
      const queue: Vec2[] = [start];
      reached.add(`${cellOf(start).row},${cellOf(start).col}`);
      while (queue.length) {
        const at = queue.shift()!;
        for (const dir of ["up", "down", "left", "right"] as GridDirection[]) {
          const step = stepOnGrid(at, dir, v.grid, v.trees);
          if (!step.moved) continue;
          const id = `${step.cell.row},${step.cell.col}`;
          if (reached.has(id)) continue;
          reached.add(id);
          queue.push(step.to);
        }
      }
      for (const cell of v.grid.flat().filter((c) => c.kind === "thicket")) {
        expect(reached.has(`${cell.row},${cell.col}`), `seed ${seed} thicket ${cell.row},${cell.col}`).toBe(true);
      }
    }
  });

  it("steps go through resolveMovement: off the trunks, inside the valley, never onto the rim", () => {
    const v = valley(SEEDS[0]);
    const minDist = WORLD.playerRadius + WORLD.treeRadius;
    for (const cell of v.grid.flat()) {
      if (cell.kind === "rim") continue;
      for (const dir of ["up", "down", "left", "right"] as GridDirection[]) {
        const step = stepOnGrid(cell.anchor, dir, v.grid, v.trees);
        if (!step.moved) continue;
        expect(step.cell.kind).not.toBe("rim");
        expect(Math.hypot(step.to.x, step.to.z)).toBeLessThanOrEqual(WORLD.size - 4 + 1e-9);
        for (const tree of v.trees) {
          expect(Math.hypot(step.to.x - tree.x, step.to.z - tree.z)).toBeGreaterThanOrEqual(minDist * tree.scale * 0.999 - 1e-6);
        }
      }
    }
    // The rim refuses the step and says why.
    const edge = v.grid.flat().find((c) => c.kind !== "rim" && v.grid[c.row - 1]?.[c.col]?.kind === "rim")!;
    expect(stepOnGrid(edge.anchor, "up", v.grid, v.trees)).toEqual({ moved: false, reason: "rim" });
  });

  it("Enter outside a thicket finds nothing, and the hint points at the nearest thicket", () => {
    const v = valley(SEEDS[0]);
    const clearing = v.grid.flat().find((c) => c.kind === "clearing")!;
    expect(searchCell(clearing, v.zones, mulberry32(1))).toBeNull();
    const near = nearestThicket(v.grid, clearing.row, clearing.col);
    expect(near).not.toBeNull();
    expect(v.grid[clearing.row + near!.rows][clearing.col + near!.cols].kind).toBe("thicket");
  });
});

/**
 * The loss screen, reachable on purpose for a browser smoke (no cheat in the
 * shipped game): with a one-spirit collection and a dated valley link, the
 * valley's random stream is fixed, so the same keys always end in a loss.
 * The component seeds its battle stream with mulberry32(seed ^ 0xbeef), moves
 * on the grid without drawing from it, then draws the spirit and every turn.
 */
const LOSS_SMOKE = {
  day: "2026-12-07",
  collection: ["sproutle"],
} as const;

describe("spirit vale loss smoke recipe", () => {
  it("one sproutle, the 2026-12-07 valley, the keyboard path, then the first skill until the end: a loss", () => {
    const seed = dailyValleySeed(LOSS_SMOKE.day);
    const v = valley(seed);
    const path = walkToThicket(v)!;
    const rng = mulberry32(seed ^ 0xbeef);
    const wild = searchCell(path.cell, v.zones, rng)!;
    const mine = SPIRITS.find((s) => s.id === LOSS_SMOKE.collection[0])!;
    let state = createBattle(wild, grownSpirit(mine, 1), 1, 1);
    let presses = 0;
    while (state.phase === "active" && presses < 40) {
      state = resolveTurn(state, { type: "skill", skillId: skillsFor(mine, 1)[0].id }, rng);
      presses += 1;
    }
    // Printed so the smoke steps in the PR can quote the exact keys.
    console.info(`loss smoke: keys ${path.keys.join(" ")} | wild ${wild.id} (${wild.element}) | presses ${presses} | ${state.phase}`);
    expect(state.phase).toBe("lost");
    // The exact steps quoted for the 375 px smoke: ArrowUp, Enter, then the first skill four times.
    expect(path.keys).toEqual(["ArrowUp"]);
    expect(wild.id).toBe("chromape");
    expect(presses).toBe(4);
  });
});
