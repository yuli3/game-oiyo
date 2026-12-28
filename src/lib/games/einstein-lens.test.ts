import { describe, expect, it } from 'vitest';
import { LENS_LEVELS, tracePhotonBundle } from './einstein-lens';

describe('OIYO Einstein Lens — Relativistic Ray-Optics Puzzle Engine', () => {
  it('bends photon beams around a dark nebula obstacle and unlocks Level 1 at hint position', () => {
    const lv = LENS_LEVELS[0];
    const initial = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, lv.initialLenses);
    expect(initial.rays).toHaveLength(lv.emitter.rayCount);

    const solvedLenses = lv.initialLenses.map((l) => {
      const h = lv.hintPositions[l.id];
      return h ? { ...l, x: h.x, y: h.y } : l;
    });
    const res = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, solvedLenses);
    expect(res.fluxPct).toBeGreaterThanOrEqual(lv.target.requiredFluxPct);
    expect(res.solved).toBe(true);
  });

  it('splits starlight symmetrically around a centered lens in Level 2 (Einstein Ring)', () => {
    const lv = LENS_LEVELS[1];
    const solvedLenses = lv.initialLenses.map((l) => {
      const h = lv.hintPositions[l.id];
      return h ? { ...l, x: h.x, y: h.y } : l;
    });
    const res = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, solvedLenses);
    expect(res.solved).toBe(true);
    expect(res.litStarIds.length).toBeGreaterThanOrEqual(2);
  });

  it('weaves a twin-lens S-curve through staggered nebulae in Level 3', () => {
    const lv = LENS_LEVELS[2];
    const solvedLenses = lv.initialLenses.map((l) => {
      const h = lv.hintPositions[l.id];
      return h ? { ...l, x: h.x, y: h.y } : l;
    });
    const res = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, solvedLenses);
    expect(res.solved).toBe(true);
    expect(res.litStarIds.length).toBeGreaterThanOrEqual(2);
  });

  it('focuses wide diffuse quasar rays through a Dark Matter Cluster in Level 4', () => {
    const lv = LENS_LEVELS[3];
    const unfocused = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, []);
    const solvedLenses = lv.initialLenses.map((l) => {
      const h = lv.hintPositions[l.id];
      return h ? { ...l, x: h.x, y: h.y } : l;
    });
    const focused = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, solvedLenses);
    expect(focused.fluxPct).toBeGreaterThan(unfocused.fluxPct);
    expect(focused.solved).toBe(true);
  });

  it('absorbs photons crossing a Black Hole Schwarzschild horizon', () => {
    const lv = LENS_LEVELS[4];
    const res = tracePhotonBundle(lv.emitter, lv.target, lv.walls, lv.stars, lv.initialLenses);
    expect(res.absorbedCount).toBeGreaterThan(0);
  });
});
