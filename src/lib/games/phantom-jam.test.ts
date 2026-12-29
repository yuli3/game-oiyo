import { describe, expect, it } from 'vitest';
import {
  JAM_SCENARIOS,
  createJamState,
  setAutonomousCount,
  stepJamState,
  triggerBrakeTap,
  vehicleToWorld,
} from './phantom-jam';

describe('phantom-jam pure IDM traffic & autonomous shockwave-damping engine', () => {
  it('initializes all 4 scenarios cleanly with valid ring-road geometry and sector heatmaps', () => {
    for (const sc of JAM_SCENARIOS) {
      const state = createJamState(sc.id, { warmupSec: 4, seed: 42 });
      expect(state.vehicles.length).toBeGreaterThanOrEqual(30);
      expect(state.sectorSpeeds.length).toBe(36);
      expect(state.avgSpeedKmh).toBeGreaterThan(0);
      const pos = vehicleToWorld(state.vehicles[0]);
      expect(Math.hypot(pos.x, pos.y)).toBeGreaterThan(0.5);
    }
  });

  it('amplifies a single brief human brake tap into a phantom jam with slowing/braking cars', () => {
    const state = createJamState('sugiyama_ring', { warmupSec: 0, seed: 17 });
    triggerBrakeTap(state, state.vehicles[0].id);
    for (let i = 0; i < 160; i += 1) {
      stepJamState(state, 0.05);
    }
    expect(state.jammedCount + state.brakingCount).toBeGreaterThan(0);
    expect(state.avgSpeedKmh).toBeLessThan(state.speedLimitKmh);
  });

  it('allows dynamically injecting and removing Autonomous Pacemaker vehicles across lanes', () => {
    const state = createJamState('sugiyama_ring', { warmupSec: 2, seed: 99 });
    expect(state.avCount).toBe(0);
    setAutonomousCount(state, 6);
    expect(state.avCount).toBe(6);
    setAutonomousCount(state, 0);
    expect(state.avCount).toBe(0);
  });

  it('maintains higher sustained smooth-flow efficiency with Autonomous Pacemakers active', () => {
    const humanOnly = createJamState('sugiyama_ring', { warmupSec: 12, seed: 55 });
    const withAv = createJamState('sugiyama_ring', { warmupSec: 12, seed: 55 });
    setAutonomousCount(withAv, 6);

    for (let i = 0; i < 420; i += 1) {
      stepJamState(humanOnly, 0.05);
      stepJamState(withAv, 0.05);
    }
    expect(withAv.avgSpeedKmh).toBeGreaterThanOrEqual(humanOnly.avgSpeedKmh);
    expect(withAv.throughputPerMin).toBeGreaterThanOrEqual(humanOnly.throughputPerMin);
  });
});
