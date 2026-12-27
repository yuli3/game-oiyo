/**
 * OIYO Engine v2.0 — Shared PBR 3D Core (Matrix Math, Mesh Primitives, Anisotropic Textures & Tabletop Stage).
 *
 * Official Freeze Line (2026-12-27): shared across Chess 3D, Othello 3D, Rummikub 3D, and future 3D games.
 * Keeps rendering math, anisotropic texture filtering, and tabletop stage geometry in one place so every
 * AI runtime builds game logic and content without rewriting low-level 3D boilerplate.
 */

export interface MeshData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
}

export function perspectiveMat4(fovRad: number, aspect: number, near: number, far: number, out = new Float32Array(16)): Float32Array {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.01, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function orthoMat4(left: number, right: number, bottom: number, top: number, near: number, far: number, out = new Float32Array(16)): Float32Array {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

export function lookAtMat4(
  eye: readonly [number, number, number],
  target: readonly [number, number, number],
  up: readonly [number, number, number] = [0, 1, 0],
  out = new Float32Array(16),
): Float32Array {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  const zLen = Math.hypot(zx, zy, zz) || 1;
  zx /= zLen; zy /= zLen; zz /= zLen;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  const xLen = Math.hypot(xx, xy, xz) || 1;
  xx /= xLen; xy /= xLen; xz /= xLen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function multiplyMat4(a: ArrayLike<number>, b: ArrayLike<number>, out = new Float32Array(16)): Float32Array {
  for (let col = 0; col < 4; col += 1) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function invertMat4(m: ArrayLike<number>, out = new Float32Array(16)): Float32Array | null {
  const m00 = m[0], m01 = m[1], m02 = m[2], m03 = m[3];
  const m10 = m[4], m11 = m[5], m12 = m[6], m13 = m[7];
  const m20 = m[8], m21 = m[9], m22 = m[10], m23 = m[11];
  const m30 = m[12], m31 = m[13], m32 = m[14], m33 = m[15];

  const b00 = m00 * m11 - m01 * m10;
  const b01 = m00 * m12 - m02 * m10;
  const b02 = m00 * m13 - m03 * m10;
  const b03 = m01 * m12 - m02 * m11;
  const b04 = m01 * m13 - m03 * m11;
  const b05 = m02 * m13 - m03 * m12;
  const b06 = m20 * m31 - m21 * m30;
  const b07 = m20 * m32 - m22 * m30;
  const b08 = m20 * m33 - m23 * m30;
  const b09 = m21 * m32 - m22 * m31;
  const b10 = m21 * m33 - m23 * m31;
  const b11 = m22 * m33 - m23 * m32;

  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-8) return null;
  const inv = 1 / det;

  out[0] = (m11 * b11 - m12 * b10 + m13 * b09) * inv;
  out[1] = (m02 * b10 - m01 * b11 - m03 * b09) * inv;
  out[2] = (m31 * b05 - m32 * b04 + m33 * b03) * inv;
  out[3] = (m22 * b04 - m21 * b05 - m23 * b03) * inv;
  out[4] = (m12 * b08 - m10 * b11 - m13 * b07) * inv;
  out[5] = (m00 * b11 - m02 * b08 + m03 * b07) * inv;
  out[6] = (m32 * b02 - m30 * b05 - m33 * b01) * inv;
  out[7] = (m20 * b05 - m22 * b02 + m23 * b01) * inv;
  out[8] = (m10 * b10 - m11 * b08 + m13 * b06) * inv;
  out[9] = (m01 * b08 - m00 * b10 - m03 * b06) * inv;
  out[10] = (m30 * b04 - m31 * b02 + m33 * b00) * inv;
  out[11] = (m21 * b02 - m20 * b04 - m23 * b00) * inv;
  out[12] = (m11 * b07 - m10 * b09 - m12 * b06) * inv;
  out[13] = (m00 * b09 - m01 * b07 + m02 * b06) * inv;
  out[14] = (m31 * b01 - m30 * b03 - m32 * b00) * inv;
  out[15] = (m20 * b03 - m21 * b01 + m22 * b00) * inv;
  return out;
}

export function mergeMeshes(parts: readonly MeshData[]): MeshData {
  let vertCount = 0;
  let idxCount = 0;
  for (const p of parts) {
    vertCount += p.positions.length / 3;
    idxCount += p.indices.length;
  }
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices = new Uint16Array(idxCount);
  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    positions.set(p.positions, vOff * 3);
    normals.set(p.normals, vOff * 3);
    for (let i = 0; i < p.indices.length; i += 1) {
      indices[iOff + i] = p.indices[i] + vOff;
    }
    vOff += p.positions.length / 3;
    iOff += p.indices.length;
  }
  return { positions, normals, indices };
}

export function revolveProfile(profile: readonly (readonly [number, number])[], segments = 28): MeshData {
  const rings = profile.length;
  const positions = new Float32Array(rings * segments * 3);
  const normals = new Float32Array(rings * segments * 3);
  const indices: number[] = [];

  const profNormals: [number, number][] = [];
  for (let i = 0; i < rings; i += 1) {
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(rings - 1, i + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dy, dr) || 1;
    profNormals.push([dy / len, -dr / len]);
  }

  for (let i = 0; i < rings; i += 1) {
    const [r, y] = profile[i];
    const [nr, ny] = profNormals[i];
    for (let s = 0; s < segments; s += 1) {
      const a = (s / segments) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const idx = (i * segments + s) * 3;
      positions[idx] = r * ca;
      positions[idx + 1] = y;
      positions[idx + 2] = r * sa;
      normals[idx] = nr * ca;
      normals[idx + 1] = ny;
      normals[idx + 2] = nr * sa;
    }
  }

  for (let i = 0; i < rings - 1; i += 1) {
    for (let s = 0; s < segments; s += 1) {
      const sNext = (s + 1) % segments;
      const a = i * segments + s;
      const b = i * segments + sNext;
      const c = (i + 1) * segments + s;
      const d = (i + 1) * segments + sNext;
      indices.push(a, c, b, b, c, d);
    }
  }

  return { positions, normals, indices: new Uint16Array(indices) };
}

export function buildBoxMesh(w: number, h: number, d: number, ox = 0, oy = 0, oz = 0): MeshData {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const faces: [number[], number[][]][] = [
    [[0, 1, 0], [[-hw, hh, -hd], [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd]]],
    [[0, -1, 0], [[-hw, -hh, hd], [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd]]],
    [[0, 0, 1], [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]]],
    [[0, 0, -1], [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]]],
    [[1, 0, 0], [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]]],
    [[-1, 0, 0], [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]]],
  ];
  const positions = new Float32Array(24 * 3);
  const normals = new Float32Array(24 * 3);
  const indices = new Uint16Array(36);
  let v = 0;
  let ii = 0;
  for (const [n, verts] of faces) {
    const base = v;
    for (const pt of verts) {
      positions[v * 3] = pt[0] + ox;
      positions[v * 3 + 1] = pt[1] + oy;
      positions[v * 3 + 2] = pt[2] + oz;
      normals[v * 3] = n[0];
      normals[v * 3 + 1] = n[1];
      normals[v * 3 + 2] = n[2];
      v += 1;
    }
    indices[ii++] = base; indices[ii++] = base + 1; indices[ii++] = base + 2;
    indices[ii++] = base; indices[ii++] = base + 2; indices[ii++] = base + 3;
  }
  return { positions, normals, indices };
}

export function buildDiscMesh(radius: number, segments = 28): MeshData {
  const positions = new Float32Array((segments + 1) * 3);
  const normals = new Float32Array((segments + 1) * 3);
  const indices = new Uint16Array(segments * 3);
  positions[0] = 0; positions[1] = 0; positions[2] = 0;
  normals[0] = 0; normals[1] = 1; normals[2] = 0;
  for (let i = 0; i < segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    positions[(i + 1) * 3] = Math.cos(a) * radius;
    positions[(i + 1) * 3 + 1] = 0;
    positions[(i + 1) * 3 + 2] = Math.sin(a) * radius;
    normals[(i + 1) * 3] = 0;
    normals[(i + 1) * 3 + 1] = 1;
    normals[(i + 1) * 3 + 2] = 0;
    indices[i * 3] = 0;
    indices[i * 3 + 1] = ((i + 1) % segments) + 1;
    indices[i * 3 + 2] = i + 1;
  }
  return { positions, normals, indices };
}

/**
 * Shared TabletopStage geometry: a wide round/beveled wood table surface beneath any 3D board game
 * so boards sit inside a lit physical room rather than floating in a black void.
 */
export function buildTabletopStageMesh(radius = 18, y = -0.35): MeshData {
  const disc = buildDiscMesh(radius, 48);
  const positions = new Float32Array(disc.positions.length);
  for (let i = 0; i < disc.positions.length; i += 3) {
    positions[i] = disc.positions[i];
    positions[i + 1] = y;
    positions[i + 2] = disc.positions[i + 2];
  }
  return { positions, normals: disc.normals, indices: disc.indices };
}

export interface AnisotropyGlLike {
  readonly TEXTURE_2D: number;
  getExtension(name: string): unknown;
  getParameter(pname: number): unknown;
  texParameterf(target: number, pname: number, param: number): void;
}

/** Enables anisotropic filtering (up to 8x) on the currently bound 2D texture when supported. */
export function enableAnisotropy(gl: AnisotropyGlLike, maxSamples = 8): number {
  const ext = gl.getExtension('EXT_texture_filter_anisotropic') as {
    TEXTURE_MAX_ANISOTROPY_EXT: number;
    MAX_TEXTURE_MAX_ANISOTROPY_EXT: number;
  } | null;
  if (!ext) return 1;
  const hwMax = Number(gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1;
  const applied = Math.max(1, Math.min(maxSamples, hwMax));
  gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, applied);
  return applied;
}
