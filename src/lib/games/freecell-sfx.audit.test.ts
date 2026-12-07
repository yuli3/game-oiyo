import { describe, expect, it } from 'vitest';
import { createFreeCellSfx, type FreeCellSfx } from './freecell-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<FreeCellSfx>[] = [
  { name: 'deal', maxDuration: 2, play: (s) => s.deal() },
  { name: 'pick', maxDuration: 0.3, play: (s) => s.pick() },
  { name: 'place', maxDuration: 0.4, play: (s) => s.place() },
  { name: 'home', maxDuration: 0.8, play: (s) => s.home(1) },
  { name: 'invalid', maxDuration: 0.5, play: (s) => s.invalid() },
  { name: 'undo', maxDuration: 0.5, play: (s) => s.undo() },
  { name: 'hint', maxDuration: 0.8, play: (s) => s.hint() },
  { name: 'dead end', maxDuration: 1.5, play: (s) => s.deadEnd() },
  { name: 'win', maxDuration: 3, play: (s) => s.win() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('freecell sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createFreeCellSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
});
