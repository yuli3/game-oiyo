// Deep Probe: the few WebGL2 helpers the renderer needs, instead of a 3D engine (same as Swell Rescue's).
export type GL = WebGL2RenderingContext;
export type Mat4 = Float32Array;
export type Vec3 = [number, number, number];

export const mat4 = (): Mat4 => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };

export function multiply(out: Mat4, a: Mat4, b: Mat4): Mat4 {
  const r = out === a || out === b ? new Float32Array(16) : out;
  for (let c = 0; c < 4; c += 1) for (let i = 0; i < 4; i += 1) {
    r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
  }
  if (r !== out) out.set(r);
  return out;
}

export function perspective(out: Mat4, fovy: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect; out[5] = f; out[10] = (far + near) / (near - far); out[11] = -1; out[14] = (2 * far * near) / (near - far);
  return out;
}

export function ortho(out: Mat4, r: number, t: number, near: number, far: number): Mat4 {
  out.fill(0);
  out[0] = 1 / r; out[5] = 1 / t; out[10] = 2 / (near - far); out[14] = (far + near) / (near - far); out[15] = 1;
  return out;
}

export const normalize = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function lookAt(out: Mat4, eye: Vec3, at: Vec3, up: Vec3 = [0, 1, 0]): Mat4 {
  const z = normalize([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  out.set([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  return out;
}

export function invert(out: Mat4, m: Mat4): Mat4 {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  out.set([
    (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
    (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
    (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
    (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d,
  ]);
  return out;
}

/** Position, unit quaternion (x y z w) and scale to a model matrix. */
export function compose(out: Mat4, p: ArrayLike<number>, q: ArrayLike<number>, s = 1): Mat4 {
  const [x, y, z, w] = [q[0], q[1], q[2], q[3]];
  out[0] = (1 - 2 * (y * y + z * z)) * s; out[1] = 2 * (x * y + z * w) * s; out[2] = 2 * (x * z - y * w) * s; out[3] = 0;
  out[4] = 2 * (x * y - z * w) * s; out[5] = (1 - 2 * (x * x + z * z)) * s; out[6] = 2 * (y * z + x * w) * s; out[7] = 0;
  out[8] = 2 * (x * z + y * w) * s; out[9] = 2 * (y * z - x * w) * s; out[10] = (1 - 2 * (x * x + y * y)) * s; out[11] = 0;
  out[12] = p[0]; out[13] = p[1]; out[14] = p[2]; out[15] = 1;
  return out;
}

/** A thing sitting on a slope: up leans to (-sx, 1, -sz), turned by yaw. */
export function onSlope(out: Mat4, x: number, y: number, z: number, sx: number, sz: number, yaw: number, s = 1): Mat4 {
  const up = normalize([sx, 1, sz]);
  const ahead: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const side = normalize(cross(up, ahead));
  const f = cross(side, up);
  out.set([side[0] * s, side[1] * s, side[2] * s, 0, up[0] * s, up[1] * s, up[2] * s, 0, f[0] * s, f[1] * s, f[2] * s, 0, x, y, z, 1]);
  return out;
}

export class Program {
  readonly program: WebGLProgram;
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  private units = new Map<string, number>();
  private readonly shaders: WebGLShader[];

  constructor(private readonly gl: GL, vertex: string, fragment: string, readonly name = '') {
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, `#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DShadow;\n${src}`);
      gl.compileShader(s);
      return s;
    };
    this.shaders = [make(gl.VERTEX_SHADER, vertex), make(gl.FRAGMENT_SHADER, fragment)];
    this.program = gl.createProgram()!;
    this.shaders.forEach((s) => gl.attachShader(this.program, s));
    gl.linkProgram(this.program);
  }

  /** True once the driver has finished (asks without blocking where it can). */
  ready(parallel: { COMPLETION_STATUS_KHR: number } | null): boolean {
    return !parallel || this.gl.getProgramParameter(this.program, parallel.COMPLETION_STATUS_KHR) === true;
  }

  check() {
    if (this.gl.getProgramParameter(this.program, this.gl.LINK_STATUS)) return;
    const log = this.shaders.map((s) => this.gl.getShaderInfoLog(s) ?? '').join('\n');
    throw new Error(`shader ${this.name}: ${log} ${this.gl.getProgramInfoLog(this.program) ?? ''}`);
  }

  use(): this { this.gl.useProgram(this.program); return this; }
  private loc(n: string) {
    let l = this.at.get(n);
    if (l === undefined) { l = this.gl.getUniformLocation(this.program, n); this.at.set(n, l); }
    return l;
  }
  f(n: string, ...v: number[]): this {
    const l = this.loc(n);
    if (!l) return this;
    if (v.length === 1) this.gl.uniform1f(l, v[0]);
    else if (v.length === 2) this.gl.uniform2f(l, v[0], v[1]);
    else if (v.length === 3) this.gl.uniform3f(l, v[0], v[1], v[2]);
    else this.gl.uniform4f(l, v[0], v[1], v[2], v[3]);
    return this;
  }
  /** An array of vec4. */
  v4(n: string, v: Float32Array): this { const l = this.loc(n); if (l) this.gl.uniform4fv(l, v); return this; }
  m(n: string, v: Mat4): this { const l = this.loc(n); if (l) this.gl.uniformMatrix4fv(l, false, v); return this; }
  tex(n: string, t: WebGLTexture | null): this {
    const l = this.loc(n);
    if (!l) return this;
    let u = this.units.get(n);
    if (u === undefined) { u = this.units.size; this.units.set(n, u); this.gl.uniform1i(l, u); }
    this.gl.activeTexture(this.gl.TEXTURE0 + u);
    this.gl.bindTexture(this.gl.TEXTURE_2D, t);
    return this;
  }
}

export interface TexOptions { internal: number; format: number; type: number; filter?: number; mag?: number; wrap?: number; wrapT?: number; data?: ArrayBufferView | null; mips?: boolean }
export function texture(gl: GL, w: number, h: number, o: TexOptions): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (o.mips) gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, o.internal, w, h);
  else gl.texImage2D(gl.TEXTURE_2D, 0, o.internal, w, h, 0, o.format, o.type, o.data ?? null);
  if (o.mips && o.data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, o.format, o.type, o.data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.filter ?? (o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.mag ?? gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.wrap ?? gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.wrapT ?? o.wrap ?? gl.CLAMP_TO_EDGE);
  return t;
}

export interface Target { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number; depth: WebGLRenderbuffer | null }
export function target(gl: GL, w: number, h: number, o: Omit<TexOptions, 'data'>, depth = false): Target {
  const tex = texture(gl, w, h, o);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let rb: WebGLRenderbuffer | null = null;
  if (depth) {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h, depth: rb };
}
export function dropTarget(gl: GL, t: Target | null) {
  if (!t) return;
  gl.deleteFramebuffer(t.fbo);
  gl.deleteTexture(t.tex);
  if (t.depth) gl.deleteRenderbuffer(t.depth);
}
