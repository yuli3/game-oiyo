import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Dices, Lightbulb, Maximize2, Minimize2, Share2, Undo2, Volume2, VolumeX } from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { getDailyStreak, getRecord, recordDailyWin, recordResult, type GameRecord } from '../../lib/games/records';
import { recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { previousDayKey, todayKey } from '../../lib/games/daily';
import { createShareCardCanvas, copyOrDownloadShareCard, type ShareCardOutcome } from '../../lib/games/share-card';
import { shareCardSavedLabel } from '../../lib/games/share-labels';
import { createHaptics, readHapticsEnabled, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import {
  FREECELL_SUITS,
  autoCollectSafeFoundationMoves,
  findSafeFoundationMove,
  getSourceCards,
  isFreeCellWon,
  moveFreeCellCards,
  type FreeCellCard,
  type FreeCellDestination,
  type FreeCellMoveResult,
  type FreeCellSource,
  type FreeCellState,
} from '../../lib/games/freecell';
import { clearFreeCellSaveV2, loadFreeCellSaveV2, storeFreeCellSaveV2 } from '../../lib/games/freecell-save';
import { FREECELL_MAX_DEAL, createNumberedFreeCellDeal, dailyFreeCellDeal, isValidFreeCellDeal, randomFreeCellDeal } from '../../lib/games/freecell-deals';
import { loadFreeCellProgress, recordFreeCellWin, storeFreeCellProgress } from '../../lib/games/freecell-progress';
import { createFreeCellSfx, type FreeCellSfx } from '../../lib/games/freecell-sfx';
import { FREECELL_SOLVER_BUDGET, type FreeCellSolvePurpose, type FreeCellSolveRequest, type FreeCellSolveResponse } from '../../lib/games/freecell-solver-protocol';
import {
  freeCellHasNoMoves,
  freeCellRunStart,
  freeCellSmartMove,
  freeCellTryMove,
  slotToDestination,
  slotToSource,
  type FreeCellPlannedMove,
  type FreeCellSlot,
} from '../../lib/games/freecell-table';
import FreeCellTableCanvas from './FreeCellTableCanvas';

type Locale = 'ko' | 'en' | 'ja' | 'zh' | 'fr' | 'es';

type Copy = {
  title: string; tagline: string; deal: string; daily: string; random: string; go: string; dealNumber: string;
  undo: string; hint: string; newDeal: string; moves: string; time: string; record: string;
  proven: string; checking: string; unproven: string; start: string; startHow: string;
  won: string; wonSub: string; best: string; firstWin: string; newBest: string; streak: string;
  stuck: string; lost: string; keepLooking: string; stuckSub: string; deadEnd: string; retry: string; share: string; copied: string;
  noHint: string; hintText: string; invalid: string; dealsWon: (n: number) => string; untimed: string;
  freeArea: string; foundationArea: string; tableauArea: string; tableLabel: string;
  emptyCell: (i: number) => string; cellCard: (i: number, card: string) => string;
  foundation: (suit: string, n: number) => string; column: (i: number, n: number, top: string, run: number) => string;
  emptyColumn: (i: number) => string; selected: (n: number) => string; keyboardHelp: string;
  suits: [string, string, string, string]; values: Record<string, string>;
  where: Record<FreeCellDestination['type'], string>;
};

const VALUES_EN = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '프리셀', tagline: '번호가 붙은 딜, 모두 풀 수 있는지 미리 확인해요', deal: '딜', daily: '오늘의 딜', random: '무작위 딜', go: '이 딜 하기', dealNumber: '딜 번호 (1–1,000,000)',
    undo: '되돌리기', hint: '힌트', newDeal: '새 딜', moves: '이동', time: '시간', record: '전적',
    proven: '풀 수 있는 딜', checking: '확인 중…', unproven: '확인 못 함', start: '카드를 눌러 옮기세요', startHow: '한 번 누르면 갈 수 있는 곳으로, 끌면 원하는 곳으로 가요',
    won: '모든 무늬를 완성했어요!', wonSub: '딜 #{n} 클리어', best: '이 딜 최고 기록', firstWin: '이 딜을 처음 깼어요', newBest: '최고 기록 경신!', streak: '오늘의 딜 연속 {n}일',
    stuck: '더 옮길 카드가 없어요', lost: '이 판은 더 이상 이길 수 없어요', keepLooking: '계속 보기', stuckSub: '되돌려서 다른 길을 찾아보세요', deadEnd: '이 상태로는 더 이상 이길 수 없어요. 되돌려 보세요.', retry: '같은 딜 다시', share: '결과 카드 공유', copied: '카드를 복사했어요',
    noHint: '지금은 힌트를 찾지 못했어요', hintText: '{card} → {where}', invalid: '이 카드는 지금 갈 곳이 없어요', dealsWon: (n) => `깬 딜 ${n}개`, untimed: '이전 버전에서 이어진 판이라 시간 기록은 남지 않아요.',
    freeArea: '프리셀', foundationArea: '기초 더미', tableauArea: '게임 열', tableLabel: '프리셀 테이블',
    emptyCell: (i) => `빈 프리셀 ${i}`, cellCard: (i, c) => `프리셀 ${i}: ${c}`, foundation: (s, n) => `${s} 기초 더미, ${n}장`, column: (i, n, top, run) => `${i}열, ${n}장, 맨 위 ${top}${run > 1 ? `, ${run}장 묶음` : ''}`,
    emptyColumn: (i) => `빈 ${i}열`, selected: (n) => `${n}장 선택. 옮길 곳을 고르세요.`, keyboardHelp: '화살표로 이동, Enter로 고르고 놓기, U 되돌리기, H 힌트',
    suits: ['하트', '다이아몬드', '클럽', '스페이드'], values: {},
    where: { foundation: '기초 더미', free: '프리셀', tableau: '열' },
  },
  en: {
    title: 'FreeCell', tagline: 'Numbered deals, each checked as winnable', deal: 'Deal', daily: "Today's deal", random: 'Random deal', go: 'Play this deal', dealNumber: 'Deal number (1–1,000,000)',
    undo: 'Undo', hint: 'Hint', newDeal: 'New deal', moves: 'Moves', time: 'Time', record: 'Record',
    proven: 'Winnable deal', checking: 'Checking…', unproven: 'Not checked', start: 'Tap a card to move it', startHow: 'One tap sends it where it can go; drag to put it anywhere',
    won: 'All four suits are home!', wonSub: 'Deal #{n} cleared', best: 'Best on this deal', firstWin: 'First win on this deal', newBest: 'New best!', streak: "Today's deal: {n}-day streak",
    stuck: 'No moves left', lost: 'This deal can no longer be won', keepLooking: 'Keep looking', stuckSub: 'Undo and look for another way', deadEnd: 'This position can no longer be won. Try undoing.', retry: 'Retry this deal', share: 'Share result card', copied: 'Card copied',
    noHint: 'No hint found right now', hintText: '{card} → {where}', invalid: 'This card has nowhere to go right now', dealsWon: (n) => `${n} deal${n === 1 ? '' : 's'} won`, untimed: 'This game continued from an older version, so no time record is kept.',
    freeArea: 'Free cells', foundationArea: 'Foundations', tableauArea: 'Tableau', tableLabel: 'FreeCell table',
    emptyCell: (i) => `Empty free cell ${i}`, cellCard: (i, c) => `Free cell ${i}: ${c}`, foundation: (s, n) => `${s} foundation, ${n} card${n === 1 ? '' : 's'}`, column: (i, n, top, run) => `Column ${i}, ${n} card${n === 1 ? '' : 's'}, top ${top}${run > 1 ? `, run of ${run}` : ''}`,
    emptyColumn: (i) => `Empty column ${i}`, selected: (n) => `${n} card${n === 1 ? '' : 's'} selected. Choose where to move.`, keyboardHelp: 'Arrows to move, Enter to pick up and place, U undo, H hint',
    suits: ['Hearts', 'Diamonds', 'Clubs', 'Spades'], values: VALUES_EN,
    where: { foundation: 'foundation', free: 'free cell', tableau: 'column' },
  },
  ja: {
    title: 'フリーセル', tagline: '番号付きの配り、すべて解けるか事前に確認', deal: '配り', daily: '今日の配り', random: 'ランダム', go: 'この配りで遊ぶ', dealNumber: '配り番号 (1–1,000,000)',
    undo: '戻す', hint: 'ヒント', newDeal: '新しい配り', moves: '手数', time: '時間', record: '戦績',
    proven: '解ける配り', checking: '確認中…', unproven: '未確認', start: 'カードをタップして移動', startHow: 'タップで行ける場所へ、ドラッグで好きな場所へ',
    won: '4つのスートが完成しました！', wonSub: '配り #{n} クリア', best: 'この配りのベスト', firstWin: 'この配りを初クリア', newBest: 'ベスト更新！', streak: '今日の配り {n}日連続',
    stuck: '動かせるカードがありません', lost: 'この局面からはもう勝てません', keepLooking: '盤面を見る', stuckSub: '戻して別の道を探しましょう', deadEnd: 'この局面からはもう勝てません。戻してみましょう。', retry: '同じ配りで再挑戦', share: '結果カードを共有', copied: 'カードをコピーしました',
    noHint: '今はヒントが見つかりません', hintText: '{card} → {where}', invalid: 'このカードは今は動かせる場所がありません', dealsWon: (n) => `クリアした配り ${n}`, untimed: '旧バージョンから続いた盤面のため、時間記録は残りません。',
    freeArea: 'フリーセル', foundationArea: '組札', tableauArea: '場札', tableLabel: 'フリーセルのテーブル',
    emptyCell: (i) => `空のフリーセル ${i}`, cellCard: (i, c) => `フリーセル ${i}: ${c}`, foundation: (s, n) => `${s}の組札、${n}枚`, column: (i, n, top, run) => `${i}列目、${n}枚、一番上 ${top}${run > 1 ? `、${run}枚の列` : ''}`,
    emptyColumn: (i) => `空の${i}列目`, selected: (n) => `${n}枚を選択中。移動先を選んでください。`, keyboardHelp: '矢印で移動、Enterで選んで置く、Uで戻す、Hでヒント',
    suits: ['ハート', 'ダイヤ', 'クラブ', 'スペード'], values: {},
    where: { foundation: '組札', free: 'フリーセル', tableau: '列' },
  },
  zh: {
    title: '空当接龙', tagline: '编号牌局，开局前已确认可解', deal: '牌局', daily: '今日牌局', random: '随机牌局', go: '玩这一局', dealNumber: '牌局编号 (1–1,000,000)',
    undo: '撤销', hint: '提示', newDeal: '新牌局', moves: '步数', time: '时间', record: '战绩',
    proven: '可解牌局', checking: '确认中…', unproven: '未确认', start: '点击纸牌即可移动', startHow: '点一下移到可去的位置，拖动可放到任意位置',
    won: '四种花色全部完成！', wonSub: '牌局 #{n} 通关', best: '本局最佳', firstWin: '首次通关本局', newBest: '刷新最佳！', streak: '今日牌局连续 {n} 天',
    stuck: '没有可移动的牌了', lost: '这一局已无法获胜', keepLooking: '继续查看', stuckSub: '撤销后换一条路试试', deadEnd: '当前局面已无法获胜，试试撤销。', retry: '重玩本局', share: '分享结果卡', copied: '已复制卡片',
    noHint: '暂时没有找到提示', hintText: '{card} → {where}', invalid: '这张牌现在无处可去', dealsWon: (n) => `已通关 ${n} 局`, untimed: '此局从旧版本延续，因此不保留时间记录。',
    freeArea: '自由单元', foundationArea: '基础牌堆', tableauArea: '游戏牌列', tableLabel: '空当接龙牌桌',
    emptyCell: (i) => `空的自由单元 ${i}`, cellCard: (i, c) => `自由单元 ${i}：${c}`, foundation: (s, n) => `${s}基础牌堆，${n} 张`, column: (i, n, top, run) => `第 ${i} 列，${n} 张，顶部 ${top}${run > 1 ? `，${run} 张牌组` : ''}`,
    emptyColumn: (i) => `空的第 ${i} 列`, selected: (n) => `已选择 ${n} 张牌，请选择目的地。`, keyboardHelp: '方向键移动，Enter 拿起和放下，U 撤销，H 提示',
    suits: ['红桃', '方块', '梅花', '黑桃'], values: {},
    where: { foundation: '基础牌堆', free: '自由单元', tableau: '列' },
  },
  fr: {
    title: 'FreeCell', tagline: 'Des donnes numérotées, toutes vérifiées gagnables', deal: 'Donne', daily: 'Donne du jour', random: 'Donne au hasard', go: 'Jouer cette donne', dealNumber: 'Numéro de donne (1–1 000 000)',
    undo: 'Annuler', hint: 'Indice', newDeal: 'Nouvelle donne', moves: 'Coups', time: 'Temps', record: 'Bilan',
    proven: 'Donne gagnable', checking: 'Vérification…', unproven: 'Non vérifiée', start: 'Touchez une carte pour la déplacer', startHow: 'Un toucher l’envoie où elle peut aller ; glissez pour la poser ailleurs',
    won: 'Les quatre couleurs sont complètes !', wonSub: 'Donne n° {n} réussie', best: 'Meilleur sur cette donne', firstWin: 'Première victoire sur cette donne', newBest: 'Nouveau record !', streak: 'Donne du jour : {n} jours d’affilée',
    stuck: 'Plus aucun coup possible', lost: 'Cette donne ne peut plus être gagnée', keepLooking: 'Continuer à regarder', stuckSub: 'Annulez et cherchez une autre voie', deadEnd: 'Cette position ne peut plus être gagnée. Essayez d’annuler.', retry: 'Rejouer cette donne', share: 'Partager la carte', copied: 'Carte copiée',
    noHint: 'Aucun indice trouvé pour l’instant', hintText: '{card} → {where}', invalid: 'Cette carte ne peut aller nulle part pour l’instant', dealsWon: (n) => `${n} donne${n > 1 ? 's' : ''} réussie${n > 1 ? 's' : ''}`, untimed: 'Partie reprise d’une ancienne version : aucun temps n’est enregistré.',
    freeArea: 'Cellules libres', foundationArea: 'Fondations', tableauArea: 'Tableau', tableLabel: 'Table de FreeCell',
    emptyCell: (i) => `Cellule libre vide ${i}`, cellCard: (i, c) => `Cellule libre ${i} : ${c}`, foundation: (s, n) => `Fondation ${s}, ${n} carte${n > 1 ? 's' : ''}`, column: (i, n, top, run) => `Colonne ${i}, ${n} carte${n > 1 ? 's' : ''}, dessus ${top}${run > 1 ? `, suite de ${run}` : ''}`,
    emptyColumn: (i) => `Colonne vide ${i}`, selected: (n) => `${n} carte${n > 1 ? 's' : ''} sélectionnée${n > 1 ? 's' : ''}. Choisissez la destination.`, keyboardHelp: 'Flèches pour se déplacer, Entrée pour prendre et poser, U annuler, H indice',
    suits: ['Cœurs', 'Carreaux', 'Trèfles', 'Piques'], values: { A: 'As', J: 'Valet', Q: 'Dame', K: 'Roi' },
    where: { foundation: 'fondation', free: 'cellule libre', tableau: 'colonne' },
  },
  es: {
    title: 'FreeCell', tagline: 'Repartos numerados, todos comprobados como ganables', deal: 'Reparto', daily: 'Reparto del día', random: 'Reparto al azar', go: 'Jugar este reparto', dealNumber: 'Número de reparto (1–1.000.000)',
    undo: 'Deshacer', hint: 'Pista', newDeal: 'Nuevo reparto', moves: 'Jugadas', time: 'Tiempo', record: 'Historial',
    proven: 'Reparto ganable', checking: 'Comprobando…', unproven: 'Sin comprobar', start: 'Toca una carta para moverla', startHow: 'Un toque la lleva adonde puede ir; arrástrala para dejarla donde quieras',
    won: '¡Los cuatro palos están completos!', wonSub: 'Reparto n.º {n} superado', best: 'Mejor en este reparto', firstWin: 'Primera victoria en este reparto', newBest: '¡Nuevo récord!', streak: 'Reparto del día: racha de {n} días',
    stuck: 'No quedan movimientos', lost: 'Esta partida ya no se puede ganar', keepLooking: 'Seguir mirando', stuckSub: 'Deshaz y busca otro camino', deadEnd: 'Esta posición ya no se puede ganar. Prueba a deshacer.', retry: 'Repetir este reparto', share: 'Compartir tarjeta', copied: 'Tarjeta copiada',
    noHint: 'No hay pista por ahora', hintText: '{card} → {where}', invalid: 'Esta carta no tiene adónde ir ahora', dealsWon: (n) => `${n} reparto${n === 1 ? '' : 's'} superado${n === 1 ? '' : 's'}`, untimed: 'Esta partida continuó de una versión anterior, así que no se guarda el tiempo.',
    freeArea: 'Celdas libres', foundationArea: 'Bases', tableauArea: 'Tablero', tableLabel: 'Mesa de FreeCell',
    emptyCell: (i) => `Celda libre vacía ${i}`, cellCard: (i, c) => `Celda libre ${i}: ${c}`, foundation: (s, n) => `Base de ${s}, ${n} carta${n === 1 ? '' : 's'}`, column: (i, n, top, run) => `Columna ${i}, ${n} carta${n === 1 ? '' : 's'}, arriba ${top}${run > 1 ? `, secuencia de ${run}` : ''}`,
    emptyColumn: (i) => `Columna vacía ${i}`, selected: (n) => `${n} carta${n === 1 ? '' : 's'} seleccionada${n === 1 ? '' : 's'}. Elige el destino.`, keyboardHelp: 'Flechas para moverte, Intro para coger y dejar, U deshacer, H pista',
    suits: ['Corazones', 'Diamantes', 'Tréboles', 'Picas'], values: { A: 'As', J: 'Jota', Q: 'Reina', K: 'Rey' },
    where: { foundation: 'base', free: 'celda libre', tableau: 'columna' },
  },
};

type FreeCellRefusal = Extract<FreeCellMoveResult, { ok: false }>['reason'];

// Why a move was refused, kept from the previous version of the game.
const REASON:Record<Locale,Record<FreeCellRefusal,string>>={
 ko:{'empty-source':'옮길 카드가 없어요.','invalid-run':'묶음은 색을 번갈아 한 단계씩 내려가야 해요.','occupied-cell':'그 프리셀은 이미 차 있어요.','wrong-foundation':'같은 무늬를 A부터 차례대로 올려야 해요.','blocked-tableau':'한 단계 높고 색이 다른 카드 위에만 놓을 수 있어요.','supermove-limit':'빈 프리셀과 빈 열이 부족해 이 묶음을 한 번에 옮길 수 없어요.','same-pile':'같은 자리로는 옮길 수 없어요.'},
 en:{'empty-source':'There is no card to move.','invalid-run':'The run must descend by one in alternating colors.','occupied-cell':'That free cell is already occupied.','wrong-foundation':'Build the matching suit from Ace upward.','blocked-tableau':'Place it on the next higher rank of the opposite color.','supermove-limit':'There are not enough empty cells and columns to move this run.','same-pile':'It is already in that position.'},
 ja:{'empty-source':'移動するカードがありません。','invalid-run':'列は色を交互に1つずつ降順にします。','occupied-cell':'そのフリーセルは使用中です。','wrong-foundation':'同じスートをAから順に置きます。','blocked-tableau':'色が異なる1つ上の数字の上に置きます。','supermove-limit':'空きセルと空き列が足りず、この列をまとめて移動できません。','same-pile':'同じ場所には移動できません。'},
 zh:{'empty-source':'没有可移动的牌。','invalid-run':'牌组必须红黑交替并逐级递减。','occupied-cell':'该自由单元已被占用。','wrong-foundation':'同花色必须从A开始依次放置。','blocked-tableau':'只能放在异色且大一级的牌上。','supermove-limit':'空单元和空列不足，无法一次移动这组牌。','same-pile':'不能移到原位置。'},
 fr:{'empty-source':'Aucune carte à déplacer.','invalid-run':'La suite doit descendre en alternant les couleurs.','occupied-cell':'Cette cellule libre est occupée.','wrong-foundation':'Construisez la même couleur à partir de l’as.','blocked-tableau':'Placez-la sous la valeur supérieure de couleur opposée.','supermove-limit':'Pas assez de cellules et colonnes vides pour cette suite.','same-pile':'La carte est déjà à cet endroit.'},
 es:{'empty-source':'No hay carta para mover.','invalid-run':'La secuencia debe bajar alternando colores.','occupied-cell':'Esa celda libre está ocupada.','wrong-foundation':'Construye el mismo palo desde el as.','blocked-tableau':'Colócala bajo el rango superior de color opuesto.','supermove-limit':'No hay suficientes celdas y columnas vacías para mover la secuencia.','same-pile':'Ya está en esa posición.'},
};

const AUTO_STEP_MS = 110;
const DEAL_SETTLE_MS = 700;
const RESULT_DELAY_MS = 900;
const SOUND_KEY = 'freecell_sound_muted';

function fmt(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

type DealKind = 'daily' | 'number' | 'random';
type Proof = 'checking' | 'winnable' | 'unknown';

const FreeCell: React.FC<{ locale?: string }> = ({ locale = 'ko' }) => {
  const localeKey: Locale = (locale as Locale) in COPY ? (locale as Locale) : 'en';
  const t = COPY[localeKey];
  const reducedMotion = usePrefersReducedMotion();
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as Locale) || 'ko' });

  // ── Game state ────────────────────────────────────────────────────────────────────────
  const [restored] = useState(loadFreeCellSaveV2);
  const [initialDeal] = useState<number>(() => restored?.deal ?? dailyFreeCellDeal());
  const [deal, setDeal] = useState<number | null>(restored ? restored.deal ?? null : initialDeal);
  const [dealKind, setDealKind] = useState<DealKind>(() => (!restored || restored.deal === dailyFreeCellDeal() ? 'daily' : 'number'));
  const [game, setGame] = useState<FreeCellState>(() => restored?.state ?? createNumberedFreeCellDeal(initialDeal));
  const [history, setHistory] = useState<FreeCellState[]>([]);
  const [moves, setMoves] = useState(restored?.moves ?? 0);
  const [seconds, setSeconds] = useState(restored?.elapsedSeconds ?? 0);
  const [legacyMigrated, setLegacyMigrated] = useState(restored?.legacyMigrated ?? false);
  const [selected, setSelected] = useState<FreeCellSource | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [keyboardFocus, setKeyboardFocus] = useState(8);
  const [hint, setHint] = useState<{ source: FreeCellSource; destination: FreeCellDestination } | null>(null);
  const [note, setNote] = useState<string>('');
  const [proof, setProof] = useState<Proof>('checking');
  const [deadEnd, setDeadEnd] = useState(false);
  const [invalid, setInvalid] = useState<{ source: FreeCellSource | null; serial: number } | null>(null);
  const [dealSerial, setDealSerial] = useState(0);
  const [winSerial, setWinSerial] = useState(0);
  const [resultOpen, setResultOpen] = useState(false);
  const [winInfo, setWinInfo] = useState<{ first: boolean; improved: boolean; best: { moves: number; seconds: number } | null; streak: number | null } | null>(null);
  const [record, setRecord] = useState<GameRecord | null>(() => getRecord('freecell'));
  const [progress, setProgress] = useState(loadFreeCellProgress);
  const [dealInput, setDealInput] = useState('');
  const [shareOutcome, setShareOutcome] = useState<ShareCardOutcome | null>(null);
  const [muted, setMuted] = useState<boolean>(() => {
    try { return window.localStorage.getItem(SOUND_KEY) === 'true'; } catch { return false; }
  });
  const started = moves > 0 || Boolean(restored);
  const timerRunning = moves > 0 || Boolean(restored);
  const isWon = isFreeCellWon(game);
  const stuck = !isWon && freeCellHasNoMoves(game);

  const sfx = useRef<FreeCellSfx | null>(null);
  const haptics = useRef(createHaptics({ enabled: readHapticsEnabled() }));
  const startedAt = useRef<number>(performance.now() - (restored?.elapsedSeconds ?? 0) * 1000);
  const moveMadeRef = useRef(Boolean(restored));
  const wonRef = useRef(false);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const worker = useRef<Worker | null>(null);
  const requestSerial = useRef(0);
  const latestProve = useRef(0);
  const pending = useRef(new Map<number, { purpose: FreeCellSolvePurpose; version: number }>());
  const version = useRef(0);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const haptic = (kind: HapticKind) => haptics.current.fire(kind);

  // ── Sound ─────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    sfx.current = createFreeCellSfx();
    return () => sfx.current?.close();
  }, []);
  useEffect(() => {
    sfx.current?.setMuted(muted);
    try { window.localStorage.setItem(SOUND_KEY, String(muted)); } catch { /* private mode */ }
  }, [muted]);
  useEffect(() => {
    sfx.current?.setAmbience(moves > 0 && !isWon);
  }, [moves, isWon]);

  // ── Solver worker ─────────────────────────────────────────────────────────────────────
  const ask = useCallback((purpose: FreeCellSolvePurpose, state: FreeCellState) => {
    const w = worker.current;
    if (!w) return;
    requestSerial.current += 1;
    const id = requestSerial.current;
    pending.current.set(id, { purpose, version: version.current });
    if (purpose === 'prove') latestProve.current = id;
    const request: FreeCellSolveRequest = { type: 'solve', requestId: id, purpose, state, maxNodes: FREECELL_SOLVER_BUDGET[purpose] };
    w.postMessage(request);
  }, []);

  const onSolved = useRef<(response: FreeCellSolveResponse) => void>(() => {});
  useEffect(() => {
    let w: Worker | null = null;
    try {
      w = new Worker(new URL('../../workers/freecell-solver.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (event: MessageEvent<FreeCellSolveResponse>) => onSolved.current(event.data);
      worker.current = w;
    } catch {
      setProof('unknown');
    }
    return () => {
      w?.terminate();
      worker.current = null;
    };
  }, []);

  onSolved.current = (response) => {
    const meta = pending.current.get(response.requestId);
    pending.current.delete(response.requestId);
    if (!meta) return;
    if (meta.purpose === 'prove') {
      // A deal's proof does not depend on the current position: keep it unless a newer deal asked since.
      if (response.requestId === latestProve.current) setProof(response.status === 'winnable' ? 'winnable' : 'unknown');
      return;
    }
    if (meta.version !== version.current) return; // the table has moved on
    if (meta.purpose === 'check') setDeadEnd(response.status === 'lost');
    if (meta.purpose === 'hint') {
      if (response.next) {
        setHint({ source: response.next.source, destination: response.next.destination });
        const cards = getSourceCards(game, response.next.source);
        setNote(t.hintText.replace('{card}', cards.length ? cardName(cards[0]) : '?').replace('{where}', t.where[response.next.destination.type]));
        sfx.current?.hint();
        haptic('tap');
      } else {
        if (response.status === 'lost') setDeadEnd(true);
        setNote(t.noHint);
      }
    }
  };

  // A fresh deal: cards that are already safe go home once the deal has landed (the solver and the
  // hint plan from that position), and the solver proves the deal winnable in the background.
  useEffect(() => {
    setProof('checking');
    if (moves !== 0) {
      // A game restored from a save: prove its numbered deal (older saves have no number).
      if (deal === null) { setProof('unknown'); return; }
      const id = setTimeout(() => ask('prove', autoCollectSafeFoundationMoves(createNumberedFreeCellDeal(deal)).state), 50);
      return () => clearTimeout(id);
    }
    const collected = autoCollectSafeFoundationMoves(game);
    const ids: ReturnType<typeof setTimeout>[] = [setTimeout(() => ask('prove', collected.state), 50)];
    if (collected.movesCount > 0) {
      ids.push(setTimeout(() => {
        if (moveMadeRef.current) return; // the player moved first; their move's own settle collects these
        setGame(collected.state);
        sfx.current?.home(1);
      }, reducedMotion ? 0 : DEAL_SETTLE_MS));
    }
    return () => ids.forEach(clearTimeout);
  }, [dealSerial, ask]);

  // ── Timer and save ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isWon || legacyMigrated || !timerRunning) return;
    const id = setInterval(() => setSeconds(Math.max(0, Math.floor((performance.now() - startedAt.current) / 1000))), 250);
    return () => clearInterval(id);
  }, [isWon, legacyMigrated, timerRunning]);

  useEffect(() => {
    if (moveMadeRef.current && !isFreeCellWon(game)) {
      storeFreeCellSaveV2({ state: game, moves, elapsedSeconds: seconds, legacyMigrated, savedAtEpochMs: Date.now(), ...(deal !== null ? { deal } : {}) });
    }
  }, [game, moves, seconds, legacyMigrated, deal]);

  // ── Names ─────────────────────────────────────────────────────────────────────────────
  const cardName = useCallback((card: FreeCellCard) => {
    const suit = t.suits[FREECELL_SUITS.indexOf(card.suit)];
    const value = t.values[card.value] ?? card.value;
    return locale === 'en' || locale === 'fr' || locale === 'es' ? `${value} ${locale === 'en' ? 'of' : 'de'} ${suit}` : `${suit} ${value}`;
  }, [t, locale]);

  // ── Moves ─────────────────────────────────────────────────────────────────────────────
  const settle = useCallback((state: FreeCellState) => {
    // Safe cards fly home one by one; then the solver checks the position in the background.
    if (autoTimer.current) clearTimeout(autoTimer.current);
    const step = (current: FreeCellState) => {
      const next = findSafeFoundationMove(current);
      if (!next) {
        version.current += 1;
        if (!isFreeCellWon(current)) ask('check', current);
        return;
      }
      const res = moveFreeCellCards(current, next.source, next.destination);
      if (!res.ok) return;
      const card = getSourceCards(current, next.source)[0];
      const advance = () => {
        setGame(res.state);
        if (card) sfx.current?.home(card.power);
        step(res.state);
      };
      if (reducedMotion) advance();
      else autoTimer.current = setTimeout(advance, AUTO_STEP_MS);
    };
    step(state);
  }, [ask, reducedMotion]);

  const apply = useCallback((planned: FreeCellPlannedMove) => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    if (!moveMadeRef.current) startedAt.current = performance.now();
    moveMadeRef.current = true;
    version.current += 1;
    setHistory((h) => [...h.slice(-499), game]);
    setGame(planned.state);
    setMoves((m) => m + 1);
    setSelected(null);
    setHint(null);
    setDeadEnd(false);
    setNote('');
    const card = getSourceCards(game, planned.source)[0];
    if (planned.destination.type === 'foundation' && card) sfx.current?.home(card.power);
    else sfx.current?.place();
    haptic('place');
    settle(planned.state);
  }, [game, settle]);

  const refuse = useCallback((source: FreeCellSource | null, destination?: FreeCellDestination) => {
    setInvalid((v) => ({ source, serial: (v?.serial ?? 0) + 1 }));
    const result = source && destination ? moveFreeCellCards(game, source, destination) : null;
    setNote(result && !result.ok ? REASON[localeKey][result.reason] : t.invalid);
    sfx.current?.invalid();
    haptic('fail');
  }, [game, localeKey, t.invalid]);

  const onTap = useCallback((slot: FreeCellSlot) => {
    if (isWon || resultOpen) return;
    setFocus(null);
    const source = slotToSource(game, slot);
    if (!source) return;
    const planned = freeCellSmartMove(game, source);
    if (planned) apply(planned);
    else refuse(source);
  }, [game, isWon, resultOpen, apply, refuse]);

  const onDrop = useCallback((source: FreeCellSource, slot: FreeCellSlot) => {
    if (isWon || resultOpen) return;
    const planned = freeCellTryMove(game, source, slotToDestination(slot));
    if (planned) apply(planned);
    else if (!(slot.type === source.type && slot.index === source.index)) refuse(source, slotToDestination(slot));
  }, [game, isWon, resultOpen, apply, refuse]);

  const undo = useCallback(() => {
    if (!history.length || isWon) return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    version.current += 1;
    const previous = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGame(previous);
    setMoves((m) => m + 1);
    setSelected(null);
    setHint(null);
    setDeadEnd(false);
    setResultOpen(false);
    setNote('');
    sfx.current?.undo();
    haptic('tap');
    ask('check', previous);
  }, [history, isWon, ask]);

  const askHint = useCallback(() => {
    if (isWon) return;
    setNote(t.checking);
    ask('hint', game);
  }, [ask, game, isWon, t.checking]);

  // ── Deals ─────────────────────────────────────────────────────────────────────────────
  const startDeal = useCallback((nextDeal: number, kind: DealKind) => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    if (resultTimer.current) clearTimeout(resultTimer.current);
    if (moveMadeRef.current && !wonRef.current) setRecord(recordResult('freecell', 'l'));
    moveMadeRef.current = false;
    wonRef.current = false;
    version.current += 1;
    clearFreeCellSaveV2();
    setDeal(nextDeal);
    setDealKind(kind);
    setGame(createNumberedFreeCellDeal(nextDeal));
    setHistory([]);
    setMoves(0);
    setSeconds(0);
    setLegacyMigrated(false);
    setSelected(null);
    setHint(null);
    setDeadEnd(false);
    setResultOpen(false);
    setWinInfo(null);
    setNote('');
    setDealSerial((s) => s + 1);
    startedAt.current = performance.now();
    sfx.current?.deal();
  }, []);

  const playNumber = () => {
    const n = Number(dealInput.trim());
    if (!isValidFreeCellDeal(n)) {
      setNote(t.dealNumber);
      return;
    }
    startDeal(n, n === dailyFreeCellDeal() ? 'daily' : 'number');
    setDealInput('');
  };

  // ── Win ───────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isWon || wonRef.current) return;
    wonRef.current = true;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    clearFreeCellSaveV2();
    setRecord(recordResult('freecell', 'w'));
    // The interval ticks every 250 ms; read the clock itself so the result is exact.
    const finalSeconds = legacyMigrated ? seconds : Math.max(0, Math.floor((performance.now() - startedAt.current) / 1000));
    setSeconds(finalSeconds);
    setWinSerial((s) => s + 1);
    sfx.current?.win();
    haptic('win');
    let info: NonNullable<typeof winInfo> = { first: false, improved: false, best: null, streak: null };
    if (deal !== null) {
      const result = recordFreeCellWin(progress, deal, { moves, seconds: finalSeconds });
      storeFreeCellProgress(result.progress);
      setProgress(result.progress);
      info = { first: result.first, improved: result.improved, best: result.progress.won[String(deal)] ?? null, streak: null };
      if (dealKind === 'daily' && deal === dailyFreeCellDeal()) {
        const today = todayKey();
        info.streak = recordDailyWin('freecell', today, previousDayKey(today)).currentStreak;
        recordDailyPuzzleClear('freecell');
      }
    }
    setWinInfo(info);
    resultTimer.current = setTimeout(() => setResultOpen(true), reducedMotion ? 0 : RESULT_DELAY_MS);
  }, [isWon]);

  useEffect(() => {
    if (stuck && moveMadeRef.current) {
      sfx.current?.deadEnd();
      haptic('fail');
      setResultOpen(true);
    }
  }, [stuck]);

  useEffect(() => {
    if (!deadEnd || isWon) return;
    // The solver proved the position lost: show the fail screen (the player may still look around).
    sfx.current?.deadEnd();
    haptic('fail');
    setResultOpen(true);
  }, [deadEnd]);

  useEffect(() => () => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    if (resultTimer.current) clearTimeout(resultTimer.current);
  }, []);

  const handleShare = useCallback(async () => {
    try {
      const canvas = createShareCardCanvas({
        title: t.title,
        subtitle: deal !== null ? `${t.deal} #${deal}` : 'FREECELL',
        score: `${moves} ${t.moves}`,
        durationSeconds: seconds,
        slug: 'freecell',
        qrUrl: typeof window !== 'undefined' ? window.location.href : undefined,
        customStats: [
          { label: t.time, value: fmt(seconds) },
          { label: t.moves, value: moves },
        ],
      });
      setShareOutcome(await copyOrDownloadShareCard(canvas, `oiyo-freecell-${deal ?? 'deal'}.png`));
      setTimeout(() => setShareOutcome(null), 2500);
    } catch { /* sharing is optional */ }
  }, [deal, moves, seconds, t]);

  // ── Keyboard ──────────────────────────────────────────────────────────────────────────
  const slotFromIndex = (i: number): FreeCellSlot => (i < 4 ? { type: 'free', index: i } : i < 8 ? { type: 'foundation', index: i - 4 } : { type: 'tableau', index: i - 8, cardIndex: null });

  const activateSlot = (i: number) => {
    if (isWon || resultOpen) return;
    const slot = slotFromIndex(i);
    if (selected) {
      const planned = freeCellTryMove(game, selected, slotToDestination(slot));
      if (planned) apply(planned);
      else if (slot.type === selected.type && slot.index === selected.index) setSelected(null);
      else refuse(selected, slotToDestination(slot));
      return;
    }
    const source = slot.type === 'tableau'
      ? (game.tableau[slot.index].length ? { type: 'tableau' as const, index: slot.index, cardIndex: freeCellRunStart(game, slot.index) } : null)
      : slotToSource(game, slot);
    if (!source || source.type === 'foundation') return;
    setSelected(source);
    setNote(t.selected(getSourceCards(game, source).length));
    sfx.current?.pick();
    haptic('tap');
  };

  const onGridKey = (event: React.KeyboardEvent, i: number) => {
    const moveTo = (n: number) => {
      event.preventDefault();
      setKeyboardFocus(n);
      setFocus(n);
      cellRefs.current[n]?.focus();
    };
    if (event.key === 'ArrowRight') moveTo(i % 8 === 7 ? i : i + 1);
    else if (event.key === 'ArrowLeft') moveTo(i % 8 === 0 ? i : i - 1);
    else if (event.key === 'ArrowDown') moveTo(i < 8 ? i + 8 : i);
    else if (event.key === 'ArrowUp') moveTo(i >= 8 ? i - 8 : i);
    else if (event.key === 'Home') moveTo(i < 8 ? 0 : 8);
    else if (event.key === 'End') moveTo(i < 8 ? 7 : 15);
    else if (event.key === 'Escape') { event.preventDefault(); setSelected(null); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f') { e.preventDefault(); togglePortal(); }
      else if (k === 'm') { e.preventDefault(); setMuted((m) => !m); }
      else if (k === 'u' || k === 'z') { e.preventDefault(); undo(); }
      else if (k === 'h') { e.preventDefault(); askHint(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePortal, undo, askHint]);

  const slotLabel = (i: number): string => {
    if (i < 4) {
      const card = game.freeCells[i];
      return card ? t.cellCard(i + 1, cardName(card)) : t.emptyCell(i + 1);
    }
    if (i < 8) return t.foundation(t.suits[i - 4], game.foundation[i - 4].length);
    const pile = game.tableau[i - 8];
    if (!pile.length) return t.emptyColumn(i - 7);
    return t.column(i - 7, pile.length, cardName(pile[pile.length - 1]), pile.length - freeCellRunStart(game, i - 8));
  };

  const dealsWon = useMemo(() => Object.keys(progress.won).length, [progress]);
  const dailyStreak = useMemo(() => {
    const today = todayKey();
    return getDailyStreak('freecell', today, previousDayKey(today)).currentStreak;
  }, [winInfo]);
  const iconButton = 'grid size-11 place-items-center rounded-xl border border-border bg-card text-foreground shadow-sm transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <div
      ref={containerRef}
      data-game-surface
      className={isImmersive ? 'fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto bg-background p-3 select-none sm:p-5' : 'relative'}
    >
      <section className="not-prose mx-auto w-full max-w-5xl rounded-3xl border border-border bg-card p-3 shadow-sm sm:p-5">
        <header className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">{t.title}</h2>
            <p className="truncate text-xs font-bold text-muted-foreground">{t.tagline}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button type="button" className={iconButton} onClick={undo} disabled={!history.length || isWon} aria-label={`${t.undo} (U)`} title={`${t.undo} (U)`}><Undo2 className="size-5" /></button>
            <button type="button" className={iconButton} onClick={askHint} disabled={isWon} aria-label={`${t.hint} (H)`} title={`${t.hint} (H)`}><Lightbulb className="size-5" /></button>
            <button type="button" className={iconButton} onClick={() => setMuted((m) => !m)} aria-pressed={muted} aria-label={muted ? portalLabels.unmute : portalLabels.mute} title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}>{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button>
            <button type="button" className={`${iconButton} hidden sm:grid`} onClick={togglePortal} aria-pressed={isImmersive} aria-label={isImmersive ? portalLabels.exit : portalLabels.enter} title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}>{isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}</button>
          </div>
        </header>

        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-muted-foreground">
          <span className="rounded-full bg-muted px-2.5 py-1 text-foreground">{dealKind === 'daily' ? `${t.daily} · ` : ''}{deal !== null ? `#${deal}` : t.deal}</span>
          {deal !== null && <span className={proof === 'winnable' ? 'flex items-center gap-1 text-foreground' : ''}>{proof === 'winnable' ? <><Check className="size-3.5 text-success" aria-hidden="true" />{t.proven}</> : proof === 'checking' ? t.checking : t.unproven}</span>}
          <span>{t.moves} {moves}</span>
          {!legacyMigrated && <span>{t.time} {fmt(seconds)}</span>}
          {record && record.w + record.l > 0 && <span>{t.record} {record.w}–{record.l}</span>}
          {dealsWon > 0 && <span>{t.dealsWon(dealsWon)}</span>}
        </div>

        <FreeCellTableCanvas
          state={game}
          selected={selected}
          hint={hint}
          focus={focus}
          dealSerial={dealSerial}
          invalid={invalid}
          winSerial={winSerial}
          dimmed={resultOpen}
          reducedMotion={reducedMotion}
          onTap={onTap}
          onDrop={onDrop}
          onDragStart={() => { setFocus(null); setHint(null); sfx.current?.pick(); haptic('tap'); }}
        >
          <div role="grid" aria-label={t.tableLabel} className="sr-only">
            {[0, 1].map((row) => (
              <div key={row} role="row" aria-label={row === 0 ? `${t.freeArea} · ${t.foundationArea}` : t.tableauArea}>
                {Array.from({ length: 8 }, (_, k) => {
                  const i = row * 8 + k;
                  return (
                    <button
                      key={i}
                      type="button"
                      role="gridcell"
                      ref={(node) => { cellRefs.current[i] = node; }}
                      tabIndex={keyboardFocus === i ? 0 : -1}
                      aria-label={slotLabel(i)}
                      aria-selected={selected !== null && ((i < 4 && selected.type === 'free' && selected.index === i) || (i >= 8 && selected.type === 'tableau' && selected.index === i - 8))}
                      onFocus={() => { setKeyboardFocus(i); setFocus(i); }}
                      onBlur={() => setFocus(null)}
                      onKeyDown={(event) => onGridKey(event, i)}
                      onClick={() => activateSlot(i)}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          {!started && !resultOpen && (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-2xl bg-black/60 px-4 py-3 text-center text-white shadow-xl">
              <p className="text-sm font-black">{dealKind === 'daily' ? t.daily : t.deal} #{deal} — {t.start}</p>
              <p className="mt-0.5 text-xs font-bold opacity-90">{t.startHow}</p>
            </div>
          )}

          {deadEnd && !resultOpen && !isWon && (
            <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl bg-black/75 p-2 pl-4 text-white shadow-xl" role="status">
              <p className="flex-1 text-xs font-bold">{t.deadEnd}</p>
              <button type="button" onClick={undo} className="flex min-h-11 items-center gap-1 rounded-full bg-white px-4 text-xs font-black text-foreground active:scale-95"><Undo2 className="size-4" />{t.undo}</button>
            </div>
          )}

          {resultOpen && (isWon || stuck || deadEnd) && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-labelledby="freecell-result-title">
              {isWon ? (
                <div className="w-full max-w-sm rounded-3xl border-2 border-warning bg-card p-5 text-center shadow-2xl motion-safe:animate-in motion-safe:zoom-in-95">
                  <p className="text-3xl" aria-hidden="true">🂡</p>
                  <h3 id="freecell-result-title" className="text-2xl font-black text-primary">{t.won}</h3>
                  <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">{deal !== null ? t.wonSub.replace('{n}', String(deal)) : t.title}</p>
                  <p className="mt-3 text-sm font-black text-foreground">{legacyMigrated ? `${t.moves} ${moves}` : `${t.moves} ${moves} · ${t.time} ${fmt(seconds)}`}</p>
                  {winInfo && (
                    <p className="mt-1 text-xs font-bold text-muted-foreground">
                      {winInfo.first ? t.firstWin : winInfo.improved ? t.newBest : winInfo.best ? `${t.best}: ${winInfo.best.moves} ${t.moves}` : ''}
                      {winInfo.streak ? ` · ${t.streak.replace('{n}', String(winInfo.streak))}` : ''}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button type="button" autoFocus onClick={() => startDeal(randomFreeCellDeal(), 'random')} className="min-h-11 rounded-full bg-primary px-6 font-black text-primary-foreground shadow-lg active:scale-95">{t.newDeal}</button>
                    {deal !== null && <button type="button" onClick={() => startDeal(deal, dealKind)} className="min-h-11 rounded-full border border-primary px-5 text-xs font-black text-primary active:scale-95">{t.retry}</button>}
                    <button type="button" onClick={handleShare} className="flex min-h-11 items-center gap-1.5 rounded-full bg-secondary px-5 text-xs font-bold text-secondary-foreground shadow-md active:scale-95">
                      {shareOutcome ? <Check className="size-4" /> : <Share2 className="size-4" />}{shareOutcome === 'downloaded' ? shareCardSavedLabel(locale) : shareOutcome ? t.copied : t.share}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-sm rounded-3xl border-2 border-muted-foreground/40 bg-card p-5 text-center shadow-2xl motion-safe:animate-in motion-safe:fade-in">
                  <h3 id="freecell-result-title" className="text-xl font-black text-foreground">{stuck ? t.stuck : t.lost}</h3>
                  <p className="mt-1 text-xs font-bold text-muted-foreground">{t.stuckSub} · {t.moves} {moves}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button type="button" autoFocus onClick={undo} className="flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-6 font-black text-primary-foreground shadow-lg active:scale-95"><Undo2 className="size-4" />{t.undo}</button>
                    {deal !== null && <button type="button" onClick={() => startDeal(deal, dealKind)} className="min-h-11 rounded-full bg-secondary px-5 text-xs font-bold text-secondary-foreground active:scale-95">{t.retry}</button>}
                    <button type="button" onClick={() => startDeal(randomFreeCellDeal(), 'random')} className="min-h-11 rounded-full bg-secondary px-5 text-xs font-bold text-secondary-foreground active:scale-95">{t.newDeal}</button>
                    {!stuck && <button type="button" onClick={() => setResultOpen(false)} className="min-h-11 rounded-full px-4 text-xs font-bold text-muted-foreground underline-offset-4 hover:underline">{t.keepLooking}</button>}
                  </div>
                </div>
              )}
            </div>
          )}
        </FreeCellTableCanvas>

        <p className="mt-2 min-h-5 text-xs font-bold text-foreground" aria-live="polite">{note}</p>
        {legacyMigrated && <p className="text-xs font-medium text-muted-foreground">{t.untimed}</p>}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => startDeal(dailyFreeCellDeal(), 'daily')} className="min-h-11 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground active:scale-95">
            {t.daily}{dailyStreak > 0 ? ` · ${t.streak.replace(`${t.daily}`, '').replace('{n}', String(dailyStreak)).replace(/^[\s:：·]+/, '')}` : ''}
          </button>
          <button type="button" onClick={() => startDeal(randomFreeCellDeal(), 'random')} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground active:scale-95"><Dices className="size-4" />{t.random}</button>
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); playNumber(); }}>
            <label className="sr-only" htmlFor="freecell-deal-number">{t.dealNumber}</label>
            <input
              id="freecell-deal-number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={1}
              max={FREECELL_MAX_DEAL}
              value={dealInput}
              onChange={(e) => setDealInput(e.target.value.replace(/\D/g, '').slice(0, 7))}
              placeholder="#"
              className="min-h-11 w-24 rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground"
            />
            <button type="submit" className="min-h-11 rounded-xl bg-primary px-3 text-xs font-black text-primary-foreground active:scale-95">{t.go}</button>
          </form>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t.keyboardHelp}</p>
      </section>
    </div>
  );
};

export default FreeCell;
