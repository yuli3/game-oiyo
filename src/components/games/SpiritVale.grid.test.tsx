import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { generateTallGrassZones, generateTrees } from "../../lib/games/spirit-vale";
import { buildValleyGrid, cellOf } from "../../lib/games/spirit-vale-grid";
import { ValleyGrid } from "./SpiritVale";

function grid(seed: number) {
  const zones = generateTallGrassZones(seed);
  return buildValleyGrid(zones, generateTrees(seed, zones));
}

describe("SpiritVale hidden valley grid", () => {
  it("renders a visually hidden role=grid with one focusable cell, the wanderer's, labelled in the page language", () => {
    const html = renderToString(<ValleyGrid grid={grid(7)} here={cellOf({ x: 0, z: 0 })} locale="ko" />);
    expect(html).toContain('role="grid"');
    expect(html).toContain('class="sr-only"');
    expect(html).not.toContain("display:none");
    expect(html.match(/role="row"/g)).toHaveLength(15);
    expect(html.match(/role="gridcell"/g)).toHaveLength(225);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-label="8행 8열, 출발 빈터, 지금 여기"/);
    expect(html).toContain("수풀");
    expect(html).toContain("골짜기 가장자리, 갈 수 없어요");
  });

  it("labels cells in English on the English page", () => {
    const html = renderToString(<ValleyGrid grid={grid(7)} here={cellOf({ x: 0, z: 0 })} locale="en" />);
    expect(html).toContain("row 8, column 8, starting clearing, you are here");
    expect(html).toMatch(/thicket/);
  });
});
