import { describe, expect, it } from 'vitest';
import {
  CHESS_3D_THEMES,
  buildStauntonPieceMesh,
  invertMat4,
  lookAtMat4,
  multiplyMat4,
  orthoMat4,
  perspectiveMat4,
  screenToBoardSquare,
  type Chess3DThemeId,
  type ChessPieceKind,
  triangulatePolygon,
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

  it('builds valid light-space ortho projection and 3 AAA theme presets', () => {
    const ortho = orthoMat4(-6.4, 6.4, -6.4, 6.4, 2, 26);
    expect(ortho[0]).toBeCloseTo(1 / 6.4);
    expect(ortho[5]).toBeCloseTo(1 / 6.4);
    expect(ortho[15]).toBe(1);

    const ids: Chess3DThemeId[] = ['clubroom', 'obsidian', 'celadon'];
    for (const id of ids) {
      const theme = CHESS_3D_THEMES[id];
      expect(theme.id).toBe(id);
      // The clubroom set is all wood (a maple stringer); the other two keep a brass trim.
      if (id === 'clubroom') expect(theme.trimMetallic).toBe(0);
      else expect(theme.trimMetallic).toBeGreaterThan(0.8);
      expect(theme.lightTileRoughness).toBeGreaterThan(0.1);
      expect(theme.darkTileRoughness).toBeGreaterThan(0.1);
    }
  });

  it('triangulates a concave silhouette (the knight head) into n - 2 triangles', () => {
    const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0.5, 0.4], [0, 1]];
    const tris = triangulatePolygon(square);
    expect(tris.length).toBe((square.length - 2) * 3);
  });

  it('builds a knight taller than its base with a head narrower than the base', () => {
    const mesh = buildStauntonPieceMesh('n');
    let maxY = 0;
    let maxHeadX = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      maxY = Math.max(maxY, mesh.positions[i + 1]);
      if (mesh.positions[i + 1] > 0.4) maxHeadX = Math.max(maxHeadX, Math.abs(mesh.positions[i]));
    }
    expect(maxY).toBeGreaterThan(0.95);
    expect(maxHeadX).toBeLessThan(0.2);
  });
});
