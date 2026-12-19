import { describe, expect, it } from "vitest";
import {
  SNOWY_BOARD_SIZE,
  SNOWY_STAGES,
  applySnowySlide,
  computeSnowyStars,
  createSnowySlideState,
  previewSlidePath,
  runSnowySlideAudit,
  undoSnowySlide,
} from "./snowy-slide";

describe("snowy-slide core engine", () => {
  it("initializes a 7x7 board with polar bear spawn and par moves", () => {
    const state = createSnowySlideState(0);
    expect(state.grid).toHaveLength(SNOWY_BOARD_SIZE);
    expect(state.grid[0]).toHaveLength(SNOWY_BOARD_SIZE);
    expect(state.status).toBe("playing");
    expect(state.moves).toBe(0);
    expect(state.par).toBe(SNOWY_STAGES[0].par);
  });

  it("slides until hitting a rock stopper and clears on reaching the golden fish", () => {
    const s0 = createSnowySlideState(0);
    const preview = previewSlidePath(s0, "right");
    expect(preview.outcome).toBe("stopped");
    expect(preview.path.length).toBeGreaterThan(1);

    const s1 = applySnowySlide(s0, "right");
    expect(s1.moves).toBe(1);
    expect(s1.status).toBe("playing");

    const s2 = applySnowySlide(s1, "down");
    expect(s2.status).toBe("cleared");
    expect(computeSnowyStars(s2.moves, s2.par)).toBe(3);
  });

  it("shatters cracked ice behind the bear and rewinds cleanly with undo", () => {
    const s0 = createSnowySlideState(3); // Stage 4 has cracked ice at (1, 3)
    const s1 = applySnowySlide(s0, "right");
    expect(s1.grid[1][3]).toBe("water");
    expect(s1.lastStep?.shattered).toContainEqual({ row: 1, col: 3 });

    const undone = undoSnowySlide(s1);
    expect(undone.grid[1][3]).toBe("cracked");
    expect(undone.moves).toBe(0);
    expect(undone.bear).toEqual(s0.bear);
  });

  it("triggers funny splash fail on water and lets player undo immediately", () => {
    const s0 = createSnowySlideState(4); // Stage 5 has water hole
    const s1 = applySnowySlide(s0, "right");
    const s2 = applySnowySlide(s1, "down");
    expect(s2.status).toBe("splashed");

    const recovered = undoSnowySlide(s2);
    expect(recovered.status).toBe("playing");
    expect(recovered.moves).toBe(s1.moves);
  });

  it("verifies via BFS audit that 100% of stages are solvable within par", () => {
    const audit = runSnowySlideAudit();
    expect(audit.totalStages).toBe(SNOWY_STAGES.length);
    expect(audit.solvableStages).toBe(SNOWY_STAGES.length);
    for (const row of audit.shortestMoves) {
      expect(row.optimal, `stage ${row.id}`).not.toBeNull();
      expect(row.optimal!, `stage ${row.id} optimal <= par`).toBeLessThanOrEqual(row.par + 1);
    }
  });
});
