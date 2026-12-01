import type { LsLocale } from "./long-short-text";

export type MoCopy = {
  resultTitle: string; nextTitle: string; seasonTitle: string; replay: string; premarket: string; opened: string;
  closedUp: string; closedDown: string; question: string; yes: string; no: string; guessTitle: string; guessHint: string; guessValue: string;
  noticeEarnings: string; noticeRate: string; noNotice: string; calendar: string;
  nick: string; submit: string; submitted: string; locked: string; closed: string; off: string; badName: string; pickAll: string;
  crowd: string; crowdUp: string; noBet: string; myScore: string; hit: string; miss: string; guessResult: string; nearest: string;
  points: string; hitRate: string; days: string; myRank: string; empty: string; countdown: string; myPick: string; week: string;
  help: string; disclaimer: string; play: string;
};

export const MO_COPY: Record<LsLocale, MoCopy> = {
  ko: {
    resultTitle: "오늘 장 결과", nextTitle: "내일 장 예측", seasonTitle: "이번 주 시즌 랭킹 TOP 50", replay: "결과 다시 보기", premarket: "장 시작 전 차트", opened: "개장",
    closedUp: "상승 마감", closedDown: "하락 마감", question: "{0}, 내일 상승 마감?", yes: "예 · 오른다", no: "아니오 · 내린다",
    guessTitle: "{0} 종가 맞히기", guessHint: "오늘 기준가 {0}에서 내일 얼마에 마감할까요?", guessValue: "예상 종가 {0} ({1})",
    noticeEarnings: "{0} 실적 발표 예정", noticeRate: "금리 결정 발표 예정", noNotice: "예정된 발표가 없는 날이에요", calendar: "내일 일정",
    nick: "닉네임 (2~12자, 한글·영문·숫자·_)", submit: "예측 제출", submitted: "예측이 접수됐어요. 자정에 결과가 공개돼요!", locked: "제출한 예측은 바꿀 수 없어요.",
    closed: "오늘 예측 접수가 마감됐어요. 내일 다시 도전해 주세요.", off: "지금은 예측 리그를 불러올 수 없어요. 잠시 뒤 다시 열어 주세요.", badName: "쓸 수 없는 닉네임이에요. 다른 이름을 골라 주세요.", pickAll: "세 종목 모두 예/아니오를 골라 주세요.",
    crowd: "{0}명 참여", crowdUp: "상승 예측 {0}%", noBet: "어제는 예측을 내지 않았어요. 오늘 내일 장을 예측해 보세요!", myScore: "오늘 얻은 점수 {0}점",
    hit: "적중", miss: "빗나감", guessResult: "종가 예측 {0} · 실제 {1} · 오차 {2}", nearest: "오늘 가장 가까운 예측이에요!",
    points: "{0}점", hitRate: "적중률 {0}%", days: "{0}일 참여", myRank: "내 순위 {0}위 · {1}점", empty: "아직 이번 주 기록이 없어요. 첫 예측을 내 보세요!", countdown: "결과 공개까지 {0}", myPick: "내 예측", week: "{0} 주간",
    help: "매일 자정(한국 시간)에 가상 시장의 하루 장이 열리고 결과가 공개돼요. 그 전날 자정까지 세 종목이 오를지 내릴지와 한빛반도체의 종가를 예측해요. 맞히면 100점인데, 맞힌 사람이 적을수록 최대 400점까지 커져요. 종가는 가까울수록 최대 300점, 그날 가장 가까우면 100점이 더 붙어요. 월요일부터 일요일까지 점수를 더해 시즌 순위를 매기고, 예측은 하루 한 번, 낸 뒤에는 바꿀 수 없어요.",
    disclaimer: "가상 포인트 게임이에요. 실제 돈·경품·현금 가치가 없고 도박이 아니에요. 시세는 실제 시장이 아닌 시뮬레이션이고 종목명은 모두 가상이며, 투자 권유가 아니에요. 닉네임 말고는 아무 정보도 받지 않아요.",
    play: "롱숏 아레나에서 직접 매매해 보기",
  },
  en: {
    resultTitle: "Today's session", nextTitle: "Predict tomorrow", seasonTitle: "This week's season top 50", replay: "Replay the session", premarket: "Pre-market chart", opened: "Open",
    closedUp: "Closed up", closedDown: "Closed down", question: "{0}: closes up tomorrow?", yes: "Yes · up", no: "No · down",
    guessTitle: "Guess the {0} close", guessHint: "From today's reference price {0}, where will it close tomorrow?", guessValue: "My close {0} ({1})",
    noticeEarnings: "{0} reports earnings", noticeRate: "Rate decision due", noNotice: "Nothing scheduled that day", calendar: "Tomorrow's calendar",
    nick: "Nickname (2–12 letters, digits or _)", submit: "Submit prediction", submitted: "Prediction recorded. Results come out at midnight Korea time!", locked: "A submitted prediction can't be changed.",
    closed: "Predictions are closed for today. Come back tomorrow.", off: "The league can't load right now. Please try again in a bit.", badName: "That nickname can't be used. Please pick another.", pickAll: "Pick yes or no for all three.",
    crowd: "{0} players", crowdUp: "{0}% say up", noBet: "You made no prediction yesterday. Predict tomorrow's session today!", myScore: "Points earned today: {0}",
    hit: "Right", miss: "Wrong", guessResult: "Close guess {0} · actual {1} · off by {2}", nearest: "Yours was the closest guess of the day!",
    points: "{0} pts", hitRate: "{0}% right", days: "{0} days", myRank: "My rank #{0} · {1} pts", empty: "No scores this week yet. Make the first prediction!", countdown: "Results in {0}", myPick: "My prediction", week: "Week of {0}",
    help: "Every midnight (Korea time) the simulated market plays one session and the result is revealed. Until that midnight you predict whether each of three assets closes up, and where Hanbit Semiconductor closes. A right call is worth 100 points, growing to 400 the fewer people got it right. The close guess earns up to 300 by distance, plus 100 for the closest of the day. Points add up Monday to Sunday for the season board. One prediction a day, and it can't be changed once sent.",
    disclaimer: "A virtual-points game. No real money, prizes or cash value, and not gambling. Prices are a simulation, not a real market; all tickers are fictional and nothing here is investment advice. Nothing is collected but a nickname.",
    play: "Trade it yourself in Long Short Arena",
  },
  ja: {
    resultTitle: "今日の相場の結果", nextTitle: "明日の相場を予想", seasonTitle: "今週のシーズンランキングTOP50", replay: "結果をもう一度見る", premarket: "寄り付き前のチャート", opened: "寄り付き",
    closedUp: "上昇で引け", closedDown: "下落で引け", question: "{0}、明日は上昇で引ける？", yes: "はい・上がる", no: "いいえ・下がる",
    guessTitle: "{0}の終値当て", guessHint: "今日の基準価格{0}から、明日はいくらで引ける？", guessValue: "予想終値 {0}（{1}）",
    noticeEarnings: "{0} 決算発表予定", noticeRate: "金利決定の発表予定", noNotice: "予定されている発表はありません", calendar: "明日の予定",
    nick: "ニックネーム（2〜12文字、英数字・_）", submit: "予想を提出", submitted: "予想を受け付けました。韓国時間0時に結果が出ます！", locked: "提出した予想は変更できません。",
    closed: "今日の受付は終了しました。また明日どうぞ。", off: "今は予想リーグを読み込めません。少ししてからもう一度どうぞ。", badName: "使えないニックネームです。別の名前にしてください。", pickAll: "3銘柄すべて選んでください。",
    crowd: "{0}人参加", crowdUp: "上昇予想 {0}%", noBet: "昨日は予想していません。今日、明日の相場を予想しましょう！", myScore: "今日の獲得 {0}点",
    hit: "的中", miss: "はずれ", guessResult: "終値予想 {0}・実際 {1}・誤差 {2}", nearest: "今日いちばん近い予想でした！",
    points: "{0}点", hitRate: "的中率 {0}%", days: "{0}日参加", myRank: "自分の順位 {0}位・{1}点", empty: "今週の記録はまだありません。最初の予想をどうぞ！", countdown: "結果発表まで {0}", myPick: "自分の予想", week: "{0}の週",
    help: "毎日0時（韓国時間）に仮想市場の1日の相場が開き、結果が発表されます。その前の日の0時までに、3銘柄が上がるか下がるかと、ハンビット半導体の終値を予想します。的中は100点で、当てた人が少ないほど最大400点に。終値は近いほど最大300点、その日いちばん近ければさらに100点。月曜から日曜までの合計でシーズン順位を決めます。予想は1日1回、提出後は変更できません。",
    disclaimer: "仮想ポイントのゲームです。実際のお金・景品・換金価値はなく、賭博ではありません。相場は実在の市場ではなくシミュレーションで、銘柄名はすべて架空です。投資の勧誘ではありません。ニックネーム以外の情報は受け取りません。",
    play: "ロングショート・アリーナで自分で売買する",
  },
  zh: {
    resultTitle: "今日行情结果", nextTitle: "预测明日行情", seasonTitle: "本周赛季排行 TOP 50", replay: "重看结果", premarket: "开盘前图表", opened: "开盘",
    closedUp: "收涨", closedDown: "收跌", question: "{0}，明天收涨吗？", yes: "是 · 涨", no: "否 · 跌",
    guessTitle: "猜 {0} 收盘价", guessHint: "以今天的基准价 {0} 计，明天收在哪里？", guessValue: "预测收盘 {0}（{1}）",
    noticeEarnings: "{0} 将公布财报", noticeRate: "将公布利率决定", noNotice: "当天没有预定公告", calendar: "明日日程",
    nick: "昵称（2–12 个字母、数字或 _）", submit: "提交预测", submitted: "预测已记录。韩国时间零点公布结果！", locked: "提交后不能修改。",
    closed: "今天的预测已截止，明天再来。", off: "现在无法加载预测联赛，请稍后再试。", badName: "这个昵称不能用，请换一个。", pickAll: "三个标的都要选。",
    crowd: "{0} 人参与", crowdUp: "看涨 {0}%", noBet: "昨天没有预测。今天来预测明日行情吧！", myScore: "今日得分 {0}",
    hit: "猜中", miss: "没中", guessResult: "预测收盘 {0} · 实际 {1} · 误差 {2}", nearest: "你是今天最接近的！",
    points: "{0} 分", hitRate: "命中率 {0}%", days: "参与 {0} 天", myRank: "我的排名第 {0} · {1} 分", empty: "本周还没有记录，来做第一个预测吧！", countdown: "距公布还有 {0}", myPick: "我的预测", week: "{0} 当周",
    help: "每天零点（韩国时间）虚拟市场走完一天的行情并公布结果。在前一天零点之前，预测三个标的收涨还是收跌，以及韩光半导体的收盘价。猜中得 100 分，猜中的人越少分越高，最高 400 分。收盘价越接近分越高，最高 300 分，当天最接近再加 100 分。周一到周日累计积分排出赛季名次。每天只能预测一次，提交后不能修改。",
    disclaimer: "这是虚拟积分游戏，没有真钱、奖品或现金价值，也不是赌博。行情是模拟的而非真实市场，标的名称均为虚构，不构成投资建议。除昵称外不收集任何信息。",
    play: "去多空竞技场亲自交易",
  },
  fr: {
    resultTitle: "Séance du jour", nextTitle: "Pronostiquer demain", seasonTitle: "Top 50 de la saison (semaine)", replay: "Revoir la séance", premarket: "Graphique avant l'ouverture", opened: "Ouverture",
    closedUp: "Clôture en hausse", closedDown: "Clôture en baisse", question: "{0} : clôture en hausse demain ?", yes: "Oui · hausse", no: "Non · baisse",
    guessTitle: "Devinez la clôture de {0}", guessHint: "Depuis le cours de référence {0}, où clôturera-t-il demain ?", guessValue: "Ma clôture {0} ({1})",
    noticeEarnings: "{0} publie ses résultats", noticeRate: "Décision de taux attendue", noNotice: "Rien de prévu ce jour-là", calendar: "Agenda de demain",
    nick: "Pseudo (2 à 12 lettres, chiffres ou _)", submit: "Envoyer mon pronostic", submitted: "Pronostic enregistré. Résultats à minuit, heure coréenne !", locked: "Un pronostic envoyé ne peut plus être modifié.",
    closed: "Les pronostics sont clos pour aujourd'hui. Revenez demain.", off: "La ligue est indisponible pour le moment. Réessayez un peu plus tard.", badName: "Ce pseudo ne peut pas être utilisé. Choisissez-en un autre.", pickAll: "Répondez oui ou non pour les trois.",
    crowd: "{0} joueurs", crowdUp: "{0} % voient la hausse", noBet: "Pas de pronostic hier. Pronostiquez la séance de demain !", myScore: "Points gagnés aujourd'hui : {0}",
    hit: "Juste", miss: "Raté", guessResult: "Clôture estimée {0} · réelle {1} · écart {2}", nearest: "Votre estimation était la plus proche du jour !",
    points: "{0} pts", hitRate: "{0} % de réussite", days: "{0} jours", myRank: "Mon rang n° {0} · {1} pts", empty: "Aucun score cette semaine. Lancez le premier pronostic !", countdown: "Résultats dans {0}", myPick: "Mon pronostic", week: "Semaine du {0}",
    help: "Chaque minuit (heure coréenne), le marché simulé joue une séance et le résultat est révélé. Jusqu'à ce minuit, vous pronostiquez si chacun des trois actifs clôture en hausse, et où clôture Hanbit Semi-conducteurs. Une bonne réponse vaut 100 points, jusqu'à 400 si peu de joueurs l'ont trouvée. La clôture rapporte jusqu'à 300 points selon l'écart, plus 100 pour la plus proche du jour. Les points s'additionnent du lundi au dimanche pour la saison. Un pronostic par jour, non modifiable une fois envoyé.",
    disclaimer: "Jeu à points virtuels. Pas d'argent réel, de lots ni de valeur monétaire, et ce n'est pas un jeu d'argent. Les cours sont une simulation, pas un vrai marché ; tous les titres sont fictifs et rien ici n'est un conseil en investissement. Seul un pseudo est collecté.",
    play: "Tradez vous-même dans Long Short Arena",
  },
  es: {
    resultTitle: "Sesión de hoy", nextTitle: "Predice mañana", seasonTitle: "Top 50 de la temporada (semana)", replay: "Repetir la sesión", premarket: "Gráfico antes de la apertura", opened: "Apertura",
    closedUp: "Cerró al alza", closedDown: "Cerró a la baja", question: "{0}: ¿cierra al alza mañana?", yes: "Sí · sube", no: "No · baja",
    guessTitle: "Adivina el cierre de {0}", guessHint: "Desde el precio de referencia {0}, ¿dónde cerrará mañana?", guessValue: "Mi cierre {0} ({1})",
    noticeEarnings: "{0} presenta resultados", noticeRate: "Decisión de tipos prevista", noNotice: "Nada previsto ese día", calendar: "Agenda de mañana",
    nick: "Apodo (2–12 letras, dígitos o _)", submit: "Enviar predicción", submitted: "Predicción registrada. ¡Resultados a medianoche, hora de Corea!", locked: "Una predicción enviada no se puede cambiar.",
    closed: "Las predicciones de hoy están cerradas. Vuelve mañana.", off: "La liga no se puede cargar ahora. Inténtalo de nuevo en un rato.", badName: "Ese apodo no se puede usar. Elige otro.", pickAll: "Responde sí o no en los tres.",
    crowd: "{0} jugadores", crowdUp: "{0} % dicen que sube", noBet: "Ayer no hiciste predicción. ¡Predice hoy la sesión de mañana!", myScore: "Puntos ganados hoy: {0}",
    hit: "Acierto", miss: "Fallo", guessResult: "Cierre previsto {0} · real {1} · diferencia {2}", nearest: "¡La tuya fue la predicción más cercana del día!",
    points: "{0} pts", hitRate: "{0} % de aciertos", days: "{0} días", myRank: "Mi puesto n.º {0} · {1} pts", empty: "Aún no hay puntos esta semana. ¡Haz la primera predicción!", countdown: "Resultados en {0}", myPick: "Mi predicción", week: "Semana del {0}",
    help: "Cada medianoche (hora de Corea) el mercado simulado juega una sesión y se revela el resultado. Hasta esa medianoche predices si cada uno de los tres activos cierra al alza y dónde cierra Hanbit Semiconductores. Un acierto vale 100 puntos, hasta 400 cuanta menos gente lo acertó. El cierre da hasta 300 puntos según la distancia, más 100 a la más cercana del día. Los puntos se suman de lunes a domingo para la temporada. Una predicción al día, y no se puede cambiar una vez enviada.",
    disclaimer: "Juego de puntos virtuales. Sin dinero real, premios ni valor en efectivo, y no es un juego de azar con dinero. Los precios son una simulación, no un mercado real; todos los valores son ficticios y nada aquí es consejo de inversión. Solo se recoge un apodo.",
    play: "Opera tú mismo en Long Short Arena",
  },
};
