import { describe, expect, it } from 'vitest';
import { createTileRummySfx, tileRummyMeldPitch, type TileRummySfx } from './tile-rummy-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts) for every Tile Rummy cue.
const CUES: CueSpec<TileRummySfx>[] = [
  { name: 'tap', maxDuration: 0.1, play: (s) => s.play('tap') },
  { name: 'place', maxDuration: 0.15, play: (s) => s.play('place') },
  { name: 'draw', maxDuration: 0.2, play: (s) => s.play('draw') },
  { name: 'meld', maxDuration: 0.8, play: (s) => s.play('meld', 1) },
  { name: 'error', maxDuration: 0.3, play: (s) => s.play('error') },
  { name: 'win', maxDuration: 1.4, play: (s) => s.play('win') },
  { name: 'lose', maxDuration: 1.3, play: (s) => s.play('lose') },
  { name: 'club room', maxDuration: 8, render: 6, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 1 },
];

describe('tile rummy sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createTileRummySfx(ctor), spec) }));

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('the club room clacks at a far table, not only murmurs', () => {
    const room = reports.find((r) => r.spec.name === 'club room')!.report;
    expect(room.duration).toBeGreaterThan(5);
  });

  it('a bigger combo plays a longer, higher meld', () => {
    const one = renderCue((ctor) => createTileRummySfx(ctor), { name: 'm1', maxDuration: 1, play: (s) => s.play('meld', 1) });
    const four = renderCue((ctor) => createTileRummySfx(ctor), { name: 'm4', maxDuration: 1, play: (s) => s.play('meld', 4) });
    expect(four.duration).toBeGreaterThan(one.duration);
    expect(tileRummyMeldPitch(4)).toBeGreaterThan(tileRummyMeldPitch(1));
    expect(tileRummyMeldPitch(99)).toBeCloseTo(587.33 * 4, 1);
  });

  it('is silent and safe without audio support', () => {
    const sfx = createTileRummySfx(() => undefined);
    expect(() => { sfx.play('win'); sfx.setAmbience(true); sfx.setMuted(true); sfx.close(); }).not.toThrow();
  });
});
