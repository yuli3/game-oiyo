import { describe, expect, it } from 'vitest';
import { createOrbitGardenerSfx, type OrbitGardenerSfx } from './orbit-gardener-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<OrbitGardenerSfx>[] = [
  { name: 'select', maxDuration: 0.3, play: (s) => s.select() },
  { name: 'plant', maxDuration: 0.3, play: (s) => s.plant() },
  { name: 'prune', maxDuration: 0.2, play: (s) => s.prune() },
  { name: 'deny', maxDuration: 0.2, play: (s) => s.deny() },
  { name: 'launch', maxDuration: 0.7, play: (s) => s.launch() },
  { name: 'pass', maxDuration: 0.5, play: (s) => s.pass() },
  { name: 'clear', maxDuration: 1.8, play: (s) => s.clear() },
  { name: 'collide', maxDuration: 0.5, play: (s) => s.collide() },
  { name: 'wither', maxDuration: 1.1, play: (s) => s.wither() },
  { name: 'scorch', maxDuration: 0.7, play: (s) => s.scorch() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('orbit gardener sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createOrbitGardenerSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted board stays silent, ambience included', () => {
    const report = renderCue((ctor) => createOrbitGardenerSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });

  it('unmuting brings the ambience back only if a garden is turning', () => {
    const report = renderCue((ctor) => createOrbitGardenerSfx(ctor), { name: 'unmute', maxDuration: 2, render: 2, ambience: true, play: (s) => { s.setMuted(true); s.setAmbience(true); s.setMuted(false); } });
    expect(Number.isFinite(report.peakDb)).toBe(true);
  });
});
