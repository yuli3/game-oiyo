import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { UrbanCore } from "../../components/games/urban-strike/core";
import { readUrbanHud } from "../../components/games/urban-strike/core";

import { makeUrbanCore } from "./urban-strike-wasm-test-helper";

let core: UrbanCore;
beforeAll(async () => { core = await makeUrbanCore(); });
const hud = () => Array.from(readUrbanHud(core));
const step = (seconds: number) => { let ev = 0; for (let i = 0; i < Math.round(seconds * 60); i++) ev |= core.tick(1 / 60); return ev; };

describe("Urban Strike shipped C++ rules", () => {
  it("starts immediately at the original spawn with three independent magazines", () => {
    core.stage_open(0, 7); expect(hud().slice(0, 5)).toEqual([0, 100, 50, 30, 120]);
    expect(hud().slice(14, 19)).toEqual([0, expect.closeTo(1.72), 18, 180, 0]);
    core.swap(1); expect(hud().slice(3, 5)).toEqual([30, 90]);
    core.swap(2); expect(hud().slice(3, 5)).toEqual([30, 150]);
  });
  it("uses the original fire rate, tactical reload and reserve transfer", () => {
    core.stage_open(0, 7); core.controls(0, 0, 1, 0, 0, 0, 0); step(.5);
    const fired = hud()[10]; expect(fired).toBe(6); expect(hud()[3]).toBe(30 - fired);
    core.controls(0, 0, 0, 0, 0, 0, 0); core.reload(); step(1.8); expect(hud()[19]).toBe(1);
    step(.2); expect(hud().slice(3, 5)).toEqual([30, 120 - fired]); expect(hud()[19]).toBe(0);
  });
  it("swapping cancels reload and jumping returns to standing height", () => {
    core.stage_open(0, 3); core.controls(0, 0, 1, 0, 0, 0, 0); step(.1); core.reload(); core.swap(1);
    expect(hud()[19]).toBe(0); core.controls(0, 0, 0, 0, 0, 0, 0); core.jump(); step(.2);
    expect(hud()[15]).toBeGreaterThan(1.72); step(1); expect(hud()[15]).toBeCloseTo(1.72);
  });
  it("bounds movement, pitch and invalid weapon selection", () => {
    core.stage_open(0, 1); core.look(0, 900); expect(hud()[18]).toBe(70); core.look(0, -900); expect(hud()[18]).toBe(-70);
    core.swap(99); expect(hud()[20]).toBe(0); core.look(-180, 70); core.controls(0, -1, 0, 0, 0, 0, 0); step(20);
    expect(Math.abs(hud()[16])).toBeLessThanOrEqual(43);
  });
  it("same seed and held input produce exactly the same match, and stop after the result", () => {
    const run = () => { core.stage_open(19, 19); core.controls(.1, .3, 1, 1, 0, 0, 1); step(121); return hud(); };
    const first = run(); expect(run()).toEqual(first); expect(first[12]).not.toBe(0); step(5); expect(hud()).toEqual(first);
    expect(first[10]).toBeGreaterThan(30); expect(first[11]).toBeLessThanOrEqual(first[10]);
  });
  it("awards 75 points for four seconds holding an uncontested centre", () => {
    core.stage_open(0, 11); core.controls(0, 1, 0, 0, 0, 0, 0); step(2.75);
    core.controls(0, 0, 0, 0, 0, 0, 0); step(4.1);
    expect(hud()[24]).toBe(1); expect(hud()[7]).toBe(75);
  });
  it("buildings stop hit-scan even when an enemy stands behind them", () => {
    core.stage_open(0, 9);
    const bots = new Float32Array(core.memory.buffer, core.bots_ptr(), 30);
    const dx = bots[0] - hud()[14], dz = bots[2] - hud()[16];
    core.look(Math.atan2(dx, dz) * 180 / Math.PI - hud()[17], Math.atan2(1.2 - hud()[15], Math.hypot(dx, dz)) * 180 / Math.PI);
    expect(core.visible(0)).toBe(0); core.controls(0, 0, 1, 1, 0, 0, 0); step(.5);
    expect(hud()[10]).toBeGreaterThan(0); expect(hud()[11]).toBe(0);
  });
});
