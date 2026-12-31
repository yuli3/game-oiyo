import { describe, expect, it } from "vitest";
import { createUrbanStrikeSfx, type UrbanStrikeSfx } from "./urban-strike-sfx";
import { auditCues, renderCue, type CueSpec } from "./sfx-audit";

const cues: CueSpec<UrbanStrikeSfx>[] = [
  { name: "shot", maxDuration: .5, play: (s) => s.shot() },
  { name: "hit", maxDuration: .5, play: (s) => s.hit() },
  { name: "kill", maxDuration: .4, play: (s) => s.kill() },
  { name: "hurt", maxDuration: .7, play: (s) => s.hurt() },
  { name: "reload", maxDuration: .12, play: (s) => s.reload() },
  { name: "capture", maxDuration: .5, play: (s) => s.capture() },
  { name: "victory", maxDuration: 1.4, play: (s) => s.finish(true) },
];
describe("Urban Strike sound audit", () => {
  it("passes the studio sound bar for every combat cue", () => {
    const reports = cues.map((spec) => ({ spec, report: renderCue((ctor) => createUrbanStrikeSfx(ctor), spec) }));
    expect(auditCues(reports)).toEqual([]);
  });
  it("mute silences every combat cue", () => {
    for (const spec of cues) {
      const report = renderCue((ctor) => createUrbanStrikeSfx(ctor), { ...spec, play: (s) => { s.setMuted(true); spec.play(s); } });
      expect(report.peakDb).toBe(-Infinity);
    }
  });
});
