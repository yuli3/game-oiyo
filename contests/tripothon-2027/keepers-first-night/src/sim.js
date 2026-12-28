// Pure game rules. No rendering here, so the same code runs in the browser and in the balance test.
export const HARBOR = { x: 3, z: 1, r: 5.5 };
export const FIELD = { x: 38, top: -64, bottom: 2 };
export const HOURS = [
  { clock: '10:00 PM', boats: 2, rocks: 4, gap: 13, cans: 0, gulls: 0, wind: 0, fog: 0 },
  { clock: '12:00 AM', boats: 4, rocks: 6, gap: 10, cans: 2, gulls: 0, wind: 0.15, fog: 0.1 },
  { clock: '2:00 AM', boats: 5, rocks: 7, gap: 9.5, cans: 2, gulls: 3, wind: 0.25, fog: 0.15 },
  { clock: '4:00 AM', boats: 6, rocks: 8, gap: 8.5, cans: 3, gulls: 2, wind: 0.7, fog: 0.4, storm: 1 },
  { clock: '5:40 AM', boats: 1, rocks: 11, gap: 0, cans: 2, gulls: 1, wind: 0.3, fog: 0.6, last: 1 },
];
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Sim {
  constructor(seed = 1) {
    this.seed = seed; this.r = rng(seed); this.hour = 0;
    this.saved = 0; this.lost = 0; this.oil = 100; this.lamps = 3; this.retries = 0;
    this.spot = { x: 0, z: -14 }; this.aim = { x: 0, z: -14 }; this.focus = false;
    this.events = []; this.startHour(0);
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  startHour(i) {
    const h = HOURS[i]; this.hour = i; const nr = (this.narrow = !!Sim.narrow); this.fx = nr ? 21 : FIELD.x; // upright phones get a narrower bay so boats stay large
    const want = nr ? Math.round(h.rocks * 0.72) : h.rocks; this.h = h; this.t = 0; this.done = false;
    this.lamps = 3; this.boats = []; this.cans = []; this.gulls = []; this.horn = 0; this.halt = 0;
    this.toSpawn = h.boats; this.nextBoat = 1.2; this.nextCan = h.cans ? 6 : 1e9; this.cansLeft = h.cans;
    this.nextGull = h.gulls ? 7 : 1e9; this.gullsLeft = h.gulls; this.nextFlash = 5;
    this.savedAtStart = this.saved; this.lostAtStart = this.lost;
    this.windDir = this.r() < 0.5 ? -1 : 1;
    this.rocks = [];
    for (let n = 0; n < 900 && this.rocks.length < want; n++) {
      const k = { x: (this.r() - 0.5) * (nr ? 36 : 58), z: -11 - this.r() * (i ? 38 : 27), s: 2.3 + this.r() * 1.5, a: this.r() * 6.28 };
      if (dist(k, HARBOR) < 15 || (k.x < -9 && k.z > -26)) continue;
      if (this.rocks.some((o) => dist(o, k) < 10.5)) continue;
      this.rocks.push(k);
    }
  }
  retry() { this.saved = this.savedAtStart; this.lost = this.lostAtStart; this.oil = Math.max(60, this.oil); this.retries++; this.startHour(this.hour); }
  blowHorn() {
    if (this.horn > 0) return false;
    this.horn = 8; this.halt = 2.6; this.emit('horn');
    for (const g of this.gulls) if (g.state !== 'leave') { g.state = 'leave'; g.t = 0; }
    return true;
  }
  get blocked() { return this.gulls.some((g) => g.state === 'sit'); }
  get focusing() { return this.focus && this.oil > 0; }
  get radius() { let r = this.focusing ? 5 : 7.5; if (this.oil <= 0) r = 5; if (this.blocked) r *= 0.6; return r * (1 - 0.18 * this.h.fog); }
  get reach() { let r = this.focusing ? 17 : 10.5; if (this.blocked) r *= 0.6; if (this.oil <= 0) r = 7; return r * (1 - 0.2 * this.h.fog); }
  spawnBoat() {
    let x = 0; const w = this.narrow ? 28 : 54;
    for (let n = 0; n < 30; n++) { x = (this.r() - 0.5) * (this.hour === 0 ? w * 0.6 : w); if (!this.boats.some((b) => b.state === 'sea' && Math.abs(b.x - x) < 9 && b.z < -44)) break; }
    const big = !this.h.last && this.r() < 0.3;
    const b = { id: ++Sim.uid, x, z: this.hour === 0 ? -50 : -61, a: Math.atan2(HARBOR.x - x, 40) + (this.r() - 0.5) * 0.7, v: this.h.last ? 3.6 : big ? 3.5 : 4.4 + this.r() * 0.6, big, last: !!this.h.last, wait: this.hour === 0, state: 'sea', lit: 0, danger: 0, t: 0, w: this.r() * 6 };
    this.boats.push(b); this.emit('boat', { b });
  }
  step(dt) {
    if (this.done) return;
    this.t += dt; const h = this.h;
    this.horn = Math.max(0, this.horn - dt); this.halt = Math.max(0, this.halt - dt);
    this.oil = Math.max(0, this.oil - dt * (this.hour === 0 ? 0 : this.focusing ? 6 : 0.7));
    const k = 1 - Math.exp(-dt * 7);
    this.spot.x += (this.aim.x - this.spot.x) * k; this.spot.z += (this.aim.z - this.spot.z) * k;
    if (this.toSpawn > 0 && (this.nextBoat -= dt) <= 0) { this.toSpawn--; this.nextBoat = h.gap * (0.85 + this.r() * 0.3); this.spawnBoat(); }
    if (this.cansLeft > 0 && (this.nextCan -= dt) <= 0) {
      this.cansLeft--; this.nextCan = 13;
      for (let n = 0; n < 40; n++) { const c = { id: ++Sim.uid, x: (this.r() - 0.5) * (this.narrow ? 30 : 50), z: -14 - this.r() * 28, got: 0, t: 0 }; if (this.rocks.every((o) => dist(o, c) > o.s + 3)) { this.cans.push(c); break; } }
    }
    if (this.gullsLeft > 0 && (this.nextGull -= dt) <= 0) { this.gullsLeft--; this.nextGull = 14; this.gulls.push({ id: ++Sim.uid, state: 'come', t: 0, side: this.r() < 0.5 ? -1 : 1 }); this.emit('gull'); }
    for (const g of this.gulls) { g.t += dt; if (g.state === 'come' && g.t > 4) { g.state = 'sit'; g.t = 0; this.emit('perch'); } }
    this.gulls = this.gulls.filter((g) => !(g.state === 'leave' && g.t > 4));
    if (h.storm && (this.nextFlash -= dt) <= 0) { this.nextFlash = 6 + this.r() * 5; this.emit('flash'); }
    for (const c of this.cans) {
      c.t += dt; c.x += this.windDir * h.wind * 0.6 * dt;
      if (dist(c, this.spot) < this.radius) c.got += dt; else c.got = Math.max(0, c.got - dt * 0.5);
      if (c.got > 1.1) { c.dead = 1; this.oil = Math.min(100, this.oil + 35); this.emit('oil', { c }); }
    }
    this.cans = this.cans.filter((c) => !c.dead);
    for (const b of this.boats) {
      b.t += dt; if (b.state !== 'sea') continue;
      const d = dist(b, this.spot); const sees = d < this.reach;
      b.lit += ((sees ? 1 : 0) - b.lit) * (1 - Math.exp(-dt * 5));
      let sp = b.v * 0.5, want = b.a, turn = 0.35;
      if (sees) { want = Math.atan2(this.spot.x - b.x, this.spot.z - b.z); turn = b.big ? 1.5 : 2.1; sp = b.v * (this.focusing ? 1.5 : 1) * Math.min(1, 0.25 + d / 5); }
      else if (Math.abs(b.x) > this.fx - 5 || b.z > FIELD.bottom - 2) want = Math.atan2(-b.x, -30 - b.z);
      else { b.w += dt; want = b.a + Math.sin(b.w * 0.8) * 0.3; }
      if (b.wait) { if (sees) b.wait = false; else { sp = 0; want = b.a; } } // first hour: a boat waits until it has seen the light once
      if (this.halt > 0) sp = 0;
      b.a = wrap(b.a + Math.max(-turn * dt, Math.min(turn * dt, wrap(want - b.a)))); b.sp = sp;
      b.x += Math.sin(b.a) * sp * dt + this.windDir * h.wind * dt * (this.halt > 0 ? 0.3 : 1);
      b.z += Math.cos(b.a) * sp * dt;
      b.x = Math.max(-this.fx, Math.min(this.fx, b.x)); b.z = Math.min(FIELD.bottom, b.z);
      for (const o of this.boats) if (o !== b && o.state === 'sea') { const q = dist(o, b); if (q < 3.6 && q > 0.01) { b.x += ((b.x - o.x) / q) * dt * 2.4; b.z += ((b.z - o.z) / q) * dt * 2.4; } }
      b.danger = 0;
      for (const o of this.rocks) {
        const q = dist(o, b);
        if (q < o.s + (b.big ? 1.5 : 1.1)) { b.state = 'wreck'; b.t = 0; this.lost++; this.lamps--; this.emit('wreck', { b }); break; }
        const ahead = (o.x - b.x) * Math.sin(b.a) + (o.z - b.z) * Math.cos(b.a);
        if (ahead > 0 && ahead < o.s + 7) { const side = Math.sqrt(Math.max(0, q * q - ahead * ahead)); if (side < o.s + 1.2) b.danger = 1; }
      }
      if (b.state === 'sea' && dist(b, HARBOR) < HARBOR.r) { b.state = 'safe'; b.t = 0; b.slot = this.saved % 6; this.saved++; this.oil = Math.min(100, this.oil + 8); this.emit('safe', { b }); }
    }
    this.boats = this.boats.filter((b) => !(b.state === 'wreck' && b.t > 5));
    const over = this.toSpawn === 0 && !this.boats.some((b) => b.state === 'sea' || (b.state === 'wreck' && b.t < 2));
    if (this.lamps <= 0 || (h.last && this.boats.some((b) => b.state === 'wreck')) || (over && this.saved === this.savedAtStart)) { this.done = true; this.emit('fail'); }
    else if (over) { this.done = true; this.emit('hour'); }
  }
}
Sim.uid = 0; Sim.narrow = false;

// A simple player used for balance tests and for recording footage.
export class Bot {
  constructor(sim, skill = 1) { this.s = sim; this.skill = skill; this.t = 0; this.cur = null; }
  step(dt) {
    const s = this.s; this.t -= dt;
    const sea = s.boats.filter((b) => b.state === 'sea');
    if (s.blocked && s.horn <= 0) s.blowHorn();
    if (this.t > 0) return; this.t = 0.12 + (1 - this.skill) * 0.5;
    if (!sea.length) { const c = s.cans[0]; if (c) { s.aim.x = c.x; s.aim.z = c.z; } s.focus = false; return; }
    const score = (b) => (b.danger ? -40 : 0) - b.z * 0.4 + dist(b, HARBOR) * 0.2 - (b === this.cur ? 8 : 0);
    const b = sea.reduce((p, q) => (score(q) < score(p) ? q : p)); this.cur = b;
    let best = null, bs = 1e9; const L = 6.5;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283, x = b.x + Math.sin(a) * L, z = b.z + Math.cos(a) * L;
      let c = Math.hypot(x - HARBOR.x, z - HARBOR.z);
      for (const o of s.rocks) for (let q = 0.3; q <= 1.6; q += 0.3) { const m = Math.hypot(b.x + Math.sin(a) * L * q - o.x, b.z + Math.cos(a) * L * q - o.z) - o.s; if (m < 3.6) c += (3.6 - m) * 9; }
      c += Math.abs(wrap(a - b.a)) * 0.6; if (c < bs) { bs = c; best = { x, z }; }
    }
    const n = 1.6 * (1 - this.skill); s.aim.x = best.x + (Math.random() - 0.5) * n * 4; s.aim.z = best.z + (Math.random() - 0.5) * n * 4;
    s.focus = s.oil > 35 && sea.length > 1 && !b.danger;
  }
}
