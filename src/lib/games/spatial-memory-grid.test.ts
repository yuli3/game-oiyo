import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_SPATIAL_LEVEL,
  PLANETARIUM,
  SPATIAL_BEACON_COLORS,
  facingDepth,
  generateSequence,
  isSpatialGridKey,
  judgeStep,
  markerPositions,
  moveSpatialFocus,
  spatialDifficulty,
  spatialGridRows,
  yawToFace,
  type SpatialGridKey,
} from "./spatial-memory";
import { dailyRoundSeed } from "./spatial-memory-run";

const KEYS: SpatialGridKey[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"];

/** The shortest run of grid keys from one beacon to another, found by walking the real focus model. */
function keyPath(rows: number[][], from: number, to: number): SpatialGridKey[] | null {
  const seen = new Map<number, SpatialGridKey[]>([[from, []]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift()!;
    if (at === to) return seen.get(at)!;
    for (const key of KEYS) {
      const next = moveSpatialFocus(rows, at, key);
      if (!seen.has(next)) {
        seen.set(next, [...seen.get(at)!, key]);
        queue.push(next);
      }
    }
  }
  return null;
}

describe("Spatial Memory keyboard grid", () => {
  it("lays every beacon into the grid exactly once, rows read left to right", () => {
    for (let level = 1; level <= MAX_SPATIAL_LEVEL; level += 1) {
      const rows = spatialGridRows(level);
      const positions = markerPositions(level);
      const flat = rows.flat();
      expect([...flat].sort((a, b) => a - b)).toEqual(Array.from({ length: spatialDifficulty(level).markers }, (_, i) => i));
      for (const row of rows) {
        for (let i = 1; i < row.length; i += 1) expect(positions[row[i]].x).toBeGreaterThanOrEqual(positions[row[i - 1]].x);
      }
    }
  });

  it("moves with arrows, Home and End, and stops at the edges", () => {
    const rows = [[0, 1, 2], [3, 4, 5], [6, 7]];
    expect(moveSpatialFocus(rows, 0, "ArrowLeft")).toBe(0);
    expect(moveSpatialFocus(rows, 0, "ArrowUp")).toBe(0);
    expect(moveSpatialFocus(rows, 0, "ArrowRight")).toBe(1);
    expect(moveSpatialFocus(rows, 1, "ArrowDown")).toBe(4);
    expect(moveSpatialFocus(rows, 5, "ArrowDown")).toBe(7); // short last row clamps the column
    expect(moveSpatialFocus(rows, 7, "ArrowDown")).toBe(7);
    expect(moveSpatialFocus(rows, 4, "Home")).toBe(3);
    expect(moveSpatialFocus(rows, 3, "End")).toBe(5);
    expect(isSpatialGridKey("ArrowLeft")).toBe(true);
    expect(isSpatialGridKey("Enter")).toBe(false);
  });

  it("lets a keyboard-only player clear every level: arrows to each beacon, then Enter", () => {
    for (const day of ["2026-12-07", "2027-01-01"]) {
      for (let level = 1; level <= MAX_SPATIAL_LEVEL; level += 1) {
        const rows = spatialGridRows(level);
        const sequence = generateSequence(level, dailyRoundSeed(day, level));
        let focus = rows[0][0]; // roving tabindex starts on the first cell
        let result = "";
        let presses = 0;
        for (let step = 0; step < sequence.length; step += 1) {
          const path = keyPath(rows, focus, sequence[step]);
          expect(path).not.toBeNull();
          for (const key of path!) focus = moveSpatialFocus(rows, focus, key);
          presses += path!.length + 1;
          expect(focus).toBe(sequence[step]);
          result = judgeStep(sequence, step, focus); // Enter / Space on the focused cell
          if (step < sequence.length - 1) expect(result).toBe("correct");
        }
        expect(result).toBe("complete");
        // Never more than a handful of keys per beacon: the grid is near-square.
        expect(presses / sequence.length).toBeLessThanOrEqual(9);
      }
    }
  });

  it("turns the dome so a focused beacon behind the player comes to the front", () => {
    for (let level = 1; level <= MAX_SPATIAL_LEVEL; level += 1) {
      for (const position of markerPositions(level)) {
        const ring = Math.hypot(position.x, position.z);
        for (const current of [0, Math.PI * 3, -Math.PI * 5]) {
          const yaw = yawToFace(position, current);
          expect(facingDepth(position, yaw)).toBeCloseTo(ring, 6);
          expect(Math.abs(yaw - current)).toBeLessThanOrEqual(Math.PI + 1e-9);
        }
      }
    }
  });
});

describe("Spatial Memory art direction", () => {
  it("names one palette and shares it with the beacons", () => {
    expect(PLANETARIUM.name).toMatch(/planetarium/);
    expect(SPATIAL_BEACON_COLORS).toBe(PLANETARIUM.beacon);
  });

  it("keeps the HUD tokens in global.css equal to the palette object", () => {
    const css = readFileSync(join(process.cwd(), "src/styles/global.css"), "utf8");
    for (const key of ["ink", "glass", "brass", "star"] as const) {
      const match = new RegExp(`--color-planetarium-${key}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
      expect(match?.[1]?.toLowerCase()).toBe(PLANETARIUM[key]);
    }
  });
});

describe("Spatial Memory daily link", () => {
  it("puts the day in the share link and reads it back", async () => {
    const { dailyShareUrl, parseDailyLinkDay } = await import("./spatial-memory-run");
    expect(dailyShareUrl("https://game.oiyo.net/ko/spatial-memory/", "2026-12-07")).toBe("https://game.oiyo.net/ko/spatial-memory/?day=2026-12-07");
    expect(parseDailyLinkDay("?day=2026-12-07", "2026-12-08")).toBe("2026-12-07");
    expect(parseDailyLinkDay("?day=2026-12-08", "2026-12-07")).toBe("2026-12-08"); // a friend a time zone ahead
    expect(parseDailyLinkDay("?day=2026-12-10", "2026-12-07")).toBeNull();
    expect(parseDailyLinkDay("?day=2026-02-31", "2026-12-07")).toBeNull();
    expect(parseDailyLinkDay("?day=nope", "2026-12-07")).toBeNull();
    expect(parseDailyLinkDay("", "2026-12-07")).toBeNull();
  });
});
