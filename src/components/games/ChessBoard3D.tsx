import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ChessMove } from '../../lib/games/ai/chess';
import { Chess3DRenderer, type Chess3DTarget } from '../../lib/games/engine/chess-3d-renderer';

export interface ChessBoard3DProps {
  board: readonly (readonly (string | null)[])[];
  flipped: boolean;
  selected: readonly [number, number] | null;
  targets: readonly Chess3DTarget[];
  lastMove: ChessMove | null;
  moveSerial: number;
  checkKing: readonly [number, number] | null;
  mate: boolean;
  reducedMotion: boolean;
  onSquareClick: (row: number, col: number) => void;
  onFallback2D?: () => void;
  resetCameraLabel?: string;
  orbitHint?: string;
  /** Optional modal overlays (start prompt, promotion dialog, result card). */
  children?: ReactNode;
}

const DRAG_THRESHOLD_PX = 8;

export default function ChessBoard3D({
  board,
  flipped,
  selected,
  targets,
  lastMove,
  moveSerial,
  checkKing,
  mate,
  reducedMotion,
  onSquareClick,
  onFallback2D,
  resetCameraLabel = 'Reset 3D view',
  orbitHint = 'Drag to orbit · Scroll to zoom',
  children,
}: ChessBoard3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Chess3DRenderer | null>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; lastX: number; lastY: number; dragged: boolean } | null>(null);
  const [ready, setReady] = useState(false);

  // Mount WebGL 2 custom 3D engine once.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = Chess3DRenderer.create(canvas, {
      board,
      flipped,
      selected,
      targets,
      lastMove,
      moveSerial,
      checkKing,
      mate,
      reducedMotion,
    });
    if (!renderer) {
      onFallback2D?.();
      return;
    }
    rendererRef.current = renderer;
    setReady(true);
    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
    // Initial mount only; live state updates flow through setState below.
  }, []);

  // Push live chess state into the 3D renderer.
  useEffect(() => {
    rendererRef.current?.setState({
      board,
      flipped,
      selected,
      targets,
      lastMove,
      moveSerial,
      checkKing,
      mate,
      reducedMotion,
    });
  }, [board, flipped, selected, targets, lastMove, moveSerial, checkKing, mate, reducedMotion]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, dragged: false };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const totalDist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (totalDist > DRAG_THRESHOLD_PX) drag.dragged = true;
    if (drag.dragged) {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      rendererRef.current?.orbit(-dx * 0.0085, -dy * 0.0065);
    }
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (!drag.dragged && rendererRef.current) {
      const sq = rendererRef.current.pickSquare(e.clientX, e.clientY);
      if (sq) onSquareClick(sq[0], sq[1]);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (!rendererRef.current) return;
    rendererRef.current.zoom(e.deltaY * 0.005);
  };

  return (
    <div
      data-chess-3d="true"
      className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border bg-card shadow-inner"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className="block size-full cursor-grab touch-none active:cursor-grabbing"
        aria-label="3D Chess Board"
      />

      {ready && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
          <span className="rounded-lg border border-border/60 bg-background/75 px-2 py-1 text-xs font-bold text-foreground backdrop-blur-sm">
            3D · {orbitHint}
          </span>
          <button
            type="button"
            onClick={() => rendererRef.current?.resetCamera()}
            aria-label={resetCameraLabel}
            title={resetCameraLabel}
            className="pointer-events-auto inline-flex min-h-8 items-center gap-1 rounded-lg border border-border/60 bg-background/80 px-2 py-1 text-xs font-bold text-foreground backdrop-blur-sm transition-colors hover:bg-muted"
          >
            <RotateCcw className="size-3.5" />
            <span>3D</span>
          </button>
        </div>
      )}

      {children}
    </div>
  );
}
