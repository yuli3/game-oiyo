/** Loading and typed access for the Rust + C++ core of True Orbit (wasm/true-orbit). */
import { makeBridge, SLOT, type Bridge } from './gl';

export const BASE = '/games/true-orbit/';

export const BODY = {
  sun: 0, mercury: 1, venus: 2, earth: 3, mars: 4, jupiter: 5, saturn: 6, uranus: 7, neptune: 8, pluto: 9,
  moon: 10, io: 11, europa: 12, ganymede: 13, callisto: 14, titan: 15, enceladus: 16, triton: 17, charon: 18,
} as const;
export type BodyId = keyof typeof BODY;
export const BODY_IDS = Object.keys(BODY) as BodyId[];
export const CRAFT = 100;

/** Seconds since J2000 (2000-01-01 12:00). The minute or so between clock time and dynamical time is left out. */
const J2000 = Date.UTC(2000, 0, 1, 12);
export const fromDate = (ms: number) => (ms - J2000) / 1000;
export const toDate = (t: number) => J2000 + t * 1000;
export const utc = (iso: string) => fromDate(Date.parse(iso));

export interface CoreExports {
  memory: WebAssembly.Memory;
  world_ptr(): number;
  craft_ptr(): number;
  io_ptr(): number;
  path_ptr(): number;
  label_ptr(): number;
  alloc(bytes: number): number;
  set_time(t: number): void;
  body_radius(i: number): number;
  body_gm(i: number): number;
  body_soi(i: number): number;
  clear_craft(): void;
  start_orbit(body: number, t: number, pe: number, ap: number, inc: number, node: number, angle: number): void;
  start_orbit_towards(body: number, t: number, alt: number, target: number, tArrive: number, angle: number): void;
  start_departure(body: number, t: number, alt: number, target: number, tArrive: number, angle: number): number;
  start_cruise(from: number, t0: number, to: number, t1: number, t: number): number;
  start_state(body: number, t: number): void;
  add_target(alt: number, ahead: number): void;
  set_goals(n: number): void;
  plan(n: number, span: number): number;
  nudge(n: number, freeFrom: number, span: number, tStep: number, vStep: number, rounds: number): number;
  commit(t: number): void;
  craft_at(t: number): void;
  target_at(t: number): number;
  path_seen_from(focus: number): number;
  mark_path(k: number, t: number, focus: number): void;
  mark_body(k: number, body: number, t: number, focus: number): void;
  mark_target(k: number, t: number): void;
  orbit_of(body: number, t: number, n: number): number;
  set_fuel(part: number): void;
  set_faults(east: number, north: number, sway: number, agile: number): void;
  move_site(east: number, north: number): void;
  slope_at(body: number, lat: number, lon: number, room: number): number;
  start_landing(
    body: number, t: number, lat: number, lon: number, back: number, alt: number, heading: number, speed: number,
    sink: number,
  ): void;
  land_step(t: number, n: number, leanE: number, leanN: number, power: number, auto: number): void;
  site_here(): void;
  __wasm_call_ctors(): void;
  render_init(): void;
  render_bake(): void;
  render(w: number, h: number, px: number, t: number, seconds: number): void;
  set_stars(p: number, n: number): void;
  set_heights(body: number, p: number, w: number, rows: number, scale: number): void;
  add_patch(
    body: number, p: number, size: number, x0: number, y0: number, fullW: number, fullH: number, scale: number,
  ): void;
  set_site(body: number, x: number, y: number, z: number, metres: number): void;
  terrain_reset(): void;
  terrain_warm(builds: number): number;
  view_set(yaw: number, pitch: number, dist: number, fov: number): void;
  view_go(focus: number, jump: number): void;
  view_blend(s: number): void;
  view_shift(x: number, y: number): void;
  view_shake(s: number): void;
  view_sunny(focus: number, phase: number): number;
  show_goal(lo: number, hi: number): void;
  show(path: number, orbits: number, frame: number, m0: number, m1: number, m2: number, ring: number): void;
}

export class Core {
  readonly x: CoreExports;
  private view = new Float64Array();
  private labelView = new Float32Array();
  private at: { world: number; craft: number; io: number; label: number };

  constructor(x: CoreExports) {
    this.x = x;
    x.__wasm_call_ctors(); // C++ static data, once and before any other call
    this.at = { world: x.world_ptr() / 8, craft: x.craft_ptr() / 8, io: x.io_ptr() / 8, label: x.label_ptr() / 4 };
  }
  /** Memory can move when it grows: always reached through here. */
  private get f64() {
    if (this.view.buffer !== this.x.memory.buffer) this.view = new Float64Array(this.x.memory.buffer);
    return this.view;
  }
  craft(i: number) {
    return this.f64[this.at.craft + i];
  }
  setCraft(i: number, v: number) {
    this.f64[this.at.craft + i] = v;
  }
  world(body: number, i: number) {
    return this.f64[this.at.world + body * 12 + i];
  }
  io(i: number) {
    return this.f64[this.at.io + i];
  }
  setIo(i: number, v: number) {
    this.f64[this.at.io + i] = v;
  }
  label(slot: number): { x: number; y: number; r: number; seen: number } {
    if (this.labelView.buffer !== this.x.memory.buffer) this.labelView = new Float32Array(this.x.memory.buffer);
    const o = this.at.label + slot * 4;
    const f = this.labelView;
    return { x: f[o], y: f[o + 1], r: f[o + 2], seen: f[o + 3] };
  }
  pathPoint(i: number): [number, number, number, number] {
    const o = this.x.path_ptr() / 8 + i * 4;
    const f = this.f64;
    return [f[o], f[o + 1], f[o + 2], f[o + 3]];
  }
}

const GL_NAMES = [
  'gl_program', 'gl_use', 'gl_loc', 'gl_u1i', 'gl_u1f', 'gl_u2f', 'gl_u3f', 'gl_u4f', 'gl_u3fv', 'gl_u4fv', 'gl_mat4',
  'gl_buffer', 'gl_buffer_data', 'gl_buffer_sub', 'gl_vao', 'gl_bind_vao', 'gl_attrib', 'gl_index', 'gl_draw',
  'gl_draw_index', 'gl_tex', 'gl_tex_data', 'gl_target', 'gl_clear', 'gl_depth', 'gl_blend', 'gl_cull',
];

/** For tests and the mission solver: the same core with nothing behind the drawing calls. */
export async function headlessCore(bytes: BufferSource): Promise<Core> {
  const env = Object.fromEntries(GL_NAMES.map((n) => [n, () => 1]));
  const { instance } = await WebAssembly.instantiate(bytes, { env });
  return new Core(instance.exports as unknown as CoreExports);
}

// ---- Height maps -------------------------------------------------------------------------------------------------

/** Heights are stored as differences, low bytes then high bytes, gzipped: about half the size of plain numbers. */
export function undelta(raw: Uint8Array, w: number, h: number, out: Int16Array) {
  const n = w * h;
  for (let y = 0; y < h; y++) {
    let v = y ? out[(y - 1) * w] : 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      v += ((raw[i] | (raw[n + i] << 8)) << 16) >> 16;
      out[i] = v;
    }
  }
}
export function putHeights(core: Core, raw: Uint8Array, w: number, h: number): number {
  const p = core.x.alloc(w * h * 2);
  undelta(raw, w, h, new Int16Array(core.x.memory.buffer, p, w * h));
  return p;
}

export const DEMS = { moon: { w: 2048, h: 1024 }, mars: { w: 2048, h: 1024 } } as const;
export const PATCHES = {
  apollo11: { body: BODY.moon, x0: 51833, y0: 22611, w: 92160, h: 46080 },
  apollo15: { body: BODY.moon, x0: 46754, y0: 16094, w: 92160, h: 46080 },
  tycho: { body: BODY.moon, x0: 42956, y0: 33868, w: 92160, h: 46080 },
  jezero: { body: BODY.mars, x0: 32697, y0: 8903, w: 46080, h: 23040 },
  gale: { body: BODY.mars, x0: 40376, y0: 11851, w: 46080, h: 23040 },
} as const;
export type PatchId = keyof typeof PATCHES;
const PATCH_SIZE = 512;

export function useDem(core: Core, body: 'moon' | 'mars', raw: Uint8Array) {
  const { w, h } = DEMS[body];
  core.x.set_heights(BODY[body], putHeights(core, raw, w, h), w, h, 1);
}
export function usePatch(core: Core, id: PatchId, raw: Uint8Array) {
  const q = PATCHES[id];
  core.x.add_patch(q.body, putHeights(core, raw, PATCH_SIZE, PATCH_SIZE), PATCH_SIZE, q.x0, q.y0, q.w, q.h, 1);
}

async function gunzip(res: Response): Promise<Uint8Array> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  // A server may already have unpacked it.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// ---- The page's core ---------------------------------------------------------------------------------------------

const RELIEF = new Set<BodyId>(['moon', 'mars', 'mercury', 'pluto']);
const DRAWN = new Set<BodyId>(['sun', 'venus', 'saturn', 'uranus', 'neptune']); // no photo: painted by the shader

export class Stage {
  private wanted = new Map<string, Promise<void>>();
  private constructor(
    readonly core: Core,
    readonly bridge: Bridge,
  ) {}

  static async open(canvas: HTMLCanvasElement): Promise<Stage | null> {
    const bridge = makeBridge(canvas);
    if (!bridge) return null;
    const res = fetch(`${BASE}core.wasm`);
    const env = bridge.imports;
    let made: WebAssembly.WebAssemblyInstantiatedSource;
    try {
      made = await WebAssembly.instantiateStreaming(res, { env });
    } catch {
      made = await WebAssembly.instantiate(await (await fetch(`${BASE}core.wasm`)).arrayBuffer(), { env });
    }
    const core = new Core(made.instance.exports as unknown as CoreExports);
    bridge.bind(core.x.memory);
    core.x.render_init();
    await bridge.ready();
    core.x.render_bake();
    return new Stage(core, bridge);
  }

  private once(key: string, work: () => Promise<void>): Promise<void> {
    let p = this.wanted.get(key);
    if (!p) {
      p = work().catch((e) => {
        this.wanted.delete(key);
        throw e;
      });
      this.wanted.set(key, p);
    }
    return p;
  }
  private picture(name: string, slot: number, linear = false) {
    return this.once(name, async () => {
      const res = await fetch(`${BASE}${name}.webp`);
      if (!res.ok) throw new Error(`${name}: ${res.status}`);
      const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      this.bridge.image(slot, bmp, { linear });
      bmp.close();
    });
  }
  sky() {
    return Promise.all([
      this.picture('milkyway', SLOT.milky),
      this.once('stars', async () => {
        const b = new DataView(await (await fetch(`${BASE}stars.bin`)).arrayBuffer());
        const n = Math.floor(b.byteLength / 6);
        const p = this.core.x.alloc(n * 16);
        const f = new Float32Array(this.core.x.memory.buffer, p, n * 4);
        for (let i = 0; i < n; i++) {
          f[i * 4] = (b.getUint16(i * 6, true) / 65535) * 360;
          f[i * 4 + 1] = (b.getInt16(i * 6 + 2, true) / 32767) * 90;
          f[i * 4 + 2] = b.getUint8(i * 6 + 4) / 30 - 2;
          f[i * 4 + 3] = b.getInt8(i * 6 + 5) / 50;
        }
        this.core.x.set_stars(p, n);
      }),
    ]).then(() => undefined);
  }
  /** Pictures for one world. */
  world(id: BodyId): Promise<void> {
    if (DRAWN.has(id)) return Promise.resolve();
    if (id === 'earth')
      return Promise.all([
        this.picture('earth_day', BODY.earth),
        this.picture('earth_night', SLOT.night),
        this.picture('earth_clouds', SLOT.cloud, true),
      ]).then(() => undefined);
    const jobs = [this.picture(id, BODY[id])];
    if (RELIEF.has(id)) jobs.push(this.picture(`${id}_n`, SLOT.relief + BODY[id], true));
    return Promise.all(jobs).then(() => undefined);
  }
  ground(id: 'moon' | 'mars') {
    return Promise.all([
      this.world(id),
      this.once(`${id}_dem`, async () => useDem(this.core, id, await gunzip(await fetch(`${BASE}${id}_dem.bin`)))),
    ]).then(() => undefined);
  }
  patch(id: PatchId) {
    return this.once(id, async () => {
      usePatch(this.core, id, await gunzip(await fetch(`${BASE}${id}.bin`)));
      this.core.x.terrain_reset();
    });
  }
}
