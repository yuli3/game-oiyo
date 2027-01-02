import { describe, expect, it } from 'vitest';
import { createShipSfx, type ShipSfx } from './one-room-spaceship-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<ShipSfx>[] = [
  { name: 'station', maxDuration: 0.2, play: (s) => s.station() },
  { name: 'launch', maxDuration: 0.8, play: (s) => s.launch() },
  { name: 'alarm', maxDuration: 0.7, play: (s) => s.alarm() },
  { name: 'tick', maxDuration: 0.1, play: (s) => s.tick() },
  { name: 'fix', maxDuration: 0.8, play: (s) => s.fix() },
  { name: 'miss', maxDuration: 0.6, play: (s) => s.miss() },
  { name: 'deny', maxDuration: 0.2, play: (s) => s.deny() },
  { name: 'fail', maxDuration: 1.4, play: (s) => s.fail() },
  { name: 'clear', maxDuration: 1.4, play: (s) => s.clear() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('one-room spaceship sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createShipSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted cabin stays silent, ambience included', () => {
    const report = renderCue((ctor) => createShipSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
