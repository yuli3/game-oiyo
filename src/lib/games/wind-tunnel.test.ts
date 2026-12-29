import { describe, expect, it } from 'vitest';
import { WindTunnelSim } from './wind-tunnel';

describe('OIYO Wind Tunnel Lab — D2Q9 LBM Aerodynamics Solver', () => {
  it('generates positive aerodynamic Lift and Drag on a cambered NACA airfoil at +10 deg AoA', () => {
    const sim = new WindTunnelSim(112, 64);
    sim.applyPreset('airfoil', 10);
    sim.resetFlow();
    sim.step(85);
    const m = sim.metrics();
    expect(Number.isFinite(m.lift)).toBe(true);
    expect(Number.isFinite(m.drag)).toBe(true);
    expect(m.drag).toBeGreaterThan(0);
    expect(m.lift).toBeGreaterThan(0);
    expect(m.reynolds).toBeGreaterThan(50);
  });

  it('produces active vorticity & smoke advection around a Kármán cylinder without NaN blowup', () => {
    const sim = new WindTunnelSim(112, 64);
    sim.applyPreset('cylinder');
    sim.resetFlow();
    sim.step(90);
    let maxCurl = 0;
    let smokeSum = 0;
    for (let i = 0; i < sim.size; i += 1) {
      const c = Math.abs(sim.curl[i]);
      if (c > maxCurl) maxCurl = c;
      smokeSum += sim.packedRgba[i * 4];
    }
    expect(maxCurl).toBeGreaterThan(0.005);
    expect(smokeSum).toBeGreaterThan(1000);
  });

  it('supports interactive freehand solid drawing and erasing cleanly', () => {
    const sim = new WindTunnelSim(80, 48);
    sim.clearObstacles();
    sim.paintLine(0.3, 0.3, 0.5, 0.6, 0.06, true);
    let solidCount = 0;
    for (let i = 0; i < sim.size; i += 1) solidCount += sim.solid[i];
    expect(solidCount).toBeGreaterThan(20);

    sim.paintLine(0.3, 0.3, 0.5, 0.6, 0.08, false);
    let afterErase = 0;
    for (let i = 0; i < sim.size; i += 1) afterErase += sim.solid[i];
    expect(afterErase).toBe(0);
  });
});
