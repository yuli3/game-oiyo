import { describe, expect, it, vi } from 'vitest';
import { parseGlb } from './glb-loader';
import {
  buildTabletopStageMesh,
  enableAnisotropy,
  orthoMat4,
  perspectiveMat4,
} from './pbr-3d';

function makeMinimalTriangleGlb(): ArrayBuffer {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const indices = new Uint16Array([0, 1, 2]);
  // Align BIN chunk to 4 bytes: 36 bytes positions + 6 bytes indices + 2 pad = 44 bytes
  const binBytes = new Uint8Array(44);
  binBytes.set(new Uint8Array(positions.buffer), 0);
  binBytes.set(new Uint8Array(indices.buffer), 36);

  const jsonObj = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: binBytes.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    meshes: [{ name: 'test_tri', primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  };
  const jsonRaw = new TextEncoder().encode(JSON.stringify(jsonObj));
  const jsonPadLen = (4 - (jsonRaw.byteLength % 4)) % 4;
  const jsonBytes = new Uint8Array(jsonRaw.byteLength + jsonPadLen);
  jsonBytes.set(jsonRaw);
  jsonBytes.fill(0x20, jsonRaw.byteLength);

  const totalLen = 12 + 8 + jsonBytes.byteLength + 8 + binBytes.byteLength;
  const out = new ArrayBuffer(totalLen);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); // glTF
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true); // JSON
  u8.set(jsonBytes, 20);
  const binHeader = 20 + jsonBytes.byteLength;
  dv.setUint32(binHeader, binBytes.byteLength, true);
  dv.setUint32(binHeader + 4, 0x004e4942, true); // BIN
  u8.set(binBytes, binHeader + 8);
  return out;
}

describe('OIYO Engine v2.0 — GLB loader, shared PBR 3D core & TabletopStage', () => {
  it('parses a binary glTF 2.0 (.glb) buffer and computes smooth normals automatically', () => {
    const meshes = parseGlb(makeMinimalTriangleGlb());
    expect(meshes).toHaveLength(1);
    expect(meshes[0].name).toBe('test_tri');
    expect(Array.from(meshes[0].positions)).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    expect(Array.from(meshes[0].indices)).toEqual([0, 1, 2]);
    // Auto-computed normal for XY triangle points along +Z
    expect(meshes[0].normals[2]).toBeCloseTo(1);
    expect(meshes[0].normals[5]).toBeCloseTo(1);
    expect(meshes[0].normals[8]).toBeCloseTo(1);
  });

  it('builds TabletopStage geometry and enables anisotropic filtering up to hardware limit', () => {
    const stage = buildTabletopStageMesh(18, -0.35);
    expect(stage.positions.length).toBeGreaterThan(100);
    expect(stage.positions[1]).toBeCloseTo(-0.35);
    expect(perspectiveMat4(0.7, 1.5, 0.1, 50)[11]).toBe(-1);
    expect(orthoMat4(-5, 5, -5, 5, 1, 20)[15]).toBe(1);

    const texParameterf = vi.fn();
    const gl = {
      TEXTURE_2D: 3553,
      getExtension: () => ({ TEXTURE_MAX_ANISOTROPY_EXT: 34046, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 34047 }),
      getParameter: () => 16,
      texParameterf,
    };
    expect(enableAnisotropy(gl, 8)).toBe(8);
    expect(texParameterf).toHaveBeenCalledWith(3553, 34046, 8);
  });
});
