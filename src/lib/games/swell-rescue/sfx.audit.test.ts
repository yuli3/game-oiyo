import { describe, expect, it } from 'vitest';
import { auditCues, renderCue, type CueSpec } from '../sfx-audit';
import { createSwellSfx, type SwellSfx } from './sfx';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const storm = { throttle: 1, speed: 0.8, wind: 0.9, sea: 1, rain: 1, wet: 1, tension: 0, far: 0, jet: 0, fire: 0 };
const blaze = { ...storm, throttle: 0.2, speed: 0.1, wind: 0.3, sea: 0.3, rain: 0, jet: 1, fire: 1 };
const CUES: CueSpec<SwellSfx>[] = [
  { name: 'select', maxDuration: 0.15, play: (s) => s.select() },
  { name: 'gate', maxDuration: 1.1, play: (s) => s.gate() },
  { name: 'pickup', maxDuration: 0.9, play: (s) => s.pickup() },
  { name: 'hooked', maxDuration: 0.6, play: (s) => s.hooked() },
  { name: 'snapped', maxDuration: 0.6, play: (s) => s.snapped() },
  { name: 'slam', maxDuration: 0.8, play: (s) => s.slam(1) },
  { name: 'bump', maxDuration: 0.45, play: (s) => s.bump(1) },
  { name: 'home', maxDuration: 1.1, play: (s) => s.home() },
  { name: 'cold', maxDuration: 0.55, play: (s) => s.cold() },
  { name: 'surge', maxDuration: 0.9, play: (s) => s.surge() },
  { name: 'clear', maxDuration: 1.8, play: (s) => s.clear() },
  { name: 'fail', maxDuration: 1.2, play: (s) => s.fail() },
  { name: 'duck', maxDuration: 0.3, play: (s) => s.duck() },
  { name: 'thunder', maxDuration: 2.6, play: (s) => s.thunder() },
  { name: 'whistle', maxDuration: 1, play: (s) => s.whistle(1) },
  { name: 'doused', maxDuration: 1, play: (s) => s.doused() },
  { name: 'relit', maxDuration: 0.6, play: (s) => s.relit() },
  { name: 'fast', maxDuration: 0.6, play: (s) => s.fast() },
  { name: 'closed', maxDuration: 1.1, play: (s) => s.closed() },
  { name: 'torn', maxDuration: 0.6, play: (s) => s.torn() },
  { name: 'short', maxDuration: 0.55, play: (s) => s.short() },
  { name: 'found', maxDuration: 0.55, play: (s) => s.found() },
  { name: 'ambience', maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
  { name: 'storm', maxDuration: 4, render: 3, ambience: true, play: (s) => { s.setAmbience(true); s.setSea(storm); }, then: (s) => s.setAmbience(false), thenRender: 0.8 },
  { name: 'fireside', maxDuration: 4, render: 3, ambience: true, play: (s) => { s.setAmbience(true); s.setSea(blaze); }, then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe('swell rescue sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createSwellSfx(ctor), spec) }));

  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });
  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
  it('a muted boat stays silent, ambience included', () => {
    const report = renderCue((ctor) => createSwellSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.setAmbience(true); s.clear(); } });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
