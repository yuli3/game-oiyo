import { describe, expect, it } from 'vitest';
import { createChessSfx, type ChessSfx } from './chess-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<ChessSfx>[] = [
  { name: 'pick', maxDuration: 0.3, play: (s) => s.pick() },
  { name: 'move', maxDuration: 0.5, play: (s) => s.play('move') },
  { name: 'capture', maxDuration: 0.6, play: (s) => s.play('capture') },
  { name: 'castle', maxDuration: 0.8, play: (s) => s.play('castle') },
  { name: 'check', maxDuration: 0.8, play: (s) => s.play('check') },
  { name: 'promote', maxDuration: 1, play: (s) => s.play('promote') },
  { name: 'mate', maxDuration: 2, play: (s) => s.play('mate') },
  { name: 'tick', maxDuration: 0.2, play: (s) => s.tick(false) },
  { name: 'tick (urgent)', maxDuration: 0.2, play: (s) => s.tick(true) },
  { name: 'win', maxDuration: 2.5, play: (s) => s.win() },
  { name: 'lose', maxDuration: 2.5, play: (s) => s.lose() },
  { name: 'draw', maxDuration: 2.5, play: (s) => s.draw() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('chess sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createChessSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
});
