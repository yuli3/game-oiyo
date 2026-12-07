import type { Locale } from "../i18n";
import { CATALOG_GAMES } from "./game-recommendations";

/**
 * Game families (2026-12-07).
 *
 * A 2026-12-02 critique found games that look like duplicates of another game on
 * the site. Every page stays (no redirect, no noindex, no canonical change); the
 * look-alikes are grouped here so each page shows its siblings and says, in one
 * line, what it does differently. `angle` describes the member itself, written
 * from its component and guide, not as marketing copy.
 */
export interface GameFamilyMember {
  slug: string;
  angle: Record<Locale, string>;
}

export interface GameFamily {
  id: string;
  name: Record<Locale, string>;
  blurb: Record<Locale, string>;
  members: GameFamilyMember[];
}

type T = Record<Locale, string>;
const t = (ko: string, en: string, ja: string, zh: string, fr: string, es: string): T => ({ ko, en, ja, zh, fr, es });

export const GAME_FAMILIES: GameFamily[] = [
  {
    id: "word-puzzles",
    name: t("단어 퍼즐", "Word puzzles", "ことばパズル", "文字谜题", "Jeux de mots", "Juegos de palabras"),
    blurb: t(
      "글자와 단어를 맞히는 게임들이에요. 단서가 무엇이고 무엇을 움직이는지가 서로 달라요.",
      "Games about finding letters and words. They differ in the clue you get and what you move.",
      "文字や単語を当てるゲームです。手がかりと動かすものがそれぞれ違います。",
      "这些都是猜字母和单词的游戏，区别在于给出的线索和你移动的东西。",
      "Des jeux où l'on trouve des lettres et des mots. Ils diffèrent par l'indice reçu et ce que l'on déplace.",
      "Juegos de encontrar letras y palabras. Cambian la pista que recibes y lo que mueves.",
    ),
    members: [
      { slug: "word-stack", angle: t("이웃한 글자를 이어 단어를 만들고, 아래에서 줄이 계속 올라와요.", "Chain neighboring letters into words while new rows push up from below.", "隣り合う文字をつないで単語を作り、下から列がせり上がってきます。", "连接相邻字母组成单词，同时新的一行不断从下方顶上来。", "Reliez des lettres voisines en mots pendant que de nouvelles rangées montent par le bas.", "Une letras vecinas en palabras mientras suben filas nuevas desde abajo.") },
      { slug: "word-waffle", angle: t("와플 판에서 글자를 맞바꿔 풀어요. 정해진 판을 날짜와 상관없이 언제든 골라 다시 풀 수 있어요.", "Swap letters on a waffle grid, picking from a set of fixed boards you can replay any time, whatever the date.", "ワッフル盤で文字を入れ替えて解きます。決まった盤から好きなものを選び、日付に関係なくいつでも解き直せます。", "在华夫饼盘面上交换字母；从一组固定盘面中任选，不受日期限制，随时重玩。", "Échangez des lettres sur une grille en gaufre, choisie parmi une série de grilles fixes à rejouer quand vous voulez, quelle que soit la date.", "Intercambia letras en una rejilla de gofre, elegida entre una serie de rejillas fijas que repites cuando quieras, sin depender de la fecha.") },
      { slug: "letter-swap", angle: t("글자를 맞바꿔 푸는 하루 한 판이에요. 판은 날짜로 정해지고, 한국어는 작은 3×3 판으로 풀어요.", "Swap letters on one board a day, set by the date; in Korean it is a small 3×3 grid.", "文字を入れ替えて解く1日1問です。盤は日付で決まり、韓国語では小さな3×3の盤になります。", "交换字母的每日一局，盘面按日期生成；韩语版是较小的3×3盘面。", "Échangez des lettres sur une grille par jour, fixée par la date ; en coréen, c'est une petite grille 3×3.", "Intercambia letras en un tablero al día, fijado por la fecha; en coreano es una rejilla pequeña de 3×3.") },
      { slug: "five-letter-guess", angle: t("다섯 글자 단어 하나를 여섯 번 안에 추측해요. 색이 글자 위치를 알려 줘요.", "Guess one five-letter word in six tries; colors tell you where letters belong.", "5文字の単語を6回以内に当てます。色が文字の位置を教えてくれます。", "六次内猜出一个五字母单词，颜色提示字母的位置。", "Trouvez un mot de cinq lettres en six essais ; les couleurs indiquent la place des lettres.", "Adivina una palabra de cinco letras en seis intentos; los colores indican dónde va cada letra.") },
      { slug: "word-warmth", angle: t("한국어 단어를 넣으면 정답과 뜻이 얼마나 가까운지 순위로 알려 줘요.", "Type a Korean word and get a rank for how close its meaning is to the answer.", "韓国語の単語を入れると、答えと意味がどれだけ近いか順位で示します。", "输入韩语单词，按含义与答案的接近程度给出排名。", "Tapez un mot coréen et recevez un rang selon la proximité de sens avec la réponse.", "Escribe una palabra coreana y recibe un puesto según lo cerca que esté su significado.") },
      { slug: "word-groups", angle: t("단어 16개를 공통 주제로 네 묶음으로 나눠요. 실수는 세 번까지예요.", "Sort 16 words into four themed groups before your fourth mistake.", "16語を共通テーマで4グループに分けます。ミスは3回までです。", "把16个词按共同主题分成四组，第四次出错前完成。", "Classez 16 mots en quatre groupes thématiques avant la quatrième erreur.", "Separa 16 palabras en cuatro grupos temáticos antes del cuarto error.") },
    ],
  },
  {
    id: "row-rule-rooms",
    name: t("규칙 방 퍼즐", "Rule-room puzzles", "ルール部屋パズル", "规则房间谜题", "Salles à règles", "Salas de reglas"),
    blurb: t(
      "몇 가지 동작만으로 판을 목표 모양에 맞추는 퍼즐이에요. 판의 모양과 동작 규칙이 서로 달라요.",
      "Puzzles where a few actions must turn the board into a target. The board shape and the action rules differ.",
      "わずかな操作で盤を目標の形にするパズルです。盤の形と操作のルールが違います。",
      "只用几种操作把棋盘变成目标样子的谜题，棋盘形状和操作规则各不相同。",
      "Des énigmes où quelques actions doivent amener le plateau à une cible. La forme du plateau et les règles changent.",
      "Acertijos en los que unas pocas acciones deben llevar el tablero a un objetivo. Cambian la forma y las reglas.",
    ),
    members: [
      { slug: "quiet-hunt", angle: t("한 줄 들판에서 읽기와 찍기로 발자국과 바람을 표식에 맞춰요.", "On a one-row field, read and shoot to match footprints and wind to the mark.", "1列の野原で「読む」と「撃つ」を使い、足跡と風を目印に合わせます。", "在一排田野上用“读”和“射”让脚印和风对上标记。", "Sur un champ d'une rangée, lisez et tirez pour aligner traces et vent sur la marque.", "En un campo de una fila, lee y dispara para igualar huellas y viento con la marca.") },
      { slug: "sentence-dungeon", angle: t("녹이기·끄기·말리기 세 문장으로 불·물·얼음 복도를 바꿔요.", "Three sentences (melt, quench, dry) rewrite a corridor of fire, water and ice.", "溶かす・消す・乾かすの3つの文で火・水・氷の廊下を変えます。", "用融化、熄灭、晾干三句话改写火、水、冰组成的走廊。", "Trois phrases (fondre, éteindre, sécher) transforment un couloir de feu, d'eau et de glace.", "Tres frases (derretir, apagar, secar) cambian un pasillo de fuego, agua y hielo.") },
      { slug: "screen-kingdom", angle: t("표식이 선 칸이 동쪽 칸의 층을 받아 높이를 맞춰요.", "The marked plot takes a story from its east neighbor until the heights match.", "目印のマスが東隣から階を受け取り、高さを合わせます。", "标记所在的格子从东边邻格拿走一层，直到高度对上。", "La parcelle marquée prend un étage à sa voisine de l'est jusqu'à égaliser les hauteurs.", "La parcela marcada toma un piso de su vecina del este hasta igualar las alturas.") },
      { slug: "reverse-dungeon", angle: t("한 줄이 아니라 입체 던전의 층을 돌려 문을 하나만 열어 걸어요.", "Not a row but a 3D dungeon: turn its slices so only one door is open to step.", "1列ではなく立体ダンジョンの層を回し、扉が1つだけ開いたときに進みます。", "不是一排而是立体地牢：旋转层面，只开一扇门时才前进。", "Pas une rangée mais un donjon en 3D : tournez ses tranches pour n'ouvrir qu'une porte.", "No es una fila sino una mazmorra 3D: gira sus capas para dejar una sola puerta abierta.") },
    ],
  },
  {
    id: "slicing-3d",
    name: t("3D 썰기", "3D slicing", "3D スライス", "3D 切割", "Découpe en 3D", "Cortes en 3D"),
    blurb: t(
      "칼날로 물체를 베는 3D 게임이에요. 리듬에 맞추는지, 칼을 던져 꽂는지가 달라요.",
      "3D games about cutting things with a blade: one plays to a beat, the other throws a knife.",
      "刃で物を切る3Dゲームです。リズムに合わせるか、ナイフを投げて刺すかが違います。",
      "用刀刃切东西的3D游戏，一个跟着节拍，一个是抛刀插中。",
      "Des jeux 3D où l'on tranche avec une lame : l'un suit le rythme, l'autre lance un couteau.",
      "Juegos 3D de cortar con una hoja: uno sigue el ritmo y el otro lanza un cuchillo.",
    ),
    members: [
      { slug: "beat-slice-3d", angle: t("다가오는 블록을 화살표 방향으로, 박자에 맞춰 베는 리듬 게임이에요.", "A rhythm game: slash incoming blocks in their arrow direction on the beat.", "迫るブロックを矢印の向きに、拍に合わせて斬るリズムゲームです。", "节奏游戏：按箭头方向、踩着节拍劈开迎面而来的方块。", "Jeu de rythme : tranchez les blocs dans le sens de leur flèche, en mesure.", "Juego de ritmo: corta los bloques en la dirección de su flecha, a tiempo.") },
      { slug: "blade-drop-3d", angle: t("탭으로 칼을 뛰어 돌려 과일을 베고, 마지막 표적에 꽂아요.", "Tap to flip a knife through fruit and stick it in the final target.", "タップでナイフを跳ねさせて果物を切り、最後の的に刺します。", "点击让刀翻转切开水果，最后插中目标。", "Touchez pour faire sauter un couteau à travers les fruits et le planter dans la cible.", "Toca para que el cuchillo salte, corte fruta y se clave en el blanco final.") },
    ],
  },
  {
    id: "factories",
    name: t("공장 자동화", "Factory builders", "工場づくり", "工厂经营", "Usines", "Fábricas"),
    blurb: t(
      "생산 라인을 이어 물건을 만드는 공장 게임이에요. 직접 배치하는지, 정해진 라인을 운영하는지가 달라요.",
      "Factory games about production lines: one has you lay out the line, the other has you run a fixed one.",
      "生産ラインをつないで物を作る工場ゲームです。自分で配置するか、決まったラインを運営するかが違います。",
      "连起生产线制造产品的工厂游戏，一个自己布置，一个经营固定流水线。",
      "Des jeux d'usine : dans l'un vous tracez la chaîne, dans l'autre vous gérez une chaîne fixe.",
      "Juegos de fábrica: en uno trazas la línea y en el otro gestionas una línea fija.",
    ),
    members: [
      { slug: "belt-factory", angle: t("격자에 채굴기·용광로·벨트를 직접 놓아 과학 팩 라인을 짜요.", "Place miners, smelters and belts on a grid yourself to build a science-pack line.", "グリッドに採掘機・溶鉱炉・ベルトを自分で置き、サイエンスパックのラインを組みます。", "亲手在网格上摆放矿机、熔炉和传送带，搭建科技包生产线。", "Posez vous-même mineurs, fonderies et convoyeurs sur une grille pour produire des packs scientifiques.", "Coloca tú mismo mineros, fundiciones y cintas en una cuadrícula para producir paquetes de ciencia.") },
      { slug: "cheese-factory", angle: t("정해진 치즈 공정에서 품종과 숙성 온도를 고르고 번 돈으로 설비를 늘려요.", "Run a fixed cheese line: pick varieties, set cellar temperature, reinvest profits.", "決まったチーズ工程で品種と熟成温度を選び、稼いだお金で設備を増やします。", "在固定的奶酪工序中选品种、调熟成温度，再用收入扩建设备。", "Gérez une chaîne fromagère fixe : choisissez la variété, réglez la cave, réinvestissez.", "Gestiona una línea de queso fija: elige variedad, ajusta la cava y reinvierte.") },
    ],
  },
  {
    id: "ice-timing",
    name: t("얼음 두드리기", "Striking ice", "氷を打つ", "敲冰", "Frapper la glace", "Golpear el hielo"),
    blurb: t(
      "얼음을 때리는 순간을 맞히는 타이밍 게임이에요. 무엇을, 왜 때리는지가 달라요.",
      "Timing games about when to strike ice. What you hit, and why, is different.",
      "氷を打つ瞬間を合わせるタイミングゲームです。何を、なぜ打つかが違います。",
      "掌握敲冰时机的游戏，敲什么、为什么敲各不相同。",
      "Des jeux de timing sur le moment de frapper la glace. Ce qu'on frappe, et pourquoi, change.",
      "Juegos de sincronía sobre cuándo golpear el hielo. Cambia qué golpeas y por qué.",
    ),
    members: [
      { slug: "ice-climb", angle: t("힘 막대의 초록 구간에서 손을 떼 얼음 종류에 맞는 세기로 찍으며 올라가요.", "Release the power bar in the green band to hit each kind of ice just hard enough to climb.", "パワーバーの緑の範囲で離し、氷の種類に合う強さで打ちながら登ります。", "在力量条的绿色区间松手，按冰的种类用合适力度凿冰向上爬。", "Relâchez la jauge dans la zone verte pour frapper chaque glace avec la bonne force et grimper.", "Suelta la barra en la franja verde para golpear cada hielo con la fuerza justa y subir.") },
      { slug: "icicle-knock", angle: t("처마의 고드름을 0.45초 뒤 사람 위치를 보고 떨어뜨려요.", "Knock icicles off the eaves, judging where walkers will be 0.45 s later.", "軒先のつららを、0.45秒後の通行人の位置を読んで落とします。", "预判0.45秒后行人的位置，再敲落屋檐的冰柱。", "Faites tomber les glaçons du toit en prévoyant où seront les passants 0,45 s plus tard.", "Tira los carámbanos del alero calculando dónde estará la gente 0,45 s después.") },
    ],
  },
  {
    id: "ice-races",
    name: t("빙판 레이스", "Races on ice", "氷上レース", "冰上竞速", "Courses sur glace", "Carreras sobre hielo"),
    blurb: t(
      "얼어붙은 호수와 개울을 건너는 레이스예요. 무엇을 타고, 무엇을 조심하는지가 달라요.",
      "Races across frozen water, a lake or a stream. The vehicle and the danger are different.",
      "凍った湖や小川を渡るレースです。乗り物と気をつけることが違います。",
      "横穿结冰的湖面或小溪的竞速，交通工具和要提防的东西不同。",
      "Des courses sur l'eau gelée, un lac ou un ruisseau. Le véhicule et le danger changent.",
      "Carreras sobre agua helada, un lago o un arroyo. Cambian el vehículo y el peligro.",
    ),
    members: [
      { slug: "ice-road", angle: t("무거운 트럭으로 언 호수를 건너요. 얼음 밑 물결이 겹쳐 금이 가는 속도 구간을 피하거나 빠르게 지나가요.", "Drive a heavy truck across a frozen lake; keep out of, or rush through, the speed band where the wave under the ice cracks it.", "重いトラックで凍った湖を渡ります。氷の下の波で割れる速度帯を避けるか、素早く抜けます。", "驾驶重型卡车横穿结冰湖面，避开或快速穿过冰下水波会把冰压裂的速度区间。", "Conduisez un camion lourd sur un lac gelé ; évitez, ou traversez vite, la plage de vitesse où la vague sous la glace la fend.", "Conduce un camión pesado por un lago helado; evita, o cruza rápido, la franja de velocidad en la que la ola bajo el hielo lo agrieta.") },
      { slug: "ice-sledge", angle: t("양손 꼬챙이를 번갈아 밀어 썰매를 몰고 아이들과 순위를 다퉈요.", "Alternate left and right sticks to push a sledge and beat the other kids.", "左右の突き棒を交互に押してそりを進め、子どもたちと順位を争います。", "左右冰锥交替撑动雪橇，和孩子们争名次。", "Poussez la luge en alternant bâton gauche et droit pour battre les autres enfants.", "Empuja el trineo alternando el palo izquierdo y el derecho para ganar a los demás niños.") },
    ],
  },
  {
    id: "winter-sports",
    name: t("겨울 스포츠", "Winter sports", "ウインタースポーツ", "冬季运动", "Sports d'hiver", "Deportes de invierno"),
    blurb: t(
      "눈과 얼음 위 기록 경기예요. 조작 방식과 겨루는 기준이 달라요.",
      "Timed or scored events on snow and ice. The controls and the measure you chase differ.",
      "雪と氷の上の記録競技です。操作と競う基準が違います。",
      "雪地与冰面上的计时或计分项目，操作方式和比拼标准各异。",
      "Des épreuves chronométrées ou notées sur neige et glace. Les commandes et l'objectif changent.",
      "Pruebas de tiempo o puntuación sobre nieve y hielo. Cambian los controles y la meta.",
    ),
    members: [
      { slug: "speed-skate", angle: t("왼발·오른발을 박자 막대에 맞춰 눌러 반투명 라이벌보다 먼저 들어와요.", "Tap left and right legs on the timing bar to finish before the ghost rival.", "左足・右足をタイミングバーに合わせて押し、半透明のライバルより先にゴールします。", "按节奏条交替按左右腿，赶在半透明对手之前冲线。", "Poussez jambe gauche et droite en rythme pour finir avant le rival fantôme.", "Empuja con la pierna izquierda y la derecha a tiempo para llegar antes que el rival fantasma.") },
      { slug: "snow-sled", angle: t("손가락을 따라 썰매를 꺾어 빨강·파랑 깃발 사이를 지나는 회전 경기예요.", "A slalom: steer the sled toward your finger and pass between red and blue flags.", "指の方へそりを曲げ、赤と青の旗の間を抜ける回転競技です。", "回转赛：雪橇跟着手指转向，穿过红蓝旗门。", "Un slalom : dirigez la luge vers votre doigt entre les drapeaux rouges et bleus.", "Un eslalon: gira el trineo hacia tu dedo y pasa entre banderas rojas y azules.") },
      { slug: "ski-jump", angle: t("도약대 끝에서 손을 떼고 공중 자세를 지켜 비거리와 자세 점수를 받아요.", "Release at the table tip and hold your air posture for distance and style points.", "踏切の先端で離し、空中姿勢を保って飛距離と飛型点を取ります。", "在跳台尖端松手，保持空中姿势，拿距离分和姿势分。", "Lâchez au bout du tremplin et tenez la position en vol pour la distance et le style.", "Suelta al final del trampolín y mantén la postura en el aire para sumar distancia y estilo.") },
    ],
  },
  {
    id: "duels",
    name: t("친구와 겨루기", "Duels with friends", "友だちと対決", "好友对决", "Duels entre amis", "Duelos con amigos"),
    blurb: t(
      "상대와 맞붙는 대결 게임이에요. 한 화면에서 겨루는지, 링크로 기록을 보내는지가 달라요.",
      "Head-to-head games: one is played on the same screen, the other is sent as a link.",
      "相手と対決するゲームです。同じ画面で戦うか、リンクで記録を送るかが違います。",
      "正面对决的游戏：一个在同一屏幕上比，一个通过链接发送成绩。",
      "Des jeux en face à face : l'un se joue sur le même écran, l'autre s'envoie par lien.",
      "Juegos cara a cara: uno se juega en la misma pantalla y el otro se envía por enlace.",
    ),
    members: [
      { slug: "kite-duel", angle: t("연줄을 엇걸고 더 빨리 휘둘러 상대 줄을 끊는 연싸움이에요. 둘이서 한 화면도 돼요.", "Cross strings and whip faster to cut the rival's kite; two can share one screen.", "糸を交差させて速く振り、相手の糸を切る凧合戦です。2人で同じ画面でも遊べます。", "让风筝线交叉、挥得更快来割断对手的线，也能两人同屏。", "Croisez les fils et fouettez plus vite pour couper le cerf-volant adverse ; jouable à deux.", "Cruza los hilos y agita más rápido para cortar la cometa rival; se puede jugar a dos.") },
      { slug: "link-duel", angle: t("셈·색 찾기·기억 등 열 판 미니 문제를 풀고 점수를 링크로 친구에게 보내요.", "Ten quick rounds of sums, odd colors and memory, then send your score as a link.", "計算・色探し・記憶など10問を解き、スコアをリンクで友だちに送ります。", "完成算数、找色、记忆等十轮小题，再把分数用链接发给朋友。", "Dix manches rapides (calcul, couleur intruse, mémoire), puis envoyez votre score par lien.", "Diez rondas rápidas de sumas, colores y memoria, y luego envía tu puntuación por enlace.") },
    ],
  },
  {
    id: "untangle",
    name: t("엉킨 줄 풀기", "Untangling", "もつれほどき", "解开缠绕", "Démêler", "Desenredar"),
    blurb: t(
      "엇갈린 줄이 하나도 없게 점을 옮기는 퍼즐이에요. 옮기는 방식이 달라요.",
      "Puzzles where you move points until no lines cross. How you move them differs.",
      "交差する線がなくなるまで点を動かすパズルです。動かし方が違います。",
      "移动节点直到没有线交叉的谜题，移动方式不同。",
      "Des puzzles où l'on déplace des points jusqu'à ce qu'aucune ligne ne se croise. Le déplacement change.",
      "Rompecabezas en los que mueves puntos hasta que ninguna línea se cruce. Cambia cómo los mueves.",
    ),
    members: [
      { slug: "kite-tangle", angle: t("연을 하늘 아무 곳으로나 끌어 놓을 수 있어요.", "Drag kites anywhere in the sky.", "凧を空のどこへでも引っぱって置けます。", "风筝可以拖到天空任何位置。", "Faites glisser les cerfs-volants n'importe où dans le ciel.", "Arrastra las cometas a cualquier punto del cielo.") },
      { slug: "cable-knot", angle: t("플러그는 빈 콘센트로만 옮길 수 있고, 정해진 횟수 안에 풀어야 해요.", "Plugs only move to empty sockets, and you have a limited number of moves.", "プラグは空いたコンセントにしか移せず、手数に制限があります。", "插头只能移到空插座，而且步数有限。", "Les fiches ne vont que dans des prises libres, avec un nombre de coups limité.", "Los enchufes solo van a tomas libres y tienes movimientos limitados.") },
    ],
  },
  {
    id: "water-sort",
    name: t("물 정렬", "Water sort", "水ソート", "水排序", "Tri d'eau", "Ordenar agua"),
    blurb: t(
      "색깔 물을 부어 한 통에 한 색만 남기는 퍼즐이에요. 화면 방식이 달라요.",
      "Pour colored water until each container holds one color. The presentation differs.",
      "色水を注いで1本に1色だけにするパズルです。見せ方が違います。",
      "倒彩色水，让每个容器只剩一种颜色，呈现方式不同。",
      "Versez l'eau colorée jusqu'à ce que chaque récipient ait une seule couleur. La présentation change.",
      "Vierte agua de colores hasta que cada recipiente tenga un solo color. Cambia la presentación.",
    ),
    members: [
      { slug: "water-sort", angle: t("평면 시험관으로 푸는 기본판이에요.", "The flat version with test tubes.", "平面の試験管で解く基本版です。", "用平面试管的基础版。", "La version plate, avec des éprouvettes.", "La versión plana, con tubos de ensayo.") },
      { slug: "water-sort-3d", angle: t("3D 비커를 들어 올려 붓는 입체판이에요.", "The 3D version: lift a beaker and pour.", "3Dのビーカーを持ち上げて注ぐ立体版です。", "3D版：拿起烧杯倒水。", "La version 3D : soulevez un bécher et versez.", "La versión 3D: levanta un vaso y vierte.") },
    ],
  },
  {
    id: "patience",
    name: t("카드 솔리테어", "Patience card games", "ソリティア", "纸牌接龙", "Réussites", "Solitarios de cartas"),
    blurb: t(
      "혼자 카드를 정리하는 솔리테어예요. 쌓는 규칙과 빈칸 쓰임이 달라요.",
      "One-player card sorting. The stacking rules and the use of free space differ.",
      "1人でカードを整理するソリティアです。積み方と空きの使い方が違います。",
      "单人整理纸牌，叠放规则和空位用法不同。",
      "Des réussites à un joueur. Les règles d'empilement et l'usage des cases libres changent.",
      "Solitarios para un jugador. Cambian las reglas para apilar y el uso de huecos.",
    ),
    members: [
      { slug: "solitaire", angle: t("색을 번갈아 내려 쌓고 무늬별로 A부터 올리는 클론다이크예요.", "Klondike: build down in alternating colors and up by suit from the ace.", "色を交互に下へ積み、マークごとにAから上げるクロンダイクです。", "克朗代克：红黑交替向下叠，再按花色从A往上收。", "Klondike : descendez en alternant les couleurs et montez par couleur depuis l'as.", "Klondike: baja alternando colores y sube por palo desde el as.") },
      { slug: "spider-cards", angle: t("열 줄에서 무늬 상관없이 쌓고, 같은 무늬 K~A 여덟 묶음을 걷어요.", "Ten columns, stack regardless of suit, and clear eight same-suit King-to-Ace runs.", "10列で絵柄を問わず積み、同じマークのK〜Aを8組取り除きます。", "十列不分花色叠放，清掉八组同花色K到A。", "Dix colonnes, empilez sans tenir compte de la couleur et retirez huit suites Roi-As.", "Diez columnas, apila sin mirar el palo y retira ocho escaleras de Rey a As.") },
      { slug: "freecell", angle: t("빈 셀 네 칸을 임시 보관소로 써서 모든 카드를 파운데이션에 올려요.", "Use four free cells as temporary storage to move every card to the foundations.", "4つのフリーセルを一時置き場にして、全カードを組札に上げます。", "用四个空当暂存，把所有牌移到收牌区。", "Quatre cases libres servent de dépôt temporaire pour monter toutes les cartes aux fondations.", "Cuatro celdas libres sirven de depósito temporal para subir todas las cartas a las bases.") },
    ],
  },
  {
    id: "line-up",
    name: t("줄 잇기 보드", "Line-up boards", "並べるボード", "连子棋", "Alignements", "Tableros de alinear"),
    blurb: t(
      "상대보다 먼저 한 줄을 만드는 보드게임이에요. 판 크기와 줄 길이가 달라요.",
      "Board games about making a line before your opponent. Board size and line length differ.",
      "相手より先に一列を作るボードゲームです。盤の大きさと列の長さが違います。",
      "比对手先连成一线的棋类，棋盘大小和连线长度不同。",
      "Des jeux de plateau où il faut aligner avant l'adversaire. Taille du plateau et longueur changent.",
      "Juegos de tablero de alinear antes que el rival. Cambian el tamaño y la longitud de la línea.",
    ),
    members: [
      { slug: "gomoku", angle: t("15×15 판 어디에나 돌을 놓아 다섯 개를 이어요.", "Place stones anywhere on a 15×15 board to connect five.", "15×15の盤のどこにでも石を置き、5つ並べます。", "在15×15棋盘任意位置落子，连成五子。", "Posez vos pierres n'importe où sur un plateau 15×15 pour en aligner cinq.", "Coloca piedras en cualquier punto de un tablero de 15×15 para unir cinco.") },
      { slug: "four-in-a-row", angle: t("세워진 판의 칸에 원판을 떨어뜨려 네 개를 이어요. 중력이 자리를 정해요.", "Drop discs into columns of an upright board to connect four; gravity picks the row.", "立てた盤の列に円盤を落とし、4つ並べます。重力が段を決めます。", "把棋子投进竖立棋盘的列中连成四子，由重力决定落点。", "Laissez tomber des jetons dans les colonnes pour en aligner quatre ; la gravité choisit la ligne.", "Deja caer fichas en las columnas para unir cuatro; la gravedad decide la fila.") },
    ],
  },
  {
    id: "bridges",
    name: t("다리 건너기", "Bridge games", "橋のゲーム", "桥梁游戏", "Ponts", "Puentes"),
    blurb: t(
      "틈을 건너는 다리를 만드는 게임이에요. 설계 퍼즐인지, 한 번의 타이밍인지가 달라요.",
      "Games about spanning a gap: one is an engineering puzzle, the other a one-press timing game.",
      "すき間を渡る橋を作るゲームです。設計パズルか、一回のタイミングかが違います。",
      "搭桥跨越缺口的游戏，一个是结构设计谜题，一个是一次按压的时机游戏。",
      "Des jeux pour franchir un vide : l'un est un puzzle d'ingénierie, l'autre un jeu de timing.",
      "Juegos para cruzar un hueco: uno es un rompecabezas de ingeniería y el otro de sincronía.",
    ),
    members: [
      { slug: "truss-bridge", angle: t("나무·강철 부재로 트러스를 설계하고 트럭 하중 시험으로 응력을 확인해요.", "Design a truss from wood and steel, then watch stress colors as a truck crosses.", "木材と鋼材でトラスを設計し、トラックの荷重試験で応力を確かめます。", "用木材和钢材设计桁架，再看卡车通过时的应力颜色。", "Concevez un treillis en bois et en acier, puis observez les contraintes au passage d'un camion.", "Diseña una celosía de madera y acero y mira las tensiones al pasar un camión.") },
      { slug: "stretch-bridge", angle: t("누르는 동안 막대가 자라고, 놓으면 쓰러져 다음 탑에 닿아야 해요.", "Hold to grow a stick, release to drop it, and it must reach the next tower.", "押している間に棒が伸び、離すと倒れて次の塔に届く必要があります。", "按住让棍子变长，松手后倒下，必须搭到下一座塔。", "Maintenez pour allonger un bâton, relâchez pour qu'il tombe sur la tour suivante.", "Mantén pulsado para alargar un palo y suéltalo para que caiga sobre la siguiente torre.") },
    ],
  },
  {
    id: "dot-series",
    name: t("도트 시리즈", "Dot series", "ドットシリーズ", "像素系列", "Série Dot", "Serie Dot"),
    blurb: t(
      "같은 도트 그림체로 만든 게임이에요. 장르가 서로 달라요.",
      "Games drawn in the same dot-pixel style. The genres are different.",
      "同じドット絵のタッチで作ったゲームです。ジャンルが違います。",
      "用同一种像素画风制作的游戏，类型各不相同。",
      "Des jeux dessinés dans le même style pixel. Les genres diffèrent.",
      "Juegos con el mismo estilo de píxeles. Los géneros son distintos.",
    ),
    members: [
      { slug: "dot-tower", angle: t("탑 네 종류를 짓고 올려 15웨이브를 막는 타워 디펜스예요.", "Tower defense: build and upgrade four tower types to hold off 15 waves.", "4種のタワーを建てて強化し、15ウェーブを防ぐタワーディフェンスです。", "塔防：建造并升级四种塔，守住15波进攻。", "Tower defense : construisez et améliorez quatre tours pour tenir 15 vagues.", "Tower defense: construye y mejora cuatro torres para resistir 15 oleadas.") },
      { slug: "dot-farm", angle: t("밭을 갈고 심고 물 주며 하루씩 넘겨 작물을 파는 농장이에요.", "A farm: till, plant and water, sleep to the next day, then sell your crops.", "畑を耕して植え、水をやり、日を進めて作物を売る農場です。", "农场：翻地、播种、浇水，睡到第二天再卖作物。", "Une ferme : labourez, semez, arrosez, dormez, puis vendez vos récoltes.", "Una granja: ara, siembra y riega, duerme hasta el día siguiente y vende la cosecha.") },
    ],
  },
  {
    id: "daily-one-shot",
    name: t("하루 한 판 오리지널", "Daily one-shot originals", "1日1回オリジナル", "每日一局原创", "Originaux quotidiens", "Originales diarios"),
    blurb: t(
      "한국 표준시로 하루 한 판만 열리는 오리지널 게임이에요. 겨루는 내용이 달라요.",
      "Originals that open one board a day (Korea time). What you are tested on differs.",
      "韓国標準時で1日1回だけ遊べるオリジナルです。試されることが違います。",
      "按韩国标准时间每天只开放一局的原创游戏，考验的内容不同。",
      "Des créations qui n'ouvrent qu'une partie par jour (heure de Corée). L'épreuve diffère.",
      "Originales con una sola partida al día (hora de Corea). Lo que se pone a prueba cambia.",
    ),
    members: [
      { slug: "late-press", angle: t("상대가 움직인 뒤, 숨은 제한 시각 전에 누르는 반응 승부예요.", "A reaction duel: press after the opponent moves but before a hidden limit.", "相手が動いた後、隠れた制限時刻の前に押す反応勝負です。", "反应对决：对手动了之后、隐藏时限之前按下。", "Un duel de réflexes : appuyez après le mouvement adverse, avant une limite cachée.", "Un duelo de reflejos: pulsa después del rival y antes de un límite oculto.") },
      { slug: "last-pixel", angle: t("시야와 발판을 쓸 때마다 몸과 배경 칸이 줄어드는 칸 퍼즐이에요.", "A cell puzzle where each look or plank uses up body or background cells.", "視界や足場を使うたびに体と背景のマスが減るマスパズルです。", "格子谜题：每次开视野或放木板都会消耗身体或背景格。", "Un puzzle de cases où chaque regard ou planche consomme des cases de corps ou de fond.", "Un rompecabezas de casillas: cada mirada o tablón gasta casillas de cuerpo o de fondo.") },
    ],
  },
  {
    id: "numbers",
    name: t("숫자 게임", "Number games", "数字ゲーム", "数字游戏", "Jeux de nombres", "Juegos de números"),
    blurb: t(
      "숫자를 단서로 답을 찾는 게임이에요. 추측인지 길 찾기인지가 달라요.",
      "Games that use numbers as clues: one is guessing, the other is path-finding.",
      "数字を手がかりに答えを探すゲームです。推測か道探しかが違います。",
      "以数字为线索找答案的游戏，一个是猜，一个是找路。",
      "Des jeux où les nombres servent d'indices : l'un est une devinette, l'autre un chemin.",
      "Juegos con números como pista: uno es adivinar y el otro trazar un camino.",
    ),
    members: [
      { slug: "number-guessing", angle: t("업·다운 힌트로 숨은 숫자 하나를 맞혀요.", "Find one hidden number from higher/lower hints.", "アップ・ダウンのヒントで隠れた数字を当てます。", "根据大了/小了的提示猜出隐藏数字。", "Trouvez un nombre caché grâce aux indices plus/moins.", "Encuentra un número oculto con pistas de mayor y menor.") },
      { slug: "number-trail", angle: t("칸을 밟아 길을 내고, 도착했을 때 합이 목표와 같아야 해요.", "Step through cells to the goal so the sum of your path equals the target.", "マスを踏んで道を作り、到着時の合計を目標に合わせます。", "逐格走到终点，路径上的数字之和要等于目标。", "Avancez de case en case jusqu'à l'arrivée pour que la somme égale la cible.", "Avanza por casillas hasta la meta para que la suma iguale el objetivo.") },
    ],
  },
  {
    id: "memory",
    name: t("기억력 게임", "Memory games", "記憶ゲーム", "记忆游戏", "Jeux de mémoire", "Juegos de memoria"),
    blurb: t(
      "보고 기억한 것을 다시 떠올리는 게임이에요. 기억할 대상이 달라요.",
      "Games about recalling what you saw. What you must remember differs.",
      "見て覚えたことを思い出すゲームです。覚える対象が違います。",
      "回想看过内容的游戏，要记住的东西不同。",
      "Des jeux où l'on se rappelle ce qu'on a vu. Ce qu'il faut retenir change.",
      "Juegos de recordar lo que viste. Cambia lo que hay que memorizar.",
    ),
    members: [
      { slug: "memory-card-game", angle: t("뒤집힌 카드 두 장씩 열어 같은 그림 쌍을 찾아요.", "Flip two cards at a time to find matching pairs.", "伏せたカードを2枚ずつめくり、同じ絵のペアを探します。", "每次翻两张牌，找出相同图案的一对。", "Retournez deux cartes à la fois pour trouver les paires.", "Da la vuelta a dos cartas a la vez para encontrar parejas.") },
      { slug: "memory-palace-thieves", angle: t("경비의 12턴 순찰을 외운 뒤, 불 꺼진 박물관에서 유물을 훔쳐 나와요.", "Memorize a guard's 12-turn patrol, then steal an artifact in the dark.", "警備の12ターンの巡回を覚え、消灯後の館内で遺物を盗み出します。", "记住守卫12回合的巡逻路线，再在熄灯后偷出文物。", "Mémorisez la ronde de 12 tours du garde, puis volez un objet dans le noir.", "Memoriza la ronda de 12 turnos del guardia y roba un objeto a oscuras.") },
    ],
  },
  {
    id: "mazes",
    name: t("미로", "Mazes", "迷路", "迷宫", "Labyrinthes", "Laberintos"),
    blurb: t(
      "출구까지 길을 찾는 미로예요. 벽이 고정인지, 반응하는지가 달라요.",
      "Find the way out. The walls are either fixed or respond to you.",
      "出口までの道を探す迷路です。壁が固定か、反応するかが違います。",
      "找到出口的迷宫，墙壁要么固定，要么会对你作出反应。",
      "Trouvez la sortie. Les murs sont fixes ou réagissent à vous.",
      "Encuentra la salida. Las paredes son fijas o reaccionan a ti.",
    ),
    members: [
      { slug: "maze", angle: t("고정된 벽 사이를 왼쪽 위에서 오른쪽 아래 깃발까지 가요.", "Walk fixed walls from the top-left to the flag at bottom-right.", "固定された壁の間を左上から右下の旗まで進みます。", "在固定墙壁间从左上走到右下的旗子。", "Parcourez des murs fixes du coin supérieur gauche au drapeau en bas à droite.", "Recorre paredes fijas desde arriba a la izquierda hasta la bandera abajo a la derecha.") },
      { slug: "living-maze", angle: t("닫힌 벽마다 빛을 바치거나 기다려야 열리는 살아 있는 미로예요.", "Living walls open only when you offer light or wait the way each one wants.", "閉じた壁ごとに光を捧げるか待つと開く、生きている迷路です。", "活的迷宫：每面关闭的墙都要献光或等待才会打开。", "Des murs vivants ne s'ouvrent que si vous offrez de la lumière ou attendez comme ils le veulent.", "Las paredes vivas solo se abren si ofreces luz o esperas como cada una quiere.") },
    ],
  },
  {
    id: "dice",
    name: t("주사위 게임", "Dice games", "サイコロゲーム", "骰子游戏", "Jeux de dés", "Juegos de dados"),
    blurb: t(
      "주사위 눈으로 점수를 내는 게임이에요. 굴리는지, 놓는지가 달라요.",
      "Games that score with dice faces: one has you roll, the other has you place.",
      "サイコロの目で点を取るゲームです。振るか、置くかが違います。",
      "用骰子点数得分的游戏，一个是掷，一个是摆放。",
      "Des jeux qui comptent les faces des dés : dans l'un on lance, dans l'autre on place.",
      "Juegos que puntúan con las caras de los dados: en uno se tira y en el otro se coloca.",
    ),
    members: [
      { slug: "five-dice", angle: t("다섯 개를 세 번까지 굴려 족보를 만들고 13칸 점수표를 채워요.", "Roll five dice up to three times and fill one of 13 scoring boxes each round.", "5個を3回まで振って役を作り、13マスの得点表を埋めます。", "五颗骰子每轮最多掷三次，组成牌型填进13格计分表。", "Lancez cinq dés jusqu'à trois fois et remplissez l'une des 13 cases de score.", "Tira cinco dados hasta tres veces y rellena una de las 13 casillas de puntos.") },
      { slug: "pip-merge", angle: t("나오는 주사위를 판에 놓아 같은 눈 셋을 붙이면 한 눈 큰 주사위로 합쳐져요.", "Place dice on a tray; three touching equal faces merge into one pip higher.", "出てくるサイコロを盤に置き、同じ目3つが隣り合うと1つ大きい目に合体します。", "把骰子放进盘中，三个相同点数相邻就合成高一点的骰子。", "Posez les dés sur un plateau ; trois faces égales qui se touchent fusionnent en une de plus.", "Coloca dados en una bandeja; tres caras iguales juntas se fusionan en una mayor.") },
    ],
  },
  {
    id: "sun-grids",
    name: t("햇살 퍼즐", "Sunshine puzzles", "ひだまりパズル", "阳光谜题", "Puzzles au soleil", "Puzles de sol"),
    blurb: t(
      "해를 주제로 한 격자 퍼즐이에요. 밀기 퍼즐인지 칸 채우기 논리인지가 달라요.",
      "Grid puzzles with a sun theme: one is about pushing, the other about filling cells by logic.",
      "太陽をテーマにした格子パズルです。押すパズルか、論理でマスを埋めるかが違います。",
      "以太阳为主题的格子谜题，一个是推箱子，一个是按逻辑填格。",
      "Des grilles sur le thème du soleil : l'une se joue en poussant, l'autre en remplissant par logique.",
      "Cuadrículas con tema de sol: en una se empuja y en la otra se rellena con lógica.",
    ),
    members: [
      { slug: "sunny-pots", angle: t("정원사가 화분을 밀어 햇빛 칸에 올리는 밀기 퍼즐이에요.", "A push puzzle: the gardener shoves pots onto sunny squares.", "庭師が鉢を押して日なたのマスに乗せる押しパズルです。", "推箱子谜题：园丁把花盆推到阳光格上。", "Un puzzle de poussée : le jardinier pousse les pots sur les cases ensoleillées.", "Un puzle de empujar: el jardinero lleva las macetas a las casillas soleadas.") },
      { slug: "sun-moon", angle: t("줄마다 해와 달 수를 같게, 같은 것 셋이 붙지 않게 칸을 채워요.", "Fill cells so each line has equal suns and moons and no three alike in a row.", "各列の太陽と月を同数にし、同じものが3つ並ばないようにマスを埋めます。", "填格使每行每列日月数量相同，且不能有三个相同相连。", "Remplissez pour avoir autant de soleils que de lunes par ligne, sans trois identiques d'affilée.", "Rellena para que cada línea tenga tantos soles como lunas y sin tres iguales seguidos.") },
    ],
  },
  {
    id: "deck-builders",
    name: t("덱 빌딩", "Deck builders", "デッキ構築", "卡组构筑", "Deck-building", "Construcción de mazos"),
    blurb: t(
      "판마다 카드를 모아 덱을 키우는 게임이에요. 점수를 내는 방식이 달라요.",
      "Games where you grow a deck run by run. How you score or win differs.",
      "回ごとにカードを集めてデッキを育てるゲームです。点の取り方が違います。",
      "一局局收集卡牌、壮大卡组的游戏，得分或取胜方式不同。",
      "Des jeux où l'on fait grandir son deck partie après partie. La façon de marquer change.",
      "Juegos en los que tu mazo crece partida a partida. Cambia la forma de puntuar o ganar.",
    ),
    members: [
      { slug: "card-surge", angle: t("포커 족보를 내고 조커로 칩과 배수를 곱해 목표 점수를 넘겨요.", "Play poker hands and let jokers multiply chips by mult to beat a target.", "ポーカーの役を出し、ジョーカーでチップと倍率を掛けて目標点を超えます。", "打出扑克牌型，用小丑牌让筹码乘倍率，超过目标分。", "Jouez des mains de poker et laissez les jokers multiplier jetons et mult.", "Juega manos de póquer y deja que los comodines multipliquen fichas por mult.") },
      { slug: "candle-sacrifice", angle: t("다람쥐를 제물로 바쳐 짐승을 소환하고 네 줄에서 저울을 기울여요.", "Sacrifice squirrels to summon beasts and tip the scale across four lanes.", "リスを生贄に獣を召喚し、4レーンで天秤を傾けます。", "献祭松鼠召唤野兽，在四条路上压倒天平。", "Sacrifiez des écureuils pour invoquer des bêtes et faire pencher la balance sur quatre voies.", "Sacrifica ardillas para invocar bestias e inclinar la balanza en cuatro carriles.") },
      { slug: "tower-deck-rogue", angle: t("지도를 따라 올라가며 에너지로 공격·방어 카드를 내는 전투형이에요.", "Climb a map and spend energy on attack and block cards in turn-based fights.", "マップを登り、エネルギーで攻撃・防御カードを出すターン制戦闘です。", "沿地图向上攀登，在回合战斗中用能量打出攻击和格挡牌。", "Gravissez une carte et dépensez l'énergie en cartes d'attaque et de blocage.", "Sube por un mapa y gasta energía en cartas de ataque y bloqueo en combates por turnos.") },
    ],
  },
  {
    id: "seollal",
    name: t("설날 퍼즐", "Seollal puzzles", "ソルラルパズル", "春节谜题", "Puzzles de Seollal", "Puzles de Seollal"),
    blurb: t(
      "설날 세배를 소재로 한 논리 퍼즐이에요. 맞추는 대상이 달라요.",
      "Logic puzzles about the Korean New Year bow. What you arrange differs.",
      "韓国の旧正月のお辞儀を題材にした論理パズルです。合わせる対象が違います。",
      "以韩国春节拜年为题材的逻辑谜题，要安排的对象不同。",
      "Des énigmes logiques autour du salut du Nouvel An coréen. Ce que l'on arrange change.",
      "Acertijos lógicos sobre la reverencia del Año Nuevo coreano. Cambia lo que ordenas.",
    ),
    members: [
      { slug: "sebae-line", angle: t("단서를 모두 지키도록 가족을 방석 자리에 줄 세워요.", "Seat family members on cushions so that every clue holds.", "すべての手がかりを満たすよう家族を座布団に並べます。", "按全部线索把家人排到坐垫上。", "Placez la famille sur les coussins pour respecter tous les indices.", "Sienta a la familia en los cojines cumpliendo todas las pistas.") },
      { slug: "sebaetdon-split", angle: t("지갑의 돈을 봉투에 나눠 담아 손주마다 적힌 금액을 맞춰요.", "Split the wallet's money into envelopes to match each grandchild's amount.", "財布のお金を封筒に分け、孫ごとの金額に合わせます。", "把钱包里的钱分装进红包，凑出每个孙辈的金额。", "Répartissez l'argent du portefeuille dans les enveloppes selon le montant de chaque petit-enfant.", "Reparte el dinero de la cartera en sobres para cuadrar la cantidad de cada nieto.") },
    ],
  },
  {
    id: "grid-walks",
    name: t("칸 걷기 퍼즐", "Grid walks", "マス歩きパズル", "走格子谜题", "Parcours de grille", "Recorridos en cuadrícula"),
    blurb: t(
      "격자 위의 길을 미리 계획하는 퍼즐이에요. 무엇을 미리 정하는지가 달라요.",
      "Puzzles about planning a route on a grid ahead of time. What you set up first differs.",
      "格子の上の道を前もって計画するパズルです。先に決めるものが違います。",
      "提前规划格子路线的谜题，事先要定下的东西不同。",
      "Des puzzles où l'on planifie un trajet sur une grille. Ce que l'on prépare change.",
      "Puzles de planificar una ruta en una cuadrícula. Cambia lo que preparas antes.",
    ),
    members: [
      { slug: "arrow-walk", angle: t("화살표를 돌려 놓으면 저절로 걷는 길이 모든 칸을 지나 ★에 멈춰야 해요.", "Turn arrows so the automatic walk covers every cell and stops on the star.", "矢印を回して、自動で歩く道が全マスを通り★で止まるようにします。", "旋转箭头，让自动行走的路线走遍所有格并停在★上。", "Tournez les flèches pour que la marche automatique couvre tout et s'arrête sur l'étoile.", "Gira las flechas para que el recorrido automático pase por todo y pare en la estrella.") },
      { slug: "blackout-courier", angle: t("불이 켜진 동안 지도를 외우고, 꺼진 5초 동안 직접 움직여 배달해요.", "Memorize the map while lit, then move yourself during five dark seconds.", "明るいうちに地図を覚え、暗くなった5秒間に自分で動いて配達します。", "亮灯时记住地图，熄灯的5秒内亲自移动送货。", "Mémorisez la carte éclairée, puis déplacez-vous pendant cinq secondes dans le noir.", "Memoriza el mapa con luz y muévete tú durante cinco segundos a oscuras.") },
    ],
  },
  {
    id: "road-runners",
    name: t("3D 장애물 달리기", "3D obstacle runs", "3D 障害物ラン", "3D 障碍跑", "Courses d'obstacles 3D", "Carreras de obstáculos 3D"),
    blurb: t(
      "차와 기차를 피해 앞으로 나아가는 3D 게임이에요. 한 칸씩 뛰는지, 계속 달리는지가 달라요.",
      "3D games about dodging cars and trains. You either hop tile by tile or run nonstop.",
      "車や列車をよけて進む3Dゲームです。1マスずつ跳ぶか、走り続けるかが違います。",
      "躲避汽车和火车前进的3D游戏，一种逐格跳，一种不停跑。",
      "Des jeux 3D où l'on évite voitures et trains, en sautant case par case ou en courant sans arrêt.",
      "Juegos 3D de esquivar coches y trenes, saltando casilla a casilla o corriendo sin parar.",
    ),
    members: [
      { slug: "hop-across-3d", angle: t("한 번 누를 때마다 한 칸씩 뛰어 길과 강을 건너요. 오래 서 있으면 독수리가 와요.", "Each tap hops one tile across roads and rivers; stand still too long and an eagle comes.", "1回押すごとに1マス跳んで道と川を渡ります。止まりすぎるとワシが来ます。", "每按一次跳一格，穿过马路和河流；停太久会被老鹰抓走。", "Chaque appui fait sauter d'une case sur routes et rivières ; trop d'attente attire un aigle.", "Cada toque salta una casilla por carreteras y ríos; si te quedas quieto, llega un águila.") },
      { slug: "subway-runner", angle: t("계속 달리며 세 레인을 바꾸고 점프·슬라이드로 장애물을 넘어요.", "Run nonstop, switch between three lanes, and jump or slide past obstacles.", "走り続けながら3レーンを移り、ジャンプとスライドで障害物を越えます。", "持续奔跑，在三条跑道间切换，跳跃或滑铲越过障碍。", "Courez sans arrêt, changez de voie et sautez ou glissez sous les obstacles.", "Corre sin parar, cambia entre tres carriles y salta o deslízate bajo los obstáculos.") },
    ],
  },
  {
    id: "logic-grids",
    name: t("칸 추론 퍼즐", "Logic grids", "マス推理パズル", "格子推理谜题", "Grilles logiques", "Cuadrículas lógicas"),
    blurb: t(
      "숫자나 규칙을 근거로 칸을 칠하거나 표시하는 논리 퍼즐이에요. 단서의 종류가 달라요.",
      "Logic puzzles where you shade or mark cells from numbers and rules. The kind of clue differs.",
      "数字やルールを根拠にマスを塗ったり印をつけたりする論理パズルです。手がかりの種類が違います。",
      "根据数字或规则涂格、做标记的逻辑谜题，线索种类不同。",
      "Des énigmes où l'on noircit ou marque des cases d'après des nombres et des règles. L'indice change.",
      "Acertijos lógicos de sombrear o marcar casillas según números y reglas. Cambia el tipo de pista.",
    ),
    members: [
      { slug: "picture-logic", angle: t("줄마다 적힌 숫자대로 칸을 칠하면 그림이 나타나요.", "Fill cells from the run numbers on each line and a picture appears.", "各列の数字どおりにマスを塗ると絵が現れます。", "按每行每列的数字涂格，就会出现图画。", "Noircissez les cases selon les nombres de chaque ligne et une image apparaît.", "Rellena casillas según los números de cada línea y aparece un dibujo.") },
      { slug: "crown-regions", angle: t("행·열·땅마다 왕관 하나씩, 서로 닿지 않게 놓아요.", "One crown per row, column and land, with no two crowns touching.", "行・列・領地ごとに王冠を1つずつ、互いに接しないよう置きます。", "每行、每列、每块领地各放一顶王冠，且互不相邻。", "Une couronne par ligne, colonne et territoire, sans que deux se touchent.", "Una corona por fila, columna y territorio, sin que dos se toquen.") },
      { slug: "hitori", angle: t("행·열에서 같은 숫자가 겹치지 않게 칸을 검게 지워요.", "Shade cells so no number repeats in any row or column.", "行と列で同じ数字が重ならないようにマスを黒く塗ります。", "把格子涂黑，使每行每列数字不重复。", "Noircissez des cases pour qu'aucun nombre ne se répète dans une ligne ou colonne.", "Sombrea casillas para que ningún número se repita en filas ni columnas.") },
      { slug: "kurodoko", angle: t("숫자가 자기 자리에서 보이는 흰 칸 수와 같도록 검은 칸을 놓아요.", "Place black cells so each number equals the white cells it can see.", "各数字から見える白マスの数がその数字になるよう黒マスを置きます。", "放置黑格，使每个数字等于它能看到的白格数量。", "Placez des cases noires pour que chaque nombre égale les cases blanches visibles.", "Coloca casillas negras para que cada número iguale las blancas que ve.") },
    ],
  },
  {
    id: "wave-defense",
    name: t("웨이브 방어", "Wave defense", "ウェーブ防衛", "波次防守", "Défense contre les vagues", "Defensa por oleadas"),
    blurb: t(
      "몰려오는 적을 웨이브마다 막는 게임이에요. 막는 수단이 달라요.",
      "Hold off enemies wave after wave. Your means of defense differs.",
      "押し寄せる敵をウェーブごとに防ぐゲームです。防ぐ手段が違います。",
      "一波波挡住来袭敌人的游戏，防守手段不同。",
      "Repoussez les ennemis vague après vague. Le moyen de défense change.",
      "Detén a los enemigos oleada tras oleada. Cambia el medio de defensa.",
    ),
    members: [
      { slug: "veggie-lanes", angle: t("이슬을 모아 텃밭 다섯 줄에 채소 방어병을 심어요.", "Gather dew and plant vegetable defenders across five garden rows.", "露を集め、畑の5列に野菜の守り手を植えます。", "收集露水，在菜园五行里种下蔬菜守卫。", "Récoltez la rosée et plantez des légumes défenseurs sur cinq rangs.", "Recoge rocío y planta verduras defensoras en cinco filas del huerto.") },
      { slug: "summon-guard", angle: t("코인으로 수비대를 소환하고 같은 등급 둘을 합쳐 강하게 만들어요.", "Summon guards with coins and merge matching pairs to rank them up.", "コインで守備隊を召喚し、同じ等級2体を合体させて強くします。", "用金币召唤守卫，合并同级两名来升级。", "Invoquez des gardes avec des pièces et fusionnez les paires pour les faire monter en rang.", "Invoca guardias con monedas y fusiona parejas iguales para subirlas de rango.") },
      { slug: "typing-defense", angle: t("내려오는 단어를 정확히 타자로 쳐서 성벽에 닿기 전에 없애요.", "Type each falling word exactly to clear it before it reaches the wall.", "落ちてくる単語を正確にタイプして、壁に届く前に消します。", "准确打出落下的单词，在它碰到城墙前消掉。", "Tapez chaque mot qui tombe sans faute avant qu'il n'atteigne le mur.", "Escribe cada palabra que cae sin errores antes de que llegue al muro.") },
    ],
  },
  {
    id: "uncovered-picks",
    name: t("위에 놓인 것 고르기", "Pick from the top", "上にあるものを取る", "从顶层挑选", "Prendre par-dessus", "Tomar lo de encima"),
    blurb: t(
      "겹쳐 쌓인 더미에서 위에 놓인 것만 골라 치우는 게임이에요. 고르는 기준이 달라요.",
      "Clear a layered pile by taking only what sits on top. The rule for what you may take differs.",
      "重なった山から上にあるものだけを選んで片づけるゲームです。選ぶ基準が違います。",
      "从层层叠放的堆里只挑最上面的来清除，挑选规则不同。",
      "Videz une pile en couches en ne prenant que ce qui est dessus. La règle de prise change.",
      "Despeja un montón por capas tomando solo lo de encima. Cambia la regla para tomar.",
    ),
    members: [
      { slug: "trio-tray", angle: t("고른 간식을 일곱 칸 트레이에 모아 같은 것 셋을 맞춰 없애요.", "Collect snacks in a seven-slot tray; three of a kind pop away.", "選んだおやつを7マスのトレイに集め、同じもの3つで消します。", "把挑出的零食放进七格托盘，三个相同就消除。", "Rangez les en-cas dans un plateau à sept places ; trois identiques disparaissent.", "Junta aperitivos en una bandeja de siete huecos; tres iguales desaparecen.") },
      { slug: "summit-cards", angle: t("바닥 카드보다 하나 크거나 작은 카드를 이어 봉우리 세 개를 치워요.", "Play cards one rank above or below the camp card to clear three peaks.", "場札より1つ大きいか小さいカードをつないで3つの峰を片づけます。", "接上比底牌大一或小一的牌，清空三座山峰。", "Jouez une carte d'un rang au-dessus ou en dessous pour vider trois sommets.", "Juega cartas un rango por encima o por debajo para despejar tres picos.") },
    ],
  },
];

const FAMILY_BY_SLUG = new Map<string, GameFamily>();
for (const family of GAME_FAMILIES) {
  for (const member of family.members) FAMILY_BY_SLUG.set(member.slug, family);
}

/** The family a game belongs to, if any. */
export function getGameFamily(slug: string): GameFamily | undefined {
  return FAMILY_BY_SLUG.get(slug);
}

/** Slugs of the other members of a game's family, in family order. */
export function getFamilySiblingSlugs(slug: string): string[] {
  const family = getGameFamily(slug);
  return family ? family.members.map((m) => m.slug).filter((s) => s !== slug) : [];
}

export interface FamilyViewMember {
  slug: string;
  name: string;
  angle: string;
  current: boolean;
  href: string;
}

export interface FamilyView {
  family: GameFamily;
  members: FamilyViewMember[];
  /** Slugs of the linked siblings (members minus the current game). */
  siblingSlugs: string[];
}

/**
 * What GameGuide shows for a game's family on one locale page, or null when the
 * game has no family or no sibling would be listed. Like the guide's related
 * links it reads only this locale (no English fallback).
 */
export function getFamilyView(slug: string, locale: Locale): FamilyView | null {
  const family = getGameFamily(slug);
  if (!family) return null;
  const members = family.members
    .filter((m) => CATALOG_GAMES[m.slug] && m.angle[locale])
    .map((m) => ({
      slug: m.slug,
      name: CATALOG_GAMES[m.slug].name[locale],
      angle: m.angle[locale],
      current: m.slug === slug,
      href: `/${locale}/${m.slug}/`,
    }));
  const siblingSlugs = members.filter((m) => !m.current).map((m) => m.slug);
  return siblingSlugs.length > 0 ? { family, members, siblingSlugs } : null;
}
