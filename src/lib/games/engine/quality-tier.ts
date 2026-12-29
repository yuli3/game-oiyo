/**
 * OIYO Adaptive Graphics Quality Tier (Auto / High / Low).
 *
 * Combines static device/mobile hints (coarse pointer, CPU cores, memory, WebGL software renderer)
 * with live frame-time monitoring so WebGL2 simulators stay smooth on both desktop GPUs and older phones.
 */

export type QualityPreference = 'auto' | 'high' | 'low';
export type ResolvedQualityTier = 'high' | 'medium' | 'low';

export interface QualityProfile {
  readonly tier: ResolvedQualityTier;
  readonly dprCap: number;
  readonly meshSegments: number;
  readonly maxParticles: number;
  readonly raymarchSteps: number;
}

export const QUALITY_PROFILES: Record<ResolvedQualityTier, QualityProfile> = {
  high: { tier: 'high', dprCap: 2.0, meshSegments: 96, maxParticles: 380, raymarchSteps: 110 },
  medium: { tier: 'medium', dprCap: 1.25, meshSegments: 64, maxParticles: 200, raymarchSteps: 76 },
  low: { tier: 'low', dprCap: 0.85, meshSegments: 40, maxParticles: 95, raymarchSteps: 48 },
};

export interface DeviceHints {
  readonly isMobileCoarse: boolean;
  readonly cores: number;
  readonly memoryGb: number | null;
  readonly reducedMotion: boolean;
  readonly isSoftwareGpu: boolean;
}

export function detectDeviceHints(gl?: WebGL2RenderingContext | null): DeviceHints {
  if (typeof window === 'undefined') {
    return { isMobileCoarse: false, cores: 8, memoryGb: 8, reducedMotion: false, isSoftwareGpu: false };
  }
  const isMobileCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : 4;
  const memoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  let isSoftwareGpu = false;
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '').toLowerCase();
      if (/swiftshader|llvmpipe|software|angle.*basic render/.test(renderer)) {
        isSoftwareGpu = true;
      }
    }
  }
  return { isMobileCoarse, cores, memoryGb, reducedMotion, isSoftwareGpu };
}

/** Resolves initial quality tier from user preference + static hardware hints. */
export function resolveQualityTier(pref: QualityPreference, hints: DeviceHints): ResolvedQualityTier {
  if (pref === 'high') return 'high';
  if (pref === 'low') return 'low';
  if (hints.isSoftwareGpu || hints.reducedMotion) return 'low';
  if (hints.memoryGb !== null && hints.memoryGb <= 3) return 'low';
  if (hints.cores <= 2) return 'low';
  if (hints.isMobileCoarse || hints.cores <= 4 || (hints.memoryGb !== null && hints.memoryGb <= 4)) {
    return 'medium';
  }
  return 'high';
}

/** Hysteresis frame-time monitor that steps quality down when FPS stays low, and recovers smoothly. */
export class AdaptiveTierMonitor {
  private tier: ResolvedQualityTier;
  private slowStreak = 0;
  private fastStreak = 0;

  constructor(initial: ResolvedQualityTier) {
    this.tier = initial;
  }

  get current(): ResolvedQualityTier {
    return this.tier;
  }

  setTier(next: ResolvedQualityTier): void {
    this.tier = next;
    this.slowStreak = 0;
    this.fastStreak = 0;
  }

  /** Feeds frame delta in seconds; returns `true` if tier changed. */
  record(dtSeconds: number, allowAutoAdjust: boolean): boolean {
    if (!allowAutoAdjust || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return false;
    if (dtSeconds > 0.032) {
      this.slowStreak += 1;
      this.fastStreak = 0;
    } else if (dtSeconds < 0.019) {
      this.fastStreak += 1;
      this.slowStreak = Math.max(0, this.slowStreak - 1);
    }

    if (this.slowStreak >= 55 && this.tier !== 'low') {
      this.tier = this.tier === 'high' ? 'medium' : 'low';
      this.slowStreak = 0;
      this.fastStreak = 0;
      return true;
    }
    if (this.fastStreak >= 240 && this.tier !== 'high') {
      this.tier = this.tier === 'low' ? 'medium' : 'high';
      this.slowStreak = 0;
      this.fastStreak = 0;
      return true;
    }
    return false;
  }
}
