import { describe, expect, it } from 'vitest';
import { createRumorNetworkSfx, type RumorNetworkSfx } from './rumor-network-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<RumorNetworkSfx>[] = [
  { name: 'send', maxDuration: 0.4, play: (s) => s.send() },
  { name: 'warp', maxDuration: 0.5, play: (s) => s.warp() },
  { name: 'mend', maxDuration: 0.8, play: (s) => s.mend() },
  { name: 'check', maxDuration: 0.4, play: (s) => s.check() },
  { name: 'deny', maxDuration: 0.2, play: (s) => s.deny() },
  { name: 'unfurl', maxDuration: 0.6, play: (s) => s.unfurl() },
  { name: 'fail', maxDuration: 1.6, play: (s) => s.fail() },
  { name: 'clear', maxDuration: 1.8, play: (s) => s.clear() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('rumor network sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createRumorNetworkSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('a muted board stays silent, ambience included', () => {
    const report = renderCue((ctor) => createRumorNetworkSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
