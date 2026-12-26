/**
 * Fresh boards on every play (세운 2026-12-26: "계속 랜덤하게, 점점 어렵게").
 *
 * Stage games keep their hand-tuned difficulty curve (stage 1 easy, last stage hard), but the
 * layout of each stage is rolled again every time it starts, so no two plays are the same.
 * A stage builder takes `(stage, variant)`; variant 0 is the original fixed board (tests and
 * legacy records), any other variant mixes into the stage's own seed.
 */

/** A new non-zero variant for one play of one stage. */
export function freshVariant(): number {
  let v = 0;
  try {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    v = buf[0];
  } catch {
    v = Math.floor(Math.random() * 0xffffffff);
  }
  return v >>> 0 || 1;
}

/** The stage's own seed, unchanged for variant 0, otherwise scrambled with the variant. */
export function mixSeed(base: number, variant: number): number {
  if (!variant) return base >>> 0;
  let h = (base ^ Math.imul(variant >>> 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  // keep the result in the small positive range most stage seeds use (some builders multiply it)
  return (h % 2_000_000) + 1;
}

/** Variants a test can sweep to prove random boards stay clearable. */
export function sampleVariants(count: number, salt = 1): number[] {
  const out: number[] = [];
  let x = (salt * 2654435761) >>> 0 || 1;
  for (let i = 0; i < count; i++) {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    out.push(x || 1);
  }
  return out;
}

/**
 * For a builder whose random boards need an extra fairness check: variant 0 builds the original
 * board; any other variant tries a few re-rolls and keeps the first one `fair` accepts, falling
 * back to the original board (always fair) when none does.
 */
export function rollFair<T>(variant: number, build: (variant: number) => T, fair: (board: T) => boolean, tries = 6): T {
  if (!variant) return build(0);
  for (let k = 0; k < tries; k++) {
    const v = (variant + Math.imul(k, 0x9e3779b1)) >>> 0 || 1;
    try {
      const board = build(v);
      if (fair(board)) return board;
    } catch {
      // that roll had no fair layout: try the next one
    }
  }
  return build(0);
}

/** A fresh board for one play; if the builder can't find a fair layout it gives the original. */
export function rollStage<T>(build: (stage: number, variant: number) => T, stage: number, variant = freshVariant()): T {
  try {
    return build(stage, variant);
  } catch {
    return build(stage, 0);
  }
}

/**
 * For games whose boards are baked ahead: picks the original board (0) or one of the turned boards that were
 * checked to be as fair as it (`ok`), evenly from a roll.
 */
export function pickVariant(ok: readonly number[], roll = freshVariant()): number {
  const pool = [0, ...ok];
  return pool[(roll >>> 0) % pool.length];
}

/**
 * A hand-drawn grid turned for a replay: bit 1 mirrors left-right, bit 2 flips top-bottom. `swapH` / `swapV`
 * are pairs of tile letters that trade places under each flip (arrows, diagonal mirrors), e.g. "<>mn".
 */
export function flipGrid(rows: readonly string[], variant: number, swapH = "", swapV = ""): string[] {
  const swap = (ch: string, pairs: string) => {
    const k = pairs.indexOf(ch);
    return k < 0 ? ch : pairs[k ^ 1];
  };
  let out = [...rows];
  if (variant & 1) out = out.map((r) => [...r].reverse().map((ch) => swap(ch, swapH)).join(""));
  if (variant & 2) out = [...out].reverse().map((r) => [...r].map((ch) => swap(ch, swapV)).join(""));
  return out;
}

/**
 * A cell of a square `size`×`size` board (row-major index) turned for a replay: bit 4 swaps the axes, bit 1
 * mirrors left-right, bit 2 mirrors top-bottom, so the eight values cover every turn and mirror.
 */
export function turnCell(cell: number, size: number, variant: number): number {
  let x = cell % size;
  let y = Math.floor(cell / size);
  if (variant & 4) [x, y] = [y, x];
  if (variant & 1) x = size - 1 - x;
  if (variant & 2) y = size - 1 - y;
  return y * size + x;
}

/** A step (dx, dy) turned the same way as `turnCell`. */
export function turnStep(dx: number, dy: number, variant: number): [number, number] {
  if (variant & 4) [dx, dy] = [dy, dx];
  if (variant & 1) dx = -dx;
  if (variant & 2) dy = -dy;
  return [dx, dy];
}

/**
 * A gentle per-replay wobble for a tuning number (stage-variety): 1 for variant 0, otherwise a factor in
 * [1 − pct, 1 + pct], fixed by stage, variant and `key` (so each number wobbles on its own).
 */
export function wobble(stage: number, variant: number, key: number, pct: number): number {
  if (!variant) return 1;
  return 1 + ((mixSeed(stage * 31 + key, variant) % 2001) / 1000 - 1) * pct;
}
