// Gravity Atlas: thin typed wrapper over the Rust -> WebAssembly physics core (wasm/gravity-atlas/src/lib.rs).
// The core owns all state; this file only gives the buffers names. No physics lives in TypeScript.

export const BODY_STRIDE = 8;
export const CLOSEST_STRIDE = 6;
/** Fixed physics step. The prediction uses the same step, so the drawn path is the flown path. */
export const SIM_DT = 0.002;

export interface BodyInit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  radius: number;
}

interface CoreExports {
  memory: WebAssembly.Memory;
  bodies_ptr(): number;
  ship_ptr(): number;
  particles_ptr(): number;
  path_ptr(): number;
  closest_ptr(): number;
  max_bodies(): number;
  max_particles(): number;
  max_path(): number;
  set_counts(bodies: number, particles: number): void;
  body_count(): number;
  set_merge(on: number): void;
  merge_count(): number;
  absorbed_count(): number;
  predict_end(): number;
  burn(dvx: number, dvy: number): void;
  step(dt: number, steps: number): number;
  predict(dvx: number, dvy: number, dt: number, steps: number, stride: number): number;
  energy(): number;
}

export interface Closest {
  distance: number;
  shipX: number;
  shipY: number;
  bodyX: number;
  bodyY: number;
  time: number;
}

export class GravitySim {
  readonly maxBodies: number;
  readonly maxParticles: number;
  readonly maxPath: number;
  particleCount = 0;
  private readonly core: CoreExports;
  private bodiesView!: Float64Array;
  private shipView!: Float64Array;
  private particlesView!: Float32Array;
  private pathView!: Float32Array;
  private closestView!: Float64Array;
  private buffer: ArrayBufferLike | null = null;

  constructor(instance: WebAssembly.Instance) {
    this.core = instance.exports as unknown as CoreExports;
    this.maxBodies = this.core.max_bodies();
    this.maxParticles = this.core.max_particles();
    this.maxPath = this.core.max_path();
    this.views();
  }

  /** Views die if the wasm memory ever grows; rebuilding them is cheap, so check each time. */
  private views() {
    const buffer = this.core.memory.buffer;
    if (buffer === this.buffer) return;
    this.buffer = buffer;
    this.bodiesView = new Float64Array(buffer, this.core.bodies_ptr(), this.maxBodies * BODY_STRIDE);
    this.shipView = new Float64Array(buffer, this.core.ship_ptr(), 6);
    this.particlesView = new Float32Array(buffer, this.core.particles_ptr(), this.maxParticles * 4);
    this.pathView = new Float32Array(buffer, this.core.path_ptr(), this.maxPath * 2);
    this.closestView = new Float64Array(buffer, this.core.closest_ptr(), this.maxBodies * CLOSEST_STRIDE);
  }

  /** x y vx vy mass radius id flags, per body. */
  get bodies(): Float64Array { this.views(); return this.bodiesView; }
  /** x y vx vy alive time. */
  get ship(): Float64Array { this.views(); return this.shipView; }
  /** x y vx vy, per particle. Parked particles sit beyond 1e8. */
  get particles(): Float32Array { this.views(); return this.particlesView; }
  get path(): Float32Array { this.views(); return this.pathView; }
  get bodyCount(): number { return this.core.body_count(); }
  get time(): number { return this.ship[5]; }
  get merges(): number { return this.core.merge_count(); }
  get absorbed(): number { return this.core.absorbed_count(); }

  load(bodies: readonly BodyInit[], particles = 0, merge = false) {
    const b = this.bodies;
    b.fill(0);
    bodies.slice(0, this.maxBodies).forEach((body, i) => {
      b.set([body.x, body.y, body.vx, body.vy, body.mass, body.radius, i, 0], i * BODY_STRIDE);
    });
    this.particleCount = Math.min(particles, this.maxParticles);
    this.core.set_counts(Math.min(bodies.length, this.maxBodies), this.particleCount);
    this.core.set_merge(merge ? 1 : 0);
    this.ship.fill(0);
  }

  addBody(body: BodyInit, id: number): boolean {
    const n = this.bodyCount;
    if (n >= this.maxBodies) return false;
    this.bodies.set([body.x, body.y, body.vx, body.vy, body.mass, body.radius, id, 0], n * BODY_STRIDE);
    // set_counts would reset the merge and absorb counters; the sandbox only reads their changes, so that is fine.
    this.core.set_counts(n + 1, this.particleCount);
    return true;
  }

  setShip(x: number, y: number, vx: number, vy: number) {
    this.ship.set([x, y, vx, vy, 1, 0]);
  }

  burn(dvx: number, dvy: number) { this.core.burn(dvx, dvy); }

  /** Returns the index of the body the ship hit, or -1. */
  step(steps: number, dt = SIM_DT): number {
    const code = this.core.step(dt, steps);
    return code >= 100 ? code - 100 : -1;
  }

  /** Returns the number of path points; `path` holds x,y pairs. */
  predict(dvx: number, dvy: number, steps: number, stride: number, dt = SIM_DT): number {
    return this.core.predict(dvx, dvy, dt, steps, stride);
  }

  /** Body the predicted path ended on, or -1 when it ran its full length. */
  get predictHit(): number {
    const code = this.core.predict_end();
    return code >= 100 ? code - 100 : -1;
  }

  closest(body: number): Closest {
    this.views();
    const c = this.closestView;
    const o = body * CLOSEST_STRIDE;
    return { distance: c[o], shipX: c[o + 1], shipY: c[o + 2], bodyX: c[o + 3], bodyY: c[o + 4], time: c[o + 5] };
  }

  energy(): number { return this.core.energy(); }

  /**
   * A disc of dust on circular orbits around one body: the rings of a giant, the disc of a black hole, the arms of a
   * toy galaxy. `spin` is +1 (counter-clockwise) or -1.
   */
  seedDisc(start: number, count: number, body: number, inner: number, outer: number, random: () => number, spin = 1, thickness = 0.02) {
    const b = this.bodies;
    const o = body * BODY_STRIDE;
    const p = this.particles;
    const end = Math.min(start + count, this.particleCount);
    for (let i = start; i < end; i += 1) {
      // Denser toward the inside, like a real disc.
      const r = inner + (outer - inner) * Math.pow(random(), 1.6);
      const a = random() * Math.PI * 2;
      const v = Math.sqrt(b[o + 4] / r) * (1 + (random() - 0.5) * thickness);
      p[i * 4] = b[o] + Math.cos(a) * r;
      p[i * 4 + 1] = b[o + 1] + Math.sin(a) * r;
      p[i * 4 + 2] = b[o + 2] - Math.sin(a) * v * spin;
      p[i * 4 + 3] = b[o + 3] + Math.cos(a) * v * spin;
    }
    return end;
  }
}

export const SIM_WASM_URL = '/games/gravity-atlas/sim.wasm';

export async function instantiateSim(bytes: BufferSource): Promise<GravitySim> {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return new GravitySim(instance);
}

export async function loadSim(url: string = SIM_WASM_URL): Promise<GravitySim> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`sim.wasm ${response.status}`);
  return instantiateSim(await response.arrayBuffer());
}

/** Small seeded generator (mulberry32) so dust and sandbox presets are the same on every device. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
