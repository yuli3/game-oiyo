import { describe, expect, it } from 'vitest';
import { createBellWardenSfx, type BellWardenSfx } from './bell-warden-sfx';
import { auditCues, renderCue, type CueSpec } from './sfx-audit';
// Every built sound is rendered offline and measured: level, clipping, clicks, phone range, and whether it can be told apart.
const CUES: CueSpec<BellWardenSfx>[] = [
  { name: 'swing', maxDuration: 0.4, play: (s) => s.swing() },
  { name: 'swingHeavy', maxDuration: 0.6, play: (s) => s.swing(1.6) },
  { name: 'hitFlesh', maxDuration: 0.4, play: (s) => s.hit('flesh') },
  { name: 'hitStone', maxDuration: 0.5, play: (s) => s.hit('stone') },
  { name: 'hitHeavy', maxDuration: 0.8, play: (s) => s.hit('heavy') },
  { name: 'dash', maxDuration: 0.5, play: (s) => s.dash() },
  { name: 'dodge', maxDuration: 0.7, play: (s) => s.dodge() },
  { name: 'hurt', maxDuration: 0.6, play: (s) => s.hurt() },
  { name: 'heal', maxDuration: 0.9, play: (s) => s.heal() },
  { name: 'growl', maxDuration: 0.7, play: (s) => s.growl() },
  { name: 'die', maxDuration: 0.9, play: (s) => s.die() },
  { name: 'slam', maxDuration: 1.2, play: (s) => s.slam() },
  { name: 'toll', maxDuration: 3.6, play: (s) => s.toll() },
  { name: 'stone', maxDuration: 0.6, play: (s) => s.stone() },
  { name: 'shatter', maxDuration: 2.2, play: (s) => s.shatter() },
  { name: 'ignite', maxDuration: 1, play: (s) => s.ignite() },
  { name: 'snuff', maxDuration: 1, play: (s) => s.snuff() },
  { name: 'flare', maxDuration: 1.9, play: (s) => s.flare() },
  { name: 'roar', maxDuration: 2.6, play: (s) => s.roar() },
  { name: 'bell', maxDuration: 1.6, play: (s) => s.bell() },
  { name: 'won', maxDuration: 5, play: (s) => s.end(true) },
  { name: 'pick', maxDuration: 0.5, play: (s) => s.pick() },
  { name: 'anvil', maxDuration: 1.4, play: (s) => s.anvil() },
];
describe('bell-warden sound audit', () => {
  const reports = CUES.map((spec) => ({ spec, report: renderCue((ctor) => createBellWardenSfx(ctor), spec) }));
  it('passes the studio sound bar with zero violations', () => { expect(auditCues(reports)).toEqual([]); });
  it('stays silent when muted', () => {
    const r = renderCue((ctor) => createBellWardenSfx(ctor), { name: 'muted', maxDuration: 1, render: 1, play: (s) => { s.setMuted(true); s.toll(); s.slam(); s.setBed('war'); } });
    expect(Number.isFinite(r.peakDb)).toBe(false);
  });
});
