import type { AimMode } from './aim-trainer';
import { drawBulletHoles, drawPaperTarget, drawRangeWall, type BulletHole } from './aim-range-art';

export interface HitSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface RippleRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingLabel {
  text: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

export const MODE_COLORS: Record<AimMode, { primary: string; glow: string; secondary: string }> = {
  gridshot: { primary: '#38bdf8', glow: 'rgba(56, 189, 248, 0.6)', secondary: '#0284c7' },
  flick: { primary: '#f59e0b', glow: 'rgba(245, 158, 11, 0.6)', secondary: '#d97706' },
  precision: { primary: '#10b981', glow: 'rgba(16, 185, 129, 0.6)', secondary: '#059669' },
  tracking: { primary: '#a855f7', glow: 'rgba(168, 85, 247, 0.6)', secondary: '#7c3aed' },
  recovery: { primary: '#f43f5e', glow: 'rgba(244, 63, 94, 0.6)', secondary: '#e11d48' },
  flash: { primary: '#e2e8f0', glow: 'rgba(226, 232, 240, 0.6)', secondary: '#94a3b8' },
};

/**
 * Calculates whether a pointer tap/click lands inside a target's hitbox.
 * On touch screens, gives a generous threshold so finger pads don't cause missed taps.
 */
export function isTargetHit(
  clickX: number,
  clickY: number,
  targetPxX: number,
  targetPxY: number,
  targetRadiusPx: number,
  isTouch: boolean
): boolean {
  const extraPadding = isTouch ? Math.max(12, 24 - targetRadiusPx) : 4;
  const effectiveRadius = targetRadiusPx + extraPadding;
  const distance = Math.hypot(clickX - targetPxX, clickY - targetPxY);
  return distance <= effectiveRadius;
}

/**
 * Generates an array of radial spark particles bursting outwards from a hit point.
 */
export function createHitSparks(
  x: number,
  y: number,
  color: string,
  count = 10,
  random: () => number = Math.random
): HitSpark[] {
  const sparks: HitSpark[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count + (random() - 0.5) * 0.5;
    const speed = 70 + random() * 120;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.28,
      maxLife: 0.28,
      color,
      size: 2 + random() * 2.5,
    });
  }
  return sparks;
}

/**
 * Updates spark particles, applying velocity, drag, and lifetime decay.
 */
export function updateSparks(sparks: HitSpark[], dt: number): HitSpark[] {
  const result: HitSpark[] = [];
  for (const s of sparks) {
    const nextLife = s.life - dt;
    if (nextLife > 0) {
      result.push({
        ...s,
        x: s.x + s.vx * dt,
        y: s.y + s.vy * dt,
        vx: s.vx * 0.94,
        vy: s.vy * 0.94,
        life: nextLife,
      });
    }
  }
  return result;
}

/**
 * A piece of a shot plate. Shards spin and fall under gravity, unlike sparks, which only drag,
 * so a hit reads as something breaking rather than as a burst of light.
 */
export interface PlateShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

/** A white-hot disc on the hit point for the first frames after a hit (the "impact frame"). */
export interface HitFlash {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

const SHARD_GRAVITY = 900; // px/s²

/** Breaks a target of radius r into shards thrown outward from its rim. */
export function createPlateShards(
  x: number,
  y: number,
  r: number,
  color: string,
  count = 8,
  random: () => number = Math.random
): PlateShard[] {
  const shards: PlateShard[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count + (random() - 0.5) * 0.6;
    const speed = 140 + random() * 160;
    shards.push({
      x: x + Math.cos(angle) * r * 0.5,
      y: y + Math.sin(angle) * r * 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      angle: random() * Math.PI * 2,
      spin: (random() - 0.5) * 24,
      size: Math.max(3, r * (0.22 + random() * 0.18)),
      life: 0.5,
      maxLife: 0.5,
      color,
    });
  }
  return shards;
}

export function updatePlateShards(shards: PlateShard[], dt: number): PlateShard[] {
  const result: PlateShard[] = [];
  for (const s of shards) {
    const nextLife = s.life - dt;
    if (nextLife > 0) {
      result.push({
        ...s,
        x: s.x + s.vx * dt,
        y: s.y + s.vy * dt,
        vx: s.vx * 0.97,
        vy: s.vy + SHARD_GRAVITY * dt,
        angle: s.angle + s.spin * dt,
        life: nextLife,
      });
    }
  }
  return result;
}

export function createHitFlash(x: number, y: number, r: number): HitFlash {
  return { x, y, radius: r, life: 0.09, maxLife: 0.09 };
}

export function updateHitFlashes(flashes: HitFlash[], dt: number): HitFlash[] {
  const result: HitFlash[] = [];
  for (const f of flashes) {
    const nextLife = f.life - dt;
    if (nextLife > 0) result.push({ ...f, life: nextLife });
  }
  return result;
}

/**
 * Scale of a target that has just appeared: it pops in with a small overshoot over 120 ms, so a
 * new target catches the eye without moving its hit area (the hit test always uses full size).
 */
export function targetPopScale(ageMs: number): number {
  if (ageMs >= 120) return 1;
  const t = Math.max(0, ageMs) / 120;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 0.4 + 0.6 * (1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

/**
 * Creates an expanding shockwave ripple at the specified coordinates.
 */
export function createRipple(
  x: number,
  y: number,
  color: string,
  maxRadius = 38
): RippleRing {
  return {
    x,
    y,
    radius: 4,
    maxRadius,
    life: 0.25,
    maxLife: 0.25,
    color,
  };
}

/**
 * Updates shockwave ripples, expanding outwards and fading out.
 */
export function updateRipples(ripples: RippleRing[], dt: number): RippleRing[] {
  const result: RippleRing[] = [];
  for (const r of ripples) {
    const nextLife = r.life - dt;
    if (nextLife > 0) {
      const progress = 1 - nextLife / r.maxLife;
      result.push({
        ...r,
        radius: 4 + progress * (r.maxRadius - 4),
        life: nextLife,
      });
    }
  }
  return result;
}

/**
 * Creates floating text (e.g. "+1" or "180ms") on target hit.
 */
export function createFloatingLabel(
  text: string,
  x: number,
  y: number,
  color = '#ffffff'
): FloatingLabel {
  return {
    text,
    x,
    y,
    life: 0.45,
    maxLife: 0.45,
    color,
  };
}

/**
 * Updates floating labels, rising vertically and fading out.
 */
export function updateFloatingLabels(labels: FloatingLabel[], dt: number): FloatingLabel[] {
  const result: FloatingLabel[] = [];
  for (const l of labels) {
    const nextLife = l.life - dt;
    if (nextLife > 0) {
      result.push({
        ...l,
        y: l.y - dt * 45,
        life: nextLife,
      });
    }
  }
  return result;
}

export interface CanvasTarget {
  id: number;
  x: number; // % of field width
  y: number; // % of field height
  size: number; // px diameter
  born: number;
}

/**
 * Canvas renderer for Aim Trainer's quick play: a timber shooting range with paper targets.
 */
export function renderAimField(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  now: number,
  mode: AimMode,
  ttl: number,
  timeRatio: number,
  targets: CanvasTarget[],
  trackingTarget: { x: number; y: number; size: number } | null,
  isTrackingLocked: boolean,
  recoveryObscured: boolean,
  sparks: HitSpark[],
  ripples: RippleRing[],
  labels: FloatingLabel[],
  shakeOffset: { x: number; y: number },
  extras: { shards?: PlateShard[]; flashes?: HitFlash[]; holes?: BulletHole[]; density?: number; reducedMotion?: boolean } = {}
): void {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Apply camera recoil shake
  ctx.translate(shakeOffset.x, shakeOffset.y);

  // 1. The range: a timber wall and the holes left in it. In recovery mode the lamps go out for a moment.
  const lightsOut = mode === 'recovery' && recoveryObscured;
  drawRangeWall(ctx, width, height, lightsOut);
  if (!lightsOut) drawBulletHoles(ctx, extras.holes ?? [], width, height);

  // Top Progress Bar
  const theme = MODE_COLORS[mode] ?? MODE_COLORS.gridshot;
  const clampedRatio = Math.max(0, Math.min(1, timeRatio));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  ctx.fillRect(0, 0, width, 4);
  ctx.fillStyle = theme.primary;
  ctx.shadowColor = theme.glow;
  ctx.shadowBlur = 6;
  ctx.fillRect(0, 0, width * clampedRatio, 4);
  ctx.shadowBlur = 0;

  // 2. Lamps out: nothing to shoot at until they come back on.
  if (lightsOut) {
    ctx.restore();
    return;
  }

  // 3. Targets
  const pulse = Math.sin(now * 0.006) * 1.5;

  if (mode === 'tracking' && trackingTarget) {
    const tx = (trackingTarget.x / 100) * width;
    const ty = (trackingTarget.y / 100) * height;
    const r = trackingTarget.size / 2;

    drawPaperTarget(ctx, tx, ty, r, extras.density);
    // A ring in the mode colour, green while the pointer holds the target.
    ctx.strokeStyle = isTrackingLocked ? '#34d399' : theme.primary;
    ctx.lineWidth = isTrackingLocked ? 5 : 3;
    ctx.beginPath();
    ctx.arc(tx, ty, r + 4 + pulse, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    for (const tg of targets) {
      const tx = (tg.x / 100) * width;
      const ty = (tg.y / 100) * height;
      const r = (tg.size / 2) * (extras.reducedMotion ? 1 : targetPopScale(now - tg.born));

      drawPaperTarget(ctx, tx, ty, r, extras.density);

      // In Precision mode: shrinking countdown arc timer
      if (mode === 'precision' && ttl > 0) {
        const elapsed = now - tg.born;
        const ttlRatio = Math.max(0, 1 - elapsed / ttl);
        ctx.strokeStyle = ttlRatio < 0.3 ? '#ef4444' : '#34d399';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tx, ty, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ttlRatio);
        ctx.stroke();
      }
    }
  }

  // 4. Hit Sparks
  // Drawn as short motion streaks along their velocity, the way hot fragments read on camera.
  ctx.lineCap = 'round';
  for (const s of sparks) {
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
    ctx.stroke();
    ctx.restore();
  }

  // 4b. Scraps of the target, spinning as they fall.
  for (const sh of extras.shards ?? []) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (sh.life / sh.maxLife) * 1.6));
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.angle);
    ctx.fillStyle = sh.color;
    ctx.strokeStyle = 'rgba(40, 28, 16, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sh.size * 0.6, 0);
    ctx.lineTo(-sh.size * 0.4, sh.size * 0.45);
    ctx.lineTo(-sh.size * 0.3, -sh.size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 4c. Impact frames: a white disc that shrinks away in under a tenth of a second.
  for (const f of extras.flashes ?? []) {
    const k = Math.max(0, f.life / f.maxLife);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius * (0.55 + 0.6 * (1 - k)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Shockwave Ripples
  for (const rp of ripples) {
    ctx.save();
    ctx.strokeStyle = rp.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = Math.max(0, rp.life / rp.maxLife);
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Floating Reaction Labels
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px ui-monospace, monospace';
  for (const lb of labels) {
    ctx.save();
    ctx.fillStyle = lb.color;
    ctx.globalAlpha = Math.max(0, lb.life / lb.maxLife);
    ctx.strokeStyle = 'rgba(12, 8, 4, 0.85)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(lb.text, lb.x, lb.y);
    ctx.fillText(lb.text, lb.x, lb.y);
    ctx.restore();
  }

  ctx.restore();
}
