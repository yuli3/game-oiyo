import { describe, expect, it } from 'vitest';
import {
  HELICAL_PLANETS,
  buildGalaxyStars,
  earthHoursPerLocalHour,
  formatEarthTime,
  galaxyMergerStarPos,
  helicalPlanetPosition,
  moonOffsetPosition,
  orbitalSpeedFractionC,
  schwarzschildRadiusKm,
  solveKeplerAnomaly,
  sunGalacticPosition,
} from './event-horizon';

describe('OIYO Event Horizon Lab — astrophysics & cosmic motion math', () => {
  it('computes Schwarzschild radius and gravitational time dilation accurately', () => {
    expect(schwarzschildRadiusKm(1)).toBeCloseTo(2.95325, 4);
    expect(schwarzschildRadiusKm(10)).toBeCloseTo(29.5325, 3);
    // Closer to event horizon => stronger time dilation
    const nearHorizon = earthHoursPerLocalHour(1.01);
    const farOrbit = earthHoursPerLocalHour(10);
    expect(nearHorizon).toBeGreaterThan(9);
    expect(farOrbit).toBeCloseTo(1 / Math.sqrt(0.9), 4);
    expect(nearHorizon).toBeGreaterThan(farOrbit);
    expect(formatEarthTime(24 * 365 * 7, 'ko')).toContain('년');
    expect(formatEarthTime(24 * 365 * 7, 'en')).toContain('yrs');
  });

  it('bounds orbital speed fraction of c cleanly up to the photon sphere', () => {
    expect(orbitalSpeedFractionC(1.5)).toBe(1);
    expect(orbitalSpeedFractionC(3)).toBeCloseTo(0.5, 4);
    expect(orbitalSpeedFractionC(10)).toBeLessThan(0.3);
  });

  it('computes finite 3D helical solar trajectories and scales with solar mass', () => {
    const earth = HELICAL_PLANETS.find((p) => p.id === 'earth')!;
    const p1 = helicalPlanetPosition(earth, 2.5, true, 1.0);
    const p2 = helicalPlanetPosition(earth, 2.5, true, 2.0);
    expect(Number.isFinite(p1.x) && Number.isFinite(p1.y)).toBe(true);
    // Higher solar mass tightens effective orbit radius
    const r1 = Math.hypot(p1.x, p1.y);
    const r2 = Math.hypot(p2.x, p2.y);
    expect(r2).toBeLessThan(r1);
  });

  it('generates deterministic galaxy merger stars and brings cores together by 6.5 Gyr', () => {
    const a = buildGalaxyStars(100);
    const b = buildGalaxyStars(100);
    expect(a).toHaveLength(200);
    expect(a[0]).toEqual(b[0]);

    const core0 = { ...a[0], galaxy: 0 as const, baseR: 0.01, zJitter: 0 };
    const core1 = { ...a[0], galaxy: 1 as const, baseR: 0.01, zJitter: 0 };
    const start0 = galaxyMergerStarPos(core0, 0);
    const start1 = galaxyMergerStarPos(core1, 0);
    const end0 = galaxyMergerStarPos(core0, 6.8);
    const end1 = galaxyMergerStarPos(core1, 6.8);
    const dStart = Math.hypot(start1.x - start0.x, start1.y - start0.y, start1.z - start0.z);
    const dEnd = Math.hypot(end1.x - end0.x, end1.y - end0.y, end1.z - end0.z);
    expect(dStart).toBeGreaterThan(5);
    expect(dEnd).toBeLessThan(1.5);
  });

  it('solves Keplerian ellipses and models Sun vertical galactic bobbing + Moon sub-helix', () => {
    // Kepler equation M = E - e sin(E)
    const e = 0.5;
    const M = 1.2;
    const E = solveKeplerAnomaly(M, e);
    expect(E - e * Math.sin(E)).toBeCloseTo(M, 4);

    // Sun bobs up and down vertically through the galactic plane over time
    const ys = [0.2, 1.0, 2.0, 3.0, 4.0].map((t) => sunGalacticPosition(t, true, true, 1).y);
    expect(Math.max(...ys)).toBeGreaterThan(0.5);
    expect(Math.min(...ys)).toBeLessThan(-0.5);

    // Moon traces finite sub-helix around Earth
    const m0 = moonOffsetPosition(0.5, true);
    expect(Math.hypot(m0.x, m0.y, m0.z)).toBeGreaterThan(0.5);
  });
});
