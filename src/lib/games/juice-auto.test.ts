import { describe, expect, it } from 'vitest';
import { CUE_JUICE, JUICE_EVENTS, shakeKeyframes } from './juice-auto';

describe('juice defaults', () => {
  it('keeps hit-stop inside the 60-90 ms the studio standard asks for', () => {
    for (const e of Object.values(JUICE_EVENTS)) {
      expect(e.hitstopMs).toBeGreaterThanOrEqual(60);
      expect(e.hitstopMs).toBeLessThanOrEqual(90);
    }
    expect(JUICE_EVENTS.clear.shakePx).toBeGreaterThan(JUICE_EVENTS.hit.shakePx);
  });
  it('maps the shared cues to events', () => {
    expect(CUE_JUICE.win).toBe('clear');
    expect(CUE_JUICE.lose).toBe('fail');
    expect(CUE_JUICE.tap).toBeUndefined();
  });
  it('ends a shake at rest and decays', () => {
    const k = shakeKeyframes(6);
    expect(k[k.length - 1].transform).toBe('translate(0px, 0px)');
    expect(Math.abs(parseFloat(k[0].transform.slice(10)))).toBeGreaterThan(Math.abs(parseFloat(k[4].transform.slice(10))));
  });
});
