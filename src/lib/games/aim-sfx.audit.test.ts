import { describe, expect, it } from 'vitest';
import { createAimSfx, type AimSfx } from './aim-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<AimSfx>[] = [
  { name: 'hit', maxDuration: 0.5, play: (s) => s.hit(1) },
  { name: 'miss', maxDuration: 0.25, play: (s) => s.miss() },
  { name: 'expire', maxDuration: 0.3, play: (s) => s.expire() },
  { name: 'tick', maxDuration: 0.12, play: (s) => s.tick() },
  { name: 'go', maxDuration: 0.4, play: (s) => s.go() },
  { name: 'flash cue', maxDuration: 0.4, play: (s) => s.cue(660, 0.08) },
  { name: 'result', maxDuration: 1.2, play: (s) => s.result(false) },
  { name: 'result (new best)', maxDuration: 1.4, play: (s) => s.result(true) },
  { name: 'tracking lock', maxDuration: 2, render: 1.5, ambience: true, play: (s) => s.setLock(true), then: (s) => s.setLock(false), thenRender: 0.4 },
  { name: 'range ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('aim trainer sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createAimSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('climbs in pitch through a streak', () => {
    const one = renderCue((ctor) => createAimSfx(ctor), { name: 'hit 1', maxDuration: 0.5, play: (s) => s.hit(1) });
    const five = renderCue((ctor) => createAimSfx(ctor), { name: 'hit 5', maxDuration: 0.5, play: (s) => s.hit(5) });
    expect(five.centroidHz).toBeGreaterThan(one.centroidHz);
  });
});
