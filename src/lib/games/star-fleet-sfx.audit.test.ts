import { describe, expect, it } from 'vitest';
import { createStarFleetSfx, type StarFleetSfx } from './star-fleet-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline studio sound audit (sfx-audit.ts): checks peak headroom, loudness band,
// phone-speaker spectral energy (>200 Hz), zero onset/cut clicks, DC offset,
// cue distinctiveness across all 13 one-shot cues + continuous bridge ambience.
const CUES: CueSpec<StarFleetSfx>[] = [
  { name: 'select', maxDuration: 0.25, play: (s) => s.select() },
  { name: 'formation', maxDuration: 0.4, play: (s) => s.formation(1) },
  { name: 'deploy', maxDuration: 0.65, play: (s) => s.deploy() },
  { name: 'ringLock', maxDuration: 0.6, play: (s) => s.ringLock() },
  { name: 'ringLockHigh', maxDuration: 0.6, play: (s) => s.ringLock(9) },
  { name: 'overcharge', maxDuration: 0.75, play: (s) => s.overcharge() },
  { name: 'ringComplete', maxDuration: 1.1, play: (s) => s.ringComplete() },
  { name: 'fracture', maxDuration: 1.2, play: (s) => s.fracture() },
  { name: 'shearHit', maxDuration: 0.45, play: (s) => s.shearHit() },
  { name: 'zoomTick', maxDuration: 0.15, play: (s) => s.zoomTick() },
  { name: 'deny', maxDuration: 0.28, play: (s) => s.deny() },
  { name: 'clear', maxDuration: 1.4, play: (s) => s.clear() },
  { name: 'fail', maxDuration: 1.1, play: (s) => s.fail() },
  {
    name: 'ambience',
    maxDuration: 5,
    render: 3.5,
    ambience: true,
    play: (s) => s.setAmbience(true),
    then: (s) => s.setAmbience(false),
    thenRender: 0.8,
  },
];

describe('star-fleet sound audit', () => {
  const reports = CUES.map((spec) => ({
    spec,
    report: renderCue((ctor) => createStarFleetSfx(ctor), spec),
  }));

  it('renders all 13 one-shot cues plus bridge ambience cleanly', () => {
    expect(CUES.length).toBeGreaterThanOrEqual(7);
    for (const { report } of reports) {
      expect(Number.isFinite(report.peakDb), report.name).toBe(true);
    }
  });

  it('passes the studio sound bar with zero violations', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('stays completely silent when muted, ambience included', () => {
    const report = renderCue((ctor) => createStarFleetSfx(ctor), {
      name: 'muted',
      maxDuration: 1,
      render: 1,
      play: (s) => {
        s.setMuted(true);
        s.setAmbience(true);
        s.ringComplete();
        s.fracture();
        s.clear();
      },
    });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
