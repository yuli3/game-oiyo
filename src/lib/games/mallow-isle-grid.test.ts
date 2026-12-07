import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MallowIsleGrid from "../../components/games/MallowIsleGrid";
import { applyIsleTool, createDefaultMallowSave, type IsleActionResult, type IsleTool, type MallowIsleSave } from "./mallow-isle";
import {
  ISLE_GRID_SIZE,
  ISLE_GRID_START,
  isleCellInfo,
  isleCellLabel,
  isleGridKey,
  pressIsleGrid,
  type IsleCell,
} from "./mallow-isle-grid";

const RESULT: Record<IsleActionResult, string> = {
  shaped: "shaped", placed: "placed", erased: "erased", shore: "shore", crowded: "crowded", full: "full", none: "none",
};

/** A keyboard player: holds the island, the focused cell and the selected tool, and presses keys one at a time. */
function keyboardPlayer(locale = "en") {
  let save: MallowIsleSave = createDefaultMallowSave();
  let cell: IsleCell = { ...ISLE_GRID_START };
  let tool: IsleTool | null = null;
  let moves = 0;
  const said: string[] = [];
  // The same act the scene passes: the chosen tool becomes the selected one, then applyIsleTool runs.
  const act = (use: IsleTool, x: number, z: number) => {
    tool = use;
    const outcome = applyIsleTool(save, use, x, z, `k${moves++}`);
    save = outcome.save;
    return outcome;
  };
  return {
    press(key: string) {
      const out = pressIsleGrid(key, cell, tool, act, locale, (r) => RESULT[r]);
      if (out.handled && out.move) cell = out.move;
      if (out.handled && out.announce) said.push(out.announce);
      return out;
    },
    select(next: IsleTool) {
      tool = next;
    },
    get save() { return save; },
    get cell() { return cell; },
    said,
  };
}

describe("mallow isle keyboard grid", () => {
  it("moves the focused cell with the arrow keys and stops at the edges", () => {
    const start = { row: 0, col: 0 };
    expect(isleGridKey("ArrowUp", start)).toEqual({ type: "move", row: 0, col: 0 });
    expect(isleGridKey("ArrowLeft", start)).toEqual({ type: "move", row: 0, col: 0 });
    expect(isleGridKey("ArrowDown", start)).toEqual({ type: "move", row: 1, col: 0 });
    expect(isleGridKey("ArrowRight", start)).toEqual({ type: "move", row: 0, col: 1 });
    expect(isleGridKey("End", start)).toEqual({ type: "move", row: 0, col: ISLE_GRID_SIZE - 1 });
    expect(isleGridKey("Enter", start)).toEqual({ type: "apply", tool: null });
    expect(isleGridKey(" ", start)).toEqual({ type: "apply", tool: null });
    expect(isleGridKey("+", start)).toEqual({ type: "apply", tool: "raise" });
    expect(isleGridKey("T", start)).toEqual({ type: "apply", tool: "tree" });
    expect(isleGridKey("Delete", start)).toEqual({ type: "apply", tool: "erase" });
    expect(isleGridKey("q", start)).toBeNull();
  });

  it("lets a keyboard player raise, lower, place and erase on one cell", () => {
    const player = keyboardPlayer();
    // Two cells right of the middle: open grass, nothing on it.
    player.press("ArrowRight");
    player.press("ArrowRight");
    expect(player.cell).toEqual({ row: 6, col: 8 });
    const { row, col } = player.cell;
    const before = isleCellInfo(player.save, row, col);
    expect(before.object).toBeNull();
    expect(before.terrain).not.toBe("sea");

    // Enter before any tool asks for one and changes nothing.
    player.press("Enter");
    expect(player.said.at(-1)).toMatch(/Pick a tool/);

    player.press("+");
    const raised = isleCellInfo(player.save, row, col).height;
    expect(raised).toBeGreaterThan(before.height);
    expect(player.said.at(-1)).toMatch(/^shaped\. Row 7, column 9: /);

    // Enter repeats the selected tool (raise), then "-" lowers.
    player.press("Enter");
    const raisedTwice = isleCellInfo(player.save, row, col).height;
    expect(raisedTwice).toBeGreaterThan(raised);
    player.press("-");
    const lowered = isleCellInfo(player.save, row, col).height;
    expect(lowered).toBeLessThan(raisedTwice);
    player.press("-");
    expect(isleCellInfo(player.save, row, col).height).toBeLessThan(lowered);

    player.press("t");
    expect(isleCellInfo(player.save, row, col).object).toBe("tree");
    expect(player.said.at(-1)).toMatch(/^placed\. .*tree$/);

    player.press("Delete");
    expect(isleCellInfo(player.save, row, col).object).toBeNull();
    expect(player.said.at(-1)).toMatch(/^erased\. .*empty$/);
    player.press("Delete");
    expect(player.said.at(-1)).toMatch(/^Nothing to tidy here/);

    expect(player.save.sculpted).toBe(4); // +, Enter, -, -
  });

  it("names the height, ground and object of a cell in all six languages", () => {
    const save = createDefaultMallowSave();
    // The welcome tree sits at (-5.6, 2.5); cell row 7, col 3 (0-based) is the point (-6, 2), 0.64 m away.
    const { row, col } = { row: 7, col: 3 };
    expect(isleCellInfo(save, row, col).object).toBe("tree");
    expect(isleCellLabel("ko", save, row, col)).toMatch(/^8행 4열: 풀밭|^8행 4열: 언덕/);
    expect(isleCellLabel("ko", save, row, col)).toContain("나무");
    expect(isleCellLabel("en", save, row, col)).toMatch(/^Row 8, column 4: .*height \d\.\d, tree$/);
    expect(isleCellLabel("ja", save, row, col)).toContain("木");
    expect(isleCellLabel("zh", save, row, col)).toContain("树");
    expect(isleCellLabel("fr", save, row, col)).toContain("arbre");
    expect(isleCellLabel("es", save, row, col)).toContain("árbol");
    expect(isleCellLabel("en", save, 0, 0)).toBe("Row 1, column 1: sea, empty");
  });

  it("renders a hidden role=grid with one focusable cell and a live result line", () => {
    const html = renderToStaticMarkup(createElement(MallowIsleGrid, {
      locale: "ko",
      save: createDefaultMallowSave(),
      tool: null,
      focus: ISLE_GRID_START,
      onFocusCell: () => {},
      act: () => null,
      resultText: () => "",
    }));
    expect(html).toMatch(/^<div class="sr-only"/);
    expect(html).toContain('role="grid"');
    expect(html).toContain('aria-label="섬 지도"');
    expect(html.match(/role="row"/g)).toHaveLength(ISLE_GRID_SIZE);
    expect(html.match(/role="gridcell"/g)).toHaveLength(ISLE_GRID_SIZE * ISLE_GRID_SIZE);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toMatch(/tabindex="0" aria-label="7행 7열: [^"]+" data-isle-cell="6-6"/);
    expect(html).toContain('aria-live="polite"');
  });
});
