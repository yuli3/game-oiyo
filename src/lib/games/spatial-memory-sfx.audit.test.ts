import { describe, expect, it } from 'vitest';
import { createSpatialMemorySfx, spatialBeaconPitch, type SpatialMemorySfx } from './spatial-memory-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<SpatialMemorySfx>[] = [
  { name: 'show', maxDuration: 0.6, play: (s) => s.show(0) },
  { name: 'rotate', maxDuration: 0.4, play: (s) => s.rotate() },
  { name: 'correct', maxDuration: 0.3, play: (s) => s.correct(0) },
  { name: 'wrong', maxDuration: 0.6, play: (s) => s.wrong() },
  { name: 'clear', maxDuration: 1, play: (s) => s.clear() },
  { name: 'streak', maxDuration: 0.8, play: (s) => s.streak() },
  { name: 'over', maxDuration: 1.4, play: (s) => s.over() },
  { name: 'best', maxDuration: 1.8, play: (s) => s.best() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('spatial memory sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createSpatialMemorySfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it('prints the sound table', () => {
    const rows = reports.map(({ report: r }) => `${r.name}: peak ${r.peakDb.toFixed(1)} / loud ${r.loudnessDb.toFixed(1)} / >200 ${(r.above200 * 100).toFixed(0)}% / centroid ${r.centroidHz.toFixed(0)}`);
    if (process.env.SFX_TABLE) console.log(rows.join('\n'));
    expect(rows).toHaveLength(CUES.length);
  });

  it('every beacon rings at its own pitch within a two-octave ladder', () => {
    const pitches = Array.from({ length: 10 }, (_, i) => spatialBeaconPitch(i));
    expect(new Set(pitches).size).toBe(10);
    expect(Math.max(...pitches) / Math.min(...pitches)).toBeLessThan(4);
  });

  it('muting silences the ambience and keeps it off until unmuted', () => {
    const muted = renderCue((ctor) => createSpatialMemorySfx(ctor), {
      name: 'muted-ambience', maxDuration: 2, render: 2, ambience: true,
      play: (s) => { s.show(1); s.setMuted(true); s.setAmbience(true); },
    });
    // The bell before the mute plays; after the mute nothing new starts, so the tail is silent.
    expect(muted.duration).toBeLessThan(1);
  });
});
