// Gravity Atlas: 24 missions in 4 chapters. What a mission asks is written here by hand; the numbers that make it fair
// (fuel, par, time limit, gate positions and a reference flight that proves it can be flown) are worked out by
// scripts/gravity-atlas/solve.ts and stored in missions-solved.json. The bot test replays every reference flight.
import solved from './missions-solved.json';
import type { SystemDef } from './systems';

export type Objective =
  | { type: 'flyby'; body: number; within: number }
  | { type: 'orbit'; body: number; min: number; max: number; hold: number }
  | { type: 'gate'; x: number; y: number; radius: number }
  | { type: 'escape'; distance: number };

export interface ReferenceBurn {
  /** Physics step at which the burn fires. */
  step: number;
  dvx: number;
  dvy: number;
}

export interface MissionDef {
  id: string;
  chapter: number;
  system: SystemDef['id'];
  objectives: Objective[];
}

export interface Mission extends MissionDef {
  index: number;
  /** Delta-v in the tank. */
  fuel: number;
  /** Delta-v the reference flight spends. Three stars: stay within 115% of it. Two stars: 135%. */
  par: number;
  /** Physics steps before mission control calls it off. */
  timeLimit: number;
  /** How far ahead the planning line looks, in physics steps. */
  horizon: number;
  reference: ReferenceBurn[];
}

export const CHAPTERS = ['cradle', 'twins', 'giant', 'maw'] as const;

/** `gate` objectives are placeholders here: the solver drops them along the reference flight. */
export const MISSION_DEFS: MissionDef[] = [
  // Chapter 1: the Blue Cradle. Aria (0), Pip (1), Lune (2).
  { id: 'm01', chapter: 0, system: 'cradle', objectives: [{ type: 'orbit', body: 0, min: 10, max: 17, hold: 6 }] },
  { id: 'm02', chapter: 0, system: 'cradle', objectives: [{ type: 'flyby', body: 2, within: 5 }] },
  { id: 'm03', chapter: 0, system: 'cradle', objectives: [{ type: 'orbit', body: 2, min: 1.7, max: 6.5, hold: 8 }] },
  { id: 'm04', chapter: 0, system: 'cradle', objectives: [{ type: 'flyby', body: 2, within: 6 }, { type: 'flyby', body: 0, within: 9 }] },
  { id: 'm05', chapter: 0, system: 'cradle', objectives: [{ type: 'orbit', body: 1, min: 1.15, max: 2.6, hold: 5 }] },
  { id: 'm06', chapter: 0, system: 'cradle', objectives: [{ type: 'flyby', body: 1, within: 3 }, { type: 'flyby', body: 2, within: 5 }] },
  // Chapter 2: the Twin Suns. Amber (0), Azure (1), Haven (2), Vesper (3).
  { id: 'm07', chapter: 1, system: 'twins', objectives: [{ type: 'flyby', body: 0, within: 16 }] },
  { id: 'm08', chapter: 1, system: 'twins', objectives: [{ type: 'gate', x: 0, y: 0, radius: 7 }, { type: 'gate', x: 0, y: 0, radius: 6 }, { type: 'gate', x: 0, y: 0, radius: 7 }] },
  { id: 'm09', chapter: 1, system: 'twins', objectives: [{ type: 'orbit', body: 1, min: 5.6, max: 13, hold: 6 }] },
  { id: 'm10', chapter: 1, system: 'twins', objectives: [{ type: 'flyby', body: 3, within: 8 }] },
  { id: 'm11', chapter: 1, system: 'twins', objectives: [{ type: 'orbit', body: 3, min: 3.2, max: 10, hold: 8 }] },
  { id: 'm12', chapter: 1, system: 'twins', objectives: [{ type: 'escape', distance: 520 }] },
  // Chapter 3: the Ringed Giant. Halcyon (0), Ember (1), Glass (2), Tide (3), Far (4).
  { id: 'm13', chapter: 2, system: 'giant', objectives: [{ type: 'flyby', body: 2, within: 5 }] },
  { id: 'm14', chapter: 2, system: 'giant', objectives: [{ type: 'orbit', body: 2, min: 1.8, max: 5, hold: 6 }] },
  { id: 'm15', chapter: 2, system: 'giant', objectives: [{ type: 'gate', x: 0, y: 0, radius: 5 }, { type: 'gate', x: 0, y: 0, radius: 4 }, { type: 'gate', x: 0, y: 0, radius: 4 }, { type: 'gate', x: 0, y: 0, radius: 5 }] },
  { id: 'm16', chapter: 2, system: 'giant', objectives: [{ type: 'orbit', body: 1, min: 1.4, max: 3.4, hold: 5 }] },
  { id: 'm17', chapter: 2, system: 'giant', objectives: [{ type: 'flyby', body: 2, within: 5 }, { type: 'flyby', body: 1, within: 4.5 }] },
  { id: 'm18', chapter: 2, system: 'giant', objectives: [{ type: 'orbit', body: 4, min: 1.6, max: 5, hold: 8 }] },
  // Chapter 4: the Maw. Maw (0), Lantern (1), Vigil (2).
  { id: 'm19', chapter: 3, system: 'maw', objectives: [{ type: 'flyby', body: 1, within: 13 }] },
  { id: 'm20', chapter: 3, system: 'maw', objectives: [{ type: 'flyby', body: 0, within: 9 }] },
  { id: 'm21', chapter: 3, system: 'maw', objectives: [{ type: 'orbit', body: 0, min: 8, max: 46, hold: 10 }] },
  { id: 'm22', chapter: 3, system: 'maw', objectives: [{ type: 'gate', x: 0, y: 0, radius: 8 }, { type: 'gate', x: 0, y: 0, radius: 5 }, { type: 'gate', x: 0, y: 0, radius: 8 }, { type: 'gate', x: 0, y: 0, radius: 10 }] },
  { id: 'm23', chapter: 3, system: 'maw', objectives: [{ type: 'orbit', body: 1, min: 5.6, max: 15, hold: 8 }] },
  { id: 'm24', chapter: 3, system: 'maw', objectives: [{ type: 'escape', distance: 640 }] },
];

interface Solved {
  fuel: number;
  par: number;
  timeLimit: number;
  horizon: number;
  reference: ReferenceBurn[];
  gates?: { x: number; y: number }[];
}

export const MISSIONS: Mission[] = MISSION_DEFS.map((def, index) => {
  const s = (solved as unknown as Record<string, Solved | undefined>)[def.id];
  let gate = 0;
  const objectives = def.objectives.map((o) => {
    if (o.type !== 'gate' || !s?.gates) return o;
    const g = s.gates[gate];
    gate += 1;
    return g ? { ...o, x: g.x, y: g.y } : o;
  });
  return {
    ...def,
    objectives,
    index,
    fuel: s?.fuel ?? 10,
    par: s?.par ?? 5,
    timeLimit: s?.timeLimit ?? 60_000,
    horizon: s?.horizon ?? 20_000,
    reference: s?.reference ?? [],
  };
});

export function starsFor(mission: Mission, used: number): 1 | 2 | 3 {
  if (used <= mission.par * 1.15 + 1e-9) return 3;
  if (used <= mission.par * 1.35 + 1e-9) return 2;
  return 1;
}
