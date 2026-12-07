// Sudoku board geometry for the canvas board (2026-12-07). Pure, so the hit test is tested
// without a browser.

export interface SudokuBoardLayout {
  size: number;
  /** Paper margin around the grid. */
  margin: number;
  cell: number;
  thin: number;
  thick: number;
}

export function sudokuBoardLayout(size: number): SudokuBoardLayout {
  const margin = Math.max(4, Math.round(size * 0.022));
  const cell = (size - margin * 2) / 9;
  return { size, margin, cell, thin: Math.max(1, size / 420), thick: Math.max(2, size / 150) };
}

/** Top-left corner of a cell (0-80). */
export function sudokuCellOrigin(layout: SudokuBoardLayout, cell: number): { x: number; y: number } {
  return { x: layout.margin + (cell % 9) * layout.cell, y: layout.margin + Math.floor(cell / 9) * layout.cell };
}

/** The cell under a point, or null on the paper margin or outside. */
export function sudokuCellAt(layout: SudokuBoardLayout, x: number, y: number): number | null {
  const c = Math.floor((x - layout.margin) / layout.cell);
  const r = Math.floor((y - layout.margin) / layout.cell);
  if (c < 0 || c > 8 || r < 0 || r > 8) return null;
  return r * 9 + c;
}

/** The 27 units as cell lists: rows 0-8, columns 9-17, boxes 18-26. */
export const SUDOKU_UNIT_CELLS: number[][] = [
  ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, b) => {
    const r0 = Math.floor(b / 3) * 3;
    const c0 = (b % 3) * 3;
    return [0, 1, 2].flatMap((dr) => [0, 1, 2].map((dc) => (r0 + dr) * 9 + c0 + dc));
  }),
];

/**
 * The units a newly written digit completes: every unit through `cell` whose nine cells now hold
 * the nine digits. `values` is the board after the write (0 or null = empty).
 */
export function sudokuCompletedUnits(values: ReadonlyArray<number | null>, cell: number): number[][] {
  return SUDOKU_UNIT_CELLS.filter((cells) => cells.includes(cell)).filter((cells) => {
    let seen = 0;
    for (const i of cells) {
      const v = values[i];
      if (!v) return false;
      seen |= 1 << v;
    }
    return seen === 0b1111111110;
  });
}
