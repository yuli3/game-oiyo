// Fund Tycoon copy for six locales. Firm, desk and rank names are invented flavour, not real companies.
import type { LsLocale } from "./long-short-text";
import type { RegimeId, UpgradeKind } from "./fund-tycoon";

export type FtCopy = {
  desks: string[]; // 8, in DESKS order
  ranks: string[]; // 20
  regimes: Record<RegimeId, string>;
  upgrades: Record<UpgradeKind, { name: string; desc: string }>;
  earned: string; perSec: string; tap: string; market: string; marketLeft: string; rank: string; nextRank: string; rankMax: string;
  deskTitle: string; owned: string; each: string; buy1: string; buy10: string; mile: string; mileMax: string;
  upTitle: string; upDone: string; buy: string; news: string; newsGain: string; away: string; awayCap: string; hour: string; min: string;
  relistTitle: string; relistDesc: string; relistLocked: string; relistBtn: string; confirm: string; rep: string; stats: string;
  reset: string; help: string; disclaimer: string; etf: string; play: string;
};

export const FT_COPY: Record<LsLocale, FtCopy> = {
  ko: {
    desks: ["인턴 리서치", "채권 데스크", "주식 데스크", "ETF 운용팀", "퀀트 팀", "해외 지점", "대체투자 본부", "AI 트레이딩 센터"],
    ranks: ["옥탑방 1인 운용사", "공유오피스 입주", "첫 고객 유치", "동네 투자자문", "소형 자산운용사", "여의도 입성", "리서치센터 개설", "중형 운용사", "ETF 브랜드 출시", "대형 운용사", "연기금 위탁 운용", "해외 지점 개설", "아시아 대표 운용사", "글로벌 100대", "헤지펀드 인수", "글로벌 50대", "국부펀드 파트너", "글로벌 10대", "세계 3대 운용사", "세계 1위 운용사"],
    regimes: { bull: "강세장 (수익 1.5배)", side: "보합장", bear: "약세장 (수익 감소)" },
    upgrades: {
      click: { name: "트레이딩 단말 {0}단계", desc: "거래 체결 한 번에 초당 수익의 {0}%를 더 벌어요" },
      hedge: { name: "헤지 전략 {0}단계", desc: "약세장에서도 수익의 {0}%를 지켜요" },
      away: { name: "야간 운용 {0}단계", desc: "자리를 비워도 수익의 {0}%를 최대 {1}시간 벌어요" },
      news: { name: "속보 알림 {0}단계", desc: "속보 한 번에 {0}초치 수익을 받아요" },
    },
    earned: "보유 자금", perSec: "초당 {0}", tap: "거래 체결", market: "지금 시장", marketLeft: "{0}초 뒤 바뀜", rank: "{0}단계 · {1}", nextRank: "다음 단계까지 {0}", rankMax: "최고 단계에 올랐어요!",
    deskTitle: "부서", owned: "{0}개", each: "초당 {0}", buy1: "1개 · {0}", buy10: "10개 · {0}", mile: "{0}개가 되면 이 부서 수익 2배", mileMax: "모든 배수 달성",
    upTitle: "업그레이드", upDone: "모든 업그레이드를 마쳤어요.", buy: "구매 · {0}", news: "속보! 눌러서 수익 받기", newsGain: "속보 수익 +{0}", away: "자리를 비운 {0} 동안 {1}을 벌었어요.", awayCap: "최대 시간까지만 반영됐어요.", hour: "{0}시간", min: "{0}분",
    relistTitle: "재상장", relistDesc: "회사를 새로 상장하면 평판 {0}을 얻고 처음부터 다시 시작해요. 평판 1마다 모든 수익이 2%씩 늘어요.", relistLocked: "10단계에 오르면 재상장할 수 있어요.", relistBtn: "재상장하고 평판 +{0}", confirm: "한 번 더 누르면 진행돼요", rep: "평판 {0} · 수익 +{1}%", stats: "누적 수익 {0} · 거래 체결 {1}회 · 재상장 {2}회",
    reset: "처음부터 다시 시작",
    help: "'거래 체결'을 눌러 첫 수익을 벌고, 부서를 늘려 초당 수익을 키워요. 시장은 60초마다 강세장·보합장·약세장으로 바뀌어 수익이 달라져요. 가끔 뜨는 속보를 누르면 목돈이 들어와요. 누적 수익이 쌓이면 회사가 20단계까지 성장하고, 10단계부터는 재상장으로 평판을 쌓아 더 빨리 키울 수 있어요. 창을 닫아도 일정 시간 동안은 수익이 쌓여요.",
    disclaimer: "가상 머니로 즐기는 방치형 게임이에요. 실제 돈·경품·현금 가치가 없고, 회사와 시장은 모두 가상이며 투자 권유가 아니에요. 진행 상황은 이 기기에만 저장돼요.",
    etf: "나만의 ETF 만들기", play: "롱숏 아레나에서 직접 매매해 보기",
  },
  en: {
    desks: ["Intern research", "Bond desk", "Equity desk", "ETF team", "Quant team", "Overseas office", "Alternatives division", "AI trading centre"],
    ranks: ["Rooftop one-person shop", "Co-working desk", "First client", "Neighbourhood adviser", "Small asset manager", "Financial district office", "Research centre opens", "Mid-size manager", "ETF brand launch", "Large manager", "Pension mandate", "First overseas office", "Asia's leading manager", "Global top 100", "Hedge fund acquisition", "Global top 50", "Sovereign fund partner", "Global top 10", "World's big three", "World's number one"],
    regimes: { bull: "Bull market (income ×1.5)", side: "Flat market", bear: "Bear market (income down)" },
    upgrades: {
      click: { name: "Trading terminal {0}", desc: "Each trade also earns {0}% of income per second" },
      hedge: { name: "Hedging strategy {0}", desc: "Keeps {0}% of income in a bear market" },
      away: { name: "Night desk {0}", desc: "Earns {0}% of income for up to {1} hours while you're away" },
      news: { name: "News alerts {0}", desc: "A news flash pays {0} seconds of income" },
    },
    earned: "Cash", perSec: "{0} per second", tap: "Make a trade", market: "Market now", marketLeft: "changes in {0}s", rank: "Stage {0} · {1}", nextRank: "{0} to the next stage", rankMax: "Top stage reached!",
    deskTitle: "Desks", owned: "{0} owned", each: "{0} per second", buy1: "1 · {0}", buy10: "10 · {0}", mile: "At {0} this desk's income doubles", mileMax: "All doublings reached",
    upTitle: "Upgrades", upDone: "Every upgrade is bought.", buy: "Buy · {0}", news: "News flash! Tap to collect", newsGain: "News income +{0}", away: "You earned {1} during the {0} you were away.", awayCap: "Only the maximum time was counted.", hour: "{0}h", min: "{0}m",
    relistTitle: "Relist", relistDesc: "Relisting the firm earns {0} reputation and starts over. Each reputation point raises all income by 2%.", relistLocked: "Reach stage 10 to relist.", relistBtn: "Relist for +{0} reputation", confirm: "Tap again to confirm", rep: "Reputation {0} · income +{1}%", stats: "Earned in total {0} · {1} trades · {2} relistings",
    reset: "Start over from scratch",
    help: "Tap Make a trade for your first income, then add desks to raise income per second. The market turns every 60 seconds between bull, flat and bear, which changes what you earn. Tap the occasional news flash for a lump sum. As earnings add up the firm grows through 20 stages, and from stage 10 you can relist for reputation that makes the next climb faster. Income keeps building for a while after you close the page.",
    disclaimer: "An idle game with play money. No real money, prizes or cash value; the firm and the market are invented and nothing here is investment advice. Progress is saved on this device only.",
    etf: "Build your own ETF", play: "Trade it yourself in Long Short Arena",
  },
  ja: {
    desks: ["インターン調査", "債券デスク", "株式デスク", "ETF運用チーム", "クオンツチーム", "海外拠点", "オルタナ投資本部", "AIトレーディングセンター"],
    ranks: ["屋根部屋のひとり運用会社", "シェアオフィス入居", "最初の顧客", "町の投資顧問", "小型運用会社", "金融街に進出", "リサーチセンター開設", "中堅運用会社", "ETFブランド立ち上げ", "大手運用会社", "年金基金の受託", "海外拠点を開設", "アジアを代表する運用会社", "世界トップ100", "ヘッジファンド買収", "世界トップ50", "政府系ファンドと提携", "世界トップ10", "世界三大運用会社", "世界一の運用会社"],
    regimes: { bull: "強気相場（収益1.5倍）", side: "もみ合い", bear: "弱気相場（収益減）" },
    upgrades: {
      click: { name: "取引端末 Lv.{0}", desc: "約定1回ごとに毎秒収益の{0}%を追加で稼ぎます" },
      hedge: { name: "ヘッジ戦略 Lv.{0}", desc: "弱気相場でも収益の{0}%を守ります" },
      away: { name: "夜間運用 Lv.{0}", desc: "離れていても収益の{0}%を最大{1}時間稼ぎます" },
      news: { name: "速報アラート Lv.{0}", desc: "速報1回で{0}秒分の収益を受け取ります" },
    },
    earned: "手元資金", perSec: "毎秒 {0}", tap: "約定する", market: "いまの相場", marketLeft: "{0}秒後に変化", rank: "ステージ{0}・{1}", nextRank: "次のステージまで {0}", rankMax: "最高ステージに到達！",
    deskTitle: "部署", owned: "{0}個", each: "毎秒 {0}", buy1: "1個・{0}", buy10: "10個・{0}", mile: "{0}個でこの部署の収益が2倍", mileMax: "すべての倍率を達成",
    upTitle: "アップグレード", upDone: "すべてのアップグレードを購入しました。", buy: "購入・{0}", news: "速報！タップして受け取る", newsGain: "速報の収益 +{0}", away: "離れていた{0}の間に{1}を稼ぎました。", awayCap: "上限時間までが反映されました。", hour: "{0}時間", min: "{0}分",
    relistTitle: "再上場", relistDesc: "会社を再上場すると評判{0}を得て最初からやり直します。評判1ごとにすべての収益が2%増えます。", relistLocked: "ステージ10で再上場できます。", relistBtn: "再上場して評判 +{0}", confirm: "もう一度押すと実行します", rep: "評判 {0}・収益 +{1}%", stats: "累計収益 {0}・約定 {1}回・再上場 {2}回",
    reset: "最初からやり直す",
    help: "「約定する」を押して最初の収益を得て、部署を増やして毎秒の収益を伸ばします。相場は60秒ごとに強気・もみ合い・弱気に変わり、収益が変わります。ときどき出る速報をタップするとまとまった収益が入ります。累計収益が増えると会社は20ステージまで成長し、ステージ10からは再上場で評判を積んでさらに速く育てられます。ページを閉じても一定時間は収益が積み上がります。",
    disclaimer: "仮想マネーで遊ぶ放置ゲームです。実際のお金・景品・換金価値はなく、会社も相場もすべて架空で、投資の勧誘ではありません。進行状況はこの端末にだけ保存されます。",
    etf: "じぶんETFづくり", play: "ロングショート・アリーナで実際に売買する",
  },
  zh: {
    desks: ["实习研究员", "债券交易台", "股票交易台", "ETF 运营团队", "量化团队", "海外分部", "另类投资部", "AI 交易中心"],
    ranks: ["阁楼里的一人公司", "入驻共享办公", "迎来第一位客户", "街坊投资顾问", "小型资管公司", "进驻金融街", "开设研究中心", "中型资管公司", "推出 ETF 品牌", "大型资管公司", "受托管理养老金", "开设海外分部", "亚洲代表性资管", "全球百强", "收购对冲基金", "全球五十强", "主权基金伙伴", "全球十强", "世界三大资管", "世界第一资管"],
    regimes: { bull: "牛市（收益 1.5 倍）", side: "横盘", bear: "熊市（收益减少）" },
    upgrades: {
      click: { name: "交易终端 {0} 级", desc: "每次成交额外赚取每秒收益的 {0}%" },
      hedge: { name: "对冲策略 {0} 级", desc: "熊市也能保住 {0}% 的收益" },
      away: { name: "夜间运营 {0} 级", desc: "离开时也能赚取 {0}% 的收益，最长 {1} 小时" },
      news: { name: "快讯提醒 {0} 级", desc: "每条快讯带来 {0} 秒的收益" },
    },
    earned: "持有资金", perSec: "每秒 {0}", tap: "成交", market: "当前市场", marketLeft: "{0} 秒后变化", rank: "第 {0} 阶段 · {1}", nextRank: "距下一阶段 {0}", rankMax: "已达最高阶段！",
    deskTitle: "部门", owned: "{0} 个", each: "每秒 {0}", buy1: "1 个 · {0}", buy10: "10 个 · {0}", mile: "达到 {0} 个时该部门收益翻倍", mileMax: "已达成全部翻倍",
    upTitle: "升级", upDone: "所有升级都已购买。", buy: "购买 · {0}", news: "快讯！点击领取收益", newsGain: "快讯收益 +{0}", away: "离开的 {0} 里赚了 {1}。", awayCap: "只计算到最长时间。", hour: "{0} 小时", min: "{0} 分钟",
    relistTitle: "重新上市", relistDesc: "公司重新上市可获得 {0} 点声望并从头开始。每点声望让所有收益增加 2%。", relistLocked: "到第 10 阶段即可重新上市。", relistBtn: "重新上市，声望 +{0}", confirm: "再点一次确认", rep: "声望 {0} · 收益 +{1}%", stats: "累计收益 {0} · 成交 {1} 次 · 重新上市 {2} 次",
    reset: "从头重新开始",
    help: "点“成交”赚到第一笔收益，再增设部门提高每秒收益。市场每 60 秒在牛市、横盘、熊市之间变化，收益也随之变化。偶尔出现的快讯点一下就有一大笔收益。累计收益增加后公司会成长到第 20 阶段，从第 10 阶段起可以重新上市积累声望，成长更快。关闭页面后一段时间内收益仍会累积。",
    disclaimer: "这是用虚拟货币玩的放置游戏，没有真钱、奖品或现金价值；公司和市场都是虚构的，不构成投资建议。进度只保存在这台设备上。",
    etf: "打造我的ETF", play: "到多空竞技场亲自交易",
  },
  fr: {
    desks: ["Stagiaires analystes", "Desk obligataire", "Desk actions", "Équipe ETF", "Équipe quant", "Bureau à l'étranger", "Division alternatifs", "Centre de trading IA"],
    ranks: ["Société solo sous les toits", "Bureau en coworking", "Premier client", "Conseiller de quartier", "Petite société de gestion", "Bureau au quartier financier", "Ouverture du centre de recherche", "Gérant de taille moyenne", "Lancement d'une marque d'ETF", "Grand gérant", "Mandat de fonds de pension", "Premier bureau à l'étranger", "Gérant phare d'Asie", "Top 100 mondial", "Rachat d'un hedge fund", "Top 50 mondial", "Partenaire d'un fonds souverain", "Top 10 mondial", "Trois grands mondiaux", "Numéro un mondial"],
    regimes: { bull: "Marché haussier (revenus ×1,5)", side: "Marché plat", bear: "Marché baissier (revenus en baisse)" },
    upgrades: {
      click: { name: "Terminal de trading {0}", desc: "Chaque transaction rapporte aussi {0} % du revenu par seconde" },
      hedge: { name: "Stratégie de couverture {0}", desc: "Conserve {0} % du revenu en marché baissier" },
      away: { name: "Desk de nuit {0}", desc: "Rapporte {0} % du revenu pendant {1} heures au plus en votre absence" },
      news: { name: "Alertes info {0}", desc: "Un flash info rapporte {0} secondes de revenu" },
    },
    earned: "Trésorerie", perSec: "{0} par seconde", tap: "Conclure une transaction", market: "Marché actuel", marketLeft: "change dans {0} s", rank: "Niveau {0} · {1}", nextRank: "Encore {0} avant le niveau suivant", rankMax: "Niveau maximal atteint !",
    deskTitle: "Desks", owned: "{0} détenus", each: "{0} par seconde", buy1: "1 · {0}", buy10: "10 · {0}", mile: "À {0}, le revenu de ce desk double", mileMax: "Tous les doublements atteints",
    upTitle: "Améliorations", upDone: "Toutes les améliorations sont achetées.", buy: "Acheter · {0}", news: "Flash info ! Touchez pour encaisser", newsGain: "Revenu du flash +{0}", away: "Vous avez gagné {1} pendant vos {0} d'absence.", awayCap: "Seule la durée maximale a été comptée.", hour: "{0} h", min: "{0} min",
    relistTitle: "Réintroduction en bourse", relistDesc: "Réintroduire la société rapporte {0} de réputation et repart de zéro. Chaque point de réputation augmente tous les revenus de 2 %.", relistLocked: "Atteignez le niveau 10 pour réintroduire.", relistBtn: "Réintroduire pour +{0} de réputation", confirm: "Touchez encore pour confirmer", rep: "Réputation {0} · revenus +{1} %", stats: "Gagné au total {0} · {1} transactions · {2} réintroductions",
    reset: "Tout recommencer",
    help: "Touchez Conclure une transaction pour vos premiers revenus, puis ajoutez des desks pour augmenter le revenu par seconde. Le marché change toutes les 60 secondes entre haussier, plat et baissier, ce qui modifie vos gains. Touchez les flashs info pour une somme d'un coup. À mesure que les gains s'accumulent, la société franchit 20 niveaux, et dès le niveau 10 vous pouvez la réintroduire en bourse pour une réputation qui accélère la suite. Les revenus continuent un moment après la fermeture de la page.",
    disclaimer: "Jeu incrémental en argent fictif. Pas d'argent réel, de lots ni de valeur monétaire ; la société et le marché sont inventés et rien ici n'est un conseil en investissement. La progression est enregistrée sur cet appareil uniquement.",
    etf: "Composer votre ETF", play: "Trader soi-même dans Long Short Arena",
  },
  es: {
    desks: ["Becarios de análisis", "Mesa de bonos", "Mesa de acciones", "Equipo de ETF", "Equipo cuant", "Oficina en el extranjero", "División de alternativos", "Centro de trading con IA"],
    ranks: ["Gestora unipersonal en la azotea", "Mesa en un coworking", "Primer cliente", "Asesor del barrio", "Pequeña gestora", "Oficina en el distrito financiero", "Abre el centro de análisis", "Gestora mediana", "Lanzamiento de marca de ETF", "Gran gestora", "Mandato de un fondo de pensiones", "Primera oficina en el extranjero", "Gestora líder de Asia", "Top 100 mundial", "Compra de un hedge fund", "Top 50 mundial", "Socio de un fondo soberano", "Top 10 mundial", "Las tres grandes del mundo", "Número uno del mundo"],
    regimes: { bull: "Mercado alcista (ingresos ×1,5)", side: "Mercado plano", bear: "Mercado bajista (ingresos a la baja)" },
    upgrades: {
      click: { name: "Terminal de trading {0}", desc: "Cada operación gana además el {0} % del ingreso por segundo" },
      hedge: { name: "Estrategia de cobertura {0}", desc: "Conserva el {0} % del ingreso en mercado bajista" },
      away: { name: "Mesa nocturna {0}", desc: "Gana el {0} % del ingreso durante {1} horas como máximo mientras no estás" },
      news: { name: "Alertas de noticias {0}", desc: "Una noticia paga {0} segundos de ingreso" },
    },
    earned: "Caja", perSec: "{0} por segundo", tap: "Cerrar una operación", market: "Mercado ahora", marketLeft: "cambia en {0} s", rank: "Nivel {0} · {1}", nextRank: "Faltan {0} para el siguiente nivel", rankMax: "¡Nivel máximo alcanzado!",
    deskTitle: "Mesas", owned: "{0} en propiedad", each: "{0} por segundo", buy1: "1 · {0}", buy10: "10 · {0}", mile: "Con {0}, el ingreso de esta mesa se duplica", mileMax: "Todas las duplicaciones logradas",
    upTitle: "Mejoras", upDone: "Todas las mejoras están compradas.", buy: "Comprar · {0}", news: "¡Noticia de última hora! Toca para cobrar", newsGain: "Ingreso por noticia +{0}", away: "Ganaste {1} durante las {0} que estuviste fuera.", awayCap: "Solo se contó el tiempo máximo.", hour: "{0} h", min: "{0} min",
    relistTitle: "Volver a salir a bolsa", relistDesc: "Sacar de nuevo la gestora a bolsa da {0} de reputación y empieza de cero. Cada punto de reputación sube todos los ingresos un 2 %.", relistLocked: "Llega al nivel 10 para volver a salir a bolsa.", relistBtn: "Salir a bolsa por +{0} de reputación", confirm: "Toca otra vez para confirmar", rep: "Reputación {0} · ingresos +{1} %", stats: "Ganado en total {0} · {1} operaciones · {2} salidas a bolsa",
    reset: "Empezar de cero",
    help: "Toca Cerrar una operación para tus primeros ingresos y añade mesas para subir el ingreso por segundo. El mercado cambia cada 60 segundos entre alcista, plano y bajista, y con él lo que ganas. Toca las noticias de última hora para cobrar de golpe. A medida que se acumulan las ganancias la gestora crece por 20 niveles, y desde el nivel 10 puedes volver a sacarla a bolsa para ganar reputación y crecer más rápido. Los ingresos siguen un rato después de cerrar la página.",
    disclaimer: "Juego incremental con dinero ficticio. Sin dinero real, premios ni valor en efectivo; la gestora y el mercado son inventados y nada aquí es asesoramiento de inversión. El progreso se guarda solo en este dispositivo.",
    etf: "Crea tu propio ETF", play: "Opera tú mismo en Long Short Arena",
  },
};

const UNITS: Record<"ko" | "ja" | "zh", string[]> = {
  ko: ["만", "억", "조", "경", "해"],
  ja: ["万", "億", "兆", "京", "垓"],
  zh: ["万", "亿", "兆", "京", "垓"],
};
const WON: Record<"ko" | "ja" | "zh", string> = { ko: " 원", ja: "ウォン", zh: "韩元" };
const WEST = ["K", "M", "B", "T", "Qa", "Qi"];

const trim = (v: number): string => (v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, ""));

/** Formats play money. `v` is in man-won (1 = ₩10,000), the game's internal unit. */
export function ftMoney(locale: LsLocale, v: number): string {
  const won = Math.max(0, v) * 10_000;
  if (locale === "ko" || locale === "ja" || locale === "zh") {
    if (won < 10_000) return `${Math.floor(won).toLocaleString("en-US")}${WON[locale]}`;
    let unit = 0;
    let scaled = won / 10_000;
    while (scaled >= 10_000 && unit < UNITS[locale].length - 1) {
      scaled /= 10_000;
      unit++;
    }
    return `${trim(scaled)}${UNITS[locale][unit]}${WON[locale]}`;
  }
  if (won < 1000) return `₩${Math.floor(won)}`;
  let unit = -1;
  let scaled = won;
  while (scaled >= 1000 && unit < WEST.length - 1) {
    scaled /= 1000;
    unit++;
  }
  const text = trim(scaled);
  return `₩${locale === "en" ? text : text.replace(".", ",")}${locale === "en" ? "" : " "}${WEST[unit]}`;
}
