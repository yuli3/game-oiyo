// 2026-12-01 가상 시장 게임 묶음(롱숏 아레나의 형제 게임) 가이드.
// 규칙과 수치는 src/lib/games/market-oracle.ts 등 각 게임 엔진의 상수에서 옮겼다.
import type { GameGuide } from "./game-guides";

export const MARKET_GUIDES: Record<string, GameGuide> = {
  "market-oracle": {
    origin: {
      ko: "내일 주가가 오를지 내릴지 맞히는 예측 게임은 증권사 이벤트와 투자 커뮤니티에서 오래 사랑받아 온 놀이예요. 내일 장 예측은 그 재미만 가져온 OIYO 오리지널 게임이에요. 실제 종목 대신 롱숏 아레나의 가상 시장을 쓰고, 돈이나 경품 없이 가상 점수로만 겨뤄요.",
      en: "Guessing whether a stock closes up tomorrow has long been a favourite pastime of brokerage events and investor communities. Market Oracle is an OIYO original that keeps only that fun: it uses the simulated market of Long Short Arena instead of real stocks, and players compete for virtual points with no money or prizes.",
      ja: "明日の株価が上がるか下がるかを当てる予想ゲームは、証券会社のイベントや投資コミュニティで長く親しまれてきた遊びです。「あしたの相場予想」はその楽しさだけを取り出したOIYOオリジナルゲーム。実在の銘柄ではなくロングショート・アリーナの仮想市場を使い、お金や景品なしで仮想ポイントだけを競います。",
      zh: "猜明天股价涨跌的预测游戏，一直是券商活动和投资社区里的老玩法。《明日行情预测》是只保留这份乐趣的 OIYO 原创游戏：用的是《多空竞技场》的虚拟市场而不是真实股票，没有金钱和奖品，只比虚拟积分。",
      fr: "Deviner si une action clôturera en hausse le lendemain est un passe-temps classique des animations de courtiers et des communautés d'investisseurs. Oracle du marché est un jeu original OIYO qui n'en garde que le plaisir : il utilise le marché simulé de Long Short Arena à la place de vraies actions, et l'on y joue pour des points virtuels, sans argent ni lots.",
      es: "Adivinar si una acción cerrará al alza mañana es un pasatiempo clásico de los eventos de brókeres y las comunidades de inversores. Oráculo del mercado es un juego original de OIYO que se queda solo con esa diversión: usa el mercado simulado de Long Short Arena en lugar de acciones reales y se compite por puntos virtuales, sin dinero ni premios.",
    },
    how: {
      ko: "'내일 장 예측' 칸에서 장 시작 전 차트와 내일 일정(실적 발표, 금리 결정)을 살펴보고, 세 종목마다 '예 · 오른다' 또는 '아니오 · 내린다'를 골라요. 이어서 슬라이더나 −/+ 버튼으로 한빛반도체의 예상 종가를 0.1% 단위로 정하고, 닉네임을 적어 '예측 제출'을 눌러요. 예측은 하루 한 번이고 낸 뒤에는 바꿀 수 없어요. 한국 시간 자정이 되면 그날 장이 공개되어 캔들이 하나씩 그려지고, 맞힌 문제와 점수가 '오늘 장 결과'에 나와요.",
      en: "In Predict tomorrow, look at the pre-market chart and tomorrow's calendar (earnings, a rate decision), then pick Yes · up or No · down for each of the three assets. Next set where Hanbit Semiconductor will close with the slider or the −/+ buttons in 0.1% steps, type a nickname and press Submit prediction. You get one prediction a day and it can't be changed. At midnight Korea time the session is revealed candle by candle, and Today's session shows which calls were right and your points.",
      ja: "「明日の相場を予想」で寄り付き前のチャートと明日の予定（決算発表、金利決定）を確かめ、3銘柄それぞれ「はい・上がる」か「いいえ・下がる」を選びます。続いてスライダーか−/+ボタンでハンビット半導体の予想終値を0.1%刻みで決め、ニックネームを入れて「予想を提出」。予想は1日1回で、提出後は変更できません。韓国時間0時にその日の相場が1本ずつ描かれて公開され、的中した問題と得点が「今日の相場の結果」に出ます。",
      zh: "在“预测明日行情”里先看开盘前图表和明日日程（财报、利率决定），再给三个标的分别选“是 · 涨”或“否 · 跌”。接着用滑块或 −/+ 按钮以 0.1% 为单位定下韩光半导体的预测收盘价，填好昵称，点“提交预测”。每天只能预测一次，提交后不能修改。韩国时间零点当天行情会一根根K线揭晓，“今日行情结果”里显示猜中的题目和得分。",
      fr: "Dans Pronostiquer demain, regardez le graphique avant l'ouverture et l'agenda du lendemain (résultats, décision de taux), puis choisissez Oui · hausse ou Non · baisse pour chacun des trois actifs. Fixez ensuite la clôture de Hanbit Semi-conducteurs avec le curseur ou les boutons −/+ par pas de 0,1 %, saisissez un pseudo et appuyez sur Envoyer mon pronostic. Un seul pronostic par jour, non modifiable. À minuit, heure coréenne, la séance se dévoile bougie après bougie, et Séance du jour indique vos bonnes réponses et vos points.",
      es: "En Predice mañana, mira el gráfico antes de la apertura y la agenda de mañana (resultados, decisión de tipos) y elige Sí · sube o No · baja para cada uno de los tres activos. Después fija dónde cerrará Hanbit Semiconductores con el deslizador o los botones −/+ en pasos del 0,1 %, escribe un apodo y pulsa Enviar predicción. Solo hay una predicción al día y no se puede cambiar. A medianoche, hora de Corea, la sesión se revela vela a vela y Sesión de hoy muestra tus aciertos y tus puntos.",
    },
    faqs: [
      {
        q: { ko: "점수는 어떻게 매기나요?", en: "How are points worked out?", ja: "得点はどう決まりますか？", zh: "分数怎么算？", fr: "Comment les points sont-ils calculés ?", es: "¿Cómo se calculan los puntos?" },
        a: {
          ko: "오를지 내릴지를 맞히면 100점이에요. 여기에 '그 문제에 답한 사람 수 ÷ 맞힌 사람 수'를 곱하고 400점에서 끊어요. 그래서 남들이 못 본 방향을 맞힐수록 점수가 커져요. 종가 예측은 오차가 0.25%p 이내면 300점, 0.5%p 이내 200점, 1%p 이내 100점, 2%p 이내 40점이고, 그날 가장 가까운 사람은 100점을 더 받아요. 월요일부터 일요일까지 점수를 더한 것이 시즌 순위예요.",
          en: "A right up-or-down call is worth 100 points, multiplied by everyone who answered divided by those who were right, and capped at 400. So calling a move few others saw pays more. The close guess earns 300 points within 0.25 percentage points, 200 within 0.5, 100 within 1 and 40 within 2, and the closest guess of the day gets 100 more. The season board adds up your points from Monday to Sunday.",
          ja: "上がるか下がるかを当てると100点。これに「その問題に答えた人数÷当てた人数」を掛け、400点で打ち切ります。みんなが見逃した方向を当てるほど高得点です。終値予想は誤差0.25ポイント以内で300点、0.5以内200点、1以内100点、2以内40点で、その日いちばん近い人はさらに100点。月曜から日曜までの合計がシーズン順位です。",
          zh: "猜对涨跌得 100 分，再乘以“答题人数 ÷ 猜对人数”，上限 400 分，所以猜中别人没看出的方向分更高。收盘价预测误差在 0.25 个百分点以内得 300 分，0.5 以内 200 分，1 以内 100 分，2 以内 40 分，当天最接近的人再加 100 分。周一到周日的总分就是赛季排名。",
          fr: "Une bonne réponse hausse/baisse vaut 100 points, multipliés par le nombre de joueurs ayant répondu divisé par ceux qui ont eu raison, plafonnés à 400. Voir juste là où peu l'ont vu rapporte donc plus. L'estimation de clôture donne 300 points à moins de 0,25 point de pourcentage, 200 à moins de 0,5, 100 à moins de 1 et 40 à moins de 2, et la plus proche du jour reçoit 100 points de plus. Le classement de saison additionne vos points du lundi au dimanche.",
          es: "Acertar si sube o baja vale 100 puntos, multiplicados por todos los que respondieron entre los que acertaron, con un tope de 400. Así, acertar lo que pocos vieron paga más. El cierre da 300 puntos con menos de 0,25 puntos porcentuales de diferencia, 200 con menos de 0,5, 100 con menos de 1 y 40 con menos de 2, y la predicción más cercana del día recibe 100 más. La temporada suma tus puntos de lunes a domingo.",
        },
      },
      {
        q: { ko: "결과를 미리 알 수는 없나요?", en: "Can anyone know the result early?", ja: "結果を先に知ることはできますか？", zh: "能提前知道结果吗？", fr: "Peut-on connaître le résultat à l'avance ?", es: "¿Se puede saber el resultado antes?" },
        a: {
          ko: "없어요. 하루 장은 서버만 아는 비밀값과 날짜로 만들어지고, 자정 전에는 장 시작 전 캔들 24개와 예정된 발표 일정만 내려 줘요. 발표가 호재인지 악재인지도 알려 주지 않아요. 예측은 자정 전에 서버에 기록되고, 점수는 공개된 장과 그 기록으로 계산하기 때문에 나중에 고쳐 넣을 수 없어요.",
          en: "No. Each session is built from a secret only the server holds plus the date, and before midnight the game only receives the 24 pre-market candles and the calendar of scheduled announcements, never whether they turn out good or bad. Predictions are recorded on the server before midnight and scored from the revealed session and that record, so nothing can be slipped in afterwards.",
          ja: "できません。1日の相場はサーバーだけが知る秘密の値と日付から作られ、0時前には寄り付き前のローソク足24本と発表予定だけが届きます。発表が好材料か悪材料かも分かりません。予想は0時前にサーバーに記録され、公開された相場とその記録から採点するので、あとから書き換えることはできません。",
          zh: "不能。每天的行情由只有服务器知道的密钥和日期生成，零点前游戏只能拿到开盘前的 24 根K线和预定公告日程，连公告是利好还是利空都不知道。预测在零点前记在服务器上，得分由揭晓的行情和这份记录计算，所以事后无法改动。",
          fr: "Non. Chaque séance est construite à partir d'un secret connu du seul serveur et de la date ; avant minuit, le jeu ne reçoit que les 24 bougies d'avant l'ouverture et l'agenda des annonces, jamais leur sens. Les pronostics sont enregistrés sur le serveur avant minuit et notés à partir de la séance révélée et de cet enregistrement : impossible d'en glisser un après coup.",
          es: "No. Cada sesión se construye con un secreto que solo conoce el servidor más la fecha, y antes de medianoche el juego solo recibe las 24 velas previas a la apertura y la agenda de anuncios, nunca si salen bien o mal. Las predicciones quedan registradas en el servidor antes de medianoche y se puntúan con la sesión revelada y ese registro, así que no se puede colar nada después.",
        },
      },
      {
        q: { ko: "돈이나 경품이 걸려 있나요? 실제 주가인가요?", en: "Is there money or a prize? Are these real prices?", ja: "お金や景品はかかっていますか？実際の株価ですか？", zh: "有钱或奖品吗？是真实股价吗？", fr: "Y a-t-il de l'argent ou un lot ? Sont-ce de vrais cours ?", es: "¿Hay dinero o premios? ¿Son precios reales?" },
        a: {
          ko: "아니에요. 점수는 순위를 매기는 가상 포인트일 뿐 돈으로 바꿀 수 없고 경품도 없어요. 한빛반도체, 네오모빌리티, 가상 비트코인은 모두 지어낸 종목이고 시세는 게임 안에서 만든 시뮬레이션이에요. 실제 주식이나 코인의 가격이 아니며 투자 권유도 아니에요.",
          en: "No. Points are virtual, only for the ranking, with no cash value and no prizes. Hanbit Semiconductor, Neo Mobility and Virtual Bitcoin are invented, and their prices are a simulation made inside the game. They are not the prices of any real stock or coin, and nothing here is investment advice.",
          ja: "いいえ。得点は順位を決めるための仮想ポイントで、換金できず景品もありません。ハンビット半導体、ネオモビリティ、仮想ビットコインはすべて架空の銘柄で、相場はゲーム内のシミュレーションです。実在の株やコインの価格ではなく、投資の勧誘でもありません。",
          zh: "没有。积分只是用来排名的虚拟分数，不能兑换现金，也没有奖品。韩光半导体、新程出行、虚拟比特币都是虚构标的，行情是游戏里生成的模拟数据，不是任何真实股票或加密货币的价格，也不构成投资建议。",
          fr: "Non. Les points sont virtuels, uniquement pour le classement, sans valeur monétaire ni lots. Hanbit Semi-conducteurs, Neo Mobility et Bitcoin virtuel sont inventés, et leurs cours sont une simulation créée dans le jeu. Ce ne sont les cours d'aucune action ou crypto réelle, et rien ici n'est un conseil en investissement.",
          es: "No. Los puntos son virtuales, solo para la clasificación, sin valor en dinero ni premios. Hanbit Semiconductores, Neo Mobility y Bitcoin virtual son inventados y sus precios son una simulación creada dentro del juego. No son precios de ninguna acción o criptomoneda real y nada aquí es consejo de inversión.",
        },
      },
      {
        q: { ko: "하루에 받는 예측 수에 제한이 있나요?", en: "Is there a limit on predictions per day?", ja: "1日の受付数に上限はありますか？", zh: "每天接受的预测数量有限制吗？", fr: "Y a-t-il une limite de pronostics par jour ?", es: "¿Hay un límite de predicciones al día?" },
        a: {
          ko: "한 사람은 하루에 한 번만 낼 수 있어요. 또 하루 전체로 받는 예측 수에도 한도가 있어서, 참여자가 아주 많은 날에는 접수가 일찍 마감될 수 있어요. 마감된 뒤에도 결과와 순위는 그대로 볼 수 있고, 다음 날 다시 낼 수 있어요.",
          en: "Each player can submit once a day. There is also a ceiling on how many predictions the league records in a day, so on a very busy day entries may close early. Results and the board stay visible after that, and you can predict again the next day.",
          ja: "1人1日1回だけ提出できます。リーグ全体で1日に受け付ける数にも上限があるため、参加者がとても多い日は早めに締め切ることがあります。締め切り後も結果とランキングは見られ、翌日にまた予想できます。",
          zh: "每人每天只能提交一次。联赛一天能记录的预测总数也有上限，所以参与人数特别多的日子可能提前截止。截止后仍可查看结果和排行，第二天可以再预测。",
          fr: "Chaque joueur peut envoyer un pronostic par jour. La ligue a aussi un plafond de pronostics enregistrés par jour : un jour très chargé, les envois peuvent fermer plus tôt. Les résultats et le classement restent visibles, et vous pouvez rejouer le lendemain.",
          es: "Cada jugador puede enviar una al día. La liga también tiene un tope de predicciones registradas por día, así que en un día muy concurrido puede cerrar antes. Los resultados y la clasificación siguen visibles y puedes predecir otra vez al día siguiente.",
        },
      },
    ],
  },
};
