import { describe, expect, it } from 'vitest';
import {
  admitFromQueue,
  applyIntervention,
  computeHospitalIndex,
  computeTriageAccuracy,
  createErState,
  formatErClock,
  stepErState,
  triageQueuePatient,
} from './er-triage';

describe('er-triage physiology & KTAS engine', () => {
  it('initializes 3 active trauma bays and 2 queued patients with opening grace', () => {
    const s = createErState('highway-pileup');
    expect(s.bays.filter(Boolean).length).toBe(3);
    expect(s.bays[3]).toBeNull();
    expect(s.queue.length).toBe(2);
    expect(s.graceTimer).toBeGreaterThan(2.0);
    expect(formatErClock(s)).toBe('22:00');
  });

  it('reveals hidden Silent Killer aortic dissection on triage check or admission', () => {
    const s = createErState('highway-pileup');
    const hidden = s.queue.find((p) => p.condition === 'silent-aorta');
    expect(hidden).toBeDefined();
    expect(hidden!.ktas).toBe(3);
    expect(hidden!.trueKtas).toBe(1);
    expect(hidden!.revealed).toBe(false);

    const ev = triageQueuePatient(s, hidden!.id);
    expect(ev?.type).toBe('silent-reveal');
    expect(hidden!.revealed).toBe(true);
    expect(hidden!.ktas).toBe(1);
  });

  it('Defib 200J converts V-Fib cardiac arrest back to sinus rhythm (ROSC) with cooldown', () => {
    const s = createErState('highway-pileup');
    const vfibBay = s.bays.findIndex((b) => b?.rhythm === 'vfib');
    expect(vfibBay).toBeGreaterThanOrEqual(0);
    const beforeStab = s.bays[vfibBay]!.stability;

    const ev = applyIntervention(s, 'defib', vfibBay);
    expect(ev?.type).toBe('defib');
    expect(ev?.detail).toBe('ROSC');
    expect(s.bays[vfibBay]!.rhythm).toBe('sinus');
    expect(s.bays[vfibBay]!.stability).toBeGreaterThan(beforeStab);
    expect(s.defibCooldown).toBeGreaterThan(0);

    // Cooldown prevents immediate double shock
    expect(applyIntervention(s, 'defib', vfibBay)).toBeNull();
  });

  it('O2 intubation and O-Neg blood restore hypoxia & hemorrhagic shock toward stabilization', () => {
    const s = createErState('highway-pileup');
    const bleedBay = s.bays.findIndex((b) => b?.condition === 'hemorrhage');
    const p = s.bays[bleedBay]!;
    const beforeSbp = p.sbp;

    applyIntervention(s, 'blood', bleedBay);
    expect(p.sbp).toBeGreaterThan(beforeSbp + 15);
    expect(p.bloodBoostTimer).toBeGreaterThan(8);

    // Run 18s of active care -> patient stabilizes and transfers out!
    const allEvents = [];
    for (let i = 0; i < 360; i++) {
      allEvents.push(...stepErState(s, 0.05));
      if (!s.bays[bleedBay]) break;
      if (p.bloodBoostTimer <= 1) applyIntervention(s, 'blood', bleedBay);
      if (p.spo2 < 92) applyIntervention(s, 'oxygen', bleedBay);
    }
    expect(s.savedCount).toBeGreaterThanOrEqual(1);
    expect(allEvents.some((e) => e.type === 'stabilized')).toBe(true);
  });

  it('admits queued patient into empty Bay 4 and tracks triage accuracy', () => {
    const s = createErState('highway-pileup');
    const silent = s.queue.find((p) => p.condition === 'silent-aorta')!;
    triageQueuePatient(s, silent.id);
    const ev = admitFromQueue(s, silent.id);
    expect(ev?.type).toBe('admit');
    expect(s.bays[3]?.id).toBe(silent.id);
    expect(computeTriageAccuracy(s)).toBe(100);
  });

  it('triggers Code Blue overload when unaddressed V-Fib and critical bays collapse', () => {
    const s = createErState('winter-black-ice');
    let overloaded = false;
    for (let i = 0; i < 1200; i++) {
      const evs = stepErState(s, 0.08);
      if (evs.some((e) => e.type === 'overload')) {
        overloaded = true;
        break;
      }
    }
    expect(overloaded).toBe(true);
    expect(s.status).toBe('overload');
    expect(s.lostCount).toBeGreaterThanOrEqual(s.maxLosses);
  });

  it('computes bounded hospital survival index between 0 and 100', () => {
    const s = createErState('concert-crowd');
    const idx = computeHospitalIndex(s);
    expect(idx).toBeGreaterThan(20);
    expect(idx).toBeLessThanOrEqual(100);
  });
});
