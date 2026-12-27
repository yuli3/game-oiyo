import type { ChessTableState } from "../../lib/games/chess-table";
import ChessBoard3D from "./ChessBoard3D";

export default function ChessTableScene({
  table,
  onPick,
}: {
  table: ChessTableState;
  label: (row: number, column: number) => string;
  onPick: (square: [number, number]) => void;
}) {
  return (
    <ChessBoard3D
      board={table.position.board}
      flipped={false}
      selected={table.selected}
      targets={[]}
      lastMove={null}
      moveSerial={table.history.length}
      checkKing={null}
      mate={table.end === "checkmate"}
      reducedMotion={false}
      onSquareClick={(r, c) => onPick([r, c])}
    />
  );
}
