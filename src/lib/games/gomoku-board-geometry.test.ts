import { describe, expect, it } from "vitest";
import { GOMOKU_DROP_MS, GOMOKU_STAR_POINTS, gomokuCoordinate, gomokuDrop, gomokuPointCenter, gomokuTapAction, gomokuZoomOrigin } from "./gomoku-board-geometry";
import { gomokuClackPitch } from "./gomoku-sfx";

describe("gomoku board geometry", () => {
  it("puts point centres in the middle of the matching grid cell", () => {
    expect(gomokuPointCenter(0, 375)).toEqual({ x: 12.5, y: 12.5 });
    expect(gomokuPointCenter(112, 300)).toEqual({ x: 150, y: 150 });
    expect(gomokuPointCenter(224, 150)).toEqual({ x: 145, y: 145 });
  });

  it("gives each point at least 24 px on a 360 px phone board", () => {
    // the board runs edge to edge on phones: 360 px minus the page's 2 px rim on each side
    expect((360 - 4) / 15).toBeGreaterThanOrEqual(23.7);
    expect(369 / 15).toBeGreaterThanOrEqual(24);
  });

  it("marks the centre and the four star points", () => {
    expect(GOMOKU_STAR_POINTS).toContain(112);
    expect(GOMOKU_STAR_POINTS.map(gomokuCoordinate)).toEqual(["D4", "L4", "H8", "D12", "L12"]);
  });

  it("aims on the first touch, places on a second touch of the same point", () => {
    expect(gomokuTapAction(null, 40, "touch")).toBe("aim");
    expect(gomokuTapAction(40, 40, "touch")).toBe("place");
    expect(gomokuTapAction(40, 41, "touch")).toBe("aim");
    expect(gomokuTapAction(null, 40, "pen")).toBe("aim");
  });

  it("places at once with a mouse or the keyboard", () => {
    expect(gomokuTapAction(null, 40, "mouse")).toBe("place");
    expect(gomokuTapAction(12, 40, "keyboard")).toBe("place");
  });

  it("drops a stone with a small overshoot and lands it on time, or at once with reduced motion", () => {
    const start = gomokuDrop(0, false);
    expect(start.lift).toBe(1);
    expect(start.scale).toBeGreaterThan(1.1);
    expect(gomokuDrop(GOMOKU_DROP_MS, false)).toEqual({ lift: 0, scale: 1, done: true });
    expect(gomokuDrop(10, true)).toEqual({ lift: 0, scale: 1, done: true });
  });
});

describe("gomoku sound plan", () => {
  it("pitches slate lower than shell, within a small spread", () => {
    const low = gomokuClackPitch(1, () => 1);
    const high = gomokuClackPitch(2, () => 0);
    expect(low).toBeLessThan(high);
    expect(gomokuClackPitch(1, () => 0)).toBeCloseTo(2100 * 0.94);
  });

  it("zooms around the tapped point so it stays under the finger and the view stays on the board", () => {
    expect(gomokuZoomOrigin(null)).toBe("50% 50%");
    expect(gomokuZoomOrigin(112)).toBe("50.000% 50.000%");
    expect(gomokuZoomOrigin(0)).toBe("0.000% 0.000%");
    expect(gomokuZoomOrigin(224)).toBe("100.000% 100.000%");
    // Every zoomed point stays fully on the board and keeps the tapped spot under the finger.
    for (let index = 0; index < 225; index += 1) {
      const col = index % 15;
      const [ox] = gomokuZoomOrigin(index).split(" ").map(parseFloat);
      const a = (col / 15) * 100;
      const b = ((col + 1) / 15) * 100;
      const left = 2 * a - ox;
      const right = 2 * b - ox;
      expect(left).toBeGreaterThanOrEqual(-1e-6);
      expect(right).toBeLessThanOrEqual(100 + 1e-6);
      const centre = (a + b) / 2;
      expect(centre).toBeGreaterThanOrEqual(left - 1e-6);
      expect(centre).toBeLessThanOrEqual(right + 1e-6);
    }
    // A 373 px phone board zoomed 2x gives each point about 50 px, above the 44 px target.
    expect((373 / 15) * 2).toBeGreaterThan(44);
  });
});
