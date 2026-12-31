import { readFileSync } from "node:fs";
import type { UrbanCore } from "../../components/games/urban-strike/core";
export async function makeUrbanCore(): Promise<UrbanCore> {
  const module = await WebAssembly.compile(readFileSync("public/games/urban-strike/core.wasm"));
  const env = Object.fromEntries(WebAssembly.Module.imports(module).map((entry) => [entry.name, () => 1]));
  return (await WebAssembly.instantiate(module, { env })).exports as unknown as UrbanCore;
}
