import { describe, expect, it } from 'vitest';
import { SpacetimeForgeSim, classifyBody, computeLagrangePoints, computeRocheRadius } from './spacetime-forge';

describe('OIYO Spacetime Forge — Gravity Wells, Waves & Celestial Genesis', () => {
  it('classifies celestial evolution stages cleanly from rocky to habitable to black hole', () => {
    expect(classifyBody(5, false).kind).toBe('rocky');
    expect(classifyBody(5, true).kind).toBe('ocean');
    expect(classifyBody(25).kind).toBe('gas');
    expect(classifyBody(110).kind).toBe('star');
    expect(classifyBody(400).kind).toBe('blackhole');
    expect(computeRocheRadius(1.1, 165)).toBeGreaterThan(4.5);
  });

  it('merges colliding bodies, increases mass, and emits a gravitational wave burst', () => {
    const sim = new SpacetimeForgeSim('sandbox');
    sim.bodies = [];
    sim.waves = [];
    sim.spawnBody(-0.3, 0, 1.0, 0, 20);
    sim.spawnBody(0.3, 0, -1.0, 0, 12);
    sim.step(0.08, 2);
    expect(sim.bodies.length).toBe(1);
    expect(sim.bodies[0].mass).toBeCloseTo(32, 3);
    expect(sim.waves.length).toBeGreaterThanOrEqual(1);
    expect(sim.score).toBeGreaterThan(0);
  });

  it('activates continuous quadrupole gravitational waves in binary black hole stage', () => {
    const sim = new SpacetimeForgeSim('waves');
    sim.step(0.5, 4);
    expect(sim.binaryActive).toBe(true);
    expect(sim.binaryStrength).toBeGreaterThan(0.5);
    expect(sim.telemetry().strainPeak).toBeGreaterThan(0.5);
  });

  it('shatters a moon plunging inside the Roche Limit into orbiting ring shards', () => {
    const sim = new SpacetimeForgeSim('roche');
    sim.bodies = [];
    sim.dust = [];
    sim.spawnBody(0, 0, 0, 0, 180);
    sim.spawnBody(3.6, 0, 0, 36, 4); // orbiting inside Roche Limit (~5.6)
    for (let i = 0; i < 40; i += 1) sim.step(0.025, 2);
    expect(sim.rocheRingsCreated).toBeGreaterThanOrEqual(1);
    expect(sim.dust.length).toBeGreaterThanOrEqual(40);
  });

  it('computes equilateral L4/L5 Lagrange points and tracks stage missions cleanly', () => {
    const [l4, l5] = computeLagrangePoints({ x: 0, z: 0 }, { x: 10, z: 0 });
    expect(Math.hypot(l4.x, l4.z)).toBeCloseTo(10, 4);
    expect(Math.hypot(l4.x - 10, l4.z)).toBeCloseTo(10, 4);
    expect(l4.z).toBeGreaterThan(8);
    expect(l5.z).toBeLessThan(-8);

    const sim = new SpacetimeForgeSim('genesis');
    const tel = sim.telemetry();
    expect(tel.lagrangePoints).toHaveLength(2);
    expect(tel.missions).toHaveLength(3);
  });
});
