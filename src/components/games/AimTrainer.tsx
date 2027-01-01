import { AIM_RUN_KEY, isAimRun, type AimRun, type FlashRun } from '../../lib/games/aim-run-save';
import { readRun, RESUME_RUN_LABEL, watchRunSave, writeRun } from '../../lib/games/stage-run-save';
import { MODE_CFG, DIFF_CFG } from "../../lib/games/aim-trainer-settings";
import { useState, useEffect, useRef, useCallback } from "react";
import { celebrate } from "../../lib/games/celebration";
import { AIM_TRAINER_UI_SPRITES } from "../../lib/games/sprites";
import { Maximize2, Minimize2, Share2, Volume2, VolumeX } from "lucide-react";
import { useCardTiltPro, MobileHapticsPro, useGameJuicePro } from "../../lib/games/engine-suite-unified";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { getBest, recordBest } from "../../lib/games/records";
import { copyShareCardToClipboard, createShareCardCanvas, downloadShareCard } from "../../lib/games/share-card";
import {
  computeAimRank,
  computeConsistency,
  frameScale,
  isPointerOnTrackingTarget,
  placeTarget,
  stepTrackingTarget,
  type AimDifficulty,
  type AimMode,
  type AimRank,
  type TrackingTargetState,
  AIM_COURSE,
  AIM_COURSE_COUNT,
  AIM_COURSE_SLUG,
  aimCoursePassed,
  aimCourseTarget,
} from "../../lib/games/aim-trainer";
import StageBar from "./StageBar";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage, STAGE_LABEL } from "../../lib/games/stage-progress";
import AimFlashField, { type AimFlashCopy } from "./AimFlashField";
import UsageClip from "./UsageClip";
import {
  type HitSpark,
  type RippleRing,
  type FloatingLabel,
  MODE_COLORS,
  isTargetHit,
  createHitSparks,
  updateSparks,
  createRipple,
  updateRipples,
  createFloatingLabel,
  updateFloatingLabels,
  renderAimField,
  type PlateShard,
  type HitFlash,
  createPlateShards,
  updatePlateShards,
  createHitFlash,
  updateHitFlashes,
} from "../../lib/games/aim-trainer-canvas";
import { addBulletHole, rangeWallCanvas, type BulletHole } from "../../lib/games/aim-range-art";
import { createAimSfx, type AimSfx } from "../../lib/games/aim-sfx";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";

import UnityEditionLabel, { UnityEditionBlurb } from "../ui/game/UnityEditionLabel";
import { pickText } from "../../lib/games/pick-text";
/* ────────────────────────────────────────────────────────────────────────────
 * Pro Aim Trainer — 5 modes × 4 difficulties, mouse + touch, FPS-grade metrics,
 * personal bests (localStorage via records.ts) and rank flavour. Single-file game
 * following the repo convention (one component per game, all 6 locales inline).
 * ────────────────────────────────────────────────────────────────────────── */

type Mode = AimMode;
type Diff = AimDifficulty;
type Phase = "menu" | "countdown" | "playing" | "result" | "resume";

const MODES: Mode[] = ["gridshot", "flick", "tracking", "precision", "recovery", "flash"];
const DIFFS: Diff[] = ["easy", "normal", "hard", "expert"];
const DURATION = 30; // seconds, all modes

interface Target {
  id: number;
  x: number; // % of field width  (center)
  y: number; // % of field height (center)
  size: number; // px diameter
  born: number; // performance.now() when it appeared
}

// Rank thresholds keyed on the primary metric per mode (see computeRank).
type Rank = AimRank;
const RANK_COLOR: Record<Rank, string> = {
  Bronze: "text-chart-5",
  Silver: "text-muted-foreground",
  Gold: "text-chart-4",
  Platinum: "text-chart-2",
  Diamond: "text-primary",
  Master: "text-chart-1",
};

function TiltAimCardButton({
  children,
  onClick,
  className,
  ariaPressed,
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  ariaPressed?: boolean;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      aria-pressed={ariaPressed}
      style={{ "--card-tilt": transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.1);
        MobileHapticsPro.selection();
        onClick();
      }}
      className={`${className ?? ""} will-change-transform transform-(--card-tilt)`}
    >
      {children}
    </button>
  );
}

interface I18n {
  title: string;
  subtitle: string;
  chooseMode: string;
  chooseDiff: string;
  start: string;
  modeName: Record<Mode, string>;
  ready: string;
  go: string;
  modeDesc: Record<Mode, string>;
  diffName: Record<Diff, string>;
  timeLeft: string;
  score: string;
  accuracy: string;
  reaction: string;
  tps: string;
  onTarget: string;
  consistency: string;
  rank: string;
  best: string;
  newBest: string;
  result: string;
  restart: string;
  changeMode: string;
  ms: string;
  sec: string;
  tip: string;
  target: string;
  sound: string;
  obscured: string;
  flashWarning: string;
  flashClip: string;
  replay: string;
  flash: AimFlashCopy;
}

/** Aim course copy (stage range 2026-11-22). {n} stage, {mode}, {diff}, {rank}, {score}. */
const COURSE_COPY: Record<Locale, { title: string; hint: string; goal: string; cleared: string; notYet: string; next: string; free: string }> = {
  ko: { title: "에임 코스 30단계", hint: "단계를 고르면 모드와 난이도가 정해져요. 30초 안에 목표 랭크를 넘기면 클리어예요.", goal: "{mode} · {diff} · {rank} 이상 ({score}점)", cleared: "단계 {n} 클리어!", notYet: "단계 {n} 목표까지 조금 더: {rank} ({score}점)", next: "다음 단계", free: "자유 연습" },
  en: { title: "Aim Course · 30 stages", hint: "Pick a stage to set the mode and difficulty. Reach the target rank in 30 seconds to clear it.", goal: "{mode} · {diff} · {rank} or better ({score} pts)", cleared: "Stage {n} cleared!", notYet: "Stage {n} needs {rank} ({score} pts)", next: "Next stage", free: "Free practice" },
  ja: { title: "エイムコース 30ステージ", hint: "ステージを選ぶとモードと難易度が決まります。30秒で目標ランクに届けばクリアです。", goal: "{mode} · {diff} · {rank}以上 ({score}点)", cleared: "ステージ {n} クリア!", notYet: "ステージ {n} の目標: {rank} ({score}点)", next: "次のステージ", free: "自由練習" },
  zh: { title: "瞄准课程 30 关", hint: "选择关卡即可确定模式和难度。30 秒内达到目标段位即可过关。", goal: "{mode} · {diff} · {rank} 及以上（{score} 分）", cleared: "第 {n} 关通过！", notYet: "第 {n} 关目标：{rank}（{score} 分）", next: "下一关", free: "自由练习" },
  fr: { title: "Parcours de visée · 30 niveaux", hint: "Choisissez un niveau pour fixer le mode et la difficulté. Atteignez le rang visé en 30 secondes.", goal: "{mode} · {diff} · {rank} ou mieux ({score} pts)", cleared: "Niveau {n} réussi !", notYet: "Le niveau {n} demande {rank} ({score} pts)", next: "Niveau suivant", free: "Entraînement libre" },
  es: { title: "Curso de puntería · 30 niveles", hint: "Elige un nivel para fijar modo y dificultad. Alcanza el rango objetivo en 30 segundos.", goal: "{mode} · {diff} · {rank} o más ({score} pts)", cleared: "¡Nivel {n} superado!", notYet: "El nivel {n} pide {rank} ({score} pts)", next: "Siguiente nivel", free: "Práctica libre" },
};

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

const T: Record<Locale, I18n> = {
  ko: {
    title: "에임 트레이너 PRO",
    subtitle: "FPS 반응속도·정확도·트래킹 훈련",
    chooseMode: "훈련 모드",
    chooseDiff: "난이도",
    start: "훈련 시작",
    modeName: { gridshot: "그리드샷", flick: "플릭샷", tracking: "트래킹", precision: "정밀샷", recovery: "회복 훈련", flash: "삥 피하기" },
    ready: "준비하세요",
    go: "시작!",
    modeDesc: {
      gridshot: "동시에 뜬 여러 타깃을 빠르게 제거 — 전체 속도와 처리량",
      flick: "한 번에 하나, 순간적으로 조준해 클릭 — 플릭 반응속도",
      tracking: "움직이는 타깃 위에 커서를 유지 — 추적 정확도",
      precision: "작은 타깃이 사라지기 전에 명중 — 정밀 정확도",
      recovery: "시야가 가려진 뒤 새 타깃을 빠르게 재획득 — 시각 회복 속도",
      flash: "섬광이 터지기 전에 시선을 돌렸다가 돌아와 사격 — 발로란트식 섬광(삥) 피하기 손풀기",
    },
    diffName: { easy: "쉬움", normal: "보통", hard: "어려움", expert: "전문가" },
    timeLeft: "시간",
    score: "점수",
    accuracy: "정확도",
    reaction: "평균 반응",
    tps: "초당 처치",
    onTarget: "온타깃",
    consistency: "일관성",
    rank: "랭크",
    best: "최고 기록",
    newBest: "🎉 신기록!",
    result: "결과",
    restart: "다시 훈련",
    changeMode: "모드 변경",
    ms: "ms",
    sec: "초",
    tip: "팁: 손목이 아니라 팔꿈치로 큰 움직임을, 미세 조정은 손목으로.",
    target: "타깃",
    sound: "소리",
    obscured: "시야 차단 — 곧 나타날 타깃을 준비하세요",
    flashWarning: "화면 전체가 하얗게 번쩍여요. 빛에 민감하면 이 모드는 피하세요. 기기의 동작 줄이기를 켜면 어두운 막으로 바뀌어요.",
    flashClip: "삥 피하기 모드 사용법 영상",
    replay: "다시 보기",
    flash: { field: "섬광 피하기 훈련 화면", lock: "화면을 클릭하면 마우스가 잠겨요 · Esc로 해제", mouse: "마우스로 시선을 돌리고 클릭으로 쏘세요. 문 쪽을 보고 있으면 섬광이 날아와요.", touch: "드래그로 시선을 돌리고 짧게 탭해서 쏘세요. 문 쪽을 보고 있으면 섬광이 날아와요.", sens: "감도", dodged: "피했어요", blinded: "눈이 멀었어요", faceDoor: "문 쪽을 보세요" },
  },
  en: {
    title: "Aim Trainer PRO",
    subtitle: "FPS reaction, accuracy & tracking practice",
    chooseMode: "Training mode",
    chooseDiff: "Difficulty",
    start: "Start training",
    modeName: { gridshot: "Gridshot", flick: "Flick", tracking: "Tracking", precision: "Precision", recovery: "Recovery", flash: "Flash Dodge" },
    ready: "Get ready",
    go: "Go!",
    modeDesc: {
      gridshot: "Clear many targets on screen at once — raw speed & throughput",
      flick: "One at a time, snap and click — flick reaction speed",
      tracking: "Keep your cursor on a moving target — tracking accuracy",
      precision: "Hit small targets before they vanish — micro accuracy",
      recovery: "Reacquire a new target after a visual obstruction — recovery speed",
      flash: "Turn away before the flash pops, then turn back and shoot — the flash-dodge habit from tactical shooters",
    },
    diffName: { easy: "Easy", normal: "Normal", hard: "Hard", expert: "Expert" },
    timeLeft: "Time",
    score: "Score",
    accuracy: "Accuracy",
    reaction: "Avg reaction",
    tps: "Targets/s",
    onTarget: "On target",
    consistency: "Consistency",
    rank: "Rank",
    best: "Best",
    newBest: "🎉 New best!",
    result: "Results",
    restart: "Train again",
    changeMode: "Change mode",
    ms: "ms",
    sec: "s",
    tip: "Tip: move with your elbow for big flicks, wrist for micro-adjustments.",
    target: "Target",
    sound: "Sound",
    obscured: "Vision blocked — prepare to reacquire",
    flashWarning: "The whole view flashes white. Skip this mode if you are sensitive to flashing light. With Reduce Motion on, the flash becomes a dark veil.",
    flashClip: "How the flash dodge mode plays",
    replay: "Replay",
    flash: { field: "Flash dodge training view", lock: "Click the view to capture the mouse · Esc to release", mouse: "Turn with the mouse and click to shoot. The flash is thrown while you face the doorway.", touch: "Drag to turn and tap to shoot. The flash is thrown while you face the doorway.", sens: "Sensitivity", dodged: "Dodged", blinded: "Blinded", faceDoor: "Face the doorway" },
  },
  ja: {
    title: "エイムトレーナー PRO",
    subtitle: "FPSの反応・精度・トラッキング練習",
    chooseMode: "練習モード",
    chooseDiff: "難易度",
    start: "練習開始",
    modeName: { gridshot: "グリッドショット", flick: "フリック", tracking: "トラッキング", precision: "精密", recovery: "リカバリー", flash: "フラッシュ回避" },
    ready: "準備して",
    go: "スタート!",
    modeDesc: {
      gridshot: "同時に出る複数のターゲットを素早く撃破 — 速度と処理量",
      flick: "一度に一つ、瞬時に狙ってクリック — フリック反応",
      tracking: "動くターゲットにカーソルを維持 — 追跡精度",
      precision: "消える前に小さなターゲットを命中 — 精密精度",
      recovery: "視界が遮られた後に新しいターゲットを再捕捉 — 回復速度",
      flash: "フラッシュが弾ける前に視点をそらし、戻して撃つ — タクティカルFPSのフラッシュ回避練習",
    },
    diffName: { easy: "やさしい", normal: "普通", hard: "難しい", expert: "エキスパート" },
    timeLeft: "時間",
    score: "スコア",
    accuracy: "精度",
    reaction: "平均反応",
    tps: "毎秒撃破",
    onTarget: "オンターゲット",
    consistency: "一貫性",
    rank: "ランク",
    best: "自己ベスト",
    newBest: "🎉 新記録！",
    result: "結果",
    restart: "もう一度",
    changeMode: "モード変更",
    ms: "ms",
    sec: "秒",
    tip: "ヒント：大きな振りは肘、微調整は手首で。",
    target: "ターゲット",
    sound: "音",
    obscured: "視界遮断 — 次のターゲットに備えてください",
    flashWarning: "画面全体が白く光ります。光に敏感な方はこのモードを避けてください。端末の「視差効果を減らす」をオンにすると暗い幕に変わります。",
    flashClip: "フラッシュ回避モードの遊び方動画",
    replay: "もう一度見る",
    flash: { field: "フラッシュ回避の練習画面", lock: "画面をクリックするとマウスが固定されます · Escで解除", mouse: "マウスで視点を回し、クリックで撃ちます。ドアの方を向いているとフラッシュが飛んできます。", touch: "ドラッグで視点を回し、短くタップして撃ちます。ドアの方を向いているとフラッシュが飛んできます。", sens: "感度", dodged: "回避しました", blinded: "目がくらみました", faceDoor: "ドアの方を向いてください" },
  },
  fr: {
    title: "Aim Trainer PRO",
    subtitle: "Réaction, précision et tracking FPS",
    chooseMode: "Mode d'entraînement",
    chooseDiff: "Difficulté",
    start: "Commencer",
    modeName: { gridshot: "Gridshot", flick: "Flick", tracking: "Tracking", precision: "Précision", recovery: "Récupération", flash: "Esquive de flash" },
    ready: "Préparez-vous",
    go: "Partez !",
    modeDesc: {
      gridshot: "Éliminez plusieurs cibles à la fois — vitesse et débit",
      flick: "Une à la fois, visez et cliquez — vitesse de flick",
      tracking: "Gardez le curseur sur une cible mobile — précision de suivi",
      precision: "Touchez de petites cibles avant qu'elles disparaissent — précision fine",
      recovery: "Retrouvez une nouvelle cible après une obstruction visuelle — vitesse de récupération",
      flash: "Détournez le regard avant l'éclat du flash, puis revenez et tirez — le réflexe d'esquive des FPS tactiques",
    },
    diffName: { easy: "Facile", normal: "Normal", hard: "Difficile", expert: "Expert" },
    timeLeft: "Temps",
    score: "Score",
    accuracy: "Précision",
    reaction: "Réaction moy.",
    tps: "Cibles/s",
    onTarget: "Sur cible",
    consistency: "Régularité",
    rank: "Rang",
    best: "Record",
    newBest: "🎉 Nouveau record !",
    result: "Résultats",
    restart: "Rejouer",
    changeMode: "Changer de mode",
    ms: "ms",
    sec: "s",
    tip: "Astuce : coude pour les grands flicks, poignet pour les micro-ajustements.",
    target: "Cible",
    sound: "Son",
    obscured: "Vision masquée — préparez-vous à retrouver la cible",
    flashWarning: "Toute la vue devient blanche d'un coup. Évitez ce mode si vous êtes sensible aux flashs lumineux. Avec « Réduire les animations », le flash devient un voile sombre.",
    flashClip: "Vidéo : le mode esquive de flash",
    replay: "Revoir",
    flash: { field: "Vue d'entraînement à l'esquive de flash", lock: "Cliquez sur la vue pour capturer la souris · Échap pour la libérer", mouse: "Tournez avec la souris et cliquez pour tirer. Le flash est lancé quand vous regardez la porte.", touch: "Glissez pour tourner et touchez brièvement pour tirer. Le flash est lancé quand vous regardez la porte.", sens: "Sensibilité", dodged: "Esquivé", blinded: "Aveuglé", faceDoor: "Regardez la porte" },
  },
  es: {
    title: "Aim Trainer PRO",
    subtitle: "Reacción, precisión y tracking de FPS",
    chooseMode: "Modo de entrenamiento",
    chooseDiff: "Dificultad",
    start: "Empezar",
    modeName: { gridshot: "Gridshot", flick: "Flick", tracking: "Tracking", precision: "Precisión", recovery: "Recuperación", flash: "Esquivar flash" },
    ready: "Prepárate",
    go: "¡Ya!",
    modeDesc: {
      gridshot: "Elimina varios objetivos a la vez — velocidad y volumen",
      flick: "Uno a la vez, apunta y haz clic — velocidad de flick",
      tracking: "Mantén el cursor sobre un objetivo en movimiento — precisión de seguimiento",
      precision: "Acierta objetivos pequeños antes de que desaparezcan — precisión fina",
      recovery: "Recupera un objetivo nuevo tras una obstrucción visual — velocidad de recuperación",
      flash: "Aparta la vista antes de que estalle el flash, vuelve y dispara — el hábito de esquivar flashes de los shooters tácticos",
    },
    diffName: { easy: "Fácil", normal: "Normal", hard: "Difícil", expert: "Experto" },
    timeLeft: "Tiempo",
    score: "Puntos",
    accuracy: "Precisión",
    reaction: "Reacción prom.",
    tps: "Objetivos/s",
    onTarget: "En objetivo",
    consistency: "Consistencia",
    rank: "Rango",
    best: "Récord",
    newBest: "🎉 ¡Nuevo récord!",
    result: "Resultados",
    restart: "Jugar de nuevo",
    changeMode: "Cambiar modo",
    ms: "ms",
    sec: "s",
    tip: "Consejo: usa el codo para flicks grandes y la muñeca para ajustes finos.",
    target: "Objetivo",
    sound: "Sonido",
    obscured: "Visión bloqueada — prepárate para recuperar el objetivo",
    flashWarning: "Toda la vista destella en blanco. Evita este modo si eres sensible a las luces intermitentes. Con «Reducir movimiento» activado, el flash pasa a ser un velo oscuro.",
    flashClip: "Vídeo: cómo se juega el modo esquivar flash",
    replay: "Ver de nuevo",
    flash: { field: "Vista de entrenamiento para esquivar flashes", lock: "Haz clic en la vista para capturar el ratón · Esc para soltarlo", mouse: "Gira con el ratón y haz clic para disparar. El flash se lanza mientras miras la puerta.", touch: "Arrastra para girar y toca brevemente para disparar. El flash se lanza mientras miras la puerta.", sens: "Sensibilidad", dodged: "Esquivado", blinded: "Cegado", faceDoor: "Mira hacia la puerta" },
  },
  zh: {
    title: "瞄准训练器 PRO",
    subtitle: "FPS 反应、准确率与跟踪训练",
    chooseMode: "训练模式",
    chooseDiff: "难度",
    start: "开始训练",
    modeName: { gridshot: "网格射击", flick: "急甩", tracking: "跟踪", precision: "精准", recovery: "恢复训练", flash: "闪光躲避" },
    ready: "准备",
    go: "开始！",
    modeDesc: {
      gridshot: "同时清除多个目标 — 速度与处理量",
      flick: "一次一个，瞬间瞄准点击 — 急甩反应",
      tracking: "让光标保持在移动目标上 — 跟踪精度",
      precision: "在小目标消失前命中 — 微操精度",
      recovery: "视野受阻后快速重新捕捉新目标 — 恢复速度",
      flash: "在闪光炸开前转开视线，再转回来射击 — 战术射击游戏的躲闪光练习",
    },
    diffName: { easy: "简单", normal: "普通", hard: "困难", expert: "专家" },
    timeLeft: "时间",
    score: "得分",
    accuracy: "准确率",
    reaction: "平均反应",
    tps: "每秒击杀",
    onTarget: "在目标上",
    consistency: "稳定性",
    rank: "段位",
    best: "最佳",
    newBest: "🎉 新纪录！",
    result: "结果",
    restart: "再次训练",
    changeMode: "更换模式",
    ms: "毫秒",
    sec: "秒",
    tip: "提示：大甩用手肘，微调用手腕。",
    target: "目标",
    sound: "声音",
    obscured: "视野受阻 — 准备重新捕捉目标",
    flashWarning: "整个画面会突然变白。对闪光敏感的人请避开这个模式。打开设备的“减弱动态效果”后，闪光会变成暗色遮罩。",
    flashClip: "闪光躲避模式玩法视频",
    replay: "重新播放",
    flash: { field: "闪光躲避训练画面", lock: "点击画面锁定鼠标 · 按 Esc 解除", mouse: "用鼠标转动视角，点击射击。面向门口时闪光会飞来。", touch: "拖动转动视角，轻点射击。面向门口时闪光会飞来。", sens: "灵敏度", dodged: "躲开了", blinded: "被闪到了", faceDoor: "请面向门口" },
  },
};

interface Props {
  locale: Locale;
}

const AimTrainer: React.FC<Props> = ({ locale }) => {
  const t = T[locale] ?? T.en;
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale });
  const { shakeCssVars, addTrauma: addJuiceTrauma } = useGameJuicePro();

  const [phase, setPhase] = useState<Phase>("menu");
  const pendingRun = useRef<AimRun | null>(null);
  const flashSnapshot = useRef<(() => FlashRun) | null>(null);
  const initialFlash = useRef<FlashRun | null>(null);
  const recoveryDue = useRef<number | null>(null);
  const saveLiveRun = useRef<() => void>(() => undefined);
  const [mode, setMode] = useState<Mode>("gridshot");
  const [diff, setDiff] = useState<Diff>("normal");
  const courseCopy = COURSE_COPY[locale] ?? COURSE_COPY.en;
  const [course, setCourse] = useState<number | null>(null);
  const [courseCleared, setCourseCleared] = useState<number[]>([]);
  const [coursePassed, setCoursePassed] = useState(false);
  useEffect(() => {
    setCourseCleared(loadClearedStages(AIM_COURSE_SLUG, AIM_COURSE_COUNT));
  }, []);
  const selectCourse = useCallback((index: number | null) => {
    setCourse(index);
    if (index === null) return;
    const stage = AIM_COURSE[index];
    setMode(stage.mode);
    setDiff(stage.difficulty);
  }, []);

  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [targets, setTargets] = useState<Target[]>([]);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [best, setBest] = useState<number | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  // Read after mount: the server render cannot know it, and reading it in the initial state
  // would make the first client render disagree with the server's (a hydration mismatch).
  const [muted, setMuted] = useState(false);
  const mutedLoaded = useRef(false);
  useEffect(() => {
    try {
      if (window.localStorage.getItem("aim_trainer_sound_muted") === "true") setMuted(true);
    } catch {
      // storage blocked: keep sound on
    }
    mutedLoaded.current = true;
  }, []);

  useEffect(() => {
    if (!mutedLoaded.current) return;
    try {
      window.localStorage.setItem("aim_trainer_sound_muted", String(muted));
    } catch {}
  }, [muted]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        togglePortal();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePortal]);

  const [recoveryObscured, setRecoveryObscured] = useState(false);
  const [shareCardCopied, setShareCardCopied] = useState(false);


  // Range sound (aim-sfx.ts): steel plates, a berm, a shot timer. Created on first use, which is
  // always after a tap, so the browser lets it play.
  const sfxRef = useRef<AimSfx | null>(null);
  const mutedRef = useRef(muted);
  const sfx = useCallback((): AimSfx => {
    if (!sfxRef.current) {
      sfxRef.current = createAimSfx();
      sfxRef.current.setMuted(mutedRef.current);
    }
    return sfxRef.current;
  }, []);
  useEffect(() => {
    mutedRef.current = muted;
    sfxRef.current?.setMuted(muted);
  }, [muted]);
  useEffect(() => () => sfxRef.current?.close(), []);
  // Flash-dodge voices its own cues through the same range sound, so all six modes share one palette.
  const tone = useCallback((frequency: number, duration = 0.05) => sfx().cue(frequency, duration), [sfx]);
  // The range ambience runs from the countdown to the result, and stops while the tab is hidden.
  useEffect(() => {
    const live = phase === "countdown" || phase === "playing";
    if (!live) {
      sfxRef.current?.setAmbience(false);
      return;
    }
    const apply = () => sfx().setAmbience(!document.hidden);
    apply();
    document.addEventListener("visibilitychange", apply);
    return () => document.removeEventListener("visibilitychange", apply);
  }, [phase, sfx]);

  const playHitSound = useCallback((streak: number) => {
    if (streak >= 5) {
      MobileHapticsPro.heavy();
    } else if (streak >= 2) {
      MobileHapticsPro.impact();
    } else {
      MobileHapticsPro.light();
    }
    sfx().hit(streak);
  }, [sfx]);

  const playMissSound = useCallback(() => {
    MobileHapticsPro.warning();
    sfx().miss();
  }, [sfx]);

  const vibrate = useCallback((pattern: number | number[]) => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate(pattern); } catch {}
    }
  }, []);

  // refs that must not trigger re-render
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holesRef = useRef<BulletHole[]>([]);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef(0);
  const idRef = useRef(0);
  const reactionsRef = useRef<number[]>([]);
  const rafRef = useRef<number | undefined>(undefined);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const recoveryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const completedRef = useRef(false);
  const pausedAtRef = useRef<number | null>(null);
  const hiddenMsRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const lastTargetRenderRef = useRef(0);
  const targetsRef = useRef<Target[]>([]);
  const sparksRef = useRef<HitSpark[]>([]);
  const ripplesRef = useRef<RippleRing[]>([]);
  const shardsRef = useRef<PlateShard[]>([]);
  const flashesRef = useRef<HitFlash[]>([]);
  const lockSoundRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();
  // The shared juice hook shakes regardless of the motion setting, so the game gates it here.
  const addTrauma = useCallback((amount: number) => {
    if (!reducedMotion) addJuiceTrauma(amount);
  }, [reducedMotion, addJuiceTrauma]);
  const [countdown, setCountdown] = useState(3);
  const floatingLabelsRef = useRef<FloatingLabel[]>([]);
  const recoilShakeRef = useRef(0);
  const streakRef = useRef(0);
  // tracking-mode state kept in refs (per-frame)
  const trkTarget = useRef<TrackingTargetState>({ x: 50, y: 50, vx: 1, vy: 1, size: 74 });
  const trkOnMs = useRef(0);
  const pointer = useRef({ x: -999, y: -999, inside: false });

  const key = `aim-trainer:${mode}:${diff}`;

  const cfg = MODE_CFG[mode];
  const dc = DIFF_CFG[diff];
  const targetSize = Math.round(cfg.base * dc.size);
  const gridCount = mode === "gridshot" ? Math.max(1, cfg.grid + dc.grid) : 1;
  const ttl = cfg.ttl > 0 ? cfg.ttl * dc.ttl : 0;

  const stop = useCallback(() => {
    lockSoundRef.current = false;
    sfxRef.current?.setLock(false);
    if (timerRef.current) clearInterval(timerRef.current);
    if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const spawn = useCallback((size: number, occupied: Target[] = []): Target => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const shell = shellRef.current;
    let shellWidth = 0;
    if (!rect && shell) {
      const style = window.getComputedStyle(shell);
      shellWidth = shell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }
    const width = rect?.width || shellWidth || 600;
    const height = rect?.height || (shellWidth ? (shellWidth * 4) / 5 : 480);
    const placed = placeTarget(size, occupied, width, height);
    return { id: idRef.current++, x: placed.x, y: placed.y, size, born: performance.now() };
  }, []);

  const spawnMany = useCallback((count: number, size: number): Target[] => {
    const next: Target[] = [];
    for (let index = 0; index < count; index++) next.push(spawn(size, next));
    return next;
  }, [spawn]);

  const track = useCallback((event: "aim_training_start" | "aim_training_complete", details: Record<string, string | number>) => {
    const analytics = window as Window & { gtag?: (...args: unknown[]) => void };
    analytics.gtag?.("event", event, { game_id: "aim-trainer", ...details });
  }, []);

  const scheduleRecoveryTarget = useCallback(() => {
    setTargets([]);
    setRecoveryObscured(true);
    if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
    recoveryDue.current = performance.now() + 700;
    recoveryTimerRef.current = setTimeout(() => {
      recoveryDue.current = null;
      setTargets([spawn(targetSize)]);
      setRecoveryObscured(false);
    }, 700);
  }, [spawn, targetSize]);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    writeRun(AIM_RUN_KEY, null);
    pendingRun.current = null;
    stop();
    setTargets([]);
    setRecoveryObscured(false);
    let score: number;
    if (mode === "tracking") {
      const pct = Math.round((trkOnMs.current / (DURATION * 1000)) * 100);
      score = Math.min(100, pct);
    } else {
      score = hits;
    }
    setFinalScore(score);
    const passed = course !== null && aimCoursePassed(AIM_COURSE[course], mode, diff, score);
    setCoursePassed(passed);
    if (passed && course !== null) setCourseCleared(markStageCleared(AIM_COURSE_SLUG, course, AIM_COURSE_COUNT));
    const totalAttempts = hits + misses;
    const completedAccuracy = totalAttempts > 0 ? Math.round((hits / totalAttempts) * 100) : 0;
    const completedAverage = reactionsRef.current.length
      ? Math.round(reactionsRef.current.reduce((sum, value) => sum + value, 0) / reactionsRef.current.length)
      : 0;
    track("aim_training_complete", {
      mode,
      difficulty: diff,
      score,
      accuracy: mode === "tracking" ? score : completedAccuracy,
      average_reaction_ms: completedAverage,
    });
    const prev = getBest(key);
    const beat = !prev || score > prev.value;
    const saved = recordBest(key, score, "score", `${t.diffName[diff]}`);
    setBest(saved.value);
    setIsNewBest(beat && score > 0);
    if (beat && score > 0) {
      MobileHapticsPro.success();
      addTrauma(0.4);
    } else {
      MobileHapticsPro.medium();
      addTrauma(0.2);
    }
    sfx().result(beat && score > 0);
    if (beat && score > 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      celebrate(shellRef.current, { preset: "sparks", colors: ["#f87171", "#fde68a", "#ffffff"], origin: { x: 0.5, y: 0.5 } });
    }
    setPhase("result");
  }, [addTrauma, stop, mode, hits, misses, key, diff, t.diffName, sfx, track, course]);

  // keep finish() fresh inside the interval without re-subscribing
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  const startRound = useCallback((saved: AimRun | null = null) => {
    stop();
    completedRef.current = false;
    setHits(0);
    setMisses(0);
    reactionsRef.current = [];
    trkOnMs.current = 0;
    hiddenMsRef.current = 0;
    pausedAtRef.current = null;
    lastFrameRef.current = null;
    lastTargetRenderRef.current = 0;
    sparksRef.current = [];
    ripplesRef.current = [];
    shardsRef.current = [];
    flashesRef.current = [];
    holesRef.current = [];
    floatingLabelsRef.current = [];
    recoilShakeRef.current = 0;
    streakRef.current = 0;
    setIsNewBest(false);
    setTimeLeft(DURATION);
    startRef.current = performance.now();
    track("aim_training_start", { mode, difficulty: diff });

    if (mode === "tracking") {
      trkTarget.current = { x: 50, y: 50, vx: (Math.random() > 0.5 ? 1 : -1), vy: (Math.random() > 0.5 ? 1 : -1), size: targetSize };
      setTargets([{ id: idRef.current++, x: 50, y: 50, size: targetSize, born: performance.now() }]);
    } else if (mode === "recovery") {
      scheduleRecoveryTarget();
    } else if (mode === "flash") {
      setTargets([]);
    } else {
      const initial = spawnMany(gridCount, targetSize);
      setTargets(initial);
    }
    if (saved) {
      // performance.now belongs to the old document. Rebase ages; time away is a pause, not a result.
      const now = performance.now();
      startRef.current = now - (DURATION * 1000 - saved.remainingMs);
      setTimeLeft(Math.ceil(saved.remainingMs / 1000));
      setHits(saved.hits);
      setMisses(saved.misses);
      reactionsRef.current = saved.reactions;
      streakRef.current = saved.streak;
      trkTarget.current = saved.tracking;
      trkOnMs.current = saved.trackingMs;
      const restored = saved.targets.map(({ ageMs, ...target }) => ({ ...target, born: now - ageMs }));
      targetsRef.current = restored;
      setTargets(restored);
      idRef.current = Math.max(0, ...restored.map(target => target.id + 1));
      initialFlash.current = saved.flash;
      if (mode === 'recovery') {
        if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
        setRecoveryObscured(saved.recoveryMs !== null);
        recoveryDue.current = saved.recoveryMs === null ? null : now + saved.recoveryMs;
        if (saved.recoveryMs !== null) recoveryTimerRef.current = setTimeout(() => {
          recoveryDue.current = null;
          setTargets([spawn(targetSize)]);
          setRecoveryObscured(false);
        }, saved.recoveryMs);
      }
    } else initialFlash.current = null;
    pendingRun.current = null;
    setPhase("playing");

    timerRef.current = setInterval(() => {
      const now = performance.now();
      const activeNow = pausedAtRef.current ?? now;
      const elapsed = activeNow - startRef.current - hiddenMsRef.current;
      const remaining = Math.max(0, DURATION - elapsed / 1000);
      setTimeLeft(Math.ceil(remaining));
      if (remaining <= 0) finishRef.current();
    }, 100);
  }, [stop, track, mode, diff, targetSize, gridCount, spawnMany, scheduleRecoveryTarget, spawn]);

  useEffect(() => {
    const saved = readRun(AIM_RUN_KEY, isAimRun);
    if (!saved) return;
    pendingRun.current = saved;
    setMode(saved.mode);
    setDiff(saved.diff);
    setCourse(saved.course);
    setTimeLeft(Math.ceil(saved.remainingMs / 1000));
    setHits(saved.hits);
    setMisses(saved.misses);
    setPhase('resume');
  }, []);

  saveLiveRun.current = () => {
    if (phase !== 'playing' || completedRef.current) return;
    const now = pausedAtRef.current ?? performance.now();
    const remainingMs = Math.max(0, DURATION * 1000 - (now - startRef.current - hiddenMsRef.current));
    if (remainingMs <= 0) return;
    const snapshot: AimRun = {
      mode, diff, course, remainingMs, hits, misses, reactions: reactionsRef.current,
      targets: targetsRef.current.map(({ born, ...target }) => ({ ...target, ageMs: Math.max(0, now - born) })),
      tracking: trkTarget.current, trackingMs: trkOnMs.current, streak: streakRef.current,
      recoveryMs: mode === 'recovery' && recoveryDue.current !== null ? Math.max(0, recoveryDue.current - now) : null,
      flash: mode === 'flash' ? flashSnapshot.current?.() ?? null : null,
    };
    if (isAimRun(snapshot)) writeRun(AIM_RUN_KEY, snapshot);
  };
  useEffect(() => watchRunSave(() => saveLiveRun.current()), []);

  // A shot-timer count of three before the clock runs: the player gets the field in view and a
  // hand on the mouse before the first target, instead of losing the first second to finding it.
  const begin = useCallback(() => {
    // Studio X2: the start tap is the gesture that opens the full-screen play view.
    if (!isImmersive) togglePortal();
    stop();
    writeRun(AIM_RUN_KEY, null);
    pendingRun.current = null;
    setCountdown(3);
    setPhase("countdown");
    sfx().tick();
    // Paint the wall while the countdown shows, so the first frame of play is not late.
    if (mode !== "flash") window.setTimeout(rangeWallCanvas, 60);
  }, [isImmersive, togglePortal, stop, sfx, mode]);

  useEffect(() => {
    if (phase !== "countdown") return;
    const id = setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
        sfx().tick();
      } else {
        sfx().go();
        startRound();
      }
    }, 600);
    return () => clearTimeout(id);
  }, [phase, countdown, sfx, startRound]);

  useEffect(() => {
    targetsRef.current = targets;
  }, [targets]);

  // The menu is taller than the play field, and Start sits at its bottom. On a phone the field
  // that replaces it would otherwise open above the visible area, with the clock already running.
  useEffect(() => {
    if (phase !== "countdown") return;
    const shell = shellRef.current;
    if (!shell) return;
    const rect = shell.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight * 0.5) shell.scrollIntoView({ block: "start" });
  }, [phase]);

  useEffect(() => {
    if (phase !== "playing") return;
    const handleVisibility = () => {
      const now = performance.now();
      if (document.hidden && pausedAtRef.current === null) {
        pausedAtRef.current = now;
        lockSoundRef.current = false;
        sfxRef.current?.setLock(false);
        lastFrameRef.current = null;
        if (mode === "recovery") {
          if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
          setTargets([]);
          setRecoveryObscured(true);
        }
      } else if (!document.hidden && pausedAtRef.current !== null) {
        const away = now - pausedAtRef.current;
        hiddenMsRef.current += away;
        pausedAtRef.current = null;
        lastFrameRef.current = null;
        if (mode === "recovery") scheduleRecoveryTarget();
        // Time spent on another tab is not reaction time and must not expire a precision target.
        else if (mode !== "tracking") setTargets((prev) => prev.map((target) => ({ ...target, born: target.born + away })));
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [phase, mode, scheduleRecoveryTarget]);

  // 120fps High-DPI Canvas animation loop
  useEffect(() => {
    if (phase !== "playing" || mode === "flash") return;

    const loop = (frameNow: number) => {
      if (pausedAtRef.current !== null) {
        lastFrameRef.current = null;
        rafRef.current = requestAnimationFrame(loop);
        return;
      }
      const deltaMs = lastFrameRef.current === null ? 1000 / 60 : Math.max(0, Math.min(50, frameNow - lastFrameRef.current));
      const dt = deltaMs / 1000;
      lastFrameRef.current = frameNow;

      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const displayW = Math.round(rect.width);
        const displayH = Math.round(rect.height);

        if (canvas.width !== displayW * dpr || canvas.height !== displayH * dpr) {
          canvas.width = displayW * dpr;
          canvas.height = displayH * dpr;
        }

        // 1. Advance mode physics
        let isTrackingLocked = false;
        if (mode === "tracking") {
          const spd = cfg.speed * dc.speed * 0.03 * frameScale(deltaMs);
          trkTarget.current = stepTrackingTarget(trkTarget.current, spd, rect.width, rect.height);
          const tk = trkTarget.current;
          isTrackingLocked = isPointerOnTrackingTarget(pointer.current.x, pointer.current.y, pointer.current.inside, tk, rect.width, rect.height);
          if (isTrackingLocked) trkOnMs.current += Math.min(deltaMs, 50);
          if (isTrackingLocked !== lockSoundRef.current) {
            lockSoundRef.current = isTrackingLocked;
            sfx().setLock(isTrackingLocked);
          }
        } else if (ttl > 0) {
          // Precision mode: check expired targets
          const now = performance.now();
          const alive = targetsRef.current.filter((target) => now - target.born <= ttl);
          const expired = targetsRef.current.length - alive.length;
          if (expired > 0) {
            setMisses((m) => m + expired);
            streakRef.current = 0;
            MobileHapticsPro.warning();
            sfx().expire();
            vibrate(25);
            recoilShakeRef.current = 6;
            // Spawn replacements
            const replacements = [...alive];
            for (let idx = 0; idx < expired; idx++) replacements.push(spawn(targetSize, replacements));
            setTargets(replacements);
          }
        }

        // 2. Update VFX
        sparksRef.current = updateSparks(sparksRef.current, dt);
        ripplesRef.current = updateRipples(ripplesRef.current, dt);
        shardsRef.current = updatePlateShards(shardsRef.current, dt);
        flashesRef.current = updateHitFlashes(flashesRef.current, dt);
        floatingLabelsRef.current = updateFloatingLabels(floatingLabelsRef.current, dt);
        recoilShakeRef.current *= Math.pow(0.08, dt);

        const shakeAngle = Math.random() * Math.PI * 2;
        const shakeMag = reducedMotion ? 0 : recoilShakeRef.current;
        const shakeOffset = {
          x: Math.cos(shakeAngle) * shakeMag,
          y: Math.sin(shakeAngle) * shakeMag,
        };

        // 3. Render 100% Canvas GPU Frame
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderAimField(
            ctx,
            displayW,
            displayH,
            frameNow,
            mode,
            ttl,
            timeLeft / DURATION,
            targetsRef.current,
            mode === "tracking" ? trkTarget.current : null,
            isTrackingLocked,
            recoveryObscured,
            sparksRef.current,
            ripplesRef.current,
            floatingLabelsRef.current,
            shakeOffset,
            { shards: shardsRef.current, flashes: flashesRef.current, holes: holesRef.current, density: dpr, reducedMotion }
          );
          ctx.restore();
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase, mode, ttl, cfg.speed, dc.speed, targetSize, spawn, timeLeft, recoveryObscured, sfx, vibrate, reducedMotion]);

  useEffect(() => () => stop(), [stop]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    pointer.current = { x: e.clientX - rect.left, y: e.clientY - rect.top, inside: true };
  }, []);
  const onPointerLeave = useCallback(() => { pointer.current.inside = false; }, []);
  const onPointerEnd = useCallback((e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") pointer.current.inside = false;
  }, []);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (phase !== "playing" || mode === "flash") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const isTouch = e.pointerType !== "mouse";

    pointer.current = { x: clickX, y: clickY, inside: true };

    if (mode === "tracking") {
      return;
    }
    if (mode === "recovery" && recoveryObscured) {
      return;
    }

    const currentTargets = targetsRef.current;
    let hitIndex = -1;

    for (let i = 0; i < currentTargets.length; i++) {
      const tg = currentTargets[i];
      const targetPxX = (tg.x / 100) * rect.width;
      const targetPxY = (tg.y / 100) * rect.height;
      const radius = tg.size / 2;

      if (isTargetHit(clickX, clickY, targetPxX, targetPxY, radius, isTouch)) {
        hitIndex = i;
        break;
      }
    }

    // Every shot leaves a hole in the wall; behind a hit it shows once the paper is gone.
    holesRef.current = addBulletHole(holesRef.current, {
      x: (clickX / rect.width) * 100,
      y: (clickY / rect.height) * 100,
      seed: Math.round(clickX * 7 + clickY * 13),
    });

    if (hitIndex !== -1) {
      const hitTg = currentTargets[hitIndex];
      const reactionTime = Math.round(performance.now() - hitTg.born);
      reactionsRef.current.push(reactionTime);
      setHits((h) => h + 1);
      streakRef.current += 1;

      playHitSound(streakRef.current);
      vibrate(10);
      recoilShakeRef.current = Math.min(8, 3.5 + streakRef.current * 0.4);
      addTrauma(Math.min(0.25, 0.06 + streakRef.current * 0.02));

      const hitColor = MODE_COLORS[mode]?.primary ?? "#38bdf8";
      const hitPxX = (hitTg.x / 100) * rect.width;
      const hitPxY = (hitTg.y / 100) * rect.height;
      sparksRef.current.push(...createHitSparks(hitPxX, hitPxY, "#f2d6a2", 12));
      if (!reducedMotion) {
        // The paper tears: mostly cream scraps, a few from the black bull.
        shardsRef.current.push(
          ...createPlateShards(hitPxX, hitPxY, hitTg.size / 2, "#f6ecd4", 7),
          ...createPlateShards(hitPxX, hitPxY, hitTg.size / 4, "#26221f", 4),
        );
      }
      // The white impact disc is target-sized (well under the WCAG flash area) but still skipped under reduced motion.
      if (!reducedMotion) flashesRef.current.push(createHitFlash(hitPxX, hitPxY, hitTg.size / 2));
      ripplesRef.current.push(createRipple(hitPxX, hitPxY, "rgba(255, 240, 210, 0.55)", 40));
      floatingLabelsRef.current.push(createFloatingLabel(`${reactionTime}ms`, hitPxX, hitPxY - 12, hitColor));

      if (mode === "recovery") {
        scheduleRecoveryTarget();
        return;
      }

      setTargets((prev) => {
        const rest = prev.filter((tg) => tg.id !== hitTg.id);
        return [...rest, spawn(targetSize, rest)];
      });
    } else {
      setMisses((m) => m + 1);
      streakRef.current = 0;
      playMissSound();
      vibrate(25);
      recoilShakeRef.current = 6;
      addTrauma(0.18);
      MobileHapticsPro.error();
      ripplesRef.current.push(createRipple(clickX, clickY, "rgba(239, 68, 68, 0.7)", 26));
    }
  }, [addTrauma, phase, mode, recoveryObscured, playHitSound, playMissSound, vibrate, scheduleRecoveryTarget, spawn, targetSize, reducedMotion]);

  const flashHit = useCallback((reactionMs: number) => {
    reactionsRef.current.push(reactionMs);
    setHits((h) => h + 1);
  }, []);
  const flashMiss = useCallback(() => setMisses((m) => m + 1), []);

  // ── derived stats ──
  const totalClicks = hits + misses;
  const accuracy = totalClicks > 0 ? Math.round((hits / totalClicks) * 100) : 0;
  const reactions = reactionsRef.current;
  const avgReaction = reactions.length ? Math.round(reactions.reduce((a, b) => a + b, 0) / reactions.length) : 0;
  const tps = (hits / DURATION).toFixed(1);
  const consistency = computeConsistency(reactions);
  const rank = computeAimRank(mode, diff, finalScore);

  const handleShareCard = useCallback(async () => {
    try {
      const canvas = createShareCardCanvas({
        title: t.title,
        subtitle: `${t.modeName[mode]} · ${t.diffName[diff]} · Tier ${rank}`,
        score: `${finalScore}${mode === "tracking" ? "%" : " PTS"}`,
        bestScore: best ? `${best}` : undefined,
        slug: "aim-trainer",
        durationSeconds: DURATION,
        locale,
        customStats: [
          { label: mode === "tracking" ? t.onTarget : t.accuracy, value: `${mode === "tracking" ? finalScore : accuracy}%` },
          { label: t.reaction, value: `${avgReaction}ms` },
          { label: t.rank, value: rank },
        ],
      });
      const success = await copyShareCardToClipboard(canvas);
      if (success) {
        setShareCardCopied(true);
        setTimeout(() => setShareCardCopied(false), 2500);
      } else {
        downloadShareCard(canvas, `aim-trainer-${rank}-${finalScore}.png`);
      }
    } catch {
      /* best effort */
    }
  }, [accuracy, avgReaction, best, diff, finalScore, locale, mode, rank, t.accuracy, t.diffName, t.modeName, t.onTarget, t.rank, t.reaction, t.title]);

  useEffect(() => {
    const b = getBest(key);
    setBest(b ? b.value : null);
  }, [key]);

  const setContainerRef = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    shellRef.current = node;
  }, [containerRef]);

  /* ───────────────────────────── render ───────────────────────────── */
  return (
    <div
      ref={setContainerRef}
      data-game-surface
      style={{
        '--shake-x': shakeCssVars['--shake-x'] ?? '0px',
        '--shake-y': shakeCssVars['--shake-y'] ?? '0px',
        '--shake-rot': shakeCssVars['--shake-rot'] ?? '0deg',
      } as React.CSSProperties}
      className={`select-none transition-all duration-200 transform translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) ${
        isImmersive
          ? "fixed inset-0 z-50 flex flex-col justify-between bg-background p-3 sm:p-5 h-dvh w-screen overflow-hidden m-0"
          : "not-prose my-10 scroll-mt-20 rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-sm max-w-xl mx-auto"
      }`}
    >
      {/* header */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-black uppercase tracking-widest text-primary">{t.title}</div>
          <div className="text-xs text-muted-foreground">{t.subtitle}</div>
        </div>
        {phase === "playing" && (
          <div className="flex items-center gap-3 text-xs font-bold">
            <span>{t.timeLeft} <b className={timeLeft <= 5 ? "text-destructive" : "text-primary"}>{timeLeft}{t.sec}</b></span>
            {mode !== "tracking" && <span className="text-primary">{hits}</span>}
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMuted((value) => !value)}
            aria-pressed={muted}
            aria-label={muted ? "Unmute" : "Mute"}
            className="min-h-11 shrink-0 rounded-xl border border-border px-3 text-xs font-bold text-muted-foreground hover:bg-muted/60 transition-colors flex items-center gap-1.5"
            title="Mute / Unmute (M)"
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            <span className="hidden sm:inline">{t.sound}</span>
          </button>
          <button
            type="button"
            onClick={togglePortal}
            aria-pressed={isImmersive}
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            className="min-h-11 shrink-0 rounded-xl border border-border px-3 text-xs font-bold text-muted-foreground hover:bg-muted/60 transition-colors flex items-center gap-1.5"
            title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
          >
            {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
          </button>
        </div>
      </div>

      {/* ── MENU ── */}
      {phase === "menu" && (
        <div className={`space-y-5 py-2 ${isImmersive ? "my-auto w-full max-w-md mx-auto overflow-y-auto max-h-full" : ""}`}>
          <div className="rounded-2xl border border-border bg-muted/20 p-3" data-aim-course>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{courseCopy.title}</div>
              {course !== null && (
                <button
                  type="button"
                  onClick={() => selectCourse(null)}
                  className="min-h-11 rounded-lg px-2 text-xs font-bold text-muted-foreground hover:text-foreground"
                >
                  {courseCopy.free}
                </button>
              )}
            </div>
            <div className="max-h-24 overflow-y-auto">
              <StageBar
                count={AIM_COURSE_COUNT}
                current={course ?? nextOpenStage(courseCleared, AIM_COURSE_COUNT)}
                cleared={courseCleared}
                locale={locale}
                onSelect={(i) => selectCourse(i)}
              />
            </div>
            <p className="mt-2 text-xs leading-snug text-muted-foreground">
              {course === null
                ? courseCopy.hint
                : `${STAGE_LABEL[locale] ?? STAGE_LABEL.en} ${course + 1}: ${fill(courseCopy.goal, {
                    mode: t.modeName[AIM_COURSE[course].mode],
                    diff: t.diffName[AIM_COURSE[course].difficulty],
                    rank: AIM_COURSE[course].rank,
                    score: aimCourseTarget(AIM_COURSE[course]),
                  })}`}
            </p>
          </div>
          {/* Start sits above the loadout so it is on a phone's first screen; the line under it says
              what the tap will start. */}
          <div>
            <button
              type="button"
              onClick={begin}
              data-aim-start
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <img src="/assets/sprites/aim-trainer/target-64.png" alt="" width="24" height="24" draggable={false} className="size-6 select-none" />
              {t.start}
            </button>
            <p className="mt-1.5 text-center text-xs text-muted-foreground">
              {t.modeName[mode]} · {t.diffName[diff]}
              {best !== null && <> · {t.best} <b className="text-primary">{best}{mode === "tracking" ? "%" : ""}</b></>}
            </p>
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{t.chooseMode}</div>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map((m) => (
                <TiltAimCardButton
                  key={m}
                  onClick={() => {
                    setMode(m);
                    setCourse(null);
                  }}
                  ariaPressed={mode === m}
                  className={`min-h-11 rounded-xl border px-2 py-2 text-left transition-colors ${mode === m ? "border-primary bg-primary/10 shadow-sm" : "border-border hover:border-primary/40 bg-muted/20"}`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <img
                      src={`/assets/sprites/aim-trainer/target-${m === "precision" ? 64 : m === "tracking" ? 256 : 128}.png`}
                      alt=""
                      width="20"
                      height="20"
                      draggable={false}
                      className="size-5 shrink-0 select-none object-contain"
                    />
                    {t.modeName[m]}
                  </div>
                </TiltAimCardButton>
              ))}
            </div>
            <p className="mt-2 text-xs leading-snug text-muted-foreground" data-aim-mode-desc>{t.modeDesc[mode]}</p>
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{t.chooseDiff}</div>
            <div className="grid grid-cols-4 gap-2">
              {DIFFS.map((d) => (
                <TiltAimCardButton
                  key={d}
                  onClick={() => {
                    setDiff(d);
                    setCourse(null);
                  }}
                  ariaPressed={diff === d}
                  className={`min-h-11! rounded-xl border py-2 text-xs font-bold transition-colors ${diff === d ? "border-primary bg-primary/10 text-primary shadow-sm" : "border-border text-muted-foreground hover:border-primary/40 bg-muted/20"}`}
                >
                  {t.diffName[d]}
                </TiltAimCardButton>
              ))}
            </div>
          </div>
          {mode === "flash" && (
            <>
              <p role="note" className="rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">{t.flashWarning}</p>
              {/* 2026-10-07 사용법 클립. aim_training_complete(mode=flash) 전후 28일 비교의 기준일이다. */}
              <UsageClip
                src={`/motion/flash-dodge-${locale}.mp4`}
                poster={`/motion/flash-dodge-${locale}.jpg`}
                width={640}
                height={800}
                label={t.flashClip}
                replay={t.replay}
              />
            </>
          )}
          <p className="text-center text-xs italic text-muted-foreground">{t.tip}</p>
          {/* Unity 3D edition link: hidden in the full-screen play view (studio X3) */}
          {!isImmersive && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-center gap-2.5">
                <span className="select-none text-2xl" aria-hidden="true">🎯</span>
                <UnityEditionBlurb />
              </div>
              <a
                href="/prototypes/aim-trainer-unity/index.html"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
              >
                <UnityEditionLabel />
              </a>
            </div>
          )}
        </div>
      )}

      {phase === 'resume' && (
        <div className="mx-auto flex w-full max-w-md flex-col gap-3 py-6 text-center">
          <p className="font-bold">{t.modeName[mode]} · {t.diffName[diff]} · {timeLeft}s</p>
          <button type="button" className="min-h-12 rounded-full bg-primary px-6 font-bold text-primary-foreground"
            onClick={() => startRound(pendingRun.current)}>{RESUME_RUN_LABEL[locale]}</button>
        </div>
      )}

      {/* ── COUNTDOWN ── the field's own frame, so nothing jumps when the targets arrive */}
      {phase === "countdown" && (
        <div
          role="status"
          aria-live="assertive"
          className={`relative mx-auto flex aspect-5/4 w-full select-none flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border border-border bg-aim-range text-center shadow-xl ${
            isImmersive ? "min-h-0 max-h-full flex-1" : ""
          }`}
        >
          <div className="text-xs font-bold uppercase tracking-widest text-aim-range-ink/70">{t.ready}</div>
          <div key={countdown} className="aim-count text-8xl font-black tabular-nums text-aim-range-ink">{countdown}</div>
          <div className="max-w-xs px-4 text-sm font-bold text-aim-range-ink">{t.modeName[mode]} · {t.diffName[diff]}</div>
          <p className="max-w-xs px-4 text-xs leading-snug text-aim-range-ink/70">{t.modeDesc[mode]}</p>
        </div>
      )}

      {/* ── PLAYING ── */}
      {phase === "playing" && mode === "flash" && (
        <AimFlashField initialSnapshot={initialFlash.current} snapshotRef={flashSnapshot} diff={diff} copy={t.flash} tone={tone} onHit={flashHit} onMiss={flashMiss} />
      )}
      {phase === "playing" && mode !== "flash" && (
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className={`relative mx-auto overflow-hidden rounded-2xl border border-border bg-aim-range touch-none cursor-crosshair w-full aspect-5/4 select-none block shadow-xl ${
            isImmersive ? "flex-1 min-h-0 max-h-full" : ""
          }`}
        />
      )}

      {/* ── RESULT ── */}
      {phase === "result" && (
        <div className={`flex flex-col items-center gap-4 py-6 ${isImmersive ? "my-auto w-full max-w-md mx-auto" : ""}`}>
          <img src={AIM_TRAINER_UI_SPRITES.trophy} alt="" className="size-16 object-contain drop-shadow-md animate-bounce" />
          {isNewBest && <div className="text-sm font-black text-primary">{t.newBest}</div>}
          {course !== null && (
            <div className="text-center text-sm font-bold" data-aim-course-result>
              {coursePassed
                ? fill(courseCopy.cleared, { n: course + 1 })
                : fill(courseCopy.notYet, { n: course + 1, rank: AIM_COURSE[course].rank, score: aimCourseTarget(AIM_COURSE[course]) })}
            </div>
          )}
          <div className="flex flex-col items-center">
            <div className={`text-6xl font-black ${RANK_COLOR[rank]}`}>{rank}</div>
            <div className="text-xs text-muted-foreground">{t.rank} · {t.modeName[mode]} / {t.diffName[diff]}</div>
          </div>
          <div className="grid w-full max-w-sm grid-cols-3 gap-2 text-center">
            <Stat label={t.score} value={`${finalScore}${mode === "tracking" ? "%" : ""}`} />
            {mode === "tracking" ? (
              <Stat label={t.onTarget} value={`${finalScore}%`} />
            ) : (
              <Stat label={t.accuracy} value={`${accuracy}%`} />
            )}
            {mode === "tracking" ? (
              <Stat label={t.best} value={`${best ?? 0}%`} />
            ) : (
              <Stat label={t.reaction} value={`${avgReaction}${t.ms}`} />
            )}
            {mode !== "tracking" && <Stat label={t.tps} value={tps} />}
            {mode !== "tracking" && <Stat label={t.consistency} value={`${consistency}%`} />}
            {mode !== "tracking" && <Stat label={t.best} value={`${best ?? 0}`} />}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={() => setPhase("menu")} className="rounded-full bg-muted px-5 py-2 text-sm font-bold text-muted-foreground hover:bg-muted/70">
              {t.changeMode}
            </button>
            <button onClick={begin} className="rounded-full bg-primary px-6 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90">
              {t.restart}
            </button>
            {course !== null && coursePassed && (
              <button
                type="button"
                onClick={() => {
                  selectCourse(course + 1 < AIM_COURSE_COUNT ? course + 1 : 0);
                  setPhase("menu");
                }}
                className="rounded-full bg-primary px-6 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90"
              >
                {course + 1 < AIM_COURSE_COUNT ? courseCopy.next : finaleLabel(locale)}
              </button>
            )}
            <button
              type="button"
              onClick={handleShareCard}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2 text-sm font-bold hover:bg-muted"
            >
              <Share2 className="size-4" />
              <span>{shareCardCopied ? (pickText(locale, { ko: "✓ 카드 복사됨", en: "✓ Copied", ja: "✓ コピーしました", zh: "✓ 已复制", fr: "✓ Copié", es: "✓ Copiado" })) : (pickText(locale, { ko: "결과 카드 복사", en: "Share Card", ja: "カードをシェア", zh: "分享卡片", fr: "Partager la carte", es: "Compartir tarjeta" }))}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-2xl bg-muted/40 p-3">
    <div className="text-xl font-black text-primary">{value}</div>
    <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
  </div>
);

export default AimTrainer;
