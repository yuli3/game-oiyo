/**
 * Shared game-feel primitives (hitstop, trauma camera shake, input buffer, coyote time)
 * for OIYO custom WASM / WebGPU / WebGL2 games.
 *
 * Pure, deterministic, zero DOM dependency, respects `reducedMotion`.
 */

export interface ShakeOffset {
  x: number;
  y: number;
  roll: number;
}

export interface GameFeelOptions {
  maxShakePx?: number;
  maxRollRad?: number;
  traumaDecayPerSec?: number;
  reducedMotion?: boolean;
}

export class GameFeelController {
  private hitstopLeft = 0;
  private trauma = 0;
  private clock = 0;
  private coyoteLeft = 0;
  private readonly buffers = new Map<string, number>();
  private readonly maxShakePx: number;
  private readonly maxRollRad: number;
  private readonly traumaDecayPerSec: number;
  reducedMotion: boolean;

  constructor(options: GameFeelOptions = {}) {
    this.maxShakePx = options.maxShakePx ?? 14;
    this.maxRollRad = options.maxRollRad ?? 0.035;
    this.traumaDecayPerSec = options.traumaDecayPerSec ?? 1.8;
    this.reducedMotion = Boolean(options.reducedMotion);
  }

  /** Freezes simulation time briefly on heavy impact to sell weight. */
  triggerHitstop(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.hitstopLeft = Math.max(this.hitstopLeft, seconds);
  }

  /** Adds trauma in [0, 1]; shake scales with trauma^2 for snappy falloff. */
  addTrauma(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Buffers a player action for `windowSeconds` so early presses still register. */
  bufferAction(name: string, windowSeconds = 0.12): void {
    if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) return;
    this.buffers.set(name, Math.max(this.buffers.get(name) ?? 0, windowSeconds));
  }

  /** Consumes a buffered action if still active; returns true once. */
  consumeAction(name: string): boolean {
    const left = this.buffers.get(name) ?? 0;
    if (left <= 0) return false;
    this.buffers.delete(name);
    return true;
  }

  /** Refreshes coyote-time grace window while grounded/safe. */
  setGrounded(grounded: boolean, graceSeconds = 0.1): void {
    if (grounded) this.coyoteLeft = Math.max(0, graceSeconds);
  }

  get canCoyote(): boolean {
    return this.coyoteLeft > 0;
  }

  get isHitstopActive(): boolean {
    return this.hitstopLeft > 0;
  }

  /**
   * Advances timers and returns the simulation dt (0 while hitstop is active).
   */
  step(dt: number): number {
    if (!Number.isFinite(dt) || dt <= 0) return 0;
    this.clock += dt;
    this.trauma = Math.max(0, this.trauma - this.traumaDecayPerSec * dt);
    this.coyoteLeft = Math.max(0, this.coyoteLeft - dt);

    for (const [k, v] of this.buffers) {
      const next = v - dt;
      if (next <= 0) this.buffers.delete(k);
      else this.buffers.set(k, next);
    }

    if (this.hitstopLeft > 0) {
      this.hitstopLeft = Math.max(0, this.hitstopLeft - dt);
      return 0;
    }
    return dt;
  }

  /** Deterministic smooth shake offset; zeroed when `reducedMotion` is enabled. */
  shakeOffset(): ShakeOffset {
    if (this.reducedMotion || this.trauma <= 0) return { x: 0, y: 0, roll: 0 };
    const mag = this.trauma * this.trauma;
    const t = this.clock * 37;
    return {
      x: Math.sin(t * 1.13) * this.maxShakePx * mag,
      y: Math.cos(t * 1.47) * this.maxShakePx * mag,
      roll: Math.sin(t * 0.89) * this.maxRollRad * mag,
    };
  }
}
