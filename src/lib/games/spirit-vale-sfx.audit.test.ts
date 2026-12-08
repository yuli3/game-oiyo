import { describe, expect, it } from "vitest";
import { createSpiritValeSfx, type SpiritValeSfx } from "./spirit-vale-sfx";
import { auditCues, renderCue, type CueSpec } from "./sfx-audit";

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<SpiritValeSfx>[] = [
  { name: "rustle", maxDuration: 0.4, play: (s) => s.rustle() },
  { name: "encounter", maxDuration: 0.9, play: (s) => s.encounter() },
  { name: "hit", maxDuration: 0.3, play: (s) => s.hit() },
  { name: "superHit", maxDuration: 0.7, play: (s) => s.superHit() },
  { name: "resist", maxDuration: 0.3, play: (s) => s.resist() },
  { name: "miss", maxDuration: 0.4, play: (s) => s.miss() },
  { name: "guard", maxDuration: 0.4, play: (s) => s.guard() },
  { name: "drain", maxDuration: 0.6, play: (s) => s.drain() },
  { name: "throwCharm", maxDuration: 0.5, play: (s) => s.throwCharm() },
  { name: "caught", maxDuration: 2, play: (s) => s.caught() },
  { name: "escape", maxDuration: 0.6, play: (s) => s.escape() },
  { name: "faint", maxDuration: 1.2, play: (s) => s.faint() },
  { name: "win", maxDuration: 1.2, play: (s) => s.win() },
  { name: "levelUp", maxDuration: 1.6, play: (s) => s.levelUp() },
  { name: "ambience", maxDuration: 6, render: 5, ambience: true, play: (s) => s.setAmbience(true), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe("spirit vale sound audit", () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createSpiritValeSfx(ctor), spec) }));

  it("renders every cue", () => {
    for (const { report } of reports) expect(Number.isFinite(report.peakDb), report.name).toBe(true);
  });

  it("passes the studio sound bar", () => {
    if (process.env.SFX_TABLE) {
      for (const { report: r } of reports) {
        console.log(`${r.name}: peak ${r.peakDb.toFixed(1)} / loud ${r.loudnessDb.toFixed(1)} / >200 ${(r.above200 * 100).toFixed(0)}% / centroid ${r.centroidHz.toFixed(0)} / ${r.duration.toFixed(2)}s`);
      }
    }
    expect(auditCues(reports)).toEqual([]);
  });

  it("stays silent while muted, ambience included", () => {
    const report = renderCue((ctor) => createSpiritValeSfx(ctor), {
      name: "muted",
      maxDuration: 2,
      play: (s) => {
        s.setMuted(true);
        s.setAmbience(true);
        s.hit();
        s.caught();
      },
    });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
