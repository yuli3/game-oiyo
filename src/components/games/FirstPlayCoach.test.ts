import { describe, expect, it } from "vitest";

import { watchFirstPress } from "./FirstPlayCoach";

function fakeTarget(inside: string[]) {
  return { closest: (selector: string) => (selector.split(",").some((part) => inside.includes(part.trim())) ? {} : null) };
}

function press(root: EventTarget, type: string, target: unknown) {
  const event = new Event(type);
  Object.defineProperty(event, "target", { value: target });
  root.dispatchEvent(event);
}

function setup() {
  const root = new EventTarget();
  const queued: Array<() => void> = [];
  let shown = 0;
  const stop = watchFirstPress(root, () => { shown += 1; }, (run) => queued.push(run));
  return { root, queued, stop, shown: () => shown, flush: () => queued.splice(0).forEach((run) => run()) };
}

describe("FirstPlayCoach first press", () => {
  it("waits until the press has ended before showing the card, so the tap's click reaches the button under it", () => {
    const t = setup();
    press(t.root, "pointerdown", fakeTarget(["main"]));
    t.flush();
    expect(t.shown()).toBe(0);
    press(t.root, "pointerup", fakeTarget(["main"]));
    expect(t.shown()).toBe(0);
    t.flush();
    expect(t.shown()).toBe(1);
  });

  it("also shows after a cancelled press", () => {
    const t = setup();
    press(t.root, "pointerdown", fakeTarget(["main"]));
    press(t.root, "pointercancel", fakeTarget(["main"]));
    t.flush();
    expect(t.shown()).toBe(1);
  });

  it("ignores presses outside the game area, on the guide or on links", () => {
    const t = setup();
    press(t.root, "pointerdown", fakeTarget([]));
    press(t.root, "pointerdown", fakeTarget(["main", "a"]));
    press(t.root, "pointerdown", fakeTarget(["main", "[data-game-guide]"]));
    press(t.root, "pointerup", fakeTarget(["main"]));
    t.flush();
    expect(t.shown()).toBe(0);
  });

  it("stops listening after cleanup", () => {
    const t = setup();
    t.stop();
    press(t.root, "pointerdown", fakeTarget(["main"]));
    press(t.root, "pointerup", fakeTarget(["main"]));
    t.flush();
    expect(t.shown()).toBe(0);
  });
});
