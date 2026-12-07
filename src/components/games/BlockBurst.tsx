import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { shareCardLabel } from "../../lib/games/share-labels";
import {
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  ScrollText,
  Wrench,
  X,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { GameContainer } from "../ui/game/GamePrimitives";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { getBest, recordAchievementEvent, recordBest } from "../../lib/games/records";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import { BLOCK_BURST_FX, BLOCK_BURST_SPRITES, BLOCK_BURST_BOMB_SPRITE, BLOCK_BURST_UI_SPRITES } from "../../lib/games/sprites";
import { celebrate } from "../../lib/games/celebration";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";
import {
  getColorblindMode,
  getColorblindSymbol,
  type ColorblindMode,
} from "../../lib/games/accessibility";
import {
  type BlockBurstQuest,
  loadBlockBurstQuests,
  saveBlockBurstQuests,
} from "../../lib/games/block-burst-quests";
import {
  type BlockBurstTrigger,
  type BlockBurstDialogue,
  pickBlockBurstDialogue,
} from "../../lib/games/block-burst-lore";
import {
  type BlockBurstMetaSave,
  type BlockBurstUpgradeDef,
  BLOCK_BURST_UPGRADES,
  loadBlockBurstMeta,
  saveBlockBurstMeta,
  getBlockBurstUpgradeCost,
  computeBlockBurstModifiers,
} from "../../lib/games/block-burst-meta";

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
import {
  COLS,
  ROWS,
  createBlockBurst,
  ghostPiece,
  gravityMs,
  parseBurst,
  pieceCells,
  rerollQueue,
  serializeBurst,
  settleLock,
  softDrop,
  spawnBurstPiece,
  tryMove,
  tryRotate,
  isBoardClear,
  PERFECT_CLEAR_BONUS,
  type BurstColor,
  type BurstState,
  type BurstWave,
  type Cell,
} from "../../lib/games/block-burst";
import type { AugmentTier } from "../../lib/games/augment";
import { AUGMENT_TIER_TONE } from "./augment-tone";
import {
  BURST_AUGMENTS,
  BURST_AUGMENT_SAVE,
  burstMods,
  createBurstRun,
  lockBurstAugmented,
  offerBurstAugments,
  parseBurstRun,
  pickBurstAugment,
  readBurstAugmentBest,
  serializeBurstRun,
  spawnBurstAugmented,
  writeBurstAugmentBest,
  type BurstAugmentId,
  type BurstRun,
} from "../../lib/games/block-burst-augments";

import {
  createCameraShake,
  addTrauma,
  updateCameraShake,
  type ScreenTraumaState,
} from "../../lib/games/screen-shake";

const SAVE = "oiyo:block-burst-state:v1";
const GAME = "block-burst";
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function TiltAugmentCardButton({
  children,
  onClick,
  className,
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      style={{ "--card-tilt": transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.12);
        MobileHapticsPro.selection();
        onClick();
      }}
      className={`${className ?? ""} will-change-transform transform-(--card-tilt)`}
    >
      {children}
    </button>
  );
}

function TiltBurstControlButton({
  children,
  onClick,
  className,
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  ariaLabel?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      style={{ "--card-tilt": transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.08);
        onClick();
      }}
      className={`${className ?? ""} will-change-transform transform-(--card-tilt)`}
    >
      {children}
    </button>
  );
}

const COPY = {
  ko: {
    title: "블록 버스트",
    sub: "라인 브레이커",
    score: "점수",
    best: "최고",
    combo: "연쇄",
    level: "레벨",
    next: "다음",
    pause: "일시정지",
    resume: "계속하기",
    sound: "소리",
    over: "보드가 가득 찼습니다",
    again: "다시 하기",
    hint: "가로 줄이나 세로 줄을 꽉 채우면 폭발해요. 스와이프·버튼·방향키.",
    restored: "저장된 판을 이어서 불러왔어요",
    rotate: "회전",
    drop: "하드 드롭",
    left: "왼쪽",
    right: "오른쪽",
    down: "내리기",
    classic: "클래식 시작",
    augment: "증강 모드 시작",
    augmentSub: "시작할 때 한 장, 레벨이 오를 때마다 한 장. 셋 중 하나를 골라 규칙을 바꿔요. 기록은 클래식과 따로 남아요.",
    pick: "증강을 하나 고르세요",
    pickKeys: "숫자 키 1·2·3으로도 고를 수 있어요",
    owned: "고른 증강",
    modeAugment: "증강 모드",
    tiers: { silver: "실버", gold: "골드", prismatic: "프리즘" },
    augments: {
      score: { name: "점수 상인", desc: "얻는 점수가 25% 늘어요. 세 번까지 겹쳐요." },
      slow: { name: "느린 중력", desc: "블록이 15% 느리게 떨어져요. 세 번까지 겹쳐요." },
      chain: { name: "연쇄 증폭", desc: "연쇄 배율이 1 올라가요. 세 번까지 겹쳐요." },
      drop: { name: "내리꽂기", desc: "하드 드롭 점수가 3배, 겹치면 5배·7배가 돼요." },
      dot: { name: "한 알", desc: "네 번째 조각마다 한 칸짜리 보석이 나와요." },
      bomb: { name: "폭탄 조각", desc: "여섯 번째 조각마다 폭탄이 돼요. 놓이면 주변을 터뜨려요." },
      cross: { name: "십자 폭발", desc: "가로와 세로를 같이 터뜨리면 2배가 아니라 4배예요." },
      undertow: { name: "밑줄 쓸기", desc: "가로 줄을 터뜨리면 맨 아랫줄도 같이 터져요." },
      magnet: { name: "거의 다 됐어", desc: "한 칸만 비어 있는 줄도 터져요." },
      revive: { name: "한 번 더", desc: "보드가 가득 차면 위쪽 다섯 줄을 지우고 이어 해요. 한 번만요." },
      rush: { name: "올인", desc: "점수가 2배가 돼요. 대신 블록이 25% 빨리 떨어져요." },
      colorBurst: { name: "색 번짐", desc: "줄이 터질 때 그 줄에 가장 많은 색이 보드 전체에서 터져요." },
    },
  },
  en: {
    title: "Block Burst",
    sub: "Line Breaker",
    score: "Score",
    best: "Best",
    combo: "Chain",
    level: "Level",
    next: "Next",
    pause: "Pause",
    resume: "Resume",
    sound: "Sound",
    over: "The board is full",
    again: "Play again",
    hint: "Fill a whole row or column to detonate it. Swipe, buttons, or arrow keys.",
    restored: "Your saved board was restored",
    rotate: "Rotate",
    drop: "Hard drop",
    left: "Left",
    right: "Right",
    down: "Soft drop",
    classic: "Start classic",
    augment: "Start augment mode",
    augmentSub: "One card at the start and one at every level. Pick one of three to bend the rules. Scores are kept apart from classic.",
    pick: "Pick one augment",
    pickKeys: "Number keys 1, 2 and 3 work too",
    owned: "Your augments",
    modeAugment: "Augment mode",
    tiers: { silver: "Silver", gold: "Gold", prismatic: "Prismatic" },
    augments: {
      score: { name: "Score Broker", desc: "Earn 25% more points. Stacks three times." },
      slow: { name: "Low Gravity", desc: "Pieces fall 15% slower. Stacks three times." },
      chain: { name: "Chain Amp", desc: "Chain multiplier goes up by 1. Stacks three times." },
      drop: { name: "Slam", desc: "Hard-drop points are tripled, then ×5 and ×7 when stacked." },
      dot: { name: "Single Gem", desc: "Every fourth piece is a one-square gem." },
      bomb: { name: "Bomb Piece", desc: "Every sixth piece is a bomb. It blasts what it lands next to." },
      cross: { name: "Crossfire", desc: "Clearing a row and a column together pays ×4 instead of ×2." },
      undertow: { name: "Undertow", desc: "Clearing a row also clears the bottom row." },
      magnet: { name: "Close Enough", desc: "A line with a single gap detonates too." },
      revive: { name: "One More", desc: "When the board fills up, the top five rows vanish and you keep going. Once." },
      rush: { name: "All In", desc: "Points are doubled, but pieces fall 25% faster." },
      colorBurst: { name: "Colour Bleed", desc: "When a line bursts, its most common colour bursts across the whole board." },
    },
  },
  ja: {
    title: "ブロックバースト",
    sub: "ラインブレイカー",
    score: "スコア",
    best: "ベスト",
    combo: "連鎖",
    level: "レベル",
    next: "ネクスト",
    pause: "一時停止",
    resume: "続ける",
    sound: "サウンド",
    over: "盤面がいっぱいになりました",
    again: "もう一度",
    hint: "横一列または縦一列を埋めると爆発します。スワイプ・ボタン・矢印キー。",
    restored: "保存した盤面を復元しました",
    rotate: "回転",
    drop: "ハードドロップ",
    left: "左",
    right: "右",
    down: "ソフトドロップ",
    classic: "クラシックで始める",
    augment: "オーグメントモードで始める",
    augmentSub: "開始時に1枚、レベルが上がるたびに1枚。3枚から1枚を選んでルールを変えます。記録はクラシックと別に残ります。",
    pick: "オーグメントを1枚選んでください",
    pickKeys: "数字キーの1・2・3でも選べます",
    owned: "選んだオーグメント",
    modeAugment: "オーグメントモード",
    tiers: { silver: "シルバー", gold: "ゴールド", prismatic: "プリズム" },
    augments: {
      score: { name: "スコア商人", desc: "獲得スコアが25%増えます。3回まで重なります。" },
      slow: { name: "ゆるい重力", desc: "ブロックの落下が15%遅くなります。3回まで重なります。" },
      chain: { name: "連鎖ブースト", desc: "連鎖倍率が1上がります。3回まで重なります。" },
      drop: { name: "たたきつけ", desc: "ハードドロップの得点が3倍、重ねると5倍・7倍になります。" },
      dot: { name: "ひとつぶ", desc: "4個目ごとに1マスのジェムが出ます。" },
      bomb: { name: "爆弾ピース", desc: "6個目ごとに爆弾になります。置くとまわりを吹き飛ばします。" },
      cross: { name: "十字爆発", desc: "横と縦を同時に消すと2倍ではなく4倍になります。" },
      undertow: { name: "底さらい", desc: "横一列を消すと一番下の列も一緒に消えます。" },
      magnet: { name: "ほぼ完成", desc: "1マスだけ空いている列も爆発します。" },
      revive: { name: "もう一回", desc: "盤面が埋まると上の5列を消して続けられます。1回だけです。" },
      rush: { name: "オールイン", desc: "スコアが2倍になります。その代わり落下が25%速くなります。" },
      colorBurst: { name: "色うつり", desc: "列が消えるとき、その列でいちばん多い色が盤面全体で消えます。" },
    },
  },
  zh: {
    title: "方块爆裂",
    sub: "行列爆破",
    score: "分数",
    best: "最高",
    combo: "连锁",
    level: "等级",
    next: "下一个",
    pause: "暂停",
    resume: "继续",
    sound: "声音",
    over: "棋盘已满",
    again: "再玩一次",
    hint: "填满一整行或一整列就会爆炸。滑动、按钮或方向键。",
    restored: "已恢复保存的棋盘",
    rotate: "旋转",
    drop: "硬降",
    left: "左",
    right: "右",
    down: "软降",
    classic: "开始经典模式",
    augment: "开始强化模式",
    augmentSub: "开局选一张，每升一级再选一张。三选一，改变规则。成绩与经典模式分开记录。",
    pick: "请选择一张强化",
    pickKeys: "也可以按数字键 1、2、3 选择",
    owned: "已选强化",
    modeAugment: "强化模式",
    tiers: { silver: "白银", gold: "黄金", prismatic: "棱彩" },
    augments: {
      score: { name: "分数商人", desc: "获得的分数增加25%。最多叠加三次。" },
      slow: { name: "低重力", desc: "方块下落慢15%。最多叠加三次。" },
      chain: { name: "连锁增幅", desc: "连锁倍率加1。最多叠加三次。" },
      drop: { name: "重砸", desc: "硬降得分变为3倍，叠加后为5倍、7倍。" },
      dot: { name: "单颗宝石", desc: "每第四块是一格宝石。" },
      bomb: { name: "炸弹方块", desc: "每第六块变成炸弹，落下后炸掉周围。" },
      cross: { name: "十字爆破", desc: "同时消除横排和竖列时是4倍，而不是2倍。" },
      undertow: { name: "扫底", desc: "消除横排时，最底下一排也一起消除。" },
      magnet: { name: "差一点也行", desc: "只空一格的行列也会爆炸。" },
      revive: { name: "再来一次", desc: "棋盘满了会清掉上面五排并继续。只有一次。" },
      rush: { name: "全押", desc: "分数翻倍，但方块下落快25%。" },
      colorBurst: { name: "颜色蔓延", desc: "行列爆炸时，其中最多的颜色会在整个棋盘上爆炸。" },
    },
  },
  fr: {
    title: "Block Burst",
    sub: "Briseur de lignes",
    score: "Score",
    best: "Record",
    combo: "Chaîne",
    level: "Niveau",
    next: "Suivant",
    pause: "Pause",
    resume: "Reprendre",
    sound: "Son",
    over: "Le plateau est plein",
    again: "Rejouer",
    hint: "Remplissez une ligne ou une colonne entière pour la faire exploser.",
    restored: "Votre plateau a été restauré",
    rotate: "Rotation",
    drop: "Chute dure",
    left: "Gauche",
    right: "Droite",
    down: "Chute douce",
    classic: "Lancer le mode classique",
    augment: "Lancer le mode augments",
    augmentSub: "Une carte au départ, puis une à chaque niveau. Choisissez-en une sur trois pour changer les règles. Les scores sont séparés du mode classique.",
    pick: "Choisissez un augment",
    pickKeys: "Les touches 1, 2 et 3 fonctionnent aussi",
    owned: "Vos augments",
    modeAugment: "Mode augments",
    tiers: { silver: "Argent", gold: "Or", prismatic: "Prismatique" },
    augments: {
      score: { name: "Courtier en points", desc: "Vous gagnez 25 % de points en plus. Cumulable trois fois." },
      slow: { name: "Faible gravité", desc: "Les pièces tombent 15 % moins vite. Cumulable trois fois." },
      chain: { name: "Ampli de chaîne", desc: "Le multiplicateur de chaîne augmente de 1. Cumulable trois fois." },
      drop: { name: "Coup sec", desc: "Les points de chute dure sont triplés, puis ×5 et ×7 en cumul." },
      dot: { name: "Gemme seule", desc: "Une pièce sur quatre est une gemme d’une case." },
      bomb: { name: "Pièce bombe", desc: "Une pièce sur six est une bombe. Elle fait sauter ce qui l’entoure." },
      cross: { name: "Feu croisé", desc: "Une ligne et une colonne ensemble rapportent ×4 au lieu de ×2." },
      undertow: { name: "Lame de fond", desc: "Effacer une ligne efface aussi la ligne du bas." },
      magnet: { name: "Presque", desc: "Une ligne à laquelle il manque une seule case explose aussi." },
      revive: { name: "Encore une", desc: "Quand le plateau est plein, les cinq lignes du haut disparaissent et vous continuez. Une seule fois." },
      rush: { name: "Tapis", desc: "Les points sont doublés, mais les pièces tombent 25 % plus vite." },
      colorBurst: { name: "Tache de couleur", desc: "Quand une ligne explose, sa couleur la plus fréquente explose sur tout le plateau." },
    },
  },
  es: {
    title: "Block Burst",
    sub: "Rompelíneas",
    score: "Puntos",
    best: "Récord",
    combo: "Cadena",
    level: "Nivel",
    next: "Siguiente",
    pause: "Pausa",
    resume: "Continuar",
    sound: "Sonido",
    over: "El tablero está lleno",
    again: "Jugar otra vez",
    hint: "Llena una fila o columna entera para detonarla. Desliza, botones o flechas.",
    restored: "Se restauró tu tablero",
    rotate: "Girar",
    drop: "Caída dura",
    left: "Izquierda",
    right: "Derecha",
    down: "Caída suave",
    classic: "Empezar modo clásico",
    augment: "Empezar modo aumentos",
    augmentSub: "Una carta al empezar y otra en cada nivel. Elige una de tres para cambiar las reglas. Los récords se guardan aparte del modo clásico.",
    pick: "Elige un aumento",
    pickKeys: "También puedes usar las teclas 1, 2 y 3",
    owned: "Tus aumentos",
    modeAugment: "Modo aumentos",
    tiers: { silver: "Plata", gold: "Oro", prismatic: "Prismático" },
    augments: {
      score: { name: "Agente de puntos", desc: "Ganas un 25 % más de puntos. Se acumula tres veces." },
      slow: { name: "Gravedad baja", desc: "Las piezas caen un 15 % más lento. Se acumula tres veces." },
      chain: { name: "Amplificador", desc: "El multiplicador de cadena sube 1. Se acumula tres veces." },
      drop: { name: "Golpe seco", desc: "Los puntos de caída dura se triplican, y son ×5 y ×7 al acumular." },
      dot: { name: "Gema suelta", desc: "Una de cada cuatro piezas es una gema de una casilla." },
      bomb: { name: "Pieza bomba", desc: "Una de cada seis piezas es una bomba. Revienta lo que tiene alrededor." },
      cross: { name: "Fuego cruzado", desc: "Fila y columna a la vez valen ×4 en lugar de ×2." },
      undertow: { name: "Resaca", desc: "Al limpiar una fila también se limpia la fila de abajo." },
      magnet: { name: "Casi", desc: "Una línea a la que le falta una sola casilla también estalla." },
      revive: { name: "Otra más", desc: "Cuando el tablero se llena, las cinco filas de arriba desaparecen y sigues. Solo una vez." },
      rush: { name: "Todo o nada", desc: "Los puntos se duplican, pero las piezas caen un 25 % más rápido." },
      colorBurst: { name: "Mancha de color", desc: "Cuando una línea estalla, su color más común estalla en todo el tablero." },
    },
  },
} as const;

const GEMS: Record<BurstColor, { fill: string; glow: string; shine: string }> = {
  1: { fill: "#6f8f3a", glow: "rgba(132, 176, 58, 0.55)", shine: "#d7e48a" },
  2: { fill: "#d97706", glow: "rgba(251, 191, 36, 0.5)", shine: "#fde68a" },
  3: { fill: "#dc4c3c", glow: "rgba(248, 113, 113, 0.5)", shine: "#fecaca" },
  4: { fill: "#0f9aa8", glow: "rgba(45, 212, 191, 0.5)", shine: "#99f6e4" },
  5: { fill: "#c6a15b", glow: "rgba(250, 204, 21, 0.45)", shine: "#fef3c7" },
};

const TIER_OF = Object.fromEntries(BURST_AUGMENTS.map((def) => [def.id, def.tier])) as Record<BurstAugmentId, AugmentTier>;
const TIER_TONE = AUGMENT_TIER_TONE;
type Mode = "classic" | "augment";

type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number };

function Gem({ color, ghost, bursting, bomb, colorblind }: { color: BurstColor; ghost?: boolean; bursting?: boolean; bomb?: boolean; colorblind?: ColorblindMode }) {
  const gem = GEMS[color];
  return (
    <div
      className={`relative h-full w-full ${bursting ? "scale-110 animate-pulse" : ""}`}
      style={{ filter: ghost ? "none" : `drop-shadow(0 0 8px ${gem.glow})`, opacity: ghost ? 0.38 : 1 }}
    >
      <img
        src={bomb ? BLOCK_BURST_BOMB_SPRITE : BLOCK_BURST_SPRITES[color]}
        alt=""
        draggable={false}
        className="pointer-events-none h-full w-full object-contain"
      />
      {colorblind && colorblind !== "none" && !ghost && (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] select-none">
          {getColorblindSymbol(color)}
        </span>
      )}
      {bomb ? <span className="bomb-mark" aria-hidden="true" /> : null}
      {bursting ? <span className="burst-sheet" aria-hidden="true" /> : null}
    </div>
  );
}

export function BlockBurst({ locale = "ko" }: { locale?: string }) {
  const t = COPY[locale as keyof typeof COPY] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<"briefing" | "playing" | "paused" | "picking" | "over">("briefing");
  const [mode, setMode] = useState<Mode>("classic");
  const [run, setRun] = useState<BurstRun | null>(null);
  const [augmentBest, setAugmentBest] = useState(0);
  const [game, setGame] = useState<BurstState>(() => createBlockBurst(1));
  const [best, setBest] = useState(0);
  const [colorblind, setColorblind] = useState<ColorblindMode>(getColorblindMode);

  // 6대 상용 심화 시스템 상태 (퀘스트, 로어, 메타 세이브, 비상 정화 룬)
  const [quests, setQuests] = useState<BlockBurstQuest[]>(loadBlockBurstQuests);
  const [metaSave, setMetaSave] = useState<BlockBurstMetaSave>(loadBlockBurstMeta);
  const metaMods = useMemo(() => computeBlockBurstModifiers(metaSave), [metaSave]);
  const [emergencyCleansesRemaining, setEmergencyCleansesRemaining] = useState<number>(() => metaMods.emergencyCleanses);
  const [loreDialogue, setLoreDialogue] = useState<BlockBurstDialogue>(() => pickBlockBurstDialogue("game_start"));
  const [isQuestModalOpen, setIsQuestModalOpen] = useState(false);
  const [isMetaModalOpen, setIsMetaModalOpen] = useState(false);

  useEffect(() => {
    const onCb = (e: Event) => {
      setColorblind((e as CustomEvent<ColorblindMode>).detail ?? getColorblindMode());
    };
    window.addEventListener("oiyo:colorblind-changed", onCb);
    return () => window.removeEventListener("oiyo:colorblind-changed", onCb);
  }, []);
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || "en" });
  const [sound, setSound] = useState<boolean>(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem("blockburst_sound_enabled") !== "false";
      }
    } catch {}
    return true;
  });
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem("blockburst_sound_enabled", String(sound));
      }
    } catch {}
  }, [sound]);
  const [restored, setRestored] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [bursting, setBursting] = useState<Cell[]>([]);
  const [hasRerolled, setHasRerolled] = useState(false);
  const [flashRows, setFlashRows] = useState<number[]>([]);
  const [flashCols, setFlashCols] = useState<number[]>([]);
  const [shake, setShake] = useState(0);
  const [shakeOffset, setShakeOffset] = useState({ x: 0, y: 0 });
  const shakeEngineRef = useRef<ScreenTraumaState>(createCameraShake({ maxOffsetPx: 14, decayRate: 3.5, maxAngleDeg: 1.5 }));
  const [banner, setBanner] = useState("");
  const [gainPop, setGainPop] = useState(0);
  const [shareCardCopied, setShareCardCopied] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const phaseRef = useRef(phase);
  const gameRef = useRef(game);
  const resolvingRef = useRef(false);
  const runRef = useRef(0);
  const touchRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const runStateRef = useRef<BurstRun | null>(run);
  const modeRef = useRef<Mode>(mode);
  phaseRef.current = phase;
  gameRef.current = game;
  runStateRef.current = run;
  modeRef.current = mode;
  const mods = run ? burstMods(run.owned) : null;
  resolvingRef.current = resolving;

  const tone = useCallback((freq: number, dur = 0.12) => {
    if (!sound) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }, [sound]);

  // 퀘스트 진척도 갱신
  const updateQuestProgress = useCallback((questId: string, delta: number, isAbsolute = false) => {
    setQuests((prev) => {
      const next = prev.map((q) => {
        if (q.id !== questId) return q;
        const newProg = isAbsolute ? delta : q.progress + delta;
        return {
          ...q,
          progress: Math.min(q.maxProgress, Math.max(q.progress, newProg)),
        };
      });
      saveBlockBurstQuests(next);
      return next;
    });
  }, []);

  // 퀘스트 보상 수령
  const handleClaimQuest = useCallback((questId: string) => {
    const q = quests.find((item) => item.id === questId);
    if (!q || q.isClaimed || q.progress < q.maxProgress) return;

    setQuests((prev) => {
      const next = prev.map((item) => (item.id === questId ? { ...item, isClaimed: true } : item));
      saveBlockBurstQuests(next);
      return next;
    });

    setMetaSave((prev) => {
      const next = {
        ...prev,
        walletRunes: prev.walletRunes + q.rewardRunes,
      };
      saveBlockBurstMeta(next);
      return next;
    });

    MobileHapticsPro.success();
    tone(880, 0.2);
  }, [quests, tone]);

  // 성소 업그레이드
  const handleBuyUpgrade = useCallback((upgradeId: string) => {
    const def = BLOCK_BURST_UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return;
    const currentLv = metaSave.upgradeLevels[upgradeId] || 0;
    if (currentLv >= def.maxLevel) return;
    const cost = getBlockBurstUpgradeCost(def, currentLv);
    if (metaSave.walletRunes < cost) return;

    setMetaSave((prev) => {
      const next = {
        ...prev,
        walletRunes: prev.walletRunes - cost,
        upgradeLevels: {
          ...prev.upgradeLevels,
          [upgradeId]: currentLv + 1,
        },
      };
      saveBlockBurstMeta(next);
      return next;
    });

    MobileHapticsPro.medium();
    tone(750, 0.15);
  }, [metaSave, tone]);

  // 비상 정화 룬 발동
  const handleEmergencyCleanse = useCallback(() => {
    if (emergencyCleansesRemaining <= 0 || phase !== "playing" || resolvingRef.current) return;
    setEmergencyCleansesRemaining((prev) => prev - 1);

    setGame((prev) => {
      const newBoard = prev.board.map((row) => [...row]);
      for (let r = ROWS - 1; r >= 2; r--) {
        newBoard[r] = [...newBoard[r - 2]];
      }
      for (let r = 0; r < 2; r++) {
        newBoard[r] = Array(COLS).fill(null);
      }
      return {
        ...prev,
        board: newBoard,
      };
    });

    shakeEngineRef.current = addTrauma(shakeEngineRef.current, 0.85);
    MobileHapticsPro.heavy();
    if (containerRef?.current) {
      celebrate(containerRef.current, { preset: "sparks", scale: 1.5 });
    }
    setBanner("EMERGENCY CLEANSE!");
    tone(300, 0.3);
    window.setTimeout(() => setBanner(""), 1200);
  }, [emergencyCleansesRemaining, phase, containerRef, tone]);

  const playClearChime = useCallback((combo = 1) => {
    if (!sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const t = ctx.currentTime;
      // C5 - E5 - G5 - B5 - C6 Pentatonic Crystal Chime Scale
      const PENTATONIC = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
      const root = PENTATONIC[Math.min(combo - 1, PENTATONIC.length - 2)] || 523.25;
      const third = PENTATONIC[Math.min(combo, PENTATONIC.length - 1)] || 659.25;

      // Primary crystalline triangle tone
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(root, t);
      osc1.frequency.exponentialRampToValueAtTime(root * 1.5, t + 0.12);
      gain1.gain.setValueAtTime(0.18, t);
      gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc1.connect(gain1).connect(ctx.destination);
      osc1.start(t);
      osc1.stop(t + 0.23);

      // Glass shimmer overtone
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(third * 1.5, t);
      gain2.gain.setValueAtTime(0.1, t);
      gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc2.connect(gain2).connect(ctx.destination);
      osc2.start(t);
      osc2.stop(t + 0.19);
    } catch {}
  }, [sound]);

  const playDropThud = useCallback(() => {
    if (!sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    } catch {}
  }, [sound]);

  const triggerCameraShake = useCallback((amount: number) => {
    if (reducedMotion) return;
    shakeEngineRef.current = addTrauma(shakeEngineRef.current, amount);
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const res = updateCameraShake(shakeEngineRef.current, dt);
      shakeEngineRef.current = res.state;
      setShakeOffset({
        x: Math.round(res.offset.offsetX * 10) / 10,
        y: Math.round(res.offset.offsetY * 10) / 10,
      });
      if (res.offset.isShaking) {
        requestAnimationFrame(tick);
      } else {
        setShakeOffset({ x: 0, y: 0 });
      }
    };
    requestAnimationFrame(tick);
  }, [reducedMotion]);

  const burstFx = useCallback((cells: Cell[], colors: BurstColor[]) => {
    const canvas = canvasRef.current;
    const board = boardRef.current;
    if (!canvas || !board || reducedMotion) return;
    const rect = board.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    const cellW = rect.width / COLS;
    const cellH = rect.height / ROWS;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const color = GEMS[colors[i] ?? 1];
      for (let n = 0; n < 14; n++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 140;
        particles.current.push({
          x: (cell.c + 0.5) * cellW,
          y: (cell.r + 0.5) * cellH,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 30,
          life: 1,
          color: n % 2 ? color.shine : color.fill,
          size: 2 + Math.random() * 4,
        });
      }
    }
    setShake(cells.length > COLS ? 10 : 6);
    window.setTimeout(() => setShake(0), reducedMotion ? 40 : 180);
  }, [reducedMotion]);

  useEffect(() => {
    const existing = getBest(GAME);
    if (existing) setBest(existing.value);
    setAugmentBest(readBurstAugmentBest());
    const saved = parseBurst(typeof localStorage === "undefined" ? null : localStorage.getItem(SAVE));
    if (saved && saved.status === "playing") {
      setGame(saved);
      setRestored(true);
      setPhase("paused");
      return;
    }
    // The classic save keeps its place: an augment run is only resumed when no classic board is waiting.
    const augmented = parseBurstRun(typeof localStorage === "undefined" ? null : localStorage.getItem(BURST_AUGMENT_SAVE));
    if (augmented && augmented.state.status === "playing") {
      setMode("augment");
      setRun(offerBurstAugments(augmented.run, augmented.state.level));
      setGame(augmented.state);
      setRestored(true);
      setPhase("paused");
    }
  }, []);

  useEffect(() => {
    if (mode === "augment") {
      if ((phase === "playing" || phase === "picking") && run) {
        try { localStorage.setItem(BURST_AUGMENT_SAVE, serializeBurstRun(game, run)); } catch { /* storage is best-effort */ }
      }
      if (phase === "over") localStorage.removeItem(BURST_AUGMENT_SAVE);
      return;
    }
    if (phase === "playing") localStorage.setItem(SAVE, serializeBurst(game));
    if (phase === "over") localStorage.removeItem(SAVE);
  }, [phase, game, mode, run]);

  useEffect(() => {
    const hide = () => { if (document.hidden && phaseRef.current === "playing") setPhase("paused"); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  useEffect(() => {
    let frame = 0;
    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const dt = 0.016;
      particles.current = particles.current.filter((p) => p.life > 0);
      for (const p of particles.current) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt * 1.6;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      void t;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const start = (nextMode: Mode = modeRef.current) => {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    runRef.current += 1;
    setMode(nextMode);
    setRun(nextMode === "augment" ? createBurstRun(seed) : null);
    setGame(createBlockBurst(seed));
    setHasRerolled(false);
    setEmergencyCleansesRemaining(metaMods.emergencyCleanses);
    setLoreDialogue(pickBlockBurstDialogue("game_start"));
    // An augment run opens on its first draft; gravity waits for the pick.
    setPhase(nextMode === "augment" ? "picking" : "playing");
    setRestored(false);
    setResolving(false);
    setBursting([]);
    setFlashCols([]);
    setFlashRows([]);
    setBanner("");
    setGainPop(0);
    tone(520, 0.16);
  };

  const handleReroll = () => {
    if (hasRerolled || game.status !== "playing" || resolving) return;
    setGame((g) => rerollQueue(g));
    setHasRerolled(true);
    tone(600);
  };

  const finish = useCallback((next: BurstState) => {
    setGame(next);
    if (next.status !== "over") return;
    setPhase("over");
    setLoreDialogue(pickBlockBurstDialogue("game_over"));
    setMetaSave((prev) => {
      const nextSave = { ...prev, totalGamesPlayed: prev.totalGamesPlayed + 1 };
      saveBlockBurstMeta(nextSave);
      return nextSave;
    });
    recordAchievementEvent(GAME, "played");
    if (modeRef.current === "augment") {
      // Augment scores never touch the classic best: the rules are not the same game.
      if (next.score > 0) setAugmentBest(writeBurstAugmentBest(next.score));
      tone(140, 0.28);
      return;
    }
    if (next.score > 0) {
      // 개인 최고 갱신은 "played" 와 다른 사건이다. 둘을 한 이벤트로 묶으면
      // 업적 화면이 "몇 판 했나"와 "얼마나 늘었나"를 구분하지 못한다.
      const previousBest = best;
      const saved = recordBest(GAME, next.score, "score");
      setBest(saved.value);
      if (next.score > previousBest) recordAchievementEvent(GAME, "personal-best");
    }
    tone(140, 0.28);
  }, [tone, best]);

  /** Spawns the next piece. In augment mode this is also where dots, bombs, the revive and the next draft happen. */
  const spawnNext = useCallback((base: BurstState) => {
    const current = runStateRef.current;
    if (modeRef.current !== "augment" || !current) {
      finish(spawnBurstPiece(base));
      return;
    }
    const spawned = spawnBurstAugmented(base, current);
    const nextRun = spawned.state.status === "playing" ? offerBurstAugments(spawned.run, spawned.state.level) : spawned.run;
    runStateRef.current = nextRun;
    setRun(nextRun);
    if (spawned.revivedNow) {
      setBanner("REVIVE");
      window.setTimeout(() => setBanner(""), 900);
    }
    finish(spawned.state);
    if (nextRun.offer && spawned.state.status === "playing") setPhase("picking");
  }, [finish]);

  const pick = useCallback((id: BurstAugmentId) => {
    const current = runStateRef.current;
    if (phaseRef.current !== "picking" || !current) return;
    const picked = offerBurstAugments(pickBurstAugment(current, id), gameRef.current.level);
    runStateRef.current = picked;
    setRun(picked);
    updateQuestProgress("quest_augment_draft", Object.keys(picked.owned).length, true);
    tone(700, 0.12);
    if (!picked.offer) setPhase("playing");
  }, [tone, updateQuestProgress]);

  const playWaves = useCallback(async (base: BurstState, waves: BurstWave[], merged: (BurstColor | null)[][], gain: number) => {
    const run = ++runRef.current;
    setResolving(true);
    setGame({ ...base, active: null, board: merged });
    const burstMs = reducedMotion ? 50 : 220;
    const fallMs = reducedMotion ? 60 : 240;
    for (let i = 0; i < waves.length; i++) {
      if (run !== runRef.current) return;
      const wave = waves[i];
      setBursting(wave.clear.cells);
      setFlashRows(wave.clear.rows);
      setFlashCols(wave.clear.cols);
      setGame((g) => ({ ...g, board: wave.before, combo: i + 1 }));
      const colors = wave.clear.cells.map((cell) => wave.before[cell.r][cell.c] ?? 1);
      burstFx(wave.clear.cells, colors);
      const clearedCount = wave.clear.rows.length + wave.clear.cols.length;
      if (clearedCount >= 3) {
        MobileHapticsPro.heavy();
        updateQuestProgress("quest_triple_clear", 1, true);
      } else if (clearedCount >= 2) {
        MobileHapticsPro.impact();
      } else {
        MobileHapticsPro.medium();
      }
      updateQuestProgress("quest_combo_master", i + 1, false);

      // 룬 크리스탈 재화 획득
      const runesEarned = Math.round(clearedCount * 12 * metaMods.runeHarvestMult);
      if (runesEarned > 0) {
        setMetaSave((prev) => {
          const next = {
            ...prev,
            walletRunes: prev.walletRunes + runesEarned,
            totalLinesCleared: prev.totalLinesCleared + clearedCount,
          };
          saveBlockBurstMeta(next);
          return next;
        });
      }

      if (i >= 2) {
        setLoreDialogue(pickBlockBurstDialogue("combo_fever"));
      } else {
        setLoreDialogue(pickBlockBurstDialogue("line_cleared"));
      }

      if (clearedCount >= 2 || i >= 1) {
        triggerCameraShake(clearedCount >= 3 ? 0.75 : clearedCount >= 2 ? 0.5 : 0.35);
      }
      if (clearedCount >= 3 && containerRef?.current) {
        celebrate(containerRef.current, { preset: "sparks", scale: 1.2 });
      }
      setBanner(!wave.clear.rows.length && !wave.clear.cols.length ? "BOOM" : i === 0 && wave.clear.rows.length && wave.clear.cols.length ? "CROSS" : i >= 2 ? `CHAIN x${i + 1}` : wave.clear.cols.length ? "COLUMN" : "LINE");
      playClearChime(i + 1);
      tone(Math.min(980, 360 + i * 90), 0.14);
      await wait(burstMs);
      if (run !== runRef.current) return;
      setBursting([]);
      setGame((g) => ({ ...g, board: wave.after }));
      await wait(fallMs);
    }
    if (run !== runRef.current) return;
    setFlashCols([]);
    setFlashRows([]);
    setGainPop(gain);
    window.setTimeout(() => setGainPop(0), 700);
    setResolving(false);

    // Goal #3: Perfect Board Clear detection
    let finalBase = base;
    if (isBoardClear(base.board)) {
      MobileHapticsPro.success();
      finalBase = { ...base, score: base.score + PERFECT_CLEAR_BONUS };
      setBanner("PERFECT CLEAR! +1000");
      celebrate(containerRef?.current, { preset: "shards", scale: 1.4 });
      tone(1046.5, 0.25);
      window.setTimeout(() => setBanner(""), 1400);
    } else {
      setBanner("");
    }

    const isDanger = finalBase.board.slice(0, 4).some((row) => row.some((cell) => cell !== null));
    if (isDanger) {
      setLoreDialogue(pickBlockBurstDialogue("grid_danger"));
    }
    updateQuestProgress("quest_high_score", finalBase.score, true);

    spawnNext(finalBase);
  }, [burstFx, spawnNext, reducedMotion, tone, triggerCameraShake, containerRef, metaMods.runeHarvestMult, updateQuestProgress]);

  const lockNow = useCallback(async (state: BurstState) => {
    if (resolvingRef.current || state.status !== "playing" || !state.active) return;
    const current = runStateRef.current;
    let settled: ReturnType<typeof settleLock>;
    if (modeRef.current === "augment" && current) {
      const locked = lockBurstAugmented(state, current);
      runStateRef.current = locked.run;
      setRun(locked.run);
      settled = locked;
    } else {
      settled = settleLock(state);
    }
    if (settled.wavesDetail.length === 0) {
      spawnNext(settled.state);
      MobileHapticsPro.light();
      tone(240);
      return;
    }
    await playWaves(settled.state, settled.wavesDetail, settled.merged, settled.gain);
  }, [spawnNext, playWaves, tone]);

  const handleShareCard = useCallback(async () => {
    try {
      const canvas = createShareCardCanvas({
        title: t.title,
        subtitle: mode === "augment" ? "AUGMENT RUN" : "CLASSIC BURST",
        score: game.score,
        bestScore: best,
        slug: "block-burst",
        customStats: [
          { label: "LINES", value: game.cleared },
          { label: "LEVEL", value: game.level },
          { label: "COMBO", value: game.combo },
        ],
      });
      const copied = await copyShareCardToClipboard(canvas);
      if (copied) {
        setShareCardCopied(true);
        setTimeout(() => setShareCardCopied(false), 2500);
      } else {
        downloadShareCard(canvas, `block-burst-${game.score}pts.png`);
        setShareCardCopied(true);
        setTimeout(() => setShareCardCopied(false), 2500);
      }
    } catch {
      // fallback
    }
  }, [t.title, mode, game.score, best, game.cleared, game.level, game.combo]);

  const apply = useCallback((next: BurstState) => {
    if (next === gameRef.current) return false;
    setGame(next);
    return true;
  }, []);

  const move = useCallback((dr: number, dc: number) => {
    if (phaseRef.current !== "playing" || resolvingRef.current) return;
    const next = tryMove(gameRef.current, dr, dc);
    if (apply(next)) {
      MobileHapticsPro.light();
      tone(dc === 0 ? 190 : 260, 0.05);
    }
  }, [apply, tone]);

  const rotate = useCallback(() => {
    if (phaseRef.current !== "playing" || resolvingRef.current) return;
    const next = tryRotate(gameRef.current);
    if (apply(next)) {
      MobileHapticsPro.click();
      tone(410, 0.07);
    }
  }, [apply, tone]);

  const dropSoft = useCallback(() => {
    if (phaseRef.current !== "playing" || resolvingRef.current) return;
    const next = softDrop(gameRef.current);
    if (!apply(next)) void lockNow(gameRef.current);
    else {
      MobileHapticsPro.light();
      tone(210, 0.04);
    }
  }, [apply, lockNow, tone]);

  const dropHard = useCallback(() => {
    if (phaseRef.current !== "playing" || resolvingRef.current) return;
    let current = gameRef.current;
    if (!current.active) return;
    const dropMult = runStateRef.current ? burstMods(runStateRef.current.owned).dropMult : 1;
    while (true) {
      const next = tryMove(current, 1, 0);
      if (next === current) break;
      current = { ...next, score: next.score + 2 * dropMult };
    }
    setGame(current);
    MobileHapticsPro.heavy();
    void lockNow(current);
    playDropThud();
    tone(640, 0.08);
  }, [lockNow, tone]);

  const fallMult = mods?.fallMult ?? 1;
  useEffect(() => {
    if (phase !== "playing" || resolving) return;
    const id = window.setInterval(() => {
      const current = gameRef.current;
      const next = tryMove(current, 1, 0);
      if (next !== current) {
        setGame(next);
        return;
      }
      void lockNow(current);
    }, gravityMs(game.level) * fallMult);
    return () => window.clearInterval(id);
  }, [phase, resolving, game.level, lockNow, fallMult]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        togglePortal();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setSound((v) => !v);
        return;
      }
      if (phaseRef.current === "briefing" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        start();
        return;
      }
      if (phaseRef.current === "picking") {
        const offered = runStateRef.current?.offer?.[Number(e.key) - 1];
        if (offered) { e.preventDefault(); pick(offered); }
        return;
      }
      if (phaseRef.current !== "playing") return;
      if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key)) e.preventDefault();
      if (e.key === "ArrowLeft") move(0, -1);
      if (e.key === "ArrowRight") move(0, 1);
      if (e.key === "ArrowDown") dropSoft();
      if (e.key === "ArrowUp" || e.key === "x" || e.key === "X") rotate();
      if (e.key === " " || e.key === "Enter") dropHard();
      if (e.key === "p" || e.key === "P") setPhase("paused");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: React.PointerEvent) => {
    touchRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const startPt = touchRef.current;
    touchRef.current = null;
    if (!startPt || phase !== "playing") return;
    const dx = e.clientX - startPt.x;
    const dy = e.clientY - startPt.y;
    const dt = performance.now() - startPt.t;
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 220) {
      rotate();
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
    else if (dy > 28 && dt < 180) dropHard();
    else if (dy > 18) dropSoft();
    else rotate();
  };

  const display = game.board.map((row) => [...row]);
  const ghost = phase === "playing" ? ghostPiece(game) : null;
  if (ghost && game.active) {
    for (const cell of pieceCells(ghost)) {
      if (cell.r >= 0 && cell.r < ROWS) display[cell.r][cell.c] = display[cell.r][cell.c] ?? game.active.color;
    }
  }
  const ghostSet = new Set(ghost && game.active ? pieceCells(ghost).map((c) => `${c.r}:${c.c}`) : []);
  const liveSet = new Set(game.active ? pieceCells(game.active).map((c) => `${c.r}:${c.c}`) : []);
  if (game.active) {
    for (const cell of pieceCells(game.active)) {
      if (cell.r >= 0 && cell.r < ROWS) display[cell.r][cell.c] = game.active.color;
    }
  }
  const burstingSet = new Set(bursting.map((c) => `${c.r}:${c.c}`));

  const btn = "min-h-11 min-w-11 rounded-xl border border-border bg-muted px-3 text-sm font-black text-foreground shadow-sm active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

  if (phase === "briefing") {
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
        <GameContainer title={t.title} subtitle={t.sub}>
          <div className="mb-3 flex justify-end gap-2 items-center">
            <button
              type="button"
              onClick={() => setSound((v) => !v)}
              aria-pressed={sound}
              aria-label={sound ? portalLabels.mute : portalLabels.unmute}
              title={`${sound ? portalLabels.mute : portalLabels.unmute} (M)`}
              className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              <span className="hidden sm:inline">{sound ? portalLabels.mute : portalLabels.unmute}</span>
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
          <div className="mb-5 flex justify-center gap-2">
            {([1, 2, 3, 4, 5] as BurstColor[]).map((color) => (
              <div key={color} className="h-12 w-12">
                <Gem color={color} />
              </div>
            ))}
          </div>
          <p className="mb-6 text-sm leading-relaxed text-muted-foreground">{t.hint}</p>
          <button type="button" onClick={() => start("classic")} className={`${btn} w-full bg-primary text-primary-foreground`}>
            {t.classic}
          </button>
          <button type="button" onClick={() => start("augment")} className={`${btn} mt-2 w-full border-chart-4 bg-chart-4/10 text-foreground`}>
            {t.augment}
          </button>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t.augmentSub}</p>
        </GameContainer>
      </div>
    );
  }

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
      <GameContainer title={t.title} subtitle={mode === "augment" ? t.modeAugment : t.sub} resetLabel={t.again} onReset={() => start()}>
        <div aria-live="polite" className="sr-only">{banner || (phase === "over" ? t.over : "")}</div>

        {/* 상단 통신 대사 HUD 바 */}
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs">
          <span className="text-base select-none" aria-hidden="true">
            {loreDialogue.avatar}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-primary">{loreDialogue.name.ko || loreDialogue.name.en}</span>
              <span className="text-muted-foreground text-xs opacity-75">
                • {loreDialogue.title.ko || loreDialogue.title.en}
              </span>
            </div>
            <p className="truncate text-foreground text-xs">{loreDialogue.text.ko || loreDialogue.text.en}</p>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold uppercase tracking-wider text-muted-foreground flex-1">
            <div className="rounded-xl border border-border bg-card px-2 py-2 flex items-center justify-center gap-2">
              <img src={BLOCK_BURST_UI_SPRITES.topaz} alt="Gem" className="h-6 w-6 object-contain hidden sm:inline" />
              <div><div>{t.score}</div><div className="text-lg text-foreground">{game.score}</div></div>
            </div>
            <div className="rounded-xl border border-border bg-card px-2 py-2 flex items-center justify-center gap-2">
              <img src={BLOCK_BURST_UI_SPRITES.emerald} alt="Best" className="h-6 w-6 object-contain hidden sm:inline" />
              <div><div>{t.best}</div><div className="text-lg text-foreground">{Math.max(mode === "augment" ? augmentBest : best, game.score)}</div></div>
            </div>
            <div className="rounded-xl border border-border bg-card px-2 py-2 flex items-center justify-center gap-2">
              <img src={BLOCK_BURST_UI_SPRITES.bomb} alt="Level" className="h-6 w-6 object-contain hidden sm:inline" />
              <div><div>{t.level}</div><div className="text-lg text-foreground">{game.level}</div></div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* 비상 정화 룬 버튼 */}
            {emergencyCleansesRemaining > 0 && phase === "playing" && (
              <button
                type="button"
                onClick={handleEmergencyCleanse}
                className="min-h-11 px-2.5 py-1 rounded-xl border border-destructive/40 bg-destructive/10 text-xs font-bold text-destructive hover:bg-destructive/20 flex items-center gap-1 transition-colors"
                title="Emergency Cleanse (Clears bottom 2 rows)"
              >
                <ShieldAlert className="size-4 text-destructive" />
                <span>정화 ({emergencyCleansesRemaining})</span>
              </button>
            )}

            {/* 퀘스트 지령 버튼 */}
            <button
              type="button"
              onClick={() => setIsQuestModalOpen(true)}
              className="relative min-h-11 px-2.5 py-1 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1"
              title="Quests"
            >
              <ScrollText className="size-4 text-primary" />
              <span className="hidden sm:inline">퀘스트</span>
              {quests.some((q) => !q.isClaimed && q.progress >= q.maxProgress) && (
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-chart-5 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-destructive" />
                </span>
              )}
            </button>

            {/* 룬 성소 버튼 */}
            <button
              type="button"
              onClick={() => setIsMetaModalOpen(true)}
              className="min-h-11 px-2.5 py-1 rounded-xl border border-warning/40 bg-warning/10 text-xs font-bold text-warning hover:bg-warning/20 flex items-center gap-1"
              title="Rune Sanctuary"
            >
              <Wrench className="size-4 text-warning" />
              <span>💎 {metaSave.walletRunes}</span>
            </button>

            <button
              type="button"
              onClick={() => setSound((v) => !v)}
              aria-pressed={sound}
              aria-label={sound ? portalLabels.mute : portalLabels.unmute}
              title={`${sound ? portalLabels.mute : portalLabels.unmute} (M)`}
              className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              <span className="hidden sm:inline">{sound ? portalLabels.mute : portalLabels.unmute}</span>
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
        {restored && phase === "paused" ? <p className="mb-2 text-xs font-semibold text-primary">{t.restored}</p> : null}
        <div className="relative flex items-start gap-3">
          {phase === "picking" && run?.offer ? (
            <div className="absolute inset-x-0 top-0 z-20 flex min-h-full rounded-[1.4rem] border border-[#cfc6a8] bg-[#f7f1dc]/95 p-2 shadow-lg backdrop-blur-[2px]" role="dialog" aria-label={t.pick}>
              {/* The draft covers the board and the queue, and grows over the buttons on a narrow phone instead of scrolling. */}
              <div className="m-auto flex w-full flex-col gap-1.5">
              <p className="text-center text-sm font-black text-foreground">{t.pick}</p>
              {run.offer.map((id, index) => {
                const tier = TIER_OF[id];
                const stack = run.owned[id] ?? 0;
                return (
                  <TiltAugmentCardButton
                    key={id}
                    onClick={() => pick(id)}
                    className={`min-h-14 w-full rounded-2xl border-2 px-3 py-1.5 text-left shadow-sm transition active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${TIER_TONE[tier]}`}
                  >
                    <span className="flex items-center justify-between gap-2 text-xs font-black uppercase tracking-widest opacity-70">
                      <span>{index + 1} · {t.tiers[tier]}</span>
                      {stack > 0 ? <span>×{stack + 1}</span> : null}
                    </span>
                    <span className="block text-sm font-black">{t.augments[id].name}</span>
                    <span className="block text-xs font-semibold leading-tight opacity-85">{t.augments[id].desc}</span>
                  </TiltAugmentCardButton>
                );
              })}
              <p className="hidden text-center text-xs text-muted-foreground sm:block">{t.pickKeys}</p>
              </div>
            </div>
          ) : null}
          <div
            ref={boardRef}
            className="relative flex-1 touch-none overflow-hidden rounded-[1.4rem] border border-[#cfc6a8] bg-[radial-gradient(circle_at_top,#f7f1dc,rgba(232,223,186,0.95)_58%,#d7ccab)] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_18px_40px_rgba(80,70,30,0.16)] translate-x-(--shake-x) translate-y-(--shake-y)"
            style={{
              "--shake-x": `${shakeOffset.x}px`,
              "--shake-y": `${shakeOffset.y}px`,
            } as React.CSSProperties}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
          >
            <div className="grid aspect-[8/10] w-full gap-[3px]" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))` }}>
              {display.flatMap((row, r) =>
                row.map((cell, c) => {
                  const key = `${r}:${c}`;
                  const flashing = flashRows.includes(r) || flashCols.includes(c);
                  return (
                    <div key={key} className={`relative rounded-[22%] bg-[#efe6c8]/70 ${flashing ? "ring-2 ring-warning" : ""}`}>
                      {cell ? <Gem color={cell} ghost={ghostSet.has(key) && !liveSet.has(key)} bursting={burstingSet.has(key)} bomb={Boolean(run?.bomb) && liveSet.has(key)} colorblind={colorblind} /> : null}
                    </div>
                  );
                }),
              )}
            </div>
            <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
            {banner ? (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <span className="rounded-full bg-foreground/85 px-4 py-1.5 text-sm font-black tracking-[0.2em] text-primary-foreground shadow-lg">
                  {banner}
                </span>
              </div>
            ) : null}
            {gainPop > 0 ? (
              <div className="pointer-events-none absolute right-3 top-3 text-sm font-black text-warning-foreground">+{gainPop}</div>
            ) : null}
            {phase === "paused" || phase === "over" ? (
              <div className="absolute inset-0 grid place-items-center bg-card/90 backdrop-blur-[2px]">
                <div className="text-center p-4">
                  {phase === "over" && (
                    <div className="mb-2 flex justify-center">
                      <img src={BLOCK_BURST_UI_SPRITES.trophy} alt="Trophy" className="h-16 w-16 animate-bounce" />
                    </div>
                  )}
                  <p className="mb-3 text-lg font-black text-foreground">{phase === "over" ? t.over : t.pause}</p>
                  <button type="button" className={`${btn} bg-primary text-primary-foreground`} onClick={() => (phase === "over" ? start() : setPhase(run?.offer ? "picking" : "playing"))}>
                    {phase === "over" ? t.again : t.resume}
                  </button>
                  {phase === "over" && (
                    <button
                      type="button"
                      onClick={handleShareCard}
                      className="mt-2 min-h-11 w-full rounded-full border border-primary/40 bg-primary/10 px-4 py-2 font-black text-primary hover:bg-primary/20 text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>📸</span>
                      <span>{shareCardLabel(locale, shareCardCopied)}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
          <div className="flex w-[4.5rem] flex-col gap-2">
            <div className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{t.next}</div>
            {!hasRerolled && game.status === "playing" && phase === "playing" && (
              <button
                type="button"
                onClick={handleReroll}
                className="rounded-lg border border-primary/40 bg-primary/10 px-1 py-0.5 text-xs font-black text-primary hover:bg-primary/20 transition-colors"
                title="Reroll Queue (1x)"
              >
                🎲 Reroll
              </button>
            )}
            {game.queue.map((piece, i) => (
              <div key={`${piece.shape}-${i}`} className="grid aspect-square grid-cols-4 gap-0.5 rounded-xl border border-border bg-card p-1">
                {Array.from({ length: 16 }, (_, n) => {
                  const r = Math.floor(n / 4);
                  const c = n % 4;
                  const on = pieceCells({ ...piece, x: 0, y: 0 }).some((cell) => cell.r === r && cell.c === c);
                  return <div key={n}>{on ? <Gem color={piece.color} /> : <div className="h-full w-full" />}</div>;
                })}
              </div>
            ))}
            {game.combo > 1 ? <div className="text-center text-xs font-black text-warning-foreground">{t.combo} {game.combo}</div> : null}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          <TiltBurstControlButton className={btn} onClick={() => move(0, -1)} ariaLabel={t.left}>←</TiltBurstControlButton>
          <TiltBurstControlButton className={btn} onClick={rotate} ariaLabel={t.rotate}>⟳</TiltBurstControlButton>
          <TiltBurstControlButton className={btn} onClick={() => move(0, 1)} ariaLabel={t.right}>→</TiltBurstControlButton>
          <TiltBurstControlButton className={btn} onClick={dropHard} ariaLabel={t.drop}>⬇</TiltBurstControlButton>
          <TiltBurstControlButton className={`${btn} col-span-2`} onClick={dropSoft}>{t.down}</TiltBurstControlButton>
          <TiltBurstControlButton className={`${btn} col-span-2`} onClick={() => setPhase((p) => (p === "paused" ? (runStateRef.current?.offer ? "picking" : "playing") : p === "playing" ? "paused" : p))}>{phase === "paused" ? t.resume : t.pause}</TiltBurstControlButton>
        </div>
        {mode === "augment" && run && Object.keys(run.owned).length > 0 ? (
          <div className="mt-3">
            <div className="mb-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">{t.owned}</div>
            <ul className="flex flex-wrap gap-1.5">
              {BURST_AUGMENTS.filter((def) => run.owned[def.id]).map((def) => (
                <li key={def.id} title={t.augments[def.id].desc} className={`rounded-full border px-2.5 py-1 text-xs font-black ${TIER_TONE[def.tier]}`}>
                  {t.augments[def.id].name}{(run.owned[def.id] ?? 0) > 1 ? ` ×${run.owned[def.id]}` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t.hint}</p>
        <style>{`
          .bomb-mark{position:absolute;inset:24%;border-radius:9999px;background:radial-gradient(circle at 35% 30%,#6b7280,#111827 70%);box-shadow:0 0 0 2px #fde68a,0 0 10px rgba(239,68,68,.8);pointer-events:none}
          .burst-sheet{position:absolute;inset:-22%;background:url(${BLOCK_BURST_FX.burstSheet}) 0 0 / 800% 100% no-repeat;animation:burstSheet 220ms steps(7) both;pointer-events:none}
          @keyframes burstSheet { from { background-position: 0 0; } to { background-position: 100% 0; } }
          @media (prefers-reduced-motion: reduce) { .burst-sheet { animation: none; background-position: 0 0; } }
        `}</style>
      </GameContainer>

      {/* 퀘스트 지령 모달 */}
      {isQuestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ScrollText className="h-5 w-5 text-primary" />
                <h3 className="text-base font-black">룬 아케이드 마인드 지령</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsQuestModalOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 flex flex-col gap-3">
              {quests.map((q) => {
                const canClaim = !q.isClaimed && q.progress >= q.maxProgress;
                return (
                  <div
                    key={q.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-3"
                  >
                    <div className="flex-1 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-foreground">{q.title[locale] || q.title.ko}</span>
                        <span className="text-xs font-bold text-warning">+{q.rewardRunes} 💎</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{q.desc[locale] || q.desc.ko}</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300 w-(--prog-pct)"
                            style={{ "--prog-pct": `${Math.min(100, (q.progress / q.maxProgress) * 100)}%` } as React.CSSProperties}
                          />
                        </div>
                        <span className="text-xs font-mono text-muted-foreground">
                          {q.progress}/{q.maxProgress}
                        </span>
                      </div>
                    </div>

                    <div>
                      {q.isClaimed ? (
                        <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">
                          수령 완료
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canClaim}
                          onClick={() => handleClaimQuest(q.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            canClaim
                              ? "bg-primary text-primary-foreground shadow hover:opacity-90"
                              : "bg-muted text-muted-foreground opacity-50 cursor-not-allowed"
                          }`}
                        >
                          보상 수령
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 룬 성소 5대 영구 강화 모달 */}
      {isMetaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-lg rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-warning" />
                <h3 className="text-base font-black">엘드리치의 룬 성소</h3>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 rounded-lg border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-bold text-warning">
                  <span>💎 {metaSave.walletRunes}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMetaModalOpen(false)}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="my-4 flex max-h-[60vh] flex-col gap-2.5 overflow-y-auto pr-1">
              {BLOCK_BURST_UPGRADES.map((upg) => {
                const currentLv = metaSave.upgradeLevels[upg.id] || 0;
                const isMax = currentLv >= upg.maxLevel;
                const cost = getBlockBurstUpgradeCost(upg, currentLv);
                const canAfford = !isMax && metaSave.walletRunes >= cost;

                return (
                  <div
                    key={upg.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl select-none" aria-hidden="true">{upg.icon}</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-foreground">{upg.name[locale] || upg.name.ko}</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono font-semibold text-muted-foreground">
                            Lv.{currentLv}/{upg.maxLevel}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{upg.desc[locale] || upg.desc.ko}</p>
                      </div>
                    </div>

                    <div>
                      {isMax ? (
                        <span className="rounded-lg bg-muted px-3 py-1.5 text-xs font-bold text-muted-foreground">
                          MAX
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => handleBuyUpgrade(upg.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1 ${
                            canAfford
                              ? "bg-warning text-warning-foreground shadow hover:opacity-90"
                              : "bg-muted text-muted-foreground opacity-50 cursor-not-allowed"
                          }`}
                        >
                          <span>강화</span>
                          <span className="font-mono">({cost}💎)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BlockBurst;

