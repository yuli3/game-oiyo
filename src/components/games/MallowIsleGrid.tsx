import { useCallback, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { IsleActionResult, IsleTool, MallowIsleSave } from "../../lib/games/mallow-isle";
import {
  ISLE_GRID_SIZE,
  isleCellLabel,
  isleGridText,
  pressIsleGrid,
  type IsleCell,
  type IsleGridAct,
} from "../../lib/games/mallow-isle-grid";

// Visually hidden role="grid" over the 3D island (indie bar 11). Roving tabindex: one cell is in the tab order;
// arrows move it, Enter/Space or a tool key acts on it through `act` (applyIsleTool in the scene). The scene draws a
// focus ring on the island for the focused cell and an aria-live line reads each result.

export interface MallowIsleGridProps {
  locale: string;
  save: MallowIsleSave;
  /** The selected tool, or null while roaming. */
  tool: IsleTool | null;
  focus: IsleCell;
  onFocusCell: (cell: IsleCell | null) => void;
  /** Uses a tool at an island point; returns the result and the island after it, or null if nothing ran. */
  act: IsleGridAct;
  resultText: (result: IsleActionResult) => string;
}

export default function MallowIsleGrid({ locale, save, tool, focus, onFocusCell, act, resultText }: MallowIsleGridProps) {
  const words = isleGridText(locale);
  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [announcement, setAnnouncement] = useState("");

  const press = useCallback((key: string, row: number, col: number): boolean => {
    const outcome = pressIsleGrid(key, { row, col }, tool, act, locale, resultText);
    if (!outcome.handled) return false;
    if (outcome.move) {
      onFocusCell(outcome.move);
      cellRefs.current[outcome.move.row * ISLE_GRID_SIZE + outcome.move.col]?.focus();
    } else if (outcome.announce) {
      setAnnouncement(outcome.announce);
    }
    return true;
  }, [act, locale, onFocusCell, resultText, tool]);

  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>, row: number, col: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!press(event.key, row, col)) return;
    event.preventDefault();
    event.stopPropagation();
  }, [press]);

  return (
    <div className="sr-only" data-isle-grid>
      <p id="mallow-isle-grid-hint">{words.hint}</p>
      <div role="grid" aria-label={words.label} aria-describedby="mallow-isle-grid-hint" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onFocusCell(null);
      }}>
        {Array.from({ length: ISLE_GRID_SIZE }, (_, row) => (
          <div role="row" key={row}>
            {Array.from({ length: ISLE_GRID_SIZE }, (_, col) => {
              const index = row * ISLE_GRID_SIZE + col;
              return (
                <div
                  key={col}
                  role="gridcell"
                  ref={(node) => { cellRefs.current[index] = node; }}
                  tabIndex={focus.row === row && focus.col === col ? 0 : -1}
                  aria-label={isleCellLabel(locale, save, row, col)}
                  data-isle-cell={`${row}-${col}`}
                  onFocus={() => onFocusCell({ row, col })}
                  onKeyDown={(event) => onKeyDown(event, row, col)}
                  onClick={() => press("Enter", row, col)}
                />
              );
            })}
          </div>
        ))}
      </div>
      <p aria-live="polite" data-isle-announce>{announcement}</p>
    </div>
  );
}
