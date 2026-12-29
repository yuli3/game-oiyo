import { describe, expect, it } from 'vitest';
import {
  applyPortAction,
  createPortState,
  stepPortState,
} from './bullwhip-port';

describe('bullwhip-port MIT Beer Game & maritime logistics engine', () => {
  it('initializes 4 coupled supply-chain tiers and baseline oscilloscope history', () => {
    const s = createPortState('suez-evergreen');
    expect(s.tiers.length).toBe(4);
    expect(s.tiers[0].id).toBe('factory');
    expect(s.tiers[3].id).toBe('retail');
    expect(s.history.length).toBe(8);
    expect(s.bullwhipRatio).toBeGreaterThanOrEqual(1.0);
  });

  it('Holiday demand spike amplifies into a high Bullwhip Ratio without POS sharing', () => {
    const noPos = createPortState('holiday-viral');
    const withPos = createPortState('holiday-viral');
    applyPortAction(withPos, 'toggle-pos');

    for (let i = 0; i < 380; i++) {
      stepPortState(noPos, 0.08);
      stepPortState(withPos, 0.08);
    }
    expect(noPos.bullwhipRatio).toBeGreaterThan(1.8);
    expect(withPos.bullwhipRatio).toBeLessThan(noPos.bullwhipRatio);
  });

  it('Suez Canal blockage triggers congestion and raises waiting ships outside Mega Port', () => {
    const s = createPortState('suez-evergreen');
    let sawBlocked = false;
    for (let i = 0; i < 240; i++) {
      const evs = stepPortState(s, 0.08);
      if (evs.some((e) => e.type === 'canal-blocked')) sawBlocked = true;
    }
    expect(sawBlocked).toBe(true);
    expect(s.shipsWaiting).toBeGreaterThan(10);
  });

  it('Emergency Air Freight clears waiting ships & retail backlog immediately', () => {
    const s = createPortState('suez-evergreen');
    s.shipsWaiting = 22;
    s.tiers[3].backlog = 70;
    const ev = applyPortAction(s, 'air-freight');
    expect(ev?.type).toBe('air-freight');
    expect(s.shipsWaiting).toBeLessThan(15);
    expect(s.tiers[3].backlog).toBe(0);
    expect(s.airFlightTimer).toBeGreaterThan(1.5);
  });

  it('order boost & dampen adjust orderPolicyMult within safe bounds', () => {
    const s = createPortState('holiday-viral');
    applyPortAction(s, 'order-up');
    expect(s.orderPolicyMult).toBeCloseTo(1.2, 2);
    applyPortAction(s, 'order-down');
    applyPortAction(s, 'order-down');
    expect(s.orderPolicyMult).toBeCloseTo(0.8, 2);
  });

  it('completes 40-week shift cleanly when POS sharing stabilizes the supply chain', () => {
    const s = createPortState('holiday-viral');
    applyPortAction(s, 'toggle-pos');
    let done = false;
    for (let i = 0; i < 1400; i++) {
      const evs = stepPortState(s, 0.08);
      if (evs.some((e) => e.type === 'stabilized')) {
        done = true;
        break;
      }
    }
    expect(done).toBe(true);
    expect(s.status).toBe('stabilized');
  });

  it('triggers maritime gridlock if extreme over-ordering floods congested port', () => {
    const s = createPortState('suez-evergreen');
    s.maxShipsGridlock = 28;
    for (let k = 0; k < 6; k++) applyPortAction(s, 'order-up');
    let jammed = false;
    for (let i = 0; i < 600; i++) {
      const evs = stepPortState(s, 0.08);
      if (evs.some((e) => e.type === 'gridlock')) {
        jammed = true;
        break;
      }
    }
    expect(jammed).toBe(true);
    expect(s.status).toBe('gridlock');
  });
});
