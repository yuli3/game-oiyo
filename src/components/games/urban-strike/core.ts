import { makeBridge, type Bridge } from "../biathlon/core";

export interface UrbanCore {
  memory: WebAssembly.Memory;
  stage_open(stage: number, seed: number): void;
  controls(x: number, y: number, fire: number, ads: number, sprint: number, crouch: number, touch: number): void;
  look(yaw: number, pitch: number): void;
  reload(): void;
  swap(weapon: number): void;
  jump(): void;
  tick(dt: number): number;
  hud_ptr(): number;
  bots_ptr(): number;
  visible(index: number): number;
  scene_init(): void;
  scene_ready(): void;
  render(width: number, height: number): void;
}
export const URBAN_EVENTS = { shot: 1, hit: 2, kill: 4, hurt: 8, reload: 16, capture: 32, finish: 64, swap: 128, enemyShot: 256, jump: 512 } as const;
export const readUrbanHud = (core: UrbanCore) => new Float32Array(core.memory.buffer, core.hud_ptr(), 26);

export async function loadUrbanCore(canvas: HTMLCanvasElement): Promise<{ core: UrbanCore; bridge: Bridge }> {
  const bridge = makeBridge(canvas, true);
  if (!bridge) throw new Error("webgl2");
  try {
    const res = await fetch("/games/urban-strike/core.wasm");
    if (!res.ok) throw new Error(`urban core ${res.status}`);
    const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), { env: bridge.imports });
    const core = instance.exports as unknown as UrbanCore;
    bridge.bind(core.memory);
    core.scene_init();
    await bridge.ready();
    core.scene_ready();
    return { core, bridge };
  } catch (error) {
    bridge.dispose();
    throw error;
  }
}
