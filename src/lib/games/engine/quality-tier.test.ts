import { describe, expect, it } from 'vitest';
import { AdaptiveTierMonitor, QUALITY_PROFILES, resolveQualityTier } from './quality-tier';

describe('OIYO Adaptive Quality Tier', () => {
  it('picks high/medium/low tiers accurately from hardware & mobile hints', () => {
    expect(
      resolveQualityTier('auto', { isMobileCoarse: false, cores: 10, memoryGb: 16, reducedMotion: false, isSoftwareGpu: false }),
    ).toBe('high');
    expect(
      resolveQualityTier('auto', { isMobileCoarse: true, cores: 6, memoryGb: 6, reducedMotion: false, isSoftwareGpu: false }),
    ).toBe('medium');
    expect(
      resolveQualityTier('auto', { isMobileCoarse: false, cores: 8, memoryGb: 8, reducedMotion: false, isSoftwareGpu: true }),
    ).toBe('low');
    expect(
      resolveQualityTier('high', { isMobileCoarse: true, cores: 2, memoryGb: 2, reducedMotion: false, isSoftwareGpu: true }),
    ).toBe('high');
    expect(QUALITY_PROFILES.low.meshSegments).toBeLessThan(QUALITY_PROFILES.high.meshSegments);
  });

  it('steps down under sustained slow frames and recovers under sustained 60fps', () => {
    const mon = new AdaptiveTierMonitor('high');
    let changed = false;
    for (let i = 0; i < 60; i += 1) {
      if (mon.record(0.045, true)) changed = true;
    }
    expect(changed).toBe(true);
    expect(mon.current).toBe('medium');

    let recovered = false;
    for (let i = 0; i < 250; i += 1) {
      if (mon.record(0.015, true)) recovered = true;
    }
    expect(recovered).toBe(true);
    expect(mon.current).toBe('high');
  });
});
