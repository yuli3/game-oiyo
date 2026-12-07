import { describe, expect, it } from 'vitest';
import { createMinesweeperSfx, type MinesweeperSfx } from './minesweeper-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<MinesweeperSfx>[] = [
  { name: 'dig', maxDuration: 0.4, play: (s) => s.dig() },
  { name: 'cascade', maxDuration: 1.5, play: (s) => s.cascade(4) },
  { name: 'flag', maxDuration: 0.4, play: (s) => s.flag() },
  { name: 'unflag', maxDuration: 0.4, play: (s) => s.unflag() },
  { name: 'chord', maxDuration: 0.5, play: (s) => s.chord() },
  { name: 'hint', maxDuration: 0.8, play: (s) => s.hint() },
  { name: 'boom', maxDuration: 2, play: (s) => s.boom() },
  { name: 'chain', maxDuration: 0.6, play: (s) => s.chain(2) },
  { name: 'clear', maxDuration: 2.5, play: (s) => s.clear() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('minesweeper sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createMinesweeperSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
});
