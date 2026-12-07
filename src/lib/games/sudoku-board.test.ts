import { describe, expect, it } from "vitest";
import { sudokuBoardLayout, sudokuCellAt, sudokuCellOrigin, sudokuCompletedUnits, SUDOKU_UNIT_CELLS } from "./sudoku-board";

describe("sudoku board geometry", () => {
  it("hits every cell at its centre and nothing on the paper margin", () => {
    for (const size of [300, 327, 576]) {
      const layout = sudokuBoardLayout(size);
      for (let cell = 0; cell < 81; cell++) {
        const o = sudokuCellOrigin(layout, cell);
        expect(sudokuCellAt(layout, o.x + layout.cell / 2, o.y + layout.cell / 2)).toBe(cell);
      }
      expect(sudokuCellAt(layout, 1, 1)).toBeNull();
      expect(sudokuCellAt(layout, size - 1, size / 2)).toBeNull();
    }
  });

  it("a phone-width board keeps cells at least 34 px (the keypad is the 44 px target)", () => {
    expect(sudokuBoardLayout(327).cell).toBeGreaterThan(34);
  });

  it("finds the units a write completes", () => {
    expect(SUDOKU_UNIT_CELLS).toHaveLength(27);
    const values = Array<number | null>(81).fill(null);
    [1, 2, 3, 4, 5, 6, 7, 8].forEach((d, c) => { values[c] = d; });
    expect(sudokuCompletedUnits(values, 0)).toEqual([]);
    values[8] = 9;
    expect(sudokuCompletedUnits(values, 8)).toEqual([SUDOKU_UNIT_CELLS[0]]);
    values[8] = 8;
    expect(sudokuCompletedUnits(values, 8)).toEqual([]);
  });
});
