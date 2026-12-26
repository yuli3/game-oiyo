import { describe, expect, it } from 'vitest';
import { auditCues, renderCue, type CueSpec } from '../sfx-audit';
import { createDeepSfx, type DeepSfx } from './sfx';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const flying = { thrust: 1, speed: 1, heat: 0, creak: 0, depth: 0.5, silt: 0.3 };
const vent = { thrust: 0.3, speed: 0.2, heat: 1, creak: 0.8, depth: 1, silt: 0 };
const CUES: CueSpec<DeepSfx>[] = [
  { name: 'select', maxDuration: 0.15, play: (s) => s.select() },
  { name: 'ping', maxDuration: 1, play: (s) => s.ping() },
  { name: 'found', maxDuration: 0.95, play: (s) => s.found() },
  { name: 'echo', maxDuration: 0.55, play: (s) => s.echo() },
  { name: 'sample', maxDuration: 0.9, play: (s) => s.sample() },
  { name: 'photo', maxDuration: 0.75, play: (s) => s.photo() },
  { name: 'ring', maxDuration: 0.6, play: (s) => s.ring(3) },
  { name: 'missed', maxDuration: 0.3, play: (s) => s.missed() },
  { name: 'sensor', maxDuration: 0.6, play: (s) => s.sensor() },
  { name: 'hook', maxDuration: 0.6, play: (s) => s.hook() },
  { name: 'drop', maxDuration: 0.6, play: (s) => s.drop() },
  { name: 'deliver', maxDuration: 1, play: (s) => s.deliver() },
  { name: 'caught', maxDuration: 0.75, play: (s) => s.caught() },
  { name: 'knock', maxDuration: 0.3, play: (s) => s.knock() },
  { name: 'cell', maxDuration: 0.25, play: (s) => s.cell(8) },
  { name: 'surveyed', maxDuration: 1.2, play: (s) => s.surveyed() },
  { name: 'bump', maxDuration: 0.6, play: (s) => s.bump(1) },
  { name: 'sting', maxDuration: 0.3, play: (s) => s.sting() },
  { name: 'hot', maxDuration: 0.7, play: (s) => s.hot() },
  { name: 'creak', maxDuration: 0.85, play: (s) => s.creak() },
  { name: 'low', maxDuration: 0.35, play: (s) => s.low() },
  { name: 'scared', maxDuration: 0.6, play: (s) => s.scared() },
  { name: 'allDone', maxDuration: 1.15, play: (s) => s.allDone() },
  { name: 'clear', maxDuration: 1.9, play: (s) => s.clear() },
  { name: 'fail', maxDuration: 1.2, play: (s) => s.fail() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
  { name: 'flying', maxDuration: 4, render: 3, ambience: true, play: (s) => { s.setAmbience(true); s.setDive(flying); }, then: (s) => s.setAmbience(false), thenRender: 0.8 },
  { name: 'vent', maxDuration: 4, render: 3, ambience: true, play: (s) => { s.setAmbience(true); s.setDive(vent); }, then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('deep probe sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createDeepSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });
  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
  it('a muted probe stays silent, ambience included', () => {
    const report = renderCue((ctor) => createDeepSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
