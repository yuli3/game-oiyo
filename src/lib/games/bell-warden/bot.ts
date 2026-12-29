// Plays with the same inputs a person has. skill 0 only walks up and mashes, 1 reads every mark on the floor,
// and anything between misses that share of the warnings, the way a person does.
import { Sim, angd, carryAt, firstCarry, type Boss, type Carry, type Foe, type Input } from './sim';
import { mix, rack, rng, worth, type Weapon } from './weapons';

const hyp = Math.hypot;
export function pickCard(sim: Sim, skill = 1): number {
  const o = sim.offer; if (!o) return -1; if (!skill) return 0;
  const now = worth(sim.w); let best = -1, bv = 0;
  o.forEach((c, i) => { const v = c.k === 'boon' ? (['edge', 'quick', 'ember', 'stone', 'heart', 'second'].includes(c.b) ? 0.17 : 0.09) : worth(c.w) / now - 1; if (v > bv) { bv = v; best = i; } });
  return best < 0 ? 0 : best;
}
export function bot(sim: Sim, skill = 1): Input {
  if (skill > 0 && skill < 1 && rng(mix(sim.seed, (sim.stats.time / 1.4) | 0))() > skill) skill = 0;
  const p = sim.p, b = sim.boss, o: Input = { mx: 0, mz: 0 }; if (sim.phase === 'offer') { sim.choose(pickCard(sim, skill)); return o; }
  const foes = sim.near(0, 0, 99); let near: Foe | Boss | null = null, nd = 99;
  for (const e of foes) { const d = hyp(e.x - p.x, e.z - p.z) - (e === b ? b.R : 0) - (skill && e !== b && (e as Foe).kind === 'snuffer' ? 1.5 : 0); if (d < nd) { nd = d; near = e; } }
  const to = (x: number, z: number, s = 1) => { const d = hyp(p.x - x, p.z - z) || 1; o.mx = (s * (x - p.x)) / d; o.mz = (s * (z - p.z)) / d; };
  const reach = sim.blow().r * sim.reach();
  if (skill && p.flare >= 100 && near && (nd < 4 || sim.fires.filter((f) => f.lit).length < 2)) { o.flare = 1; return o; }
  if (skill) {
    for (const z of sim.zones) {
      if (z.own !== 'boss') continue;
      if (z.hold != null) { // turning ray: walk ahead of it, roll through when it is about to touch
        const a = Math.atan2(p.x - z.x, p.z - z.z), g = angd(a, z.a) * Math.sign(z.spin ?? 1), d = hyp(p.x - z.x, p.z - z.z); if (z.t > z.hold - 0.3 && g > -0.12 && g * d < 1.25) { const s = -Math.sign(z.spin ?? 1); o.mx = Math.cos(a) * s; o.mz = -Math.sin(a) * s; if (z.t > z.hold && g * d < 0.75) o.dash = 1; return o; } continue;
      }
      if (sim.inZone(z, p.x, p.z, 0.6)) {
        if (z.k === 'line') { const s = Math.sign((p.x - z.x) * Math.cos(z.a) - (p.z - z.z) * Math.sin(z.a)) || 1; o.mx = Math.cos(z.a) * s; o.mz = -Math.sin(z.a) * s; } else to(z.x, z.z, -1);
        if (z.life - z.t < 0.24) o.dash = 1; return o;
      }
    }
    for (const w of sim.waves) { const d = hyp(p.x - w.x, p.z - w.z) - w.r; if (!w.did && d > -0.3 && d < 1.35) { to(w.x, w.z); o.dash = 1; return o; } }
    for (const s of sim.shots) if (s.own === 'foe') { const dx = p.x - s.x, dz = p.z - s.z, d = hyp(dx, dz), v = hyp(s.vx, s.vz), side = (dx * s.vz - dz * s.vx) / v; if (d < 2.6 && dx * s.vx + dz * s.vz > 0 && Math.abs(side) < 0.85) { const g = Math.sign(side) || 1; o.mx = (s.vz / v) * g; o.mz = (-s.vx / v) * g; if (d < 1.3) o.dash = 1; return o; } }
    if (b && (b.st === 'charge' || b.st === 'rush' || b.st === 'lunge')) {
      if (b.f && hyp(b.x - p.x, b.z - p.z) < 5) { const s = Math.sign((p.x - b.x) * Math.cos(b.ca) - (p.z - b.z) * Math.sin(b.ca)) || 1; o.mx = Math.cos(b.ca) * s; o.mz = -Math.sin(b.ca) * s; o.dash = 1; return o; }
    }
    if (b && b.st === 'guard' && !b.f && nd < 3) { to(b.x, b.z, -0.4); return o; }
    const h = sim.foes.find((q) => ((q.st === 'wind' && q.t > 0.36 && q.kind !== 'caster') || (q.st === 'lunge' && q.t < 0.1)) && hyp(q.x - p.x, q.z - p.z) < 2.6); if (h) { to(h.x, h.z, -1); o.dash = 1; return o; }
    const orb = sim.orbs[0]; if (orb && p.hp < p.max * 0.7 && nd > 2) { to(orb.x, orb.z); return o; }
    const f = sim.fires.filter((q) => !q.lit).sort((a, c) => hyp(a.x - p.x, a.z - p.z) - hyp(c.x - p.x, c.z - p.z))[0];
    if (f && b && b.st !== 'broken' && hyp(f.x - p.x, f.z - p.z) < 5 && nd > 1.6) { if (hyp(f.x - p.x, f.z - p.z) < 2) o.atk = 1; else to(f.x, f.z); return o; }
  }
  if (near) {
    if (nd < Math.max(1.5, reach - 0.7)) o.atk = 1;
    else { to(near.x, near.z); for (const c of sim.pillars) if (c.hp > 0) { const e = hyp(c.x - p.x, c.z - p.z); if (e < 1.35) { o.mx! += (p.z - c.z) * 0.9; o.mz! -= (p.x - c.x) * 0.9; } } }
  }
  return o;
}
export interface BellResult { won: boolean; time: number; hurt: number; sim: Sim }
export function playBell(seed: number, tier: number, carry: Carry, skill = 1, max = 420, hz = 60): BellResult {
  const s = new Sim(seed, tier, carry); s.start();
  for (let i = 0; i < hz * max && s.phase !== 'done' && s.phase !== 'lost'; i += 1) s.step(1 / hz, bot(s, skill));
  return { won: s.phase === 'done', time: s.stats.time, hurt: s.stats.hurt, sim: s };
}
export function descend(seed: number, skill = 1, from = 0, to = 12, w?: Weapon): { cleared: number; results: BellResult[] } {
  const first = w ?? rack(seed).sort((a, b) => worth(b) - worth(a))[skill ? 0 : 1]; let c = from ? carryAt(seed, from, first) : firstCarry(first), cleared = from; const results: BellResult[] = [];
  for (let t = from; t < to; t += 1) { const r = playBell(seed, t, c, skill); results.push(r); if (!r.won) break; cleared = t + 1; c = r.sim.carry(); }
  return { cleared, results };
}
