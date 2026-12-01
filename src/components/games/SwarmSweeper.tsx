import { useCallback, useEffect, useRef, useState } from "react";
import { Coins, Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import StageBar from "./StageBar";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { useAutoPause } from "../../lib/games/game-flow";
import { createCuePlayer, readMutedPref, writeMutedPref, type CuePlayer, type CueTable } from "../../lib/games/game-audio";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { useRunRecord } from "../../lib/games/use-run-record";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { spriteBitmap, tint, type PixelArt } from "../../lib/games/pixel-kit";
import {
  DT,
  H,
  META_IDS,
  META_KEY,
  META_MAX,
  STAGE_COUNT,
  STAGES_PER_CHAPTER,
  SWARM_SLUG,
  SWARM_STAGES,
  W,
  bankedCoins,
  buyMeta,
  chooseCard,
  laserHalfWidth,
  metaCost,
  newRun,
  orbitRadius,
  parseMeta,
  starsFor,
  step,
  steer,
  xpForLevel,
  type Card,
  type CardId,
  type EnemyKind,
  type Meta,
  type MetaId,
  type Run,
} from "../../lib/games/swarm-sweeper";
import {
  BEE_ART,
  BIG_GEM_ART,
  BLOB_ART,
  BOMBER_ART,
  BOSS_ART,
  BOSS_TINTS,
  CHAPTER_SKY,
  GEM_ART,
  KIND_COLORS,
  PEBBLE_ART,
  ROCK_ART,
  SHELL_ART,
  SHIP_ART,
  WING_ART,
  WISP_ART,
} from "../../lib/games/swarm-sweeper-art";
import type { Locale } from "../../lib/i18n";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

interface Copy {
  stage: string;
  chapters: readonly [string, string][];
  kills: string;
  boss: string;
  start: string;
  pick: string;
  cards: Record<CardId, [string, string]>;
  win: string;
  lose: string;
  coins: string;
  shop: string;
  shopHint: string;
  metas: Record<MetaId, [string, string]>;
  max: string;
  again: string;
  next: string;
  stages: string;
  help: string;
  full: string;
  exitFull: string;
  mute: string;
  unmute: string;
  pause: string;
  resume: string;
  paused: string;
  levelUp: string;
}

const COPY: Record<L, Copy> = {
  ko: {
    stage: "{0}단계",
    chapters: [
      ["슬라임 성운", "말랑한 슬라임 떼가 쏟아져요. 손가락만 밀면 총은 알아서 쏴요!"],
      ["소행성대", "큰 돌은 깨지면 작은 돌 두 개로 갈라져요"],
      ["벌집 성운", "벌은 잠깐 멈칫한 뒤 기체를 향해 돌진해요"],
      ["얼음 고리", "단단한 껍질 적이 나와요. 레이저와 미사일이 잘 들어요"],
      ["용암 태양", "폭탄 적은 터지면서 주변 적까지 날려요. 몰려 있을 때 터뜨려요!"],
      ["블랙홀 끝", "유령불이 흔들리며 조준탄을 쏴요. 마지막 보스가 기다려요"],
    ],
    kills: "{0} 처치",
    boss: "보스 등장!",
    start: "화면에 손가락을 대고 밀어서 움직여요",
    pick: "레벨 업! 하나를 골라요",
    cards: {
      blaster: ["주포", "총알이 늘고 4레벨부터 꿰뚫어요"],
      orbit: ["회전 칼날", "기체 둘레를 도는 칼날"],
      missile: ["유도 미사일", "적을 쫓아가 펑 터져요"],
      chain: ["연쇄 번개", "번개가 적 사이를 튀어 다녀요"],
      nova: ["노바 링", "주변을 한 번에 쓸어버리는 고리"],
      laser: ["기둥 레이저", "앞줄을 통째로 태워요"],
      wing: ["날개 드론", "양옆에서 같이 쏴요"],
      power: ["화력", "모든 공격 +20%"],
      rapid: ["연사", "모든 무기 +12% 빠르게"],
      magnet: ["자석", "보석 끌어오는 범위 +50%"],
      heal: ["수리", "하트 +2, 최대 하트 +1"],
      coins: ["코인 주머니", "코인 +15"],
    },
    win: "스테이지 클리어!",
    lose: "기체가 부서졌어요",
    coins: "코인 +{0}",
    shop: "영구 강화",
    shopHint: "코인은 이겨도 져도 쌓여요. 강화할수록 더 쉽게 깨요.",
    metas: {
      power: ["화력", "+10% 공격력"],
      rapid: ["연사", "+7% 발사 속도"],
      hull: ["장갑", "시작 하트 +1"],
      magnet: ["자석", "+15% 보석 범위"],
      start: ["출격 무기", "무기 하나를 갖고 시작"],
      luck: ["행운", "+15% 코인"],
    },
    max: "최대",
    again: "다시 하기",
    next: "다음 단계",
    stages: "단계 고르기",
    help: "기체는 총을 알아서 쏴요. 화면 아무 데나 손가락을 대고 밀면 그만큼 움직여요(손가락이 기체를 가리지 않아요). 적을 물리치면 떨어지는 보석을 모으면 레벨이 오르고, 그때마다 세 가지 업그레이드 중 하나를 골라요. 시간이 다 되면 보스가 나오고, 보스를 쓰러뜨리면 화면에 남은 적이 한꺼번에 터지며 클리어예요. 부딪히면 하트가 하나 줄지만 주변 적을 날려 주니 걱정 마세요. 이기든 지든 코인이 쌓이고, 영구 강화를 살수록 다음 판이 쉬워져요. 6개 장, 30단계마다 새로운 적이 나와요. 키보드는 방향키나 WASD로 움직여요.",
    full: "전체화면",
    exitFull: "나가기",
    mute: "소리 끄기",
    unmute: "소리 켜기",
    pause: "일시정지",
    resume: "계속하기",
    paused: "잠깐 멈췄어요",
    levelUp: "레벨 업!",
  },
  en: {
    stage: "Stage {0}",
    chapters: [
      ["Slime Nebula", "Squishy slimes pour in. Just slide your finger: the guns fire on their own!"],
      ["Asteroid Belt", "Big rocks crack into two little ones"],
      ["Hive Nebula", "Bees pause for a moment, then dive at your ship"],
      ["Ice Ring", "Hard-shelled foes arrive. Lasers and missiles crack them"],
      ["Lava Sun", "Bombers blow up their neighbours too. Pop them in a crowd!"],
      ["Black Hole's Edge", "Wisps sway and fire aimed shots. The last boss waits"],
    ],
    kills: "{0} down",
    boss: "Boss incoming!",
    start: "Touch anywhere and slide to move",
    pick: "Level up! Pick one",
    cards: {
      blaster: ["Blaster", "More shots; pierces from level 4"],
      orbit: ["Orbit Blades", "Blades circling your ship"],
      missile: ["Homing Missiles", "They chase foes and go boom"],
      chain: ["Chain Lightning", "Lightning hops from foe to foe"],
      nova: ["Nova Ring", "A ring that sweeps everything around you"],
      laser: ["Column Laser", "Burns the whole line ahead"],
      wing: ["Wing Drones", "Two drones firing alongside"],
      power: ["Power", "All attacks +20%"],
      rapid: ["Rapid Fire", "All weapons +12% faster"],
      magnet: ["Magnet", "Gem pull range +50%"],
      heal: ["Repair", "+2 hearts, +1 max heart"],
      coins: ["Coin Pouch", "+15 coins"],
    },
    win: "Stage clear!",
    lose: "Your ship broke down",
    coins: "+{0} coins",
    shop: "Permanent upgrades",
    shopHint: "Coins pile up whether you win or lose. The more you upgrade, the easier it gets.",
    metas: {
      power: ["Power", "+10% damage"],
      rapid: ["Rapid", "+7% fire rate"],
      hull: ["Hull", "+1 starting heart"],
      magnet: ["Magnet", "+15% gem range"],
      start: ["Loadout", "Start with one more weapon"],
      luck: ["Luck", "+15% coins"],
    },
    max: "MAX",
    again: "Try again",
    next: "Next stage",
    stages: "Choose a stage",
    help: "Your ship fires on its own. Touch anywhere on the screen and slide: the ship moves as far as your finger does, so your finger never covers it. Foes drop gems; collect them to level up, and each level offers three upgrades to choose from. When the timer runs out a boss arrives; beat it and every foe left on screen explodes at once. A bump costs a heart, but it also blasts the foes around you. Win or lose, you keep the coins, and permanent upgrades make the next run easier. Six chapters, 30 stages, with a new kind of foe in each chapter. Keys: arrows or WASD.",
    full: "Fullscreen",
    exitFull: "Exit",
    mute: "Mute",
    unmute: "Unmute",
    pause: "Pause",
    resume: "Resume",
    paused: "Paused",
    levelUp: "Level up!",
  },
  ja: {
    stage: "{0}面",
    chapters: [
      ["スライム星雲", "ぷにぷにスライムが押し寄せる。指でなぞるだけ、弾は自動で出るよ！"],
      ["小惑星帯", "大きな岩はこわれると小さな岩2つに割れる"],
      ["ハチの巣星雲", "ハチは一瞬止まってから機体めがけて突っこむ"],
      ["氷のリング", "かたい殻の敵が登場。レーザーとミサイルが効く"],
      ["溶岩の太陽", "爆弾の敵はまわりの敵ごと吹き飛ぶ。かたまったところで割ろう！"],
      ["ブラックホールの果て", "鬼火がゆれながらねらい撃ちしてくる。最後のボスが待つ"],
    ],
    kills: "{0}体撃破",
    boss: "ボス出現！",
    start: "画面のどこかに触れてなぞると動くよ",
    pick: "レベルアップ！ひとつ選ぼう",
    cards: {
      blaster: ["主砲", "弾が増え、レベル4から貫通"],
      orbit: ["回転ブレード", "機体のまわりを回る刃"],
      missile: ["ホーミングミサイル", "敵を追いかけてドカン"],
      chain: ["連鎖イナズマ", "敵から敵へとびはねる雷"],
      nova: ["ノヴァリング", "まわりを一気になぎはらう輪"],
      laser: ["柱レーザー", "前の列をまるごと焼く"],
      wing: ["ウイングドローン", "両わきでいっしょに撃つ"],
      power: ["火力", "すべての攻撃 +20%"],
      rapid: ["連射", "すべての武器 +12% 速く"],
      magnet: ["磁石", "宝石を引きよせる範囲 +50%"],
      heal: ["修理", "ハート+2、最大ハート+1"],
      coins: ["コイン袋", "コイン +15"],
    },
    win: "ステージクリア！",
    lose: "機体がこわれた",
    coins: "コイン +{0}",
    shop: "永久強化",
    shopHint: "コインは勝っても負けてもたまる。強化するほどかんたんになる。",
    metas: {
      power: ["火力", "攻撃力 +10%"],
      rapid: ["連射", "発射速度 +7%"],
      hull: ["装甲", "開始ハート +1"],
      magnet: ["磁石", "宝石範囲 +15%"],
      start: ["出撃武器", "武器をひとつ持って出撃"],
      luck: ["幸運", "コイン +15%"],
    },
    max: "最大",
    again: "もう一度",
    next: "次の面",
    stages: "ステージ選択",
    help: "機体は自動で撃ちます。画面のどこかに指をおいてなぞると、その分だけ動きます（指で機体がかくれません）。敵が落とす宝石を集めるとレベルが上がり、そのたびに3つの強化からひとつを選びます。時間になるとボスが登場し、たおすと画面に残った敵がいっせいに爆発してクリア。ぶつかるとハートが1つ減りますが、まわりの敵を吹き飛ばしてくれます。勝っても負けてもコインがたまり、永久強化を買うほど次がかんたんに。6章30ステージ、章ごとに新しい敵が出ます。キーボードは矢印キーかWASD。",
    full: "全画面",
    exitFull: "戻る",
    mute: "ミュート",
    unmute: "音を出す",
    pause: "一時停止",
    resume: "つづける",
    paused: "一時停止中",
    levelUp: "レベルアップ！",
  },
  zh: {
    stage: "第{0}关",
    chapters: [
      ["史莱姆星云", "软软的史莱姆蜂拥而来。只要滑动手指，子弹会自动发射！"],
      ["小行星带", "大石头被打碎后会裂成两块小石头"],
      ["蜂巢星云", "蜜蜂会停顿一下，然后冲向你的飞船"],
      ["冰之环", "出现了硬壳敌人。激光和导弹很管用"],
      ["熔岩太阳", "炸弹敌人爆炸时会把周围的敌人一起炸飞。趁它们挤在一起时引爆！"],
      ["黑洞边缘", "鬼火摇摆着发射瞄准弹。最终头目在等你"],
    ],
    kills: "击败 {0}",
    boss: "头目来了！",
    start: "手指按在屏幕任意处滑动即可移动",
    pick: "升级！选一个",
    cards: {
      blaster: ["主炮", "子弹变多，4级起可穿透"],
      orbit: ["旋转飞刃", "绕着飞船转的刀刃"],
      missile: ["追踪导弹", "追着敌人轰地爆炸"],
      chain: ["连锁闪电", "闪电在敌人之间跳跃"],
      nova: ["新星环", "一口气扫清周围的光环"],
      laser: ["光柱激光", "把前方一整列烧光"],
      wing: ["僚机", "两架僚机在两侧一起射击"],
      power: ["火力", "所有攻击 +20%"],
      rapid: ["连射", "所有武器快 12%"],
      magnet: ["磁铁", "吸宝石范围 +50%"],
      heal: ["修理", "红心 +2，上限 +1"],
      coins: ["金币袋", "金币 +15"],
    },
    win: "过关！",
    lose: "飞船坏掉了",
    coins: "金币 +{0}",
    shop: "永久强化",
    shopHint: "无论输赢金币都会累积。强化越多，越容易过关。",
    metas: {
      power: ["火力", "攻击力 +10%"],
      rapid: ["连射", "射速 +7%"],
      hull: ["装甲", "初始红心 +1"],
      magnet: ["磁铁", "宝石范围 +15%"],
      start: ["出击武器", "多带一种武器出发"],
      luck: ["幸运", "金币 +15%"],
    },
    max: "满级",
    again: "再来一次",
    next: "下一关",
    stages: "选择关卡",
    help: "飞船会自动射击。手指按在屏幕任意位置滑动，飞船就跟着移动同样的距离（手指不会挡住飞船）。收集敌人掉落的宝石就能升级，每次升级从三种强化中选一种。时间到了头目登场，打倒它，屏幕上剩下的敌人会一起爆炸，过关！被撞到会少一颗红心，但同时会炸飞周围的敌人。无论输赢都能攒金币，购买永久强化，下一局就更轻松。共6章30关，每章都有新的敌人。键盘用方向键或WASD移动。",
    full: "全屏",
    exitFull: "退出",
    mute: "静音",
    unmute: "开启声音",
    pause: "暂停",
    resume: "继续",
    paused: "已暂停",
    levelUp: "升级！",
  },
  fr: {
    stage: "Niveau {0}",
    chapters: [
      ["Nébuleuse gluante", "Des slimes tout mous déferlent. Glissez le doigt, les canons tirent tout seuls !"],
      ["Ceinture d'astéroïdes", "Les gros rochers se brisent en deux petits"],
      ["Nébuleuse-ruche", "Les abeilles marquent une pause puis foncent sur votre vaisseau"],
      ["Anneau de glace", "Des ennemis à carapace arrivent. Lasers et missiles les percent"],
      ["Soleil de lave", "Les bombes emportent leurs voisins. Faites-les sauter dans la foule !"],
      ["Bord du trou noir", "Des feux follets ondulent et tirent sur vous. Le dernier boss attend"],
    ],
    kills: "{0} abattus",
    boss: "Le boss arrive !",
    start: "Touchez l'écran n'importe où et glissez pour bouger",
    pick: "Niveau supérieur ! Choisissez",
    cards: {
      blaster: ["Canon", "Plus de tirs ; perce dès le niveau 4"],
      orbit: ["Lames orbitales", "Des lames tournent autour du vaisseau"],
      missile: ["Missiles guidés", "Ils traquent les ennemis et explosent"],
      chain: ["Éclair en chaîne", "La foudre saute d'ennemi en ennemi"],
      nova: ["Anneau nova", "Un anneau qui balaie tout autour"],
      laser: ["Laser colonne", "Brûle toute la ligne devant"],
      wing: ["Drones d'aile", "Deux drones qui tirent à vos côtés"],
      power: ["Puissance", "Toutes les attaques +20 %"],
      rapid: ["Cadence", "Toutes les armes 12 % plus vite"],
      magnet: ["Aimant", "Portée d'attraction des gemmes +50 %"],
      heal: ["Réparation", "+2 cœurs, +1 cœur max"],
      coins: ["Bourse", "+15 pièces"],
    },
    win: "Niveau réussi !",
    lose: "Votre vaisseau a lâché",
    coins: "+{0} pièces",
    shop: "Améliorations permanentes",
    shopHint: "Les pièces s'accumulent, victoire ou défaite. Plus vous améliorez, plus c'est facile.",
    metas: {
      power: ["Puissance", "+10 % de dégâts"],
      rapid: ["Cadence", "+7 % de cadence"],
      hull: ["Coque", "+1 cœur au départ"],
      magnet: ["Aimant", "+15 % de portée"],
      start: ["Équipement", "Partir avec une arme de plus"],
      luck: ["Chance", "+15 % de pièces"],
    },
    max: "MAX",
    again: "Réessayer",
    next: "Niveau suivant",
    stages: "Choisir un niveau",
    help: "Votre vaisseau tire tout seul. Posez le doigt n'importe où et glissez : le vaisseau se déplace d'autant, sans que votre doigt le cache. Les ennemis lâchent des gemmes ; ramassez-les pour monter de niveau, et à chaque niveau choisissez une amélioration parmi trois. Quand le temps est écoulé, un boss arrive ; battez-le et tous les ennemis restants explosent d'un coup. Un choc coûte un cœur, mais repousse aussi les ennemis autour. Victoire ou défaite, vous gardez les pièces, et les améliorations permanentes rendent la partie suivante plus facile. Six chapitres, 30 niveaux, un nouvel ennemi par chapitre. Touches : flèches ou WASD.",
    full: "Plein écran",
    exitFull: "Quitter",
    mute: "Couper le son",
    unmute: "Activer le son",
    pause: "Pause",
    resume: "Reprendre",
    paused: "En pause",
    levelUp: "Niveau supérieur !",
  },
  es: {
    stage: "Nivel {0}",
    chapters: [
      ["Nebulosa de limos", "Llegan oleadas de limos blanditos. Solo desliza el dedo: ¡dispara solo!"],
      ["Cinturón de asteroides", "Las rocas grandes se parten en dos pequeñas"],
      ["Nebulosa colmena", "Las abejas se detienen un instante y luego se lanzan contra tu nave"],
      ["Anillo de hielo", "Llegan enemigos con caparazón. Láseres y misiles los rompen"],
      ["Sol de lava", "Las bombas arrastran a sus vecinas. ¡Explótalas cuando estén juntas!"],
      ["Borde del agujero negro", "Fuegos fatuos se mecen y disparan apuntando. Te espera el último jefe"],
    ],
    kills: "{0} derribados",
    boss: "¡Llega el jefe!",
    start: "Toca en cualquier parte y desliza para moverte",
    pick: "¡Subes de nivel! Elige uno",
    cards: {
      blaster: ["Cañón", "Más disparos; atraviesa desde el nivel 4"],
      orbit: ["Cuchillas orbitales", "Cuchillas girando alrededor de la nave"],
      missile: ["Misiles guiados", "Persiguen al enemigo y explotan"],
      chain: ["Rayo en cadena", "El rayo salta de enemigo en enemigo"],
      nova: ["Anillo nova", "Un anillo que barre todo a tu alrededor"],
      laser: ["Láser columna", "Quema toda la fila de delante"],
      wing: ["Drones de ala", "Dos drones que disparan a tu lado"],
      power: ["Potencia", "Todos los ataques +20 %"],
      rapid: ["Cadencia", "Todas las armas un 12 % más rápidas"],
      magnet: ["Imán", "Alcance para atraer gemas +50 %"],
      heal: ["Reparar", "+2 corazones, +1 corazón máximo"],
      coins: ["Bolsa de monedas", "+15 monedas"],
    },
    win: "¡Nivel superado!",
    lose: "Tu nave se rompió",
    coins: "+{0} monedas",
    shop: "Mejoras permanentes",
    shopHint: "Las monedas se acumulan ganes o pierdas. Cuanto más mejoras, más fácil es.",
    metas: {
      power: ["Potencia", "+10 % de daño"],
      rapid: ["Cadencia", "+7 % de cadencia"],
      hull: ["Casco", "+1 corazón inicial"],
      magnet: ["Imán", "+15 % de alcance"],
      start: ["Equipo", "Empiezas con un arma más"],
      luck: ["Suerte", "+15 % de monedas"],
    },
    max: "MÁX",
    again: "Reintentar",
    next: "Siguiente nivel",
    stages: "Elegir nivel",
    help: "Tu nave dispara sola. Toca cualquier parte de la pantalla y desliza: la nave se mueve lo mismo que tu dedo, así que el dedo nunca la tapa. Los enemigos sueltan gemas; recógelas para subir de nivel y en cada nivel elige una de tres mejoras. Cuando se acaba el tiempo llega un jefe; derrótalo y todos los enemigos que quedan explotan a la vez. Un choque cuesta un corazón, pero también aparta a los enemigos cercanos. Ganes o pierdas, te quedas las monedas, y las mejoras permanentes hacen más fácil la siguiente partida. Seis capítulos, 30 niveles, un enemigo nuevo en cada capítulo. Teclas: flechas o WASD.",
    full: "Pantalla completa",
    exitFull: "Salir",
    mute: "Silenciar",
    unmute: "Activar sonido",
    pause: "Pausa",
    resume: "Seguir",
    paused: "En pausa",
    levelUp: "¡Subes de nivel!",
  },
};

function fill(text: string, ...args: Array<string | number>): string {
  return text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

type Sfx = "pop" | "boom" | "level" | "hurt" | "boss" | "clear" | "pick" | "lose";
const SFX: CueTable<Sfx> = {
  pop: [[0, 1250, 0.025, 0.012]],
  boom: [[0, 140, 0.12, 0.04], [20, 90, 0.16, 0.035]],
  level: [[0, 784, 0.05, 0.03], [50, 1047, 0.05, 0.03], [100, 1568, 0.12, 0.035]],
  hurt: [[0, 196, 0.09, 0.045], [60, 147, 0.14, 0.04]],
  boss: [[0, 220, 0.18, 0.04], [200, 220, 0.18, 0.04], [400, 330, 0.3, 0.045]],
  clear: [[0, 523, 0.08, 0.04], [70, 659, 0.08, 0.04], [140, 784, 0.08, 0.04], [210, 1047, 0.1, 0.04], [300, 1318, 0.3, 0.045]],
  pick: [[0, 988, 0.04, 0.03], [30, 1319, 0.06, 0.03]],
  lose: [[0, 440, 0.1, 0.035], [80, 370, 0.1, 0.035], [160, 311, 0.12, 0.035], [240, 220, 0.25, 0.04]],
};

const MUTE_KEY = "oiyo:swarm-sweeper:muted";
const KEY_SPEED = 260;

const KIND_ART: Record<Exclude<EnemyKind, "boss">, PixelArt> = {
  blob: BLOB_ART,
  pebble: PEBBLE_ART,
  rock: ROCK_ART,
  bee: BEE_ART,
  shell: SHELL_ART,
  bomber: BOMBER_ART,
  wisp: WISP_ART,
};

function whiteOf(art: PixelArt): PixelArt {
  const swap: Record<string, string> = {};
  for (const k of Object.keys(art.palette)) swap[k] = "#ffffff";
  return tint(art, swap);
}

const KIND_FLASH = Object.fromEntries(Object.entries(KIND_ART).map(([k, a]) => [k, whiteOf(a)])) as Record<Exclude<EnemyKind, "boss">, PixelArt>;
const BOSSES = BOSS_TINTS.map((t) => tint(BOSS_ART, t as Record<string, string>));
const BOSS_FLASH = whiteOf(BOSS_ART);

// ─── Effects (drawing only; the game itself lives in swarm-sweeper.ts) ────────

const PMAX = 1400;
interface Fx {
  px: Float32Array;
  py: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  life: Float32Array;
  max: Float32Array;
  size: Float32Array;
  col: Uint8Array;
  n: number;
  palette: string[];
  rings: Array<{ x: number; y: number; r: number; max: number; life: number; color: string }>;
  zaps: Array<{ points: number[]; life: number }>;
  shake: number;
  flash: number;
  hurt: number;
  banner: { text: string; sub: string; life: number } | null;
  pop: { text: string; life: number } | null;
}

function newFx(): Fx {
  return {
    px: new Float32Array(PMAX),
    py: new Float32Array(PMAX),
    vx: new Float32Array(PMAX),
    vy: new Float32Array(PMAX),
    life: new Float32Array(PMAX),
    max: new Float32Array(PMAX),
    size: new Float32Array(PMAX),
    col: new Uint8Array(PMAX),
    n: 0,
    palette: [],
    rings: [],
    zaps: [],
    shake: 0,
    flash: 0,
    hurt: 0,
    banner: null,
    pop: null,
  };
}

function colorIndex(fx: Fx, color: string): number {
  let i = fx.palette.indexOf(color);
  if (i < 0) {
    fx.palette.push(color);
    i = fx.palette.length - 1;
  }
  return i;
}

function burst(fx: Fx, x: number, y: number, colors: readonly string[], n: number, speed: number, size = 2): void {
  for (let k = 0; k < n; k += 1) {
    // when the pool is full, overwrite a random particle
    const i = fx.n < PMAX ? fx.n++ : (Math.random() * PMAX) | 0;
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    fx.px[i] = x;
    fx.py[i] = y;
    fx.vx[i] = Math.cos(a) * v;
    fx.vy[i] = Math.sin(a) * v;
    const life = 0.25 + Math.random() * 0.4;
    fx.life[i] = life;
    fx.max[i] = life;
    fx.size[i] = Math.random() < 0.25 ? size * 2 : size;
    fx.col[i] = colorIndex(fx, colors[k % colors.length]);
  }
}

function stepFx(fx: Fx, dt: number): void {
  let w = 0;
  for (let i = 0; i < fx.n; i += 1) {
    const life = fx.life[i] - dt;
    if (life <= 0) continue;
    fx.px[w] = fx.px[i] + fx.vx[i] * dt;
    fx.py[w] = fx.py[i] + fx.vy[i] * dt;
    fx.vx[w] = fx.vx[i] * 0.94;
    fx.vy[w] = fx.vy[i] * 0.94 + 30 * dt;
    fx.life[w] = life;
    fx.max[w] = fx.max[i];
    fx.size[w] = fx.size[i];
    fx.col[w] = fx.col[i];
    w += 1;
  }
  fx.n = w;
  for (const r of fx.rings) {
    r.life -= dt;
    r.r += (r.max - r.r) * Math.min(1, dt * 9);
  }
  fx.rings = fx.rings.filter((r) => r.life > 0);
  for (const z of fx.zaps) z.life -= dt;
  fx.zaps = fx.zaps.filter((z) => z.life > 0);
  fx.shake = Math.max(0, fx.shake - dt * 30);
  fx.flash = Math.max(0, fx.flash - dt * 2.5);
  fx.hurt = Math.max(0, fx.hurt - dt * 3);
  if (fx.banner) {
    fx.banner.life -= dt;
    if (fx.banner.life <= 0) fx.banner = null;
  }
  if (fx.pop) {
    fx.pop.life -= dt;
    if (fx.pop.life <= 0) fx.pop = null;
  }
}

type Glows = Map<string, HTMLCanvasElement>;
function glow(cache: Glows, color: string): HTMLCanvasElement {
  let g = cache.get(color);
  if (g) return g;
  g = document.createElement("canvas");
  g.width = 32;
  g.height = 32;
  const c = g.getContext("2d");
  if (c) {
    const grad = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color + "aa");
    grad.addColorStop(1, color + "00");
    c.fillStyle = grad;
    c.fillRect(0, 0, 32, 32);
  }
  cache.set(color, g);
  return g;
}

function skyFor(chapter: number, R: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W * R;
  c.height = H * R;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.scale(R, R);
  const [top, bottom, n1, n2] = CHAPTER_SKY[chapter] ?? CHAPTER_SKY[0];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  let seed = 7 + chapter * 31;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 7; k += 1) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 80 + rnd() * 140;
    const ng = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = k % 2 ? n1 : n2;
    ng.addColorStop(0, col);
    ng.addColorStop(1, col.slice(0, 7) + "00");
    ctx.fillStyle = ng;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.fillStyle = "#ffffff";
  for (let k = 0; k < 90; k += 1) {
    ctx.globalAlpha = 0.25 + rnd() * 0.5;
    ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
  }
  ctx.globalAlpha = 1;
  return c;
}

const BOOM_TONES = ["#ffa94d", "#ff6b6b", "#66d9e8", "#ffffff"];

export default function SwarmSweeper({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as L;
  const c = COPY[locale] ?? COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });

  const [stage, setStage] = useState(0);
  const [cleared, setCleared] = useState<number[]>([]);
  const [meta, setMeta] = useState<Meta>(() => parseMeta(null));
  const [muted, setMuted] = useState(false);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [over, setOver] = useState<null | { won: boolean; stars: number; kills: number; coins: number }>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runRef = useRef<Run | null>(null);
  const metaRef = useRef(meta);
  const fxRef = useRef<Fx>(newFx());
  const cues = useRef<CuePlayer<Sfx> | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const keys = useRef(new Set<string>());
  const drag = useRef<null | { id: number; px: number; py: number; sx: number; sy: number }>(null);
  const live = useRef({ started: false, paused: false });
  const lastPop = useRef(0);
  const lastBoom = useRef(0);
  metaRef.current = meta;
  live.current = { started, paused };

  useRunRecord(SWARM_SLUG, Boolean(over), over?.kills ?? 0, "score", `stage-${stage + 1}`);

  const saveMeta = useCallback((m: Meta) => {
    setMeta(m);
    try {
      window.localStorage.setItem(META_KEY, JSON.stringify(m));
    } catch {
      // storage may be off; the upgrades still last for this visit
    }
  }, []);

  const start = useCallback((s: number) => {
    setStage(s);
    runRef.current = newRun(SWARM_STAGES[s], metaRef.current, (Date.now() % 100000) + 1);
    fxRef.current = newFx();
    const spec = SWARM_STAGES[s];
    const [name, rule] = COPY[locale]?.chapters[spec.chapter] ?? COPY.en.chapters[spec.chapter];
    fxRef.current.banner = { text: `${fill((COPY[locale] ?? COPY.en).stage, s + 1)} · ${name}`, sub: rule, life: 3.2 };
    setOver(null);
    setCards(null);
    setPaused(false);
    setStarted(false);
  }, [locale]);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(META_KEY);
    } catch {
      stored = null;
    }
    const m = parseMeta(stored);
    setMeta(m);
    metaRef.current = m;
    const done = loadClearedStages(SWARM_SLUG, STAGE_COUNT);
    setCleared(done);
    start(nextOpenStage(done, STAGE_COUNT));
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    cues.current = createCuePlayer({ cues: SFX, muted: mu });
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    return () => cues.current?.close();
  }, [start]);

  useAutoPause(started && !over, () => setPaused(true));

  // the game loop: fixed steps for the game, one draw a frame
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let R = Math.min(2, Math.max(1, Math.floor(window.devicePixelRatio || 1)));
    let slow = 0;
    let frames = 0;
    let skyChapter = -1;
    let sky: HTMLCanvasElement | null = null;
    const glows: Glows = new Map();
    let scroll = 0;
    const stars = Array.from({ length: 70 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, z: i % 3 }));

    const sizeCanvas = () => {
      const cv = canvasRef.current;
      if (!cv) return;
      if (cv.width !== W * R) {
        cv.width = W * R;
        cv.height = H * R;
        skyChapter = -1;
      }
    };
    sizeCanvas();

    const spr = (ctx: CanvasRenderingContext2D, art: PixelArt, x: number, y: number, px = 2) => {
      const bmp = spriteBitmap(art, px * R) as HTMLCanvasElement | null;
      if (!bmp) return;
      const w = bmp.width / R;
      const h = bmp.height / R;
      ctx.drawImage(bmp, Math.round((x - w / 2) * R) / R, Math.round((y - h / 2) * R) / R, w, h);
    };
    const glowAt = (ctx: CanvasRenderingContext2D, color: string, x: number, y: number, size: number) => {
      ctx.drawImage(glow(glows, color), x - size / 2, y - size / 2, size, size);
    };

    const handleEvents = (r: Run, now: number) => {
      const fx = fxRef.current;
      for (const ev of r.events) {
        switch (ev.type) {
          case "kill": {
            const cols = KIND_COLORS[ev.kind] ?? KIND_COLORS.blob;
            if (ev.kind === "boss") {
              burst(fx, ev.x, ev.y, cols, 160, 340, 3);
              fx.rings.push({ x: ev.x, y: ev.y, r: 10, max: 260, life: 0.8, color: "#ffffff" });
              fx.shake = 16;
            } else {
              burst(fx, ev.x, ev.y, cols, fx.n > PMAX * 0.7 ? 3 : 7, 130);
              if (now - lastPop.current > 45) {
                lastPop.current = now;
                cues.current?.play("pop", { step: 1 + Math.min(6, Math.floor(r.kills / 200)) });
              }
            }
            break;
          }
          case "boom": {
            const color = BOOM_TONES[ev.tone] ?? "#ffffff";
            fx.rings.push({ x: ev.x, y: ev.y, r: 4, max: ev.r, life: ev.tone === 2 ? 0.35 : 0.3, color });
            if (ev.tone !== 2) burst(fx, ev.x, ev.y, [color, "#fff3bf"], 10, 180, 2);
            if (ev.tone === 1 || ev.tone === 3) fx.shake = Math.max(fx.shake, ev.tone === 3 ? 10 : 4);
            if (now - lastBoom.current > 90) {
              lastBoom.current = now;
              cues.current?.play("boom");
            }
            break;
          }
          case "zap":
            fx.zaps.push({ points: ev.points, life: 0.14 });
            break;
          case "hurt":
            fx.hurt = 1;
            fx.shake = 12;
            cues.current?.play("hurt");
            haptics.current?.fire("fail");
            break;
          case "level":
            fx.pop = { text: (COPY[locale] ?? COPY.en).levelUp, life: 0.9 };
            cues.current?.play("level");
            haptics.current?.fire("combo");
            break;
          case "boss":
            fx.banner = { text: (COPY[locale] ?? COPY.en).boss, sub: "", life: 2.2 };
            cues.current?.play("boss");
            haptics.current?.fire("place");
            break;
          case "clear":
            fx.flash = 1;
            fx.shake = 20;
            cues.current?.play("clear");
            haptics.current?.fire("win");
            break;
        }
      }
      r.events.length = 0;
    };

    const draw = (r: Run, dt: number) => {
      const cv = canvasRef.current;
      const ctx = cv?.getContext("2d");
      if (!cv || !ctx) return;
      const fx = fxRef.current;
      const ch = r.spec.chapter;
      if (skyChapter !== ch || !sky) {
        sky = skyFor(ch, R);
        skyChapter = ch;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sky, 0, 0);
      const sx = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake : 0;
      const sy = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake : 0;
      ctx.setTransform(R, 0, 0, R, sx * R, sy * R);

      // drifting stars
      scroll += dt;
      ctx.fillStyle = "#ffffff";
      for (const s of stars) {
        const y = (s.y + scroll * (20 + s.z * 30)) % H;
        ctx.globalAlpha = 0.35 + s.z * 0.25;
        ctx.fillRect(s.x, y, s.z === 2 ? 2 : 1, s.z === 2 ? 3 : 1 + s.z);
      }
      ctx.globalAlpha = 1;

      // gems
      for (const g of r.gems) spr(ctx, g.value >= 4 ? BIG_GEM_ART : GEM_ART, g.x, g.y, 2);

      // enemies
      for (const e of r.enemies) {
        if (e.kind === "boss") continue;
        const k = e.kind as Exclude<EnemyKind, "boss">;
        spr(ctx, e.flash > 0 ? KIND_FLASH[k] : KIND_ART[k], e.x, e.y, 2);
      }
      const b = r.boss;
      if (b && !b.dead) {
        const px = r.spec.bigBoss ? 4 : 3;
        spr(ctx, b.flash > 0 ? BOSS_FLASH : BOSSES[ch] ?? BOSSES[0], b.x, b.y, px);
      }

      // the glowing layer
      ctx.globalCompositeOperation = "lighter";
      for (const s of r.shots) {
        if (s.type === 1) {
          glowAt(ctx, "#ffa94d", s.x, s.y, 16);
          ctx.fillStyle = "#fff3bf";
          ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
        } else {
          glowAt(ctx, "#74c0fc", s.x, s.y, 12);
          ctx.fillStyle = "#e7f5ff";
          ctx.fillRect(s.x - 1, s.y - 4, 2, 7);
        }
      }
      for (const f of r.foeShots) {
        glowAt(ctx, "#f783ac", f.x, f.y, f.r * 5);
        ctx.fillStyle = "#fff0f6";
        ctx.fillRect(f.x - 2, f.y - 2, 4, 4);
      }
      if (r.laserOn > 0) {
        const half = laserHalfWidth(r.weapons.laser);
        const wob = Math.sin(r.time * 60) * 1.5;
        const lg = ctx.createLinearGradient(r.x - half * 2, 0, r.x + half * 2, 0);
        lg.addColorStop(0, "#ff6b6b00");
        lg.addColorStop(0.3, "#ff6b6b88");
        lg.addColorStop(0.5, "#fff3bf");
        lg.addColorStop(0.7, "#ff6b6b88");
        lg.addColorStop(1, "#ff6b6b00");
        ctx.fillStyle = lg;
        ctx.fillRect(r.x - half * 2 - wob, 0, half * 4 + wob * 2, r.y - 8);
      }
      for (const z of fx.zaps) {
        ctx.strokeStyle = `rgba(165, 216, 255, ${Math.min(1, z.life * 9)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < z.points.length; k += 2) {
          const jx = k > 0 ? (Math.random() - 0.5) * 6 : 0;
          if (k === 0) ctx.moveTo(z.points[k], z.points[k + 1]);
          else ctx.lineTo(z.points[k] + jx, z.points[k + 1] + jx);
        }
        ctx.stroke();
      }
      for (const ring of fx.rings) {
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = Math.min(1, ring.life * 4);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, Math.max(1, ring.r), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (r.nova > 0) {
        ctx.strokeStyle = "#66d9e8";
        ctx.lineWidth = 5;
        ctx.globalAlpha = 1 - r.nova / Math.max(1, r.novaMax);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.nova, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // particles, grouped by colour
      for (let col = 0; col < fx.palette.length; col += 1) {
        ctx.fillStyle = fx.palette[col];
        for (let i = 0; i < fx.n; i += 1) {
          if (fx.col[i] !== col) continue;
          const s = fx.size[i];
          ctx.globalAlpha = fx.life[i] / fx.max[i];
          ctx.fillRect(fx.px[i] - s / 2, fx.py[i] - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // the ship, its blades and wing drones
      if (!r.over || r.won) {
        const blink = r.inv > 0 && Math.floor(r.time * 14) % 2 === 0;
        if (r.weapons.orbit > 0) {
          const n = r.weapons.orbit + 1;
          const rad = orbitRadius(r.weapons.orbit);
          ctx.globalCompositeOperation = "lighter";
          for (let k = 0; k < n; k += 1) {
            const a = r.orbitAngle + (k / n) * Math.PI * 2;
            const bx = r.x + Math.cos(a) * rad;
            const by = r.y + Math.sin(a) * rad;
            glowAt(ctx, "#b197fc", bx, by, 22);
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate(a * 3);
            ctx.fillStyle = "#f3f0ff";
            ctx.fillRect(-5, -1.5, 10, 3);
            ctx.fillRect(-1.5, -5, 3, 10);
            ctx.restore();
          }
          ctx.globalCompositeOperation = "source-over";
        }
        if (r.weapons.wing > 0) for (const side of [-1, 1]) spr(ctx, WING_ART, r.x + side * 30, r.y + 4, 2);
        if (!blink) {
          ctx.globalCompositeOperation = "lighter";
          glowAt(ctx, "#ffd43b", r.x, r.y + 13, 14 + Math.random() * 6);
          ctx.globalCompositeOperation = "source-over";
          spr(ctx, SHIP_ART, r.x, r.y, 2);
        }
      }

      // HUD
      ctx.setTransform(R, 0, 0, R, 0, 0);
      const need = xpForLevel(r.level);
      ctx.fillStyle = "#00000088";
      ctx.fillRect(0, 0, W, 6);
      ctx.fillStyle = "#3bc9db";
      ctx.fillRect(0, 0, W * Math.min(1, r.xp / need), 6);
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(`Lv ${r.level}`, 8, 12);
      ctx.fillStyle = "#ffe066";
      ctx.fillText(fill((COPY[locale] ?? COPY.en).kills, r.kills.toLocaleString()), 56, 12);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ff8787";
      const hearts = Math.max(0, r.hearts);
      ctx.fillText(hearts <= 6 ? "♥".repeat(hearts) : `♥×${hearts}`, W - 8, 12);
      // the stage timer, or the boss's health once it is here
      const bar = r.boss && !r.boss.dead ? r.boss.hp / r.boss.maxHp : 1 - Math.min(1, r.time / r.spec.duration);
      ctx.fillStyle = "#00000088";
      ctx.fillRect(8, 32, W - 16, 5);
      ctx.fillStyle = r.boss ? "#ff6b6b" : "#ffd43b";
      ctx.fillRect(8, 32, (W - 16) * Math.max(0, bar), 5);

      if (fx.banner) {
        const a = Math.min(1, fx.banner.life * 2);
        ctx.globalAlpha = a;
        ctx.textAlign = "center";
        ctx.fillStyle = "#000000aa";
        ctx.fillRect(0, H * 0.3 - 6, W, fx.banner.sub ? 62 : 40);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 20px system-ui, sans-serif";
        ctx.fillText(fx.banner.text, W / 2, H * 0.3);
        if (fx.banner.sub) {
          ctx.font = "13px system-ui, sans-serif";
          ctx.fillStyle = "#ffe066";
          wrapText(ctx, fx.banner.sub, W / 2, H * 0.3 + 28, W - 24, 16);
        }
        ctx.globalAlpha = 1;
      }
      if (fx.pop) {
        ctx.globalAlpha = Math.min(1, fx.pop.life * 3);
        ctx.textAlign = "center";
        ctx.font = "bold 18px system-ui, sans-serif";
        ctx.fillStyle = "#66d9e8";
        ctx.fillText(fx.pop.text, r.x, r.y - 40 - (0.9 - fx.pop.life) * 30);
        ctx.globalAlpha = 1;
      }
      if (fx.hurt > 0) {
        ctx.fillStyle = `rgba(255, 60, 60, ${fx.hurt * 0.35})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (fx.flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${fx.flash * 0.8})`;
        ctx.fillRect(0, 0, W, H);
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const r = runRef.current;
      if (r) {
        const { started: go, paused: hold } = live.current;
        if (go && !hold && !r.over && !r.cards) {
          // keyboard
          let kx = 0;
          let ky = 0;
          const k = keys.current;
          if (k.has("ArrowLeft") || k.has("a")) kx -= 1;
          if (k.has("ArrowRight") || k.has("d")) kx += 1;
          if (k.has("ArrowUp") || k.has("w")) ky -= 1;
          if (k.has("ArrowDown") || k.has("s")) ky += 1;
          if (kx || ky) steer(r, r.x + kx * KEY_SPEED * dt, r.y + ky * KEY_SPEED * dt);
          acc += dt;
          let n = 0;
          while (acc >= DT && n < 4 && !r.over && !r.cards) {
            acc -= DT;
            step(r);
            n += 1;
          }
          if (n === 4) acc = 0;
          handleEvents(r, now);
          if (r.cards) {
            setCards(r.cards);
            acc = 0;
          }
          if (r.over) {
            const won = r.won;
            const coins = bankedCoins(r);
            const nextMeta = { ...metaRef.current, coins: metaRef.current.coins + coins };
            saveMeta(nextMeta);
            metaRef.current = nextMeta;
            if (won) setCleared(markStageCleared(SWARM_SLUG, r.spec.stage, STAGE_COUNT));
            else cues.current?.play("lose");
            setOver({ won, stars: starsFor(r), kills: r.kills, coins });
          }
        } else {
          handleEvents(r, now);
        }
        stepFx(fxRef.current, go && !hold && !r.cards ? dt : dt * 0.25);
        draw(r, go && !hold && !r.cards ? dt : 0);
      }
      // drop to a lighter canvas if frames run long
      frames += 1;
      if (dt > 0.026) slow += 1;
      if (frames >= 90) {
        if (slow > 40 && R > 1) {
          R = 1;
          sizeCanvas();
        }
        frames = 0;
        slow = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [locale, saveMeta]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "a", "d", "w", "s"].includes(k)) return;
      if (!containerRef.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      keys.current.add(k);
      if (!live.current.started) setStarted(true);
      if (k.startsWith("Arrow")) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [containerRef]);

  const toLogical = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = runRef.current;
    if (!r || r.over) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toLogical(e);
    drag.current = { id: e.pointerId, px: p.x, py: p.y, sx: r.x, sy: r.y };
    if (!started) setStarted(true);
    if (paused) setPaused(false);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    const r = runRef.current;
    if (!d || !r || d.id !== e.pointerId || r.cards || r.over) return;
    const p = toLogical(e);
    steer(r, d.sx + (p.x - d.px) * 1.15, d.sy + (p.y - d.py) * 1.15);
    // keep the anchor fresh at the walls so turning back responds at once
    if (r.x !== d.sx + (p.x - d.px) * 1.15) {
      d.px = p.x;
      d.sx = r.x;
    }
    if (r.y !== d.sy + (p.y - d.py) * 1.15) {
      d.py = p.y;
      d.sy = r.y;
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const pick = (i: number) => {
    const r = runRef.current;
    if (!r?.cards) return;
    chooseCard(r, i);
    cues.current?.play("pick");
    haptics.current?.fire("tap");
    setCards(r.cards);
    // the finger that tapped the card starts a fresh drag
    drag.current = null;
  };

  const toggleMute = () => {
    const nx = !muted;
    setMuted(nx);
    cues.current?.setMuted(nx);
    writeMutedPref(MUTE_KEY, nx);
  };

  const buy = (id: MetaId) => {
    const nx = buyMeta(meta, id);
    if (nx === meta) return;
    metaRef.current = nx;
    saveMeta(nx);
    cues.current?.play("pick");
    haptics.current?.fire("place");
  };

  const spec = SWARM_STAGES[stage];
  const chapterName = (c.chapters[spec.chapter] ?? c.chapters[0])[0];

  const shop = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">{c.shop}</p>
        <Badge variant="secondary">
          <span className="flex items-center gap-1">
            <Coins className="size-3.5" aria-hidden="true" />
            <span>{meta.coins.toLocaleString()}</span>
          </span>
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">{c.shopHint}</p>
      <div className="grid grid-cols-2 gap-2">
        {META_IDS.map((id) => {
          const lv = meta.levels[id];
          const maxed = lv >= META_MAX[id];
          const cost = metaCost(id, lv);
          const [name, desc] = c.metas[id];
          return (
            <Button key={id} variant="outline" className="h-auto min-h-14 justify-start whitespace-normal text-left" disabled={maxed || meta.coins < cost} onClick={() => buy(id)}>
              <span className="flex flex-col items-start gap-0.5">
                <span className="text-sm font-bold">
                  {name} {lv}/{META_MAX[id]}
                </span>
                <span className="text-xs font-normal text-muted-foreground">{desc}</span>
                <span className="text-xs font-semibold text-warning">{maxed ? c.max : `🪙 ${cost.toLocaleString()}`}</span>
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      ref={containerRef}
      data-game={SWARM_SLUG}
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col items-center gap-2 overflow-y-auto overscroll-none bg-background p-2" : "mx-auto w-full max-w-md space-y-2"}
    >
      <div className="flex w-full max-w-md min-h-12 flex-wrap items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{chapterName}</Badge>
          <Badge variant="outline">
            <span className="flex items-center gap-1">
              <Coins className="size-3.5" aria-hidden="true" />
              <span>{meta.coins.toLocaleString()}</span>
            </span>
          </Badge>
        </div>
        <div className="ml-auto flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" className="size-11" onClick={() => setPaused((p) => !p)} disabled={!started || Boolean(over)} aria-label={paused ? c.resume : c.pause}>
            {paused ? <Play className="size-5" /> : <Pause className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={() => start(stage)} aria-label={c.again}>
            <RotateCcw className="size-5" />
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={toggleMute} aria-label={muted ? c.unmute : c.mute}>
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={togglePortal} aria-label={isImmersive ? c.exitFull : c.full}>
            {isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
          </Button>
        </div>
      </div>

      <div className="relative mx-auto w-fit max-w-full">
        <canvas
          ref={canvasRef}
          width={W * 2}
          height={H * 2}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`pixelated block touch-none select-none rounded-2xl border-4 border-border bg-black ${isImmersive ? "arcade-fit-height" : "h-auto w-full max-w-sm"}`}
          aria-label={c.help}
        />
        {!started && !over ? (
          <div className="pointer-events-none absolute inset-x-4 bottom-24 text-center" aria-hidden="true">
            <span className="inline-block animate-pulse rounded-2xl bg-background/85 px-4 py-2 text-base font-bold shadow">👆 {c.start}</span>
          </div>
        ) : null}
        {paused && !over && !cards ? (
          <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-background/60">
            <Button className="min-h-12" onClick={() => setPaused(false)}>
              <Play className="size-4" />
              <span>{c.resume}</span>
            </Button>
          </div>
        ) : null}
        {cards && !over ? (
          <div className="absolute inset-0 flex flex-col justify-center gap-2 rounded-2xl bg-background/70 p-3" role="dialog" aria-label={c.pick}>
            <p className="text-center text-lg font-bold">{c.pick}</p>
            {cards.map((card, i) => {
              const [name, desc] = c.cards[card.id];
              return (
                <Button key={`${card.id}-${i}`} variant="outline" className="h-auto min-h-16 justify-start whitespace-normal text-left" onClick={() => pick(i)}>
                  <span className="flex flex-col items-start gap-0.5">
                    <span className="text-base font-bold">
                      {name}
                      {card.id !== "coins" ? <span className="text-primary"> Lv {card.level}</span> : null}
                    </span>
                    <span className="text-sm font-normal text-muted-foreground">{desc}</span>
                  </span>
                </Button>
              );
            })}
          </div>
        ) : null}
        {over ? (
          <div className="absolute inset-0 flex flex-col justify-center gap-2 overflow-y-auto rounded-2xl bg-background/85 p-3 text-center" role="status">
            <p className="text-xl font-bold">{over.won ? c.win : c.lose}</p>
            <p className="text-sm text-muted-foreground">{fill(c.kills, over.kills.toLocaleString())}</p>
            {over.won ? <p className="text-2xl tracking-widest text-warning" aria-label={`${over.stars}/3`}>{"★".repeat(over.stars)}{"☆".repeat(3 - over.stars)}</p> : null}
            <p className="text-base font-bold text-warning">🪙 {fill(c.coins, over.coins.toLocaleString())}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="min-h-12" onClick={() => start(stage)}>
                <RotateCcw className="size-4" />
                <span>{c.again}</span>
              </Button>
              <Button className="min-h-12" disabled={!over.won} onClick={() => start(stage >= STAGE_COUNT - 1 ? 0 : stage + 1)}>
                <span>{stage >= STAGE_COUNT - 1 ? finaleLabel(locale) : c.next}</span>
              </Button>
            </div>
            <div className="rounded-lg border border-border bg-background/90 p-2 text-left">{shop}</div>
          </div>
        ) : null}
      </div>
      <p className="w-full max-w-md text-xs text-muted-foreground">{c.help}</p>

      <details className="w-full max-w-md rounded-lg border border-border p-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.shop}</summary>
        <div className="pt-2">{shop}</div>
      </details>
      <details className="w-full max-w-md rounded-lg border border-border p-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.stages}</summary>
        <div className="space-y-2 pt-2">
          {c.chapters.map(([name, rule], i) => (
            <p key={name} className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                {i * STAGES_PER_CHAPTER + 1}–{(i + 1) * STAGES_PER_CHAPTER}. {name}
              </span>{" "}
              {rule}
            </p>
          ))}
          <StageBar count={STAGE_COUNT} current={stage} cleared={cleared} locale={locale} onSelect={(i) => start(i)} />
        </div>
      </details>
    </div>
  );
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number): void {
  // CJK has no spaces, so break by character when a word alone is too wide
  const words = /\s/.test(text) ? text.split(/(\s+)/) : Array.from(text);
  let line = "";
  let yy = y;
  for (const w of words) {
    const test = line + w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line.trim(), x, yy);
      line = w;
      yy += lh;
    } else line = test;
  }
  if (line.trim()) ctx.fillText(line.trim(), x, yy);
}
