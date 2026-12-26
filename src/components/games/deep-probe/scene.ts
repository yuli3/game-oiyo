// Deep Probe: draws one dive with WebGL2. Everything it shows comes from the WebAssembly core each frame; nothing here
// decides where things are or what happens.
import { lookAt, mat4, multiply, invert, perspective, Program, type GL, type Mat4, type Vec3 } from './gl';
import { box, column, dropMesh, fish, jelly, merge, place, sphere, stone, torus, upload, type Mesh } from './meshes';
import { beaconParts, liftParts, probeParts, species } from './creatures';
import {
  BACK_FS, BACK_VS, FISH_FS, FISH_VS, GLOW_FS, JELLY_FS, JELLY_VS, PLUME_FS, PLUME_VS, PUFF_FS, PUFF_VS, SNOW_FS, SNOW_VS, SOLID_FS, SOLID_VS, TERRAIN_FS, TERRAIN_VS,
} from './shaders';
import { P, S, SURVEY_CELL, SURVEY_CELLS, type DeepSim, type Job } from '@/lib/games/deep-probe/sim';

export type Quality = 'high' | 'low';
type RGB = [number, number, number];

/** Colours of each ocean layer: sand, rock, water looking down, water looking up, fish, fish belly, fish glow. */
const ZONE_LOOK: { sand: RGB; rock: RGB; deep: RGB; shallow: RGB; fish: RGB; belly: RGB; glow: RGB; ooze: number }[] = [
  { sand: [0.78, 0.7, 0.52], rock: [0.42, 0.4, 0.36], deep: [0.02, 0.1, 0.16], shallow: [0.12, 0.42, 0.52], fish: [0.35, 0.5, 0.6], belly: [0.85, 0.88, 0.9], glow: [0, 0, 0], ooze: 0 },
  { sand: [0.55, 0.52, 0.45], rock: [0.32, 0.31, 0.3], deep: [0.006, 0.025, 0.05], shallow: [0.02, 0.09, 0.14], fish: [0.6, 0.25, 0.2], belly: [0.75, 0.6, 0.5], glow: [0.0, 0.25, 0.45], ooze: 0.35 },
  { sand: [0.4, 0.37, 0.33], rock: [0.22, 0.2, 0.2], deep: [0.003, 0.01, 0.022], shallow: [0.006, 0.02, 0.035], fish: [0.12, 0.1, 0.1], belly: [0.3, 0.25, 0.25], glow: [0.1, 0.5, 0.6], ooze: 0.7 },
  { sand: [0.5, 0.47, 0.42], rock: [0.25, 0.23, 0.22], deep: [0.002, 0.006, 0.014], shallow: [0.004, 0.012, 0.022], fish: [0.5, 0.45, 0.42], belly: [0.7, 0.66, 0.62], glow: [0.05, 0.35, 0.45], ooze: 0.9 },
  { sand: [0.56, 0.54, 0.5], rock: [0.3, 0.29, 0.28], deep: [0.001, 0.004, 0.01], shallow: [0.003, 0.008, 0.016], fish: [0.75, 0.68, 0.66], belly: [0.85, 0.8, 0.78], glow: [0.0, 0.2, 0.3], ooze: 1 },
];

export const JOB_COLOR: Record<Job['kind'], RGB> = {
  sample: [1.0, 0.62, 0.25], photo: [1.0, 0.85, 0.4], rings: [0.35, 0.95, 0.85], beacon: [1.0, 0.42, 0.3], sensor: [0.5, 0.95, 0.6],
  survey: [0.45, 0.75, 1.0], float: [1.0, 0.55, 0.2], tow: [0.95, 0.75, 0.3],
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Translate, then yaw about y, nose-up pitch, roll about the nose, then scale. */
function bodyMatrix(out: Mat4, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s = 1): Mat4 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ca = Math.cos(-pitch), sa = Math.sin(-pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // Row-major 3x3: Ry(yaw) * Rx(-pitch) * Rz(roll).
  const ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], rx = [1, 0, 0, 0, ca, -sa, 0, sa, ca], rz = [cr, -sr, 0, sr, cr, 0, 0, 0, 1];
  const mul = (a: number[], b: number[]) => Array.from({ length: 9 }, (_, i) => a[(i / 3 | 0) * 3] * b[i % 3] + a[(i / 3 | 0) * 3 + 1] * b[3 + i % 3] + a[(i / 3 | 0) * 3 + 2] * b[6 + i % 3]);
  const r = mul(mul(ry, rx), rz);
  out.set([r[0] * s, r[3] * s, r[6] * s, 0, r[1] * s, r[4] * s, r[7] * s, 0, r[2] * s, r[5] * s, r[8] * s, 0, x, y, z, 1]);
  return out;
}

interface Props {
  terrain: Mesh; spires: Float32Array; vents: Float32Array;
  stones: { x: number; y: number; z: number; job: number }[];
}

export class Scene {
  readonly gl: GL;
  private readonly progs: Record<string, Program>;
  private readonly meshes: Record<string, Mesh>;
  private readonly bigMeshes: Mesh[] = [];
  private readonly fishBuf: WebGLBuffer;
  private readonly jellyBuf: WebGLBuffer;
  private props: Props | null = null;
  private readonly view = mat4();
  private readonly proj = mat4();
  readonly viewProj = mat4();
  private readonly inv = mat4();
  private readonly model = mat4();
  private eye: Vec3 = [0, 0, 0];
  private look: Vec3 = [0, 0, 0];
  private camReady = false;
  private width = 1;
  private height = 1;
  quality: Quality;
  scale = 1;
  /** Which way the camera hangs behind the probe; dragged by the player to look around. */
  orbit = 0;
  /** Metres to look past the probe sideways (title screen). */
  shift = 0;
  /** Camera shake, 0..1, decays on its own (bumps and stings). */
  shake = 0;
  private puffs: { x: number; y: number; z: number; age: number; power: number; color?: RGB }[] = [];
  lift = 0;

  constructor(readonly canvas: HTMLCanvasElement, private readonly sim: DeepSim, quality: Quality) {
    const gl = canvas.getContext('webgl2', { antialias: quality === 'high', alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.quality = quality;
    this.progs = {
      back: new Program(gl, BACK_VS, BACK_FS, 'back'),
      terrain: new Program(gl, TERRAIN_VS, TERRAIN_FS, 'terrain'),
      solid: new Program(gl, SOLID_VS, SOLID_FS, 'solid'),
      glow: new Program(gl, SOLID_VS, GLOW_FS, 'glow'),
      fish: new Program(gl, FISH_VS, FISH_FS, 'fish'),
      jelly: new Program(gl, JELLY_VS, JELLY_FS, 'jelly'),
      snow: new Program(gl, SNOW_VS, SNOW_FS, 'snow'),
      plume: new Program(gl, PLUME_VS, PLUME_FS, 'plume'),
      puff: new Program(gl, PUFF_VS, PUFF_FS, 'puff'),
    };
    Object.values(this.progs).forEach((p) => p.check());
    const probe = probeParts(), beacon = beaconParts();
    this.fishBuf = gl.createBuffer()!;
    this.jellyBuf = gl.createBuffer()!;
    this.meshes = {
      hull: upload(gl, probe.hull), glass: upload(gl, probe.glass), dark: upload(gl, probe.dark), lamps: upload(gl, probe.lamps),
      lift: upload(gl, liftParts()), beacon: upload(gl, beacon.body), beaconLight: upload(gl, beacon.light),
      spire: upload(gl, column(1, 0.35, 12, 10)), rod: upload(gl, column(1, 1, 8, 2)), chimney: upload(gl, column(1, 0.45, 12, 6)),
      ring: upload(gl, torus(0.06, 48, 8)), ball: upload(gl, sphere(12, 8)), cube: upload(gl, box()),
      stone: upload(gl, merge([[stone(3), place(0, 0, 0, 1, 0.7, 1)], [stone(7), place(0.7, -0.15, 0.3, 0.55, 0.45, 0.6)], [stone(11), place(-0.5, -0.2, -0.4, 0.5, 0.35, 0.45)]])),
      fish: upload(gl, fish(), { buffer: this.fishBuf, layout: [[2, 3, 0], [3, 3, 3]], stride: 6 }),
      jelly: upload(gl, jelly(), { buffer: this.jellyBuf, layout: [[2, 3, 0], [3, 2, 3]], stride: 5 }),
    };
    for (let k = 0; k < 10; k += 1) this.bigMeshes.push(upload(gl, species(k).shape));
  }

  /** Build the floor and props for the dive the core has just started. */
  dive() {
    const gl = this.gl;
    if (this.props) dropMesh(gl, this.props.terrain);
    const { data, size, half } = this.sim.grid();
    const pos = new Float32Array(size * size * 3), nrm = new Float32Array(size * size * 3);
    const step = (2 * half) / (size - 1);
    for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
      const k = j * size + i;
      pos.set([-half + i * step, data[k * 4], -half + j * step], k * 3);
      nrm.set([data[k * 4 + 1], data[k * 4 + 2], data[k * 4 + 3]], k * 3);
    }
    const idx: number[] = [];
    for (let j = 0; j < size - 1; j += 1) for (let i = 0; i < size - 1; i += 1) {
      const a = j * size + i, b = a + size;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const terrain = upload(gl, { pos: Array.from(pos), nrm: Array.from(nrm), idx });
    const jobs = this.sim.jobs();
    const stones = jobs.flatMap((j, i) => (j.kind === 'sample' ? [{ x: j.x, y: this.sim.floorAt(j.x, j.z), z: j.z, job: i }] : []));
    this.props = { terrain, spires: this.sim.spires().slice(), vents: this.sim.vents().slice(), stones };
    this.camReady = false;
    this.lift = 0;
  }

  resize(w: number, h: number) {
    const s = this.scale * (this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    const cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.width = w; this.height = h;
  }

  /** Screen position (css pixels) of a point, and whether it is in front of the camera. */
  project(p: Vec3): { x: number; y: number; front: boolean } {
    const m = this.viewProj;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    const iw = 1 / (Math.abs(w) < 1e-4 ? 1e-4 : w);
    return { x: (x * iw * 0.5 + 0.5) * this.width, y: (0.5 - y * iw * 0.5) * this.height, front: w > 0 };
  }

  /** Kick up silt under the probe after a hard knock. */
  /** A burst of light where a job was finished. */
  burst(x: number, y: number, z: number, color: RGB) {
    if (this.puffs.length > 5) this.puffs.shift();
    this.puffs.push({ x, y, z, age: 0, power: 1.4, color: [color[0] * 1.6, color[1] * 1.6, color[2] * 1.6] });
  }

  puff(st: Float32Array, power: number) {
    if (this.puffs.length > 3) this.puffs.shift();
    this.puffs.push({ x: st[S.pos], y: st[S.pos + 1] - 0.6, z: st[S.pos + 2], age: 0, power });
  }
  camera(): { eye: Vec3; look: Vec3 } { return { eye: this.eye, look: this.look }; }

  draw(time: number, dt: number) {
    const gl = this.gl, sim = this.sim, props = this.props;
    if (!props) return;
    const st = sim.state, plan = sim.plan;
    const zone = clamp(Math.round(plan[P.zone]), 0, 4), look = ZONE_LOOK[zone];
    const px = st[S.pos], py = st[S.pos + 1], pz = st[S.pos + 2], yaw = st[S.yaw], pitch = st[S.pitch], roll = st[S.roll];
    const depth = st[S.depth];

    // Chase camera: behind and above the probe, never under the floor.
    const a = yaw + Math.PI + this.orbit;
    const back = 9.5, up = 3.4;
    const want: Vec3 = [px + Math.sin(a) * back, py + up, pz + Math.cos(a) * back];
    want[1] = Math.max(want[1], sim.groundAt(want[0], want[2]) + 1.6);
    const target: Vec3 = [px + Math.sin(yaw) * 3.5, py + 0.4, pz + Math.cos(yaw) * 3.5];
    if (this.shift) {
      // Leave room for words on one side: look past the probe so it sits off-centre.
      const fx = target[0] - want[0], fz = target[2] - want[2], fl = Math.hypot(fx, fz) || 1;
      target[0] += (fz / fl) * this.shift; target[2] -= (fx / fl) * this.shift;
    }
    const k = this.camReady ? 1 - Math.exp(-dt * 4) : 1;
    for (let i = 0; i < 3; i += 1) { this.eye[i] += (want[i] - this.eye[i]) * k; this.look[i] += (target[i] - this.look[i]) * k; }
    this.camReady = true;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    perspective(this.proj, (62 * Math.PI) / 180, this.width / Math.max(this.height, 1), 0.2, 600);
    if (this.shake > 0.002) {
      const a = this.shake * 0.35, t = time * 61;
      const e: Vec3 = [this.eye[0] + Math.sin(t) * a, this.eye[1] + Math.sin(t * 1.37 + 1) * a, this.eye[2] + Math.cos(t * 0.91) * a];
      lookAt(this.view, e, this.look);
      this.shake *= Math.exp(-dt * 7);
    } else { this.shake = 0; lookAt(this.view, this.eye, this.look); }
    multiply(this.viewProj, this.proj, this.view);
    invert(this.inv, this.viewProj);

    const ahead: Vec3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch) - 0.16, Math.cos(yaw) * Math.cos(pitch)];
    const al = Math.hypot(ahead[0], ahead[1], ahead[2]);
    const lampDir: Vec3 = [ahead[0] / al, ahead[1] / al, ahead[2] / al];
    const lampPos: Vec3 = [px + Math.sin(yaw) * 1.4, py + 0.3, pz + Math.cos(yaw) * 1.4];
    const sun = clamp(Math.exp(-depth / 120), 0, 1);
    const pingAge = st[S.pingAge], sonar = plan[P.sonar];
    const ping: [number, number, number, number] = pingAge < 2.2 ? [px, py, pz, (pingAge / 2.2) * sonar] : [0, 0, 0, -1];
    const water = (p: Program) => p.use()
      .f('uCam', ...this.eye).f('uLampPos', ...lampPos).f('uLampDir', ...lampDir).f('uLampRange', plan[P.lamps]).f('uSun', sun)
      .f('uDeep', ...look.deep).f('uShallow', ...look.shallow).f('uMurk', plan[P.murk]).f('uTime', time).f('uPing', ...ping)
      .f('uPingFade', pingAge < 2.2 ? 1 - pingAge / 2.2 : 0).f('uSilt', st[S.silt]).f('uRes', this.canvas.width, this.canvas.height)
      .m('uViewProj', this.viewProj);

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    water(this.progs.back).m('uInvViewProj', this.inv);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    water(this.progs.terrain).f('uSand', ...look.sand).f('uRock', ...look.rock).f('uOoze', look.ooze);
    this.mesh(props.terrain);

    // Rock spires and vent chimneys.
    const solid = water(this.progs.solid);
    const put = (m: Mesh, mat: number[], color: RGB, o: { glow?: RGB; shine?: number; stone?: number; wobble?: number } = {}) => {
      this.model.set(mat);
      solid.m('uModel', this.model).f('uColor', ...color).f('uGlow', ...(o.glow ?? [0, 0, 0])).f('uShine', o.shine ?? 0.2).f('uStone', o.stone ?? 0).f('uWobble', o.wobble ?? 0);
      this.mesh(m);
    };
    const near = (x: number, z: number, r: number) => Math.hypot(x - this.eye[0], z - this.eye[2]) < plan[P.murk] * 3 + r;
    for (let i = 0; i < props.spires.length; i += 4) {
      const [x, z, r, top] = [props.spires[i], props.spires[i + 1], props.spires[i + 2], props.spires[i + 3]];
      if (!near(x, z, r)) continue;
      const foot = sim.floorAt(x, z) - 2;
      put(this.meshes.spire, place(x, foot, z, r, top - foot, r, i * 0.7), look.rock, { stone: 1, wobble: 1, shine: 0.1 });
    }
    for (let i = 0; i < props.vents.length; i += 5) {
      const [x, z, r, top, power] = [props.vents[i], props.vents[i + 1], props.vents[i + 2], props.vents[i + 3], props.vents[i + 4]];
      if (!near(x, z, r)) continue;
      const foot = sim.floorAt(x, z) - 1.5;
      put(this.meshes.chimney, place(x, foot, z, r, top - foot, r, i), [0.16, 0.13, 0.12], { stone: 1, wobble: 0.6, glow: [0.12 * power, 0.03 * power, 0] });
      // A ring of white crabs and mussels around the foot.
      put(this.meshes.stone, place(x, sim.floorAt(x, z) + 0.1, z, r * 1.6, 0.25, r * 1.6), [0.75, 0.72, 0.62], { stone: 1 });
    }

    // The lift cage, and the cable up to the ship far above.
    const lx = plan[P.lift], ly = plan[P.lift + 1], lz = plan[P.lift + 2];
    // Leave the cage out while the camera is inside it, so its bars do not cut across the view at the start.
    const inCage = Math.abs(this.eye[0] - lx) < 3.4 && Math.abs(this.eye[2] - lz) < 3.4 && Math.abs(this.eye[1] - ly - 0.4) < 3;
    if (!inCage) put(this.meshes.lift, place(lx, ly + 0.4, lz, 1, 1, 1), [0.7, 0.62, 0.3], { shine: 0.6, glow: st[S.allDone] > 0 ? [0.25, 0.2, 0.05] : [0.04, 0.03, 0] });

    // Jobs: rocks to sample, the sensor's place, a lost instrument once sonar has found it.
    const jobs = sim.jobs();
    for (const s of props.stones) {
      const j = jobs[s.job];
      put(this.meshes.stone, place(s.x, s.y + 0.2, s.z, 0.8, 0.8, 0.8, s.job), [0.62, 0.38, 0.22], { stone: 1, glow: j.done ? [0, 0, 0] : [0.18, 0.08, 0.02] });
    }
    jobs.forEach((j) => {
      if (j.kind === 'beacon' && (j.count > 0 || j.done)) {
        const g = sim.floorAt(j.x, j.z);
        put(this.meshes.beacon, place(j.x, g + 0.35, j.z, 1, 1, 1, j.x), [0.95, 0.45, 0.15], { shine: 0.5 });
        if (!j.done) put(this.meshes.beaconLight, place(j.x, g + 0.35, j.z, 1, 1, 1), [1, 0.3, 0.2], { glow: [0.8 * (0.5 + 0.5 * Math.sin(time * 6)), 0.15, 0.05] });
      }
      if (j.kind === 'sensor' && j.done) {
        const g = sim.floorAt(j.x, j.z);
        put(this.meshes.cube, place(j.x, g + 0.4, j.z, 0.45, 0.4, 0.45, 0.4), [0.85, 0.85, 0.8], { shine: 0.6 });
        put(this.meshes.ball, place(j.x, g + 1.0, j.z, 0.12, 0.12, 0.12), [0.2, 1, 0.5], { glow: [0.1, 0.9 * (0.5 + 0.5 * Math.sin(time * 3)), 0.3] });
      }
      if (j.kind === 'tow') {
        // The crate: a steel box with a lifting eye; once hooked, a cable runs up to the probe.
        const lying = j.count === 0 && !j.done;
        const sway = Math.atan2(j.vel[0], j.vel[2] || 1e-3) * 0.2;
        put(this.meshes.cube, place(j.x, j.y, j.z, 0.75, 0.5, 0.55, sway), [0.85, 0.62, 0.18], { shine: 0.5, glow: lying ? [0.16 + 0.1 * Math.sin(time * 3), 0.1, 0.01] : [0, 0, 0] });
        put(this.meshes.cube, place(j.x, j.y, j.z, 0.78, 0.12, 0.58, sway), [0.15, 0.15, 0.16], { shine: 0.3 });
        put(this.meshes.ring, place(j.x, j.y + 0.62, j.z, 0.22, 0.22, 0.22, sway), [0.6, 0.6, 0.62], { shine: 0.8 });
        if (j.count > 0 && !j.done) {
          const px = st[S.pos], py = st[S.pos + 1] - 0.4, pz = st[S.pos + 2];
          const dx = px - j.x, dy = py - (j.y + 0.7), dz = pz - j.z, l = Math.hypot(dx, dy, dz) || 1e-3;
          put(this.meshes.rod, place(j.x, j.y + 0.7, j.z, 0.035, l, 0.035, Math.atan2(dx, dz), Math.atan2(Math.hypot(dx, dz), dy)), [0.25, 0.25, 0.27], { shine: 0.4 });
        }
      }
      if (j.kind === 'float' && !j.done) {
        // A drifter: an orange float with a mast and a blinking light, rocking as it goes.
        const rock = Math.sin(time * 1.3 + j.extra) * 0.15;
        put(this.meshes.ball, place(j.x, j.y, j.z, 0.8, 0.6, 0.8, j.extra, rock), [1, 0.45, 0.12], { shine: 0.7, glow: [0.35, 0.12, 0.02] });
        put(this.meshes.rod, place(j.x, j.y + 0.4, j.z, 0.06, 1.3, 0.06, j.extra, rock), [0.8, 0.8, 0.82], { shine: 0.5 });
        const blink = Math.sin(time * 5) > 0.3 ? 1 : 0.15;
        put(this.meshes.ball, place(j.x, j.y + 1.75, j.z, 0.18, 0.18, 0.18), [1, 0.9, 0.5], { glow: [1.4 * blink, 1.1 * blink, 0.4 * blink] });
      }
    });

    // Large animals.
    const bigs = sim.bigs();
    for (let i = 0; i < bigs.length; i += 6) {
      const kind = clamp(Math.round(bigs[i + 4]), 0, 9), sp = species(kind);
      let y = bigs[i + 1];
      if (kind === 6 || kind === 7) y = sim.floorAt(bigs[i], bigs[i + 2]) + (kind === 7 ? 1.1 : 0.25) * sp.size;
      const sway = Math.sin(bigs[i + 5] * 1.7) * 0.06;
      bodyMatrix(this.model, bigs[i], y, bigs[i + 2], bigs[i + 3] + sway, 0, kind === 1 ? Math.sin(bigs[i + 5] * 1.2) * 0.15 : 0, sp.size * 1.6);
      solid.m('uModel', this.model).f('uColor', ...sp.color).f('uGlow', ...sp.glow.map((g) => g * (0.6 + 0.4 * Math.sin(time * 2 + i))) as RGB).f('uShine', 0.5).f('uStone', 0).f('uWobble', 0);
      this.mesh(this.bigMeshes[kind]);
    }

    // The probe.
    const body = (m: Mesh, color: RGB, shine: number, glow: RGB = [0, 0, 0]) => {
      bodyMatrix(this.model, px, py, pz, yaw, pitch, roll, 1);
      solid.m('uModel', this.model).f('uColor', ...color).f('uGlow', ...glow).f('uShine', shine).f('uStone', 0).f('uWobble', 0);
      this.mesh(m);
    };
    const heat = clamp(st[S.heat], 0, 1);
    body(this.meshes.hull, [0.95, 0.72 - heat * 0.3, 0.14], 0.8, [0.1 + heat * 0.3, 0.07, 0.012]);
    body(this.meshes.dark, [0.12, 0.13, 0.15], 0.4);
    body(this.meshes.glass, [0.1, 0.18, 0.22], 1.4);
    body(this.meshes.lamps, [1, 0.95, 0.8], 0, [1.2, 1.1, 0.85]);

    // Fish and jellyfish, instanced.
    const fishData = sim.fish();
    if (fishData.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fishBuf);
      gl.bufferData(gl.ARRAY_BUFFER, fishData, gl.DYNAMIC_DRAW);
      water(this.progs.fish).f('uSize', zone === 0 ? 0.45 : 0.32).f('uColor', ...look.fish).f('uBelly', ...look.belly).f('uGlow', ...look.glow);
      this.mesh(this.meshes.fish, fishData.length / 6);
    }

    // Glowing things are added on top of what is behind them.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    const jellyData = sim.jellies();
    if (jellyData.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.jellyBuf);
      gl.bufferData(gl.ARRAY_BUFFER, jellyData, gl.DYNAMIC_DRAW);
      water(this.progs.jelly).f('uColor', 0.55, 0.35, 0.9);
      this.mesh(this.meshes.jelly, jellyData.length / 5);
    }
    const glow = water(this.progs.glow);
    const shine = (m: Mesh, mat: number[], color: RGB, alpha: number) => {
      this.model.set(mat);
      glow.m('uModel', this.model).f('uColor', ...color).f('uAlpha', alpha).f('uWobble', 0);
      this.mesh(m);
    };
    // Survey rings: the next one bright, later ones faint, passed ones gone.
    const rings = sim.rings();
    let start = 0;
    const radius = plan[P.ringRadius];
    jobs.forEach((j) => {
      if (j.kind !== 'rings') return;
      for (let r = j.count; r < j.extra; r += 1) {
        const o = (start + r) * 4;
        const next = r === j.count;
        shine(this.meshes.ring, place(rings[o], rings[o + 1], rings[o + 2], radius, radius, radius, rings[o + 3]), JOB_COLOR.rings, next ? 0.9 + 0.3 * Math.sin(time * 4) : 0.25);
      }
      start += j.extra;
    });
    // Markers over unfinished sample rocks and the sensor place: a soft column of light.
    jobs.forEach((j) => {
      if (j.done) return;
      if (j.kind === 'sample' || j.kind === 'sensor') {
        const g = sim.floorAt(j.x, j.z);
        const reach = j.kind === 'sample' ? 3.2 : 3.4;
        shine(this.meshes.ring, place(j.x, g + 0.25, j.z, reach, reach, reach, 0, Math.PI / 2), JOB_COLOR[j.kind], 0.35 + 0.65 * j.hold);
      }
    });
    // Survey squares: every cell outlined faintly on the floor, mapped cells lit.
    jobs.forEach((j) => {
      if (j.kind !== 'survey' || j.done) return;
      const half = (SURVEY_CELL * SURVEY_CELLS) / 2, mask = j.count >>> 0;
      for (let c = 0; c < SURVEY_CELLS * SURVEY_CELLS; c += 1) {
        const x = j.x - half + SURVEY_CELL * ((c % SURVEY_CELLS) + 0.5), z = j.z - half + SURVEY_CELL * (Math.floor(c / SURVEY_CELLS) + 0.5);
        const g = sim.groundAt(x, z) + 0.3, lit = mask & (1 << c);
        shine(this.meshes.cube, place(x, g, z, SURVEY_CELL * 0.44, 0.04, SURVEY_CELL * 0.44), lit ? [0.35, 1, 0.75] : JOB_COLOR.survey, lit ? 0.55 : 0.16 + 0.06 * Math.sin(time * 2 + c));
      }
    });
    if (st[S.allDone] > 0) shine(this.meshes.ring, place(lx, ly - 2.2, lz, 4.2, 4.2, 4.2, 0, Math.PI / 2), [1, 0.85, 0.35], 0.6 + 0.3 * Math.sin(time * 3));

    // Hot water over vents.
    const plume = this.progs.plume.use().m('uViewProj', this.viewProj).f('uCam', ...this.eye).f('uTime', time).f('uScale', this.canvas.height * 0.05).f('uColor', 0.55, 0.42, 0.3);
    for (let i = 0; i < props.vents.length; i += 5) {
      if (!near(props.vents[i], props.vents[i + 1], 30)) continue;
      plume.f('uBase', props.vents[i], props.vents[i + 3], props.vents[i + 1]).f('uPower', props.vents[i + 4]);
      gl.drawArrays(gl.POINTS, 0, this.quality === 'high' ? 260 : 120);
    }
    // Silt kicked up by knocks.
    if (this.puffs.length) {
      const sand = ZONE_LOOK[clamp(Math.round(plan[P.zone]), 0, 4)].sand;
      const pf = this.progs.puff.use().m('uViewProj', this.viewProj).f('uCam', ...this.eye).f('uScale', this.canvas.height * 0.06).f('uColor', sand[0] * 0.7, sand[1] * 0.7, sand[2] * 0.7);
      for (const q of this.puffs) {
        q.age += dt / 1.4;
        if (q.age >= 1) continue;
        const col = q.color ?? [sand[0] * 0.7, sand[1] * 0.7, sand[2] * 0.7];
        pf.f('uColor', col[0], col[1], col[2]).f('uBase', q.x, q.y, q.z).f('uAge', q.age).f('uPower', q.power);
        gl.drawArrays(gl.POINTS, 0, this.quality === 'high' ? 160 : 80);
      }
      this.puffs = this.puffs.filter((q) => q.age < 1);
    }
    // Marine snow.
    const cur = plan[P.current], dir = plan[P.curDir];
    this.progs.snow.use().m('uViewProj', this.viewProj).f('uCam', ...this.eye).f('uTime', time).f('uBox', 36).f('uDrift', Math.sin(dir) * cur * 0.6, -0.03, Math.cos(dir) * cur * 0.6)
      .f('uLampPos', ...lampPos).f('uLampDir', ...lampDir).f('uLampRange', plan[P.lamps]).f('uSun', sun).f('uScale', this.canvas.height * 0.012 * (1 + st[S.silt]));
    gl.drawArrays(gl.POINTS, 0, Math.round((this.quality === 'high' ? 2600 : 1100) * (1 + st[S.silt] * 1.5)));

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  private mesh(m: Mesh, instances = 0) {
    const gl = this.gl;
    gl.bindVertexArray(m.vao);
    if (instances > 0) gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.type, 0, instances);
    else gl.drawElements(gl.TRIANGLES, m.count, m.type, 0);
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (this.props) dropMesh(gl, this.props.terrain);
    Object.values(this.meshes).forEach((m) => dropMesh(gl, m));
    this.bigMeshes.forEach((m) => dropMesh(gl, m));
    gl.deleteBuffer(this.fishBuf);
    gl.deleteBuffer(this.jellyBuf);
    Object.values(this.progs).forEach((p) => gl.deleteProgram(p.program));
  }
}
