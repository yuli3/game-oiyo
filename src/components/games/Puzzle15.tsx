import React, { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Maximize2, Minimize2, Share2, Volume2, VolumeX } from 'lucide-react';
import { GameContainer } from '../ui/game/GamePrimitives';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { createSolvedPuzzle15Board, movePuzzle15Tile, shufflePuzzle15 } from '../../lib/games/puzzle15';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getBestForConditions, recordBestForConditions, type BestConditions } from '../../lib/games/records';
import { clearPuzzle15Save, loadPuzzle15Save, storePuzzle15Save } from '../../lib/games/active-game-save';
import { elapsedSeconds } from '../../lib/games/time-contracts';
import { indexToRowCol } from '../../lib/games/piece-tween';
import { PUZZLE15_SPRITES, PUZZLE15_UI_SPRITES, getSpriteUrl } from '../../lib/games/sprites';
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import { celebrate } from '../../lib/games/celebration';
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from '../../lib/games/share-card';
import { shareCardLabel } from '../../lib/games/share-labels';

function TiltPuzzleButton({
  children,
  onClick,
  className = '',
  disabled = false,
  title,
  ariaLabel,
  ariaPressed,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  ariaPressed?: boolean;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      onClick={() => {
        triggerPop(0.12);
        onClick?.();
      }}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transition-transform duration-100 ease-out active:scale-95 disabled:pointer-events-none disabled:opacity-50 transform-(--card-tilt) ${className}`}
      style={{ '--card-tilt': transformCss || 'none' } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

// ─── 15 Puzzle (sliding puzzle) — ported from ahoxy-legacy ────────────────────
// Shuffled by random moves from the solved state, so every board is solvable.

type Board = number[]; // row-major, 0 = empty
type Size = 3 | 4 | 5;

const gameKey = (size: Size) => `puzzle15-${size}`;
const boardSeed = (board: Board) => board.join('-');
const conditionsFor = (size: Size, seed: string): BestConditions => ({ seed, difficulty: `${size}x${size}`, assist: 'none' });

const shuffle = (size: Size, steps: number): Board => shufflePuzzle15(size, steps);

const COPY = {
    ko: { title: '15 퍼즐', subtitle: 'Sliding Puzzle', moves: '이동', time: '시간', best: '최고 기록', win: '퍼즐 완성!', hint: '빈 칸 옆 타일을 누르거나 방향키로 미세요', sizes: { 3: '3×3', 4: '4×4', 5: '5×5' }, sound: '소리' },
    en: { title: '15 Puzzle', subtitle: 'Sliding Puzzle', moves: 'Moves', time: 'Time', best: 'Best', win: 'Puzzle solved!', hint: 'Tap a tile next to the gap, or use arrow keys', sizes: { 3: '3×3', 4: '4×4', 5: '5×5' }, sound: 'Sound' },
    ja: { title: '15パズル', subtitle: 'Sliding Puzzle', moves: '手数', time: '時間', best: 'ベスト', win: 'パズル完成！', hint: '空きマスの隣をタップ、または矢印キー', sizes: { 3: '3×3', 4: '4×4', 5: '5×5' }, sound: '音' },
    zh: { title: '数字华容道', subtitle: 'Sliding Puzzle', moves: '步数', time: '时间', best: '最佳', win: '拼图完成！', hint: '点击空格旁的方块，或用方向键', sizes: { 3: '3×3', 4: '4×4', 5: '5×5' }, sound: '声音' },
    fr: { title: 'Taquin (15 Puzzle)', subtitle: 'Sliding Puzzle', moves: 'Coups', time: 'Temps', best: 'Record', win: 'Puzzle résolu !', hint: 'Touchez une tuile voisine du vide, ou les flèches', sizes: { 3: '3×3', 4: '4×4', 5: '5×5' }, sound: 'Son' },
    es: { title: 'Puzle 15', subtitle: 'Sliding Puzzle', moves: 'Movs', time: 'Tiempo', best: 'Récord', win: '¡Puzle resuelto!', hint: 'Toca una ficha junto al hueco, o usa las flechas', sizes: { 3: '3×3', 4: '4×4', 5: '5×5' }, sound: 'Sonido' },
} as const;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const Puzzle15: React.FC<{ locale?: string }> = ({ locale = 'ko' }) => {
    const t = COPY[(locale as keyof typeof COPY)] ?? COPY.en;
    const reducedMotion = usePrefersReducedMotion();
    const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });

    const hydrationBoard = createSolvedPuzzle15Board(4);
    const [size, setSize] = useState<Size>(4);
    const [board, setBoard] = useState<Board>(hydrationBoard);
    const [puzzleSeed, setPuzzleSeed] = useState(() => boardSeed(hydrationBoard));
    const [moves, setMoves] = useState(0);
    const [seconds, setSeconds] = useState(0);
    const [won, setWon] = useState(false);
    const [shareCardCopied, setShareCardCopied] = useState(false);
    const [best, setBest] = useState<Record<string, { moves: number; seconds: number }>>({});

    const [muted, setMuted] = useState(() => {
        if (typeof window === 'undefined') return false;
        try {
            return localStorage.getItem('puzzle15_sound_muted') === 'true';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('puzzle15_sound_muted', String(muted));
        } catch {
            // SSR-safe fallback
        }
    }, [muted]);

    const [lastSlides, setLastSlides] = useState<Array<{ from: number; to: number; key: number }>>([]);
    const swipeOriginRef = useRef<{ index: number; x: number; y: number; fired: boolean } | null>(null);
    const suppressClickRef = useRef(false);
    const slideKey = useRef(0);
    const started = useRef(false);
    const startedAt = useRef<number | null>(null);
    const audioRef = useRef<AudioContext | null>(null);

    const tone = useCallback((frequency: number, duration = 0.05) => {
        if (muted || typeof window === 'undefined') return;
        const context = audioRef.current ?? new AudioContext();
        audioRef.current = context;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.05, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + duration);
    }, [muted]);
    useEffect(() => () => { void audioRef.current?.close(); }, []);

    useEffect(() => {
        const restored = loadPuzzle15Save();
        const nextBoard = restored?.board ?? shuffle(4, 300);
        setSize(restored?.size ?? 4);
        setBoard(nextBoard);
        setPuzzleSeed(restored?.puzzleSeed ?? boardSeed(nextBoard));
        setMoves(restored?.moves ?? 0);
        setSeconds(restored?.seconds ?? 0);
        started.current = Boolean(restored && restored.moves > 0);
        startedAt.current = restored && restored.moves > 0
            ? performance.now() - restored.seconds * 1000
            : null;
    }, []);

    useEffect(() => {
        const existing = getBestForConditions(gameKey(size), conditionsFor(size, puzzleSeed));
        setBest(existing ? { [size]: { moves: Number(existing.extra) || 0, seconds: existing.value } } : {});
    }, [puzzleSeed, size]);

    useEffect(() => {
        if (won || !started.current) return;
        const id = setInterval(() => setSeconds(elapsedSeconds(startedAt.current, performance.now())), 100);
        return () => clearInterval(id);
    }, [won, moves]); // moves>0 starts the timer via started ref

    useEffect(() => {
        if (won) return;
        storePuzzle15Save({ size, board, puzzleSeed, moves, seconds });
    }, [size, board, puzzleSeed, moves, seconds, won]);

    const restart = useCallback((sz: Size = size) => {
        clearPuzzle15Save();
        const nextBoard = shuffle(sz, sz * sz * 20);
        setSize(sz);
        setBoard(nextBoard);
        setPuzzleSeed(boardSeed(nextBoard));
        setMoves(0);
        setSeconds(0);
        setWon(false);
        setLastSlides([]);
        started.current = false;
        startedAt.current = null;
    }, [size]);

    const finish = (finalMoves: number) => {
        setWon(true);
        clearPuzzle15Save();
        tone(660, 0.18);
        MobileHapticsPro.success();
        if (containerRef.current) celebrate(containerRef.current, { preset: "tiles" });
        const saved = recordBestForConditions(gameKey(size), seconds, 'seconds', conditionsFor(size, puzzleSeed), String(finalMoves));
        setBest((prev) => ({ ...prev, [size]: { moves: Number(saved.extra) || finalMoves, seconds: saved.value } }));
    };

    const b = best[size];

    const handleShareCard = useCallback(async () => {
        const canvas = createShareCardCanvas({
            title: "15 Puzzle",
            subtitle: `${size}×${size} Sliding Board Solved`,
            score: `${moves} Moves`,
            slug: "puzzle15",
            customStats: [
                { label: "Board Size", value: `${size}×${size}` },
                { label: "Time", value: fmt(seconds) },
                ...(b ? [{ label: "Best", value: `${b.moves} Moves` }] : []),
            ],
        });
        const ok = await copyShareCardToClipboard(canvas);
        if (ok) {
            setShareCardCopied(true);
            setTimeout(() => setShareCardCopied(false), 2000);
        } else {
            downloadShareCard(canvas, `puzzle15-${size}x${size}.png`);
        }
    }, [size, moves, seconds, b]);

    const slide = useCallback((tileIdx: number) => {
        if (won) return;
        const empty = board.indexOf(0);
        const er = Math.floor(empty / size), ec = empty % size;
        const tr = Math.floor(tileIdx / size), tc = tileIdx % size;
        if (er !== tr && ec !== tc) return;
        if (empty === tileIdx) return;

        // Build chain of tiles between empty and tileIdx so multi-tile row/column push works smoothly
        const step = er === tr ? (tc > ec ? 1 : -1) : (tr > er ? size : -size);
        let currBoard = board;
        let currEmpty = empty;
        let totalMoves = moves;
        let solved = false;
        const slides: Array<{ from: number; to: number; key: number }> = [];

        while (currEmpty !== tileIdx) {
            const nextTile = currEmpty + step;
            const transition = movePuzzle15Tile(currBoard, nextTile, size);
            if (!transition.moved) break;
            slideKey.current += 1;
            slides.push({ from: nextTile, to: currEmpty, key: slideKey.current });
            currBoard = transition.board;
            currEmpty = nextTile;
            totalMoves += 1;
            solved = transition.solved;
        }

        if (slides.length === 0) return;
        started.current = true;
        if (startedAt.current === null) startedAt.current = performance.now();
        setLastSlides(slides);
        setBoard(currBoard);
        setMoves(totalMoves);
        MobileHapticsPro.light();
        if (solved) finish(totalMoves);
        else tone(300 + Math.min(120, slides.length * 30), 0.04);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [board, moves, size, won, seconds, tone]);

    const handleTilePointerDown = (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
        if (won) return;
        suppressClickRef.current = false;
        swipeOriginRef.current = { index, x: e.clientX, y: e.clientY, fired: false };
    };

    const handleTilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
        const origin = swipeOriginRef.current;
        if (!origin || origin.fired || won) return;
        const dx = e.clientX - origin.x;
        const dy = e.clientY - origin.y;
        if (dx * dx + dy * dy < 196) return;

        const empty = board.indexOf(0);
        const er = Math.floor(empty / size), ec = empty % size;
        const tr = Math.floor(origin.index / size), tc = origin.index % size;
        if (er !== tr && ec !== tc) return;

        const dirX = Math.sign(ec - tc);
        const dirY = Math.sign(er - tr);
        const swipeMatch =
            (dirX !== 0 && Math.abs(dx) > Math.abs(dy) && Math.sign(dx) === dirX) ||
            (dirY !== 0 && Math.abs(dy) > Math.abs(dx) && Math.sign(dy) === dirY);

        if (swipeMatch) {
            origin.fired = true;
            suppressClickRef.current = true;
            slide(origin.index);
        }
    };

    const handleTilePointerUp = () => {
        swipeOriginRef.current = null;
    };

    // arrow keys move the tile INTO the gap (arrow = direction the tile slides)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            if (e.key === 'f' || e.key === 'F') {
                e.preventDefault();
                togglePortal();
                return;
            }
            if (e.key === 'm' || e.key === 'M') {
                e.preventDefault();
                setMuted((v) => !v);
                return;
            }
            if (won) return;
            const empty = board.indexOf(0);
            const r = Math.floor(empty / size), c = empty % size;
            let target = -1;
            if (e.key === 'ArrowUp' && r < size - 1) target = empty + size;
            else if (e.key === 'ArrowDown' && r > 0) target = empty - size;
            else if (e.key === 'ArrowLeft' && c < size - 1) target = empty + 1;
            else if (e.key === 'ArrowRight' && c > 0) target = empty - 1;
            if (target >= 0) { e.preventDefault(); slide(target); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [board, size, won, slide, togglePortal]);

    return (
        <div
            ref={containerRef}
            className={`relative w-full transition-all duration-300 ${
                isImmersive ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-background overflow-y-auto p-4' : ''
            }`}
        >
            <div className="w-full max-w-sm mx-auto mb-2 flex items-center justify-end gap-2 px-1">
                <button
                    type="button"
                    onClick={() => setMuted((v) => !v)}
                    className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={muted ? portalLabels.unmute : portalLabels.mute}
                    title={muted ? portalLabels.unmute : portalLabels.mute}
                >
                    {muted ? <VolumeX className="h-4 w-4 text-muted-foreground" /> : <Volume2 className="h-4 w-4 text-primary" />}
                    <span className="sr-only">{muted ? portalLabels.unmute : portalLabels.mute}</span>
                </button>
                <button
                    type="button"
                    onClick={togglePortal}
                    className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
                    title={isImmersive ? portalLabels.exit : portalLabels.enter}
                >
                    {isImmersive ? <Minimize2 className="h-4 w-4 text-primary" /> : <Maximize2 className="h-4 w-4" />}
                    <span className="sr-only">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
                </button>
            </div>

            <GameContainer title={t.title} subtitle={t.subtitle} onReset={() => restart()}>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <div className="inline-flex gap-1">
                        {([3, 4, 5] as Size[]).map((sz) => (
                            <button key={sz} onClick={() => restart(sz)}
                                aria-pressed={size === sz}
                                className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${size === sz ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:bg-muted'}`}>
                                {t.sizes[sz]}
                            </button>
                        ))}
                    </div>
                    <div className="ml-auto flex gap-3 text-xs font-bold text-muted-foreground uppercase tracking-widest">
                        <span>{t.moves} {moves}</span>
                        <span>{t.time} {fmt(seconds)}</span>
                    </div>
                </div>

                <div
                    className="relative grid gap-1.5 p-2 bg-muted/40 rounded-2xl border border-border mx-auto max-w-sm aspect-square"
                    style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
                    role="grid" aria-label={t.title}
                >
                    {board.map((v, i) => {
                        if (v === 0) return <div key="empty" className="rounded-xl bg-muted/40" />;
                        const slideEntry = lastSlides.find((s) => s.to === i);
                        return (
                            <button
                                key={slideEntry ? `${v}-${slideEntry.key}` : v}
                                onPointerDown={(e) => handleTilePointerDown(e, i)}
                                onPointerMove={handleTilePointerMove}
                                onPointerUp={handleTilePointerUp}
                                onPointerCancel={handleTilePointerUp}
                                onClick={() => {
                                    if (suppressClickRef.current) {
                                        suppressClickRef.current = false;
                                        return;
                                    }
                                    slide(i);
                                }}
                                aria-label={String(v)}
                                className={`relative min-h-11 min-w-11 touch-none select-none overflow-hidden rounded-xl font-black ${!reducedMotion && slideEntry ? 'oiyo-piece-slide' : ''} ${!reducedMotion ? 'active:scale-95' : ''} ${
                                    size === 3 ? 'text-2xl' : size === 4 ? 'text-xl' : 'text-base'
                                } ${v === (i + 1) % (size * size) ? 'ring-2 ring-primary' : ''}`}
                                style={slideEntry && !reducedMotion ? {
                                    '--dx': indexToRowCol(slideEntry.from, size).col - indexToRowCol(slideEntry.to, size).col,
                                    '--dy': indexToRowCol(slideEntry.from, size).row - indexToRowCol(slideEntry.to, size).row,
                                } as CSSProperties : undefined}
                            >
                                <img src={PUZZLE15_SPRITES.tile} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
                                <span className={`relative z-[1] flex h-full w-full items-center justify-center ${v === (i + 1) % (size * size) ? 'text-primary' : 'text-card-foreground'}`}>{v}</span>
                            </button>
                        );
                    })}

                    {won && (
                        <div className={`absolute inset-0 z-10 bg-background/80 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center gap-3 p-4 ${!reducedMotion ? 'animate-in fade-in zoom-in-95' : ''}`} role="status" aria-live="polite">
                            <div className="flex items-center justify-center gap-3">
                                <img
                                    src={PUZZLE15_UI_SPRITES.stopwatch}
                                    alt="Speedrun Stopwatch"
                                    width={36}
                                    height={36}
                                    className="drop-shadow-sm opacity-90"
                                />
                                <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/20 p-2 shadow-lg">
                                    <img
                                        src={PUZZLE15_UI_SPRITES.trophy}
                                        alt="Slide Master Trophy"
                                        className="size-12 object-contain animate-bounce"
                                        draggable={false}
                                    />
                                </div>
                                <img
                                    src={PUZZLE15_UI_SPRITES.tileBevel}
                                    alt="Beveled Puzzle Tile"
                                    width={36}
                                    height={36}
                                    className="drop-shadow-sm opacity-90"
                                />
                            </div>
                            <p className="text-2xl font-black text-primary">🎉 {t.win}</p>
                            <p className="text-sm font-bold text-muted-foreground">{t.moves} {moves} · {t.time} {fmt(seconds)}</p>
                            <div className="flex flex-wrap justify-center gap-2 mt-2">
                                <TiltPuzzleButton
                                    onClick={() => void handleShareCard()}
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/20 px-4 py-2.5 text-xs font-bold text-primary transition-colors hover:bg-primary/30"
                                >
                                    <Share2 className="w-4 h-4" />
                                    <span>{shareCardLabel(locale, shareCardCopied)}</span>
                                </TiltPuzzleButton>
                                <TiltPuzzleButton
                                    onClick={() => restart()}
                                    className="min-h-11 px-8 py-3 bg-primary text-primary-foreground rounded-full font-bold shadow-lg hover:opacity-90 transition-opacity"
                                >
                                    ↺
                                </TiltPuzzleButton>
                            </div>
                        </div>
                    )}
                </div>

                <div className="mt-4 flex justify-between text-xs text-muted-foreground font-medium">
                    <span>{t.hint}</span>
                    {b && <span className="font-bold">{t.best}: {b.moves} / {fmt(b.seconds)}</span>}
                </div>
            </GameContainer>
        </div>
    );
};

export default Puzzle15;
