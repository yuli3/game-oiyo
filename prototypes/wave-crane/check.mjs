import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const ctx = vm.createContext({});
vm.runInContext(
  readFileSync(new URL("./physics.js", import.meta.url), "utf8"),
  ctx,
);
const { step, start } = ctx;
function run(level, x, y) {
  const s = start(level);
  for (let i = 0; i < 1500; i++) step(s, x(i), y(i));
  return s;
}
const zero = () => 0;
assert.equal(run(0, zero, () => 1).phase, "hit");
assert.equal(run(0, zero, () => 0.4).phase, "win");
assert.equal(run(2, zero, () => 0.4).phase, "tilt");
for (const [tick, phase] of [
  [0, "rest"],
  [193, "hit"],
]) {
  const s = Object.assign(start(1), { tick, y: 426, v: 90 });
  step(s, 0, 90 / 134);
  assert.equal(s.phase, phase);
  if (phase === "rest") {
    for (let i = 0; i < 239; i++) step(s, 0, 0);
    assert.equal(s.phase, "rest");
    step(s, 0, 0);
    assert.equal(s.phase, "win");
  }
}
for (let l = 0; l < 3; l++) {
  const play = () =>
    run(
      l,
      (i) => (l === 2 && i < 56 ? -1 : 0),
      (i) => (i < 135 ? 1 : 0.22),
    );
  const s = play();
  assert.deepEqual(s, play());
  console.log(l, s.phase, s.impact, s.angle);
  assert.equal(s.phase, "win");
}
