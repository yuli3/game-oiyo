import { mixSeed } from "./stage-variety";

/**
 * Mallow Isle as an idle game (2026-12-28). Eight islands lost touch when their lighthouses went dark. Each island has
 * three growing spots, neighbours with a story, a set of finds and a lighthouse to light again. Everything here is
 * pure: the scene and the test player use the same functions, and time is always passed in.
 *
 * The decorated island itself stays in `oiyo:mallow-isle:v1` (mallow-isle.ts); this lives in its own key.
 */

export const IDLE_SAVE_KEY = "oiyo:mallow-isle:idle:v1";

export const ISLANDS = ["mallow", "pine", "sunset", "windmill", "spring", "snow", "lantern", "cloud"] as const;
export type IslandId = (typeof ISLANDS)[number];

export const GOODS = [
  "carrot", "strawberry", "honey",
  "acorn", "mushroom", "firewood",
  "coconut", "pineapple", "salt",
  "wheat", "milk", "cheese",
  "egg", "tangerine", "sweetpotato",
  "blueberry", "yarn", "ice",
  "tea", "peach", "lamp",
  "cottoncandy", "starcandy", "rainbowjam",
] as const;
export type GoodId = (typeof GOODS)[number];
export const GOOD_COUNT = GOODS.length;

export const NEIGHBOURS = ["fox", "bear", "cat", "squirrel", "otter", "sheep", "tanuki", "penguin", "owl", "deer"] as const;
export type NeighbourId = (typeof NEIGHBOURS)[number];
/** Who lives where. The first island has three neighbours, every other island one. */
export const ISLAND_NEIGHBOURS: readonly (readonly NeighbourId[])[] = [
  ["fox", "bear", "cat"], ["squirrel"], ["otter"], ["sheep"], ["tanuki"], ["penguin"], ["owl"], ["deer"],
];
export const neighbourIsland = (who: NeighbourId): number => ISLAND_NEIGHBOURS.findIndex((list) => list.includes(who));

/** Seven finds per island: butterfly, shell, flower (often), fish, feather (sometimes), gem (rarely), and one of Grandma's things. */
export const FIND_KINDS = ["butterfly", "shell", "flower", "fish", "feather", "gem"] as const;
export type FindKind = (typeof FIND_KINDS)[number] | "keepsake";
export const FINDS_PER_ISLAND = 7;
export const FIND_COUNT = ISLANDS.length * FINDS_PER_ISLAND;
const FIND_WEIGHT = [22, 22, 22, 13, 13, 8] as const;
export const findKind = (find: number): FindKind => (find % FINDS_PER_ISLAND === 6 ? "keepsake" : FIND_KINDS[find % FINDS_PER_ISLAND]);
export const findIsland = (find: number): number => Math.floor(find / FINDS_PER_ISLAND);
export type Rarity = "common" | "uncommon" | "rare" | "keepsake";
export const findRarity = (find: number): Rarity => (["common", "common", "common", "uncommon", "uncommon", "rare", "keepsake"] as const)[find % FINDS_PER_ISLAND];

// ─── Growing ────────────────────────────────────────────────────────────────────────────────────────────────────────

const HOUR = 3_600_000;
const MINUTE = 60_000;
export const LEVEL_MAX = 200;
const LEVEL_COST_GROWTH = 1.15;
/** Levels at which a spot doubles what it makes. */
export const MILESTONES = [10, 25, 50, 75, 100, 130, 160] as const;
/** Seconds from sprout to harvest for the three spots of an island. */
const CYCLE = [6, 15, 40] as const;
/** Coins a second one level earns, for the first spot of an island. */
const INCOME_STEP = 9.5;
const SPOT_INCOME = [1, 3.4, 11] as const;

export const spotIsland = (spot: number): number => Math.floor(spot / 3);
export const cycleSeconds = (spot: number): number => CYCLE[spot % 3];
const incomePerLevel = (spot: number): number => 0.35 * INCOME_STEP ** (spotIsland(spot) * 1.32) * SPOT_INCOME[spot % 3];
/** Pieces one level makes per harvest: more small things, fewer big ones. */
const piecesPerLevel = (spot: number): number => [2, 2, 1][spot % 3];
export const goodPrice = (spot: number): number => nice((incomePerLevel(spot) * cycleSeconds(spot)) / piecesPerLevel(spot));
/** What opening a spot costs. The first spot of the game is open from the start. */
export function openCost(spot: number): number {
  if (spot === 0) return 0;
  return nice(goodPrice(spot) * [30, 60, 90][spot % 3] * (1 + spotIsland(spot)) ** 2.1);
}
function nice(value: number): number {
  if (value < 10) return Math.max(1, Math.round(value));
  const unit = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / unit) * unit;
}
export function levelCost(spot: number, level: number): number {
  const base = spot === 0 ? 5 : openCost(spot) * 0.22;
  return Math.max(1, Math.round(base * LEVEL_COST_GROWTH ** Math.max(0, level - 1)));
}
/** The price of `count` levels bought at once. */
export function levelsCost(spot: number, level: number, count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i += 1) sum += levelCost(spot, level + i);
  return sum;
}
export const milestoneFactor = (level: number): number => 2 ** MILESTONES.filter((at) => level >= at).length;
export const nextMilestone = (level: number): number | null => MILESTONES.find((at) => at > level) ?? null;

// ─── The save ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Commission {
  readonly id: number;
  readonly who: NeighbourId;
  readonly wants: readonly { readonly good: number; readonly n: number }[];
  readonly coins: number;
  /** A find of this neighbour's island comes with it. */
  readonly gift: boolean;
}
export interface CommissionSlot { order: Commission | null; readyAt: number }
export interface Trip { island: number; hours: TripHours; endsAt: number }
export const TRIP_HOURS = [1, 4, 10] as const;
export type TripHours = (typeof TRIP_HOURS)[number];
const TRIP_FINDS: Record<TripHours, number> = { 1: 1, 4: 2, 10: 4 };

export interface IdleSave {
  version: 1;
  seed: number;
  rolls: number;
  coins: number;
  earned: number;
  /** One level per growing spot; 0 = not opened yet. */
  levels: number[];
  goods: number[];
  /** Part of the harvest that is still growing, 0..1. */
  growth: number[];
  /** Watered until this time: grows twice as fast. */
  wateredUntil: number[];
  /** Islands open to visit: 1 at the start, 8 when every boat route is back. */
  islands: number;
  quest: number;
  /** Orders delivered since the current story request began. */
  questOrders: number;
  finds: number[];
  /** Sparkles waiting to be picked up, as island numbers. */
  sparkles: number[];
  nextSparkleAt: number;
  sinceNew: number;
  hearts: Record<NeighbourId, number>;
  board: CommissionSlot[];
  orderCount: number;
  trip: Trip | null;
  trips: number;
  store: number;
  lastSeen: number;
  day: string;
  days: number;
  /** Where the first island's three spots went, chosen around what was already built there. */
  spots: [number, number][] | null;
  letters: string[];
}

const zeros = (n: number): number[] => Array.from({ length: n }, () => 0);

export function createIdleSave(now: number, seed: number): IdleSave {
  const levels = zeros(GOOD_COUNT);
  levels[0] = 1;
  const save: IdleSave = {
    version: 1, seed: seed >>> 0 || 1, rolls: 0, coins: 0, earned: 0,
    levels, goods: zeros(GOOD_COUNT), growth: zeros(GOOD_COUNT), wateredUntil: zeros(GOOD_COUNT),
    islands: 1, quest: 0, questOrders: 0,
    finds: zeros(FIND_COUNT), sparkles: [], nextSparkleAt: now + 45_000, sinceNew: 0,
    hearts: Object.fromEntries(NEIGHBOURS.map((who) => [who, 0])) as Record<NeighbourId, number>,
    board: Array.from({ length: BOARD_SLOTS }, (_, i) => ({ order: null, readyAt: now + i * 20_000 })), orderCount: 0,
    trip: null, trips: 0, store: 0, lastSeen: now, day: "", days: 0, spots: null, letters: [],
  };
  return save;
}

/** A repeatable random number that moves the save's own counter on. */
function roll(save: IdleSave): number {
  save.rolls += 1;
  return (mixSeed(7_919, (save.seed + Math.imul(save.rolls, 0x9e3779b1)) >>> 0 || 1) - 1) / 2_000_000;
}

const clone = (save: IdleSave): IdleSave => ({
  ...save,
  levels: [...save.levels], goods: [...save.goods], growth: [...save.growth], wateredUntil: [...save.wateredUntil],
  finds: [...save.finds], sparkles: [...save.sparkles], hearts: { ...save.hearts }, board: save.board.map((slot) => ({ ...slot })),
  letters: [...save.letters],
});

// ─── Bonuses ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Hearts needed for friendship steps 1..5. A letter comes with steps 2 and 4. */
export const HEART_STEPS = [2, 6, 14, 28, 50] as const;
export const friendStep = (hearts: number): number => HEART_STEPS.filter((at) => hearts >= at).length;
export const FRIEND_BONUS = 0.1;
export const SET_BONUS = 0.5;
export const COMFORT_BONUS = 0.5;
export const WIND_BONUS = 0.5;
export const WATER_MINUTES = 10;

export const islandFinds = (save: Pick<IdleSave, "finds">, island: number): number =>
  save.finds.slice(island * FINDS_PER_ISLAND, (island + 1) * FINDS_PER_ISLAND).filter((n) => n > 0).length;
export const setComplete = (save: Pick<IdleSave, "finds">, island: number): boolean => islandFinds(save, island) === FINDS_PER_ISLAND;
export const totalFinds = (save: Pick<IdleSave, "finds">): number => save.finds.filter((n) => n > 0).length;

/** The island with a fair wind today: everyone sees the same one on the same day. */
export function windIsland(day: string, islands: number): number {
  let sum = 0;
  for (const letter of day) sum = (Math.imul(sum, 31) + letter.charCodeAt(0)) >>> 0;
  return mixSeed(1_301, sum || 1) % Math.max(1, islands);
}
export const dayKey = (now: number): string => {
  const date = new Date(now);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
};

/** Everything that speeds an island up, as one factor. `comfort` is the first island's cosiness, 0..100. */
export function islandFactor(save: IdleSave, island: number, comfort: number, day = save.day): number {
  const friends = ISLAND_NEIGHBOURS[island].reduce((sum, who) => sum + friendStep(save.hearts[who]), 0) / ISLAND_NEIGHBOURS[island].length;
  let factor = 1 + friends * FRIEND_BONUS;
  if (setComplete(save, island)) factor += SET_BONUS;
  factor += (Math.max(0, Math.min(100, comfort)) / 100) * COMFORT_BONUS;
  if (day && windIsland(day, save.islands) === island) factor += WIND_BONUS;
  return factor;
}
/** Pieces per harvest at a level, before island bonuses. */
export const harvestPieces = (spot: number, level: number): number => level * piecesPerLevel(spot) * milestoneFactor(level);
/** Pieces a second right now, without watering. */
export const piecesPerSecond = (save: IdleSave, spot: number, comfort: number): number =>
  (harvestPieces(spot, save.levels[spot]) * islandFactor(save, spotIsland(spot), comfort)) / cycleSeconds(spot);
export const coinsPerSecond = (save: IdleSave, comfort: number): number =>
  save.levels.reduce((sum, level, spot) => sum + (level ? piecesPerSecond(save, spot, comfort) * goodPrice(spot) : 0), 0);

// ─── Time ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Hours the storehouse can hold while nobody is looking, by storehouse level. */
export const STORE_HOURS = [4, 6, 8, 12, 16, 24] as const;
export const storeHours = (save: Pick<IdleSave, "store">): number => STORE_HOURS[Math.min(save.store, STORE_HOURS.length - 1)];
export function storeCost(save: Pick<IdleSave, "store">): number | null {
  return save.store >= STORE_HOURS.length - 1 ? null : [400, 9_000, 400_000, 60_000_000, 2e10][save.store];
}
export const SPARKLE_MAX = 6;
/** A gap longer than this counts as having been away. */
export const AWAY_AFTER = 3 * MINUTE;

export interface AwayReport {
  /** Real time away, and the part the storehouse could hold. */
  ms: number;
  counted: number;
  goods: number[];
  value: number;
  sparkles: number;
}

/** Moves the world to `now`. Returns what was gathered when it had been left alone for a while. */
export function advance(input: IdleSave, now: number, comfort: number): { save: IdleSave; away: AwayReport | null } {
  // A clock that went back gives nothing and takes nothing.
  const gap = Math.max(0, now - input.lastSeen);
  const away = gap > AWAY_AFTER;
  const span = Math.min(gap, storeHours(input) * HOUR);
  const save = clone(input);
  const from = input.lastSeen;
  const made = zeros(GOOD_COUNT);
  for (let spot = 0; spot < GOOD_COUNT; spot += 1) {
    const level = save.levels[spot];
    if (!level) continue;
    const watered = Math.max(0, Math.min(span, save.wateredUntil[spot] - from));
    const grown = save.growth[spot] + (span + watered) / 1000 / cycleSeconds(spot);
    const harvests = Math.floor(grown);
    save.growth[spot] = grown - harvests;
    if (!harvests) continue;
    const pieces = Math.max(1, Math.round(harvestPieces(spot, level) * islandFactor(save, spotIsland(spot), comfort)));
    made[spot] = pieces * harvests;
    save.goods[spot] += made[spot];
  }
  let sparkles = 0;
  while (save.nextSparkleAt <= now && save.sparkles.length < SPARKLE_MAX) {
    save.sparkles.push(Math.floor(roll(save) * save.islands));
    sparkles += 1;
    // While away they appear about once an hour, during play every few minutes.
    save.nextSparkleAt += away ? 55 * MINUTE : (110 + roll(save) * 90) * 1000;
  }
  if (save.nextSparkleAt <= now) save.nextSparkleAt = now + 2 * MINUTE;
  for (const slot of save.board) if (!slot.order && slot.readyAt <= now) slot.order = makeOrder(save, comfort);
  save.lastSeen = Math.max(input.lastSeen, now);
  if (now < input.lastSeen) save.lastSeen = now;
  const report = away
    ? { ms: gap, counted: span, goods: made, value: made.reduce((sum, n, spot) => sum + n * goodPrice(spot), 0), sparkles }
    : null;
  return { save, away: report };
}

// ─── Doing things ───────────────────────────────────────────────────────────────────────────────────────────────────

export const spotVisible = (save: IdleSave, spot: number): boolean => spotIsland(spot) < save.islands;

/** Opens a spot or raises its level. Returns null when it cannot be paid for. */
export function growSpot(input: IdleSave, spot: number, count = 1): IdleSave | null {
  if (!spotVisible(input, spot)) return null;
  const level = input.levels[spot];
  if (level >= LEVEL_MAX) return null;
  const many = level ? Math.min(count, LEVEL_MAX - level) : 1;
  const cost = level ? levelsCost(spot, level, many) : openCost(spot);
  if (input.coins < cost) return null;
  const save = clone(input);
  save.coins -= cost;
  save.levels[spot] += many;
  return save;
}

export function waterSpot(input: IdleSave, spot: number, now: number): IdleSave | null {
  if (!input.levels[spot] || input.wateredUntil[spot] - now > (WATER_MINUTES - 1) * MINUTE) return null;
  const save = clone(input);
  save.wateredUntil[spot] = now + WATER_MINUTES * MINUTE;
  return save;
}

/** What the open requests and the story still need, so that selling never takes it. */
export function keptGoods(save: IdleSave): number[] {
  const kept = zeros(GOOD_COUNT);
  // Before the first story request is done, everything goes to market: the first levels come from selling.
  if (save.quest === 0) return kept;
  // Every request that can be filled now, and the smallest one that cannot. Keeping goods for all four at once
  // would leave a small island with nothing to sell.
  const orders = save.board.flatMap(({ order }) => (order ? [order] : [])).sort((a, b) => a.coins - b.coins);
  let saving = false;
  for (const { wants } of orders) {
    const ready = wants.every(({ good, n }) => save.goods[good] >= kept[good] + n);
    if (!ready && saving) continue;
    if (!ready) saving = true;
    wants.forEach(({ good, n }) => { kept[good] += n; });
  }
  return kept;
}
export function sellable(save: IdleSave): number {
  const kept = keptGoods(save);
  return save.goods.reduce((sum, n, spot) => sum + Math.max(0, n - kept[spot]) * goodPrice(spot), 0);
}
/** Sells everything the next requests do not need. */
export function sellGoods(input: IdleSave): { save: IdleSave; coins: number } {
  const kept = keptGoods(input);
  const save = clone(input);
  let coins = 0;
  save.goods = save.goods.map((n, spot) => {
    const extra = Math.max(0, n - kept[spot]);
    coins += extra * goodPrice(spot);
    return n - extra;
  });
  save.coins += coins;
  save.earned += coins;
  return { save, coins };
}

export function growStore(input: IdleSave): IdleSave | null {
  const cost = storeCost(input);
  if (cost === null || input.coins < cost) return null;
  return { ...clone(input), coins: input.coins - cost, store: input.store + 1 };
}

// ─── Requests ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const BOARD_SLOTS = 4;
/** Requests pay this many times the market price. */
export const ORDER_PAY = 2.6;

function makeOrder(save: IdleSave, comfort: number): Commission {
  save.orderCount += 1;
  const open = save.levels.flatMap((level, spot) => (level ? [spot] : []));
  // Newer spots are asked for more often, and the goods come from everywhere that is open.
  const pick = (): number => open[Math.min(open.length - 1, Math.floor(Math.sqrt(roll(save)) * open.length))];
  const kinds = Math.min(open.length, 1 + Math.floor(roll(save) * 2.4));
  const goods = new Set<number>();
  for (let tries = 0; goods.size < kinds && tries < 20; tries += 1) goods.add(pick());
  // With a single bed open, whatever a request keeps cannot be sold, so those requests stay small.
  const small = save.orderCount <= 2 || open.length === 1;
  const big = !small && roll(save) < 0.28;
  const wants = [...goods].map((good) => {
    const seconds = (small ? 12 + roll(save) * 28 : 45 + roll(save) * 150) * (big ? 2.4 : 1);
    return { good, n: Math.max(3, roundPieces(piecesPerSecond(save, good, comfort) * seconds)) };
  });
  const who = pickNeighbour(save);
  const worth = wants.reduce((sum, { good, n }) => sum + n * goodPrice(good), 0);
  return { id: save.orderCount, who, wants, coins: nice(worth * ORDER_PAY), gift: big };
}
function pickNeighbour(save: IdleSave): NeighbourId {
  const all = ISLAND_NEIGHBOURS.slice(0, save.islands).flat();
  const busy = new Set(save.board.map((slot) => slot.order?.who));
  const free = all.filter((who) => !busy.has(who));
  const list = free.length ? free : all;
  return list[Math.floor(roll(save) * list.length)];
}
function roundPieces(n: number): number {
  if (n < 20) return Math.round(n);
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / unit) * unit;
}

export const canDeliver = (save: IdleSave, slot: number): boolean =>
  Boolean(save.board[slot]?.order?.wants.every(({ good, n }) => save.goods[good] >= n));

export interface FoundThing { find: number; isNew: boolean; coins: number }

export function deliverOrder(input: IdleSave, slot: number, now: number, comfort: number): { save: IdleSave; order: Commission; found: FoundThing | null } | null {
  if (!canDeliver(input, slot)) return null;
  const save = clone(input);
  const order = save.board[slot].order!;
  order.wants.forEach(({ good, n }) => { save.goods[good] -= n; });
  save.coins += order.coins;
  save.earned += order.coins;
  save.hearts[order.who] += order.gift ? 2 : 1;
  save.questOrders += 1;
  save.board[slot] = { order: null, readyAt: now + (40 + roll(save) * 80) * 1000 };
  const found = order.gift ? giveFind(save, neighbourIsland(order.who), comfort) : null;
  return { save, order, found };
}

/** Politely turns a request down; another comes after a short while. */
export function skipOrder(input: IdleSave, slot: number, now: number): IdleSave | null {
  if (!input.board[slot]?.order) return null;
  const save = clone(input);
  save.board[slot] = { order: null, readyAt: now + 30_000 };
  return save;
}

// ─── Finds ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Puts one find of an island in the book. After a run of repeats the next one is always new. */
function giveFind(save: IdleSave, island: number, comfort: number): FoundThing {
  const missing = FIND_KINDS.map((_, i) => island * FINDS_PER_ISLAND + i).filter((find) => !save.finds[find]);
  let find: number;
  if (missing.length && (save.sinceNew >= 5 || totalFinds(save) < 2)) {
    find = missing[Math.floor(roll(save) * missing.length)];
  } else {
    let at = roll(save) * 100;
    let kind = 0;
    while (kind < FIND_WEIGHT.length - 1 && at >= FIND_WEIGHT[kind]) { at -= FIND_WEIGHT[kind]; kind += 1; }
    find = island * FINDS_PER_ISLAND + kind;
  }
  const isNew = !save.finds[find];
  save.finds[find] += 1;
  save.sinceNew = isNew ? 0 : save.sinceNew + 1;
  // A find already in the book turns into a thank-you from the museum: a few minutes of income.
  const minutes = { common: 2, uncommon: 4, rare: 9, keepsake: 0 }[findRarity(find)];
  const coins = nice(Math.max(12, coinsPerSecond(save, comfort) * 60 * minutes * (isNew ? 1.5 : 1)));
  save.coins += coins;
  save.earned += coins;
  return { find, isNew, coins };
}

/** Picks up the oldest sparkle on an island (or any island). */
export function pickSparkle(input: IdleSave, island: number | null, comfort: number): { save: IdleSave; found: FoundThing } | null {
  const at = island === null ? (input.sparkles.length ? 0 : -1) : input.sparkles.indexOf(island);
  if (at < 0) return null;
  const save = clone(input);
  const [where] = save.sparkles.splice(at, 1);
  return { found: giveFind(save, where, comfort), save };
}

// ─── The boat ───────────────────────────────────────────────────────────────────────────────────────────────────────

export function sendBoat(input: IdleSave, island: number, hours: TripHours, now: number): IdleSave | null {
  if (input.trip || island < 0 || island >= input.islands || input.islands < 2) return null;
  return { ...clone(input), trip: { island, hours, endsAt: now + hours * HOUR } };
}
export function welcomeBoat(input: IdleSave, now: number, comfort: number): { save: IdleSave; found: FoundThing[] } | null {
  if (!input.trip || input.trip.endsAt > now) return null;
  const save = clone(input);
  const { island, hours } = input.trip;
  save.trip = null;
  save.trips += 1;
  const found = Array.from({ length: TRIP_FINDS[hours] }, () => giveFind(save, island, comfort));
  return { save, found };
}
export const tripFinds = (hours: TripHours): number => TRIP_FINDS[hours];

// ─── The first visit of a day ───────────────────────────────────────────────────────────────────────────────────────

/** A present on the first visit of each day. Missing a day costs nothing. */
export function dailyPresent(input: IdleSave, now: number, comfort: number): { save: IdleSave; coins: number } | null {
  const day = dayKey(now);
  if (input.day === day) return null;
  const save = clone(input);
  const first = save.day === "";
  save.day = day;
  save.days += 1;
  if (first) return { save, coins: 0 };
  const coins = nice(Math.max(60, coinsPerSecond(save, comfort) * 60 * (10 + Math.min(10, save.days))));
  save.coins += coins;
  save.earned += coins;
  return { save, coins };
}

// ─── The story ──────────────────────────────────────────────────────────────────────────────────────────────────────

export type QuestNeed =
  | { readonly type: "level"; readonly spot: number; readonly n: number }
  | { readonly type: "orders"; readonly n: number }
  | { readonly type: "finds"; readonly island: number; readonly n: number }
  | { readonly type: "light"; readonly coins: number };
export interface Quest { readonly island: number; readonly step: number; readonly who: NeighbourId; readonly need: QuestNeed }

export const QUEST_STEPS = 6;
export const QUEST_COUNT = ISLANDS.length * QUEST_STEPS;

export function questAt(index: number): Quest {
  const island = Math.floor(index / QUEST_STEPS);
  const step = index % QUEST_STEPS;
  const first = island * 3;
  const who = ISLAND_NEIGHBOURS[island][step % ISLAND_NEIGHBOURS[island].length];
  const need: QuestNeed = step === 0 ? { type: "level", spot: first, n: island === 0 ? 5 : 10 + island * 2 }
    : step === 1 ? { type: "orders", n: island === 0 ? 1 : 2 + island }
      : step === 2 ? { type: "level", spot: first + 1, n: island === 0 ? 5 : 10 + island * 3 }
        : step === 3 ? { type: "finds", island, n: island === 0 ? 2 : Math.min(5, 2 + Math.ceil(island / 2)) }
          : step === 4 ? { type: "level", spot: first + 2, n: island === 0 ? 5 : 10 + island * 3 }
            : { type: "light", coins: nice(openCost(first + 2) * (island === 0 ? 1.5 : 12 + island * 14)) };
  return { island, step, who, need };
}

export function questProgress(save: IdleSave): { now: number; goal: number } | null {
  if (save.quest >= QUEST_COUNT) return null;
  const { need } = questAt(save.quest);
  if (need.type === "level") return { now: Math.min(need.n, save.levels[need.spot]), goal: need.n };
  if (need.type === "orders") return { now: Math.min(need.n, save.questOrders), goal: need.n };
  if (need.type === "finds") return { now: Math.min(need.n, islandFinds(save, need.island)), goal: need.n };
  return { now: Math.min(need.coins, save.coins), goal: need.coins };
}
export const questReady = (save: IdleSave): boolean => {
  const progress = questProgress(save);
  return Boolean(progress) && progress!.now >= progress!.goal;
};

export interface QuestReward { coins: number; who: NeighbourId; keepsake: number | null; opened: number | null; finished: boolean }

/** Finishes the current story request: pays for the lamp when it is one, and opens the next island. */
export function finishQuest(input: IdleSave, comfort: number): { save: IdleSave; reward: QuestReward } | null {
  if (!questReady(input)) return null;
  const save = clone(input);
  const quest = questAt(save.quest);
  save.hearts[quest.who] += 2;
  save.quest += 1;
  save.questOrders = 0;
  if (quest.need.type === "light") {
    save.coins -= quest.need.coins;
    const keepsake = quest.island * FINDS_PER_ISLAND + 6;
    save.finds[keepsake] = 1;
    const opened = quest.island + 1 < ISLANDS.length ? quest.island + 1 : null;
    if (opened !== null) {
      save.islands = Math.max(save.islands, opened + 1);
      // The first boat brings enough to plant the new island's first spot.
      const coins = openCost(opened * 3);
      save.coins += coins;
      save.earned += coins;
      return { save, reward: { coins, who: quest.who, keepsake, opened, finished: false } };
    }
    return { save, reward: { coins: 0, who: quest.who, keepsake, opened, finished: true } };
  }
  const coins = nice(Math.max(20, coinsPerSecond(save, comfort) * 100));
  save.coins += coins;
  save.earned += coins;
  return { save, reward: { coins, who: quest.who, keepsake: null, opened: null, finished: false } };
}
export const lighthouseLit = (save: Pick<IdleSave, "quest">, island: number): boolean => save.quest >= (island + 1) * QUEST_STEPS;

/** Coins for making the first island nicer: a couple of minutes of income. */
export function thankCoins(input: IdleSave, minutes: number, comfort: number): { save: IdleSave; coins: number } {
  const coins = nice(Math.max(20, coinsPerSecond(input, comfort) * 60 * minutes));
  return { save: { ...clone(input), coins: input.coins + coins, earned: input.earned + coins }, coins };
}
/** Every letter that has arrived so far counts as read. */
export const readLetters = (input: IdleSave, who: NeighbourId): IdleSave => ({
  ...clone(input),
  letters: [...new Set([...input.letters, ...letterKeys(input).filter((key) => key.startsWith(`${who}:`))])],
});

/** Letters that have arrived: steps 2 and 4 of a friendship bring one each. */
export function lettersOf(save: Pick<IdleSave, "hearts">, who: NeighbourId): number {
  const step = friendStep(save.hearts[who]);
  return step >= 4 ? 2 : step >= 2 ? 1 : 0;
}
export const letterKeys = (save: Pick<IdleSave, "hearts">): string[] =>
  NEIGHBOURS.flatMap((who) => Array.from({ length: lettersOf(save, who) }, (_, i) => `${who}:${i}`));

// ─── Where things stand ─────────────────────────────────────────────────────────────────────────────────────────────

/** The three growing spots of the seven new islands, clear of the path, the landmark and the lighthouse. */
export const DEFAULT_SPOTS: readonly (readonly [number, number])[] = [[3.4, 5], [-3.5, 5.2], [-3.5, 1.6]];
const SPOT_CHOICES: readonly (readonly [number, number])[] = [
  [3.4, 5], [-3.5, 5.2], [-3.5, 1.6], [3.9, 4.6], [-3.3, 4.4], [-4.6, -1.8], [-6.6, 1.6], [6.9, 2], [-1.4, -4.4], [0.4, -7.4], [-7.2, -3.4], [5.6, -5.2], [-3.8, 7.6], [4.4, 7.6], [-4.2, -7], [8.4, -1.6],
];
export const SPOT_RADIUS = 1.45;
export const LIGHTHOUSE_SPOT: readonly [number, number] = [-8.4, -6.2];

/** Finds room for the first island's spots around what the player already built. Nothing is ever moved or removed. */
export function chooseSpots(built: readonly { x: number; z: number }[]): [number, number][] {
  const room = ([x, z]: readonly [number, number]): number => Math.min(9, ...built.map((item) => Math.hypot(item.x - x, item.z - z)));
  const chosen: (readonly [number, number])[] = [];
  const free = SPOT_CHOICES.filter((spot) => room(spot) >= SPOT_RADIUS + 0.35);
  const rest = SPOT_CHOICES.filter((spot) => !free.includes(spot)).sort((a, b) => room(b) - room(a));
  for (const spot of [...free, ...rest]) {
    if (chosen.length === 3) break;
    if (chosen.every(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) > SPOT_RADIUS * 2)) chosen.push(spot);
  }
  return chosen.map(([x, z]) => [x, z]);
}

// ─── Reading and writing ────────────────────────────────────────────────────────────────────────────────────────────

const numbers = (value: unknown, length: number, fallback: number[]): number[] =>
  Array.isArray(value) ? fallback.map((base, i) => (Number.isFinite(value[i]) && value[i] >= 0 && i < length ? (value[i] as number) : base)) : fallback;

/** Reads a save and repairs anything missing, so a later version can add fields without losing progress. */
export function parseIdleSave(raw: string | null, now: number, seed: number): IdleSave {
  const fresh = createIdleSave(now, seed);
  if (!raw) return fresh;
  let data: Partial<IdleSave>;
  try {
    data = JSON.parse(raw) as Partial<IdleSave>;
  } catch {
    return fresh;
  }
  if (!data || typeof data !== "object" || data.version !== 1) return fresh;
  const count = (value: unknown, base: number, max = Number.MAX_VALUE): number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(max, value) : base;
  const levels = numbers(data.levels, GOOD_COUNT, fresh.levels).map((n) => Math.min(LEVEL_MAX, Math.floor(n)));
  levels[0] = Math.max(1, levels[0]);
  const board = Array.isArray(data.board) && data.board.length === BOARD_SLOTS && data.board.every(validSlot) ? data.board : fresh.board;
  const trip = data.trip && Number.isInteger(data.trip.island) && data.trip.island >= 0 && data.trip.island < ISLANDS.length && TRIP_HOURS.includes(data.trip.hours) && Number.isFinite(data.trip.endsAt) ? data.trip : null;
  return {
    version: 1,
    seed: count(data.seed, fresh.seed) >>> 0 || 1,
    rolls: Math.floor(count(data.rolls, 0)),
    coins: count(data.coins, 0), earned: count(data.earned, 0),
    levels,
    goods: numbers(data.goods, GOOD_COUNT, fresh.goods).map(Math.floor),
    growth: numbers(data.growth, GOOD_COUNT, fresh.growth).map((n) => n % 1),
    wateredUntil: numbers(data.wateredUntil, GOOD_COUNT, fresh.wateredUntil).map((until) => Math.min(until, now + WATER_MINUTES * MINUTE)),
    islands: Math.max(1, Math.floor(count(data.islands, 1, ISLANDS.length))),
    quest: Math.floor(count(data.quest, 0, QUEST_COUNT)),
    questOrders: Math.floor(count(data.questOrders, 0)),
    finds: numbers(data.finds, FIND_COUNT, fresh.finds).map(Math.floor),
    sparkles: Array.isArray(data.sparkles) ? data.sparkles.filter((n) => Number.isInteger(n) && n >= 0 && n < ISLANDS.length).slice(0, SPARKLE_MAX) : [],
    nextSparkleAt: count(data.nextSparkleAt, fresh.nextSparkleAt),
    sinceNew: Math.floor(count(data.sinceNew, 0)),
    hearts: Object.fromEntries(NEIGHBOURS.map((who) => [who, Math.floor(count(data.hearts?.[who], 0))])) as Record<NeighbourId, number>,
    board,
    orderCount: Math.floor(count(data.orderCount, 0)),
    trip,
    trips: Math.floor(count(data.trips, 0)),
    store: Math.floor(count(data.store, 0, STORE_HOURS.length - 1)),
    lastSeen: count(data.lastSeen, now),
    day: typeof data.day === "string" ? data.day : "",
    days: Math.floor(count(data.days, 0)),
    spots: Array.isArray(data.spots) && data.spots.length === 3 && data.spots.every((spot) => Array.isArray(spot) && spot.length === 2 && spot.every(Number.isFinite)) ? data.spots : null,
    letters: Array.isArray(data.letters) ? data.letters.filter((key): key is string => typeof key === "string") : [],
  };
}
function validSlot(slot: unknown): slot is CommissionSlot {
  if (!slot || typeof slot !== "object") return false;
  const { order, readyAt } = slot as CommissionSlot;
  if (!Number.isFinite(readyAt)) return false;
  return order === null || (typeof order === "object" && NEIGHBOURS.includes(order.who) && Number.isFinite(order.coins) && Array.isArray(order.wants)
    && order.wants.length > 0 && order.wants.every((want) => Number.isInteger(want.good) && want.good >= 0 && want.good < GOOD_COUNT && Number.isFinite(want.n) && want.n > 0));
}

export function loadIdle(now: number, seed: number): IdleSave {
  try {
    return parseIdleSave(window.localStorage.getItem(IDLE_SAVE_KEY), now, seed);
  } catch {
    return createIdleSave(now, seed);
  }
}
export function storeIdle(save: IdleSave): void {
  try {
    window.localStorage.setItem(IDLE_SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage blocked or full: the islands last for this visit.
  }
}

/** 1,234 below ten thousand, then short forms in the reader's own language (1.2만, 12K, 1,2 k). */
export function shortNumber(value: number, locale: string): string {
  const n = Math.floor(value);
  if (n < 10_000) return n.toLocaleString(locale);
  if (n >= 1e15) return n.toExponential(2).replace("e+", "e");
  return new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 3 }).format(n);
}
