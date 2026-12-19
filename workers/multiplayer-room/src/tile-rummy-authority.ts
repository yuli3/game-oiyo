/**
 * Authoritative 2–4 player Tile Rummy (Rummikub) rules for Cloudflare Durable Objects.
 * Self-contained pure transition function matching `connect-four-authority.ts` and
 * `reversi-authority.ts`.
 */
export type RummyColor = "red" | "blue" | "amber" | "ink";

export type RummyTile = {
  id: number;
  color: RummyColor | "joker";
  value: number; // 1..13, 0 for joker
};

export type TileRummyRoomState = {
  bag: RummyTile[];
  table: RummyTile[][];
  racks: Record<string, RummyTile[]>;
  opened: Record<string, boolean>; // true once seat completed >= 30pt initial meld
  seats: string[]; // seat-1..seat-4
  turnIndex: number;
  winner: string | "draw" | null;
};

const COLORS: readonly RummyColor[] = ["red", "blue", "amber", "ink"];

export function createFullDeck(): RummyTile[] {
  const deck: RummyTile[] = [];
  let id = 1;
  for (let copy = 0; copy < 2; copy++) {
    for (const color of COLORS) {
      for (let value = 1; value <= 13; value++) {
        deck.push({ id: id++, color, value });
      }
    }
  }
  deck.push({ id: id++, color: "joker", value: 0 });
  deck.push({ id: id++, color: "joker", value: 0 });
  return deck;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTileRummyState(playerCount = 2, seed = 20261219): TileRummyRoomState {
  const count = Math.max(2, Math.min(4, Math.floor(playerCount)));
  const bag = createFullDeck();
  const rng = mulberry32(seed);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  const seats: string[] = [];
  const racks: Record<string, RummyTile[]> = {};
  const opened: Record<string, boolean> = {};
  for (let s = 1; s <= count; s++) {
    const seatId = `seat-${s}`;
    seats.push(seatId);
    racks[seatId] = bag.splice(0, 14);
    opened[seatId] = false;
  }
  return { bag, table: [], racks, opened, seats, turnIndex: 0, winner: null };
}

export function isValidMeld(tiles: readonly RummyTile[]): boolean {
  if (tiles.length < 3) return false;
  const normals = tiles.filter((t) => t.color !== "joker");
  const jokers = tiles.length - normals.length;
  if (normals.length === 0) return true;

  // Group check: 3 or 4 tiles, same value, all distinct colors
  if (tiles.length <= 4) {
    const v = normals[0].value;
    const sameValue = normals.every((t) => t.value === v);
    const uniqueColors = new Set(normals.map((t) => t.color)).size === normals.length;
    if (sameValue && uniqueColors) return true;
  }

  // Run check: same color, strictly increasing values with gaps fillable by jokers
  const c = normals[0].color;
  if (!normals.every((t) => t.color === c)) return false;
  const vals = normals.map((t) => t.value).sort((a, b) => a - b);
  for (let i = 1; i < vals.length; i++) {
    if (vals[i] === vals[i - 1]) return false;
  }
  const span = vals[vals.length - 1] - vals[0] + 1;
  if (span > tiles.length) return false;
  const needed = span - normals.length;
  if (needed > jokers) return false;
  const remainingJokers = jokers - needed;
  const minStart = vals[0] - remainingJokers;
  const maxEnd = vals[vals.length - 1] + remainingJokers;
  return minStart >= 1 || maxEnd <= 13;
}

export function meldPoints(tiles: readonly RummyTile[]): number {
  if (!isValidMeld(tiles)) return 0;
  const normals = tiles.filter((t) => t.color !== "joker");
  if (normals.length === 0) return tiles.length * 30;
  const isGroup = tiles.length <= 4 && normals.every((t) => t.value === normals[0].value) && new Set(normals.map((t) => t.color)).size === normals.length;
  if (isGroup) return normals[0].value * tiles.length;
  const vals = normals.map((t) => t.value).sort((a, b) => a - b);
  let start = vals[0];
  if (start + tiles.length - 1 > 13) start = 13 - tiles.length + 1;
  let sum = 0;
  for (let i = 0; i < tiles.length; i++) sum += start + i;
  return sum;
}

export function applyTileRummyAction(
  state: TileRummyRoomState,
  action: Record<string, unknown>,
  seatId: string,
): TileRummyRoomState | null {
  if (state.winner !== null) return null;
  const activeSeat = state.seats[state.turnIndex];
  if (seatId !== activeSeat) return null;

  const nextTurn = (state.turnIndex + 1) % state.seats.length;

  if (action.type === "draw") {
    const bag = state.bag.slice();
    const rack = state.racks[seatId].slice();
    if (bag.length > 0) {
      rack.push(bag.shift()!);
    }
    return {
      ...state,
      bag,
      racks: { ...state.racks, [seatId]: rack },
      turnIndex: nextTurn,
      winner: bag.length === 0 ? "draw" : null,
    };
  }

  if (action.type === "play") {
    const rawMelds = action.melds;
    if (!Array.isArray(rawMelds) || rawMelds.length === 0) return null;

    const rackById = new Map(state.racks[seatId].map((t) => [t.id, t]));
    const usedIds = new Set<number>();
    const playedMelds: RummyTile[][] = [];
    let totalPoints = 0;

    for (const rawIds of rawMelds) {
      if (!Array.isArray(rawIds) || rawIds.length < 3) return null;
      const meld: RummyTile[] = [];
      for (const id of rawIds) {
        if (typeof id !== "number" || usedIds.has(id) || !rackById.has(id)) return null;
        usedIds.add(id);
        meld.push(rackById.get(id)!);
      }
      if (!isValidMeld(meld)) return null;
      totalPoints += meldPoints(meld);
      playedMelds.push(meld);
    }

    if (!state.opened[seatId] && totalPoints < 30) return null;

    const nextRack = state.racks[seatId].filter((t) => !usedIds.has(t.id));
    return {
      ...state,
      table: [...state.table, ...playedMelds],
      racks: { ...state.racks, [seatId]: nextRack },
      opened: { ...state.opened, [seatId]: true },
      turnIndex: nextTurn,
      winner: nextRack.length === 0 ? seatId : null,
    };
  }

  return null;
}
