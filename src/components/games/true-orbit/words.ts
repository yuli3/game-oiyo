/** What to call a mission and how to tell what it asks, whether it is one of the fifteen real ones or made up for the voyage. */
import type { Copy } from './copy';
import { fill } from './copy';
import type { BodyId } from './core';
import type { formats } from './format';
import type { Mission } from './missions';
import type { VoyageCopy } from './voyage-copy';

/** The world a mission is about: where it lands, or whom it goes to. */
export function worldOf(m: Mission): BodyId {
  if (m.kind === 'landing') return m.body;
  const g = m.goals[m.goals.length - 1];
  return g.kind === 'meet' ? m.body : g.body;
}
export const nameOf = (c: Copy, v: VoyageCopy, m: Mission) => {
  if (!m.voyage) return c.mission[m.id].name;
  const kind = v.family[m.voyage.family][0];
  // A landing says where by itself.
  return m.kind === 'landing' ? kind : `${c.bodies[worldOf(m)]} · ${kind}`;
};
export const briefOf = (c: Copy, v: VoyageCopy, m: Mission) => (m.voyage ? v.family[m.voyage.family][1] : c.mission[m.id].brief);
/** Where a made-up landing is, measured from a probe that really landed. */
export const nearOf = (v: VoyageCopy, f: ReturnType<typeof formats>, m: Mission) =>
  m.voyage?.near ? fill(v.near, { who: v.place[m.voyage.near], d: f.km(m.voyage.km ?? 0) }) : '';
/** What really happened there, or what the world is like. */
export function truthOf(c: Copy, v: VoyageCopy, f: ReturnType<typeof formats>, m: Mission, at?: { radius: number; gravity: number; sun: number; earth: number }): string {
  if (!m.voyage) return c.mission[m.id].real;
  const body = worldOf(m);
  const said = [
    c.facts[body],
    ...(at ? [`${c.gravity} ${f.g(at.gravity)}, ${c.radius} ${f.km(at.radius)}`, `${c.fromSun} ${f.km(at.sun)}`] : []),
  ];
  return [nearOf(v, f, m), `${c.bodies[body]}: ${said[m.voyage.stage % said.length]}`].filter(Boolean).join(' · ');
}
