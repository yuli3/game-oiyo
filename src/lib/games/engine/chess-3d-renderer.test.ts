import { describe, expect, it } from 'vitest';
import {
  buildStauntonPieceMesh,
  invertMat4,
  lookAtMat4,
  multiplyMat4,
  perspectiveMat4,
  screenToBoardSquare,
  type ChessPieceKind,
} from './chess-3d-renderer';

describe('OIYO Engine v1.0 — Chess3DRenderer math & Staunton meshes', () => {
  const KINDS: ChessPieceKind[] = ['p', 'r', 'n', 'b', 'q', 'k'];

  it('builds valid 3D Staunton meshes with finite positions and unit normals for all 6 pieces', () => {
    for (const kind of KINDS) {
      const mesh = buildStauntonPieceMesh(kind);
      expect(mesh.positions.length, kind).toBeGreaterThan(36);
      expect(mesh.normals.length, kind).toBe(mesh.positions.length);
      expect(mesh.indices.length, kind).toBeGreaterThan(36);
      expect(mesh.indices.length % 3, kind).toBe(0);

      for (let i = 0; i < mesh.positions.length; i += 3) {
        expect(Number.isFinite(mesh.positions[i]), kind).toBe(true);
        expect(Number.isFinite(mesh.positions[i + 1]), kind).toBe(true);
        expect(Number.isFinite(mesh.positions[i + 2]), kind).toBe(true);
        const nLen = Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
        expect(nLen, kind).toBeGreaterThan(0.95);
        expect(nLen, kind).toBeLessThan(1.05);
      }
    }
  });

  it('round-trips every 3D board square accurately through perspective + lookAt ray picking', () => {
    const proj = perspectiveMat4((36 * Math.PI) / 180, 1, 0.2, 60);
    for (const azimuth of [0, Math.PI]) {
      const polar = 0.78;
      const dist = 12.6;
      const eye: [number, number, number] = [
        Math.sin(azimuth) * Math.sin(polar) * dist,
        Math.cos(polar) * dist,
        Math.cos(azimuth) * Math.sin(polar) * dist,
      ];
      const view = lookAtMat4(eye, [0, 0.15, 0]);
      const vp = multiplyMat4(proj, view);
      const inv = invertMat4(vp);
      expect(inv).not.toBeNull();

      for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          const wx = c - 3.5;
          const wz = r - 3.5;
          const cx = vp[0] * wx + vp[8] * wz + vp[12];
          const cy = vp[1] * wx + vp[9] * wz + vp[13];
          const cw = vp[3] * wx + vp[11] * wz + vp[15];
          const picked = screenToBoardSquare(cx / cw, cy / cw, inv!);
          expect(picked, `az=${azimuth} r=${r} c=${c}`).toEqual([r, c]);
        }
      }
    }
  });

  it('returns null when clicking outside the 8x8 board', () => {
    const proj = perspectiveMat4((36 * Math.PI) / 180, 1, 0.2, 60);
    const view = lookAtMat4([0, 9, 9], [0, 0, 0]);
    const vp = multiplyMat4(proj, view);
    const inv = invertMat4(vp)!;
    expect(screenToBoardSquare(0.99, 0.99, inv)).toBeNull();
  });
});
