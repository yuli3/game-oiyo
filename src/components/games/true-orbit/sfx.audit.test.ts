import { describe, expect, it } from 'vitest';
import { auditCues, renderCue, type CueSpec } from '../../../lib/games/sfx-audit';
import { createOrbitSfx, type OrbitSfx } from './sfx';

// Offline sound audit: the accepted substitute for a person listening on a phone.
const CUES: CueSpec<OrbitSfx>[] = [
  { name: 'tick', maxDuration: 0.1, play: (s) => s.tick() },
  { name: 'select', maxDuration: 0.2, play: (s) => s.select() },
  { name: 'lock', maxDuration: 0.4, play: (s) => s.lock() },
  { name: 'ignite', maxDuration: 1.6, play: (s) => s.ignite(1) },
  { name: 'cut', maxDuration: 0.4, play: (s) => s.cut() },
  { name: 'beep', maxDuration: 0.3, play: (s) => s.beep() },
  { name: 'pass', maxDuration: 1.5, play: (s) => s.pass() },
  { name: 'near', maxDuration: 0.4, play: (s) => s.near() },
  { name: 'contact', maxDuration: 0.8, play: (s) => s.contact() },
  { name: 'crash', maxDuration: 0.9, play: (s) => s.crash() },
  { name: 'clear', maxDuration: 1.9, play: (s) => s.clear() },
  { name: 'miss', maxDuration: 1, play: (s) => s.miss() },
  { name: 'cabin', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('true orbit sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createOrbitSfx(ctor), spec) }));

  it('passes the studio sound bar', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
    expect(auditCues(reports)).toEqual([]);
  });

  it('stays silent when muted, ambience and engine included', () => {
    const report = renderCue((ctor) => createOrbitSfx(ctor), {
      name: 'muted', maxDuration: 1, render: 1,
      play: (s) => { s.setMuted(true); s.setAmbience(true); s.setEngine(1); s.clear(); },
    });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
