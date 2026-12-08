// Snake feel and input (2026-12-07, court fix 2 and 4). Which events stop and shake the board, using the shared
// juice.ts numbers only, and which keys steer. SnakeGame.tsx feeds these into createHitstop/createShake, which
// already turn themselves off under prefers-reduced-motion; the board's root carries data-juice="off" so the shared
// default juice (juice-auto.ts, fired by celebrate()) does not shake it a second time.

import { comboTier, JUICE } from "./juice";
import type { SnakeDirection } from "./snake";

export type SnakeFeelEvent = { kind: "death" } | { kind: "clear" } | { kind: "ghost" } | { kind: "eat"; combo: number };

export interface SnakeFeel {
  /** Hit-stop in ms (0 for none). */
  hitstopMs: number;
  shakePx: number;
  shakeMs: number;
}

const NONE: SnakeFeel = { hitstopMs: 0, shakePx: 0, shakeMs: 0 };

/**
 * Death and the daily clear: the long stop and a hard shake. A combo shakes lightly when it reaches the first tier
 * (3 apples close together) and stops + shakes hard when it reaches the second and third tiers (5 and 8), once per
 * step, so a long combo does not stutter on every apple.
 */
export function snakeFeel(event: SnakeFeelEvent): SnakeFeel {
  switch (event.kind) {
    case "death":
      return { hitstopMs: JUICE.hitstop.boss, shakePx: JUICE.shake.fail, shakeMs: JUICE.shake.failMs };
    case "clear":
      return { hitstopMs: JUICE.hitstop.boss, shakePx: JUICE.shake.heavy, shakeMs: JUICE.shake.durationMs };
    case "ghost":
      return { hitstopMs: 0, shakePx: JUICE.shake.light, shakeMs: JUICE.shake.durationMs };
    case "eat": {
      const tier = comboTier(event.combo);
      const stepped = tier > comboTier(event.combo - 1);
      if (!stepped || tier === 0) return NONE;
      if (tier === 1) return { hitstopMs: 0, shakePx: JUICE.shake.light, shakeMs: JUICE.shake.durationMs };
      return { hitstopMs: JUICE.hitstop.boss, shakePx: JUICE.shake.heavy, shakeMs: JUICE.shake.durationMs };
    }
  }
}

/** Arrow keys and WASD steer the snake; anything else is not a move. */
export function snakeKeyDirection(key: string): SnakeDirection | null {
  switch (key) {
    case "ArrowUp": case "w": case "W": return { x: 0, y: -1 };
    case "ArrowDown": case "s": case "S": return { x: 0, y: 1 };
    case "ArrowLeft": case "a": case "A": return { x: -1, y: 0 };
    case "ArrowRight": case "d": case "D": return { x: 1, y: 0 };
    default: return null;
  }
}
