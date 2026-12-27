import { describe, expect, it } from 'vitest';
import {
  CHECKPOINT_DATE,
  checkPairDiscrepancy,
  createInitialBorderState,
  generateShift,
  shiftCitationLimit,
  shiftLength,
  stampApplicantDecision,
  type ApplicantCase,
  type DiscrepancyType,
  type InspectFieldId,
} from './border-inspector';

const PAIRS: Record<Exclude<DiscrepancyType, 'none'>, [InspectFieldId, InspectFieldId]> = {
  expired_passport: ['clock_date', 'passport_expiry'],
  expired_permit: ['clock_date', 'permit_expiry'],
  invalid_city: ['rule_cities', 'passport_city'],
  id_mismatch: ['passport_id', 'permit_id'],
  name_mismatch: ['passport_name', 'permit_name'],
  forged_seal: ['rule_seal', 'permit_seal'],
};
const ALL = Object.values(PAIRS);
const faultsOf = (c: ApplicantCase) => ALL.filter(([a, b]) => checkPairDiscrepancy(c, a, b)).length;

describe('border inspector fresh shifts', () => {
  it('every applicant is exactly as faulty as the papers show', () => {
    for (let seed = 1; seed <= 30; seed++) for (const day of [1, 3, 7, 12]) {
      for (const c of generateShift(seed * 7919, day)) {
        if (c.discrepancyType === 'none') {
          expect(c.isValid).toBe(true);
          expect(faultsOf(c)).toBe(0);
        } else {
          expect(c.isValid).toBe(false);
          const [a, b] = PAIRS[c.discrepancyType];
          expect(checkPairDiscrepancy(c, a, b)).toBe(true);
          expect(faultsOf(c)).toBe(1);
        }
      }
    }
  });

  it('later days are longer, stricter and subtler', () => {
    expect(shiftLength(1)).toBe(6);
    expect(shiftLength(20)).toBe(14);
    expect(shiftCitationLimit(1)).toBe(4);
    expect(shiftCitationLimit(6)).toBe(2);
    for (let d = 1; d < 20; d++) {
      expect(shiftLength(d + 1)).toBeGreaterThanOrEqual(shiftLength(d));
      expect(shiftCitationLimit(d + 1)).toBeLessThanOrEqual(shiftCitationLimit(d));
    }
    const gap = (day: number) => {
      const days: number[] = [];
      for (let seed = 1; seed <= 40; seed++) for (const c of generateShift(seed, day)) {
        if (c.discrepancyType === 'expired_passport') days.push((Date.parse(CHECKPOINT_DATE) - Date.parse(c.passportExpiry)) / 86_400_000);
        if (c.discrepancyType === 'expired_permit') days.push((Date.parse(CHECKPOINT_DATE) - Date.parse(c.permitExpiry)) / 86_400_000);
      }
      return days.reduce((a, b) => a + b, 0) / days.length;
    };
    expect(gap(10)).toBeLessThan(gap(1));
  });

  it('each shift is new, and the same seed repeats it', () => {
    expect(generateShift(5, 2)).toEqual(generateShift(5, 2));
    const names = new Set(Array.from({ length: 10 }, (_, i) => generateShift(i + 1, 1).map((c) => c.fullName).join()));
    expect(names.size).toBe(10);
    const s = createInitialBorderState(9, 4);
    expect(s.day).toBe(4);
    expect(s.cases).toHaveLength(shiftLength(4));
    expect(s.maxCitations).toBe(3);
    expect(createInitialBorderState().cases[0].fullName).toBe('Viktor Krazny');
  });

  it('a perfect inspector clears every day', () => {
    for (const day of [1, 5, 12]) {
      let s = createInitialBorderState(123, day);
      while (s.status === 'playing') s = stampApplicantDecision(s, s.cases[s.currentIndex].isValid ? 'approved' : 'denied');
      expect(s.status).toBe('shift_complete');
      expect(s.citations).toBe(0);
    }
  });
});
