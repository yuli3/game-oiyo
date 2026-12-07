import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (relativePath: string) => readFileSync(new URL(relativePath, import.meta.url), 'utf8');

describe('mobile game interaction contracts', () => {
  it.each(['solitaire', 'freecell', 'balance-game'])('%s avoids random SSR state hydration', (slug) => {
    const route = source(`../../pages/[...lang]/${slug}.astro`);
    expect(route).toContain('client:only="react"');
    expect(route).not.toContain('client:load');
  });

  it('keeps Connect Four fixed-width board inside its own scroller', () => {
    const component = source('../../components/games/ConnectFour.tsx');
    expect(component).toMatch(/className="overflow-x-auto[^\"]*"[^>]*tabIndex=\{-1\}[^>]*>\s*<div\s+className="relative mx-auto"\s+style=\{\{\s*width:/);
  });

  // 2026-12-07: the fixed 36 px board in its own scroller became a canvas board that fits the screen width, with a
  // tap-to-aim, tap-again-to-place rule for the ~24 px points (gomoku-board-geometry.ts).
  it('keeps the Gomoku board inside the screen width', () => {
    const component = source('../../components/games/Gomoku.tsx');
    const board = source('../../components/games/GomokuBoardCanvas.tsx');
    expect(component).toContain('<GomokuBoardCanvas');
    expect(component).not.toContain('BOARD_PX');
    expect(board).toMatch(/className="relative -mx-3 aspect-square game-board-fit /);
    // no fixed width on the board box: the canvas sizes itself from the measured box
    expect(board).not.toMatch(/game-board-fit[^"]*\b(?:min-)?w-\[/);
    expect(board).not.toMatch(/style=\{\{\s*width:/);
    expect(board).toMatch(/const measure = \(\) => setSize\(Math\.round\(box\.clientWidth\)\)/);
    expect(board).toContain('new ResizeObserver(measure)');
    const css = source('../../styles/global.css');
    expect(css).toMatch(/main \.game-board-fit \{ max-width: none; \}/);
    // Height cap uses svh (stable while the mobile toolbar moves), a vh fallback and a floor.
    expect(css).toMatch(/max-width: min\(100%, max\(18rem, 100vh - 9rem\)\);\n\s*max-width: min\(100%, max\(18rem, 100svh - 9rem\)\);/);
    expect(css).not.toMatch(/game-board-fit[^}]*dvh/);
    // touch and pen aim first; only a mouse or the keyboard places at once
    expect(component).toMatch(/pointerRef\.current = event\.pointerType === 'touch' \|\| event\.pointerType === 'pen' \? event\.pointerType : 'mouse'/);
    expect(component).toMatch(/gomokuTapAction\(aim, index, keyboard \? 'keyboard' : pointerRef\.current\)/);
  });

  it('keeps Connect Four mode and level targets at least 44px high', () => {
    const component = source('../../components/games/ConnectFour.tsx');
    expect(component).toMatch(/min-h-11 px-3 py-1\.5 text-xs font-bold[^`]*mode === m/);
    expect(component).toMatch(/min-h-11 px-2\.5 py-1\.5 rounded-lg[^`]*level === lv/);
  });

  it('makes a Gomoku touch aim, zoom and prompt before any stone is placed', () => {
    const component = source('../../components/games/Gomoku.tsx');
    // The aim branch returns before place/puzzleMove can run, and zooms on touch.
    expect(component).toMatch(/if \(action === 'aim'\) \{\n\s*setAim\(index\);\n\s*if \(zoomAt === null && pointerRef\.current !== 'mouse'\) setZoomAt\(index\);[\s\S]{0,120}?return;\n\s*\}\n\s*if \(mode === 'puzzle'\) puzzleMove\(index\);/);
    // The ghost stone is drawn from the aim, and the "tap again" prompt shows whenever there is an aim.
    expect(component).toContain('aim={aim !== null ? { index: aim, stone: aimStone } : null}');
    expect(component).toMatch(/\{aim !== null && \(\n\s*<p[^>]*aria-live="polite">\{g\.tapAgain\}<\/p>/);
    expect(component).toContain('zoom={zoomAt}');
  });

  it('keeps Gomoku reset, mode, and level targets at least 44px high', () => {
    const component = source('../../components/games/Gomoku.tsx');
    expect(component).toMatch(/const iconButton = "grid size-11 /);
    expect(component).toMatch(/onClick=\{reset\} aria-label=[^>]*className=\{iconButton\}/);
    expect(component).toMatch(/min-h-11 flex-1 px-2 text-xs font-bold[^`]*mode === m/);
    expect(component).toMatch(/min-h-11 rounded-lg border px-2\.5 text-xs font-bold[^`]*level === lv/);
  });

  it('uses the shared preference hook to simplify Connect Four motion', () => {
    const component = source('../../components/games/ConnectFour.tsx');
    expect(component).toContain('usePrefersReducedMotion');
    expect(component).toMatch(/reducedMotion \? 60 : 320/);
    expect(component).toMatch(/reducedMotion \? '' : 'animate-pulse'/);
    expect(component).toMatch(/isFalling && !reducedMotion \? "animate-fall"/);
    expect(component).toMatch(/\.\.\.\(isFalling && !reducedMotion/);
    expect(component).toMatch(/rounded-full transition-opacity motion-reduce:transition-none/);
  });

  it('keeps Gomoku board and result motion disabled when requested', () => {
    const component = source('../../components/games/Gomoku.tsx');
    const board = source('../../components/games/GomokuBoardCanvas.tsx');
    expect(component).toMatch(/const reducedMotion = usePrefersReducedMotion\(\)/);
    expect(component).toContain('reducedMotion={reducedMotion}');
    expect(board).toMatch(/const reduced = \(\) => propsRef\.current\.reducedMotion;/);
    expect(board).toContain('createHitstop({ reducedMotion: reduced })');
    expect(board).toMatch(/const k = reduced\(\) \? 1 :/);
    expect(board).toMatch(/if \(!t \|\| reduced\(\)\) return;/);
    expect(board).toMatch(/if \(!reduced\(\)\) \{\n\s*drop = /);
    expect(component).toMatch(/reducedMotion \? 0 : RESULT_DELAY_MS/);
    expect(component).toMatch(/motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95/);
    expect(board).toMatch(/gomokuDrop\(clock - drop\.start, reduced\(\)\)/);
    expect(board).toContain('createShake({ reducedMotion: reduced })');
  });

  // 2026-09-28 touch audit: width-only breakpoints hid hold controls on landscape phones (844px) and iPads.
  it('never hides hold-to-play touch controls by screen width alone', () => {
    const dir = new URL('../../components/games/', import.meta.url);
    const offenders: string[] = [];
    for (const name of readdirSync(dir)) {
      if (!/\.tsx$/.test(name)) continue;
      const lines = source(`../../components/games/${name}`).split('\n');
      lines.forEach((line, i) => {
        if (!/className="[^"]*\b(?:sm|md|lg):hidden\b/.test(line)) return;
        if (lines.slice(i, i + 6).some((next) => /onPointerDown|\{\.\.\.hold\(/.test(next))) offenders.push(`${name}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it.each(['Emberdeep.tsx', 'IronTempest.tsx', 'WindwardHorizonsScene.tsx', 'NeonFormationScene.tsx'])('%s keeps touch controls for coarse pointers and blocks scroll on hold', (file) => {
    const component = source(`../../components/games/${file}`);
    expect(component).toMatch(/touch-none[^"]*(?:sm|md):pointer-fine:hidden/);
  });
});
