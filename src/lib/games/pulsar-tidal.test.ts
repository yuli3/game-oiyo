import { describe, expect, it } from 'vitest';
import {
  ORBIT_RADII,
  PULSAR_PRESETS,
  createPulsarState,
  distanceToTwinBeams,
  shortestAngleDiff,
  stepPulsarState,
  triggerPhaseHop,
} from './pulsar-tidal';

describe('pulsar-tidal pure physics & rhythm engine', () => {
  it('computes shortest angular distance across the 2PI wraparound seam', () => {
    expect(Math.abs(shortestAngleDiff(0.05, Math.PI * 2 - 0.05) - 0.1)).toBeLessThan(1e-6);
    expect(Math.abs(shortestAngleDiff(Math.PI * 2 - 0.05, 0.05) + 0.1)).toBeLessThan(1e-6);
  });

  it('measures distance symmetrically to both opposite pulsar gamma beams', () => {
    expect(distanceToTwinBeams(0.5, 0.5)).toBeCloseTo(0, 6);
    expect(distanceToTwinBeams(0.5 + Math.PI, 0.5)).toBeCloseTo(0, 6);
    expect(distanceToTwinBeams(0.5 + Math.PI / 2, 0.5)).toBeCloseTo(Math.PI / 2, 6);
  });

  it('pre-warms lush probe trail while keeping 100% shield integrity and 0 score', () => {
    for (const preset of PULSAR_PRESETS) {
      const state = createPulsarState(preset.id, { warmup: true });
      expect(state.shieldPct).toBe(100);
      expect(state.score).toBe(0);
      expect(state.status).toBe('playing');
      expect(state.trail.length).toBeGreaterThanOrEqual(30);
      expect(state.nodes.length).toBe(4);
    }
  });

  it('awards PERFECT phase-dodge score and combo when hopping through an oncoming gamma beam', () => {
    const state = createPulsarState('crab', { seed: 42 });
    state.beamAngle = state.probeAngle + 0.02;
    state.beamHitCooldown = 0;

    triggerPhaseHop(state, 'in');
    expect(state.ringIndex).toBe(0);
    expect(state.phaseShiftTimer).toBeGreaterThan(0.2);
    expect(state.lastJudgment).toBe('PERFECT');
    expect(state.combo).toBe(1);
    expect(state.score).toBeGreaterThan(0);
    expect(state.shieldPct).toBe(100);
  });

  it('reduces shield integrity when clipped by a gamma beam without Phase-Shift in arcade mode', () => {
    const state = createPulsarState('crab', { seed: 7 });
    state.graceTimer = 0;
    state.phaseShiftTimer = 0;
    state.beamHitCooldown = 0;
    state.beamAngle = state.probeAngle;

    stepPulsarState(state, 0.016);
    expect(state.shieldPct).toBeLessThan(100);
    expect(state.lastJudgment).toBe('HIT');
    expect(state.combo).toBe(0);
  });

  it('never loses shield integrity in Zen Radio Telescope Lab sandbox mode', () => {
    const state = createPulsarState('zen', { seed: 9 });
    state.phaseShiftTimer = 0;
    state.beamHitCooldown = 0;
    state.beamAngle = state.probeAngle;

    stepPulsarState(state, 0.016);
    expect(state.shieldPct).toBe(100);
    expect(state.status).toBe('playing');
  });

  it('spawns periodic Magnetar starquakes and resolves phase-dodge when hopping over shockwave', () => {
    const state = createPulsarState('magnetar', { seed: 123 });
    state.shockwaves.push({
      id: 999,
      radius: ORBIT_RADII[state.ringIndex] - 0.01,
      speed: 0.45,
      resolved: false,
      kind: 'starquake',
      originX: 0,
      originY: 0,
      intensity: 1,
    });
    state.phaseShiftTimer = 0.25;
    state.beamAngle = state.probeAngle + Math.PI / 2; // beams safely orthogonal

    stepPulsarState(state, 0.016);
    expect(state.perfectCount).toBeGreaterThanOrEqual(1);
    expect(state.shieldPct).toBe(100);
  });
});
