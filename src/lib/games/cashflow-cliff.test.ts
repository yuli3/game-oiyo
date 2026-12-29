import { describe, expect, it } from 'vitest';
import {
  TOTAL_DAYS,
  advanceOneDay,
  applyCreditLineDraw,
  applyEarlyPayFactoring,
  applySupplierExtension,
  createCashflowState,
  getCashConversionCycle,
  toggleGrowthThrottle,
} from './cashflow-cliff';

describe('cashflow-cliff pure double-entry & working-capital engine', () => {
  it('reproduces authentic Profitable Bankruptcy (흑자도산) on Hypergrowth Startup without CFO intervention', () => {
    const state = createCashflowState('saas_boom');
    for (let d = 0; d < TOTAL_DAYS; d += 1) {
      if (state.status !== 'running') break;
      advanceOneDay(state);
    }
    expect(state.status).toBe('bankrupt_profitable');
    expect(state.cash).toBeLessThanOrEqual(0);
    expect(state.bookProfit).toBeGreaterThan(20);
    expect(state.arLocked).toBeGreaterThan(50);
  });

  it('survives all 90 days when the player uses CFO levers strategically', () => {
    const state = createCashflowState('saas_boom');
    applySupplierExtension(state);
    toggleGrowthThrottle(state);

    for (let d = 0; d < TOTAL_DAYS; d += 1) {
      if (state.status !== 'running') break;
      if (state.cash < 45 && state.factoringCooldown === 0 && state.arLocked >= 15) {
        applyEarlyPayFactoring(state);
      }
      if (state.cash < 30 && state.creditDrawsLeft > 0) {
        applyCreditLineDraw(state);
      }
      advanceOneDay(state);
    }
    expect(state.status).toBe('survived');
    expect(state.day).toBe(TOTAL_DAYS);
    expect(state.cash).toBeGreaterThan(0);
    expect(['S', 'A', 'B']).toContain(state.grade);
  });

  it('converts locked AR into immediate Cash Vault minus 4.5% factoring haircut', () => {
    const state = createCashflowState('factory_b2b', { warmupDays: 18 });
    const prevCash = state.cash;
    const prevAr = state.arLocked;
    const prevProfit = state.bookProfit;

    expect(prevAr).toBeGreaterThan(40);
    const ok = applyEarlyPayFactoring(state);
    expect(ok).toBe(true);
    expect(state.cash).toBeGreaterThan(prevCash + prevAr * 0.4);
    expect(state.arLocked).toBeLessThan(prevAr * 0.6);
    expect(state.bookProfit).toBeLessThan(prevProfit); // reflects 4.5% discount fee
  });

  it('computes Cash Conversion Cycle (AR - AP) and extends AP terms once', () => {
    const state = createCashflowState('cafe_retail');
    const initialCcc = getCashConversionCycle(state);
    expect(initialCcc).toBe(29); // 32 - 3
    expect(applySupplierExtension(state)).toBe(true);
    expect(getCashConversionCycle(state)).toBe(11);
    expect(applySupplierExtension(state)).toBe(false); // once per run
  });

  it('allows exploring negative cash cliffs continuously in CFO Sandbox Lab without terminating', () => {
    const state = createCashflowState('cfo_lab');
    state.arDays = 85;
    state.apDays = 1;
    for (let d = 0; d < 60; d += 1) {
      advanceOneDay(state);
    }
    expect(state.status).toBe('running');
    expect(state.day).toBe(60);
  });
});
