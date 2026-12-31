import { describe, expect, it } from 'vitest';
import {
  ATC_SCENARIOS,
  assignAircraftPath,
  createAtcState,
  cycleAircraftSpeed,
  pointInIlsCone,
  stepAtcState,
  toggleHoldOrbit,
  triggerGoAround,
} from './skyline-atc';

describe('skyline-atc pure aviation radar & separation engine', () => {
  it('initializes all 4 ATC scenarios with pre-warmed radar trails and 100% safety', () => {
    for (const sc of ATC_SCENARIOS) {
      const state = createAtcState(sc.id, { warmup: true, seed: 42 });
      expect(state.safetyPct).toBe(100);
      expect(state.status).toBe('running');
      expect(state.aircraft.length).toBeGreaterThanOrEqual(4);
      expect(state.runways.length).toBe(2);
    }
  });

  it('auto-locks ILS approach when user drags a flight path into the glowing runway funnel', () => {
    const state = createAtcState('incheon_rush', { seed: 7 });
    const ac = state.aircraft[1];
    const rwy = state.runways[0];
    const backX = -Math.cos(rwy.heading);
    const backY = -Math.sin(rwy.heading);
    const funnelPt = { x: rwy.x + backX * 0.25, y: rwy.y + backY * 0.25 };

    expect(pointInIlsCone(funnelPt.x, funnelPt.y, rwy)).toBe(true);
    assignAircraftPath(state, ac.id, [{ x: ac.x, y: ac.y }, funnelPt]);
    expect(ac.ilsRunwayId).toBe(rwy.id);
    expect(ac.waypoints.length).toBeGreaterThanOrEqual(2);
  });

  it('lands an ILS-locked aircraft safely and awards score + landed count', () => {
    const state = createAtcState('incheon_rush', { seed: 11 });
    const lead = state.aircraft[0];
    expect(lead.ilsRunwayId).toBe('33L');
    const initialLanded = state.landedCount;

    for (let i = 0; i < 260; i += 1) {
      stepAtcState(state, 0.05);
      if (state.landedCount > initialLanded) break;
    }
    expect(state.landedCount).toBeGreaterThan(initialLanded);
    expect(state.score).toBeGreaterThan(0);
  });

  it('detects 3NM ICAO horizontal separation conflict when two jets at equal altitude converge', () => {
    const state = createAtcState('incheon_rush', { seed: 21 });
    const a = state.aircraft[1];
    const b = state.aircraft[2];
    a.x = 0.2;
    a.y = 0.2;
    a.altitudeFt = 4000;
    b.x = 0.24; // 0.04 world units = 1.6 NM (< 3.0 NM!)
    b.y = 0.2;
    b.altitudeFt = 4000;

    stepAtcState(state, 0.05);
    expect(state.conflicts.some((c) => c.level === 2)).toBe(true);
    expect(state.safetyPct).toBeLessThan(100);
  });

  it('supports holding orbit, speed cycling, and go-around maneuvers cleanly', () => {
    const state = createAtcState('mayday_cross', { seed: 99 });
    const ac = state.aircraft[0];
    toggleHoldOrbit(state, ac.id);
    expect(ac.holding).toBe(true);
    expect(ac.ilsRunwayId).toBeNull();

    const prevSpeed = ac.speedSetting;
    cycleAircraftSpeed(state, ac.id);
    expect(ac.speedSetting).not.toBe(prevSpeed);

    triggerGoAround(state, ac.id);
    expect(ac.holding).toBe(false);
    expect(ac.waypoints.length).toBe(2);
  });
});
