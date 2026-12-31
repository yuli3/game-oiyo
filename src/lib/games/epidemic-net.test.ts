import { describe, expect, it } from 'vitest';
import {
  applyEpiAction,
  createEpiState,
  getNeighbors,
  stepEpiState,
} from './epidemic-net';

describe('epidemic-net SEIR-V network topology engine', () => {
  it('initializes 22 transit nodes with Patient Zero at ICN Airport and positive Rt', () => {
    const s = createEpiState('airport-zero');
    expect(s.nodes.length).toBe(22);
    expect(s.edges.length).toBeGreaterThan(30);
    expect(s.nodes[0].code).toBe('ICN');
    expect(s.nodes[0].i).toBeGreaterThan(0.2);
    expect(s.rt).toBeGreaterThan(1.4);
  });

  it('Ring Vaccination immunizes target hub + connected neighbors and lowers Rt', () => {
    const s = createEpiState('airport-zero');
    const beforeRt = s.rt;
    const hub = 2; // Seoul Hub
    const neighbors = getNeighbors(s, hub);
    expect(neighbors.length).toBeGreaterThanOrEqual(4);

    const ev = applyEpiAction(s, 'ring-vax', hub);
    expect(ev?.type).toBe('ring-vax');
    expect(s.nodes[hub].vax).toBeGreaterThan(0.5);
    expect(s.nodes[neighbors[0]].vax).toBeGreaterThan(0.15);
    expect(s.rt).toBeLessThan(beforeRt);
  });

  it('Hub Quarantine severs spillover transmission from infected airport to clean suburbs', () => {
    const open = createEpiState('airport-zero');
    const locked = createEpiState('airport-zero');
    applyEpiAction(locked, 'quarantine', 0); // Lock ICN Airport
    applyEpiAction(locked, 'quarantine', 2); // Lock Seoul Hub

    for (let i = 0; i < 160; i++) {
      stepEpiState(open, 0.08);
      stepEpiState(locked, 0.08);
    }
    expect(locked.totalInfectedPct).toBeLessThan(open.totalInfectedPct);
  });

  it('Contact Tracing isolates hidden Exposed carriers in Stealth Variant', () => {
    const s = createEpiState('stealth-variant');
    const beforeE = s.nodes[0].e;
    const ev = applyEpiAction(s, 'trace', 0);
    expect(ev?.type).toBe('trace');
    expect(s.nodes[0].e).toBeLessThan(beforeE * 0.55);
    expect(s.traceCooldown).toBeGreaterThan(0);
  });

  it('Field ICU raises hospital capacity ceiling and lowers ICU occupancy %', () => {
    const s = createEpiState('subway-rush');
    const beforeCap = s.icuCapacityInfectedPct;
    const beforeLoad = s.icuLoadPct;
    const ev = applyEpiAction(s, 'field-icu');
    expect(ev?.type).toBe('field-icu');
    expect(s.icuCapacityInfectedPct).toBeGreaterThan(beforeCap);
    expect(s.icuLoadPct).toBeLessThan(beforeLoad);
  });

  it('preserves S+E+I+R+V = 1.0 conservation across all 22 nodes during 20-day simulation', () => {
    const s = createEpiState('airport-zero');
    for (let i = 0; i < 300; i++) {
      stepEpiState(s, 0.08);
    }
    for (const n of s.nodes) {
      const sum = n.s + n.e + n.i + n.r + n.vax;
      expect(sum).toBeCloseTo(1.0, 4);
    }
    expect(s.history.length).toBeGreaterThan(15);
  });

  it('triggers healthcare collapse if massive outbreak is left completely unchecked', () => {
    const s = createEpiState('stealth-variant');
    // Accelerate unchecked spread
    s.scenarioId = 'free-epi-lab';
    s.labBetaMult = 1.9;
    let collapsed = false;
    for (let i = 0; i < 1400; i++) {
      const evs = stepEpiState(s, 0.1);
      if (evs.some((e) => e.type === 'collapse')) {
        collapsed = true;
        break;
      }
    }
    expect(collapsed).toBe(true);
    expect(s.status).toBe('collapse');
  });
});
