import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { it, expect } from "vitest";

it("uses the released particle engine for collection, damage cooldown, replay and victory", () => {
  const bytes = readFileSync("public/games/gravity-atlas/sim.wasm");
  const wasm = new WebAssembly.Instance(
    new WebAssembly.Module(new Uint8Array(bytes)),
  ).exports;
  const js = readFileSync("public/prototypes/star-tide.js", "utf8");
  const node = { getContext: () => ({}), setAttribute: () => {} };
  const run = (code: string) =>
    runInNewContext(
      js.slice(0, js.indexOf("\nresize();")) +
        `
sim=wasm; w=960;h=540;
body=new Float64Array(sim.memory.buffer, sim.bodies_ptr(),8);
particles=new Float32Array(sim.memory.buffer, sim.particles_ptr(),72);
go.onclick();
function hit(i){coast=60;for(let k=0;k<18;k++) particles.set([900,100,0,0],4*k);
particles.set([tx-100,ty,12000,0],4*i);tick()}
` +
        code,
      {
        wasm,
        location: { search: "?lang=en" },
        URLSearchParams,
        window: {},
        document: {
          documentElement: {},
          querySelector: () => ({ ...node }),
          addEventListener: () => {},
        },
        localStorage: {},
        matchMedia: () => ({ matches: true }),
      },
    );
  expect(run("for(let i=0;i<5400;i++) tick(); [count, life, elapsed]")).toEqual(
    [0, 3, 0],
  );
  expect(
    run(
      "keys.add('ArrowRight'); tick(); keys.clear(); for(let i=0;i<600;i++) tick(); [coast,elapsed>0,elapsed<5]",
    ),
  ).toEqual([0, true, true]);
  expect(run("hit(3);hit(3);life")).toBe(2);
  expect(run("for(let i=0;i<3;i++){immune=0;hit(3)}mode")).toBe("loss");
  expect(run("for(let i=0;i<24;i++)hit(0);[mode,count,combo]")).toEqual([
    "win",
    24,
    5,
  ]);
  expect(
    run(
      "for(let i=0;i<24;i++)hit(0);go.onclick();[mode,count,life,score,best>0]",
    ),
  ).toEqual(["play", 0, 3, 0, true]);
});
