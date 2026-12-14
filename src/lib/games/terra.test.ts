import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the packaged Rust engine to sculpt, select and submerge an island", () => {
  const page = readFileSync("public/assets/sprites/terra/play.html", "utf8");
  const encoded = page.match(/atob\('([^']+)'\)/)?.[1];
  if (!encoded) throw Error("Missing TERRA engine");
  const wasm = new WebAssembly.Module(Uint8Array.from(Buffer.from(encoded, "base64")));
  const engine = new WebAssembly.Instance(wasm).exports as {
    memory: WebAssembly.Memory;
    ptr(): number;
    init(): void;
    sculpt(...args: number[]): void;
    select(...args: number[]): number;
  };
  engine.init();
  const terrain = new Uint8Array(engine.memory.buffer, engine.ptr(), 1536 * 768);
  terrain.fill(100);
  const center = 384 * 1536 + 768;
  expect(engine.select(center, 120, 1)).toBe(0);
  expect(engine.select(terrain.length, 120, 1)).toBe(0);
  engine.sculpt(0, 0, 1, 0.1, 400, 120);
  expect(terrain[center]).toBe(254);
  expect(terrain[0]).toBe(100);
  expect(engine.select(center, 120, 1)).toBeGreaterThan(1);
  engine.sculpt(0, 0, 1, 0.1, -400, 120);
  expect(terrain[center]).toBe(1);
  expect(engine.select(center, 120, 1)).toBe(0);
});
