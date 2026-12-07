import { describe, expect, it } from 'vitest';
import { createSnakeSfx, snakeEatPitch, snakeStreakPitch, type SnakeSfx } from './snake-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<SnakeSfx>[] = [
  { name: 'turn', maxDuration: 0.15, play: (s) => s.turn() },
  { name: 'eat', maxDuration: 0.3, play: (s) => s.eat(1) },
  { name: 'streak', maxDuration: 0.5, play: (s) => s.streak(3) },
  { name: 'offer', maxDuration: 1, play: (s) => s.offer() },
  { name: 'pick', maxDuration: 0.5, play: (s) => s.pick() },
  { name: 'warn', maxDuration: 0.25, play: (s) => s.warn() },
  { name: 'death', maxDuration: 0.7, play: (s) => s.death() },
  { name: 'best', maxDuration: 0.6, play: (s) => s.best() },
  { name: 'clear', maxDuration: 1.8, play: (s) => s.clear() },
  { name: 'garden ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('snake sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createSnakeSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('prints the sound table', () => {
    const rows = reports.map(({ report: r }) => `${r.name}: peak ${r.peakDb.toFixed(1)} / loud ${r.loudnessDb.toFixed(1)} / >200Hz ${(r.above200 * 100).toFixed(0)}% / centroid ${r.centroidHz.toFixed(0)} Hz`);
    if (process.env.SFX_TABLE) console.log(rows.join('\n'));
    expect(rows).toHaveLength(CUES.length);
  });

  it('climbs in pitch with apples and combos', () => {
    expect(snakeEatPitch(2)).toBeGreaterThan(snakeEatPitch(1));
    expect(snakeEatPitch(6)).toBeGreaterThan(snakeEatPitch(5));
    expect(snakeStreakPitch(4)).toBeGreaterThan(snakeStreakPitch(3));
    expect(snakeEatPitch(99)).toBe(snakeEatPitch(10));
  });

  it('a muted board makes no sound, ambience included', () => {
    const report = renderCue((ctor) => {
      const s = createSnakeSfx(ctor);
      s.setMuted(true);
      return s;
    }, { name: 'muted', maxDuration: 1, render: 1.5, ambience: true, play: (s) => { s.setAmbience(true); s.eat(1); s.death(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
