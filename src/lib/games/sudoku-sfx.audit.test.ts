import { describe, expect, it } from 'vitest';
import { createSudokuSfx, type SudokuSfx } from './sudoku-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<SudokuSfx>[] = [
  { name: 'pen', maxDuration: 0.3, play: (s) => s.pen() },
  { name: 'pencil', maxDuration: 0.3, play: (s) => s.pencil() },
  { name: 'erase', maxDuration: 0.4, play: (s) => s.erase() },
  { name: 'wrong', maxDuration: 0.6, play: (s) => s.wrong() },
  { name: 'hint', maxDuration: 0.8, play: (s) => s.hint() },
  { name: 'unit', maxDuration: 1, play: (s) => s.unit(1) },
  { name: 'page', maxDuration: 0.8, play: (s) => s.page() },
  { name: 'undo', maxDuration: 0.5, play: (s) => s.undo() },
  { name: 'fail', maxDuration: 2, play: (s) => s.fail() },
  { name: 'win', maxDuration: 3, play: (s) => s.win() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('sudoku sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createSudokuSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
});
