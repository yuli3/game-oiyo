// Number-tile table, rebuilt 2026-10-21 as the quality pilot for the game
// contract (company-brain projects/game/grok-quality/tile-rummy.md): title
// screen, augment pick, Pixi table with drag and juice, results with stars.
// The DOM tile buttons stay as a keyboard and screen-reader panel that shows
// itself when focused. The immersive shell scrolls on purpose: a full hand
// plus the table is taller than a phone.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { shareCardLabel } from "../../lib/games/share-labels";
import { HelpCircle, Lock, Maximize2, Minimize2, Pause, Play, Share2, Volume2, VolumeX } from "lucide-react";
import { GameContainer } from "../ui/game/GamePrimitives";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import type { Locale } from "../../lib/i18n";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";
import {
  getBestForConditions,
  getRecord,
  recordBestForConditions,
  recordDailyWin,
  recordResult,
  type ConditionalBestRecord,
  type GameRecord,
} from "../../lib/games/records";
import type { AiLevel } from "../../lib/games/ai/types";
import { chooseRummyAction } from "../../lib/games/ai/rummy";
import { kstDateKey } from "../../lib/games/todays-game";
import { TILE_RUMMY_RESUME_KEY, parseTileRummySnapshot, shouldSaveHand, type TileRummySnapshot } from "../../lib/games/tile-rummy-resume";
import { previousDayKey } from "../../lib/games/daily";
import { createTileRummySfx, type TileRummySfx } from "../../lib/games/tile-rummy-sfx";
import { createHaptics, readHapticsEnabled, writeHapticsEnabled } from "../../lib/games/haptics";
import {
  COLOR_MARK,
  applyRummy,
  arrangeMeld,
  checkPlay,
  createTileRummy,
  dailyBestConditions,
  firstMeldOf,
  handPenalty,
  humanOutcome,
  meldOptions,
  seedFromDateKey,
  shareGrid,
  validateMeld,
  type Meld,
  type MeldShape,
  type OpponentCount,
  type PlayReject,
  type RummyState,
  type RummyVariant,
  type Tile,
  type TileColor,
} from "../../lib/games/tile-rummy";
import {
  buildTileRummyInviteUrl,
  createInitialTileRummyProfile,
  generateTileRummyRoomCode,
  isValidTileRummyRoomCode,
  parseTileRummyRoomCode,
  recordTileRummyAiMatch,
  tierForTileRummyElo,
  type TileRummyAiProfile,
} from "../../lib/games/tile-rummy-arena";
import {
  connectLiveRoom,
  type LiveRoomClient,
  type LiveRoomStatus,
} from "../../lib/games/live-room-client";
import {
  activeLiveSeat,
  buildLivePlayAction,
  formatLiveTileLabel,
  isLiveTileRummyState,
  isMyLiveTurn,
  sortLiveRack,
  type LiveRummyTile,
  type LiveTileRummyState,
} from "../../lib/games/tile-rummy-live-sync";
import {
  THEME_UNLOCK,
  TITLE_STEPS,
  resultStars,
  rollChaos,
  shiftedLevel,
  tableVariant,
  titleTier,
  type AugmentId,
  type ChaosId,
  type TableTheme,
} from "../../lib/games/tile-rummy-augments";
import { tileRummyAnalyticsPayload, type TileRummyAnalyticsEvent } from "../../lib/games/tile-rummy-analytics";
import { rollTieredOffer, runLevel, runOffersAugment, tierOf } from "../../lib/games/tile-rummy-run";
import type { DropTarget, TileSpot } from "../../lib/games/tile-rummy-layout";
import { dropDraft, extendMeld, isNewMeld, meldKey, pullTile, unusedHand, type Draft } from "../../lib/games/tile-rummy-draft";
import TileRummyCanvas, { type TableFx } from "./TileRummyCanvas";
import { MORE } from "./tile-rummy-copy";
import { TILE_RUMMY_SPRITES, TILE_RUMMY_UI_SPRITES } from "../../lib/games/sprites";
import { celebrate } from "../../lib/games/celebration";
import StageBar from "./StageBar";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { TILE_RUMMY_DEALS_PER_STAGE, TILE_RUMMY_LEAGUE, TILE_RUMMY_LEAGUE_COUNT, TILE_RUMMY_LEAGUE_SLUG, leagueCleared as isLeagueCleared, leagueDeal, ownTurns } from "../../lib/games/tile-rummy-league";
import { LEAGUE_CHAPTERS, LEAGUE_STAGE_NAMES, LEAGUE_UI, pick6 } from "../../lib/games/text/tile-rummy-league";
import { pickText } from "../../lib/games/pick-text";

const GAME_ID = "tile-rummy";
/** dailyBestConditions is one cohort: one opponent, adept search, no hint or undo. */
const DAILY_LEVEL: AiLevel = 2;
/** Viewer preferences only; the game record keeps its own keys in records.ts. */
const THEME_KEY = "tile-rummy:theme";
const RESUME_LABEL: Record<Locale, string> = { ko: "이어서 하기", en: "Resume hand", ja: "続きから", zh: "继续这局", fr: "Reprendre la main", es: "Continuar la mano" };
const MUTE_KEY = "tile-rummy:muted";

/** League copy (stage range 2026-11-23). */
const LEAGUE_COPY: Record<string, { tab: string; title: string; table: (rivals: number) => string; cleared: string; notYet: string; next: string }> = {
  ko: { tab: "리그", title: "리그 30단계", table: (n) => `상대 ${n}명`, cleared: "리그 단계 통과!", notYet: "이기면 다음 단계가 열려요.", next: "다음 단계" },
  en: { tab: "League", title: "League · 30 stages", table: (n) => `${n} rival${n > 1 ? "s" : ""}`, cleared: "League stage cleared!", notYet: "Win to clear this stage.", next: "Next stage" },
  ja: { tab: "リーグ", title: "リーグ 30ステージ", table: (n) => `相手 ${n}人`, cleared: "リーグステージ突破!", notYet: "勝つとこのステージをクリアします。", next: "次のステージ" },
  zh: { tab: "联赛", title: "联赛 30 关", table: (n) => `对手 ${n} 人`, cleared: "联赛关卡通过!", notYet: "获胜即可通过本关。", next: "下一关" },
  fr: { tab: "Ligue", title: "Ligue · 30 niveaux", table: (n) => `${n} adversaire${n > 1 ? "s" : ""}`, cleared: "Niveau de ligue réussi !", notYet: "Gagnez pour valider ce niveau.", next: "Niveau suivant" },
  es: { tab: "Liga", title: "Liga · 30 niveles", table: (n) => `${n} rival${n > 1 ? "es" : ""}`, cleared: "¡Nivel de liga superado!", notYet: "Gana para superar este nivel.", next: "Siguiente nivel" },
};

type Notice = PlayReject | "loose" | "dirty" | "not-a-meld" | "copied" | "copyFailed";
type Setup = { mode: "match" | "daily" | "run" | "league"; opponents: OpponentCount; level: AiLevel };
type Phase = "title" | "setup" | "augment" | "countdown" | "play";
type FxInput = { kind: "lay"; ids: number[]; combo: number } | { kind: "error" } | { kind: "win" };
type Sfx = "tap" | "place" | "meld" | "error" | "draw" | "win" | "lose";


interface Copy {
  title: string;
  subtitle: string;
  newMatch: string;
  replay: string;
  daily: string;
  match: string;
  runMode: string;
  opponents: string;
  level: string;
  level1: string;
  level2: string;
  level3: string;
  you: string;
  rival: (n: number) => string;
  pool: (n: number) => string;
  tiles: (n: number) => string;
  opened: string;
  closed: string;
  drawTile: string;
  pass: string;
  play: string;
  clear: string;
  group: string;
  run: string;
  front: string;
  back: string;
  yourTurn: string;
  rivalTurn: (name: string) => string;
  thinking: string;
  pause: string;
  haptic: string;
  resume: string;
  win: string;
  loss: string;
  drawGame: string;
  share: string;
  copied: string;
  copyFailed: string;
  record: string;
  best: (n: number) => string;
  dailyNote: (date: string) => string;
  firstNeed: (n: number, need?: number) => string;
  laid: (n: number) => string;
  colors: Record<TileColor | "joker", string>;
  tileLabel: (color: string, value: string) => string;
  table: string;
  hand: string;
  loose: string;
  preparing: string;
  points: (n: number) => string;
  penalty: (n: number) => string;
  hint: string;
  reasons: Record<PlayReject | "loose" | "dirty" | "not-a-meld", string>;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: "숫자 타일",
    subtitle: "같은 숫자는 색이 다르게, 같은 색은 이어 놓기",
    newMatch: "새 대국",
    replay: "오늘 판 다시",
    daily: "오늘의 판",
    match: "대국",
    runMode: "도전",
    opponents: "상대",
    level: "난이도",
    level1: "견습",
    level2: "숙련",
    level3: "명인",
    you: "나",
    rival: (n) => `상대 ${n}`,
    pool: (n) => `더미 ${n}`,
    tiles: (n) => `${n}장`,
    opened: "등록함",
    closed: "등록 전",
    drawTile: "뽑기",
    pass: "통과",
    play: "내려놓기",
    clear: "배치 취소",
    group: "그룹",
    run: "런",
    front: "앞에 붙이기",
    back: "뒤에 붙이기",
    yourTurn: "내 차례",
    rivalTurn: (name) => `${name}의 차례`,
    thinking: "생각 중",
    pause: "일시정지",
    haptic: "진동",
    resume: "계속",
    win: "승리",
    loss: "패배",
    drawGame: "무승부",
    share: "결과 복사",
    copied: "결과를 복사했습니다.",
    copyFailed: "복사하지 못했습니다. 아래 글을 직접 선택하세요.",
    record: "전적",
    best: (n) => `오늘 최고 ${n}`,
    dailyNote: (date) => `${date} 한국 표준시 · 상대 1 · 숙련 · 힌트와 무르기 없음`,
    firstNeed: (n, need = 30) => `첫 등록 ${n}/${need}`,
    laid: (n) => `이번에 손에 둔 점수 ${n}`,
    colors: { crimson: "진홍", amber: "호박", teal: "청록", violet: "보라", joker: "별" },
    tileLabel: (color, value) => `${color} ${value}`,
    table: "판",
    hand: "내 손",
    loose: "빼 둔 타일",
    preparing: "판을 준비하는 중입니다.",
    points: (n) => `${n}점`,
    penalty: (n) => `손 점수 ${n}`,
    hint: "타일을 고른 뒤 그룹 또는 런을 누르세요. 연 뒤에는 판의 타일을 눌러 뺍니다. 줄을 유지할 수 없으면 그 줄이 전부 내려옵니다.",
    reasons: {
      "under-thirty": "처음 내려놓으려면 손에서 나간 타일이 30점이어야 합니다.",
      "initial-locked": "첫 등록 전에는 판에 있는 타일을 옮길 수 없습니다.",
      "missing-table": "판에 있던 타일을 모두 다시 올려야 합니다.",
      "invalid-meld": "규칙에 맞지 않는 줄이 있습니다.",
      "no-tile": "손에서 타일을 한 장 이상 써야 합니다.",
      foreign: "이 판의 타일이 아닌 것이 섞였습니다.",
      duplicate: "같은 타일이 두 번 올라갔습니다.",
      turn: "아직 당신 차례가 아닙니다.",
      over: "이미 끝난 판입니다.",
      loose: "빼 둔 타일을 모두 줄에 넣으세요.",
      dirty: "배치를 끝내거나 취소한 뒤에 뽑을 수 있습니다.",
      "not-a-meld": "고른 타일로는 그 모양이 되지 않습니다.",
    },
  },
  en: {
    title: "Number Tiles",
    subtitle: "Same number, different colors. One color, in a row.",
    newMatch: "New match",
    replay: "Replay today",
    daily: "Today's table",
    match: "Match",
    runMode: "Run",
    opponents: "Opponents",
    level: "Level",
    level1: "Apprentice",
    level2: "Adept",
    level3: "Master",
    you: "You",
    rival: (n) => `Rival ${n}`,
    pool: (n) => `Pool ${n}`,
    tiles: (n) => `${n}`,
    opened: "Opened",
    closed: "Not open",
    drawTile: "Draw",
    pass: "Pass",
    play: "Lay",
    clear: "Clear edit",
    group: "Group",
    run: "Run",
    front: "Add in front",
    back: "Add at end",
    yourTurn: "Your turn",
    rivalTurn: (name) => `${name}'s turn`,
    thinking: "Thinking",
    pause: "Pause",
    haptic: "Haptics",
    resume: "Resume",
    win: "Win",
    loss: "Loss",
    drawGame: "Draw",
    share: "Copy result",
    copied: "Result copied.",
    copyFailed: "Copy failed. Select the text below.",
    record: "Record",
    best: (n) => `Today's best ${n}`,
    dailyNote: (date) => `${date} Korea Standard Time · 1 rival · adept · no hint or undo`,
    firstNeed: (n, need = 30) => `First meld ${n}/${need}`,
    laid: (n) => `Points leaving your hand ${n}`,
    colors: { crimson: "Crimson", amber: "Amber", teal: "Teal", violet: "Violet", joker: "Star" },
    tileLabel: (color, value) => `${color} ${value}`,
    table: "Table",
    hand: "Your hand",
    loose: "Lifted tiles",
    preparing: "Dealing the table.",
    points: (n) => `${n}`,
    penalty: (n) => `Hand ${n}`,
    hint: "Select tiles, then press Group or Run. After you open, press a table tile to lift it. If the line cannot stand, the whole line comes down.",
    reasons: {
      "under-thirty": "The first meld needs 30 points from tiles that leave your hand.",
      "initial-locked": "Tiles already on the table stay put until you open.",
      "missing-table": "Every tile that was on the table has to be laid again.",
      "invalid-meld": "One line is not a legal group or run.",
      "no-tile": "Use at least one tile from your hand.",
      foreign: "A tile from outside this table is in the lay.",
      duplicate: "The same tile was laid twice.",
      turn: "It is not your turn.",
      over: "This table is already over.",
      loose: "Put every lifted tile back into a line.",
      dirty: "Finish or clear the edit before drawing.",
      "not-a-meld": "Those tiles do not make that shape.",
    },
  },
  ja: {
    title: "数字タイル",
    subtitle: "同じ数字は色を変え、同じ色は順番につなぐ",
    newMatch: "新しい対局",
    replay: "今日の卓をもう一度",
    daily: "今日の卓",
    match: "対局",
    runMode: "連勝",
    opponents: "相手",
    level: "難易度",
    level1: "見習い",
    level2: "熟練",
    level3: "名人",
    you: "自分",
    rival: (n) => `相手 ${n}`,
    pool: (n) => `山 ${n}`,
    tiles: (n) => `${n}枚`,
    opened: "公開済み",
    closed: "未公開",
    drawTile: "引く",
    pass: "パス",
    play: "出す",
    clear: "配置を取り消す",
    group: "グループ",
    run: "ラン",
    front: "前に足す",
    back: "後ろに足す",
    yourTurn: "自分の番",
    rivalTurn: (name) => `${name}の番`,
    thinking: "思考中",
    pause: "一時停止",
    haptic: "振動",
    resume: "再開",
    win: "勝ち",
    loss: "負け",
    drawGame: "引き分け",
    share: "結果をコピー",
    copied: "結果をコピーしました。",
    copyFailed: "コピーできませんでした。下の文字を選んでください。",
    record: "成績",
    best: (n) => `今日のベスト ${n}`,
    dailyNote: (date) => `${date} 韓国標準時 · 相手1 · 熟練 · ヒントも待ったもなし`,
    firstNeed: (n, need = 30) => `最初の公開 ${n}/${need}`,
    laid: (n) => `手札から出た点 ${n}`,
    colors: { crimson: "深紅", amber: "琥珀", teal: "青緑", violet: "紫", joker: "星" },
    tileLabel: (color, value) => `${color} ${value}`,
    table: "場",
    hand: "手札",
    loose: "外した牌",
    preparing: "卓を準備しています。",
    points: (n) => `${n}点`,
    penalty: (n) => `手札点 ${n}`,
    hint: "牌を選んでグループかランを押します。公開後は場の牌を押して外します。列が保てないときはその列がすべて降りてきます。",
    reasons: {
      "under-thirty": "最初に出すには、手札から出た牌が30点必要です。",
      "initial-locked": "最初の公開までは、場の牌を動かせません。",
      "missing-table": "場にあった牌はすべて戻してください。",
      "invalid-meld": "ルールに合わない列があります。",
      "no-tile": "手札を一枚以上使ってください。",
      foreign: "この卓の牌ではないものが混ざっています。",
      duplicate: "同じ牌が二度使われています。",
      turn: "まだ自分の番ではありません。",
      over: "この卓は終わっています。",
      loose: "外した牌をすべて列に戻してください。",
      dirty: "配置を終えるか取り消してから引いてください。",
      "not-a-meld": "選んだ牌ではその形になりません。",
    },
  },
  zh: {
    title: "数字牌",
    subtitle: "相同点数要不同颜色，相同颜色要连着放",
    newMatch: "新对局",
    replay: "再打今天",
    daily: "今日牌桌",
    match: "对局",
    runMode: "连胜",
    opponents: "对手",
    level: "难度",
    level1: "学徒",
    level2: "熟手",
    level3: "名家",
    you: "我",
    rival: (n) => `对手 ${n}`,
    pool: (n) => `牌堆 ${n}`,
    tiles: (n) => `${n}张`,
    opened: "已亮出",
    closed: "未亮出",
    drawTile: "抽牌",
    pass: "跳过",
    play: "放下",
    clear: "取消摆放",
    group: "一组",
    run: "顺子",
    front: "加在前面",
    back: "加在后面",
    yourTurn: "轮到我",
    rivalTurn: (name) => `轮到${name}`,
    thinking: "思考中",
    pause: "暂停",
    haptic: "振动",
    resume: "继续",
    win: "胜利",
    loss: "失败",
    drawGame: "平局",
    share: "复制结果",
    copied: "已复制结果。",
    copyFailed: "没能复制。请选择下面的文字。",
    record: "战绩",
    best: (n) => `今日最佳 ${n}`,
    dailyNote: (date) => `${date} 韩国标准时间 · 一位对手 · 熟手 · 无提示、不能悔棋`,
    firstNeed: (n, need = 30) => `首次放入 ${n}/${need}`,
    laid: (n) => `这次离开手牌的分数 ${n}`,
    colors: { crimson: "深红", amber: "琥珀", teal: "青绿", violet: "紫", joker: "星" },
    tileLabel: (color, value) => `${color} ${value}`,
    table: "桌面",
    hand: "手牌",
    loose: "拿下的牌",
    preparing: "正在摆桌。",
    points: (n) => `${n}分`,
    penalty: (n) => `手牌分 ${n}`,
    hint: "选牌后按一组或顺子。亮出之后，按桌面上的牌可以拿下。这一列站不住时，整列都会拿下来。",
    reasons: {
      "under-thirty": "第一次放入时，离开手牌的点数至少要有30。",
      "initial-locked": "第一次亮出之前，不能移动桌上已有的牌。",
      "missing-table": "桌上原有的牌必须全部放回。",
      "invalid-meld": "有一列不符合规则。",
      "no-tile": "至少要用掉一张手牌。",
      foreign: "混入了不属于这桌的牌。",
      duplicate: "同一张牌放了两次。",
      turn: "还没轮到你。",
      over: "这局已经结束。",
      loose: "请把拿下的牌全部放进某一列。",
      dirty: "先完成或取消摆放，再抽牌。",
      "not-a-meld": "这些牌组不成那个形状。",
    },
  },
  fr: {
    title: "Tuiles chiffrées",
    subtitle: "Même nombre, couleurs différentes. Une couleur, à la suite.",
    newMatch: "Nouvelle partie",
    replay: "Rejouer aujourd'hui",
    daily: "Table du jour",
    match: "Partie",
    runMode: "Série",
    opponents: "Adversaires",
    level: "Niveau",
    level1: "Apprenti",
    level2: "Confirmé",
    level3: "Maître",
    you: "Vous",
    rival: (n) => `Adversaire ${n}`,
    pool: (n) => `Pioche ${n}`,
    tiles: (n) => `${n}`,
    opened: "Ouvert",
    closed: "Pas encore ouvert",
    drawTile: "Piocher",
    pass: "Passer",
    play: "Poser",
    clear: "Annuler la pose",
    group: "Groupe",
    run: "Suite",
    front: "Ajouter devant",
    back: "Ajouter derrière",
    yourTurn: "Votre tour",
    rivalTurn: (name) => `Tour de ${name}`,
    thinking: "Réflexion",
    pause: "Pause",
    haptic: "Vibrations",
    resume: "Reprendre",
    win: "Victoire",
    loss: "Défaite",
    drawGame: "Nul",
    share: "Copier le résultat",
    copied: "Résultat copié.",
    copyFailed: "La copie a échoué. Sélectionnez le texte ci-dessous.",
    record: "Bilan",
    best: (n) => `Meilleur du jour ${n}`,
    dailyNote: (date) => `${date} heure normale de Corée · 1 adversaire · confirmé · sans indice ni annulation`,
    firstNeed: (n, need = 30) => `Première pose ${n}/${need}`,
    laid: (n) => `Points quittant la main ${n}`,
    colors: { crimson: "Cramoisi", amber: "Ambre", teal: "Sarcelle", violet: "Violet", joker: "Étoile" },
    tileLabel: (color, value) => `${color} ${value}`,
    table: "Plateau",
    hand: "Votre main",
    loose: "Tuiles reprises",
    preparing: "Distribution en cours.",
    points: (n) => `${n}`,
    penalty: (n) => `Main ${n}`,
    hint: "Choisissez des tuiles, puis Groupe ou Suite. Après l'ouverture, une tuile du plateau se retire. Si la ligne ne tient plus, elle redescend entière.",
    reasons: {
      "under-thirty": "La première pose exige 30 points avec les tuiles qui quittent la main.",
      "initial-locked": "Les tuiles déjà posées ne bougent pas avant l'ouverture.",
      "missing-table": "Chaque tuile qui était sur le plateau doit revenir.",
      "invalid-meld": "Une ligne n'est ni un groupe ni une suite.",
      "no-tile": "Utilisez au moins une tuile de votre main.",
      foreign: "Une tuile étrangère à cette table est dans la pose.",
      duplicate: "La même tuile est posée deux fois.",
      turn: "Ce n'est pas votre tour.",
      over: "Cette table est déjà terminée.",
      loose: "Remettez chaque tuile reprise dans une ligne.",
      dirty: "Terminez ou annulez la pose avant de piocher.",
      "not-a-meld": "Ces tuiles ne forment pas cette figure.",
    },
  },
  es: {
    title: "Fichas numéricas",
    subtitle: "Mismo número, colores distintos. Un color, en fila.",
    newMatch: "Nueva partida",
    replay: "Repetir hoy",
    daily: "Mesa de hoy",
    match: "Partida",
    runMode: "Racha",
    opponents: "Rivales",
    level: "Nivel",
    level1: "Aprendiz",
    level2: "Diestro",
    level3: "Maestro",
    you: "Tú",
    rival: (n) => `Rival ${n}`,
    pool: (n) => `Mazo ${n}`,
    tiles: (n) => `${n}`,
    opened: "Abierto",
    closed: "Sin abrir",
    drawTile: "Robar",
    pass: "Pasar",
    play: "Bajar",
    clear: "Cancelar el cambio",
    group: "Grupo",
    run: "Escalera",
    front: "Añadir delante",
    back: "Añadir detrás",
    yourTurn: "Tu turno",
    rivalTurn: (name) => `Turno de ${name}`,
    thinking: "Pensando",
    pause: "Pausa",
    haptic: "Vibración",
    resume: "Seguir",
    win: "Victoria",
    loss: "Derrota",
    drawGame: "Tablas",
    share: "Copiar resultado",
    copied: "Resultado copiado.",
    copyFailed: "No se pudo copiar. Selecciona el texto de abajo.",
    record: "Marcador",
    best: (n) => `Mejor de hoy ${n}`,
    dailyNote: (date) => `${date} hora estándar de Corea · 1 rival · diestro · sin pista ni deshacer`,
    firstNeed: (n, need = 30) => `Primera bajada ${n}/${need}`,
    laid: (n) => `Puntos que salen de la mano ${n}`,
    colors: { crimson: "Carmesí", amber: "Ámbar", teal: "Verde azulado", violet: "Violeta", joker: "Estrella" },
    tileLabel: (color, value) => `${color} ${value}`,
    table: "Mesa",
    hand: "Tu mano",
    loose: "Fichas levantadas",
    preparing: "Repartiendo la mesa.",
    points: (n) => `${n}`,
    penalty: (n) => `Mano ${n}`,
    hint: "Elige fichas y pulsa Grupo o Escalera. Después de abrir, pulsa una ficha de la mesa para levantarla. Si la línea no se sostiene, baja entera.",
    reasons: {
      "under-thirty": "La primera bajada necesita 30 puntos de las fichas que salen de la mano.",
      "initial-locked": "Las fichas que ya están en la mesa no se mueven hasta abrir.",
      "missing-table": "Cada ficha que estaba en la mesa tiene que volver.",
      "invalid-meld": "Hay una línea que no es legal.",
      "no-tile": "Usa al menos una ficha de tu mano.",
      foreign: "Hay una ficha que no pertenece a esta mesa.",
      duplicate: "La misma ficha se bajó dos veces.",
      turn: "No es tu turno.",
      over: "Esta mesa ya terminó.",
      loose: "Vuelve a colocar cada ficha levantada en una línea.",
      dirty: "Termina o cancela el cambio antes de robar.",
      "not-a-meld": "Esas fichas no forman esa figura.",
    },
  },
};

const COLOR_INDEX: Record<TileColor, number> = { crimson: 0, amber: 1, teal: 2, violet: 3 };
const CONTROL = "min-h-11 min-w-11 whitespace-nowrap rounded-xl border px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50";
const PRIMARY = "min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50";
const OVERLAY = "absolute inset-0 z-10 flex flex-col items-center justify-center-safe gap-4 overflow-y-auto rounded-2xl bg-background/80 p-4 text-center backdrop-blur-sm";
/** The title panel sits in flow over the dealt table, so its button is never cut off. */
const TITLE_PANEL = "relative z-10 flex flex-col items-center justify-center gap-2 rounded-2xl bg-background/80 px-4 py-4 text-center backdrop-blur-sm";
const THEMES: TableTheme[] = ["felt", "walnut", "midnight"];

function matchSeed(): number {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
  return Date.now() >>> 0;
}

function freshDraft(state: RummyState): Draft {
  return {
    table: state.table.map((meld) => ({
      tiles: meld.tiles.map((tile) => ({ ...tile })),
      ...(meld.shape ? { shape: meld.shape } : {}),
    })),
    loose: [],
  };
}

function sortTiles(tiles: readonly Tile[], mode: "color" | "value" = "color"): Tile[] {
  return tiles.slice().sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "joker" ? 1 : -1;
    if (mode === "value") {
      const val = (a.value ?? 0) - (b.value ?? 0);
      if (val !== 0) return val;
      const color = (a.color ? COLOR_INDEX[a.color] : 0) - (b.color ? COLOR_INDEX[b.color] : 0);
      return color || a.id - b.id;
    }
    const color = (a.color ? COLOR_INDEX[a.color] : 0) - (b.color ? COLOR_INDEX[b.color] : 0);
    if (color !== 0) return color;
    return (a.value ?? 0) - (b.value ?? 0) || a.id - b.id;
  });
}

function addedPoints(state: RummyState, table: Meld[]): number {
  const tableIds = new Set(state.table.flatMap((meld) => meld.tiles.map((tile) => tile.id)));
  let points = 0;
  for (const meld of table) {
    const check = validateMeld(meld);
    if (!check.ok) continue;
    meld.tiles.forEach((tile, index) => {
      if (!tableIds.has(tile.id)) points += check.roles[index].value;
    });
  }
  return points;
}

function meldPoints(meld: Meld | null): number | null {
  if (!meld) return null;
  const check = validateMeld(meld);
  return check.ok ? check.points : null;
}

function sameLayout(left: Meld[], right: Meld[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((meld, index) => {
    const other = right[index];
    return meld.shape === other.shape
      && meld.tiles.length === other.tiles.length
      && meld.tiles.every((tile, tileIndex) => tile.id === other.tiles[tileIndex].id);
  });
}

function TileFace({
  tile,
  label,
  pressed,
  disabled,
  onClick,
}: {
  tile: Tile;
  label: string;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const mark = tile.kind === "joker" ? "⭐" : COLOR_MARK[tile.color as TileColor];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      className={`inline-flex min-h-11 min-w-11 flex-col items-center justify-center rounded-lg border-2 px-2 text-sm font-black text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60 ${
        pressed ? "border-primary bg-primary/10" : "border-border bg-card"
      }`}
    >
      <span aria-hidden="true">{mark}</span>
      <span>{tile.kind === "joker" ? "★" : tile.value}</span>
    </button>
  );
}

function readPref(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function writePref(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode */ }
}

function removePref(key: string) {
  try { window.localStorage.removeItem(key); } catch { /* private mode */ }
}

/** Available viewport minus notch insets. Denominator for the 70% play board. */
function useAvailableViewport(): number {
  const [px, setPx] = useState(0);
  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)";
    document.body.appendChild(probe);
    const read = () => {
      const style = getComputedStyle(probe);
      const notch = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      setPx(Math.max(0, Math.round(viewport - notch)));
    };
    read();
    window.addEventListener("resize", read);
    window.visualViewport?.addEventListener("resize", read);
    return () => {
      probe.remove();
      window.removeEventListener("resize", read);
      window.visualViewport?.removeEventListener("resize", read);
    };
  }, []);
  return px;
}

// WHY 2026-12-19: 숫자 타일(tile-rummy) AI 대전 ELO 프로필을 로컬에 유지해
// Reversi 아레나와 동일한 티어·연승 성취감과 실시간 친구 초대 방 연결을 제공해요.
const TILE_RUMMY_ELO_STORAGE_KEY = "oiyo:tile-rummy-elo:v1";

function opponentEloForLevel(level: AiLevel): number {
  if (level >= 3) return 1550;
  if (level === 2) return 1350;
  return 1150;
}

function loadTileRummyProfile(): TileRummyAiProfile {
  try {
    const raw = readPref(TILE_RUMMY_ELO_STORAGE_KEY);
    if (!raw) return createInitialTileRummyProfile();
    const parsed = JSON.parse(raw) as Partial<TileRummyAiProfile>;
    if (typeof parsed.elo === "number" && Number.isFinite(parsed.elo)) {
      return {
        nickname: typeof parsed.nickname === "string" ? parsed.nickname : "플레이어",
        elo: parsed.elo,
        wins: Number(parsed.wins) || 0,
        losses: Number(parsed.losses) || 0,
        streak: Number(parsed.streak) || 0,
        bestStreak: Number(parsed.bestStreak) || 0,
      };
    }
  } catch {
    /* ignore storage errors */
  }
  return createInitialTileRummyProfile();
}

export default function TileRummy({ locale = "ko" }: { locale?: string }) {
  const loc: Locale = locale in COPY ? (locale as Locale) : "en";
  const t = COPY[loc];
  const m = MORE[loc];
  const lc = LEAGUE_COPY[loc] ?? LEAGUE_COPY.en;
  const lu = LEAGUE_UI[loc] ?? LEAGUE_UI.en;
  const reducedMotion = usePrefersReducedMotion();
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: loc });
  const [setup, setSetup] = useState<Setup>({ mode: "match", opponents: 1, level: 1 });
  const [phase, setPhase] = useState<Phase>("title");
  const availableViewport = useAvailableViewport();
  const [game, setGame] = useState<RummyState | null>(null);
  const [draft, setDraft] = useState<Draft>({ table: [], loose: [] });
  const [selected, setSelected] = useState<number[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [paused, setPaused] = useState(false);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [muted, setMuted] = useState(false);
  const [theme, setTheme] = useState<TableTheme>("felt");
  const [record, setRecord] = useState<GameRecord | null>(null);
  const [best, setBest] = useState<ConditionalBestRecord | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [dealId, setDealId] = useState(0);
  const [shareCardCopied, setShareCardCopied] = useState(false);
  const [offers, setOffers] = useState<AugmentId[]>([]);
  const [owned, setOwned] = useState<Partial<Record<AugmentId, number>>>({});
  const [streak, setStreak] = useState(0);
  const [runIndex, setRunIndex] = useState(0);
  const [tableLevel, setTableLevel] = useState<AiLevel>(1);
  const startedAt = useRef<number | null>(null);
  const [augment, setAugment] = useState<AugmentId | null>(null);
  const [chaos, setChaos] = useState<ChaosId | null>(null);
  const [chaosFlash, setChaosFlash] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [actorSeat, setActorSeat] = useState<number | null>(null);
  const [fx, setFx] = useState<TableFx | null>(null);
  const [combo, setCombo] = useState(0);
  const [mulliganUsed, setMulliganUsed] = useState(false);
  const [sortMode, setSortMode] = useState<"color" | "value">("color");
  const [league, setLeague] = useState<number | null>(null);
  const [leagueCleared, setLeagueCleared] = useState<number[]>([]);
  const [playedLeague, setPlayedLeague] = useState<number | null>(null);
  const [resumable, setResumable] = useState<TileRummySnapshot | null>(null);
  const [eloProfile, setEloProfile] = useState<TileRummyAiProfile>(() => createInitialTileRummyProfile());
  const [lastEloDelta, setLastEloDelta] = useState<number | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomInput, setRoomInput] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [liveStatus, setLiveStatus] = useState<LiveRoomStatus>("idle");
  const [liveSeatId, setLiveSeatId] = useState<string | null>(null);
  const [liveConnectedPlayers, setLiveConnectedPlayers] = useState(0);
  const [liveState, setLiveState] = useState<LiveTileRummyState | null>(null);
  const [liveSelectedIds, setLiveSelectedIds] = useState<number[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const liveClientRef = useRef<LiveRoomClient<unknown> | null>(null);
  const prevOpenedRef = useRef(false);
  const recordedDeal = useRef<number | null>(null);
  const pendingSeed = useRef<number>(1);
  const fxSeq = useRef(0);
  // Club-room sound (tile-rummy-sfx.ts): bakelite tiles, a mahogany marimba, the room under play.
  const cuesRef = useRef<TileRummySfx | null>(null);
  const mutedRef = useRef(false);
  const haptics = useMemo(() => createHaptics(), []);
  const timers = useRef<number[]>([]);

  const emit = useCallback((event: TileRummyAnalyticsEvent, fields: { mode?: Setup["mode"]; result?: "w" | "l" | "d"; duration?: number; id?: string; tier?: string } = {}) => {
    const analytics = window as Window & { gtag?: (...args: unknown[]) => void };
    analytics.gtag?.("event", event, tileRummyAnalyticsPayload(event, fields));
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const connectToLiveRoom = useCallback((code: string) => {
    liveClientRef.current?.close();
    setRoomCode(code);
    setRoomInput(code);
    setLiveSeatId(null);
    setLiveConnectedPlayers(0);
    setLiveState(null);
    setLiveSelectedIds([]);
    setLiveError(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("room", code);
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* best-effort */
    }
    liveClientRef.current = connectLiveRoom<unknown>({
      gamePrefix: "tile-rummy",
      roomCode: code,
      onStatus: setLiveStatus,
      onJoined: (seatId, snapshot) => {
        setLiveSeatId(seatId);
        setLiveConnectedPlayers(snapshot.connectedPlayers);
        if (isLiveTileRummyState(snapshot.state)) setLiveState(snapshot.state);
        setLiveSelectedIds([]);
        setLiveError(null);
      },
      onSnapshot: (snapshot) => {
        setLiveConnectedPlayers(snapshot.connectedPlayers);
        if (isLiveTileRummyState(snapshot.state)) setLiveState(snapshot.state);
        setLiveSelectedIds([]);
        setLiveError(null);
      },
      onError: (errCode) => {
        setLiveError(errCode);
      },
    });
  }, []);

  const handleToggleLiveTile = useCallback((tileId: number) => {
    setLiveSelectedIds((prev) => (prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId]));
    setLiveError(null);
  }, []);

  const handleLiveDraw = useCallback(() => {
    if (!liveClientRef.current) return;
    setLiveError(null);
    liveClientRef.current.sendMove({ type: "draw" });
  }, []);

  const handleLivePlay = useCallback(() => {
    if (!liveClientRef.current) return;
    const action = buildLivePlayAction(liveSelectedIds);
    if (!action) {
      setLiveError("select_3_tiles");
      return;
    }
    setLiveError(null);
    liveClientRef.current.sendMove(action);
  }, [liveSelectedIds]);

  const handleCreateRoom = useCallback(() => {
    const code = generateTileRummyRoomCode();
    connectToLiveRoom(code);
    try {
      const inviteUrl = buildTileRummyInviteUrl(window.location.origin, loc, code);
      void navigator.clipboard?.writeText(inviteUrl);
      setInviteCopied(true);
      later(() => setInviteCopied(false), 2000);
    } catch {
      /* best-effort */
    }
  }, [connectToLiveRoom, later, loc]);

  const handleJoinRoom = useCallback(() => {
    const clean = roomInput.trim();
    if (!isValidTileRummyRoomCode(clean)) return;
    connectToLiveRoom(clean);
  }, [connectToLiveRoom, roomInput]);

  const handleLeaveRoom = useCallback(() => {
    liveClientRef.current?.close();
    liveClientRef.current = null;
    setRoomCode(null);
    setLiveStatus("idle");
    setLiveSeatId(null);
    setLiveConnectedPlayers(0);
    setLiveState(null);
    setLiveSelectedIds([]);
    setLiveError(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* best-effort */
    }
  }, []);

  const handleCopyInvite = useCallback(() => {
    if (!roomCode) return;
    try {
      const inviteUrl = buildTileRummyInviteUrl(window.location.origin, loc, roomCode);
      void navigator.clipboard?.writeText(inviteUrl);
      setInviteCopied(true);
      later(() => setInviteCopied(false), 2000);
    } catch {
      /* best-effort */
    }
  }, [later, loc, roomCode]);

  useEffect(() => {
    setEloProfile(loadTileRummyProfile());
    const initialCode = parseTileRummyRoomCode(window.location.search);
    if (initialCode) {
      connectToLiveRoom(initialCode);
    }
    return () => {
      liveClientRef.current?.close();
      liveClientRef.current = null;
    };
  }, [connectToLiveRoom]);

  const sfx = useCallback((kind: Sfx, step = 1) => {
    if (muted) return;
    if (!cuesRef.current) {
      cuesRef.current = createTileRummySfx();
      cuesRef.current.setMuted(mutedRef.current);
    }
    cuesRef.current.play(kind, step);
  }, [muted]);

  useEffect(() => {
    mutedRef.current = muted;
    cuesRef.current?.setMuted(muted);
  }, [muted]);

  // The club room murmurs while a hand is in play, and goes quiet on pause, at the end of a hand
  // and while the tab is hidden.
  const handLive = phase === "play" && game?.status === "playing" && !paused;
  useEffect(() => {
    if (!handLive || muted) {
      cuesRef.current?.setAmbience(false);
      return;
    }
    const apply = () => {
      if (!cuesRef.current) {
        cuesRef.current = createTileRummySfx();
        cuesRef.current.setMuted(mutedRef.current);
      }
      cuesRef.current.setAmbience(!document.hidden);
    };
    apply();
    document.addEventListener("visibilitychange", apply);
    return () => document.removeEventListener("visibilitychange", apply);
  }, [handLive, muted]);

  const pushFx = useCallback((next: FxInput) => {
    fxSeq.current += 1;
    setFx({ ...next, seq: fxSeq.current });
  }, []);

  const fail = useCallback((reason: Notice) => {
    setNotice(reason);
    sfx("error");
    haptics.fire("fail");
    pushFx({ kind: "error" });
  }, [haptics, pushFx, sfx]);

  const deal = useCallback((next: Setup, seed: number, pick: AugmentId | null, level?: AiLevel, fixed?: RummyVariant) => {
    let state: RummyState;
    let bent: ChaosId | null = null;
    if (next.mode === "daily") {
      const dateKey = kstDateKey();
      state = createTileRummy({ seed: seedFromDateKey(dateKey), opponents: 1, mode: "daily", dateKey });
    } else {
      // League tables carry their own rules; chaos only bends match and run tables.
      bent = fixed ? null : rollChaos(seed);
      state = createTileRummy({ seed, opponents: next.opponents, mode: "match", variant: fixed ?? tableVariant(pick, bent) });
      setTableLevel(level ?? next.level);
    }
    recordedDeal.current = null;
    startedAt.current = Date.now();
    setGame(state);
    setDraft(freshDraft(state));
    setSelected([]);
    setNotice(null);
    setPaused(false);
    setNewBest(false);
    setActorSeat(null);
    setCombo(0);
    setAugment(next.mode === "daily" ? null : pick);
    setChaos(bent);
    setDealId((id) => id + 1);
    emit("game_start", { mode: next.mode });
    if (bent) emit("chaos_seen", { id: bent });
    if (state.mode === "daily" && state.dateKey) setBest(getBestForConditions(GAME_ID, dailyBestConditions(state.dateKey)));
    else setBest(null);
  }, [emit]);

  const countdown = useCallback((onDone: () => void) => {
    const step = reducedMotion ? 350 : 650;
    setPhase("countdown");
    setCount(3);
    later(() => { setCount(2); sfx("tap"); }, step);
    later(() => { setCount(1); sfx("tap"); }, step * 2);
    later(() => { setCount(0); sfx("meld"); }, step * 3);
    later(() => { setCount(null); setPhase("play"); onDone(); }, step * 4);
    sfx("tap");
  }, [later, reducedMotion, sfx]);

  // Title screen: a dealt table sits behind it as the game's own art.
  useEffect(() => {
    const preview = createTileRummy({ seed: 20261021, opponents: 1 });
    setLeagueCleared(loadClearedStages(TILE_RUMMY_LEAGUE_SLUG, TILE_RUMMY_LEAGUE_COUNT));
    setGame(preview);
    setDraft(freshDraft(preview));
    try { setRecord(getRecord(GAME_ID)); } catch { /* private mode */ }
    setResumable(parseTileRummySnapshot(readPref(TILE_RUMMY_RESUME_KEY), kstDateKey()));
    const savedTheme = readPref(THEME_KEY);
    if (savedTheme === "felt" || savedTheme === "walnut" || savedTheme === "midnight") setTheme(savedTheme);
    setMuted(readPref(MUTE_KEY) === "1");
    const hapticEnabled = readHapticsEnabled();
    setHapticsOn(hapticEnabled);
    haptics.setEnabled(hapticEnabled);
    const pending = timers.current;
    return () => {
      pending.forEach((id) => window.clearTimeout(id));
      cuesRef.current?.close();
    };
  }, []);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && phase === "play") setPaused(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [phase]);
  // Save the hand at the start of each of the player's turns; a finished hand clears the save.
  useEffect(() => {
    if (phase !== "play" || !game) return;
    if (game.status === "over") {
      removePref(TILE_RUMMY_RESUME_KEY);
      setResumable(null);
      return;
    }
    if (!shouldSaveHand(game, true)) return;
    const snapshot: TileRummySnapshot = {
      v: 1,
      setup,
      game,
      tableLevel,
      augment,
      chaos,
      owned,
      streak,
      runIndex,
      league: playedLeague,
      mulliganUsed,
      pendingSeed: pendingSeed.current >>> 0,
      elapsedMs: startedAt.current ? Math.max(0, Date.now() - startedAt.current) : 0,
    };
    writePref(TILE_RUMMY_RESUME_KEY, JSON.stringify(snapshot));
    setResumable(snapshot);
  }, [augment, chaos, game, mulliganUsed, owned, phase, playedLeague, runIndex, setup, streak, tableLevel]);

  const resume = () => {
    const snap = resumable;
    if (!snap) return;
    if (!isImmersive) togglePortal();
    setSetup(snap.setup);
    setTableLevel(snap.tableLevel);
    setAugment(snap.augment);
    setChaos(snap.chaos);
    setOwned(snap.owned);
    setStreak(snap.streak);
    setRunIndex(snap.runIndex);
    setPlayedLeague(snap.league);
    if (snap.league !== null) setLeague(snap.league);
    setMulliganUsed(snap.mulliganUsed);
    pendingSeed.current = snap.pendingSeed;
    recordedDeal.current = null;
    startedAt.current = Date.now() - snap.elapsedMs;
    setGame(snap.game);
    setDraft(freshDraft(snap.game));
    setSelected([]);
    setNotice(null);
    setPaused(false);
    setNewBest(false);
    setActorSeat(null);
    setCombo(0);
    setDealId((id) => id + 1);
    if (snap.game.mode === "daily" && snap.game.dateKey) setBest(getBestForConditions(GAME_ID, dailyBestConditions(snap.game.dateKey)));
    else setBest(null);
    setPhase("play");
    emit("game_enter");
    sfx("draw");
  };

  const wins = record?.w ?? 0;
  const tier = titleTier(wins);
  const nextStep = TITLE_STEPS[tier + 1];

  const enter = () => {
    if (!isImmersive) togglePortal();
    setPhase("setup");
    emit("game_enter");
    sfx("tap");
  };

  const openOffer = (seed: number, taken: Partial<Record<AugmentId, number>>) => {
    pendingSeed.current = seed;
    setOffers(rollTieredOffer(seed, taken));
    setPhase("augment");
    sfx("draw");
  };

  const leagueIndex = league ?? nextOpenStage(leagueCleared, TILE_RUMMY_LEAGUE_COUNT);
  const leagueTable = TILE_RUMMY_LEAGUE[leagueIndex];

  const selectLeague = (index: number) => {
    if (!TILE_RUMMY_LEAGUE[index]) return;
    setLeague(index);
    sfx("tap");
  };

  const startLeague = (index: number) => {
    // One of the stage's six checked deals each play, so a rematch is a new deal. 2026-12-26
    const stage = leagueDeal(index, Math.floor(Math.random() * TILE_RUMMY_DEALS_PER_STAGE));
    if (!stage) return;
    const next: Setup = { mode: "league", opponents: stage.opponents, level: stage.level };
    setLeague(index);
    setSetup(next);
    setPlayedLeague(index);
    pendingSeed.current = stage.seed;
    deal(next, stage.seed, null, stage.level, stage.variant);
    countdown(() => undefined);
  };

  const startSetup = () => {
    if (setup.mode === "league") {
      startLeague(leagueIndex);
      return;
    }
    setPlayedLeague(null);
    if (setup.mode === "daily") {
      deal({ mode: "daily", opponents: 1, level: DAILY_LEVEL }, 0, null);
      countdown(() => undefined);
      return;
    }
    if (setup.mode === "run") {
      setStreak(0);
      setRunIndex(0);
      setOwned({});
      if (runOffersAugment(0)) openOffer(matchSeed(), {});
      else {
        const seed = matchSeed();
        pendingSeed.current = seed;
        deal(setup, seed, null, runLevel(setup.level, 0));
        countdown(() => undefined);
      }
      return;
    }
    openOffer(matchSeed(), {});
  };

  const pickAugment = (pick: AugmentId) => {
    const level = setup.mode === "run" ? runLevel(setup.level, streak) : setup.level;
    deal(setup, pendingSeed.current, pick, level);
    setOwned((current) => ({ ...current, [pick]: (current[pick] ?? 0) + 1 }));
    setMulliganUsed(false);
    emit("augment_pick", { id: pick, tier: tierOf(pick) });
    sfx("place");
    countdown(() => {
      if (rollChaos(pendingSeed.current)) {
        setChaosFlash(true);
        haptics.fire("combo");
        later(() => setChaosFlash(false), 2400);
      }
    });
  };

  const mulligan = () => {
    if (!game || augment !== "mulligan" || mulliganUsed || game.turnCount !== 0) return;
    pendingSeed.current = (pendingSeed.current + 0x6d2b79f5) >>> 0;
    deal(setup, pendingSeed.current, augment);
    setMulliganUsed(true);
    sfx("draw");
  };

  const toTitle = () => {
    setPhase("title");
    setPaused(false);
    try { setRecord(getRecord(GAME_ID)); } catch { /* private mode */ }
  };

  useEffect(() => {
    if (!game || game.turn !== 0 || game.status !== "playing") return;
    setDraft(freshDraft(game));
    setSelected([]);
    setCombo(0);
  }, [game]);

  const aiLevel: AiLevel = game?.mode === "daily" ? DAILY_LEVEL : shiftedLevel(tableLevel, augment);

  useEffect(() => {
    if (phase !== "play" || !game || game.status !== "playing" || game.turn === 0 || paused) return;
    const timer = window.setTimeout(() => {
      const action = chooseRummyAction(game, aiLevel);
      const next = applyRummy(game, action);
      if (!next) return;
      setActorSeat(game.turn);
      if (action.type === "play") sfx("place");
      setGame(next);
    }, reducedMotion ? 150 : 650);
    return () => window.clearTimeout(timer);
  }, [aiLevel, game, paused, phase, reducedMotion, sfx]);

  useEffect(() => {
    if (phase !== "play" || !game || game.status !== "over" || recordedDeal.current === dealId) return;
    recordedDeal.current = dealId;
    const outcome = humanOutcome(game);
    if (!outcome) return;
    try { setRecord(recordResult(GAME_ID, outcome)); } catch { /* best-effort */ }
    if (outcome === "w" || outcome === "l") {
      setEloProfile((prev) => {
        const res = recordTileRummyAiMatch(prev, opponentEloForLevel(aiLevel), outcome === "w" ? "win" : "loss");
        setLastEloDelta(res.delta);
        writePref(TILE_RUMMY_ELO_STORAGE_KEY, JSON.stringify(res.profile));
        return res.profile;
      });
    }
    const elapsed = startedAt.current ? Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)) : 0;
    emit("game_end", { mode: setup.mode, result: outcome, duration: elapsed });
    if (playedLeague !== null && TILE_RUMMY_LEAGUE[playedLeague] && isLeagueCleared(TILE_RUMMY_LEAGUE[playedLeague], outcome, game.turnCount, game.seats)) setLeagueCleared(markStageCleared(TILE_RUMMY_LEAGUE_SLUG, playedLeague, TILE_RUMMY_LEAGUE_COUNT));
    if (outcome === "w") {
      sfx("win");
      haptics.fire("win");
      pushFx({ kind: "win" });
      if (containerRef.current) celebrate(containerRef.current, { preset: "stardust" });
    } else sfx("lose");
    if (game.mode === "daily" && game.dateKey && outcome === "w") {
      // Existing DailyStreak store only; a same-day replay is a no-op there.
      try { recordDailyWin(GAME_ID, game.dateKey, previousDayKey(game.dateKey)); } catch { /* best-effort */ }
      const margin = game.hands.slice(1).reduce((sum, hand) => sum + handPenalty(hand), 0);
      try {
        const previous = getBestForConditions(GAME_ID, dailyBestConditions(game.dateKey));
        const saved = recordBestForConditions(GAME_ID, margin, "score", dailyBestConditions(game.dateKey));
        setBest(saved);
        setNewBest(!previous || saved.value !== previous.value);
      } catch { /* best-effort */ }
    }
  }, [aiLevel, dealId, emit, game, haptics, phase, playedLeague, pushFx, setup.mode, sfx]);

  useEffect(() => {
    if (!game) return;
    if (!prevOpenedRef.current && game.opened[0]) {
      prevOpenedRef.current = true;
    }
    if (!game.opened[0]) {
      prevOpenedRef.current = false;
    }
  }, [game]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const root = containerRef.current;
      if (!root || !(event.target instanceof Node) || !root.contains(event.target)) return;
      if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        togglePortal();
      } else if (event.key === "m" || event.key === "M") {
        event.preventDefault();
        setMuted((value) => { writePref(MUTE_KEY, value ? "0" : "1"); return !value; });
      } else if (event.key === "p" || event.key === "P") {
        event.preventDefault();
        setPaused((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [containerRef, togglePortal]);

  const seatName = (index: number) => (index === 0 ? t.you : t.rival(index));
  const labelFor = (tile: Tile) => t.tileLabel(
    tile.kind === "joker" ? t.colors.joker : t.colors[tile.color as TileColor],
    tile.kind === "joker" ? t.colors.joker : String(tile.value),
  );

  const playing = phase === "play";
  const ourTurn = Boolean(playing && game && game.status === "playing" && game.turn === 0);
  const canAct = ourTurn && !paused;
  const hand = useMemo(() => (game ? sortTiles(ourTurn || !playing ? unusedHand(game, draft) : game.hands[0], sortMode) : []), [draft, game, ourTurn, playing, sortMode]);
  const loose = ourTurn ? sortTiles(draft.loose, sortMode) : [];
  const shownTable = game ? (ourTurn || !playing ? draft.table : game.table) : [];
  const pool = [...hand, ...loose];
  const selectedTiles = selected.flatMap((id) => {
    const tile = pool.find((candidate) => candidate.id === id);
    return tile ? [tile] : [];
  });
  const groupMeld = selectedTiles.length >= 3 ? arrangeMeld(selectedTiles, "group") : null;
  const runMeld = selectedTiles.length >= 3 ? arrangeMeld(selectedTiles, "run") : null;
  const openingPoints = game ? addedPoints(game, ourTurn ? draft.table : game.table) : 0;
  const hinted = useMemo(() => {
    if (augment !== "glowHint" || !ourTurn) return new Set<number>();
    return new Set(meldOptions(hand).flatMap((meld) => meld.tiles.map((tile) => tile.id)));
  }, [augment, hand, ourTurn]);

  const commit = (next: Draft, laid: number[]) => {
    setDraft(next);
    setSelected([]);
    setNotice(null);
    if (laid.length >= 3 || (laid.length > 0 && next.table.length > draft.table.length)) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      sfx("meld", nextCombo);
      haptics.fire("success");
      pushFx({ kind: "lay", ids: laid, combo: nextCombo });
    } else {
      sfx("place");
      haptics.fire("place");
      if (laid.length > 0) pushFx({ kind: "lay", ids: laid, combo: 0 });
    }
  };

  const toggle = (id: number) => {
    if (!canAct) return;
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : current.concat(id)));
    setNotice(null);
    sfx("tap");
  };

  const lay = (shape: MeldShape) => {
    if (!game || !canAct) return;
    const meld = shape === "group" ? groupMeld : runMeld;
    if (!meld) {
      fail("not-a-meld");
      return;
    }
    const used = new Set(meld.tiles.map((tile) => tile.id));
    commit({ table: draft.table.concat(meld), loose: draft.loose.filter((tile) => !used.has(tile.id)) }, [...used]);
  };

  const extend = (meldIndex: number, side: "start" | "end") => {
    if (!game || !canAct || selectedTiles.length !== 1) return;
    const tile = selectedTiles[0];
    const meld = draft.table[meldIndex];
    if (!tile || !meld) return;
    const next = extendMeld(meld, tile, side);
    if (!next) {
      fail("not-a-meld");
      return;
    }
    commit({
      table: draft.table.map((current, index) => (index === meldIndex ? next : current)),
      loose: draft.loose.filter((item) => item.id !== tile.id),
    }, [tile.id]);
  };

  const lift = (meldIndex: number, tileId: number) => {
    if (!canAct) return;
    if (!game?.opened[0]) {
      fail("initial-locked");
      return;
    }
    setDraft(pullTile(draft, meldIndex, tileId));
    setSelected((current) => current.filter((id) => id !== tileId));
    setNotice(null);
    sfx("tap");
  };

  const play = () => {
    if (!game || !canAct) return;
    if (draft.loose.length > 0) {
      fail("loose");
      return;
    }
    const check = checkPlay(game, 0, draft.table);
    if (!check.ok) {
      fail(check.reason ?? "invalid-meld");
      return;
    }
    const next = applyRummy(game, { type: "play", table: draft.table });
    if (!next) {
      fail("invalid-meld");
      return;
    }
    setActorSeat(0);
    setGame(next);
    setNotice(null);
    sfx("meld", combo + 1);
    haptics.fire("success");
  };

  const draw = () => {
    if (!game || !canAct) return;
    if (draft.loose.length > 0 || !sameLayout(draft.table, game.table)) {
      fail("dirty");
      return;
    }
    const next = applyRummy(game, { type: "draw" });
    if (!next) return;
    setActorSeat(0);
    setGame(next);
    setNotice(null);
    sfx("draw");
    haptics.fire("tap");
  };

  const canDrop = (tileId: number, from: TileSpot, target: DropTarget) => {
    if (!game || !canAct) return false;
    return dropDraft(game, draft, { ...from, id: tileId }, target, selected) !== null;
  };

  const onDrop = (tileId: number, from: TileSpot, target: DropTarget) => {
    if (!game || !canAct) return false;
    const result = dropDraft(game, draft, { ...from, id: tileId }, target, selected);
    if (!result) {
      if (target.type !== "hand") fail(from.zone === "table" && !game.opened[0] ? "initial-locked" : "not-a-meld");
      return false;
    }
    commit(result.draft, result.laid);
    if (from.zone === "table") setSelected((current) => current.filter((id) => id !== tileId));
    return true;
  };

  const onTap = (spot: TileSpot) => {
    if (!canAct) return;
    if (spot.zone === "table") {
      if (spot.meld !== null) lift(spot.meld, spot.id);
      return;
    }
    toggle(spot.id);
  };

  const share = async () => {
    if (!game) return;
    emit("share_click");
    const outcome = humanOutcome(game);
    const label = outcome === "w" ? t.win : outcome === "l" ? t.loss : t.drawGame;
    try {
      await navigator.clipboard.writeText(shareGrid(game, t.title, label));
      setNotice("copied");
      sfx("tap");
    } catch {
      setNotice("copyFailed");
    }
  };

  const handleShareCard = useCallback(async () => {
    if (!game) return;
    const outcome = humanOutcome(game);
    const outcomeLabel = outcome === "w" ? t.win : outcome === "l" ? t.loss : t.drawGame;
    const starsCount = resultStars(outcome, Math.ceil(game.turnCount / game.seats));
    const canvas = createShareCardCanvas({
      title: "Tile Rummy",
      subtitle: `${outcomeLabel} · ${"★".repeat(starsCount)} (${setup.mode})`,
      score: outcome === "w" ? "TILES CLEAR!" : `Penalty ${handPenalty(game.hands[0])}`,
      slug: "tile-rummy",
      customStats: [
        { label: "Opponents", value: `${setup.opponents}` },
        { label: "Turns", value: `${Math.ceil(game.turnCount / game.seats)} Turns` },
        { label: "Record", value: `${record?.w ?? 0}W ${record?.l ?? 0}L` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `tile-rummy-${setup.mode}.png`);
    }
  }, [game, t, setup, record]);

  const toggleMute = () => setMuted((value) => { writePref(MUTE_KEY, value ? "0" : "1"); return !value; });
  const chooseTheme = (next: TableTheme) => {
    if (wins < THEME_UNLOCK[next]) return;
    setTheme(next);
    writePref(THEME_KEY, next);
    sfx("tap");
  };

  const retry = () => {
    emit("retry_click");
    if (setup.mode !== "run" || !game || game.status !== "over") {
      toTitle();
      return;
    }
    const finished = humanOutcome(game);
    const nextStreak = finished === "w" ? streak + 1 : 0;
    const nextIndex = runIndex + 1;
    setStreak(nextStreak);
    setRunIndex(nextIndex);
    const level = runLevel(setup.level, nextStreak);
    if (runOffersAugment(nextIndex)) openOffer(matchSeed(), owned);
    else {
      const seed = matchSeed();
      pendingSeed.current = seed;
      deal(setup, seed, null, level);
      countdown(() => undefined);
    }
  };

  const message = notice === "copied" ? t.copied : notice === "copyFailed" ? t.copyFailed : notice ? t.reasons[notice] : null;
  const outcome = game ? humanOutcome(game) : null;
  const over = playing && game?.status === "over";
  const shareText = game && over ? shareGrid(game, t.title, outcome === "w" ? t.win : outcome === "l" ? t.loss : t.drawGame) : "";
  const stars = game && over ? resultStars(outcome, Math.ceil(game.turnCount / game.seats)) : 0;
  const peekTile = augment === "peek" && game && game.pool.length > 0 ? game.pool[0] : null;
  const firstNeed = game ? firstMeldOf(game) : 30;
  const rivalsView = game ? game.hands.slice(1).map((seat, index) => ({ tiles: seat.length, opened: game.opened[index + 1] })) : [];

  return (
    <div
      ref={containerRef}
      className={
        isImmersive
          ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto bg-background p-2 sm:p-4"
          : "relative"
      }
    >
      <GameContainer
        title={t.title}
        subtitle={t.subtitle}
        resetLabel={setup.mode === "daily" ? t.replay : t.newMatch}
        onReset={setup.mode === "run" ? retry : toTitle}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
            <span className="rounded bg-primary/15 px-2 py-0.5 text-primary">
              {tierForTileRummyElo(eloProfile.elo)} · ELO {eloProfile.elo}
            </span>
            {lastEloDelta !== null && (
              <span className={lastEloDelta >= 0 ? "text-primary" : "text-destructive"}>
                {lastEloDelta >= 0 ? `+${lastEloDelta}` : lastEloDelta}
              </span>
            )}
            {eloProfile.streak > 0 && (
              <span className="text-muted-foreground">{eloProfile.streak}연승</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {roomCode ? (
              <>
                <span className="rounded border border-border bg-muted px-2 py-1 font-mono text-foreground">
                  {pickText(loc, { ko: `방 #${roomCode}`, en: `Room #${roomCode}`, ja: `ルーム #${roomCode}`, zh: `房间 #${roomCode}`, fr: `Salon n° ${roomCode}`, es: `Sala n.º ${roomCode}` })}
                  {liveStatus === "connected"
                    ? ` · ${liveConnectedPlayers}/2${liveSeatId ? ` (${liveSeatId})` : ""}`
                    : liveStatus === "connecting"
                      ? " · ..."
                      : ""}
                </span>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground transition hover:bg-muted"
                >
                  {inviteCopied
                    ? (pickText(loc, { ko: "초대 링크 복사됨", en: "Copied!", ja: "コピーしました！", zh: "已复制！", fr: "Copié !", es: "¡Copiado!" }))
                    : (pickText(loc, { ko: "초대 링크 복사", en: "Copy invite", ja: "招待リンクをコピー", zh: "复制邀请链接", fr: "Copier l’invitation", es: "Copiar invitación" }))}
                </button>
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  aria-label={pickText(loc, { ko: "친구 방 나가기", en: "Leave room", ja: "ルームを出る", zh: "离开房间", fr: "Quitter le salon", es: "Salir de la sala" })}
                  className="rounded border border-border bg-background px-2 py-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  ✕
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCreateRoom}
                  className="rounded bg-primary px-2.5 py-1 font-medium text-primary-foreground transition hover:opacity-90"
                >
                  {pickText(loc, { ko: "친구 방 만들기", en: "Create room", ja: "ルームを作る", zh: "创建房间", fr: "Créer un salon", es: "Crear sala" })}
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder={pickText(loc, { ko: "4자리", en: "4-digit", ja: "4桁", zh: "4 位数", fr: "4 chiffres", es: "4 dígitos" })}
                  aria-label={pickText(loc, { ko: "친구 방 코드 4자리", en: "4-digit room code", ja: "4桁のルームコード", zh: "4 位房间码", fr: "Code du salon à 4 chiffres", es: "Código de sala de 4 dígitos" })}
                  className="w-16 rounded border border-border bg-background px-2 py-1 text-center font-mono text-foreground"
                />
                <button
                  type="button"
                  onClick={handleJoinRoom}
                  disabled={!isValidTileRummyRoomCode(roomInput)}
                  className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground transition hover:bg-muted disabled:opacity-40"
                >
                  {pickText(loc, { ko: "입장", en: "Join", ja: "参加", zh: "加入", fr: "Rejoindre", es: "Unirse" })}
                </button>
              </>
            )}
          </div>
        </div>
        {roomCode && liveState && liveSeatId && (
          <div className="mb-3 space-y-2.5 rounded-lg border border-border bg-card p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                <span className="rounded bg-primary/15 px-2 py-0.5 text-primary">
                  {liveState.winner
                    ? liveState.winner === "draw"
                      ? (pickText(loc, { ko: "무승부", en: "Draw", ja: "引き分け", zh: "平局", fr: "Égalité", es: "Empate" }))
                      : liveState.winner === liveSeatId
                        ? (pickText(loc, { ko: "승리!", en: "You Win!", ja: "勝ち！", zh: "你赢了！", fr: "Victoire !", es: "¡Ganaste!" }))
                        : (pickText(loc, { ko: `${liveState.winner} 승리`, en: `${liveState.winner} Wins`, ja: `${liveState.winner} の勝ち`, zh: `${liveState.winner} 获胜`, fr: `${liveState.winner} gagne`, es: `Gana ${liveState.winner}` }))
                    : isMyLiveTurn(liveState, liveSeatId)
                      ? (pickText(loc, { ko: "내 차례", en: "Your turn", ja: "あなたの番", zh: "轮到你了", fr: "À vous de jouer", es: "Tu turno" }))
                      : (pickText(loc, { ko: `상대 차례 (${activeLiveSeat(liveState) ?? ""})`, en: `Turn: ${activeLiveSeat(liveState) ?? ""}`, ja: `相手の番: ${activeLiveSeat(liveState) ?? ""}`, zh: `对方回合：${activeLiveSeat(liveState) ?? ""}`, fr: `Au tour de : ${activeLiveSeat(liveState) ?? ""}`, es: `Turno de: ${activeLiveSeat(liveState) ?? ""}` }))}
                </span>
                <span className="text-muted-foreground">
                  {pickText(loc, { ko: `주머니 ${liveState.bag.length}장`, en: `Bag ${liveState.bag.length}`, ja: `袋 ${liveState.bag.length}`, zh: `牌袋 ${liveState.bag.length}`, fr: `Sac : ${liveState.bag.length}`, es: `Bolsa: ${liveState.bag.length}` })}
                </span>
                {liveState.seats
                  .filter((seat) => seat !== liveSeatId)
                  .map((seat) => (
                    <span key={seat} className="text-muted-foreground">
                      {seat}: {liveState.racks[seat]?.length ?? 0}
                    </span>
                  ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLivePlay}
                  disabled={!isMyLiveTurn(liveState, liveSeatId) || liveSelectedIds.length < 3}
                  className="rounded bg-primary px-2.5 py-1 font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
                >
                  {pickText(loc, { ko: `멜드 내기 (${liveSelectedIds.length})`, en: `Play (${liveSelectedIds.length})`, ja: `出す（${liveSelectedIds.length}）`, zh: `出牌（${liveSelectedIds.length}）`, fr: `Poser (${liveSelectedIds.length})`, es: `Jugar (${liveSelectedIds.length})` })}
                </button>
                <button
                  type="button"
                  onClick={handleLiveDraw}
                  disabled={!isMyLiveTurn(liveState, liveSeatId)}
                  className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground transition hover:bg-muted disabled:opacity-40"
                >
                  {pickText(loc, { ko: "타일 뽑기", en: "Draw", ja: "タイルを引く", zh: "摸牌", fr: "Piocher", es: "Robar ficha" })}
                </button>
              </div>
            </div>

            {liveError && (
              <p className="font-medium text-destructive" role="alert">
                {pickText(loc, { ko: "유효한 3장 이상 멜드(첫 등록은 합계 30점 이상)만 낼 수 있어요.", en: "Play a valid 3+ tile meld (30+ pts to open).", ja: "3枚以上の正しい組を出そう（最初は合計30点以上）。", zh: "打出 3 张以上的有效牌组（首次出牌合计需 30 分以上）。", fr: "Posez une combinaison valide de 3 tuiles ou plus (30 points minimum pour ouvrir).", es: "Juega una combinación válida de 3 fichas o más (30 puntos para abrir)." })}
              </p>
            )}

            <div className="rounded border border-border bg-muted/40 p-2">
              <p className="mb-1 font-medium text-muted-foreground">
                {pickText(loc, { ko: `공유 테이블 (${liveState.table.length} 멜드)`, en: `Shared Table (${liveState.table.length} melds)`, ja: `共有テーブル（${liveState.table.length} 組）`, zh: `公共牌桌（${liveState.table.length} 组）`, fr: `Table commune (${liveState.table.length} combinaisons)`, es: `Mesa común (${liveState.table.length} combinaciones)` })}
              </p>
              {liveState.table.length === 0 ? (
                <p className="text-muted-foreground">
                  {pickText(loc, { ko: "아직 놓인 멜드가 없어요. 첫 등록은 합계 30점 이상으로 시작해요.", en: "No melds yet. Open with 30+ points.", ja: "まだ組がありません。最初は合計30点以上で出そう。", zh: "还没有牌组。首次出牌需合计 30 分以上。", fr: "Aucune combinaison pour l’instant. Ouvrez avec 30 points ou plus.", es: "Aún no hay combinaciones. Abre con 30 puntos o más." })}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {liveState.table.map((meld, idx) => (
                    <div key={idx} className="flex flex-wrap gap-1 rounded border border-border bg-background px-1.5 py-1">
                      {meld.map((tile: LiveRummyTile) => (
                        <span key={tile.id} className="rounded bg-muted px-1.5 py-0.5 font-mono font-bold text-foreground">
                          {formatLiveTileLabel(tile)}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="mb-1 font-medium text-muted-foreground">
                {pickText(loc, { ko: `내 패 (${liveState.racks[liveSeatId]?.length ?? 0}장${liveState.opened[liveSeatId] ? " · 등록 완료" : " · 첫 등록 30점 필요"})`, en: `Your Rack (${liveState.racks[liveSeatId]?.length ?? 0})`, ja: `手持ち（${liveState.racks[liveSeatId]?.length ?? 0}）`, zh: `我的牌架（${liveState.racks[liveSeatId]?.length ?? 0}）`, fr: `Votre chevalet (${liveState.racks[liveSeatId]?.length ?? 0})`, es: `Tu atril (${liveState.racks[liveSeatId]?.length ?? 0})` })}
              </p>
              <div className="flex flex-wrap gap-1">
                {sortLiveRack(liveState.racks[liveSeatId] ?? []).map((tile) => {
                  const isPicked = liveSelectedIds.includes(tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => handleToggleLiveTile(tile.id)}
                      aria-pressed={isPicked}
                      className={`rounded border px-2 py-1 font-mono font-bold transition ${
                        isPicked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {formatLiveTileLabel(tile)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {playing && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground" role="status" aria-live="polite">
              <img src={TILE_RUMMY_UI_SPRITES.hourglass} alt="" className="size-4 object-contain" />
              {!game && t.preparing}
              {game && game.status === "over" && (outcome === "w" ? t.win : outcome === "l" ? t.loss : t.drawGame)}
              {game && game.status === "playing" && game.turn === 0 && t.yourTurn}
              {game && game.status === "playing" && game.turn !== 0 && (paused ? t.pause : `${t.rivalTurn(seatName(game.turn))} · ${t.thinking}`)}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPaused((value) => !value)} aria-pressed={paused} aria-label={paused ? t.resume : t.pause} className={`${CONTROL} inline-flex min-w-11 items-center justify-center border-border bg-card text-muted-foreground`}>
                {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
              </button>
              <button type="button" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? portalLabels.unmute : portalLabels.mute} title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`} className={`${CONTROL} inline-flex min-w-11 items-center justify-center border-border bg-card text-muted-foreground`}>
                {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
              <button type="button" onClick={togglePortal} aria-pressed={isImmersive} aria-label={isImmersive ? portalLabels.exit : portalLabels.enter} title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`} className={`${CONTROL} inline-flex min-w-11 items-center justify-center border-border bg-card text-muted-foreground`}>
                {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            </div>
          </div>
        )}

        {playing && (
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
            {game?.mode === "daily" && game.dateKey && <span>{t.dailyNote(game.dateKey)}</span>}
            {record && <span>{t.record} {record.w}–{record.l}–{record.d}</span>}
            {best && <span>{t.best(best.value)}</span>}
            {game && playedLeague !== null && TILE_RUMMY_LEAGUE[playedLeague]?.turnLimit !== undefined && (
              <span data-tile-league-turns className={ownTurns(game.turnCount, game.seats) > (TILE_RUMMY_LEAGUE[playedLeague].turnLimit ?? 0) ? "text-destructive" : "text-primary"}>
                {lu.turns(ownTurns(game.turnCount, game.seats), TILE_RUMMY_LEAGUE[playedLeague].turnLimit ?? 0)}
              </span>
            )}
            {game && !game.opened[0] && game.status === "playing" && <span>{t.firstNeed(openingPoints, firstNeed)}</span>}
            {game && game.opened[0] && ourTurn && <span>{t.laid(openingPoints)}</span>}
            {augment && <span className="rounded-full border border-primary px-2 py-0.5 text-primary">{m.augments[augment].name}</span>}
            {chaos && <span className="rounded-full border border-destructive px-2 py-0.5 text-destructive">{m.chaos[chaos].name}</span>}
            {peekTile && <span>{m.peek(labelFor(peekTile))}</span>}
          </div>
        )}

        <div className="relative">
          {phase === "title" && (
            // The title shows a still of the felt, not the live table: starting Pixi (WebGL
            // context, shader compile, texture upload) behind a panel nobody plays on cost
            // ~1.3 s of main thread on software GL. The table starts when the player enters.
            <img
              src={TILE_RUMMY_SPRITES.felt}
              alt=""
              aria-hidden="true"
              data-tile-poster
              className="absolute inset-0 h-full w-full rounded-2xl object-cover"
            />
          )}
          {game && phase !== "title" && (
            <div>
              <TileRummyCanvas
                table={shownTable}
                loose={loose}
                hand={hand}
                selected={selected}
                hinted={hinted}
                rivals={rivalsView}
                turn={game.turn}
                playing={playing && game.status === "playing" && !paused}
                poolCount={game.pool.length}
                peek={peekTile}
                theme={theme}
                reducedMotion={reducedMotion}
                minHeight={phase === "play" ? Math.round(availableViewport * 0.7) : 0}
                interactive={canAct}
                tableLocked={!game.opened[0]}
                actorSeat={actorSeat}
                fx={fx}
                labels={{ table: t.table, hand: t.hand, loose: t.loose, newLine: m.newLine, pool: t.pool(game.pool.length), rival: (n) => t.rival(n) }}
                canDrop={canDrop}
                onTap={onTap}
                onDrop={onDrop}
                onPile={draw}
              />
            </div>
          )}

          {phase === "title" && (
            <div className={TITLE_PANEL}>
              <img
                src={TILE_RUMMY_SPRITES.keyart}
                alt={t.title}
                className="w-full max-w-sm max-h-36 rounded-2xl object-cover object-center shadow-xl border border-border/40"
              />
              <p className="text-xs font-bold uppercase tracking-widest text-primary">{m.titleLabel} · {m.titles[tier]}</p>
              <h2 className="text-2xl font-black text-foreground">{t.title}</h2>
              <p className="max-w-xs line-clamp-2 text-sm text-muted-foreground">{m.tagline}</p>
              <button
                type="button"
                onClick={enter}
                data-tile-enter
                className="min-h-14 w-full max-w-xs whitespace-nowrap rounded-2xl bg-primary px-8 text-lg font-black text-primary-foreground shadow-lg hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-transform active:scale-95"
              >
                {m.enter}
              </button>
              {resumable && (
                <button
                  type="button"
                  onClick={resume}
                  data-tile-resume
                  className={`${CONTROL} w-full max-w-xs border-border bg-card text-foreground`}
                >
                  {RESUME_LABEL[loc]}
                </button>
              )}
            </div>
          )}

          {phase === "setup" && (
            <div className={OVERLAY} data-tile-setup>
              <p className="text-base font-black text-foreground">{m.tagline}</p>
              <div className="flex flex-wrap justify-center gap-2" role="group" aria-label={t.match}>
                <button type="button" onClick={() => setSetup((current) => ({ ...current, mode: "match" }))} aria-pressed={setup.mode === "match"} className={`${CONTROL} ${setup.mode === "match" ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{t.match}</button>
                <button type="button" data-tile-run onClick={() => setSetup((current) => ({ ...current, mode: "run" }))} aria-pressed={setup.mode === "run"} className={`${CONTROL} ${setup.mode === "run" ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{t.runMode}</button>
                <button type="button" data-tile-league-tab onClick={() => setSetup((current) => ({ ...current, mode: "league" }))} aria-pressed={setup.mode === "league"} className={`${CONTROL} ${setup.mode === "league" ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{lc.tab}</button>
                <button type="button" onClick={() => setSetup((current) => ({ ...current, mode: "daily" }))} aria-pressed={setup.mode === "daily"} className={`${CONTROL} ${setup.mode === "daily" ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{t.daily}</button>
              </div>
              {setup.mode === "league" ? (
                <div className="w-full max-w-sm space-y-1" data-tile-league>
                  <p className="text-xs font-black text-foreground">{lc.title}</p>
                  <div className="max-h-28 overflow-y-auto">
                    <StageBar count={TILE_RUMMY_LEAGUE_COUNT} current={leagueIndex} cleared={leagueCleared} locale={loc} onSelect={selectLeague} />
                  </div>
                  {leagueTable && (
                    <div className="space-y-0.5" data-tile-league-stage>
                      <p className="text-sm font-black text-foreground">{leagueIndex + 1}. {pick6(LEAGUE_STAGE_NAMES[leagueTable.name], loc)} <span className="font-bold text-primary">· {pick6(LEAGUE_CHAPTERS[leagueTable.chapter].name, loc)}</span></p>
                      <p className="text-xs text-muted-foreground">{pick6(LEAGUE_CHAPTERS[leagueTable.chapter].rule, loc)}</p>
                      <p className="text-xs text-muted-foreground">
                        {lc.table(leagueTable.opponents)} · {leagueTable.level === 1 ? t.level1 : leagueTable.level === 2 ? t.level2 : t.level3}
                        {leagueTable.variant.poolLimit !== undefined && ` · ${lu.pool(leagueTable.variant.poolLimit)}`}
                        {leagueTable.variant.firstMeld !== undefined && ` · ${lu.opener(leagueTable.variant.firstMeld)}`}
                        {leagueTable.turnLimit !== undefined && ` · ${lu.turns(0, leagueTable.turnLimit)}`}
                      </p>
                    </div>
                  )}
                </div>
              ) : setup.mode !== "daily" ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <div className="inline-flex gap-1" role="group" aria-label={t.opponents}>
                    {([1, 2, 3] as OpponentCount[]).map((n) => (
                      <button key={n} type="button" onClick={() => setSetup((current) => ({ ...current, opponents: n }))} aria-pressed={setup.opponents === n} aria-label={`${t.opponents} ${n}`} className={`${CONTROL} min-w-11 ${setup.opponents === n ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>{n}</button>
                    ))}
                  </div>
                  <div className="inline-flex gap-1" role="group" aria-label={t.level}>
                    {([1, 2, 3] as AiLevel[]).map((level) => (
                      <button key={level} type="button" onClick={() => setSetup((current) => ({ ...current, level }))} aria-pressed={setup.level === level} className={`${CONTROL} ${setup.level === level ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>
                        {level === 1 ? t.level1 : level === 2 ? t.level2 : t.level3}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="max-w-xs text-xs text-muted-foreground">{t.dailyNote(kstDateKey())}</p>
              )}
              <div className="flex flex-wrap justify-center gap-1" role="group" aria-label={m.theme}>
                {THEMES.map((option) => {
                  const locked = wins < THEME_UNLOCK[option];
                  return (
                    <button key={option} type="button" onClick={() => chooseTheme(option)} disabled={locked} aria-pressed={theme === option} title={locked ? m.themeLocked(THEME_UNLOCK[option]) : undefined} className={`${CONTROL} inline-flex items-center gap-1 ${theme === option ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>
                      {locked && <Lock className="size-3" aria-hidden="true" />}
                      {m.themes[option]}
                      {locked && <span className="sr-only">{m.themeLocked(THEME_UNLOCK[option])}</span>}
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={startSetup} className="min-h-14 whitespace-nowrap rounded-2xl bg-primary px-8 text-lg font-black text-primary-foreground">{m.start}</button>
              {record && <p className="text-xs font-bold text-muted-foreground">{t.record} {record.w}–{record.l}–{record.d}{nextStep !== undefined ? ` · ${m.nextTitle(nextStep - wins)}` : ""}</p>}
              <button type="button" onClick={toTitle} className={`${CONTROL} border-border bg-card text-foreground`}>{m.exit}</button>
            </div>
          )}

          {phase === "augment" && (
            <div className={OVERLAY}>
              <p className="text-base font-black text-foreground">{m.pickAugment}</p>
              <div className="grid w-full max-w-md gap-3">
                {offers.map((id) => {
                  const tierName = tierOf(id);
                  const frame = tierName === "silver" ? TILE_RUMMY_SPRITES.frames.silver : tierName === "gold" ? TILE_RUMMY_SPRITES.frames.gold : TILE_RUMMY_SPRITES.frames.prism;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => pickAugment(id)}
                      className="relative min-h-16 rounded-2xl border-2 border-primary/60 bg-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 overflow-hidden flex items-center gap-3 transition-transform hover:scale-105 active:scale-95"
                    >
                      <img src={frame} alt="" className="h-12 w-9 rounded-lg object-contain" />
                      <div className="flex-1">
                        <span className="block text-sm font-black text-foreground">{m.augments[id].name}</span>
                        <span className="block text-xs text-muted-foreground">{m.augments[id].desc}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {phase === "countdown" && count !== null && (
            <div className={OVERLAY} aria-live="assertive">
              <p className="text-7xl font-black text-primary">{count > 0 ? count : m.go}</p>
            </div>
          )}

          {playing && chaosFlash && chaos && (
            <div className="pointer-events-none absolute inset-x-0 top-1/4 z-10 mx-auto w-fit rounded-2xl border-2 border-destructive bg-card px-6 py-4 text-center shadow-xl" role="status">
              <p className="text-2xl font-black text-destructive">{m.chaosBanner}</p>
              <p className="text-sm font-bold text-foreground">{m.chaos[chaos].name}</p>
              <p className="text-xs text-muted-foreground">{m.chaos[chaos].desc}</p>
            </div>
          )}

          {playing && paused && !over && (
            <div className={OVERLAY}>
              <p className="text-2xl font-black text-foreground">{t.pause}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => setPaused(false)} className={PRIMARY}>{t.resume}</button>
                <button type="button" onClick={() => { setPaused(false); startSetup(); }} className={`${CONTROL} border-border bg-card text-foreground`}>{m.restart}</button>
                <button type="button" onClick={toTitle} className={`${CONTROL} border-border bg-card text-foreground`}>{m.exit}</button>
                <button type="button" onClick={toggleMute} aria-pressed={muted} className={`${CONTROL} border-border bg-card text-foreground`}>{muted ? portalLabels.unmute : portalLabels.mute}</button>
                <button type="button" data-tile-haptics onClick={() => setHapticsOn((value) => { const next = !value; writeHapticsEnabled(next); haptics.setEnabled(next); return next; })} aria-pressed={hapticsOn} className={`${CONTROL} border-border bg-card text-foreground`}>{t.haptic}</button>
              </div>
            </div>
          )}

          {over && game && (
            <div className={OVERLAY} data-tile-result={outcome ?? "d"}>
              {outcome === "w" ? (
                <img src={TILE_RUMMY_UI_SPRITES.trophy} alt="" className="size-16 object-contain drop-shadow-md" />
              ) : (
                // A loss or draw keeps the rack you were left holding, dimmed: no trophy.
                <img src={TILE_RUMMY_UI_SPRITES.rack} alt="" className="size-12 object-contain opacity-60 grayscale" />
              )}
              <p className={`text-4xl font-black ${outcome === "w" ? "text-primary" : "text-muted-foreground"}`}>{outcome === "w" ? t.win : outcome === "l" ? t.loss : t.drawGame}</p>
              <p className="text-3xl tracking-widest text-primary" aria-label={m.stars(stars)}>{"★".repeat(stars)}{"☆".repeat(3 - stars)}</p>
              {newBest && <p className="text-sm font-black text-primary">{m.newBest}</p>}
              {playedLeague !== null && (
                <div className="flex flex-col items-center gap-2" data-tile-league-result>
                  <p className="text-sm font-black text-primary">{TILE_RUMMY_LEAGUE[playedLeague] && isLeagueCleared(TILE_RUMMY_LEAGUE[playedLeague], outcome, game.turnCount, game.seats) ? lc.cleared : outcome === "w" && TILE_RUMMY_LEAGUE[playedLeague]?.turnLimit !== undefined ? lu.overLimit(TILE_RUMMY_LEAGUE[playedLeague].turnLimit ?? 0) : lc.notYet}</p>
                  {TILE_RUMMY_LEAGUE[playedLeague] && isLeagueCleared(TILE_RUMMY_LEAGUE[playedLeague], outcome, game.turnCount, game.seats) && (
                    <button
                      type="button"
                      onClick={() => startLeague(playedLeague + 1 < TILE_RUMMY_LEAGUE_COUNT ? playedLeague + 1 : nextOpenStage(leagueCleared, TILE_RUMMY_LEAGUE_COUNT))}
                      className={PRIMARY}
                    >
                      {playedLeague + 1 < TILE_RUMMY_LEAGUE_COUNT ? lc.next : finaleLabel(loc)}
                    </button>
                  )}
                </div>
              )}
              <ul className="text-xs text-muted-foreground">
                {game.hands.map((seat, index) => (
                  <li key={index}>{seatName(index)} · {t.penalty(handPenalty(seat))}</li>
                ))}
              </ul>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => startSetup()} className={PRIMARY}>{m.restart}</button>
                <button
                  type="button"
                  onClick={() => void handleShareCard()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary/50 bg-primary/20 px-4 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary/30 active:scale-95"
                >
                  <Share2 className="size-4" />
                  <span>{shareCardLabel(loc, shareCardCopied)}</span>
                </button>
                <button type="button" onClick={() => void share()} className={`${CONTROL} border-border bg-card text-foreground`}>{t.share}</button>
                <button type="button" onClick={toTitle} className={`${CONTROL} border-border bg-card text-foreground`}>{m.exit}</button>
              </div>
              {message && <p className="text-xs font-medium text-foreground" role="status">{message}</p>}
              {notice === "copyFailed" && shareText && <pre className="whitespace-pre-wrap text-left text-xs text-foreground">{shareText}</pre>}
            </div>
          )}
        </div>

        {playing && !over && (
          <>
            {message && <p className="mt-2 text-sm font-medium text-foreground" role="status">{message}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" data-tile-group onClick={() => lay("group")} disabled={!canAct || !groupMeld} className={`${CONTROL} border-border bg-card text-foreground`}>{t.group}{meldPoints(groupMeld) !== null ? ` · ${t.points(meldPoints(groupMeld) ?? 0)}` : ""}</button>
              <button type="button" data-tile-run onClick={() => lay("run")} disabled={!canAct || !runMeld} className={`${CONTROL} border-border bg-card text-foreground`}>{t.run}{meldPoints(runMeld) !== null ? ` · ${t.points(meldPoints(runMeld) ?? 0)}` : ""}</button>
              <button type="button" onClick={() => { if (game) { setDraft(freshDraft(game)); setSelected([]); setNotice(null); setCombo(0); sfx("tap"); } }} disabled={!canAct} className={`${CONTROL} border-border bg-card text-foreground`}>{t.clear}</button>
              <button type="button" onClick={draw} disabled={!canAct} className={`${CONTROL} border-border bg-card text-foreground`}>{game?.pool.length === 0 ? t.pass : t.drawTile}</button>
              <button type="button" onClick={play} disabled={!canAct} className={PRIMARY}>{t.play}</button>
              <button
                type="button"
                onClick={() => {
                  setSortMode((prev) => (prev === "color" ? "value" : "color"));
                  sfx("tap");
                }}
                className={`${CONTROL} inline-flex items-center gap-1.5 border-border bg-card text-foreground`}
                title={sortMode === "color" ? "777 그룹 정렬" : "789 연속 정렬"}
              >
                <img src={sortMode === "color" ? TILE_RUMMY_UI_SPRITES.rack : TILE_RUMMY_UI_SPRITES.joker} alt="" className="size-4 object-contain" />
                {sortMode === "color" ? "789" : "777"}
              </button>
              {augment === "mulligan" && !mulliganUsed && game?.turnCount === 0 && (
                <button type="button" onClick={mulligan} disabled={!canAct} className={`${CONTROL} border-primary bg-primary/10 text-primary`}>{m.mulligan}</button>
              )}
            </div>
          </>
        )}

        {playing && (
          <details className="mt-3 text-xs text-muted-foreground">
            <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 font-bold text-foreground">
              <HelpCircle className="size-4" aria-hidden="true" />
              {m.rules}
            </summary>
            <p className="leading-5">{m.dragHint}</p>
            <p className="mt-1 leading-5">{t.hint}</p>
          </details>
        )}

        {playing && game && (
          <div className="sr-only focus-within:not-sr-only focus-within:mt-4 focus-within:block">
            <p className="mb-2 text-sm font-bold text-foreground">{m.controls}</p>
            <ul className="mb-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
              {game.hands.map((seat, index) => (
                <li key={index}>
                  {seatName(index)} · {t.tiles(index === 0 && ourTurn ? hand.length : seat.length)} · {game.opened[index] ? t.opened : t.closed}
                </li>
              ))}
            </ul>
            <section aria-label={t.table} className="mb-4 space-y-3">
              {shownTable.map((meld, meldIndex) => {
                const check = validateMeld(meld);
                return (
                  <div key={meldKey(meld)} className="rounded-xl border border-border bg-muted/40 p-2">
                    <p className="mb-2 text-xs font-bold text-muted-foreground">
                      {check.ok ? (check.shape === "group" ? t.group : t.run) : t.table}
                      {check.ok ? ` · ${t.points(check.points)}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {meld.tiles.map((tile) => (
                        <TileFace key={tile.id} tile={tile} label={labelFor(tile)} pressed={false} disabled={!canAct || !game.opened[0]} onClick={() => lift(meldIndex, tile.id)} />
                      ))}
                    </div>
                    {canAct && selected.length === 1 && (game.opened[0] || isNewMeld(game, meld)) && (
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => extend(meldIndex, "start")} className={`${CONTROL} border-border bg-card text-foreground`}>{t.front}</button>
                        <button type="button" onClick={() => extend(meldIndex, "end")} className={`${CONTROL} border-border bg-card text-foreground`}>{t.back}</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
            {ourTurn && loose.length > 0 && (
              <section aria-label={t.loose} className="mb-4 flex flex-wrap gap-2">
                {loose.map((tile) => (
                  <TileFace key={tile.id} tile={tile} label={labelFor(tile)} pressed={selected.includes(tile.id)} disabled={!canAct} onClick={() => toggle(tile.id)} />
                ))}
              </section>
            )}
            <section aria-label={t.hand} className="mb-4 flex flex-wrap gap-2">
              {hand.map((tile) => (
                <TileFace key={tile.id} tile={tile} label={labelFor(tile)} pressed={selected.includes(tile.id)} disabled={!canAct} onClick={() => toggle(tile.id)} />
              ))}
            </section>
          </div>
        )}
      </GameContainer>
    </div>
  );
}
