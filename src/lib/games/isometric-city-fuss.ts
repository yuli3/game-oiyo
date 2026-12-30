import type { Locale } from "../i18n";
import { getCell, isBuilding, type BuildableKind, type CityState, type CitySummary, type GridPoint } from "./isometric-city";

/**
 * 단계마다 한 번 도시에 엉뚱한 손님이 찾아온다. 들어주면 보너스, 무시해도 단계를 깨는 데는 지장이 없다.
 * 누가 어디에 오는지는 단계와 지도 번호로 정해져서 같은 링크를 받은 사람도 같은 손님을 만난다.
 */
export type FussKind = "ducks" | "ufo" | "cat" | "ghost" | "robot" | "whale";

export interface CityFuss {
  readonly kind: FussKind;
  readonly state: "waiting" | "active" | "done";
  /** 손님이 서 있는 도로 칸. */
  readonly at: GridPoint;
  /** 손님이 왔을 때 이미 있던 건물 수. */
  readonly base: number;
}

export const FUSS_KINDS: readonly FussKind[] = ["ducks", "ufo", "cat", "robot", "ghost", "whale"];
export const FUSS_WISH: Record<FussKind, { readonly build: BuildableKind; readonly count: number }> = {
  ducks: { build: "park", count: 2 },
  ufo: { build: "residential", count: 3 },
  cat: { build: "commercial", count: 2 },
  ghost: { build: "civic", count: 1 },
  robot: { build: "power", count: 1 },
  whale: { build: "park", count: 3 },
};
/** 손님은 도시 시간으로 네 시간이 지나고 건물을 두 채 지은 뒤에 온다. */
export const FUSS_AFTER_MINUTES = 240;
export const FUSS_FUNDS = 1_200;
export const FUSS_SCORE = 400;

export function countKind(city: CityState, kind: BuildableKind): number {
  return city.cells.reduce((n, cell) => n + (cell.kind === kind ? 1 : 0), 0);
}

export function planFuss(stage: number, seed: number, city: CityState): CityFuss {
  const middle = city.cells.filter((cell) => cell.kind === "road" && Math.abs(cell.x - 8.5) < 3.2 && Math.abs(cell.z - 8.5) < 3.2);
  // 처음 보는 쪽(+x, +z)에 건물이나 언덕이 없는 자리를 먼저 고른다. 가려지면 재미가 없다.
  const open = middle.filter((cell) =>
    [[1, 0], [0, 1], [1, 1]].every(([dx, dz]) => {
      const k = getCell(city, cell.x + dx!, cell.z + dz!)?.kind ?? "grass";
      return !isBuilding(k) && k !== "hill";
    }),
  );
  const dry = open.filter((cell) =>
    [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => getCell(city, cell.x + dx!, cell.z + dz!)?.kind !== "water"),
  );
  const roads = dry.length > 0 ? dry : open.length > 0 ? open : middle.length > 0 ? middle : city.cells.filter((c) => c.kind === "road");
  const pick = roads[(seed * 31 + stage * 7) % Math.max(1, roads.length)];
  return {
    kind: FUSS_KINDS[(stage - 1 + (seed % 5)) % FUSS_KINDS.length]!,
    state: "waiting",
    at: pick ? { x: pick.x, z: pick.z } : { x: 8, z: 8 },
    base: 0,
  };
}

export function fussProgress(fuss: CityFuss, city: CityState): number {
  const wish = FUSS_WISH[fuss.kind];
  return Math.max(0, Math.min(wish.count, countKind(city, wish.build) - fuss.base));
}

/** 이웃 덕을 보는 자리인지. 이런 자리에 잇달아 지으면 이웃들이 돈을 모아 준다. */
export function isGoodNeighborSpot(city: CityState, kind: BuildableKind, x: number, z: number): boolean {
  const near = { residential: 0, park: 0, power: 0, commercial: 0 };
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dz === 0) continue;
      const other = getCell(city, x + dx, z + dz)?.kind;
      if (other && other in near) near[other as keyof typeof near] += 1;
    }
  }
  if (kind === "residential") return near.park > 0 && near.power === 0;
  if (kind === "power") return near.residential === 0;
  return near.residential > 0;
}
export const comboTip = (combo: number): number => (combo < 2 ? 0 : Math.min(combo, 8) * 20);

// ── 시민 말풍선 ────────────────────────────────────────────────────────────────
export type ChatterTopic = "power" | "jam" | "nopark" | "nojob" | "rain" | "night" | "happy" | "shop" | FussKind;

/** 지금 도시 형편에 맞는 말할 거리. 급한 것부터. */
export function chatterTopic(city: CityState, summary: CitySummary, fuss: CityFuss | undefined, turn: number): ChatterTopic {
  if (fuss?.state === "active" && turn % 2 === 0) return fuss.kind;
  const topics: ChatterTopic[] = [];
  if (summary.powerRatio < 0.99) topics.push("power");
  if (summary.congestion > 0.9) topics.push("jam");
  if (countKind(city, "park") < countKind(city, "residential") / 4) topics.push("nopark");
  if (city.population * 0.72 > summary.jobs) topics.push("nojob");
  if (city.weather === "rain") topics.push("rain");
  const hour = city.minuteOfDay / 60;
  if (hour >= 21 || hour < 5) topics.push("night");
  if (summary.happiness >= 72) topics.push("happy");
  topics.push("shop");
  return topics[turn % topics.length]!;
}

const FUSS_BUBBLE_HEIGHT: Record<FussKind, number> = { ducks: 2.4, ufo: 7.6, cat: 6.4, ghost: 5.6, robot: 6.4, whale: 9 };

export function chatterSpot(city: CityState, fuss: CityFuss | undefined, topic: ChatterTopic, turn: number): (GridPoint & { h: number }) | null {
  if (fuss && topic === fuss.kind) return { ...fuss.at, h: FUSS_BUBBLE_HEIGHT[fuss.kind] };
  const homes = city.cells.filter((cell) => isBuilding(cell.kind) && (topic === "shop" ? cell.kind === "commercial" : cell.kind === "residential"));
  const cell = homes[(turn * 13 + 5) % Math.max(1, homes.length)];
  return cell ? { x: cell.x, z: cell.z, h: 1.4 + cell.level * 0.9 } : null;
}

export interface CityFussCopy {
  /** 손님이 왔을 때 큰 알림, 목표 칸에 붙는 짧은 이름, 다 들어줬을 때. */
  readonly arrive: Record<FussKind, string>;
  readonly wish: Record<FussKind, string>;
  readonly done: Record<FussKind, string>;
  readonly bonus: string;
  readonly combo: (n: number) => string;
  readonly postcard: string;
  /** 자판으로 할 때 한 번 알려 주는 말. */
  readonly keyHint: string;
  /** 실패 화면에서 못 채운 목표 앞에 붙는 말. */
  readonly missing: string;
  readonly chatter: Record<ChatterTopic, readonly string[]>;
}

const ko: CityFussCopy = {
  arrive: {
    ducks: "오리 가족이 도로를 막고 비켜 주질 않아요. 공원 2곳을 지어 주세요.",
    ufo: "외계인이 전세방을 구한대요. 집 3채를 지어 주세요.",
    cat: "집채만 한 고양이가 배고프대요. 가게 2곳을 열어 주세요.",
    ghost: "귀신이 민원 넣을 곳을 찾아요. 공공시설 1곳을 지어 주세요.",
    robot: "길 잃은 로봇이 배터리 3%예요. 발전소 1곳을 지어 주세요.",
    whale: "하늘 고래가 쉬어 가고 싶대요. 공원 3곳을 지어 주세요.",
  },
  wish: { ducks: "오리네 공원", ufo: "외계인 전세방", cat: "고양이 밥집", ghost: "귀신 민원실", robot: "로봇 충전소", whale: "고래 쉼터" },
  done: {
    ducks: "오리 가족이 뒤뚱뒤뚱 이사 갔어요.",
    ufo: "외계인이 전입신고를 마쳤어요.",
    cat: "고양이가 배불리 먹고 골골거려요.",
    ghost: "귀신이 민원 넣고 성불했어요.",
    robot: "로봇이 100% 충전하고 춤춰요.",
    whale: "고래가 물 한 번 뿜고 떠났어요.",
  },
  bonus: "손님 보너스",
  combo: (n) => `좋은 이웃 ×${n}`,
  postcard: "밤이 된 내 도시",
  keyHint: "화살표로 칸을 고르고 Enter로 지어요. 1~7은 건물 고르기.",
  missing: "모자란 목표",
  chatter: {
    power: ["냉장고 속 아이스크림이 위험해요!", "촛불 켜고 라면 먹는 중이에요."],
    jam: ["걸어가는 게 더 빨라요.", "버스에서 한 살 더 먹었어요."],
    nopark: ["강아지가 산책할 데가 없대요.", "그늘 한 평만 주세요, 시장님."],
    nojob: ["자기소개서만 47번째 써요.", "알바 자리 어디 없나요?"],
    rain: ["파전 부칠 사람 모여요!", "우산을 또 지하철에 두고 왔어요."],
    night: ["치킨 시킬까요, 말까요?", "옆집 아저씨가 노래 연습 중이에요."],
    happy: ["시장님, 옆 동네 가지 마세요.", "우리 동네로 이사 오세요!"],
    shop: ["오늘 붕어빵은 팥이 이겼어요.", "사장님이 덤을 줬어요!"],
    ducks: ["꽥! (비킬 생각 없음)", "꽥꽥. (공원 언제 돼요?)"],
    ufo: ["보증금은 운석으로 될까요?", "지구 월세 실화입니까?"],
    cat: ["냐아아앙! (쿵)", "츄르 한 트럭만요."],
    ghost: ["번호표 뽑고 백 년째예요.", "저 안 무서워요. 민원만요."],
    robot: ["배터리 3%. 삐빅.", "콘센트… 콘센트를…"],
    whale: ["뿌우우. 잠깐만 앉을게요.", "구름은 좀 딱딱해서요."],
  },
};

const en: CityFussCopy = {
  arrive: {
    ducks: "A duck family is blocking the road and won't budge. Build 2 parks.",
    ufo: "An alien is flat hunting. Build 3 homes.",
    cat: "A house-sized cat is hungry. Open 2 shops.",
    ghost: "A ghost wants to file a complaint. Build 1 civic hall.",
    robot: "A lost robot is down to 3% battery. Build 1 power plant.",
    whale: "A sky whale needs a rest. Build 3 parks.",
  },
  wish: { ducks: "Duck parks", ufo: "Alien flat", cat: "Cat diner", ghost: "Ghost desk", robot: "Robot charger", whale: "Whale stop" },
  done: {
    ducks: "The ducks waddled off to their new pond.",
    ufo: "The alien has signed the lease.",
    cat: "The cat is full, and purring very loudly.",
    ghost: "Complaint filed. The ghost rests in peace.",
    robot: "100% charged. The robot is dancing.",
    whale: "The whale spouted once and sailed away.",
  },
  bonus: "Visitor bonus",
  combo: (n) => `Good neighbours ×${n}`,
  postcard: "Your city at night",
  keyHint: "Arrows pick a tile, Enter builds, 1–7 choose what to build.",
  missing: "Still short",
  chatter: {
    power: ["My ice cream is in danger!", "Noodles by candlelight again."],
    jam: ["Walking is faster.", "I had a birthday on this bus."],
    nopark: ["My dog has nowhere to go.", "One tree, Mayor. Just one."],
    nojob: ["That's cover letter number 47.", "Is anybody hiring?"],
    rain: ["I left my umbrella on the train. Again.", "Perfect weather for soup."],
    night: ["Pizza? At this hour? Yes.", "My neighbour is learning the trumpet."],
    happy: ["Please never move away, Mayor.", "Tell your friends to live here!"],
    shop: ["Buy one, get a chat for free.", "They gave me an extra bun!"],
    ducks: ["Quack. (Not moving.)", "Quack? (Is the park ready?)"],
    ufo: ["Do you take meteorites as a deposit?", "Earth rent is HOW much?"],
    cat: ["MEOW. (The street shakes.)", "One truck of tuna, please."],
    ghost: ["I took a number 100 years ago.", "I'm not scary. I have a form."],
    robot: ["Battery 3%. Beep.", "Socket… need socket…"],
    whale: ["Just sitting down for a minute.", "Clouds are lumpy, you know."],
  },
};

const ja: CityFussCopy = {
  arrive: {
    ducks: "カモの一家が道をふさいで動きません。公園を2つ作ってください。",
    ufo: "宇宙人が部屋を探しています。家を3軒建ててください。",
    cat: "家ほど大きな猫がおなかをすかせています。お店を2軒開いてください。",
    ghost: "おばけが苦情を出したいそうです。公共施設を1つ建ててください。",
    robot: "迷子のロボットの電池が残り3%です。発電所を1つ建ててください。",
    whale: "空のクジラがひと休みしたいそうです。公園を3つ作ってください。",
  },
  wish: { ducks: "カモの公園", ufo: "宇宙人の部屋", cat: "猫の食堂", ghost: "おばけ窓口", robot: "ロボ充電所", whale: "クジラの休憩所" },
  done: {
    ducks: "カモの一家がよちよち引っ越しました。",
    ufo: "宇宙人が転入届を出しました。",
    cat: "猫は満腹で、ゴロゴロ鳴いています。",
    ghost: "苦情を出して、おばけは成仏しました。",
    robot: "100%充電。ロボットが踊っています。",
    whale: "クジラは潮をひと吹きして旅立ちました。",
  },
  bonus: "お客さんボーナス",
  combo: (n) => `いいご近所 ×${n}`,
  postcard: "夜のわたしの街",
  keyHint: "矢印でマスを選び、Enterで建てます。1〜7で建物を選択。",
  missing: "足りなかった目標",
  chatter: {
    power: ["冷凍庫のアイスがピンチ!", "ろうそくでラーメン中です。"],
    jam: ["歩いたほうが早いです。", "バスの中で年を越しました。"],
    nopark: ["犬の散歩コースがありません。", "市長、木を一本だけでも。"],
    nojob: ["履歴書、47枚目です。", "バイト募集してませんか?"],
    rain: ["また電車に傘を忘れました。", "今日は鍋にしましょう。"],
    night: ["夜食、食べる? 食べます。", "隣の人が歌の練習中です。"],
    happy: ["市長、ずっといてください。", "友だちにも引っ越しをすすめます!"],
    shop: ["たい焼き、今日はあんこの勝ち。", "おまけしてもらいました!"],
    ducks: ["ガー。(どく気なし)", "ガーガー?(公園まだ?)"],
    ufo: ["敷金は隕石でもいいですか?", "地球の家賃、本当ですか?"],
    cat: ["ニャアアア!(ズシン)", "ツナをトラック一台分。"],
    ghost: ["番号札を取って百年です。", "怖くないです。用紙をください。"],
    robot: ["電池3%。ピピッ。", "コンセント…どこ…"],
    whale: ["ちょっとだけ座りますね。", "雲って、わりと固いんです。"],
  },
};

const zh: CityFussCopy = {
  arrive: {
    ducks: "鸭子一家堵在路上不肯走。请建2座公园。",
    ufo: "外星人正在找房子。请建3栋住宅。",
    cat: "一只像房子那么大的猫饿了。请开2家商店。",
    ghost: "有个鬼想来投诉。请建1座公共设施。",
    robot: "迷路的机器人只剩3%电量。请建1座发电站。",
    whale: "天上的鲸鱼想歇一歇。请建3座公园。",
  },
  wish: { ducks: "鸭子公园", ufo: "外星人的家", cat: "猫咪食堂", ghost: "鬼的窗口", robot: "机器人充电", whale: "鲸鱼歇脚处" },
  done: {
    ducks: "鸭子一家摇摇摆摆搬走了。",
    ufo: "外星人办好了入住手续。",
    cat: "大猫吃饱了,呼噜打得震天响。",
    ghost: "投诉完毕,鬼安心离开了。",
    robot: "充满100%,机器人跳起舞来。",
    whale: "鲸鱼喷了一次水,飞走了。",
  },
  bonus: "访客奖励",
  combo: (n) => `好邻居 ×${n}`,
  postcard: "我的城市夜景",
  keyHint: "方向键选格子，回车建造，1–7 选择建筑。",
  missing: "还差的目标",
  chatter: {
    power: ["冰箱里的冰淇淋要化了!", "点着蜡烛吃泡面。"],
    jam: ["走路都比这快。", "我在公交上过了个生日。"],
    nopark: ["我家狗没地方遛。", "市长,给棵树也行啊。"],
    nojob: ["这是第47份简历了。", "哪里在招人?"],
    rain: ["伞又忘在地铁上了。", "这种天气就该吃火锅。"],
    night: ["要不要点宵夜?要。", "隔壁大叔在练歌。"],
    happy: ["市长,您可别搬走。", "快叫朋友都搬来!"],
    shop: ["老板多送了我一个包子!", "今天豆沙馅赢了。"],
    ducks: ["嘎。(不走)", "嘎嘎?(公园好了吗)"],
    ufo: ["押金可以用陨石付吗?", "地球房租是认真的吗?"],
    cat: ["喵——!(地在抖)", "来一卡车小鱼干。"],
    ghost: ["我取号等了一百年。", "我不吓人,只是来填表。"],
    robot: ["电量3%。哔。", "插座……插座……"],
    whale: ["我就坐一小会儿。", "云其实有点硬。"],
  },
};

const fr: CityFussCopy = {
  arrive: {
    ducks: "Une famille de canards bloque la rue. Construisez 2 parcs.",
    ufo: "Un extraterrestre cherche un appartement. Construisez 3 logements.",
    cat: "Un chat grand comme une maison a faim. Ouvrez 2 commerces.",
    ghost: "Un fantôme veut déposer une plainte. Construisez 1 équipement public.",
    robot: "Un robot perdu n'a plus que 3 % de batterie. Construisez 1 centrale.",
    whale: "Une baleine du ciel veut se reposer. Construisez 3 parcs.",
  },
  wish: { ducks: "Parcs des canards", ufo: "Appart. alien", cat: "Resto du chat", ghost: "Guichet fantôme", robot: "Recharge robot", whale: "Pause baleine" },
  done: {
    ducks: "Les canards ont déménagé en se dandinant.",
    ufo: "L'extraterrestre a signé son bail.",
    cat: "Le chat est repu et ronronne très fort.",
    ghost: "Plainte déposée. Le fantôme repose en paix.",
    robot: "Chargé à 100 %. Le robot danse.",
    whale: "La baleine a soufflé un coup, puis s'est envolée.",
  },
  bonus: "Bonus visiteur",
  combo: (n) => `Bons voisins ×${n}`,
  postcard: "Votre ville la nuit",
  keyHint: "Flèches : choisir une case. Entrée : construire. 1–7 : bâtiment.",
  missing: "Objectifs manqués",
  chatter: {
    power: ["Ma glace est en danger !", "Encore des pâtes à la bougie."],
    jam: ["À pied, c'est plus rapide.", "J'ai fêté mon anniversaire dans ce bus."],
    nopark: ["Mon chien n'a nulle part où aller.", "Un seul arbre, Monsieur le maire."],
    nojob: ["Lettre de motivation n° 47.", "Quelqu'un embauche ?"],
    rain: ["Encore un parapluie oublié dans le métro.", "Un temps à faire de la soupe."],
    night: ["Une pizza à cette heure ? Oui.", "Mon voisin apprend la trompette."],
    happy: ["Ne partez jamais, Monsieur le maire.", "Dites à vos amis de venir !"],
    shop: ["Il m'a offert un croissant !", "On vient pour le pain, on reste pour parler."],
    ducks: ["Coin. (Je ne bouge pas.)", "Coin ? (Et ce parc ?)"],
    ufo: ["Une météorite comme caution, ça va ?", "C'est ça, un loyer terrien ?"],
    cat: ["MIAOU. (La rue tremble.)", "Un camion de thon, merci."],
    ghost: ["J'ai pris un ticket il y a 100 ans.", "Je ne fais pas peur. J'ai un formulaire."],
    robot: ["Batterie 3 %. Bip.", "Une prise… vite…"],
    whale: ["Je m'assois juste une minute.", "Les nuages, c'est plein de bosses."],
  },
};

const es: CityFussCopy = {
  arrive: {
    ducks: "Una familia de patos corta la calle y no se mueve. Construye 2 parques.",
    ufo: "Un extraterrestre busca piso. Construye 3 viviendas.",
    cat: "Un gato del tamaño de una casa tiene hambre. Abre 2 tiendas.",
    ghost: "Un fantasma quiere poner una queja. Construye 1 edificio público.",
    robot: "Un robot perdido tiene un 3 % de batería. Construye 1 central.",
    whale: "Una ballena del cielo quiere descansar. Construye 3 parques.",
  },
  wish: { ducks: "Parques de patos", ufo: "Piso alien", cat: "Bar del gato", ghost: "Ventanilla", robot: "Cargar robot", whale: "Parada ballena" },
  done: {
    ducks: "Los patos se han mudado, contoneándose.",
    ufo: "El extraterrestre ya firmó el contrato.",
    cat: "El gato está lleno y ronronea muy fuerte.",
    ghost: "Queja presentada. El fantasma descansa en paz.",
    robot: "Cargado al 100 %. El robot está bailando.",
    whale: "La ballena soltó un chorro y se fue volando.",
  },
  bonus: "Extra por visita",
  combo: (n) => `Buenos vecinos ×${n}`,
  postcard: "Tu ciudad de noche",
  keyHint: "Flechas: elegir casilla. Intro: construir. 1–7: edificio.",
  missing: "Metas que faltaron",
  chatter: {
    power: ["¡Mi helado está en peligro!", "Otra cena a la luz de las velas."],
    jam: ["Andando se llega antes.", "Cumplí años en este autobús."],
    nopark: ["Mi perro no tiene dónde pasear.", "Un árbol, alcalde. Solo uno."],
    nojob: ["Ya es mi currículum número 47.", "¿Alguien contrata?"],
    rain: ["Otra vez me dejé el paraguas en el metro.", "Hoy toca sopa."],
    night: ["¿Pizza a estas horas? Sí.", "Mi vecino aprende a tocar la trompeta."],
    happy: ["Alcalde, no te vayas nunca.", "¡Dile a tus amigos que se muden!"],
    shop: ["¡Me han regalado un churro!", "Vine a por pan y me quedé charlando."],
    ducks: ["Cuac. (No me muevo.)", "¿Cuac? (¿Y el parque?)"],
    ufo: ["¿La fianza puede ser un meteorito?", "¿ESO cuesta un piso en la Tierra?"],
    cat: ["MIAU. (Tiembla la calle.)", "Un camión de atún, por favor."],
    ghost: ["Cogí número hace cien años.", "No doy miedo. Traigo un formulario."],
    robot: ["Batería 3 %. Bip.", "Enchufe… enchufe…"],
    whale: ["Solo me siento un minuto.", "Las nubes tienen muchos bultos."],
  },
};

export const CITY_FUSS_COPY: Record<Locale, CityFussCopy> = { ko, en, ja, zh, fr, es };
