import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useCelebration } from "../../lib/games/celebration";
import type { Locale } from "../../lib/i18n";
import { getBest, recordBest } from "../../lib/games/records";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { useCardTiltPro } from "../../lib/games/engine-suite-unified";
import { SPATIAL_MEMORY_UI_SPRITES } from "../../lib/games/sprites";
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from "../../lib/games/share-card";
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from "../../lib/games/haptics";
import { JUICE, comboTier, createHitstop, createShake } from "../../lib/games/juice";
import { todayKey } from "../../lib/games/daily";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { Camera, Check, Copy, Maximize2, Minimize2, Play, RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react";
import {
  MAX_SPATIAL_LEVEL,
  PLANETARIUM,
  facingDepth,
  generateSequence,
  isSpatialGridKey,
  judgeStep,
  keyboardOrder,
  levelFromSpatialRecord,
  markerPositions,
  moveSpatialFocus,
  nextLevel,
  scoreForRound,
  spatialDifficulty,
  spatialBeaconState,
  spatialGridRows,
  spatialRecordExtra,
  yawToFace,
} from "../../lib/games/spatial-memory";
import {
  DAILY_LEVELS,
  clearSpatialRun,
  dailyRoundSeed,
  dailyShareLine,
  dailyShareUrl,
  loadSpatialDaily,
  parseDailyLinkDay,
  loadSpatialRun,
  randomRoundSeed,
  readSpatialMuted,
  saveSpatialDaily,
  saveSpatialRun,
  writeSpatialMuted,
  type SpatialDailyRecord,
  type SpatialMode,
  type SpatialRun,
} from "../../lib/games/spatial-memory-run";
import { createSpatialMemorySfx, type SpatialMemorySfx } from "../../lib/games/spatial-memory-sfx";
import type { SceneProps } from "./SpatialMemoryScene";

/* ────────────────────────────────────────────────────────────────────────────
 * Spatial Memory — remember *where*, not just *what*. A sequence of markers
 * lights up around you; some sit behind the camera, so recalling the sequence
 * means recalling the space. Flatten it and the game disappears — which is why
 * this is the one place in the arcade that uses three.js.
 *
 * This file deliberately does NOT import three. The scene is code-split behind
 * `lazy()` and only requested once the game is started, so visitors to every
 * other page — and anyone who never presses start — never download it.
 *
 * Pointer play uses transparent buttons anchored to the beacons (3D scene) or
 * the flat fallback's buttons. Keyboard and screen-reader play use one visually
 * hidden role="grid" laid over whichever field is showing (2026-12-07, indie bar
 * line 11): roving tabindex, arrows move, Enter/Space picks, each cell says which
 * beacon and what state it is in, and the status line announces right, wrong
 * and round clear. The focused beacon gets a brass ring in the 3D scene, and the
 * dome turns to bring a beacon behind the player to the front.
 *
 * Art direction "a night planetarium: ink-blue glass and brass" — the palette
 * and material live in PLANETARIUM (lib/games/spatial-memory.ts); the field, the
 * HUD and the clear / game-over panels all use it (planetarium-* tokens on the
 * DOM side).
 *
 * Indie bar (2026-12-07): planetarium sound (spatial-memory-sfx.ts) with a dome
 * ambience and a remembered mute; a hit-stop and shake on a miss and a pop on a
 * right pick (juice.ts), haptics (haptics.ts); a title state on the board; a
 * round-clear screen and a game-over screen with the run's numbers; a daily
 * sequence with a share line; and a saved run that survives a refresh.
 * ────────────────────────────────────────────────────────────────────────── */

const GAME_KEY = "spatial-memory";
const Scene = lazy(() => import("./SpatialMemoryScene"));

type Phase = "menu" | "showing" | "input" | "cleared" | "missed" | "over" | "done";

const YAW_STEP = Math.PI / 6;
/** How long a miss stays on the board (wrong pick red, the due beacon amber) before the result screen. */
const MISS_HOLD_MS = 1100;

const COPY: Record<Locale, {
  title: string; subtitle: string; start: string; again: string;
  level: string; score: string; best: string; streak: string;
  watch: string; recall: string; correct: string; wrong: string; cleared: string;
  rotateLeft: string; rotateRight: string; controls: string;
  marker: (n: number) => string; newBest: string; loading: string; noWebgl: string;
  sound: string; paused: string; resume: string;
  free: string; daily: string; freeAbout: (level: number) => string; dailyAbout: (day: string) => string;
  continueRun: string; continueAbout: (level: number, score: number) => string;
  nextLevel: string; gained: (n: number) => string; overTitle: string; dailyDone: string;
  reached: string; shareLine: string; shareCopied: string; card: string; cardCopied: string;
  todayBest: (cleared: number) => string; mute: string; unmute: string; missHint: string; modes: string;
  grid: string; stateLit: string; stateEntered: string; stateWrong: string; stateExpected: string; behind: string;
}> = {
  ko: {
    title: "공간 기억", subtitle: "무엇이 아니라 '어디였는지'를 기억하세요",
    start: "시작하기", again: "다시 하기", level: "레벨", score: "점수", best: "최고", streak: "연속",
    watch: "순서를 지켜보세요", recall: "순서대로 선택하세요", correct: "정답",
    wrong: "틀렸어요", cleared: "라운드 성공", rotateLeft: "왼쪽으로 회전",
    rotateRight: "오른쪽으로 회전",
    controls: "표식을 누르세요. 키보드로는 Tab으로 표식 배치에 들어가 화살표로 고르고 Enter를 눌러요. 배치 밖에서는 ← → 로 시야를 돌려요.",
    marker: (n) => `${n}번 표식`, newBest: "최고 기록이에요!",
    loading: "3D 공간을 불러오는 중이에요…",
    noWebgl: "이 브라우저에서는 3D 보기를 쓸 수 없어 평면 배치로 진행해요. 규칙은 같아요.",
    sound: "소리", paused: "탭이 백그라운드에 있어서 일시정지했어요", resume: "이어서 보기",
    free: "자유 플레이", daily: "오늘의 도전",
    freeAbout: (level) => `레벨 ${level}부터 시작해요. 틀리기 전까지 계속 올라가요.`,
    dailyAbout: (day) => `${day} 도전: 오늘의 10개 순서예요. 결과 링크를 받은 친구도 같은 순서로 해요.`,
    continueRun: "이어서 하기", continueAbout: (level, score) => `레벨 ${level} · ${score}점에서 멈췄어요`,
    nextLevel: "다음 레벨", gained: (n) => `+${n}점`, overTitle: "기억이 끊겼어요", dailyDone: "오늘의 도전을 모두 깼어요!",
    reached: "도달 레벨", shareLine: "결과 복사", shareCopied: "복사했어요!", card: "스냅샷 카드", cardCopied: "카드를 복사했어요!",
    todayBest: (cleared) => `오늘 최고 ${cleared}/${DAILY_LEVELS}`, mute: "소리 끄기", unmute: "소리 켜기",
    missHint: "빨간 표식이 고른 곳, 노란 표식이 정답이에요.", modes: "모드",
    grid: "표식 배치", stateLit: "켜짐", stateEntered: "고름", stateWrong: "틀린 선택", stateExpected: "정답이었던 표식", behind: "뒤쪽",
  },
  en: {
    title: "Spatial Memory", subtitle: "Remember where it was, not just what it was",
    start: "Start", again: "Play again", level: "Level", score: "Score", best: "Best", streak: "Streak",
    watch: "Watch the sequence", recall: "Repeat it in order", correct: "Correct",
    wrong: "Wrong marker", cleared: "Round cleared", rotateLeft: "Rotate left",
    rotateRight: "Rotate right",
    controls: "Click a marker. On a keyboard, Tab into the marker grid, pick with the arrow keys and press Enter. Outside the grid, ← → turn the view.",
    marker: (n) => `Marker ${n}`, newBest: "New best!",
    loading: "Loading the 3D space…",
    noWebgl: "This browser can't show the 3D view, so the markers are laid out flat. The rules are the same.",
    sound: "Sound", paused: "Paused — the tab was in the background", resume: "Resume",
    free: "Free play", daily: "Daily",
    freeAbout: (level) => `Starts at level ${level} and climbs until you miss.`,
    dailyAbout: (day) => `Daily ${day}: today's ten sequences. A friend who opens your result link plays the same ones.`,
    continueRun: "Continue run", continueAbout: (level, score) => `Stopped at level ${level} · ${score} pts`,
    nextLevel: "Next level", gained: (n) => `+${n} pts`, overTitle: "The trail went cold", dailyDone: "Daily cleared!",
    reached: "Reached", shareLine: "Copy result", shareCopied: "Copied!", card: "Snapshot card", cardCopied: "Card copied!",
    todayBest: (cleared) => `Today's best ${cleared}/${DAILY_LEVELS}`, mute: "Mute", unmute: "Unmute",
    missHint: "Red is your pick; amber is the marker that was due.", modes: "Mode",
    grid: "Marker layout", stateLit: "lit", stateEntered: "picked", stateWrong: "wrong pick", stateExpected: "the marker that was due", behind: "behind you",
  },
  ja: {
    title: "空間記憶", subtitle: "何かではなく「どこだったか」を覚える",
    start: "スタート", again: "もう一度", level: "レベル", score: "スコア", best: "最高", streak: "連続",
    watch: "順番を見てください", recall: "順番どおりに選択", correct: "正解",
    wrong: "違います", cleared: "ラウンドクリア", rotateLeft: "左に回転",
    rotateRight: "右に回転",
    controls: "マーカーをクリック。キーボードでは Tab でマーカー配置に入り、矢印キーで選んで Enter。配置の外では ← → で視点を回します。",
    marker: (n) => `マーカー${n}`, newBest: "自己ベスト!",
    loading: "3D空間を読み込み中…",
    noWebgl: "このブラウザでは3D表示が使えないため平面配置で進めます。ルールは同じです。",
    sound: "音", paused: "タブがバックグラウンドのため一時停止しました", resume: "再開して見る",
    free: "フリープレイ", daily: "デイリー",
    freeAbout: (level) => `レベル${level}から始まり、間違えるまで上がり続けます。`,
    dailyAbout: (day) => `${day} のデイリー：今日の10個の順番です。結果リンクを開いた友だちも同じ順番に挑めます。`,
    continueRun: "続きから", continueAbout: (level, score) => `レベル${level}・${score}点で中断中`,
    nextLevel: "次のレベル", gained: (n) => `+${n}点`, overTitle: "記憶が途切れました", dailyDone: "デイリー全クリア!",
    reached: "到達レベル", shareLine: "結果をコピー", shareCopied: "コピーしました!", card: "スナップショットカード", cardCopied: "カードをコピーしました!",
    todayBest: (cleared) => `今日の最高 ${cleared}/${DAILY_LEVELS}`, mute: "消音", unmute: "音を出す",
    missHint: "赤が選んだマーカー、黄色が正解のマーカーです。", modes: "モード",
    grid: "マーカー配置", stateLit: "点灯中", stateEntered: "選択済み", stateWrong: "間違えた選択", stateExpected: "正解だったマーカー", behind: "背後",
  },
  zh: {
    title: "空间记忆", subtitle: "记住的不是「什么」，而是「在哪里」",
    start: "开始", again: "再玩一次", level: "关卡", score: "分数", best: "最高", streak: "连续",
    watch: "请看顺序", recall: "按顺序选择", correct: "正确",
    wrong: "选错了", cleared: "本轮通过", rotateLeft: "向左旋转",
    rotateRight: "向右旋转",
    controls: "点击标记。用键盘时，按 Tab 进入标记布局，用方向键选择后按 Enter。在布局外用 ← → 转动视角。",
    marker: (n) => `标记 ${n}`, newBest: "新纪录!",
    loading: "正在加载 3D 空间…",
    noWebgl: "此浏览器无法显示 3D 视图，改用平面排列。规则相同。",
    sound: "声音", paused: "标签页在后台，已暂停", resume: "继续观看",
    free: "自由模式", daily: "每日挑战",
    freeAbout: (level) => `从第 ${level} 关开始，一直升级直到选错。`,
    dailyAbout: (day) => `${day} 每日挑战：今天的 10 组顺序。打开你结果链接的朋友也会玩到同样的顺序。`,
    continueRun: "继续上一局", continueAbout: (level, score) => `停在第 ${level} 关 · ${score} 分`,
    nextLevel: "下一关", gained: (n) => `+${n} 分`, overTitle: "记忆断线了", dailyDone: "今日挑战全部通过!",
    reached: "到达关卡", shareLine: "复制结果", shareCopied: "已复制!", card: "快照卡片", cardCopied: "卡片已复制!",
    todayBest: (cleared) => `今日最佳 ${cleared}/${DAILY_LEVELS}`, mute: "静音", unmute: "打开声音",
    missHint: "红色是你选的标记，黄色是该选的标记。", modes: "模式",
    grid: "标记布局", stateLit: "亮起", stateEntered: "已选", stateWrong: "选错", stateExpected: "应选的标记", behind: "在你身后",
  },
  fr: {
    title: "Mémoire spatiale", subtitle: "Retenez où c'était, pas seulement ce que c'était",
    start: "Commencer", again: "Rejouer", level: "Niveau", score: "Score", best: "Record", streak: "Série",
    watch: "Observez la séquence", recall: "Répétez dans l'ordre", correct: "Correct",
    wrong: "Mauvais repère", cleared: "Manche réussie", rotateLeft: "Tourner à gauche",
    rotateRight: "Tourner à droite",
    controls: "Cliquez un repère. Au clavier, entrez dans la grille des repères avec Tab, choisissez avec les flèches puis Entrée. Hors de la grille, ← → tournent la vue.",
    marker: (n) => `Repère ${n}`, newBest: "Nouveau record !",
    loading: "Chargement de l'espace 3D…",
    noWebgl: "Ce navigateur ne peut pas afficher la vue 3D : les repères sont disposés à plat. Les règles ne changent pas.",
    sound: "Son", paused: "En pause — l'onglet était en arrière-plan", resume: "Reprendre",
    free: "Partie libre", daily: "Défi du jour",
    freeAbout: (level) => `Commence au niveau ${level} et monte jusqu'à la première erreur.`,
    dailyAbout: (day) => `Défi du ${day} : les dix séquences du jour. Un ami qui ouvre votre lien de résultat joue les mêmes.`,
    continueRun: "Continuer la partie", continueAbout: (level, score) => `Arrêtée au niveau ${level} · ${score} pts`,
    nextLevel: "Niveau suivant", gained: (n) => `+${n} pts`, overTitle: "Le fil s'est rompu", dailyDone: "Défi du jour terminé !",
    reached: "Niveau atteint", shareLine: "Copier le résultat", shareCopied: "Copié !", card: "Carte souvenir", cardCopied: "Carte copiée !",
    todayBest: (cleared) => `Meilleur du jour ${cleared}/${DAILY_LEVELS}`, mute: "Couper le son", unmute: "Activer le son",
    missHint: "En rouge votre choix, en ambre le repère attendu.", modes: "Mode",
    grid: "Disposition des repères", stateLit: "allumé", stateEntered: "choisi", stateWrong: "mauvais choix", stateExpected: "le repère attendu", behind: "derrière vous",
  },
  es: {
    title: "Memoria espacial", subtitle: "Recuerda dónde estaba, no solo qué era",
    start: "Empezar", again: "Jugar otra vez", level: "Nivel", score: "Puntos", best: "Récord", streak: "Racha",
    watch: "Observa la secuencia", recall: "Repítela en orden", correct: "Correcto",
    wrong: "Marcador incorrecto", cleared: "Ronda superada", rotateLeft: "Girar a la izquierda",
    rotateRight: "Girar a la derecha",
    controls: "Haz clic en un marcador. Con teclado, entra en la cuadrícula de marcadores con Tab, elige con las flechas y pulsa Enter. Fuera de la cuadrícula, ← → giran la vista.",
    marker: (n) => `Marcador ${n}`, newBest: "¡Nuevo récord!",
    loading: "Cargando el espacio 3D…",
    noWebgl: "Este navegador no puede mostrar la vista 3D, así que los marcadores se colocan en plano. Las reglas son las mismas.",
    sound: "Sonido", paused: "En pausa: la pestaña estaba en segundo plano", resume: "Continuar",
    free: "Juego libre", daily: "Reto diario",
    freeAbout: (level) => `Empieza en el nivel ${level} y sube hasta que falles.`,
    dailyAbout: (day) => `Reto del ${day}: las diez secuencias de hoy. Un amigo que abra tu enlace de resultado juega las mismas.`,
    continueRun: "Continuar partida", continueAbout: (level, score) => `Detenida en el nivel ${level} · ${score} pts`,
    nextLevel: "Siguiente nivel", gained: (n) => `+${n} pts`, overTitle: "Se perdió el rastro", dailyDone: "¡Reto diario superado!",
    reached: "Nivel alcanzado", shareLine: "Copiar resultado", shareCopied: "¡Copiado!", card: "Tarjeta", cardCopied: "¡Tarjeta copiada!",
    todayBest: (cleared) => `Mejor de hoy ${cleared}/${DAILY_LEVELS}`, mute: "Silenciar", unmute: "Activar sonido",
    missHint: "En rojo tu elección; en ámbar el marcador que tocaba.", modes: "Modo",
    grid: "Disposición de marcadores", stateLit: "encendido", stateEntered: "elegido", stateWrong: "elección incorrecta", stateExpected: "el marcador que tocaba", behind: "detrás de ti",
  },
};

/** Cheap capability probe; the context is discarded immediately. */
function detectWebgl(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function TiltSpatialButton({ children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { transformCss, onPointerMove, onPointerLeave } = useCardTiltPro();
  return (
    <button
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transform-(--card-tilt) will-change-transform ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

function Stat({ label, value, strong = false }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-planetarium-brass/40 bg-planetarium-glass/80 px-2 py-1.5">
      <dt className="truncate text-xs font-bold text-planetarium-star/75">{label}</dt>
      <dd className={`truncate font-mono text-base font-black ${strong ? "text-planetarium-brass" : "text-planetarium-star"}`}>{value}</dd>
    </div>
  );
}

export default function SpatialMemory({ locale }: { locale: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || "ko" });
  const [shareCardCopied, setShareCardCopied] = useState(false);
  const { copied: lineCopied, shareText } = useClipboardShare();

  const { ref: stageRef, celebrate: celebrateStage } = useCelebration();
  const [phase, setPhase] = useState<Phase>("menu");
  const [mode, setMode] = useState<SpatialMode>("free");
  const [today, setToday] = useState("");
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [streak, setStreak] = useState(0);
  const [gained, setGained] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [sequence, setSequence] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [entered, setEntered] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const [expected, setExpected] = useState<number | null>(null);
  const [pop, setPop] = useState<{ index: number; key: number } | null>(null);
  const [frozenUntil, setFrozenUntil] = useState(0);
  const [status, setStatus] = useState("");
  const [yaw, setYaw] = useState(0);
  const [webgl, setWebgl] = useState(true);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [savedRun, setSavedRun] = useState<SpatialRun | null>(null);
  const [dailyRecord, setDailyRecord] = useState<SpatialDailyRecord | null>(null);
  const [freeStart, setFreeStart] = useState(1);
  const wasShowingRef = useRef(false);
  const pendingNext = useRef<{ level: number; seed: number } | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  /** The beacon holding the grid's roving tabindex, and whether the grid has focus right now. */
  const [focusIndex, setFocusIndex] = useState(0);
  const [gridFocused, setGridFocused] = useState(false);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** Last input was a key, not a pointer: only then does a new round move focus into the grid. */
  const keyboardRef = useRef(false);
  const controlsId = useId();
  const resultRef = useRef<HTMLDivElement>(null);

  // ── Sound, haptics, juice ────────────────────────────────────────────────
  const sfxRef = useRef<SpatialMemorySfx | null>(null);
  const mutedRef = useRef(false);
  const sfx = useCallback((): SpatialMemorySfx => {
    if (!sfxRef.current) {
      sfxRef.current = createSpatialMemorySfx();
      sfxRef.current.setMuted(mutedRef.current);
    }
    return sfxRef.current;
  }, []);
  const hapticsRef = useRef<Haptics | null>(null);
  const haptic = useCallback((kind: HapticKind) => {
    hapticsRef.current ??= createHaptics({ enabled: readHapticsEnabled() });
    hapticsRef.current.fire(kind);
  }, []);
  const shake = useMemo(() => createShake({ reducedMotion: () => reducedRef.current }), []);
  const hitstop = useMemo(() => createHitstop({ reducedMotion: () => reducedRef.current }), []);
  const juiceRef = useRef<HTMLDivElement>(null);
  const juiceRaf = useRef(0);
  const runJuice = useCallback(() => {
    if (typeof window === "undefined") return;
    window.cancelAnimationFrame(juiceRaf.current);
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const free = hitstop.consume(dt);
      const el = juiceRef.current;
      if (!hitstop.frozen) {
        const offset = shake.sample(free);
        if (el) el.style.transform = offset.x || offset.y ? `translate(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px)` : "";
      }
      if (hitstop.frozen || shake.active) juiceRaf.current = window.requestAnimationFrame(frame);
      else if (el) el.style.transform = "";
    };
    juiceRaf.current = window.requestAnimationFrame(frame);
  }, [hitstop, shake]);
  /** A miss: freeze the board for a beat, then shake it (both off under reduced motion). */
  const juiceMiss = useCallback(() => {
    if (reducedRef.current) return;
    hitstop.trigger(JUICE.hitstop.boss);
    shake.kick(JUICE.shake.fail, JUICE.shake.failMs);
    setFrozenUntil(performance.now() + JUICE.hitstop.boss);
    runJuice();
  }, [hitstop, shake, runJuice]);
  const juiceClear = useCallback((tier: number) => {
    if (reducedRef.current) return;
    hitstop.trigger(JUICE.hitstop.hit);
    shake.kick(tier > 0 ? JUICE.shake.heavy : JUICE.shake.light);
    runJuice();
  }, [hitstop, shake, runJuice]);

  const timers = useRef<number[]>([]);
  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  }, []);

  useEffect(() => {
    // A shared result link carries its day (?day=YYYY-MM-DD), so a friend plays the same daily.
    const linked = parseDailyLinkDay(window.location.search, todayKey());
    const day = linked ?? todayKey();
    setToday(day);
    if (linked) setMode("daily");
    setBest(getBest(GAME_KEY)?.value ?? 0);
    const startLevel = levelFromSpatialRecord(getBest(GAME_KEY)?.extra);
    setFreeStart(startLevel);
    setLevel(startLevel);
    setWebgl(detectWebgl());
    setSavedRun(loadSpatialRun(day));
    setDailyRecord(loadSpatialDaily(day));
    const storedMuted = readSpatialMuted();
    setMuted(storedMuted);
    return () => {
      clearTimers();
      window.cancelAnimationFrame(juiceRaf.current);
      sfxRef.current?.close();
    };
  }, [clearTimers]);

  const toggleMuted = useCallback(() => {
    setMuted((value) => {
      const next = !value;
      writeSpatialMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
    sfxRef.current?.setMuted(muted);
  }, [muted]);

  const playing = phase === "showing" || phase === "input" || phase === "cleared" || phase === "missed";

  // The dome hums only while a round is on the board; muting silences it too.
  useEffect(() => {
    const on = playing && !paused;
    if (!on && !sfxRef.current) return;
    sfx().setAmbience(on);
  }, [playing, paused, sfx]);

  const markers = useMemo(() => markerPositions(level), [level]);
  const order = useMemo(() => keyboardOrder(level), [level]);
  const label = useCallback((index: number) => t.marker(order.indexOf(index) + 1), [order, t]);
  const gridRows = useMemo(() => spatialGridRows(level), [level]);
  useEffect(() => { setFocusIndex(gridRows[0]?.[0] ?? 0); }, [gridRows]);
  /** What a screen reader hears on a cell: which beacon, where, and what state it is in. */
  const cellLabel = useCallback((index: number) => {
    const look = spatialBeaconState(index, { lit, entered, wrong, expected });
    const state = { idle: "", lit: t.stateLit, entered: t.stateEntered, wrong: t.stateWrong, expected: t.stateExpected }[look];
    const behind = markers[index] && facingDepth(markers[index], 0) < 0 ? t.behind : "";
    return [label(index), behind, state].filter(Boolean).join(", ");
  }, [entered, expected, label, lit, markers, t, wrong]);

  const handleShareCard = useCallback(async () => {
    try {
      const canvas = createShareCardCanvas({
        title: "Spatial Memory",
        subtitle: mode === "daily" ? `Daily ${today}` : "3D Perspective Recall Arena",
        score: `${score} PTS`,
        slug: "spatial-memory",
        customStats: [
          { label: "Level", value: `${level}/${MAX_SPATIAL_LEVEL}` },
          { label: "Streak", value: `${streak}` },
          { label: "Best Score", value: `${best}` },
        ],
      });
      const ok = await copyShareCardToClipboard(canvas);
      if (ok) {
        setShareCardCopied(true);
        setTimeout(() => setShareCardCopied(false), 2000);
      } else {
        downloadShareCard(canvas, `spatial-memory-${score}.png`);
      }
    } catch {}
  }, [best, level, mode, score, streak, today]);

  const handleShareLine = useCallback(() => {
    const cleared = phase === "done" ? DAILY_LEVELS : Math.max(0, level - 1);
    const url = typeof window === "undefined" ? "" : dailyShareUrl(`${window.location.origin}${window.location.pathname}`, today);
    void shareText(dailyShareLine(t.title, today, cleared, score, url));
  }, [level, phase, score, shareText, t.title, today]);

  /** Plays the sequence back, then hands control to the player. */
  const playback = useCallback((next: number[], forLevel: number) => {
    const { showMs } = spatialDifficulty(forLevel);
    clearTimers();
    setPhase("showing");
    setStatus(t.watch);
    setEntered([]);
    setWrong(null);
    setExpected(null);
    setPop(null);
    next.forEach((markerIndex, step) => {
      timers.current.push(
        window.setTimeout(() => {
          setLit(markerIndex);
          sfx().show(markerIndex);
          haptic("tap");
        }, step * showMs),
      );
      timers.current.push(
        window.setTimeout(() => setLit(null), step * showMs + showMs * 0.62),
      );
    });
    timers.current.push(
      window.setTimeout(() => {
        setLit(null);
        setPhase("input");
        setStatus(t.recall);
      }, next.length * showMs),
    );
  }, [clearTimers, t, sfx, haptic]);

  // Pause on hidden tab: a memory game cannot fairly resume from wherever a
  // background timer left off, so stop the timers and — if playback was in
  // progress — replay that round from the start once the player returns,
  // rather than silently skipping frames of a sequence nobody saw.
  useEffect(() => {
    const onHidden = () => {
      if (!document.hidden) return;
      if (phase !== "showing" && phase !== "input") return;
      wasShowingRef.current = phase === "showing";
      clearTimers();
      setPaused(true);
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [phase, clearTimers]);

  const resumeFromPause = useCallback(() => {
    setPaused(false);
    if (wasShowingRef.current) playback(sequence, level);
  }, [playback, sequence, level]);

  /** Starts a round and saves the run, so a refresh resumes at this round with this sequence. */
  const startRound = useCallback((run: Omit<SpatialRun, "v">) => {
    const next = generateSequence(run.level, run.seed);
    saveSpatialRun({ v: 1, ...run });
    setSavedRun(null);
    setLevel(run.level);
    setScore(run.score);
    setStreak(run.streak);
    setSequence(next);
    setYaw(0);
    playback(next, run.level);
  }, [playback]);

  const begin = useCallback((forMode: SpatialMode) => {
    const day = today || todayKey();
    const start = forMode === "daily" ? 1 : levelFromSpatialRecord(getBest(GAME_KEY)?.extra);
    setMode(forMode);
    setIsNewBest(false);
    setGained(0);
    startRound({
      mode: forMode,
      level: start,
      score: 0,
      streak: 0,
      seed: forMode === "daily" ? dailyRoundSeed(day, start) : randomRoundSeed(),
      ...(forMode === "daily" ? { day } : {}),
    });
  }, [startRound, today]);

  const continueRun = useCallback(() => {
    if (!savedRun) return;
    setMode(savedRun.mode);
    setIsNewBest(false);
    setGained(0);
    const { v: _v, ...run } = savedRun;
    startRound(run);
  }, [savedRun, startRound]);

  const nextRound = useCallback(() => {
    const next = pendingNext.current;
    if (!next) return;
    pendingNext.current = null;
    startRound({ mode, level: next.level, score, streak, seed: next.seed, ...(mode === "daily" ? { day: today } : {}) });
  }, [mode, score, streak, startRound, today]);

  /** The run ends: a miss, or the last daily level cleared. */
  const finishRun = useCallback((finalScore: number, atLevel: number, finalStreak: number, cleared: number, won: boolean) => {
    clearTimers();
    clearSpatialRun();
    setPhase(won ? "done" : "over");
    setLit(null);
    const previous = getBest(GAME_KEY);
    const beat = !previous || finalScore > previous.value;
    const saved = recordBest(GAME_KEY, finalScore, "score", spatialRecordExtra(atLevel, finalStreak));
    setBest(saved.value);
    setFreeStart(levelFromSpatialRecord(saved.extra));
    const newBest = beat && finalScore > 0;
    setIsNewBest(newBest);
    if (mode === "daily" && today) setDailyRecord(saveSpatialDaily({ day: today, cleared, score: finalScore }));
    if (newBest || won) {
      sfx().best();
      haptic("win");
      if (!reducedRef.current) {
        celebrateStage({ preset: "stardust", colors: [PLANETARIUM.brass, PLANETARIUM.beacon.lit, PLANETARIUM.star], origin: { x: 0.5, y: 0.5 } });
      }
    } else {
      sfx().over();
    }
  }, [celebrateStage, clearTimers, haptic, mode, sfx, today]);

  const select = useCallback((index: number) => {
    if (phase !== "input" || paused) return;
    const step = entered.length;
    const result = judgeStep(sequence, step, index);

    if (result === "wrong") {
      setStatus(`${t.wrong} — ${t.missHint}`);
      setWrong(index);
      setExpected(sequence[step]);
      setPhase("missed");
      sfx().wrong();
      haptic("fail");
      juiceMiss();
      clearTimers();
      clearSpatialRun();
      timers.current.push(window.setTimeout(() => finishRun(score, level, streak, level - 1, false), MISS_HOLD_MS));
      return;
    }

    setEntered((current) => [...current, index]);
    setPop((current) => ({ index, key: (current?.key ?? 0) + 1 }));
    sfx().correct(step);

    if (result === "correct") {
      setStatus(`${t.correct} ${step + 1}/${sequence.length}`);
      haptic("place");
      return;
    }

    // Round cleared.
    const gain = scoreForRound(level, streak);
    const nextScore = score + gain;
    const nextStreak = streak + 1;
    const tier = comboTier(nextStreak);
    const milestone = tier > 0 && tier !== comboTier(streak);
    sfx().clear();
    haptic(milestone ? "combo" : "success");
    if (milestone) timers.current.push(window.setTimeout(() => sfx().streak(), 380));
    juiceClear(milestone ? 1 : 0);
    setGained(gain);
    setScore(nextScore);
    setStreak(nextStreak);
    setStatus(`${t.cleared} ${t.gained(gain)}`);

    if (mode === "daily" && level >= DAILY_LEVELS) {
      timers.current.push(window.setTimeout(() => finishRun(nextScore, level, nextStreak, DAILY_LEVELS, true), 450));
      return;
    }

    const advanced = nextLevel(level, true);
    const seed = mode === "daily" ? dailyRoundSeed(today, advanced) : randomRoundSeed();
    pendingNext.current = { level: advanced, seed };
    // Saved before the player presses next, so a refresh on the clear screen keeps the points.
    saveSpatialRun({ v: 1, mode, level: advanced, score: nextScore, streak: nextStreak, seed, ...(mode === "daily" ? { day: today } : {}) });
    setPhase("cleared");
  }, [phase, paused, entered, sequence, t, sfx, haptic, juiceMiss, juiceClear, clearTimers, finishRun, score, level, streak, mode, today]);

  useEffect(() => {
    if (phase === "cleared") nextButtonRef.current?.focus({ preventScroll: true });
    // The grid is gone on the result screen; a keyboard player starts on its first action (Retry).
    if ((phase === "over" || phase === "done") && keyboardRef.current) {
      resultRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    }
    // A keyboard player lands back on the grid when the recall starts, not on the page body.
    if (phase === "input" && keyboardRef.current) {
      const active = document.activeElement;
      if (!active || active === document.body || containerRef.current?.contains(active)) {
        cellRefs.current[focusIndex]?.focus({ preventScroll: true });
      }
    }
    // focusIndex is read, not tracked: focus moves only when the phase changes.
  }, [phase]);

  /** Focus landed on a cell: remember it, and turn the dome if that beacon is behind the player. */
  const focusCell = useCallback((index: number) => {
    setFocusIndex(index);
    setGridFocused(true);
    const position = markers[index];
    if (!position) return;
    setYaw((current) => (facingDepth(position, current) < 1 ? yawToFace(position, current) : current));
  }, [markers]);

  const onCellKey = useCallback((event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!isSpatialGridKey(event.key)) return;
    // preventDefault also tells the window listener below not to turn the view.
    event.preventDefault();
    const next = moveSpatialFocus(gridRows, index, event.key);
    if (next !== index) cellRefs.current[next]?.focus({ preventScroll: true });
  }, [gridRows]);

  const rotate = useCallback((direction: 1 | -1) => {
    setYaw((current) => current + direction * YAW_STEP);
    sfx().rotate();
    haptic("tap");
  }, [sfx, haptic]);

  // Arrow keys turn the view. Without this the game cannot be finished with a
  // keyboard alone, because markers behind the camera would be unreachable.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return; // the marker grid used the arrow to move focus
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (phase !== "showing" && phase !== "input") return;
      event.preventDefault();
      rotate(event.key === "ArrowLeft" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, rotate]);

  const sceneProps: SceneProps = {
    markers, lit, entered, interactive: phase === "input" && !paused,
    reducedMotion, yaw, label, onSelect: select, wrong, expected, pop, frozenUntil,
    focused: gridFocused ? focusIndex : null,
  };

  const dailyDoneToday = dailyRecord?.cleared === DAILY_LEVELS;
  const stats = (
    <dl className="grid w-full max-w-md grid-cols-4 gap-1.5 text-left">
      <Stat label={phase === "cleared" ? t.level : t.reached} value={`${level}/${MAX_SPATIAL_LEVEL}`} />
      <Stat label={t.score} value={score} strong />
      <Stat label={t.streak} value={streak} />
      <Stat label={mode === "daily" ? t.daily : t.best} value={mode === "daily" ? `${dailyRecord?.cleared ?? 0}/${DAILY_LEVELS}` : best} />
    </dl>
  );

  return (
    <div
      ref={containerRef}
      data-juice="off"
      onPointerDown={() => { keyboardRef.current = false; }}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") keyboardRef.current = true; }}
      className={`not-prose mx-auto rounded-3xl border border-planetarium-brass/40 bg-planetarium-ink p-4 text-planetarium-star shadow-sm select-none ${
        isImmersive
          ? "fixed inset-0 z-50 w-screen h-dvh overflow-y-auto flex flex-col justify-between m-0 rounded-none border-none p-3 sm:p-6"
          : "my-10 max-w-2xl"
      }`}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-black uppercase tracking-widest text-planetarium-brass">{t.title}</div>
          <p className="text-xs text-planetarium-star/70">{t.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <dl className="text-right text-sm font-bold">
            <div><dt className="inline text-planetarium-star/70">{t.score}: </dt><dd className="inline text-planetarium-brass font-mono">{score}</dd></div>
            <div><dt className="inline text-planetarium-star/70">{t.best}: </dt><dd className="inline text-planetarium-brass font-mono">{best}</dd></div>
          </dl>
          <button
            type="button"
            onClick={togglePortal}
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            className="min-h-11 min-w-11 rounded-xl border border-planetarium-brass/40 text-planetarium-star hover:bg-planetarium-glass flex items-center justify-center transition-colors"
            title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
          >
            {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        </div>
      </div>

      <div className="mb-2 flex items-center gap-3 text-xs font-bold">
        <span>{t.level} {level}/{MAX_SPATIAL_LEVEL}</span>
        <span className="text-planetarium-star/70">{t.streak} {streak}</span>
        {mode === "daily" && phase !== "menu" && <span className="text-planetarium-brass">{t.daily} {today}</span>}
        <button
          type="button"
          onClick={toggleMuted}
          aria-pressed={muted}
          aria-label={muted ? t.unmute : t.mute}
          title={muted ? t.unmute : t.mute}
          className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-planetarium-brass/40 px-3 text-xs font-bold text-planetarium-star/70 hover:bg-planetarium-glass transition-colors"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />} {t.sound}
        </button>
      </div>

      {/* The live region is how a screen-reader user follows the round. */}
      <p role="status" aria-live="polite" className="mb-2 min-h-5 text-sm font-bold text-planetarium-brass">
        {status}
      </p>

      <div ref={juiceRef} className={isImmersive ? "flex-1 min-h-0 flex flex-col" : ""}>
      <div ref={stageRef} className={`relative w-full overflow-hidden rounded-2xl bg-planetarium-ink border border-planetarium-brass/50 ${isImmersive ? "flex-1 min-h-0" : "aspect-square"}`}>
        {playing && webgl && (
          <Suspense fallback={<StaticField {...sceneProps} loading={t.loading} />}>
            <Scene {...sceneProps} />
          </Suspense>
        )}
        {playing && !webgl && <StaticField {...sceneProps} notice={t.noWebgl} />}
        {!playing && <StaticField {...sceneProps} interactive={false} />}

        {/* Keyboard and screen-reader play: a visually hidden grid over the field (3D or flat).
            One cell holds the tabindex; arrows move it, Enter or Space picks that beacon. */}
        {playing && (
          <div
            role="grid"
            aria-label={t.grid}
            aria-describedby={controlsId}
            className="sr-only"
            onKeyDownCapture={() => { keyboardRef.current = true; }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setGridFocused(false);
            }}
          >
            {gridRows.map((row, r) => (
              <div key={r} role="row">
                {row.map((index) => (
                  <button
                    key={index}
                    ref={(node) => { cellRefs.current[index] = node; }}
                    type="button"
                    role="gridcell"
                    tabIndex={focusIndex === index ? 0 : -1}
                    aria-label={cellLabel(index)}
                    aria-disabled={!(phase === "input" && !paused)}
                    data-beacon={index}
                    data-state={spatialBeaconState(index, { lit, entered, wrong, expected })}
                    onFocus={() => focusCell(index)}
                    onKeyDown={(event) => onCellKey(event, index)}
                    onClick={() => select(index)}
                  />
                ))}
              </div>
            ))}
          </div>
        )}

        {playing && paused && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-planetarium-ink/90 px-6 text-center" role="status" aria-live="polite">
            <p className="text-sm font-bold text-planetarium-star">{t.paused}</p>
            <TiltSpatialButton
              type="button"
              onClick={resumeFromPause}
              className="min-h-11 rounded-2xl bg-planetarium-brass px-8 py-3 font-black text-planetarium-ink shadow-lg"
            >
              {t.resume}
            </TiltSpatialButton>
          </div>
        )}

        {/* Title state: on the board itself, gone at the first move. */}
        {phase === "menu" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto py-3 bg-planetarium-ink/75 px-5 text-center">
            <img src={SPATIAL_MEMORY_UI_SPRITES.matrix} alt="" className="size-14 object-contain drop-shadow-lg motion-safe:animate-pulse" loading="lazy" />
            <h2 className="text-2xl font-black tracking-tight text-planetarium-star">{t.title}</h2>
            <div role="group" aria-label={t.modes} className="flex gap-2">
              {(["free", "daily"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`min-h-11 rounded-xl border px-4 text-xs font-bold transition-colors ${mode === m ? "border-planetarium-brass bg-planetarium-glass text-planetarium-brass" : "border-planetarium-brass/40 text-planetarium-star/70 hover:bg-planetarium-glass"}`}
                >
                  {m === "free" ? t.free : t.daily}
                </button>
              ))}
            </div>
            <p className="max-w-sm text-sm font-medium text-planetarium-star">
              {mode === "daily" ? t.dailyAbout(today) : t.freeAbout(freeStart)}
            </p>
            {mode === "daily" && dailyRecord && <p className="text-xs font-bold text-planetarium-brass">{t.todayBest(dailyRecord.cleared)}{dailyDoneToday ? " ✓" : ""}</p>}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {savedRun && (
                <TiltSpatialButton
                  type="button"
                  onClick={continueRun}
                  className="inline-flex min-h-11 flex-col items-center rounded-2xl bg-planetarium-brass px-6 py-2 font-black text-planetarium-ink shadow-lg hover:opacity-90 active:scale-95 transition-all"
                >
                  <span className="inline-flex items-center gap-2"><SkipForward className="size-4" />{t.continueRun}</span>
                  <span className="text-xs font-bold opacity-90">
                    {savedRun.mode === "daily" ? `${t.daily} · ` : ""}{t.continueAbout(savedRun.level, savedRun.score)}
                  </span>
                </TiltSpatialButton>
              )}
              <TiltSpatialButton
                type="button"
                onClick={() => begin(mode)}
                className={`inline-flex items-center gap-2 min-h-11 rounded-2xl px-8 py-3 font-black shadow-lg hover:opacity-90 active:scale-95 transition-all ${savedRun ? "border border-planetarium-brass/60 bg-planetarium-ink text-planetarium-brass" : "bg-planetarium-brass text-planetarium-ink"}`}
              >
                <Play className="size-4 fill-current" />
                <span>{t.start}</span>
              </TiltSpatialButton>
            </div>
            <p id={controlsId} className="max-w-sm text-xs leading-relaxed text-planetarium-star/70">{t.controls}</p>
          </div>
        )}

        {/* Round clear: the numbers, then the next level. */}
        {phase === "cleared" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto py-3 bg-planetarium-ink/80 px-5 text-center motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95">
            <p className="text-xs font-black uppercase tracking-widest text-planetarium-brass">{t.level} {level}</p>
            <h2 className="text-2xl font-black text-planetarium-star">{t.cleared}</h2>
            <p className="font-mono text-xl font-black text-planetarium-brass">{t.gained(gained)}</p>
            {stats}
            <button
              ref={nextButtonRef}
              type="button"
              onClick={nextRound}
              className="inline-flex items-center gap-2 min-h-11 rounded-2xl bg-planetarium-brass px-8 py-3 font-black text-planetarium-ink shadow-lg hover:opacity-90 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planetarium-star focus-visible:ring-offset-2"
            >
              <SkipForward className="size-4" />
              <span>{t.nextLevel}</span>
            </button>
          </div>
        )}

        {/* Game over / daily done: a different face, the run's numbers, retry and share. */}
        {(phase === "over" || phase === "done") && (
          <div ref={resultRef} className={`absolute inset-0 z-10 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto py-3 px-5 text-center ${phase === "over" ? "bg-planetarium-ink/85 ring-4 ring-inset ring-destructive/50" : "bg-planetarium-ink/80 ring-4 ring-inset ring-planetarium-brass/70"}`}>
            {(isNewBest || phase === "done") && (
              <img src={SPATIAL_MEMORY_UI_SPRITES.trophy} alt="" className="size-12 object-contain drop-shadow-xl motion-safe:animate-bounce" loading="lazy" />
            )}
            <h2 className={`text-2xl font-black ${phase === "over" ? "text-destructive" : "text-planetarium-brass"}`}>{phase === "over" ? t.overTitle : t.dailyDone}</h2>
            {isNewBest && <p className="text-sm font-black text-planetarium-brass motion-safe:animate-pulse">{t.newBest}</p>}
            {stats}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <TiltSpatialButton
                type="button"
                onClick={() => begin(mode)}
                className="inline-flex items-center gap-2 min-h-11 rounded-2xl bg-planetarium-brass px-6 py-3 font-black text-planetarium-ink shadow-lg hover:opacity-90 active:scale-95 transition-all"
              >
                <RotateCcw className="size-4" />
                <span>{t.again}</span>
              </TiltSpatialButton>
              {mode === "daily" && (
                <button
                  type="button"
                  onClick={handleShareLine}
                  className="inline-flex items-center gap-2 min-h-11 px-4 py-3 rounded-2xl border border-planetarium-brass/50 bg-planetarium-glass/70 text-xs font-bold text-planetarium-brass hover:bg-planetarium-glass transition-all"
                >
                  {lineCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  <span>{lineCopied ? t.shareCopied : t.shareLine}</span>
                </button>
              )}
              <TiltSpatialButton
                type="button"
                onClick={handleShareCard}
                className="inline-flex items-center gap-2 min-h-11 px-4 py-3 rounded-2xl border border-planetarium-brass/50 bg-planetarium-glass/70 text-xs font-bold text-planetarium-brass hover:bg-planetarium-glass transition-all"
              >
                {shareCardCopied ? <Check className="size-4" /> : <Camera className="size-4" />}
                <span>{shareCardCopied ? t.cardCopied : t.card}</span>
              </TiltSpatialButton>
              <button
                type="button"
                onClick={() => { setPhase("menu"); setStatus(""); }}
                className="min-h-11 rounded-2xl border border-planetarium-brass/40 px-4 text-xs font-bold text-planetarium-star/70 hover:bg-planetarium-glass transition-colors"
              >
                {t.modes}
              </button>
            </div>
          </div>
        )}
      </div>
      </div>

      {(phase === "showing" || phase === "input") && (
        <div className="mt-3 flex justify-center gap-2">
          <TiltSpatialButton
            type="button"
            aria-label={t.rotateLeft}
            onClick={() => rotate(1)}
            className="min-h-11 min-w-11 rounded-xl border border-planetarium-brass/40 bg-planetarium-glass font-bold text-planetarium-star hover:bg-planetarium-glass"
          >←</TiltSpatialButton>
          <TiltSpatialButton
            type="button"
            aria-label={t.rotateRight}
            onClick={() => rotate(-1)}
            className="min-h-11 min-w-11 rounded-xl border border-planetarium-brass/40 bg-planetarium-glass font-bold text-planetarium-star hover:bg-planetarium-glass"
          >→</TiltSpatialButton>
        </div>
      )}
    </div>
  );
}

/** True on a touch-first device, where a marker must be at least 44 px to hit. */
function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(pointer: coarse)");
    setCoarse(query.matches);
    const onChange = (event: MediaQueryListEvent) => setCoarse(event.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);
  return coarse;
}

const FIELD_LOOK = {
  idle: "border-planetarium-brass/50 bg-planetarium-glass",
  lit: "border-primary bg-primary",
  entered: "border-primary/60 bg-primary/40",
  wrong: "border-destructive bg-destructive",
  expected: "border-warning bg-warning ring-4 ring-warning/40",
} as const;

/**
 * Shown while the 3D chunk loads, used outright when WebGL is unavailable, and
 * as the board under the title and result screens. It projects the same marker
 * positions onto a plane, so it is a playable version of the game rather than a
 * placeholder — depth is conveyed by size and dimming instead of perspective.
 */
function StaticField(
  props: SceneProps & { loading?: string; notice?: string },
) {
  const { markers, lit, entered, interactive, onSelect, loading, notice, wrong, expected, pop, reducedMotion, focused } = props;
  const radius = Math.max(...markers.map((m) => Math.hypot(m.x, m.y, m.z)), 1);
  const coarse = useCoarsePointer();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    if (!pop || reducedMotion) return;
    buttons.current[pop.index]?.animate?.([{ scale: "1.35" }, { scale: "1" }], { duration: 220, easing: "ease-out" });
  }, [pop, reducedMotion]);
  return (
    <div className="relative h-full w-full">
      {markers.map((position, index) => {
        const depth = (position.z / radius + 1) / 2; // 0 = behind, 1 = in front
        // A finger needs 44 px; a mouse can aim at the smaller back markers.
        const size = (coarse ? 44 : 26) + depth * 22;
        const look = spatialBeaconState(index, { lit, entered, wrong, expected });
        return (
          <button
            key={index}
            ref={(node) => { buttons.current[index] = node; }}
            type="button"
            disabled={!interactive}
            // Pointer layer only: keyboard and screen readers use the hidden grid, so it is not announced twice.
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => onSelect(index)}
            style={{
              left: `${50 + (position.x / radius) * 38}%`,
              top: `${50 - (position.y / radius) * 38}%`,
              width: size,
              height: size,
              opacity: look === "idle" ? 0.35 + depth * 0.65 : 1,
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors motion-reduce:transition-none ${FIELD_LOOK[look]} ${focused === index ? "outline-solid outline-4 outline-offset-2 outline-planetarium-brass" : ""}`}
          />
        );
      })}
      {(loading || notice) && (
        <p className="absolute inset-x-0 bottom-3 px-4 text-center text-xs text-planetarium-star/75">
          {loading ?? notice}
        </p>
      )}
    </div>
  );
}
