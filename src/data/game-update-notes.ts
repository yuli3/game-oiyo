import type { Locale } from "../lib/i18n";

/**
 * "What changed" notes for games reworked to the indie bar (docs/indie-bar.md), 2026-12-14.
 *
 * One entry per reworked game page: the merge date of the PR that reworked it (Korea Standard Time date of `mergedAt`),
 * the PR number, and exactly three short player-facing lines per locale. Every line was checked against
 * the PR body and the current code; keep them true if a later PR changes the game. Rendered by
 * `src/components/GameUpdateNotes.astro` near the top of the guide.
 */
export interface GameUpdateNote {
  date: string;
  pr: number;
  lines: Record<Locale, [string, string, string]>;
}

export const GAME_UPDATE_NOTES: Record<string, GameUpdateNote> = {
  "tents-and-trees": {
    date: "2026-12-02",
    pr: 223,
    lines: {
      ko: ["풀밭에 나무와 텐트 그림이 그려진 새 판으로 바뀌었어요.", "텐트를 치면 차임이 울리고, 규칙을 어기면 판이 흔들리며 경고음이 나요.", "스테이지를 5·10·20·30개 깨면 새 텐트 색이 열려요."],
      en: ["The board is now drawn art: a meadow with tree and tent sprites.", "Tents pop with a chime; a broken rule shakes the board and buzzes.", "Clearing 5, 10, 20 and 30 stages unlocks new tent colours."],
      ja: ["木とテントが描かれた草原の盤面に生まれ変わりました。", "テントを置くとチャイムが鳴り、ルール違反では盤が揺れてブザーが鳴ります。", "ステージを5・10・20・30回クリアすると新しいテントの色が解放されます。"],
      zh: ["棋盘换成了手绘草地，上面画着树和帐篷。", "放帐篷时会响起铃声，违反规则时棋盘会震动并发出蜂鸣。", "通关 5、10、20、30 个关卡可解锁新的帐篷颜色。"],
      fr: ["Le plateau est désormais illustré : une prairie avec arbres et tentes.", "Une tente sonne un carillon ; une règle enfreinte fait trembler le plateau.", "Réussir 5, 10, 20 puis 30 niveaux débloque de nouvelles couleurs de tente."],
      es: ["El tablero ahora es una pradera ilustrada con árboles y tiendas.", "Las tiendas suenan con un carillón; romper una regla sacude el tablero.", "Superar 5, 10, 20 y 30 niveles desbloquea nuevos colores de tienda."],
    },
  },
  minesweeper: {
    date: "2026-12-07",
    pr: 235,
    lines: {
      ko: ["호두나무 테두리와 이끼색 덮개, 숫자·지뢰·깃발을 그린 새 판이에요.", "파기, 깃발, 폭발마다 소리가 다르고 뒤에 잔잔한 바람 소리가 흘러요.", "결과가 판 위에 뜨고, 새 게임이나 다음 단계, 공유 버튼이 나와요."],
      en: ["A new walnut-and-moss board with drawn numbers, mines and flags.", "Digging, flags and blasts each have a sound, over a soft wind.", "Results show on the board, with New Game or Next stage, and Share."],
      ja: ["クルミの枠と苔色のふた、数字・地雷・旗を描いた新しい盤面です。", "掘る・旗・爆発それぞれに音があり、背景に静かな風の音が流れます。", "結果は盤面上に表示され、新しいゲームか次のステージ、共有を選べます。"],
      zh: ["全新的胡桃木边框和苔绿色格盖，数字、地雷和旗子都是画出来的。", "挖开、插旗和爆炸各有音效，背景是轻柔的风声。", "结果直接显示在棋盘上，可选新游戏或下一关，还能分享。"],
      fr: ["Nouveau plateau en noyer et mousse, avec chiffres, mines et drapeaux dessinés.", "Creuser, poser un drapeau et exploser ont chacun leur son, sur fond de vent.", "Le résultat s'affiche sur le plateau : Nouvelle partie ou Niveau suivant, et Partager."],
      es: ["Nuevo tablero de nogal y musgo, con números, minas y banderas dibujados.", "Excavar, marcar y explotar tienen su propio sonido, con viento de fondo.", "El resultado aparece en el tablero: Nueva partida o Siguiente nivel, y Compartir."],
    },
  },
  chess: {
    date: "2026-12-07",
    pr: 236,
    lines: {
      ko: ["호두나무 판에서 말이 미끄러지듯 움직이고, 잡힌 말은 튕겨 나가요.", "수, 잡기, 체크마다 소리가 다르고 벽난로 소리가 함께 들려요.", "이제 AI와 둔 결과로 800점에서 시작하는 레이팅이 쌓여요."],
      en: ["A new walnut board where pieces slide and captures knock pieces off.", "Moves, captures and check have their own sounds by a fireplace.", "You now earn a rating against the AI, starting at 800."],
      ja: ["クルミ材の盤で駒が滑るように動き、取られた駒ははじき飛ばされます。", "指し手・駒取り・チェックに別々の音があり、暖炉の音が流れます。", "AI戦の結果で、800から始まるレーティングが記録されるようになりました。"],
      zh: ["全新胡桃木棋盘，棋子滑动落位，被吃的棋子会被击飞。", "走子、吃子和将军各有音效，背景是壁炉的声音。", "现在与电脑对局会累积等级分，从 800 分起步。"],
      fr: ["Nouvel échiquier en noyer : les pièces glissent et les prises les éjectent.", "Coups, prises et échecs ont leur propre son, au coin du feu.", "Vous gagnez désormais un classement contre l'IA, à partir de 800."],
      es: ["Nuevo tablero de nogal: las piezas se deslizan y las capturas las expulsan.", "Jugadas, capturas y jaques tienen su propio sonido junto a la chimenea.", "Ahora ganas una puntuación contra la IA que empieza en 800."],
    },
  },
  gomoku: {
    date: "2026-12-07",
    pr: 237,
    lines: {
      ko: ["휴대폰에서는 첫 탭으로 확대하고, 같은 곳을 다시 탭하면 돌을 놓아요.", "매 수 4를 만들어 이기는 묘수풀이 30단계와 오늘의 문제가 생겼어요.", "이기는 수순이면 모두 정답이고, 틀린 수는 이유를 알려 줘요."],
      en: ["On phones, the first tap zooms in; tap the same point again to place.", "New puzzles where every move makes a four: 30 stages and a daily.", "Any winning line counts, and a wrong move tells you why."],
      ja: ["スマホでは1回目のタップで拡大し、同じ点をもう一度タップで石を置きます。", "毎手四を作って勝つ詰め五目が、30ステージと今日の問題で登場しました。", "勝てる手順ならどれも正解で、間違った手には理由が表示されます。"],
      zh: ["手机上第一次点击会放大，再点同一点即可落子。", "新增每步都要成四的残局：30 个关卡外加今日一题。", "任何能取胜的走法都算正确，走错时会说明原因。"],
      fr: ["Sur mobile, un premier toucher zoome, un second au même point pose la pierre.", "Nouveaux problèmes où chaque coup fait un quatre : 30 niveaux et un du jour.", "Toute suite gagnante est acceptée, et un coup faux est expliqué."],
      es: ["En el móvil, el primer toque amplía y el segundo en el mismo punto coloca.", "Nuevos problemas donde cada jugada hace un cuatro: 30 niveles y uno diario.", "Se acepta cualquier línea ganadora y una jugada errónea se explica."],
    },
  },
  freecell: {
    date: "2026-12-07",
    pr: 238,
    lines: {
      ko: ["1번부터 1,000,000번까지 번호 딜을 고를 수 있고, 오늘의 딜이 먼저 열려요.", "솔버가 이길 수 있는 딜을 표시하고 다음 수 힌트도 줘요.", "카드를 탭하면 갈 수 있는 곳으로 가고, 모든 수를 되돌릴 수 있어요."],
      en: ["Play numbered deals 1 to 1,000,000; today's deal opens first.", "A solver marks winnable deals and can hint your next move.", "Tap a card to send it where it fits, and undo any move."],
      ja: ["1番から1,000,000番までの番号付きディールを遊べ、今日のディールが最初に開きます。", "ソルバーが勝てるディールを示し、次の一手のヒントも出します。", "カードをタップすると置ける場所へ移動し、どの手も元に戻せます。"],
      zh: ["可玩 1 到 1,000,000 号编号牌局，默认打开今日牌局。", "求解器会标出可解的牌局，并提示下一步。", "点一下卡牌就会移到可放的位置，每一步都能撤销。"],
      fr: ["Donnes numérotées de 1 à 1 000 000 ; la donne du jour s'ouvre en premier.", "Un solveur signale les donnes gagnables et peut suggérer le coup suivant.", "Touchez une carte pour l'envoyer où elle va, et annulez n'importe quel coup."],
      es: ["Repartos numerados del 1 al 1.000.000; el reparto del día se abre primero.", "Un solucionador marca los repartos ganables y sugiere tu siguiente jugada.", "Toca una carta para enviarla donde encaja y deshaz cualquier jugada."],
    },
  },
  sudoku: {
    date: "2026-12-07",
    pr: 239,
    lines: {
      ko: ["새 퍼즐과 오늘의 퍼즐은 찍지 않고 논리만으로 풀 수 있어요.", "힌트는 먼저 기법 이름을 알려 주고, 한 번 더 누르면 숫자를 써 줘요.", "판이 인쇄된 퍼즐 지면처럼 바뀌었고, 휴대폰에는 확대 버튼이 있어요."],
      en: ["New and daily puzzles need logic only, never a guess.", "Hints name the technique first, then write the digit.", "The board looks like a printed puzzle page, with zoom on phones."],
      ja: ["新しいパズルと今日のパズルは、当て推量なしで論理だけで解けます。", "ヒントはまずテクニック名を示し、もう一度押すと数字を書き込みます。", "盤面が印刷されたパズル誌のページ風になり、スマホでは拡大できます。"],
      zh: ["新题和每日一题都只靠逻辑就能解开，无需猜测。", "提示先说出技巧名称，再按一次才填入数字。", "棋盘变成印刷谜题页的样式，手机上可以放大。"],
      fr: ["Les nouvelles grilles et celle du jour se résolvent par la logique seule.", "L'indice nomme d'abord la technique, puis écrit le chiffre.", "La grille ressemble à une page imprimée, avec un zoom sur mobile."],
      es: ["Los sudokus nuevos y el diario se resuelven solo con lógica, sin adivinar.", "La pista nombra primero la técnica y luego escribe el número.", "El tablero parece una página impresa, con zoom en el móvil."],
    },
  },
  "aim-trainer": {
    date: "2026-12-07",
    pr: 240,
    lines: {
      ko: ["명중하면 강철판 울림이 나고, 연속 명중할수록 음이 올라가요.", "맞힌 표적은 짧은 섬광과 함께 파편으로 부서져요.", "라운드마다 3-2-1 샷 타이머 카운트다운으로 시작해요."],
      en: ["Hits ring like steel plates and climb in pitch with your streak.", "Struck plates break into shards with a short flash.", "Each round opens with a 3-2-1 shot-timer countdown."],
      ja: ["命中すると鋼板が鳴り、連続ヒットのたびに音程が上がります。", "当てた的は短い閃光とともに破片になって砕けます。", "各ラウンドは3-2-1のショットタイマーのカウントダウンで始まります。"],
      zh: ["命中时会响起钢板声，连击越多音调越高。", "被击中的靶子会伴着短暂闪光碎成碎片。", "每回合以 3-2-1 计时器倒数开始。"],
      fr: ["Chaque touche fait sonner l'acier, de plus en plus aigu en série.", "Les plaques touchées volent en éclats avec un bref flash.", "Chaque manche commence par un compte à rebours 3-2-1 au chronomètre."],
      es: ["Cada acierto suena a placa de acero y sube de tono con la racha.", "Las placas alcanzadas estallan en esquirlas con un breve destello.", "Cada ronda empieza con una cuenta atrás 3-2-1 de cronómetro de tiro."],
    },
  },
  "tile-rummy": {
    date: "2026-12-07",
    pr: 243,
    lines: {
      ko: ["타일은 딸깍 소리를 내고, 조합을 내면 콤보에 따라 마림바 음이 올라가요.", "진행 중인 판은 새로고침해도 이어서 할 수 있어요.", "지거나 비기면 트로피 없는 전용 화면이 나와요."],
      en: ["Tiles clack, and melds ring a marimba note that climbs with combos.", "A hand in progress now survives a page refresh.", "Losses and draws now get their own screen, without the trophy."],
      ja: ["タイルはカチッと鳴り、組を出すとコンボに応じてマリンバの音が上がります。", "対戦中のハンドはページを再読み込みしても続きから遊べます。", "負けや引き分けには、トロフィーのない専用の画面が出ます。"],
      zh: ["牌块会发出咔嗒声，出牌组时马林巴音随连击升高。", "进行中的一局在刷新页面后也能继续。", "输掉或平局时会显示不带奖杯的专属画面。"],
      fr: ["Les tuiles claquent, et chaque combinaison sonne un marimba qui monte.", "Une manche en cours survit à un rechargement de la page.", "Défaites et nuls ont leur propre écran, sans trophée."],
      es: ["Las fichas chasquean y cada combinación suena a marimba, más aguda en racha.", "Una mano en curso sobrevive a recargar la página.", "Las derrotas y empates tienen su propia pantalla, sin trofeo."],
    },
  },
  "spatial-memory": {
    date: "2026-12-08",
    pr: 247,
    lines: {
      ko: ["비컨이 자리마다 음높이가 다른 유리 종소리를 플라네타리움 돔에 울려요.", "하루 10개 시퀀스의 데일리가 생겼고, 친구가 같은 문제를 풀 링크도 있어요.", "진행 중인 판은 새로고침해도 남고, 3D에서도 키보드로 플레이할 수 있어요."],
      en: ["Beacons ring glass bells pitched by position under a planetarium dome.", "A daily set of 10 sequences, with a link friends can replay.", "A run in progress survives a refresh, and keyboard play works in 3D."],
      ja: ["ビーコンは位置ごとに高さの違うガラスの鐘を、プラネタリウムのドームに響かせます。", "1日10問のデイリーが加わり、友達が同じ問題を遊べるリンクも付きます。", "途中のランは再読み込みしても残り、3Dでもキーボードで遊べます。"],
      zh: ["信标按位置发出不同音高的玻璃钟声，回荡在天象馆穹顶中。", "新增每日 10 组序列，还能分享链接让朋友玩同一组。", "进行中的一局刷新后仍会保留，3D 模式也支持键盘操作。"],
      fr: ["Les balises sonnent des cloches de verre accordées selon leur place, sous un dôme.", "Un défi quotidien de 10 séquences, avec un lien que vos amis peuvent rejouer.", "Une partie en cours survit au rechargement, et le clavier marche en 3D."],
      es: ["Las balizas suenan como campanas de cristal afinadas según su lugar, bajo una cúpula.", "Un reto diario de 10 secuencias, con un enlace para que tus amigos lo repitan.", "Una partida en curso sobrevive a recargar, y el teclado funciona en 3D."],
    },
  },
  "snake-game": {
    date: "2026-12-08",
    pr: 250,
    lines: {
      ko: ["빠른 플레이에 매일 모두에게 같은 사과 25개가 나오는 정원이 생겼어요.", "이동 수를 공유하면 친구가 받은 링크로 그 기록에 도전해요.", "새 효과음 9가지와 움직이는 동안 잔잔한 정원 소리가 들려요."],
      en: ["In Quick play, a daily garden grows the same 25 apples for all.", "Share your move count; the link dares a friend to beat it.", "Nine new sounds, and a quiet garden ambience while you move."],
      ja: ["クイックプレイに、毎日だれにでも同じ25個のリンゴが出る庭が加わりました。", "手数を共有すると、友達はそのリンクで記録に挑戦できます。", "新しい効果音9種と、移動中の静かな庭の環境音が加わりました。"],
      zh: ["快速游玩新增每日花园：每天所有人都是同样的 25 个苹果。", "分享你的步数，朋友打开链接就能挑战你的记录。", "新增 9 种音效，移动时还有安静的花园环境音。"],
      fr: ["En Partie rapide, un jardin du jour offre les mêmes 25 pommes à tous.", "Partagez votre nombre de coups ; le lien met un ami au défi de le battre.", "Neuf nouveaux sons et une douce ambiance de jardin pendant le jeu."],
      es: ["En Partida rápida, un jardín diario da las mismas 25 manzanas a todos.", "Comparte tus movimientos; el enlace reta a un amigo a superarlos.", "Nueve sonidos nuevos y un suave ambiente de jardín mientras juegas."],
    },
  },
  biathlon: {
    date: "2026-12-28",
    pr: 335,
    lines: {
      ko: ["눈 덮인 숲을 달리는 3D 경기로 새로 만들었어요. 이제 0.2MB만 받으면 바로 시작돼요.", "조준 고리로 겨누고, 맞힌 과녁은 하얗게 덮여요. 심장 소리에 맞춰 쏴 보세요.", "아침, 바람, 눈보라, 노을, 오로라 뜨는 밤을 달려요. 깬 단계는 그대로 남아 있어요."],
      en: ["Rebuilt as a 3D race through a snowy forest. It now starts after a 0.2 MB download.", "Aim through a real ring sight and watch each target you hit turn white.", "Race in morning light, wind, snowstorm, sunset and under northern lights. Cleared stages are kept."],
      ja: ["雪の森を走る3Dレースに作り直しました。0.2MBの読み込みですぐ始まります。", "輪の照準でねらい、命中した的は白くなります。", "朝、風、吹雪、夕焼け、オーロラの夜を走ります。クリア済みのステージはそのままです。"],
      zh: ["重做成穿越雪林的3D比赛，只需加载0.2MB就能开始。", "用圆环准星瞄准，打中的靶子会变白。", "在清晨、大风、暴风雪、晚霞和极光之夜中比赛。已通关的关卡都会保留。"],
      fr: ["Refait en course 3D dans une forêt enneigée. Le jeu démarre après 0,2 Mo de chargement.", "Visez à travers un vrai anneau ; chaque cible touchée devient blanche.", "Matin, vent, tempête, coucher de soleil, aurores boréales. Vos niveaux réussis sont conservés."],
      es: ["Rehecho como carrera 3D por un bosque nevado. Empieza tras descargar solo 0,2 MB.", "Apunta con un anillo de verdad; cada diana acertada se cubre de blanco.", "Mañana, viento, ventisca, atardecer y auroras boreales. Tus niveles superados se conservan."],
    },
  },
  "mallow-isle": {
    date: "2026-12-28",
    pr: 334,
    lines: {
      ko: ["자리를 비워도 자라는 방치형 게임이 됐어요. 돌아오면 모아 둔 것을 받아요.", "섬이 여덟 개로 늘었고, 이웃 10마리의 의뢰를 들어주며 등대를 켜요.", "수집품 56가지와 배 여행이 생겼어요. 꾸며 둔 섬은 그대로 첫 섬이 돼요."],
      en: ["Now an idle game: the islands grow while you're away.", "Eight islands, ten neighbours and 48 story requests to light the way.", "56 finds and boat trips. The island you decorated is still your first."],
      ja: ["留守のあいだも育つ放置ゲームになりました。戻ったら集まった分を受け取れます。", "島が八つに増え、10匹の住民の依頼に応えて灯台をともします。", "収集品56種類と船旅が加わりました。飾った島はそのまま最初の島になります。"],
      zh: ["变成了放置游戏：你不在时小岛也会生长，回来就能领取收获。", "小岛增加到八座，帮10位邻居完成委托，点亮灯塔。", "新增56种收集品和乘船出行。以前布置的小岛就是你的第一座岛。"],
      fr: ["C'est maintenant un jeu idle : les îles poussent en votre absence.", "Huit îles, dix voisins et 48 demandes pour rallumer les phares.", "56 trouvailles et des sorties en bateau. Votre île décorée reste la première."],
      es: ["Ahora es un juego idle: las islas crecen cuando no estás.", "Ocho islas, diez vecinos y 48 encargos para encender los faros.", "56 hallazgos y viajes en barco. La isla que decoraste sigue siendo la primera."],
    },
  },
  "spirit-vale": {
    date: "2026-12-08",
    pr: 252,
    lines: {
      ko: ["걸음, 조우, 공격, 포획마다 신사 분위기의 소리가 나요.", "포획, 승리, 패배마다 다른 결과 화면이 나와요.", "오늘의 골짜기 링크를 공유할 수 있고, 다시 오면 걷던 자리에서 이어가요."],
      en: ["Shrine sounds for steps, encounters, hits and captures.", "Capture, win and loss now each get their own result screen.", "Share a link to today's valley; your walk resumes where you left it."],
      ja: ["歩く・出会う・攻撃・捕獲のそれぞれに、社の雰囲気の音が付きました。", "捕獲・勝利・敗北で、それぞれ違う結果画面が出ます。", "今日の谷のリンクを共有でき、戻ると歩いていた場所から再開します。"],
      zh: ["行走、遭遇、攻击和捕获都有神社风格的音效。", "捕获、胜利和失败各有不同的结果画面。", "可分享今日山谷的链接，回来时从上次走到的位置继续。"],
      fr: ["Des sons de sanctuaire pour les pas, rencontres, coups et captures.", "Capture, victoire et défaite ont chacune leur écran de résultat.", "Partagez le lien de la vallée du jour ; votre balade reprend au retour."],
      es: ["Sonidos de santuario para pasos, encuentros, golpes y capturas.", "Captura, victoria y derrota tienen cada una su pantalla de resultado.", "Comparte el enlace del valle de hoy; tu paseo continúa al volver."],
    },
  },
  "rumor-network": {
    date: "2026-12-08",
    pr: 254,
    lines: {
      ko: ["시제품이 등불 그림의 정식 캔버스 게임으로 바뀌었어요.", "3개 챕터 15스테이지와 데일리가 있고, 진행 중인 판이 저장돼요.", "사람마다 버릇대로 소식을 바꾸니, 원문을 확인해 사실을 지켜요."],
      en: ["The prototype is now a full canvas game with lantern-lit art.", "15 stages in 3 chapters plus a daily, and your run is saved.", "Each person bends the notice by habit; check the original to fix it."],
      ja: ["試作版が、提灯の絵で描かれた本格的なキャンバスゲームになりました。", "3章15ステージとデイリーがあり、途中のランも保存されます。", "人ごとに癖で知らせが変わるので、原文を確かめて事実を守ります。"],
      zh: ["原型已变成完整的画布游戏，配上灯笼风格的画面。", "共 3 章 15 关外加每日挑战，进行中的一局会自动保存。", "每个人都会按习惯改动消息，查看原文才能守住事实。"],
      fr: ["Le prototype devient un vrai jeu sur canvas, éclairé de lanternes.", "15 niveaux en 3 chapitres plus un défi du jour, partie en cours gardée.", "Chacun déforme l'annonce à sa façon ; vérifiez l'original pour la corriger."],
      es: ["El prototipo es ahora un juego completo en canvas con faroles.", "15 niveles en 3 capítulos más un reto diario, con la partida guardada.", "Cada persona altera el aviso a su manera; consulta el original."],
    },
  },
};

export function getGameUpdateNote(slug: string): GameUpdateNote | undefined {
  return Object.prototype.hasOwnProperty.call(GAME_UPDATE_NOTES, slug) ? GAME_UPDATE_NOTES[slug] : undefined;
}
