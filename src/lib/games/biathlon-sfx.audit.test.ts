import { describe, expect, it } from "vitest";
import { createBiathlonSfx, type BiathlonSfx } from "./biathlon-sfx";
import { auditCues, renderCue, type CueSpec } from "./sfx-audit";

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<BiathlonSfx>[] = [
  { name: "stroke", maxDuration: 0.4, play: (s) => s.stroke(1) },
  { name: "heart, calm", maxDuration: 0.4, play: (s) => s.heart(0) },
  { name: "heart, racing", maxDuration: 0.4, play: (s) => s.heart(1) },
  { name: "hit", maxDuration: 0.7, play: (s) => s.hit(0) },
  { name: "miss", maxDuration: 0.5, play: (s) => s.miss() },
  { name: "arrive", maxDuration: 0.4, play: (s) => s.arrive() },
  { name: "leave", maxDuration: 0.9, play: (s) => s.leave() },
  { name: "win", maxDuration: 1.5, play: (s) => s.finish(true) },
  { name: "lose", maxDuration: 1, play: (s) => s.finish(false) },
  { name: "select", maxDuration: 0.2, play: (s) => s.select() },
  { name: "wind", maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true, 1), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe("biathlon sound audit", () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createBiathlonSfx(ctor), spec) }));

  it("passes the studio sound bar", () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it("rings higher with every plate in a row", () => {
    const at = (n: number) => renderCue((ctor) => createBiathlonSfx(ctor), { name: `hit ${n}`, maxDuration: 0.7, play: (s) => s.hit(n) }).centroidHz;
    expect(at(4)).toBeGreaterThan(at(0));
  });
});
