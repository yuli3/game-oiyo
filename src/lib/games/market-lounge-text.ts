// Market Lounge copy for six locales.
import type { LsLocale } from "./long-short-text";

export type LoungeGame = "arena" | "oracle" | "etf" | "firm";

export type LgCopy = {
  tiers: string[]; // 10, lowest first
  games: Record<LoungeGame, { name: string; blurb: string }>;
  card: string; guest: string; tier: string; points: string; toNext: string; maxTier: string; streak: string; part: string; streakPart: string; howPoints: string;
  tables: string; enter: string; arenaDaily: string; arenaWeekly: string; oracleSeason: string; etfWeek: string; empty: string; me: string; pts: string;
  crowdTitle: string; crowdLine: string; crowdNone: string; bettors: string; regime: string; firmMine: string; firmNone: string; etfMine: string;
  off: string; disclaimer: string;
};

export const LG_COPY: Record<LsLocale, LgCopy> = {
  ko: {
    tiers: ["방문객", "브론즈", "실버", "골드", "플래티넘", "다이아", "VIP", "VVIP", "블랙", "레전드"],
    games: {
      arena: { name: "롱숏 아레나", blurb: "가상 1,000만 원으로 롱·숏·옵션 매매" },
      oracle: { name: "내일 장 예측", blurb: "내일 등락과 종가를 맞히는 예측 리그" },
      etf: { name: "나만의 ETF 만들기", blurb: "시황을 읽고 짜는 가상 ETF 리그" },
      firm: { name: "투자회사 키우기", blurb: "1인 운용사를 세계 1위로 키우는 방치형" },
    },
    card: "멤버 카드", guest: "닉네임은 게임에서 처음 순위에 올릴 때 정해요", tier: "{0}등급 · {1}", points: "라운지 포인트 {0}점", toNext: "다음 등급까지 {0}점", maxTier: "최고 등급이에요!", streak: "{0}일 연속 방문", part: "{0} {1}점", streakPart: "연속 방문",
    howPoints: "포인트는 이 기기에서 네 게임을 즐긴 기록으로 계산해요. 롱숏 아레나 목표 달성 20점, 예측 적중일 30점, ETF 미션 별 1개 25점, 회사 1단계 성장 15점, 연속 방문 하루 10점(최대 30일)이에요. 등급은 재미를 위한 표시일 뿐 혜택이나 경품은 없어요.",
    tables: "오늘의 테이블", enter: "입장", arenaDaily: "오늘의 순위전", arenaWeekly: "이번 주 자유 매매", oracleSeason: "이번 주 예측 시즌", etfWeek: "이번 주 ETF 수익률", empty: "아직 기록이 없어요. 첫 자리를 차지해 보세요!", me: "나", pts: "{0}점",
    crowdTitle: "어제의 예측 vs 오늘의 결과", crowdLine: "{0}: 상승 예측 {1}% → 실제 {2}", crowdNone: "어제는 접수된 예측이 없었어요.", bettors: "{0}명 참여", regime: "이번 주 시황: {0}", firmMine: "내 회사: {0}단계 · {1}", firmNone: "아직 창업 전이에요. 옥탑방에서 시작해 보세요.", etfMine: "ETF 미션 별 {0}/30",
    off: "지금은 순위를 불러올 수 없어요. 멤버 카드와 게임 입장은 그대로 쓸 수 있어요.",
    disclaimer: "라운지의 포인트·등급·순위는 모두 재미를 위한 가상 기록이에요. 실제 돈·경품·혜택이 없고, 종목과 시세는 가상이며 투자 권유가 아니에요. 멤버 카드는 이 기기에만 저장돼요.",
  },
  en: {
    tiers: ["Visitor", "Bronze", "Silver", "Gold", "Platinum", "Diamond", "VIP", "VVIP", "Black", "Legend"],
    games: {
      arena: { name: "Long Short Arena", blurb: "Go long, short or buy options with play money" },
      oracle: { name: "Market Oracle", blurb: "Call tomorrow's move and close in a league" },
      etf: { name: "ETF Forge", blurb: "Build a virtual ETF for the regime" },
      firm: { name: "Fund Tycoon", blurb: "Grow a one-person fund shop, idle style" },
    },
    card: "Member card", guest: "You pick a nickname the first time you post a score in a game", tier: "Tier {0} · {1}", points: "{0} lounge points", toNext: "{0} points to the next tier", maxTier: "Top tier!", streak: "{0}-day visit streak", part: "{0} {1} pts", streakPart: "Visit streak",
    howPoints: "Points come from what you have done in the four games on this device: 20 for a goal reached in Long Short Arena, 30 for a winning prediction day, 25 per ETF mission star, 15 per stage your firm has grown, and 10 per day of visit streak (up to 30 days). Tiers are just for fun: no perks, no prizes.",
    tables: "Today's tables", enter: "Enter", arenaDaily: "Today's ranked market", arenaWeekly: "This week's free trading", oracleSeason: "This week's prediction season", etfWeek: "This week's ETF returns", empty: "No records yet. Take the first seat!", me: "me", pts: "{0} pts",
    crowdTitle: "Yesterday's calls vs today's result", crowdLine: "{0}: {1}% called up → actual {2}", crowdNone: "No predictions were made yesterday.", bettors: "{0} took part", regime: "This week's regime: {0}", firmMine: "My firm: stage {0} · {1}", firmNone: "Not founded yet. Start on the rooftop.", etfMine: "ETF mission stars {0}/30",
    off: "The boards can't be loaded right now. The member card and the games still work.",
    disclaimer: "Lounge points, tiers and rankings are virtual records for fun. No real money, prizes or perks; the assets and prices are invented and nothing here is investment advice. The member card is saved on this device only.",
  },
  ja: {
    tiers: ["ビジター", "ブロンズ", "シルバー", "ゴールド", "プラチナ", "ダイヤ", "VIP", "VVIP", "ブラック", "レジェンド"],
    games: {
      arena: { name: "ロングショート・アリーナ", blurb: "仮想マネーでロング・ショート・オプション" },
      oracle: { name: "あしたの相場予想", blurb: "明日の上げ下げと終値を当てるリーグ" },
      etf: { name: "じぶんETFづくり", blurb: "市況を読んで組む仮想ETFリーグ" },
      firm: { name: "運用会社そだて", blurb: "ひとり運用会社を世界一に育てる放置ゲーム" },
    },
    card: "メンバーカード", guest: "ニックネームはゲームで初めて順位に載せるときに決めます", tier: "ランク{0}・{1}", points: "ラウンジポイント {0}点", toNext: "次のランクまで {0}点", maxTier: "最高ランクです！", streak: "{0}日連続で来店", part: "{0} {1}点", streakPart: "連続来店",
    howPoints: "ポイントはこの端末で4つのゲームを遊んだ記録から計算します。ロングショート・アリーナの目標達成20点、予想が当たった日30点、ETFミッションの星1つ25点、会社の成長1ステージ15点、連続来店1日10点（最大30日）。ランクは楽しむための表示で、特典や景品はありません。",
    tables: "今日のテーブル", enter: "入る", arenaDaily: "今日のランキング戦", arenaWeekly: "今週のフリー売買", oracleSeason: "今週の予想シーズン", etfWeek: "今週のETFリターン", empty: "まだ記録がありません。最初の席をどうぞ！", me: "自分", pts: "{0}点",
    crowdTitle: "昨日の予想 vs 今日の結果", crowdLine: "{0}：上昇予想 {1}% → 実際 {2}", crowdNone: "昨日は予想がありませんでした。", bettors: "{0}人参加", regime: "今週の市況：{0}", firmMine: "自分の会社：ステージ{0}・{1}", firmNone: "まだ創業前です。屋根部屋から始めましょう。", etfMine: "ETFミッションの星 {0}/30",
    off: "いまランキングを読み込めません。メンバーカードとゲームの入口はそのまま使えます。",
    disclaimer: "ラウンジのポイント・ランク・順位はすべて楽しむための仮想の記録です。実際のお金・景品・特典はなく、銘柄と相場は架空で、投資の勧誘ではありません。メンバーカードはこの端末にだけ保存されます。",
  },
  zh: {
    tiers: ["访客", "青铜", "白银", "黄金", "铂金", "钻石", "VIP", "VVIP", "黑卡", "传奇"],
    games: {
      arena: { name: "多空竞技场", blurb: "用虚拟资金做多、做空、买期权" },
      oracle: { name: "明日行情预测", blurb: "猜明天涨跌和收盘价的联赛" },
      etf: { name: "打造我的ETF", blurb: "读懂行情配置虚拟ETF" },
      firm: { name: "投资公司养成", blurb: "把一人资管养成世界第一的放置游戏" },
    },
    card: "会员卡", guest: "第一次在游戏里登上排行时再取昵称", tier: "{0} 级 · {1}", points: "休息室积分 {0} 分", toNext: "距下一级还差 {0} 分", maxTier: "已是最高等级！", streak: "连续到访 {0} 天", part: "{0} {1} 分", streakPart: "连续到访",
    howPoints: "积分根据这台设备上四款游戏的记录计算：多空竞技场达成目标 20 分，预测获胜的一天 30 分，ETF 任务每颗星 25 分，公司每成长一个阶段 15 分，连续到访每天 10 分（最多 30 天）。等级只是为了好玩，没有任何福利或奖品。",
    tables: "今日牌桌", enter: "进入", arenaDaily: "今日排行赛", arenaWeekly: "本周自由交易", oracleSeason: "本周预测赛季", etfWeek: "本周 ETF 收益率", empty: "还没有记录，来占第一个座位吧！", me: "我", pts: "{0} 分",
    crowdTitle: "昨天的预测 vs 今天的结果", crowdLine: "{0}：{1}% 预测上涨 → 实际 {2}", crowdNone: "昨天没有人提交预测。", bettors: "{0} 人参与", regime: "本周行情：{0}", firmMine: "我的公司：第 {0} 阶段 · {1}", firmNone: "还没创业，从阁楼开始吧。", etfMine: "ETF 任务星数 {0}/30",
    off: "现在无法载入排行。会员卡和游戏入口仍可使用。",
    disclaimer: "休息室的积分、等级和排行都是为了好玩的虚拟记录，没有真钱、奖品或福利；标的和行情都是虚构的，不构成投资建议。会员卡只保存在这台设备上。",
  },
  fr: {
    tiers: ["Visiteur", "Bronze", "Argent", "Or", "Platine", "Diamant", "VIP", "VVIP", "Black", "Légende"],
    games: {
      arena: { name: "Long Short Arena", blurb: "Long, short ou options en argent fictif" },
      oracle: { name: "Oracle du marché", blurb: "Pronostiquez la séance et la clôture de demain" },
      etf: { name: "Atelier ETF", blurb: "Composez un ETF virtuel selon le marché" },
      firm: { name: "Fund Tycoon", blurb: "Faites grandir une société de gestion" },
    },
    card: "Carte de membre", guest: "Vous choisirez un pseudo en publiant votre premier score dans un jeu", tier: "Rang {0} · {1}", points: "{0} points de salon", toNext: "{0} points avant le rang suivant", maxTier: "Rang maximal !", streak: "{0} jours de visite d'affilée", part: "{0} {1} pts", streakPart: "Visites d'affilée",
    howPoints: "Les points viennent de ce que vous avez fait dans les quatre jeux sur cet appareil : 20 par objectif atteint dans Long Short Arena, 30 par journée de pronostics gagnante, 25 par étoile de mission ETF, 15 par niveau gagné par votre société et 10 par jour de visite d'affilée (30 jours au plus). Les rangs sont là pour le plaisir : ni avantages ni lots.",
    tables: "Tables du jour", enter: "Entrer", arenaDaily: "Marché classé du jour", arenaWeekly: "Trading libre de la semaine", oracleSeason: "Saison de pronostics de la semaine", etfWeek: "Rendements ETF de la semaine", empty: "Pas encore de score. Prenez la première place !", me: "moi", pts: "{0} pts",
    crowdTitle: "Pronostics d'hier et résultat du jour", crowdLine: "{0} : {1} % pour la hausse → réel {2}", crowdNone: "Aucun pronostic hier.", bettors: "{0} participants", regime: "Régime de la semaine : {0}", firmMine: "Ma société : niveau {0} · {1}", firmNone: "Pas encore créée. Commencez sous les toits.", etfMine: "Étoiles de mission ETF {0}/30",
    off: "Les classements sont indisponibles pour l'instant. La carte de membre et les jeux restent accessibles.",
    disclaimer: "Points, rangs et classements du salon sont des scores virtuels pour le plaisir. Pas d'argent réel, de lots ni d'avantages ; actifs et cours sont inventés et rien ici n'est un conseil en investissement. La carte de membre est enregistrée sur cet appareil uniquement.",
  },
  es: {
    tiers: ["Visitante", "Bronce", "Plata", "Oro", "Platino", "Diamante", "VIP", "VVIP", "Black", "Leyenda"],
    games: {
      arena: { name: "Long Short Arena", blurb: "Largo, corto u opciones con dinero ficticio" },
      oracle: { name: "Oráculo del mercado", blurb: "Predice la sesión y el cierre de mañana" },
      etf: { name: "Taller de ETF", blurb: "Compón un ETF virtual según el mercado" },
      firm: { name: "Fund Tycoon", blurb: "Haz crecer una gestora de fondos" },
    },
    card: "Tarjeta de socio", guest: "Elegirás un apodo al publicar tu primera marca en un juego", tier: "Rango {0} · {1}", points: "{0} puntos de sala", toNext: "Faltan {0} puntos para el siguiente rango", maxTier: "¡Rango máximo!", streak: "{0} días seguidos de visita", part: "{0} {1} pts", streakPart: "Visitas seguidas",
    howPoints: "Los puntos salen de lo que has hecho en los cuatro juegos en este dispositivo: 20 por objetivo logrado en Long Short Arena, 30 por día de predicciones ganador, 25 por estrella de misión de ETF, 15 por nivel que crece tu gestora y 10 por día seguido de visita (hasta 30 días). Los rangos son solo por diversión: sin ventajas ni premios.",
    tables: "Mesas de hoy", enter: "Entrar", arenaDaily: "Mercado clasificado de hoy", arenaWeekly: "Trading libre de la semana", oracleSeason: "Temporada de predicciones de la semana", etfWeek: "Rentabilidad de ETF de la semana", empty: "Aún no hay marcas. ¡Ocupa el primer asiento!", me: "yo", pts: "{0} pts",
    crowdTitle: "Predicciones de ayer y resultado de hoy", crowdLine: "{0}: {1} % apostó por subida → real {2}", crowdNone: "Ayer no hubo predicciones.", bettors: "{0} participantes", regime: "Régimen de la semana: {0}", firmMine: "Mi gestora: nivel {0} · {1}", firmNone: "Aún sin fundar. Empieza en la azotea.", etfMine: "Estrellas de misión de ETF {0}/30",
    off: "Ahora no se pueden cargar las clasificaciones. La tarjeta de socio y los juegos siguen disponibles.",
    disclaimer: "Los puntos, rangos y clasificaciones de la sala son marcas virtuales por diversión. Sin dinero real, premios ni ventajas; los activos y precios son inventados y nada aquí es asesoramiento de inversión. La tarjeta de socio se guarda solo en este dispositivo.",
  },
};
