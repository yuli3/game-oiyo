import type { System } from './one-room-spaceship';
import type { AugmentTier } from './augment';

/**
 * One-Room Spaceship loadout data (2026-12-26, G2).
 * Three packs, eight augments each (4 silver / 3 gold / 1 prism), and four chaos
 * events. The page owns the copy; this file owns the numbers and the effect list.
 * Effects are applied by one-room-spaceship.ts, so the rules stay pure and seeded.
 */

export type ShipPackId = 'galaxy' | 'abyss' | 'prism';
export type ShipChaosType = 'coolantLeak' | 'powerSurge' | 'ionBurst' | 'distressBeacon';

export interface ShipAffect {
  kind:
    | 'oxygen' | 'heat' | 'power' | 'drain' | 'captain' | 'crew'
    | 'storm' | 'crewThink' | 'thrust' | 'warn' | 'autoFix'
    | 'autoFixChaos' | 'recover' | 'chaosSeverity';
  /** Percent for the * effects; a multiplier for chaosSeverity and beats for crewThink/warn. */
  value: number;
}

export interface ShipAugmentDef {
  id: string;
  tier: AugmentTier;
  effects: readonly ShipAffect[];
}

export interface ShipPackDef {
  id: ShipPackId;
  augments: readonly string[];
}

export interface ShipLoadout {
  packId: ShipPackId;
}

export interface ShipChaosDef {
  id: ShipChaosType;
  /** The console that answers the event; null means any console. */
  system: System | null;
  /** Damage applied when nobody is on the console (chaosSeverity scales it). */
  penalty: Readonly<Partial<Record<'heat' | 'oxygen' | 'power' | 'distance', number>>>;
  /** Applied when the console is held (or when the prism auto-fixes it). */
  fix: Readonly<Partial<Record<'heat' | 'oxygen' | 'power' | 'distance', number>>>;
}

export const SHIP_PACKS = {
  galaxy: {
    id: 'galaxy',
    augments: [
      'galaxy-oxygen', 'galaxy-heat', 'galaxy-power', 'galaxy-drain',
      'galaxy-captain', 'galaxy-crew', 'galaxy-storm', 'galaxy-prism',
    ],
  },
  abyss: {
    id: 'abyss',
    augments: [
      'abyss-heat', 'abyss-power', 'abyss-oxygen', 'abyss-drain',
      'abyss-captain', 'abyss-crew', 'abyss-storm', 'abyss-prism',
    ],
  },
  prism: {
    id: 'prism',
    augments: [
      'prism-thrust', 'prism-power', 'prism-oxygen', 'prism-warn',
      'prism-captain', 'prism-crew', 'prism-storm', 'prism-core',
    ],
  },
} as const satisfies Record<ShipPackId, ShipPackDef>;

export type ShipAugmentId = keyof typeof SHIP_AUGMENTS;

export const SHIP_AUGMENTS = {
  'galaxy-oxygen': { id: 'galaxy-oxygen', tier: 'silver', effects: [{ kind: 'oxygen', value: 12 }] },
  'galaxy-heat': { id: 'galaxy-heat', tier: 'silver', effects: [{ kind: 'heat', value: 8 }] },
  'galaxy-power': { id: 'galaxy-power', tier: 'silver', effects: [{ kind: 'power', value: 12 }] },
  'galaxy-drain': { id: 'galaxy-drain', tier: 'silver', effects: [{ kind: 'drain', value: 5 }] },
  'galaxy-captain': { id: 'galaxy-captain', tier: 'gold', effects: [{ kind: 'captain', value: 15 }] },
  'galaxy-crew': {
    id: 'galaxy-crew',
    tier: 'gold',
    effects: [{ kind: 'crew', value: 15 }, { kind: 'crewThink', value: 2 }],
  },
  'galaxy-storm': { id: 'galaxy-storm', tier: 'gold', effects: [{ kind: 'storm', value: 30 }] },
  'galaxy-prism': {
    id: 'galaxy-prism',
    tier: 'prismatic',
    effects: [{ kind: 'autoFix', value: 1 }, { kind: 'autoFixChaos', value: 1 }],
  },

  'abyss-heat': { id: 'abyss-heat', tier: 'silver', effects: [{ kind: 'heat', value: 15 }] },
  'abyss-power': { id: 'abyss-power', tier: 'silver', effects: [{ kind: 'power', value: 25 }] },
  'abyss-oxygen': { id: 'abyss-oxygen', tier: 'silver', effects: [{ kind: 'oxygen', value: 25 }] },
  'abyss-drain': { id: 'abyss-drain', tier: 'silver', effects: [{ kind: 'drain', value: 10 }] },
  'abyss-captain': { id: 'abyss-captain', tier: 'gold', effects: [{ kind: 'captain', value: 25 }] },
  'abyss-crew': {
    id: 'abyss-crew',
    tier: 'gold',
    effects: [{ kind: 'crew', value: 25 }, { kind: 'crewThink', value: 2 }],
  },
  'abyss-storm': {
    id: 'abyss-storm',
    tier: 'gold',
    effects: [{ kind: 'storm', value: 40 }, { kind: 'chaosSeverity', value: 0.8 }],
  },
  'abyss-prism': {
    id: 'abyss-prism',
    tier: 'prismatic',
    effects: [{ kind: 'recover', value: 20 }, { kind: 'autoFix', value: 1 }],
  },

  'prism-thrust': { id: 'prism-thrust', tier: 'silver', effects: [{ kind: 'thrust', value: 20 }] },
  'prism-power': { id: 'prism-power', tier: 'silver', effects: [{ kind: 'power', value: 10 }] },
  'prism-oxygen': { id: 'prism-oxygen', tier: 'silver', effects: [{ kind: 'oxygen', value: 10 }] },
  'prism-warn': { id: 'prism-warn', tier: 'silver', effects: [{ kind: 'warn', value: 1 }] },
  'prism-captain': { id: 'prism-captain', tier: 'gold', effects: [{ kind: 'captain', value: 20 }] },
  'prism-crew': {
    id: 'prism-crew',
    tier: 'gold',
    effects: [{ kind: 'crew', value: 20 }, { kind: 'crewThink', value: 2 }],
  },
  'prism-storm': {
    id: 'prism-storm',
    tier: 'gold',
    effects: [{ kind: 'storm', value: 20 }, { kind: 'chaosSeverity', value: 0.7 }],
  },
  'prism-core': {
    id: 'prism-core',
    tier: 'prismatic',
    effects: [{ kind: 'autoFixChaos', value: 1 }, { kind: 'recover', value: 10 }],
  },
} as const satisfies Record<string, ShipAugmentDef>;

export const SHIP_CHAOS_DEFS = [
  {
    id: 'coolantLeak',
    system: 'cooling',
    penalty: { heat: 12 },
    fix: { heat: 4 },
  },
  {
    id: 'powerSurge',
    system: 'power',
    penalty: { power: 15 },
    fix: { power: 5 },
  },
  {
    id: 'ionBurst',
    system: 'cooling',
    penalty: { heat: 14, oxygen: 8 },
    fix: { heat: 6, oxygen: 6 },
  },
  {
    id: 'distressBeacon',
    system: null,
    penalty: {},
    fix: { distance: 4, oxygen: 8, heat: 8, power: 8 },
  },
] as const satisfies readonly ShipChaosDef[];

export const SHIP_CHAOS_CHANCE = 0.18;
export const SHIP_CHAOS_DAILY_CHANCE = 0;
export const SHIP_CHAOS_WARN = 2;
export const SHIP_CHAOS_FIRST_BEAT = 12;
export const SHIP_CHAOS_GAP = 8;