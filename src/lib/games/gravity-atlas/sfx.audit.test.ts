import { describe, expect, it } from 'vitest';
import { auditCues, renderCue, type CueSpec } from '../sfx-audit';
import { createAtlasSfx, type AtlasSfx } from './sfx';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<AtlasSfx>[] = [
  { name: 'tick', maxDuration: 0.1, play: (s) => s.tick() },
  { name: 'select', maxDuration: 0.3, play: (s) => s.select() },
  { name: 'deny', maxDuration: 0.2, play: (s) => s.deny() },
  { name: 'ignite', maxDuration: 1, play: (s) => s.ignite(1) },
  { name: 'objective', maxDuration: 1, play: (s) => s.objective() },
  { name: 'gate', maxDuration: 0.5, play: (s) => s.gate() },
  { name: 'warp', maxDuration: 0.3, play: (s) => s.warp(true) },
  { name: 'slow', maxDuration: 0.5, play: (s) => s.slow() },
  { name: 'crash', maxDuration: 0.6, play: (s) => s.crash() },
  { name: 'lost', maxDuration: 1.2, play: (s) => s.lost() },
  { name: 'clear', maxDuration: 1.9, play: (s) => s.clear() },
  { name: 'spawn', maxDuration: 0.3, play: (s) => s.spawn() },
  { name: 'merge', maxDuration: 1, play: (s) => s.merge() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('gravity atlas sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createAtlasSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted board stays silent, ambience included', () => {
    const report = renderCue((ctor) => createAtlasSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });

  it('unmuting brings the ambience back only if it was wanted', () => {
    const report = renderCue((ctor) => createAtlasSfx(ctor), { name: 'unmute', maxDuration: 2, render: 2, ambience: true, play: (s) => { s.setMuted(true); s.setAmbience(true); s.setMuted(false); } });
    expect(Number.isFinite(report.peakDb)).toBe(true);
  });
});
