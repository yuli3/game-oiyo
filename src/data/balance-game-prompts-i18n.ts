import type { Locale } from "../lib/i18n";
import { BALANCE_GAME_PROMPTS, type BalancePrompt } from "./balance-game-prompts";

// Balance-game prompts for the other five locales (2026-12-28): most visitors come from abroad and saw Korean only.
// One line per prompt id, "A | B", in the order of BALANCE_GAME_PROMPTS. Votes are shared across languages by id, so
// each line keeps the Korean dilemma; money, brands and dishes use what a local reader knows.
const LINES: Record<Exclude<Locale, "ko">, string> = {
  en: `
A month without internet | A month without a smartphone
Only coffee for the rest of your life | Only tea for the rest of your life
Wear the same outfit every day | Eat the same meal every day
Laugh nonstop through a movie | Cry nonstop through a series
Live alone on a desert island | Live alone in the middle of a desert
Everything you say is a lie | You can never speak again
Superhuman body | Superhuman mind
It is night all day long | It is daylight all night long
Live 100 years in the past | Live 100 years in the future
Summer trip to the mountains | Summer trip to the beach
$1 million, guaranteed | A 50% chance at $100 million
Somewhere cold | Somewhere hot
Star in a reality TV show | Spend two years unemployed
Only salty food | Only sweet food
Be respected all over the world | Have a superpower
Give up heating and air conditioning | Give up the internet
Throw up on your crush | Your crush throws up on you
Live with a koala | Live with a panda
Always 10 minutes late | Always 20 minutes early
Die before your spouse | Die after your spouse
End world hunger | Fix climate change
Go down in history for something stupid | Be completely forgotten after you die
You win $1,000 in the lottery | Your best friend wins $100,000
No smartphone for a month | No shower for a month
Free travel for life | Everyone around you looks up to you for life
Only League of Legends forever | Only PUBG forever
Stay single for life | Marry someone who never grows up
Have a clone of yourself | Have a clone of someone else
See the near future | Change the past
Be able to persuade anyone | Be able to learn anything
A job you love, 7 to 6 | A job you hate, 9 to 5
Meet your true love | Win $100,000 in the lottery
Live as Wonder Woman | Live as Captain Marvel
Live with a housekeeper | Live with a chef
Be a noble in any time and place in the past | Be an ordinary person today
Hold in a fart on a first date | Hold in a fart at your wedding
Milk chocolate | White chocolate
Eat with your hands at a fancy restaurant | Use fine silverware at a street food stall
$2,000 a month and no job | $7,000 a month at an office job
$30k a year, home at 5 sharp | $60k a year, overtime until 10 every night
A 1-hour round trip, standing on a packed train | A 2-hour round trip on an empty bus
Take 7 nephews and nieces to a play café | Take 7 aunts out for coffee
A trip planned to the minute | Just a plane ticket and no plan
Sleepy, but you have to stay awake | Hungry, but you can't eat
Winter clothes in summer | Summer clothes in winter
Strawberries in your soup | Pickles on your ice cream
Never feel stressed again | Always be able to make others happy
A movie with sound only | A movie with picture only
Comfortable love | Heart-racing love
Gorgeous, but not smart | Ugly, with an IQ of 200
Always know when someone lies | Lie and never get caught
Pastry with custard | Pastry with sweet red beans
Sauce poured over the fried food | Sauce on the side for dipping
Mint chocolate is food | Mint chocolate is toothpaste
Take the bus | Take the subway
10 years in the mountains without internet for $1 million | 3 years on a deep-sea fishing boat for $1 million
People call you kind but dumb | People call you sly but smart
Chase the happiness money can't buy | You need money to make yourself and others happy
You only live for yourself after a brush with death | You already live for your own happiness
Salted butter roll | Spicy hot pot
I like people who are blunt | I like people who choose their words
Fall asleep the moment you lie down | Get $1,000 in your account right now
Future humans will just play and eat | Future humans will fight wars over a piece of bread
Remember anything after seeing it once | People instantly like you for no reason
Someone who texts all day, even if it's tiring | Someone easygoing who texts now and then
Be reborn as a hippo | Be reborn as a crocodile
Marriage is finding a business partner | Marriage is finding someone who always gives you butterflies
The only non-genius on a team of geniuses | The only hope of a hopeless team, doing all the work`,
  ja: `
1か月ネットなしで暮らす | 1か月スマホなしで暮らす
一生コーヒーしか飲めない | 一生お茶しか飲めない
毎日同じ服を着る | 毎日同じメニューを食べる
映画を見てずっと笑い続ける | ドラマを見てずっと泣き続ける
無人島で一人暮らし | 砂漠の真ん中で一人暮らし
口を開けば必ずうそになる | 二度と話せない
超人的な体を手に入れる | 超人的な頭脳を手に入れる
24時間ずっと夜 | 24時間ずっと昼
100年前の過去で暮らす | 100年後の未来で暮らす
夏の旅行は山 | 夏の旅行は海
確実に1億円もらう | 50％の確率で100億円もらう
寒い場所が好き | 暑い場所が好き
リアリティ番組に出る | 2年間無職で過ごす
しょっぱいものだけ食べる | 甘いものだけ食べる
世界中から尊敬される | 超能力を手に入れる
冷暖房をあきらめる | ネットをあきらめる
好きな人に吐いてしまう | 好きな人に吐かれる
コアラと暮らす | パンダと暮らす
約束にいつも10分遅れる | 約束にいつも20分早く着く
配偶者より先に死ぬ | 配偶者より後に死ぬ
世界の飢餓を解決する | 世界の気候問題を解決する
ばかなことで歴史に名を残す | 死後に完全に忘れられる
自分が宝くじで10万円当たる | 親友が宝くじで1000万円当たる
1か月スマホを使わない | 1か月シャワーを浴びない
一生タダで旅行できる | 一生まわりの人に認められる
一生リーグ・オブ・レジェンドだけ | 一生PUBGだけ
一生独身でいる | 子どもっぽい相手と結婚する
自分のクローンを持つ | 他人のクローンを持つ
近い未来を予知する | 過去を変える
誰でも説得できる能力 | 何でも習得できる能力
好きな仕事を7時から18時まで | 嫌いな仕事を9時から17時まで
運命の人に出会う | 宝くじで1000万円当たる
ワンダーウーマンとして生きる | キャプテン・マーベルとして生きる
家政婦さんと暮らす | シェフと暮らす
過去の好きな時代と場所で貴族になる | 今の時代で普通の人として生きる
初デートでおならを我慢する | 結婚式でおならを我慢する
ミルクチョコ | ホワイトチョコ
高級レストランで手づかみで食べる | 屋台で銀のナイフとフォークで食べる
月20万円もらえる無職 | 月70万円の会社員
年収300万円で毎日17時に退社 | 年収600万円で毎日22時まで残業
満員電車で立って往復1時間 | がらがらのバスで往復2時間
甥っ子姪っ子7人とキッズカフェ | おば7人と普通のカフェ
分刻みで計画した旅行 | 航空券だけ買った無計画の旅行
眠いのに寝られない | おなかがすいたのに食べられない
夏に冬服を着る | 冬に夏服を着る
いちご入りのみそ汁 | キムチのせアイス
自分のストレスを消す能力 | 他人をいつも幸せにする能力
映画館で音だけ聞く | 映画館で映像だけ見る
落ち着く恋がいい | ときめく恋がいい
魅力的だけど頭は良くない | 見た目は残念だけどIQ200
人のうそを見抜く能力 | 絶対ばれずにうそをつく能力
カスタードのたい焼き | あんこのたい焼き
から揚げにレモンをかける | から揚げにレモンをかけない
チョコミントは食べ物 | チョコミントは歯みがき粉
移動はバスがいい | 移動は地下鉄がいい
山奥でネットなし10年、1億円 | 遠洋漁船で3年、1億円
「優しいけどばか」と言われる | 「ずるいけど賢い」と言われる
お金で買えない幸せを追う | お金がないと自分も周りも幸せにできない
死にかけて初めて自分の幸せのために生きられる | 今も十分、自分の幸せのために生きている
塩パン | マーラータン
とにかく正直な人が好き | 言葉を選ぶ人が好き
横になった瞬間に眠れる能力 | 今すぐ口座に10万円
未来の人類は遊んで暮らす | 未来の人類はパン一切れで戦争する
一度見たら一生忘れない能力 | なぜか人に好かれる能力
疲れるけど一日中連絡をくれる人 | 楽だけどたまに連絡をくれる人
カバに生まれ変わる | ワニに生まれ変わる
結婚は共同経営者を探すこと | 結婚は一生ときめく相手を探すこと
自分以外みんな天才のチーム | 自分だけが頼りで一人で働くチーム`,
  zh: `
一个月不上网 | 一个月不用手机
一辈子只能喝咖啡 | 一辈子只能喝茶
每天穿同一套衣服 | 每天吃同一道菜
看电影笑个不停 | 看电视剧哭个不停
独自住在荒岛上 | 独自住在沙漠中央
一开口就只能说谎 | 永远不能说话
拥有超人的体能 | 拥有超人的头脑
一天24小时都是黑夜 | 一天24小时都是白天
回到100年前生活 | 去100年后生活
夏天去山里旅行 | 夏天去海边旅行
百分百拿到500万元 | 50%的机会拿到5亿元
喜欢冷的地方 | 喜欢热的地方
参加真人秀 | 待业两年
只吃咸的 | 只吃甜的
受到全世界尊敬 | 获得超能力
放弃空调和暖气 | 放弃网络
吐在喜欢的人身上 | 被喜欢的人吐一身
和考拉一起生活 | 和熊猫一起生活
约会总是迟到10分钟 | 约会总是早到20分钟
比另一半先离世 | 比另一半后离世
解决全球饥饿问题 | 解决全球气候问题
因为蠢事被载入史册 | 死后被彻底遗忘
自己中5000元彩票 | 最好的朋友中50万元彩票
一个月不用手机 | 一个月不洗澡
一辈子免费旅行 | 一辈子被身边的人认可
一辈子只玩英雄联盟 | 一辈子只玩绝地求生
一辈子单身 | 和长不大的人结婚
拥有自己的克隆人 | 拥有别人的克隆人
预知不久的将来 | 改变过去
能说服任何人 | 什么都能学会
喜欢的工作，早7点到晚6点 | 讨厌的工作，朝九晚五
遇到真爱 | 中50万元彩票
当神奇女侠 | 当惊奇队长
和家政阿姨一起住 | 和大厨一起住
去过去任意时代和地方当贵族 | 在现代当普通人
第一次约会时憋屁 | 婚礼上憋屁
牛奶巧克力 | 白巧克力
在高级餐厅用手抓着吃 | 在路边摊用银刀叉吃
不上班，月入1万 | 上班，月入3.5万
年薪15万，5点准时下班 | 年薪30万，每天加班到10点
挤地铁站着通勤，往返1小时 | 坐空荡荡的公交通勤，往返2小时
带7个侄子侄女去儿童乐园 | 陪7个姑姑去咖啡馆
精确到分钟的旅行计划 | 只买机票、说走就走
很困却不能睡 | 很饿却不能吃
夏天穿冬装 | 冬天穿夏装
草莓炖豆腐 | 泡菜配冰淇淋
消除自己压力的能力 | 总能让别人快乐的能力
在电影院只听声音 | 在电影院只看画面
喜欢安稳的爱情 | 喜欢心动的爱情
有魅力但不聪明 | 长得丑但智商200
能识破别人的谎言 | 说谎永远不会被发现
奶油馅鲷鱼烧 | 红豆馅鲷鱼烧
糖醋里脊要淋汁 | 糖醋里脊要蘸汁
薄荷巧克力是美食 | 薄荷巧克力是牙膏
喜欢坐公交 | 喜欢坐地铁
在山里断网10年拿500万 | 上远洋渔船3年拿500万
被说善良但笨 | 被说狡猾但聪明
追求钱买不到的幸福 | 有钱才能让自己和身边的人幸福
经历过生死才会为自己而活 | 现在就在为自己的幸福而活
海盐面包 | 麻辣烫
喜欢有话直说的人 | 喜欢说话有分寸的人
躺下就能睡着的能力 | 账户马上到账5000元
未来的人类只管吃喝玩乐 | 未来的人类会为一块面包打仗
过目不忘的能力 | 让人莫名有好感的能力
有点累但整天给你发消息的人 | 很省心但偶尔才联系的人
转世成河马 | 转世成鳄鱼
结婚是找合伙人 | 结婚是找一辈子让你心动的人
全队都是天才，只有我不是 | 全队只能靠我，一个人干所有的活`,
  fr: `
Un mois sans internet | Un mois sans smartphone
Ne boire que du café toute sa vie | Ne boire que du thé toute sa vie
Porter la même tenue tous les jours | Manger le même plat tous les jours
Rire sans arrêt devant un film | Pleurer sans arrêt devant une série
Vivre seul sur une île déserte | Vivre seul en plein désert
Mentir chaque fois qu'on parle | Ne plus jamais parler
Un corps surhumain | Un esprit surhumain
La nuit 24 heures sur 24 | Le jour 24 heures sur 24
Vivre 100 ans dans le passé | Vivre 100 ans dans le futur
L'été à la montagne | L'été à la mer
1 million d'euros, garanti | 50 % de chances d'avoir 100 millions
Un endroit froid | Un endroit chaud
Participer à une télé-réalité | Passer deux ans au chômage
Ne manger que du salé | Ne manger que du sucré
Être respecté dans le monde entier | Avoir un superpouvoir
Renoncer au chauffage et à la clim | Renoncer à internet
Vomir sur la personne de tes rêves | Que la personne de tes rêves te vomisse dessus
Vivre avec un koala | Vivre avec un panda
Toujours 10 minutes en retard | Toujours 20 minutes en avance
Mourir avant son conjoint | Mourir après son conjoint
Résoudre la faim dans le monde | Résoudre la crise climatique
Entrer dans l'histoire pour une bêtise | Être totalement oublié après sa mort
Gagner 1 000 € au loto | Ton meilleur ami gagne 100 000 € au loto
Un mois sans smartphone | Un mois sans douche
Voyager gratuitement toute sa vie | Être reconnu par ses proches toute sa vie
Que League of Legends à vie | Que PUBG à vie
Rester célibataire toute sa vie | Épouser quelqu'un d'immature
Avoir un clone de soi | Avoir un clone de quelqu'un d'autre
Prédire le futur proche | Changer le passé
Pouvoir convaincre n'importe qui | Pouvoir tout apprendre
Un travail adoré, de 7 h à 18 h | Un travail détesté, de 9 h à 17 h
Rencontrer le grand amour | Gagner 100 000 € au loto
Vivre comme Wonder Woman | Vivre comme Captain Marvel
Vivre avec une aide à domicile | Vivre avec un chef cuisinier
Être noble à l'époque et au lieu de son choix | Être une personne ordinaire aujourd'hui
Retenir un pet au premier rendez-vous | Retenir un pet à son mariage
Chocolat au lait | Chocolat blanc
Manger avec les doigts dans un grand restaurant | Sortir l'argenterie devant un food truck
2 000 € par mois sans travailler | 7 000 € par mois au bureau
30 000 € par an, sorti à 17 h | 60 000 € par an, au bureau jusqu'à 22 h
1 h de trajet debout dans un métro bondé | 2 h de trajet dans un bus vide
Emmener 7 neveux et nièces au parc de jeux | Emmener 7 tantes au café
Un voyage planifié à la minute | Un billet d'avion et aucun plan
Avoir sommeil sans pouvoir dormir | Avoir faim sans pouvoir manger
Des vêtements d'hiver en été | Des vêtements d'été en hiver
Des fraises dans la soupe | Des cornichons sur la glace
Ne plus jamais stresser | Toujours savoir rendre les autres heureux
Un film avec le son seulement | Un film avec l'image seulement
Un amour tranquille | Un amour qui fait battre le cœur
Beau, mais pas malin | Moche, avec 200 de QI
Repérer tous les mensonges | Mentir sans jamais se faire prendre
Chausson à la crème | Chausson aux haricots rouges
Verser la sauce sur les frites | Tremper les frites dans la sauce
La menthe-chocolat, c'est bon | La menthe-chocolat, c'est du dentifrice
Prendre le bus | Prendre le métro
10 ans en montagne sans internet pour 1 million | 3 ans sur un chalutier pour 1 million
Passer pour gentil mais bête | Passer pour rusé mais intelligent
Chercher le bonheur qui ne s'achète pas | Il faut de l'argent pour rendre heureux
Il faut frôler la mort pour vivre pour soi | Je vis déjà pour mon bonheur
Petit pain au beurre salé | Fondue épicée
J'aime les gens francs | J'aime les gens qui pèsent leurs mots
S'endormir à peine couché | Recevoir 1 000 € tout de suite
L'humain du futur ne fera que s'amuser | L'humain du futur se battra pour un bout de pain
Tout retenir en un seul regard | Plaire aux gens sans raison
Quelqu'un qui écrit toute la journée, même si ça fatigue | Quelqu'un de facile à vivre qui écrit parfois
Renaître en hippopotame | Renaître en crocodile
Se marier, c'est trouver un associé | Se marier, c'est garder les papillons à vie
Le seul non-génie d'une équipe de génies | Le seul espoir de l'équipe, qui fait tout`,
  es: `
Un mes sin internet | Un mes sin móvil
Beber solo café toda la vida | Beber solo té toda la vida
Llevar la misma ropa todos los días | Comer lo mismo todos los días
Reír sin parar con una película | Llorar sin parar con una serie
Vivir solo en una isla desierta | Vivir solo en medio del desierto
Mentir cada vez que hablas | No volver a hablar nunca
Un cuerpo sobrehumano | Una mente sobrehumana
De noche las 24 horas | De día las 24 horas
Vivir hace 100 años | Vivir dentro de 100 años
Verano en la montaña | Verano en la playa
1 millón seguro | Un 50 % de opciones de ganar 100 millones
Un lugar frío | Un lugar caluroso
Salir en un reality | Pasar dos años sin trabajo
Comer solo salado | Comer solo dulce
Ser respetado en todo el mundo | Tener un superpoder
Renunciar a la calefacción y el aire acondicionado | Renunciar a internet
Vomitarle encima a quien te gusta | Que te vomite encima quien te gusta
Vivir con un koala | Vivir con un panda
Llegar siempre 10 minutos tarde | Llegar siempre 20 minutos antes
Morir antes que tu pareja | Morir después que tu pareja
Acabar con el hambre en el mundo | Resolver la crisis climática
Pasar a la historia por una tontería | Que nadie te recuerde al morir
Ganar 1000 en la lotería | Que tu mejor amigo gane 100 000
Un mes sin móvil | Un mes sin ducharte
Viajar gratis toda la vida | Que tu gente te admire toda la vida
Solo League of Legends para siempre | Solo PUBG para siempre
Vivir soltero para siempre | Casarte con alguien que no madura
Tener un clon tuyo | Tener un clon de otra persona
Ver el futuro cercano | Cambiar el pasado
Poder convencer a cualquiera | Poder aprender cualquier cosa
Un trabajo que amas, de 7 a 18 h | Un trabajo que odias, de 9 a 17 h
Encontrar el amor verdadero | Ganar 100 000 en la lotería
Vivir como Wonder Woman | Vivir como Capitana Marvel
Vivir con alguien que limpia la casa | Vivir con un chef
Ser noble en la época y el lugar que elijas | Ser una persona normal hoy
Aguantar un pedo en la primera cita | Aguantar un pedo en tu boda
Chocolate con leche | Chocolate blanco
Comer con las manos en un restaurante de lujo | Usar cubiertos de plata en un puesto callejero
2000 al mes sin trabajar | 7000 al mes en una oficina
30 000 al año y salir a las 5 | 60 000 al año y salir a las 10 de la noche
1 hora de trayecto de pie en un metro lleno | 2 horas de trayecto en un bus vacío
Llevar a 7 sobrinos a un parque infantil | Llevar a 7 tías a una cafetería
Un viaje planeado al minuto | Solo el billete de avión y sin plan
Tener sueño y no poder dormir | Tener hambre y no poder comer
Ropa de invierno en verano | Ropa de verano en invierno
Fresas en la sopa | Pepinillos en el helado
No volver a tener estrés | Poder hacer feliz a cualquiera
Una película solo con sonido | Una película solo con imagen
Un amor tranquilo | Un amor que acelera el corazón
Atractivo, pero poco listo | Feo, con un CI de 200
Saber siempre cuándo te mienten | Mentir sin que te pillen nunca
Bollo relleno de crema | Bollo relleno de judías dulces
La salsa por encima | La salsa aparte, para mojar
El chocolate con menta es comida | El chocolate con menta es pasta de dientes
Ir en autobús | Ir en metro
10 años en la montaña sin internet por 1 millón | 3 años en un pesquero por 1 millón
Que te llamen bueno pero tonto | Que te llamen astuto pero listo
Buscar la felicidad que no se compra | Hace falta dinero para hacer feliz a los tuyos
Solo vives para ti tras rozar la muerte | Ya vivo para mi propia felicidad
Panecillo de mantequilla salada | Olla picante
Me gusta la gente directa | Me gusta la gente que mide sus palabras
Dormirte nada más acostarte | Recibir 1000 en tu cuenta ahora mismo
En el futuro solo jugaremos y comeremos | En el futuro habrá guerras por un trozo de pan
Recordar todo con verlo una vez | Caer bien a la gente sin motivo
Alguien que escribe todo el día, aunque canse | Alguien tranquilo que escribe de vez en cuando
Renacer como hipopótamo | Renacer como cocodrilo
Casarse es encontrar un socio | Casarse es encontrar a quien siempre te dé mariposas
El único que no es un genio en el equipo | La única esperanza del equipo, haciéndolo todo`,
};

const parsed = new Map<Locale, BalancePrompt[]>([["ko", BALANCE_GAME_PROMPTS]]);

/** The prompts in `locale`, with the same ids and order as the Korean list. */
export function balancePromptsFor(locale: Locale): BalancePrompt[] {
  const cached = parsed.get(locale);
  if (cached) return cached;
  const list = LINES[locale as Exclude<Locale, "ko">].trim().split("\n").map((line, index) => {
    const [a, b] = line.split(" | ");
    return { id: BALANCE_GAME_PROMPTS[index].id, a, b };
  });
  parsed.set(locale, list);
  return list;
}
