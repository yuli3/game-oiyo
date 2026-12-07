/// <reference lib="webworker" />

import { solveFreeCell } from "../lib/games/freecell-solver";
import type { FreeCellSolveRequest, FreeCellSolveResponse } from "../lib/games/freecell-solver-protocol";

// Solves FreeCell positions off the main thread: proves a fresh deal winnable,
// finds the next move for a hint, and spots a position that can no longer be won.
self.onmessage = (event: MessageEvent<FreeCellSolveRequest>) => {
  const request = event.data;
  if (request?.type !== "solve") return;
  const result = solveFreeCell(request.state, { maxNodes: request.maxNodes });
  const response: FreeCellSolveResponse = {
    type: "result",
    requestId: request.requestId,
    purpose: request.purpose,
    status: result.solved ? "winnable" : result.reason === "unsolvable" ? "lost" : "unknown",
    next: result.solved ? result.moves.find((move) => !move.auto) ?? null : null,
    playerMoves: result.solved ? result.moves.filter((move) => !move.auto).length : null,
  };
  self.postMessage(response);
};

export {};
