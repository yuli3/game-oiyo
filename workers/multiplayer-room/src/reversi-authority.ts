/**
 * Authoritative Reversi (Othello) rules for the Cloudflare Durable Objects multiplayer room.
 * Pure, self-contained state transition function matching `connect-four-authority.ts` so
 * `RoomDurableObject` / `createLocalRoomEmulator` can enforce every move server-side.
 */
export type ReversiCell = 0 | 1 | 2;

export const REVERSI_SIZE = 8;

const DIRS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

export type ReversiRoomState = {
  board: ReversiCell[]; // length 64, 0=empty, 1=black, 2=white
  turn: 1 | 2;
  winner: 1 | 2 | "draw" | null;
  seatMark: Record<string, 1 | 2>;
  lastMove: number | null;
  passedBy: 1 | 2 | null;
};

export function createReversiState(): ReversiRoomState {
  const board = new Array<ReversiCell>(REVERSI_SIZE * REVERSI_SIZE).fill(0);
  board[27] = 2;
  board[28] = 1;
  board[35] = 1;
  board[36] = 2;
  return {
    board,
    turn: 1,
    winner: null,
    seatMark: {},
    lastMove: null,
    passedBy: null,
  };
}

export function flipsForMove(board: readonly ReversiCell[], index: number, mark: 1 | 2): number[] {
  if (!Number.isInteger(index) || index < 0 || index >= 64 || board[index] !== 0) return [];
  const opp: 1 | 2 = mark === 1 ? 2 : 1;
  const x = index % REVERSI_SIZE;
  const y = Math.floor(index / REVERSI_SIZE);
  const flips: number[] = [];

  for (const [dx, dy] of DIRS) {
    const line: number[] = [];
    let nx = x + dx;
    let ny = y + dy;
    while (nx >= 0 && nx < REVERSI_SIZE && ny >= 0 && ny < REVERSI_SIZE) {
      const idx = ny * REVERSI_SIZE + nx;
      const cell = board[idx];
      if (cell === opp) {
        line.push(idx);
      } else {
        if (cell === mark && line.length > 0) flips.push(...line);
        break;
      }
      nx += dx;
      ny += dy;
    }
  }
  return flips;
}

export function legalMovesFor(board: readonly ReversiCell[], mark: 1 | 2): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 64; i++) {
    if (board[i] === 0 && flipsForMove(board, i, mark).length > 0) moves.push(i);
  }
  return moves;
}

function markForSeat(seatId: string): 1 | 2 | null {
  const match = /^seat-([1-9]\d*)$/.exec(seatId);
  if (!match) return null;
  const n = Number(match[1]);
  if (n === 1) return 1;
  if (n === 2) return 2;
  return null;
}

export function applyReversiAction(
  state: ReversiRoomState,
  action: Record<string, unknown>,
  seatId: string,
): ReversiRoomState | null {
  if (state.winner !== null) return null;

  let mark = state.seatMark[seatId];
  const seatMark = { ...state.seatMark };
  if (mark === undefined) {
    const derived = markForSeat(seatId);
    if (derived === null) return null;
    mark = derived;
    seatMark[seatId] = mark;
  }
  if (mark !== state.turn) return null;

  const index = action.index;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= 64) return null;
  const flips = flipsForMove(state.board, index, mark);
  if (flips.length === 0) return null;

  const board = state.board.slice();
  board[index] = mark;
  for (const f of flips) board[f] = mark;

  const opponent: 1 | 2 = mark === 1 ? 2 : 1;
  const oppMoves = legalMovesFor(board, opponent);
  if (oppMoves.length > 0) {
    return { board, turn: opponent, winner: null, seatMark, lastMove: index, passedBy: null };
  }

  const selfMoves = legalMovesFor(board, mark);
  if (selfMoves.length > 0) {
    return { board, turn: mark, winner: null, seatMark, lastMove: index, passedBy: opponent };
  }

  let black = 0;
  let white = 0;
  for (const cell of board) {
    if (cell === 1) black++;
    else if (cell === 2) white++;
  }
  const winner: 1 | 2 | "draw" = black > white ? 1 : white > black ? 2 : "draw";
  return { board, turn: opponent, winner, seatMark, lastMove: index, passedBy: null };
}
