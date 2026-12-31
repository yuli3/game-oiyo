import { describe, expect, it } from 'vitest';
import {
  GRID_SCENARIOS,
  NOMINAL_HZ,
  adjustGasTarget,
  createGridState,
  setEssMode,
  stepGridState,
  toggleLoadShedding,
  triggerPumpedHydro,
} from './grid-blackout';

describe('grid-blackout pure 60Hz swing-equation & blackout defense engine', () => {
  it('initializes all 4 scenarios balanced right at 60.00 Hz', () => {
    for (const sc of GRID_SCENARIOS) {
      const state = createGridState(sc.id);
      expect(state.frequencyHz).toBeCloseTo(NOMINAL_HZ, 2);
      expect(Math.abs(state.netBalanceMw)).toBeLessThan(2);
      expect(state.status).toBe('running');
    }
  });

  it('suffers under-frequency cascade blackout on Solar Duck Curve if operator takes zero action', () => {
    const state = createGridState('duck_curve');
    for (let i = 0; i < 1400; i += 1) {
      if (state.status !== 'running') break;
      stepGridState(state, 0.05);
    }
    expect(state.status).toBe('blackout_low');
    expect(state.frequencyHz).toBeLessThanOrEqual(59.05);
  });

  it('defends the grid through the entire Solar Duck Curve shift using LNG ramping + ESS + Hydro', () => {
    const state = createGridState('duck_curve');
    for (let i = 0; i < 1400; i += 1) {
      if (state.status !== 'running') break;
      // Simple responsive operator controller
      if (state.netBalanceMw < -180) adjustGasTarget(state, 300);
      if (state.netBalanceMw > 220) adjustGasTarget(state, -300);
      if (state.frequencyHz < 59.75 && state.essSocPct > 10) setEssMode(state, 'discharge');
      else if (state.frequencyHz > 60.05) setEssMode(state, 'standby');
      if (state.frequencyHz < 59.55) triggerPumpedHydro(state);
      stepGridState(state, 0.05);
    }
    expect(state.status).toBe('defended');
    expect(['S', 'A', 'B']).toContain(state.grade);
  });

  it('triggers N-1 Nuclear Trip at 15:20 and immediately reduces frequency unless ESS/shedding counteracts', () => {
    const state = createGridState('plant_trip');
    for (let i = 0; i < 320; i += 1) {
      stepGridState(state, 0.05);
    }
    expect(state.nuclearTripped).toBe(true);
    expect(state.nuclearMw).toBeLessThan(700);
    expect(state.frequencyHz).toBeLessThan(NOMINAL_HZ);

    const prevLoad = state.totalLoadMw;
    toggleLoadShedding(state);
    stepGridState(state, 0.05);
    expect(state.totalLoadMw).toBeLessThan(prevLoad - 300);
  });
});
