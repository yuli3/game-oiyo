import { mulberry32 } from '../daily';
import { validateTents, type Pos, type TentsPuzzle } from '../tents';
import { findMinesweeperHint, isMinesweeperWon, revealMinesweeperCell, toggleMinesweeperFlag, type MinesweeperBoard } from '../minesweeper';
import { aimCoursePassed, placeTarget, stepTrackingTarget, isPointerOnTrackingTarget, type AimCourseStage, type PlacedTarget } from '../aim-trainer';
import { MODE_CFG, DIFF_CFG } from '../aim-trainer-settings';
import { FLASH_FUSE_MS, FLASH_ROUND_TIMEOUT_MS, flashBlindness, isOnFlashTarget, nextFlashRound } from '../flash-dodge';
import { isTargetHit } from '../aim-trainer-canvas';

export interface PuzzlePlay {
  status: 'won' | 'stalled' | 'lost' | 'budget';
  moves: number;
}

/** Searches only tree positions and hints, never the generating answer. The budget distinguishes an unfinished search from an impossible board. */
export function playTents(puzzle: TentsPuzzle, seed: number, budget = 1_000_000): PuzzlePlay & { tents: Pos[] } {
  const random = mulberry32(seed);
  const treeKeys = new Set(puzzle.trees.map(([r, c]) => `${r}:${c}`));
  const options = puzzle.trees.map(([r, c]) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]] as Pos[])
    .map(cells => cells.filter(([r, c]) => r >= 0 && c >= 0 && r < puzzle.size && c < puzzle.size && !treeKeys.has(`${r}:${c}`))
      .map(cell => ({ cell, order: random() })).sort((a, b) => a.order - b.order).map(({ cell }) => cell));
  const rows = Array<number>(puzzle.size).fill(0);
  const cols = Array<number>(puzzle.size).fill(0);
  const selected: Pos[] = [];
  let moves = 0;
  let exhausted = false;
  const legal = ([r, c]: Pos) => rows[r] < puzzle.rowHints[r] && cols[c] < puzzle.colHints[c]
    && selected.every(([sr, sc]) => Math.abs(sr - r) > 1 || Math.abs(sc - c) > 1);
  const search = (remaining: number[]): boolean => {
    if (++moves > budget) { exhausted = true; return false; }
    if (!remaining.length) return validateTents(selected, puzzle).complete;
    const choices = remaining.map(tree => ({ tree, cells: options[tree].filter(legal) })).sort((a, b) => a.cells.length - b.cells.length);
    if (!choices[0].cells.length) return false;
    // A line that cannot reach its hint prunes dead branches before trying another pairing.
    const cells = new Map(choices.flatMap(choice => choice.cells).map(cell => [cell.join(':'), cell]));
    for (let i = 0; i < puzzle.size; i++) {
      if (rows[i] + [...cells.values()].filter(([r]) => r === i).length < puzzle.rowHints[i]
        || cols[i] + [...cells.values()].filter(([, c]) => c === i).length < puzzle.colHints[i]) return false;
    }
    for (const [r, c] of choices[0].cells) {
      selected.push([r, c]); rows[r]++; cols[c]++;
      if (search(remaining.filter(tree => tree !== choices[0].tree))) return true;
      selected.pop(); rows[r]--; cols[c]--;
      if (exhausted) break;
    }
    return false;
  };
  const won = search(options.map((_, i) => i));
  return { status: won ? 'won' : exhausted ? 'budget' : 'stalled', moves, tents: selected };
}

/** Uses only the public hint to choose an action; reveal is the same rule used by the player. */
export function playMinesweeper(start: MinesweeperBoard, mineCount: number): PuzzlePlay {
  let board = start;
  let moves = 0;
  while (moves <= start.length * start[0].length * 2) {
    if (isMinesweeperWon(board)) return { status: 'won', moves };
    const hint = findMinesweeperHint(board);
    if (!hint) return { status: 'stalled', moves };
    for (const { x, y } of hint.targets) {
      moves++;
      if (hint.conclusion === 'mine') board = toggleMinesweeperFlag(board, x, y, mineCount);
      else {
        const result = revealMinesweeperCell(board, x, y);
        board = result.board;
        if (result.status === 'lost') return { status: 'lost', moves };
      }
    }
  }
  return { status: 'budget', moves };
}

export interface AimBot {
  reactionMs: number;
  pixelsPerMs: number;
  errorPx: number;
}
export const AIM_BOTS: Record<string, AimBot> = {
  reference: { reactionMs: 240, pixelsPerMs: 1, errorPx: 12 },
  ceiling: { reactionMs: 1000 / 60, pixelsPerMs: 100, errorPx: 0 },
};

/** Deterministic motor model, not a prediction of human success. Time here is simulated game time. */
export function playAim(stage: AimCourseStage, seed: number, bot: AimBot, width = 375, height = 300) {
  const random = mulberry32(seed);
  const cfg = MODE_CFG[stage.mode];
  const dc = DIFF_CFG[stage.difficulty];
  const size = Math.round(cfg.base * dc.size);
  const durationMs = 30_000;
  let score = 0;
  let elapsed = 0;
  if (stage.mode === 'tracking') {
    let target = { x: 50, y: 50, vx: random() > 0.5 ? 1 : -1, vy: random() > 0.5 ? 1 : -1, size };
    let pointer = { x: width / 2, y: height / 2 };
    let desired = pointer;
    let nextResponse = bot.reactionMs;
    let onMs = 0;
    const dt = 1000 / 60;
    for (let frame = 0; frame < 1800; frame++) {
      elapsed = (frame + 1) * dt;
      target = stepTrackingTarget(target, cfg.speed * dc.speed * 0.03, width, height, random);
      if (elapsed >= nextResponse) {
        desired = { x: target.x / 100 * width, y: target.y / 100 * height };
        nextResponse += bot.reactionMs;
      }
      const dx = desired.x - pointer.x, dy = desired.y - pointer.y;
      const distance = Math.hypot(dx, dy);
      const fraction = distance ? Math.min(1, bot.pixelsPerMs * dt / distance) : 0;
      pointer = { x: pointer.x + dx * fraction, y: pointer.y + dy * fraction };
      if (isPointerOnTrackingTarget(pointer.x, pointer.y, true, target, width, height)) onMs += dt;
    }
    score = Math.min(100, Math.round(onMs / durationMs * 100));
  } else if (stage.mode === 'flash') {
    while (elapsed < durationMs) {
      const round = nextFlashRound(random);
      const response = bot.reactionMs * (0.8 + random() * 0.4);
      const blindness = flashBlindness(response < FLASH_FUSE_MS[stage.difficulty] ? round.flashYaw + 110 : 0, round.flashYaw);
      // The UI allows a shot even while blind; waiting for sight is a policy of this bot.
      const liveMs = response + blindness * 1800;
      elapsed += round.delayMs + FLASH_FUSE_MS[stage.difficulty] + Math.min(liveMs, FLASH_ROUND_TIMEOUT_MS);
      if (elapsed <= durationMs && liveMs < FLASH_ROUND_TIMEOUT_MS && isOnFlashTarget(bot.errorPx / width * 100 * (random() * 2 - 1), stage.difficulty)) score++;
    }
  } else {
    const count = stage.mode === 'gridshot' ? Math.max(1, cfg.grid + dc.grid) : 1;
    let targets: PlacedTarget[] = [];
    for (let i = 0; i < count; i++) targets.push(placeTarget(size, targets, width, height, random));
    let pointer = { x: width / 2, y: height / 2 };
    while (elapsed < durationMs) {
      const target = targets[0];
      const tx = target.x / 100 * width, ty = target.y / 100 * height;
      const response = bot.reactionMs * (0.8 + random() * 0.4) + Math.hypot(tx - pointer.x, ty - pointer.y) / bot.pixelsPerMs;
      const ttl = cfg.ttl * dc.ttl;
      elapsed += (stage.mode === 'recovery' ? 700 : 0) + (ttl ? Math.min(ttl, response) : response);
      if (elapsed > durationMs) break;
      const x = tx + (random() * 2 - 1) * bot.errorPx;
      const y = ty + (random() * 2 - 1) * bot.errorPx;
      const hit = (!ttl || response <= ttl) && isTargetHit(x, y, tx, ty, size / 2, false);
      pointer = { x, y };
      // Missed non-expiring targets stay in place, as in the actual game.
      if (hit || ttl && response > ttl) {
        if (hit) score++;
        targets = targets.slice(1);
        targets.push(placeTarget(size, targets, width, height, random));
      }
    }
  }
  return { score, passed: aimCoursePassed(stage, stage.mode, stage.difficulty, score), simulatedMs: durationMs };
}

export function percentile(values: readonly number[], fraction: number): number {
  if (!values.length) throw new RangeError('At least one sample is required');
  if (fraction < 0 || fraction > 1) throw new RangeError('Percentile must be between 0 and 1');
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}
