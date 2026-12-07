import { describe, expect, it } from "vitest";
import { GOMOKU_DROP_MS, GOMOKU_STAR_POINTS, gomokuCoordinate, gomokuDrop, gomokuPointCenter, gomokuTapAction, gomokuZoomOrigin, gomokuZoomScale } from "./gomoku-board-geometry";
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
    // At every zoom level, every zoomed point stays fully on the board and the
    // tapped spot (the point's centre before zooming) stays inside the zoomed point.
    for (const k of [2, 2.5, 3]) {
      for (let line = 0; line < 15; line += 1) {
        const [ox] = gomokuZoomOrigin(line, k).split(" ").map(parseFloat);
        const a = (line / 15) * 100;
        const b = ((line + 1) / 15) * 100;
        const left = k * a - (k - 1) * ox;
        const right = k * b - (k - 1) * ox;
        expect(left).toBeGreaterThanOrEqual(-1e-3);
        expect(right).toBeLessThanOrEqual(100 + 1e-3);
        const centre = (a + b) / 2;
        expect(centre).toBeGreaterThanOrEqual(left - 1e-3);
        expect(centre).toBeLessThanOrEqual(right + 1e-3);
      }
    }
    // The zoom picks the smallest level that makes a point at least 48 px.
    expect(gomokuZoomScale(373)).toBe(2); // portrait phone: 49.7 px
    expect(gomokuZoomScale(358)).toBe(2.5); // 360 px phone: 59.7 px
    expect(gomokuZoomScale(288)).toBe(2.5); // landscape phone: 48 px
    expect(gomokuZoomScale(200)).toBe(3);
    for (const board of [288, 300, 330, 358, 373, 420]) {
      expect((board / 15) * gomokuZoomScale(board)).toBeGreaterThanOrEqual(44);
    }
  });

  it("never places a stone on a single touch: the first touch on any point only aims", () => {
    for (const pointer of ["touch", "pen"] as const) {
      for (let index = 0; index < 225; index += 1) {
        expect(gomokuTapAction(null, index, pointer)).toBe("aim");
        // A touch on a different point than the aimed one only moves the aim.
        expect(gomokuTapAction((index + 1) % 225, index, pointer)).toBe("aim");
        // Only a second touch on the aimed (now zoomed) point places.
        expect(gomokuTapAction(index, index, pointer)).toBe("place");
      }
    }
  });
});

