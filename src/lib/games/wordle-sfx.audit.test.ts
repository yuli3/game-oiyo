import { describe, expect, it } from "vitest";
import { auditCues, createOfflineAudio, renderCue, type CueSpec } from "./sfx-audit";
import { createWordleSfx } from "./wordle-sfx";

type Sfx = ReturnType<typeof createWordleSfx>;
const CUES: CueSpec<Sfx>[] = [
  { name: "input", maxDuration: 0.3, play: (s) => s.play("input") },
  { name: "erase", maxDuration: 0.4, play: (s) => s.play("erase") },
  { name: "submit", maxDuration: 0.3, play: (s) => s.play("submit") },
  { name: "invalid", maxDuration: 0.6, play: (s) => s.play("invalid") },
  { name: "win", maxDuration: 3, play: (s) => s.play("win") },
  { name: "lose", maxDuration: 2, play: (s) => s.play("lose") },
];

describe("Wordle event sound audit", () => {
  it("passes the unchanged studio sound thresholds for all six actual events", () => {
    for (const seed of [1, 7, 42]) {
      const reports = CUES.map((spec) => ({ spec, report: renderCue(createWordleSfx, spec, 48000, seed) }));
      expect(auditCues(reports), `noise seed ${seed}`).toEqual([]);
    }
  });

  it("closes scheduled sound tails on mute and reopens only after unmuting and playing", () => {
    const offline = createOfflineAudio();
    const sfx = createWordleSfx(offline.ctor);
    sfx.play("win");
    const first = offline.last();
    sfx.setMuted(true);
    expect(first?.state).toBe("closed");
    sfx.play("input");
    expect(offline.last()).toBe(first);
    sfx.setMuted(false);
    sfx.play("input");
    expect(offline.last()).not.toBe(first);
    sfx.close();
    expect(offline.last()?.state).toBe("closed");
  });

  it("keeps every event silent while muted", () => {
    for (const cue of CUES) {
      const report = renderCue(createWordleSfx, {
        ...cue,
        play(s) { s.setMuted(true); cue.play(s); },
      });
      expect(report.peakDb, cue.name).toBe(-Infinity);
    }
  });
});
