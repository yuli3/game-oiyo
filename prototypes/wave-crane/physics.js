"use strict";
const DT = 1 / 120;
const LIMIT = 65;
function start(level = 0) {
  return {
    level,
    tick: 0,
    y: 205,
    v: 0,
    tilt: 0,
    omega: 0,
    trim: 0,
    deck: 426,
    speed: 0,
    phase: "play",
    hold: 0,
    impact: 0,
    angle: 0,
  };
}
function step(s, x, y) {
  if (s.phase !== "play" && s.phase !== "rest") return;
  const t = ++s.tick * DT;
  s.deck = 426 + (s.level ? 38 * Math.sin(1.95 * t) : 0);
  s.speed = s.level ? 74.1 * Math.cos(1.95 * t) : 0;
  if (s.phase === "rest") {
    s.y = s.deck;
    s.v = s.speed;
    s.tilt *= 0.94;
    if (++s.hold >= 240) s.phase = "win";
    return;
  }
  s.v += (y * 134 - s.v) * DT * 8;
  s.y += s.v * DT;
  if (s.y < 145) {
    s.y = 145;
    s.v = Math.max(0, s.v);
  }
  s.trim = Math.max(-0.32, Math.min(0.32, s.trim + x * DT * 0.34));
  const target = s.trim + (s.level === 2 ? 0.16 : 0);
  s.omega += ((target - s.tilt) * 46 - s.omega * 9) * DT;
  s.tilt += s.omega * DT;
  // 2026-12-28 G1. The lower corner touches first and rotates into the deck.
  const side = Math.sign(s.tilt);
  if (s.y + 69 * Math.abs(Math.sin(s.tilt)) < s.deck) return;
  s.impact = Math.max(
    0,
    s.v - s.speed + 69 * side * Math.cos(s.tilt) * s.omega,
  );
  s.angle = (Math.abs(s.tilt) * 180) / Math.PI;
  s.y = s.deck - 69 * Math.abs(Math.sin(s.tilt));
  s.phase = s.angle > 5 ? "tilt" : s.impact > LIMIT ? "hit" : "rest";
}
