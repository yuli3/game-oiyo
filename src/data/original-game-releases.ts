import type { Locale } from "../lib/i18n";

type Copy = Record<Locale, string>;

export interface OriginalGameRelease {
  slug: string;
  prototype: string;
  name: Copy;
  title: Copy;
  description: Copy;
  controls: Copy;
}

const names = (ko: string, en: string, ja: string, zh: string, fr: string, es: string): Copy => ({ ko, en, ja, zh, fr, es });

export const ORIGINAL_GAME_RELEASES: Record<string, OriginalGameRelease> = {
  "firefly-keeper": {
    slug: "firefly-keeper", prototype: "firefly-keeper-unity/index.html",
    name: names("반딧불 등지기", "Firefly Keeper", "ほたるの灯守り", "萤火守灯人", "Gardien des lucioles", "Guardián de luciérnagas"),
    title: names("반딧불 등지기 — 열두 밤의 등불 퍼즐 액션 (Unity)", "Firefly Keeper — 12-Night Lantern Puzzle Action (Unity)", "ほたるの灯守り — 十二夜の灯りパズルアクション (Unity)", "萤火守灯人 — 十二夜灯笼解谜动作 (Unity)", "Gardien des lucioles — Action-puzzle en 12 nuits (Unity)", "Guardián de luciérnagas — Acción y puzle en 12 noches (Unity)"),
    description: names("그믐밤 숲에서 반딧불을 줄줄이 이끌어 등불을 밝히는 무료 Unity 게임. 그림자를 피하고, 부적 문을 열고, 바람과 이슬을 다루며 12밤과 보스 그믐 그림자에 도전하세요.", "Lead a glowing trail of fireflies through a moonless wood to light the lanterns. Dodge shadows, open charm gates, ride the wind, and face the Newmoon Shade across 12 nights. Free Unity game.", "新月の森でほたるの列を導き、灯をともす無料Unityゲーム。影をよけ、お札の門をひらき、風と露をあやつって十二夜と新月の影に挑もう。", "在无月森林中带领一串萤火虫点亮灯笼的免费Unity游戏。躲开影子、打开符咒之门、驾驭风与露水，挑战十二夜与朔月之影。", "Guidez une file de lucioles dans un bois sans lune pour allumer les lanternes. Évitez les ombres, ouvrez les portes-talismans et affrontez l'Ombre de nouvelle lune en 12 nuits. Jeu Unity gratuit.", "Guía una fila de luciérnagas por un bosque sin luna para encender los faroles. Esquiva sombras, abre puertas de talismán y enfréntate a la Sombra de luna nueva en 12 noches. Juego Unity gratis."),
    controls: names("화면을 누른 채 끌면 그 방향으로 움직여요. 키보드는 방향키·WASD, Shift로 살금살금.", "Hold and drag anywhere to steer. Keyboard: arrows or WASD, Shift to sneak.", "画面を押したまま引くとその方向へ動きます。キーボードは矢印・WASD、Shiftでそっと。", "按住屏幕拖动即可朝该方向移动。键盘：方向键或WASD，Shift慢行。", "Maintenez et glissez pour vous diriger. Clavier : flèches ou WASD, Maj pour avancer doucement.", "Mantén y arrastra para moverte. Teclado: flechas o WASD, Mayús para ir despacio."),
  },
  "one-room-spaceship": {
    slug: "one-room-spaceship", prototype: "one-room-spaceship.html",
    name: names("한 칸짜리 우주선", "One-Room Spaceship", "ワンルーム宇宙船", "单舱飞船", "Vaisseau une pièce", "Nave de una habitación"),
    title: names("한 칸짜리 우주선 — 둘이서 운용하는 생존 항해", "One-Room Spaceship — A Two-Pilot Survival Voyage", "ワンルーム宇宙船 — 二人で挑む生存航海", "单舱飞船 — 双人协作生存航行", "Vaisseau une pièce — Survie à deux pilotes", "Nave de una habitación — Supervivencia para dos"),
    description: names("한 공간의 네 계통을 나눠 맡고 사고를 수습해 고향까지 항해하는 협동 우주선 게임.", "Share four ship systems, resolve incidents, and make it home in this cooperative voyage.", "4つの船内系統を分担し、事故を解決して故郷を目指す協力航海ゲーム。", "分管四套飞船系统、处理事故并返回家园的合作航行游戏。", "Partagez quatre systèmes, gérez les incidents et ramenez le vaisseau au foyer.", "Reparte cuatro sistemas, resuelve incidentes y lleva la nave de vuelta a casa."),
    controls: names("버튼 또는 키보드로 계통을 맡고 출항하세요.", "Use the controls or keyboard to assign systems and launch.", "ボタンまたはキーボードで系統を担当し出航します。", "使用按钮或键盘分配系统并起航。", "Utilisez les commandes ou le clavier pour répartir les systèmes et décoller.", "Usa los controles o el teclado para repartir sistemas y despegar."),
  },
  "rumor-network": {
    slug: "rumor-network", prototype: "rumor-network.html",
    name: names("소문 네트워크", "Rumor Network", "うわさネットワーク", "传言网络", "Réseau de rumeurs", "Red de rumores"),
    title: names("소문 네트워크 — 왜곡을 추적하는 정보 퍼즐", "Rumor Network — Trace the Distortion", "うわさネットワーク — 歪みを追う情報パズル", "传言网络 — 追踪信息失真", "Réseau de rumeurs — Traquez la déformation", "Red de rumores — Sigue la distorsión"),
    description: names("사람을 거칠 때마다 달라지는 메시지를 추적하고 제한된 예산으로 진실을 복원하세요.", "Track how a message changes from person to person and restore the truth on a limited budget.", "人から人へ変わるメッセージを追い、限られた予算で真実を復元します。", "追踪消息在人际传播中的变化，并用有限预算还原真相。", "Suivez les mutations d'un message et restaurez la vérité avec un budget limité.", "Sigue cómo cambia un mensaje y restaura la verdad con un presupuesto limitado."),
    controls: names("인물과 대응 행동을 선택해 전파 경로를 관리하세요.", "Choose contacts and interventions to manage the route.", "人物と対応を選び伝播経路を管理します。", "选择人物和应对方式来管理传播路径。", "Choisissez les contacts et les interventions pour gérer le parcours.", "Elige contactos e intervenciones para gestionar la ruta."),
  },
  "echo-shift": {
    slug: "echo-shift", prototype: "echo-shift.html",
    name: names("에코 시프트", "Echo Shift", "エコーシフト", "回声移位", "Décalage d'écho", "Cambio de eco"),
    title: names("에코 시프트 — 소리로 보는 잠입 작전", "Echo Shift — See Through Sound", "エコーシフト — 音で見る潜入作戦", "回声移位 — 用声音看见", "Décalage d'écho — Voir par le son", "Cambio de eco — Ver con sonido"),
    description: names("빛 없는 시설에서 음파를 보내 지형과 위협을 읽고 유물을 회수하는 잠입 게임.", "Send sound pulses through a dark facility, read the echoes, and recover the relic.", "暗闇の施設で音波を放ち、地形と脅威を読み取って秘宝を回収します。", "在黑暗设施中发出声波、读取回声并取回遗物。", "Émettez des impulsions dans un complexe obscur, lisez les échos et récupérez la relique.", "Emite pulsos en una instalación oscura, interpreta los ecos y recupera la reliquia."),
    controls: names("방향키로 이동하고 약한·강한 음파를 선택하세요.", "Move with arrow keys and choose soft or loud pulses.", "方向キーで移動し、弱音波か強音波を選びます。", "使用方向键移动，并选择弱或强声波。", "Déplacez-vous avec les flèches et choisissez une impulsion faible ou forte.", "Muévete con las flechas y elige pulsos suaves o fuertes."),
  },
  "foldworld-delivery": {
    slug: "foldworld-delivery", prototype: "foldworld-delivery.html",
    name: names("폴드월드 택배", "Foldworld Delivery", "フォールドワールド便", "折叠世界快递", "Livraison pliée", "Reparto plegado"),
    title: names("폴드월드 택배 — 지도를 접어 길을 만드는 퍼즐", "Foldworld Delivery — Fold the Map, Make the Route", "フォールドワールド便 — 地図を折って道を作る", "折叠世界快递 — 折地图造路线", "Livraison pliée — Pliez la carte", "Reparto plegado — Pliega el mapa"),
    description: names("평면 지도를 접어 멀리 떨어진 칸을 연결하고 화물을 목적지까지 배달하세요.", "Fold a flat map to connect distant tiles and deliver the parcel.", "平面地図を折って離れたマスをつなぎ、荷物を届けます。", "折叠平面地图连接远处格子，把货物送达目的地。", "Pliez la carte pour relier des cases éloignées et livrer le colis.", "Pliega el mapa para conectar casillas lejanas y entregar la carga."),
    controls: names("방향키로 이동하고 접기·겹친 칸 이동을 사용하세요.", "Move with arrows, then fold and cross between matched tiles.", "方向キーで移動し、折りと重なり移動を使います。", "使用方向键移动，再折叠并跨越重合格。", "Déplacez-vous, pliez puis traversez les cases superposées.", "Muévete, pliega y cruza entre casillas superpuestas."),
  },
  "living-maze": {
    slug: "living-maze", prototype: "living-maze.html",
    name: names("살아 있는 미로", "Living Maze", "生きている迷路", "活体迷宫", "Labyrinthe vivant", "Laberinto vivo"),
    title: names("살아 있는 미로 — 벽과 협상하는 탈출 퍼즐", "Living Maze — Negotiate With the Walls", "生きている迷路 — 壁と交渉する脱出", "活体迷宫 — 与墙协商逃生", "Labyrinthe vivant — Négociez avec les murs", "Laberinto vivo — Negocia con los muros"),
    description: names("빛과 침착함을 관리하며 살아 있는 문을 관찰하고 설득해 출구를 찾으세요.", "Manage light and stress while observing and persuading living gates on the way out.", "光と平静を管理し、生きた扉を観察・説得して出口を探します。", "管理光亮与压力，观察并说服活门以找到出口。", "Gérez lumière et stress, observez les portes vivantes et persuadez-les.", "Gestiona luz y estrés, observa las puertas vivas y convéncelas."),
    controls: names("방향키로 이동하고 문 앞에서 관찰·제안·기다리기를 선택하세요.", "Move with arrows and choose how to approach each living gate.", "方向キーで移動し、扉の前で接し方を選びます。", "使用方向键移动，并在活门前选择行动。", "Déplacez-vous avec les flèches et choisissez votre approche devant chaque porte.", "Muévete con las flechas y elige cómo tratar cada puerta."),
  },
  "orbit-gardener": {
    slug: "orbit-gardener", prototype: "orbit-gardener.html",
    name: names("궤도 정원사", "Orbit Gardener", "軌道庭師", "轨道园丁", "Jardinier orbital", "Jardinero orbital"),
    title: names("궤도 정원사 — 꽃으로 궤도를 조율하는 우주 정원", "Orbit Gardener — Tune Orbits With Flowers", "軌道庭師 — 花で軌道を整える宇宙庭園", "轨道园丁 — 用花朵调节轨道", "Jardinier orbital — Réglez les orbites avec des fleurs", "Jardinero orbital — Ajusta órbitas con flores"),
    description: names("세 행성에 꽃을 심고 가지치기하며 생명력과 최소 궤도 간격을 함께 지키세요.", "Plant and prune flowers across three planets while protecting both health and orbital spacing.", "3つの惑星で花を植え剪定し、生命力と最小軌道間隔を同時に守ります。", "在三颗行星上种花和修剪，同时维持生命值与最小轨道间距。", "Plantez et taillez sur trois planètes tout en préservant santé et écart orbital.", "Planta y poda flores en tres planetas manteniendo la salud y la separación orbital."),
    controls: names("행성을 골라 꽃을 심거나 가지치기한 뒤 하루를 진행하세요.", "Choose a planet, plant or prune, then advance one day.", "惑星を選び、植えるか剪定してから一日進めます。", "选择行星，种花或修剪，然后推进一天。", "Choisissez une planète, plantez ou taillez, puis avancez d'un jour.", "Elige un planeta, planta o poda y avanza un día."),
  },
  "disaster-control": {
    slug: "disaster-control", prototype: "disaster-control.html",
    name: names("재난 관제실", "Disaster Control", "災害管制室", "灾害控制室", "Centre de crise", "Control de desastres"),
    title: names("재난 관제실 — 동시에 무너지는 도시를 지켜라", "Disaster Control — Hold a City Together", "災害管制室 — 崩れる都市を守れ", "灾害控制室 — 守住崩溃中的城市", "Centre de crise — Maintenez la ville debout", "Control de desastres — Mantén la ciudad en pie"),
    description: names("한정된 구조대를 배치해 여러 구역의 화재·침수·붕괴를 동시에 통제하세요.", "Deploy limited response crews to control fire, flooding, and collapse across the city.", "限られた救助隊を配置し、火災・浸水・崩壊を同時に制御します。", "部署有限救援队，同时控制城区火灾、洪水与坍塌。", "Déployez des équipes limitées contre incendies, inondations et effondrements.", "Despliega equipos limitados contra incendios, inundaciones y derrumbes."),
    controls: names("구역을 고르고 구조대 행동을 배정한 뒤 다음 단계를 실행하세요.", "Select a district, assign crew actions, then advance the crisis.", "区域を選び救助隊の行動を割り当てて危機を進めます。", "选择区域、分配救援行动并推进灾情。", "Choisissez un quartier, affectez les équipes puis avancez la crise.", "Elige un distrito, asigna equipos y avanza la crisis."),
  },
  "whale-city": {
    slug: "whale-city", prototype: "whale-city.html",
    name: names("고래 위의 도시", "City on a Whale", "クジラの上の街", "鲸背之城", "La ville sur la baleine", "La ciudad sobre la ballena"),
    title: names("고래 위의 도시 — 파도 위의 생존 도시", "City on a Whale — A Settlement Above the Waves", "クジラの上の街 — 波上の生存都市", "鲸背之城 — 浪尖上的生存城市", "La ville sur la baleine — Une cité sur les vagues", "La ciudad sobre la ballena — Una ciudad sobre las olas"),
    description: names("고래의 움직임과 파도를 예측해 건물을 옮기고 주민을 항구까지 지키세요.", "Read the whale and the waves, move buildings, and protect every resident to harbor.", "クジラと波を読み、建物を移して住民を港まで守ります。", "预判鲸鱼与海浪、移动建筑并保护居民抵达港口。", "Lisez la baleine et les vagues, déplacez les bâtiments et protégez les habitants.", "Lee a la ballena y las olas, mueve edificios y protege a sus habitantes."),
    controls: names("건물을 선택해 안전한 칸으로 옮기고 파도 전 행동을 결정하세요.", "Select buildings, move them to safety, and prepare before each wave.", "建物を選び安全なマスへ移し、波の前に備えます。", "选择建筑移至安全格，并在每次海浪前做好准备。", "Sélectionnez les bâtiments, mettez-les à l'abri et préparez chaque vague.", "Selecciona edificios, ponlos a salvo y prepárate antes de cada ola."),
  },
  "inwang-after-rain": {
    slug: "inwang-after-rain", prototype: "inwang-after-rain/index.html",
    name: names("인왕 비 갠 뒤", "After the Rain on Inwang", "雨上がりの仁王山", "雨后仁王山", "Inwang après la pluie", "Inwang tras la lluvia"),
    title: names("인왕 비 갠 뒤 — 수묵화 안개를 장단에 맞춰 지우는 게임", "After the Rain on Inwang — Rub the Mist off an Ink Painting on the Beat", "雨上がりの仁王山 — 拍子に合わせて水墨画の霧を消すゲーム", "雨后仁王山 — 跟着节拍擦去水墨画之雾的游戏", "Inwang après la pluie — Effacez la brume d'un lavis en rythme", "Inwang tras la lluvia — Borra la niebla de una pintura a tinta al ritmo"),
    description: names("정선의 「인왕제색도」에서 영감을 얻은 수묵화 게임. 화면을 문질러 비 갠 뒤의 안개를 걷어 내고 숨은 그림을 찾으세요. 지울수록 조선이 서울, 2097년, 웜홀 너머 용궁 하늘로 바뀌고, 스쿠터 탄 선비와 하품하는 지하철 호랑이가 나타나요. 16단계, 같은 판 번호로 친구에게 도전장.", "An ink-painting game inspired by Jeong Seon's Clearing After Rain on Mount Inwang. Rub the screen to lift the mist and find what is hidden. The more you clear, the more Joseon turns into Seoul, the year 2097 and a dragon sky beyond a wormhole, with a scholar on a scooter and a yawning tiger on the subway. 16 stages, with challenge links on the same board.", "鄭敾の「仁王霽色図」に着想を得た水墨画ゲーム。画面をこすって雨上がりの霧を晴らし、隠れた絵を探そう。消すほど朝鮮がソウル、2097年、ワームホールの先の竜の空へと変わり、スクーターに乗る士人や地下鉄であくびする虎が現れます。全16段階、同じ盤番号で友だちに挑戦状も。", "灵感来自郑敾《仁王霁色图》的水墨画游戏。擦动屏幕拨开雨后的雾，找出藏起来的画。越擦，朝鲜就越变成首尔、2097年和虫洞那头的龙宫天空，还会出现骑滑板车的书生和在地铁上打哈欠的老虎。共16关，可用同一局号向朋友挑战。", "Un jeu de lavis inspiré de L'Éclaircie sur le mont Inwang de Jeong Seon. Frottez l'écran pour dissiper la brume et trouver ce qui s'y cache. Plus vous effacez, plus Joseon devient Séoul, l'an 2097 puis un ciel de dragons au-delà d'un trou de ver. 16 étapes, défis entre amis sur la même partie.", "Un juego de pintura a tinta inspirado en Despejando tras la lluvia en el monte Inwang de Jeong Seon. Frota la pantalla para disipar la niebla y encontrar lo escondido. Cuanto más borras, más se convierte Joseon en Seúl, el año 2097 y un cielo de dragones tras un agujero de gusano. 16 etapas y retos con amigos en la misma partida."),
    controls: names("화면을 문질러 안개를 걷어요. 먹 원이 작아질 때 시작한 획이 큰바람이 돼요.", "Rub the screen to clear the mist. A stroke started as the ink ring shrinks becomes a strong gust. The in-game text is in Korean.", "画面をこすって霧を晴らします。墨の輪が小さくなった瞬間に始めた一筆は強風になります。ゲーム内の文字は韓国語です。", "擦动屏幕拨开雾气。在墨圈缩小时起笔就会刮起大风。游戏内文字为韩语。", "Frottez l'écran pour dissiper la brume. Un trait commencé quand l'anneau d'encre rétrécit devient une rafale. Le texte du jeu est en coréen.", "Frota la pantalla para disipar la niebla. Un trazo empezado cuando el anillo de tinta se encoge se vuelve una ráfaga. El texto del juego está en coreano."),
  },
  "seodang-nap": {
    slug: "seodang-nap", prototype: "seodang-nap/index.html",
    name: names("서당 몰래 졸기", "Sneaky Nap at Seodang", "書堂でこっそり居眠り", "书堂偷偷打瞌睡", "Sieste en douce au seodang", "Siesta a escondidas en el seodang"),
    title: names("서당 몰래 졸기 — 훈장님 몰래 장단에 맞춰 조는 원터치 게임", "Sneaky Nap at Seodang — A One-Touch Game of Dozing on the Beat", "書堂でこっそり居眠り — 先生のすきに拍子で居眠りするワンタッチゲーム", "书堂偷偷打瞌睡 — 趁先生不注意跟着节拍打盹的单键游戏", "Sieste en douce au seodang — Jeu à une touche où l'on somnole en rythme", "Siesta a escondidas en el seodang — Juego de un toque para dormitar al ritmo"),
    description: names("김홍도의 「서당」에서 영감을 얻은 원터치 게임. 화면을 꾹 누르면 학동이 졸고, 훈장님이 헛기침·책장·안경·회초리로 신호를 주면 손을 떼세요. 천자문 장단에 맞추면 콤보가 붙고, 옆자리 스마트폰 알림은 졸음 찬스예요. 25단계, 같은 판 번호로 친구에게 도전장.", "A one-touch game inspired by Kim Hong-do's Village School. Hold the screen to let the pupil doze, and let go when the teacher coughs, turns a page, fixes his glasses or lifts the rod. Press on the chant beat for combos, and a classmate's hidden phone buys you nap time. 25 stages, with challenge links on the same board.", "金弘道の「書堂」に着想を得たワンタッチゲーム。画面を押し続けると学童が居眠りし、先生が咳払い・ページ・眼鏡・ムチで合図したら手を離します。千字文の拍子に合わせるとコンボ、隣の席のスマホ通知は居眠りのチャンス。全25段階、同じ盤番号で友だちに挑戦状も。", "灵感来自金弘道《书堂》的单键游戏。按住屏幕让学童打盹，先生一咳嗽、翻书、扶眼镜或举起戒尺就松手。跟着千字文的节拍按下可连击，邻座藏起的手机来消息时就是打盹良机。共25关，可用同一局号向朋友挑战。", "Un jeu à une touche inspiré de L'École du village de Kim Hong-do. Maintenez l'écran pour que l'élève somnole, et relâchez quand le maître tousse, tourne une page, ajuste ses lunettes ou lève la baguette. Appuyez sur le rythme de la récitation pour enchaîner les combos. 25 étapes, défis entre amis sur la même partie.", "Un juego de un toque inspirado en La escuela del pueblo de Kim Hong-do. Mantén pulsada la pantalla para que el alumno dormite y suelta cuando el maestro tose, pasa página, se ajusta las gafas o levanta la vara. Pulsa al ritmo de la recitación para sumar combos. 25 etapas y retos con amigos en la misma partida."),
    controls: names("화면을 꾹 누르면 졸고, 떼면 깨서 책을 읽어요. 스페이스바도 돼요.", "Hold the screen to doze, release to wake and read. The space bar works too. The in-game text is in Korean.", "画面を押し続けると居眠り、離すと起きて本を読みます。スペースキーでもOK。ゲーム内の文字は韓国語です。", "按住屏幕打盹，松开就醒来读书，也可以用空格键。游戏内文字为韩语。", "Maintenez l'écran pour somnoler, relâchez pour vous réveiller et lire. La barre d'espace fonctionne aussi. Le texte du jeu est en coréen.", "Mantén pulsada la pantalla para dormitar y suelta para despertar y leer. También sirve la barra espaciadora. El texto del juego está en coreano."),
  },
  "threshing-day": {
    slug: "threshing-day", prototype: "threshing-day/index.html",
    name: names("타작 마당", "Threshing Day", "脱穀の庭", "打谷场", "Jour de battage", "Día de trilla"),
    title: names("타작 마당 — 장단에 맞춰 볏단을 내리치는 원터치 리듬 게임", "Threshing Day — A One-Tap Folk-Painting Rhythm Game", "脱穀の庭 — 拍子に合わせて稲束を打つワンタップ・リズムゲーム", "打谷场 — 跟着节拍打稻的单键节奏游戏", "Jour de battage — Jeu de rythme à une touche", "Día de trilla — Juego de ritmo de un solo toque"),
    description: names("김홍도의 「타작」에서 영감을 얻은 민화풍 리듬 게임. 북 장단에 맞춰 화면을 눌러 일꾼들이 볏단을 내리치게 하고, 마당·초가·산마루 12단계의 목표 수확량을 채우세요. 같은 판 번호로 친구에게 도전장을 보낼 수 있어요.", "A folk-painting rhythm game inspired by Kim Hong-do's Threshing. Tap on the drum beat so the farmhands slam their rice sheaves, and meet the harvest goal across 12 stages in the yard, the village and the hilltop. Send friends a challenge on the same board.", "金弘道の「脱穀」に着想を得た民画風リズムゲーム。太鼓の拍子に合わせて画面を押し、農夫たちに稲束を打たせて、庭・わら屋・山の尾根の12段階で収穫目標を達成しよう。同じ盤で友だちに挑戦状も送れます。", "灵感来自金弘道《打谷》的民画风节奏游戏。跟着鼓点点击屏幕，让农夫们摔打稻捆，在院子、草屋和山脊共12关里达成收成目标。还能用同一局向朋友发出挑战。", "Un jeu de rythme façon peinture populaire, inspiré du Battage de Kim Hong-do. Touchez l'écran sur le tambour pour que les paysans frappent les gerbes et atteignez la récolte visée sur 12 étapes. Défiez vos amis sur la même partie.", "Un juego de ritmo con estilo de pintura popular, inspirado en La trilla de Kim Hong-do. Toca la pantalla al ritmo del tambor para que los campesinos golpeen las gavillas y alcanza la cosecha en 12 etapas. Reta a tus amigos en la misma partida."),
    controls: names("금빛 원이 안쪽 테두리에 닿을 때 화면이나 터치 낙관을 누르세요. 스페이스바·엔터도 돼요.", "Tap the screen or the red seal when the golden ring meets the inner rim. Space and Enter work too. The in-game text is in Korean.", "金色の輪が内側の縁に重なったら画面か赤い落款を押します。スペース・エンターでもOK。ゲーム内の文字は韓国語です。", "金色光圈碰到内圈时点击屏幕或红色印章，也可以按空格或回车。游戏内文字为韩语。", "Touchez l'écran ou le sceau rouge quand l'anneau doré touche le bord intérieur. Espace et Entrée fonctionnent aussi. Le texte du jeu est en coréen.", "Toca la pantalla o el sello rojo cuando el anillo dorado llegue al borde interior. También sirven Espacio y Enter. El texto del juego está en coreano."),
  },
  "steel-dock": {
    slug: "steel-dock", prototype: "steel-dock/index.html",
    name: names("강철 부두 작전", "Steel Dock Ops", "鋼鉄埠頭作戦", "钢铁码头作战", "Opération Quai d'acier", "Operación Muelle de Acero"),
    title: names("강철 부두 작전 — 비 내리는 조선소의 턴제 메카 전술", "Steel Dock Ops — Turn-Based Mech Tactics in a Rainy Shipyard", "鋼鉄埠頭作戦 — 雨の造船所のターン制メカ戦術", "钢铁码头作战 — 雨中船厂的回合制机甲战术", "Opération Quai d'acier — Tactique de mechas au tour par tour", "Operación Muelle de Acero — Táctica de mechas por turnos"),
    description: names("비 내리는 항만 조선소에서 노란 작업 메카 세 대를 지휘하는 턴제 전술 게임. 머리·팔·다리를 노려 부위를 파괴하고, 박자에 맞춰 공격을 확정해 추가 피해를 주며 거대 크레인이 기다리는 10개 작전을 완수하세요.", "Command three yellow work mechs in a rain-soaked harbor shipyard. Target heads, arms and legs to break parts, lock in attacks on the beat for bonus damage, and clear 10 operations up to a giant salvage crane.", "雨の港湾造船所で黄色い作業メカ3機を指揮するターン制戦術ゲーム。頭・腕・脚を狙って部位を壊し、拍子に合わせて攻撃を確定して追加ダメージを与え、巨大クレーンが待つ10作戦をクリアしよう。", "在雨中的港口船厂指挥三台黄色作业机甲的回合制战术游戏。瞄准头部、手臂和腿部破坏部件，踩准节拍确认攻击获得额外伤害，完成直到巨型起重机登场的10场作战。", "Commandez trois mechas de chantier jaunes dans un port sous la pluie. Visez tête, bras et jambes pour briser les pièces, validez vos attaques en rythme pour plus de dégâts et réussissez 10 opérations jusqu'à la grue géante.", "Dirige tres mechas amarillos de trabajo en un astillero bajo la lluvia. Apunta a cabeza, brazos y piernas para romper piezas, confirma los ataques al ritmo para hacer más daño y supera 10 operaciones hasta la grúa gigante."),
    controls: names("아군 기체를 누르고 이동·공격·방어·대기를 고르세요. 안내 링이 초록색일 때 공격을 확정하면 피해가 늘어요.", "Tap one of your mechs, then pick Move, Attack, Guard or Wait. Confirm attacks while the ring is green for extra damage. The in-game text is in Korean.", "味方の機体を押して移動・攻撃・防御・待機を選びます。リングが緑のときに攻撃を確定するとダメージが増えます。ゲーム内の文字は韓国語です。", "点选己方机甲，再选择移动、攻击、防御或待机。光圈变绿时确认攻击可造成更多伤害。游戏内文字为韩语。", "Touchez un de vos mechas, puis choisissez Déplacer, Attaquer, Défendre ou Attendre. Validez l'attaque quand l'anneau est vert pour plus de dégâts. Le texte du jeu est en coréen.", "Toca uno de tus mechas y elige Mover, Atacar, Defender o Esperar. Confirma el ataque cuando el anillo esté verde para hacer más daño. El texto del juego está en coreano."),
  },
};
