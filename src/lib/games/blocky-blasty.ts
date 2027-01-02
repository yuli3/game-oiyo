import { BB, BB_SHAPES } from "./blocky-blasty-config";

export type BBMode = "free" | "daily" | "duel";
export type BBPiece = { shape: number; color: number };
export type BBMove = { slot: number; x: number; y: number };
export type BBState = {
  seed: number;
  mode: BBMode;
  rng: number;
  bag: number[];
  board: number[];
  hand: (BBPiece | null)[];
  score: number;
  combo: number;
  lines: number;
  moves: BBMove[];
  over: boolean;
};
export type BBPlaced = {
  state: BBState;
  cleared: number[];
  lines: number;
  gained: number;
  perfect: boolean;
};

export function bbNext(seed: number): number {
  let s = seed >>> 0;
  s ^= s << 13;
  s ^= s >>> 17;
  s ^= s << 5;
  return s >>> 0;
}
export function bbDay(now: Date): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}
export function bbSeed(day: string): number {
  let s = 2166136261;
  for (const c of `blocky-blasty:v1:${day}`)
    s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return s >>> 0 || 1;
}
export function validSeed(seed: unknown): seed is number {
  return (
    typeof seed === "number" &&
    Number.isInteger(seed) &&
    seed > 0 &&
    seed <= 0xffffffff
  );
}
function deal(state: BBState): void {
  state.hand = Array.from({ length: BB.handSize }, () => {
    if (!state.bag.length) {
      state.bag = BB_SHAPES.map((_, i) => i);
      for (let i = state.bag.length - 1; i > 0; i--) {
        state.rng = bbNext(state.rng);
        const j = state.rng % (i + 1);
        [state.bag[i], state.bag[j]] = [state.bag[j], state.bag[i]];
      }
    }
    state.rng = bbNext(state.rng);
    return {
      shape: state.bag.pop()!,
      color: 1 + (state.rng % BB.palette.length),
    };
  });
}
// 2027-01-02 optional journey forecast uses the real dealer on a copy; competitive state is untouched.
export function bbPeekNext(state: BBState): BBPiece[] {
  const copy = { ...state, bag: [...state.bag], hand: [...state.hand] };
  deal(copy);
  return copy.hand.filter((piece): piece is BBPiece => piece !== null);
}
export function createBB(seed: number, mode: BBMode = "free"): BBState {
  if (!validSeed(seed)) throw new Error("Invalid seed");
  const state: BBState = {
    seed,
    mode,
    rng: seed,
    bag: [],
    board: Array(64).fill(0),
    hand: [],
    score: 0,
    combo: 0,
    lines: 0,
    moves: [],
    over: false,
  };
  deal(state);
  return state;
}
export function bbCanPlace(
  board: readonly number[],
  piece: BBPiece,
  x: number,
  y: number,
): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    BB_SHAPES[piece.shape].every(([dx, dy]) => {
      const xx = x + dx,
        yy = y + dy;
      return xx >= 0 && yy >= 0 && xx < 8 && yy < 8 && board[yy * 8 + xx] === 0;
    })
  );
}
export function bbLegal(state: BBState): BBMove[] {
  if (state.over) return [];
  const out: BBMove[] = [];
  state.hand.forEach((p, slot) => {
    if (p)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++)
          if (bbCanPlace(state.board, p, x, y)) out.push({ slot, x, y });
  });
  return out;
}
export function bbPlace(previous: BBState, move: BBMove): BBPlaced | null {
  if (
    previous.over ||
    !Number.isInteger(move.slot) ||
    move.slot < 0 ||
    move.slot >= 3
  )
    return null;
  const piece = previous.hand[move.slot];
  if (!piece || !bbCanPlace(previous.board, piece, move.x, move.y)) return null;
  const state: BBState = {
    ...previous,
    board: [...previous.board],
    hand: [...previous.hand],
    bag: [...previous.bag],
    moves: [...previous.moves, { ...move }],
  };
  for (const [dx, dy] of BB_SHAPES[piece.shape])
    state.board[(move.y + dy) * 8 + move.x + dx] = piece.color;
  const rows: number[] = [],
    cols: number[] = [];
  for (let i = 0; i < 8; i++) {
    if (
      Array.from({ length: 8 }, (_, j) => state.board[i * 8 + j]).every(Boolean)
    )
      rows.push(i);
    if (
      Array.from({ length: 8 }, (_, j) => state.board[j * 8 + i]).every(Boolean)
    )
      cols.push(i);
  }
  const cleared: number[] = [];
  for (let i = 0; i < 64; i++)
    if (rows.includes(Math.floor(i / 8)) || cols.includes(i % 8))
      cleared.push(i);
  for (const i of cleared) state.board[i] = 0;
  const lines = rows.length + cols.length;
  state.combo = lines ? previous.combo + 1 : 0;
  const perfect = lines > 0 && state.board.every((v) => v === 0);
  const gained =
    BB_SHAPES[piece.shape].length * BB.cellPoints +
    lines * BB.linePoints * Math.min(state.combo, 8) +
    (rows.length && cols.length ? BB.crossBonus : 0) +
    (perfect ? BB.perfectBonus : 0);
  state.score += gained;
  state.lines += lines;
  state.hand[move.slot] = null;
  if (state.hand.every((p) => p === null)) deal(state);
  state.over =
    state.moves.length >=
      (state.mode === "free" ? BB.maxReplay : BB.duelMoves) ||
    bbLegal(state).length === 0;
  return { state, cleared, lines, gained, perfect };
}
export function bbParseMoves(
  input: unknown,
  limit: number = BB.maxReplay,
): BBMove[] | null {
  if (!Array.isArray(input) || input.length > limit) return null;
  const moves: BBMove[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const { slot, x, y } = raw;
    if (
      ![slot, x, y].every(Number.isInteger) ||
      slot < 0 ||
      slot > 2 ||
      x < 0 ||
      x > 7 ||
      y < 0 ||
      y > 7
    )
      return null;
    moves.push({ slot, x, y });
  }
  return moves;
}
export function bbReplay(
  seed: number,
  mode: BBMode,
  input: unknown,
): BBState | null {
  if (!validSeed(seed)) return null;
  const moves = bbParseMoves(
    input,
    mode === "free" ? BB.maxReplay : BB.duelMoves,
  );
  if (!moves) return null;
  let state = createBB(seed, mode);
  for (const move of moves) {
    const result = bbPlace(state, move);
    if (!result) return null;
    state = result.state;
  }
  return state;
}
// Practice opponent only. It never enters a public board and is labelled as a bot.
export function bbBot(
  seed: number,
  maxMoves: number = BB.duelMoves,
  skill: "novice" | "careful" = "careful",
): BBState {
  let s = createBB(seed, "duel");
  while (!s.over && s.moves.length < maxMoves) {
    const legal = bbLegal(s);
    let best: BBState | null = null,
      quality = -Infinity;
    for (const m of skill === "novice"
      ? legal.slice(
          s.rng % Math.max(1, legal.length - 1),
          (s.rng % Math.max(1, legal.length - 1)) + 1,
        )
      : legal) {
      const n = bbPlace(s, m)!.state;
      let holes = 0,
        edges = 0;
      for (let i = 0; i < 64; i++)
        if (!n.board[i]) {
          const x = i % 8,
            y = Math.floor(i / 8);
          const neighbours = [
            x > 0 ? i - 1 : -1,
            x < 7 ? i + 1 : -1,
            y > 0 ? i - 8 : -1,
            y < 7 ? i + 8 : -1,
          ];
          if (neighbours.every((j) => j < 0 || n.board[j] > 0)) holes++;
        } else edges += i % 8 === 0 || i % 8 === 7 || i < 8 || i >= 56 ? 1 : 0;
      const q =
        (n.score - s.score) * 3 -
        holes * 75 +
        edges * 2 -
        n.board.filter(Boolean).length;
      if (q > quality) {
        best = n;
        quality = q;
      }
    }
    if (!best) break;
    s = best;
  }
  return s;
}

export type BBChallenge = { version: 1; seed: number; moves: BBMove[] };
export function bbChallenge(input: unknown): BBChallenge | null {
  if (!input || typeof input !== "object") return null;
  const c = input as Partial<BBChallenge>;
  if (c.version !== 1 || !validSeed(c.seed)) return null;
  const moves = bbParseMoves(c.moves, BB.duelMoves);
  if (!moves?.length || !bbReplay(c.seed, "duel", moves)) return null;
  return { version: 1, seed: c.seed, moves };
}

export function runBBMonteCarloAudit(trials = 24) {
  return (["novice", "careful"] as const).map((skill) => {
    let turns = 0,
      score = 0,
      lines = 0,
      invalid = 0;
    for (let seed = 1; seed <= trials; seed++) {
      const run = bbBot(seed, BB.duelMoves, skill);
      turns += run.moves.length;
      score += run.score;
      lines += run.lines;
      const replay = bbReplay(seed, "duel", run.moves);
      if (!replay || !run.over || replay.score !== run.score) invalid++;
    }
    return {
      skill,
      trials,
      meanMoves: turns / trials,
      meanScore: score / trials,
      meanLines: lines / trials,
      invalid,
    };
  });
}
