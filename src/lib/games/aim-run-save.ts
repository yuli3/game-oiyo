import type { AimDifficulty, AimMode, TrackingTargetState } from './aim-trainer';
import type { FlashRound } from './flash-dodge';
import { finite, integer, nonnegative, object } from './stage-run-save';

export const AIM_RUN_KEY = 'oiyo:aim-trainer:run:v1';
export interface FlashRun {
  yaw: number; stage: 'wait' | 'fuse' | 'live'; round: FlashRound;
  facedMs: number; stageAgeMs: number; blindness: number;
}
export interface AimRun {
  mode: AimMode; diff: AimDifficulty; course: number | null;
  remainingMs: number; hits: number; misses: number; reactions: number[];
  targets: Array<{ id: number; x: number; y: number; size: number; ageMs: number }>;
  tracking: TrackingTargetState; trackingMs: number; streak: number;
  recoveryMs: number | null; flash: FlashRun | null;
}

export function isAimRun(v: unknown): v is AimRun {
  if (!object(v)) return false;
  const tracking = v.tracking;
  return ['gridshot', 'flick', 'tracking', 'precision', 'recovery', 'flash'].includes(String(v.mode)) &&
    ['easy', 'normal', 'hard', 'expert'].includes(String(v.diff)) &&
    (v.course === null || integer(v.course) && v.course < 30) &&
    finite(v.remainingMs) && v.remainingMs > 0 && v.remainingMs <= 30_000 &&
    integer(v.hits) && integer(v.misses) && integer(v.streak) &&
    nonnegative(v.trackingMs) && v.trackingMs <= 30_000 &&
    (v.recoveryMs === null || nonnegative(v.recoveryMs) && v.recoveryMs <= 700) &&
    Array.isArray(v.reactions) && v.reactions.length <= 10_000 && v.reactions.every(nonnegative) &&
    Array.isArray(v.targets) && v.targets.length <= 20 && v.targets.every(t => object(t) && integer(t.id) &&
      finite(t.x) && finite(t.y) && nonnegative(t.size) && t.size > 0 && nonnegative(t.ageMs)) &&
    object(tracking) && ['x', 'y', 'vx', 'vy', 'size'].every(k => finite(tracking[k])) &&
    (v.mode !== 'flash' ? v.flash === null : isFlashRun(v.flash));
}

export function isFlashRun(v: unknown): v is FlashRun {
  return object(v) && finite(v.yaw) && ['wait', 'fuse', 'live'].includes(String(v.stage)) &&
    object(v.round) && nonnegative(v.round.delayMs) && finite(v.round.flashYaw) &&
    nonnegative(v.facedMs) && nonnegative(v.stageAgeMs) && nonnegative(v.blindness) && v.blindness <= 1;
}
