// Default game feel for every React game (2026-12-02, critique fix 3): a short hit-stop and a screen shake on the
// three events every game has. It hooks the two shared paths almost every game already uses, so no game needs new
// code:
//   - game-audio cues: "success"/"combo" → hit, "fail"/"lose" → fail, "win" → clear
//   - celebrate(target) → clear
// The shake moves the game's own island (the <astro-island> around the last thing the player touched, or the
// celebrate target), so the page around it stays still. The hit-stop pauses that island's CSS and Web Animations
// for a beat; canvas loops can read juiceFrozen() to skip their own update for the same beat.
//
// Opt out per game: put data-juice="off" on the game's root (a game with its own shake, like Tents & Trees' Pixi
// board), or call setJuiceAuto(false). Reduced motion turns both off. Numbers: studio 01 F1-F3 and JUICE in juice.ts.

export type JuiceEvent = "hit" | "clear" | "fail";

export const JUICE_EVENTS: Record<JuiceEvent, { hitstopMs: number; shakePx: number; shakeMs: number }> = {
  hit: { hitstopMs: 60, shakePx: 3, shakeMs: 140 },
  fail: { hitstopMs: 70, shakePx: 5, shakeMs: 160 },
  clear: { hitstopMs: 90, shakePx: 7, shakeMs: 220 },
};

/** Which shared game-audio cue means which juice event (cues not listed give no juice). */
export const CUE_JUICE: Readonly<Record<string, JuiceEvent>> = {
  success: "hit",
  combo: "hit",
  fail: "fail",
  lose: "fail",
  win: "clear",
};

let enabled = true;
let installed = false;
let lastTarget: Element | null = null;
let frozenUntil = 0;
let lastFired = 0;

export function setJuiceAuto(on: boolean): void {
  enabled = on;
}

/** True during a hit-stop: a canvas loop may skip its visual update (never its rule clock) while this holds. */
export function juiceFrozen(now: number = performance.now()): boolean {
  return now < frozenUntil;
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** The element that should shake for an event that started at `from`: its game island, unless the game opted out. */
export function juiceRoot(from: Element | null): HTMLElement | null {
  if (!from) return null;
  if (from.closest('[data-juice="off"]')) return null;
  const marked = from.closest("[data-game-root]");
  if (marked instanceof HTMLElement) return marked;
  // <astro-island> is display: contents and cannot move; shake the game's own top element inside it
  const island = from.closest("astro-island");
  const top = island?.firstElementChild;
  return top instanceof HTMLElement ? top : null;
}

/** Shake offsets for a decaying shake: deterministic for a given count, so tests can pin them. */
export function shakeKeyframes(px: number, steps = 6): { transform: string }[] {
  const frames: { transform: string }[] = [];
  for (let i = 0; i < steps; i += 1) {
    const k = 1 - i / steps;
    const x = (i % 2 === 0 ? 1 : -1) * px * k;
    const y = (i % 3 === 0 ? -0.5 : 0.5) * px * k;
    frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });
  }
  frames.push({ transform: "translate(0px, 0px)" });
  return frames;
}

/** Plays the default juice for `event` on the game that `from` belongs to (or the last game touched). */
export function fireJuice(event: JuiceEvent, from?: Element | null): void {
  try {
    playJuice(event, from);
  } catch {
    /* juice is decoration: never let it break a game */
  }
}

function playJuice(event: JuiceEvent, from?: Element | null): void {
  if (typeof window === "undefined" || typeof HTMLElement === "undefined" || !enabled || reducedMotion()) return;
  installJuiceAuto();
  const root = juiceRoot(from ?? lastTarget);
  if (!root) return;
  const now = performance.now();
  // a burst of cues in one beat (a chord, a cascade) shakes once
  if (now - lastFired < 90 && event !== "clear") return;
  lastFired = now;
  const spec = JUICE_EVENTS[event];
  frozenUntil = Math.max(frozenUntil, now + spec.hitstopMs);
  if (typeof root.getAnimations !== "function" || typeof root.animate !== "function") return;
  try {
    const running = root.getAnimations({ subtree: true }).filter((a) => a.playState === "running");
    running.forEach((a) => a.pause());
    window.setTimeout(() => running.forEach((a) => { try { a.play(); } catch { /* finished meanwhile */ } }), spec.hitstopMs);
    window.setTimeout(() => {
      root.animate(shakeKeyframes(spec.shakePx), { duration: spec.shakeMs, easing: "ease-out" });
    }, spec.hitstopMs);
  } catch {
    /* Web Animations missing: no juice, the game still plays */
  }
}

/** Remembers the last element the player touched, so a sound cue knows which game to shake. Idempotent. */
export function installJuiceAuto(): void {
  if (installed || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  installed = true;
  const remember = (e: Event) => { if (e.target instanceof Element) lastTarget = e.target; };
  window.addEventListener("pointerdown", remember, { capture: true, passive: true });
  window.addEventListener("keydown", remember, { capture: true, passive: true });
}
