import { describe, expect, it } from 'vitest';
import { auditCues, renderCue, type CueSpec } from '../sfx-audit';
import { createSuitSfx, type SuitSfx } from './sfx';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<SuitSfx>[] = [
  { name: 'select', maxDuration: 0.15, play: (s) => s.select() },
  { name: 'ring', maxDuration: 0.6, play: (s) => s.ring() },
  { name: 'pickup', maxDuration: 0.7, play: (s) => s.pickup() },
  { name: 'drop', maxDuration: 0.7, play: (s) => s.drop() },
  { name: 'tag', maxDuration: 0.3, play: (s) => s.tag() },
  { name: 'boost', maxDuration: 0.7, play: (s) => s.boost() },
  { name: 'dry', maxDuration: 0.45, play: (s) => s.dry() },
  { name: 'bump', maxDuration: 0.25, play: (s) => s.bump(1) },
  { name: 'crash', maxDuration: 0.7, play: (s) => s.crash() },
  { name: 'clear', maxDuration: 1.5, play: (s) => s.clear() },
  { name: 'timeout', maxDuration: 1.1, play: (s) => s.timeout() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
  { name: 'flight', maxDuration: 4, render: 3, ambience: true, play: (s) => { s.setAmbience(true); s.setFlight(1, 0.8, true); }, then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('dusk suit sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createSuitSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted suit stays silent, ambience included', () => {
    const report = renderCue((ctor) => createSuitSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
