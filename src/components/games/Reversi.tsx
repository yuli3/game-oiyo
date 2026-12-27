import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Check, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { GameContainer } from '../ui/game/GamePrimitives';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import type { Locale } from '../../lib/i18n';
import { createReversi, playReversi, restoreReversi, reversiAnalysis, reversiBestMove, reversiFlips, reversiMoveReview, reversiMoves, type ReversiMoveReview, type ReversiState } from '../../lib/games/reversi';
import {
    buildRoomInviteUrl,
    createInitialReversiProfile,
    generateRoomCode,
    isValidRoomCode,
    parseRoomCodeFromSearch,
    recordReversiAiMatch,
    tierForElo,
    type ReversiAiProfile,
} from '../../lib/games/reversi-arena';
import {
    connectLiveRoom,
    type LiveRoomClient,
    type LiveRoomSnapshot,
    type LiveRoomStatus,
} from '../../lib/games/live-room-client';
import type { AiLevel, GameMode } from '../../lib/games/ai/types';
import { getRecord, recordResult, type GameRecord } from '../../lib/games/records';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { clearReversiSave, loadReversiSave, storeReversiSave } from '../../lib/games/active-game-save';
import { REVERSI_SPRITES, REVERSI_UI_SPRITES, getSpriteUrl } from '../../lib/games/sprites';
import { celebrate } from '../../lib/games/celebration';
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import {
    createShareCardCanvas,
    copyOrDownloadShareCard,
    type ShareCardOutcome,
} from '../../lib/games/share-card';
import { shareCardLabel } from '../../lib/games/share-labels';
import { pickText } from "../../lib/games/pick-text";

function TiltReversiButton({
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

const SIZE = 8;
const AI_PLAYER = 2; // AI plays white; human opens as black
const AI_DELAY_MS = 500;

const i18n: Record<Locale, {
    title: string; turn: string; black: string; white: string; win: string; over: string; reset: string; score: string;
    modeLocal: string; modeAi: string; level1: string; level2: string; level3: string;
    thinking: string; youWin: string; aiWins: string; draw: string; record: string; board: string; pause: string; resume: string; restored: string; passed: (side: string) => string; moves: string; mobility: string; corners: string; share: string; next: string; square: (row: number, column: number, state: string) => string;
}> = {
    ko: { title: "리버시", turn: "차례", black: "흑", white: "백", win: "승리!", over: "게임 종료", reset: "새 게임", score: "점수", modeLocal: "2인 대전", modeAi: "AI 대전", level1: "견습생", level2: "숙련가", level3: "명인", thinking: "상대가 수를 읽고 있습니다…", youWin: "당신의 승리!", aiWins: "AI 승리", draw: "무승부", record: "전적", board: "리버시 판", pause: "일시정지", resume: "계속하기", restored: "이전 대국을 복원했어요", passed: s => `${s}은 둘 곳이 없어 차례를 넘깁니다`, moves: "착수", mobility: "가능한 수", corners: "모서리", share: "결과 복사", next: "다음 목표: 모서리를 먼저 확보하세요", square: (r, c, s) => `${r}행 ${c}열, ${s}` },
    en: { title: "Reversi", turn: "Turn", black: "Black", white: "White", win: "Wins!", over: "Game Over", reset: "New Game", score: "Score", modeLocal: "2 Players", modeAi: "vs AI", level1: "Apprentice", level2: "Adept", level3: "Master", thinking: "Your opponent is reading the board…", youWin: "You win!", aiWins: "AI wins", draw: "Draw", record: "Record", board: "Reversi board", pause: "Pause", resume: "Resume", restored: "Previous match restored", passed: s => `${s} has no legal move and passes`, moves: "Moves", mobility: "Legal moves", corners: "Corners", share: "Copy result", next: "Next goal: secure a corner first", square: (r, c, s) => `Row ${r}, column ${c}, ${s}` },
    ja: { title: "リバーシ", turn: "手番", black: "黒", white: "白", win: "勝利！", over: "ゲーム終了", reset: "新しい対局", score: "スコア", modeLocal: "2人対戦", modeAi: "AI対戦", level1: "見習い", level2: "熟練者", level3: "名人", thinking: "相手が盤面を読んでいます…", youWin: "あなたの勝ち！", aiWins: "AIの勝ち", draw: "引き分け", record: "戦績", board: "リバーシ盤", pause: "一時停止", resume: "再開", restored: "前の対局を復元しました", passed: s => `${s}は置ける場所がなくパスします`, moves: "手数", mobility: "合法手", corners: "隅", share: "結果をコピー", next: "次の目標：先に隅を確保", square: (r, c, s) => `${r}行 ${c}列、${s}` },
    zh: { title: "黑白棋", turn: "回合", black: "黑", white: "白", win: "获胜！", over: "游戏结束", reset: "新对局", score: "分数", modeLocal: "双人对战", modeAi: "人机对战", level1: "学徒", level2: "行家", level3: "大师", thinking: "对手正在读盘…", youWin: "你赢了！", aiWins: "AI 获胜", draw: "平局", record: "战绩", board: "黑白棋棋盘", pause: "暂停", resume: "继续", restored: "已恢复上一局", passed: s => `${s}无合法落子，跳过回合`, moves: "步数", mobility: "合法位置", corners: "角", share: "复制结果", next: "下个目标：先占一个角", square: (r, c, s) => `第 ${r} 行，第 ${c} 列，${s}` },
    fr: { title: "Reversi", turn: "Tour", black: "Noir", white: "Blanc", win: "gagne !", over: "Partie terminée", reset: "Nouvelle partie", score: "Score", modeLocal: "2 joueurs", modeAi: "contre l'IA", level1: "Apprenti", level2: "Adepte", level3: "Maître", thinking: "Votre adversaire lit le plateau…", youWin: "Vous gagnez !", aiWins: "L'IA gagne", draw: "Match nul", record: "Bilan", board: "Plateau de Reversi", pause: "Pause", resume: "Reprendre", restored: "Partie restaurée", passed: s => `${s} ne peut pas jouer et passe`, moves: "Coups", mobility: "Coups légaux", corners: "Coins", share: "Copier le résultat", next: "Prochain objectif : prenez un coin", square: (r, c, s) => `Ligne ${r}, colonne ${c}, ${s}` },
    es: { title: "Reversi", turn: "Turno", black: "Negras", white: "Blancas", win: "¡gana!", over: "Fin de la partida", reset: "Nueva partida", score: "Puntos", modeLocal: "2 jugadores", modeAi: "contra la IA", level1: "Aprendiz", level2: "Experto", level3: "Maestro", thinking: "Tu rival está leyendo el tablero…", youWin: "¡Has ganado!", aiWins: "Gana la IA", draw: "Tablas", record: "Historial", board: "Tablero de Reversi", pause: "Pausa", resume: "Continuar", restored: "Partida restaurada", passed: s => `${s} no tiene jugada y pasa`, moves: "Jugadas", mobility: "Jugadas legales", corners: "Esquinas", share: "Copiar resultado", next: "Siguiente meta: asegura una esquina", square: (r, c, s) => `Fila ${r}, columna ${c}, ${s}` },
};

const AI_INFO: Record<Locale,{difficulty:string;level:Record<AiLevel,string>;review:string;corner:string;edge:string;flips:string;mobility:string}>={
 ko:{difficulty:'AI 탐색',level:{1:'상위 4개 · 뒤집기 우선',2:'2수 · 위치와 이동성',3:'4수 · 위치와 이동성'},review:'패배 복기',corner:'모서리 확보',edge:'변 확보',flips:'개 뒤집기',mobility:'내 다음 수'},
 en:{difficulty:'AI search',level:{1:'top 4 · max flips',2:'2 ply · position/mobility',3:'4 ply · position/mobility'},review:'Loss review',corner:'secured corner',edge:'secured edge',flips:'flips',mobility:'your replies'},
 ja:{difficulty:'AI探索',level:{1:'上位4手 · 返し優先',2:'2 ply · 位置と手数',3:'4 ply · 位置と手数'},review:'敗局の振り返り',corner:'隅を確保',edge:'辺を確保',flips:'枚返し',mobility:'次の合法手'},
 zh:{difficulty:'AI搜索',level:{1:'前4候选 · 翻子优先',2:'2 ply · 位置与行动力',3:'4 ply · 位置与行动力'},review:'败局复盘',corner:'占据角',edge:'占据边',flips:'枚翻转',mobility:'你的后续着法'},
 fr:{difficulty:'Recherche IA',level:{1:'top 4 · prises max',2:'2 ply · position/mobilité',3:'4 ply · position/mobilité'},review:'Revoir la défaite',corner:'coin sécurisé',edge:'bord sécurisé',flips:'retournements',mobility:'vos réponses'},
 es:{difficulty:'Búsqueda IA',level:{1:'top 4 · giros máximos',2:'2 ply · posición/movilidad',3:'4 ply · posición/movilidad'},review:'Revisión de derrota',corner:'esquina asegurada',edge:'borde asegurado',flips:'giros',mobility:'tus respuestas'},
};

const Reversi: React.FC<{ locale?: Locale }> = ({ locale = 'ko' }) => {
    const t = i18n[locale] ?? i18n.en;
    const aiInfo=AI_INFO[locale]??AI_INFO.en;
    const reducedMotion = usePrefersReducedMotion();

    const [game, setGame] = useState<ReversiState>(createReversi);
    // Default to AI so solo visitors get an immediate opponent instead of bouncing on a dead hotseat turn.
    const [mode, setMode] = useState<GameMode>('ai');
    const [level, setLevel] = useState<AiLevel>(2);
    const [thinking, setThinking] = useState(false);
    const [record, setRecord] = useState<GameRecord | null>(null);
    const [paused, setPaused] = useState(false);
    const [restored, setRestored] = useState(false);
    const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });

    const [muted, setMuted] = useState<boolean>(() => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage.getItem('reversi_sound_muted') === 'true';
            }
        } catch {}
        return false;
    });
    const mutedRef = useRef(muted);
    useEffect(() => {
        mutedRef.current = muted;
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.setItem('reversi_sound_muted', String(muted));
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

    const [lastAiReview, setLastAiReview] = useState<ReversiMoveReview | null>(null);
    const [aiProfile, setAiProfile] = useState<ReversiAiProfile>(() => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                const raw = window.localStorage.getItem('oiyo:reversi-elo:v1');
                if (raw) return { ...createInitialReversiProfile(), ...JSON.parse(raw) };
            }
        } catch {}
        return createInitialReversiProfile();
    });
    const [lastEloDelta, setLastEloDelta] = useState<number | null>(null);
    const [roomCode, setRoomCode] = useState<string | null>(() => {
        if (typeof window === 'undefined') return null;
        return parseRoomCodeFromSearch(window.location.search);
    });
    const [roomInput, setRoomInput] = useState('');
    const [roomCopied, setRoomCopied] = useState(false);
    const [onlineStatus, setOnlineStatus] = useState<LiveRoomStatus>('idle');
    const [onlineSeat, setOnlineSeat] = useState<string | null>(null);
    const [onlinePlayers, setOnlinePlayers] = useState(0);
    const liveRoomRef = useRef<LiveRoomClient<{
        board: (0 | 1 | 2)[];
        turn: 1 | 2;
        winner: 1 | 2 | 'draw' | null;
        lastMove: number | null;
        passedBy: 1 | 2 | null;
    }> | null>(null);
    const aiTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const syncRemoteSnapshot = useCallback((snap: LiveRoomSnapshot<{
        board: (0 | 1 | 2)[];
        turn: 1 | 2;
        winner: 1 | 2 | 'draw' | null;
        lastMove: number | null;
        passedBy: 1 | 2 | null;
    }>) => {
        setOnlinePlayers(snap.connectedPlayers);
        const remote = snap.state;
        const board = remote.board.map((c) => (c === 0 ? null : c));
        const moves = board.filter((c) => c !== null).length - 4;
        setGame({
            board,
            current: remote.turn,
            status: remote.winner !== null ? 'over' : 'playing',
            winner: remote.winner === null ? null : remote.winner === 'draw' ? 0 : remote.winner,
            moves: Math.max(0, moves),
            passed: remote.passedBy,
        });
    }, []);

    const joinOnlineRoom = useCallback((code: string) => {
        if (!isValidRoomCode(code)) return;
        liveRoomRef.current?.close();
        setMode('local');
        setRoomCode(code);
        try {
            const client = connectLiveRoom<{
                board: (0 | 1 | 2)[];
                turn: 1 | 2;
                winner: 1 | 2 | 'draw' | null;
                lastMove: number | null;
                passedBy: 1 | 2 | null;
            }>({
                gamePrefix: 'reversi',
                roomCode: code,
                onStatus: setOnlineStatus,
                onJoined: (seatId, snap) => {
                    setOnlineSeat(seatId);
                    syncRemoteSnapshot(snap);
                },
                onSnapshot: syncRemoteSnapshot,
            });
            liveRoomRef.current = client;
        } catch {
            setOnlineStatus('error');
        }
    }, [syncRemoteSnapshot]);

    const leaveOnlineRoom = useCallback(() => {
        liveRoomRef.current?.close();
        liveRoomRef.current = null;
        setOnlineStatus('idle');
        setOnlineSeat(null);
        setOnlinePlayers(0);
    }, []);

    useEffect(() => {
        if (roomCode && onlineStatus === 'idle' && typeof window !== 'undefined' && parseRoomCodeFromSearch(window.location.search) === roomCode) {
            joinOnlineRoom(roomCode);
        }
        return () => { liveRoomRef.current?.close(); };
    }, []);
    const audio = useRef<AudioContext | null>(null);
    const tone = useCallback((frequency: number, duration = .08) => {
        if (mutedRef.current || typeof window === 'undefined') return;
        const context = audio.current ?? new AudioContext();
        audio.current = context;
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.035, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + duration);
    }, []);

    const playDiskFlip = useCallback((flipsCount: number) => {
        if (mutedRef.current || typeof window === 'undefined') return;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const context = audio.current ?? new AudioCtx();
        audio.current = context;
        const now = context.currentTime;
        const count = Math.min(6, Math.max(1, flipsCount));
        for (let i = 0; i < count; i++) {
            const start = now + i * 0.035;
            const osc = context.createOscillator();
            const gain = context.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(540 + i * 40, start);
            osc.frequency.exponentialRampToValueAtTime(180, start + 0.05);
            gain.gain.setValueAtTime(0.045, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.05);
            osc.connect(gain).connect(context.destination);
            osc.start(start);
            osc.stop(start + 0.05);
        }
    }, []);

    const initGame = useCallback(() => {
        clearReversiSave();
        if (aiTimer.current) clearTimeout(aiTimer.current);
        setGame(createReversi()); setThinking(false); setPaused(false); setRestored(false); setLastAiReview(null); setLastPlace(null);
    }, []);

    useEffect(() => {
        const restored = loadReversiSave();
        if (restored) {
            if (aiTimer.current) clearTimeout(aiTimer.current);
            const next = restoreReversi(restored.board, restored.isBlackTurn ? 1 : 2);
            if (next) setGame(next);
            setMode(restored.mode);
            setLevel(restored.level);
            setThinking(false); setPaused(true); setRestored(true);
        } else {
            initGame();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { setRecord(getRecord('reversi')); }, []);
    useEffect(() => () => { if (aiTimer.current) clearTimeout(aiTimer.current); void audio.current?.close(); }, []);
    useEffect(() => { const hidden = () => { if (document.hidden && game.status === 'playing') { setPaused(true); setThinking(false); if (aiTimer.current) clearTimeout(aiTimer.current); } }; document.addEventListener('visibilitychange', hidden); return () => document.removeEventListener('visibilitychange', hidden); }, [game.status]);

    useEffect(() => {
        if (game.status === 'over') { clearReversiSave(); return; }
        storeReversiSave({ board: game.board, isBlackTurn: game.current === 1, mode, level });
    }, [game, mode, level]);

    const [lastPlace, setLastPlace] = useState<{ index: number; flips: number[]; key: number } | null>(null);
    const [hoveredCell, setHoveredCell] = useState<number | null>(null);
    const [shareCardOutcome, setShareCardOutcome] = useState<ShareCardOutcome | null>(null);
    const flipKey = useRef(0);
    const applyMove = (index: number) => {
        const review = game.current === AI_PLAYER ? reversiMoveReview(game.board, index, AI_PLAYER) : null;
        const prevBoard = game.board;
        const next = playReversi(game, index);
        if (next === game) {
            tone(150);
            return false;
        }
        if (review) setLastAiReview(review);
        const flips = prevBoard.flatMap((cell, i) => cell !== null && next.board[i] !== cell && i !== index ? [i] : []);
        flipKey.current += 1;
        setLastPlace({ index, flips, key: flipKey.current });
        setGame(next);
        setRestored(false);
        setHoveredCell(null);
        if (flips.length > 0) {
            playDiskFlip(flips.length);
            if (flips.length >= 3) MobileHapticsPro.medium();
            else MobileHapticsPro.light();
        } else {
            MobileHapticsPro.light();
            tone(next.status === 'over' ? 880 : next.passed ? 260 : 520, next.status === 'over' ? .24 : .08);
        }
        if (next.status === 'over') {
            if (next.winner === 1) MobileHapticsPro.success();
            else if (next.winner === 2) MobileHapticsPro.error();
            if (mode === 'ai') {
                const outcome = next.winner === 0 ? 'draw' : next.winner === AI_PLAYER ? 'loss' : 'win';
                setRecord(recordResult('reversi', outcome === 'draw' ? 'd' : outcome === 'loss' ? 'l' : 'w'));
                setAiProfile((prev) => {
                    const updated = recordReversiAiMatch(prev, level, outcome);
                    setLastEloDelta(updated.delta);
                    try {
                        if (typeof window !== 'undefined' && window.localStorage) {
                            window.localStorage.setItem('oiyo:reversi-elo:v1', JSON.stringify(updated.profile));
                        }
                    } catch {}
                    return updated.profile;
                });
            }
        }
        return true;
    };

    const handleClick = (index: number) => {
        if (game.status === 'over' || thinking || paused) return;
        if (mode === 'ai' && game.current === 2) return;
        if (onlineStatus === 'connected' && liveRoomRef.current) {
            const myMark = onlineSeat === 'seat-1' ? 1 : onlineSeat === 'seat-2' ? 2 : null;
            if (myMark === null || game.current !== myMark) return;
            liveRoomRef.current.sendMove({ index });
            return;
        }
        applyMove(index);
    };

    // AI turn — also refires after a human pass (board dep) since turn may stay with the AI.
    useEffect(() => {
        if (mode !== 'ai' || game.status === 'over' || game.current === 1 || paused) return;
        setThinking(true);
        aiTimer.current = setTimeout(() => {
            const move = reversiBestMove(game.board, AI_PLAYER, level);
            setThinking(false);
            if (move >= 0) applyMove(move);
        }, AI_DELAY_MS);
        return () => { if (aiTimer.current) clearTimeout(aiTimer.current); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, game, paused, level]);

    const switchMode = (m: GameMode) => {
        if (m === mode) return;
        setMode(m);
        initGame();
    };

    const bCount = game.board.filter(v => v === 1).length;
    const wCount = game.board.filter(v => v === 2).length;
    const validMoves = game.status === 'playing' && !paused && !(mode === 'ai' && game.current === 2)
        ? reversiMoves(game.board, game.current)
        : [];

    const winLabel = game.winner === 0 ? t.draw
        : mode === 'ai' ? (game.winner === AI_PLAYER ? t.aiWins : t.youWin)
        : `${game.winner === 1 ? t.black : t.white} ${t.win}`;
    const analysis = reversiAnalysis(game, 1);
    const previewFlips = hoveredCell !== null && validMoves.includes(hoveredCell)
        ? reversiFlips(game.board, hoveredCell, game.current)
        : [];

    const handleShareCard = useCallback(async () => {
        try {
            const canvas = createShareCardCanvas({
                title: t.title,
                subtitle: mode === 'ai' ? `VS AI (LEVEL ${level})` : '2 PLAYERS',
                score: `${bCount}-${wCount}`,
                slug: 'reversi',
                qrUrl: typeof window !== 'undefined' ? window.location.href : undefined,
                customStats: [
                    { label: 'WINNER', value: winLabel },
                    { label: 'TURNS', value: game.moves },
                    { label: 'CORNERS', value: analysis.corners },
                ],
            });
            const outcome = await copyOrDownloadShareCard(canvas, `oiyo-reversi-${bCount}v${wCount}.png`);
            setShareCardOutcome(outcome);
            setTimeout(() => setShareCardOutcome(null), 2500);
        } catch {}
    }, [analysis.corners, bCount, game.moves, level, mode, t.title, wCount, winLabel]);

    const handleKey = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => { if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return; event.preventDefault(); let next=index; if(event.key==='ArrowLeft')next=Math.max(0,index-1);if(event.key==='ArrowRight')next=Math.min(63,index+1);if(event.key==='ArrowUp')next=Math.max(0,index-8);if(event.key==='ArrowDown')next=Math.min(63,index+8);if(event.key==='Home')next=0;if(event.key==='End')next=63;document.querySelector<HTMLButtonElement>(`[data-reversi-cell="${next}"]`)?.focus(); };
    const share = async () => { try { await navigator.clipboard.writeText(`OIYO Reversi · ${bCount}-${wCount} · ${game.moves} moves · ${winLabel}`); } catch { /* best effort */ } };
    const createOrCopyFriendRoom = async () => {
        const code = roomCode ?? generateRoomCode();
        if (onlineStatus !== 'connected') {
            joinOnlineRoom(code);
        } else {
            setRoomCode(code);
        }
        try {
            const origin = typeof window !== 'undefined' ? window.location.origin : 'https://game.oiyo.net';
            const inviteUrl = buildRoomInviteUrl(origin, locale, code);
            await navigator.clipboard.writeText(inviteUrl);
            setRoomCopied(true);
            setTimeout(() => setRoomCopied(false), 2000);
        } catch { /* best effort */ }
    };

    return (
        <div
            ref={containerRef}
            data-game-surface
            className={
                isImmersive
                    ? "fixed inset-0 z-50 w-screen h-dvh bg-background p-3 sm:p-5 overflow-y-auto flex flex-col justify-between m-0 select-none"
                    : "relative"
            }
        >
            <GameContainer title={t.title} subtitle="Reversal Strategy" onReset={initGame}>
                {/* Mode + difficulty */}
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-border overflow-hidden" role="group" aria-label={`${t.modeLocal} / ${t.modeAi}`}>
                        {(['local', 'ai'] as GameMode[]).map((m) => (
                            <button key={m} onClick={() => switchMode(m)}
                                aria-pressed={mode === m}
                                className={`px-3 py-1.5 text-xs font-bold transition-colors ${mode === m ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted'}`}>
                                {m === 'local' ? t.modeLocal : t.modeAi}
                            </button>
                        ))}
                    </div>
                    {mode === 'ai' && (
                        <div className="inline-flex gap-1">
                            {([1, 2, 3] as AiLevel[]).map((lv) => (
                                <button key={lv} onClick={() => { setLevel(lv); initGame(); }}
                                    aria-pressed={level === lv}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${level === lv ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:bg-muted'}`}>
                                    {lv === 1 ? t.level1 : lv === 2 ? t.level2 : t.level3}
                                </button>
                            ))}
                        </div>
                    )}
                    {mode === 'ai' && <p className="basis-full text-xs font-medium text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p>}
                    {mode === 'ai' && (
                        <span className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                            <span>{tierForElo(aiProfile.elo)}</span>
                            <span className="tabular-nums">ELO {aiProfile.elo}</span>
                            {lastEloDelta !== null && (
                                <span className="tabular-nums opacity-80">({lastEloDelta >= 0 ? `+${lastEloDelta}` : lastEloDelta})</span>
                            )}
                            {aiProfile.streak >= 2 && <span>· {aiProfile.streak}연승</span>}
                        </span>
                    )}
                    {mode === 'local' && (
                        <div className="ml-auto flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={createOrCopyFriendRoom}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 text-xs font-bold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                            >
                                <span>{roomCode ? `#${roomCode}` : (pickText(locale, { ko: '실시간 친구 방 만들기', en: 'Create Live Room', ja: "友だちとライブ対戦ルームを作る", zh: "创建实时好友房间", fr: "Créer une partie en direct", es: "Crear sala en vivo" }))}</span>
                                <span className="opacity-80">{roomCopied ? (pickText(locale, { ko: '링크 복사됨!', en: 'Copied!', ja: "コピーしました！", zh: "已复制！", fr: "Copié !", es: "¡Copiado!" })) : (pickText(locale, { ko: '초대 복사', en: 'Copy Link', ja: "リンクをコピー", zh: "复制链接", fr: "Copier le lien", es: "Copiar enlace" }))}</span>
                            </button>
                            {onlineStatus === 'connected' ? (
                                <button
                                    type="button"
                                    onClick={leaveOnlineRoom}
                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border bg-muted/50 px-2.5 text-xs font-bold text-foreground hover:border-destructive hover:text-destructive"
                                >
                                    <span>{onlineSeat === 'seat-1' ? (pickText(locale, { ko: '흑(나)', en: 'Black', ja: "黒", zh: "黑", fr: "Noirs", es: "Negras" })) : onlineSeat === 'seat-2' ? (pickText(locale, { ko: '백(나)', en: 'White', ja: "白", zh: "白", fr: "Blancs", es: "Blancas" })) : (pickText(locale, { ko: '관전', en: 'Watch', ja: "観戦", zh: "观战", fr: "Regarder", es: "Ver" }))}</span>
                                    <span className="text-muted-foreground">· {onlinePlayers}/2</span>
                                    <span>✕</span>
                                </button>
                            ) : (
                                <form
                                    className="inline-flex items-center gap-1"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        if (isValidRoomCode(roomInput)) joinOnlineRoom(roomInput.trim());
                                    }}
                                >
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={4}
                                        value={roomInput}
                                        onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                        placeholder={pickText(locale, { ko: '4자리 코드', en: '4-digit', ja: "4桁", zh: "4位", fr: "4 chiffres", es: "4 dígitos" })}
                                        aria-label={pickText(locale, { ko: '친구 방 코드 4자리 입력', en: 'Enter 4-digit room code', ja: "4桁のルームコードを入力", zh: "输入4位房间码", fr: "Saisissez le code à 4 chiffres", es: "Introduce el código de 4 dígitos" })}
                                        className="min-h-11 w-20 rounded-xl border border-border bg-background px-2.5 text-center text-xs font-bold text-foreground placeholder:text-muted-foreground"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!isValidRoomCode(roomInput)}
                                        className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-2.5 text-xs font-bold text-foreground disabled:opacity-40 hover:border-primary hover:text-primary"
                                    >
                                        {pickText(locale, { ko: '입장', en: 'Join', ja: "参加", zh: "加入", fr: "Rejoindre", es: "Unirse" })}
                                    </button>
                                </form>
                            )}
                        </div>
                    )}
                    {mode === 'ai' && record && (record.w + record.l + record.d > 0) && (
                        <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                            {t.record} {record.w}–{record.l}{record.d ? `–${record.d}` : ''}
                        </span>
                    )}
                </div>

                <div className="flex justify-between items-center mb-6">
                    <div className="flex gap-4">
                        <div className={`flex items-center gap-2 p-3 rounded-2xl border ${!reducedMotion ? 'transition-all' : ''} ${game.current === 1 ? 'bg-primary/10 border-primary' : 'bg-muted border-transparent opacity-50'}`}>
                            <img src={REVERSI_SPRITES.black} alt="" draggable={false} className="h-4 w-4 object-contain" />
                            <span className="text-xs font-black">{t.black}: {bCount}</span>
                        </div>
                        <div className={`flex items-center gap-2 p-3 rounded-2xl border ${!reducedMotion ? 'transition-all' : ''} ${game.current === 2 ? 'bg-primary/10 border-primary' : 'bg-muted border-transparent opacity-50'}`}>
                            <img src={REVERSI_SPRITES.white} alt="" draggable={false} className="h-4 w-4 object-contain" />
                            <span className="text-xs font-black">{t.white}: {wCount}</span>
                        </div>
                    </div>
                    {thinking && <span className={`text-xs font-semibold text-muted-foreground ${!reducedMotion ? 'animate-pulse' : ''}`} aria-live="polite">{t.thinking}</span>}
                </div>

                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold" role="status" aria-live="polite">
                    <span>{restored ? t.restored : game.passed ? t.passed(game.passed === 1 ? t.black : t.white) : `${t.turn}: ${game.current === 1 ? t.black : t.white} · ${t.moves} ${game.moves}`}</span>
                    <div className="flex gap-2">
                        <button type="button" onClick={() => setPaused(value => !value)} className="min-h-11 rounded-xl border border-border px-3 text-xs font-bold text-muted-foreground hover:bg-muted" aria-pressed={paused}>{paused ? '▶' : 'Ⅱ'}<span className="sr-only">{paused ? t.resume : t.pause}</span></button>
                        <button
                            type="button"
                            onClick={() => setMuted((value) => !value)}
                            aria-pressed={muted}
                            aria-label={muted ? portalLabels.unmute : portalLabels.mute}
                            title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
                            className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                            <span className="hidden sm:inline">{muted ? portalLabels.unmute : portalLabels.mute}</span>
                        </button>
                        <button
                            type="button"
                            onClick={togglePortal}
                            aria-pressed={isImmersive}
                            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
                            title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
                            className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                            {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                            <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
                        </button>
                    </div>
                </div>

            <div className="relative mx-auto grid aspect-square w-full max-w-[352px] grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border-2 border-primary bg-primary/70 shadow-inner" role="grid" aria-label={t.board}>
                {game.board.map((cell, i) => (
                    <button
                        key={i}
                        onClick={() => handleClick(i)}
                        onKeyDown={(event) => handleKey(event, i)}
                        onMouseEnter={() => setHoveredCell(i)}
                        onMouseLeave={() => setHoveredCell(null)}
                        onFocus={() => setHoveredCell(i)}
                        onBlur={() => setHoveredCell(null)}
                        data-reversi-cell={i}
                        type="button"
                        role="gridcell"
                        aria-label={t.square(Math.floor(i / SIZE) + 1, (i % SIZE) + 1, cell === 1 ? t.black : cell === 2 ? t.white : validMoves.includes(i) ? t.turn : t.board)}
                        aria-disabled={game.status === 'over' || paused || thinking || (mode === 'ai' && game.current === 2)}
                        className={`relative flex min-h-10 min-w-10 items-center justify-center border border-primary-foreground/25 ${!reducedMotion ? 'transition-colors' : ''} ${
                            validMoves.includes(i) ? 'bg-primary/60 hover:bg-primary/40 cursor-pointer' : 'bg-primary/80'
                        } ${previewFlips.includes(i) ? 'ring-2 ring-chart-4/90' : ''}`}
                    >
                        {validMoves.includes(i) && (
                            hoveredCell === i && previewFlips.length > 0 ? (
                                <span className="text-xs font-black text-chart-4 bg-background/90 px-1 py-0.5 rounded shadow-xs scale-90 pointer-events-none z-10">
                                    +{previewFlips.length}
                                </span>
                            ) : (
                                <div className="h-2.5 w-2.5 rounded-full border-2 border-primary-foreground bg-foreground/70" />
                            )
                        )}
                        {cell !== null && (
                            <img
                                key={lastPlace?.flips.includes(i) ? `flip-${lastPlace.key}-${i}` : lastPlace?.index === i ? `place-${lastPlace.key}` : `disc-${i}`}
                                src={cell === 1 ? REVERSI_SPRITES.black : REVERSI_SPRITES.white}
                                alt=""
                                draggable={false}
                                className={`pointer-events-none h-[85%] w-[85%] object-contain drop-shadow-md ${
                                    lastPlace && lastPlace.flips.includes(i) && !reducedMotion
                                        ? 'oiyo-disc-flip'
                                        : lastPlace?.index === i && !reducedMotion
                                            ? 'animate-in zoom-in-75 duration-300'
                                            : ''
                                }`}
                            />
                        )}
                    </button>
                ))}

                {game.status === 'over' && (
                    <div className={`absolute inset-0 z-10 bg-background/60 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center ${!reducedMotion ? 'animate-in fade-in zoom-in-95' : ''}`}>
                        <div className="m-3 rounded-3xl border-4 border-primary/20 bg-card p-5 text-center shadow-xl">
                            <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/20 p-2 mx-auto mb-2">
                                <img
                                    src={REVERSI_UI_SPRITES.trophy}
                                    alt="Result"
                                    className="size-10 object-contain drop-shadow-md animate-bounce"
                                    draggable={false}
                                />
                            </div>
                            <h4 className="text-2xl font-black text-foreground mb-2">{winLabel}</h4>
                            <p className="text-sm font-bold text-muted-foreground">{bCount}–{wCount} · {t.moves} {game.moves}</p><p className="text-xs font-bold text-muted-foreground">{t.mobility} {analysis.mobility} · {t.corners} {analysis.corners}</p><p className="mt-1 text-xs font-bold text-primary">{t.next}</p>
                            {mode === 'ai' && game.winner === AI_PLAYER && lastAiReview && <div className="mx-auto mt-3 max-w-xs rounded-2xl border border-warning/40 bg-warning/10 p-3 text-left text-xs text-foreground"><p className="font-black text-warning">{aiInfo.review} · {String.fromCharCode(65+lastAiReview.index%8)}{8-Math.floor(lastAiReview.index/8)}</p><p className="mt-1">{lastAiReview.corner?aiInfo.corner:lastAiReview.edge?aiInfo.edge:`${lastAiReview.flips} ${aiInfo.flips}`} · {aiInfo.mobility} ${lastAiReview.opponentMobility}</p><p className="mt-1 text-xs text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p></div>}
                            <div className="mt-4 flex flex-wrap justify-center gap-2">
                                <TiltReversiButton
                                    onClick={handleShareCard}
                                    className="min-h-11 px-4 py-2 rounded-xl border border-primary/40 bg-primary/10 shadow-xs text-xs font-bold text-primary hover:bg-primary/20 transition-colors flex items-center gap-1.5"
                                >
                                    {shareCardOutcome ? <Check className="size-4 text-primary" /> : <span>🖼️</span>}
                                    <span>{shareCardLabel(locale, shareCardOutcome)}</span>
                                </TiltReversiButton>
                                <TiltReversiButton onClick={initGame} className="min-h-11 rounded-xl bg-primary px-5 font-black text-primary-foreground">
                                    {t.reset}
                                </TiltReversiButton>
                                <TiltReversiButton onClick={share} className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground">
                                    {t.share}
                                </TiltReversiButton>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </GameContainer>
        </div>
    );
};

export default Reversi;
