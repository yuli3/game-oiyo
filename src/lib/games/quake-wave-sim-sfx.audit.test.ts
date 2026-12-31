import { describe, expect, it } from "vitest";
import { createQuakeCatchSfx, type QuakeCatchSfx } from "./quake-wave-sim-sfx";
import { auditCues, renderCue, type CueSpec } from "./sfx-audit";

// Offline sound audit (sfx-audit.ts): the accepted substitute for a person listening on a phone.
const CUES: CueSpec<QuakeCatchSfx>[] = [
  { name: "pick", maxDuration: 0.2, play: (s) => s.pick() },
  { name: "rupture", maxDuration: 0.8, play: (s) => s.rupture() },
  { name: "p arrives", maxDuration: 0.4, play: (s) => s.pArrive() },
  { name: "lid, just in time", maxDuration: 0.8, play: (s) => s.lid(1, 2) },
  { name: "lid, safe", maxDuration: 0.2, play: (s) => s.lid(0.2, 0) },
  { name: "soggy", maxDuration: 0.6, play: (s) => s.soggy() },
  { name: "s passes a lid", maxDuration: 0.8, play: (s) => s.sSafe(0.7) },
  { name: "spill", maxDuration: 0.8, play: (s) => s.spill() },
  { name: "stage clear", maxDuration: 0.8, play: (s) => s.clear() },
  { name: "win", maxDuration: 1.4, play: (s) => s.finish(true) },
  { name: "lose", maxDuration: 1.2, play: (s) => s.finish(false) },
  { name: "kitchen", maxDuration: 4, render: 3, ambience: true, play: (s) => s.setAmbience(true, 1), then: (s) => s.setAmbience(false), thenRender: 0.8 },
];

describe("quake-wave-sim sound audit", () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createQuakeCatchSfx(ctor), spec) }));

  it("passes the studio sound bar", () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it("rings higher as the streak grows", () => {
    const at = (n: number) => renderCue((ctor) => createQuakeCatchSfx(ctor), { name: `lid ${n}`, maxDuration: 0.8, play: (s) => s.lid(1, n) }).centroidHz;
    expect(at(5)).toBeGreaterThan(at(0));
  });
});
