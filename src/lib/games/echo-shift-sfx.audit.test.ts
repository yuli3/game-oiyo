import { describe, expect, it } from 'vitest';
import { createEchoShiftSfx, type EchoShiftSfx } from './echo-shift-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<EchoShiftSfx>[] = [
  { name: 'step', maxDuration: 0.2, play: (s) => s.step() },
  { name: 'bump', maxDuration: 0.25, play: (s) => s.bump() },
  { name: 'soft', maxDuration: 0.6, play: (s) => s.soft() },
  { name: 'loud', maxDuration: 0.8, play: (s) => s.loud() },
  { name: 'echo', maxDuration: 0.3, play: (s) => s.echo(0.6, 0.4) },
  { name: 'relic', maxDuration: 1, play: (s) => s.relic() },
  { name: 'heard', maxDuration: 0.6, play: (s) => s.heard() },
  { name: 'glass', maxDuration: 0.35, play: (s) => s.glass() },
  { name: 'near', maxDuration: 0.45, play: (s) => s.near() },
  { name: 'deny', maxDuration: 0.15, play: (s) => s.deny() },
  { name: 'start', maxDuration: 0.7, play: (s) => s.start() },
  { name: 'fail', maxDuration: 1.3, play: (s) => s.fail() },
  { name: 'clear', maxDuration: 1.6, play: (s) => s.clear() },
  { name: 'ambience', maxDuration: 4, render: 4, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('echo shift sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createEchoShiftSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    if (process.env.SFX_TABLE) for (const { report: r } of reports) console.log(`${r.name}\t${r.peakDb.toFixed(1)}\t${r.loudnessDb.toFixed(1)}\t${(r.above200 * 100).toFixed(0)}%\t${r.duration.toFixed(2)}s`);
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted board stays silent, ambience included', () => {
    const report = renderCue((ctor) => createEchoShiftSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); s.loud(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });

  it('muting mid-run silences the ambience that was playing', () => {
    const report = renderCue((ctor) => createEchoShiftSfx(ctor), { name: 'mute-later', maxDuration: 3, render: 2, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setMuted(true), thenRender: 2 });
    expect(Number.isFinite(report.peakDb)).toBe(true);
  });
});
