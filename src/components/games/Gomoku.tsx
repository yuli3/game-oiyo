import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Maximize2, Minimize2, RotateCcw, Share2, Volume2, VolumeX, ZoomOut } from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import type { Locale } from '../../lib/i18n';
import { gomokuBestMove, gomokuThreatAt, type GomokuThreat } from '../../lib/games/ai/gomoku';
import type { AiLevel, GameMode } from '../../lib/games/ai/types';
import { getRecord, recordResult, type GameRecord } from '../../lib/games/records';
import { clearGomokuSaveV2, loadGomokuSaveV2, storeGomokuSaveV2 } from '../../lib/games/gomoku-save';
import { createGomokuBoard, getGomokuWinningIndices, GOMOKU_SIZE, placeGomokuStone, type GomokuCell, type GomokuPlayer } from '../../lib/games/gomoku';
import { GOMOKU_UI_SPRITES } from '../../lib/games/sprites';
import { createShareCardCanvas, copyOrDownloadShareCard, type ShareCardOutcome } from '../../lib/games/share-card';
import { shareCardSavedLabel } from '../../lib/games/share-labels';
import { getDailyStreak, getTodayDateStr, isDailyPuzzleCompleted, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { dayIndex } from '../../lib/games/daily';
import { createHaptics, readHapticsEnabled, type HapticKind, type Haptics } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { createGomokuSfx, type GomokuSfx } from '../../lib/games/gomoku-sfx';
import { gomokuCoordinate, gomokuTapAction, type GomokuPointer } from '../../lib/games/gomoku-board-geometry';
import { judgeVcfMove, vcfFirstMove } from '../../lib/games/gomoku-vcf';
import {
    decodeGomokuPuzzle, gomokuDailyIndex, gomokuPuzzleBoard, gomokuPuzzleStars, gomokuStageUnlocked, loadGomokuPuzzleProgress,
    recordGomokuStage, storeGomokuPuzzleProgress, type GomokuPuzzle, type GomokuPuzzleProgress,
} from '../../lib/games/gomoku-puzzles';
import GomokuBoardCanvas from './GomokuBoardCanvas';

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

const AI_INFO: Record<Locale, { difficulty:string; level:Record<AiLevel,string>; review:string; threats:Record<GomokuThreat,string> }> = {
    ko:{difficulty:'AI 탐색',level:{1:'상위 5개 후보 변주',2:'1수 패턴 최선',3:'상위 6개 · 2수 응답'},review:'패배 복기',threats:{five:'오목 완성', 'open-four':'양쪽이 열린 4', four:'한쪽이 열린 4', 'open-three':'양쪽이 열린 3', none:'마지막 강제 수'}},
    en:{difficulty:'AI search',level:{1:'weighted top 5',2:'best 1-ply pattern',3:'top 6 · 2-ply reply'},review:'Loss review',threats:{five:'completed five','open-four':'open four','four':'one-sided four','open-three':'open three',none:'last forcing move'}},
    ja:{difficulty:'AI探索',level:{1:'上位5候補を変化',2:'1手パターン最善',3:'上位6候補 · 2手応答'},review:'敗局の振り返り',threats:{five:'五目完成','open-four':'両端が開いた四','four':'片側が開いた四','open-three':'両端が開いた三',none:'最後の強制手'}},
    zh:{difficulty:'AI搜索',level:{1:'前5候选变体',2:'1步最佳形状',3:'前6候选 · 2步应对'},review:'败局复盘',threats:{five:'完成五连','open-four':'活四',four:'冲四','open-three':'活三',none:'最后强制手'}},
    fr:{difficulty:'Recherche IA',level:{1:'top 5 pondéré',2:'meilleur motif à 1 ply',3:'top 6 · réponse à 2 ply'},review:'Revoir la défaite',threats:{five:'cinq alignés','open-four':'quatre ouvert','four':'quatre à une issue','open-three':'trois ouvert',none:'dernier coup forcé'}},
    es:{difficulty:'Búsqueda IA',level:{1:'top 5 ponderado',2:'mejor patrón a 1 ply',3:'top 6 · respuesta a 2 ply'},review:'Revisión de derrota',threats:{five:'cinco en línea','open-four':'cuatro abierto','four':'cuatro con un extremo','open-three':'tres abierto',none:'última jugada forzada'}},
};

// Copy added with the 2026-12-07 rebuild (indie bar), in all six locales.
const G: Record<Locale, {
    start: string; startAi: string; startLocal: string; tapAgain: string; zoomOut: string; puzzles: string; stages: string; daily: string;
    stage: string; winIn: string; rule: string; notFour: string; whiteWins: string; noWin: string; right: string;
    solved: string; next: string; retry: string; hint: string; locked: string; dailyDone: string; streak: string;
    share: string; copied: string; playAgain: string; resume: string; restored: string; paused: string; moves: string;
    lostTitle: string; winSub: string; loseSub: string; drawSub: string; loading: string; allClear: string;
}> = {
    ko: { start: "흑이 먼저 둬요", startAi: "아무 교차점이나 눌러 AI와 대국을 시작하세요", startLocal: "흑부터 번갈아 두세요", tapAgain: "같은 자리를 한 번 더 누르면 놓여요", zoomOut: "전체 보기", puzzles: "묘수풀이", stages: "단계", daily: "오늘의 문제", stage: "단계", winIn: "{n}수 안에 이기기", rule: "흑은 매 수마다 4를 만들어야 해요. 백은 막을 곳이 하나뿐이라 알아서 막아요.", notFour: "4가 아니에요. 매 수가 4여야 해요", whiteWins: "백이 먼저 오목을 만들어요", noWin: "막히면 더 이어지지 않아요", right: "좋아요! 백이 막았어요", solved: "풀었어요!", next: "다음 단계", retry: "다시 풀기", hint: "힌트", locked: "잠김", dailyDone: "오늘의 문제 완료", streak: "연속 {n}일", share: "결과 카드 공유", copied: "카드를 복사했어요", playAgain: "다시 대국", resume: "계속하기", restored: "저장된 대국을 불러왔어요", paused: "대국 일시정지", moves: "수", lostTitle: "패배", winSub: "다섯 개를 이었어요", loseSub: "AI가 다섯 개를 이었어요", drawSub: "판이 가득 찼어요", loading: "문제를 불러오는 중…", allClear: "모든 단계를 풀었어요" },
    en: { start: "Black moves first", startAi: "Tap any point to start against the AI", startLocal: "Take turns, Black first", tapAgain: "Tap the same point again to place", zoomOut: "Show whole board", puzzles: "Puzzles", stages: "Stages", daily: "Today's puzzle", stage: "Stage", winIn: "Win in {n} moves", rule: "Every Black move must make a four. White has one place to block and blocks it for you.", notFour: "Not a four. Every move must be a four", whiteWins: "White makes five first", noWin: "Once blocked, it leads nowhere", right: "Good! White blocked", solved: "Solved!", next: "Next stage", retry: "Try again", hint: "Hint", locked: "Locked", dailyDone: "Today's puzzle solved", streak: "{n}-day streak", share: "Share result card", copied: "Card copied", playAgain: "Play again", resume: "Resume", restored: "Saved match restored", paused: "Match paused", moves: "moves", lostTitle: "Defeat", winSub: "Five in a row", loseSub: "The AI made five", drawSub: "The board is full", loading: "Loading puzzles…", allClear: "Every stage solved" },
    ja: { start: "黒が先手です", startAi: "どこかの交点を押してAIとの対局を始めましょう", startLocal: "黒から交互に打ちます", tapAgain: "同じ場所をもう一度押すと置けます", zoomOut: "盤全体を見る", puzzles: "詰め五目", stages: "ステージ", daily: "今日の問題", stage: "ステージ", winIn: "{n}手以内に勝つ", rule: "黒は毎手四を作ります。白は止める場所が一つだけなので自動で止めます。", notFour: "四ではありません。毎手四が必要です", whiteWins: "白が先に五を作ります", noWin: "止められると続きません", right: "いいですね！白が止めました", solved: "解けました！", next: "次のステージ", retry: "もう一度", hint: "ヒント", locked: "ロック中", dailyDone: "今日の問題クリア", streak: "{n}日連続", share: "結果カードを共有", copied: "カードをコピーしました", playAgain: "もう一局", resume: "再開", restored: "保存した対局を復元しました", paused: "対局を一時停止", moves: "手", lostTitle: "敗北", winSub: "五つ並びました", loseSub: "AIが五つ並べました", drawSub: "盤が埋まりました", loading: "問題を読み込み中…", allClear: "全ステージクリア" },
    zh: { start: "黑方先行", startAi: "点击任意交叉点开始与 AI 对局", startLocal: "黑方先，轮流落子", tapAgain: "再点一次同一位置即可落子", zoomOut: "查看全盘", puzzles: "残局", stages: "关卡", daily: "今日一题", stage: "关卡", winIn: "{n} 步内取胜", rule: "黑方每一步都必须成四。白方只有一处可挡，会自动去挡。", notFour: "不是四。每一步都必须成四", whiteWins: "白方先连成五", noWin: "被挡住后无法继续", right: "很好！白方挡住了", solved: "解开了！", next: "下一关", retry: "再试一次", hint: "提示", locked: "未解锁", dailyDone: "今日一题已完成", streak: "连续 {n} 天", share: "分享结果卡", copied: "已复制卡片", playAgain: "再来一局", resume: "继续", restored: "已恢复保存的对局", paused: "对局已暂停", moves: "步", lostTitle: "失败", winSub: "连成五子", loseSub: "AI 连成五子", drawSub: "棋盘已满", loading: "正在加载题目…", allClear: "全部关卡已完成" },
    fr: { start: "Les Noirs commencent", startAi: "Touchez un point pour commencer contre l'IA", startLocal: "Jouez à tour de rôle, Noirs d'abord", tapAgain: "Touchez à nouveau le même point pour poser", zoomOut: "Voir tout le plateau", puzzles: "Problèmes", stages: "Niveaux", daily: "Problème du jour", stage: "Niveau", winIn: "Gagner en {n} coups", rule: "Chaque coup noir doit former un quatre. Les Blancs n'ont qu'une parade et la jouent pour vous.", notFour: "Ce n'est pas un quatre. Chaque coup doit en être un", whiteWins: "Les Blancs alignent cinq d'abord", noWin: "Une fois bloqué, cela ne mène nulle part", right: "Bien ! Les Blancs ont bloqué", solved: "Résolu !", next: "Niveau suivant", retry: "Réessayer", hint: "Indice", locked: "Verrouillé", dailyDone: "Problème du jour résolu", streak: "{n} jours d'affilée", share: "Partager la carte", copied: "Carte copiée", playAgain: "Rejouer", resume: "Reprendre", restored: "Partie enregistrée restaurée", paused: "Partie en pause", moves: "coups", lostTitle: "Défaite", winSub: "Cinq alignés", loseSub: "L'IA a aligné cinq", drawSub: "Le plateau est plein", loading: "Chargement des problèmes…", allClear: "Tous les niveaux résolus" },
    es: { start: "Empiezan las negras", startAi: "Toca un punto para empezar contra la IA", startLocal: "Por turnos, primero las negras", tapAgain: "Toca otra vez el mismo punto para colocar", zoomOut: "Ver todo el tablero", puzzles: "Problemas", stages: "Niveles", daily: "Problema del día", stage: "Nivel", winIn: "Gana en {n} jugadas", rule: "Cada jugada negra debe formar un cuatro. Las blancas solo tienen un bloqueo y lo juegan por ti.", notFour: "No es un cuatro. Cada jugada debe serlo", whiteWins: "Las blancas hacen cinco antes", noWin: "Una vez bloqueado, no lleva a nada", right: "¡Bien! Las blancas bloquearon", solved: "¡Resuelto!", next: "Siguiente nivel", retry: "Reintentar", hint: "Pista", locked: "Bloqueado", dailyDone: "Problema del día resuelto", streak: "Racha de {n} días", share: "Compartir tarjeta", copied: "Tarjeta copiada", playAgain: "Jugar otra vez", resume: "Continuar", restored: "Partida guardada restaurada", paused: "Partida en pausa", moves: "jugadas", lostTitle: "Derrota", winSub: "Cinco en línea", loseSub: "La IA hizo cinco", drawSub: "El tablero está lleno", loading: "Cargando problemas…", allClear: "Todos los niveles resueltos" },
};

const AI_PLAYER = 2; // AI plays white; human opens as black
const AI_DELAY_MS = 450;
const RESULT_DELAY_MS = 900;
const WHITE_REPLY_MS = 380;

type Mode = GameMode | 'puzzle';
interface PuzzleRun {
    kind: 'stage' | 'daily';
    stage: number;
    puzzle: GomokuPuzzle;
    movesLeft: number;
    wrong: number;
    hints: number;
    solved: boolean;
    stars: number;
}

const Gomoku: React.FC<{ locale?: Locale }> = ({ locale = 'ko' }) => {
    const t = i18n[locale] ?? i18n.en;
    const g = G[locale] ?? G.en;
    const aiInfo = AI_INFO[locale] ?? AI_INFO.en;
    const reducedMotion = usePrefersReducedMotion();

    const [board, setBoard] = useState<GomokuCell[]>(createGomokuBoard);
    const [isBlackTurn, setIsBlackTurn] = useState(true);
    const [winner, setWinner] = useState<number | null>(null); // 1|2 winner, 0 = draw
    const [mode, setMode] = useState<Mode>('ai');
    const [level, setLevel] = useState<AiLevel>(2);
    const [thinking, setThinking] = useState(false);
    const [paused, setPaused] = useState(false);
    const [restored, setRestored] = useState(false);
    const [record, setRecord] = useState<GameRecord | null>(null);
    const [focusIndex, setFocusIndex] = useState(112);
    const [lastMove, setLastMove] = useState<number | null>(null);
    const [moveSerial, setMoveSerial] = useState(0);
    const [winningLine, setWinningLine] = useState<number[] | null>(null);
    const [aim, setAim] = useState<number | null>(null);
    // Touch: the first aim zooms the board 2x around that point, so a point is
    // about 50 px (the bar's 44 px touch target); clearing the aim zooms out.
    const [zoomAt, setZoomAt] = useState<number | null>(null);
    useEffect(() => { if (aim === null) setZoomAt(null); }, [aim]);
    const [threat, setThreat] = useState<{ index: number; serial: number } | null>(null);
    const [wrong, setWrong] = useState<{ index: number; serial: number; reason: string } | null>(null);
    const [hint, setHint] = useState<number | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [resultOpen, setResultOpen] = useState(false);
    const [shareCardOutcome, setShareCardOutcome] = useState<ShareCardOutcome | null>(null);
    const [lastAiForcing, setLastAiForcing] = useState<{ index: number; threat: GomokuThreat } | null>(null);
    const [codes, setCodes] = useState<{ stages: readonly string[]; daily: readonly string[] } | null>(null);
    const [run, setRun] = useState<PuzzleRun | null>(null);
    const [progress, setProgress] = useState<GomokuPuzzleProgress>({ stars: [] });
    const [dailyDone, setDailyDone] = useState(false);
    const [streak, setStreak] = useState(0);
    const stageCount = codes?.stages.length ?? 30;
    const firstGap = progress.stars.findIndex((s) => !s);
    /** The first stage not yet cleared (the last one once all are). */
    const nextStage = Math.min(stageCount - 1, firstGap === -1 ? progress.stars.length : firstGap);
    const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });

    const [muted, setMuted] = useState<boolean>(() => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage.getItem('gomoku_sound_muted') === 'true';
            }
        } catch {}
        return false;
    });
    useEffect(() => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                window.localStorage.setItem('gomoku_sound_muted', String(muted));
            }
        } catch {}
    }, [muted]);

    const sfx = useRef<GomokuSfx | null>(null);
    if (!sfx.current && typeof window !== 'undefined') sfx.current = createGomokuSfx();
    useEffect(() => { sfx.current?.setMuted(muted); }, [muted]);
    // Rain starts with the first stone (audio needs a user gesture) and stops when the game or puzzle ends.
    const playing = moveSerial > 0 && winner === null && !(run?.solved);
    useEffect(() => { sfx.current?.setAmbience(playing); }, [playing]);
    useEffect(() => () => sfx.current?.close(), []);
    const haptics = useRef<Haptics | null>(null);
    const haptic = useCallback((kind: HapticKind) => {
        if (typeof window === 'undefined') return;
        haptics.current ??= createHaptics({ enabled: readHapticsEnabled() });
        haptics.current.fire(kind);
    }, []);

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

    const aiTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const resultTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const startedAtRef = useRef<number>(Date.now());
    const pointerRef = useRef<GomokuPointer>('mouse');
    const wrongSerial = useRef(0);
    const threatSerial = useRef(0);

    useEffect(() => {
        setRecord(getRecord('gomoku'));
        setProgress(loadGomokuPuzzleProgress());
        setDailyDone(isDailyPuzzleCompleted('gomoku', getTodayDateStr()));
        setStreak(getDailyStreak('gomoku'));
        const restoredSave = loadGomokuSaveV2();
        if (restoredSave) {
            setBoard(restoredSave.board);
            setIsBlackTurn(restoredSave.isBlackTurn);
            setMode(restoredSave.mode);
            setLevel(restoredSave.level);
            setLastMove(restoredSave.lastMove);
            setMoveSerial(restoredSave.board.filter((cell) => cell !== null).length);
            startedAtRef.current = restoredSave.startedAtEpochMs;
            setPaused(true);
            setRestored(true);
        }
    }, []);
    useEffect(() => {
        if (mode !== 'puzzle' && board.some((cell) => cell !== null) && winner === null) {
            storeGomokuSaveV2({
                board: board as (1 | 2 | null)[],
                isBlackTurn,
                mode,
                level,
                lastMove,
                startedAtEpochMs: startedAtRef.current,
                savedAtEpochMs: Date.now(),
            });
        } else if (winner !== null && mode !== 'puzzle') {
            clearGomokuSaveV2();
        }
    }, [board, isBlackTurn, mode, level, winner, lastMove]);
    useEffect(() => () => {
        for (const timer of [aiTimer.current, resultTimer.current, replyTimer.current]) if (timer) clearTimeout(timer);
    }, []);
    useEffect(() => {
        const onHidden = () => {
            if (document.hidden && mode === 'ai' && winner === null && moveSerial > 0) {
                setPaused(true);
                if (aiTimer.current) clearTimeout(aiTimer.current);
                setThinking(false);
            }
        };
        document.addEventListener('visibilitychange', onHidden);
        return () => document.removeEventListener('visibilitychange', onHidden);
    }, [mode, winner, moveSerial]);

    const openResult = () => {
        if (resultTimer.current) clearTimeout(resultTimer.current);
        resultTimer.current = setTimeout(() => setResultOpen(true), reducedMotion ? 0 : RESULT_DELAY_MS);
    };

    const finish = (result: number) => {
        clearGomokuSaveV2();
        setWinner(result);
        const humanWon = result === 1 || (mode === 'local' && result !== 0);
        setTimeout(() => {
            if (result === 0) sfx.current?.draw();
            else if (humanWon) sfx.current?.win();
            else sfx.current?.lose();
        }, 200);
        haptic(result === 0 ? 'success' : humanWon ? 'win' : 'fail');
        if (mode === 'ai') {
            const outcome = result === 0 ? 'd' : result === AI_PLAYER ? 'l' : 'w';
            setRecord(recordResult('gomoku', outcome));
        }
        openResult();
    };

    /** Puts a stone down with its sound, feel and threat ring; returns the move or null. */
    const putStone = (from: GomokuCell[], index: number, player: GomokuPlayer) => {
        const move = placeGomokuStone(from, index, player);
        if (!move) return null;
        setBoard(move.board);
        setLastMove(index);
        setMoveSerial((n) => n + 1);
        setAim(null);
        sfx.current?.place(player);
        haptic('place');
        const shape = gomokuThreatAt(move.board, index, player);
        if (shape === 'four' || shape === 'open-four' || shape === 'open-three') {
            threatSerial.current += 1;
            setThreat({ index, serial: threatSerial.current });
            sfx.current?.threat();
        }
        if (move.result !== null && move.result !== 0) setWinningLine(getGomokuWinningIndices(move.board, index));
        return move;
    };

    const place = (index: number, player: GomokuPlayer) => {
        if (board[index] !== null || winner !== null) return;
        if (!board.some((cell) => cell !== null)) startedAtRef.current = Date.now();
        const move = putStone(board, index, player);
        if (!move) return;
        if (player === AI_PLAYER) {
            const shape = gomokuThreatAt(move.board, index, player);
            if (shape !== 'none') setLastAiForcing((current) => (shape === 'five' && current ? current : { index, threat: shape }));
        }
        if (move.result !== null) finish(move.result);
        else setIsBlackTurn(move.nextPlayer === 1);
    };

    // ── Puzzles ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const loadCodes = useCallback(async () => {
        if (codes) return codes;
        const data = await import('../../lib/games/gomoku-puzzles-data');
        const next = { stages: data.GOMOKU_STAGE_CODES, daily: data.GOMOKU_DAILY_CODES };
        setCodes(next);
        return next;
    }, [codes]);

    const clearBoardState = () => {
        for (const timer of [aiTimer.current, resultTimer.current, replyTimer.current]) if (timer) clearTimeout(timer);
        setWinner(null);
        setThinking(false);
        setPaused(false);
        setRestored(false);
        setWinningLine(null);
        setResultOpen(false);
        setShareCardOutcome(null);
        setLastAiForcing(null);
        setAim(null);
        setHint(null);
        setWrong(null);
        setNote(null);
        setLastMove(null);
        setMoveSerial(0);
    };

    const startPuzzle = async (kind: 'stage' | 'daily', stage: number) => {
        const data = await loadCodes();
        const code = kind === 'daily' ? data.daily[gomokuDailyIndex(dayIndex(), data.daily.length)] : data.stages[stage];
        const puzzle = code ? decodeGomokuPuzzle(code) : null;
        if (!puzzle) return;
        clearBoardState();
        setBoard(gomokuPuzzleBoard(puzzle));
        setIsBlackTurn(true);
        setRun({ kind, stage, puzzle, movesLeft: puzzle.moves, wrong: 0, hints: 0, solved: false, stars: 0 });
    };

    const puzzleMove = (index: number) => {
        if (!run || run.solved || thinking) return;
        const verdict = judgeVcfMove(board, index, run.movesLeft);
        if (verdict.kind === 'wrong') {
            wrongSerial.current += 1;
            const reason = verdict.reason === 'not-four' ? g.notFour : verdict.reason === 'white-wins' ? g.whiteWins : g.noWin;
            setWrong({ index, serial: wrongSerial.current, reason });
            setNote(reason);
            setAim(null);
            setRun({ ...run, wrong: run.wrong + 1 });
            sfx.current?.wrong();
            haptic('fail');
            return;
        }
        setHint(null);
        const move = putStone(board, index, 1);
        if (!move) return;
        if (verdict.kind === 'five') {
            const stars = gomokuPuzzleStars(run.wrong, run.hints);
            setRun({ ...run, movesLeft: 0, solved: true, stars });
            setNote(g.solved);
            if (run.kind === 'stage') {
                const next = recordGomokuStage(progress, run.stage, stars);
                setProgress(next);
                storeGomokuPuzzleProgress(next);
            } else {
                recordDailyPuzzleClear('gomoku');
                setDailyDone(true);
                setStreak(getDailyStreak('gomoku'));
            }
            setTimeout(() => sfx.current?.stageClear(stars), 200);
            haptic('win');
            openResult();
            return;
        }
        sfx.current?.right();
        setNote(g.right);
        const block = verdict.kind === 'forcing' ? verdict.block : verdict.fives[0];
        setThinking(true);
        setRun({ ...run, movesLeft: run.movesLeft - 1 });
        replyTimer.current = setTimeout(() => {
            putStone(move.board, block, 2);
            setThinking(false);
        }, WHITE_REPLY_MS);
    };

    const showHint = () => {
        if (!run || run.solved || thinking) return;
        const point = vcfFirstMove(board, run.movesLeft);
        if (point === null) return;
        setHint(point);
        setNote(`💡 ${gomokuCoordinate(point)}`);
        setRun({ ...run, hints: run.hints + 1 });
        sfx.current?.hint();
        haptic('tap');
    };

    // ── Input ────────────────────────────────────────────────────────────────────────────────────────────────────────
    const handleClick = (index: number, keyboard: boolean) => {
        if (board[index] !== null || winner !== null || thinking) return;
        if (paused) { setPaused(false); setRestored(false); }
        if (mode === 'ai' && !isBlackTurn) return; // AI's turn — human input locked
        if (mode === 'puzzle' && (!run || run.solved)) return;
        const action = gomokuTapAction(aim, index, keyboard ? 'keyboard' : pointerRef.current);
        if (action === 'aim') {
            setAim(index);
            if (zoomAt === null && pointerRef.current !== 'mouse') setZoomAt(index);
            sfx.current?.aim();
            haptic('tap');
            return;
        }
        if (mode === 'puzzle') puzzleMove(index);
        else place(index, isBlackTurn ? 1 : 2);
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
        haptic('tap');
        clearBoardState();
        setBoard(createGomokuBoard());
        setIsBlackTurn(true);
        setFocusIndex(112);
        startedAtRef.current = Date.now();
        clearGomokuSaveV2();
        if (mode === 'puzzle' && run) void startPuzzle(run.kind, run.stage);
    };

    const switchMode = (m: Mode) => {
        if (m === mode) return;
        haptic('tap');
        setMode(m);
        if (m === 'puzzle') {
            void startPuzzle(dailyDone ? 'stage' : 'daily', nextStage);
        } else {
            setRun(null);
            clearBoardState();
            setBoard(createGomokuBoard());
            setIsBlackTurn(true);
            clearGomokuSaveV2();
        }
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

    const handleShareCard = async () => {
        try {
            const canvas = createShareCardCanvas({
                title: t.title,
                subtitle: mode === 'puzzle' && run ? `${run.kind === 'daily' ? g.daily : `${g.stage} ${run.stage + 1}`} · ${'★'.repeat(run.stars)}` : mode === 'ai' ? `vs AI (${aiInfo.level[level]})` : t.modeLocal,
                score: moveSerial,
                slug: 'gomoku',
                customStats: [
                    { label: 'MOVES', value: moveSerial },
                    { label: 'WINNER', value: winner === 1 ? t.black : winner === 2 ? t.white : t.draw },
                ],
            });
            setShareCardOutcome(await copyOrDownloadShareCard(canvas, `gomoku-${moveSerial}moves.png`));
            setTimeout(() => setShareCardOutcome(null), 2500);
        } catch {}
    };

    const humanLost = mode === 'ai' && winner === AI_PLAYER;
    const winLabel = winner === 0 ? t.draw
        : mode === 'ai' ? (winner === AI_PLAYER ? t.aiWins : t.youWin)
        : `${winner === 1 ? t.black : t.white} ${t.win}`;
    const aiReview = humanLost
        ? lastAiForcing ?? (lastMove !== null ? { index: lastMove, threat: gomokuThreatAt(board, lastMove, AI_PLAYER) } : null)
        : null;
    const turnLine = mode === 'puzzle' && run
        ? (run.solved ? g.solved : `${run.kind === 'daily' ? g.daily : `${g.stage} ${run.stage + 1}`} · ${g.winIn.replace('{n}', String(run.movesLeft))}`)
        : winner !== null ? winLabel
        : thinking ? t.thinking : `${isBlackTurn ? t.black : t.white} ${t.turn}`;
    const aimStone: 1 | 2 = mode === 'puzzle' ? 1 : isBlackTurn ? 1 : 2;
    const iconButton = "grid size-11 place-items-center rounded-xl border border-border text-foreground transition-colors hover:bg-muted active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
    const allClear = progress.stars.length >= stageCount && progress.stars.slice(0, stageCount).every(Boolean);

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
            <div className="not-prose my-3 p-3 sm:my-8 sm:p-8 bg-card border border-border rounded-4xl shadow-sm max-w-lg mx-auto w-full">
                <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                        <img src={GOMOKU_UI_SPRITES.goban} alt="" className="size-8 shrink-0 object-contain drop-shadow-sm" />
                        <div className="min-w-0">
                            <h2 className="truncate text-lg font-black text-foreground sm:text-xl">{t.title}</h2>
                            <p className="truncate text-xs font-bold text-primary" aria-live="polite">{turnLine}</p>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => setMuted((m) => !m)} aria-pressed={!muted} aria-label={muted ? portalLabels.unmute : portalLabels.mute} title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`} className={iconButton}>
                            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                        </button>
                        <button type="button" onClick={togglePortal} aria-pressed={isImmersive} aria-label={isImmersive ? portalLabels.exit : portalLabels.enter} title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`} className={iconButton}>
                            {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                        </button>
                        <button type="button" onClick={reset} aria-label={mode === 'puzzle' ? g.retry : t.reset} title={mode === 'puzzle' ? g.retry : t.reset} className={iconButton}>
                            <RotateCcw className="size-4" />
                        </button>
                    </div>
                </div>

                <div className="mb-3 inline-flex w-full overflow-hidden rounded-xl border border-border" role="group" aria-label={`${t.modeAi} / ${t.modeLocal} / ${g.puzzles}`}>
                    {(['ai', 'local', 'puzzle'] as const).map((m) => (
                        <button type="button" key={m} onClick={() => switchMode(m)} aria-pressed={mode === m}
                            className={`min-h-11 flex-1 px-2 text-xs font-bold transition-colors ${mode === m ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:bg-muted'}`}>
                            {m === 'ai' ? t.modeAi : m === 'local' ? t.modeLocal : g.puzzles}
                        </button>
                    ))}
                </div>

                <GomokuBoardCanvas
                    board={board}
                    lastMove={lastMove}
                    moveSerial={moveSerial}
                    winningLine={winningLine}
                    aim={aim !== null ? { index: aim, stone: aimStone } : null}
                    hint={hint}
                    wrong={wrong}
                    threat={threat}
                    dimmed={paused}
                    reducedMotion={reducedMotion}
                    zoom={zoomAt}
                    grid={<div
                        className="absolute inset-0 grid grid-cols-15 grid-rows-15"
                        role="grid"
                        aria-label={t.boardLabel}
                        onPointerDown={(event) => { pointerRef.current = event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse'; }}
                    >
                        {Array.from({ length: SIZE }, (_, row) => (
                            <div key={row} role="row" className="contents">
                                {board.slice(row * SIZE, row * SIZE + SIZE).map((stone, col) => {
                                    const i = row * SIZE + col;
                                    return (
                                        <button
                                            type="button"
                                            key={i}
                                            ref={(node) => { cellRefs.current[i] = node; }}
                                            onClick={(event) => handleClick(i, event.detail === 0)}
                                            onFocus={() => setFocusIndex(i)}
                                            onKeyDown={(event) => moveBoardFocus(event, i)}
                                            tabIndex={focusIndex === i ? 0 : -1}
                                            role="gridcell"
                                            aria-label={`${gomokuCoordinate(i)}, ${stone === null ? t.empty : `${stone === 1 ? t.black : t.white} ${t.stone}`}${i === lastMove ? `, ${t.lastMove}` : ''}`}
                                            className="min-h-0 min-w-0 cursor-pointer rounded-full bg-transparent focus-visible:z-20 focus-visible:outline focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-info"
                                        />
                                    );
                                })}
                            </div>
                        ))}
                    </div>}
                >
                    {zoomAt !== null && (
                        <button type="button" onClick={() => setAim(null)} className="absolute right-2 top-2 z-10 flex min-h-11 items-center gap-1 rounded-full bg-gomoku-ink/85 px-3 text-xs font-bold text-white shadow-lg active:scale-95">
                            <ZoomOut className="size-4" aria-hidden="true" />{g.zoomOut}
                        </button>
                    )}

                    {moveSerial === 0 && aim === null && mode !== 'puzzle' && !restored && winner === null && (
                        <div className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-2xl bg-gomoku-ink/85 px-4 py-3 text-center text-white shadow-xl motion-safe:animate-in motion-safe:fade-in">
                            <p className="text-sm font-black">{g.start}</p>
                            <p className="mt-0.5 text-xs font-bold opacity-90">{mode === 'ai' ? g.startAi : g.startLocal}</p>
                        </div>
                    )}

                    {aim !== null && (
                        <p className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-fit rounded-full bg-gomoku-ink/85 px-3 py-1 text-xs font-bold text-white shadow-lg" aria-live="polite">{g.tapAgain}</p>
                    )}

                    {paused && winner === null && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center">
                            <button type="button" onClick={() => { setPaused(false); setRestored(false); }} className="min-h-11 rounded-full bg-primary px-6 py-3 text-sm font-black text-primary-foreground shadow-xl active:scale-95">
                                ▶ {g.resume}
                            </button>
                        </div>
                    )}

                    {resultOpen && (winner !== null || run?.solved) && (
                        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-lg bg-background/70 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95" role="dialog" aria-modal="true" aria-labelledby="gomoku-result-title">
                            {mode === 'puzzle' && run ? (
                                <div className="mx-3 max-h-full max-w-sm overflow-y-auto rounded-3xl border-2 border-primary bg-card p-4 text-center shadow-xl sm:p-7">
                                    <p className="text-3xl tracking-widest text-warning" aria-label={`${run.stars} / 3`}>{'★'.repeat(run.stars)}<span className="text-muted-foreground/40">{'★'.repeat(3 - run.stars)}</span></p>
                                    <h3 id="gomoku-result-title" className="mb-1 text-2xl font-black text-primary">{g.solved}</h3>
                                    <p className="mb-3 text-xs font-bold text-muted-foreground">{run.kind === 'daily' ? `${g.dailyDone} · ${g.streak.replace('{n}', String(streak))}` : `${g.stage} ${run.stage + 1} · ${g.winIn.replace('{n}', String(run.puzzle.moves))}`}</p>
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        {run.kind === 'stage' && run.stage + 1 < stageCount && (
                                            <button type="button" autoFocus onClick={() => void startPuzzle('stage', run.stage + 1)} className="min-h-11 rounded-full bg-primary px-7 py-3 font-bold text-primary-foreground shadow-lg active:scale-95">{g.next}</button>
                                        )}
                                        {run.kind === 'daily' && (
                                            <button type="button" autoFocus onClick={() => void startPuzzle('stage', nextStage)} className="min-h-11 rounded-full bg-primary px-7 py-3 font-bold text-primary-foreground shadow-lg active:scale-95">{g.stage} {nextStage + 1}</button>
                                        )}
                                        <button type="button" onClick={() => void startPuzzle(run.kind, run.stage)} className="min-h-11 rounded-full bg-secondary px-5 py-3 text-xs font-bold text-secondary-foreground shadow-md active:scale-95">{g.retry}</button>
                                        <button type="button" onClick={handleShareCard} className="flex min-h-11 items-center gap-1.5 rounded-full bg-secondary px-5 py-3 text-xs font-bold text-secondary-foreground shadow-md active:scale-95">
                                            {shareCardOutcome ? <Check className="size-4" /> : <Share2 className="size-4" />}
                                            {shareCardOutcome === 'downloaded' ? shareCardSavedLabel(locale) : shareCardOutcome ? g.copied : g.share}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className={`mx-3 max-h-full max-w-sm overflow-y-auto rounded-3xl border-2 bg-card p-4 text-center shadow-xl sm:p-7 ${winner === 0 ? 'border-border' : humanLost ? 'border-muted-foreground/40' : 'border-primary'}`}>
                                    <img src={winner === 0 ? GOMOKU_UI_SPRITES.goban : humanLost ? GOMOKU_UI_SPRITES.white : GOMOKU_UI_SPRITES.trophy} alt="" className={`mx-auto mb-1 size-12 object-contain drop-shadow-md ${humanLost ? 'grayscale' : ''}`} />
                                    <h3 id="gomoku-result-title" className={`mb-1 text-2xl font-black ${humanLost || winner === 0 ? 'text-foreground' : 'text-primary'}`}>{winLabel}</h3>
                                    <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">{winner === 0 ? g.drawSub : humanLost ? g.loseSub : g.winSub} · {moveSerial} {g.moves}</p>
                                    {mode === 'ai' && record && (
                                        <p className="mb-3 text-xs font-bold text-muted-foreground">{level === 1 ? t.level1 : level === 2 ? t.level2 : t.level3} · {t.record} {record.w}–{record.l}{record.d ? `–${record.d}` : ''}</p>
                                    )}
                                    {aiReview && (
                                        <div className="mb-3 rounded-2xl border border-border bg-muted p-2.5 text-left text-xs text-foreground">
                                            <p className="font-black">{aiInfo.review} · {gomokuCoordinate(aiReview.index)}</p>
                                            <p className="mt-1">{aiInfo.threats[aiReview.threat]}</p>
                                        </div>
                                    )}
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        <button type="button" autoFocus onClick={reset} className="min-h-11 rounded-full bg-primary px-7 py-3 font-bold text-primary-foreground shadow-lg active:scale-95">{g.playAgain}</button>
                                        <button type="button" onClick={handleShareCard} className="flex min-h-11 items-center gap-1.5 rounded-full bg-secondary px-5 py-3 text-xs font-bold text-secondary-foreground shadow-md active:scale-95">
                                            {shareCardOutcome ? <Check className="size-4" /> : <Share2 className="size-4" />}
                                            {shareCardOutcome === 'downloaded' ? shareCardSavedLabel(locale) : shareCardOutcome ? g.copied : g.share}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </GomokuBoardCanvas>

                {mode === 'puzzle' ? (
                    <div className="mt-3 space-y-3">
                        {run ? (
                            <div className="rounded-2xl border border-border bg-muted/35 p-3 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="font-black text-foreground">{run.kind === 'daily' ? g.daily : `${g.stage} ${run.stage + 1}`} · {g.winIn.replace('{n}', String(run.puzzle.moves))}</p>
                                    <button type="button" onClick={showHint} disabled={run.solved || thinking} className="min-h-11 rounded-xl border border-border px-3 font-bold text-foreground hover:bg-muted disabled:opacity-50">💡 {g.hint}</button>
                                </div>
                                <p className="mt-1 text-muted-foreground">{g.rule}</p>
                                {note && <p className={`mt-2 font-black ${wrong && note === wrong.reason ? 'text-destructive' : 'text-primary'}`} aria-live="polite">{note}</p>}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">{g.loading}</p>
                        )}
                        <button type="button" onClick={() => void startPuzzle('daily', 0)} aria-pressed={run?.kind === 'daily'}
                            className={`flex min-h-11 w-full items-center justify-between rounded-xl border px-3 text-xs font-bold ${run?.kind === 'daily' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground hover:bg-muted'}`}>
                            <span>📅 {g.daily}</span>
                            <span>{dailyDone ? `✓ ${g.streak.replace('{n}', String(streak))}` : ''}</span>
                        </button>
                        <section aria-label={g.stages}>
                            <h3 className="mb-2 text-xs font-black uppercase tracking-wider">{g.stages}{allClear ? ` · ${g.allClear}` : ''}</h3>
                            <div className="grid grid-cols-6 gap-1.5">
                                {Array.from({ length: stageCount }, (_, i) => {
                                    const open = gomokuStageUnlocked(progress, i);
                                    const stars = progress.stars[i] ?? 0;
                                    const current = run?.kind === 'stage' && run.stage === i;
                                    return (
                                        <button type="button" key={i} disabled={!open} onClick={() => void startPuzzle('stage', i)} aria-pressed={current}
                                            aria-label={`${g.stage} ${i + 1}${open ? (stars ? `, ${stars} / 3` : '') : `, ${g.locked}`}`}
                                            className={`flex min-h-11 flex-col items-center justify-center rounded-lg border text-xs font-black transition-colors disabled:opacity-40 ${current ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground hover:bg-muted'}`}>
                                            <span>{open ? i + 1 : '🔒'}</span>
                                            {stars > 0 && <span className="text-warning">{'★'.repeat(stars)}</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    </div>
                ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        {mode === 'ai' && (
                            <div className="inline-flex gap-1">
                                {([1, 2, 3] as AiLevel[]).map((lv) => (
                                    <button type="button" key={lv} onClick={() => { setLevel(lv); reset(); }} aria-pressed={level === lv}
                                        className={`min-h-11 rounded-lg border px-2.5 text-xs font-bold transition-colors ${level === lv ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}>
                                        {lv === 1 ? t.level1 : lv === 2 ? t.level2 : t.level3}
                                    </button>
                                ))}
                            </div>
                        )}
                        {mode === 'ai' && (
                            <p className="basis-full text-xs font-medium text-muted-foreground">
                                {aiInfo.difficulty}: {aiInfo.level[level]}
                                {record && (record.w + record.l + record.d > 0) ? ` · ${t.record} ${record.w}–${record.l}${record.d ? `–${record.d}` : ''}` : ''}
                            </p>
                        )}
                        <p className="basis-full text-xs text-muted-foreground" aria-live="polite">{restored ? g.restored : paused ? g.paused : ''}</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Gomoku;
