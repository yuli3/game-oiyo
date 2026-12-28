import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { Core } from "../../components/games/biathlon/core";
import { STAGE_COUNT } from "./biathlon";

// The rules live in C++ (wasm/biathlon/rules.cpp). These tests run the very module that the page loads.
let core: Core;
const HUD = 16;
const hud = () => new Float32Array(core.memory.buffer, core.hud_ptr(), HUD);
const attempt = (seed: number, cap: number, calm: number, aim: number, lag: number, spray = 0) => {
  const [time, won, stars, misses] = new Float64Array(core.memory.buffer, core.stage_try(seed, cap, calm, aim, lag, spray), 4);
  return { time, won: won === 1, stars, misses };
};

beforeAll(async () => {
  const module = await WebAssembly.compile(readFileSync("public/games/biathlon/core.wasm"));
  const env = Object.fromEntries(WebAssembly.Module.imports(module).map((i) => [i.name, () => 1]));
  const made = await WebAssembly.instantiate(module, { env: { ...env, js_log: Math.log, js_exp: Math.exp } });
  core = made.exports as unknown as Core;
  core.__wasm_call_ctors();
});

describe("biathlon rules in C++", () => {
  it("lets a steady player with a tenth of a second of delay beat the rival on every stage", () => {
    for (let i = 0; i < STAGE_COUNT; i++) {
      core.stage_open(i, 1000 + i);
      const runs = Array.from({ length: 12 }, (_, s) => attempt(s * 97 + 5, 160, 92, 0.55, 6));
      expect(runs.filter((r) => r.won).length, `stage ${i + 1}`).toBeGreaterThanOrEqual(6);
    }
  });

  it("does not reward firing without aiming", () => {
    let won = 0;
    for (let i = 0; i < STAGE_COUNT; i++) {
      core.stage_open(i, 7);
      for (let s = 0; s < 4; s++) won += attempt(s * 31 + 1, 175, 200, 1, 0, 1).won ? 1 : 0;
    }
    expect(won).toBeLessThanOrEqual(6);
  });

  it("gives three stars to a sharper run now and then, on every chapter", () => {
    for (let ch = 0; ch < 5; ch++) {
      let best = 0;
      for (let k = 0; k < 6; k++) {
        core.stage_open(ch * 6 + k, 3);
        for (let s = 0; s < 12; s++) best = Math.max(best, attempt(s * 13 + 2, 178, 118, 0.8, 4).stars);
      }
      expect(best, `chapter ${ch + 1}`).toBe(3);
    }
  });

  it("asks for a longer race as the stages go on", () => {
    const goal = (i: number) => core.stage_open(i, 1);
    expect(goal(14)).toBeGreaterThan(goal(0));
    expect(goal(29)).toBeGreaterThan(goal(14));
  });

  it("waits at the start, then runs only while time is given", () => {
    core.stage_open(0, 5);
    core.push(1);
    let ev = 0;
    for (let i = 0; i < 60 * 40 && !(ev & 1); i++) ev |= core.tick(1 / 60);
    expect(ev & 1).toBe(1);
    // A shot before the rifle is up does nothing, and one after it counts.
    expect(core.shoot()).toBe(0);
    for (let i = 0; i < 60; i++) core.tick(1 / 60);
    expect(core.shoot() & 6).not.toBe(0);
    expect(hud()).toHaveLength(HUD);
  });
});
