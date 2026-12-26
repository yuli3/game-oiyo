// Swell Rescue: the picture. Raw WebGL2: a baked sky, a mirror pass for the hulls, the sea, solids, spray, rain, bloom.
import { FLOATER_STRIDE, GRID, S, SOUL_STRIDE, SPRAY_STRIDE, type SwellSim } from '../../../lib/games/swell-rescue/sim';
import type { Look } from './looks';
import {
  compose, dropTarget, invert, lookAt, mat4, multiply, normalize, onSlope, ortho, perspective, Program, target, texture,
  type GL, type Mat4, type Target, type Vec3,
} from './gl';
import { buildMesh, upload, type Mesh, type MeshName } from './meshes';
import * as G from './shaders';

export type Quality = 'low' | 'high';
export interface Rock { x: number; z: number; r: number }
export interface Marks { gates: readonly (readonly [number, number, number])[]; rocks: readonly Rock[]; home: readonly [number, number] | null; /** What is spilled is cargo, not oil. */ goods?: boolean; islands: readonly (readonly [number, number, number, number])[] }
export interface View { eye: Vec3; at: Vec3; fov: number }

const RAD = Math.PI / 180;
const WAKE_SPAN = 190;
const WAKE_PX = 512;
const MAX_CARDS = 1500;
const MAX_WAKE = 9000;
const OIL = 14;
type CardFn = (i: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number) => void;
interface Track { x: number; z: number; sx: number; sz: number; born: number; power: number }

/** Places on the after deck for the people brought aboard, in the hull's frame. */
const SEATS: readonly Vec3[] = [[0.35, 1.12, -2.7], [1.2, 1.28, -3.15], [-0.15, 1.12, -3.35], [-1.2, 1.28, -3.5], [0.5, 1.12, -3.6], [1.2, 1.28, -3.75], [-0.35, 1.12, -2.45], [0.95, 1.12, -2.45]];

export class SeaScene {
  readonly gl: GL;
  readonly quality: Quality;
  reducedMotion = false;
  scale = 1;
  lockScale = false;
  readonly viewProj = mat4();
  private readonly programs: Record<string, Program> = {};
  private readonly meshes = new Map<MeshName, Mesh>();
  private readonly sizes = { w: 0, h: 0, cssW: 1, cssH: 1 };
  private hdr: Target | null = null;
  private ms: { fbo: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer } | null = null;
  private mirror: Target | null = null;
  private blooms: Target[] = [];
  private sky!: Target;
  private shadow!: { fbo: WebGLFramebuffer; tex: WebGLTexture; size: number };
  private wake!: Target;
  private foam!: Target;
  private dispA: WebGLTexture[] = [];
  private slopeA: WebGLTexture[] = [];
  private dispB!: WebGLTexture;
  private slopeB!: WebGLTexture;
  private slopeC!: WebGLTexture;
  private seaGrid!: Mesh;
  private cards!: { vao: WebGLVertexArrayObject; at: WebGLBuffer; val: WebGLBuffer };
  private wakeMesh!: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private line!: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private fall!: { vao: WebGLVertexArrayObject; count: number };
  private empty!: WebGLVertexArrayObject;
  private readonly cardAt = new Float32Array(MAX_CARDS * 4);
  private readonly cardVal = new Float32Array(MAX_CARDS * 4);
  private readonly wakeData = new Float32Array(MAX_WAKE * 8);
  private look!: Look;
  private sunDir: Vec3 = [0, 1, 0];
  private sunColor: Vec3 = [1, 1, 1];
  private marks: Marks = { gates: [], rocks: [], home: null, islands: [] };
  private tracks: Track[] = [];
  private lastTick = -1;
  private flash = 0;
  private nextFlash = 6;
  private readonly model = mat4();
  private readonly view = mat4();
  private readonly proj = mat4();
  private readonly inv = mat4();
  private readonly tmp = mat4();
  private readonly mirrorVP = mat4();
  private readonly shadowVP = mat4();
  private readonly aniso: EXT_texture_filter_anisotropic | null;
  private readonly samples: number;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;

  constructor(private readonly canvas: HTMLCanvasElement, quality: Quality) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('float targets');
    this.gl = gl;
    this.quality = quality;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const soft = info ? /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) : false;
    this.samples = soft ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    if (soft) this.scale = 0.4;
    const P = (name: string, v: string, f: string) => { this.programs[name] = new Program(gl, v, f, name); };
    P('sky', G.FULL_VS, G.SKY_FS); P('backdrop', G.FULL_VS, G.BACKDROP_FS); P('sea', G.SEA_VS, G.SEA_FS); P('solid', G.SOLID_VS, G.SOLID_FS);
    P('depth', G.SOLID_VS, G.DEPTH_FS); P('wake', G.WAKE_VS, G.WAKE_FS); P('foam', G.FULL_VS, G.FOAM_FS); P('spray', G.CARD_VS, G.SPRAY_FS);
    P('halo', G.CARD_VS, G.HALO_FS); P('fire', G.CARD_VS, G.FIRE_FS); P('fall', G.FALL_VS, G.FALL_FS); P('line', G.LINE_VS, G.LINE_FS); P('down', G.FULL_VS, G.DOWN_FS);
    P('up', G.FULL_VS, G.UP_FS); P('finish', G.FULL_VS, G.FINISH_FS);
    this.buildStatic();
  }

  /** Waits for the shaders without freezing the page, then makes the foam texture. */
  async warm() {
    for (let i = 0; i < 600; i += 1) {
      if (Object.values(this.programs).every((p) => p.ready(this.parallel))) break;
      await new Promise((r) => { setTimeout(r, 16); });
    }
    Object.values(this.programs).forEach((p) => p.check());
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.foam.fbo);
    gl.viewport(0, 0, this.foam.w, this.foam.h);
    gl.disable(gl.DEPTH_TEST);
    this.programs.foam.use();
    this.full();
    gl.bindTexture(gl.TEXTURE_2D, this.foam.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private buildStatic() {
    const gl = this.gl;
    const high = this.quality === 'high';
    const f16 = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT };
    this.sky = target(gl, high ? 2048 : 1024, high ? 768 : 320, { ...f16, mips: true, wrap: gl.REPEAT, wrapT: gl.CLAMP_TO_EDGE });
    this.foam = target(gl, high ? 1024 : 512, high ? 1024 : 512, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, mips: true, wrap: gl.REPEAT });
    this.wake = target(gl, WAKE_PX, WAKE_PX, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE });
    const wave = (n: number, mips: boolean) => {
      const t = texture(gl, n, n, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.FLOAT, mips, wrap: gl.REPEAT });
      if (mips && this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, high ? 8 : 3);
      return t;
    };
    this.dispA = [wave(GRID[0], true), wave(GRID[0], true)];
    this.slopeA = [wave(GRID[0], true), wave(GRID[0], true)];
    this.dispB = wave(GRID[1], true);
    this.slopeB = wave(GRID[1], true);
    this.slopeC = wave(GRID[2], true);

    const size = high ? 2048 : 1024;
    const tex = texture(gl, size, size, { internal: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST, mag: gl.NEAREST });
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadow = { fbo, tex, size };

    // The fan of water.
    const cols = high ? 230 : 130, rows = high ? 350 : 200;
    const at = new Float32Array((cols + 1) * (rows + 1) * 2);
    const index = new Uint32Array(cols * rows * 6);
    let k = 0;
    for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) { at[k++] = (i / cols) * 2 - 1; at[k++] = j / rows; }
    k = 0;
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) { const a = j * (cols + 1) + i, b = a + cols + 1; index.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer()!, ib = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    this.seaGrid = { vao, count: index.length, buffers: [vb, ib] };

    const dynamic = (layout: [number, number][], stride: number, bytes: number, divisor = 0) => {
      const v = gl.createVertexArray()!; gl.bindVertexArray(v);
      const buf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
      layout.forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o); if (divisor) gl.vertexAttribDivisor(i, divisor); });
      return { vao: v, buf };
    };
    const cv = gl.createVertexArray()!; gl.bindVertexArray(cv);
    const bufs = [this.cardAt, this.cardVal].map((d, i) => {
      const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(i, 1);
      return b;
    });
    this.cards = { vao: cv, at: bufs[0], val: bufs[1] };
    this.wakeMesh = dynamic([[2, 0], [4, 8], [2, 24]], 32, this.wakeData.byteLength);
    this.line = dynamic([[4, 0], [3, 16]], 28, 28 * 80);
    const count = high ? 3400 : 1300;
    const seeds = new Float32Array(count * 4).map((_, i) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); });
    const fall = dynamic([[4, 0]], 16, seeds.byteLength, 1);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, seeds);
    this.fall = { vao: fall.vao, count };
    this.empty = gl.createVertexArray()!;
    gl.bindVertexArray(null);
  }

  private mesh(name: MeshName): Mesh {
    let m = this.meshes.get(name);
    if (!m) { m = upload(this.gl, buildMesh(name)); this.meshes.set(name, m); }
    return m;
  }

  private full() { this.gl.bindVertexArray(this.empty); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  get eyeAt(): Vec3 { return this.eye; }
  setMarks(marks: Marks) { this.marks = marks; this.hauls.length = 0; this.tracks = []; this.lastTick = -1; }

  /** The weather changed under us: load both wave moments again. */
  forget() { this.lastTick = -1; }

  /** Work out the sky for a look. `quick` halves the cloud steps, for sliders being dragged. */
  setLook(look: Look, quick = false) {
    this.look = look;
    const e = look.sunUp * RAD, a = look.sunAt * RAD;
    this.sunDir = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    // Same air as the sky shader, along one ray.
    const RE = 6360e3;
    const p = RE + 40, b = p * this.sunDir[1];
    const far = -b + Math.sqrt(b * b - p * p + 6420e3 ** 2);
    let r = 0, m = 0, o = 0;
    for (let i = 0; i < 24; i += 1) { const t = ((i + 0.5) / 24) * far; const h = Math.max(0, Math.sqrt(p * p + t * t + 2 * p * t * this.sunDir[1]) - RE); r += Math.exp(-h / 8000) * (far / 24); m += Math.exp(-h / 1200) * (far / 24); o += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * (far / 24); }
    const veil = look.power * (1 - 0.93 * Math.min(1, look.dark * 1.35)) * Math.max(0, Math.min(1, (look.sunUp + 3) / 4));
    this.sunColor = [[5.8e-6, 0.65e-6], [13.5e-6, 1.88e-6], [33.1e-6, 0.085e-6]].map(([k, z]) => Math.exp(-(k * r + 1.6 * z * o + look.turbid * 23.1e-6 * m)) * veil) as Vec3;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sky.fbo);
    gl.viewport(0, 0, this.sky.w, this.sky.h);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const s = this.programs.sky.use();
    s.f('uSun', ...this.sunDir).f('uSunPower', look.power).f('uTurbid', look.turbid).f('uCover', look.cover).f('uDark', look.dark).f('uSeed', look.seed).f('uCirrus', look.cirrus).f('uBase', ...look.base);
    gl.uniform1i(gl.getUniformLocation(s.program, 'uSteps'), quick ? 14 : this.quality === 'high' ? 44 : 24);
    // In strips, so no single draw holds the GPU for long.
    gl.enable(gl.SCISSOR_TEST);
    const strips = 8;
    for (let i = 0; i < strips; i += 1) { gl.scissor((this.sky.w / strips) * i, 0, this.sky.w / strips, this.sky.h); this.full(); gl.flush(); }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindTexture(gl.TEXTURE_2D, this.sky.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  resize() {
    const gl = this.gl;
    const box = this.canvas.getBoundingClientRect();
    this.sizes.cssW = Math.max(1, box.width); this.sizes.cssH = Math.max(1, box.height);
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 1.75 : 1.5) * this.scale;
    const w = Math.max(16, Math.round(this.sizes.cssW * dpr)), h = Math.max(16, Math.round(this.sizes.cssH * dpr));
    if (w === this.sizes.w && h === this.sizes.h) return;
    this.sizes.w = w; this.sizes.h = h;
    this.canvas.width = w; this.canvas.height = h;
    this.dropSized();
    const f16 = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT };
    this.hdr = target(gl, w, h, f16, this.samples === 0);
    if (this.samples > 0) {
      const fbo = gl.createFramebuffer()!, color = gl.createRenderbuffer()!, depth = gl.createRenderbuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.bindRenderbuffer(gl.RENDERBUFFER, color); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA16F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      this.ms = { fbo, color, depth };
    }
    this.mirror = target(gl, Math.ceil(w / 2), Math.ceil(h / 2), f16, true);
    let [bw, bh] = [w >> 1, h >> 1];
    for (let i = 0; i < 5 && bw > 8 && bh > 8; i += 1) { this.blooms.push(target(gl, bw, bh, f16)); bw >>= 1; bh >>= 1; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private dropSized() {
    const gl = this.gl;
    dropTarget(gl, this.hdr); dropTarget(gl, this.mirror); this.blooms.forEach((b) => dropTarget(gl, b));
    if (this.ms) { gl.deleteFramebuffer(this.ms.fbo); gl.deleteRenderbuffer(this.ms.color); gl.deleteRenderbuffer(this.ms.depth); }
    this.hdr = this.mirror = this.ms = null; this.blooms = [];
  }

  /** Lower the drawing resolution when frames run long. */
  ease(k: number) { if (this.lockScale) return; const next = Math.max(0.3, Math.min(1, this.scale * k)); if (Math.abs(next - this.scale) > 0.01) { this.scale = next; this.resize(); } }

  private light(p: Program, time: number): Program {
    const spot = this.spot;
    return p.tex('uSky', this.sky.tex).f('uSunDir', ...this.sunDir).f('uSunColor', ...this.sunColor).f('uCam', ...this.eye).f('uHaze', this.look.haze).f('uFlash', this.flash).f('uTime', time)
      .f('uSpotPos', ...spot.pos).f('uSpotDir', ...spot.dir).f('uSpot', spot.on).f('uFire', ...this.blaze);
  }
  /** Middle of the fire and how brightly it lights what is round it. */
  private readonly blaze: [number, number, number, number] = [0, 0, 0, 0];
  private readonly oil = new Float32Array(OIL * 4);
  private eye: Vec3 = [0, 5, 0];
  private spot = { pos: [0, 0, 0] as Vec3, dir: [0, 0, 1] as Vec3, on: 0 };

  private uploadWaves(sim: SwellSim, time: number, dt: number) {
    const gl = this.gl;
    const put = (t: WebGLTexture, n: number, d: Float32Array) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.FLOAT, d);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
    const tick = Math.ceil(sim.state[S.steps] / 3);
    if (tick !== this.lastTick) {
      // [0] is the earlier moment, [1] the later one.
      if (tick === this.lastTick + 1) { this.dispA.reverse(); this.slopeA.reverse(); }
      else { put(this.dispA[0], GRID[0], sim.displacementBefore()); put(this.slopeA[0], GRID[0], sim.slopes(0)); }
      put(this.dispA[1], GRID[0], sim.displacement(0));
      put(this.slopeA[1], GRID[0], sim.slopes(0));
      this.lastTick = tick;
    }
    const fine = this.quality === 'high' || this.frame % 2 === 0;
    sim.detail(time, dt, fine);
    put(this.dispB, GRID[1], sim.displacement(1));
    put(this.slopeB, GRID[1], sim.slopes(1));
    if (fine) put(this.slopeC, GRID[2], sim.slopes(2));
  }
  private frame = 0;

  // ---- the wake -------------------------------------------------------------------------------------------------

  /** Remember where the stern has been. Called every step, so a slow picture still gets a whole wake. */
  leaveWake(state: Float32Array) {
    const [qx, qy, qz, qw] = state.subarray(S.quat, S.quat + 4);
    const ahead = normalize([2 * (qx * qz + qy * qw), 0, 1 - 2 * (qx * qx + qy * qy)]);
    const x = state[S.pos] - ahead[0] * 6.4, z = state[S.pos + 2] - ahead[2] * 6.4;
    const last = this.tracks[this.tracks.length - 1];
    if (last && Math.hypot(last.x - x, last.z - z) <= 1.6) return;
    this.tracks.push({ x, z, sx: ahead[2], sz: -ahead[0], born: state[S.time], power: Math.min(1, state[S.speed] / 9) * state[S.wet] + Math.abs(state[S.throttle]) * 0.25 });
    if (this.tracks.length > 230) this.tracks.shift();
  }

  private paintWake(state: Float32Array, boat: Mat4, time: number, sim: SwellSim) {
    const gl = this.gl;
    const [x, z] = [state[S.pos], state[S.pos + 2]];
    const speed = state[S.speed];
    const ahead: Vec3 = normalize([boat[8], 0, boat[10]]);
    const stern: [number, number] = [x - ahead[0] * 6.4, z - ahead[2] * 6.4];
    const d = this.wakeData;
    let n = 0;
    const vertex = (px: number, pz: number, r: number, g: number, b: number, rim: number, u: number, v: number) => { if (n >= MAX_WAKE) return; d.set([px, pz, r, g, b, rim, u, v], n * 8); n += 1; };
    const ribbon = (offset: (age: number) => number, width: (age: number) => number, value: (age: number, p: number) => [number, number, number]) => {
      if (!this.tracks.length) return;
      const pts = [...this.tracks, { ...(this.tracks[this.tracks.length - 1]), x: stern[0], z: stern[1], sx: ahead[2], sz: -ahead[0], born: time }];
      for (let i = 1; i < pts.length; i += 1) {
        const [a, b] = [pts[i - 1], pts[i]];
        const corner = (t: Track, side: number) => { const age = time - t.born; const o = offset(age) + side * width(age); const v = value(age, t.power); vertex(t.x + t.sx * o, t.z + t.sz * o, v[0], v[1], v[2], 0, side, 0); };
        corner(a, -1); corner(a, 1); corner(b, -1); corner(b, -1); corner(a, 1); corner(b, 1);
      }
    };
    const fade = (age: number, life: number) => Math.max(0, 1 - age / life);
    ribbon(() => 0, (a) => 1.7 + a * 0.32, (a, p) => [p * (0.95 * fade(a, 5) + 0.42 * fade(a, 22)), 0.12 * p * fade(a, 9), p * fade(a, 26)]);
    for (const s of [-1, 1]) ribbon((a) => s * (1.6 + a * 1.55), (a) => 0.9 + a * 0.16, (a, p) => [p * 0.62 * fade(a, 7), 0.5 * p * fade(a, 11), 0]);
    const disc = (cx: number, cz: number, rx: number, rz: number, val: [number, number, number, number], ax: Vec3 = [1, 0, 0]) => {
      const c = (u: number, v: number) => vertex(cx + ax[0] * u * rx - ax[2] * v * rz, cz + ax[2] * u * rx + ax[0] * v * rz, ...val, u, v);
      c(-1, -1); c(1, -1); c(-1, 1); c(-1, 1); c(1, -1); c(1, 1);
    };
    // Water piled along the hull, and collars round everything that floats or stands.
    disc(x + ahead[0] * 0.6, z + ahead[2] * 0.6, 10.5, 4.4, [0.55 + Math.min(0.4, speed * 0.05), 0.15, 0, 1], ahead);
    const souls = sim.souls;
    for (let i = 0; i < state[S.souls]; i += 1) { const o = i * SOUL_STRIDE; if (souls[o + 3] === 0 && souls[o + 7] !== 0) { const r = souls[o + 5] ? 3.1 : 1.3; disc(souls[o], souls[o + 2], r, r, [0.5, 0.05, 0, 1]); } }
    for (const r of this.marks.rocks) if (Math.hypot(r.x - x, r.z - z) < WAKE_SPAN) { const surge = 0.75 + 0.25 * Math.sin(time * 0.9 + r.x); disc(r.x, r.z, r.r * 1.75, r.r * 1.75, [surge, 0.12, 0, 1]); disc(r.x, r.z, r.r * 1.25, r.r * 1.25, [0.8, 0, 0, 0]); }
    if (state[S.tow]) disc(state[S.towPos], state[S.towPos + 2], 7, 7, [0.35, 0.05, 0, 1]);
    if (state[S.jetOn]) disc(state[S.jet], state[S.jet + 2], 3.4, 3.4, [0.9, 0.2, 0, 0]);
    if (this.marks.goods) { const at = sim.oil; for (let i = 0; i + 1 < at.length; i += 2) disc(at[i], at[i + 1], 2, 2, [0.4, 0.05, 0, 1]); }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wake.fbo);
    gl.viewport(0, 0, WAKE_PX, WAKE_PX);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.wakeMesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wakeMesh.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 8);
    this.programs.wake.use().f('uWakeAt', x, z, WAKE_SPAN, 0);
    gl.drawArrays(gl.TRIANGLES, 0, n);
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  }

  // ---- things ---------------------------------------------------------------------------------------------------

  /** People coming over the side: where they left the water and how far along they are, 0..1. */
  private readonly hauls: { from: Vec3; t: number; seat: number }[] = [];
  private readonly lift = mat4();

  private lamps: { p: Vec3; c: Vec3; size: number; k: number }[] = [];

  /** Draws all solids with the given program. `parts` limits it to what a pass needs. */
  private solids(p: Program, sim: SwellSim, state: Float32Array, boat: Mat4, time: number, pass: 'main' | 'mirror' | 'shadow') {
    const gl = this.gl;
    const lampPower = this.look.lamps;
    const draw = (name: MeshName, m: Mat4, wet = 0, lamp = 0, scale = 1) => {
      const mesh = this.mesh(name);
      p.m('uModel', m).f('uWet', wet).f('uLamp', lamp).f('uScale', scale);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    };
    const tint = this.look.rain > 0 || this.look.snow > 0 ? 1 : 0.65;
    draw('lifeboat', boat, tint, lampPower);
    const m = this.model;
    if (state[S.tow]) { compose(m, state.subarray(S.towPos, S.towPos + 3), state.subarray(S.towQuat, S.towQuat + 4)); draw('trawler', m, tint * 0.8, lampPower * 0.6); }
    const slope = (x: number, z: number, e: number): [number, number, number] => { const h = sim.seaAt(x, z); return [h, (h - sim.seaAt(x + e, z)) / e, (h - sim.seaAt(x, z + e)) / e]; };
    const souls = sim.souls;
    for (let i = 0; i < state[S.souls]; i += 1) {
      const o = i * SOUL_STRIDE;
      if (souls[o + 3] !== 0) {
        const haul = (this.hauls[i] ??= { from: [souls[o], sim.seaAt(souls[o], souls[o + 2]), souls[o + 2]], t: 0, seat: this.hauls.filter(Boolean).length });
        // Over the side with a swing, then on deck in a foil blanket.
        const k = haul.t * haul.t * (3 - 2 * haul.t), first = haul.seat * 2;
        for (let n = 0; n < (souls[o + 5] === 1 ? 2 : 1); n += 1) {
          const spot = SEATS[(first + n) % SEATS.length];
          const l = this.lift;
          l.set(boat);
          for (let a = 0; a < 3; a += 1) {
            const deck = boat[a] * spot[0] + boat[4 + a] * spot[1] + boat[8 + a] * spot[2] + boat[12 + a];
            l[12 + a] = haul.from[a] + (deck - haul.from[a]) * k + (a === 1 ? Math.sin(Math.PI * k) * 1.9 : 0);
          }
          draw(haul.t < 0.55 ? 'swimmer' : 'saved', l, 0.5, lampPower * 0.5);
        }
        continue;
      }
      if (souls[o + 7] === 0) continue;
      const raft = souls[o + 5] === 1;
      const [h, sx, sz] = slope(souls[o], souls[o + 2], 1.2);
      onSlope(m, souls[o], h - (raft ? 0.05 : 0.02) + Math.sin(time * 2 + i) * 0.04, souls[o + 2], sx, sz, souls[o + 6] + Math.sin(time * 0.7 + i) * 0.4);
      draw(raft ? 'raft' : 'swimmer', m, 0.6, 3 + lampPower);
      if (pass === 'main') this.lamps.push({ p: [souls[o], h + (raft ? 2.1 : 1.0), souls[o + 2]], c: [1, 0.35, 0.12], size: raft ? 3.2 : 2.4, k: (Math.sin(time * 5 + i * 2) > 0.3 ? 1 : 0.15) * (0.5 + lampPower * 0.12) });
    }
    if (pass === 'shadow') return;
    const floaters = sim.floaters;
    for (let i = 0; i < state[S.floaters]; i += 1) { const o = i * FLOATER_STRIDE; onSlope(m, floaters[o], floaters[o + 1] - 0.06, floaters[o + 2], floaters[o + 3], floaters[o + 4], floaters[o + 5] + Math.sin(time * 0.4 + i) * 0.6, 1.25); draw('duck', m, 0.4); }
    if (state[S.job] === 2) {
      const [px, pz] = [state[S.post], state[S.post + 1]];
      const [h, sx, sz] = slope(px, pz, 2);
      onSlope(m, px, h - 0.1, pz, sx * 0.7, sz * 0.7, 0.7);
      const on = Math.sin(time * 4) > -0.2 ? 3 + lampPower : 0.3;
      draw('buoyPost', m, 0.7, on);
      if (pass === 'main') this.lamps.push({ p: [px + m[4] * 3.6, h + m[5] * 3.6, pz + m[6] * 3.6], c: [1, 0.72, 0.15], size: 5, k: on * 0.13 });
      if (this.marks.goods) {
        const at = sim.oil;
        for (let i = 0; i + 1 < at.length; i += 2) {
          const [y, tx, tz] = slope(at[i], at[i + 1], 1.5);
          onSlope(m, at[i], y - 0.15 + Math.sin(time * 1.3 + i) * 0.08, at[i + 1], tx + Math.sin(time * 0.9 + i) * 0.12, tz + Math.cos(time * 0.8 + i) * 0.12, i * 1.7 + Math.sin(time * 0.2 + i) * 0.3);
          draw(i % 4 ? 'carton' : 'crate', m, 0.8);
        }
      }
      if (pass === 'main') this.barrier(sim, state, boat, draw);
    }
    const gate = state[S.gate];
    this.marks.gates.forEach(([x, z, yaw], i) => {
      if (i < gate - 1 || (pass === 'mirror' && i !== gate)) return;
      const live = i === gate;
      const blink = Math.sin(time * 4) > -0.2 ? 1 : 0.1;
      for (const s of [-1, 1]) {
        const [bx, bz] = [x + Math.cos(yaw) * 14 * s, z - Math.sin(yaw) * 14 * s];
        const [h, sx, sz] = slope(bx, bz, 2);
        onSlope(m, bx, h - 0.1, bz, sx * 0.7, sz * 0.7, i + s);
        const on = i < gate ? 0 : live ? blink * (3 + lampPower) : 0.4;
        draw(s > 0 ? 'buoyRed' : 'buoyGreen', m, 0.7, on);
        if (pass === 'main' && on > 0) this.lamps.push({ p: [bx + m[4] * 3.6, h + m[5] * 3.6, bz + m[6] * 3.6], c: s > 0 ? [1, 0.12, 0.06] : [0.1, 1, 0.4], size: live ? 5 : 2.5, k: on * 0.13 });
      }
    });
    if (this.marks.home) {
      const [x, z] = this.marks.home;
      const [h, sx, sz] = slope(x, z, 4);
      onSlope(m, x, h - 0.2, z, sx * 0.5, sz * 0.5, 0.4);
      const on = Math.sin(time * 1.6) > 0 ? 1 : 0.15;
      draw('home', m, 0.7, on * (4 + lampPower));
      if (pass === 'main') this.lamps.push({ p: [x + m[4] * 6.4, h + m[5] * 6.4, z + m[6] * 6.4], c: [0.2, 1, 0.7], size: 6, k: on * (0.5 + lampPower * 0.1) });
    }
    const [ex, , ez] = this.eye;
    this.marks.rocks.forEach((r, i) => {
      if (pass === 'mirror' && Math.hypot(r.x - ex, r.z - ez) > 260) return;
      compose(m, [r.x, 0, r.z], [0, Math.sin(r.x), 0, Math.cos(r.x)], r.r);
      draw((['rock0', 'rock1', 'rock2'] as const)[i % 3], m);
    });
    if (pass === 'main') for (const [x, z, r, light] of this.marks.islands) {
      compose(m, [x, -4, z], [0, Math.sin(x), 0, Math.cos(x)], r);
      m[4] *= 0.8; m[5] *= 0.8; m[6] *= 0.8;
      draw(x > 0 ? 'island0' : 'island1', m);
      if (light) {
        compose(m, [x, 17, z], [0, 0, 0, 1], 1.5);
        draw('lighthouse', m, 0, 12);
        const beat = Math.pow(Math.max(0, Math.cos(time * 0.9)), 24);
        this.lamps.push({ p: [x, 46, z], c: [1, 0.93, 0.75], size: 26, k: beat * (0.8 + lampPower * 0.5) });
      }
    }
  }

  /** The floating barrier, float by float from the post to the stern. */
  private barrier(sim: SwellSim, state: Float32Array, boat: Mat4, draw: (name: MeshName, m: Mat4, wet?: number) => void) {
    const at = sim.boom, n = at.length / 2;
    if (n < 2) return;
    const m = this.model;
    const last = state[S.laying] ? n : n - 1;
    let [x0, z0] = [at[0], at[1]];
    let y0 = sim.seaAt(x0, z0);
    for (let i = 1; i <= last; i += 1) {
      const aboard = i === n;
      const x1 = aboard ? boat[12] - boat[8] * 6.7 : at[i * 2], z1 = aboard ? boat[14] - boat[10] * 6.7 : at[i * 2 + 1];
      const y1 = aboard ? boat[13] - boat[9] * 6.7 + 0.5 : sim.seaAt(x1, z1);
      const d: Vec3 = [x1 - x0, y1 - y0, z1 - z0], len = Math.hypot(...d);
      if (len > 0.3 && len < 40) {
        const f = normalize(d), side = Math.hypot(f[0], f[2]) || 1, k = Math.min(1.6, len / 3.35);
        m.set([f[2] / side, 0, -f[0] / side, 0, (-f[1] * f[0]) / side, side, (-f[1] * f[2]) / side, 0, f[0] * k, f[1] * k, f[2] * k, 0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1]);
        draw('float', m, 0.8);
      }
      [x0, y0, z0] = [x1, y1, z1];
    }
  }

  /** Puts the oil and the light of the fire where the shaders look for them. */
  private jobs(sim: SwellSim, state: Float32Array, time: number) {
    const heat = state[S.job] === 1 ? state[S.flames] + state[S.flames + 1] + state[S.flames + 2] : 0;
    const flicker = 0.85 + 0.15 * Math.sin(time * 11.3) * Math.sin(time * 7.1 + 1);
    this.blaze[0] = state[S.towPos]; this.blaze[1] = state[S.towPos + 1] + 4.2; this.blaze[2] = state[S.towPos + 2];
    this.blaze[3] = (heat / 3) * flicker * (1.1 + this.look.lamps * 0.12);
    this.oilBox[3] = 0;
    if (state[S.job] !== 2 || this.marks.goods) return;
    const at = sim.oil, n = Math.min(OIL, at.length / 2);
    if (!n) return;
    let [cx, cz] = [0, 0];
    for (let i = 0; i < OIL; i += 1) { const j = (i % n) * 2; this.oil.set([at[j], at[j + 1], i < n ? 8.4 + (i % 3) * 1.1 : 0.001, 0], i * 4); if (i < n) { cx += at[j] / n; cz += at[j + 1] / n; } }
    let r = 0;
    for (let i = 0; i < n; i += 1) r = Math.max(r, Math.hypot(at[i * 2] - cx, at[i * 2 + 1] - cz));
    this.oilBox[0] = cx; this.oilBox[1] = cz; this.oilBox[2] = r + 24; this.oilBox[3] = 1;
  }
  private readonly oilBox: [number, number, number, number] = [0, 0, 0, 0];

  // ---- a frame --------------------------------------------------------------------------------------------------

  /** `seaTime` is simulation time; `dt` the time since the last picture; `phase` where between two wave ticks. */
  render(sim: SwellSim, boat: Mat4, view: View, dt: number, phase: number) {
    const gl = this.gl;
    if (!this.hdr || !this.mirror || gl.isContextLost()) return;
    this.frame += 1;
    const state = sim.state;
    const time = state[S.time];
    this.eye = view.eye;
    this.uploadWaves(sim, time, Math.max(0.001, Math.min(0.1, dt)));
    this.storm(dt);
    this.lamps = [];
    for (const haul of this.hauls) if (haul) haul.t = Math.min(1, haul.t + dt * 0.85);

    const { w, h } = this.sizes;
    const aspect = w / h;
    perspective(this.proj, view.fov, aspect, 0.3, 16000);
    lookAt(this.view, view.eye, view.at);
    multiply(this.viewProj, this.proj, this.view);
    invert(this.inv, this.viewProj);
    const right: Vec3 = [this.view[0], this.view[4], this.view[8]], up: Vec3 = [this.view[1], this.view[5], this.view[9]];

    const aheadB: Vec3 = [boat[8], boat[9], boat[10]];
    const lampAt = (x: number, y: number, z: number): Vec3 => [boat[0] * x + boat[4] * y + boat[8] * z + boat[12], boat[1] * x + boat[5] * y + boat[9] * z + boat[13], boat[2] * x + boat[6] * y + boat[10] * z + boat[14]];
    this.spot = { pos: lampAt(0, 3.75, 1.9), dir: normalize([aheadB[0], aheadB[1] * 0.4 - 0.1, aheadB[2]]), on: this.look.lamps > 3.5 ? this.look.lamps * 0.16 : 0 };

    this.jobs(sim, state, time);
    this.paintWake(state, boat, time, sim);

    // Shadows of the hulls.
    const useShadow = Math.max(...this.sunColor) > 0.25;
    if (useShadow) {
      const c: Vec3 = [boat[12], boat[13] + 1, boat[14]];
      lookAt(this.tmp, [c[0] + this.sunDir[0] * 60, c[1] + this.sunDir[1] * 60, c[2] + this.sunDir[2] * 60], c);
      ortho(this.shadowVP, 17, 17, 1, 140);
      multiply(this.shadowVP, this.shadowVP, this.tmp);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo);
      gl.viewport(0, 0, this.shadow.size, this.shadow.size);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      const p = this.programs.depth.use().m('uViewProj', this.shadowVP);
      this.solids(p, sim, state, boat, time, 'shadow');
    }

    const drawSolids = (vp: Mat4, pass: 'main' | 'mirror', clip: number) => {
      const p = this.light(this.programs.solid.use(), time).m('uViewProj', vp).tex('uShadow', this.shadow.tex).m('uShadowMat', this.shadowVP)
        .f('uShadowOn', useShadow ? 1 : 0).f('uClip', clip).f('uClipOn', pass === 'mirror' ? 1 : 0).f('uSnow', this.look.snow);
      this.solids(p, sim, state, boat, time, pass);
    };

    // What the water mirrors: the hulls, flipped about the water beside the boat.
    const level = sim.seaAt(boat[12], boat[14]);
    const flip = mat4(); flip[5] = -1; flip[13] = 2 * level;
    multiply(this.mirrorVP, this.viewProj, flip);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.fbo);
    gl.viewport(0, 0, this.mirror.w, this.mirror.h);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSolids(this.mirrorVP, 'mirror', level);

    // The main picture.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms ? this.ms.fbo : this.hdr.fbo);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.light(this.programs.backdrop.use(), time).m('uInv', this.inv).f('uDisc', this.look.dark > 0.5 ? 0 : 1);
    this.full();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    drawSolids(this.viewProj, 'main', 0);

    const look: Vec3 = normalize([view.at[0] - view.eye[0], view.at[1] - view.eye[1], view.at[2] - view.eye[2]]);
    const hfov = 2 * Math.atan(Math.tan(view.fov / 2) * aspect);
    const wide = look[1] < -0.55 || view.eye[1] > 60 ? Math.PI : Math.min(Math.PI, hfov / 2 / Math.max(0.35, Math.cos(Math.asin(look[1]))) + 0.35);
    // Steep waves carry the grid several metres sideways, so its tip sits well behind the lens.
    const yaw = Math.atan2(look[0], look[2]), back = Math.min(12, this.heave * 1.3);
    const wind = Math.hypot(state[S.wind], state[S.wind + 2]) || 1;
    this.light(this.programs.sea.use(), time).m('uViewProj', this.viewProj).f('uCentre', view.eye[0] - Math.sin(yaw) * back, view.eye[2] - Math.cos(yaw) * back).f('uYaw', yaw).f('uHalf', wide)
      .tex('uDispA0', this.dispA[0]).tex('uDispA1', this.dispA[1]).tex('uDispB', this.dispB).tex('uSlopeA0', this.slopeA[0]).tex('uSlopeA1', this.slopeA[1]).tex('uSlopeB', this.slopeB).tex('uSlopeC', this.slopeC)
      .f('uPatch', sim.patch(0), sim.patch(1), sim.patch(2)).f('uPhase', phase).tex('uWake', this.wake.tex).f('uWakeAt', state[S.pos], state[S.pos + 2], WAKE_SPAN, 0).tex('uFoamTex', this.foam.tex)
      .tex('uMirror', this.mirror.tex).f('uMirrorOn', 1).f('uScreen', w, h).f('uDeep', ...this.look.deep).f('uShallow', ...this.look.shallow).f('uWind', wind).f('uWindDir', state[S.wind] / wind, state[S.wind + 2] / wind)
      .f('uRain', this.look.rain).tex('uShadow', this.shadow.tex).m('uShadowMat', this.shadowVP).f('uShadowOn', useShadow ? 1 : 0)
      .v4('uOil', this.oil).f('uOilBox', ...this.oilBox);
    gl.bindVertexArray(this.seaGrid.vao);
    gl.drawElements(gl.TRIANGLES, this.seaGrid.count, gl.UNSIGNED_INT, 0);

    this.towLine(state, lampAt, time);
    this.heavingLine(state, sim, lampAt, time);
    this.soft(sim, right, up, time, lampAt);

    if (this.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr.fbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    this.finish(time);
  }

  private storm(dt: number) {
    this.flash *= Math.exp(-dt * 5.5);
    if (!this.look.lightning || this.reducedMotion) { this.flash = 0; return; }
    this.nextFlash -= dt;
    if (this.nextFlash <= 0) { this.flash = 0.35 + Math.random() * 0.5; this.nextFlash = Math.random() < 0.35 ? 0.16 : 5 + Math.random() * 9; this.onThunder?.(); }
  }
  /** Significant wave height of the sea on show, m. */
  heave = 1;
  onThunder: (() => void) | null = null;

  private towLine(state: Float32Array, lampAt: (x: number, y: number, z: number) => Vec3, time: number) {
    if (!state[S.hooked]) return;
    const a = lampAt(0, 1.75, -5.35);
    const t = compose(this.tmp, state.subarray(S.towPos, S.towPos + 3), state.subarray(S.towQuat, S.towQuat + 4));
    const b: Vec3 = [t[4] * 2.6 + t[8] * 9.4 + t[12], t[5] * 2.6 + t[9] * 9.4 + t[13], t[6] * 2.6 + t[10] * 9.4 + t[14]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const hot = Math.max(0, (state[S.tension] - 0.55) / 0.45);
    this.rope(a, b, Math.max(0.15, Math.sqrt(Math.max(0, 44 - d)) * 0.9) * (1 - state[S.tension]), [0.8 + hot * 1.5, 0.62 * (1 - hot * 0.8), 0.18 * (1 - hot)], time);
  }

  /** The line thrown to whoever is being lifted. */
  private heavingLine(state: Float32Array, sim: SwellSim, lampAt: (x: number, y: number, z: number) => Vec3, time: number) {
    if (state[S.hold] <= 0.02) return;
    const souls = sim.souls;
    let at = -1, near = 11;
    for (let i = 0; i < state[S.souls]; i += 1) {
      const o = i * SOUL_STRIDE;
      const d = Math.hypot(souls[o] - state[S.pos], souls[o + 2] - state[S.pos + 2]);
      if (souls[o + 3] === 0 && d < near) { near = d; at = o; }
    }
    if (at < 0) return;
    const [l, r] = [lampAt(1.9, 1.9, -2.6), lampAt(-1.9, 1.9, -2.6)];
    const to: Vec3 = [souls[at], sim.seaAt(souls[at], souls[at + 2]) + 0.7, souls[at + 2]];
    const from = Math.hypot(l[0] - to[0], l[2] - to[2]) < Math.hypot(r[0] - to[0], r[2] - to[2]) ? l : r;
    const k = Math.min(1, state[S.hold] * 3);
    this.rope(from, [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + (1 - k) * 1.2, from[2] + (to[2] - from[2]) * k], 0.5, [1.5, 1.1, 0.5], time);
  }

  private rope(a: Vec3, b: Vec3, sag: number, tint: Vec3, time: number) {
    const gl = this.gl;
    const data = new Float32Array(21 * 2 * 7);
    for (let i = 0; i <= 20; i += 1) {
      const k = i / 20;
      const p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
      for (const s of [0, 1]) data.set([...p, s * 2 - 1, b[0] - a[0], b[1] - a[1], b[2] - a[2]], (i * 2 + s) * 7);
    }
    gl.bindVertexArray(this.line.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    this.light(this.programs.line.use(), time).m('uViewProj', this.viewProj).f('uTint', ...tint);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 42);
  }

  /** Everything see-through: spray, lamp halos, rain or snow. */
  private soft(sim: SwellSim, right: Vec3, up: Vec3, time: number, lampAt: (x: number, y: number, z: number) => Vec3) {
    const gl = this.gl;
    gl.depthMask(false); gl.enable(gl.BLEND);
    const flush = (n: number) => {
      gl.bindVertexArray(this.cards.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cards.at); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.cardAt, 0, n * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cards.val); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.cardVal, 0, n * 4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    };
    const card = (i: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number) => {
      const o = i * 4;
      this.cardAt[o] = x; this.cardAt[o + 1] = y; this.cardAt[o + 2] = z; this.cardAt[o + 3] = size;
      this.cardVal[o] = r; this.cardVal[o + 1] = g; this.cardVal[o + 2] = b; this.cardVal[o + 3] = a;
    };
    const smoke = this.smoke(sim.state, time, card);
    if (smoke) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.light(this.programs.spray.use(), time).m('uViewProj', this.viewProj).f('uRight', ...right).f('uUp', ...up);
      flush(smoke);
      const tongues = this.flames(sim.state, time, card);
      if (tongues) { this.programs.fire.use().m('uViewProj', this.viewProj).f('uRight', ...right).f('uUp', 0, 1, 0).f('uTime', time); flush(tongues); }
      const water = this.jet(sim.state, lampAt, time, card);
      if (water) { this.light(this.programs.spray.use(), time).f('uUp', ...up); flush(water); }
    }
    const n = Math.min(MAX_CARDS, sim.packSpray());
    if (n) {
      const s = sim.spray;
      for (let i = 0; i < n; i += 1) {
        const o = i * SPRAY_STRIDE, age = s[o + 3];
        this.cardAt.set([s[o], s[o + 1], s[o + 2], s[o + 4]], i * 4);
        this.cardVal.set([1, 1, 1, (1 - age) * Math.min(1, age * 9) * 0.5], i * 4);
      }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.light(this.programs.spray.use(), time).m('uViewProj', this.viewProj).f('uRight', ...right).f('uUp', ...up);
      flush(n);
    }
    if (this.look.rain > 0 || this.look.snow > 0) {
      const state = sim.state;
      const snowy = this.look.snow > 0;
      const fall: Vec3 = snowy ? [state[S.wind] * 0.35, -1.6, state[S.wind + 2] * 0.35] : [state[S.wind] * 0.5, -11, state[S.wind + 2] * 0.5];
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.light(this.programs.fall.use(), time).m('uViewProj', this.viewProj).f('uFall', ...fall).f('uRight', ...right).f('uSnowy', snowy ? 1 : 0);
      gl.bindVertexArray(this.fall.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(this.fall.count * Math.max(this.look.rain, this.look.snow * 0.45)));
    }
    const L = this.look.lamps;
    if (L > 1.5) {
      const add = (p: Vec3, c: Vec3, size: number, k: number) => this.lamps.push({ p, c, size, k });
      add(lampAt(0.42, 4.86, -1.25), [1, 0.15, 0.08], 1.1, L * 0.06);
      add(lampAt(-0.42, 4.86, -1.25), [0.1, 1, 0.4], 1.1, L * 0.06);
      add(lampAt(0, 5.45, -1.24), [0.45, 0.65, 1], 2.4, (Math.sin(time * 9) > 0.2 ? 1 : 0.1) * L * 0.06);
    }
    let c = 0;
    for (const l of this.lamps) { if (c >= MAX_CARDS) break; const d = Math.hypot(l.p[0] - this.eye[0], l.p[1] - this.eye[1], l.p[2] - this.eye[2]); this.cardAt.set([...l.p, l.size * (1 + d * 0.012)], c * 4); this.cardVal.set([...l.c, l.k * Math.exp(-d * this.look.haze * 0.7)], c * 4); c += 1; }
    if (c) {
      gl.blendFunc(gl.ONE, gl.ONE);
      this.programs.halo.use().m('uViewProj', this.viewProj).f('uRight', ...right).f('uUp', ...up);
      flush(c);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  /** World place of a seat of fire on the trawler's deck. */
  private seat(state: Float32Array, i: number): Vec3 {
    const t = compose(this.tmp, state.subarray(S.towPos, S.towPos + 3), state.subarray(S.towQuat, S.towQuat + 4));
    const z = (i - 1) * 6, y = 1.7;
    return [t[4] * y + t[8] * z + t[12], t[5] * y + t[9] * z + t[13], t[6] * y + t[10] * z + t[14]];
  }

  /** Smoke off the trawler, white steam where the water lands. Drawn far end first, as it blows away from the eye or toward it. */
  private smoke(state: Float32Array, time: number, card: CardFn): number {
    if (state[S.job] !== 1) return 0;
    let n = 0;
    const [wx, wz] = [state[S.wind], state[S.wind + 2]];
    const puffs = this.quality === 'high' ? 26 : 15;
    for (let i = 0; i < 3; i += 1) {
      const p = this.seat(state, i), heat = state[S.flames + i], wet = state[S.jetHit] === i;
      const tone = wet ? 0.8 : 0.045 + (1 - heat) * 0.3, thick = wet ? 0.5 : 0.2 + heat * 0.65;
      for (let k = 0; k < puffs; k += 1) {
        const life = (time * 0.17 + k / puffs + i * 0.31) % 1, seed = Math.floor(time * 0.17 + k / puffs + i * 0.31) * 7 + k * 3 + i;
        const go = life * 6, sway = Math.sin(seed * 5.1) * (0.4 + life * 4);
        card(n, p[0] + wx * go * 0.42 + sway, p[1] + 1.2 + go * (3.1 - Math.min(2, Math.hypot(wx, wz) * 0.07)), p[2] + wz * go * 0.42 + Math.cos(seed * 3.7) * (0.4 + life * 4), 1.1 + life * 7.5, tone, tone, tone * 1.02, thick * Math.min(1, life * 7) * (1 - life) ** 1.3);
        n += 1;
      }
    }
    return n;
  }

  private flames(state: Float32Array, time: number, card: CardFn): number {
    let n = 0;
    for (let i = 0; i < 3; i += 1) {
      const heat = state[S.flames + i];
      if (heat <= 0) continue;
      const p = this.seat(state, i);
      const lean = [state[S.wind] * 0.05, state[S.wind + 2] * 0.05];
      for (let k = 0; k < 7; k += 1) {
        const a = k * 2.4 + i, r = 0.35 + (k % 3) * 0.75, size = (1.5 + (k % 4) * 0.5) * (0.45 + 0.75 * heat) * (0.94 + 0.06 * Math.sin(time * 9 + k * 2));
        card(n, p[0] + Math.sin(a) * r + lean[0] * size, p[1] + size * 0.86, p[2] + Math.cos(a) * r + lean[1] * size, size, 1, (k * 0.37 + i * 0.61) % 1, 0, (0.55 + heat * 0.9) * 1.5);
        n += 1;
      }
      this.lamps.push({ p: [p[0], p[1] + 2.4, p[2]], c: [1, 0.36, 0.08], size: 9, k: heat * (0.16 + 0.03 * Math.sin(time * 13 + i)) });
    }
    return n;
  }

  /** The water cannon: a rope of drops from the bow to where the core says it lands. */
  private jet(state: Float32Array, lampAt: (x: number, y: number, z: number) => Vec3, time: number, card: CardFn): number {
    if (!state[S.jetOn]) return 0;
    const a = lampAt(0, 2.5, 4.2), b: Vec3 = [state[S.jet], state[S.jet + 1], state[S.jet + 2]];
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]), rise = 1.5 + d * 0.13, drops = this.quality === 'high' ? 90 : 54;
    let n = 0;
    for (let i = 0; i < drops; i += 1) {
      const k = (i / drops + time * 1.5) % 1, s = Math.sin(i * 12.9) * 43758.5, j = s - Math.floor(s) - 0.5, loose = 0.08 + k * k * 1.3;
      card(n, a[0] + (b[0] - a[0]) * k + j * loose, a[1] + (b[1] - a[1]) * k + rise * 4 * k * (1 - k) + Math.sin(i * 7.7) * 0.5 * loose, a[2] + (b[2] - a[2]) * k + Math.sin(i * 4.3) * 0.5 * loose, 0.2 + k * 0.66, 1.5, 1.6, 1.7, 0.95 - k * 0.4);
      n += 1;
    }
    for (let i = 0; i < 22; i += 1) {
      const k = (i / 22 + time * 1.9) % 1, q = i * 2.4;
      card(n, b[0] + Math.sin(q) * k * 2.6, b[1] + 0.2 + k * (2.6 - k * 2.4), b[2] + Math.cos(q) * k * 2.6, 0.35 + k * 1.1, 1.2, 1.25, 1.3, 0.55 * (1 - k));
      n += 1;
    }
    return n;
  }

  private finish(time: number) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    let from: Target = this.hdr!;
    const down = this.programs.down.use();
    this.blooms.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo); gl.viewport(0, 0, b.w, b.h); down.tex('uTex', from.tex).f('uPx', 1 / from.w, 1 / from.h).f('uFirst', i === 0 ? 1 : 0); this.full(); from = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const upward = this.programs.up.use();
    for (let i = this.blooms.length - 2; i >= 0; i -= 1) { const b = this.blooms[i], s = this.blooms[i + 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo); gl.viewport(0, 0, b.w, b.h); upward.tex('uTex', s.tex).f('uPx', 1 / s.w, 1 / s.h); this.full(); }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.sizes.w, this.sizes.h);
    this.programs.finish.use().tex('uTex', this.hdr!.tex).tex('uBloom', this.blooms[0]?.tex ?? null).f('uExposure', this.look.exposure).f('uTint', ...this.look.tint).f('uSat', this.look.saturation)
      .f('uTime', this.reducedMotion ? 0 : time).f('uDrops', this.reducedMotion ? 0 : this.look.rain * 0.8).f('uScreen', this.sizes.w, this.sizes.h);
    this.full();
  }

  /** World point to CSS pixels. */
  project(p: Vec3): { x: number; y: number; behind: boolean } {
    const m = this.viewProj;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
    return { x: (x * 0.5 + 0.5) * this.sizes.cssW, y: (0.5 - y * 0.5) * this.sizes.cssH, behind: w < 0 };
  }
  get size() { return { w: this.sizes.cssW, h: this.sizes.cssH }; }

  dispose() {
    this.dropSized();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
