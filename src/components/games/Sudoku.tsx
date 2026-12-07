import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Check, ZoomIn, ZoomOut, Eraser, Lightbulb, Maximize2, Minimize2, Pause, Pencil, Play, Share2, Undo2, Volume2, VolumeX } from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import {
  getBestForConditions,
  getDailyStreak,
  recordBestForConditions,
  recordDailyWin,
  type BestConditions,
} from "../../lib/games/records";
import { dayIndex, previousDayKey, todayKey } from "../../lib/games/daily";
import { isSudokuSolved, type SudokuValue } from "../../lib/games/logic-puzzles";
import { findSudokuConflicts, generateSudokuPuzzle, sudokuDailySeed, type SudokuDifficultyId } from "../../lib/games/sudoku";
import {
  clearLegacySudokuSave,
  clearSudokuSaveV2,
  loadSudokuSaveV2,
  restoredSudokuSeconds,
  storeSudokuSaveV2,
  sudokuDifficultyFor,
  type SudokuMode,
} from "../../lib/games/sudoku-save";
import { cachedGradedSeed, gradedSudokuAsync, rememberGradedSeed } from "../../lib/games/sudoku-grade";
import { sudokuNextPlacement, type SudokuTechnique } from "../../lib/games/sudoku-logic";
import { sudokuBoardLayout, sudokuCompletedUnits } from "../../lib/games/sudoku-board";
import { createSudokuSfx, type SudokuSfx } from "../../lib/games/sudoku-sfx";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import { createHaptics, readHapticsEnabled, type HapticKind } from "../../lib/games/haptics";
import { recordDailyPuzzleClear } from "../../lib/games/daily-calendar";
import { DailyPuzzleCalendarModal } from "../ui/game/DailyPuzzleCalendarModal";
import { buildChallengeUrl, encodeSeed, generateChallengeCopy, parseChallengeUrl } from "../../lib/games/seed-challenge";
import { copyOrDownloadShareCard, createShareCardCanvas, type ShareCardOutcome } from "../../lib/games/share-card";
import { shareCardSavedLabel } from "../../lib/games/share-labels";
import type { Locale } from "../../lib/i18n";
import SudokuBoardCanvas, { type SudokuHintMark } from "./SudokuBoardCanvas";

// Sudoku (2026-12-07, indie bar). Every new puzzle is graded by the human techniques it needs and
// never needs a guess; the hint names the next deduction and points at it before it writes it.

const DAILY_GAME_ID = "sudoku-daily";
const MUTE_KEY = "sudoku_sound_muted";
const ZOOM_KEY = "oiyo:sudoku-zoom:v1";
const MISTAKE_LIMIT = 3;
const HISTORY_LIMIT = 300;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const emptyGrid = (): SudokuValue[][] => Array.from({ length: 9 }, () => Array<SudokuValue>(9).fill(null));
const emptyNotes = () => Array<number>(81).fill(0);
const createGenerationSeed = () => (Date.now() ^ Math.floor(Math.random() * 0x1_0000_0000)) | 0;
const dateFromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const storage = () => (typeof localStorage === "undefined" ? undefined : localStorage);

type Status = "loading" | "play" | "paused" | "won" | "failed";
type Snapshot = { grid: SudokuValue[][]; notes: number[] };
type HintState = { mark: SudokuHintMark; cell: number; digit: number } | null;

const TECH: Record<string, Record<SudokuTechnique, string>> = {
  ko: { nakedSingle: "남은 후보 하나", hiddenSingle: "숨은 하나", pointing: "가리키는 쌍", claiming: "줄에 묶인 후보", nakedPair: "드러난 쌍", hiddenPair: "숨은 쌍", nakedTriple: "드러난 셋", xWing: "X-윙", yWing: "Y-윙" },
  en: { nakedSingle: "Naked single", hiddenSingle: "Hidden single", pointing: "Pointing pair", claiming: "Claiming", nakedPair: "Naked pair", hiddenPair: "Hidden pair", nakedTriple: "Naked triple", xWing: "X-Wing", yWing: "Y-Wing" },
  ja: { nakedSingle: "ネイキッドシングル", hiddenSingle: "隠れシングル", pointing: "ポインティング", claiming: "クレーミング", nakedPair: "ネイキッドペア", hiddenPair: "隠れペア", nakedTriple: "ネイキッドトリプル", xWing: "Xウィング", yWing: "Yウィング" },
  zh: { nakedSingle: "唯一余数", hiddenSingle: "隐性唯一", pointing: "区块摒除", claiming: "行列区块", nakedPair: "显性数对", hiddenPair: "隐性数对", nakedTriple: "显性三数组", xWing: "X-Wing", yWing: "Y-Wing" },
  fr: { nakedSingle: "Singleton nu", hiddenSingle: "Singleton caché", pointing: "Paire pointante", claiming: "Réclamation", nakedPair: "Paire nue", hiddenPair: "Paire cachée", nakedTriple: "Triplet nu", xWing: "X-Wing", yWing: "Y-Wing" },
  es: { nakedSingle: "Único desnudo", hiddenSingle: "Único oculto", pointing: "Par apuntador", claiming: "Reclamación", nakedPair: "Par desnudo", hiddenPair: "Par oculto", nakedTriple: "Trío desnudo", xWing: "X-Wing", yWing: "Y-Wing" },
};

const COPY = {
  ko: {
    zoomIn: "칸 크게 보기", zoomOut: "판 전체 보기",
    title: "스도쿠", tagline: "추측 없이 논리만으로 풀리는 퍼즐이에요",
    daily: "오늘의 퍼즐", easy: "초급", medium: "중급", hard: "고급", calendar: "지난 퍼즐 달력",
    replay: (d: string) => `지난 퍼즐 ${d}`, time: "시간", best: "최단", mistakes: "실수", rival: "상대",
    notes: "메모", erase: "지우기", undo: "되돌리기", hint: "힌트", pause: "일시정지", resume: "계속하기", paused: "잠깐 쉬는 중이에요",
    newPuzzle: "새 퍼즐", retry: "처음부터", keepGoing: "계속 풀기",
    won: "다 풀었어요!", failed: "실수가 3번이에요", failedSub: "처음부터 다시 하거나, 기록 없이 계속 풀 수 있어요.",
    share: "도전장 복사", copied: "복사했어요", shareCard: "기록 카드", cardCopied: "카드를 저장했어요",
    streak: (n: number) => `연속 ${n}일`, newBest: "새 최단 기록이에요!", noRecord: "실수 한도를 넘어서 기록은 남지 않아요",
    preparing: "새 페이지를 준비하고 있어요…", start: "가로줄·세로줄·3×3 칸마다 1–9를 한 번씩 써요. 칸을 누르고 숫자를 골라요.",
    cell: (r: number, c: number) => `${r}행 ${c}열`, empty: "빈 칸", given: "주어진 숫자", entered: "쓴 숫자",
    wrong: "틀린 숫자", conflict: "겹침", noted: "메모", gridLabel: "스도쿠 판",
    hintPlace: (cell: string, tech: string) => `${cell}을 보세요 — ${tech}. 힌트를 한 번 더 누르면 숫자를 써 줘요.`,
    hintWrong: (n: number) => `틀린 숫자가 ${n}개 있어요. 힌트를 한 번 더 누르면 지워 줘요.`,
    hintNone: "지금은 보여 줄 힌트가 없어요.",
    left: (d: number, n: number) => `${d}, ${n}개 남음`,
    keyHelp: "키보드: 방향키로 칸 이동 · 1–9 쓰기 · 0/Backspace 지우기 · N 메모 · U 되돌리기 · H 힌트 · P 일시정지",
    unitDone: "한 줄을 채웠어요",
  },
  en: {
    zoomIn: "Bigger cells", zoomOut: "Whole board",
    title: "Sudoku", tagline: "Every puzzle solves by logic alone, no guessing",
    daily: "Daily", easy: "Easy", medium: "Medium", hard: "Hard", calendar: "Past puzzles calendar",
    replay: (d: string) => `Past puzzle ${d}`, time: "Time", best: "Best", mistakes: "Mistakes", rival: "Rival",
    notes: "Notes", erase: "Erase", undo: "Undo", hint: "Hint", pause: "Pause", resume: "Resume", paused: "Paused",
    newPuzzle: "New puzzle", retry: "Start over", keepGoing: "Keep going",
    won: "Solved!", failed: "Three mistakes", failedSub: "Start over, or keep going without a record.",
    share: "Copy challenge", copied: "Copied", shareCard: "Score card", cardCopied: "Card saved",
    streak: (n: number) => `${n}-day streak`, newBest: "New best time!", noRecord: "Past the mistake limit, so no record is kept",
    preparing: "Preparing a new page…", start: "Each row, column and 3×3 box holds 1–9 once. Tap a cell, then a number.",
    cell: (r: number, c: number) => `row ${r}, column ${c}`, empty: "empty", given: "given", entered: "entered",
    wrong: "wrong digit", conflict: "conflict", noted: "notes", gridLabel: "Sudoku board",
    hintPlace: (cell: string, tech: string) => `Look at ${cell} — ${tech}. Press Hint again to write the digit.`,
    hintWrong: (n: number) => (n === 1 ? "One digit is wrong. Press Hint again to erase it." : `${n} digits are wrong. Press Hint again to erase them.`),
    hintNone: "No hint to show right now.",
    left: (d: number, n: number) => `${d}, ${n} left`,
    keyHelp: "Keyboard: arrows move · 1–9 write · 0/Backspace erase · N notes · U undo · H hint · P pause",
    unitDone: "Unit complete",
  },
  ja: {
    zoomIn: "マスを大きく", zoomOut: "盤全体を表示",
    title: "数独", tagline: "推測なし、論理だけで解ける問題です",
    daily: "今日の問題", easy: "初級", medium: "中級", hard: "上級", calendar: "過去の問題カレンダー",
    replay: (d: string) => `過去の問題 ${d}`, time: "時間", best: "最短", mistakes: "ミス", rival: "相手",
    notes: "メモ", erase: "消す", undo: "戻す", hint: "ヒント", pause: "一時停止", resume: "再開", paused: "一時停止中です",
    newPuzzle: "新しい問題", retry: "最初から", keepGoing: "続ける",
    won: "解けました！", failed: "ミスが3回です", failedSub: "最初からやり直すか、記録なしで続けられます。",
    share: "挑戦状をコピー", copied: "コピーしました", shareCard: "記録カード", cardCopied: "カードを保存しました",
    streak: (n: number) => `${n}日連続`, newBest: "最短記録です！", noRecord: "ミスの上限を超えたので記録は残りません",
    preparing: "新しいページを準備しています…", start: "各行・各列・3×3の枠に1〜9を1回ずつ。マスを押して数字を選びます。",
    cell: (r: number, c: number) => `${r}行${c}列`, empty: "空き", given: "初期数字", entered: "入力した数字",
    wrong: "間違った数字", conflict: "重複", noted: "メモ", gridLabel: "数独の盤",
    hintPlace: (cell: string, tech: string) => `${cell}を見てください — ${tech}。もう一度ヒントを押すと数字を書きます。`,
    hintWrong: (n: number) => `間違った数字が${n}個あります。もう一度ヒントを押すと消します。`,
    hintNone: "今は出せるヒントがありません。",
    left: (d: number, n: number) => `${d}、残り${n}`,
    keyHelp: "キーボード：矢印で移動 · 1–9 入力 · 0/Backspace 消去 · N メモ · U 戻す · H ヒント · P 一時停止",
    unitDone: "1列そろいました",
  },
  zh: {
    zoomIn: "放大格子", zoomOut: "显示整个盘面",
    title: "数独", tagline: "每道题都能只靠逻辑解开，不用猜",
    daily: "每日一题", easy: "初级", medium: "中级", hard: "高级", calendar: "往期题目日历",
    replay: (d: string) => `往期题目 ${d}`, time: "时间", best: "最快", mistakes: "错误", rival: "对手",
    notes: "笔记", erase: "擦除", undo: "撤销", hint: "提示", pause: "暂停", resume: "继续", paused: "已暂停",
    newPuzzle: "新题目", retry: "重新开始", keepGoing: "继续解",
    won: "解开了！", failed: "已经错了3次", failedSub: "可以重新开始，或不计成绩继续解。",
    share: "复制挑战", copied: "已复制", shareCard: "成绩卡", cardCopied: "卡片已保存",
    streak: (n: number) => `连续${n}天`, newBest: "新的最快纪录！", noRecord: "超过错误上限，不记录成绩",
    preparing: "正在准备新的一页…", start: "每行、每列、每个3×3宫都填入1–9各一次。点格子，再选数字。",
    cell: (r: number, c: number) => `第${r}行第${c}列`, empty: "空格", given: "给定数字", entered: "填入数字",
    wrong: "错误数字", conflict: "冲突", noted: "笔记", gridLabel: "数独盘面",
    hintPlace: (cell: string, tech: string) => `看${cell} — ${tech}。再按一次提示会填入数字。`,
    hintWrong: (n: number) => `有${n}个数字填错了。再按一次提示会擦掉。`,
    hintNone: "现在没有可显示的提示。",
    left: (d: number, n: number) => `${d}，还剩${n}个`,
    keyHelp: "键盘：方向键移动 · 1–9 填写 · 0/Backspace 擦除 · N 笔记 · U 撤销 · H 提示 · P 暂停",
    unitDone: "完成一组",
  },
  fr: {
    zoomIn: "Cases plus grandes", zoomOut: "Grille entière",
    title: "Sudoku", tagline: "Chaque grille se résout par la seule logique, sans deviner",
    daily: "Grille du jour", easy: "Facile", medium: "Moyen", hard: "Difficile", calendar: "Calendrier des grilles passées",
    replay: (d: string) => `Grille du ${d}`, time: "Temps", best: "Record", mistakes: "Erreurs", rival: "Rival",
    notes: "Notes", erase: "Effacer", undo: "Annuler", hint: "Indice", pause: "Pause", resume: "Reprendre", paused: "En pause",
    newPuzzle: "Nouvelle grille", retry: "Recommencer", keepGoing: "Continuer",
    won: "Résolu !", failed: "Trois erreurs", failedSub: "Recommencez, ou continuez sans record.",
    share: "Copier le défi", copied: "Copié", shareCard: "Carte de score", cardCopied: "Carte enregistrée",
    streak: (n: number) => (n === 1 ? "1 jour d’affilée" : `${n} jours d’affilée`), newBest: "Nouveau record !", noRecord: "Limite d’erreurs dépassée : pas de record",
    preparing: "Préparation d’une nouvelle page…", start: "Chaque ligne, colonne et carré 3×3 contient 1 à 9 une fois. Touchez une case, puis un chiffre.",
    cell: (r: number, c: number) => `ligne ${r}, colonne ${c}`, empty: "vide", given: "donné", entered: "saisi",
    wrong: "chiffre faux", conflict: "conflit", noted: "notes", gridLabel: "Grille de sudoku",
    hintPlace: (cell: string, tech: string) => `Regardez ${cell} — ${tech}. Appuyez encore sur Indice pour écrire le chiffre.`,
    hintWrong: (n: number) => (n === 1 ? "Un chiffre est faux. Appuyez encore sur Indice pour l’effacer." : `${n} chiffres sont faux. Appuyez encore sur Indice pour les effacer.`),
    hintNone: "Aucun indice à montrer pour l’instant.",
    left: (d: number, n: number) => `${d}, encore ${n}`,
    keyHelp: "Clavier : flèches pour bouger · 1–9 écrire · 0/Retour effacer · N notes · U annuler · H indice · P pause",
    unitDone: "Groupe complet",
  },
  es: {
    zoomIn: "Casillas más grandes", zoomOut: "Tablero completo",
    title: "Sudoku", tagline: "Cada puzle se resuelve solo con lógica, sin adivinar",
    daily: "Puzle del día", easy: "Fácil", medium: "Medio", hard: "Difícil", calendar: "Calendario de puzles pasados",
    replay: (d: string) => `Puzle del ${d}`, time: "Tiempo", best: "Récord", mistakes: "Errores", rival: "Rival",
    notes: "Notas", erase: "Borrar", undo: "Deshacer", hint: "Pista", pause: "Pausa", resume: "Seguir", paused: "En pausa",
    newPuzzle: "Nuevo puzle", retry: "Empezar de nuevo", keepGoing: "Seguir",
    won: "¡Resuelto!", failed: "Tres errores", failedSub: "Empieza de nuevo o sigue sin récord.",
    share: "Copiar reto", copied: "Copiado", shareCard: "Tarjeta", cardCopied: "Tarjeta guardada",
    streak: (n: number) => (n === 1 ? "1 día seguido" : `${n} días seguidos`), newBest: "¡Nuevo récord!", noRecord: "Superaste el límite de errores: no hay récord",
    preparing: "Preparando una página nueva…", start: "Cada fila, columna y caja 3×3 lleva del 1 al 9 una vez. Toca una casilla y luego un número.",
    cell: (r: number, c: number) => `fila ${r}, columna ${c}`, empty: "vacía", given: "dado", entered: "escrito",
    wrong: "número equivocado", conflict: "conflicto", noted: "notas", gridLabel: "Tablero de sudoku",
    hintPlace: (cell: string, tech: string) => `Mira ${cell} — ${tech}. Pulsa Pista otra vez para escribir el número.`,
    hintWrong: (n: number) => (n === 1 ? "Hay un número equivocado. Pulsa Pista otra vez para borrarlo." : `Hay ${n} números equivocados. Pulsa Pista otra vez para borrarlos.`),
    hintNone: "Ahora no hay ninguna pista que mostrar.",
    left: (d: number, n: number) => `${d}, quedan ${n}`,
    keyHelp: "Teclado: flechas para moverte · 1–9 escribir · 0/Retroceso borrar · N notas · U deshacer · H pista · P pausa",
    unitDone: "Grupo completo",
  },
} as const;

type Copy = (typeof COPY)[keyof typeof COPY];

const Sudoku: React.FC<{ locale?: string }> = ({ locale = "ko" }) => {
  const loc = (locale in COPY ? locale : "en") as keyof typeof COPY;
  const t: Copy = COPY[loc];
  const techName = TECH[loc] ?? TECH.en;
  const reducedMotion = usePrefersReducedMotion();
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: locale as Locale });

  const [status, setStatus] = useState<Status>("loading");
  const [resultOpen, setResultOpen] = useState(false);
  const [mode, setMode] = useState<SudokuMode>("daily");
  const [dailyDate, setDailyDate] = useState(() => todayKey());
  const [replay, setReplay] = useState(false);
  const [seed, setSeed] = useState(0);
  const [givens, setGivens] = useState<SudokuValue[][]>(emptyGrid);
  const [solution, setSolution] = useState<number[][]>([]);
  const [grid, setGrid] = useState<SudokuValue[][]>(emptyGrid);
  const [notes, setNotes] = useState<number[]>(emptyNotes);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [hint, setHint] = useState<HintState>(null);
  const [note, setNote] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [bestTime, setBestTime] = useState<number | null>(null);
  const [winInfo, setWinInfo] = useState<{ seconds: number; newBest: boolean; recorded: boolean; streak: number } | null>(null);
  const [challengerSeconds, setChallengerSeconds] = useState<number | undefined>();
  const [shareCopied, setShareCopied] = useState(false);
  const [cardOutcome, setCardOutcome] = useState<ShareCardOutcome | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const portRef = useRef<HTMLDivElement | null>(null);
  const [solvedToday, setSolvedToday] = useState(false);
  const [serials, setSerials] = useState({
    write: null as { cell: number; serial: number } | null,
    sweep: null as { units: number[][]; serial: number } | null,
    invalid: null as { cell: number; serial: number } | null,
    win: 0,
    page: 0,
  });
  // Read after mount so the server render and the first client render agree.
  const [muted, setMuted] = useState(false);
  const mutedLoaded = useRef(false);

  const startedAt = useRef<number | null>(null);
  const unitsDone = useRef(0);
  const loadToken = useRef(0);
  const hydrated = useRef(false);
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const sfx = useRef<SudokuSfx | null>(null);
  const haptics = useRef(createHaptics({ enabled: readHapticsEnabled() }));
  const serial = useRef(0);
  const nextSerial = () => (serial.current += 1);

  const mutedRef = useRef(muted);
  const haptic = useCallback((kind: HapticKind) => haptics.current.fire(kind), []);
  const sound = useCallback(<K extends keyof SudokuSfx>(name: K, ...args: SudokuSfx[K] extends (...a: infer A) => void ? A : never) => {
    sfx.current ??= createSudokuSfx();
    sfx.current.setMuted(mutedRef.current);
    (sfx.current[name] as (...a: unknown[]) => void)(...args);
  }, []);
  useEffect(() => {
    if (!mutedLoaded.current) {
      mutedLoaded.current = true;
      try {
        if (localStorage.getItem(MUTE_KEY) === "true") { setMuted(true); return; }
      } catch { /* preference only */ }
    }
    mutedRef.current = muted;
    sfx.current?.setMuted(muted);
    try { localStorage.setItem(MUTE_KEY, String(muted)); } catch { /* preference only */ }
  }, [muted]);
  useEffect(() => () => sfx.current?.close(), []);

  const conditionsFor = useCallback((m: SudokuMode, s: number, date: string, assisted: boolean): BestConditions => ({
    seed: m === "daily" ? `daily-${date}` : `free-${s}`,
    difficulty: sudokuDifficultyFor(m),
    assist: assisted ? "hint" : "none",
  }), []);

  /** Opens a puzzle by seed (the seed always rebuilds the same board, so saves and links keep working). */
  const openPuzzle = useCallback((next: {
    mode: SudokuMode; seed: number; date: string; replay?: boolean;
    entries?: SudokuValue[][]; notes?: number[]; mistakes?: number; hints?: number; seconds?: number;
  }) => {
    loadToken.current += 1;
    const puzzle = generateSudokuPuzzle(sudokuDifficultyFor(next.mode), next.seed);
    const board = puzzle.givens.map((row, r) => row.map((v, c) => v ?? next.entries?.[r]?.[c] ?? null));
    setMode(next.mode);
    setSeed(next.seed);
    setDailyDate(next.date);
    setReplay(Boolean(next.replay));
    setGivens(puzzle.givens);
    setSolution(puzzle.solution);
    setGrid(board);
    setNotes(next.notes ?? emptyNotes());
    setHistory([]);
    setSelected(null);
    setMistakes(next.mistakes ?? 0);
    setHints(next.hints ?? 0);
    setHint(null);
    setNote("");
    setWinInfo(null);
    setResultOpen(false);
    const secs = next.seconds ?? 0;
    setSeconds(secs);
    const resumed = secs > 0 || board.some((row, r) => row.some((v, c) => v !== null && puzzle.givens[r][c] === null));
    startedAt.current = resumed ? performance.now() - secs * 1000 : null;
    setTimerRunning(resumed);
    setStatus("play");
    unitsDone.current = 0;
    setBestTime(getBestForConditions("sudoku", conditionsFor(next.mode, next.seed, next.date, (next.hints ?? 0) > 0))?.value ?? null);
    setSerials((s) => ({ ...s, page: nextSerial() }));
  }, [conditionsFor]);

  /** A new graded puzzle: the seed walk runs in slices so a slow phone never stalls. */
  const newPuzzle = useCallback(async (m: SudokuMode, options: { date?: string; replay?: boolean } = {}) => {
    clearSudokuSaveV2();
    const date = options.date ?? todayKey();
    const difficulty: SudokuDifficultyId = sudokuDifficultyFor(m);
    const base = m === "daily" ? sudokuDailySeed(dayIndex(dateFromKey(date))) : createGenerationSeed();
    const token = (loadToken.current += 1);
    setStatus("loading");
    setResultOpen(false);
    setHint(null);
    const cached = m === "daily" ? cachedGradedSeed(difficulty, base, storage()) : null;
    let found = cached;
    if (found === null) {
      const signal = { get aborted() { return loadToken.current !== token; } };
      const graded = await gradedSudokuAsync(difficulty, base, { signal });
      if (!graded || loadToken.current !== token) return;
      found = graded.seed;
      if (m === "daily") rememberGradedSeed(difficulty, base, found, storage());
    }
    if (loadToken.current !== token) return;
    openPuzzle({ mode: m, seed: found, date, replay: options.replay });
    sound("page");
  }, [openPuzzle, sound]);

  // Boot: a challenge link, then a saved game, then today's puzzle.
  useEffect(() => {
    const today = todayKey();
    setSolvedToday(getDailyStreak(DAILY_GAME_ID, today, previousDayKey(today)).lastWinDate === today);
    if (window.location.search) {
      const parsed = parseChallengeUrl(window.location.search);
      if (parsed.isChallenge) {
        setChallengerSeconds(parsed.challengerScore);
        clearLegacySudokuSave();
        clearSudokuSaveV2();
        openPuzzle({ mode: "medium", seed: parsed.seed, date: today });
        hydrated.current = true;
        return;
      }
    }
    const restored = loadSudokuSaveV2(today);
    if (restored) {
      openPuzzle({
        mode: restored.mode, seed: restored.seed, date: restored.dailyDate, replay: restored.replay,
        entries: restored.entries, notes: restored.notes, mistakes: restored.mistakes, hints: restored.hints,
        seconds: restoredSudokuSeconds(restored),
      });
    } else {
      clearLegacySudokuSave();
      void newPuzzle("daily");
    }
    hydrated.current = true;
  }, [newPuzzle, openPuzzle]);

  // Timer, from a clock so a busy frame never loses time.
  useEffect(() => {
    if (!timerRunning || status !== "play") return;
    const id = window.setInterval(() => {
      if (startedAt.current !== null) setSeconds(Math.floor((performance.now() - startedAt.current) / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, [timerRunning, status]);

  // Pausing stops the clock; resuming carries on from the same second.
  const pause = useCallback(() => {
    if (status !== "play") return;
    setStatus("paused");
    sfx.current?.setAmbience(false);
  }, [status]);
  const resume = useCallback(() => {
    if (status !== "paused") return;
    if (startedAt.current !== null) startedAt.current = performance.now() - seconds * 1000;
    setStatus("play");
  }, [seconds, status]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") pause(); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [pause]);

  useEffect(() => {
    sfx.current?.setAmbience(status === "play" && timerRunning);
  }, [status, timerRunning]);

  // Save while a puzzle is open; a solved one is cleared.
  useEffect(() => {
    if (!hydrated.current || status === "loading" || solution.length !== 9) return;
    if (status === "won") { clearSudokuSaveV2(); return; }
    storeSudokuSaveV2({
      mode, dailyDate, seed,
      entries: grid.map((row, r) => row.map((v, c) => (givens[r][c] === null ? v : null))),
      seconds, savedAtEpochMs: Date.now(),
      ...(replay ? { replay: true } : {}),
      notes, mistakes, hints,
    });
  }, [dailyDate, givens, grid, hints, mistakes, mode, notes, replay, seconds, seed, solution.length, status]);

  useEffect(() => {
    try { if (localStorage.getItem(ZOOM_KEY) === "1") setZoom(true); } catch { /* preference only */ }
  }, []);
  const toggleZoom = () => setZoom((z) => {
    try { localStorage.setItem(ZOOM_KEY, z ? "0" : "1"); } catch { /* preference only */ }
    return !z;
  });
  // Zoom only while playing; pause, results and loading show the whole page.
  const zoomed = zoom && status === "play";
  // Keep the selected cell in the zoomed window.
  useEffect(() => {
    const port = portRef.current;
    if (!zoomed || !port || selected === null) return;
    const board = port.firstElementChild as HTMLElement | null;
    if (!board) return;
    const L = sudokuBoardLayout(board.clientWidth);
    const x = L.margin + (selected % 9 + 0.5) * L.cell;
    const y = L.margin + (Math.floor(selected / 9) + 0.5) * L.cell;
    const inView = x > port.scrollLeft + L.cell && x < port.scrollLeft + port.clientWidth - L.cell && y > port.scrollTop + L.cell && y < port.scrollTop + port.clientHeight - L.cell;
    if (!inView) port.scrollTo({ left: x - port.clientWidth / 2, top: y - port.clientHeight / 2, behavior: reducedMotion ? "auto" : "smooth" });
  }, [reducedMotion, selected, zoomed]);

  const conflicts = useMemo(() => findSudokuConflicts(grid), [grid]);
  const wrong = useMemo(() => {
    const out = Array<boolean>(81).fill(false);
    if (solution.length !== 9) return out;
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9), c = i % 9;
      const v = grid[r][c];
      out[i] = givens[r][c] === null && v !== null && v !== solution[r][c];
    }
    return out;
  }, [givens, grid, solution]);
  const remaining = useMemo(() => {
    const counts = Array<number>(10).fill(9);
    grid.forEach((row) => row.forEach((v) => { if (v) counts[v] -= 1; }));
    return counts;
  }, [grid]);

  const editable = status === "play" && solution.length === 9;
  const isGiven = (cell: number) => givens[Math.floor(cell / 9)]?.[cell % 9] !== null;

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-(HISTORY_LIMIT - 1)), { grid: grid.map((row) => [...row]), notes: [...notes] }]);
  }, [grid, notes]);

  const startClock = () => {
    if (startedAt.current === null) {
      startedAt.current = performance.now();
      setTimerRunning(true);
    }
  };

  const win = useCallback((finalGrid: SudokuValue[][]) => {
    if (!isSudokuSolved(finalGrid)) return;
    const finalSeconds = Math.max(1, startedAt.current === null ? seconds : Math.floor((performance.now() - startedAt.current) / 1000));
    setSeconds(finalSeconds);
    setTimerRunning(false);
    setStatus("won");
    setHint(null);
    const recorded = mistakes < MISTAKE_LIMIT;
    let newBest = false;
    if (recorded) {
      const conditions = conditionsFor(mode, seed, dailyDate, hints > 0);
      const previous = getBestForConditions("sudoku", conditions)?.value ?? null;
      newBest = previous === null || finalSeconds < previous;
      setBestTime(recordBestForConditions("sudoku", finalSeconds, "seconds", conditions).value);
    }
    let streak = 0;
    if (mode === "daily") {
      recordDailyPuzzleClear("sudoku", dailyDate);
      if (!replay) {
        const today = todayKey();
        streak = recordDailyWin(DAILY_GAME_ID, today, previousDayKey(today)).currentStreak;
        setSolvedToday(true);
      }
    }
    setWinInfo({ seconds: finalSeconds, newBest, recorded, streak });
    setSerials((s) => ({ ...s, win: nextSerial() }));
    sound("win");
    haptic("win");
    window.setTimeout(() => setResultOpen(true), reducedMotion ? 0 : 900);
  }, [conditionsFor, dailyDate, haptic, hints, mistakes, mode, reducedMotion, replay, seconds, seed, sound]);

  const writeDigit = useCallback((cell: number, digit: number, fromHint = false) => {
    if (!editable || isGiven(cell)) return;
    const r = Math.floor(cell / 9), c = cell % 9;
    if (!fromHint && notesMode && grid[r][c] === null) {
      pushHistory();
      setNotes((n) => { const next = [...n]; next[cell] ^= 1 << digit; return next; });
      setHint(null);
      sound("pencil");
      haptic("tap");
      return;
    }
    if (grid[r][c] === digit) return;
    startClock();
    pushHistory();
    const next = grid.map((row) => [...row]);
    next[r][c] = digit;
    setGrid(next);
    // The digit clears itself from the notes of every cell it sees.
    setNotes((n) => {
      const out = [...n];
      out[cell] = 0;
      for (let i = 0; i < 81; i++) {
        const ri = Math.floor(i / 9), ci = i % 9;
        if (ri === r || ci === c || (Math.floor(ri / 3) === Math.floor(r / 3) && Math.floor(ci / 3) === Math.floor(c / 3))) out[i] &= ~(1 << digit);
      }
      return out;
    });
    setHint(null);
    setNote("");
    setSerials((s) => ({ ...s, write: { cell, serial: nextSerial() } }));
    if (digit !== solution[r][c]) {
      // Capped: only "reached the limit" matters, and the save keeps the count in range.
      const count = Math.min(99, mistakes + 1);
      setMistakes(count);
      setSerials((s) => ({ ...s, invalid: { cell, serial: nextSerial() } }));
      sound("wrong");
      haptic("fail");
      if (count === MISTAKE_LIMIT) {
        setStatus("failed");
        setResultOpen(true);
        sound("fail");
      }
      return;
    }
    sound("pen");
    haptic("place");
    if (isSudokuSolved(next)) {
      win(next);
      return;
    }
    const units = sudokuCompletedUnits(next.flat(), cell);
    if (units.length) {
      unitsDone.current += units.length;
      setSerials((s) => ({ ...s, sweep: { units, serial: nextSerial() } }));
      sound("unit", unitsDone.current);
      haptic("success");
    }
  }, [editable, grid, haptic, mistakes, notesMode, pushHistory, solution, sound, win]);

  const erase = useCallback(() => {
    if (!editable || selected === null || isGiven(selected)) return;
    const r = Math.floor(selected / 9), c = selected % 9;
    if (grid[r][c] === null && !notes[selected]) return;
    pushHistory();
    if (grid[r][c] !== null) {
      const next = grid.map((row) => [...row]);
      next[r][c] = null;
      setGrid(next);
    } else {
      setNotes((n) => { const out = [...n]; out[selected] = 0; return out; });
    }
    setHint(null);
    sound("erase");
    haptic("tap");
  }, [editable, grid, haptic, notes, pushHistory, selected, sound]);

  const undo = useCallback(() => {
    if (!editable || !history.length) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGrid(last.grid);
    setNotes(last.notes);
    setHint(null);
    sound("undo");
    haptic("tap");
  }, [editable, haptic, history, sound]);

  const askHint = useCallback(() => {
    if (!editable) return;
    // Second press on a "wrong digits" hint takes those digits out.
    if (hint && hint.cell === -1) {
      const cells = hint.mark.cells.filter((cell) => wrong[cell]);
      if (cells.length) {
        pushHistory();
        setGrid(grid.map((row, r) => row.map((v, c) => (cells.includes(r * 9 + c) ? null : v))));
        setHint(null);
        setNote("");
        sound("erase");
        haptic("tap");
        return;
      }
    }
    if (hint && hint.cell >= 0 && grid[Math.floor(hint.cell / 9)][hint.cell % 9] === null) {
      setSelected(hint.cell);
      writeDigit(hint.cell, hint.digit, true);
      return;
    }
    const found = sudokuNextPlacement(grid, solution);
    if (found.kind === "wrong") {
      setHint({ mark: { cells: found.cells, target: null, eliminate: [] }, cell: -1, digit: 0 });
      setSelected(found.cells[0]);
      setNote(t.hintWrong(found.cells.length));
      sound("hint");
      return;
    }
    if (found.kind === "none") {
      setNote(t.hintNone);
      return;
    }
    setHints((n) => n + 1);
    const single = found.step.technique === "nakedSingle" || found.step.technique === "hiddenSingle";
    setHint({ mark: { cells: found.step.cells.filter((cell) => cell !== found.cell), target: found.cell, eliminate: single ? [] : found.step.eliminate }, cell: found.cell, digit: found.digit });
    setSelected(found.cell);
    setNote(t.hintPlace(t.cell(Math.floor(found.cell / 9) + 1, (found.cell % 9) + 1), techName[found.technique]));
    sound("hint");
    haptic("tap");
  }, [editable, grid, haptic, hint, pushHistory, solution, sound, t, techName, wrong, writeDigit]);

  const moveSelection = useCallback((dr: number, dc: number) => {
    const from = selected ?? 40;
    const r = Math.min(8, Math.max(0, Math.floor(from / 9) + dr));
    const c = Math.min(8, Math.max(0, (from % 9) + dc));
    const cell = r * 9 + c;
    setSelected(cell);
    cellRefs.current[cell]?.focus();
  }, [selected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (calendarOpen || e.altKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey) {
        if (key === "z") { e.preventDefault(); undo(); }
        return;
      }
      if (key >= "1" && key <= "9" && selected !== null) { e.preventDefault(); writeDigit(selected, Number(key)); }
      else if (key === "0" || key === "backspace" || key === "delete") { e.preventDefault(); erase(); }
      else if (key === "n") { e.preventDefault(); setNotesMode((v) => !v); }
      else if (key === "u") { e.preventDefault(); undo(); }
      else if (key === "h") { e.preventDefault(); askHint(); }
      else if (key === "p") { e.preventDefault(); if (status === "paused") resume(); else pause(); }
      else if (key === "m") { e.preventDefault(); setMuted((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [askHint, calendarOpen, erase, pause, resume, selected, status, undo, writeDigit]);

  const onGridKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const m = moves[e.key];
    if (m) { e.preventDefault(); moveSelection(m[0], m[1]); }
  };

  const onTap = useCallback((cell: number) => {
    setSelected(cell);
    if (status === "play") haptic("tap");
  }, [haptic, status]);

  const challengeLink = () => buildChallengeUrl({
    baseUrl: typeof window !== "undefined" ? window.location.origin : "https://game.oiyo.net",
    locale, slug: "sudoku", seed, score: Math.max(1, winInfo?.seconds ?? seconds),
  });
  const handleShare = () => {
    const text = generateChallengeCopy({ locale, gameTitle: t.title, score: Math.max(1, winInfo?.seconds ?? seconds), url: challengeLink() });
    navigator.clipboard?.writeText(text).then(() => {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    }).catch(() => { /* clipboard blocked */ });
  };
  const handleCard = async () => {
    try {
      const finalSec = Math.max(1, winInfo?.seconds ?? seconds);
      const canvas = createShareCardCanvas({
        title: t.title,
        subtitle: mode === "daily" ? `${t.daily} ${dailyDate}` : t[mode],
        score: finalSec,
        bestScore: bestTime ?? finalSec,
        slug: "sudoku",
        seedCode: encodeSeed(seed),
        durationSeconds: finalSec,
        customStats: [
          { label: t.time.toUpperCase(), value: fmt(finalSec) },
          { label: t.mistakes.toUpperCase(), value: mistakes },
          { label: t.hint.toUpperCase(), value: hints },
        ],
      });
      setCardOutcome(await copyOrDownloadShareCard(canvas, `oiyo-sudoku-${fmt(finalSec)}.png`));
      window.setTimeout(() => setCardOutcome(null), 2500);
    } catch { /* share is optional */ }
  };

  const cellLabel = (cell: number) => {
    const r = Math.floor(cell / 9), c = cell % 9;
    const v = grid[r][c];
    const parts = [t.cell(r + 1, c + 1)];
    if (v === null) {
      parts.push(t.empty);
      const noted = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => notes[cell] & (1 << d));
      if (noted.length) parts.push(`${t.noted} ${noted.join(" ")}`);
    } else {
      parts.push(`${v}, ${isGiven(cell) ? t.given : t.entered}`);
      if (wrong[cell]) parts.push(t.wrong);
      else if (conflicts[r][c]) parts.push(t.conflict);
    }
    return parts.join(", ");
  };

  const modeLabel = mode === "daily" ? (replay ? t.replay(dailyDate) : `${t.daily} · ${t.medium}`) : t[mode];
  const iconButton = "grid size-11 place-items-center rounded-xl border border-border bg-card text-foreground shadow-sm transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  const toolButton = "flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border border-border bg-card px-1 text-xs font-bold text-foreground shadow-sm transition active:scale-95 disabled:opacity-40";
  const chip = (on: boolean) => `min-h-11 flex-1 rounded-xl border px-2 text-xs font-bold transition active:scale-95 ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`;
  const hidden = status === "paused" || status === "loading";

  return (
    <div
      ref={containerRef}
      data-game-surface
      className={isImmersive ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto bg-background p-3 select-none sm:p-5" : "relative"}
    >
      <section className="not-prose mx-auto w-full max-w-xl rounded-3xl border border-border bg-card p-3 shadow-sm sm:p-5">
        <header className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">{t.title}</h2>
            <p className="flex flex-wrap items-center gap-x-2 text-xs font-bold text-muted-foreground">
              <span className="text-foreground">{modeLabel}</span>
              <span className="tabular-nums text-foreground">{t.time} {fmt(seconds)}</span>
              <span className={mistakes > 0 ? "text-destructive" : ""}>{t.mistakes} {Math.min(mistakes, MISTAKE_LIMIT)}/{MISTAKE_LIMIT}</span>
              {bestTime !== null && <span>{t.best} {fmt(bestTime)}</span>}
              {challengerSeconds !== undefined && <span className="text-foreground">{t.rival} {fmt(challengerSeconds)}</span>}
            </p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button type="button" className={`${iconButton} sm:hidden`} onClick={toggleZoom} aria-pressed={zoom} aria-label={zoom ? t.zoomOut : t.zoomIn} title={zoom ? t.zoomOut : t.zoomIn}>{zoom ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}</button>
            <button type="button" className={iconButton} onClick={() => setCalendarOpen(true)} aria-label={t.calendar} title={t.calendar}><CalendarDays className="size-5" /></button>
            <button type="button" className={iconButton} onClick={() => setMuted((m) => !m)} aria-pressed={muted} aria-label={muted ? portalLabels.unmute : portalLabels.mute} title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}>{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button>
            <button type="button" className={`${iconButton} hidden sm:grid`} onClick={togglePortal} aria-pressed={isImmersive} aria-label={isImmersive ? portalLabels.exit : portalLabels.enter} title={isImmersive ? portalLabels.exit : portalLabels.enter}>{isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}</button>
          </div>
        </header>

        <div ref={portRef} className={zoomed ? "sudoku-port" : undefined}>
        <SudokuBoardCanvas
          zoomed={zoomed}
          givens={givens}
          grid={grid}
          notes={notes}
          selected={selected}
          wrong={wrong}
          conflicts={conflicts}
          hint={hint?.mark ?? null}
          write={serials.write}
          sweep={serials.sweep}
          invalid={serials.invalid}
          winSerial={serials.win}
          pageSerial={serials.page}
          hidden={hidden}
          dimmed={resultOpen}
          reducedMotion={reducedMotion}
          onTap={onTap}
        >
          <div role="grid" aria-label={t.gridLabel} aria-rowcount={9} aria-colcount={9} className="sr-only">
            {Array.from({ length: 9 }, (_, r) => (
              <div key={r} role="row" aria-rowindex={r + 1}>
                {Array.from({ length: 9 }, (_, c) => {
                  const cell = r * 9 + c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="gridcell"
                      aria-colindex={c + 1}
                      ref={(node) => { cellRefs.current[cell] = node; }}
                      tabIndex={(selected ?? 0) === cell ? 0 : -1}
                      aria-selected={selected === cell}
                      aria-label={cellLabel(cell)}
                      onFocus={() => setSelected(cell)}
                      onKeyDown={onGridKey}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          {status === "loading" && (
            <p className="absolute inset-x-0 top-1/3 text-center text-sm font-bold text-sudoku-ink" role="status">{t.preparing}</p>
          )}

          {(status === "loading" || (status === "play" && !timerRunning && selected === null)) && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-black/70 px-4 py-2.5 text-center text-white shadow-xl">
              <p className="text-sm font-black">{modeLabel}</p>
              <p className="mt-0.5 text-xs font-bold">{t.start}</p>
            </div>
          )}

          {status === "paused" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
              <p className="text-lg font-black text-sudoku-ink">{t.paused}</p>
              <button type="button" onClick={resume} autoFocus className="flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-6 font-black text-primary-foreground shadow-lg active:scale-95"><Play className="size-4" />{t.resume}</button>
            </div>
          )}

          {resultOpen && (status === "won" || status === "failed") && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-labelledby="sudoku-result-title">
              {status === "won" && winInfo ? (
                <div className="w-full max-w-sm rounded-3xl border-2 border-warning bg-card p-5 text-center shadow-2xl motion-safe:animate-in motion-safe:zoom-in-95">
                  <h3 id="sudoku-result-title" className="text-2xl font-black text-primary">{t.won}</h3>
                  <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">{modeLabel}</p>
                  <p className="mt-3 text-sm font-black text-foreground">{t.time} {fmt(winInfo.seconds)} · {t.mistakes} {mistakes} · {t.hint} {hints}</p>
                  <p className="mt-1 text-xs font-bold text-muted-foreground">
                    {!winInfo.recorded ? t.noRecord : winInfo.newBest ? t.newBest : bestTime !== null ? `${t.best} ${fmt(bestTime)}` : ""}
                    {winInfo.streak ? ` · ${t.streak(winInfo.streak)}` : ""}
                  </p>
                  {challengerSeconds !== undefined && (
                    <p className="mt-1 text-xs font-black text-foreground">{t.rival} {fmt(challengerSeconds)} {winInfo.seconds < challengerSeconds ? "✓" : ""}</p>
                  )}
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button type="button" autoFocus onClick={() => void newPuzzle(mode === "daily" ? "medium" : mode)} className="min-h-11 rounded-full bg-primary px-6 font-black text-primary-foreground shadow-lg active:scale-95">{t.newPuzzle}</button>
                    <button type="button" onClick={handleShare} className="flex min-h-11 items-center gap-1.5 rounded-full bg-secondary px-4 text-xs font-bold text-secondary-foreground active:scale-95">
                      {shareCopied ? <Check className="size-4" /> : <Share2 className="size-4" />}{shareCopied ? t.copied : t.share}
                    </button>
                    <button type="button" onClick={() => void handleCard()} className="min-h-11 rounded-full bg-secondary px-4 text-xs font-bold text-secondary-foreground active:scale-95">{cardOutcome === "downloaded" ? shareCardSavedLabel(locale) : cardOutcome ? t.cardCopied : t.shareCard}</button>
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-sm rounded-3xl border-2 border-muted-foreground/40 bg-card p-5 text-center shadow-2xl motion-safe:animate-in motion-safe:fade-in">
                  <h3 id="sudoku-result-title" className="text-xl font-black text-foreground">{t.failed}</h3>
                  <p className="mt-1 text-xs font-bold text-muted-foreground">{t.failedSub}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button type="button" autoFocus onClick={() => openPuzzle({ mode, seed, date: dailyDate, replay })} className="min-h-11 rounded-full bg-primary px-6 font-black text-primary-foreground shadow-lg active:scale-95">{t.retry}</button>
                    <button type="button" onClick={() => { setResultOpen(false); setStatus("play"); }} className="min-h-11 rounded-full bg-secondary px-5 text-xs font-bold text-secondary-foreground active:scale-95">{t.keepGoing}</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </SudokuBoardCanvas>
        </div>

        <p className="mt-1.5 text-xs font-bold text-foreground" aria-live="polite">{note}</p>

        <div className="mt-1.5 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
            <button
              key={d}
              type="button"
              disabled={!editable || selected === null}
              onClick={() => selected !== null && writeDigit(selected, d)}
              className={`relative flex min-h-12 items-center justify-center rounded-xl border border-border bg-card text-xl font-black shadow-sm transition active:scale-95 disabled:opacity-40 ${remaining[d] <= 0 ? "text-muted-foreground" : notesMode ? "text-muted-foreground italic" : "text-foreground"}`}
            >
              {d}
              <span className="sr-only">{t.left(d, Math.max(0, remaining[d])).slice(String(d).length)}</span>
              <span className="absolute right-1 top-0.5 text-xs font-bold text-muted-foreground" aria-hidden="true">{remaining[d] > 0 ? remaining[d] : ""}</span>
            </button>
          ))}
          <button type="button" onClick={erase} disabled={!editable || selected === null} aria-label={`${t.erase} (0)`} className="flex min-h-12 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-sm transition active:scale-95 disabled:opacity-40"><Eraser className="size-5" /></button>
        </div>

        <div className="mt-1.5 flex gap-1.5">
          <button type="button" className={toolButton} onClick={undo} disabled={!editable || !history.length}><Undo2 className="size-4" />{t.undo}</button>
          <button type="button" className={`${toolButton} ${notesMode ? "border-primary bg-primary text-primary-foreground" : ""}`} onClick={() => setNotesMode((v) => !v)} aria-pressed={notesMode}><Pencil className="size-4" />{t.notes}</button>
          <button type="button" className={toolButton} onClick={askHint} disabled={!editable}><Lightbulb className="size-4" />{t.hint}</button>
          <button type="button" className={toolButton} onClick={status === "paused" ? resume : pause} disabled={status !== "play" && status !== "paused"}>{status === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />}{status === "paused" ? t.resume : t.pause}</button>
        </div>
        <div className="mt-3 flex gap-1.5" role="group" aria-label={t.title}>
          <button type="button" className={chip(mode === "daily" && !replay)} aria-pressed={mode === "daily" && !replay} onClick={() => void newPuzzle("daily")}>
            {t.daily}{solvedToday ? <Check className="ml-0.5 inline size-3.5" aria-hidden="true" /> : null}
          </button>
          {(["easy", "medium", "hard"] as const).map((id) => (
            <button key={id} type="button" className={chip(mode === id)} aria-pressed={mode === id} onClick={() => void newPuzzle(id)}>{t[id]}</button>
          ))}
        </div>

        <p className="mt-2 text-xs font-bold text-muted-foreground">{t.tagline}</p>
        <p className="mt-1 hidden text-xs text-muted-foreground sm:block">{t.keyHelp}</p>
      </section>

      <DailyPuzzleCalendarModal
        isOpen={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        gameSlug="sudoku"
        gameTitle={t.title}
        onSelectDate={(date) => {
          setCalendarOpen(false);
          const today = todayKey();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return;
          void newPuzzle("daily", date === today ? {} : { date, replay: true });
        }}
      />
    </div>
  );
};

export default Sudoku;
