import { describe, expect, it } from 'vitest';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';
import { SCRAP_KNIGHTS_CUES, createScrapKnightsSfx, type ScrapKnightsCue, type ScrapKnightsSfx } from './scrap-knights-sfx';

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const LEN: Record<ScrapKnightsCue, number> = { tap: 0.15, move: 0.3, rivet: 0.3, scatter: 0.3, clank: 0.4, mortar: 0.6, hit: 0.2, break: 0.4, boom: 0.7, alarm: 0.4, start: 0.7, win: 1.2, lose: 1.3 };
const CUES: CueSpec<ScrapKnightsSfx>[] = SCRAP_KNIGHTS_CUES.map((name) => ({ name, maxDuration: LEN[name], play: (s) => s.play(name) }));

describe('scrap knights sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createScrapKnightsSfx(ctor), spec) }));
  it('renders every cue', () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });
  it('passes the studio sound bar', () => {
    expect(auditCues(reports)).toEqual([]);
  });
  it('a muted game stays silent', () => {
    const r = renderCue((ctor) => createScrapKnightsSfx(ctor), { name: 'muted', maxDuration: 1, play: (s) => { s.setMuted(true); s.play('boom'); s.play('win'); } });
    expect(Number.isFinite(r.peakDb)).toBe(false);
  });
});
