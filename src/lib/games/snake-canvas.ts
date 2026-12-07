import { drawSprite, tint } from "./pixel-kit";
import { APPLE, SNAKE_BODY, SNAKE_HEAD, SNAKE_TAIL } from "./pixel-sprites";
// ─── Snake board on a 2D canvas: "a moonlit pixel garden" (2026-12-07, court fix 3) ─────────────────────────────
// Art direction to match the sound (snake-sfx.ts): a night garden under a pale moon. Palette and material live in
// ONE object, MOONLIT_GARDEN, and SnakeGame.tsx reads the same object for the HUD chips, the ready card, the D-pad
// and the clear/death banners, so the board, the HUD and the result screen share one face.
// Material: "dew on moss under moonlight": blue-green moss tiles, a cool moon wash from the top right that darkens
// toward the hedge, dew glints that twinkle, and on every panel night glass with a moss border and a moon-gold top
// rim. The DOM side reads these through the --color-snake-* tokens in global.css (snake-art.test.ts keeps them equal). The snake is jade with a moonlit sheen and a moon-gold belly; apples are dusk-rose with a dew shine.
// Death turns the hedge dusk-rose; a clear turns it moon-gold. Shake comes in as an offset (juice.ts createShake).

export const MOONLIT_GARDEN = {
  name: "moonlit pixel garden",
  material: "dew on moss under moonlight",
  night: "#0b1324",
  mossA: "#1b3431",
  mossB: "#172d2c",
  /** Moss tufts on the board, and the border of every panel. */
  moss: "#2f5a4a",
  moonflowers: ["#e8eefc", "#b9c8f0", "#f2e7b6"],
  moon: "#f2e7b6",
  dew: "#9fd4e6",
  dusk: "#e0607e",
  jade: "#3fae8c",
  hedge: "#0e1f1c",
  ghost: "#b9c8f0",
  /** Panel text (HUD chips, ready card, D-pad, banners sit on `night` with a `moss` border and a `moon` top rim). */
  ink: "#e8eefc",
  inkMuted: "#a9bccf",
  snake: { o: "#0d2a26", g: "#3fae8c", l: "#a8f0d4", y: "#e9e2a8", w: "#f8fafc", k: "#0b1324", r: "#e0607e" },
  apple: { k: "#4a3426", g: "#5fbf8f", r: "#d9465f", w: "#fbe3ea", d: "#8c2541" },
  deathSparks: ["#e0607e", "#f2e7b6", "#9fd4e6", "#e8eefc"],
} as const;

const MOON_HEAD = tint(SNAKE_HEAD, MOONLIT_GARDEN.snake);
const MOON_BODY = tint(SNAKE_BODY, MOONLIT_GARDEN.snake);
const MOON_TAIL = tint(SNAKE_TAIL, MOONLIT_GARDEN.snake);
const MOON_APPLE = tint(APPLE, MOONLIT_GARDEN.apple);

import type { SnakeDirection, SnakePoint, SnakeStatus } from "./snake";

export interface SnakeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface SnakeRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

export interface SnakeRenderOptions {
  snake: SnakePoint[];
  prevSnake: SnakePoint[];
  progress: number; // 0.0 to 1.0 (sub-grid tick interpolation)
  food: SnakePoint;
  direction: SnakeDirection | null;
  status?: SnakeStatus | "idle";
  particles: SnakeParticle[];
  ripples: SnakeRipple[];
  now: number;
  /** This frame's shake offset in px (juice.ts createShake().sample). */
  shake?: { x: number; y: number };
  /** Outcome of a finished run: tints the hedge. */
  outcome?: "dead" | "cleared" | null;
  gridSize?: number;
  activeTouchDir?: SnakeDirection | null;
}

/**
 * Linearly interpolates between two grid positions.
 */
export function interpolateSegment(
  prev: SnakePoint,
  curr: SnakePoint,
  t: number
): { x: number; y: number } {
  const clampedT = Math.max(0, Math.min(1, t));
  return {
    x: prev.x + (curr.x - prev.x) * clampedT,
    y: prev.y + (curr.y - prev.y) * clampedT,
  };
}

/**
 * Interpolates full snake body between ticks for continuous 120fps fluid slithering.
 * If the snake recently grew (currSnake length > prevSnake length), new tail segments
 * smoothly expand from the prior tail point.
 */
export function interpolateSnake(
  prevSnake: SnakePoint[],
  currSnake: SnakePoint[],
  t: number
): { x: number; y: number }[] {
  if (currSnake.length === 0) return [];
  if (prevSnake.length === 0) {
    return currSnake.map((pt) => ({ x: pt.x, y: pt.y }));
  }

  const result: { x: number; y: number }[] = [];
  const clampedT = Math.max(0, Math.min(1, t));

  for (let i = 0; i < currSnake.length; i++) {
    const curr = currSnake[i];
    const prev = prevSnake[i] ?? prevSnake[prevSnake.length - 1];
    result.push({
      x: prev.x + (curr.x - prev.x) * clampedT,
      y: prev.y + (curr.y - prev.y) * clampedT,
    });
  }

  return result;
}

/**
 * Creates radial burst particles when food is eaten.
 */
export function createEatSparks(
  pixelX: number,
  pixelY: number,
  color: string = MOONLIT_GARDEN.dew,
  count = 20
): SnakeParticle[] {
  const sparks: SnakeParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 60 + Math.random() * 140;
    const maxLife = 280 + Math.random() * 180;
    sparks.push({
      x: pixelX,
      y: pixelY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      size: 2 + Math.random() * 3,
      color,
      life: maxLife,
      maxLife,
    });
  }
  return sparks;
}

/**
 * Creates dramatic explosive fragmentation on wall/body collision.
 */
export function createDeathExplosion(
  pixelX: number,
  pixelY: number,
  count = 36
): SnakeParticle[] {
  const fragments: SnakeParticle[] = [];
  const colors = MOONLIT_GARDEN.deathSparks;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 80 + Math.random() * 220;
    const maxLife = 400 + Math.random() * 300;
    const color = colors[Math.floor(Math.random() * colors.length)];
    fragments.push({
      x: pixelX,
      y: pixelY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      size: 2.5 + Math.random() * 4,
      color,
      life: maxLife,
      maxLife,
    });
  }
  return fragments;
}

/**
 * Advances particle physics with drag and alpha dissipation.
 */
export function updateSnakeParticles(
  particles: SnakeParticle[],
  deltaMs: number
): SnakeParticle[] {
  const dt = deltaMs / 1000;
  const alive: SnakeParticle[] = [];

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.life -= deltaMs;
    if (p.life <= 0) continue;

    // Apply linear drag
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alpha = Math.max(0, p.life / p.maxLife);

    alive.push(p);
  }

  return alive;
}

/**
 * Creates shockwave ring ripple.
 */
export function createSnakeRipple(
  pixelX: number,
  pixelY: number,
  color: string = MOONLIT_GARDEN.dew,
  maxRadius = 48
): SnakeRipple {
  return {
    x: pixelX,
    y: pixelY,
    radius: 4,
    maxRadius,
    color,
    alpha: 0.85,
  };
}

/**
 * Advances shockwave rings.
 */
export function updateSnakeRipples(
  ripples: SnakeRipple[],
  deltaMs: number
): SnakeRipple[] {
  const alive: SnakeRipple[] = [];
  const growSpeed = 90; // px/s

  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    r.radius += growSpeed * (deltaMs / 1000);
    const progress = r.radius / r.maxRadius;
    if (progress >= 1) continue;

    r.alpha = Math.max(0, (1 - progress) * 0.85);
    alive.push(r);
  }

  return alive;
}

/**
 * Translates swipe delta or touch coordinates to a unit directional vector.
 */
export function calculateSwipeDirection(
  dx: number,
  dy: number,
  minDistance?: number
): SnakeDirection | null;
export function calculateSwipeDirection(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  minDistance?: number
): SnakeDirection | null;
export function calculateSwipeDirection(
  a: number,
  b: number,
  c?: number,
  d?: number,
  e?: number
): SnakeDirection | null {
  let dx: number;
  let dy: number;
  let minDistance = 24;

  if (typeof d === "number") {
    dx = c! - a;
    dy = d - b;
    if (typeof e === "number") minDistance = e;
  } else {
    dx = a;
    dy = b;
    if (typeof c === "number") minDistance = c;
  }

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < minDistance) return null;

  if (absX > absY) {
    return { x: dx > 0 ? 1 : -1, y: 0 };
  }
  return { x: 0, y: dy > 0 ? 1 : -1 };
}

/**
 * Main 120fps Canvas GPU rendering loop for Snake.
 */
export function renderSnakeCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: SnakeRenderOptions
): void {
  const {
    snake,
    prevSnake,
    progress,
    food,
    direction,
    status,
    particles,
    ripples,
    now,
    shake,
    outcome,
    gridSize = 20,
    activeTouchDir,
  } = options;

  ctx.save();
  const G = MOONLIT_GARDEN;

  // 1. Shake offset from juice.ts (zero under reduced motion)
  if (shake && (shake.x !== 0 || shake.y !== 0)) ctx.translate(shake.x, shake.y);

  // 2. Moss tiles with seeded tufts, moonflowers and dew glints
  const cellW = width / gridSize;
  const cellH = height / gridSize;
  ctx.fillStyle = G.night;
  ctx.fillRect(-12, -12, width + 24, height + 24);
  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const x0 = Math.floor(gx * cellW);
      const y0 = Math.floor(gy * cellH);
      const w = Math.ceil((gx + 1) * cellW) - x0;
      const h = Math.ceil((gy + 1) * cellH) - y0;
      ctx.fillStyle = (gx + gy) % 2 === 0 ? G.mossA : G.mossB;
      ctx.fillRect(x0, y0, w, h);
      const hsh = (gx * 73856093) ^ (gy * 19349663);
      const u = Math.max(2, Math.floor(Math.min(cellW, cellH) / 8));
      if ((hsh & 7) === 0) {
        ctx.fillStyle = G.moss;
        ctx.fillRect(x0 + u * 2, y0 + u * 4, u, u * 2);
        ctx.fillRect(x0 + u * 3, y0 + u * 3, u, u * 3);
        ctx.fillRect(x0 + u * 4, y0 + u * 4, u, u * 2);
      } else if ((hsh & 31) === 9) {
        ctx.fillStyle = G.moonflowers[(hsh >>> 5) % G.moonflowers.length];
        ctx.fillRect(x0 + u * 3, y0 + u * 2, u, u);
        ctx.fillRect(x0 + u * 2, y0 + u * 3, u * 3, u);
        ctx.fillRect(x0 + u * 3, y0 + u * 4, u, u);
      } else if ((hsh & 63) === 17) {
        // dew: a pixel that catches the moon now and then
        const twinkle = 0.35 + 0.65 * Math.max(0, Math.sin(now * 0.002 + (hsh & 255)));
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = G.dew;
        ctx.fillRect(x0 + u * 5, y0 + u * 2, u, u);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Moon wash from the top right, darkening toward the hedge
  const moonWash = ctx.createRadialGradient(width * 0.82, height * 0.12, 0, width * 0.82, height * 0.12, Math.max(width, height) * 1.05);
  moonWash.addColorStop(0, "rgba(242, 231, 182, 0.16)");
  moonWash.addColorStop(0.45, "rgba(159, 212, 230, 0.05)");
  moonWash.addColorStop(1, "rgba(11, 19, 36, 0.42)");
  ctx.fillStyle = moonWash;
  ctx.fillRect(0, 0, width, height);

  // 3. Hedge border: dusk-rose on death, moon-gold on a clear
  ctx.strokeStyle = status === "over" ? (outcome === "cleared" ? G.moon : G.dusk) : G.hedge;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);
  ctx.strokeStyle = "rgba(242, 231, 182, 0.18)";
  ctx.lineWidth = 1;
  ctx.strokeRect(4.5, 4.5, width - 9, height - 9);

  // 4. Apple with a little hop and a moon shadow
  const spriteScale = Math.max(1, Math.floor(Math.min(cellW, cellH) / 8));
  const foodPxX = (food.x + 0.5) * cellW;
  const foodPxY = (food.y + 0.5) * cellH;
  const hop = Math.round(Math.abs(Math.sin(now * 0.005)) * -spriteScale * 1.5);
  ctx.fillStyle = "rgba(11, 19, 36, 0.45)";
  ctx.fillRect(Math.round(foodPxX - cellW * 0.3), Math.round(foodPxY + cellH * 0.32), Math.round(cellW * 0.6), Math.max(2, spriteScale));
  drawSprite(ctx, MOON_APPLE, foodPxX, foodPxY + hop, { scale: spriteScale });

  // 7. Shockwave Ripples
  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = r.alpha;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = r.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 8. Render Snake (pixel sprites) with sub-grid interpolation
  const interpolated = interpolateSnake(prevSnake, snake, progress);
  const snakeLen = interpolated.length;
  for (let i = snakeLen - 1; i >= 0; i--) {
    const pt = interpolated[i];
    const pxX = (pt.x + 0.5) * cellW;
    const pxY = (pt.y + 0.5) * cellH;
    if (i === 0) {
      const dir = direction ?? { x: 1, y: 0 };
      drawSprite(ctx, MOON_HEAD, pxX, pxY, { scale: spriteScale, rotate: Math.atan2(dir.y, dir.x) });
    } else {
      drawSprite(ctx, i === snakeLen - 1 && snakeLen > 2 ? MOON_TAIL : MOON_BODY, pxX, pxY, { scale: spriteScale });
    }
  }

  // 9. Sparks / Particles
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    const ps = Math.max(2, Math.round(p.size * 1.5));
    ctx.fillRect(Math.round(p.x - ps / 2), Math.round(p.y - ps / 2), ps, ps);
    ctx.restore();
  }

  // 10. Active Touch Indicator (0ms Visual Feedback)
  if (activeTouchDir) {
    ctx.save();
    const cx = width / 2;
    const cy = height / 2;
    const arrowX = cx + activeTouchDir.x * (width * 0.28);
    const arrowY = cy + activeTouchDir.y * (height * 0.28);

    ctx.fillStyle = "rgba(242, 231, 182, 0.22)";
    ctx.strokeStyle = "rgba(242, 231, 182, 0.8)";
    ctx.lineWidth = 3;
    ctx.shadowColor = MOONLIT_GARDEN.moon;
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.arc(arrowX, arrowY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
