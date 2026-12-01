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
  "fund-tycoon": {
    origin: {
      ko: "화면을 눌러 숫자를 키우고, 번 것으로 자동 수익원을 사서 더 큰 숫자를 만드는 방치형 게임은 2010년대 초 웹 게임에서 시작해 하나의 장르가 됐어요. 투자회사 키우기는 그 재미를 자산운용사 이야기로 옮긴 OIYO 오리지널이에요. 60초마다 바뀌는 시장과 속보가 변주를 주고, 회사 이름과 부서는 모두 지어낸 것이라 실제 돈과는 아무 관계가 없어요.",
      en: "Idle games, where you tap to raise a number and spend it on things that raise the number for you, began as web games in the early 2010s and became a genre of their own. Fund Tycoon is an OIYO original that tells that story with an asset manager. A market that turns every 60 seconds and the odd news flash keep it moving, and every firm and desk is invented, with no link to real money.",
      ja: "画面を押して数字を増やし、稼いだ分で自動の収益源を買ってさらに大きな数字を作る放置ゲームは、2010年代初めのウェブゲームから始まり、ひとつのジャンルになりました。「運用会社そだて」はその楽しさを資産運用会社の物語に置き換えたOIYOオリジナルです。60秒ごとに変わる相場と速報が変化をつけ、会社名も部署もすべて架空で、実際のお金とは関係ありません。",
      zh: "点屏幕让数字变大，再用赚到的钱买自动赚钱的东西，让数字更大——放置游戏在 2010 年代初从网页游戏起步，后来成了一个独立类型。《投资公司养成》是把这种乐趣搬到资管公司故事里的 OIYO 原创作品。每 60 秒变化一次的市场和不时出现的快讯带来变化，公司和部门全是虚构的，与真钱无关。",
      fr: "Les jeux incrémentaux, où l'on touche l'écran pour faire grimper un nombre puis où l'on achète de quoi le faire grimper tout seul, sont nés comme jeux web au début des années 2010 et sont devenus un genre. Fund Tycoon est un jeu original OIYO qui raconte cette histoire avec une société de gestion. Un marché qui change toutes les 60 secondes et quelques flashs info rythment la partie ; société et desks sont inventés, sans lien avec de l'argent réel.",
      es: "Los juegos incrementales, en los que tocas para subir un número y lo gastas en cosas que lo suben por ti, nacieron como juegos web a principios de la década de 2010 y se convirtieron en un género. Fund Tycoon es un juego original de OIYO que cuenta esa historia con una gestora de fondos. Un mercado que cambia cada 60 segundos y alguna noticia de última hora le dan ritmo; la gestora y las mesas son inventadas, sin relación con dinero real.",
    },
    how: {
      ko: "큰 '거래 체결' 버튼을 눌러 첫 자금을 모으고, '부서'에서 인턴 리서치부터 사서 초당 수익을 만들어요. 부서는 살수록 값이 15%씩 오르고, 같은 부서를 10·25·50·100·150·200개 모으면 그 부서 수익이 2배가 돼요. 화면 위의 시장 표시가 강세장이면 수익이 1.5배, 약세장이면 줄어들어요. '속보!' 버튼이 뜨면 12초 안에 눌러 목돈을 받으세요. '업그레이드'에서 단말·헤지·야간 운용·속보 알림을 사면 더 빨라져요.",
      en: "Tap the big Make a trade button for your first cash, then buy Intern research under Desks to start earning every second. Each desk costs 15% more than the last, and owning 10, 25, 50, 100, 150 and 200 of one doubles that desk's income. When the market line at the top says bull, income is ×1.5; in a bear it drops. When the News flash button appears, tap it within 12 seconds for a lump sum. Upgrades for the terminal, hedging, the night desk and news alerts speed everything up.",
      ja: "大きな「約定する」ボタンを押して最初の資金をため、「部署」でインターン調査から買って毎秒の収益を作ります。部署は買うたびに15%ずつ高くなり、同じ部署を10・25・50・100・150・200個そろえるとその部署の収益が2倍になります。画面上の相場表示が強気なら収益1.5倍、弱気なら減ります。「速報！」ボタンが出たら12秒以内にタップしてまとまった収益を受け取りましょう。「アップグレード」で端末・ヘッジ・夜間運用・速報アラートを買うとさらに速くなります。",
      zh: "先点大大的“成交”按钮攒到第一笔资金，再在“部门”里从实习研究员买起，开始每秒赚钱。部门每买一个贵 15%，同一部门攒到 10、25、50、100、150、200 个时该部门收益翻倍。上方的市场显示为牛市时收益 1.5 倍，熊市时减少。出现“快讯！”按钮时在 12 秒内点击领取一大笔收益。在“升级”里购买交易终端、对冲、夜间运营和快讯提醒会更快。",
      fr: "Touchez le gros bouton Conclure une transaction pour vos premiers fonds, puis achetez Stagiaires analystes dans Desks pour gagner chaque seconde. Chaque desk coûte 15 % de plus que le précédent, et en posséder 10, 25, 50, 100, 150 et 200 double le revenu de ce desk. Quand la ligne de marché en haut indique haussier, le revenu est ×1,5 ; en marché baissier il diminue. Quand le bouton Flash info apparaît, touchez-le dans les 12 secondes pour une somme d'un coup. Les améliorations (terminal, couverture, desk de nuit, alertes info) accélèrent tout.",
      es: "Toca el gran botón Cerrar una operación para tu primer dinero y compra Becarios de análisis en Mesas para ganar cada segundo. Cada mesa cuesta un 15 % más que la anterior, y tener 10, 25, 50, 100, 150 y 200 de una duplica el ingreso de esa mesa. Cuando la línea de mercado de arriba dice alcista, el ingreso es ×1,5; en bajista disminuye. Cuando aparezca el botón de noticia de última hora, tócalo en 12 segundos para cobrar de golpe. Las mejoras de terminal, cobertura, mesa nocturna y alertas lo aceleran todo.",
    },
    faqs: [
      {
        q: { ko: "창을 닫아도 수익이 쌓이나요?", en: "Does income build up while the page is closed?", ja: "ページを閉じても収益はたまりますか？", zh: "关掉页面还会累积收益吗？", fr: "Les revenus s'accumulent-ils page fermée ?", es: "¿Se acumulan ingresos con la página cerrada?" },
        a: {
          ko: "네. 처음에는 자리를 비운 동안 수익의 25%를 최대 4시간까지 벌어요. '야간 운용' 업그레이드를 사면 50%·8시간, 75%·12시간, 100%·16시간으로 늘어나요. 다시 들어오면 그동안 번 금액을 알려 줘요. 진행 상황은 이 기기의 브라우저에만 저장되므로, 브라우저 데이터를 지우거나 다른 기기에서 열면 이어지지 않아요.",
          en: "Yes. At first you earn 25% of income for up to 4 hours while away. The Night desk upgrades raise that to 50% for 8 hours, 75% for 12 and 100% for 16. When you come back the game tells you what was earned. Progress is saved only in this device's browser, so clearing browser data or opening the game on another device starts fresh.",
          ja: "はい。最初は離れている間、収益の25%を最大4時間まで稼ぎます。「夜間運用」のアップグレードを買うと50%・8時間、75%・12時間、100%・16時間に伸びます。戻ってくるとその間に稼いだ額を知らせます。進行状況はこの端末のブラウザにだけ保存されるので、ブラウザのデータを消したり別の端末で開いたりすると引き継がれません。",
          zh: "会。一开始离开期间能赚取 25% 的收益，最长 4 小时。购买“夜间运营”升级后会提高到 50%·8 小时、75%·12 小时、100%·16 小时。回来时会告诉你这段时间赚了多少。进度只保存在这台设备的浏览器里，清除浏览器数据或换设备打开就不会延续。",
          fr: "Oui. Au début vous gagnez 25 % du revenu pendant 4 heures au plus en votre absence. Les améliorations Desk de nuit portent cela à 50 % sur 8 heures, 75 % sur 12 et 100 % sur 16. À votre retour, le jeu indique ce qui a été gagné. La progression n'est enregistrée que dans le navigateur de cet appareil : effacer ses données ou jouer sur un autre appareil repart de zéro.",
          es: "Sí. Al principio ganas el 25 % del ingreso durante 4 horas como máximo mientras no estás. Las mejoras de Mesa nocturna lo suben al 50 % durante 8 horas, 75 % durante 12 y 100 % durante 16. Al volver, el juego te dice cuánto se ganó. El progreso se guarda solo en el navegador de este dispositivo, así que borrar sus datos o abrir el juego en otro dispositivo empieza de cero.",
        },
      },
      {
        q: { ko: "재상장은 언제 하는 게 좋나요?", en: "When should I relist?", ja: "再上場はいつするのがいい？", zh: "什么时候重新上市比较好？", fr: "Quand faut-il réintroduire en bourse ?", es: "¿Cuándo conviene volver a salir a bolsa?" },
        a: {
          ko: "재상장은 10단계부터 할 수 있고, 지금 회사가 번 금액이 클수록 평판을 많이 받아요. 평판 1마다 모든 수익이 2%씩 영구히 늘어나요. 재상장하면 자금·부서·업그레이드는 사라지고 평판과 누적 수익 기록만 남아요. 다음 단계까지 너무 오래 걸린다고 느껴질 때 하면 다시 올라오는 속도가 훨씬 빨라져요. 버튼은 두 번 눌러야 진행돼요.",
          en: "You can relist from stage 10, and the more the current firm has earned, the more reputation you get. Each reputation point raises all income by 2% for good. Relisting wipes cash, desks and upgrades and keeps only reputation and your lifetime totals. Do it when the next stage starts to feel too far away: the climb back is much faster. The button needs two taps.",
          ja: "再上場はステージ10からでき、いまの会社が稼いだ額が大きいほど評判を多くもらえます。評判1ごとにすべての収益が2%ずつ永久に増えます。再上場すると資金・部署・アップグレードは消え、評判と累計の記録だけが残ります。次のステージまでが遠すぎると感じたときに行うと、登り直す速さがぐっと上がります。ボタンは2回押して実行します。",
          zh: "从第 10 阶段起可以重新上市，当前公司赚得越多，获得的声望越多。每点声望让所有收益永久增加 2%。重新上市后资金、部门和升级都会清空，只留下声望和累计记录。当你觉得离下一阶段太远时去做，重新爬升会快得多。按钮要点两次才会执行。",
          fr: "La réintroduction est possible dès le niveau 10, et plus la société actuelle a gagné, plus vous obtenez de réputation. Chaque point augmente tous les revenus de 2 % pour de bon. Réintroduire efface trésorerie, desks et améliorations et ne garde que la réputation et les totaux cumulés. Faites-le quand le niveau suivant paraît trop loin : la remontée est bien plus rapide. Le bouton demande deux pressions.",
          es: "Puedes volver a salir a bolsa desde el nivel 10, y cuanto más haya ganado la gestora actual, más reputación recibes. Cada punto sube todos los ingresos un 2 % para siempre. Al hacerlo se borran caja, mesas y mejoras, y solo quedan la reputación y los totales acumulados. Hazlo cuando el siguiente nivel empiece a parecer demasiado lejos: la subida de vuelta es mucho más rápida. El botón pide dos toques.",
        },
      },
      {
        q: { ko: "실제 돈이 드나요? 투자 공부가 되나요?", en: "Does it cost real money? Does it teach investing?", ja: "実際のお金はかかりますか？投資の勉強になりますか？", zh: "要花真钱吗？能学到投资吗？", fr: "Faut-il de l'argent réel ? Apprend-on à investir ?", es: "¿Cuesta dinero real? ¿Enseña a invertir?" },
        a: {
          ko: "돈이 전혀 들지 않고, 결제·광고 보상·경품도 없어요. 게임 속 금액은 숫자를 키우는 재미를 위한 가상 머니예요. 강세장·약세장·헤지 같은 말이 나오지만 실제 시장이나 실제 회사를 흉내 낸 것이 아니고, 투자 방법을 알려 주는 게임도 아니에요. 가볍게 숫자가 불어나는 재미로 즐겨 주세요.",
          en: "It costs nothing: no purchases, no rewarded ads, no prizes. The amounts are play money that exists for the fun of watching a number grow. Words like bull market, bear market and hedging appear, but the game does not model a real market or a real company and does not teach how to invest. Enjoy it for the growing numbers.",
          ja: "お金は一切かからず、課金・広告報酬・景品もありません。ゲーム内の金額は数字を増やす楽しさのための仮想マネーです。強気相場・弱気相場・ヘッジといった言葉は出ますが、実際の市場や会社を再現したものではなく、投資の方法を教えるゲームでもありません。数字が増える楽しさを気軽に味わってください。",
          zh: "完全不花钱，没有内购、没有看广告领奖励，也没有奖品。游戏里的金额只是为了享受数字变大的乐趣的虚拟货币。虽然会出现牛市、熊市、对冲这些词，但并没有模拟真实市场或真实公司，也不是教人投资的游戏。请轻松享受数字增长的乐趣。",
          fr: "Cela ne coûte rien : pas d'achats, pas de publicités récompensées, pas de lots. Les montants sont de l'argent fictif, là pour le plaisir de voir un nombre grandir. On y croise des mots comme marché haussier, baissier ou couverture, mais le jeu ne reproduit ni un vrai marché ni une vraie société et n'apprend pas à investir. Profitez simplement des nombres qui montent.",
          es: "No cuesta nada: sin compras, sin anuncios con recompensa, sin premios. Las cantidades son dinero ficticio para disfrutar viendo crecer un número. Aparecen palabras como mercado alcista, bajista o cobertura, pero el juego no reproduce un mercado ni una empresa reales y no enseña a invertir. Disfrútalo por los números que crecen.",
        },
      },
    ],
  },
  "market-lounge": {
    origin: {
      ko: "증권사 객장이나 투자 동호회 모임방처럼, 같은 취미를 가진 사람들이 모여 서로의 성적을 구경하는 공간은 오래전부터 있었어요. 투자 클럽 라운지는 OIYO의 네 가지 가상 투자 게임(롱숏 아레나, 내일 장 예측, 나만의 ETF 만들기, 투자회사 키우기)을 한곳에 모은 OIYO 오리지널 클럽하우스예요. 모든 종목과 시세는 지어낸 것이고 실제 돈과는 관계가 없어요.",
      en: "Brokerage floors and investment club rooms have long been places where people with the same hobby gather and look at each other's results. Market Lounge is an OIYO original clubhouse that brings together OIYO's four play-money market games: Long Short Arena, Market Oracle, ETF Forge and Fund Tycoon. Every asset and price is invented and has no link to real money.",
      ja: "証券会社の店頭や投資サークルの部屋のように、同じ趣味の人が集まってお互いの成績を眺める場所は昔からありました。投資クラブラウンジは、OIYOの4つの仮想投資ゲーム（ロングショート・アリーナ、あしたの相場予想、じぶんETFづくり、運用会社そだて）をひとつに集めたOIYOオリジナルのクラブハウスです。銘柄も相場もすべて架空で、実際のお金とは関係ありません。",
      zh: "像证券营业厅或投资社团的活动室那样，同好聚在一起互相看成绩的地方由来已久。投资俱乐部休息室是 OIYO 原创的会所，把 OIYO 的四款虚拟投资游戏（多空竞技场、明日行情预测、打造我的ETF、投资公司养成）聚在一处。所有标的和行情都是虚构的，与真钱无关。",
      fr: "Les salles de courtage et les clubs d'investissement ont toujours été des lieux où l'on se retrouve entre passionnés pour comparer ses résultats. Market Lounge est un club-house original OIYO qui réunit les quatre jeux de marché à argent fictif d'OIYO : Long Short Arena, Oracle du marché, Atelier ETF et Fund Tycoon. Tous les actifs et les cours sont inventés et sans lien avec de l'argent réel.",
      es: "Las salas de bolsa y los clubes de inversión siempre han sido lugares donde la gente con la misma afición se reúne y compara resultados. Market Lounge es un club original de OIYO que reúne los cuatro juegos de mercado con dinero ficticio de OIYO: Long Short Arena, Oráculo del mercado, Taller de ETF y Fund Tycoon. Todos los activos y precios son inventados y no tienen relación con dinero real.",
    },
    how: {
      ko: "맨 위 회원 카드에 내 등급과 점수가 보여요. 점수는 이 기기에서 네 게임을 한 기록으로 계산돼요. 롱숏 아레나와 내일 장 예측은 참가할 때마다, 이기면 더 많이 쌓이고, ETF 미션 별 하나마다 25점, 운용사 단계가 하나 오를 때마다 15점, 라운지에 연속으로 들른 날마다 10점(최대 30일)이에요. 10단계 등급은 0점에서 시작해 3,200점에서 가장 높은 등급이 돼요. 아래 네 개의 테이블에서는 각 게임의 오늘·이번 주 상위 5명과 어제 시세 예측에서 다수가 맞았는지를 볼 수 있고, '입장' 버튼으로 바로 게임에 들어가요.",
      en: "The member card at the top shows your tier and points. Points are worked out from what you have done in the four games on this device. Long Short Arena and Market Oracle add points for every entry and more for a win, each ETF mission star is 25 points, each Fund Tycoon stage climbed is 15 points, and each day in a row you visit the lounge is 10 points (up to 30 days). The ten tiers start at 0 points and the top tier opens at 3,200. The four tables below show each game's top five for today and this week, plus whether the crowd called yesterday's moves, and the Enter button takes you straight into a game.",
      ja: "いちばん上の会員カードにランクとポイントが出ます。ポイントはこの端末で4つのゲームを遊んだ記録から計算します。ロングショート・アリーナとあしたの相場予想は参加するたびに、勝てばさらに多く加算され、ETFミッションの星1つで25点、運用会社のステージが1つ上がるごとに15点、ラウンジに連続で来た日ごとに10点（最大30日）です。10段階のランクは0点から始まり、3,200点で最高ランクになります。下の4つのテーブルでは各ゲームの今日・今週の上位5人と、昨日の予想でみんなが当たったかを見られ、「入場」ボタンですぐゲームに入れます。",
      zh: "最上方的会员卡显示你的等级和积分。积分根据你在这台设备上玩四款游戏的记录计算。多空竞技场和明日行情预测每次参加都加分，获胜加得更多；ETF 任务每颗星 25 分，资管公司每升一阶段 15 分，连续来休息室的每一天 10 分（最多 30 天）。十级会员从 0 分开始，3,200 分达到最高级。下面四张桌子可以看到各游戏今天和本周的前五名，以及昨天的预测中多数人是否猜对，点“入场”即可直接进入游戏。",
      fr: "La carte de membre en haut affiche votre rang et vos points. Les points sont calculés à partir de ce que vous avez fait dans les quatre jeux sur cet appareil. Long Short Arena et Oracle du marché rapportent des points à chaque participation et davantage en cas de victoire, chaque étoile de mission ETF vaut 25 points, chaque niveau gravi dans Fund Tycoon 15 points, et chaque jour de visite consécutif 10 points (30 jours au plus). Les dix rangs commencent à 0 point et le plus haut s'ouvre à 3 200. Les quatre tables montrent le top cinq du jour et de la semaine de chaque jeu, et si la foule avait vu juste hier ; le bouton Entrer mène directement au jeu.",
      es: "La tarjeta de socio de arriba muestra tu rango y tus puntos. Los puntos se calculan con lo que has hecho en los cuatro juegos en este dispositivo. Long Short Arena y Oráculo del mercado suman puntos por cada participación y más por ganar, cada estrella de misión ETF vale 25 puntos, cada nivel subido en Fund Tycoon 15 puntos y cada día seguido que visitas el club 10 puntos (hasta 30 días). Los diez rangos empiezan en 0 puntos y el más alto se abre con 3.200. Las cuatro mesas muestran los cinco mejores de hoy y de la semana de cada juego y si la mayoría acertó ayer; el botón Entrar te lleva directo al juego.",
    },
    faqs: [
      {
        q: { ko: "등급이 오르면 무엇을 받나요?", en: "What do I get for a higher tier?", ja: "ランクが上がると何がもらえますか？", zh: "等级提升能得到什么？", fr: "Que rapporte un rang plus élevé ?", es: "¿Qué recibo por un rango más alto?" },
        a: {
          ko: "받는 것은 없어요. 등급은 네 게임을 얼마나 즐겼는지 보여 주는 표시일 뿐이고, 경품·현금·포인트 교환이 전혀 없어요. 결제도 없고 광고를 보면 점수를 주는 일도 없어요.",
          en: "Nothing. A tier is only a marker of how much you have played the four games. There are no prizes, no cash and nothing to redeem, no purchases and no points for watching ads.",
          ja: "何ももらえません。ランクは4つのゲームをどれだけ楽しんだかを示す目印で、景品・現金・ポイント交換は一切ありません。課金も、広告を見るとポイントがもらえる仕組みもありません。",
          zh: "什么都没有。等级只是显示你玩了多少这四款游戏的标记，没有奖品、现金，也不能兑换任何东西；没有内购，也没有看广告得积分。",
          fr: "Rien. Un rang indique seulement combien vous avez joué aux quatre jeux. Il n'y a ni lots, ni argent, ni échange de points, ni achats, ni points contre des publicités.",
          es: "Nada. El rango solo indica cuánto has jugado a los cuatro juegos. No hay premios, dinero ni canjes, ni compras, ni puntos por ver anuncios.",
        },
      },
      {
        q: { ko: "다른 기기에서 열면 점수가 왜 0인가요?", en: "Why are my points zero on another device?", ja: "別の端末で開くとポイントが0なのはなぜ？", zh: "为什么换设备后积分是 0？", fr: "Pourquoi mes points sont-ils à zéro sur un autre appareil ?", es: "¿Por qué mis puntos están a cero en otro dispositivo?" },
        a: {
          ko: "회원 점수는 서버가 아니라 이 기기의 브라우저에 저장된 게임 기록으로 계산해요. 가입이나 로그인이 없고 닉네임 말고는 아무 정보도 모으지 않기 때문이에요. 그래서 브라우저 데이터를 지우거나 다른 기기에서 열면 처음부터 시작해요. 공개 순위표의 기록은 그대로 남아 있어요.",
          en: "Membership points are worked out from the game records saved in this device's browser, not on a server. There is no sign-up or login and nothing is collected except a nickname. So clearing browser data or opening the lounge on another device starts from zero. Your entries on the public boards stay where they are.",
          ja: "会員ポイントはサーバーではなく、この端末のブラウザに保存されたゲーム記録から計算します。登録やログインがなく、ニックネーム以外の情報を集めないためです。そのためブラウザのデータを消したり別の端末で開くと最初からになります。公開ランキングの記録はそのまま残ります。",
          zh: "会员积分不是在服务器上，而是根据保存在这台设备浏览器里的游戏记录计算的。因为没有注册和登录，除了昵称不收集任何信息。所以清除浏览器数据或换设备打开会从头开始。公开排行榜上的记录仍然保留。",
          fr: "Les points de membre sont calculés à partir des résultats enregistrés dans le navigateur de cet appareil, pas sur un serveur. Il n'y a ni inscription ni connexion, et rien n'est collecté hormis un pseudo. Effacer les données du navigateur ou ouvrir le lounge ailleurs repart donc de zéro. Vos lignes dans les classements publics restent en place.",
          es: "Los puntos de socio se calculan con los registros guardados en el navegador de este dispositivo, no en un servidor. No hay registro ni inicio de sesión y solo se recoge un apodo. Por eso, borrar los datos del navegador o abrir el club en otro dispositivo empieza de cero. Tus entradas en las clasificaciones públicas siguen ahí.",
        },
      },
      {
        q: { ko: "여기 순위를 보고 실제 투자를 해도 되나요?", en: "Can I use these boards for real investing?", ja: "ここのランキングを実際の投資に使えますか？", zh: "可以参考这里的排行做真实投资吗？", fr: "Puis-je m'appuyer sur ces classements pour investir ?", es: "¿Puedo usar estas clasificaciones para invertir de verdad?" },
        a: {
          ko: "안 돼요. 라운지에 나오는 종목, 시세, 수익률은 모두 게임을 위해 만든 가상의 숫자예요. 실제 시장과 관계가 없고 투자 권유나 조언이 아니에요. '다수가 맞혔다'는 표시도 게임 속 가상 시세에 대한 이야기일 뿐이에요.",
          en: "No. Every asset, price and return in the lounge is an invented number made for the games. None of it relates to real markets and none of it is investment advice. The line about whether the crowd was right is about the games' made-up prices only.",
          ja: "使えません。ラウンジに出る銘柄・相場・収益率はすべてゲームのために作った架空の数字です。実際の市場とは関係がなく、投資の勧誘や助言ではありません。「多数派が当たった」という表示も、ゲーム内の架空の相場についての話です。",
          zh: "不可以。休息室里出现的标的、行情和收益率都是为游戏编造的虚拟数字，与真实市场无关，也不是投资建议。“多数人猜对了”的提示说的也只是游戏里的虚拟行情。",
          fr: "Non. Tous les actifs, cours et rendements du lounge sont des chiffres inventés pour les jeux. Rien de tout cela ne concerne les marchés réels ni ne constitue un conseil en investissement. La ligne indiquant si la foule avait raison ne parle que des cours fictifs des jeux.",
          es: "No. Todos los activos, precios y rentabilidades del club son números inventados para los juegos. Nada de ello tiene relación con los mercados reales ni es asesoramiento de inversión. La línea sobre si la mayoría acertó habla solo de los precios ficticios de los juegos.",
        },
      },
    ],
  },
};
