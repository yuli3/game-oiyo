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
      ko: "살아 있는 미로는 OIYO가 2026년에 만든 탈출 퍼즐입니다. 벽을 부수는 대신 벽이 원하는 것을 알아내 흥정한다는 생각에서 출발했고, 세 장 12단계와 날마다 바뀌는 오늘의 미로가 있습니다.",
      en: "Living Maze is an OIYO original escape puzzle from 2026. Instead of breaking walls, you work out what each wall wants and bargain with it. It has 12 stages in three chapters and a new maze every day.",
      ja: "生きている迷路は、OIYOが2026年に作った脱出パズルです。壁を壊す代わりに、壁が望むものを見抜いて取り引きする発想で、3章12ステージと毎日変わる今日の迷路があります。",
      zh: "活体迷宫是 OIYO 在2026年制作的逃脱谜题：不是破墙，而是弄清每面墙想要什么并与它讨价还价。共有三章12关，另有每天更换的今日迷宫。",
      fr: "Labyrinthe vivant est un puzzle d'évasion créé par OIYO en 2026. Au lieu de casser les murs, on devine ce que chacun veut pour marchander avec lui. Douze niveaux en trois chapitres et un nouveau labyrinthe chaque jour.",
      es: "Laberinto vivo es un puzzle de escape creado por OIYO en 2026. En vez de romper muros, descubres qué quiere cada uno y negocias con él. Tiene 12 niveles en tres capítulos y un laberinto nuevo cada día.",
    },
    how: {
      ko: "옆 칸을 탭하거나 방향키로 한 칸씩 움직입니다. 살아 있는 벽 옆에서 귀 기울이기로 원하는 것을 알아낸 뒤 빛 2를 건네거나, 기다리거나, 외쳐서 길을 엽니다. 정해진 턴 안에 햇빛 드는 출구에 닿으면 탈출입니다.",
      en: "Tap a neighbouring tile or use the arrows to move one tile at a time. Beside a living wall, listen to learn what it wants, then offer 2 light, wait or shout to open the way. Reach the daylight arch within the turn limit to escape.",
      ja: "隣のマスをタップするか矢印キーで1マスずつ進みます。生きている壁の隣で耳をすまして望みを知り、光2を渡す・待つ・叫ぶで道を開けます。決められたターン内に日の差す出口に着けば脱出です。",
      zh: "点按相邻格子或用方向键一次走一格。在活墙旁先倾听，弄清它想要什么，再献上2点光、等待或呼喊来开路。在限定回合内走到洒满阳光的出口即可逃出。",
      fr: "Touchez une case voisine ou utilisez les flèches pour avancer case par case. Près d'un mur vivant, écoutez-le pour savoir ce qu'il veut, puis offrez 2 de lumière, attendez ou criez pour ouvrir le passage. Atteignez l'arche de lumière avant la fin des tours.",
      es: "Toca una casilla vecina o usa las flechas para avanzar de una en una. Junto a un muro vivo, escúchalo para saber qué quiere y luego ofrece 2 de luz, espera o grita para abrir paso. Llega al arco de luz antes de que se acaben los turnos.",
    },
    rules: {
      ko: ["귀 기울이기는 턴을 쓰지 않고, 한 번 들은 벽은 다시 도전해도 기억됩니다.", "나방 벽은 빛 2를, 잠꾸러기 벽은 두 번 연달아 기다리기를 원합니다. 메아리 벽은 외침에만 열리고, 밀물 벽은 두 턴 열리고 두 턴 닫힙니다.", "외치면 긴장이 3 오르고 이미 연 다른 벽이 닫힙니다. 거절당하면 긴장 +2, 기다리면 긴장 -1입니다.", "긴장이 6이 되거나 턴을 모두 쓰면 탐험이 끝납니다. 빛이끼를 밟으면 빛이 2 늘어납니다."],
      en: ["Listening costs no turn, and a wall you have listened to stays known when you retry.", "Moth walls want 2 light and Sleeper walls want two waits in a row. Echo walls open only to a shout, and Tide walls are open two turns, then shut two.", "A shout adds 3 tension and slams the other open walls shut. A refused offering adds 2 tension; a wait takes 1 away.", "The expedition ends at 6 tension or when the turns run out. Glow-moss gives 2 light."],
      ja: ["耳をすますのにターンは使わず、一度聞いた壁はやり直しても覚えています。", "蛾の壁は光2を、眠りの壁は2回続けて待つことを望みます。こだまの壁は叫び声でだけ開き、潮の壁は2ターン開いて2ターン閉じます。", "叫ぶと緊張が3上がり、開けた他の壁が閉じます。拒まれると緊張+2、待つと緊張-1です。", "緊張が6になるかターンを使い切ると探検は終わります。光苔を踏むと光が2増えます。"],
      zh: ["倾听不消耗回合，听过的墙在重试时也会被记住。", "飞蛾墙想要2点光，沉睡墙想要连续等待两次。回声墙只为呼喊打开，潮汐墙开2回合、关2回合。", "呼喊会让紧张加3，并让其他已打开的墙关上。献光被拒紧张加2，等待紧张减1。", "紧张到6或回合用完时探险结束。踩到荧光苔光增加2点。"],
      fr: ["Écouter ne coûte aucun tour, et un mur déjà écouté reste connu quand vous recommencez.", "Le mur-phalène veut 2 de lumière, le mur dormeur deux attentes de suite. Le mur-écho ne s'ouvre qu'à un cri, et le mur-marée reste ouvert deux tours puis fermé deux.", "Un cri ajoute 3 de tension et referme les autres murs ouverts. Une offrande refusée ajoute 2 de tension ; une attente en retire 1.", "L'expédition s'arrête à 6 de tension ou à la fin des tours. La mousse lumineuse donne 2 de lumière."],
      es: ["Escuchar no gasta turnos, y un muro que ya escuchaste se recuerda al reintentar.", "El muro polilla quiere 2 de luz y el muro dormido dos esperas seguidas. El muro eco solo se abre con un grito, y el muro marea pasa dos turnos abierto y dos cerrado.", "Un grito suma 3 de tensión y cierra los otros muros abiertos. Una ofrenda rechazada suma 2 de tensión; esperar resta 1.", "La expedición termina con 6 de tensión o al acabarse los turnos. El musgo luminoso da 2 de luz."],
    },
    faqs: [
      {
        q: { ko: "벽이 무엇을 원하는지 어떻게 아나요?", en: "How do I know what a wall wants?", ja: "壁が何を望むか、どうわかる？", zh: "怎么知道墙想要什么？", fr: "Comment savoir ce que veut un mur ?", es: "¿Cómo sé qué quiere un muro?" },
        a: { ko: "바로 옆에 서서 벽을 탭하거나 ‘귀 기울이기’를 누르세요. 턴을 쓰지 않고, 벽의 색과 무늬가 바뀌어 원하는 것을 알려 줍니다.", en: "Stand right beside it and tap it, or press Listen. It costs no turn, and the wall's colour and mark change to show what it wants.", ja: "すぐ隣に立って壁をタップするか「耳をすます」を押します。ターンは使わず、壁の色と模様が変わって望みがわかります。", zh: "站到它旁边点按它，或按“倾听”。不消耗回合，墙的颜色和花纹会变化，显示它想要什么。", fr: "Placez-vous juste à côté et touchez-le, ou appuyez sur Écouter. Cela ne coûte aucun tour, et la couleur et le motif du mur montrent ce qu'il veut.", es: "Ponte justo a su lado y tócalo, o pulsa Escuchar. No gasta turnos, y el color y la marca del muro muestran lo que quiere." },
      },
      {
        q: { ko: "외치기는 언제 써야 하나요?", en: "When should I shout?", ja: "叫ぶのはいつ？", zh: "什么时候该呼喊？", fr: "Quand faut-il crier ?", es: "¿Cuándo conviene gritar?" },
        a: { ko: "메아리 벽은 외침에만 열립니다. 다만 외치면 이미 연 다른 벽이 닫히고 긴장이 3 오르니, 메아리 벽을 먼저 열고 두 번째 외침 전에는 기다려서 긴장을 내리세요.", en: "Echo walls open only to a shout. A shout also slams the other open walls and adds 3 tension, so open Echo walls first and wait to calm down before a second shout.", ja: "こだまの壁は叫び声でだけ開きます。ただし叫ぶと開けた他の壁が閉じ、緊張が3上がるので、こだまの壁を先に開け、2回目の前には待って緊張を下げましょう。", zh: "回声墙只为呼喊打开。但呼喊会让其他已打开的墙关上，并让紧张加3，所以先开回声墙，第二次呼喊前先等待降低紧张。", fr: "Les murs-échos ne s'ouvrent qu'à un cri. Mais un cri referme les autres murs ouverts et ajoute 3 de tension : ouvrez d'abord les murs-échos et attendez avant un deuxième cri.", es: "Los muros eco solo se abren con un grito. Pero gritar cierra los otros muros abiertos y suma 3 de tensión: abre primero los muros eco y espera antes de un segundo grito." },
      },
      {
        q: { ko: "빛이 모자라면요?", en: "What if I run short of light?", ja: "光が足りないときは？", zh: "光不够怎么办？", fr: "Et si je manque de lumière ?", es: "¿Y si me falta luz?" },
        a: { ko: "빛이끼를 밟아 빛을 모으거나, 빛 대신 기다림이나 외침으로 열리는 벽이 있는 길을 찾으세요. 같은 단계라도 고르는 길에 따라 드는 빛이 다릅니다.", en: "Pick up glow-moss, or find a route through walls that open to waiting or shouting instead of light. The same stage costs different light depending on the route.", ja: "光苔を踏んで集めるか、光の代わりに待つ・叫ぶで開く壁の道を探しましょう。同じステージでも道によって必要な光が変わります。", zh: "去踩荧光苔收集光，或找一条靠等待或呼喊就能开的墙所在的路。同一关选的路不同，需要的光也不同。", fr: "Ramassez de la mousse lumineuse, ou cherchez un chemin dont les murs s'ouvrent à l'attente ou au cri plutôt qu'à la lumière. Selon le chemin, un même niveau coûte plus ou moins de lumière.", es: "Recoge musgo luminoso o busca una ruta con muros que se abran esperando o gritando en vez de con luz. Según la ruta, un mismo nivel cuesta más o menos luz." },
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
      ko: "행성 세 개(이끼별·물결별·모래별)에 씨앗을 모두 심은 뒤 출발을 눌러요. 행성을 고르고 심기·솎기로 꽃을 옮겨요. 정원이 수확 날까지 돌면 성공이에요. 행성이 시들거나, 서로 부딪히거나, 태양의 그을림 선이나 소행성대에 걸리면 실패예요. 4장 16단계와 날마다 바뀌는 오늘의 정원이 있어요.",
      en: "Plant every seed across three planets (Moss, Tide and Dune), then press Launch. Pick a planet and use Plant and Prune to move flowers around. You win if the garden keeps turning until the harvest day; a planet that withers, collides, crosses the sun's scorch line or hits the asteroid belt ends the run. There are 16 stages in 4 chapters and a new daily garden every day.",
      ja: "三つの惑星(苔の星・潮の星・砂の星)に種をすべて植えてから「出発」を押します。惑星を選び「植える」「間引く」で花を移します。収穫の日まで庭が回り続ければ成功です。惑星が枯れる、ぶつかる、太陽の焦げ線や小惑星帯にかかると失敗です。4章16ステージと毎日変わる今日の庭があります。",
      zh: "把种子全部种到三颗行星（苔藓星、潮汐星、沙丘星）上，再按“出发”。选择行星后用“种花”“修剪”调整花的分布。花园一直转到收获日即成功；行星枯萎、相撞、进入太阳灼烧线或撞上小行星带则失败。共4章16关，另有每天更换的今日花园。",
      fr: "Plantez toutes les graines sur trois planètes (Mousse, Marée et Dune), puis appuyez sur Lancer. Choisissez une planète et utilisez Planter et Tailler pour répartir les fleurs. Vous gagnez si le jardin tourne jusqu'au jour de la récolte ; une planète qui se fane, entre en collision, franchit la ligne de brûlure ou touche la ceinture d'astéroïdes met fin à la partie. 16 niveaux en 4 chapitres et un jardin du jour, nouveau chaque jour.",
      es: "Planta todas las semillas en tres planetas (Musgo, Marea y Duna) y pulsa Lanzar. Elige un planeta y usa Plantar y Podar para repartir las flores. Ganas si el jardín gira hasta el día de la cosecha; un planeta que se marchita, choca, cruza la línea de quemadura del sol o toca el cinturón de asteroides termina la partida. Hay 16 niveles en 4 capítulos y un jardín nuevo cada día.",
    },
    rules: {
      ko: ["꽃 한 송이마다 궤도가 태양 쪽으로 6 당겨지고 행성이 조금 커져요. 안쪽 궤도일수록 빨리 돌아요.", "행성마다 필요한 꽃 수와 최대 꽃 수가 있어요. 필요한 수보다 적으면 20일째에 시들어요.", "씨앗은 모두 심어야 출발할 수 있어요. 2장부터는 그을림 선, 3장부터는 소행성대를 피해야 해요.", "두 행성이 닿으면 부딪혀요. 궤도가 겹쳐도 수확 전까지 두 행성이 만나지 않으면 괜찮아요. 4장은 이렇게 겹친 궤도로만 풀려요.", "가장 가까운 스침이 가장 안전한 정원만큼 넓으면 별 3개, 절반 이상이면 별 2개예요."],
      en: ["Each flower pulls its planet's orbit 6 closer to the sun and makes the planet a little bigger. Inner orbits turn faster.", "Each planet has a need and a cap. With fewer flowers than its need, it withers on day 20.", "Every seed must be planted before launch. From chapter 2 keep clear of the scorch line, from chapter 3 of the asteroid belt.", "Planets that touch collide. Overlapping orbits are fine if the two planets never meet before the harvest; chapter 4 can only be solved that way.", "Three stars when your closest pass is as wide as the safest garden's, two stars for at least half of it."],
      ja: ["花一本ごとに軌道が太陽へ6近づき、惑星が少し大きくなります。内側の軌道ほど速く回ります。", "惑星ごとに必要な花の数と最大の数があります。必要な数より少ないと20日目に枯れます。", "出発の前に種をすべて植えます。第2章からは焦げ線、第3章からは小惑星帯を避けます。", "触れ合った惑星は衝突します。軌道が重なっても、収穫まで二つが出会わなければ大丈夫です。第4章はその重なりでしか解けません。", "最接近が最も安全な庭と同じ広さなら星3つ、半分以上なら星2つです。"],
      zh: ["每朵花让行星轨道向太阳靠近6，行星也稍微变大。越靠内的轨道转得越快。", "每颗行星都有所需花数和最多花数。少于所需花数，会在第20天枯萎。", "出发前必须种下全部种子。从第2章起要避开灼烧线，从第3章起要避开小行星带。", "两颗行星相碰就会相撞。轨道重叠也没关系，只要两颗行星在收获前不相遇；第4章只能这样解。", "最近擦过的距离达到最安全花园的水平得3颗星，达到一半以上得2颗星。"],
      fr: ["Chaque fleur rapproche l'orbite de sa planète de 6 du soleil et la fait un peu grossir. Les orbites intérieures tournent plus vite.", "Chaque planète a un besoin et un maximum de fleurs. En dessous de son besoin, elle se fane au jour 20.", "Toutes les graines doivent être plantées avant le lancement. Dès le chapitre 2, évitez la ligne de brûlure ; dès le chapitre 3, la ceinture d'astéroïdes.", "Deux planètes qui se touchent entrent en collision. Des orbites qui se chevauchent passent si les planètes ne se croisent pas avant la récolte ; le chapitre 4 ne se résout qu'ainsi.", "Trois étoiles si votre passage le plus serré est aussi large que celui du jardin le plus sûr, deux étoiles pour au moins la moitié."],
      es: ["Cada flor acerca la órbita de su planeta 6 al sol y lo hace un poco más grande. Las órbitas interiores giran más rápido.", "Cada planeta tiene un mínimo y un máximo de flores. Con menos de su mínimo, se marchita el día 20.", "Hay que plantar todas las semillas antes de lanzar. Desde el capítulo 2 evita la línea de quemadura; desde el capítulo 3, el cinturón de asteroides.", "Dos planetas que se tocan chocan. Las órbitas superpuestas valen si los planetas no se encuentran antes de la cosecha; el capítulo 4 solo se resuelve así.", "Tres estrellas si tu paso más cercano es tan amplio como el del jardín más seguro, dos si llega a la mitad."],
    },
    faqs: [
      {
        q: { ko: "행성이 자꾸 부딪혀요.", en: "My planets keep colliding.", ja: "惑星がぶつかってばかりです。", zh: "行星总是相撞。", fr: "Mes planètes se percutent.", es: "Mis planetas chocan siempre." },
        a: { ko: "꽃을 많이 심은 행성의 궤도가 안쪽 행성 쪽으로 당겨진 탓이에요. 남는 씨앗을 다른 행성으로 옮겨 궤도 사이를 벌리거나, 꽃 수로 속도를 바꿔 두 행성이 수확 전까지 만나지 않게 해 보세요. 겹친 궤도는 판 위에 노란 점선으로 보여요.", en: "A heavily planted planet's orbit has been pulled in toward its neighbour. Move spare seeds to another planet to widen the gap, or change the flower counts so the two planets' speeds keep them apart until the harvest. Overlapping orbits show as amber dashed rings.", ja: "花を多く植えた惑星の軌道が隣の惑星へ引き寄せられたためです。余った種を別の惑星へ移して間を広げるか、花の数で速さを変えて収穫まで出会わないようにしましょう。重なった軌道は黄色の点線で表示されます。", zh: "花种得多的行星轨道被拉向了相邻行星。把多余的种子移到别的行星以拉开距离，或改变花的数量调整速度，让两颗行星在收获前不相遇。重叠的轨道会显示为黄色虚线。", fr: "L'orbite d'une planète très fleurie s'est rapprochée de sa voisine. Déplacez les graines en trop vers une autre planète pour élargir l'écart, ou changez le nombre de fleurs pour que leurs vitesses les tiennent éloignées jusqu'à la récolte. Les orbites qui se chevauchent sont en pointillés ambre.", es: "La órbita de un planeta con muchas flores se acercó a la de su vecino. Mueve las semillas sobrantes a otro planeta para abrir hueco, o cambia el número de flores para que sus velocidades los mantengan separados hasta la cosecha. Las órbitas superpuestas se ven en ámbar discontinuo." },
      },
      {
        q: { ko: "별 3개는 어떻게 받나요?", en: "How do I get three stars?", ja: "星3つを取るには？", zh: "怎样得到3颗星？", fr: "Comment obtenir trois étoiles ?", es: "¿Cómo consigo tres estrellas?" },
        a: { ko: "수확하면 그 판에서 두 행성이 가장 가까이 스친 거리가 나와요. 그 거리가 이 단계에서 가장 안전한 정원과 같으면 별 3개예요. 결과 화면에 내 기록과 가장 안전한 정원의 기록이 함께 나와요.", en: "A harvest shows the closest pass between two planets during the run. Match the closest pass of the stage's safest garden for three stars; the result screen shows both numbers.", ja: "収穫すると、その回で二つの惑星が最も近づいた距離が出ます。それがこのステージで最も安全な庭と同じなら星3つです。結果画面に両方の数字が出ます。", zh: "收获后会显示本次两颗行星最近擦过的距离。与本关最安全花园的距离相同即得3颗星，结果画面会同时显示两个数字。", fr: "Une récolte affiche le passage le plus serré entre deux planètes pendant la partie. Égalez celui du jardin le plus sûr du niveau pour trois étoiles ; l'écran de résultat montre les deux nombres.", es: "Al cosechar se muestra el paso más cercano entre dos planetas durante la partida. Iguala el del jardín más seguro del nivel para conseguir tres estrellas; la pantalla de resultado muestra ambos números." },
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
      ko: "위쪽 바다 지도에 다음 파도 세 개가 보여요. 한 턴에 행동 2번으로 건물을 옮기거나(마을회관은 2번), 고정하거나, 고래를 달랜 뒤 ‘파도 맞기’를 눌러요. 15단계는 세 장으로 나뉘고, 매일 13파도짜리 오늘의 항해가 새로 열려요.",
      en: "The sea chart at the top shows the next three waves. Each turn you get two actions: move a building (the town hall takes both), brace one, or soothe the whale, then press Meet the wave. 15 stages come in three chapters, and a new 13-wave voyage opens every day.",
      ja: "上の海図に次の波が三つ見えます。1ターンの行動2回で建物を移す（町役場は2回）、固定する、クジラをなだめるを選び、「波を受ける」を押します。15ステージは3章に分かれ、毎日13波の「今日の航海」が開きます。",
      zh: "上方的海图显示接下来的三波海浪。每回合有2次行动：移动建筑（镇公所要用2次）、加固或安抚鲸鱼，然后点“迎接海浪”。15关分为三章，每天还会开放一次13波的今日航行。",
      fr: "La carte marine en haut montre les trois prochaines vagues. Chaque tour donne deux actions : déplacer un bâtiment (la mairie en prend deux), en arrimer un ou apaiser la baleine, puis Affronter la vague. 15 niveaux en trois chapitres, et un nouveau voyage de 13 vagues chaque jour.",
      es: "La carta marina de arriba muestra las tres próximas olas. Cada turno tienes dos acciones: mover un edificio (el ayuntamiento cuesta las dos), amarrar uno o calmar a la ballena; luego pulsa Recibir la ola. 15 niveles en tres capítulos y una travesía nueva de 13 olas cada día.",
    },
    rules: {
      ko: ["파도가 잠기게 하는 칸의 건물은 튼튼함 1을 잃어요. 고정한 건물은 그 파도만 견뎌요.", "집이나 마을회관이 0이 되면 항해가 끝나요. 정원은 잃어도 되지만 살아 있으면 파도마다 피로를 2 줄여요.", "파도마다 피로가 3 + 바다 세기 + 기울기×2만큼 쌓이고, 숨쉬기는 8을 덜어 줘요. 피로 100이면 실패해요.", "따개비 암초 칸에는 아무것도 둘 수 없어요."],
      en: ["Buildings on plots the wave floods lose 1 health. A braced building holds through that one wave.", "If a house or the town hall reaches 0, the voyage ends. The garden may be lost, but while it lives it takes 2 fatigue off every wave.", "Every wave adds 3 + sea strain + 2 × tilt fatigue, and a breath takes 8 off. At 100 fatigue the voyage fails.", "Nothing can stand on a barnacle reef."],
      ja: ["波が沈めるマスの建物は耐久を1失います。固定した建物はその波だけ耐えます。", "家か町役場が0になると航海は終わりです。庭は失ってもかまいませんが、残っていれば波ごとに疲労を2減らします。", "波ごとに疲労が3＋海の荒さ＋傾き×2たまり、息つぎで8減ります。疲労100で失敗です。", "フジツボの岩礁には何も置けません。"],
      zh: ["海浪淹没的格子上的建筑失去1点耐久。加固过的建筑只能挡住那一波。", "房屋或镇公所耐久降到0，航行就结束。花园可以失去，但只要还在，每波减少2点疲劳。", "每一波增加 3＋海况＋倾斜×2 的疲劳，换气减少8点。疲劳到100即失败。", "藤壶礁上什么都不能放。"],
      fr: ["Un bâtiment sur une case inondée perd 1 de solidité. Un bâtiment arrimé tient pendant cette seule vague.", "Si une maison ou la mairie tombe à 0, le voyage s'arrête. Le jardin peut être perdu, mais tant qu'il vit il retire 2 de fatigue à chaque vague.", "Chaque vague ajoute 3 + force de la mer + 2 × gîte de fatigue ; un souffle en retire 8. À 100, le voyage échoue.", "Rien ne peut se poser sur un récif de balanes."],
      es: ["Un edificio en una casilla inundada pierde 1 de solidez. Un edificio amarrado aguanta solo esa ola.", "Si una casa o el ayuntamiento llega a 0, la travesía termina. El jardín se puede perder, pero mientras viva quita 2 de cansancio en cada ola.", "Cada ola suma 3 + fuerza del mar + 2 × escora de cansancio, y un respiro quita 8. Con 100 de cansancio, fracasas.", "Nada puede ir sobre un arrecife de percebes."],
    },
    faqs: [
      {
        q: { ko: "다음 파도가 어디를 덮치는지 알 수 있나요?", en: "Can I see where the next wave hits?", ja: "次の波がどこに来るかわかりますか？", zh: "能看出下一波会淹到哪里吗？", fr: "Peut-on voir où frappera la prochaine vague ?", es: "¿Puedo ver dónde golpeará la próxima ola?" },
        a: { ko: "네. 파란 점선 칸이 다음에 잠기는 칸이고, 바다 지도 카드에는 그다음 두 파도까지 잠기는 칸이 그려져 있어요. 2장부터는 바로 다음 파도만 피하면 그다음 파도에 막히니 세 장을 함께 보세요.", en: "Yes. Blue dashed plots flood next, and the chart cards map the two waves after that. From chapter 2, dodging only the next wave walks you into the one after, so read all three cards.", ja: "はい。青い点線のマスが次に沈み、海図のカードにはその次の二つの波まで描かれています。2章からは次の波だけ避けるとその次で詰まるので、三枚をまとめて読みましょう。", zh: "可以。蓝色虚线格是下一波会淹的格子，海图卡片还画出了之后两波。第2章起只躲下一波会在再下一波卡住，要三张一起看。", fr: "Oui. Les cases en pointillés bleus seront inondées, et les cartes marines montrent les deux vagues suivantes. Dès le chapitre 2, n'esquiver que la prochaine vague mène droit dans la suivante : lisez les trois cartes.", es: "Sí. Las casillas con línea azul se inundan después, y las cartas marinas muestran las dos olas siguientes. Desde el capítulo 2, esquivar solo la próxima ola te mete en la siguiente: lee las tres cartas." },
      },
      {
        q: { ko: "실수로 옮겼어요.", en: "I moved the wrong building.", ja: "間違えて移しました。", zh: "我移错了建筑。", fr: "J'ai déplacé le mauvais bâtiment.", es: "Moví el edificio equivocado." },
        a: { ko: "파도를 맞기 전이라면 되돌리기로 이번 턴의 행동을 하나씩 취소할 수 있어요.", en: "Before you meet the wave, Undo takes back this turn's actions one at a time.", ja: "波を受ける前なら「戻す」でこのターンの行動を一つずつ取り消せます。", zh: "在迎接海浪之前，可用“撤销”逐个取消本回合的行动。", fr: "Avant d'affronter la vague, Annuler reprend les actions du tour une par une.", es: "Antes de recibir la ola, Deshacer revierte las acciones del turno una a una." },
      },
      {
        q: { ko: "별은 어떻게 받나요?", en: "How do I earn stars?", ja: "星はどうすればもらえますか？", zh: "怎样获得星星？", fr: "Comment gagner des étoiles ?", es: "¿Cómo gano estrellas?" },
        a: { ko: "항구에 도착하면 1개, 건물이 한 번도 다치지 않으면 1개, 도착할 때 피로가 40 이하이면 1개를 받아요.", en: "One for reaching harbour, one if no building is ever damaged, and one if the whale's fatigue is 40 or less when you arrive.", ja: "港に着けば1つ、建物が一度も傷まなければ1つ、到着時の疲労が40以下なら1つです。", zh: "抵达港口得1颗，建筑从未受损得1颗，抵达时疲劳不超过40再得1颗。", fr: "Une pour atteindre le port, une si aucun bâtiment n'est touché, une si la fatigue est de 40 ou moins à l'arrivée.", es: "Una por llegar al puerto, otra si ningún edificio sufre daños y otra si el cansancio es de 40 o menos al llegar." },
      },
    ],
  },
  "inwang-after-rain": {
    origin: {
      ko: "인왕 비 갠 뒤는 OIYO가 2026년에 만든 수묵화 게임입니다. 겸재 정선의 「인왕제색도」에서 영감을 받아, 비 갠 뒤 안개가 걷히는 인왕산을 새로 그린 수묵화로 옮기고, 지울수록 시대가 엉뚱하게 바뀌는 장난을 더했습니다.",
      en: "After the Rain on Inwang is an OIYO original ink-painting game from 2026. It takes its scene from Clearing After Rain on Mount Inwang by the Joseon painter Jeong Seon, redraws the mountain as the mist lifts, and adds a joke: the more you clear, the stranger the era becomes.",
      ja: "雨上がりの仁王山は、OIYOが2026年に作った水墨画ゲームです。朝鮮時代の画家・鄭敾の「仁王霽色図」に着想を得て、雨上がりに霧が晴れる仁王山を新しく描いた水墨画で表し、消すほど時代がとんでもなく変わる遊びを加えました。",
      zh: "雨后仁王山是 OIYO 在2026年制作的水墨画游戏，灵感来自朝鲜时代画家郑敾的《仁王霁色图》，用重新绘制的水墨画再现雨后雾散的仁王山，并加入越擦时代越离谱的玩笑。",
      fr: "Inwang après la pluie est un jeu de lavis créé par OIYO en 2026. Il s'inspire de L'Éclaircie sur le mont Inwang du peintre coréen Jeong Seon, redessine la montagne quand la brume se lève, et ajoute une plaisanterie : plus on efface, plus l'époque devient étrange.",
      es: "Inwang tras la lluvia es un juego de pintura a tinta creado por OIYO en 2026. Se inspira en Despejando tras la lluvia en el monte Inwang del pintor coreano Jeong Seon, redibuja la montaña mientras se levanta la niebla y añade una broma: cuanto más borras, más extraña se vuelve la época.",
    },
    how: {
      ko: "화면을 문지르면 바람이 불어 안개가 걷힙니다. 아래 먹 원이 가장 작아질 때 시작한 획은 큰바람이 되어 넓게 지워져요. 목표 비율만큼 걷어 내거나 붉은 점으로 표시된 숨은 그림을 모두 찾으면 다음 단계로 갑니다. 조선, 서울, 2097년, 웜홀 너머 용궁 하늘, 뒤집힌 인왕산을 지나 16단계를 마치면 끝입니다.",
      en: "Rub the screen and the wind lifts the mist. A stroke started when the ink ring at the bottom is smallest becomes a strong gust that clears a wide path. Clear the goal share or find every hidden picture marked by a red dot to move on. Pass through Joseon, Seoul, 2097, a dragon sky beyond a wormhole and an upside-down Inwang to finish all 16 stages.",
      ja: "画面をこすると風が吹いて霧が晴れます。下の墨の輪がいちばん小さくなった時に始めた一筆は強風になり、広く消せます。目標の割合まで晴らすか、赤い点で示された隠し絵をすべて見つければ次の段階へ。朝鮮、ソウル、2097年、ワームホールの先の竜の空、逆さまの仁王山を経て16段階を終えればクリアです。",
      zh: "擦动屏幕就会起风吹散雾气。在下方墨圈最小时起笔会刮起大风，一次擦开一大片。擦开目标比例，或找到所有用红点标出的隐藏画，就能进入下一关。经过朝鲜、首尔、2097年、虫洞那头的龙宫天空和倒过来的仁王山，完成16关即通关。",
      fr: "Frottez l'écran et le vent dissipe la brume. Un trait commencé quand l'anneau d'encre en bas est le plus petit devient une rafale qui dégage une large bande. Atteignez la part visée ou trouvez toutes les images cachées marquées d'un point rouge pour avancer. Traversez Joseon, Séoul, 2097, un ciel de dragons et un Inwang à l'envers pour finir les 16 étapes.",
      es: "Frota la pantalla y el viento disipa la niebla. Un trazo empezado cuando el anillo de tinta de abajo es más pequeño se vuelve una ráfaga que despeja una franja amplia. Despeja el porcentaje objetivo o encuentra todas las imágenes ocultas marcadas con un punto rojo para avanzar. Pasa por Joseon, Seúl, 2097, un cielo de dragones y un Inwang al revés para completar las 16 etapas.",
    },
    rules: {
      ko: ["박에 맞춰 시작한 획은 ‘바람 장단’ 콤보가 되고, 콤보가 쌓일수록 한 획의 점수가 커집니다. 한 박을 건너뛰면 콤보가 끊겨요.", "숨은 그림을 찾으면 150점, 셀카 찍는 등산객을 찾으면 500점입니다. 단계를 깨면 남은 시간도 점수가 됩니다.", "단계마다 산바람·소나기·짙은 안개·해 질 녘 가운데 하나가 붙고, 시간이 지나면 안개가 다시 차오릅니다.", "시대가 바뀔수록 스쿠터 탄 선비, 지하철 호랑이, 떡 배달 로봇, 아파트를 진 거북 같은 엉뚱한 그림이 커지고 움직입니다.", "제한 시간 안에 못 걷어 내면 판이 끝나고 결과 카드에 도달한 시대가 표시됩니다."],
      en: ["A stroke started on the beat builds a wind combo, and each combo makes a stroke worth more. Skipping a beat breaks the combo.", "A hidden picture is worth 150 points and the selfie-taking hikers 500. Clearing a stage turns the time left into points too.", "Each stage draws a mountain wind, a shower, thick fog or sunset, and the mist creeps back over time.", "As the eras change, odd pictures such as a scholar on a scooter, a subway tiger, a rice-cake delivery robot and a turtle carrying apartments grow bigger and move.", "If time runs out before you clear the stage, the run ends and the result card shows the era you reached."],
      ja: ["拍子に合わせて始めた一筆は「風の拍子」コンボになり、コンボが重なるほど一筆の点が大きくなります。一拍飛ばすとコンボが切れます。", "隠し絵は150点、自撮りする登山客は500点。段階をクリアすると残り時間も点になります。", "段階ごとに山風・にわか雨・濃い霧・夕暮れのどれかが付き、時間がたつと霧がまた満ちてきます。", "時代が変わるほど、スクーターに乗る士人、地下鉄の虎、餅配達ロボット、マンションを背負った亀のような妙な絵が大きくなり、動きます。", "制限時間内に晴らせないと終了し、結果カードに到達した時代が表示されます。"],
      zh: ["踩准节拍起笔会累积“风之节拍”连击，连击越多每一笔的分数越高。跳过一拍连击就会中断。", "找到隐藏画得150分，找到自拍的登山客得500分。过关时剩余时间也会变成分数。", "每关会抽到山风、阵雨、浓雾或黄昏之一，雾气也会随时间重新弥漫。", "时代越往后，骑滑板车的书生、地铁老虎、送年糕的机器人、背着公寓的乌龟这些离谱的画会越来越大并动起来。", "限时内没能擦开就会结束，结果卡上会显示你到达的时代。"],
      fr: ["Un trait commencé sur le temps lance un combo de vent, et chaque combo augmente la valeur d'un trait. Sauter un temps casse le combo.", "Une image cachée vaut 150 points et les randonneurs en selfie 500. Réussir une étape convertit aussi le temps restant en points.", "Chaque étape tire un vent de montagne, une averse, un brouillard épais ou un coucher de soleil, et la brume revient avec le temps.", "Au fil des époques, des images loufoques comme un lettré en scooter, un tigre dans le métro, un robot livreur de gâteaux de riz et une tortue portant des immeubles grandissent et s'animent.", "Si le temps s'écoule avant d'avoir dégagé l'étape, la partie s'arrête et la carte de résultat indique l'époque atteinte."],
      es: ["Un trazo empezado al pulso suma un combo de viento, y cada combo hace que un trazo valga más. Saltarse un pulso rompe el combo.", "Una imagen oculta vale 150 puntos y los excursionistas haciéndose un selfi, 500. Superar una etapa convierte también el tiempo restante en puntos.", "Cada etapa trae viento de montaña, chubasco, niebla espesa o atardecer, y la niebla vuelve con el tiempo.", "Según cambian las épocas, imágenes absurdas como un erudito en scooter, un tigre en el metro, un robot repartidor de pasteles de arroz y una tortuga que carga edificios crecen y se mueven.", "Si se acaba el tiempo antes de despejar la etapa, la partida termina y la tarjeta de resultado muestra la época alcanzada."],
    },
    faqs: [
      {
        q: { ko: "친구와 같은 판으로 겨룰 수 있나요?", en: "Can I race a friend on the same board?", ja: "友だちと同じ盤で競えますか？", zh: "能和朋友在同一局里比拼吗？", fr: "Puis-je affronter un ami sur la même partie ?", es: "¿Puedo competir con un amigo en la misma partida?" },
        a: { ko: "네. 결과 카드의 ‘친구에게 도전장’이 판 번호가 담긴 링크를 만들어요. 같은 판 번호에서는 숨은 그림의 자리와 날씨가 똑같아요.", en: "Yes. The challenge button on the result card makes a link with the board number. The same number gives the same hidden pictures and weather.", ja: "はい。結果カードの「友だちに挑戦状」で盤番号入りのリンクを作れます。同じ盤番号なら隠し絵の位置と天気が同じです。", zh: "可以。结果卡上的“向朋友挑战”会生成带局号的链接，同一局号里隐藏画的位置和天气完全相同。", fr: "Oui. Le bouton de défi de la carte de résultat crée un lien avec le numéro de partie. Le même numéro donne les mêmes images cachées et la même météo.", es: "Sí. El botón de reto de la tarjeta de resultado crea un enlace con el número de partida. El mismo número da las mismas imágenes ocultas y el mismo tiempo." },
      },
      {
        q: { ko: "소리나 진동을 끌 수 있나요?", en: "Can I turn off sound or vibration?", ja: "音や振動は切れますか？", zh: "可以关闭声音或振动吗？", fr: "Puis-je couper le son ou les vibrations ?", es: "¿Puedo quitar el sonido o la vibración?" },
        a: { ko: "아래 왼쪽의 소리 버튼과 오른쪽의 진동 버튼으로 끄고 켤 수 있고, 설정은 기기에 저장돼요.", en: "Yes, with the sound button at the bottom left and the vibration button at the bottom right. The setting is saved on your device.", ja: "左下の音ボタンと右下の振動ボタンで切り替えられ、設定は端末に保存されます。", zh: "可以，用左下角的声音按钮和右下角的振动按钮切换，设置会保存在设备上。", fr: "Oui, avec le bouton son en bas à gauche et le bouton vibration en bas à droite. Le réglage est enregistré sur l'appareil.", es: "Sí, con el botón de sonido abajo a la izquierda y el de vibración abajo a la derecha. El ajuste se guarda en tu dispositivo." },
      },
    ],
  },
  "seodang-nap": {
    origin: {
      ko: "서당 몰래 졸기는 OIYO가 2026년에 만든 원터치 게임입니다. 단원 김홍도의 풍속화 「서당」에서 영감을 받아, 훈장님 눈을 피해 꾸벅꾸벅 조는 학동을 새로 그린 디오라마 그림으로 옮겼습니다.",
      en: "Sneaky Nap at Seodang is an OIYO original one-touch game from 2026. It takes its scene from Village School, a genre painting by the Joseon artist Kim Hong-do, and redraws the pupil nodding off behind the teacher's back as a little diorama.",
      ja: "書堂でこっそり居眠りは、OIYOが2026年に作ったワンタッチゲームです。朝鮮時代の画家・金弘道の風俗画「書堂」に着想を得て、先生の目を盗んでこっくり居眠りする学童を新しく描いたジオラマで表しました。",
      zh: "书堂偷偷打瞌睡是 OIYO 在2026年制作的单键游戏，灵感来自朝鲜时代画家金弘道的风俗画《书堂》，用重新绘制的立体模型画面再现学童躲着先生偷偷打盹的场景。",
      fr: "Sieste en douce au seodang est un jeu à une touche créé par OIYO en 2026. Il s'inspire de L'École du village, scène de genre du peintre coréen Kim Hong-do, et redessine en petit diorama l'élève qui pique du nez dans le dos du maître.",
      es: "Siesta a escondidas en el seodang es un juego de un toque creado por OIYO en 2026. Se inspira en La escuela del pueblo, escena costumbrista del pintor coreano Kim Hong-do, y redibuja como un pequeño diorama al alumno que cabecea a espaldas del maestro.",
    },
    how: {
      ko: "화면을 꾹 누르고 있으면 학동이 졸면서 졸음 점수가 오르고, 오래 누를수록 배율이 커집니다. 훈장님이 고개를 들기 전에 헛기침·책장 넘김·안경 고침·회초리·옆자리 고자질 같은 신호가 오면 손을 떼세요. 보고 있을 때 누르고 있으면 회초리를 맞고 목숨 하나를 잃습니다. 제한 시간 안에 목표 점수를 채우면 다음 단계, 25단계를 마치면 졸업입니다.",
      en: "Hold the screen and the pupil dozes, earning nap points with a multiplier that grows the longer you hold. Before the teacher looks up he gives a sign: a cough, a page turn, fixing his glasses, lifting the rod or a classmate telling on you. Let go then. Holding while he watches costs a smack of the rod and one life. Reach the goal before time runs out to move on, and graduate after 25 stages.",
      ja: "画面を押し続けると学童が居眠りして居眠り点が増え、長く押すほど倍率が上がります。先生が顔を上げる前に咳払い・ページめくり・眼鏡直し・ムチ・隣の告げ口などの合図が来たら手を離しましょう。見られている間に押していると、ムチを受けて命を一つ失います。制限時間内に目標点を満たせば次の段階へ、25段階で卒業です。",
      zh: "按住屏幕学童就会打盹、累积瞌睡分，按得越久倍率越高。先生抬头前会有信号：咳嗽、翻书、扶眼镜、举戒尺或邻座告状，这时要松手。先生看着时还按着就会挨一下戒尺、失去一条命。限时内达成目标分即可进入下一关，完成25关即毕业。",
      fr: "Maintenez l'écran : l'élève somnole et gagne des points de sieste, avec un multiplicateur qui grandit tant que vous tenez. Avant de lever les yeux, le maître donne un signe : toux, page tournée, lunettes ajustées, baguette levée ou camarade qui vous dénonce. Relâchez alors. Tenir pendant qu'il regarde coûte un coup de baguette et une vie. Atteignez l'objectif avant la fin du temps, et obtenez votre diplôme après 25 étapes.",
      es: "Mantén pulsada la pantalla y el alumno dormita, sumando puntos de siesta con un multiplicador que crece cuanto más aguantas. Antes de levantar la vista, el maestro da una señal: tos, pasar página, ajustarse las gafas, levantar la vara o un compañero que te delata. Suelta entonces. Si sigues pulsando mientras mira, recibes un varazo y pierdes una vida. Llega a la meta antes de que acabe el tiempo y gradúate tras 25 etapas.",
    },
    rules: {
      ko: ["천자문 낭독 장단(하늘·천·따·지)의 박에 맞춰 누르거나 떼면 ‘장단 졸기’ 콤보가 붙고, 콤보마다 졸음 배율이 올라갑니다.", "목숨은 셋입니다. 훈장님이 보는 동안 누르고 있거나 새로 누르면 하나를 잃어요.", "신호 가운데 일부는 가짜예요. 단계가 오르면 연속 확인과 빠른 고개 돌리기가 섞입니다.", "옆자리 학동의 스마트폰에 알림이 오면 훈장님이 잠깐 한눈을 팔고, 그동안 졸음 점수가 1.5배입니다.", "단계를 깨면 남은 시간이 보너스 점수로 바뀝니다."],
      en: ["Press or release on the beat of the Thousand Character chant to build a nap combo, and each combo raises your nap multiplier.", "You have three lives. Holding or pressing while the teacher watches costs one.", "Some signs are fake. Later stages add double checks and quick glances.", "When a classmate's hidden phone buzzes, the teacher looks away for a moment and nap points count 1.5 times.", "Clearing a stage turns the time left into bonus points."],
      ja: ["千字文の朗読の拍子に合わせて押すか離すと「拍子居眠り」コンボが付き、コンボごとに居眠り倍率が上がります。", "命は3つ。先生が見ている間に押していたり新しく押したりすると1つ失います。", "合図の一部はフェイクです。段階が上がると連続確認や素早い振り向きも混ざります。", "隣の学童のスマホに通知が来ると先生が一瞬よそ見をし、その間は居眠り点が1.5倍です。", "段階をクリアすると残り時間がボーナス点になります。"],
      zh: ["跟着千字文朗读的节拍按下或松开，就能累积“节拍打盹”连击，每次连击都会提高瞌睡倍率。", "共有三条命。先生看着时按住或新按下都会失去一条。", "部分信号是假的。关卡越往后，还会出现连续确认和快速回头。", "邻座学童藏着的手机来消息时，先生会分神片刻，期间瞌睡分按1.5倍计算。", "过关时剩余时间会变成奖励分。"],
      fr: ["Appuyez ou relâchez sur le rythme de la récitation du Texte des mille caractères pour enchaîner un combo de sieste, qui augmente votre multiplicateur.", "Vous avez trois vies. Tenir ou appuyer pendant que le maître regarde en coûte une.", "Certains signes sont des leurres. Les étapes avancées ajoutent des doubles vérifications et des coups d'œil rapides.", "Quand le téléphone caché d'un camarade vibre, le maître détourne les yeux un instant et les points de sieste comptent 1,5 fois.", "Réussir une étape convertit le temps restant en points bonus."],
      es: ["Pulsa o suelta al ritmo de la recitación del Texto de los mil caracteres para sumar un combo de siesta, que aumenta tu multiplicador.", "Tienes tres vidas. Pulsar o mantener mientras el maestro mira te cuesta una.", "Algunas señales son falsas. Las etapas avanzadas añaden dobles comprobaciones y miradas rápidas.", "Cuando vibra el móvil escondido de un compañero, el maestro se distrae un momento y los puntos de siesta cuentan 1,5 veces.", "Superar una etapa convierte el tiempo restante en puntos extra."],
    },
    faqs: [
      {
        q: { ko: "친구와 같은 판으로 겨룰 수 있나요?", en: "Can I race a friend on the same board?", ja: "友だちと同じ盤で競えますか？", zh: "能和朋友在同一局里比拼吗？", fr: "Puis-je affronter un ami sur la même partie ?", es: "¿Puedo competir con un amigo en la misma partida?" },
        a: { ko: "네. 결과 카드의 ‘친구에게 도전장’이 판 번호가 담긴 링크를 만들어요. 같은 판 번호에서는 훈장님의 신호 순서와 가짜 신호가 똑같아요.", en: "Yes. The challenge button on the result card makes a link with the board number. The same number gives the same order of signs and fakes.", ja: "はい。結果カードの「友だちに挑戦状」で盤番号入りのリンクを作れます。同じ盤番号なら先生の合図の順番とフェイクが同じです。", zh: "可以。结果卡上的“向朋友挑战”会生成带局号的链接，同一局号里先生的信号顺序和假信号完全相同。", fr: "Oui. Le bouton de défi de la carte de résultat crée un lien avec le numéro de partie. Le même numéro donne les mêmes signes et les mêmes leurres.", es: "Sí. El botón de reto de la tarjeta de resultado crea un enlace con el número de partida. El mismo número da las mismas señales y engaños." },
      },
      {
        q: { ko: "소리나 진동을 끌 수 있나요?", en: "Can I turn off sound or vibration?", ja: "音や振動は切れますか？", zh: "可以关闭声音或振动吗？", fr: "Puis-je couper le son ou les vibrations ?", es: "¿Puedo quitar el sonido o la vibración?" },
        a: { ko: "아래 왼쪽의 소리 버튼과 오른쪽의 진동 버튼으로 끄고 켤 수 있고, 설정은 기기에 저장돼요.", en: "Yes, with the sound button at the bottom left and the vibration button at the bottom right. The setting is saved on your device.", ja: "左下の音ボタンと右下の振動ボタンで切り替えられ、設定は端末に保存されます。", zh: "可以，用左下角的声音按钮和右下角的振动按钮切换，设置会保存在设备上。", fr: "Oui, avec le bouton son en bas à gauche et le bouton vibration en bas à droite. Le réglage est enregistré sur l'appareil.", es: "Sí, con el botón de sonido abajo a la izquierda y el de vibración abajo a la derecha. El ajuste se guarda en tu dispositivo." },
      },
    ],
  },
  "bell-warden": {
    origin: {
      ko: "마지막 종지기는 OIYO가 2026년에 만든 3D 던전 액션이에요. ‘빛이 곧 힘’이라는 규칙 하나에서 시작해, 등불을 든 종지기가 저절로 울리는 열두 종을 멈추러 땅 밑으로 내려가는 이야기가 됐어요.",
      en: "The Last Bell-Warden is a 3D dungeon action game OIYO made in 2026. It grew from one rule, light is strength, into the tale of a warden with a lantern who goes underground to silence twelve bells that ring by themselves.",
      ja: "最後の鐘守は、OIYOが2026年に作った3Dダンジョンアクションです。「光がそのまま力になる」というひとつの決まりから、灯を持つ鐘守がひとりでに鳴る十二の鐘を止めに地下へ降りる物語になりました。",
      zh: "最后的守钟人是OIYO于2026年制作的3D地牢动作游戏。它从“光就是力量”这一条规则开始，写成了守钟人提着灯走入地下，让十二口自己鸣响的钟停下来的故事。",
      fr: "Le Dernier Sonneur est un jeu d’action 3D créé par OIYO en 2026. Il part d’une seule règle, la lumière fait la force, et raconte la descente d’un sonneur, lanterne en main, vers douze cloches qui sonnent toutes seules.",
      es: "El último campanero es un juego de acción 3D creado por OIYO en 2026. Nació de una sola regla, la luz es fuerza, y cuenta cómo un campanero baja con su farol a callar doce campanas que suenan solas.",
    },
    how: {
      ko: "무기 하나를 고르고 내려가 방마다 두 무리의 적과 보스를 쓰러뜨리세요. 불 켜진 화로 곁의 적은 훨씬 아프게 맞고, 어둠 속의 적은 덜 아파해요. 보스가 불을 끄면 등불을 터뜨리거나 화로를 쳐서 다시 켜세요. 방을 치울 때마다 새 무기, 벼리기, 등불의 힘 가운데 하나를 골라요.",
      en: "Pick one weapon, go down, and beat two waves and a boss at every bell. Foes standing near a lit brazier take far more damage, and foes in the dark take less. When a boss snuffs the fires, burst your lantern or strike a brazier to light it again. After each fight choose a new weapon, a sharper edge or a power for your lantern.",
      ja: "武器をひとつ選んで降り、鐘ごとに二組の敵とボスを倒しましょう。火のついた火鉢のそばの敵には大きく効き、暗がりの敵にはあまり効きません。ボスが火を消したら、灯をはじけさせるか火鉢を叩いてつけ直します。戦いのあとは、新しい武器、鍛え、灯の力からひとつを選びます。",
      zh: "选一件武器下去，在每口钟前击败两拨敌人和一位首领。站在点燃火盆旁的敌人受伤更重，黑暗里的敌人受伤较轻。首领熄灭火焰时，爆发提灯或敲击火盆重新点亮。每场战斗后，从新武器、锻打、提灯之力中选一项。",
      fr: "Choisissez une arme, descendez et battez à chaque cloche deux vagues et un boss. Les ennemis près d’un brasero allumé souffrent bien plus, ceux dans le noir bien moins. Si un boss éteint les feux, faites éclater la lanterne ou frappez un brasero. Après chaque combat, prenez une arme, un affûtage ou un pouvoir de lanterne.",
      es: "Elige un arma, baja y vence en cada campana a dos oleadas y un jefe. Los enemigos junto a un brasero encendido sufren mucho más; en la oscuridad, menos. Si un jefe apaga los fuegos, haz estallar el farol o golpea un brasero. Tras cada combate escoge arma nueva, un temple o un poder del farol.",
    },
    rules: {
      ko: [
        "베기를 이어 누르면 연속 공격이 되고, 마지막 한 방이 가장 세요. 구르는 동안에는 맞지 않아요.",
        "공격은 모두 바닥에 미리 보여요. 큰 종소리는 기둥 뒤에 숨거나 물결이 닿는 순간 구르면 피할 수 있어요.",
        "보스가 달려들 때 기둥 앞에서 비키면 기둥에 부딪혀 크게 비틀거려요.",
        "종은 모두 열둘이고 세 개마다 쉬어 갈 자리가 생겨, 다음에는 거기서 시작할 수 있어요.",
        "종 하나를 멈출 때마다 자동으로 저장돼요. 찾은 무기는 무기 도감에 남아요.",
      ],
      en: [
        "Keep attacking to chain blows; the last one hits hardest. You cannot be hurt while rolling.",
        "Every attack shows on the floor first. Hide behind a pillar from the great toll, or roll as the wave reaches you.",
        "Step aside in front of a pillar when a boss charges and it will crash and stagger.",
        "There are twelve bells. Every third one becomes a place you can start from next time.",
        "Your run is saved after each bell, and every weapon you find stays in the armory.",
      ],
      ja: [
        "続けて斬ると連撃になり、最後の一撃がいちばん重いです。転がっている間は当たりません。",
        "攻撃はすべて先に床に見えます。大きな鐘の音は柱の後ろに隠れるか、波が届く瞬間に転がって避けましょう。",
        "ボスが突進してきたら柱の前で横によけると、柱にぶつかって大きくよろめきます。",
        "鐘は全部で十二。三つごとに、次からそこで始められる場所ができます。",
        "鐘をひとつ止めるたびに自動で保存され、見つけた武器は武器図鑑に残ります。",
      ],
      zh: [
        "连续挥砍会形成连击，最后一下最重。翻滚时不会受伤。",
        "所有攻击都会先显示在地面上。大钟声可以躲在柱子后，或在波纹到达的瞬间翻滚。",
        "首领冲撞时在柱子前闪开，它会撞上柱子，踉跄很久。",
        "一共十二口钟，每过三口就多一处可以直接开始的地方。",
        "每停下一口钟都会自动保存，找到的武器会留在武器图鉴里。",
      ],
      fr: [
        "Enchaînez les coups : le dernier frappe le plus fort. On ne peut pas être touché pendant une roulade.",
        "Chaque attaque s’affiche d’abord au sol. Contre le grand glas, abritez-vous derrière un pilier ou roulez quand l’onde arrive.",
        "Si un boss charge, écartez-vous devant un pilier : il s’y écrase et chancelle.",
        "Il y a douze cloches. Toutes les trois, vous gagnez un point de départ pour la prochaine fois.",
        "La partie se sauvegarde après chaque cloche et les armes trouvées restent dans l’armurerie.",
      ],
      es: [
        "Encadena golpes: el último es el más fuerte. Mientras ruedas no pueden herirte.",
        "Todo ataque se ve antes en el suelo. Ante el gran tañido, cúbrete tras un pilar o rueda cuando llegue la onda.",
        "Si un jefe embiste, apártate delante de un pilar: chocará y quedará aturdido.",
        "Hay doce campanas. Cada tres ganas un punto desde el que empezar la próxima vez.",
        "La partida se guarda tras cada campana y las armas halladas quedan en la armería.",
      ],
    },
    faqs: [
      {
        q: { ko: "오늘의 무기는 무엇인가요?", en: "What is the weapon of the day?", ja: "今日の武器とは何ですか？", zh: "什么是今日武器？", fr: "Qu’est-ce que l’arme du jour ?", es: "¿Qué es el arma del día?" },
        a: { ko: "날마다 자정에 바뀌는 첫 번째 무기예요. 그날 접속한 모두가 같은 무기를 받고, 나머지 두 자루는 판마다 달라요. 무기 겉모습은 160가지이고 이름난 무기 16자루에는 저마다 다른 힘이 붙어 있어요.", en: "It is the first weapon on the rack and it changes at midnight. Everyone gets the same one that day, while the other two differ every run. There are 160 looks to find, and 16 named weapons carry powers of their own.", ja: "武器選びの最初の一本で、毎日0時に変わります。その日は全員が同じ武器を受け取り、残りの二本は毎回違います。姿は160種、名のある16本にはそれぞれ独自の力があります。", zh: "它是武器架上的第一件，每天零点更换。当天所有人拿到的都一样，另外两件每局不同。武器外观共160种，其中16件名器各有独特的力量。", fr: "C’est la première arme du râtelier ; elle change à minuit. Tout le monde reçoit la même ce jour-là, les deux autres varient à chaque partie. Il y a 160 apparences à trouver, dont 16 armes légendaires aux pouvoirs propres.", es: "Es la primera del armero y cambia a medianoche. Ese día es igual para todos; las otras dos varían en cada partida. Hay 160 aspectos por encontrar y 16 armas con nombre y poderes propios." },
      },
      {
        q: { ko: "친구와 같은 판으로 겨룰 수 있나요?", en: "Can a friend play the same run?", ja: "友だちと同じ条件で競えますか？", zh: "可以和朋友玩同一局吗？", fr: "Un ami peut-il jouer la même partie ?", es: "¿Puede un amigo jugar la misma partida?" },
        a: { ko: "네. 끝 화면의 ‘같은 판 도전 링크’를 보내면 방, 적, 보상 순서가 똑같은 판을 시작하고, 끝나면 점수 차이를 알려 줘요.", en: "Yes. Send the challenge link from the end screen. Your friend starts with the same rooms, foes and rewards, and sees the score gap at the end.", ja: "はい。終了画面の挑戦リンクを送ると、部屋も敵も報酬も同じ条件で始まり、終わると点差が分かります。", zh: "可以。在结算界面发送挑战链接，朋友会从相同的房间、敌人和奖励开始，结束时能看到分差。", fr: "Oui. Envoyez le lien de défi de l’écran de fin : mêmes salles, mêmes ennemis, mêmes récompenses, et l’écart de score s’affiche à la fin.", es: "Sí. Envía el enlace de reto de la pantalla final: mismas salas, enemigos y premios, y al acabar verá la diferencia de puntos." },
      },
      {
        q: { ko: "번쩍임이 눈에 부담스러우면요?", en: "What if the flashes bother my eyes?", ja: "点滅がまぶしいときは？", zh: "闪光让眼睛不舒服怎么办？", fr: "Et si les éclairs me gênent ?", es: "¿Y si me molestan los destellos?" },
        a: { ko: "멈춤 화면에서 ‘번쩍임 줄이기’를 켜세요. 화면 흔들림과 번쩍임이 줄어요. 기기에서 움직임 줄이기를 켜 두었다면 처음부터 줄어든 상태로 시작해요.", en: "Turn on reduced flashes in the pause menu. It softens screen shake and flashes, and it is already on if your device asks for reduced motion.", ja: "一時停止画面で点滅を抑える設定をオンにしてください。揺れと光が弱まります。端末で視差効果を減らす設定をしていれば、最初から抑えた状態で始まります。", zh: "在暂停界面打开减少闪光，画面晃动和闪光都会减弱。如果设备已开启减少动态效果，一开始就是减弱状态。", fr: "Activez la réduction des éclairs dans le menu pause : secousses et flashs s’adoucissent. C’est déjà actif si votre appareil demande moins d’animations.", es: "Activa la reducción de destellos en la pausa: suaviza temblores y destellos. Ya estará activa si tu dispositivo pide menos movimiento." },
      },
    ],
  },
  "threshing-day": {
    origin: {
      ko: "타작 마당은 OIYO가 2026년에 만든 원터치 리듬 게임입니다. 단원 김홍도의 풍속화 「타작」에서 영감을 받아, 일꾼들이 장단에 맞춰 볏단을 내리치는 가을 마당을 민화풍으로 옮겼습니다.",
      en: "Threshing Day is an OIYO original one-tap rhythm game from 2026. It takes its scene from Threshing, a genre painting by the Joseon artist Kim Hong-do, and turns the autumn yard where farmhands beat rice sheaves in time into a folk-painting stage.",
      ja: "脱穀の庭は、OIYOが2026年に作ったワンタップのリズムゲームです。朝鮮時代の画家・金弘道の風俗画「脱穀」に着想を得て、農夫たちが拍子に合わせて稲束を打つ秋の庭を民画風に描きました。",
      zh: "打谷场是 OIYO 在2026年制作的单键节奏游戏，灵感来自朝鲜时代画家金弘道的风俗画《打谷》，以民画风格再现农夫们合着节拍摔打稻捆的秋日院子。",
      fr: "Jour de battage est un jeu de rythme à une touche créé par OIYO en 2026. Il s'inspire du Battage, scène de genre du peintre coréen Kim Hong-do, et transpose dans un style de peinture populaire la cour d'automne où les paysans frappent les gerbes en cadence.",
      es: "Día de trilla es un juego de ritmo de un solo toque creado por OIYO en 2026. Se inspira en La trilla, escena costumbrista del pintor coreano Kim Hong-do, y lleva a un estilo de pintura popular el patio de otoño donde los campesinos golpean las gavillas al compás.",
    },
    how: {
      ko: "붉은 터치 낙관 주위의 금빛 원이 안쪽 테두리에 닿을 때 화면을 누르세요. 한 번 누를 때마다 일꾼들이 볏단을 들어 내리칩니다. 제한 시간 안에 목표 수확량을 채우면 다음 단계로 가고, 마당·초가·산마루 12단계를 완주하면 끝입니다.",
      en: "Tap when the golden ring around the red seal meets the inner rim. Each tap makes the farmhands lift and slam their sheaves. Fill the harvest goal before time runs out to move on, and finish all 12 stages across the yard, the village and the hilltop.",
      ja: "赤い落款のまわりの金色の輪が内側の縁に重なったら画面を押します。押すたびに農夫たちが稲束を振り上げて打ちます。制限時間内に収穫目標を満たせば次の段階へ。庭・わら屋・山の尾根の12段階を完走すればクリアです。",
      zh: "红色印章周围的金色光圈碰到内圈时点击屏幕，每点一次农夫们就举起稻捆摔打。在限时内达成收成目标即可进入下一关，走完院子、草屋、山脊共12关即通关。",
      fr: "Touchez quand l'anneau doré autour du sceau rouge rejoint le bord intérieur. Chaque touche fait lever et abattre les gerbes. Atteignez la récolte visée avant la fin du temps pour passer à la suite, jusqu'au bout des 12 étapes : la cour, le village et la crête.",
      es: "Toca cuando el anillo dorado alrededor del sello rojo llegue al borde interior. Cada toque hace que los campesinos levanten y golpeen las gavillas. Llena la cosecha antes de que se acabe el tiempo para avanzar y completa las 12 etapas: el patio, la aldea y la loma.",
    },
    rules: {
      ko: ["박자에서 11% 안쪽이면 ‘얼쑤!’, 23% 안쪽이면 ‘좋다!’, 그보다 벗어나면 ‘헛방’입니다. 헛방에도 낟알은 조금 나와요.", "연속으로 맞히면 신명 점수가 쌓이고, 5회마다 한 번에 얻는 낟알이 1알씩(최대 3알) 늘어납니다.", "‘풍년 박자!’가 뜨면 다음 북소리를 맞혀 4알을 더 받으세요.", "단계마다 참새 떼·소나기 예보·새참 막걸리·풍물패 중 하나가 붙고, 배달 단계에서는 치킨 피버로 5초간 타격 점수가 두 배입니다.", "남은 시간은 올림한 초당 30점으로 바뀝니다. 시간이 다 되면 그 단계 시작 점수로 다시 도전합니다."],
      en: ["Within 11% of a beat is Eolssu!, within 23% is Joda!, anything wider is a miss. A miss still drops a few grains.", "A streak builds spirit points, and every 5 hits in a row adds one grain per tap, up to 3.", "When Harvest beat! appears, hit the next drum for 4 extra grains.", "Each stage draws one event (sparrows, a shower warning, makgeolli break or a drum troupe), and delivery stages bring a 5-second chicken fever that doubles hit points.", "Leftover time scores 30 points per second, rounded up. If time runs out, you retry the stage from its starting score."],
      ja: ["拍子から11%以内は「オルス！」、23%以内は「チョタ！」、それより外れると空振りです。空振りでも少し籾が出ます。", "連続で当てると神明（シンミョン）点がたまり、5回ごとに一打の籾が1粒ずつ（最大3粒）増えます。", "「豊年の拍子！」が出たら次の太鼓に合わせて4粒を追加で得ましょう。", "段階ごとにスズメの群れ・にわか雨予報・間食のマッコリ・農楽隊のどれかが付き、配達の段階ではチキンフィーバーで5秒間打撃点が2倍です。", "残り時間は切り上げた秒数×30点になります。時間切れならその段階の開始時の点数で再挑戦します。"],
      zh: ["离节拍11%以内为“好嘞！”，23%以内为“不错！”，再偏就是空打。空打也能掉几粒谷子。", "连续命中会累积兴致分，每连中5次每击多得1粒（最多3粒）。", "出现“丰年节拍！”时，踩准下一声鼓可额外获得4粒。", "每关会抽到麻雀群、阵雨预报、田间米酒或农乐队之一；外卖关会触发5秒炸鸡狂热，打击分翻倍。", "剩余时间按向上取整的秒数每秒30分计算。时间耗尽则以该关开始时的分数重新挑战。"],
      fr: ["À moins de 11 % du temps : Eolssu !, à moins de 23 % : Joda !, au-delà : coup raté. Un raté donne quand même quelques grains.", "Une série accumule des points d'entrain, et chaque tranche de 5 coups réussis ajoute un grain par frappe, jusqu'à 3.", "Quand « Temps de récolte ! » s'affiche, frappez sur le tambour suivant pour 4 grains de plus.", "Chaque étape tire un événement (moineaux, averse annoncée, pause makgeolli ou troupe de tambours) et les étapes de livraison offrent 5 secondes de fièvre poulet frit qui doublent les points.", "Le temps restant rapporte 30 points par seconde, arrondi au supérieur. Si le temps s'écoule, vous reprenez l'étape avec son score de départ."],
      es: ["A menos del 11 % del pulso es ¡Eolssu!, a menos del 23 % es ¡Joda!, y más allá es un fallo. Un fallo también suelta algunos granos.", "Una racha suma puntos de ánimo, y cada 5 aciertos seguidos añaden un grano por golpe, hasta 3.", "Cuando aparece «¡Pulso de cosecha!», acierta el siguiente tambor para ganar 4 granos más.", "Cada etapa trae un evento (gorriones, aviso de chubasco, pausa de makgeolli o banda de tambores) y las etapas de reparto dan 5 segundos de fiebre de pollo frito que duplican los puntos.", "El tiempo sobrante vale 30 puntos por segundo, redondeado hacia arriba. Si se acaba el tiempo, repites la etapa con su puntuación inicial."],
    },
    faqs: [
      {
        q: { ko: "친구와 같은 판으로 겨룰 수 있나요?", en: "Can I race a friend on the same board?", ja: "友だちと同じ盤で競えますか？", zh: "能和朋友在同一局里比拼吗？", fr: "Puis-je affronter un ami sur la même partie ?", es: "¿Puedo competir con un amigo en la misma partida?" },
        a: { ko: "네. 결과 카드의 공유 버튼이 판 번호가 담긴 도전장 링크를 만들어요. 같은 판 번호에서는 목표량·이벤트·장단·일꾼 배치가 똑같아요.", en: "Yes. The share button on the result card makes a challenge link with the board number. The same number gives the same goals, events, rhythm and crew.", ja: "はい。結果カードの共有ボタンで盤番号入りの挑戦状リンクを作れます。同じ盤番号なら目標・イベント・拍子・農夫の配置が同じです。", zh: "可以。结果卡上的分享按钮会生成带局号的挑战链接，同一局号的目标、事件、节奏和农夫配置完全相同。", fr: "Oui. Le bouton de partage de la carte de résultat crée un lien de défi avec le numéro de partie. Le même numéro donne les mêmes objectifs, événements, rythme et paysans.", es: "Sí. El botón de compartir de la tarjeta de resultado crea un enlace de reto con el número de partida. El mismo número da los mismos objetivos, eventos, ritmo y campesinos." },
      },
      {
        q: { ko: "소리나 진동을 끌 수 있나요?", en: "Can I turn off sound or vibration?", ja: "音や振動は切れますか？", zh: "可以关闭声音或振动吗？", fr: "Puis-je couper le son ou les vibrations ?", es: "¿Puedo quitar el sonido o la vibración?" },
        a: { ko: "오른쪽 위의 소리·진동 버튼으로 끄고 켤 수 있고, 설정은 기기에 저장돼요.", en: "Yes, with the sound and vibration buttons at the top right. The setting is saved on your device.", ja: "右上の音・振動ボタンで切り替えられ、設定は端末に保存されます。", zh: "可以，用右上角的声音和振动按钮切换，设置会保存在设备上。", fr: "Oui, avec les boutons son et vibration en haut à droite. Le réglage est enregistré sur l'appareil.", es: "Sí, con los botones de sonido y vibración arriba a la derecha. El ajuste se guarda en tu dispositivo." },
      },
    ],
  },
  "steel-dock": {
    origin: {
      ko: "강철 부두 작전은 OIYO가 2026년에 만든 턴제 메카 전술 게임입니다. 비에 젖은 항만 조선소에서 노란 작업 기체들이 부위를 노려 싸운다는 생각에서 출발했고, 공격 확정에 박자 판정을 더했습니다.",
      en: "Steel Dock Ops is an OIYO original turn-based mech tactics game from 2026. It started from yellow work mechs fighting part by part on a rain-soaked harbor shipyard, and adds a beat check to every attack you confirm.",
      ja: "鋼鉄埠頭作戦は、OIYOが2026年に作ったターン制メカ戦術ゲームです。雨に濡れた港湾造船所で黄色い作業機が部位を狙って戦う、という発想から生まれ、攻撃の確定に拍子判定を加えました。",
      zh: "钢铁码头作战是 OIYO 在2026年制作的回合制机甲战术游戏，构想来自黄色作业机甲在雨中港口船厂逐个部件对战，并为每次确认攻击加入了节拍判定。",
      fr: "Opération Quai d'acier est un jeu de tactique de mechas au tour par tour créé par OIYO en 2026, né de l'idée de mechas de chantier jaunes se battant pièce par pièce sur un port détrempé, avec un test de rythme à chaque attaque validée.",
      es: "Operación Muelle de Acero es un juego de táctica de mechas por turnos creado por OIYO en 2026, nacido de la idea de mechas de trabajo amarillos luchando pieza a pieza en un astillero empapado, con una prueba de ritmo en cada ataque confirmado.",
    },
    how: {
      ko: "아군 기체 세 대를 차례로 움직입니다. 기체를 누르고 푸른 칸으로 이동한 뒤 공격·방어·대기 중 하나를 고르세요. 공격은 쓸 팔과 노릴 부위를 정해 확정합니다. 적을 모두 격파하면 정비고에서 팔 장비를 바꾸고 다음 작전으로 나갑니다.",
      en: "Move your three mechs one at a time. Tap a mech, step onto a blue tile, then choose Attack, Guard or Wait. To attack, pick the arm to use and the part to target, then confirm. Destroy every enemy, refit arms in the garage, and head to the next operation.",
      ja: "味方3機を順番に動かします。機体を押して青いマスへ移動し、攻撃・防御・待機から選びます。攻撃は使う腕と狙う部位を決めて確定します。敵を全滅させたら整備庫で腕の装備を替えて次の作戦へ。",
      zh: "依次操作三台己方机甲：点选机甲走到蓝色格子，然后选择攻击、防御或待机。攻击时先选用哪只手臂、瞄准哪个部位再确认。消灭所有敌人后在整备库更换手臂装备，进入下一场作战。",
      fr: "Déplacez vos trois mechas un par un. Touchez un mecha, allez sur une case bleue, puis choisissez Attaquer, Défendre ou Attendre. Pour attaquer, choisissez le bras et la pièce visée, puis validez. Détruisez tous les ennemis, changez vos bras au garage et passez à l'opération suivante.",
      es: "Mueve tus tres mechas de uno en uno. Toca un mecha, pisa una casilla azul y elige Atacar, Defender o Esperar. Para atacar, elige el brazo y la pieza objetivo y confirma. Destruye a todos los enemigos, cambia los brazos en el taller y pasa a la siguiente operación.",
    },
    rules: {
      ko: ["안내 링이 초록색일 때(96 BPM 정박 전후 110ms) 공격을 확정하면 피해가 15% 늘어나요.", "머리가 부서지면 사거리가 2칸 줄고, 팔이 부서지면 그 무기를 못 쓰며, 다리가 부서지면 한 번에 1칸만 움직여요. 몸통이 0이 되면 격파됩니다.", "드릴은 위력 46·사거리 1칸, 리벳건은 24·4칸, 집게는 35·2칸입니다. 두 팔 합계 14톤부터 이동 범위가 4칸에서 3칸으로 줄어요.", "방어하면 다음 아군 차례까지 받는 피해가 55% 줄어요.", "작전마다 강풍·정전·폭우·야간 특근 같은 조건이 붙고, 마지막 10번째 작전에는 거대 크레인이 나와요."],
      en: ["Confirm an attack while the ring is green (within 110 ms of the 96 BPM beat) for 15% more damage.", "A broken head cuts range by 2 tiles, a broken arm loses that weapon, broken legs move one tile at a time, and a body at 0 is destroyed.", "Drill: power 46, range 1. Rivet gun: 24, range 4. Claw: 35, range 2. Arms totaling 14 tons or more cut movement from 4 tiles to 3.", "Guarding cuts damage taken by 55% until your next turn.", "Each operation adds a condition such as high wind, blackout, heavy rain or night shift, and the 10th brings a giant crane."],
      ja: ["リングが緑のとき（96 BPMの拍の前後110ms）に攻撃を確定するとダメージが15%増えます。", "頭が壊れると射程が2マス減り、腕が壊れるとその武器が使えず、脚が壊れると1マスずつしか動けません。胴体が0になると撃破です。", "ドリルは威力46・射程1、リベットガンは24・4、クローは35・2。両腕の合計が14トン以上だと移動範囲が4マスから3マスに減ります。", "防御すると次の味方ターンまで受けるダメージが55%減ります。", "作戦ごとに強風・停電・豪雨・夜勤などの条件が付き、最後の10作戦目には巨大クレーンが登場します。"],
      zh: ["光圈为绿色时（96 BPM 节拍前后110毫秒内）确认攻击，伤害提高15%。", "头部被毁射程减少2格，手臂被毁无法使用该武器，腿部被毁每次只能移动1格；躯干归零即被击毁。", "钻头威力46、射程1；铆钉枪24、射程4；夹爪35、射程2。双臂合计14吨以上时移动范围从4格降为3格。", "防御后直到下一次己方回合，受到的伤害减少55%。", "每场作战会附带强风、停电、暴雨或夜班等条件，第10场最终作战会出现巨型起重机。"],
      fr: ["Validez une attaque quand l'anneau est vert (à 110 ms du temps à 96 BPM) pour 15 % de dégâts en plus.", "Une tête brisée réduit la portée de 2 cases, un bras brisé perd son arme, des jambes brisées n'avancent que d'une case, et un torse à 0 est détruit.", "Foreuse : puissance 46, portée 1. Riveteuse : 24, portée 4. Pince : 35, portée 2. À partir de 14 tonnes pour les deux bras, le déplacement passe de 4 à 3 cases.", "Se défendre réduit de 55 % les dégâts subis jusqu'à votre prochain tour.", "Chaque opération ajoute une condition (vent fort, panne de courant, pluie battante ou équipe de nuit) et la 10e fait venir une grue géante."],
      es: ["Confirma el ataque con el anillo en verde (a 110 ms del pulso a 96 BPM) para hacer un 15 % más de daño.", "Una cabeza rota reduce el alcance en 2 casillas, un brazo roto pierde su arma, unas piernas rotas avanzan de una en una y un torso a 0 queda destruido.", "Taladro: potencia 46, alcance 1. Remachadora: 24, alcance 4. Pinza: 35, alcance 2. Con 14 toneladas o más entre los dos brazos, el movimiento baja de 4 a 3 casillas.", "Defender reduce un 55 % el daño recibido hasta tu siguiente turno.", "Cada operación añade una condición como viento fuerte, apagón, lluvia intensa o turno de noche, y la 10.ª trae una grúa gigante."],
    },
    faqs: [
      {
        q: { ko: "지면 처음부터 다시 해야 하나요?", en: "Do I start over if I lose?", ja: "負けたら最初からですか？", zh: "输了要从头开始吗？", fr: "Dois-je tout recommencer si je perds ?", es: "¿Empiezo de cero si pierdo?" },
        a: { ko: "아니요. 그 작전의 시작 점수로 다시 도전해요. 작전을 마치면 부서진 기체도 모두 수리돼요.", en: "No. You retry that operation from its starting score, and every mech is repaired after an operation is cleared.", ja: "いいえ。その作戦の開始時の点数で再挑戦します。作戦を終えると壊れた機体もすべて修理されます。", zh: "不用，会以该场作战开始时的分数重新挑战。完成作战后所有受损机甲都会修好。", fr: "Non. Vous reprenez l'opération avec son score de départ, et tous les mechas sont réparés après chaque opération réussie.", es: "No. Repites esa operación con su puntuación inicial, y todos los mechas se reparan al superar cada operación." },
      },
      {
        q: { ko: "친구와 같은 판으로 겨룰 수 있나요?", en: "Can I play the same board as a friend?", ja: "友だちと同じ盤で遊べますか？", zh: "能和朋友玩同一局吗？", fr: "Puis-je jouer la même partie qu'un ami ?", es: "¿Puedo jugar la misma partida que un amigo?" },
        a: { ko: "네. 결과 카드의 공유 버튼이 판 번호가 담긴 링크를 만들고, 같은 판 번호에서는 작전별 배치·장비·조건이 똑같이 나와요.", en: "Yes. The share button on the result card makes a link with the board number, and the same number gives the same layout, gear and conditions in every operation.", ja: "はい。結果カードの共有ボタンで盤番号入りのリンクを作れ、同じ番号なら作戦ごとの配置・装備・条件が同じになります。", zh: "可以。结果卡上的分享按钮会生成带局号的链接，同一局号每场作战的布阵、装备和条件都相同。", fr: "Oui. Le bouton de partage crée un lien avec le numéro de partie ; le même numéro donne la même disposition, le même équipement et les mêmes conditions.", es: "Sí. El botón de compartir crea un enlace con el número de partida; el mismo número da la misma disposición, equipo y condiciones." },
      },
    ],
  },
};
