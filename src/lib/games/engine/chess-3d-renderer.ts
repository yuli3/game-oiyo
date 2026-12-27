/**
 * OIYO Engine v1.0 — Custom WebGL 2 3D Staunton Chess Renderer (zero Three.js).
 *
 * Features:
 * - Procedural lathe-revolved 3D Staunton chess piece meshes (p, r, n, b, q, k) with smooth normals
 * - Studio 3-point Blinn-Phong + Fresnel rim lighting + procedural wood grain board shader
 * - Soft contact shadows beneath every piece + glowing legal move / selection / check halos
 * - Parabolic 3D lift-and-glide move animation + castling rook tween + juice.ts camera shake
 * - Smooth orbital camera drag/zoom/flip + exact 3D ray-plane square picking
 * - FrameBudgetGovernor adaptive DPR scaling
 */

import { FrameBudgetGovernor } from '../gravity-atlas/frame-governor';
import { createShake } from '../juice';
import { castleRookDelta } from '../piece-tween';
import type { ChessMove } from '../ai/chess';

export type ChessPieceKind = 'p' | 'r' | 'n' | 'b' | 'q' | 'k';

export interface MeshData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
}

export interface Chess3DTarget {
  readonly r: number;
  readonly c: number;
  readonly capture: boolean;
}

export interface Chess3DRenderState {
  readonly board: readonly (readonly (string | null)[])[];
  readonly flipped: boolean;
  readonly selected: readonly [number, number] | null;
  readonly targets: readonly Chess3DTarget[];
  readonly lastMove: ChessMove | null;
  readonly moveSerial: number;
  readonly checkKing: readonly [number, number] | null;
  readonly mate: boolean;
  readonly reducedMotion: boolean;
}

// ─── Pure 3D Matrix & Ray-Plane Math (exported for deterministic unit tests) ─────────────────────────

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

/**
 * Unprojects normalized device coordinates (ndcX in [-1,1], ndcY in [-1,1]) onto the y=0 board plane
 * and returns the [row, col] square (0..7) or null if outside the 8x8 board.
 */
export function screenToBoardSquare(ndcX: number, ndcY: number, invViewProj: ArrayLike<number>): [number, number] | null {
  const unproject = (z: number): [number, number, number] => {
    const x = invViewProj[0] * ndcX + invViewProj[4] * ndcY + invViewProj[8] * z + invViewProj[12];
    const y = invViewProj[1] * ndcX + invViewProj[5] * ndcY + invViewProj[9] * z + invViewProj[13];
    const zz = invViewProj[2] * ndcX + invViewProj[6] * ndcY + invViewProj[10] * z + invViewProj[14];
    const w = invViewProj[3] * ndcX + invViewProj[7] * ndcY + invViewProj[11] * z + invViewProj[15];
    const invW = Math.abs(w) > 1e-8 ? 1 / w : 1;
    return [x * invW, y * invW, zz * invW];
  };
  const nearPt = unproject(-1);
  const farPt = unproject(1);
  const dy = farPt[1] - nearPt[1];
  if (Math.abs(dy) < 1e-6) return null;
  const t = -nearPt[1] / dy;
  if (t < 0) return null;
  const wx = nearPt[0] + (farPt[0] - nearPt[0]) * t;
  const wz = nearPt[2] + (farPt[2] - nearPt[2]) * t;
  const col = Math.floor(wx + 4);
  const row = Math.floor(wz + 4);
  if (row < 0 || row > 7 || col < 0 || col > 7) return null;
  return [row, col];
}

// ─── Procedural 3D Staunton Mesh Builders ────────────────────────────────────────────────────────────

function mergeMeshes(parts: readonly MeshData[]): MeshData {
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

function revolveProfile(profile: readonly (readonly [number, number])[], segments = 24): MeshData {
  const rings = profile.length;
  const positions = new Float32Array(rings * segments * 3);
  const normals = new Float32Array(rings * segments * 3);
  const indices: number[] = [];

  // Compute smooth profile normals from adjacent points.
  const profNormals: [number, number][] = [];
  for (let i = 0; i < rings; i += 1) {
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(rings - 1, i + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    // Outward normal in (r, y) plane: (dy, -dr)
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

function buildDiscMesh(radius: number, segments = 28): MeshData {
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

function buildKnightMesh(): MeshData {
  const base = revolveProfile([
    [0.01, 0.0], [0.33, 0.0], [0.33, 0.08], [0.28, 0.14], [0.23, 0.22], [0.20, 0.28], [0.01, 0.28],
  ], 24);
  // Sculpted 3D horse-head silhouette built from stepped beveled blocks so it reads cleanly at 360 deg.
  const lowerNeck = buildBoxMesh(0.24, 0.26, 0.30, 0, 0.39, 0.02);
  const upperNeck = buildBoxMesh(0.21, 0.28, 0.28, 0, 0.62, 0.05);
  const head = buildBoxMesh(0.20, 0.22, 0.32, 0, 0.80, -0.04);
  const muzzle = buildBoxMesh(0.15, 0.14, 0.22, 0, 0.72, -0.22);
  const mane = buildBoxMesh(0.10, 0.44, 0.14, 0, 0.62, 0.17);
  const earL = buildBoxMesh(0.06, 0.14, 0.08, -0.06, 0.96, 0.04);
  const earR = buildBoxMesh(0.06, 0.14, 0.08, 0.06, 0.96, 0.04);
  return mergeMeshes([base, lowerNeck, upperNeck, head, muzzle, mane, earL, earR]);
}

/** Builds a smooth 3D Staunton chess piece mesh for any piece kind (`p`, `r`, `n`, `b`, `q`, `k`). */
export function buildStauntonPieceMesh(kind: ChessPieceKind): MeshData {
  switch (kind) {
    case 'p':
      return revolveProfile([
        [0.01, 0.0], [0.30, 0.0], [0.30, 0.07], [0.25, 0.13], [0.16, 0.22],
        [0.12, 0.44], [0.17, 0.49], [0.12, 0.54], [0.16, 0.60], [0.18, 0.68],
        [0.14, 0.76], [0.07, 0.81], [0.005, 0.83],
      ]);
    case 'r': {
      const tower = revolveProfile([
        [0.01, 0.0], [0.33, 0.0], [0.33, 0.08], [0.27, 0.15], [0.21, 0.24],
        [0.18, 0.64], [0.25, 0.70], [0.26, 0.82], [0.18, 0.82], [0.01, 0.78],
      ]);
      const merlons: MeshData[] = [tower];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        merlons.push(buildBoxMesh(0.11, 0.13, 0.11, Math.cos(a) * 0.20, 0.88, Math.sin(a) * 0.20));
      }
      return mergeMeshes(merlons);
    }
    case 'n':
      return buildKnightMesh();
    case 'b':
      return revolveProfile([
        [0.01, 0.0], [0.33, 0.0], [0.33, 0.08], [0.27, 0.15], [0.19, 0.26],
        [0.14, 0.58], [0.21, 0.64], [0.15, 0.70], [0.22, 0.82], [0.19, 0.94],
        [0.10, 1.04], [0.04, 1.07], [0.07, 1.12], [0.04, 1.16], [0.005, 1.18],
      ]);
    case 'q': {
      const body = revolveProfile([
        [0.01, 0.0], [0.36, 0.0], [0.36, 0.09], [0.30, 0.17], [0.22, 0.28],
        [0.15, 0.72], [0.24, 0.80], [0.18, 0.88], [0.26, 1.04], [0.20, 1.12],
        [0.10, 1.18], [0.07, 1.24], [0.005, 1.29],
      ]);
      const pearls: MeshData[] = [body];
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        pearls.push(buildBoxMesh(0.06, 0.10, 0.06, Math.cos(a) * 0.22, 1.10, Math.sin(a) * 0.22));
      }
      return mergeMeshes(pearls);
    }
    case 'k': {
      const body = revolveProfile([
        [0.01, 0.0], [0.38, 0.0], [0.38, 0.10], [0.31, 0.18], [0.23, 0.30],
        [0.16, 0.78], [0.26, 0.86], [0.19, 0.94], [0.28, 1.12], [0.21, 1.20],
        [0.08, 1.24], [0.01, 1.24],
      ]);
      const crossV = buildBoxMesh(0.07, 0.26, 0.07, 0, 1.36, 0);
      const crossH = buildBoxMesh(0.20, 0.07, 0.07, 0, 1.40, 0);
      return mergeMeshes([body, crossV, crossH]);
    }
  }
}

// ─── GLSL ES 3.00 Shaders ────────────────────────────────────────────────────────────────────────────

const VERT_SRC = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;

uniform mat4 uViewProj;
uniform vec3 uOffset;
uniform vec3 uScale;
uniform float uYaw;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vLocalXZ;

void main() {
  float c = cos(uYaw);
  float s = sin(uYaw);
  vec3 sp = aPos * uScale;
  vec3 rp = vec3(sp.x * c - sp.z * s, sp.y, sp.x * s + sp.z * c);
  vec3 rn = normalize(vec3(aNormal.x * c - aNormal.z * s, aNormal.y, aNormal.x * s + aNormal.z * c));
  vec3 world = rp + uOffset;
  vWorldPos = world;
  vNormal = rn;
  vLocalXZ = aPos.xz;
  gl_Position = uViewProj * vec4(world, 1.0);
}
`;

const FRAG_SRC = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vLocalXZ;

uniform vec3 uCameraPos;
uniform vec4 uColor;
uniform vec3 uSpecParams; // x=shininess, y=specStrength, z=rimStrength
uniform int uMode; // 0=piece/frame, 1=wood tile, 2=contact shadow disc, 3=highlight ring

out vec4 outColor;

void main() {
  if (uMode == 2) {
    float r = length(vLocalXZ) / 0.42;
    if (r > 1.0) discard;
    float alpha = pow(1.0 - r * r, 2.0) * uColor.a;
    outColor = vec4(0.03, 0.02, 0.01, alpha);
    return;
  }
  if (uMode == 3) {
    float r = length(vLocalXZ) / 0.44;
    if (r > 1.0) discard;
    float inner = uSpecParams.x; // 0 for filled dot, >0 for hollow ring
    float alpha = 0.0;
    if (inner > 0.01) {
      float ring = smoothstep(inner - 0.08, inner, r) * (1.0 - smoothstep(0.86, 1.0, r));
      alpha = ring * uColor.a;
    } else {
      alpha = (1.0 - smoothstep(0.55, 1.0, r)) * uColor.a;
    }
    if (alpha < 0.01) discard;
    outColor = vec4(uColor.rgb, alpha);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);

  vec3 base = uColor.rgb;
  if (uMode == 1) {
    // Subtle procedural maple/walnut wood grain.
    float g = sin(vWorldPos.x * 16.0 + sin(vWorldPos.z * 3.5) * 1.4) * 0.5 + 0.5;
    base *= mix(0.95, 1.04, g);
  }

  // 3-point studio lighting: warm key, cool sky fill, subtle bounce.
  vec3 L1 = normalize(vec3(5.5, 11.5, 6.5));
  vec3 L2 = normalize(vec3(-6.5, 7.5, -5.0));

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0);
  float hemi = N.y * 0.5 + 0.5;

  vec3 H1 = normalize(L1 + V);
  float spec = pow(max(dot(N, H1), 0.0), uSpecParams.x) * uSpecParams.y;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0) * uSpecParams.z;

  vec3 ambient = base * mix(vec3(0.24, 0.22, 0.25), vec3(0.42, 0.41, 0.39), hemi);
  vec3 keyLight = base * diff1 * vec3(1.02, 0.97, 0.90) * 0.88;
  vec3 fillLight = base * diff2 * vec3(0.68, 0.78, 0.96) * 0.34;
  vec3 col = ambient + keyLight + fillLight + vec3(1.0, 0.96, 0.88) * spec + vec3(0.75, 0.84, 1.0) * fresnel;

  // Gentle Filmic tone-curve to keep ivory highlights creamy and ebony rims crisp.
  col = col / (col + vec3(0.78));
  col = pow(max(col, vec3(0.0)), vec3(0.92));
  outColor = vec4(col, uColor.a);
}
`;

// ─── WebGL 2 3D Renderer Class ───────────────────────────────────────────────────────────────────────

interface GpuMesh {
  vao: WebGLVertexArrayObject | null;
  vboPos: WebGLBuffer;
  vboNorm: WebGLBuffer;
  ibo: WebGLBuffer;
  count: number;
}

interface ActiveSlide {
  piece: string;
  from: readonly [number, number];
  to: readonly [number, number];
  startMs: number;
}

const SLIDE_DURATION_MS = 260;

export class Chess3DRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly uViewProj: WebGLUniformLocation | null;
  private readonly uOffset: WebGLUniformLocation | null;
  private readonly uScale: WebGLUniformLocation | null;
  private readonly uYaw: WebGLUniformLocation | null;
  private readonly uCameraPos: WebGLUniformLocation | null;
  private readonly uColor: WebGLUniformLocation | null;
  private readonly uSpecParams: WebGLUniformLocation | null;
  private readonly uMode: WebGLUniformLocation | null;

  private readonly pieceMeshes: Record<ChessPieceKind, GpuMesh>;
  private readonly tileMesh: GpuMesh;
  private readonly frameMesh: GpuMesh;
  private readonly trimMesh: GpuMesh;
  private readonly shadowMesh: GpuMesh;
  private readonly ringMesh: GpuMesh;

  private readonly governor = new FrameBudgetGovernor({ initialScale: 1 });
  private readonly shake = createShake();

  private readonly proj = new Float32Array(16);
  private readonly view = new Float32Array(16);
  private readonly viewProj = new Float32Array(16);
  private readonly invViewProj = new Float32Array(16);
  private invValid = false;

  // Orbital camera state
  private azimuth = 0;
  private targetAzimuth = 0;
  private polar = 0.78;
  private targetPolar = 0.78;
  private distance = 14.2;
  private targetDistance = 14.2;

  private state: Chess3DRenderState;
  private lastSerial = 0;
  private slides: ActiveSlide[] = [];
  private rafId = 0;
  private lastFrameMs = 0;
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    initialState: Chess3DRenderState,
  ) {
    this.gl = gl;
    this.program = program;
    this.state = initialState;
    this.lastSerial = initialState.moveSerial;
    this.azimuth = initialState.flipped ? Math.PI : 0;
    this.targetAzimuth = this.azimuth;

    this.uViewProj = gl.getUniformLocation(program, 'uViewProj');
    this.uOffset = gl.getUniformLocation(program, 'uOffset');
    this.uScale = gl.getUniformLocation(program, 'uScale');
    this.uYaw = gl.getUniformLocation(program, 'uYaw');
    this.uCameraPos = gl.getUniformLocation(program, 'uCameraPos');
    this.uColor = gl.getUniformLocation(program, 'uColor');
    this.uSpecParams = gl.getUniformLocation(program, 'uSpecParams');
    this.uMode = gl.getUniformLocation(program, 'uMode');

    this.pieceMeshes = {
      p: this.uploadMesh(buildStauntonPieceMesh('p')),
      r: this.uploadMesh(buildStauntonPieceMesh('r')),
      n: this.uploadMesh(buildStauntonPieceMesh('n')),
      b: this.uploadMesh(buildStauntonPieceMesh('b')),
      q: this.uploadMesh(buildStauntonPieceMesh('q')),
      k: this.uploadMesh(buildStauntonPieceMesh('k')),
    };
    this.tileMesh = this.uploadMesh(buildBoxMesh(0.985, 0.14, 0.985, 0, -0.07, 0));
    this.frameMesh = this.uploadMesh(buildBoxMesh(8.86, 0.28, 8.86, 0, -0.18, 0));
    this.trimMesh = this.uploadMesh(buildBoxMesh(8.22, 0.16, 8.22, 0, -0.09, 0));
    this.shadowMesh = this.uploadMesh(buildDiscMesh(0.42, 24));
    this.ringMesh = this.uploadMesh(buildDiscMesh(0.44, 28));

    this.resize();
    this.startLoop();
  }

  static create(canvas: HTMLCanvasElement, initialState: Chess3DRenderState): Chess3DRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!gl) return null;

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    return new Chess3DRenderer(canvas, gl, program, initialState);
  }

  private uploadMesh(data: MeshData): GpuMesh {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vboPos = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
    gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const vboNorm = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
    gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, vboPos, vboNorm, ibo, count: data.indices.length };
  }

  private deleteMesh(mesh: GpuMesh): void {
    const gl = this.gl;
    gl.deleteBuffer(mesh.vboPos);
    gl.deleteBuffer(mesh.vboNorm);
    gl.deleteBuffer(mesh.ibo);
    if (mesh.vao) gl.deleteVertexArray(mesh.vao);
  }

  setState(next: Chess3DRenderState): void {
    const prev = this.state;
    this.state = next;
    if (prev.flipped !== next.flipped) {
      this.targetAzimuth = next.flipped ? Math.PI : 0;
    }
    if (next.moveSerial === this.lastSerial + 1 && next.lastMove && !next.reducedMotion) {
      const [tr, tc] = next.lastMove.to;
      const moved = next.board[tr]?.[tc];
      const now = performance.now();
      this.slides = [];
      if (moved) {
        this.slides.push({ piece: moved, from: next.lastMove.from, to: next.lastMove.to, startMs: now });
        const castle = castleRookDelta(moved, next.lastMove.from, next.lastMove.to);
        if (castle) {
          const rook = next.board[castle.to[0]]?.[castle.to[1]];
          if (rook) this.slides.push({ piece: rook, from: castle.from, to: castle.to, startMs: now });
        }
      }
      if (next.mate) this.shake.hit(0.28, 0.35);
      else if (next.checkKing) this.shake.hit(0.14, 0.22);
    }
    this.lastSerial = next.moveSerial;
  }

  orbit(dAzimuth: number, dPolar: number): void {
    this.targetAzimuth += dAzimuth;
    this.targetPolar = Math.max(0.32, Math.min(1.26, this.targetPolar + dPolar));
  }

  zoom(delta: number): void {
    this.targetDistance = Math.max(8.5, Math.min(17.5, this.targetDistance + delta));
  }

  resetCamera(): void {
    this.targetAzimuth = this.state.flipped ? Math.PI : 0;
    this.targetPolar = 0.78;
    this.targetDistance = 14.2;
  }

  pickSquare(clientX: number, clientY: number): [number, number] | null {
    if (!this.invValid) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    return screenToBoardSquare(ndcX, ndcY, this.invViewProj);
  }

  resize(): void {
    if (this.disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.governor.scale;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  private drawMesh(
    mesh: GpuMesh,
    ox: number, oy: number, oz: number,
    sx: number, sy: number, sz: number,
    yaw: number,
    r: number, g: number, b: number, a: number,
    shininess: number, specStrength: number, rimStrength: number,
    mode: number,
  ): void {
    const gl = this.gl;
    gl.uniform3f(this.uOffset, ox, oy, oz);
    gl.uniform3f(this.uScale, sx, sy, sz);
    gl.uniform1f(this.uYaw, yaw);
    gl.uniform4f(this.uColor, r, g, b, a);
    gl.uniform3f(this.uSpecParams, shininess, specStrength, rimStrength);
    gl.uniform1i(this.uMode, mode);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  private renderFrame(nowMs: number): void {
    if (this.disposed) return;
    const dt = this.lastFrameMs > 0 ? Math.min(0.05, (nowMs - this.lastFrameMs) / 1000) : 0.016;
    this.lastFrameMs = nowMs;

    const k = Math.min(1, dt * 9);
    this.azimuth += (this.targetAzimuth - this.azimuth) * k;
    this.polar += (this.targetPolar - this.polar) * k;
    this.distance += (this.targetDistance - this.distance) * k;

    const shakeVec = this.shake.sample(dt);
    const eyeX = Math.sin(this.azimuth) * Math.sin(this.polar) * this.distance + shakeVec.x;
    const eyeY = Math.cos(this.polar) * this.distance + shakeVec.y * 0.5;
    const eyeZ = Math.cos(this.azimuth) * Math.sin(this.polar) * this.distance;

    const aspect = Math.max(0.2, this.canvas.width / Math.max(1, this.canvas.height));
    perspectiveMat4((36 * Math.PI) / 180, aspect, 0.2, 60, this.proj);
    lookAtMat4([eyeX, eyeY, eyeZ], [0, 0.15, 0], [0, 1, 0], this.view);
    multiplyMat4(this.proj, this.view, this.viewProj);
    this.invValid = invertMat4(this.viewProj, this.invViewProj) !== null;

    const gl = this.gl;
    // Deep club-room midnight background.
    gl.clearColor(0.065, 0.085, 0.12, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uViewProj, false, this.viewProj);
    gl.uniform3f(this.uCameraPos, eyeX, eyeY, eyeZ);

    // 1. Dark walnut board frame & subtle brass inlay trim.
    this.drawMesh(this.frameMesh, 0, 0, 0, 1, 1, 1, 0, 0.20, 0.13, 0.08, 1, 28, 0.18, 0.12, 0);
    this.drawMesh(this.trimMesh, 0, 0, 0, 1, 1, 1, 0, 0.68, 0.52, 0.24, 1, 48, 0.45, 0.25, 0);

    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);
    const st = this.state;

    // 2. 64 beveled wood-grain board tiles.
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const dark = (r + c) % 2 === 1;
        let tr = dark ? 0.54 : 0.90;
        let tg = dark ? 0.36 : 0.80;
        let tb = dark ? 0.23 : 0.64;

        const isSelected = st.selected && st.selected[0] === r && st.selected[1] === c;
        const isLast = st.lastMove && (
          (st.lastMove.from[0] === r && st.lastMove.from[1] === c) ||
          (st.lastMove.to[0] === r && st.lastMove.to[1] === c)
        );
        const isCheck = st.checkKing && st.checkKing[0] === r && st.checkKing[1] === c;

        if (isCheck) {
          tr = 0.82 + 0.16 * pulse; tg = 0.18; tb = 0.18;
        } else if (isSelected) {
          tr = 0.94; tg = 0.74; tb = 0.26;
        } else if (isLast) {
          tr = tr * 0.72 + 0.28 * 0.95;
          tg = tg * 0.72 + 0.28 * 0.78;
          tb = tb * 0.72 + 0.28 * 0.26;
        }
        this.drawMesh(this.tileMesh, c - 3.5, 0, r - 3.5, 1, 1, 1, 0, tr, tg, tb, 1, 24, 0.16, 0.06, 1);
      }
    }

    // Prune completed slides.
    this.slides = this.slides.filter((s) => nowMs - s.startMs < SLIDE_DURATION_MS);

    // 3. Soft contact shadows + legal move target rings (alpha blended, depthWrite off).
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    for (const target of st.targets) {
      const tx = target.c - 3.5;
      const tz = target.r - 3.5;
      if (target.capture) {
        this.drawMesh(this.ringMesh, tx, 0.012, tz, 1.0, 1, 1.0, 0, 0.96, 0.28, 0.26, 0.88, 0.62, 0, 0, 3);
      } else {
        this.drawMesh(this.ringMesh, tx, 0.012, tz, 0.56, 1, 0.56, 0, 0.16, 0.84, 0.56, 0.85, 0.0, 0, 0, 3);
      }
    }

    const drawPieceAt = (piece: string, wx: number, wy: number, wz: number, shadowOnly: boolean) => {
      const white = piece === piece.toUpperCase();
      const kind = piece.toLowerCase() as ChessPieceKind;
      const mesh = this.pieceMeshes[kind];
      if (!mesh) return;
      if (shadowOnly) {
        const sScale = Math.max(0.62, 1 - wy * 0.35);
        const sAlpha = Math.max(0.14, 0.44 - wy * 0.28);
        this.drawMesh(this.shadowMesh, wx, 0.008, wz, sScale, 1, sScale, 0, 0, 0, 0, sAlpha, 1, 0, 0, 2);
        return;
      }
      // Ivory white vs polished obsidian ebony with crisp Fresnel rim lighting.
      const yaw = white ? 0 : Math.PI;
      if (white) {
        this.drawMesh(mesh, wx, wy, wz, 1, 1, 1, yaw, 0.94, 0.90, 0.82, 1, 44, 0.36, 0.18, 0);
      } else {
        this.drawMesh(mesh, wx, wy, wz, 1, 1, 1, yaw, 0.17, 0.16, 0.19, 1, 56, 0.44, 0.36, 0);
      }
    };

    const hiddenTo = new Set(this.slides.map((s) => `${s.to[0]}-${s.to[1]}`));

    // Draw contact shadows first.
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = st.board[r]?.[c];
        if (!piece || hiddenTo.has(`${r}-${c}`)) continue;
        const lifted = st.selected && st.selected[0] === r && st.selected[1] === c;
        const wy = lifted ? 0.24 + (st.reducedMotion ? 0 : Math.sin(nowMs * 0.005) * 0.03) : 0;
        drawPieceAt(piece, c - 3.5, wy, r - 3.5, true);
      }
    }
    for (const sl of this.slides) {
      const t = Math.min(1, (nowMs - sl.startMs) / SLIDE_DURATION_MS);
      const e = 1 - Math.pow(1 - t, 3);
      const wx = (sl.from[1] + (sl.to[1] - sl.from[1]) * e) - 3.5;
      const wz = (sl.from[0] + (sl.to[0] - sl.from[0]) * e) - 3.5;
      const wy = Math.sin(t * Math.PI) * 0.85;
      drawPieceAt(sl.piece, wx, wy, wz, true);
    }

    // 4. Solid 3D Staunton pieces.
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = st.board[r]?.[c];
        if (!piece || hiddenTo.has(`${r}-${c}`)) continue;
        const lifted = st.selected && st.selected[0] === r && st.selected[1] === c;
        const wy = lifted ? 0.24 + (st.reducedMotion ? 0 : Math.sin(nowMs * 0.005) * 0.03) : 0;
        drawPieceAt(piece, c - 3.5, wy, r - 3.5, false);
      }
    }
    for (const sl of this.slides) {
      const t = Math.min(1, (nowMs - sl.startMs) / SLIDE_DURATION_MS);
      const e = 1 - Math.pow(1 - t, 3);
      const wx = (sl.from[1] + (sl.to[1] - sl.from[1]) * e) - 3.5;
      const wz = (sl.from[0] + (sl.to[0] - sl.from[0]) * e) - 3.5;
      const wy = Math.sin(t * Math.PI) * 0.85;
      drawPieceAt(sl.piece, wx, wy, wz, false);
    }

    if (this.governor.recordFrame(dt)) this.resize();
    this.rafId = window.requestAnimationFrame((ts) => this.renderFrame(ts));
  }

  private startLoop(): void {
    this.rafId = window.requestAnimationFrame((ts) => this.renderFrame(ts));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    for (const m of Object.values(this.pieceMeshes)) this.deleteMesh(m);
    this.deleteMesh(this.tileMesh);
    this.deleteMesh(this.frameMesh);
    this.deleteMesh(this.trimMesh);
    this.deleteMesh(this.shadowMesh);
    this.deleteMesh(this.ringMesh);
    this.gl.deleteProgram(this.program);
  }
}
