// WHY 2026-12-19: Cloudflare Durable Objects(tile-rummy-authority.ts)의 실시간 방 스냅샷을
// TileRummy.tsx 친구 대전 패널에서 안전하게 읽고, 턴 판별·타일 정렬·선택 검증을
// 순수 함수로 분리해 단위 테스트 가능하게 유지해요.

export type LiveRummyColor = "red" | "blue" | "amber" | "ink" | "joker";

export interface LiveRummyTile {
  id: number;
  color: LiveRummyColor;
  value: number;
}

export interface LiveTileRummyState {
  bag: LiveRummyTile[];
  table: LiveRummyTile[][];
  racks: Record<string, LiveRummyTile[]>;
  opened: Record<string, boolean>;
  seats: string[];
  turnIndex: number;
  winner: string | "draw" | null;
}

const COLOR_ORDER: Record<LiveRummyColor, number> = {
  red: 0,
  amber: 1,
  blue: 2,
  ink: 3,
  joker: 4,
};

export function isLiveTileRummyState(value: unknown): value is LiveTileRummyState {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<LiveTileRummyState>;
  return (
    Array.isArray(s.bag) &&
    Array.isArray(s.table) &&
    Array.isArray(s.seats) &&
    typeof s.turnIndex === "number" &&
    Boolean(s.racks && typeof s.racks === "object")
  );
}

export function activeLiveSeat(state: LiveTileRummyState): string | null {
  return state.seats[state.turnIndex] ?? null;
}

export function isMyLiveTurn(state: LiveTileRummyState, seatId: string | null): boolean {
  if (!seatId || state.winner !== null) return false;
  return activeLiveSeat(state) === seatId;
}

export function sortLiveRack(tiles: readonly LiveRummyTile[]): LiveRummyTile[] {
  return [...tiles].sort((a, b) => {
    const colorDiff = COLOR_ORDER[a.color] - COLOR_ORDER[b.color];
    if (colorDiff !== 0) return colorDiff;
    if (a.value !== b.value) return a.value - b.value;
    return a.id - b.id;
  });
}

export function formatLiveTileLabel(tile: LiveRummyTile): string {
  if (tile.color === "joker") return "★";
  const prefix = tile.color === "red" ? "R" : tile.color === "blue" ? "B" : tile.color === "amber" ? "A" : "K";
  return `${prefix}${tile.value}`;
}

export function buildLivePlayAction(selectedIds: readonly number[]): { type: "play"; melds: number[][] } | null {
  const unique = Array.from(new Set(selectedIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length < 3) return null;
  return { type: "play", melds: [unique] };
}
