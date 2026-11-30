// 2026-11-30 기존 게임 점검: FAQ가 1개뿐이고 자세한 규칙이 없던 고전 게임 8개를 보강한다.
// game-guides.ts 끝에서 합친다. 규칙은 각 게임 컴포넌트가 실제로 적용하는 규칙에 맞춘다.
import type { Locale } from "../lib/i18n";

type L = Record<Locale, string>;
export interface GuideExtra {
  rules: Record<Locale, string[]>;
  faqs: { q: L; a: L }[];
}

export const GUIDE_EXTRAS: Record<string, GuideExtra> = {
  sudoku: {
    rules: {
      ko: ["각 행에는 1부터 9까지가 한 번씩 들어갑니다.", "각 열에도 1부터 9까지가 한 번씩 들어갑니다.", "굵은 선으로 나뉜 3×3 박스 아홉 개에도 1부터 9까지가 한 번씩 들어갑니다.", "처음부터 적힌 숫자는 바꿀 수 없습니다.", "메모 기능으로 한 칸에 후보 숫자를 작게 적어 둘 수 있습니다."],
      en: ["Each row holds the digits 1 to 9 once.", "Each column holds the digits 1 to 9 once.", "Each of the nine 3×3 boxes holds the digits 1 to 9 once.", "Given digits cannot be changed.", "Notes let you pencil small candidate digits into a cell."],
      ja: ["各行に1から9が一度ずつ入ります。", "各列にも1から9が一度ずつ入ります。", "太線で区切られた3×3のボックス九つにも1から9が一度ずつ入ります。", "最初から書かれた数字は変えられません。", "メモ機能でマスに候補の数字を小さく書けます。"],
      zh: ["每一行填入1到9各一次。", "每一列也填入1到9各一次。", "粗线分出的九个3×3宫也各填入1到9各一次。", "题目给出的数字不能修改。", "用笔记功能可以在格子里写下小号候选数。"],
      fr: ["Chaque ligne contient les chiffres 1 à 9 une seule fois.", "Chaque colonne contient les chiffres 1 à 9 une seule fois.", "Chacun des neuf carrés 3×3 contient les chiffres 1 à 9 une seule fois.", "Les chiffres donnés ne se modifient pas.", "Les notes permettent d'inscrire de petits candidats dans une case."],
      es: ["Cada fila lleva los dígitos del 1 al 9 una sola vez.", "Cada columna lleva los dígitos del 1 al 9 una sola vez.", "Cada una de las nueve cajas de 3×3 lleva los dígitos del 1 al 9 una sola vez.", "Los dígitos dados no se pueden cambiar.", "Las notas permiten apuntar candidatos pequeños en una casilla."],
    },
    faqs: [
      {
        q: { ko: "난이도는 어떻게 다른가요?", en: "How do the difficulty levels differ?", ja: "難易度は何が違いますか？", zh: "难度有什么不同？", fr: "Qu'est-ce qui change selon la difficulté ?", es: "¿En qué se diferencian las dificultades?" },
        a: { ko: "쉬움·보통·어려움 순으로 처음 주어지는 숫자가 줄어듭니다. 숫자가 적을수록 한 칸을 확정하기 위해 더 많은 칸을 함께 따져야 합니다.", en: "Easy, Medium and Hard give fewer starting digits in that order. With fewer givens, you have to compare more cells before one is certain.", ja: "簡単・普通・難しいの順に最初の数字が減ります。数字が少ないほど、一マスを確定するために多くのマスを見比べる必要があります。", zh: "简单、普通、困难依次减少初始数字。给出的数字越少，确定一格时需要对照的格子越多。", fr: "Facile, Moyen et Difficile donnent de moins en moins de chiffres de départ. Avec moins d'indices, il faut comparer plus de cases avant d'être sûr.", es: "Fácil, Medio y Difícil dan cada vez menos dígitos iniciales. Con menos pistas hay que comparar más casillas antes de estar seguro." },
      },
      {
        q: { ko: "오늘의 도전은 무엇인가요?", en: "What is the Daily Challenge?", ja: "デイリーチャレンジとは？", zh: "每日挑战是什么？", fr: "Qu'est-ce que le défi du jour ?", es: "¿Qué es el reto diario?" },
        a: { ko: "날짜마다 정해진 한 판을 모두가 똑같이 풉니다. 날마다 이어서 풀면 연속 기록이 쌓이고, 최고 시간도 따로 남습니다.", en: "Everyone solves the same board for the date. Solving on consecutive days builds a streak, and your best time is kept too.", ja: "日付ごとに決まった一盤を全員が同じように解きます。毎日続けると連続記録が伸び、ベストタイムも残ります。", zh: "每天大家解同一盘题。连续每天完成会累计连胜，最快用时也会保存。", fr: "Tout le monde résout la même grille du jour. Jouer plusieurs jours de suite crée une série, et votre meilleur temps est gardé.", es: "Todos resuelven el mismo tablero del día. Jugar días seguidos crea una racha, y también se guarda tu mejor tiempo." },
      },
    ],
  },
  reversi: {
    rules: {
      ko: ["흑이 먼저 둡니다. 가운데 네 칸에 흑백 두 개씩 놓고 시작합니다.", "돌을 놓을 때 가로·세로·대각선 중 한 방향 이상에서 상대 돌을 내 돌 사이에 끼워야 합니다.", "끼운 상대 돌은 모두 내 색으로 뒤집힙니다. 여러 방향이면 모두 뒤집힙니다.", "둘 곳이 없으면 차례를 넘깁니다.", "양쪽 모두 둘 곳이 없으면 끝나고, 돌이 많은 쪽이 이깁니다."],
      en: ["Black moves first. The game starts with two black and two white discs in the four center squares.", "A move must trap at least one line of opponent discs between the new disc and one of yours, across, down or diagonally.", "Every trapped disc flips to your color, in every direction that traps.", "If you have no legal move, you pass.", "When neither side can move, the game ends and the side with more discs wins."],
      ja: ["黒が先手です。中央の四マスに黒白二つずつ置いて始めます。", "置くときは、縦・横・斜めのどれか一方向以上で相手の石を自分の石ではさむ必要があります。", "はさんだ相手の石はすべて自分の色に返ります。複数の方向ならすべて返ります。", "置ける場所がなければパスします。", "両者とも置けなくなったら終わりで、石の多い方が勝ちです。"],
      zh: ["黑方先走。开局时中央四格黑白各两枚。", "落子时必须在横、竖、斜至少一个方向上用自己的棋子夹住对方棋子。", "被夹住的对方棋子全部翻成己方颜色，多个方向同时翻。", "无处可下时跳过本回合。", "双方都无处可下时结束，棋子多的一方获胜。"],
      fr: ["Noir commence. La partie démarre avec deux pions noirs et deux blancs au centre.", "Un coup doit encadrer au moins une ligne de pions adverses entre le nouveau pion et un des vôtres, en ligne, en colonne ou en diagonale.", "Tous les pions encadrés passent à votre couleur, dans chaque direction.", "Sans coup légal, vous passez.", "Quand aucun camp ne peut jouer, la partie s'arrête et le camp qui a le plus de pions gagne."],
      es: ["Empiezan las negras. La partida arranca con dos fichas negras y dos blancas en el centro.", "Cada jugada debe encerrar al menos una línea de fichas rivales entre la nueva y una tuya, en horizontal, vertical o diagonal.", "Todas las fichas encerradas pasan a tu color, en cada dirección.", "Si no tienes jugada legal, pasas.", "Cuando ninguno puede jugar, termina y gana quien tiene más fichas."],
    },
    faqs: [
      {
        q: { ko: "초반에 돌을 많이 뒤집는 게 좋은가요?", en: "Should I flip as many discs as possible early?", ja: "序盤はたくさん返すのが良いですか？", zh: "开局多翻棋子好吗？", fr: "Faut-il retourner beaucoup de pions au début ?", es: "¿Conviene voltear muchas fichas al principio?" },
        a: { ko: "대개 아닙니다. 초반에는 돌이 적고 둘 곳(기동력)이 많은 쪽이 유리합니다. 많이 뒤집으면 상대에게 둘 곳을 늘려 주기 쉽습니다.", en: "Usually not. Early on, the side with fewer discs and more legal moves (mobility) is better off. Big flips tend to hand your opponent more moves.", ja: "たいていは逆効果です。序盤は石が少なく打てる場所(着手可能数)が多い方が有利です。たくさん返すと相手の打てる場所を増やしがちです。", zh: "通常不好。开局时棋子少、可落子点（行动力）多的一方更有利。翻得多往往给对手增加落点。", fr: "En général non. Au début, mieux vaut moins de pions et plus de coups possibles (mobilité). Retourner beaucoup donne souvent plus de coups à l'adversaire.", es: "Normalmente no. Al principio conviene tener menos fichas y más jugadas posibles (movilidad). Voltear mucho suele dar más jugadas al rival." },
      },
      {
        q: { ko: "혼자서도, 둘이서도 할 수 있나요?", en: "Can I play alone or with a friend?", ja: "一人でも二人でも遊べますか？", zh: "能一个人玩也能两个人玩吗？", fr: "Peut-on jouer seul ou à deux ?", es: "¿Se puede jugar solo o con alguien?" },
        a: { ko: "네. AI 대전은 견습생·숙련가·명인 세 단계이고, 2인 모드는 한 화면에서 번갈아 둡니다.", en: "Yes. Play the AI at Apprentice, Adept or Master, or switch to 2 Players and take turns on one screen.", ja: "はい。AI対戦は見習い・熟練者・名人の三段階で、二人モードは一つの画面で交互に打ちます。", zh: "可以。AI对战有学徒、行家、大师三档，双人模式在同一屏幕轮流落子。", fr: "Oui. Affrontez l'IA en Apprenti, Adepte ou Maître, ou jouez à deux à tour de rôle sur le même écran.", es: "Sí. Juega contra la IA en Aprendiz, Experto o Maestro, o en modo 2 jugadores por turnos en la misma pantalla." },
      },
    ],
  },
  "game-2048": {
    rules: {
      ko: ["4×4 판에서 상하좌우 한 방향으로 밀면 모든 타일이 그쪽 끝까지 움직입니다.", "같은 숫자 두 개가 부딪히면 합쳐져 두 배가 됩니다. 한 번 밀 때 한 타일은 한 번만 합쳐집니다.", "밀 때마다 빈칸 하나에 2 또는 4가 새로 나타납니다.", "합쳐진 숫자만큼 점수가 오릅니다.", "2048 타일을 만들면 이기고, 빈칸도 합칠 곳도 없으면 끝납니다."],
      en: ["On the 4×4 board, a swipe moves every tile as far as it can in that direction.", "Two equal tiles that meet merge into one of double value. A tile merges at most once per swipe.", "After each swipe, a new 2 or 4 appears in an empty cell.", "Each merge adds the new tile's value to your score.", "Make a 2048 tile to win. The game ends when no cell is empty and nothing can merge."],
      ja: ["4×4の盤で上下左右に滑らせると、すべてのタイルがその方向の端まで動きます。", "同じ数字が二つぶつかると合体して二倍になります。一回の操作で一枚が合体するのは一度だけです。", "操作のたびに空きマスに2か4が一枚出ます。", "合体した数字の分だけ得点が増えます。", "2048を作れば勝ちで、空きも合体もできなければ終わりです。"],
      zh: ["在4×4棋盘上朝一个方向滑动，所有方块都移到那一侧尽头。", "两个相同数字相撞合并成两倍。每次滑动一个方块只合并一次。", "每次滑动后空格中出现一个2或4。", "合并出的数字计入得分。", "合出2048即获胜；没有空格也无法合并时结束。"],
      fr: ["Sur la grille 4×4, un glissement pousse toutes les tuiles au bout dans cette direction.", "Deux tuiles égales qui se rencontrent fusionnent en une tuile double. Une tuile fusionne au plus une fois par glissement.", "Après chaque glissement, un 2 ou un 4 apparaît dans une case vide.", "Chaque fusion ajoute la valeur de la nouvelle tuile au score.", "Créez une tuile 2048 pour gagner. La partie s'arrête quand aucune case n'est vide et qu'aucune fusion n'est possible."],
      es: ["En el tablero de 4×4, deslizar mueve todas las fichas hasta el borde en esa dirección.", "Dos fichas iguales que chocan se unen en una del doble. Una ficha se une como mucho una vez por deslizamiento.", "Tras cada deslizamiento aparece un 2 o un 4 en una casilla vacía.", "Cada unión suma al marcador el valor de la nueva ficha.", "Haz una ficha 2048 para ganar. Termina cuando no hay casillas vacías ni uniones posibles."],
    },
    faqs: [
      {
        q: { ko: "실수로 민 걸 되돌릴 수 있나요?", en: "Can I take back a swipe?", ja: "間違えた操作は戻せますか？", zh: "滑错了能撤回吗？", fr: "Peut-on annuler un glissement ?", es: "¿Se puede deshacer un deslizamiento?" },
        a: { ko: "네. 실행 취소 버튼으로 직전 수를 되돌릴 수 있습니다.", en: "Yes. The Undo button takes back your last swipe.", ja: "はい。元に戻すボタンで直前の一手を戻せます。", zh: "可以。撤销按钮能退回上一步。", fr: "Oui. Le bouton Annuler revient sur le dernier glissement.", es: "Sí. El botón Deshacer revierte el último deslizamiento." },
      },
      {
        q: { ko: "2048을 만든 뒤에도 계속할 수 있나요?", en: "Can I keep going after 2048?", ja: "2048の後も続けられますか？", zh: "合出2048后还能继续吗？", fr: "Peut-on continuer après 2048 ?", es: "¿Se puede seguir después de 2048?" },
        a: { ko: "네. 판이 막힐 때까지 4096, 8192처럼 더 큰 타일과 높은 점수를 노릴 수 있습니다.", en: "Yes. Keep playing until the board locks up and chase 4096, 8192 and a higher score.", ja: "はい。盤が詰まるまで4096や8192、さらに高い得点を狙えます。", zh: "可以。在棋盘卡死前继续追求4096、8192和更高分。", fr: "Oui. Continuez jusqu'au blocage pour viser 4096, 8192 et un meilleur score.", es: "Sí. Sigue hasta que el tablero se bloquee y busca 4096, 8192 y más puntos." },
      },
    ],
  },
  wordle: {
    rules: {
      ko: ["숨은 단어는 영어 다섯 글자입니다. 기회는 여섯 번입니다.", "추측도 단어 목록에 있는 다섯 글자 단어여야 합니다.", "초록은 글자와 자리가 모두 맞고, 노랑은 단어에 있지만 다른 자리, 회색은 단어에 없는 글자입니다.", "같은 글자가 두 번 들어간 추측은 정답에 그 글자가 들어 있는 수만큼만 색이 칠해집니다.", "하드 모드에서는 이미 확인된 초록·노랑 글자를 다음 추측에 반드시 써야 합니다."],
      en: ["The hidden word has five English letters. You get six guesses.", "Each guess must be a five-letter word from the word list.", "Green is the right letter in the right spot, yellow is in the word but elsewhere, grey is not in the word.", "If a guess repeats a letter, only as many copies are colored as the answer contains.", "In Hard mode, revealed green and yellow letters must be used in later guesses."],
      ja: ["隠れた単語は英語の五文字です。チャンスは六回です。", "推測も単語リストにある五文字の単語でなければなりません。", "緑は文字も位置も正解、黄は単語にあるが別の位置、灰は単語にない文字です。", "同じ文字を二回使った推測は、正解に含まれる数だけ色が付きます。", "ハードモードでは、判明した緑・黄の文字を次の推測で必ず使います。"],
      zh: ["隐藏单词是五个字母的英文单词，共有六次机会。", "每次猜测也必须是词表中的五字母单词。", "绿色表示字母和位置都对，黄色表示单词中有但位置不对，灰色表示单词中没有。", "猜测中重复的字母，只按答案里出现的次数上色。", "困难模式下，已确认的绿色和黄色字母必须在之后的猜测中使用。"],
      fr: ["Le mot caché a cinq lettres, en anglais. Vous avez six essais.", "Chaque essai doit être un mot de cinq lettres de la liste.", "Vert : bonne lettre bien placée ; jaune : lettre présente ailleurs ; gris : lettre absente.", "Si un essai répète une lettre, seules autant de copies que dans la réponse sont colorées.", "En mode difficile, les lettres vertes et jaunes trouvées doivent être réutilisées."],
      es: ["La palabra oculta tiene cinco letras en inglés. Tienes seis intentos.", "Cada intento debe ser una palabra de cinco letras de la lista.", "Verde es letra y lugar correctos, amarillo está en la palabra pero en otro lugar, gris no está.", "Si un intento repite una letra, solo se colorean tantas copias como tenga la respuesta.", "En modo difícil, las letras verdes y amarillas descubiertas deben usarse después."],
    },
    faqs: [
      {
        q: { ko: "오늘의 단어 말고도 할 수 있나요?", en: "Can I play beyond the daily word?", ja: "今日の単語以外も遊べますか？", zh: "除了每日单词还能玩吗？", fr: "Peut-on jouer en dehors du mot du jour ?", es: "¿Se puede jugar además de la palabra del día?" },
        a: { ko: "네. 무작위 연습으로 원하는 만큼 새 단어를 풀 수 있고, 단계 모드에서는 정해진 횟수 안에 맞히는 도전을 이어 갈 수 있습니다.", en: "Yes. Random practice deals as many new words as you like, and Stages ask you to solve within a set number of guesses.", ja: "はい。ランダム練習で好きなだけ新しい単語を解けます。ステージモードでは決まった回数以内に当てる挑戦が続きます。", zh: "可以。随机练习可以无限出新词，关卡模式要求在限定次数内猜中。", fr: "Oui. L'entraînement aléatoire donne autant de mots que vous voulez, et les étapes demandent de trouver en un nombre d'essais fixé.", es: "Sí. La práctica aleatoria da tantas palabras como quieras, y las etapas piden acertar en un número fijo de intentos." },
      },
      {
        q: { ko: "노란 글자가 나오면 어떻게 하나요?", en: "What should I do with a yellow letter?", ja: "黄色の文字が出たらどうしますか？", zh: "出现黄色字母该怎么办？", fr: "Que faire d'une lettre jaune ?", es: "¿Qué hago con una letra amarilla?" },
        a: { ko: "그 글자는 단어에 있지만 그 자리는 아닙니다. 다음 추측에서 다른 자리에 옮겨 넣으면 자리를 좁힐 수 있습니다.", en: "The letter is in the word but not in that spot. Move it to a new spot in your next guess to narrow down where it goes.", ja: "その文字は単語にありますが、その位置ではありません。次の推測で別の位置に置くと場所を絞れます。", zh: "该字母在单词里但不在这个位置。下一次把它放到别的位置就能缩小范围。", fr: "La lettre est dans le mot mais pas à cette place. Placez-la ailleurs au prochain essai pour cerner sa position.", es: "La letra está en la palabra pero no en ese lugar. Muévela a otro lugar en el siguiente intento para acotar su posición." },
      },
    ],
  },
  checkers: {
    rules: {
      ko: ["미국식 체커입니다. 8×8 판의 어두운 칸에서 각자 말 12개로 시작합니다.", "보통 말은 대각선 앞으로 한 칸 움직이고, 앞쪽으로만 잡습니다.", "잡을 수 있으면 반드시 잡아야 하고, 이어서 잡을 수 있으면 같은 말로 계속 뜁니다.", "상대 끝줄에 닿으면 킹이 되어 뒤로도 움직이고 잡습니다. 뛰는 중에 킹이 되면 그 차례는 끝납니다.", "둘 수 있는 수가 없는 쪽이 집니다."],
      en: ["This is American checkers. Each side starts with 12 men on the dark squares of an 8×8 board.", "A man moves one square diagonally forward and captures forward only.", "Captures are mandatory, and a capture continues with the same piece while more jumps are available.", "A man that reaches the far row is crowned a king, which moves and captures backward too. Crowning during a jump ends the turn.", "A player with no legal move loses."],
      ja: ["アメリカ式チェッカーです。8×8の盤の暗いマスにそれぞれ12個の駒を置いて始めます。", "普通の駒は斜め前に一マス進み、前方向にだけ取れます。", "取れるときは必ず取り、続けて取れるなら同じ駒で跳び続けます。", "相手側の端の列に着くとキングになり、後ろにも動いて取れます。跳ぶ途中でキングになるとその手番は終わります。", "指せる手がない側の負けです。"],
      zh: ["这是美式跳棋。双方各12枚棋子，放在8×8棋盘的深色格上开局。", "普通棋子斜向前走一格，只能向前吃子。", "能吃子时必须吃，还能连吃时用同一枚棋子继续跳。", "走到对方底线升为王，可以后退移动和吃子。在跳吃中升王则本回合结束。", "无棋可走的一方判负。"],
      fr: ["Ce sont les dames américaines (checkers). Chaque camp commence avec 12 pions sur les cases sombres d'un damier 8×8.", "Un pion avance d'une case en diagonale et ne prend que vers l'avant.", "La prise est obligatoire, et elle continue avec la même pièce tant qu'il reste des sauts.", "Un pion qui atteint la dernière rangée devient dame et peut aussi reculer et prendre en arrière. Être couronné pendant un saut termine le tour.", "Un joueur sans coup légal perd."],
      es: ["Son damas americanas. Cada bando empieza con 12 piezas en las casillas oscuras de un tablero de 8×8.", "Una pieza avanza una casilla en diagonal y solo captura hacia delante.", "Capturar es obligatorio, y la captura sigue con la misma pieza mientras haya saltos.", "Una pieza que llega a la última fila se corona dama y también se mueve y captura hacia atrás. Coronarse durante un salto termina el turno.", "Pierde quien no tiene jugada legal."],
    },
    faqs: [
      {
        q: { ko: "왜 원하지 않는 말을 잡아야 하나요?", en: "Why am I forced to make a capture?", ja: "なぜ取りたくない駒を取らされるのですか？", zh: "为什么必须吃子？", fr: "Pourquoi la prise est-elle obligatoire ?", es: "¿Por qué tengo que capturar?" },
        a: { ko: "미국식 체커의 공식 규칙에서 잡기는 의무입니다. 그래서 상대에게 일부러 말을 내주고 더 큰 연속 잡기를 노리는 수가 자주 나옵니다.", en: "Captures are mandatory in the official American rules. That is why players often offer a piece to set up a bigger multi-jump.", ja: "アメリカ式の公式ルールでは取りは義務です。だから、わざと駒を差し出して大きな連続取りを狙う手がよく出ます。", zh: "美式跳棋官方规则规定必须吃子，所以常见故意送子来换取更大连吃的战术。", fr: "Les règles officielles américaines rendent la prise obligatoire. C'est pourquoi on offre souvent une pièce pour préparer une prise multiple.", es: "Las reglas oficiales americanas hacen obligatoria la captura. Por eso es común ofrecer una pieza para preparar una captura múltiple." },
      },
      {
        q: { ko: "둘이서 한 화면에서 할 수 있나요?", en: "Can two people play on one screen?", ja: "二人で一つの画面で遊べますか？", zh: "两个人能在同一屏幕上玩吗？", fr: "Peut-on jouer à deux sur un écran ?", es: "¿Pueden jugar dos en una pantalla?" },
        a: { ko: "네. 2인 모드에서 번갈아 둡니다. 혼자라면 AI를 견습생·숙련가·명인 중에서 고릅니다.", en: "Yes, in 2 Players mode you take turns. Alone, pick an AI level: Apprentice, Adept or Master.", ja: "はい。二人モードで交互に指します。一人ならAIを見習い・熟練者・名人から選びます。", zh: "可以，在双人模式轮流下。一个人时可选AI学徒、行家、大师。", fr: "Oui, en mode 2 joueurs à tour de rôle. Seul, choisissez l'IA Apprenti, Adepte ou Maître.", es: "Sí, en modo 2 jugadores por turnos. Solo, elige la IA Aprendiz, Experto o Maestro." },
      },
    ],
  },
  "four-in-a-row": {
    rules: {
      ko: ["가로 7열, 세로 6줄 판에서 둘이 번갈아 원반을 떨어뜨립니다.", "원반은 고른 열의 가장 아래 빈칸까지 떨어집니다.", "가로·세로·대각선으로 같은 색 네 개를 먼저 이으면 이깁니다.", "판이 다 찰 때까지 아무도 잇지 못하면 무승부입니다."],
      en: ["Two players take turns dropping discs into a board of 7 columns and 6 rows.", "A disc falls to the lowest empty cell of the chosen column.", "The first to line up four of their color across, down or diagonally wins.", "If the board fills with no line of four, the game is a draw."],
      ja: ["横7列、縦6段の盤に二人が交互にディスクを落とします。", "ディスクは選んだ列のいちばん下の空きマスまで落ちます。", "縦・横・斜めに同じ色を四つ先に並べた方が勝ちです。", "盤が埋まるまで誰も並べられなければ引き分けです。"],
      zh: ["双方轮流向7列6行的棋盘投下圆片。", "圆片落到所选列最下方的空格。", "先在横、竖、斜任一方向连成同色四个者获胜。", "棋盘填满仍无人连成四个则为平局。"],
      fr: ["Deux joueurs lâchent tour à tour un jeton dans une grille de 7 colonnes et 6 rangées.", "Le jeton tombe dans la case vide la plus basse de la colonne choisie.", "Le premier à aligner quatre jetons de sa couleur, en ligne, en colonne ou en diagonale, gagne.", "Si la grille se remplit sans alignement de quatre, c'est un match nul."],
      es: ["Dos jugadores sueltan fichas por turnos en un tablero de 7 columnas y 6 filas.", "La ficha cae a la casilla vacía más baja de la columna elegida.", "Gana quien alinea primero cuatro de su color en horizontal, vertical o diagonal.", "Si el tablero se llena sin cuatro en línea, es empate."],
    },
    faqs: [
      {
        q: { ko: "AI는 얼마나 강한가요?", en: "How strong is the AI?", ja: "AIはどのくらい強いですか？", zh: "AI有多强？", fr: "L'IA est-elle forte ?", es: "¿Qué tan fuerte es la IA?" },
        a: { ko: "세 단계입니다. 견습생은 몇 수 앞만 보고, 명인은 일곱 수 앞까지 읽어 가장 좋은 열을 고릅니다.", en: "There are three levels. Apprentice looks a couple of moves ahead, and Master reads seven moves deep to pick the best column.", ja: "三段階です。見習いは数手先だけを見て、名人は七手先まで読んで最善の列を選びます。", zh: "共三档。学徒只看两步，大师会读到七步选出最佳列。", fr: "Trois niveaux. L'Apprenti voit deux coups à l'avance, le Maître lit sept coups pour choisir la meilleure colonne.", es: "Hay tres niveles. Aprendiz mira un par de jugadas por delante y Maestro lee siete para elegir la mejor columna." },
      },
      {
        q: { ko: "이기는 기본 요령은?", en: "What's the basic way to win?", ja: "勝つための基本は？", zh: "取胜的基本思路？", fr: "Quelle est la base pour gagner ?", es: "¿Cuál es la base para ganar?" },
        a: { ko: "가운데 열을 차지하면 네 방향으로 이을 기회가 가장 많습니다. 한 번에 위협 두 개를 만들면 상대가 둘 다 막을 수 없습니다.", en: "The center column joins the most possible lines of four. Create two threats at once, and your opponent cannot block both.", ja: "中央の列は四つ並びの可能性がいちばん多い場所です。一度に二つの脅威を作ると、相手は両方を防げません。", zh: "中间列能参与的连线最多。同时制造两个威胁，对手无法都挡住。", fr: "La colonne centrale entre dans le plus d'alignements possibles. Créez deux menaces à la fois : l'adversaire ne peut pas bloquer les deux.", es: "La columna central participa en más líneas posibles. Crea dos amenazas a la vez y el rival no podrá bloquear ambas." },
      },
    ],
  },
  "water-sort": {
    rules: {
      ko: ["맨 위 색 층은 같은 색 위나 빈 시험관에만 부을 수 있습니다.", "받는 시험관에 빈자리가 있는 만큼만 부어집니다.", "같은 색이 위에 여러 층 이어져 있으면 한 번에 함께 부어집니다.", "모든 시험관이 한 가지 색으로 가득 차거나 비어 있으면 완성입니다.", "더 부을 곳이 없으면 실행 취소하거나 새 판을 시작합니다."],
      en: ["The top color layer can be poured only onto the same color or into an empty tube.", "Only as much pours as the receiving tube has room for.", "Several layers of the same color on top pour together.", "The board is solved when every tube is either full of one color or empty.", "If no pour is left, undo or start a new board."],
      ja: ["いちばん上の色の層は、同じ色の上か空の試験管にだけ注げます。", "受ける試験管の空きの分だけ注がれます。", "同じ色が上に何層も続いていれば一度にまとめて注がれます。", "すべての試験管が一色で満杯か空になれば完成です。", "注げる場所がなければ、元に戻すか新しい盤を始めます。"],
      zh: ["最上层颜色只能倒在同色上或空试管里。", "只倒入接收试管剩余空间的量。", "顶部连续的同色层会一次一起倒出。", "每支试管都装满单一颜色或为空时即完成。", "无处可倒时可撤销或开新局。"],
      fr: ["La couche du dessus ne se verse que sur la même couleur ou dans un tube vide.", "Il ne coule que ce que le tube receveur peut contenir.", "Plusieurs couches de même couleur sur le dessus se versent ensemble.", "La grille est résolue quand chaque tube est plein d'une seule couleur ou vide.", "S'il n'y a plus de versement possible, annulez ou lancez une nouvelle grille."],
      es: ["La capa de arriba solo se vierte sobre el mismo color o en un tubo vacío.", "Solo cae lo que cabe en el tubo que recibe.", "Varias capas del mismo color arriba se vierten juntas.", "Se resuelve cuando cada tubo está lleno de un solo color o vacío.", "Si no queda ningún vertido, deshaz o empieza un tablero nuevo."],
    },
    faqs: [
      {
        q: { ko: "힌트나 시험관 추가가 있나요?", en: "Are there hints or extra tubes?", ja: "ヒントや試験管の追加はありますか？", zh: "有提示或额外试管吗？", fr: "Y a-t-il des indices ou des tubes en plus ?", es: "¿Hay pistas o tubos extra?" },
        a: { ko: "네. 힌트는 다음에 부을 시험관 쌍을 알려 주고, +1 시험관은 빈 시험관을 하나 더 줍니다.", en: "Yes. Hint shows which tube to pour into which next, and +1 Tube adds one empty tube.", ja: "はい。ヒントは次に注ぐ試験管の組を示し、+1試験管は空の試験管を一本足します。", zh: "有。提示会指出下一步从哪支倒到哪支，+1试管会多给一支空试管。", fr: "Oui. L'indice montre quel tube verser dans lequel, et +1 tube ajoute un tube vide.", es: "Sí. La pista indica qué tubo verter en cuál, y +1 tubo añade un tubo vacío." },
      },
      {
        q: { ko: "적은 횟수로 푸는 요령은?", en: "How do I solve in fewer moves?", ja: "少ない手数で解くコツは？", zh: "怎样用更少步数完成？", fr: "Comment résoudre en moins de coups ?", es: "¿Cómo resolver en menos movimientos?" },
        a: { ko: "빈 시험관은 아껴 두고, 같은 색이 이미 많이 쌓인 시험관부터 채우세요. 붓기 전에 그 다음 수까지 한 번 더 보면 막다른 판을 피할 수 있습니다.", en: "Save empty tubes, and fill the tube that already holds the most of one color first. Look one pour ahead before pouring to avoid dead ends.", ja: "空の試験管は温存し、同じ色が多く溜まった試験管から埋めましょう。注ぐ前に次の一手まで見ると行き詰まりを避けられます。", zh: "留着空试管，先补满已堆了较多同色的试管。倒之前多看一步，就能避免死局。", fr: "Gardez les tubes vides et complétez d'abord celui qui contient le plus d'une couleur. Regardez un versement plus loin pour éviter les impasses.", es: "Guarda los tubos vacíos y completa primero el que ya tiene más de un color. Mira un vertido más allá para evitar callejones sin salida." },
      },
    ],
  },
  janggi: {
    rules: {
      ko: ["초가 먼저 둡니다. 궁(왕)과 사는 궁성 안에서만 움직입니다.", "차는 가로·세로로 막히지 않는 만큼 움직이고, 궁성 안에서는 대각선 선을 따라서도 움직입니다.", "포는 기물 하나를 뛰어넘어야 움직이거나 잡을 수 있고, 다른 포는 넘지도 잡지도 못합니다.", "마는 직선 한 칸 뒤 대각선 한 칸, 상은 직선 한 칸 뒤 대각선 두 칸을 가며, 가는 길이 막히면 못 갑니다.", "졸·병은 앞이나 옆으로 한 칸씩 움직입니다. 이 판은 상대 궁을 잡으면 이기는 간이 규칙이며, 장군·빅장·반복수 판정은 없습니다."],
      en: ["Cho moves first. The general and guards stay inside the palace.", "Chariots slide any distance across or down, and may also follow the diagonal lines inside a palace.", "A cannon must jump exactly one piece to move or capture, and it can neither jump nor capture another cannon.", "A horse goes one step straight then one diagonal; an elephant goes one straight then two diagonal. Either is stopped if a point on its path is occupied.", "Soldiers step forward or sideways. This board uses casual rules: capturing the enemy general wins, with no check, bikjang or repetition rulings."],
      ja: ["チョ(楚)が先手です。宮(王)と士は宮城の中だけを動きます。", "車は縦横に遮られない限り進み、宮城の中では斜めの線に沿っても動けます。", "包は駒を一つ跳び越えないと動けず取れません。別の包は越えることも取ることもできません。", "馬はまっすぐ一歩のあと斜め一歩、象はまっすぐ一歩のあと斜め二歩進み、途中がふさがると進めません。", "卒・兵は前か横に一歩ずつ動きます。この盤は相手の宮を取れば勝ちの簡易ルールで、王手・ビッチャン・千日手の判定はありません。"],
      zh: ["楚方先走。宫（将）与士只在九宫内移动。", "车横竖直行不限格数，在九宫内也可沿斜线走。", "包必须跳过恰好一个棋子才能移动或吃子，且不能跳过或吃掉另一个包。", "马先直走一格再斜走一格，象先直走一格再斜走两格，途中有子则不能走。", "卒、兵向前或横向走一格。本棋盘采用简易规则：吃掉对方的将即获胜，不判将军、对将（bikjang）和重复局面。"],
      fr: ["Cho joue en premier. Le général et les gardes restent dans le palais.", "Les chars glissent à volonté en ligne ou en colonne, et peuvent aussi suivre les diagonales du palais.", "Un canon doit sauter exactement une pièce pour se déplacer ou prendre, et ne peut ni sauter ni prendre un autre canon.", "Le cheval fait un pas droit puis un pas en diagonale ; l'éléphant un pas droit puis deux en diagonale. Une pièce sur le chemin les bloque.", "Les soldats avancent ou vont de côté d'un pas. Ce plateau suit des règles simplifiées : prendre le général adverse gagne, sans échec, bikjang ni répétition."],
      es: ["Empieza Cho. El general y los guardias se quedan dentro del palacio.", "Los carros se deslizan cualquier distancia en horizontal o vertical, y también por las diagonales del palacio.", "Un cañón debe saltar exactamente una pieza para moverse o capturar, y no puede saltar ni capturar otro cañón.", "El caballo da un paso recto y uno diagonal; el elefante uno recto y dos diagonales. Una pieza en el camino los bloquea.", "Los soldados avanzan o van de lado un paso. Este tablero usa reglas sencillas: capturar al general rival gana, sin jaque, bikjang ni repetición."],
    },
    faqs: [
      {
        q: { ko: "포는 왜 바로 움직이지 못하나요?", en: "Why can't my cannon move?", ja: "包がすぐ動けないのはなぜ？", zh: "为什么包不能直接走？", fr: "Pourquoi mon canon ne bouge-t-il pas ?", es: "¿Por qué no se mueve mi cañón?" },
        a: { ko: "포는 사이에 기물이 정확히 하나 있어야 그 기물을 넘어 움직입니다. 넘을 기물이 없거나 그 기물이 포라면 움직일 수 없습니다.", en: "A cannon needs exactly one piece between it and its target to jump over. With no piece to jump, or if that piece is a cannon, it cannot move.", ja: "包は間にちょうど一つの駒があるときだけ、それを跳び越えて動けます。跳ぶ駒がないか、その駒が包なら動けません。", zh: "包与目标之间要恰好隔一个棋子才能跳过去。没有可跳的子，或那个子是包，就不能走。", fr: "Un canon a besoin d'exactement une pièce à sauter. Sans pièce à sauter, ou si c'est un canon, il ne peut pas bouger.", es: "El cañón necesita exactamente una pieza intermedia para saltar. Sin pieza que saltar, o si es otro cañón, no puede moverse." },
      },
      {
        q: { ko: "AI 단계는 어떻게 다른가요?", en: "How do the AI levels differ?", ja: "AIの段階は何が違いますか？", zh: "AI各档有何不同？", fr: "Quelle différence entre les niveaux d'IA ?", es: "¿En qué se diferencian los niveles de IA?" },
        a: { ko: "견습생은 한 수 앞을 보고 좋은 수 몇 개 중에서 고르고, 숙련가는 두 수, 명인은 세 수 앞까지 읽어 가장 좋은 수를 둡니다. 둘이서 할 때는 2인 모드를 쓰세요.", en: "Apprentice looks one move ahead and picks among a few good moves; Adept reads two moves and Master three, playing the best one. For two people, use 2 Players mode.", ja: "見習いは一手先を見て良い手の中から選び、熟練者は二手、名人は三手先まで読んで最善手を指します。二人なら二人モードを使います。", zh: "学徒看一步并在几个好棋中挑选，行家读两步，大师读三步并走最佳着法。两人对弈请用双人模式。", fr: "L'Apprenti voit un coup et choisit parmi quelques bons coups ; l'Adepte lit deux coups et le Maître trois, en jouant le meilleur. À deux, utilisez le mode 2 joueurs.", es: "Aprendiz mira una jugada y elige entre varias buenas; Experto lee dos y Maestro tres, jugando la mejor. Para dos personas, usa el modo 2 jugadores." },
      },
    ],
  },
};
