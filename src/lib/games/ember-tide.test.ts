import { describe, expect, it } from "vitest";
import {
  FIRE,
  MALLOW_IGNITES_AT,
  POWDER_SECONDS,
  addLog,
  burnFire,
  createFire,
  createMallow,
  createPomodoro,
  flameIntensity,
  formatClock,
  mallowStars,
  minutesLeft,
  parsePrefs,
  powderMix,
  resetPomodoro,
  setPomodoroLengths,
  simulateStone,
  stoneAt,
  swash,
  throwFromSwipe,
  tickPomodoro,
  toastLevel,
  toastMallow,
} from "./ember-tide";

describe("fire", () => {
  it("logs add fuel up to the cap", () => {
    let fire = createFire();
    for (let i = 0; i < 20; i++) fire = addLog(fire);
    expect(fire.fuel).toBe(FIRE.max);
    expect(fire.logs).toBe(20);
  });

  it("burns down slowly but never goes out", () => {
    let fire = addLog(addLog(createFire()));
    const before = fire.fuel;
    fire = burnFire(fire, 60);
    expect(fire.fuel).toBeLessThan(before);
    expect(before - fire.fuel).toBeLessThan(0.3);
    for (let i = 0; i < 1000; i++) fire = burnFire(fire, 60);
    expect(fire.fuel).toBe(FIRE.floor);
    expect(flameIntensity(fire.fuel)).toBeGreaterThan(0.5);
  });

  it("a full fire lasts several minutes", () => {
    expect(minutesLeft(FIRE.max)).toBeGreaterThan(4);
    expect(minutesLeft(FIRE.floor)).toBe(0);
  });
});

describe("marshmallow", () => {
  it("goes white → golden → charred → on fire", () => {
    let m = createMallow();
    const seen: string[] = [];
    for (let i = 0; i < 200; i++) {
      m = toastMallow(m, 0.1, 1);
      const level = toastLevel(m.toast);
      if (seen[seen.length - 1] !== level) seen.push(level);
    }
    expect(seen).toEqual(["raw", "warm", "golden", "brown", "charred"]);
    expect(m.burning).toBe(true);
    expect(m.toast).toBeGreaterThan(MALLOW_IGNITES_AT);
  });

  it("golden is the three-star marshmallow", () => {
    expect(mallowStars(0)).toBe(0);
    expect(mallowStars(7)).toBe(3);
    expect(mallowStars(11)).toBe(2);
    expect(mallowStars(20)).toBe(1);
  });

  it("a bigger fire toasts faster", () => {
    const slow = toastMallow(createMallow(), 3, 0.6).toast;
    const fast = toastMallow(createMallow(), 3, 1.4).toast;
    expect(fast).toBeGreaterThan(slow);
  });
});

describe("powder", () => {
  it("fades in, holds and fades out", () => {
    expect(powderMix(0)).toBe(0);
    expect(powderMix(5)).toBeGreaterThan(0.8);
    expect(powderMix(POWDER_SECONDS - 1)).toBeLessThan(powderMix(5));
    expect(powderMix(POWDER_SECONDS + 1)).toBe(0);
  });
});

describe("skipping stones", () => {
  it("a quick flat flick skips several times", () => {
    const flight = simulateStone(throwFromSwipe(0, -0.35, 140));
    expect(flight.skips).toBeGreaterThanOrEqual(4);
    expect(flight.bounces[flight.bounces.length - 1].sink).toBe(true);
  });

  it("a slow lob plops without skipping", () => {
    const flight = simulateStone(throwFromSwipe(0, -0.9, 1500));
    expect(flight.skips).toBeLessThanOrEqual(1);
  });

  it("each skip lands further out", () => {
    const flight = simulateStone({ speed: 18, yaw: 0, pitch: 0.06, spin: 1 });
    const zs = flight.bounces.map((b) => b.z);
    for (let i = 1; i < zs.length; i++) expect(zs[i]).toBeGreaterThan(zs[i - 1]);
    expect(flight.skips).toBeGreaterThan(6);
    expect(flight.skips).toBeLessThanOrEqual(24);
  });

  it("swiping right sends the stone right", () => {
    const flight = simulateStone(throwFromSwipe(0.2, -0.3, 160));
    const last = flight.bounces[flight.bounces.length - 1];
    expect(last.x).toBeGreaterThan(0.35);
  });

  it("stoneAt follows the path and ends with the flight", () => {
    const flight = simulateStone({ speed: 12, yaw: 0, pitch: 0.1, spin: 0.8 });
    const mid = stoneAt(flight, flight.duration / 2);
    expect(mid).not.toBeNull();
    expect(mid![2]).toBeGreaterThan(1.5);
    expect(stoneAt(flight, flight.duration + 1)).toBeNull();
  });
});

describe("swash", () => {
  it("runs up quickly and back slowly within 0..1", () => {
    for (let t = 0; t < 30; t += 0.25) {
      const { reach, phase } = swash(t);
      expect(reach).toBeGreaterThanOrEqual(0);
      expect(reach).toBeLessThanOrEqual(1);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(1);
    }
    expect(swash(9.5 * 0.34).reach).toBeCloseTo(1, 3);
    expect(swash(0).reach).toBeCloseTo(0, 3);
  });
});

describe("pomodoro", () => {
  it("does nothing while paused", () => {
    const p = createPomodoro();
    expect(tickPomodoro(p, 10).state.left).toBe(25 * 60);
  });

  it("moves from focus to break and back, counting rounds", () => {
    let p = { ...createPomodoro(15, 5), running: true };
    let tick = tickPomodoro(p, 15 * 60 + 2);
    expect(tick.switched).toBe("break");
    expect(tick.state.mode).toBe("break");
    expect(tick.state.rounds).toBe(1);
    expect(tick.state.left).toBeCloseTo(5 * 60 - 2, 5);
    p = tick.state;
    tick = tickPomodoro(p, 5 * 60);
    expect(tick.switched).toBe("focus");
    expect(tick.state.rounds).toBe(1);
    expect(tick.state.running).toBe(true);
  });

  it("new lengths apply right away when paused and reset keeps rounds", () => {
    let p = createPomodoro();
    p = setPomodoroLengths(p, 50, 10);
    expect(p.left).toBe(50 * 60);
    p = { ...p, rounds: 3, mode: "break" };
    expect(resetPomodoro(p)).toMatchObject({ mode: "focus", rounds: 3, left: 50 * 60, running: false });
  });

  it("formats the clock", () => {
    expect(formatClock(25 * 60)).toBe("25:00");
    expect(formatClock(61.2)).toBe("01:02");
    expect(formatClock(-3)).toBe("00:00");
  });
});

describe("prefs", () => {
  it("falls back on bad data and clamps volumes", () => {
    expect(parsePrefs("not json").scene).toBe("fire");
    const p = parsePrefs(JSON.stringify({ scene: "sea", sky: "night", focusMin: 45, breakMin: 99, volumes: { main: 3, rain: 0.4 } }));
    expect(p).toMatchObject({ scene: "sea", sky: "night", focusMin: 45, breakMin: 5 });
    expect(p.volumes).toEqual({ main: 1, crickets: 0, rain: 0.4, wind: 0 });
  });
});
