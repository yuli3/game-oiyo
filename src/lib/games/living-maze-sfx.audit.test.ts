import { describe, expect, it } from 'vitest';
import { createLivingMazeSfx, type LivingMazeSfx } from './living-maze-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<LivingMazeSfx>[] = [
  { name: 'step', maxDuration: 0.2, play: (s) => s.step() },
  { name: 'observe', maxDuration: 0.7, play: (s) => s.observe() },
  { name: 'offer', maxDuration: 0.6, play: (s) => s.offer() },
  { name: 'open', maxDuration: 0.8, play: (s) => s.open() },
  { name: 'refuse', maxDuration: 0.5, play: (s) => s.refuse() },
  { name: 'hush', maxDuration: 0.8, play: (s) => s.hush() },
  { name: 'shout', maxDuration: 0.8, play: (s) => s.shout() },
  { name: 'moss', maxDuration: 0.4, play: (s) => s.moss() },
  { name: 'deny', maxDuration: 0.2, play: (s) => s.deny() },
  { name: 'unfurl', maxDuration: 0.5, play: (s) => s.unfurl() },
  { name: 'fail', maxDuration: 1.4, play: (s) => s.fail() },
  { name: 'clear', maxDuration: 1.4, play: (s) => s.clear() },
  { name: 'ambience', maxDuration: 4, render: 4, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('living maze sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createLivingMazeSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted board stays silent, ambience included', () => {
    const report = renderCue((ctor) => createLivingMazeSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });

  it('unmuting brings the ambience back when a maze is in play', () => {
    const report = renderCue((ctor) => createLivingMazeSfx(ctor), { name: 'unmuted', maxDuration: 2, render: 2, ambience: true, play: (s) => { s.setMuted(true); s.setAmbience(true); s.setMuted(false); } });
    expect(Number.isFinite(report.peakDb)).toBe(true);
  });
});
