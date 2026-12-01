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
  "etf-forge": {
    origin: {
      ko: "ETF는 여러 자산을 한 바구니에 담아 주식처럼 거래하는 펀드로, 1990년대 초 북미 거래소에 처음 상장된 뒤 전 세계로 퍼졌어요. 나만의 ETF 만들기는 '내가 운용사라면 어떻게 담을까'라는 상상을 게임으로 옮긴 OIYO 오리지널이에요. 종목 12개는 모두 지어낸 이름이고 시세는 게임 안에서 만든 시뮬레이션이라, 실제 돈과 경품 없이 구성의 재미만 즐겨요.",
      en: "An ETF is a fund that holds a basket of assets and trades like a stock; the first ones listed on North American exchanges in the early 1990s and the idea spread worldwide. ETF Forge is an OIYO original that turns the daydream of running your own fund into a game. All twelve assets are invented and the prices are a simulation made inside the game, so it is only about the fun of building a mix, with no real money and no prizes.",
      ja: "ETFは複数の資産をひとつのかごに入れ、株のように売買できるファンドです。1990年代初めに北米の取引所で初めて上場し、世界に広がりました。「じぶんETFづくり」は「自分が運用会社ならどう組むか」という想像をゲームにしたOIYOオリジナルです。12銘柄はすべて架空で、相場はゲーム内のシミュレーション。実際のお金や景品はなく、組み合わせる楽しさだけを味わえます。",
      zh: "ETF 是把多种资产装进一个篮子、像股票一样交易的基金，1990 年代初首次在北美交易所上市，随后传遍全球。《打造我的ETF》是把“如果我是基金公司会怎么配”的想象做成游戏的 OIYO 原创作品。12 个标的全是虚构的，行情是游戏里生成的模拟数据，没有真钱也没有奖品，只享受配置的乐趣。",
      fr: "Un ETF est un fonds qui détient un panier d'actifs et se négocie comme une action ; les premiers ont été cotés en Amérique du Nord au début des années 1990, puis l'idée s'est répandue partout. Atelier ETF est un jeu original OIYO qui transforme en jeu l'envie de gérer son propre fonds. Les douze actifs sont inventés et les cours sont une simulation créée dans le jeu : seul compte le plaisir de composer, sans argent réel ni lots.",
      es: "Un ETF es un fondo que reúne una cesta de activos y cotiza como una acción; los primeros salieron a bolsa en Norteamérica a principios de los años 90 y la idea se extendió por el mundo. Taller de ETF es un juego original de OIYO que convierte en juego la fantasía de gestionar tu propio fondo. Los doce activos son inventados y los precios son una simulación creada dentro del juego: solo cuenta la diversión de componer, sin dinero real ni premios.",
    },
    how: {
      ko: "종목 옆의 −/+ 버튼으로 비중을 5%씩 조절해 합계 100%를 맞춰요. 한 종목은 최대 40%, 종목 수는 3~8개예요. '미션 10단계'에서는 시황 브리핑을 읽고 구성을 짠 뒤 '30일 운용 시작'을 눌러요. 목표 수익률을 넘기면 별을 받고 다음 단계가 열려요. '주간 리그'에서는 내일 적용되는 시황과 발표 예정 종목을 보고 ETF 이름과 닉네임을 적어 상장해요. 다음 날 0시(한국 시간)부터 수익률이 쌓이고, 구성은 하루에 한 번 바꿀 수 있어요.",
      en: "Use the −/+ buttons beside each asset to move its weight in 5% steps until the total is 100%. One asset can be at most 40% and you hold 3 to 8 assets. In 10 missions, read the briefing, build the mix and press Run 30 days; beat the return goal to earn stars and unlock the next stage. In the Weekly league, check tomorrow's regime and which assets have announcements, type an ETF name and a nickname, and list it. Returns build up from the next midnight (Korea time), and you can change the mix once a day.",
      ja: "各銘柄の横の−/+ボタンで比率を5%ずつ動かし、合計を100%にします。1銘柄は最大40%、銘柄数は3〜8つです。「ミッション10段階」では市況ブリーフィングを読んで構成を組み、「30日運用スタート」を押します。目標リターンを超えると星がもらえ、次のステージが開きます。「週間リーグ」では明日からの市況と発表予定の銘柄を確かめ、ETF名とニックネームを入れて上場します。翌日0時（韓国時間）からリターンが積み上がり、構成は1日1回変えられます。",
      zh: "用每个标的旁边的 −/+ 按钮以 5% 为一档调整权重，让合计等于 100%。单个标的最多 40%，持有 3~8 个。在“任务 10 关”里先读行情简报、配好组合，再点“开始运作 30 天”；超过目标收益率就能得星并解锁下一关。在“周联赛”里先看明天起的行情和有公告的标的，填好 ETF 名称和昵称后上市。从次日零点（韩国时间）起累计收益，组合每天可以改一次。",
      fr: "Utilisez les boutons −/+ à côté de chaque actif pour déplacer son poids par pas de 5 % jusqu'à un total de 100 %. Un actif pèse 40 % au maximum et vous en détenez 3 à 8. Dans 10 missions, lisez le briefing, composez le mélange et appuyez sur Lancer 30 jours ; dépassez l'objectif de rendement pour gagner des étoiles et débloquer le niveau suivant. Dans la Ligue hebdo, regardez le régime de demain et les actifs avec annonce, saisissez un nom d'ETF et un pseudo, puis cotez-le. Les rendements s'accumulent dès le minuit suivant (heure coréenne) et le mélange se change une fois par jour.",
      es: "Usa los botones −/+ junto a cada activo para mover su peso en pasos del 5 % hasta sumar 100 %. Un activo puede pesar como máximo el 40 % y llevas de 3 a 8. En 10 misiones, lee el informe, compón la mezcla y pulsa Operar 30 días; supera el objetivo de rentabilidad para ganar estrellas y desbloquear el siguiente nivel. En la Liga semanal, mira el régimen de mañana y qué activos tienen anuncios, escribe un nombre de ETF y un apodo, y sácalo a bolsa. La rentabilidad se acumula desde la siguiente medianoche (hora de Corea) y la mezcla se cambia una vez al día.",
    },
    faqs: [
      {
        q: { ko: "주간 리그 순위는 어떻게 매기나요?", en: "How is the weekly league ranked?", ja: "週間リーグの順位はどう決まりますか？", zh: "周联赛怎么排名？", fr: "Comment la ligue hebdo est-elle classée ?", es: "¿Cómo se clasifica la liga semanal?" },
        a: {
          ko: "월요일부터 일요일(한국 시간)까지 ETF가 운용된 날의 수익률을 복리로 곱한 누적 수익률 순이에요. 구성을 바꾸면 바꾼 비중의 0.1%가 비용으로 빠져요. 주중에 상장하면 상장 다음 날부터의 수익률만 반영돼요. 손대지 않은 ETF는 다음 주까지 한 번 그대로 이어지고, 그 뒤에는 다시 상장해야 해요.",
          en: "By the compounded return over the days the ETF was live from Monday to Sunday (Korea time). Changing the mix costs 0.1% of the weight you move. An ETF listed midweek only counts returns from the day after listing. An ETF you leave alone carries into the next week once; after that it has to be listed again.",
          ja: "月曜から日曜（韓国時間）まで、ETFが運用された日のリターンを複利で掛け合わせた累積リターンの順です。構成を変えると入れ替えた比率の0.1%が費用として引かれます。週の途中で上場した場合は上場翌日からのリターンだけが反映されます。手を付けなかったETFは翌週まで1回そのまま引き継がれ、その後は再上場が必要です。",
          zh: "按周一到周日（韩国时间）ETF 运作期间每天收益复利相乘得到的累计收益率排名。调整组合会扣除所调整权重的 0.1% 作为成本。周中上市的 ETF 只计算上市次日起的收益。没有改动的 ETF 会原样顺延到下一周一次，之后需要重新上市。",
          fr: "Selon le rendement composé des jours où l'ETF a été en ligne, du lundi au dimanche (heure coréenne). Changer le mélange coûte 0,1 % du poids déplacé. Un ETF coté en cours de semaine ne compte que les rendements à partir du lendemain. Un ETF laissé tel quel est reconduit une fois la semaine suivante ; ensuite il faut le coter à nouveau.",
          es: "Por la rentabilidad compuesta de los días en que el ETF estuvo en vivo, de lunes a domingo (hora de Corea). Cambiar la mezcla cuesta el 0,1 % del peso que mueves. Un ETF listado a mitad de semana solo cuenta la rentabilidad desde el día siguiente. Un ETF que no tocas pasa una vez a la semana siguiente; después hay que volver a listarlo.",
        },
      },
      {
        q: { ko: "시황 브리핑은 믿어도 되나요?", en: "Can the market briefing be trusted?", ja: "市況ブリーフィングは信じていいですか？", zh: "行情简报可信吗？", fr: "Peut-on se fier au briefing ?", es: "¿Se puede confiar en el informe de mercado?" },
        a: {
          ko: "브리핑은 그 기간에 어떤 종목이 유리한 쪽으로 기울어 있는지를 사실대로 알려 줘요. 다만 하루하루의 움직임에는 큰 우연이 섞여 있어서, 유리한 종목도 며칠씩 빠질 수 있어요. 미션은 30일이라 브리핑을 따르면 대체로 통하고, 리그는 한 주라 운의 몫이 더 커요. 내일 수익률은 서버만 아는 값으로 만들어져 누구도 미리 알 수 없어요.",
          en: "The briefing truthfully says which assets the period is tilted toward. Each single day still carries a lot of chance, so even a favoured asset can fall for days. Missions last 30 days, so following the briefing usually works; the league is one week, so luck weighs more. Tomorrow's returns are built from a value only the server holds, so nobody can know them early.",
          ja: "ブリーフィングは、その期間にどの銘柄が有利な方向へ傾いているかを正直に伝えます。ただし1日ごとの動きには大きな偶然が混ざるので、有利な銘柄でも数日下がることがあります。ミッションは30日なのでブリーフィングに従えばおおむね通用し、リーグは1週間なので運の比重が大きくなります。明日のリターンはサーバーだけが知る値から作られ、誰も先に知ることはできません。",
          zh: "简报会如实告诉你这段时间哪些标的更占优势。但每一天的走势里都有很大的偶然成分，占优的标的也可能连跌几天。任务是 30 天，照着简报配置大体有效；联赛只有一周，运气的成分更大。明天的收益由只有服务器知道的数值生成，谁都无法提前知道。",
          fr: "Le briefing dit honnêtement vers quels actifs la période penche. Chaque journée garde pourtant une grande part de hasard : même un actif favorisé peut baisser plusieurs jours. Les missions durent 30 jours, donc suivre le briefing marche le plus souvent ; la ligue dure une semaine, donc la chance pèse davantage. Les rendements de demain viennent d'une valeur connue du seul serveur : personne ne peut les connaître à l'avance.",
          es: "El informe dice con honestidad hacia qué activos se inclina el periodo. Aun así, cada día lleva mucho azar, y hasta un activo favorecido puede caer varios días. Las misiones duran 30 días, así que seguir el informe suele funcionar; la liga dura una semana, así que la suerte pesa más. La rentabilidad de mañana sale de un valor que solo conoce el servidor: nadie puede saberla antes.",
        },
      },
      {
        q: { ko: "돈이나 경품이 걸려 있나요? 실제 ETF인가요?", en: "Is there money or a prize? Are these real ETFs?", ja: "お金や景品はかかっていますか？実在のETFですか？", zh: "有钱或奖品吗？是真实的 ETF 吗？", fr: "Y a-t-il de l'argent ou un lot ? Sont-ce de vrais ETF ?", es: "¿Hay dinero o premios? ¿Son ETF reales?" },
        a: {
          ko: "아니에요. 수익률은 순위를 매기는 가상 숫자일 뿐 돈으로 바꿀 수 없고 경품도 없어요. 한빛반도체부터 가상 비트코인까지 12개 종목은 모두 지어낸 것이고, 시세는 게임 안의 시뮬레이션이라 실제 주식·채권·금·코인 가격과 무관해요. 투자 권유도 아니에요. 받는 정보는 닉네임과 ETF 이름뿐이에요.",
          en: "No. Returns are virtual numbers for the ranking, with no cash value and no prizes. All twelve assets, from Hanbit Semiconductor to Virtual Bitcoin, are invented, and the prices are a simulation inside the game with no link to real stock, bond, gold or coin prices. It is not investment advice. Only a nickname and an ETF name are collected.",
          ja: "いいえ。リターンは順位を決めるための仮想の数字で、換金できず景品もありません。ハンビット半導体から仮想ビットコインまで12銘柄はすべて架空で、相場はゲーム内のシミュレーションであり、実際の株・債券・金・コインの価格とは無関係です。投資の勧誘でもありません。受け取る情報はニックネームとETF名だけです。",
          zh: "没有。收益率只是用来排名的虚拟数字，不能兑换现金，也没有奖品。从韩光半导体到虚拟比特币，12 个标的全是虚构的，行情是游戏里的模拟，与真实的股票、债券、黄金、加密货币价格无关，也不构成投资建议。收集的信息只有昵称和 ETF 名称。",
          fr: "Non. Les rendements sont des chiffres virtuels pour le classement, sans valeur monétaire ni lots. Les douze actifs, de Hanbit Semi-conducteurs à Bitcoin virtuel, sont inventés, et les cours sont une simulation interne au jeu, sans lien avec les cours réels des actions, obligations, de l'or ou des cryptos. Ce n'est pas un conseil en investissement. Seuls un pseudo et un nom d'ETF sont collectés.",
          es: "No. La rentabilidad es un número virtual para la clasificación, sin valor en dinero ni premios. Los doce activos, de Hanbit Semiconductores a Bitcoin virtual, son inventados, y los precios son una simulación dentro del juego sin relación con precios reales de acciones, bonos, oro o cripto. No es asesoramiento de inversión. Solo se recogen un apodo y un nombre de ETF.",
        },
      },
      {
        q: { ko: "미션에서 별 3개는 어떻게 받나요?", en: "How do I get three stars in a mission?", ja: "ミッションで星3つを取るには？", zh: "任务里怎么拿三星？", fr: "Comment obtenir trois étoiles en mission ?", es: "¿Cómo consigo tres estrellas en una misión?" },
        a: {
          ko: "단계마다 별 1·2·3개 기준 수익률이 브리핑 아래에 적혀 있어요. 낙폭 제한이 있는 단계는 30일 중 한 번이라도 고점 대비 그만큼 넘게 빠지면 수익률이 높아도 실패예요. 운용이 끝나면 종목별 30일 수익률이 공개되니, 어떤 종목이 그 시황에서 강했는지 보고 비중을 다시 짜 보세요. 같은 단계의 시장은 매번 똑같아요.",
          en: "Each stage lists the return needed for one, two and three stars under its briefing. On stages with a drawdown cap, falling further than the cap from a peak at any point in the 30 days fails the run even with a high return. After a run each asset's 30-day return is revealed, so see which ones were strong in that regime and rebuild. A stage's market is the same every time.",
          ja: "各ステージのブリーフィングの下に、星1・2・3に必要なリターンが書かれています。下落幅の制限があるステージでは、30日のうち一度でも高値からそれ以上下がるとリターンが高くても失敗です。運用が終わると銘柄ごとの30日リターンが公開されるので、その市況で強かった銘柄を見て比率を組み直しましょう。同じステージの相場は毎回同じです。",
          zh: "每一关的简报下面都写着一星、二星、三星所需的收益率。有回撤上限的关卡，30 天里只要有一次从高点回落超过上限，即使收益率很高也算失败。运作结束后会公布每个标的的 30 天收益率，可以看看哪些标的在这种行情里更强，再重新配置。同一关的行情每次都一样。",
          fr: "Chaque niveau indique sous son briefing le rendement requis pour une, deux et trois étoiles. Dans les niveaux avec repli plafonné, reculer plus que le plafond depuis un sommet à un moment des 30 jours fait échouer la partie même avec un bon rendement. Après une partie, le rendement sur 30 jours de chaque actif est révélé : voyez lesquels étaient forts dans ce régime et recomposez. Le marché d'un niveau est toujours le même.",
          es: "Cada nivel indica bajo su informe la rentabilidad necesaria para una, dos y tres estrellas. En los niveles con caída máxima, caer más que el tope desde un máximo en cualquier momento de los 30 días hace fallar la partida aunque la rentabilidad sea alta. Tras cada partida se revela la rentabilidad a 30 días de cada activo: mira cuáles fueron fuertes en ese régimen y recompón. El mercado de un nivel es siempre el mismo.",
        },
      },
    ],
  },
};
