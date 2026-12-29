// test stage: plays the bot at a chosen bell and stops at a chosen moment. ?b=boss&h=hall&t=tier&w=family&at=state:time&s=seed
import { View } from '../../../src/components/games/bell-warden/view';
import { loadBoss, loadCore } from '../../../src/components/games/bell-warden/assets';
import { Sim, firstCarry, type BossKind, type Hall } from '../../../src/lib/games/bell-warden/sim';
import { bot } from '../../../src/lib/games/bell-warden/bot';
import { rollWeapon, rng, mix } from '../../../src/lib/games/bell-warden/weapons';
const q = new URLSearchParams(location.search), c = document.querySelector('canvas')!; let sd = 9; if (!q.has('live')) Math.random = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
(async () => {
  const A = await loadCore(() => {}), k = (q.get('b') ?? 'warden') as BossKind; await loadBoss(A, k);
  const v = new View(c, A, { low: q.has('low') }); v.size(innerWidth, innerHeight, 1); v.tx = { dodge: '회피', cover: '기둥 뒤', broke: '무너짐', parry: '받아침', echo: '메아리', revive: '다시 켜짐' };
  const seed = +(q.get('s') ?? 3), tier = +(q.get('t') ?? 2); let w = rollWeapon(rng(mix(seed, 5)), 0.6, 2); if (q.has('w')) { const [f, s, m] = q.get('w')!.split('-'); w = { ...w, uniq: undefined, fam: f as never, shape: +s, finish: (m ?? w.finish) as never }; }
  const cr = firstCarry(w); let sim = new Sim(seed, tier, cr); for (let i = 0; i < 400 && ((q.has('b') && sim.bossKind !== k) || (q.has('h') && sim.hall !== q.get('h') as Hall)); i += 1) sim = new Sim(seed + i + 1, tier, cr);
  const cc = (v as never as { c: { render: () => void } }).c, real = cc.render.bind(cc); let draw = false; cc.render = () => { if (draw) real(); }; (window as never as { shot: () => void }).shot = () => { if (q.has('cam')) (v as never as { camera: () => void }).camera = () => { // key art: a low lens behind the knight's shoulder. cam=back,up,side,lookUp
      const [bk, up, sd2, lk] = q.get('cam')!.split(',').map(Number), p = sim.p, b2 = sim.boss ?? { x: 0, z: 0 }, dx = b2.x - p.x, dz = b2.z - p.z, L = Math.hypot(dx, dz) || 1, C = (v as never as { cam: { position: { set: (...a: number[]) => void }; lookAt: (...a: number[]) => void; updateMatrixWorld: () => void } }).cam;
      C.position.set(p.x - (dx / L) * bk - (dz / L) * sd2, up, p.z - (dz / L) * bk + (dx / L) * sd2); C.lookAt(b2.x, lk, b2.z); C.updateMatrixWorld(); };
    draw = true; v.frame(sim, 0.0001, 0.0001); draw = false; };
  v.load(sim); sim.start(); const [st, tm] = (q.get('at') ?? 'stalk:1').split(':'); const H = 1 / 120; if (q.has('fast')) { sim.foes = []; sim.wave = 2; }
  (window as never as { run: (n: number) => boolean }).run = (n) => { for (let i = 0; i < n; i += 1) { const s = v.time(1 / 60); for (let a = 0; a < Math.round(s / H + 0.001); a += 1) { if (sim.offer) { sim.choose(-1); for (const e of sim.ev) v.react(sim, e); } for (const e of sim.step(H, bot(sim, 1))) v.react(sim, e); if (q.has('fast') && sim.phase === 'fight') for (const f of sim.foes) f.hp = 0; } v.frame(sim, 1 / 60, s); const b = sim.boss; if (st === 'foe' ? sim.foes.some((h) => h.kind === tm && h.st === 'wind' && h.t > 0.3) : b && b.st === st && b.t >= +tm && (!q.has('f') || b.f >= +q.get('f')!)) return true; } return false; };
  (window as never as { sim: () => Sim }).sim = () => sim; (window as never as { ok: number }).ok = 1;
})();
