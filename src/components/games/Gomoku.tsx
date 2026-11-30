import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { celebrate } from '../../lib/games/celebration';
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import type { Locale } from '../../lib/i18n';
import { gomokuBestMove, gomokuThreatAt, type GomokuThreat } from '../../lib/games/ai/gomoku';
import type { AiLevel, GameMode } from '../../lib/games/ai/types';
import { getRecord, recordResult, type GameRecord } from '../../lib/games/records';
import {
    clearGomokuSaveV2,
    loadGomokuSaveV2,
    storeGomokuSaveV2,
} from '../../lib/games/gomoku-save';
import { createGomokuBoard, getGomokuWinningIndices, GOMOKU_SIZE, placeGomokuStone, type GomokuCell, type GomokuPlayer } from '../../lib/games/gomoku';
import { GOMOKU_SPRITES, GOMOKU_UI_SPRITES } from '../../lib/games/sprites';
import { playFanfare, type TonePlayer } from '../../lib/games/game-audio';
import { copyShareCardToClipboard, createShareCardCanvas, downloadShareCard } from '../../lib/games/share-card';
import { getDailyTsumego, evaluateTsumegoMove, type TsumegoPuzzle } from '../../lib/games/gomoku-tsumego';
import { recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { pickLocaleText } from "../../lib/games/game-text";

const SIZE = GOMOKU_SIZE;

const i18n: Record<Locale, {
    title: string; turn: string; black: string; white: string; win: string; over: string; reset: string;
    modeLocal: string; modeAi: string; level1: string; level2: string; level3: string;
    thinking: string; youWin: string; aiWins: string; draw: string; record: string;
    boardLabel: string; empty: string; stone: string; lastMove: string;
}> = {
    ko: { title: "오목 (Gomoku)", turn: "차례", black: "흑", white: "백", win: "승리!", over: "게임 종료", reset: "판 갈기", modeLocal: "2인 대전", modeAi: "AI 대전", level1: "견습생", level2: "숙련가", level3: "명인", thinking: "상대가 수를 읽고 있습니다…", youWin: "당신의 승리!", aiWins: "AI 승리", draw: "무승부", record: "전적", boardLabel: "오목판. 화살표 키로 이동하고 Enter 또는 Space로 돌을 놓으세요.", empty: "빈 교차점", stone: "돌", lastMove: "마지막 수" },
    en: { title: "Gomoku", turn: "Turn", black: "Black", white: "White", win: "Wins!", over: "Game Over", reset: "New Match", modeLocal: "2 Players", modeAi: "vs AI", level1: "Apprentice", level2: "Adept", level3: "Master", thinking: "Your opponent is reading the board…", youWin: "You win!", aiWins: "AI wins", draw: "Draw", record: "Record", boardLabel: "Gomoku board. Use arrow keys to move and Enter or Space to place a stone.", empty: "Empty intersection", stone: "stone", lastMove: "last move" },
    ja: { title: "五目並べ", turn: "手番", black: "黒", white: "白", win: "勝利！", over: "ゲーム終了", reset: "新しい対局", modeLocal: "2人対戦", modeAi: "AI対戦", level1: "見習い", level2: "熟練者", level3: "名人", thinking: "相手が盤面を読んでいます…", youWin: "あなたの勝ち！", aiWins: "AIの勝ち", draw: "引き分け", record: "戦績", boardLabel: "五目並べ盤。矢印キーで移動し、EnterまたはSpaceで石を置きます。", empty: "空き交点", stone: "石", lastMove: "最後の手" },
    zh: { title: "五子棋", turn: "回合", black: "黑", white: "白", win: "获胜！", over: "游戏结束", reset: "重新开局", modeLocal: "双人对战", modeAi: "人机对战", level1: "学徒", level2: "行家", level3: "大师", thinking: "对手正在读盘…", youWin: "你赢了！", aiWins: "AI 获胜", draw: "平局", record: "战绩", boardLabel: "五子棋棋盘。使用方向键移动，按 Enter 或空格落子。", empty: "空交叉点", stone: "棋子", lastMove: "最后一手" },
    fr: { title: "Gomoku", turn: "Tour", black: "Noir", white: "Blanc", win: "gagne !", over: "Partie terminée", reset: "Nouvelle partie", modeLocal: "2 joueurs", modeAi: "contre l'IA", level1: "Apprenti", level2: "Adepte", level3: "Maître", thinking: "Votre adversaire lit le plateau…", youWin: "Vous gagnez !", aiWins: "L'IA gagne", draw: "Match nul", record: "Bilan", boardLabel: "Plateau de Gomoku. Utilisez les flèches puis Entrée ou Espace pour poser une pierre.", empty: "Intersection vide", stone: "pierre", lastMove: "dernier coup" },
    es: { title: "Gomoku", turn: "Turno", black: "Negras", white: "Blancas", win: "¡gana!", over: "Fin de la partida", reset: "Nueva partida", modeLocal: "2 jugadores", modeAi: "contra la IA", level1: "Aprendiz", level2: "Experto", level3: "Maestro", thinking: "Tu rival está leyendo el tablero…", youWin: "¡Has ganado!", aiWins: "Gana la IA", draw: "Tablas", record: "Historial", boardLabel: "Tablero de Gomoku. Usa las flechas y Enter o Espacio para colocar una piedra.", empty: "Intersección vacía", stone: "piedra", lastMove: "último movimiento" },
};

const extra: Record<Locale, { pause: string; resume: string; restored: string; paused: string; sound: string; moves: string; nextGoal: string; overview: string }> = {
    ko: { pause: '일시정지', resume: '계속', restored: '저장된 대국 복원', paused: '대국 일시정지', sound: '소리', moves: '수', nextGoal: '다음 목표: 세 개를 양쪽이 열린 채로 만들어 보세요', overview: '전체판 보기' },
    en: { pause: 'Pause', resume: 'Resume', restored: 'Saved match restored', paused: 'Match paused', sound: 'Sound', moves: 'moves', nextGoal: 'Next goal: open a three on both ends', overview: 'Full board' },
    ja: { pause: '一時停止', resume: '再開', restored: '保存した対局を復元', paused: '対局を一時停止', sound: '音', moves: '手', nextGoal: '次の目標: 両端が開いた三を作りましょう', overview: '全体盤' },
    zh: { pause: '暂停', resume: '继续', restored: '已恢复保存的对局', paused: '对局已暂停', sound: '声音', moves: '步', nextGoal: '下个目标：做出两端都开放的活三', overview: '整体棋盘' },
    fr: { pause: 'Pause', resume: 'Reprendre', restored: 'Partie restaurée', paused: 'Partie en pause', sound: 'Son', moves: 'coups', nextGoal: 'Prochain objectif : ouvrez un alignement de trois des deux côtés', overview: 'Vue d’ensemble' },
    es: { pause: 'Pausa', resume: 'Continuar', restored: 'Partida restaurada', paused: 'Partida en pausa', sound: 'Sonido', moves: 'jugadas', nextGoal: 'Siguiente objetivo: abre una fila de tres por ambos lados', overview: 'Tablero completo' },
};

const AI_PLAYER = 2; // AI plays white; human opens as black
const AI_DELAY_MS = 450;
// A fixed, generously-sized cell (matching Connect Four's dense-board precedent)
// beats shrinking 15 columns to fit any viewport: at ~21px a tap becomes
// unreliable. The always-visible overview above gives full-board context, so
// the interactive board below can stay scrollable without losing the player's
// place.
const CELL = 36;
const BOARD_PX = SIZE * CELL;

const AI_INFO: Record<Locale, { difficulty:string; level:Record<AiLevel,string>; review:string; threats:Record<GomokuThreat,string> }> = {
    ko:{difficulty:'AI 탐색',level:{1:'상위 5개 후보 변주',2:'1수 패턴 최선',3:'상위 6개 · 2수 응답'},review:'패배 복기',threats:{five:'오목 완성', 'open-four':'양쪽이 열린 4', four:'한쪽이 열린 4', 'open-three':'양쪽이 열린 3', none:'마지막 강제 수'}},
    en:{difficulty:'AI search',level:{1:'weighted top 5',2:'best 1-ply pattern',3:'top 6 · 2-ply reply'},review:'Loss review',threats:{five:'completed five','open-four':'open four','four':'one-sided four','open-three':'open three',none:'last forcing move'}},
    ja:{difficulty:'AI探索',level:{1:'上位5候補を変化',2:'1手パターン最善',3:'上位6候補 · 2手応答'},review:'敗局の振り返り',threats:{five:'五目完成','open-four':'両端が開いた四','four':'片側が開いた四','open-three':'両端が開いた三',none:'最後の強制手'}},
    zh:{difficulty:'AI搜索',level:{1:'前5候选变体',2:'1步最佳形状',3:'前6候选 · 2步应对'},review:'败局复盘',threats:{five:'完成五连','open-four':'活四',four:'冲四','open-three':'活三',none:'最后强制手'}},
    fr:{difficulty:'Recherche IA',level:{1:'top 5 pondéré',2:'meilleur motif à 1 ply',3:'top 6 · réponse à 2 ply'},review:'Revoir la défaite',threats:{five:'cinq alignés','open-four':'quatre ouvert','four':'quatre à une issue','open-three':'trois ouvert',none:'dernier coup forcé'}},
    es:{difficulty:'Búsqueda IA',level:{1:'top 5 ponderado',2:'mejor patrón a 1 ply',3:'top 6 · respuesta a 2 ply'},review:'Revisión de derrota',threats:{five:'cinco en línea','open-four':'cuatro abierto','four':'cuatro con un extremo','open-three':'tres abierto',none:'última jugada forzada'}},
};

function TiltGomokuButton({
    children,
    onClick,
    disabled,
    className,
    ariaPressed,
    ariaLabel,
    title,
    type = 'button',
}: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    className?: string;
    ariaPressed?: boolean;
    ariaLabel?: string;
    title?: string;
    type?: 'button' | 'submit';
}) {
    const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
    return (
        <button
            type={type}
            onClick={() => {
                triggerPop(0.2);
                onClick?.();
            }}
            disabled={disabled}
            aria-pressed={ariaPressed}
            aria-label={ariaLabel}
            title={title}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            style={{ '--card-tilt': transformCss } as React.CSSProperties}
            className={`will-change-transform transform-(--card-tilt) transition-transform duration-100 ${className ?? ''}`}
        >
            {children}
        </button>
    );
}

const Gomoku: React.FC<{ locale?: Locale }> = ({ locale = 'ko' }) => {
    const t = i18n[locale] ?? i18n.en;
    const x = extra[locale] ?? extra.en;
    const aiInfo = AI_INFO[locale] ?? AI_INFO.en;

    const [board, setBoard] = useState<GomokuCell[]>(createGomokuBoard);
    const [isBlackTurn, setIsBlackTurn] = useState(true);
    const [winner, setWinner] = useState<number | null>(null); // 1|2 winner, 0 = draw
    const [mode, setMode] = useState<GameMode | 'tsumego'>('local');
    const [level, setLevel] = useState<AiLevel>(2);
    const [tsumegoPuzzle, setTsumegoPuzzle] = useState<TsumegoPuzzle | null>(null);
    const [tsumegoStep, setTsumegoStep] = useState(0);
    const [tsumegoFeedback, setTsumegoFeedback] = useState<string | null>(null);
    const [thinking, setThinking] = useState(false);
    const [paused, setPaused] = useState(false);
    const [restored, setRestored] = useState(false);
    const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });

    const [muted, setMuted] = useState<boolean>(() => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage.getItem('gomoku_sound_muted') === 'true';
            }
        } catch {}
        return false;
    });
    const mutedRef = useRef(muted);
    useEffect(() => {
        mutedRef.current = muted;
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.setItem('gomoku_sound_muted', String(muted));
            }
        } catch {}
    }, [muted]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            if (e.key === 'f' || e.key === 'F') {
                e.preventDefault();
                togglePortal();
            } else if (e.key === 'm' || e.key === 'M') {
                e.preventDefault();
                setMuted((prev) => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [togglePortal]);

    const [record, setRecord] = useState<GameRecord | null>(null);
    const [focusIndex, setFocusIndex] = useState(112);
    const [lastMove, setLastMove] = useState<number | null>(null);
    const [freshMove, setFreshMove] = useState<number | null>(null);
    const [winningLine, setWinningLine] = useState<number[] | null>(null);
    const [shareCardCopied, setShareCardCopied] = useState(false);
    const [moveCount, setMoveCount] = useState(0);
    const [lastAiForcing, setLastAiForcing] = useState<{ index:number; threat:GomokuThreat } | null>(null);
    const aiTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const startedAtRef = useRef<number>(Date.now());
    const audio = useRef<AudioContext | null>(null);

    const playStoneSnap = useCallback(() => {
        if (mutedRef.current || typeof window === 'undefined') return;
        try {
            const context = audio.current ?? new AudioContext();
            audio.current = context;
            const now = context.currentTime;

            // Crisp impact click
            const osc = context.createOscillator();
            const gain = context.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1100, now);
            osc.frequency.exponentialRampToValueAtTime(320, now + 0.02);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
            osc.connect(gain).connect(context.destination);
            osc.start(now);
            osc.stop(now + 0.02);

            // Wood table resonance body
            const thud = context.createOscillator();
            const thudGain = context.createGain();
            thud.type = 'triangle';
            thud.frequency.setValueAtTime(180, now);
            thud.frequency.exponentialRampToValueAtTime(80, now + 0.05);
            thudGain.gain.setValueAtTime(0.08, now);
            thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            thud.connect(thudGain).connect(context.destination);
            thud.start(now);
            thud.stop(now + 0.05);
        } catch {}
    }, []);

    const tone = useCallback((frequency: number, duration = 0.05) => {
        if (mutedRef.current || typeof window === 'undefined') return;
        const context = audio.current ?? new AudioContext();
        audio.current = context;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.05, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + duration);
    }, []);

    useEffect(() => {
        setRecord(getRecord('gomoku'));
        const restoredSave = loadGomokuSaveV2();
        if (restoredSave) {
            setBoard(restoredSave.board);
            setIsBlackTurn(restoredSave.isBlackTurn);
            setMode(restoredSave.mode);
            setLevel(restoredSave.level);
            setLastMove(restoredSave.lastMove);
            setMoveCount(restoredSave.board.filter((cell) => cell !== null).length);
            startedAtRef.current = restoredSave.startedAtEpochMs;
            setPaused(true);
            setRestored(true);
        }
    }, []);
    useEffect(() => {
        if (mode !== "tsumego" && board.some((cell) => cell !== null) && winner === null) {
            storeGomokuSaveV2({
                board: board as (1 | 2 | null)[],
                isBlackTurn,
                mode: mode as GameMode,
                level,
                lastMove,
                startedAtEpochMs: startedAtRef.current,
                savedAtEpochMs: Date.now(),
            });
        } else if (winner !== null) {
            clearGomokuSaveV2();
        }
    }, [board, isBlackTurn, mode, level, winner, lastMove]);
    useEffect(() => () => { if (aiTimer.current) clearTimeout(aiTimer.current); void audio.current?.close(); }, []);
    useEffect(() => {
        const onHidden = () => {
            if (document.hidden) {
                setPaused(true);
                if (aiTimer.current) clearTimeout(aiTimer.current);
                setThinking(false);
            }
        };
        document.addEventListener('visibilitychange', onHidden);
        return () => document.removeEventListener('visibilitychange', onHidden);
    }, []);

    const finish = (result: number) => {
        clearGomokuSaveV2();
        setWinner(result);
        if (result !== 0 && !mutedRef.current) {
            const tonePlayer: TonePlayer = {
                play: (frequency: number, duration?: number) => {
                    tone(frequency, duration ?? 0.05);
                },
                close: () => {},
            };
            playFanfare(tonePlayer, result === 1 || mode === 'local' ? 'triumph' : 'defeat');
        } else {
            tone(220, 0.08);
        }
        if (result === 1 || (mode === 'local' && result !== 0)) {
            MobileHapticsPro.success();
            if (containerRef.current) {
                celebrate(containerRef.current, { preset: 'stardust' });
            }
        } else if (result === AI_PLAYER) {
            MobileHapticsPro.heavy();
        }
        if (mode === 'ai') {
            const outcome = result === 0 ? 'd' : result === AI_PLAYER ? 'l' : 'w';
            setRecord(recordResult('gomoku', outcome));
        }
    };

    const place = (index: number, player: GomokuPlayer) => {
        if (board[index] !== null || winner !== null) return;
        const move = placeGomokuStone(board, index, player);
        if (!move) return;
        if (!board.some((cell) => cell !== null)) startedAtRef.current = Date.now();
        setBoard(move.board);
        setLastMove(index);
        setFreshMove(index);
        setMoveCount((count) => count + 1);
        if (player === AI_PLAYER) {
            const threat = gomokuThreatAt(move.board, index, player);
            if (threat !== 'none') setLastAiForcing(current => threat === 'five' && current ? current : { index, threat });
        }
        playStoneSnap();
        MobileHapticsPro.light();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try { navigator.vibrate(12); } catch {}
        }
        if (move.result !== null) {
            if (move.result !== 0) {
                const line = getGomokuWinningIndices(move.board, index);
                setWinningLine(line);
            }
            finish(move.result);
        } else {
            setIsBlackTurn(move.nextPlayer === 1);
        }
    };

    const handleShareCard = async () => {
        try {
            const canvas = createShareCardCanvas({
                title: t.title,
                subtitle: mode === 'ai' ? `vs AI (${aiInfo.level[level]})` : '2 Players',
                score: moveCount,
                slug: 'gomoku',
                customStats: [
                    { label: 'MOVES', value: moveCount },
                    { label: 'WINNER', value: winner === 1 ? t.black : winner === 2 ? t.white : t.draw },
                ],
            });
            const copied = await copyShareCardToClipboard(canvas);
            if (copied) {
                setShareCardCopied(true);
                setTimeout(() => setShareCardCopied(false), 2500);
            } else {
                downloadShareCard(canvas, `gomoku-${moveCount}moves.png`);
                setShareCardCopied(true);
                setTimeout(() => setShareCardCopied(false), 2500);
            }
        } catch {}
    };

    const handleClick = (index: number) => {
        if (paused || board[index] !== null || winner !== null || thinking) return;
        if (mode === 'tsumego' && tsumegoPuzzle) {
            const evalRes = evaluateTsumegoMove(tsumegoPuzzle, tsumegoStep, index);
            if (evalRes.isCorrect) {
                const move = placeGomokuStone(board, index, 1);
                if (!move) return;
                setBoard(move.board);
                setLastMove(index);
                setFreshMove(index);
                playStoneSnap();
                if (evalRes.isComplete) {
                    setWinner(1);
                    setTsumegoFeedback("정답입니다! 묘수를 완성했습니다.");
                    recordDailyPuzzleClear("gomoku");
                    finish(1);
                } else if (evalRes.aiCounterMove !== undefined) {
                    setTsumegoStep((s) => s + 1);
                    setThinking(true);
                    setTimeout(() => {
                        const aiMove = placeGomokuStone(move.board, evalRes.aiCounterMove!, 2);
                        if (aiMove) {
                            setBoard(aiMove.board);
                            setLastMove(evalRes.aiCounterMove!);
                            setFreshMove(evalRes.aiCounterMove!);
                            playStoneSnap();
                        }
                        setThinking(false);
                    }, 350);
                }
            } else {
                tone(180, 0.12);
                MobileHapticsPro.warning();
                setTsumegoFeedback("오답입니다. 다른 급소를 찾아보세요!");
                setTimeout(() => setTsumegoFeedback(null), 2200);
            }
            return;
        }
        if (mode === 'ai' && !isBlackTurn) return; // AI's turn — human input locked
        place(index, isBlackTurn ? 1 : 2);
    };

    // AI turn: after the human moves, think briefly then place.
    useEffect(() => {
        if (mode !== 'ai' || winner !== null || isBlackTurn || paused) return;
        setThinking(true);
        aiTimer.current = setTimeout(() => {
            const move = gomokuBestMove(board, AI_PLAYER, level);
            setThinking(false);
            place(move, AI_PLAYER);
        }, AI_DELAY_MS);
        return () => { if (aiTimer.current) clearTimeout(aiTimer.current); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, isBlackTurn, winner, paused]);

    const reset = () => {
        MobileHapticsPro.selection();
        if (aiTimer.current) clearTimeout(aiTimer.current);
        setBoard(createGomokuBoard());
        setIsBlackTurn(true);
        setWinner(null);
        setThinking(false);
        setPaused(false);
        setRestored(false);
        setFocusIndex(112);
        setLastMove(null);
        setFreshMove(null);
        setWinningLine(null);
        setShareCardCopied(false);
        setMoveCount(0);
        setLastAiForcing(null);
        startedAtRef.current = Date.now();
        clearGomokuSaveV2();
    };

    const moveBoardFocus = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
        const row = Math.floor(index / SIZE), col = index % SIZE;
        let next = index;
        if (event.key === 'ArrowUp') next = Math.max(0, row - 1) * SIZE + col;
        else if (event.key === 'ArrowDown') next = Math.min(SIZE - 1, row + 1) * SIZE + col;
        else if (event.key === 'ArrowLeft') next = row * SIZE + Math.max(0, col - 1);
        else if (event.key === 'ArrowRight') next = row * SIZE + Math.min(SIZE - 1, col + 1);
        else if (event.key === 'Home') next = event.ctrlKey ? 0 : row * SIZE;
        else if (event.key === 'End') next = event.ctrlKey ? SIZE * SIZE - 1 : row * SIZE + SIZE - 1;
        else return;
        event.preventDefault();
        setFocusIndex(next);
        cellRefs.current[next]?.focus();
    };

    const switchMode = (m: GameMode | 'tsumego') => {
        if (m === mode) return;
        setMode(m);
        if (m === 'tsumego') {
            const p = getDailyTsumego();
            setTsumegoPuzzle(p);
            setTsumegoStep(0);
            setTsumegoFeedback(null);
            const initialBoard = createGomokuBoard();
            for (const s of p.initialStones) {
                initialBoard[s.index] = s.player;
            }
            setBoard(initialBoard);
            setIsBlackTurn(true);
            setWinner(null);
            setWinningLine(null);
            setLastMove(null);
            setFreshMove(null);
            setMoveCount(0);
        } else {
            setTsumegoPuzzle(null);
            setTsumegoFeedback(null);
            reset();
        }
    };

    const winLabel = winner === 0 ? t.draw
        : mode === 'ai' ? (winner === AI_PLAYER ? t.aiWins : t.youWin)
        : `${winner === 1 ? t.black : t.white} ${t.win}`;
    const aiReview = mode === 'ai' && winner === AI_PLAYER
        ? lastAiForcing ?? (lastMove !== null ? { index:lastMove, threat:gomokuThreatAt(board,lastMove,AI_PLAYER) } : null)
        : null;
    const coordinate = (index:number) => `${String.fromCharCode(65 + index % SIZE)}${Math.floor(index / SIZE) + 1}`;

    return (
        <div
            ref={containerRef}
            data-game-surface
            className={
                isImmersive
                    ? "fixed inset-0 z-50 w-screen h-dvh bg-background p-3 sm:p-5 overflow-y-auto flex flex-col items-center justify-between m-0 select-none"
                    : "relative"
            }
        >
            <div className={`not-prose ${isImmersive ? 'my-0 w-full max-w-2xl' : 'my-12 max-w-lg'} p-4 sm:p-8 bg-card border border-border rounded-4xl shadow-sm mx-auto`}>
                <div className="flex justify-between items-center mb-3">
                    <div>
                        <h3 className="text-xl font-black text-foreground flex items-center gap-2">
                            <img src={GOMOKU_UI_SPRITES.goban} alt="" className="size-6 object-contain" />
                            <span>{t.title}</span>
                        </h3>
                        <div className="flex items-center gap-2 mt-1" aria-live="polite">
                            <img src={isBlackTurn ? GOMOKU_UI_SPRITES.black : GOMOKU_UI_SPRITES.white} alt="" className="size-4 object-contain" />
                            <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                                {thinking ? t.thinking : `${isBlackTurn ? t.black : t.white} ${t.turn}`}
                            </span>
                        </div>
                    </div>
                    <TiltGomokuButton
                        onClick={reset} className="min-h-11 px-4 py-2 bg-muted hover:bg-muted/80 text-muted-foreground rounded-xl text-xs font-bold border border-border"
                    >
                        {t.reset}
                    </TiltGomokuButton>
                </div>

                {/* Progress bar */}
                <div className="mb-4 space-y-1">
                    <div className="flex justify-between text-xs text-muted-foreground">
                        <span>{x.moves} {pickLocaleText(locale, { ko: "진행", en: "moves", ja: "手", zh: "步", fr: "coups", es: "jugadas" })}</span>
                        <span className="font-semibold text-foreground">{moveCount} / 225</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                            className="h-full bg-primary transition-all duration-300 w-(--moves-pct)"
                            style={{ '--moves-pct': `${Math.min(100, Math.round((moveCount / 225) * 100))}%` } as React.CSSProperties}
                        />
                    </div>
                </div>

                {/* Mode + difficulty */}
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-border overflow-hidden" role="group" aria-label="Game Mode">
                        {(['local', 'ai', 'tsumego'] as const).map((m) => (
                            <TiltGomokuButton
                                key={m}
                                onClick={() => { MobileHapticsPro.selection(); switchMode(m); }}
                                ariaPressed={mode === m}
                                className={`min-h-11 px-3 py-1.5 text-xs font-bold ${mode === m ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted'}`}
                            >
                                {m === 'local' ? t.modeLocal : m === 'ai' ? t.modeAi : pickLocaleText(locale, { ko: "묘수풀이", en: "Puzzles", ja: "詰め五目", zh: "残局", fr: "Problèmes", es: "Problemas" })}
                            </TiltGomokuButton>
                        ))}
                    </div>
                    {mode === 'ai' && (
                        <div className="inline-flex gap-1">
                            {([1, 2, 3] as AiLevel[]).map((lv) => (
                                <TiltGomokuButton
                                    key={lv}
                                    onClick={() => { MobileHapticsPro.selection(); setLevel(lv); reset(); }}
                                    ariaPressed={level === lv}
                                    className={`min-h-11 px-2.5 py-1.5 rounded-lg text-xs font-bold border ${level === lv ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:bg-muted'}`}
                                >
                                    {lv === 1 ? t.level1 : lv === 2 ? t.level2 : t.level3}
                                </TiltGomokuButton>
                            ))}
                        </div>
                    )}
                    {mode === 'ai' && <p className="basis-full text-xs font-medium text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p>}
                    {mode === 'tsumego' && tsumegoPuzzle && (
                        <div className="basis-full rounded-2xl border border-primary/30 bg-primary/10 p-3 text-left text-xs my-1">
                            <div className="flex items-center justify-between">
                                <span className="font-black text-primary">🧩 {tsumegoPuzzle.title}</span>
                                <span className="text-[11px] font-bold text-muted-foreground">흑선 (Black to move)</span>
                            </div>
                            <p className="mt-1 text-muted-foreground">{tsumegoPuzzle.description}</p>
                            <p className="mt-1 font-bold text-primary">💡 힌트: {tsumegoPuzzle.hint}</p>
                            {tsumegoFeedback && (
                                <p className={`mt-2 font-black ${tsumegoFeedback.includes('정답') ? 'text-primary' : 'text-destructive'}`}>
                                    {tsumegoFeedback}
                                </p>
                            )}
                        </div>
                    )}
                    {moveCount > 0 && winner === null && (
                        <TiltGomokuButton
                            onClick={() => {
                                MobileHapticsPro.selection();
                                setPaused((value) => { if (value) setRestored(false); return !value; });
                            }}
                            className="min-h-11 px-3 rounded-lg border border-border text-xs font-bold text-muted-foreground hover:bg-muted"
                        >
                            {paused ? `▶ ${x.resume}` : `Ⅱ ${x.pause}`}
                        </TiltGomokuButton>
                    )}
                    <TiltGomokuButton
                        onClick={() => {
                            MobileHapticsPro.selection();
                            setMuted((value) => !value);
                        }}
                        ariaPressed={muted}
                        ariaLabel={muted ? portalLabels.unmute : portalLabels.mute}
                        title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
                        className="min-h-11 px-3 py-1.5 rounded-lg border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                        <span className="hidden sm:inline">{muted ? portalLabels.unmute : portalLabels.mute}</span>
                    </TiltGomokuButton>
                    <TiltGomokuButton
                        onClick={() => {
                            MobileHapticsPro.light();
                            togglePortal();
                        }}
                        ariaPressed={isImmersive}
                        ariaLabel={isImmersive ? portalLabels.exit : portalLabels.enter}
                        title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
                        className="min-h-11 px-3 py-1.5 rounded-lg border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                        <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
                    </TiltGomokuButton>
                {mode === 'ai' && record && (record.w + record.l + record.d > 0) && (
                    <span className="ml-auto text-xs font-bold text-muted-foreground uppercase tracking-widest">
                        {t.record} {record.w}–{record.l}{record.d ? `–${record.d}` : ''}
                    </span>
                )}
            </div>

            {(paused || restored) && (
                <div className="mb-3 rounded-xl border border-border bg-muted/40 p-3 text-center text-xs font-bold text-muted-foreground" role="status">
                    {restored ? `${x.restored} · ` : ''}{x.paused}
                </div>
            )}

            {/* Always-visible full-board overview: color-independent shapes so the whole
                tactical picture stays legible even when the interactive board below is
                scrolled to a corner. */}
            <div className="mb-3 flex justify-center" aria-hidden="true">
                <div className="grid gap-px bg-[#d4c38d]/60 p-1 rounded-lg" style={{ gridTemplateColumns: `repeat(${SIZE}, 1fr)`, width: 180, height: 180 }}>
                    {board.map((stone, i) => (
                        <div key={i} className={`relative flex items-center justify-center bg-[#f3e5ab] ${i === lastMove ? 'ring-1 ring-primary z-10' : ''}`}>
                            {stone === 1 && <img src={GOMOKU_SPRITES.black} alt="" draggable={false} className="h-[70%] w-[70%] object-contain" />}
                            {stone === 2 && <img src={GOMOKU_SPRITES.white} alt="" draggable={false} className="h-[70%] w-[70%] object-contain" />}
                        </div>
                    ))}
                </div>
            </div>
            <p className="mb-3 text-center text-xs font-bold text-muted-foreground uppercase tracking-widest">{x.overview}</p>

            <div className="overflow-x-auto pb-2">
            <div className="relative bg-[#f3e5ab] rounded-sm shadow-inner border-[6px] border-[#d4c38d]" style={{ width: BOARD_PX + 16, height: BOARD_PX + 16, padding: 8 }}>
                {/* Board Lines */}
                <div className="absolute inset-2 grid grid-cols-14 grid-rows-14 pointer-events-none">
                    {Array.from({ length: 196 }).map((_, i) => (
                        <div key={i} className="border-t border-l border-foreground/20" />
                    ))}
                </div>

                {/* Stone Layer */}
                <div
                    className={`relative grid transition-opacity motion-reduce:transition-none ${thinking || paused ? 'opacity-70' : ''}`}
                    style={{ gridTemplateColumns: `repeat(${SIZE}, ${CELL}px)`, gridTemplateRows: `repeat(${SIZE}, ${CELL}px)`, width: BOARD_PX, height: BOARD_PX }}
                    role="grid" aria-label={t.boardLabel}
                >
                    {board.map((stone, i) => (
                        <button
                            type="button"
                            key={i}
                            ref={(node) => { cellRefs.current[i] = node; }}
                            onClick={() => handleClick(i)}
                            onFocus={() => setFocusIndex(i)}
                            onKeyDown={(event) => moveBoardFocus(event, i)}
                            tabIndex={focusIndex === i ? 0 : -1}
                            role="gridcell"
                            aria-label={`${String.fromCharCode(65 + (i % SIZE))}${Math.floor(i / SIZE) + 1}, ${stone === null ? t.empty : `${stone === 1 ? t.black : t.white} ${t.stone}`}${i === lastMove ? `, ${t.lastMove}` : ''}`}
                            className="relative flex items-center justify-center group focus-visible:z-20 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-[-4px] focus-visible:outline-primary"
                        >
                            {/* Hover Ghost */}
                            {stone === null && winner === null && !thinking && !paused && (
                                <div className={`absolute w-[80%] h-[80%] rounded-full opacity-0 group-hover:opacity-30 transition-opacity motion-reduce:transition-none ${isBlackTurn ? 'bg-foreground' : 'bg-card shadow-sm'}`} />
                            )}
                            {/* Real Stone */}
                            {stone !== null && (
                                <div className={`relative flex h-[85%] w-[85%] items-center justify-center ${i === freshMove ? 'animate-in zoom-in-75 motion-reduce:transform-none motion-reduce:transition-none motion-reduce:animate-none' : ''}`}>
                                    <img src={stone === 1 ? GOMOKU_SPRITES.black : GOMOKU_SPRITES.white} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain drop-shadow-md" />
                                    {i === lastMove && (
                                        <>
                                            <div className="absolute inset-[-3px] rounded-full ring-2 ring-primary" />
                                            <div className="pointer-events-none absolute inset-[-6px] rounded-full border border-primary/60 animate-ping opacity-60 motion-reduce:hidden" />
                                        </>
                                    )}
                                    {winningLine && winningLine.includes(i) && (
                                        <div className="absolute inset-[-4px] rounded-full ring-4 ring-warning animate-pulse shadow-md z-10" />
                                    )}
                                </div>
                            )}
                        </button>
                    ))}
                </div>

                {winner !== null && (
                    <div className="absolute inset-0 z-10 bg-background/60 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in zoom-in-95 motion-reduce:animate-none" role="status" aria-live="assertive">
                        <div className="bg-card p-6 sm:p-8 rounded-3xl shadow-xl border border-border text-center max-w-sm w-full mx-4 flex flex-col items-center">
                            <img src={GOMOKU_UI_SPRITES.trophy} alt="" className="size-16 object-contain mb-2 drop-shadow-md" />
                            <h4 className="text-3xl font-black text-foreground mb-2">{winLabel}</h4>
                            <p className="text-muted-foreground mb-2 uppercase tracking-widest font-bold text-xs">{t.over}</p>
                            <p className="text-sm text-muted-foreground mb-1">{moveCount} {x.moves}</p>
                            {winner !== 0 && <p className="text-xs text-muted-foreground mb-4 max-w-xs mx-auto">{x.nextGoal}</p>}
                            {aiReview && <div className="mb-5 max-w-xs mx-auto rounded-2xl border border-warning/40 bg-warning/10 p-3 text-left text-xs text-foreground"><p className="font-black text-warning">{aiInfo.review} · {coordinate(aiReview.index)}</p><p className="mt-1">{aiInfo.threats[aiReview.threat]}</p><p className="mt-1 text-xs text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p></div>}
                            <div className="flex flex-wrap justify-center gap-2">
                                <TiltGomokuButton
                                    onClick={() => {
                                        MobileHapticsPro.light();
                                        handleShareCard();
                                    }}
                                    className="min-h-11 px-4 py-2 rounded-xl border border-primary/40 bg-primary/10 text-xs font-bold text-primary hover:bg-primary/20 transition-colors flex items-center gap-1.5"
                                >
                                    {shareCardCopied ? <Check className="size-4" /> : <Camera className="size-4" />}
                                    <span>{shareCardCopied ? '카드 복사됨!' : '스냅샷 카드'}</span>
                                </TiltGomokuButton>
                                <TiltGomokuButton
                                    onClick={() => {
                                        MobileHapticsPro.selection();
                                        reset();
                                    }}
                                    className="min-h-11 px-6 py-2 bg-primary text-primary-foreground rounded-xl font-bold text-xs shadow-md hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                >
                                    {t.reset}
                                </TiltGomokuButton>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            </div>

            <div className="mt-6 flex justify-center gap-6 text-xs text-muted-foreground font-medium uppercase tracking-widest opacity-50">
                <div className="flex items-center gap-1"><span>⚫</span> {t.black}</div>
                <div className="flex items-center gap-1"><span>⚪</span> {t.white}</div>
            </div>
            </div>
        </div>
    );
};

export default Gomoku;
