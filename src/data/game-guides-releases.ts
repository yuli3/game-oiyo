// 2026-11-30 기존 게임 점검: PrototypeGameShell로 도는 OIYO 오리지널 8종은 가이드가 없어
// 본문이 50~60단어뿐이었다. 규칙과 수치는 public/prototypes/*의 엔진·UI 문구에서 옮겼다.
import type { GameGuide } from "./game-guides";

export const RELEASE_GUIDES: Record<string, GameGuide> = {
  "one-room-spaceship": {
    origin: {
      ko: "한 칸짜리 우주선은 OIYO가 2026년에 만든 생존 관리 게임이에요. 좁은 선실 하나에서 산소·냉각·전력·엔진 네 계통을 두 사람이 나눠 맡는다는 생각에서 출발했어요. 2026년 12월에 캔버스 게임으로 다시 만들면서 단계와 오늘의 항해를 더했어요.",
      en: "One-Room Spaceship is an OIYO original survival management game from 2026. It started from one idea: two people share a single cramped cabin and split four systems, oxygen, cooling, power and the engine. In December 2026 it was rebuilt as a canvas game with stages and a daily voyage.",
      ja: "ワンルーム宇宙船は、OIYOが2026年に作ったサバイバル管理ゲームです。狭い船室一つで酸素・冷却・電力・エンジンの四系統を二人で分担する、という発想から生まれました。2026年12月にキャンバスゲームとして作り直し、ステージと今日の航海を加えました。",
      zh: "单舱飞船是 OIYO 在2026年制作的生存管理游戏，灵感来自两个人在一间狭小舱室里分管氧气、冷却、电力、引擎四套系统。2026年12月改制为画布游戏，加入了关卡和今日航行。",
      fr: "Vaisseau une pièce est un jeu de survie et de gestion créé par OIYO en 2026, autour d'une idée : deux personnes partagent une seule cabine et quatre systèmes, oxygène, refroidissement, énergie et moteur. En décembre 2026, il a été refait en jeu sur canvas, avec des niveaux et un voyage du jour.",
      es: "Nave de una habitación es un juego de supervivencia y gestión creado por OIYO en 2026, con una idea: dos personas comparten una sola cabina y cuatro sistemas, oxígeno, refrigeración, energía y motor. En diciembre de 2026 se rehízo como juego en canvas, con niveles y un viaje del día.",
    },
    how: {
      ko: "콘솔을 탭하거나 1–4를 누르면 선장이 그 자리로 가요. 승무원은 컴퓨터가 맡고, 2인을 켜면 다른 사람이 Q·W·E·R로 움직여요. 사람이 없는 계통은 박자마다 나빠지고, 엔진에 사람이 있어야 항로가 빨리 늘어요. 정해진 박자 안에 목표 항로를 가면 집에 와요. 3장 12단계와 날마다 바뀌는 오늘의 항해가 있어요.",
      en: "Tap a console or press 1–4 to send the captain there. The computer runs the crew; turn on Duo and a second player moves it with Q, W, E, R. Every system nobody tends gets worse each beat, and the route only grows quickly with someone at the engine. Reach the target route within the beat limit to get home. There are 12 stages in 3 chapters and a new daily voyage every day.",
      ja: "コンソールをタップするか1–4を押すと船長がその席へ移ります。乗組員はコンピューターが動かし、二人をオンにするともう一人がQ・W・E・Rで動かします。誰もいない系統は拍ごとに悪くなり、エンジンに人がいないと航路はなかなか伸びません。決められた拍数のうちに目標の航路に届けば帰還です。3章12ステージと、毎日変わる今日の航海があります。",
      zh: "点按控制台或按1–4，船长就会去那里。船员由电脑控制；开启双人后，另一位玩家用Q、W、E、R指挥船员。没人照看的系统每拍都会变差，引擎有人时航程才增长得快。在限定拍数内达到目标航程即可回家。共有3章12关，另有每天更换的今日航行。",
      fr: "Touchez une console ou appuyez sur 1–4 pour y envoyer le capitaine. L'ordinateur dirige l'équipier ; avec Duo, un second joueur le déplace avec Q, W, E, R. Chaque système laissé seul se dégrade à chaque temps, et la route n'avance vite qu'avec quelqu'un au moteur. Atteignez la route visée avant la limite de temps pour rentrer. 12 niveaux en 3 chapitres et un voyage du jour, nouveau chaque jour.",
      es: "Toca una consola o pulsa 1–4 para enviar allí al capitán. El ordenador dirige al tripulante; con Dúo, otra persona lo mueve con Q, W, E, R. Cada sistema sin atender empeora en cada tiempo, y la ruta solo avanza rápido con alguien en el motor. Alcanza la ruta objetivo antes del límite de tiempos para volver a casa. Hay 12 niveles en 3 capítulos y un viaje nuevo cada día.",
    },
    rules: {
      ko: ["선장과 승무원은 같은 콘솔에 설 수 없어요. 선장이 맡으면 승무원보다 훨씬 빨리 회복돼요.", "산소나 전력이 0이 되거나 열이 100이 되면 배를 잃어요. 빨간 선을 넘지 않으면 별을 하나 더 받아요.", "경보가 뜬 콘솔은 붉게 깜빡이며 숫자가 줄어요. 숫자가 0이 되는 순간 선장이 그 자리에 있어야 막을 수 있고, 놓치면 큰 손상을 입어요.", "엔진을 돌리면 선실이 데워지고 전력이 줄어요. 2장부터는 이온 폭풍이 선실을 더 빨리 데우고, 3장에는 승무원이 잠드는 야간 당직이 있어요."],
      en: ["The captain and the crew cannot share a console. The captain restores a system much faster than the crew.", "Oxygen or power at 0, or heat at 100, loses the ship. Never crossing a red line earns an extra star.", "A console with an alarm flashes red and counts down. Only the captain standing there as it hits 0 handles it; a missed alarm does heavy damage.", "A running engine heats the cabin and drains power. From chapter 2 ion storms heat the cabin faster, and chapter 3 has night shifts when the crew sleeps."],
      ja: ["船長と乗組員は同じコンソールに立てません。船長が担当すると乗組員よりずっと早く回復します。", "酸素か電力が0になるか、熱が100になると船を失います。赤い線を一度も越えなければ星が一つ増えます。", "警報のコンソールは赤く点滅し、数字が減ります。0になる瞬間に船長がそこにいれば防げ、逃すと大きな損傷を受けます。", "エンジンを動かすと船室が熱くなり電力が減ります。第2章からはイオン嵐で船室が早く熱くなり、第3章には乗組員が眠る夜間当直があります。"],
      zh: ["船长和船员不能站在同一个控制台。船长恢复系统比船员快得多。", "氧气或电力降到0、或热量达到100，飞船就会失事。从未越过红线可多得一颗星。", "有警报的控制台会闪红并倒数。只有倒数归零那一刻船长在场才能排除，错过会造成严重损伤。", "引擎运转会让舱内升温并消耗电力。从第2章起离子风暴让舱内升温更快，第3章有船员睡着的夜班。"],
      fr: ["Le capitaine et l'équipier ne peuvent pas partager une console. Le capitaine rétablit un système bien plus vite que l'équipier.", "Oxygène ou énergie à 0, ou chaleur à 100, et le vaisseau est perdu. Ne jamais franchir de ligne rouge rapporte une étoile de plus.", "Une console en alarme clignote en rouge avec un compte à rebours. Seul le capitaine présent quand il atteint 0 la règle ; une alarme manquée cause de gros dégâts.", "Un moteur allumé chauffe la cabine et consomme de l'énergie. Dès le chapitre 2, les tempêtes ioniques chauffent plus vite, et le chapitre 3 a des quarts de nuit où l'équipier dort."],
      es: ["El capitán y el tripulante no pueden compartir consola. El capitán recupera un sistema mucho más rápido que el tripulante.", "Oxígeno o energía en 0, o calor en 100, y la nave se pierde. No cruzar nunca una línea roja da una estrella más.", "Una consola con alarma parpadea en rojo y cuenta atrás. Solo la controla el capitán que esté allí cuando llegue a 0; una alarma perdida causa daños graves.", "Un motor encendido calienta la cabina y gasta energía. Desde el capítulo 2 las tormentas iónicas calientan más rápido, y el capítulo 3 tiene turnos de noche en los que el tripulante duerme."],
    },
    faqs: [
      {
        q: { ko: "둘이서 한 기기로 할 수 있나요?", en: "Can two people play on one device?", ja: "二人で一台で遊べますか？", zh: "两个人能用一台设备玩吗？", fr: "Peut-on jouer à deux sur un appareil ?", es: "¿Pueden jugar dos en un dispositivo?" },
        a: { ko: "네. 보드 아래 ‘2인’을 켜면 한 사람은 콘솔이나 1–4로 선장을, 다른 사람은 Q·W·E·R이나 아래 버튼으로 승무원을 움직여요. 혼자 할 때는 컴퓨터가 가장 위험한 계통으로 승무원을 보내요. ‘나눠 보기’를 켜면 선장 화면에는 냉각·전력이, 승무원 화면에는 산소·항로가 가려져서 서로 수치를 말로 알려 줘야 해요.", en: "Yes. Turn on Duo below the board: one player moves the captain with the consoles or 1–4, the other moves the crew with Q, W, E, R or the buttons below. Alone, the computer sends the crew to the system most at risk. With Split view on, the captain's view hides cooling and power and the crew's view hides oxygen and the route, so you call the numbers out to each other.", ja: "はい。盤面の下の「二人」をオンにすると、一人はコンソールか1–4で船長を、もう一人はQ・W・E・Rか下のボタンで乗組員を動かします。一人のときはコンピューターが最も危ない系統へ乗組員を送ります。「分けて表示」をオンにすると、船長の画面では冷却と電力が、乗組員の画面では酸素と航路が隠れるので、数値を声で伝え合います。", zh: "可以。开启画面下方的“双人”后，一人用控制台或1–4指挥船长，另一人用Q、W、E、R或下方按钮指挥船员。单人时电脑会把船员派到最危险的系统。打开“分屏查看”后，船长画面隐藏冷却和电力，船员画面隐藏氧气和航程，需要互相口头报数。", fr: "Oui. Activez Duo sous le plateau : l'un dirige le capitaine avec les consoles ou 1–4, l'autre l'équipier avec Q, W, E, R ou les boutons du bas. En solo, l'ordinateur envoie l'équipier au système le plus menacé. Avec la Vue partagée, l'écran du capitaine masque le refroidissement et l'énergie, celui de l'équipier l'oxygène et la route : annoncez-vous les valeurs à voix haute.", es: "Sí. Activa Dúo bajo el tablero: una persona mueve al capitán con las consolas o 1–4 y la otra al tripulante con Q, W, E, R o los botones de abajo. En solitario, el ordenador envía al tripulante al sistema en más peligro. Con la Vista dividida, la vista del capitán oculta la refrigeración y la energía, y la del tripulante el oxígeno y la ruta, así que os decís los valores en voz alta." },
      },
      {
        q: { ko: "경보가 해결되지 않아요.", en: "Why didn't the alarm clear?", ja: "警報が解決しません。", zh: "为什么警报没有排除？", fr: "Pourquoi l'alarme n'est-elle pas réglée ?", es: "¿Por qué no se controló la alarma?" },
        a: { ko: "잠깐 들렀다 떠나거나 승무원을 보내면 막을 수 없어요. 숫자가 0이 되는 순간 선장이 그 콘솔에 있어야 해요. 미리 가서 기다려도 돼요.", en: "A brief visit or sending the crew does not count. The captain has to be at that console the moment the count reaches 0. Getting there early and waiting is fine.", ja: "一度寄って離れたり乗組員を送ったりしても防げません。数字が0になる瞬間に船長がそのコンソールにいる必要があります。早めに行って待っても大丈夫です。", zh: "短暂停留或派船员去都不算。倒数归零那一刻船长必须在该控制台，可以提前过去等着。", fr: "Un passage bref ou l'équipier ne suffisent pas. Le capitaine doit être à cette console au moment où le compte atteint 0. Arriver tôt et attendre fonctionne.", es: "Una visita breve o mandar al tripulante no cuenta. El capitán debe estar en esa consola cuando la cuenta llega a 0. Llegar antes y esperar sirve." },
      },
      {
        q: { ko: "새로고침하면 비행이 사라지나요?", en: "Does a refresh lose my flight?", ja: "再読み込みすると飛行は消えますか？", zh: "刷新会丢失正在进行的飞行吗？", fr: "Un rechargement efface-t-il le vol ?", es: "¿Recargar la página borra el vuelo?" },
        a: { ko: "아니요. 하던 비행은 박자마다 저장되고, 다시 열면 멈춘 상태로 이어져요. 단계별 별과 최고 점수, 소리 설정도 저장돼요.", en: "No. A flight in progress is saved every beat and comes back paused when you return. Stars, best scores and the sound setting are saved too.", ja: "いいえ。途中の飛行は拍ごとに保存され、開き直すと一時停止の状態で続きます。ステージごとの星と最高スコア、音の設定も保存されます。", zh: "不会。进行中的飞行每拍都会保存，重新打开后以暂停状态继续。每关的星数、最佳得分和声音设置也会保存。", fr: "Non. Un vol en cours est enregistré à chaque temps et reprend en pause à votre retour. Étoiles, records et réglage du son sont gardés aussi.", es: "No. El vuelo en curso se guarda en cada tiempo y vuelve en pausa al regresar. También se guardan las estrellas, los récords y el ajuste de sonido." },
      },
    ],
  },
  "rumor-network": {
    origin: {
      ko: "소문 네트워크는 OIYO가 2026년에 만든 정보 퍼즐입니다. 말이 사람을 거칠 때마다 조금씩 바뀌는 ‘전화 놀이’를 경로 고르기 퍼즐로 바꿨습니다. 등등 축제는 가상의 행사입니다.",
      en: "Rumor Network is an OIYO original information puzzle from 2026. It turns the telephone game, where a message shifts a little with every person, into a route-picking puzzle. The lantern festival is fictional.",
      ja: "うわさネットワークは、OIYOが2026年に作った情報パズルです。人を通るたびに少しずつ変わる伝言ゲームを、経路選びのパズルにしました。灯籠祭りは架空の行事です。",
      zh: "传言网络是 OIYO 在2026年制作的信息谜题，把消息每经一人就略有改变的“传话游戏”变成了选择路线的谜题。灯会是虚构的活动。",
      fr: "Réseau de rumeurs est un puzzle d'information créé par OIYO en 2026. Il transforme le téléphone arabe, où un message change à chaque personne, en choix d'itinéraire. La fête des lanternes est fictive.",
      es: "Red de rumores es un puzzle de información creado por OIYO en 2026. Convierte el teléfono descompuesto, donde el mensaje cambia en cada persona, en un puzzle de rutas. El festival de faroles es ficticio.",
    },
    how: {
      ko: "등불 축제 공지(수량·시간·장소)를 주최자에게서 마을 전령까지 원래대로 전하는 것이 목표예요. 빛나는 등불을 눌러 다음 사람에게 넘기면 그 사람의 버릇대로 공지가 바뀌어요. 바뀐 칸을 누르면 원문을 확인해 고칠 수 있지만 횟수가 정해져 있어요. 15단계와 날마다 바뀌는 오늘의 소문이 있어요.",
      en: "Get the lantern festival notice, with its quantity, time and place, from the host to the town crier intact. Tap a glowing lantern to pass it on; that person changes it by habit. Tap a changed fact to check the original, but checks are limited. There are 15 stages and a new daily network every day.",
      ja: "灯籠祭りのお知らせ(数・時間・場所)を主催者から町の触れ役まで元のまま届けるのが目標です。光る灯籠を押して次の人に渡すと、その人の癖で内容が変わります。変わった項目を押すと原文を確認して直せますが、回数は限られています。15ステージと毎日変わる今日のうわさがあります。",
      zh: "目标是把灯会通知（数量、时间、地点）从主办方原样送到镇上报信人。点按发光的灯笼传给下一个人，消息会按其习惯改变。点按变化的内容可核对原文并修正，但次数有限。共有15关，另有每天更换的今日传言。",
      fr: "Faites passer l'avis de la fête (quantité, heure, lieu) de l'hôte au crieur public sans déformation. Touchez une lanterne allumée pour le transmettre ; chaque personne le modifie selon son habitude. Touchez un fait changé pour vérifier l'original, en nombre limité. 15 niveaux et un réseau du jour, nouveau chaque jour.",
      es: "Lleva el aviso del festival (cantidad, hora y lugar) del organizador al pregonero sin cambios. Toca un farol encendido para pasarlo; cada persona lo cambia según su costumbre. Toca un dato cambiado para consultar el original, con consultas limitadas. Hay 15 niveles y una red nueva cada día.",
    },
    rules: {
      ko: ["사람마다 버릇이 정해져 있고 이름이 곧 버릇이에요. 허풍쟁이는 수량을 10배로, 급한 배달원은 장소를 빼먹고, 몽상가는 해 질 무렵과 정오를 바꾸고, 수다쟁이는 수량과 시간을 함께 바꿔요. 서기는 그대로 전해요.", "편집자는 수량을, 항구 안내원은 장소를 원래대로 고쳐 줘요. 몽상가를 두 번 지나면 시간이 원래대로 돌아와요.", "1장에서는 어디서나 원문을 확인할 수 있지만, 2장부터는 게시판이 있는 사람에게서만 확인할 수 있어요.", "원문 확인을 덜 쓰고 더 짧은 경로로 가면 별을 더 받아요. 건너뛰는 밧줄은 한 줄을 건너뛰어요."],
      en: ["Every person has a fixed habit, and their name says it: the Boaster inflates the count ×10, the Hurrier drops the place, the Dreamer swaps dusk and noon, the Gossip does both to count and time. The Clerk passes it on unchanged.", "The Editor restores the count and the Harbor guide restores the place. Passing two Dreamers puts the time back.", "In chapter 1 the original can be checked anywhere; from chapter 2 only at a person with a notice board.", "Fewer checks and a shorter route earn more stars. Express ropes skip a row."],
      ja: ["人ごとに癖が決まっていて、名前がその癖を表します。ほら吹きは数を10倍に、せっかちは場所を抜かし、夢見る人は日暮れと正午を取り違え、おしゃべりは数と時間を両方変えます。書記はそのまま伝えます。", "編集者は数を、港の案内人は場所を元に戻します。夢見る人を二人通ると時間が元に戻ります。", "第1章ではどこでも原文を確認できますが、第2章からは掲示板のある人のところでだけ確認できます。", "原文確認を少なく、経路を短くすると星が増えます。飛び越しロープは一列を飛ばします。"],
      zh: ["每个人都有固定习惯，名字就说明了习惯：吹牛者把数量夸大10倍，急性子漏掉地点，空想家把黄昏和中午弄反，长舌者同时改动数量和时间。书记员原样传递。", "编辑把数量改回原样，港口向导把地点改回原样。连续经过两个空想家，时间会恢复原样。", "第1章在任何人那里都能核对原文；从第2章起只有在有告示板的人那里才能核对。", "核对次数越少、路线越短，得到的星越多。快线可以跳过一行。"],
      fr: ["Chaque personne a une habitude fixe, que son nom annonce : le Vantard multiplie la quantité par 10, le Pressé oublie le lieu, le Rêveur confond crépuscule et midi, la Commère change quantité et heure. Le Greffier transmet sans changer.", "L'Éditeur rétablit la quantité, le Guide du port rétablit le lieu. Deux Rêveurs remettent l'heure en place.", "Au chapitre 1, l'original se vérifie partout ; dès le chapitre 2, seulement chez une personne avec un panneau d'affichage.", "Moins de vérifications et un trajet plus court rapportent plus d'étoiles. Les cordes express sautent une rangée."],
      es: ["Cada persona tiene una costumbre fija y su nombre la dice: el Fanfarrón multiplica la cantidad por 10, el Apresurado omite el lugar, el Soñador confunde anochecer y mediodía, el Chismoso cambia cantidad y hora. El Escribano lo pasa sin cambios.", "El Editor restaura la cantidad y el Guía del puerto, el lugar. Dos Soñadores devuelven la hora original.", "En el capítulo 1 el original se consulta en cualquier parte; desde el capítulo 2, solo con alguien que tenga tablón de anuncios.", "Menos consultas y una ruta más corta dan más estrellas. Las cuerdas exprés saltan una fila."],
    },
    faqs: [
      {
        q: { ko: "원문 확인은 언제 쓰는 게 좋나요?", en: "When should I use an original check?", ja: "原文の確認はいつ使うべき？", zh: "什么时候查看原文最好？", fr: "Quand vérifier l'original ?", es: "¿Cuándo conviene consultar el original?" },
        a: { ko: "그 사실을 바꾸는 사람을 모두 지난 뒤에 쓰세요. 그 전에 고치면 뒤에서 다시 바뀌어 한 번을 날려요. 2장부터는 게시판이 있는 사람에게서만 쓸 수 있으니 경로를 정할 때 게시판 위치도 함께 보세요.", en: "After the last person who bends that fact. Fix it earlier and it bends again, wasting the check. From chapter 2 checks only work at a notice board, so plan the route around where the boards are.", ja: "その事実を変える人を全員通った後に使いましょう。先に直すと後でまた変わり、一回分が無駄になります。第2章からは掲示板のある人のところでしか使えないので、経路を決めるときに掲示板の位置も見ましょう。", zh: "在经过所有会改动该内容的人之后再用。提前修正会被再次改动，白白浪费一次。从第2章起只能在有告示板的人那里核对，规划路线时也要看告示板的位置。", fr: "Après la dernière personne qui déforme ce fait : corrigé trop tôt, il sera de nouveau déformé. Dès le chapitre 2, on ne vérifie qu'à un panneau d'affichage : tracez le trajet en fonction des panneaux.", es: "Después de la última persona que altera ese dato: si lo corriges antes, volverá a cambiar. Desde el capítulo 2 solo se consulta en un tablón, así que planea la ruta según dónde están." },
      },
      {
        q: { ko: "실패하면 같은 판을 다시 할 수 있나요?", en: "Can I retry the same network?", ja: "同じネットワークでやり直せますか？", zh: "失败后能重试同一网络吗？", fr: "Peut-on rejouer le même réseau ?", es: "¿Puedo repetir la misma red?" },
        a: { ko: "네. ‘다시 하기’를 누르면 같은 판이 처음부터 시작해요. 하던 판은 새로고침해도 이어지고, 단계별 별과 최고 점수도 저장돼요.", en: "Yes. Try again restarts the same network. A run in progress survives a refresh, and stars and best scores are saved per stage.", ja: "はい。「もう一度」で同じ盤面を最初から始めます。途中の盤面は再読み込みしても続き、ステージごとの星と最高スコアも保存されます。", zh: "可以。点“再试一次”会从头开始同一张网络。进行中的一局刷新后也能继续，每关的星数和最佳得分都会保存。", fr: "Oui. Réessayer relance le même réseau. Une partie en cours survit à un rechargement, et étoiles et records sont gardés par niveau.", es: "Sí. Reintentar empieza la misma red de nuevo. La partida en curso sobrevive a una recarga, y las estrellas y récords se guardan por nivel." },
      },
    ],
  },
  "echo-shift": {
    origin: {
      ko: "에코 시프트는 OIYO가 2026년에 만든 잠입 퍼즐입니다. ‘보려면 들려야 한다’는 한 줄에서 출발해, 빛 대신 음파로 어두운 시설을 읽게 했습니다.",
      en: "Echo Shift is an OIYO original stealth puzzle from 2026. It grew from one line, “to see is to be heard”: you read a dark facility with sound pulses instead of light.",
      ja: "エコーシフトは、OIYOが2026年に作った潜入パズルです。「見るには聞かれる」という一行から始まり、光の代わりに音波で暗い施設を読みます。",
      zh: "回声移位是 OIYO 在2026年制作的潜入谜题，源于一句话“要看见，就会被听见”：用声波而非光来读取黑暗设施。",
      fr: "Décalage d'écho est un puzzle d'infiltration créé par OIYO en 2026, né d'une phrase : « voir, c'est être entendu ». On lit un complexe obscur par impulsions sonores.",
      es: "Cambio de eco es un puzzle de sigilo creado por OIYO en 2026, nacido de una frase: «ver es ser oído». Lees una instalación oscura con pulsos de sonido.",
    },
    how: {
      ko: "어둠 속에서 유물을 챙긴 뒤 출구로 나가는 잠입 퍼즐이에요. 보이는 건 바로 옆 네 칸뿐이에요. 칸을 탭하면 그쪽으로 한 칸 움직이고(방향키·WASD), Q는 약한 음파, E는 강한 음파, 스페이스는 기다리기예요. 한 번 움직일 때마다 한 턴이 지나요. 3장 15층과 날마다 바뀌는 오늘의 층이 있어요.",
      en: "A stealth puzzle: take the relic in the dark, then reach the exit. You only feel the four tiles around you. Tap a tile to step one tile toward it (or arrows/WASD); Q sends a soft pulse, E a loud pulse, Space waits. Every move is one turn. There are 15 floors in three chapters and a new daily floor every day.",
      ja: "暗闇で秘宝を取り、出口へ向かう潜入パズルです。わかるのはすぐ隣の4マスだけ。マスをタップするとその方向へ1マス進み(矢印・WASDでも可)、Qで弱い音波、Eで強い音波、スペースで待機します。1回の行動が1ターンです。3章15階と、毎日変わる今日の階があります。",
      zh: "一款潜入谜题：在黑暗中拿到遗物，再走到出口。你只能感知身边四格。点按一格向那个方向走一步（也可用方向键/WASD），Q发弱声波，E发强声波，空格等待。每次行动算一回合。共三章15层，另有每天更换的今日之层。",
      fr: "Un puzzle d'infiltration : prenez la relique dans le noir, puis gagnez la sortie. Vous ne sentez que les quatre cases autour de vous. Touchez une case pour avancer d'une case vers elle (ou flèches/WASD) ; Q impulsion faible, E impulsion forte, Espace pour attendre. Chaque action est un tour. 15 étages en trois chapitres et un nouvel étage du jour chaque jour.",
      es: "Un puzzle de sigilo: toma la reliquia en la oscuridad y llega a la salida. Solo sientes las cuatro casillas a tu alrededor. Toca una casilla para avanzar una hacia ella (o flechas/WASD); Q pulso suave, E pulso fuerte, Espacio esperar. Cada acción es un turno. Hay 15 pisos en tres capítulos y un piso del día nuevo cada día.",
    },
    rules: {
      ko: ["약한 음파는 세 칸 안의 바닥을 두 턴 동안 비추고, 세 칸 안의 추적자에게 들려요. 강한 음파는 층 전체를 세 턴 동안 비추지만 모든 추적자에게 들려요.", "추적자는 눈이 멀었어요. 아무 소리도 듣지 못하면 순찰로를 돌고, 소리를 들으면 소리 난 곳으로 몇 턴 동안 찾아와요. 같은 칸에서 마주치면 잡혀요.", "3장의 유리 바닥은 밟으면 깨지는 소리가 네 칸 안에 들려요. 빛은 나지 않아요.", "탈출하면 별 하나, 기준 턴 안에 나가면 하나, 한 번도 들키지 않으면 하나를 더 받아요. 턴이 다 되면 실패예요."],
      en: ["A soft pulse lights the floor within three tiles for two turns and is heard by hunters within three tiles. A loud pulse lights the whole floor for three turns, but every hunter hears it.", "Hunters are blind. While they hear nothing they walk their patrol; when they hear a sound they head for it for a few turns. Meet one on the same tile and you are caught.", "In chapter 3, glass cracks under your feet: heard within four tiles, with no light.", "An escape earns a star, finishing within par turns another, and never being heard a third. Running out of turns ends the run."],
      ja: ["弱い音波は3マス以内の床を2ターン照らし、3マス以内の追跡者に聞こえます。強い音波は階全体を3ターン照らしますが、すべての追跡者に聞こえます。", "追跡者は目が見えません。何も聞こえなければ巡回路を歩き、音を聞くと数ターンその場所へ向かいます。同じマスで出会うと捕まります。", "第3章のガラスの床は、踏むと割れる音が4マス以内に聞こえます。光は出ません。", "脱出で星1つ、基準ターン以内でもう1つ、一度も聞かれなければさらに1つ。ターンが尽きると失敗です。"],
      zh: ["弱声波照亮三格内的地面两回合，三格内的追踪者会听到。强声波照亮整层三回合，但所有追踪者都会听到。", "追踪者是盲的。听不到声音时沿巡逻路线走，听到声音后会朝声源走几回合。与它们走到同一格就会被抓。", "第3章的玻璃地面一踩就会裂开，四格内都能听到，但不会发光。", "逃脱得一颗星，在标准回合内逃脱再得一颗，从未被听到再得一颗。回合用完即失败。"],
      fr: ["Une impulsion faible éclaire le sol à trois cases pendant deux tours et s'entend à trois cases. Une impulsion forte éclaire tout l'étage pendant trois tours, mais tous les chasseurs l'entendent.", "Les chasseurs sont aveugles. Sans bruit, ils suivent leur ronde ; quand ils entendent un son, ils s'y dirigent pendant quelques tours. Sur la même case qu'eux, vous êtes pris.", "Au chapitre 3, le verre craque sous vos pieds : on l'entend à quatre cases, sans lumière.", "S'évader rapporte une étoile, finir dans le nombre de tours de référence une autre, n'être jamais entendu une troisième. À court de tours, la partie est perdue."],
      es: ["Un pulso suave ilumina el suelo a tres casillas durante dos turnos y lo oyen los cazadores a tres casillas. Un pulso fuerte ilumina todo el piso durante tres turnos, pero lo oyen todos los cazadores.", "Los cazadores son ciegos. Si no oyen nada, siguen su ronda; si oyen un sonido, van hacia él durante unos turnos. Si coincides con uno en la misma casilla, te atrapa.", "En el capítulo 3, el cristal cruje bajo tus pies: se oye a cuatro casillas y no da luz.", "Escapar da una estrella, hacerlo dentro de los turnos de referencia otra, y no ser oído nunca una tercera. Si se acaban los turnos, pierdes."],
    },
    faqs: [
      {
        q: { ko: "소리를 끄고도 할 수 있나요?", en: "Can I play with sound off?", ja: "音を消しても遊べますか？", zh: "关掉声音也能玩吗？", fr: "Peut-on jouer sans le son ?", es: "¿Se puede jugar sin sonido?" },
        a: { ko: "네. 소리는 선택이에요. 음파의 반향은 화면 위쪽에 방향 화살표와 거리로, 판 아래 안내 줄에는 글로도 나와요.", en: "Yes. Sound is optional. Each pulse's echo shows as an arrow and a distance above the board, and in words in the line under it.", ja: "はい。音は任意です。音波の反響は盤の上に矢印と距離で、盤の下の案内行には文字でも表示されます。", zh: "可以。声音是可选的。每次声波的回声会在棋盘上方以箭头和距离显示，棋盘下方的提示行也会用文字说明。", fr: "Oui. Le son est facultatif. L'écho de chaque impulsion s'affiche en flèche et en distance au-dessus du plateau, et en toutes lettres en dessous.", es: "Sí. El sonido es opcional. El eco de cada pulso aparece como flecha y distancia sobre el tablero, y en texto en la línea de abajo." },
      },
      {
        q: { ko: "강한 음파는 언제 쓰나요?", en: "When should I use a loud pulse?", ja: "強い音波はいつ使う？", zh: "什么时候用强声波？", fr: "Quand utiliser une impulsion forte ?", es: "¿Cuándo usar un pulso fuerte?" },
        a: { ko: "길을 전혀 모를 때 한 번 써서 층 구조와 추적자 위치를 익히세요. 모든 추적자가 소리 난 곳으로 오니, 쓴 뒤에는 그 자리를 바로 떠나는 게 좋아요. 한 번도 들키지 않는 별을 노린다면 약한 음파만 쓰세요.", en: "Once, when you have no idea of the way, to learn the layout and where the hunters are. Every hunter comes to the spot, so leave it straight away. For the never-heard star, stick to soft pulses.", ja: "道がまったくわからないときに一度使い、階の形と追跡者の位置を覚えましょう。すべての追跡者が音の場所へ来るので、使ったらすぐ離れるのがおすすめです。一度も聞かれない星を狙うなら弱い音波だけにしましょう。", zh: "在完全不认路时用一次，记住楼层结构和追踪者的位置。所有追踪者都会赶到声源，用完就立刻离开。想拿“从未被听到”的星，就只用弱声波。", fr: "Une fois, quand vous ne savez pas du tout où aller, pour apprendre le plan et la position des chasseurs. Tous viennent vers le bruit : partez aussitôt. Pour l'étoile « jamais entendu », contentez-vous d'impulsions faibles.", es: "Una vez, cuando no sepas por dónde ir, para aprender el plano y dónde están los cazadores. Todos acuden al lugar, así que vete enseguida. Para la estrella de no ser oído, usa solo pulsos suaves." },
      },
    ],
  },
  "foldworld-delivery": {
    origin: {
      ko: "폴드월드 택배는 OIYO가 2026년에 만든 퍼즐입니다. 종이 지도를 반으로 접으면 먼 두 곳이 맞닿는다는 데서 착안했습니다.",
      en: "Foldworld Delivery is an OIYO original puzzle from 2026, built on a simple observation: fold a paper map in half and two distant places touch.",
      ja: "フォールドワールド便は、OIYOが2026年に作ったパズルです。紙の地図を半分に折ると遠い二か所が重なる、という発想から生まれました。",
      zh: "折叠世界快递是 OIYO 在2026年制作的谜题，灵感来自把纸地图对折后，两个远处的地点会贴在一起。",
      fr: "Livraison pliée est un puzzle créé par OIYO en 2026, à partir d'une observation : pliez une carte en deux et deux lieux éloignés se touchent.",
      es: "Reparto plegado es un puzzle creado por OIYO en 2026, a partir de una idea: dobla un mapa por la mitad y dos lugares lejanos se tocan.",
    },
    how: {
      ko: "화물 ◆을 싣고 목적지 ▣로 배달합니다. 방향키로 움직이고, 지도를 접으면 좌우 대칭인 칸끼리 맞닿아 주황 테두리 칸으로 건너갈 수 있습니다. 어두운 칸은 지나갈 수 없습니다.",
      en: "Pick up the parcel ◆ and deliver it to ▣. Move with the arrow keys. Folding the map joins mirrored tiles, and you can cross to the tile marked in orange. Dark tiles block travel.",
      ja: "荷物◆を積んで目的地▣へ届けます。矢印で移動し、地図を折ると左右対称のマスが接して、橙色のマスへ渡れます。暗いマスは通れません。",
      zh: "装上货物◆并送到▣。方向键移动；折叠地图后左右对称的格子相接，可以跨到橙色框格。深色格不能通过。",
      fr: "Prenez le colis ◆ et livrez-le à ▣. Flèches pour bouger ; plier relie les cases symétriques et permet de passer sur la case orange. Les cases sombres bloquent.",
      es: "Recoge la carga ◆ y llévala a ▣. Muévete con las flechas; plegar une casillas simétricas y puedes cruzar a la casilla naranja. Las oscuras bloquean.",
    },
    faqs: [
      {
        q: { ko: "접으면 어디로 건너가나요?", en: "Where does a fold take me?", ja: "折るとどこへ渡れますか？", zh: "折叠后能跨到哪里？", fr: "Où mène un pliage ?", es: "¿A dónde lleva un pliegue?" },
        a: { ko: "지금 선 칸과 좌우로 대칭인 칸입니다. 그 칸이 주황 테두리로 표시되고, 벽이면 건널 수 없습니다.", en: "To the tile mirrored left-to-right from where you stand. It is outlined in orange, and you cannot cross if it is a wall.", ja: "今いるマスと左右対称のマスです。橙色の枠で示され、壁なら渡れません。", zh: "到与你所在格左右对称的格子，该格以橙色框标出；若是墙则不能跨越。", fr: "Vers la case symétrique gauche-droite de votre position, encadrée en orange. Si c'est un mur, impossible de passer.", es: "A la casilla simétrica izquierda-derecha de donde estás, marcada en naranja. Si es un muro, no se puede cruzar." },
      },
      {
        q: { ko: "배달이 끝나면 다음 판이 있나요?", en: "Is there another delivery after this one?", ja: "配達が終わったら次がありますか？", zh: "送完后还有下一单吗？", fr: "Y a-t-il une autre livraison ensuite ?", es: "¿Hay otra entrega después?" },
        a: { ko: "네. ‘다음 배달’로 새 지도를 받습니다.", en: "Yes. Next delivery deals a new map.", ja: "はい。「次の配達」で新しい地図になります。", zh: "有。点“下一单”会换一张新地图。", fr: "Oui. « Livraison suivante » donne une nouvelle carte.", es: "Sí. «Siguiente entrega» da un mapa nuevo." },
      },
    ],
  },
  "living-maze": {
    origin: {
      ko: "살아 있는 미로는 OIYO가 2026년에 만든 탈출 퍼즐입니다. 벽을 부수는 대신 벽이 원하는 것을 알아내 설득한다는 생각에서 출발했고, 배치는 여섯 가지입니다.",
      en: "Living Maze is an OIYO original escape puzzle from 2026. Instead of breaking walls, you work out what each wall wants and win it over. It has six layouts.",
      ja: "生きている迷路は、OIYOが2026年に作った脱出パズルです。壁を壊す代わりに、壁が望むものを見抜いて説得する発想で、配置は六種類です。",
      zh: "活体迷宫是 OIYO 在2026年制作的逃脱谜题：不是破墙，而是弄清每面墙想要什么并说服它。共有六种布局。",
      fr: "Labyrinthe vivant est un puzzle d'évasion créé par OIYO en 2026. Au lieu de casser les murs, on devine ce que chacun veut pour le convaincre. Six plans.",
      es: "Laberinto vivo es un puzzle de escape creado por OIYO en 2026. En vez de romper muros, descubres qué quiere cada uno y lo convences. Tiene seis mapas.",
    },
    how: {
      ko: "방향키로 움직이고, 닫힌 살아 있는 벽 앞에서 관찰하거나 빛을 바치거나 기다립니다. 어떤 벽은 빛 2를, 어떤 벽은 두 번 연속 기다리는 침묵을 원합니다.",
      en: "Move with the arrows. At a closed living wall, observe it, offer light or wait. Some walls want 2 light; others want silence, meaning two waits in a row.",
      ja: "矢印で移動し、閉じた生きている壁の前で観察・光を捧げる・待つを選びます。光2を求める壁も、二回続けて待つ静けさを求める壁もあります。",
      zh: "方向键移动。在关闭的活墙前可以观察、献上光或等待。有的墙要2点光，有的墙要安静，也就是连续等待两次。",
      fr: "Flèches pour bouger. Devant un mur vivant fermé : observer, offrir de la lumière ou attendre. Certains murs veulent 2 de lumière, d'autres le silence : attendre deux fois de suite.",
      es: "Muévete con las flechas. Ante un muro vivo cerrado: observar, ofrecer luz o esperar. Algunos quieren 2 de luz; otros silencio, es decir, esperar dos veces seguidas.",
    },
    rules: {
      ko: ["관찰은 공짜입니다.", "소음은 벽을 닫고 긴장을 3 올립니다. 조용히 숨 고르면 긴장이 내려갑니다.", "긴장이 6이 되거나 행동이 40번에 이르면 탐험이 끝납니다."],
      en: ["Observing is free.", "Noise closes walls and adds 3 tension; a quiet breath lowers it.", "The expedition ends at 6 tension or 40 actions."],
      ja: ["観察は無料です。", "騒音は壁を閉じ、緊張を3上げます。静かに息を整えると緊張が下がります。", "緊張が6になるか行動が40回に達すると探検は終わります。"],
      zh: ["观察不消耗。", "噪音会关闭墙并使紧张度加3；安静呼吸会降低紧张度。", "紧张度到6或行动满40次时探险结束。"],
      fr: ["Observer est gratuit.", "Le bruit ferme les murs et ajoute 3 de tension ; une respiration calme la fait baisser.", "L'expédition s'arrête à 6 de tension ou 40 actions."],
      es: ["Observar es gratis.", "El ruido cierra muros y suma 3 de tensión; respirar con calma la baja.", "La expedición termina con 6 de tensión o 40 acciones."],
    },
    faqs: [
      {
        q: { ko: "벽이 무엇을 원하는지 어떻게 아나요?", en: "How do I know what a wall wants?", ja: "壁が何を望むか、どうわかる？", zh: "怎么知道墙想要什么？", fr: "Comment savoir ce que veut un mur ?", es: "¿Cómo sé qué quiere un muro?" },
        a: { ko: "가까이 가서 관찰하세요. 관찰은 행동을 쓰지 않고, 벽의 속삭임이 원하는 것을 알려 줍니다.", en: "Go close and observe. Observing costs nothing, and the wall's whisper tells you what it wants.", ja: "近づいて観察しましょう。観察は無料で、壁のささやきが望みを教えてくれます。", zh: "走近观察。观察不消耗，墙的低语会告诉你它想要什么。", fr: "Approchez et observez. C'est gratuit, et le murmure du mur dit ce qu'il veut.", es: "Acércate y observa. No cuesta nada y el susurro del muro dice lo que quiere." },
      },
      {
        q: { ko: "빛이 모자라면요?", en: "What if I run short of light?", ja: "光が足りないときは？", zh: "光不够怎么办？", fr: "Et si je manque de lumière ?", es: "¿Y si me falta luz?" },
        a: { ko: "그 벽은 두고 다른 길을 찾거나, 침묵을 원하는 벽으로 돌아가세요. 서두르다 소음을 내면 긴장만 오릅니다.", en: "Leave that wall and look for another route, or head for a wall that wants silence. Rushing into noise only raises tension.", ja: "その壁は後回しにして別の道を探すか、静けさを望む壁へ向かいます。焦って音を立てると緊張が上がるだけです。", zh: "先放下那面墙去找别的路，或去找要安静的墙。急躁发出噪音只会提高紧张度。", fr: "Laissez ce mur et cherchez un autre chemin, ou un mur qui veut le silence. Se presser et faire du bruit augmente la tension.", es: "Deja ese muro y busca otra ruta, o un muro que quiera silencio. Apresurarte y hacer ruido solo sube la tensión." },
      },
    ],
  },
  "orbit-gardener": {
    origin: {
      ko: "궤도 정원사는 OIYO가 2026년에 만든 우주 정원 퍼즐입니다. 꽃을 가꿀수록 행성이 커지고 궤도가 좁아진다는 장난감 물리 규칙으로 만들었고, 실제 천문학은 아닙니다.",
      en: "Orbit Gardener is an OIYO original space-garden puzzle from 2026. It runs on toy physics: the more you plant, the bigger a planet grows and the tighter its orbit gets. It is not real astronomy.",
      ja: "軌道庭師は、OIYOが2026年に作った宇宙庭園パズルです。花を育てるほど惑星が大きく、軌道が狭くなるおもちゃの物理で動き、実際の天文学ではありません。",
      zh: "轨道园丁是 OIYO 在2026年制作的太空花园谜题，采用玩具物理：种得越多，行星越大、轨道越窄。并非真实天文学。",
      fr: "Jardinier orbital est un puzzle de jardin spatial créé par OIYO en 2026, sur une physique-jouet : plus on plante, plus la planète grossit et plus son orbite se resserre. Ce n'est pas de l'astronomie réelle.",
      es: "Jardinero orbital es un puzzle de jardín espacial creado por OIYO en 2026, con física de juguete: cuanto más plantas, más crece el planeta y más se cierra su órbita. No es astronomía real.",
    },
    how: {
      ko: "행성 세 개를 골라 씨앗으로 꽃을 심거나 가지치기한 뒤 관찰을 시작하거나 하루씩 넘깁니다. 모든 행성이 살아 있고 궤도끼리 최소 간격을 지키면 성공입니다.",
      en: "Pick one of the three planets, plant flowers with your seeds or prune them, then start observing or advance one day at a time. You succeed when every planet stays alive and the orbits keep their minimum clearance.",
      ja: "三つの惑星から選んで種で花を植えるか剪定し、観察を始めるか一日ずつ進めます。すべての惑星が生きていて、軌道の最小間隔が保たれれば成功です。",
      zh: "在三颗行星中选择，用种子种花或修剪，然后开始观察或逐天推进。所有行星存活且轨道保持最小间距即成功。",
      fr: "Choisissez une des trois planètes, plantez ou taillez, puis observez ou avancez jour par jour. Réussite si chaque planète vit et si les orbites gardent leur écart minimal.",
      es: "Elige uno de los tres planetas, planta o poda, y luego observa o avanza día a día. Ganas si todos los planetas viven y las órbitas mantienen su separación mínima.",
    },
    rules: {
      ko: ["꽃이 2송이보다 적은 행성은 생명력이 줄어듭니다.", "꽃 한 송이마다 궤도 반지름이 6 줄고 행성이 커집니다.", "궤도가 겹치면 충돌 위험이 생기고, 행성이 부딪히면 실패입니다."],
      en: ["A planet with fewer than 2 flowers loses health.", "Each flower shrinks the orbit radius by 6 and enlarges the planet.", "Overlapping orbits risk a collision, and a collision fails the mission."],
      ja: ["花が2本より少ない惑星は生命力が減ります。", "花一本ごとに軌道半径が6縮み、惑星が大きくなります。", "軌道が重なると衝突の危険があり、ぶつかると失敗です。"],
      zh: ["花少于2朵的行星会掉生命值。", "每朵花让轨道半径缩小6并使行星变大。", "轨道重叠有碰撞风险，行星相撞即失败。"],
      fr: ["Une planète avec moins de 2 fleurs perd de la santé.", "Chaque fleur réduit le rayon orbital de 6 et agrandit la planète.", "Des orbites qui se chevauchent risquent la collision, et une collision fait échouer."],
      es: ["Un planeta con menos de 2 flores pierde salud.", "Cada flor reduce el radio orbital en 6 y agranda el planeta.", "Las órbitas superpuestas pueden chocar, y un choque hace fracasar la misión."],
    },
    faqs: [
      {
        q: { ko: "행성이 자꾸 부딪혀요.", en: "My planets keep colliding.", ja: "惑星がぶつかってばかりです。", zh: "行星总是相撞。", fr: "Mes planètes se percutent.", es: "Mis planetas chocan siempre." },
        a: { ko: "꽃이 많은 행성의 궤도가 안쪽으로 좁아진 탓입니다. 그 행성을 가지치기해 2송이 근처로 맞추고 최소 궤도 간격 표시를 확인하세요.", en: "A heavily planted planet's orbit has tightened. Prune it back toward 2 flowers and watch the minimum orbital clearance readout.", ja: "花の多い惑星の軌道が内側へ狭まったためです。剪定して2本前後に合わせ、最小軌道間隔の表示を確認しましょう。", zh: "花多的行星轨道收窄了。把它修剪到2朵左右，并留意最小轨道间距显示。", fr: "Une planète très fleurie a resserré son orbite. Taillez-la vers 2 fleurs et surveillez l'écart orbital minimal.", es: "Un planeta con muchas flores cerró su órbita. Pódalo hacia 2 flores y vigila la separación orbital mínima." },
      },
      {
        q: { ko: "임무를 깨면 다음이 있나요?", en: "Is there a next mission?", ja: "クリア後に次の任務は？", zh: "通关后有下一个任务吗？", fr: "Y a-t-il une mission suivante ?", es: "¿Hay una misión siguiente?" },
        a: { ko: "네. ‘다음 임무’로 새 조건이 나옵니다.", en: "Yes. Next mission brings new conditions.", ja: "はい。「次の任務」で新しい条件になります。", zh: "有。“下一个任务”会给出新条件。", fr: "Oui. « Mission suivante » donne de nouvelles conditions.", es: "Sí. «Misión siguiente» trae condiciones nuevas." },
      },
    ],
  },
  "disaster-control": {
    origin: {
      ko: "재난 관제실은 OIYO가 2026년에 만든 미니 관제 시뮬레이션입니다. 주민과 도시는 가상이며 실제 재난 대응 안내가 아닙니다.",
      en: "Disaster Control is an OIYO original miniature control-room simulation from 2026. The residents and city are fictional, and it is not real emergency guidance.",
      ja: "災害管制室は、OIYOが2026年に作ったミニ管制シミュレーションです。住民と街は架空で、実際の災害対応の案内ではありません。",
      zh: "灾害控制室是 OIYO 在2026年制作的迷你指挥模拟。居民和城市均为虚构，并非真实应急指南。",
      fr: "Centre de crise est une mini-simulation de salle de contrôle créée par OIYO en 2026. Habitants et ville sont fictifs ; ce n'est pas un guide d'urgence réel.",
      es: "Control de desastres es una mini simulación de sala de control creada por OIYO en 2026. Habitantes y ciudad son ficticios; no es una guía real de emergencias.",
    },
    how: {
      ko: "구조대 두 팀을 8턴 동안 배치합니다. 구역을 고르고 전력 복구·대피 같은 행동을 맡긴 뒤 다음 턴으로 넘깁니다. 주민 24명 중 20명 이상, 구역 6곳 중 4곳 이상을 지키면 성공입니다.",
      en: "Deploy two crews for 8 turns. Select a district, assign an action such as restoring power or evacuating, then go to the next turn. Keep at least 20 of 24 residents alive and 4 of 6 districts standing.",
      ja: "救助隊二隊を8ターン配置します。区域を選び、電力復旧や避難などを割り当てて次のターンへ。住民24人中20人以上、6区域中4区域以上を守れば成功です。",
      zh: "在8回合内部署两支救援队。选择区域、分配恢复电力或疏散等行动，再进入下一回合。保住24名居民中的至少20人、6个区域中的至少4个即成功。",
      fr: "Déployez deux équipes pendant 8 tours. Choisissez un quartier, affectez une action (rétablir le courant, évacuer…), puis passez au tour suivant. Gardez au moins 20 habitants sur 24 et 4 quartiers sur 6.",
      es: "Despliega dos equipos durante 8 turnos. Elige un distrito, asigna una acción como restaurar la energía o evacuar y pasa al siguiente turno. Conserva al menos 20 de 24 habitantes y 4 de 6 distritos.",
    },
    faqs: [
      {
        q: { ko: "두 팀을 한 구역에 몰아도 되나요?", en: "Should both crews go to one district?", ja: "二隊を一区域に集めてもいい？", zh: "两支队可以集中在一个区域吗？", fr: "Envoyer les deux équipes au même endroit ?", es: "¿Mando los dos equipos al mismo distrito?" },
        a: { ko: "급한 한 곳을 막을 때는 효과가 있지만, 그동안 다른 구역의 피해가 커집니다. 구역 4곳만 지키면 되니 버틸 구역과 포기할 구역을 일찍 정하세요.", en: "It can save one urgent district, but others worsen meanwhile. You only need 4 districts, so decide early which to hold and which to let go.", ja: "急ぎの一か所には効きますが、その間ほかの被害が広がります。4区域守ればよいので、守る区域と諦める区域を早めに決めましょう。", zh: "能救急一个区域，但其他区域会恶化。只需保住4个区域，尽早决定守哪些、放弃哪些。", fr: "Utile pour un quartier urgent, mais les autres s'aggravent. Il suffit de 4 quartiers : décidez tôt lesquels tenir.", es: "Sirve para un distrito urgente, pero los demás empeoran. Solo necesitas 4: decide pronto cuáles mantener." },
      },
      {
        q: { ko: "같은 상황을 다시 할 수 있나요?", en: "Can I replay the same scenario?", ja: "同じ状況をやり直せますか？", zh: "能重玩同一场景吗？", fr: "Peut-on rejouer le même scénario ?", es: "¿Puedo repetir el mismo escenario?" },
        a: { ko: "네. 다시 하기는 같은 상황을, 다른 상황 버튼은 새 상황을 엽니다.", en: "Yes. Restart replays the same situation, and New scenario opens a different one.", ja: "はい。「やり直す」は同じ状況、「新しいシナリオ」は別の状況です。", zh: "可以。“重新开始”重玩同一情况，“新场景”打开不同情况。", fr: "Oui. Recommencer rejoue la même situation ; Nouveau scénario en ouvre une autre.", es: "Sí. Reiniciar repite la misma situación y Otro escenario abre una distinta." },
      },
    ],
  },
  "whale-city": {
    origin: {
      ko: "고래 위의 도시는 OIYO가 2026년에 만든 항해 생존 퍼즐입니다. 거대한 고래 등에 얹힌 마을이 파도를 견디며 항구까지 간다는 상상에서 출발했습니다.",
      en: "City on a Whale is an OIYO original voyage survival puzzle from 2026. It imagines a village on the back of a giant whale that has to ride out the waves to reach harbor.",
      ja: "クジラの上の街は、OIYOが2026年に作った航海サバイバルパズルです。巨大なクジラの背に乗った村が波を耐えて港へ向かう、という想像から生まれました。",
      zh: "鲸背之城是 OIYO 在2026年制作的航行生存谜题，设想一座建在巨鲸背上的村庄要熬过海浪抵达港口。",
      fr: "La ville sur la baleine est un puzzle de survie en voyage créé par OIYO en 2026 : un village sur le dos d'une baleine géante doit tenir face aux vagues jusqu'au port.",
      es: "La ciudad sobre la ballena es un puzzle de supervivencia creado por OIYO en 2026: un pueblo sobre el lomo de una ballena gigante debe aguantar las olas hasta el puerto.",
    },
    how: {
      ko: "건물을 고른 뒤 빈칸을 눌러 옮깁니다. 파란 점선 칸은 다음 파도에 잠깁니다. 고정·고래 달래기 같은 행동을 정한 뒤 파도를 맞고, 균형과 피로를 지키며 주민을 항구까지 데려가세요.",
      en: "Select a building, then an empty tile to move it. Blue dashed tiles flood with the next wave. Choose actions such as Brace or Soothe whale, press Meet the wave, and keep balance and fatigue in check until the residents reach harbor.",
      ja: "建物を選び、空きマスを押して移します。青い点線のマスは次の波で沈みます。踏ん張る・クジラをなだめるなどを決めて「波を受ける」を押し、バランスと疲労を保って住民を港まで運びます。",
      zh: "先选建筑，再点空格移动它。蓝色虚线格会在下一波被淹。选择支撑、安抚鲸鱼等行动后点“迎接海浪”，保持平衡与疲劳，带居民抵达港口。",
      fr: "Choisissez un bâtiment puis une case vide pour le déplacer. Les cases en pointillés bleus seront inondées à la prochaine vague. Choisissez vos actions (s'arc-bouter, apaiser la baleine), affrontez la vague et gardez équilibre et fatigue sous contrôle jusqu'au port.",
      es: "Elige un edificio y luego una casilla vacía para moverlo. Las casillas con línea azul discontinua se inundan con la próxima ola. Elige acciones como Aguantar o Calmar a la ballena, recibe la ola y cuida el equilibrio y el cansancio hasta llegar al puerto.",
    },
    faqs: [
      {
        q: { ko: "다음 파도가 어디를 덮치는지 알 수 있나요?", en: "Can I see where the next wave hits?", ja: "次の波がどこに来るかわかりますか？", zh: "能看出下一波会淹到哪里吗？", fr: "Peut-on voir où frappera la prochaine vague ?", es: "¿Puedo ver dónde golpeará la próxima ola?" },
        a: { ko: "네. 파란 점선 칸이 다음에 잠기는 칸입니다. 고래의 숨·좌우 구르기·잠수 예고도 함께 보고 건물을 옮기세요.", en: "Yes. Blue dashed tiles flood next. Also read the whale's next move, a breath, a roll left or right, or a dive, before moving buildings.", ja: "はい。青い点線のマスが次に沈みます。クジラの息・左右の傾き・潜水の予告も見て建物を動かしましょう。", zh: "可以。蓝色虚线格就是下一波会淹的格子。移动建筑前也要看鲸鱼的呼吸、左右翻滚、下潜预告。", fr: "Oui. Les cases en pointillés bleus seront inondées. Lisez aussi le prochain geste de la baleine (souffle, roulis, plongée) avant de déplacer.", es: "Sí. Las casillas con línea azul se inundan después. Mira también el próximo gesto de la ballena (respirar, rodar, sumergirse) antes de mover." },
      },
      {
        q: { ko: "실수로 옮겼어요.", en: "I moved the wrong building.", ja: "間違えて移しました。", zh: "我移错了建筑。", fr: "J'ai déplacé le mauvais bâtiment.", es: "Moví el edificio equivocado." },
        a: { ko: "파도를 맞기 전이라면 되돌리기 버튼으로 취소할 수 있습니다.", en: "Before you meet the wave, Undo takes it back.", ja: "波を受ける前なら「戻す」で取り消せます。", zh: "在迎接海浪之前，可用“撤销”取消。", fr: "Avant d'affronter la vague, Annuler revient en arrière.", es: "Antes de recibir la ola, Deshacer lo revierte." },
      },
    ],
  },
};
