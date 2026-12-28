import type { NeighbourId } from "../mallow-isle-idle";

/** Every word of the idle game in one language. Lists follow the order of ISLANDS, GOODS and NEIGHBOURS. */
export interface IdleText {
  /** Three short lines shown the first time. */
  prologue: readonly [string, string, string];
  ending: readonly [string, string];
  islands: readonly { readonly name: string; readonly about: string }[];
  goods: readonly string[];
  neighbours: Record<NeighbourId, { readonly name: string; readonly about: string; readonly letters: readonly [string, string] }>;
  /** Six requests for each island. */
  story: readonly (readonly [string, string, string, string, string, string])[];
  /** Per island: butterfly, shell, flower, fish, feather, gem, Grandma's thing. */
  finds: readonly (readonly [string, string, string, string, string, string, string])[];
  /** What Grandma wrote, one note with each of her things. */
  notes: readonly string[];
  ui: {
    begin: string; close: string; back: string; receive: string;
    coins: string; perMinute: (n: string) => string;
    sell: string; open: string; level: string; water: string; watered: string; doubleAt: (n: number) => string; most: string;
    perHarvest: (n: string, seconds: number) => string;
    map: string; board: string; book: string; friends: string; decorate: string; decorateDone: string; store: string; story: string;
    needLevel: (good: string, n: number) => string; needOrders: (n: number) => string; needFinds: (n: number) => string; needLight: (coins: string) => string;
    light: string; lit: string; dark: string;
    away: string; awayFor: (time: string) => string; awayFull: (hours: number) => string; present: string;
    storeHolds: (hours: number) => string; storeGrow: (hours: number) => string; storeMost: string; storeEmpty: string; kept: string;
    deliver: string; skip: string; writing: string; gift: string; boardHelp: string;
    fog: string; visit: string; here: string; wind: string;
    boat: string; boatHelp: string; hours: (n: number) => string; findsCount: (n: number) => string; sailing: (island: string) => string; boatBack: string; boatLater: string;
    foundNew: string; foundAgain: string; unknown: string; setHelp: string; setDone: string;
    rarity: { common: string; uncommon: string; rare: string; keepsake: string };
    friendNext: (n: number) => string; friendMost: string; friendBonus: (percent: number) => string; letter: string; letterLater: string; stranger: string;
    islandOpen: (name: string) => string; go: string; pickUp: string; grandma: string;
    comfortBonus: (percent: number) => string;
    time: (hours: number, minutes: number) => string;
    decorationReward: (coins: string) => string;
  };
}
