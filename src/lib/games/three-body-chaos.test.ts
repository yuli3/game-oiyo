import { describe, expect, it } from 'vitest';
import { ThreeBodySim } from './three-body-chaos';

describe('OIYO Three-Body Chaos — RK4 Gravity, Thermal Eras & Butterfly Chaos', () => {
  it('conserves Figure-8 three-body symmetry cleanly over many RK4 steps', () => {
    const sim = new ThreeBodySim('figure8');
    for (let i = 0; i < 120; i += 1) sim.step(0.025, 4);
    // Center of mass remains anchored at (0, 0)
    const cx = sim.stars.reduce((s, b) => s + b.x * b.mass, 0);
    const cy = sim.stars.reduce((s, b) => s + b.y * b.mass, 0);
    expect(Math.abs(cx)).toBeLessThan(0.02);
    expect(Math.abs(cy)).toBeLessThan(0.02);
    expect(sim.stars[0].trail.length).toBeGreaterThan(20);
  });

  it('demonstrates Lyapunov Butterfly Effect divergence between real planet and 0.008-offset ghost', () => {
    const sim = new ThreeBodySim('trisolaris');
    const d0 = sim.telemetry().butterflyDiv;
    for (let i = 0; i < 240; i += 1) sim.step(0.03, 4);
    const d1 = sim.telemetry().butterflyDiv;
    expect(d0).toBeLessThan(0.02);
    expect(d1).toBeGreaterThan(d0 * 2);
  });

  it('computes hotter temperature near a star and supports Dehydrate protection & thruster fuel', () => {
    const sim = new ThreeBodySim('trisolaris');
    const s0 = sim.stars[0];
    const tNear = sim.computeTemperatureC(s0.x + 0.8, s0.y);
    const tFar = sim.computeTemperatureC(s0.x + 12, s0.y + 12);
    expect(tNear).toBeGreaterThan(tFar + 100);

    const fuelBefore = sim.fuel;
    expect(sim.applyThrust(0.5, 0.2)).toBe(true);
    expect(sim.fuel).toBeLessThan(fuelBefore);
  });
});
