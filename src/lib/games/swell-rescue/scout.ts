// Finds the next call while the player is out on this one: a worker draws numbers and lets the autopilot try each, and
// the first it brings home is kept. When a call is wanted sooner than that, one from the reserve is taken.
import { drawn, kindOf, wishKey, type Wish } from './calls';
import reserve from './reserve.json';
import { KINDS, type Stage } from './stages';

export type Found = readonly [seed: number, bot: number];
export interface ScoutReply { key: string; found: Found }
type Hands = Pick<Worker, 'postMessage' | 'terminate'> & { onmessage: ((e: MessageEvent<ScoutReply>) => void) | null; onerror: ((e: ErrorEvent) => void) | null };

const calls = reserve.calls as unknown as readonly (readonly Found[])[];
const layouts = reserve.stages as unknown as readonly (readonly Found[])[];

/** Something the autopilot has done before, other than `last` where there is a choice. */
export function fromReserve(wish: Wish, last = 0, random: () => number = Math.random): Found {
  const row = 'level' in wish ? calls[Math.min(wish.level, calls.length) - 1].filter((_, i) => !wish.not.includes(KINDS[i])) : layouts[wish.stage];
  const other = row.filter((f) => f[0] !== last);
  return other[Math.floor(random() * other.length)] ?? row[0];
}

export class Scout {
  private hands: Hands | null = null;
  private readonly ready = new Map<string, Found>();
  private readonly asked = new Set<string>();
  private readonly used = new Map<string, number>();

  constructor(hire: () => Hands) {
    try {
      this.hands = hire();
      this.hands.onmessage = ({ data }) => { this.asked.delete(data.key); this.ready.set(data.key, data.found); };
      this.hands.onerror = () => this.dispose();
    } catch { /* no workers here: the reserve will do */ }
  }

  /** Start looking, unless one is found or being looked for already. */
  want(wish: Wish) {
    const key = wishKey(wish);
    if (!this.hands || this.ready.has(key) || this.asked.has(key)) return;
    this.asked.add(key);
    this.hands.postMessage({ key, wish });
  }

  take(wish: Wish): Found {
    const key = wishKey(wish);
    const found = this.ready.get(key);
    this.ready.delete(key);
    const pick = found && !('level' in wish && wish.not.includes(kindOf(found[0]))) ? found : fromReserve(wish, this.used.get(key));
    this.used.set(key, pick[0]);
    return pick;
  }

  dispose() { this.hands?.terminate(); this.hands = null; this.asked.clear(); }
}

export const stageFrom = (wish: Wish, [seed, bot]: Found): Stage => drawn(wish, seed, bot);
