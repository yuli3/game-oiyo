import { describe, expect, it } from 'vitest';
import {
  applyFedAction,
  createFedState,
  formatFedQuarter,
  stepFedState,
} from './fed-rate';

describe('fed-rate New Keynesian macro & yield curve engine', () => {
  it('initializes Inflation Shock scenario with 6-tenor yield curve and opening history', () => {
    const s = createFedState('inflation-shock');
    expect(s.cpi).toBeGreaterThan(7.0);
    expect(s.yieldCurve.length).toBe(6);
    expect(s.history.length).toBe(6);
    expect(formatFedQuarter(s)).toBe('2022 Q1');
  });

  it('aggressive +50bp rate hikes cool CPI inflation over lagged quarters vs zero-hike baseline', () => {
    const hawk = createFedState('inflation-shock');
    const passive = createFedState('inflation-shock');

    for (let k = 0; k < 8; k++) applyFedAction(hawk, 'hike-50'); // +400bp hike to 5.5%
    applyFedAction(hawk, 'guidance-hawk');

    for (let i = 0; i < 240; i++) {
      stepFedState(hawk, 0.08);
      stepFedState(passive, 0.08);
    }
    expect(hawk.cpi).toBeLessThan(passive.cpi - 1.5);
  });

  it('high Fed Funds rate inverts the 10Y-2Y Treasury yield curve spread below 0%', () => {
    const s = createFedState('bank-crunch');
    applyFedAction(s, 'hike-50');
    applyFedAction(s, 'hike-50');
    expect(s.spread10y2y).toBeLessThan(0);
  });

  it('toggling QE liquidity rescues Regional Bank Stress immediately', () => {
    const s = createFedState('bank-crunch');
    const beforeStress = s.bankStress;
    const ev = applyFedAction(s, 'toggle-qe-qt');
    expect(ev?.detail).toBe('QE');
    expect(s.balanceMode).toBe('qe');
    expect(s.bankStress).toBeLessThan(beforeStress - 5);
  });

  it('Forward Guidance shifts inflation expectations with cooldown', () => {
    const s = createFedState('inflation-shock');
    const beforeExp = s.expectedCpi;
    const ev = applyFedAction(s, 'guidance-hawk');
    expect(ev?.type).toBe('guidance');
    expect(s.expectedCpi).toBeLessThan(beforeExp);
    expect(s.guidanceCooldown).toBeGreaterThan(0);
    expect(applyFedAction(s, 'guidance-dove')).toBeNull();
  });

  it('tracks Dual-Mandate Soft-Landing completion over 24 quarters', () => {
    const s = createFedState('free-fomc-lab');
    s.durationQuarters = 8;
    s.labSupplyShock = 0.2;
    let finished = false;
    for (let i = 0; i < 600; i++) {
      const evs = stepFedState(s, 0.08);
      if (evs.some((e) => e.type === 'soft-landing')) {
        finished = true;
        break;
      }
    }
    expect(finished).toBe(true);
    expect(s.status).toBe('soft-landing');
  });

  it('triggers bank collapse crash if regional bank stress is pushed past 98%', () => {
    const s = createFedState('bank-crunch');
    for (let k = 0; k < 7; k++) applyFedAction(s, 'hike-50');
    let crashed = false;
    for (let i = 0; i < 600; i++) {
      const evs = stepFedState(s, 0.08);
      if (evs.some((e) => e.type === 'crash')) {
        crashed = true;
        break;
      }
    }
    expect(crashed).toBe(true);
    expect(s.status).toBe('crash');
  });
});
