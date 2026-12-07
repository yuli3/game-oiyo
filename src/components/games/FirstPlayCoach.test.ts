import { describe, expect, it } from "vitest";

import { watchFirstPress } from "./FirstPlayCoach";

function fakeTarget(inside: string[]) {
  return { closest: (selector: string) => (selector.split(",").some((part) => inside.includes(part.trim())) ? {} : null) };
}

const MAIN = fakeTarget(["main"]);

function fire(root: EventTarget, type: string, init: { target?: unknown; pointerId?: number; isPrimary?: boolean; button?: number } = {}) {
  const event = new Event(type);
  Object.defineProperty(event, "target", { value: init.target ?? MAIN });
  Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 });
  Object.defineProperty(event, "isPrimary", { value: init.isPrimary ?? true });
  Object.defineProperty(event, "button", { value: init.button ?? 0 });
  root.dispatchEvent(event);
}

/** A manual clock for the defer hook: `advance(ms)` runs what is due, cancelled runs never run. */
function setup() {
  const root = new EventTarget();
  let now = 0;
  let timers: Array<{ at: number; run: () => void; live: boolean }> = [];
  let shown = 0;
  const stop = watchFirstPress(root, () => { shown += 1; }, (run, ms) => {
    const timer = { at: now + ms, run, live: true };
    timers.push(timer);
    return () => { timer.live = false; };
  });
  const advance = (ms: number) => {
    now += ms;
    const due = timers.filter((timer) => timer.live && timer.at <= now);
    timers = timers.filter((timer) => !due.includes(timer));
    for (const timer of due) { timer.live = false; timer.run(); }
  };
  return { root, stop, advance, shown: () => shown };
}

describe("FirstPlayCoach first press", () => {
  it("shows only after the tap's click has been delivered, not on pointerdown or pointerup", () => {
    const t = setup();
    fire(t.root, "pointerdown");
    t.advance(0);
    fire(t.root, "pointerup");
    t.advance(0);
    expect(t.shown()).toBe(0);
    fire(t.root, "click");
    expect(t.shown()).toBe(0);
    t.advance(0);
    expect(t.shown()).toBe(1);
  });

  it("waits for a late click (a phone's delayed tap) instead of showing at the next tick", () => {
    const t = setup();
    fire(t.root, "pointerdown");
    fire(t.root, "pointerup");
    t.advance(300);
    expect(t.shown()).toBe(0);
    fire(t.root, "click");
    t.advance(0);
    expect(t.shown()).toBe(1);
  });

  it("still shows when a press sends no click at all", () => {
    const t = setup();
    fire(t.root, "pointerdown");
    fire(t.root, "pointerup");
    t.advance(500);
    expect(t.shown()).toBe(1);
  });

  it("does not count a cancelled press such as a scroll, and stays ready for the next one", () => {
    const t = setup();
    fire(t.root, "pointerdown");
    fire(t.root, "pointercancel");
    t.advance(1000);
    expect(t.shown()).toBe(0);
    fire(t.root, "pointerdown");
    fire(t.root, "pointerup");
    fire(t.root, "click");
    t.advance(0);
    expect(t.shown()).toBe(1);
  });

  it("follows only the primary pointer that started the press", () => {
    const t = setup();
    fire(t.root, "pointerdown", { pointerId: 2, isPrimary: false });
    fire(t.root, "pointerdown", { pointerId: 1 });
    fire(t.root, "pointerup", { pointerId: 2 });
    t.advance(1000);
    expect(t.shown()).toBe(0);
    fire(t.root, "pointerup", { pointerId: 1 });
    t.advance(500);
    expect(t.shown()).toBe(1);
  });

  it("ignores presses outside the game area, on the guide, on links, and non-primary buttons", () => {
    const t = setup();
    for (const target of [fakeTarget([]), fakeTarget(["main", "a"]), fakeTarget(["main", "[data-game-guide]"])]) {
      fire(t.root, "pointerdown", { target });
      fire(t.root, "pointerup", { target });
    }
    fire(t.root, "pointerdown", { button: 2 });
    fire(t.root, "pointerup");
    t.advance(1000);
    expect(t.shown()).toBe(0);
  });

  it("fires once and then stops listening", () => {
    const t = setup();
    for (let i = 0; i < 3; i += 1) {
      fire(t.root, "pointerdown");
      fire(t.root, "pointerup");
      fire(t.root, "click");
      t.advance(600);
    }
    expect(t.shown()).toBe(1);
  });

  it("cleanup cancels a press that is waiting for its click", () => {
    const t = setup();
    fire(t.root, "pointerdown");
    fire(t.root, "pointerup");
    t.stop();
    fire(t.root, "click");
    t.advance(1000);
    expect(t.shown()).toBe(0);
  });
});
