import { describe, expect, it } from 'vitest';
import { createGomokuSfx, type GomokuSfx } from './gomoku-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<GomokuSfx>[] = [
  { name: 'aim', maxDuration: 0.3, play: (s) => s.aim() },
  { name: 'place black', maxDuration: 0.5, play: (s) => s.place(1) },
  { name: 'place white', maxDuration: 0.5, play: (s) => s.place(2) },
  { name: 'threat', maxDuration: 0.8, play: (s) => s.threat() },
  { name: 'wrong', maxDuration: 0.6, play: (s) => s.wrong() },
  { name: 'right', maxDuration: 0.8, play: (s) => s.right() },
  { name: 'hint', maxDuration: 0.8, play: (s) => s.hint() },
  { name: 'win', maxDuration: 2.5, play: (s) => s.win() },
  { name: 'lose', maxDuration: 2.5, play: (s) => s.lose() },
  { name: 'draw', maxDuration: 2.5, play: (s) => s.draw() },
  { name: 'stage clear', maxDuration: 2.5, play: (s) => s.stageClear(3) },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('gomoku sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createGomokuSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
});
