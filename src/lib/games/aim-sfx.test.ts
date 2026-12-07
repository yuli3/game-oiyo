import { describe, expect, it } from 'vitest';
import { aimPlatePitch, createAimSfx } from './aim-sfx';

describe('aimPlatePitch', () => {
  it('climbs with the streak and never falls back inside a run', () => {
    const pitches = Array.from({ length: 11 }, (_, i) => aimPlatePitch(i + 1));
    for (let i = 1; i < pitches.length; i += 1) expect(pitches[i]).toBeGreaterThan(pitches[i - 1]);
  });

  it('starts at the base plate and caps two octaves up', () => {
    expect(aimPlatePitch(0)).toBeCloseTo(740, 5);
    expect(aimPlatePitch(1)).toBeCloseTo(740, 5);
    expect(aimPlatePitch(50)).toBeCloseTo(aimPlatePitch(11), 5);
    expect(aimPlatePitch(50)).toBeCloseTo(740 * 4, 5);
  });
});

describe('createAimSfx', () => {
  it('is silent and safe when there is no audio support', () => {
    const sfx = createAimSfx(() => undefined);
    expect(() => {
      sfx.hit(3);
      sfx.miss();
      sfx.expire();
      sfx.tick();
      sfx.go();
      sfx.setLock(true);
      sfx.setAmbience(true);
      sfx.cue(880, 0.2);
      sfx.setAmbience(false);
      sfx.setMuted(true);
      sfx.setLock(false);
      sfx.result(true);
      sfx.close();
    }).not.toThrow();
  });

  it('swallows an AudioContext that throws on construction', () => {
    const Broken = class {
      constructor() {
        throw new Error('no audio');
      }
    } as unknown as new () => AudioContext;
    const sfx = createAimSfx(() => Broken);
    expect(() => sfx.hit(1)).not.toThrow();
  });
});
