// Deep Probe: the shapes, built in code. Every animal, the probe, the lift and the props are put together from these.
import type { GL } from './gl';

export interface Shape { pos: number[]; nrm: number[]; idx: number[] }
export interface Mesh { vao: WebGLVertexArrayObject; count: number; type: number; buffers: WebGLBuffer[] }

const empty = (): Shape => ({ pos: [], nrm: [], idx: [] });

/** A sphere of radius 1 (scale it into any ellipsoid). */
export function sphere(seg = 16, rings = 10): Shape {
  const s = empty();
  for (let j = 0; j <= rings; j += 1) {
    const v = j / rings, phi = v * Math.PI;
    for (let i = 0; i <= seg; i += 1) {
      const th = (i / seg) * Math.PI * 2;
      const x = Math.sin(phi) * Math.sin(th), y = Math.cos(phi), z = Math.sin(phi) * Math.cos(th);
      s.pos.push(x, y, z); s.nrm.push(x, y, z);
    }
  }
  for (let j = 0; j < rings; j += 1) for (let i = 0; i < seg; i += 1) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    s.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return s;
}

/** An upright column from y=0 to y=1, radius r0 at the foot and r1 at the top, capped. */
export function column(r0: number, r1: number, seg = 14, rings = 8): Shape {
  const s = empty();
  const slope = (r0 - r1);
  for (let j = 0; j <= rings; j += 1) {
    const y = j / rings, r = r0 + (r1 - r0) * y;
    for (let i = 0; i <= seg; i += 1) {
      const th = (i / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      const l = Math.hypot(1, slope);
      s.pos.push(sn * r, y, c * r); s.nrm.push(sn / l, slope / l, c / l);
    }
  }
  for (let j = 0; j < rings; j += 1) for (let i = 0; i < seg; i += 1) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    s.idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const top = s.pos.length / 3;
  s.pos.push(0, 1, 0); s.nrm.push(0, 1, 0);
  for (let i = 0; i <= seg; i += 1) { const th = (i / seg) * Math.PI * 2; s.pos.push(Math.sin(th) * r1, 1, Math.cos(th) * r1); s.nrm.push(0, 1, 0); }
  for (let i = 0; i < seg; i += 1) s.idx.push(top, top + 1 + i, top + 2 + i);
  return s;
}

/** A ring lying in the x-y plane (its hole looks along z), radius 1, tube radius `tube`. */
export function torus(tube = 0.08, seg = 40, side = 8): Shape {
  const s = empty();
  for (let j = 0; j <= seg; j += 1) {
    const u = (j / seg) * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
    for (let i = 0; i <= side; i += 1) {
      const v = (i / side) * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
      s.pos.push((1 + tube * cv) * cu, (1 + tube * cv) * su, tube * sv); s.nrm.push(cv * cu, cv * su, sv);
    }
  }
  for (let j = 0; j < seg; j += 1) for (let i = 0; i < side; i += 1) {
    const a = j * (side + 1) + i, b = a + side + 1;
    s.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return s;
}

/** A box from -1 to 1 on each axis. */
export function box(): Shape {
  const s = empty();
  const faces: [number[], number[], number[]][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  for (const [n, u, v] of faces) {
    const base = s.pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      s.pos.push(n[0] + u[0] * a + v[0] * b, n[1] + u[1] * a + v[1] * b, n[2] + u[2] * a + v[2] * b); s.nrm.push(...n);
    }
    s.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  return s;
}

/** A lumpy stone: a sphere pushed in and out by a few waves. */
export function stone(seed: number): Shape {
  const s = sphere(12, 8);
  for (let i = 0; i < s.pos.length; i += 3) {
    const [x, y, z] = [s.pos[i], s.pos[i + 1], s.pos[i + 2]];
    const k = 1 + 0.18 * Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.3) + 0.1 * Math.sin(y * 4.3 + seed * 0.7);
    s.pos[i] = x * k; s.pos[i + 1] = y * k * 0.7; s.pos[i + 2] = z * k;
  }
  return s;
}

/** A small fish along +z, nose at z=0.5, tail fin at z=-0.5. Belly is y < 0. */
export function fish(): Shape {
  const s = empty();
  const seg = 8, rings = 10;
  for (let j = 0; j <= rings; j += 1) {
    const t = j / rings, z = 0.5 - t;
    const r = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.13 + (t > 0.85 ? (t - 0.85) * 1.6 : 0);
    for (let i = 0; i <= seg; i += 1) {
      const th = (i / seg) * Math.PI * 2;
      const x = Math.sin(th) * r * (t > 0.85 ? 0.12 : 0.55), y = Math.cos(th) * r;
      s.pos.push(x, y, z); s.nrm.push(Math.sin(th), Math.cos(th) * 0.8, 0.2);
    }
  }
  for (let j = 0; j < rings; j += 1) for (let i = 0; i < seg; i += 1) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    s.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return s;
}

/** A jellyfish of radius 1: a bell (y >= 0) and eight trailing tentacles made of thin strips (y < 0). */
export function jelly(): Shape {
  const s = empty();
  const seg = 14, rings = 6;
  for (let j = 0; j <= rings; j += 1) {
    const phi = (j / rings) * Math.PI * 0.5;
    for (let i = 0; i <= seg; i += 1) {
      const th = (i / seg) * Math.PI * 2;
      const x = Math.sin(phi) * Math.sin(th), y = Math.cos(phi) * 0.75 + 0.01, z = Math.sin(phi) * Math.cos(th);
      s.pos.push(x, y, z); s.nrm.push(x, y, z);
    }
  }
  for (let j = 0; j < rings; j += 1) for (let i = 0; i < seg; i += 1) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    s.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  for (let k = 0; k < 8; k += 1) {
    const th = (k / 8) * Math.PI * 2, x = Math.sin(th) * 0.7, z = Math.cos(th) * 0.7;
    const base = s.pos.length / 3;
    for (let j = 0; j <= 6; j += 1) {
      const y = -0.03 - j * 0.42;
      s.pos.push(x - 0.04, y, z, x + 0.04, y, z); s.nrm.push(Math.sin(th), 0, Math.cos(th), Math.sin(th), 0, Math.cos(th));
    }
    for (let j = 0; j < 6; j += 1) { const a = base + j * 2; s.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  return s;
}

/** Several shapes in one, each moved by a 4x4 matrix (column-major). */
export function merge(parts: [Shape, ArrayLike<number>][]): Shape {
  const s = empty();
  for (const [p, m] of parts) {
    const base = s.pos.length / 3;
    for (let i = 0; i < p.pos.length; i += 3) {
      const [x, y, z] = [p.pos[i], p.pos[i + 1], p.pos[i + 2]];
      s.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      const [a, b, c] = [p.nrm[i], p.nrm[i + 1], p.nrm[i + 2]];
      // Normals of a scaled shape: the inverse transpose; for axis scales that is dividing by the scale.
      const sx = Math.hypot(m[0], m[1], m[2]) || 1, sy = Math.hypot(m[4], m[5], m[6]) || 1, sz = Math.hypot(m[8], m[9], m[10]) || 1;
      const nx = m[0] / sx / sx * a + m[4] / sy / sy * b + m[8] / sz / sz * c;
      const ny = m[1] / sx / sx * a + m[5] / sy / sy * b + m[9] / sz / sz * c;
      const nz = m[2] / sx / sx * a + m[6] / sy / sy * b + m[10] / sz / sz * c;
      const l = Math.hypot(nx, ny, nz) || 1;
      s.nrm.push(nx / l, ny / l, nz / l);
    }
    for (const i of p.idx) s.idx.push(base + i);
  }
  return s;
}

/** Translate, rotate about y then x, and scale, as a column-major matrix. */
export function place(x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0, pitch = 0): number[] {
  const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // R = Ry(yaw) * Rx(pitch)
  const r = [cy, 0, -syw, syw * sp, cp, cy * sp, syw * cp, -sp, cy * cp];
  return [r[0] * sx, r[1] * sx, r[2] * sx, 0, r[3] * sy, r[4] * sy, r[5] * sy, 0, r[6] * sz, r[7] * sz, r[8] * sz, 0, x, y, z, 1];
}

export function upload(gl: GL, s: Shape, instanced?: { buffer: WebGLBuffer; layout: [number, number, number][]; stride: number }): Mesh {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const pos = gl.createBuffer()!, nrm = gl.createBuffer()!, idx = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, nrm);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.nrm), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  if (instanced) {
    gl.bindBuffer(gl.ARRAY_BUFFER, instanced.buffer);
    for (const [loc, size, offset] of instanced.layout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, instanced.stride * 4, offset * 4);
      gl.vertexAttribDivisor(loc, 1);
    }
  }
  const big = s.pos.length / 3 > 65535;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(s.idx) : new Uint16Array(s.idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: s.idx.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, buffers: [pos, nrm, idx] };
}

export function dropMesh(gl: GL, m: Mesh | null) {
  if (!m) return;
  gl.deleteVertexArray(m.vao);
  m.buffers.forEach((b) => gl.deleteBuffer(b));
}
