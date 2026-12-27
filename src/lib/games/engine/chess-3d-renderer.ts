/**
 * OIYO Engine v1.5 — AAA Custom WebGL 2 3D Staunton Chess Renderer (zero Three.js, 0KB external textures).
 *
 * Rockstar RAGE-inspired 6-stage real-time pipeline:
 * 1. Light-space 1024x1024 DEPTH_COMPONENT24 Shadow Map Pass (real 3D piece silhouette shadows)
 * 2. Cook-Torrance GGX PBR (albedo, metallic, roughness, clearcoat) + Schlick Fresnel
 * 3. 0KB Procedural Studio IBL (overhead softbox + warm key lamp + cool window rim + bounce)
 * 4. 9-Tap PCF Soft Shadows + Contact Grounded AO + Tile Groove Bevel AO
 * 5. Procedural FBM Marble Veins, Wood-Grain Normal Perturbation (dFdx/dFdy), Micro-Roughness & Felt Base
 * 6. ACES Filmic Tone Mapping + Subtle Screen Vignette + 3 Live AAA Theme Presets (clubroom, obsidian, celadon)
 *    + 3D Parabolic Move Arc, Tactile Tilt Lift, Ballistic Capture Knock-off Physics & juice.ts Camera Shake
 */

import { FrameBudgetGovernor } from '../gravity-atlas/frame-governor';
import { createShake } from '../juice';
import { castleRookDelta } from '../piece-tween';
import type { ChessMove } from '../ai/chess';

export type ChessPieceKind = 'p' | 'r' | 'n' | 'b' | 'q' | 'k';
export type Chess3DThemeId = 'clubroom' | 'obsidian' | 'celadon';

export interface Chess3DThemePreset {
  readonly id: Chess3DThemeId;
  readonly bg: readonly [number, number, number];
  readonly frame: readonly [number, number, number];
  readonly trim: readonly [number, number, number];
  readonly trimMetallic: number;
  readonly trimRoughness: number;
  readonly lightTile: readonly [number, number, number];
  readonly lightTileRoughness: number;
  readonly darkTile: readonly [number, number, number];
  readonly darkTileRoughness: number;
  readonly whitePiece: readonly [number, number, number];
  readonly whiteRoughness: number;
  readonly blackPiece: readonly [number, number, number];
  readonly blackMetallic: number;
  readonly blackRoughness: number;
  readonly feltColor: readonly [number, number, number];
  readonly keyColor: readonly [number, number, number];
  readonly fillColor: readonly [number, number, number];
  readonly rimColor: readonly [number, number, number];
}

export const CHESS_3D_THEMES: Record<Chess3DThemeId, Chess3DThemePreset> = {
  clubroom: {
    id: 'clubroom',
    bg: [0.055, 0.042, 0.036],
    frame: [0.16, 0.095, 0.055],
    trim: [0.82, 0.63, 0.28],
    trimMetallic: 0.92,
    trimRoughness: 0.22,
    lightTile: [0.84, 0.77, 0.65],
    lightTileRoughness: 0.24,
    darkTile: [0.22, 0.12, 0.068],
    darkTileRoughness: 0.42,
    whitePiece: [0.95, 0.90, 0.80],
    whiteRoughness: 0.19,
    blackPiece: [0.09, 0.08, 0.085],
    blackMetallic: 0.06,
    blackRoughness: 0.16,
    feltColor: [0.36, 0.06, 0.08],
    keyColor: [1.08, 0.94, 0.78],
    fillColor: [0.58, 0.72, 0.96],
    rimColor: [0.85, 0.90, 1.0],
  },
  obsidian: {
    id: 'obsidian',
    bg: [0.035, 0.045, 0.068],
    frame: [0.09, 0.10, 0.13],
    trim: [0.92, 0.74, 0.32],
    trimMetallic: 0.95,
    trimRoughness: 0.16,
    lightTile: [0.86, 0.89, 0.93],
    lightTileRoughness: 0.20,
    darkTile: [0.11, 0.13, 0.17],
    darkTileRoughness: 0.56,
    whitePiece: [0.94, 0.95, 0.97],
    whiteRoughness: 0.22,
    blackPiece: [0.14, 0.15, 0.19],
    blackMetallic: 0.52,
    blackRoughness: 0.22,
    feltColor: [0.06, 0.15, 0.30],
    keyColor: [1.02, 0.98, 0.94],
    fillColor: [0.50, 0.68, 0.98],
    rimColor: [0.98, 0.84, 0.52],
  },
  celadon: {
    id: 'celadon',
    bg: [0.036, 0.058, 0.052],
    frame: [0.09, 0.08, 0.075],
    trim: [0.68, 0.54, 0.32],
    trimMetallic: 0.84,
    trimRoughness: 0.30,
    lightTile: [0.76, 0.86, 0.82],
    lightTileRoughness: 0.23,
    darkTile: [0.14, 0.18, 0.17],
    darkTileRoughness: 0.50,
    whitePiece: [0.94, 0.95, 0.92],
    whiteRoughness: 0.16,
    blackPiece: [0.15, 0.13, 0.11],
    blackMetallic: 0.38,
    blackRoughness: 0.28,
    feltColor: [0.06, 0.24, 0.16],
    keyColor: [1.08, 0.91, 0.70],
    fillColor: [0.56, 0.78, 0.84],
    rimColor: [0.72, 0.94, 0.86],
  },
};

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
  readonly capture?: { readonly piece: string; readonly at: readonly [number, number] } | null;
  readonly checkKing: readonly [number, number] | null;
  readonly mate: boolean;
  readonly reducedMotion: boolean;
  readonly theme?: Chess3DThemeId;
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

function revolveProfile(profile: readonly (readonly [number, number])[], segments = 28): MeshData {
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
  const lowerNeck = buildBoxMesh(0.24, 0.26, 0.30, 0, 0.39, 0.02);
  const upperNeck = buildBoxMesh(0.21, 0.28, 0.28, 0, 0.62, 0.05);
  const head = buildBoxMesh(0.20, 0.22, 0.32, 0, 0.80, -0.04);
  const muzzle = buildBoxMesh(0.15, 0.14, 0.22, 0, 0.72, -0.22);
  const mane = buildBoxMesh(0.10, 0.44, 0.14, 0, 0.62, 0.17);
  const earL = buildBoxMesh(0.06, 0.14, 0.08, -0.06, 0.96, 0.04);
  const earR = buildBoxMesh(0.06, 0.14, 0.08, 0.06, 0.96, 0.04);
  return mergeMeshes([base, lowerNeck, upperNeck, head, muzzle, mane, earL, earR]);
}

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

// ─── Pass 1: Light-Space Depth Shadow Map Shaders ────────────────────────────────────────────────────

const SHADOW_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;

uniform mat4 uLightViewProj;
uniform vec3 uOffset;
uniform vec3 uScale;
uniform vec2 uRot; // x=yaw, y=tiltX

void main() {
  vec3 sp = aPos * uScale;
  float ct = cos(uRot.y), st = sin(uRot.y);
  vec3 tp = vec3(sp.x, sp.y * ct - sp.z * st, sp.y * st + sp.z * ct);
  float cy = cos(uRot.x), sy = sin(uRot.x);
  vec3 rp = vec3(tp.x * cy - tp.z * sy, tp.y, tp.x * sy + tp.z * cy);
  gl_Position = uLightViewProj * vec4(rp + uOffset, 1.0);
}
`;

const SHADOW_FRAG = /* glsl */ `#version 300 es
precision highp float;
void main() {}
`;

// ─── Pass 2: AAA Cook-Torrance GGX PBR + 0KB Studio IBL + PCF Soft Shadow + Procedural Normals ──────

const PBR_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;

uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform vec3 uOffset;
uniform vec3 uScale;
uniform vec2 uRot; // x=yaw, y=tiltX

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vLocalPos;
out vec4 vLightSpacePos;
out vec2 vScreenUv;

void main() {
  vec3 sp = aPos * uScale;
  float ct = cos(uRot.y), st = sin(uRot.y);
  vec3 tp = vec3(sp.x, sp.y * ct - sp.z * st, sp.y * st + sp.z * ct);
  vec3 tn = vec3(aNormal.x, aNormal.y * ct - aNormal.z * st, aNormal.y * st + aNormal.z * ct);

  float cy = cos(uRot.x), sy = sin(uRot.x);
  vec3 rp = vec3(tp.x * cy - tp.z * sy, tp.y, tp.x * sy + tp.z * cy);
  vec3 rn = normalize(vec3(tn.x * cy - tn.z * sy, tn.y, tn.x * sy + tn.z * cy));

  vec3 world = rp + uOffset;
  vWorldPos = world;
  vNormal = rn;
  vLocalPos = aPos;
  vLightSpacePos = uLightViewProj * vec4(world, 1.0);

  vec4 clip = uViewProj * vec4(world, 1.0);
  vScreenUv = (clip.xy / max(0.0001, clip.w)) * 0.5 + 0.5;
  gl_Position = clip;
}
`;

const PBR_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vLocalPos;
in vec4 vLightSpacePos;
in vec2 vScreenUv;

uniform vec3 uCameraPos;
uniform vec4 uColor;
uniform vec4 uPbr;       // x=roughness, y=metallic, z=clearcoat, w=sssWrap
uniform vec3 uFeltColor;
uniform vec3 uKeyColor;
uniform vec3 uFillColor;
uniform vec3 uRimColor;
uniform int uMode;       // 0=piece, 1=light marble tile, 2=dark wood/slate tile, 3=frame/trim, 4=contact shadow, 5=glow ring
uniform sampler2D uShadowMap;
uniform float uShadowEnabled;

out vec4 outColor;

const float PI = 3.14159265;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i += 1) {
    v += a * noise2(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

float D_GGX(float NdotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
  return a2 / max(0.0001, PI * d * d);
}

float G_SchlickGGX(float NdotV, float rough) {
  float r = rough + 1.0;
  float k = (r * r) / 8.0;
  return NdotV / max(0.0001, NdotV * (1.0 - k) + k);
}

float G_Smith(float NdotV, float NdotL, float rough) {
  return G_SchlickGGX(NdotV, rough) * G_SchlickGGX(NdotL, rough);
}

vec3 F_Schlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// 0KB Procedural Studio IBL: overhead softbox + warm right study lamp + cool left window strip.
vec3 sampleStudioIBL(vec3 R, float rough) {
  float sky = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 baseEnv = mix(vec3(0.08, 0.07, 0.065), vec3(0.22, 0.25, 0.30), sky);

  float sharpness = mix(24.0, 3.0, rough);
  // Overhead studio softbox band.
  float softbox = smoothstep(0.62 - rough * 0.28, 0.96, R.y) * 0.85;
  // Warm key lamp reflection.
  float warmLamp = pow(max(dot(R, normalize(vec3(0.55, 0.68, 0.48))), 0.0), sharpness) * 1.15;
  // Cool window rim strip on opposite side.
  float windowStrip = pow(max(dot(R, normalize(vec3(-0.72, 0.42, -0.52))), 0.0), sharpness * 0.7) * 0.85;

  return baseEnv + vec3(softbox) * mix(uKeyColor, vec3(1.0), 0.5) + uKeyColor * warmLamp + uRimColor * windowStrip;
}

// 9-tap PCF soft shadow sampling from light-space depth texture.
float calcShadow(vec4 lightPos, float NdotL) {
  if (uShadowEnabled < 0.5) return 1.0;
  vec3 proj = lightPos.xyz / max(0.0001, lightPos.w);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;

  float bias = max(0.0018 * (1.0 - NdotL), 0.0008);
  vec2 texel = vec2(1.0 / 1024.0);
  float lit = 0.0;
  for (int x = -1; x <= 1; x += 1) {
    for (int y = -1; y <= 1; y += 1) {
      float depth = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel * 1.65).r;
      lit += (proj.z - bias <= depth) ? 1.0 : 0.0;
    }
  }
  return mix(0.08, 1.0, lit / 9.0);
}

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  // Mode 4: Grounded contact shadow disc.
  if (uMode == 4) {
    float r = length(vLocalPos.xz) / 0.42;
    if (r > 1.0) discard;
    float alpha = pow(1.0 - r * r, 2.2) * uColor.a;
    outColor = vec4(0.02, 0.015, 0.01, alpha);
    return;
  }

  // Mode 5: Luminous legal-move / capture target ring with subtle HDR bloom halo.
  if (uMode == 5) {
    float r = length(vLocalPos.xz) / 0.44;
    if (r > 1.0) discard;
    float inner = uPbr.x;
    float alpha = 0.0;
    if (inner > 0.01) {
      float core = smoothstep(inner - 0.07, inner, r) * (1.0 - smoothstep(0.84, 0.96, r));
      float halo = smoothstep(inner - 0.18, inner, r) * (1.0 - smoothstep(0.84, 1.0, r)) * 0.45;
      alpha = clamp(core + halo, 0.0, 1.0) * uColor.a;
    } else {
      float core = 1.0 - smoothstep(0.45, 0.72, r);
      float halo = (1.0 - smoothstep(0.55, 1.0, r)) * 0.45;
      alpha = clamp(core + halo, 0.0, 1.0) * uColor.a;
    }
    if (alpha < 0.01) discard;
    outColor = vec4(uColor.rgb * 1.18, alpha);
    return;
  }

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 base = uColor.rgb;
  float rough = clamp(uPbr.x, 0.08, 0.96);
  float metallic = clamp(uPbr.y, 0.0, 1.0);
  float clearcoat = clamp(uPbr.z, 0.0, 1.0);
  float sssWrap = clamp(uPbr.w, 0.0, 0.5);
  float ao = 1.0;

  // Procedural material detail & micro-normal perturbation (0KB external textures).
  if (uMode == 0) {
    // Tournament felt pad on the very bottom of every piece.
    if (vLocalPos.y < 0.045) {
      base = uFeltColor;
      rough = 0.94;
      metallic = 0.0;
      clearcoat = 0.0;
    } else {
      float micro = fbm(vWorldPos.xz * 7.5 + vec2(vLocalPos.y * 4.0));
      base *= mix(0.95, 1.04, micro);
      rough = clamp(rough + (micro - 0.5) * 0.08, 0.10, 0.88);
      // Subtle height-based crevice AO near the base.
      ao *= mix(0.76, 1.0, smoothstep(0.0, 0.24, vLocalPos.y));
    }
  } else if (uMode == 1) {
    // Light marble / celadon veins + delicate micro-bump.
    float w = fbm(vWorldPos.xz * 2.2);
    float vein = pow(abs(sin((vWorldPos.x * 2.8 + vWorldPos.z * 1.9 + w * 4.5))), 6.0);
    base = mix(base, base * 0.82, vein * 0.35);
    rough = clamp(rough + vein * 0.09, 0.12, 0.85);
    float bump = vein * 0.025;
    N = normalize(N - vec3(dFdx(bump), 0.0, dFdy(bump)) * 3.0);
    float edge = max(abs(vLocalPos.x), abs(vLocalPos.z));
    ao *= mix(1.0, 0.74, smoothstep(0.45, 0.495, edge));
  } else if (uMode == 2) {
    // Dark walnut wood-grain / slate texture + micro-normal bump.
    float g = sin(vWorldPos.x * 15.0 + fbm(vWorldPos.xz * 2.4) * 5.2) * 0.5 + 0.5;
    base *= mix(0.88, 1.08, g);
    rough = clamp(rough + (0.5 - g) * 0.14, 0.16, 0.90);
    float bump = g * 0.02;
    N = normalize(N - vec3(dFdx(bump), 0.0, dFdy(bump)) * 3.5);
    float edge = max(abs(vLocalPos.x), abs(vLocalPos.z));
    ao *= mix(1.0, 0.72, smoothstep(0.45, 0.495, edge));
  } else if (uMode == 3) {
    float grain = fbm(vWorldPos.xz * 4.0);
    base *= mix(0.94, 1.05, grain);
    rough = clamp(rough + (grain - 0.5) * 0.07, 0.12, 0.85);
  }

  vec3 F0 = mix(vec3(0.04), base, metallic);
  float NdotV = max(dot(N, V), 0.001);

  // Dramatic 35-deg warm study-lamp key light (casts long PCF shadows) + Cool window fill.
  vec3 L1 = normalize(vec3(9.5, 6.8, 5.8));
  vec3 L2 = normalize(vec3(-7.0, 6.5, -5.5));
  float NdotL1 = max(dot(N, L1), 0.0);
  float NdotL2 = max(dot(N, L2), 0.0);

  float shadow = calcShadow(vLightSpacePos, NdotL1);

  // Direct Cook-Torrance GGX for Key Light.
  vec3 H1 = normalize(L1 + V);
  float NdotH1 = max(dot(N, H1), 0.0);
  float HdotV1 = max(dot(H1, V), 0.0);
  vec3 F1 = F_Schlick(HdotV1, F0);
  float D1 = D_GGX(NdotH1, rough);
  float G1 = G_Smith(NdotV, NdotL1, rough);
  vec3 spec1 = (D1 * G1 * F1) / max(0.001, 4.0 * NdotV * NdotL1);
  vec3 kD1 = (vec3(1.0) - F1) * (1.0 - metallic);

  // Warm wrap subsurface feel on ivory/porcelain white pieces.
  float wrapL1 = clamp((dot(N, L1) + sssWrap) / (1.0 + sssWrap), 0.0, 1.0);
  vec3 directKey = (kD1 * base / PI * mix(NdotL1, wrapL1, step(0.01, sssWrap)) + spec1) * uKeyColor * 3.1 * shadow;

  // Clearcoat highlight on glossy lacquered pieces.
  if (clearcoat > 0.01) {
    float ccD = D_GGX(NdotH1, 0.11);
    float ccF = 0.04 + 0.96 * pow(1.0 - HdotV1, 5.0);
    directKey += vec3(ccD * ccF * clearcoat * 0.45) * uKeyColor * shadow;
  }

  // Soft Cool Fill Light.
  vec3 H2 = normalize(L2 + V);
  float NdotH2 = max(dot(N, H2), 0.0);
  vec3 F2 = F_Schlick(max(dot(H2, V), 0.0), F0);
  vec3 spec2 = (D_GGX(NdotH2, rough) * G_Smith(NdotV, NdotL2, rough) * F2) / max(0.001, 4.0 * NdotV * NdotL2);
  vec3 kD2 = (vec3(1.0) - F2) * (1.0 - metallic);
  vec3 directFill = (kD2 * base / PI * NdotL2 + spec2) * uFillColor * 0.95;

  // Procedural Studio IBL (diffuse hemisphere + glossy specular reflection).
  vec3 R = reflect(-V, N);
  vec3 envSpec = sampleStudioIBL(R, rough);
  vec3 F_ibl = F_Schlick(NdotV, F0);
  vec3 kD_ibl = (vec3(1.0) - F_ibl) * (1.0 - metallic);
  vec3 envDiff = mix(vec3(0.18, 0.16, 0.16), vec3(0.46, 0.45, 0.44), N.y * 0.5 + 0.5) * base;
  vec3 ibl = (kD_ibl * envDiff * 0.58 + envSpec * F_ibl * mix(0.95, 0.25, rough)) * ao * mix(0.45, 1.0, shadow);

  vec3 hdr = directKey + directFill + ibl;

  // Subtle cinematic vignette toward viewport corners.
  vec2 centered = vScreenUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.42;
  hdr *= clamp(vig, 0.72, 1.0);

  vec3 ldr = acesFilmic(hdr);
  // Gamma encode (~2.2) for crisp sRGB display.
  ldr = pow(max(ldr, vec3(0.0)), vec3(1.0 / 2.2));
  outColor = vec4(ldr, uColor.a);
}
`;

// ─── WebGL 2 AAA 3D Renderer Class ───────────────────────────────────────────────────────────────────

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

interface KnockedPiece {
  piece: string;
  startX: number;
  startZ: number;
  vx: number;
  vy: number;
  vz: number;
  spinSpeed: number;
  startMs: number;
}

const SLIDE_DURATION_MS = 260;
const KNOCK_DURATION_MS = 560;
const SHADOW_SIZE = 1024;

export class Chess3DRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly shadowProgram: WebGLProgram;

  private readonly shadowFbo: WebGLFramebuffer | null;
  private readonly shadowTex: WebGLTexture | null;
  private readonly shadowReady: boolean;

  // Main PBR uniforms
  private readonly uViewProj: WebGLUniformLocation | null;
  private readonly uLightViewProj: WebGLUniformLocation | null;
  private readonly uOffset: WebGLUniformLocation | null;
  private readonly uScale: WebGLUniformLocation | null;
  private readonly uRot: WebGLUniformLocation | null;
  private readonly uCameraPos: WebGLUniformLocation | null;
  private readonly uColor: WebGLUniformLocation | null;
  private readonly uPbr: WebGLUniformLocation | null;
  private readonly uFeltColor: WebGLUniformLocation | null;
  private readonly uKeyColor: WebGLUniformLocation | null;
  private readonly uFillColor: WebGLUniformLocation | null;
  private readonly uRimColor: WebGLUniformLocation | null;
  private readonly uMode: WebGLUniformLocation | null;
  private readonly uShadowMap: WebGLUniformLocation | null;
  private readonly uShadowEnabled: WebGLUniformLocation | null;

  // Shadow pass uniforms
  private readonly suLightViewProj: WebGLUniformLocation | null;
  private readonly suOffset: WebGLUniformLocation | null;
  private readonly suScale: WebGLUniformLocation | null;
  private readonly suRot: WebGLUniformLocation | null;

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
  private readonly lightViewProj = new Float32Array(16);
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
  private knocked: KnockedPiece[] = [];
  private rafId = 0;
  private lastFrameMs = 0;
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    shadowProgram: WebGLProgram,
    initialState: Chess3DRenderState,
  ) {
    this.gl = gl;
    this.program = program;
    this.shadowProgram = shadowProgram;
    this.state = initialState;
    this.lastSerial = initialState.moveSerial;
    this.azimuth = initialState.flipped ? Math.PI : 0;
    this.targetAzimuth = this.azimuth;

    // Precompute light-space orthographic view-projection matrix for dramatic 35-deg real-time shadows.
    const lightProj = orthoMat4(-6.8, 6.8, -6.8, 6.8, 2.0, 28.0);
    const lightView = lookAtMat4([9.5, 6.8, 5.8], [0, 0, 0], [0, 1, 0]);
    multiplyMat4(lightProj, lightView, this.lightViewProj);

    // Setup 1024x1024 depth shadow map FBO.
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    let ready = false;
    if (tex && fbo) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    this.shadowTex = tex;
    this.shadowFbo = fbo;
    this.shadowReady = ready;

    this.uViewProj = gl.getUniformLocation(program, 'uViewProj');
    this.uLightViewProj = gl.getUniformLocation(program, 'uLightViewProj');
    this.uOffset = gl.getUniformLocation(program, 'uOffset');
    this.uScale = gl.getUniformLocation(program, 'uScale');
    this.uRot = gl.getUniformLocation(program, 'uRot');
    this.uCameraPos = gl.getUniformLocation(program, 'uCameraPos');
    this.uColor = gl.getUniformLocation(program, 'uColor');
    this.uPbr = gl.getUniformLocation(program, 'uPbr');
    this.uFeltColor = gl.getUniformLocation(program, 'uFeltColor');
    this.uKeyColor = gl.getUniformLocation(program, 'uKeyColor');
    this.uFillColor = gl.getUniformLocation(program, 'uFillColor');
    this.uRimColor = gl.getUniformLocation(program, 'uRimColor');
    this.uMode = gl.getUniformLocation(program, 'uMode');
    this.uShadowMap = gl.getUniformLocation(program, 'uShadowMap');
    this.uShadowEnabled = gl.getUniformLocation(program, 'uShadowEnabled');

    this.suLightViewProj = gl.getUniformLocation(shadowProgram, 'uLightViewProj');
    this.suOffset = gl.getUniformLocation(shadowProgram, 'uOffset');
    this.suScale = gl.getUniformLocation(shadowProgram, 'uScale');
    this.suRot = gl.getUniformLocation(shadowProgram, 'uRot');

    this.pieceMeshes = {
      p: this.uploadMesh(buildStauntonPieceMesh('p')),
      r: this.uploadMesh(buildStauntonPieceMesh('r')),
      n: this.uploadMesh(buildStauntonPieceMesh('n')),
      b: this.uploadMesh(buildStauntonPieceMesh('b')),
      q: this.uploadMesh(buildStauntonPieceMesh('q')),
      k: this.uploadMesh(buildStauntonPieceMesh('k')),
    };
    this.tileMesh = this.uploadMesh(buildBoxMesh(0.985, 0.14, 0.985, 0, -0.07, 0));
    this.frameMesh = this.uploadMesh(buildBoxMesh(8.92, 0.30, 8.92, 0, -0.19, 0));
    this.trimMesh = this.uploadMesh(buildBoxMesh(8.26, 0.16, 8.26, 0, -0.09, 0));
    this.shadowMesh = this.uploadMesh(buildDiscMesh(0.42, 24));
    this.ringMesh = this.uploadMesh(buildDiscMesh(0.44, 28));

    this.resize();
    this.startLoop();
  }

  private static compileProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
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
    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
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
    return program;
  }

  static create(canvas: HTMLCanvasElement, initialState: Chess3DRenderState): Chess3DRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const program = Chess3DRenderer.compileProgram(gl, PBR_VERT, PBR_FRAG);
    const shadowProgram = Chess3DRenderer.compileProgram(gl, SHADOW_VERT, SHADOW_FRAG);
    if (!program || !shadowProgram) {
      if (program) gl.deleteProgram(program);
      if (shadowProgram) gl.deleteProgram(shadowProgram);
      return null;
    }
    return new Chess3DRenderer(canvas, gl, program, shadowProgram, initialState);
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
      if (next.capture) {
        const sx = next.capture.at[1] - 3.5;
        const sz = next.capture.at[0] - 3.5;
        const dirX = Math.sign(sx || 1);
        const dirZ = next.capture.at[0] < 4 ? -1 : 1;
        this.knocked.push({
          piece: next.capture.piece,
          startX: sx,
          startZ: sz,
          vx: dirX * 4.2,
          vy: 5.4,
          vz: dirZ * 3.8,
          spinSpeed: 8.5,
          startMs: now,
        });
        this.shake.hit(0.16, 0.22);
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
    this.targetDistance = Math.max(8.5, Math.min(18.0, this.targetDistance + delta));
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

  private drawShadowMesh(mesh: GpuMesh, ox: number, oy: number, oz: number, yaw: number, tilt: number): void {
    const gl = this.gl;
    gl.uniform3f(this.suOffset, ox, oy, oz);
    gl.uniform3f(this.suScale, 1, 1, 1);
    gl.uniform2f(this.suRot, yaw, tilt);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  private drawPbrMesh(
    mesh: GpuMesh,
    ox: number, oy: number, oz: number,
    sx: number, sy: number, sz: number,
    yaw: number, tilt: number,
    r: number, g: number, b: number, a: number,
    roughness: number, metallic: number, clearcoat: number, sssWrap: number,
    mode: number,
  ): void {
    const gl = this.gl;
    gl.uniform3f(this.uOffset, ox, oy, oz);
    gl.uniform3f(this.uScale, sx, sy, sz);
    gl.uniform2f(this.uRot, yaw, tilt);
    gl.uniform4f(this.uColor, r, g, b, a);
    gl.uniform4f(this.uPbr, roughness, metallic, clearcoat, sssWrap);
    gl.uniform1i(this.uMode, mode);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  private collectPieces(nowMs: number): Array<{ piece: string; wx: number; wy: number; wz: number; yaw: number; tilt: number }> {
    const st = this.state;
    const hiddenTo = new Set(this.slides.map((s) => `${s.to[0]}-${s.to[1]}`));
    const list: Array<{ piece: string; wx: number; wy: number; wz: number; yaw: number; tilt: number }> = [];

    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = st.board[r]?.[c];
        if (!piece || hiddenTo.has(`${r}-${c}`)) continue;
        const lifted = st.selected && st.selected[0] === r && st.selected[1] === c;
        const wy = lifted ? 0.26 + (st.reducedMotion ? 0 : Math.sin(nowMs * 0.005) * 0.03) : 0;
        const tilt = lifted && !st.reducedMotion ? 0.14 : 0;
        const yaw = piece === piece.toUpperCase() ? 0 : Math.PI;
        list.push({ piece, wx: c - 3.5, wy, wz: r - 3.5, yaw, tilt });
      }
    }

    for (const sl of this.slides) {
      const t = Math.min(1, (nowMs - sl.startMs) / SLIDE_DURATION_MS);
      const e = 1 - Math.pow(1 - t, 3);
      const wx = (sl.from[1] + (sl.to[1] - sl.from[1]) * e) - 3.5;
      const wz = (sl.from[0] + (sl.to[0] - sl.from[0]) * e) - 3.5;
      const wy = Math.sin(t * Math.PI) * 0.85;
      const yaw = sl.piece === sl.piece.toUpperCase() ? 0 : Math.PI;
      list.push({ piece: sl.piece, wx, wy, wz, yaw, tilt: Math.sin(t * Math.PI) * 0.18 });
    }

    for (const kp of this.knocked) {
      const t = (nowMs - kp.startMs) / 1000;
      const wx = kp.startX + kp.vx * t;
      const wz = kp.startZ + kp.vz * t;
      const wy = Math.max(-0.4, kp.vy * t - 11.0 * t * t);
      const yaw = (kp.piece === kp.piece.toUpperCase() ? 0 : Math.PI) + t * kp.spinSpeed * 0.5;
      list.push({ piece: kp.piece, wx, wy, wz, yaw, tilt: t * kp.spinSpeed });
    }
    return list;
  }

  private renderFrame(nowMs: number): void {
    if (this.disposed) return;
    const dt = this.lastFrameMs > 0 ? Math.min(0.05, (nowMs - this.lastFrameMs) / 1000) : 0.016;
    this.lastFrameMs = nowMs;

    const k = Math.min(1, dt * 9);
    this.azimuth += (this.targetAzimuth - this.azimuth) * k;
    this.polar += (this.targetPolar - this.polar) * k;
    this.distance += (this.targetDistance - this.distance) * k;

    this.slides = this.slides.filter((s) => nowMs - s.startMs < SLIDE_DURATION_MS);
    this.knocked = this.knocked.filter((kp) => nowMs - kp.startMs < KNOCK_DURATION_MS);

    const pieces = this.collectPieces(nowMs);
    const gl = this.gl;
    const st = this.state;
    const theme = CHESS_3D_THEMES[st.theme ?? 'clubroom'] ?? CHESS_3D_THEMES.clubroom;

    // ─── Pass 1: Real-Time Light-Space Shadow Map ──────────────────────────────────────────────────
    if (this.shadowReady && this.shadowFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 3.0);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      gl.useProgram(this.shadowProgram);
      gl.uniformMatrix4fv(this.suLightViewProj, false, this.lightViewProj);

      for (const p of pieces) {
        const mesh = this.pieceMeshes[p.piece.toLowerCase() as ChessPieceKind];
        if (mesh) this.drawShadowMesh(mesh, p.wx, p.wy, p.wz, p.yaw, p.tilt);
      }

      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ─── Pass 2: Main AAA PBR + Studio IBL + PCF Soft Shadow Scene ─────────────────────────────────
    const shakeVec = this.shake.sample(dt);
    const eyeX = Math.sin(this.azimuth) * Math.sin(this.polar) * this.distance + shakeVec.x;
    const eyeY = Math.cos(this.polar) * this.distance + shakeVec.y * 0.5;
    const eyeZ = Math.cos(this.azimuth) * Math.sin(this.polar) * this.distance;

    const aspect = Math.max(0.2, this.canvas.width / Math.max(1, this.canvas.height));
    perspectiveMat4((35 * Math.PI) / 180, aspect, 0.2, 60, this.proj);
    lookAtMat4([eyeX, eyeY, eyeZ], [0, 0.15, 0], [0, 1, 0], this.view);
    multiplyMat4(this.proj, this.view, this.viewProj);
    this.invValid = invertMat4(this.viewProj, this.invViewProj) !== null;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(theme.bg[0], theme.bg[1], theme.bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uViewProj, false, this.viewProj);
    gl.uniformMatrix4fv(this.uLightViewProj, false, this.lightViewProj);
    gl.uniform3f(this.uCameraPos, eyeX, eyeY, eyeZ);
    gl.uniform3f(this.uFeltColor, theme.feltColor[0], theme.feltColor[1], theme.feltColor[2]);
    gl.uniform3f(this.uKeyColor, theme.keyColor[0], theme.keyColor[1], theme.keyColor[2]);
    gl.uniform3f(this.uFillColor, theme.fillColor[0], theme.fillColor[1], theme.fillColor[2]);
    gl.uniform3f(this.uRimColor, theme.rimColor[0], theme.rimColor[1], theme.rimColor[2]);
    gl.uniform1f(this.uShadowEnabled, this.shadowReady ? 1 : 0);

    if (this.shadowReady && this.shadowTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(this.uShadowMap, 0);
    }

    // 1. Beveled Board Frame + Brushed Metallic Brass/Bronze Trim.
    this.drawPbrMesh(this.frameMesh, 0, 0, 0, 1, 1, 1, 0, 0, theme.frame[0], theme.frame[1], theme.frame[2], 1, 0.42, 0.04, 0.15, 0, 3);
    this.drawPbrMesh(this.trimMesh, 0, 0, 0, 1, 1, 1, 0, 0, theme.trim[0], theme.trim[1], theme.trim[2], 1, theme.trimRoughness, theme.trimMetallic, 0.2, 0, 3);

    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);

    // 2. 64 Procedural Marble / Satin Wood Tiles (receiving real-time PCF shadows).
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const dark = (r + c) % 2 === 1;
        let tr = dark ? theme.darkTile[0] : theme.lightTile[0];
        let tg = dark ? theme.darkTile[1] : theme.lightTile[1];
        let tb = dark ? theme.darkTile[2] : theme.lightTile[2];
        const rough = dark ? theme.darkTileRoughness : theme.lightTileRoughness;

        const isSelected = st.selected && st.selected[0] === r && st.selected[1] === c;
        const isLast = st.lastMove && (
          (st.lastMove.from[0] === r && st.lastMove.from[1] === c) ||
          (st.lastMove.to[0] === r && st.lastMove.to[1] === c)
        );
        const isCheck = st.checkKing && st.checkKing[0] === r && st.checkKing[1] === c;

        if (isCheck) {
          tr = 0.86 + 0.14 * pulse; tg = 0.16; tb = 0.16;
        } else if (isSelected) {
          tr = 0.96; tg = 0.74; tb = 0.22;
        } else if (isLast) {
          tr = tr * 0.68 + 0.32 * 0.94;
          tg = tg * 0.68 + 0.32 * 0.76;
          tb = tb * 0.68 + 0.32 * 0.24;
        }
        this.drawPbrMesh(this.tileMesh, c - 3.5, 0, r - 3.5, 1, 1, 1, 0, 0, tr, tg, tb, 1, rough, 0.0, 0.12, 0, dark ? 2 : 1);
      }
    }

    // 3. Soft Contact AO Discs + Luminous Target Rings.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    for (const target of st.targets) {
      const tx = target.c - 3.5;
      const tz = target.r - 3.5;
      if (target.capture) {
        this.drawPbrMesh(this.ringMesh, tx, 0.012, tz, 1.0, 1, 1.0, 0, 0, 0.98, 0.28, 0.24, 0.92, 0.60, 0, 0, 0, 5);
      } else {
        this.drawPbrMesh(this.ringMesh, tx, 0.012, tz, 0.58, 1, 0.58, 0, 0, 0.14, 0.88, 0.58, 0.90, 0.0, 0, 0, 0, 5);
      }
    }

    for (const p of pieces) {
      if (p.wy < -0.1) continue;
      const sScale = Math.max(0.55, 1 - p.wy * 0.35);
      const sAlpha = Math.max(0.10, 0.42 - p.wy * 0.28);
      this.drawPbrMesh(this.shadowMesh, p.wx, 0.008, p.wz, sScale, 1, sScale, 0, 0, 0, 0, 0, sAlpha, 1, 0, 0, 0, 4);
    }

    // 4. Sculpted 3D Staunton Pieces with GGX PBR + Clearcoat + Studio IBL + Felt Bases.
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    for (const p of pieces) {
      const white = p.piece === p.piece.toUpperCase();
      const mesh = this.pieceMeshes[p.piece.toLowerCase() as ChessPieceKind];
      if (!mesh) continue;
      if (white) {
        this.drawPbrMesh(
          mesh, p.wx, p.wy, p.wz, 1, 1, 1, p.yaw, p.tilt,
          theme.whitePiece[0], theme.whitePiece[1], theme.whitePiece[2], 1,
          theme.whiteRoughness, 0.0, 0.55, 0.32, 0,
        );
      } else {
        this.drawPbrMesh(
          mesh, p.wx, p.wy, p.wz, 1, 1, 1, p.yaw, p.tilt,
          theme.blackPiece[0], theme.blackPiece[1], theme.blackPiece[2], 1,
          theme.blackRoughness, theme.blackMetallic, 0.65, 0.0, 0,
        );
      }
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
    if (this.shadowTex) this.gl.deleteTexture(this.shadowTex);
    if (this.shadowFbo) this.gl.deleteFramebuffer(this.shadowFbo);
    this.gl.deleteProgram(this.program);
    this.gl.deleteProgram(this.shadowProgram);
  }
}
