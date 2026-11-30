import type { LeagueChapter, LeagueStageName } from "../tile-rummy-league";

type L6 = { ko: string; en: string; ja: string; zh: string; fr: string; es: string };

/** Stage names: each says what the table asks of you. */
export const LEAGUE_STAGE_NAMES: Record<LeagueStageName, L6> = {
  firstTable: { ko: "첫 테이블", en: "First Table", ja: "最初の卓", zh: "第一桌", fr: "Première table", es: "Primera mesa" },
  findRun: { ko: "런 찾기", en: "Find the Run", ja: "連番を探せ", zh: "找顺子", fr: "Trouver la suite", es: "Busca la escalera" },
  groupUp: { ko: "그룹 만들기", en: "Group Up", ja: "同じ数字を揃えよう", zh: "凑同点", fr: "Former des groupes", es: "Forma grupos" },
  sharperRival: { ko: "더 날카로운 상대", en: "Sharper Rival", ja: "手強い相手", zh: "更强的对手", fr: "Rival plus affûté", es: "Rival más hábil" },
  basicsExam: { ko: "기본 시험", en: "Basics Exam", ja: "基本の試験", zh: "基础考核", fr: "Examen des bases", es: "Examen básico" },
  thinPool: { ko: "얇은 더미", en: "Thin Pool", ja: "薄い山", zh: "牌堆变薄", fr: "Pioche mince", es: "Mazo delgado" },
  leanDraws: { ko: "아껴 뽑기", en: "Lean Draws", ja: "引きを節約", zh: "节省摸牌", fr: "Pioches comptées", es: "Robos contados" },
  scarceTiles: { ko: "귀한 타일", en: "Scarce Tiles", ja: "貴重なタイル", zh: "稀缺的牌", fr: "Tuiles rares", es: "Fichas escasas" },
  dryWell: { ko: "마른 우물", en: "Dry Well", ja: "枯れた井戸", zh: "干涸之井", fr: "Puits à sec", es: "Pozo seco" },
  shortPoolExam: { ko: "짧은 더미 시험", en: "Short Pool Exam", ja: "短い山の試験", zh: "短牌堆考核", fr: "Examen pioche courte", es: "Examen de mazo corto" },
  wildCard: { ko: "조커 한 장", en: "Wild Card", ja: "ジョーカー1枚", zh: "一张百搭", fr: "Un joker en main", es: "Un comodín" },
  fallingStars: { ko: "쏟아지는 조커", en: "Falling Stars", ja: "降ってくるジョーカー", zh: "百搭降临", fr: "Pluie de jokers", es: "Lluvia de comodines" },
  crowdedWilds: { ko: "세 명과 조커", en: "Crowded Wilds", ja: "3人とジョーカー", zh: "三人与百搭", fr: "Jokers à trois", es: "Comodín contra tres" },
  doubleWild: { ko: "두 배의 조커", en: "Double Wild", ja: "ジョーカー倍増", zh: "双倍百搭", fr: "Double joker", es: "Doble comodín" },
  wildExam: { ko: "조커 시험", en: "Wild Exam", ja: "ジョーカーの試験", zh: "百搭考核", fr: "Examen des jokers", es: "Examen de comodines" },
  quickHands: { ko: "빠른 손", en: "Quick Hands", ja: "早い手", zh: "快手", fr: "Mains rapides", es: "Manos rápidas" },
  twoRivalsRace: { ko: "둘과의 경주", en: "Race Two Rivals", ja: "2人と競争", zh: "与两人赛跑", fr: "Course à deux rivaux", es: "Carrera contra dos" },
  sharpRace: { ko: "고수와 경주", en: "Sharp Race", ja: "達人と競争", zh: "与高手赛跑", fr: "Course serrée", es: "Carrera exigente" },
  tightClock: { ko: "빠듯한 시계", en: "Tight Clock", ja: "ぎりぎりの時計", zh: "紧迫时钟", fr: "Chrono serré", es: "Reloj ajustado" },
  raceExam: { ko: "경주 시험", en: "Race Exam", ja: "競争の試験", zh: "赛跑考核", fr: "Examen de course", es: "Examen de carrera" },
  highBar: { ko: "높은 문턱", en: "High Bar", ja: "高いハードル", zh: "高门槛", fr: "Barre haute", es: "Listón alto" },
  bigOpening: { ko: "큰 첫 등록", en: "Big Opening", ja: "大きな初出し", zh: "大开局", fr: "Grande ouverture", es: "Gran apertura" },
  sharpOpening: { ko: "고수의 첫 등록", en: "Sharp Opening", ja: "達人の初出し", zh: "高手开局", fr: "Ouverture serrée", es: "Apertura exigente" },
  heavyOpening: { ko: "무거운 첫 등록", en: "Heavy Opening", ja: "重い初出し", zh: "沉重开局", fr: "Ouverture lourde", es: "Apertura pesada" },
  openerExam: { ko: "첫 등록 시험", en: "Opener Exam", ja: "初出しの試験", zh: "开局考核", fr: "Examen d'ouverture", es: "Examen de apertura" },
  threeSharks: { ko: "세 고수", en: "Three Sharks", ja: "3人の達人", zh: "三位高手", fr: "Trois requins", es: "Tres tiburones" },
  lastTiles: { ko: "마지막 타일", en: "Last Tiles", ja: "最後のタイル", zh: "最后的牌", fr: "Dernières tuiles", es: "Últimas fichas" },
  sharkRace: { ko: "고수들과 경주", en: "Shark Race", ja: "達人たちと競争", zh: "与高手们赛跑", fr: "Course aux requins", es: "Carrera de tiburones" },
  highStakes: { ko: "큰 판", en: "High Stakes", ja: "大勝負", zh: "高赌注", fr: "Gros enjeux", es: "Apuesta alta" },
  grandFinal: { ko: "그랜드 파이널", en: "Grand Final", ja: "グランドファイナル", zh: "总决赛", fr: "Grande finale", es: "Gran final" },
};

export const LEAGUE_CHAPTERS: Record<LeagueChapter, { name: L6; rule: L6 }> = {
  basics: {
    name: { ko: "기본 테이블", en: "Table basics", ja: "基本の卓", zh: "基础牌桌", fr: "Les bases", es: "Lo básico" },
    rule: { ko: "보통 규칙이에요. 상대보다 먼저 손패를 다 내려놓으세요.", en: "The plain rules. Empty your rack before your rival does.", ja: "通常ルール。相手より先に手札をすべて出しましょう。", zh: "普通规则。比对手先打完手牌。", fr: "Les règles normales. Videz votre chevalet avant votre rival.", es: "Reglas normales. Vacía tu atril antes que tu rival." },
  },
  shortPool: {
    name: { ko: "짧은 더미", en: "Short pool", ja: "短い山", zh: "短牌堆", fr: "Pioche courte", es: "Mazo corto" },
    rule: { ko: "나눈 뒤 더미를 잘라 둬요. 뽑을 기회가 적으니 한 장 한 장 계산하세요.", en: "The pool is cut after the deal. Draws are few, so plan every meld.", ja: "配った後に山を減らします。引ける回数が少ないので一手ずつ計算しましょう。", zh: "发牌后牌堆被削减。摸牌机会少，每一手都要算好。", fr: "La pioche est réduite après la donne. Les pioches sont rares : planifiez chaque combinaison.", es: "El mazo se recorta tras repartir. Hay pocos robos: planea cada jugada." },
  },
  wild: {
    name: { ko: "조커", en: "Wild tiles", ja: "ジョーカー", zh: "百搭牌", fr: "Jokers", es: "Comodines" },
    rule: { ko: "조커를 들고 시작하거나 조커가 더미 위쪽에 있어요. 조커를 어디에 쓸지가 승부예요.", en: "You start with a wild tile, or wild tiles sit near the top of the pool. Where you spend them decides the table.", ja: "ジョーカーを持って始めるか、山の上の方にジョーカーがあります。どこで使うかが勝負です。", zh: "你会带着百搭牌开局，或者百搭牌就在牌堆上方。用在哪里决定胜负。", fr: "Vous commencez avec un joker, ou les jokers sont en haut de la pioche. Où les placer décide de la partie.", es: "Empiezas con un comodín, o los comodines están arriba del mazo. Dónde los uses decide la mesa." },
  },
  race: {
    name: { ko: "경주", en: "Race", ja: "競争", zh: "赛跑", fr: "Course", es: "Carrera" },
    rule: { ko: "이기는 것만으로는 부족해요. 정해진 내 차례 수 안에 손패를 다 내려놓으세요.", en: "Winning is not enough: empty your rack within the turn limit.", ja: "勝つだけでは足りません。決められた手番数以内に手札を出し切りましょう。", zh: "光赢还不够：要在限定的回合数内打完手牌。", fr: "Gagner ne suffit pas : videz votre chevalet avant la limite de tours.", es: "No basta con ganar: vacía tu atril dentro del límite de turnos." },
  },
  highOpener: {
    name: { ko: "높은 첫 등록", en: "High opener", ja: "高い初出し", zh: "高开局门槛", fr: "Ouverture haute", es: "Apertura alta" },
    rule: { ko: "첫 등록이 30점이 아니라 35~50점이어야 해요. 좋은 타일을 모아 한 번에 크게 여세요.", en: "Your first meld must be worth 35-50 points, not 30. Save tiles and open big.", ja: "最初の公開は30点ではなく35〜50点が必要です。タイルを貯めて大きく出しましょう。", zh: "首次出牌需要35-50分，而不是30分。攒好牌一次打出。", fr: "La première pose doit valoir 35 à 50 points, pas 30. Gardez vos tuiles et ouvrez grand.", es: "Tu primera jugada debe valer 35-50 puntos, no 30. Guarda fichas y abre a lo grande." },
  },
  grand: {
    name: { ko: "그랜드 테이블", en: "Grand tables", ja: "グランド卓", zh: "大赛牌桌", fr: "Grandes tables", es: "Grandes mesas" },
    rule: { ko: "가장 강한 상대 셋과 앞의 규칙이 함께 나와요.", en: "Three of the sharpest rivals, with the earlier rules combined.", ja: "最強の相手3人と、これまでのルールが組み合わさります。", zh: "三位最强对手，加上前面规则的组合。", fr: "Trois rivaux redoutables, avec les règles précédentes combinées.", es: "Tres de los rivales más fuertes, con las reglas anteriores combinadas." },
  },
};

export const LEAGUE_UI: Record<string, { title: string; turns: (used: number, limit: number) => string; overLimit: (limit: number) => string; opener: (n: number) => string; pool: (n: number) => string }> = {
  ko: { title: "리그 30단계", turns: (u, l) => `내 차례 ${u}/${l}`, overLimit: (l) => `이겼지만 ${l}차례 안에 끝내지 못했어요.`, opener: (n) => `첫 등록 ${n}점`, pool: (n) => `더미 ${n}장` },
  en: { title: "League · 30 stages", turns: (u, l) => `Your turns ${u}/${l}`, overLimit: (l) => `You won, but not within ${l} turns.`, opener: (n) => `First meld ${n}`, pool: (n) => `Pool ${n}` },
  ja: { title: "リーグ 30ステージ", turns: (u, l) => `自分の手番 ${u}/${l}`, overLimit: (l) => `勝ちましたが、${l}手番以内ではありませんでした。`, opener: (n) => `初出し ${n}点`, pool: (n) => `山 ${n}枚` },
  zh: { title: "联赛 30 关", turns: (u, l) => `我的回合 ${u}/${l}`, overLimit: (l) => `赢了，但没有在 ${l} 回合内完成。`, opener: (n) => `首次出牌 ${n} 分`, pool: (n) => `牌堆 ${n} 张` },
  fr: { title: "Ligue · 30 niveaux", turns: (u, l) => `Vos tours ${u}/${l}`, overLimit: (l) => `Gagné, mais pas en ${l} tours.`, opener: (n) => `Première pose ${n}`, pool: (n) => `Pioche ${n}` },
  es: { title: "Liga · 30 niveles", turns: (u, l) => `Tus turnos ${u}/${l}`, overLimit: (l) => `Ganaste, pero no en ${l} turnos.`, opener: (n) => `Primera jugada ${n}`, pool: (n) => `Mazo ${n}` },
};

export function pick6(text: L6, locale: string): string {
  return text[locale as keyof L6] ?? text.en;
}
