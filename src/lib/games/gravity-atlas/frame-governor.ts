/**
 * Adaptive resolution and frame-budget governor for Gravity Atlas.
 *
 * Extracted from AtlasScene.render() so dynamic pixel-scale shedding, hysteresis recovery,
 * and rolling frame-time percentiles (p50/p95) can be verified without a WebGL context.
 */

export interface FrameBudgetMetrics {
  pixelScale: number;
  locked: boolean;
  samples: number;
  p50Ms: number;
  p95Ms: number;
  droppedFrames: number;
}

export interface FrameGovernorOptions {
  initialScale?: number;
  minCrawlScale?: number;
  minSlowScale?: number;
  maxScale?: number;
  windowSize?: number;
}

export class FrameBudgetGovernor {
  private pixelScale: number;
  private slow = 0;
  private crawl = 0;
  private locked = false;
  private droppedFrames = 0;
  private readonly minCrawlScale: number;
  private readonly minSlowScale: number;
  private readonly maxScale: number;
  private readonly windowSize: number;
  private readonly frameTimesMs: number[] = [];

  constructor(options: FrameGovernorOptions = {}) {
    this.minCrawlScale = options.minCrawlScale ?? 0.3;
    this.minSlowScale = options.minSlowScale ?? 0.55;
    this.maxScale = options.maxScale ?? 1;
    this.windowSize = Math.max(8, options.windowSize ?? 120);
    this.pixelScale = Math.min(this.maxScale, Math.max(this.minCrawlScale, options.initialScale ?? 1));
  }

  get scale(): number {
    return this.pixelScale;
  }

  get isLocked(): boolean {
    return this.locked;
  }

  lock(scale: number): void {
    this.pixelScale = Math.min(this.maxScale, Math.max(this.minCrawlScale, scale));
    this.slow = 0;
    this.crawl = 0;
    this.locked = true;
  }

  /**
   * Records a rendered frame duration (in seconds).
   * Returns `true` when `scale` changed and the renderer should resize.
   */
  recordFrame(dtSeconds: number): boolean {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return false;

    const ms = dtSeconds * 1000;
    this.frameTimesMs.push(ms);
    if (this.frameTimesMs.length > this.windowSize) this.frameTimesMs.shift();
    if (dtSeconds > 0.03) this.droppedFrames += 1;

    if (dtSeconds > 0.03) this.slow += 1;
    else if (dtSeconds < 0.019) this.slow -= 0.25;

    this.crawl = dtSeconds > 0.07 ? this.crawl + 1 : 0;

    if (this.locked) return false;

    if (this.crawl >= 4 && this.pixelScale > this.minCrawlScale) {
      this.pixelScale = Math.max(this.minCrawlScale, this.pixelScale * 0.55);
      this.crawl = 0;
      this.slow = 0;
      return true;
    }
    if (this.slow > 45 && this.pixelScale > this.minSlowScale) {
      this.pixelScale = Math.max(this.minSlowScale, this.pixelScale - 0.15);
      this.slow = 0;
      return true;
    }
    if (this.slow < -240 && this.pixelScale < this.maxScale) {
      this.pixelScale = Math.min(this.maxScale, this.pixelScale + 0.15);
      this.slow = 0;
      return true;
    }
    return false;
  }

  metrics(): FrameBudgetMetrics {
    const n = this.frameTimesMs.length;
    if (n === 0) {
      return {
        pixelScale: this.pixelScale,
        locked: this.locked,
        samples: 0,
        p50Ms: 0,
        p95Ms: 0,
        droppedFrames: this.droppedFrames,
      };
    }
    const sorted = [...this.frameTimesMs].sort((a, b) => a - b);
    const pick = (p: number) => sorted[Math.min(n - 1, Math.floor((n - 1) * p))];
    return {
      pixelScale: this.pixelScale,
      locked: this.locked,
      samples: n,
      p50Ms: Math.round(pick(0.5) * 10) / 10,
      p95Ms: Math.round(pick(0.95) * 10) / 10,
      droppedFrames: this.droppedFrames,
    };
  }
}
