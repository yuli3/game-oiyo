import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Volume2, VolumeX, RotateCcw, Wrench, Swords, Hourglass, Crosshair, X } from 'lucide-react';
import { Button } from '../ui/button';
import ScrapKnightsBoard from './ScrapKnightsBoard';
import type { Locale } from '../../lib/i18n';
import {
  BOARD_H, BOARD_W, PART_KEYS, STAGE_COUNT, alive, attack, autoFit, battleText, beginEnemyPhase, beginPlayerTurn,
  SPOT_RANGE, canAim, createRun, dist, inRange, lineOfSight, enemyAct, equip, finishBattle, idx, isBossStage, loadoutCapacity, loadoutWeight, maxHp, mechAt,
  moveMech, outcome, part, partScore, reachable, runScore, slotOf, startBattle, takeSupply, targetsFrom, waitMech,
  weaponOf, type Battle, type BattleEvent, type Mech, type PartKey, type RunState, type WeaponKind,
} from '../../lib/games/scrap-knights';
import { freshVariant } from '../../lib/games/stage-variety';
import { readMutedPref, writeMutedPref } from '../../lib/games/game-audio';
import { createScrapKnightsSfx, type ScrapKnightsCue } from '../../lib/games/scrap-knights-sfx';
import { createHaptics, readHapticsEnabled } from '../../lib/games/haptics';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { recordAchievementEvent, recordBest, recordResult } from '../../lib/games/records';

const GAME = 'scrap-knights';
const SAVE_KEY = 'oiyo:scrap-knights:save:v1';
const MUTE_KEY = 'oiyo:scrap-knights:muted:v1';

type Copy = {
  title: string; tagline: string; story: string; newRun: string; resume: string; how: string[];
  stage: (n: number) => string; boss: string; hangar: string; sortie: string; autoFit: string; supply: string;
  supplyHint: string; loot: (list: string) => string; noLoot: string; spare: string; noSpare: string; fitted: string;
  weight: (w: number, cap: number) => string; overload: string; endTurn: string; wait: string; cancel: string;
  enemyTurn: string; yourTurn: (n: number) => string; pickMech: string; pickMove: string; pickTarget: string;
  aimAt: string; noAim: string; fire: string; undo: string; splash: string; pickWeapon: string; win: string; lose: string; runWon: string; runLost: (n: number) => string;
  best: (n: number) => string; again: string; nextStage: string; sound: string; mute: string; full: string; exitFull: string;
  part: Record<PartKey, string>; weapon: Record<WeaponKind, string>; hp: string; dmg: string; range: string; move: string; wt: string; cap: string; armor: string;
  broken: string; squad: (n: number) => string; enemy: (c: string) => string; warden: string; boardLabel: string;
  cell: (x: number, y: number, what: string) => string; empty: string; wall: string; rubble: string; turn: (n: number) => string;
};

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '고철 기사단', tagline: '부품을 갈아 끼우는 턴제 메카 전술',
    story: '녹슨 부두에 멈춘 하역 로봇들이 폭주했어요. 고철로 기계를 엮은 기사단이 부두 12구역을 되찾으러 나갑니다.',
    newRun: '새 원정', resume: '이어 하기',
    how: ['내 기체를 누르고 파란 칸으로 옮겨요.', '무기를 고르면 쏠 수 있는 칸이 붉게 보여요. 리벳총은 2칸부터, 박격포는 3칸부터 닿고, 리벳총은 노릴 부위를 고를 수 있어요.', '팔을 부수면 그 무기가, 다리를 부수면 발이 묶여요. 몸통이 부서지면 쓰러져요.', '이기면 적이 남긴 부품과 보급 상자로 격납고에서 기체를 고쳐 끼워요.'],
    stage: (n) => `${n}구역`, boss: '감독관 출현', hangar: '격납고', sortie: '출격', autoFit: '자동 장착', supply: '보급 상자',
    supplyHint: '하나만 가져갈 수 있어요', loot: (l) => `건진 부품: ${l}`, noLoot: '건진 부품이 없어요', spare: '예비 부품', noSpare: '맞는 예비 부품이 없어요', fitted: '장착 중',
    weight: (w, c) => `무게 ${w}/${c}`, overload: '과적: 이동 감소', endTurn: '턴 끝', wait: '대기', cancel: '취소',
    enemyTurn: '적 차례', yourTurn: (n) => `${n}턴 · 내 차례`, pickMech: '움직일 기체를 누르세요', pickMove: '파란 칸으로 옮기거나 무기를 고르세요', pickTarget: '빨간 테두리의 적을 누르세요',
    aimAt: '어디를 노릴까요?', noAim: '머리가 부서져 부위를 고를 수 없어요', fire: '발사', undo: '되돌리기', splash: '주의: 옆에 있는 우리 기체도 맞아요', pickWeapon: '쏠 무기를 고르세요', win: '구역 확보!', lose: '기사단 전멸', runWon: '부두 12구역을 모두 되찾았어요!', runLost: (n) => `${n}구역까지 확보했어요`,
    best: (n) => `최고 ${n}구역`, again: '다시 원정', nextStage: '격납고로', sound: '소리 켜기', mute: '소리 끄기', full: '전체 화면', exitFull: '전체 화면 끝내기',
    part: { head: '머리', core: '몸통', armL: '왼팔', armR: '오른팔', legs: '다리' },
    weapon: { rivet: '리벳총', scatter: '산탄총', hammer: '해머', mortar: '박격포' },
    hp: '내구', dmg: '피해', range: '사거리', move: '이동', wt: '무게', cap: '적재', armor: '장갑', broken: '파손', squad: (n) => `${n}호기`, enemy: (c) => `하역기 ${c}`, warden: '감독관',
    boardLabel: '부두 전장', cell: (x, y, w) => `${y + 1}행 ${x + 1}열, ${w}`, empty: '빈칸', wall: '컨테이너', rubble: '고철 더미', turn: (n) => `${n}턴`,
  },
  en: {
    title: 'Scrap Knights', tagline: 'Turn-based mech tactics with swappable parts',
    story: 'The loader robots of the rusted docks have gone rogue. A crew of knights in scrap-built mechs sets out to take back all 12 yards.',
    newRun: 'New run', resume: 'Continue',
    how: ['Tap your mech, then a blue cell to move.', 'Pick a weapon and the cells it can hit glow red. Rivet guns reach from 2 cells, mortars from 3, and the rivet gun lets you choose the part.', 'Break an arm and that weapon is gone; break the legs and it crawls. A broken core is a wreck.', 'Win, and fit salvaged parts and supply crates in the hangar.'],
    stage: (n) => `Yard ${n}`, boss: 'The Warden appears', hangar: 'Hangar', sortie: 'Sortie', autoFit: 'Auto-fit', supply: 'Supply crate',
    supplyHint: 'You can take one', loot: (l) => `Salvaged: ${l}`, noLoot: 'Nothing salvaged', spare: 'Spare parts', noSpare: 'No spare fits here', fitted: 'Fitted',
    weight: (w, c) => `Weight ${w}/${c}`, overload: 'Overloaded: slower', endTurn: 'End turn', wait: 'Hold', cancel: 'Cancel',
    enemyTurn: 'Enemy turn', yourTurn: (n) => `Turn ${n} · your move`, pickMech: 'Tap a mech to command', pickMove: 'Move to a blue cell or pick a weapon', pickTarget: 'Tap an enemy ringed in red',
    aimAt: 'Aim where?', noAim: 'Head broken: cannot pick a part', fire: 'Fire', undo: 'Undo move', splash: 'Careful: it also hits our mech next to the target', pickWeapon: 'Pick a weapon', win: 'Yard secured!', lose: 'Squad wiped out', runWon: 'All 12 yards are ours again!', runLost: (n) => `You secured ${n} yards`,
    best: (n) => `Best: yard ${n}`, again: 'New run', nextStage: 'To the hangar', sound: 'Sound on', mute: 'Sound off', full: 'Full screen', exitFull: 'Exit full screen',
    part: { head: 'Head', core: 'Core', armL: 'Left arm', armR: 'Right arm', legs: 'Legs' },
    weapon: { rivet: 'Rivet gun', scatter: 'Scatter gun', hammer: 'Hammer', mortar: 'Mortar' },
    hp: 'HP', dmg: 'Dmg', range: 'Range', move: 'Move', wt: 'Wt', cap: 'Load', armor: 'Armor', broken: 'Broken', squad: (n) => `Unit ${n}`, enemy: (c) => `Loader ${c}`, warden: 'Warden',
    boardLabel: 'Dock battlefield', cell: (x, y, w) => `Row ${y + 1}, column ${x + 1}, ${w}`, empty: 'empty', wall: 'container', rubble: 'scrap pile', turn: (n) => `Turn ${n}`,
  },
  ja: {
    title: 'スクラップ騎士団', tagline: 'パーツを付け替えるターン制メカ戦術',
    story: '錆びた埠頭の荷役ロボットが暴走した。廃材で組んだメカの騎士団が、12の区画を取り戻しに出撃する。',
    newRun: '新しい遠征', resume: '続きから',
    how: ['自機をタップし、青いマスへ移動。', '武器を選ぶと撃てるマスが赤く光ります。リベット銃は2マス、迫撃砲は3マスから届き、リベット銃は狙う部位を選べます。', '腕を壊せばその武器が、脚を壊せば足が止まる。胴体が壊れたら撃破。', '勝てば敵が残した部品と補給箱で、格納庫で機体を組み替えます。'],
    stage: (n) => `第${n}区画`, boss: '監督機が出現', hangar: '格納庫', sortie: '出撃', autoFit: '自動装備', supply: '補給箱',
    supplyHint: 'ひとつだけ持っていけます', loot: (l) => `回収した部品: ${l}`, noLoot: '回収なし', spare: '予備パーツ', noSpare: '合う予備パーツがありません', fitted: '装備中',
    weight: (w, c) => `重量 ${w}/${c}`, overload: '過積載: 移動低下', endTurn: 'ターン終了', wait: '待機', cancel: 'キャンセル',
    enemyTurn: '敵のターン', yourTurn: (n) => `${n}ターン · 自分の番`, pickMech: '動かす機体をタップ', pickMove: '青いマスへ移動するか武器を選択', pickTarget: '赤い枠の敵をタップ',
    aimAt: 'どこを狙う？', noAim: '頭部が壊れて部位を選べません', fire: '発射', undo: '移動を戻す', splash: '注意: 隣にいる味方にも当たります', pickWeapon: '使う武器を選択', win: '区画確保！', lose: '騎士団全滅', runWon: '12区画すべてを取り戻した！', runLost: (n) => `${n}区画まで確保`,
    best: (n) => `最高 第${n}区画`, again: 'もう一度', nextStage: '格納庫へ', sound: '音をオン', mute: '音をオフ', full: '全画面', exitFull: '全画面を終了',
    part: { head: '頭部', core: '胴体', armL: '左腕', armR: '右腕', legs: '脚部' },
    weapon: { rivet: 'リベット銃', scatter: '散弾銃', hammer: 'ハンマー', mortar: '迫撃砲' },
    hp: '耐久', dmg: '威力', range: '射程', move: '移動', wt: '重量', cap: '積載', armor: '装甲', broken: '破損', squad: (n) => `${n}号機`, enemy: (c) => `荷役機 ${c}`, warden: '監督機',
    boardLabel: '埠頭の戦場', cell: (x, y, w) => `${y + 1}行 ${x + 1}列、${w}`, empty: '空き', wall: 'コンテナ', rubble: 'スクラップ', turn: (n) => `${n}ターン`,
  },
  zh: {
    title: '废铁骑士团', tagline: '可替换零件的回合制机甲战术',
    story: '锈蚀码头的装卸机器人失控了。一支驾驶废铁拼装机甲的骑士团出发，要夺回全部12个货场。',
    newRun: '新的远征', resume: '继续',
    how: ['点击己方机甲，再点蓝色格子移动。', '选择武器后，能打到的格子会泛红。铆钉枪从2格起、迫击炮从3格起才打得到，铆钉枪还能选瞄准部位。', '打坏手臂，那件武器就没了；打坏腿，它就寸步难行。机身被毁即被击倒。', '获胜后，用敌人留下的零件和补给箱在机库里改装机甲。'],
    stage: (n) => `第${n}货场`, boss: '监工机出现', hangar: '机库', sortie: '出击', autoFit: '自动装配', supply: '补给箱',
    supplyHint: '只能拿一件', loot: (l) => `回收零件：${l}`, noLoot: '没有回收到零件', spare: '备用零件', noSpare: '没有合适的备用零件', fitted: '已装配',
    weight: (w, c) => `重量 ${w}/${c}`, overload: '超重：移动减少', endTurn: '结束回合', wait: '待命', cancel: '取消',
    enemyTurn: '敌方回合', yourTurn: (n) => `第${n}回合 · 我方`, pickMech: '点击要指挥的机甲', pickMove: '移到蓝色格子或选择武器', pickTarget: '点击红圈里的敌人',
    aimAt: '瞄准哪里？', noAim: '头部损坏，无法选择部位', fire: '开火', undo: '撤回移动', splash: '注意：旁边的己方机甲也会被波及', pickWeapon: '选择武器', win: '货场拿下！', lose: '骑士团全灭', runWon: '12个货场全部夺回！', runLost: (n) => `夺回了${n}个货场`,
    best: (n) => `最佳：第${n}货场`, again: '再来一次', nextStage: '回机库', sound: '打开声音', mute: '关闭声音', full: '全屏', exitFull: '退出全屏',
    part: { head: '头部', core: '机身', armL: '左臂', armR: '右臂', legs: '腿部' },
    weapon: { rivet: '铆钉枪', scatter: '霰弹枪', hammer: '重锤', mortar: '迫击炮' },
    hp: '耐久', dmg: '伤害', range: '射程', move: '移动', wt: '重量', cap: '载重', armor: '装甲', broken: '损坏', squad: (n) => `${n}号机`, enemy: (c) => `装卸机 ${c}`, warden: '监工机',
    boardLabel: '码头战场', cell: (x, y, w) => `第${y + 1}行第${x + 1}列，${w}`, empty: '空地', wall: '集装箱', rubble: '废铁堆', turn: (n) => `第${n}回合`,
  },
  fr: {
    title: 'Chevaliers de la ferraille', tagline: 'Tactique de mechas au tour par tour, pièces interchangeables',
    story: 'Les robots de manutention des docks rouillés se sont emballés. Un ordre de chevaliers aux mechas de récupération part reprendre les 12 quais.',
    newRun: 'Nouvelle expédition', resume: 'Continuer',
    how: ['Touchez votre mecha, puis une case bleue pour bouger.', 'Choisissez une arme : les cases qu’elle atteint rougissent. Le pistolet à rivets porte dès 2 cases, le mortier dès 3, et le pistolet permet de viser une pièce.', 'Un bras cassé, c’est une arme perdue ; des jambes cassées, il rampe. Un noyau cassé, il tombe.', 'Victoire : montez les pièces récupérées et la caisse de ravitaillement au hangar.'],
    stage: (n) => `Quai ${n}`, boss: 'Le Surveillant arrive', hangar: 'Hangar', sortie: 'Sortie', autoFit: 'Équiper auto', supply: 'Caisse de ravitaillement',
    supplyHint: 'Vous pouvez en prendre une', loot: (l) => `Récupéré : ${l}`, noLoot: 'Rien de récupéré', spare: 'Pièces de rechange', noSpare: 'Aucune pièce ne convient', fitted: 'Monté',
    weight: (w, c) => `Poids ${w}/${c}`, overload: 'Surcharge : plus lent', endTurn: 'Fin du tour', wait: 'Attendre', cancel: 'Annuler',
    enemyTurn: 'Tour ennemi', yourTurn: (n) => `Tour ${n} · à vous`, pickMech: 'Touchez un mecha', pickMove: 'Allez sur une case bleue ou choisissez une arme', pickTarget: 'Touchez un ennemi cerclé de rouge',
    aimAt: 'Viser où ?', noAim: 'Tête cassée : impossible de viser', fire: 'Tirer', undo: 'Annuler', splash: 'Attention : touche aussi notre mecha voisin', pickWeapon: 'Choisissez une arme', win: 'Quai sécurisé !', lose: 'Escouade détruite', runWon: 'Les 12 quais sont repris !', runLost: (n) => `${n} quais sécurisés`,
    best: (n) => `Record : quai ${n}`, again: 'Nouvelle expédition', nextStage: 'Au hangar', sound: 'Son activé', mute: 'Son coupé', full: 'Plein écran', exitFull: 'Quitter le plein écran',
    part: { head: 'Tête', core: 'Noyau', armL: 'Bras gauche', armR: 'Bras droit', legs: 'Jambes' },
    weapon: { rivet: 'Pistolet à rivets', scatter: 'Fusil à dispersion', hammer: 'Marteau', mortar: 'Mortier' },
    hp: 'PV', dmg: 'Dégâts', range: 'Portée', move: 'Dépl.', wt: 'Poids', cap: 'Charge', armor: 'Blindage', broken: 'Cassé', squad: (n) => `Unité ${n}`, enemy: (c) => `Chargeur ${c}`, warden: 'Surveillant',
    boardLabel: 'Champ de bataille des docks', cell: (x, y, w) => `Ligne ${y + 1}, colonne ${x + 1}, ${w}`, empty: 'vide', wall: 'conteneur', rubble: 'tas de ferraille', turn: (n) => `Tour ${n}`,
  },
  es: {
    title: 'Caballeros de chatarra', tagline: 'Táctica de mechas por turnos con piezas intercambiables',
    story: 'Los robots de carga del muelle oxidado se han descontrolado. Una orden de caballeros en mechas de chatarra sale a recuperar los 12 patios.',
    newRun: 'Nueva expedición', resume: 'Continuar',
    how: ['Toca tu mecha y luego una casilla azul para moverte.', 'Elige un arma y las casillas a su alcance se tiñen de rojo. La remachadora alcanza desde 2 casillas, el mortero desde 3, y la remachadora deja elegir la pieza.', 'Rompe un brazo y pierde esa arma; rompe las piernas y se arrastra. Si el núcleo se rompe, cae.', 'Si ganas, monta en el hangar las piezas recuperadas y la caja de suministros.'],
    stage: (n) => `Patio ${n}`, boss: 'Aparece el Capataz', hangar: 'Hangar', sortie: 'Salida', autoFit: 'Equipar auto', supply: 'Caja de suministros',
    supplyHint: 'Puedes llevarte una', loot: (l) => `Recuperado: ${l}`, noLoot: 'Nada recuperado', spare: 'Piezas de repuesto', noSpare: 'No hay pieza que encaje', fitted: 'Montado',
    weight: (w, c) => `Peso ${w}/${c}`, overload: 'Sobrecarga: más lento', endTurn: 'Fin de turno', wait: 'Esperar', cancel: 'Cancelar',
    enemyTurn: 'Turno enemigo', yourTurn: (n) => `Turno ${n} · te toca`, pickMech: 'Toca un mecha', pickMove: 'Muévete a una casilla azul o elige un arma', pickTarget: 'Toca un enemigo con aro rojo',
    aimAt: '¿Dónde apuntar?', noAim: 'Cabeza rota: no puedes elegir pieza', fire: 'Disparar', undo: 'Deshacer', splash: 'Cuidado: también alcanza a nuestro mecha de al lado', pickWeapon: 'Elige un arma', win: '¡Patio asegurado!', lose: 'Escuadra destruida', runWon: '¡Los 12 patios vuelven a ser nuestros!', runLost: (n) => `Aseguraste ${n} patios`,
    best: (n) => `Récord: patio ${n}`, again: 'Nueva expedición', nextStage: 'Al hangar', sound: 'Activar sonido', mute: 'Silenciar', full: 'Pantalla completa', exitFull: 'Salir de pantalla completa',
    part: { head: 'Cabeza', core: 'Núcleo', armL: 'Brazo izq.', armR: 'Brazo der.', legs: 'Piernas' },
    weapon: { rivet: 'Remachadora', scatter: 'Escopeta', hammer: 'Martillo', mortar: 'Mortero' },
    hp: 'PV', dmg: 'Daño', range: 'Alcance', move: 'Mov.', wt: 'Peso', cap: 'Carga', armor: 'Blindaje', broken: 'Roto', squad: (n) => `Unidad ${n}`, enemy: (c) => `Cargador ${c}`, warden: 'Capataz',
    boardLabel: 'Campo de batalla del muelle', cell: (x, y, w) => `Fila ${y + 1}, columna ${x + 1}, ${w}`, empty: 'vacía', wall: 'contenedor', rubble: 'chatarra', turn: (n) => `Turno ${n}`,
  },
};

type Cue = ScrapKnightsCue;

interface Save { run: RunState; battle: Battle | null }
function readSave(): Save | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Save;
    return s?.run?.v === 1 ? s : null;
  } catch { return null; }
}
function writeSave(s: Save | null) {
  try { if (s) localStorage.setItem(SAVE_KEY, JSON.stringify(s)); else localStorage.removeItem(SAVE_KEY); } catch { /* private mode */ }
}

type Screen = 'title' | 'hangar' | 'battle' | 'end';

function mechName(c: Copy, m: Mech): string {
  return m.side === 'player' ? c.squad(Number(m.name) + 1) : m.boss ? c.warden : c.enemy(m.name);
}
function partLabel(c: Copy, id: string, withSlot = true): string {
  const p = part(id);
  if (!withSlot && !p.weapon) return id;
  const kind = p.weapon ? c.weapon[p.weapon.kind] : c.part[p.slot === 'arm' ? 'armL' : p.slot];
  return `${kind} ${id}`;
}
function partStats(c: Copy, id: string): string {
  const p = part(id);
  const bits = [`${c.hp} ${p.hp}`];
  if (p.weapon) bits.push(`${c.dmg} ${p.weapon.dmg}${p.weapon.hits ? `×${p.weapon.hits}` : ''}`, `${c.range} ${p.weapon.min}-${p.weapon.max}`);
  if (p.move) bits.push(`${c.move} ${p.move}`, `${c.cap} ${p.capacity}`);
  if (p.scope) bits.push(`${c.range}+${p.scope}`);
  if (p.aim) bits.push(`${c.dmg}+${p.aim}`);
  if (p.armor) bits.push(`${c.armor} ${p.armor}`);
  if (p.trait) bits.push(p.trait === 'hover' ? 'HOVER' : 'REGEN');
  if (p.slot !== 'legs') bits.push(`${c.wt} ${p.weight}`);
  return bits.join(' · ');
}

export default function ScrapKnights({ locale = 'ko' }: { locale?: Locale }) {
  const c = COPY[locale] ?? COPY.en;
  const [screen, setScreen] = useState<Screen>('title');
  const [run, setRun] = useState<RunState | null>(null);
  const [battle, setBattle] = useState<Battle | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [arm, setArm] = useState<'armL' | 'armR' | null>(null);
  const [aimTarget, setAimTarget] = useState<string | null>(null);
  const [inspect, setInspect] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [fitSlot, setFitSlot] = useState<{ mech: number; key: PartKey } | null>(null);
  const [bay, setBay] = useState(0);
  const [best, setBest] = useState(0);
  const [hasSave, setHasSave] = useState(false);
  const [focusCell, setFocusCell] = useState(-1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const fxRef = useRef<((events: BattleEvent[]) => void) | null>(null);
  const undoRef = useRef<{ id: string; battle: Battle } | null>(null);
  const cueRef = useRef<ReturnType<typeof createScrapKnightsSfx> | null>(null);
  const hapticsRef = useRef<ReturnType<typeof createHaptics> | null>(null);
  const runRef = useRef(run);
  runRef.current = run;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale });

  useEffect(() => {
    const m = readMutedPref(MUTE_KEY);
    setMuted(m);
    cueRef.current = createScrapKnightsSfx();
    cueRef.current.setMuted(m);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    setReducedMotion(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    setHasSave(!!readSave());
    try { setBest(Number(localStorage.getItem('oiyo:scrap-knights:best:v1') ?? 0) || 0); } catch { /* ignore */ }
    recordAchievementEvent(GAME, 'opened');
    return () => cueRef.current?.close();
  }, []);

  const cue = useCallback((name: Cue) => cueRef.current?.play(name), []);
  const buzz = useCallback((k: 'tap' | 'place' | 'success' | 'fail' | 'combo' | 'win') => hapticsRef.current?.fire?.(k), []);

  // the studio hook contract: a text view and the live state for tests and tools
  useEffect(() => {
    const w = window as unknown as { render_game_to_text?: () => string; game?: unknown };
    w.render_game_to_text = () => (battle ? battleText(battle) : run ? `hangar stage ${run.stage} squad ${JSON.stringify(run.squad)} hangar ${run.hangar.join(',')}` : 'title');
    w.game = { screen, run, battle };
  }, [screen, run, battle]);

  const persist = useCallback((r: RunState | null, b: Battle | null) => {
    writeSave(r ? { run: r, battle: b } : null);
  }, []);

  const playEvents = useCallback((events: BattleEvent[]) => {
    if (!events.length) return;
    fxRef.current?.(events);
    let broke = false, down = false, hit = false;
    for (const e of events) {
      if (e.type === 'shot') cue(e.kind === 'hammer' ? 'clank' : e.kind);
      if (e.type === 'hit') { hit = true; if (e.broke) broke = true; }
      if (e.type === 'down') down = true;
      if (e.type === 'move') cue('move');
    }
    if (down) { cue('boom'); buzz('combo'); } else if (broke) { cue('break'); buzz('success'); } else if (hit) { cue('hit'); buzz('tap'); }
  }, [buzz, cue]);

  const startRun = useCallback(() => {
    const r = createRun(freshVariant());
    setRun(r);
    setBattle(null);
    setScreen('hangar');
    persist(r, null);
    recordAchievementEvent(GAME, 'played');
    cue('tap');
  }, [cue, persist]);

  const resume = useCallback(() => {
    const s = readSave();
    if (!s) return startRun();
    setRun(s.run);
    setBattle(s.battle);
    setScreen(s.run.status !== 'hangar' ? 'end' : s.battle ? 'battle' : 'hangar');
  }, [startRun]);

  const sortie = useCallback(() => {
    if (!run) return;
    const b = startBattle(run);
    setBattle(b);
    setSelected(null);
    setArm(null);
    setScreen('battle');
    setBanner(isBossStage(run.stage) ? c.boss : c.stage(run.stage));
    window.setTimeout(() => setBanner(null), 1400);
    persist(run, b);
    cue('start');
  }, [c, cue, persist, run]);

  // finish the battle when one side is gone
  const settle = useCallback((b: Battle) => {
    const res = outcome(b);
    const r = runRef.current;
    if (!res || !r) return false;
    const next = finishBattle(r, b);
    setRun(next);
    window.setTimeout(() => {
      if (res === 'win') { cue('win'); buzz('win'); } else { cue('lose'); buzz('fail'); }
      setBanner(res === 'win' ? c.win : c.lose);
      window.setTimeout(() => {
        setBanner(null);
        setBattle(null);
        const reached = runScore(next);
        if (reached > best) {
          setBest(reached);
          try { localStorage.setItem('oiyo:scrap-knights:best:v1', String(reached)); } catch { /* ignore */ }
        }
        if (next.status === 'hangar') { setScreen('hangar'); persist(next, null); recordAchievementEvent(GAME, 'cleared'); }
        else {
          setScreen('end');
          persist(null, null);
          setHasSave(false);
          recordResult(GAME, next.status === 'won' ? 'w' : 'l');
          recordBest(GAME, reached, 'score', `${reached}/${STAGE_COUNT}`);
        }
      }, 1300);
    }, 450);
    return true;
  }, [best, buzz, c, cue, persist]);

  const me = battle?.mechs.find((m) => m.id === selected) ?? null;
  const reach = useMemo(() => {
    if (!battle || !me || me.moved || me.acted || busy) return new Set<number>();
    return new Set(reachable(battle, me).keys());
  }, [battle, me, busy]);
  const targets = useMemo(() => {
    if (!battle || !me || me.acted || busy) return new Set<string>();
    const arms = arm ? [arm] : (['armL', 'armR'] as const);
    return new Set(arms.flatMap((a) => targetsFrom(battle, me, a).map((t) => t.id)));
  }, [battle, me, arm, busy]);

  const rangeCells = useMemo(() => {
    const out = new Set<number>();
    if (!battle || !me || !arm || me.acted || busy) return out;
    const w = weaponOf(me, arm);
    if (!w) return out;
    for (let y = 0; y < BOARD_H; y += 1) for (let x = 0; x < BOARD_W; x += 1) if (inRange(battle, w, me.x, me.y, x, y)) out.add(idx(x, y));
    return out;
  }, [battle, me, arm, busy]);
  const watchCells = useMemo(() => {
    const out = new Set<number>();
    const e = battle?.mechs.find((m) => m.id === inspect && m.side === 'enemy' && alive(m) && !m.alert);
    if (!battle || !e) return out;
    for (let y = 0; y < BOARD_H; y += 1) for (let x = 0; x < BOARD_W; x += 1) if (dist(x, y, e.x, e.y) <= SPOT_RANGE && lineOfSight(battle, e.x, e.y, x, y)) out.add(idx(x, y));
    return out;
  }, [battle, inspect]);

  const fire = useCallback((targetId: string, aim?: PartKey) => {
    if (!battle || !me) return;
    const useArm = arm;
    if (!useArm) return;
    const r = attack(battle, me.id, useArm, targetId, aim);
    undoRef.current = null;
    if (r.battle === battle) return;
    playEvents(r.events);
    setBattle(r.battle);
    setArm(null);
    setAimTarget(null);
    setSelected(null);
    persist(run, r.battle);
    settle(r.battle);
  }, [arm, battle, me, persist, playEvents, run, settle]);

  const chooseTarget = useCallback((t: Mech) => {
    if (!battle || !me) return;
    const usable = (['armL', 'armR'] as const).filter((a) => targetsFrom(battle, me, a).some((q) => q.id === t.id));
    if (!usable.length) return;
    // keep the picked weapon if it reaches; otherwise prefer the rivet gun (it can aim)
    const keep = arm && usable.includes(arm) ? arm : usable.find((a) => weaponOf(me, a)?.kind === 'rivet') ?? usable[0];
    setArm(keep);
    setAimTarget(t.id);
    cue('tap');
  }, [arm, battle, cue, me]);

  const onTap = useCallback((x: number, y: number) => {
    if (!battle || busy || outcome(battle)) return;
    const m = mechAt(battle, x, y);
    if (m && m.side === 'enemy') {
      if (me && targets.has(m.id)) { chooseTarget(m); return; }
      setInspect(m.id);
      setSelected(null);
      setArm(null);
      cue('tap');
      return;
    }
    if (m && m.side === 'player') {
      setInspect(null);
      setAimTarget(null);
      if (!m.acted) { setSelected(m.id); setArm(null); cue('tap'); buzz('tap'); }
      else setInspect(m.id);
      return;
    }
    if (me && reach.has(idx(x, y))) {
      const r = moveMech(battle, me.id, x, y);
      if (r.battle !== battle) {
        undoRef.current = { id: me.id, battle };
        playEvents(r.events);
        setBattle(r.battle);
        persist(run, r.battle);
      }
    }
  }, [battle, busy, buzz, chooseTarget, cue, me, persist, playEvents, reach, run, targets]);

  const undoMove = useCallback(() => {
    const u = undoRef.current;
    if (!u || !me || u.id !== me.id || me.acted) return;
    setBattle(u.battle);
    persist(run, u.battle);
    undoRef.current = null;
    setAimTarget(null);
    cue('tap');
  }, [cue, me, persist, run]);

  const hold = useCallback(() => {
    if (!battle || !me) return;
    undoRef.current = null;
    const b = waitMech(battle, me.id);
    setBattle(b);
    setSelected(null);
    setArm(null);
    persist(run, b);
  }, [battle, me, persist, run]);

  const endTurn = useCallback(async () => {
    if (!battle || busy) return;
    setBusy(true);
    setSelected(null);
    setArm(null);
    setAimTarget(null);
    setInspect(null);
    const wait = (ms: number) => new Promise((r) => window.setTimeout(r, reducedMotion ? Math.min(ms, 80) : ms));
    const start = beginEnemyPhase(battle);
    let b = start.battle;
    const newlyAlert = b.mechs.some((m) => m.side === 'enemy' && m.alert === b.turn && !battle.mechs.find((q) => q.id === m.id)?.alert);
    playEvents(start.events);
    setBattle(b);
    undoRef.current = null;
    if (newlyAlert) { cue('alarm'); await wait(500); }
    if (start.order.length) {
      setBanner(c.enemyTurn);
      await wait(500);
      setBanner(null);
    }
    for (const id of start.order) {
      if (outcome(b)) break;
      const r = enemyAct(b, id);
      if (r.events.some((e) => e.type === 'move')) {
        const mv = r.events.filter((e) => e.type === 'move');
        playEvents(mv);
        const moved = { ...b, mechs: b.mechs.map((m) => { const e = mv.find((q) => q.type === 'move' && q.id === m.id); return e && e.type === 'move' ? { ...m, x: e.to[0], y: e.to[1] } : m; }) };
        setBattle(moved);
        await wait(380);
      }
      playEvents(r.events.filter((e) => e.type !== 'move'));
      b = r.battle;
      setBattle(b);
      await wait(r.events.length ? 480 : 60);
    }
    if (!outcome(b)) {
      const n = beginPlayerTurn(b);
      b = n.battle;
      playEvents(n.events);
      setBattle(b);
    }
    persist(run, b);
    setBusy(false);
    if (!settle(b)) cue('tap');
  }, [battle, busy, c, cue, persist, playEvents, reducedMotion, run, settle]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    writeMutedPref(MUTE_KEY, next);
    cueRef.current?.setMuted(next);
  }, [muted]);

  // ─── hangar actions ──────────────────────────────────────────────────────
  const doEquip = (mech: number, key: PartKey, id: string) => {
    if (!run) return;
    const next = equip(run, mech, key, id);
    setRun(next);
    persist(next, null);
    setFitSlot(null);
    cue('move');
    buzz('place');
  };
  const doAuto = () => {
    if (!run) return;
    const next = autoFit(run);
    setRun(next);
    persist(next, null);
    cue('tap');
  };
  const doSupply = (id: string) => {
    if (!run) return;
    const next = takeSupply(run, id);
    setRun(next);
    persist(next, null);
    cue('break');
    buzz('success');
  };

  const shell = isImmersive
    ? 'arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-2'
    : 'mx-auto w-full max-w-md space-y-2';

  const topBar = (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-base font-black">{c.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {screen === 'battle' && battle ? `${c.stage(battle.stage)} · ${c.turn(battle.turn)}` : run && screen !== 'title' ? `${c.stage(Math.min(run.stage, STAGE_COUNT))} / ${STAGE_COUNT}` : c.tagline}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon" className="size-11" onClick={toggleMute} aria-label={muted ? c.sound : c.mute}>
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </Button>
        <Button variant="ghost" size="icon" className="size-11" onClick={togglePortal} aria-label={isImmersive ? c.exitFull : c.full}>
          {isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
        </Button>
      </div>
    </div>
  );

  const hpBar = (m: Mech, k: PartKey) => {
    const max = maxHp(m, k);
    const hp = m.parts[k].hp;
    const f = Math.max(0, hp / max);
    return (
      <div className="h-1.5 w-full overflow-hidden rounded bg-muted">
        <div className={`h-full w-(--sk-f) ${f > 0.5 ? 'bg-scrap-ok' : f > 0.25 ? 'bg-scrap-brass' : 'bg-scrap-alarm'}`} style={{ '--sk-f': `${f * 100}%` } as React.CSSProperties} />
      </div>
    );
  };

  const partsTable = (m: Mech) => (
    <ul className="grid grid-cols-5 gap-1 text-xs">
      {PART_KEYS.map((k) => (
        <li key={k} className={`rounded-md border p-1 ${m.parts[k].hp <= 0 ? 'border-scrap-alarm/50 bg-scrap-alarm/10' : 'border-border'}`}>
          <p className="truncate font-bold">{c.part[k]}</p>
          <p className="truncate text-muted-foreground">{m.parts[k].hp <= 0 ? c.broken : `${m.parts[k].hp}/${maxHp(m, k)}`}</p>
          {hpBar(m, k)}
        </li>
      ))}
    </ul>
  );

  // ─── screens ─────────────────────────────────────────────────────────────
  let body: React.ReactNode = null;
  if (screen === 'title') {
    body = (
      <div className="space-y-3 rounded-2xl border border-white/10 bg-gradient-to-b from-scrap-night to-scrap-deck p-4 text-scrap-ink">
        <p className="text-2xl font-black text-scrap-rust">{c.title}</p>
        <p className="text-sm text-scrap-dim">{c.story}</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-scrap-ink">
          {c.how.map((h) => <li key={h}>{h}</li>)}
        </ol>
        {best > 0 && <p className="text-xs text-scrap-brass">{c.best(best)}</p>}
        <div className="flex gap-2">
          <Button className="h-12 flex-1" onClick={startRun}>{c.newRun}</Button>
          {hasSave && <Button variant="secondary" className="h-12 flex-1" onClick={resume}>{c.resume}</Button>}
        </div>
      </div>
    );
  } else if (screen === 'hangar' && run) {
    body = (
      <div className="space-y-2">
        {run.lastLoot.length > 0 && <p className="rounded-lg bg-scrap-ok/10 p-2 text-xs">{c.loot(run.lastLoot.map((id) => partLabel(c, id)).join(', '))}</p>}
        {run.supply.length > 0 && (
          <div className="rounded-xl border border-scrap-brass/40 bg-scrap-brass/10 p-2">
            <p className="text-sm font-black">{c.supply} <span className="text-xs font-normal text-muted-foreground">· {c.supplyHint}</span></p>
            <div className="mt-1 grid gap-1">
              {run.supply.map((id) => (
                <button key={id} type="button" onClick={() => doSupply(id)} className="min-h-11 rounded-lg border border-border bg-background px-2 py-1 text-left text-xs hover:border-scrap-brass">
                  <span className="font-bold">{partLabel(c, id)}</span> <span className="text-muted-foreground">{partStats(c, id)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div role="tablist" className="grid grid-cols-4 gap-1">
          {run.squad.map((l, i) => (
            <button key={i} type="button" role="tab" aria-selected={bay === i} onClick={() => { setBay(i); setFitSlot(null); }}
              className={`min-h-11 rounded-lg border text-sm font-bold ${bay === i ? 'border-scrap-rust bg-scrap-rust/10 text-scrap-rust' : 'border-border'} ${PART_KEYS.some((k) => part(l[k]).tier === 0) ? 'underline decoration-scrap-alarm decoration-2' : ''}`}>
              {c.squad(i + 1)}
            </button>
          ))}
        </div>
        {run.squad.map((l, i) => {
          if (i !== bay) return null;
          const w = loadoutWeight(l), cap = loadoutCapacity(l);
          return (
            <div key={i} className="rounded-xl border border-border p-2">
              <div className="flex items-center justify-between text-sm">
                <p className="font-black text-scrap-rust">{c.squad(i + 1)}</p>
                <p className={`text-xs ${w > cap ? 'font-bold text-scrap-alarm' : 'text-muted-foreground'}`}>{c.weight(w, cap)}{w > cap ? ` · ${c.overload}` : ''}</p>
              </div>
              <div className="mt-1 grid grid-cols-1 gap-1">
                {PART_KEYS.map((k) => {
                  const open = fitSlot?.mech === i && fitSlot.key === k;
                  const spares = run.hangar.filter((id, j) => part(id).slot === slotOf(k) && run.hangar.indexOf(id) === j).sort((a, b) => partScore(b) - partScore(a));
                  return (
                    <div key={k}>
                      <button type="button" onClick={() => setFitSlot(open ? null : { mech: i, key: k })} className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-2 text-left text-xs ${open ? 'border-scrap-rust bg-scrap-rust/10' : 'border-border'} ${part(l[k]).tier === 0 ? 'text-scrap-alarm' : ''}`}>
                        <span className="w-14 shrink-0 font-bold">{c.part[k]}</span>
                        <span className="min-w-0 flex-1 truncate">{partLabel(c, l[k], false)} <span className="text-muted-foreground">{partStats(c, l[k])}</span></span>
                        <Wrench className="size-4 shrink-0" aria-hidden />
                      </button>
                      {open && (
                        <div className="mt-1 space-y-1 rounded-lg bg-muted/50 p-1">
                          <p className="px-1 text-xs text-muted-foreground">{spares.length ? c.spare : c.noSpare}</p>
                          {spares.map((id) => (
                            <button key={id} type="button" onClick={() => doEquip(i, k, id)} className="min-h-11 w-full rounded-md border border-border bg-background px-2 text-left text-xs hover:border-scrap-rust">
                              <span className="font-bold">{partLabel(c, id, false)}</span> <span className="text-muted-foreground">{partStats(c, id)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="sticky bottom-0 flex gap-2 bg-background/90 py-2 backdrop-blur-md">
          <Button variant="secondary" className="h-12 flex-1" onClick={doAuto}><Wrench className="mr-1 size-4" aria-hidden />{c.autoFit}</Button>
          <Button className="h-12 flex-1" onClick={sortie}><Swords className="mr-1 size-4" aria-hidden />{c.sortie} · {c.stage(run.stage)}</Button>
        </div>
      </div>
    );
  } else if (screen === 'battle' && battle) {
    const inspected = battle.mechs.find((m) => m.id === inspect && alive(m)) ?? null;
    const aimMech = battle.mechs.find((m) => m.id === aimTarget) ?? null;
    const hint = busy ? c.enemyTurn : !me ? c.pickMech : aimTarget ? c.pickWeapon : arm ? c.pickTarget : c.pickMove;
    body = (
      <div className="space-y-2">
        <div className="relative">
          <ScrapKnightsBoard battle={battle} selectedId={selected} reach={reach} targets={targets} rangeCells={rangeCells} watchCells={watchCells} focusCell={focusCell} reducedMotion={reducedMotion} ariaLabel={c.boardLabel} onTap={onTap} fxRef={fxRef} />
          {banner && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <p className="rounded-xl bg-scrap-night/80 px-4 py-2 text-xl font-black text-scrap-brass shadow-lg">{banner}</p>
            </div>
          )}
          {/* keyboard and screen readers: one button per cell */}
          <div role="grid" aria-label={c.boardLabel} className="sr-only">
            {Array.from({ length: BOARD_H }, (_, y) => (
              <div role="row" key={y}>
                {Array.from({ length: BOARD_W }, (_, x) => {
                  const m = mechAt(battle, x, y);
                  const t = battle.tiles[idx(x, y)];
                  const what = m ? `${mechName(c, m)} ${c.part.core} ${m.parts.core.hp}` : t === 'wall' ? c.wall : t === 'rubble' ? c.rubble : c.empty;
                  return <button key={x} type="button" role="gridcell" onFocus={() => setFocusCell(idx(x, y))} onClick={() => onTap(x, y)}>{c.cell(x, y, what)}</button>;
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground" aria-live="polite">{busy ? c.enemyTurn : `${c.yourTurn(battle.turn)} · ${hint}`}</p>
          <Button size="lg" className="h-11 shrink-0" disabled={busy || !!outcome(battle)} onClick={() => void endTurn()}>{c.endTurn}</Button>
        </div>
        {aimMech && me ? (() => {
          const usable = (['armL', 'armR'] as const).filter((q) => targetsFrom(battle, me, q).some((t) => t.id === aimMech.id));
          const w = arm ? weaponOf(me, arm) : null;
          const aimed = w?.kind === 'rivet' && canAim(me);
          const splash = w?.kind === 'mortar' && battle.mechs.some((o) => o.side === 'player' && alive(o) && dist(o.x, o.y, aimMech.x, aimMech.y) === 1);
          return (
            <div className="rounded-xl border border-scrap-alarm/40 bg-scrap-alarm/5 p-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black"><Crosshair className="mr-1 inline size-4" aria-hidden />{mechName(c, aimMech)}</p>
                <Button variant="ghost" size="icon" className="size-11" onClick={() => setAimTarget(null)} aria-label={c.cancel}><X className="size-5" /></Button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {usable.map((q) => {
                  const wq = weaponOf(me, q)!;
                  return (
                    <button key={q} type="button" onClick={() => setArm(q)} className={`min-h-11 rounded-lg border px-2 text-left text-xs ${arm === q ? 'border-scrap-alarm bg-scrap-alarm/10' : 'border-border'}`}>
                      <span className="font-bold">{c.weapon[wq.kind]}</span> <span className="text-muted-foreground">{c.dmg} {wq.dmg}{wq.hits ? `×${wq.hits}` : ''}</span>
                    </button>
                  );
                })}
              </div>
              {aimed ? (
                <>
                  <p className="mt-1 text-xs text-muted-foreground">{c.aimAt}</p>
                  <div className="mt-1 grid grid-cols-5 gap-1">
                    {PART_KEYS.map((k) => (
                      <button key={k} type="button" onClick={() => fire(aimMech.id, k)} className="min-h-12 rounded-lg border border-border bg-background p-1 text-xs hover:border-scrap-alarm">
                        <p className="font-bold">{c.part[k]}</p>
                        <p className="text-muted-foreground">{aimMech.parts[k].hp <= 0 ? `→${c.part.core}` : `${aimMech.parts[k].hp}/${maxHp(aimMech, k)}`}</p>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {w?.kind === 'rivet' && <p className="mt-1 text-xs text-muted-foreground">{c.noAim}</p>}
                  {splash && <p className="mt-1 text-xs font-bold text-scrap-alarm">{c.splash}</p>}
                  <Button variant="destructive" className="mt-1 h-11 w-full" disabled={!w} onClick={() => fire(aimMech.id)}><Crosshair className="mr-1 size-4" aria-hidden />{c.fire}</Button>
                </>
              )}
            </div>
          );
        })() : me ? (
          <div className="rounded-xl border border-scrap-rust/40 p-2">
            <p className="mb-1 text-sm font-black text-scrap-rust">{mechName(c, me)}</p>
            <div className="grid grid-cols-2 gap-1">
              {(['armL', 'armR'] as const).map((a) => {
                const w = weaponOf(me, a);
                const n = w ? targetsFrom(battle, me, a).length : 0;
                return (
                  <button key={a} type="button" disabled={!w || me.acted} onClick={() => { setArm(arm === a ? null : a); cue('tap'); }}
                    className={`min-h-12 rounded-lg border px-2 text-left text-xs disabled:opacity-40 ${arm === a ? 'border-scrap-alarm bg-scrap-alarm/10' : 'border-border'}`}>
                    <p className="font-bold">{w ? c.weapon[w.kind] : c.broken} {n > 0 && <span className="text-scrap-alarm">●{n}</span>}</p>
                    {w && <p className="text-muted-foreground">{c.dmg} {w.dmg}{w.hits ? `×${w.hits}` : ''} · {c.range} {w.min}-{w.max}</p>}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 flex gap-1">
              <Button variant="secondary" className="h-11 flex-1" onClick={hold}><Hourglass className="mr-1 size-4" aria-hidden />{c.wait}</Button>
              {undoRef.current?.id === me.id && me.moved && !me.acted
                ? <Button variant="outline" className="h-11 flex-1" onClick={undoMove}><RotateCcw className="mr-1 size-4" aria-hidden />{c.undo}</Button>
                : <Button variant="ghost" className="h-11 flex-1" onClick={() => { setSelected(null); setArm(null); }}>{c.cancel}</Button>}
            </div>
            <div className="mt-2">{partsTable(me)}</div>
          </div>
        ) : inspected ? (
          <div className="rounded-xl border border-border p-2">
            <p className="mb-1 text-sm font-black">{mechName(c, inspected)}</p>
            {partsTable(inspected)}
            <p className="mt-1 text-xs text-muted-foreground">{(['armL', 'armR'] as const).map((a) => { const w = weaponOf(inspected, a); return w ? `${c.weapon[w.kind]} ${w.dmg}${w.hits ? `×${w.hits}` : ''} (${w.min}-${w.max})` : c.broken; }).join(' · ')}</p>
          </div>
        ) : null}
      </div>
    );
  } else if (screen === 'end' && run) {
    const reached = runScore(run);
    body = (
      <div className="space-y-3 rounded-2xl border border-white/10 bg-gradient-to-b from-scrap-night to-scrap-deck p-4 text-center text-scrap-ink">
        <p className="text-2xl font-black text-scrap-rust">{run.status === 'won' ? c.runWon : c.runLost(reached)}</p>
        <p className="text-sm text-scrap-dim">{c.best(Math.max(best, reached))}</p>
        <div className="mx-auto grid max-w-xs grid-cols-12 gap-0.5" aria-hidden>
          {Array.from({ length: STAGE_COUNT }, (_, i) => <span key={i} className={`h-3 rounded-sm ${i < reached ? 'bg-scrap-rust' : 'bg-scrap-groove'}`} />)}
        </div>
        <Button className="h-12 w-full" onClick={startRun}><RotateCcw className="mr-1 size-4" aria-hidden />{c.again}</Button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={shell} data-game={GAME}>
      {topBar}
      {body}
    </div>
  );
}
