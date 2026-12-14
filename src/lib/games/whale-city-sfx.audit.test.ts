import { describe, expect, it } from 'vitest';
import { createWhaleCitySfx, type WhaleCitySfx } from './whale-city-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<WhaleCitySfx>[] = [
  { name: 'select', maxDuration: 0.2, play: (s) => s.select() },
  { name: 'move', maxDuration: 0.4, play: (s) => s.move() },
  { name: 'brace', maxDuration: 0.4, play: (s) => s.brace() },
  { name: 'soothe', maxDuration: 0.8, play: (s) => s.soothe() },
  { name: 'undo', maxDuration: 0.3, play: (s) => s.undo() },
  { name: 'deny', maxDuration: 0.2, play: (s) => s.deny() },
  { name: 'wave', maxDuration: 0.9, play: (s) => s.wave() },
  { name: 'crash', maxDuration: 0.5, play: (s) => s.crash() },
  { name: 'breath', maxDuration: 0.8, play: (s) => s.breath() },
  { name: 'start', maxDuration: 0.7, play: (s) => s.start() },
  { name: 'fail', maxDuration: 1.4, play: (s) => s.fail() },
  { name: 'clear', maxDuration: 1.8, play: (s) => s.clear() },
  { name: 'ambience', maxDuration: 5, render: 4, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('city on a whale sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createWhaleCitySfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted board stays silent, ambience included', () => {
    const report = renderCue((ctor) => createWhaleCitySfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });

});
