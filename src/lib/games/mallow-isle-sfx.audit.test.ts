import { describe, expect, it } from "vitest";
import { createMallowIsleSfx, type MallowIsleSfx } from "./mallow-isle-sfx";
import { auditCues, renderCue, type CueSpec } from "./sfx-audit";

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<MallowIsleSfx>[] = [
  { name: "tool", maxDuration: 0.2, play: (s) => s.tool() },
  { name: "raise", maxDuration: 0.3, play: (s) => s.raise() },
  { name: "lower", maxDuration: 0.3, play: (s) => s.lower() },
  { name: "place", maxDuration: 0.5, play: (s) => s.place("tree") },
  { name: "erase", maxDuration: 0.4, play: (s) => s.erase() },
  { name: "blocked", maxDuration: 0.4, play: (s) => s.blocked() },
  { name: "goal", maxDuration: 1, play: (s) => s.goal() },
  { name: "allGoals", maxDuration: 2, play: (s) => s.allGoals() },
  { name: "sell", maxDuration: 0.6, play: (s) => s.sell() },
  { name: "grow", maxDuration: 0.4, play: (s) => s.grow() },
  { name: "growDoubled", maxDuration: 1, play: (s) => s.grow(true) },
  { name: "water", maxDuration: 0.8, play: (s) => s.water() },
  { name: "find", maxDuration: 1, play: (s) => s.find() },
  { name: "findNew", maxDuration: 1.4, play: (s) => s.find(true) },
  { name: "light", maxDuration: 2.4, play: (s) => s.light() },
  { name: "sail", maxDuration: 1.2, play: (s) => s.sail() },
  { name: "ambience", maxDuration: 8, render: 8, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe("mallow isle sound audit", () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createMallowIsleSfx(ctor), spec) }));

  it("renders every cue", () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it("passes the studio sound bar", () => {
    if (process.env.SFX_TABLE) console.table(reports.map(({ report: r }) => ({ cue: r.name, peak: r.peakDb.toFixed(1), loud: r.loudnessDb.toFixed(1), above200: (r.above200 * 100).toFixed(0), centroid: r.centroidHz.toFixed(0) })));
    expect(auditCues(reports)).toEqual([]);
  });

  it("mute silences the ambience too", () => {
    const report = renderCue((ctor) => createMallowIsleSfx(ctor), {
      name: "muted-ambience",
      maxDuration: 3,
      ambience: true,
      play: (s) => { s.setMuted(true); s.setAmbience(true); },
    });
    expect(report.peakDb).toBe(-Infinity);
    const stopped = renderCue((ctor) => createMallowIsleSfx(ctor), {
      name: "ambience-then-mute",
      maxDuration: 2,
      render: 2,
      ambience: true,
      play: (s) => s.setAmbience(true),
      then: (s) => s.setMuted(true),
      thenRender: 0.8,
    });
    expect(stopped.duration).toBeLessThan(2.8);
  });
});
