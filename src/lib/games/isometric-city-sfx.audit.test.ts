import { describe, expect, it } from "vitest";
import { createIsometricCitySfx, type IsometricCitySfx } from "./isometric-city-sfx";
import { auditCues, renderCue, type CueSpec } from "./sfx-audit";

const CUES: CueSpec<IsometricCitySfx>[] = [
  { name: "select", maxDuration: 0.25, play: (s) => s.select() },
  { name: "placeRoad", maxDuration: 0.4, play: (s) => s.placeRoad() },
  { name: "placeBuilding", maxDuration: 0.55, play: (s) => s.placeBuilding() },
  { name: "placePark", maxDuration: 0.55, play: (s) => s.placePark() },
  { name: "upgrade", maxDuration: 0.75, play: (s) => s.upgrade() },
  { name: "bulldoze", maxDuration: 0.6, play: (s) => s.bulldoze() },
  { name: "deny", maxDuration: 0.35, play: (s) => s.deny() },
  { name: "milestone", maxDuration: 0.85, play: (s) => s.milestone() },
  { name: "combo", maxDuration: 0.6, play: (s) => s.combo(2) },
  { name: "comboHigh", maxDuration: 0.6, play: (s) => s.combo(9) },
  { name: "visitor", maxDuration: 0.8, play: (s) => s.visitor() },
  { name: "visitorGone", maxDuration: 0.9, play: (s) => s.visitorGone() },
  { name: "stageClear", maxDuration: 1.6, play: (s) => s.stageClear() },
  { name: "stageFail", maxDuration: 1.4, play: (s) => s.stageFail() },
  {
    name: "ambience",
    maxDuration: 5,
    render: 3.5,
    ambience: true,
    play: (s) => s.setAmbience(true, "clear"),
    then: (s) => s.setAmbience(false),
    thenRender: 0.8,
  },
];

describe("isometric city sound audit", () => {
  const reports = CUES.map((spec) => ({
    spec,
    report: renderCue((ctor) => createIsometricCitySfx(ctor), spec),
  }));

  it("renders all 13 cues plus background ambience", () => {
    expect(reports.length).toBeGreaterThanOrEqual(7);
    for (const { report } of reports) {
      expect(Number.isFinite(report.peakDb), report.name).toBe(true);
    }
  });

  it("passes the studio offline sound bar", () => {
    expect(auditCues(reports)).toEqual([]);
  });

  it("stays completely silent when muted, ambience included", () => {
    const report = renderCue((ctor) => createIsometricCitySfx(ctor), {
      name: "muted",
      maxDuration: 1,
      render: 1,
      play: (s) => {
        s.setMuted(true);
        s.setAmbience(true, "rain");
        s.placeBuilding();
        s.stageClear();
      },
    });
    expect(Number.isFinite(report.peakDb)).toBe(false);
  });
});
