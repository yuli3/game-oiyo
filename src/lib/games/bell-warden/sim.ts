// Rules of the fight. No drawing, no clock, no Math.random: one seed and one list of inputs always give the same fight.
import { FIRST, MOVES, forge, level, mix, rng, rollWeapon, stats, type Blow, type Family, type Forged, type Rand, type Stats, type Weapon } from './weapons';

export const ROOM = { w: 10.4, d: 7.6 };
export const LIGHT_R = 4.1;
export const BELLS = 12;
export const CHECKPOINTS = [0, 3, 6, 9];
export const BOONS = ['edge', 'quick', 'oil', 'ember', 'heart', 'trail', 'flare', 'stone', 'reach', 'lucky', 'second', 'feather', 'mend', 'poise'] as const;
export type Boon = (typeof BOONS)[number];
export const BOSSES = ['warden', 'knight', 'saint', 'hound'] as const;
export type BossKind = (typeof BOSSES)[number];
export const TEMPERS = ['hasty', 'echo', 'ashen', 'heavy'] as const;
export type Temper = (typeof TEMPERS)[number];
export const HALLS = ['ruin', 'nave', 'ring', 'crypt', 'court', 'cross'] as const;
export type Hall = (typeof HALLS)[number];
export const OMENS = ['still', 'wind', 'crumble', 'horde', 'giants', 'tolling', 'bright', 'cinders'] as const;
export type Omen = (typeof OMENS)[number];
export type FoeKind = 'husk' | 'runner' | 'snuffer' | 'caster';

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;
export const angd = (a: number, b: number): number => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export interface Ev { k: string; [key: string]: any }
export interface Input { mx?: number; mz?: number; atk?: boolean | number; dash?: boolean | number; flare?: boolean | number }
export interface Player {
  x: number; z: number; a: number; hp: number; max: number; st: 'idle' | 'atk' | 'dash' | 'flare' | 'hit' | 'dead'; t: number; c: number; q: number;
  vx: number; vz: number; inv: number; flare: number; stam: number; hitT: number; moving: number; rest: number;
  da: number; saved: boolean; done: boolean; fl: boolean; tr: number; ward: boolean; cut: number[]; hits: number;
}
export interface Foe {
  id: number; kind: FoeKind; x: number; z: number; a: number; hp: number; max: number; st: 'rise' | 'walk' | 'wind' | 'lunge' | 'stun' | 'die' | 'snuff'; t: number;
  big: boolean; vx: number; vz: number; cd: number; spd: number; hitT: number; side: number; aim: number; mv: number; born: boolean; did: boolean; bleed: number; bleedT: number; slow: number;
}
export interface Boss {
  kind: BossKind; x: number; z: number; a: number; hp: number; max: number; st: string; t: number; ph: number; brk: number; brkMax: number; last: string; n: number;
  spd: number; hitT: number; f: number; R: number; tx: number; tz: number; ca: number; sa: number; w: Weapon | null; c: number; cn: number; bleed: number; bleedT: number; ox: number; oz: number; hide: boolean; side: number;
}
export interface Zone { k: 'circle' | 'cone' | 'line' | 'fire'; own: 'boss' | 'p'; x: number; z: number; a: number; r: number; arc: number; w: number; t: number; life: number; dmg: number; kn: string; tick: number; dead?: boolean; spin?: number; hold?: number }
export interface Wave { x: number; z: number; r: number; v: number; dmg: number; did?: boolean; dead?: boolean }
export interface Shot { id: number; own: 'p' | 'foe'; x: number; z: number; vx: number; vz: number; r: number; dmg: number; t: number; life: number; dead?: boolean; hit: number[]; slow?: boolean }
export interface Pillar { x: number; z: number; i: number; hp: number; r: number; rot: number; h: number }
export interface Fire { x: number; z: number; i: number; lit: boolean; heat: number; r: number; cd: number }
export interface Orb { x: number; z: number; t: number; v: number; dead?: boolean }
export type Card = { k: 'boon'; b: Boon } | { k: 'weapon'; w: Weapon } | { k: 'forge'; w: Weapon; got: Forged[] };
/** what a knight takes from one bell to the next */
export interface Carry { w: Weapon; boons: Boon[]; hp: number; max: number; flare: number; revived: boolean; last?: BossKind }

export const HP = { player: 100, husk: 44, boss: 2300 };
const FOE: Record<FoeKind, { hp: number; spd: number; dmg: number; wind: number; r: number }> = {
  husk: { hp: 1, spd: 2.7, dmg: 10, wind: 0.55, r: 0.36 },
  runner: { hp: 0.55, spd: 4.3, dmg: 8, wind: 0.42, r: 0.32 },
  snuffer: { hp: 1.25, spd: 2.5, dmg: 11, wind: 0.6, r: 0.38 },
  caster: { hp: 0.8, spd: 2.2, dmg: 12, wind: 0.95, r: 0.36 },
};
const BOSS: Record<BossKind, { hp: number; brk: number; R: number; z: number }> = {
  warden: { hp: 1, brk: 230, R: 1.25, z: -3.6 },
  knight: { hp: 0.86, brk: 170, R: 0.65, z: -3.2 },
  saint: { hp: 0.84, brk: 185, R: 0.85, z: -3.8 },
  hound: { hp: 0.94, brk: 210, R: 1.1, z: -3.4 },
};
export const firstCarry = (w: Weapon = FIRST): Carry => ({ w, boons: [], hp: HP.player, max: HP.player, flare: 0, revived: false });
/** a knight who starts at a deeper bell gets what they would have picked up on the way */
export function carryAt(seed: number, tier: number, w: Weapon): Carry {
  const r = rng(mix(seed, 9001 + tier)), c = firstCarry(w);
  for (let i = 0; i < tier; i += 1) {
    const left = BOONS.filter((b) => !c.boons.includes(b));
    if (left.length) { const b = left[(r() * left.length) | 0]; c.boons.push(b); if (b === 'heart') c.max += 35; }
    c.w = forge(r, c.w, Math.min(1, tier / 12)).w;
  }
  c.hp = c.max;
  return c;
}

export class Sim {
  seed: number; tier: number; r: Rand; t = 0; ev: Ev[] = []; phase: 'intro' | 'fight' | 'offer' | 'gate' | 'boss' | 'won' | 'done' | 'lost' = 'intro'; pt = 0; wave = 0; gap = 0;
  p: Player; w: Weapon; s: Stats; boons: Boon[]; revived: boolean; offer: Card[] | null = null; offerN = 0;
  foes: Foe[] = []; orbs: Orb[] = []; zones: Zone[] = []; waves: Wave[] = []; shots: Shot[] = []; id = 1;
  stats = { hurt: 0, taken: 0, dealt: 0, best: 0, combo: 0, maxCombo: 0, comboT: 0, broke: 0, time: 0, perfect: 0, kills: 0 };
  temper: Temper; hall: Hall; omen: Omen; bossKind: BossKind; boss: Boss | null = null; pillars: Pillar[] = []; fires: Fire[] = []; omenT = 6;
  power: number;

  constructor(seed = 1, tier = 0, carry: Carry = firstCarry()) {
    this.seed = seed; this.tier = tier; this.r = rng(mix(seed, tier * 31 + 7)); const r = this.r;
    this.w = carry.w; this.s = stats(carry.w); this.boons = [...carry.boons]; this.revived = carry.revived;
    this.p = { x: 0, z: 4.6, a: Math.PI, hp: carry.hp, max: carry.max, st: 'idle', t: 0, c: 0, q: 0, vx: 0, vz: 0, inv: 0, flare: carry.flare, stam: this.stamMax(), hitT: 0, moving: 0, rest: 0, da: 0, saved: false, done: false, fl: false, tr: 0, ward: false, cut: [], hits: 0 };
    this.temper = TEMPERS[(r() * TEMPERS.length) | 0];
    this.hall = tier === 0 ? 'ruin' : HALLS[(r() * HALLS.length) | 0];
    this.omen = tier === 0 ? 'still' : OMENS[1 + ((r() * (OMENS.length - 1)) | 0)];
    const kinds = BOSSES.filter((k) => k !== carry.last);
    this.bossKind = tier === 0 ? 'warden' : kinds[(r() * kinds.length) | 0];
    this.power = 1 + 0.2 * tier + 0.022 * tier * tier;
    this.layout();
  }

  carry(): Carry { return { w: this.w, boons: [...this.boons], hp: Math.min(this.p.max, Math.round(this.p.hp + this.p.max * 0.4)), max: this.p.max, flare: this.p.flare, revived: this.revived, last: this.bossKind }; }
  stamMax(): number { return this.boons?.includes('feather') ? 3 : 2; }
  lightR(): number { return LIGHT_R * (this.has('oil') ? 1.35 : 1) * (this.omen === 'bright' ? 1.25 : 1); }

  layout(): void {
    const r = this.r, j = (v: number) => (r() * 2 - 1) * v;
    const pil = (p: { x: number; z: number }[]) => p.map((q, i) => ({ x: q.x, z: q.z, i, hp: this.omen === 'crumble' ? 1 : 2, r: 0.62, rot: (((r() * 4) | 0) * Math.PI) / 2 + r() * 0.2, h: 0.75 + r() * 0.35 }));
    const scatter = (n: number, min: number) => {
      const o: { x: number; z: number }[] = [];
      for (let k = 0; k < 900 && o.length < n; k += 1) {
        const p = { x: (r() * 2 - 1) * (ROOM.w - 2), z: (r() * 2 - 1) * (ROOM.d - 1.9) };
        if (o.every((q) => hyp(q.x - p.x, q.z - p.z) > min) && hyp(p.x, p.z - 4.6) > 2.6 && hyp(p.x, p.z + 4.5) > 3.2 && hyp(p.x, p.z) > 1.6) o.push(p);
      }
      return o;
    };
    const rows = (xs: number[], zs: number[], dj = 0.35) => xs.flatMap((x) => zs.map((z) => ({ x: x + j(dj), z: z + j(dj) })));
    if (this.hall === 'nave') this.pillars = pil(rows([-4.6, 4.6], [-3.6, 0, 3.4]));
    else if (this.hall === 'ring') { const o = r() * TAU, n = 5 + ((r() * 2) | 0); this.pillars = pil(Array.from({ length: n }, (_, i) => ({ x: Math.sin(o + (i / n) * TAU) * 6.2, z: Math.cos(o + (i / n) * TAU) * 3.9 })).filter((p) => hyp(p.x, p.z - 4.6) > 2.2)); }
    else if (this.hall === 'crypt') this.pillars = pil(scatter(6 + ((r() * 2) | 0), 3.4));
    else if (this.hall === 'court') this.pillars = pil(rows([-6.4, 6.4], [j(3)], 0.6));
    else if (this.hall === 'cross') this.pillars = pil([{ x: -3, z: -1.9 }, { x: 3, z: -1.9 }, { x: -3, z: 2.1 }, { x: 3, z: 2.1 }].map((p) => ({ x: p.x + j(0.5), z: p.z + j(0.4) })));
    else this.pillars = pil(scatter(4 + ((r() * 3) | 0), 4.3));
    let spots: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    if (this.hall === 'crypt') spots = r() < 0.5 ? [[-1, -1], [1, 1], [1, -1]] : [[1, -1], [-1, 1], [-1, -1]];
    this.fires = spots.map(([a, b], i) => {
      let p = { x: a * 6, z: b * 4 };
      for (let k = 0; k < 300; k += 1) {
        p = { x: a * (3.6 + r() * 4.8), z: b * (2.6 + r() * 3) };
        if (this.pillars.every((c) => hyp(c.x - p.x, c.z - p.z) > 1.7) && hyp(p.x, p.z - 4.6) > 1.8) break;
      }
      return { ...p, i, lit: true, heat: 1, r: 0.36, cd: 0 };
    });
  }

  has(b: Boon): boolean { return this.boons.includes(b); }
  emit(k: string, o: Record<string, unknown> = {}): void { this.ev.push({ k, ...o }); }
  lit(x: number, z: number): boolean { const R = this.lightR(); return this.fires.some((f) => f.lit && hyp(f.x - x, f.z - z) < R); }
  blows(): Blow[] { return MOVES[this.w.fam]; }
  blow(): Blow { const m = this.blows(); return m[Math.min(this.p.c, m.length - 1)]; }
  speed(): number { return this.s.speed * (this.has('quick') ? 1.16 : 1); }
  reach(): number { return this.s.reach * (this.has('reach') ? 1.14 : 1); }

  start(): void { if (this.phase === 'intro') { this.phase = 'fight'; this.nextWave(); } }

  nextWave(): void {
    this.wave += 1;
    const t = this.tier, horde = this.omen === 'horde' ? 1.45 : 1;
    const n = Math.round(([0, 5, 7][this.wave] + Math.min(3, (t / 3) | 0)) * horde);
    this.emit('wave', { n: this.wave });
    const w: [FoeKind, number][] = [['husk', 5], ['runner', t > 0 ? 2.2 : this.wave === 2 ? 1 : 0], ['snuffer', t > 0 ? 1.5 : 0], ['caster', t > 1 ? 1.5 : 0]];
    const count: Record<FoeKind, number> = { husk: 0, runner: 0, snuffer: 0, caster: 0 };
    const bigs = this.wave === 2 ? (this.omen === 'giants' ? 3 : 1) : this.omen === 'giants' ? 1 : 0;
    for (let i = 0; i < n; i += 1) {
      let x = this.r() * w.reduce((a, [, v]) => a + v, 0), kind: FoeKind = 'husk';
      for (const [k, v] of w) { x -= v; if (x <= 0) { kind = k; break; } }
      if (i < bigs) kind = 'husk';
      if ((kind === 'snuffer' && count.snuffer >= 2) || (kind === 'caster' && count.caster >= 2)) kind = 'husk';
      count[kind] += 1;
      this.spawn(kind, i * 0.28, undefined, undefined, i < bigs);
    }
  }

  spawn(kind: FoeKind = 'husk', delay = 0, x?: number, z?: number, big = false): void {
    if (x == null || z == null) { const s = (this.r() * 3) | 0, u = this.r() * 2 - 1; x = s === 0 ? u * 8 : s === 1 ? -9.4 : 9.4; z = s === 0 ? -6.6 : u * 5; }
    const K = FOE[kind], weak = this.omen === 'horde' ? 0.75 : 1, hp = HP.husk * K.hp * (1 + 0.13 * this.tier) * (big ? 2.4 : 1) * weak;
    this.foes.push({ id: this.id++, kind, x, z, a: 0, hp, max: hp, st: 'rise', t: -delay, big, vx: 0, vz: 0, cd: 0.4 + this.r(), spd: (big ? 2.1 : K.spd + this.r() * 0.6) + Math.min(0.8, this.tier * 0.06), hitT: 0, side: this.r() < 0.5 ? -1 : 1, aim: 0, mv: 0, born: false, did: false, bleed: 0, bleedT: 0, slow: 0 });
  }

  // ── cards ──
  makeOffer(kind: 'room' | 'spoils'): void {
    const r = this.r, luck = clamp(this.tier * 0.045 + (this.has('lucky') ? 0.3 : 0) + (kind === 'spoils' ? 0.25 : 0), 0, 1), left = BOONS.filter((b) => !this.has(b) && !(b === 'second' && this.revived));
    const boon = (): Card => ({ k: 'boon', b: left.splice((r() * left.length) | 0, 1)[0] });
    const weapon = (): Card => ({ k: 'weapon', w: rollWeapon(r, luck, Math.max(0, this.w.plus - 1 + ((r() * 3) | 0)), this.w.fam) });
    const anvil = (): Card => { const f = forge(r, this.w, luck); return { k: 'forge', w: f.w, got: f.got }; };
    this.offer = kind === 'spoils' ? [weapon(), weapon(), anvil()] : [weapon(), anvil(), left.length ? boon() : anvil()];
    if (kind === 'room' && this.tier === 0 && left.length > 1) this.offer[0] = r() < 0.5 ? this.offer[0] : boon();
    this.offerN += 1; this.phase = 'offer'; this.pt = 0; this.emit('offer', { kind });
  }

  /** take a card; -1 leaves everything (heals a little instead) */
  choose(i: number): void {
    if (this.phase !== 'offer' || !this.offer) return;
    const c = this.offer[i], p = this.p, won = this.boss?.st === 'die';
    if (!c) { p.hp = Math.min(p.max, p.hp + 30); } else if (c.k === 'boon') { this.boons.push(c.b); if (c.b === 'heart') { p.max += 35; p.hp = p.max; } } else { this.w = c.w; this.s = stats(c.w); p.c = 0; }
    this.offer = null; this.pt = 0; this.emit('chose', { c });
    if (won) { this.phase = 'done'; this.emit('cleared'); return; }
    p.hp = Math.min(p.max, p.hp + 35); this.phase = 'gate';
    for (const f of this.fires) f.lit = true;
    this.emit('gate');
  }

  summonBoss(): void {
    const k = this.bossKind, B = BOSS[k], hp = HP.boss * this.power * B.hp * (this.temper === 'heavy' ? 1.12 : 1);
    this.boss = { kind: k, x: 0, z: -5.6, a: 0, hp, max: hp, st: 'enter', t: 0, ph: 1, brk: 0, brkMax: B.brk * (1 + 0.16 * this.tier), last: '', n: 0, spd: (this.temper === 'hasty' ? 1.12 : 1) * (1 + Math.min(0.3, 0.025 * this.tier)), hitT: 0, f: 0, R: B.R, tx: 0, tz: 0, ca: 0, sa: 0, w: k === 'knight' ? rollWeapon(this.r, 0.4) : null, c: 0, cn: 0, bleed: 0, bleedT: 0, ox: 0, oz: 0, hide: false, side: 1 };
    this.phase = 'boss'; this.emit('boss', { kind: k });
  }

  collide(o: { x: number; z: number }, r: number): void {
    o.x = clamp(o.x, -ROOM.w + r, ROOM.w - r); o.z = clamp(o.z, -ROOM.d + r, ROOM.d - r);
    for (const c of this.pillars) if (c.hp > 0) this.push(o, c, r);
    for (const c of this.fires) this.push(o, c, r);
  }
  push(o: { x: number; z: number }, c: { x: number; z: number; r: number }, r: number): void {
    const dx = o.x - c.x, dz = o.z - c.z, d = hyp(dx, dz) || 0.01, m = c.r + r;
    if (d < m) { o.x = c.x + (dx / d) * m; o.z = c.z + (dz / d) * m; }
  }

  // ── blows ──
  hurt(dmg: number, x: number, z: number, src: string): boolean {
    const p = this.p;
    if (p.st === 'dead' || this.phase === 'won' || this.phase === 'done' || this.phase === 'offer') return false;
    if (p.inv > 0) {
      if (p.st === 'dash' && !p.saved) { p.saved = true; this.stats.perfect += 1; p.flare = Math.min(100, p.flare + 14); p.ward = true; if (this.has('poise')) p.stam = Math.min(this.stamMax(), p.stam + 1); this.emit('dodge', { x: p.x, z: p.z }); }
      return false;
    }
    dmg = Math.round(dmg * (this.tier ? 1 + 0.055 * this.tier : 0.82) * (this.has('stone') ? 0.78 : 1) * this.s.taken);
    p.hp -= dmg; p.inv = 0.75; p.hitT = 0.3; this.stats.hurt += 1; this.stats.taken += dmg; this.stats.combo = 0;
    const d = hyp(p.x - x, p.z - z) || 1; p.vx = ((p.x - x) / d) * 7; p.vz = ((p.z - z) / d) * 7;
    if (p.st !== 'dash') { p.st = 'hit'; p.t = 0; p.q = 0; }
    this.emit('hurt', { x: p.x, z: p.z, dmg, src });
    if (p.hp <= 0) {
      if (this.has('second') && !this.revived) { this.revived = true; p.hp = Math.round(p.max * 0.45); p.inv = 2; p.flare = 100; this.emit('revive', { x: p.x, z: p.z }); return true; }
      p.hp = 0; p.st = 'dead'; p.t = 0; this.phase = 'lost'; this.pt = 0; this.emit('lost');
    }
    return true;
  }

  strike(e: Foe | Boss, base: number, kind: 'blow' | 'big' | 'flare' | 'burn' | 'bleed' | 'extra', ang: number): void {
    const b = this.boss, boss = e === b, lit = this.lit(e.x, e.z) || kind === 'flare', p = this.p, w = this.w, s = this.s, mine = kind === 'blow' || kind === 'big';
    if (boss && b!.hide) return;
    let m = lit ? s.lit : s.dark;
    if (boss && b!.st === 'broken') m *= 1.6;
    const crit = kind !== 'bleed' && kind !== 'burn' && this.r() < s.crit + (lit && this.has('ember') ? 0.18 : 0);
    if (crit) m *= 1.7;
    if (mine || kind === 'extra') m *= s.dmg; else m *= 1 + 0.1 * w.plus;
    if (kind === 'big' && this.has('edge')) m *= 1.35;
    if (mine && p.ward && level(w, 'ward')) { m *= 1 + 0.4 * level(w, 'ward'); p.ward = false; this.emit('ward', { x: p.x, z: p.z }); }
    const quiet = kind === 'burn' || kind === 'bleed', dmg = Math.max(1, Math.round(base * m * (0.92 + this.r() * 0.16)));
    e.hp -= dmg; if (!quiet) e.hitT = 0.12;
    const S = this.stats; S.dealt += dmg; S.best = Math.max(S.best, dmg);
    if (!quiet) { S.combo += 1; S.comboT = 2.6; S.maxCombo = Math.max(S.maxCombo, S.combo); }
    if (mine) p.flare = Math.min(100, p.flare + 4.5 * s.flare * (this.has('flare') ? 1.55 : 1) * (this.omen === 'cinders' ? 1.4 : 1) * Math.min(1.7, this.blow().t / 0.47));
    this.emit('hit', { x: e.x, z: e.z, dmg, crit, lit, boss, big: kind === 'big' || crit, ang, id: boss ? 0 : (e as Foe).id, kind, px: p.x, pz: p.z, R: boss ? b!.R : 0.25 });
    if (mine) this.onHit(e, kind === 'big', ang);
    if (boss) {
      const o = b!;
      if (o.st !== 'broken' && o.st !== 'enter' && o.st !== 'roar' && o.st !== 'die') {
        const br = mine ? s.brk * (this.blow().brk ?? 1) * (kind === 'big' ? 0.75 : 0.42) : kind === 'flare' ? 0.84 : quiet ? 0.1 : 0.3;
        o.brk += (dmg * br * (o.st === 'snuff' || o.st === 'nova' ? 1.6 : 1)) / this.power * (1 + 0.16 * this.tier);
        if (o.brk >= o.brkMax) this.breakBoss();
      }
      if (o.hp <= 0 && o.st !== 'die') { o.hp = 0; o.st = 'die'; o.t = 0; o.hide = false; this.zones = []; this.waves = []; this.shots = []; for (const h of this.foes) h.hp = 0; this.phase = 'won'; this.pt = 0; this.emit('won', { x: o.x, z: o.z }); }
      return;
    }
    const h = e as Foe;
    if (!quiet) {
      const k = (kind === 'big' ? 9 : kind === 'extra' ? 3 : 5) / (h.big ? 2 : 1), pull = mine ? level(w, 'pull') : 0;
      h.vx = Math.sin(ang) * k * (pull ? -0.7 : 1); h.vz = Math.cos(ang) * k * (pull ? -0.7 : 1); if (pull) h.slow = 1.2;
      if ((!h.big || kind === 'big' || kind === 'flare') && h.st !== 'rise') { h.st = 'stun'; h.t = kind === 'flare' ? -0.9 : 0; }
    }
    if (h.hp <= 0 && h.st !== 'die') this.kill(h);
  }

  kill(h: Foe): void {
    h.st = 'die'; h.t = 0; this.stats.kills += 1; const p = this.p, d = level(this.w, 'drink');
    this.emit('kill', { x: h.x, z: h.z, big: h.big });
    const v = (d ? 2 + 2 * d : 0) + (this.has('mend') ? 3 : 0); if (v && p.st !== 'dead') p.hp = Math.min(p.max, p.hp + v);
    if (this.r() < (h.big ? 1 : 0.3)) this.orbs.push({ x: h.x, z: h.z, t: 0, v: h.big ? 25 : 12 });
  }

  // powers that answer a blow
  onHit(e: Foe | Boss, big: boolean, ang: number): void {
    const w = this.w, p = this.p, l = (k: Parameters<typeof level>[1]) => level(w, k);
    p.hits += 1;
    if (l('bleed')) { e.bleed = Math.min(5, e.bleed + 1); e.bleedT = 3; }
    if (l('drink') && e === this.boss && p.hits % 9 === 0) { p.hp = Math.min(p.max, p.hp + 1 + l('drink')); }
    if (l('ring') && p.hits % (7 - l('ring')) === 0) { this.emit('chime', { x: e.x, z: e.z }); for (const o of this.near(e.x, e.z, 3.6)) this.strike(o, 9 + 6 * l('ring'), 'extra', Math.atan2(o.x - e.x, o.z - e.z)); }
    if (l('echo') && this.r() < 0.1 * l('echo') && e.hp > 0) { this.emit('echo', { x: e.x, z: e.z }); this.strike(e, this.blow().dmg * 0.7, 'extra', ang); }
    if (big && l('cinder')) this.zones.push({ k: 'fire', own: 'p', x: e.x, z: e.z, a: 0, r: 0.9 + 0.2 * l('cinder'), arc: 0, w: 0, t: 0, life: 1.8, dmg: 3 + 3 * l('cinder'), kn: 'fire', tick: 0.2 });
  }
  near(x: number, z: number, r: number): (Foe | Boss)[] {
    const b = this.boss, o: (Foe | Boss)[] = this.foes.filter((h) => h.st !== 'die' && h.st !== 'rise' && h.hp > 0 && hyp(h.x - x, h.z - z) < r);
    if (b && b.st !== 'die' && b.st !== 'enter' && !b.hide && b.hp > 0 && hyp(b.x - x, b.z - z) < r + b.R) o.push(b);
    return o;
  }

  breakBoss(): void {
    const b = this.boss!; b.st = 'broken'; b.t = 0; b.brk = 0; b.brkMax *= 1.18; b.hide = false; this.stats.broke += 1;
    this.zones = this.zones.filter((z) => z.own !== 'boss'); this.emit('break', { x: b.x, z: b.z });
  }
  light(f: Fire): void { if (!f.lit) { f.lit = true; this.emit('light', { x: f.x, z: f.z, i: f.i }); } }
  snuff(f: Fire): void { if (f.lit) { f.lit = false; this.emit('snuffed', { x: f.x, z: f.z, i: f.i }); } }

  // ── one step ── input: mx, mz in room axes (-1..1); atk, dash, flare are presses
  step(dt: number, inp: Input = {}): Ev[] {
    this.ev = [];
    if (this.phase === 'offer' || this.phase === 'done') return this.ev;
    this.t += dt; this.pt += dt;
    if (this.phase === 'fight' || this.phase === 'boss') { this.stats.time += dt; this.omenStep(dt); }
    const S = this.stats; if (S.comboT > 0 && (S.comboT -= dt) <= 0) S.combo = 0;
    this.player(dt, inp); this.foeStep(dt); if (this.boss) this.bossStep(dt); this.zoneStep(dt); this.shotStep(dt);
    const p = this.p;
    for (const o of this.orbs) {
      o.t += dt; const d = hyp(o.x - p.x, o.z - p.z);
      if (o.t > 0.4 && d < 3.2) { o.x += ((p.x - o.x) / (d || 1)) * dt * 9; o.z += ((p.z - o.z) / (d || 1)) * dt * 9; }
      if (o.t > 0.4 && d < 0.6 && p.st !== 'dead') { o.dead = true; p.hp = Math.min(p.max, p.hp + o.v); this.emit('heal', { x: p.x, z: p.z, v: o.v }); }
    }
    this.orbs = this.orbs.filter((o) => !o.dead); this.foes = this.foes.filter((h) => !(h.st === 'die' && h.t > 1.1));
    if (this.phase === 'fight' && !this.foes.some((h) => h.st !== 'die') && this.pt > 1) {
      this.gap += dt;
      if (this.wave < 2) { if (this.gap > 0.9) { this.gap = 0; this.nextWave(); } } else if (this.gap > 1.2) { this.gap = 0; this.zones = []; this.shots = []; this.makeOffer('room'); }
    }
    if (this.phase === 'gate' && this.pt > 1.4) this.summonBoss();
    if (this.phase === 'won' && this.pt > 6.2) this.makeOffer('spoils');
    return this.ev;
  }

  // every hall below the first has one habit of its own
  omenStep(dt: number): void {
    if (this.omen === 'still' || (this.omenT -= dt) > 0) return;
    const r = this.r, p = this.p;
    if (this.omen === 'wind') { this.omenT = 11 + r() * 4; const l = this.fires.filter((f) => f.lit); if (l.length > 1) this.snuff(l[(r() * l.length) | 0]); }
    else if (this.omen === 'crumble') { this.omenT = 3.4 + r() * 2.2; for (let i = 0; i < 2; i += 1) this.zone({ k: 'circle', x: clamp(p.x + (r() * 2 - 1) * (i ? 5 : 1.6), -9, 9), z: clamp(p.z + (r() * 2 - 1) * (i ? 4 : 1.6), -6.4, 6.4), r: 1.25, life: 1.25 + i * 0.25, dmg: 13, kn: 'stone' }); }
    else if (this.omen === 'tolling') { this.omenT = 9 + r() * 3; const x = r() < 0.5 ? -ROOM.w : ROOM.w, z = r() < 0.5 ? -ROOM.d : ROOM.d; this.waves.push({ x, z, r: 0.3, v: 7.4, dmg: 11 }); this.emit('toll', { x, z, far: true }); }
    else this.omenT = 1e9;
  }

  player(dt: number, inp: Input): void {
    const p = this.p, w = this.w; p.t += dt; p.inv = Math.max(0, p.inv - dt); p.hitT = Math.max(0, p.hitT - dt);
    if (p.stam < this.stamMax()) p.stam = Math.min(this.stamMax(), p.stam + dt / 0.85);
    if (p.st === 'dead') return;
    let mx = inp.mx || 0, mz = inp.mz || 0; const ml = hyp(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    if (inp.atk) p.q = 0.28; p.q = Math.max(0, p.q - dt);
    const foes = this.near(0, 0, 99);
    if (inp.dash && p.stam >= 1 && p.st !== 'dash') { p.stam -= 1; p.st = 'dash'; p.t = 0; p.saved = false; p.cut = []; p.inv = Math.max(p.inv, 0.3); p.da = ml > 0.15 ? Math.atan2(mx, mz) : p.a; p.a = p.da; p.q = 0; p.c = 0; this.emit('dash', { x: p.x, z: p.z, a: p.da }); }
    if (inp.flare && p.flare >= 100 && p.st !== 'dash') { p.flare = 0; p.st = 'flare'; p.t = 0; p.inv = 0.7; p.fl = false; this.emit('flare', { x: p.x, z: p.z }); }
    if (p.st === 'dash') {
      const v = 14.5 * (1 - (p.t / 0.3) * 0.55); p.x += Math.sin(p.da) * v * dt; p.z += Math.cos(p.da) * v * dt;
      if (this.has('trail') && (p.tr -= dt) <= 0) { p.tr = 0.06; this.zones.push({ k: 'fire', own: 'p', x: p.x, z: p.z, a: 0, r: 0.75, arc: 0, w: 0, t: 0, life: 1.6, dmg: 5, kn: 'fire', tick: 0 }); }
      const l = level(w, 'rush'); if (l) for (const e of this.near(p.x, p.z, 1.2)) { const id = e === this.boss ? 0 : (e as Foe).id; if (!p.cut.includes(id)) { p.cut.push(id); this.strike(e, 11 * l + 4, 'extra', p.da); } }
      if (p.t > 0.28) { p.st = 'idle'; p.t = 0; }
    } else if (p.st === 'flare') {
      if (p.t > 0.3 && !p.fl) {
        p.fl = true; this.emit('flareBurst', { x: p.x, z: p.z }); this.shots = this.shots.filter((s) => s.own === 'p');
        for (const f of this.fires) if (hyp(f.x - p.x, f.z - p.z) < 7.5) this.light(f);
        for (const e of this.near(p.x, p.z, 5.2)) this.strike(e, e === this.boss ? 46 : 40, 'flare', Math.atan2(e.x - p.x, e.z - p.z));
      }
      if (p.t > 0.62) { p.st = 'idle'; p.t = 0; }
    } else if (p.st === 'hit') { if (p.t > 0.26) { p.st = 'idle'; p.t = 0; } }
    else if (p.st === 'atk') {
      const m = this.blows(), C = this.blow(), last = p.c === m.length - 1, tt = p.t * this.speed(), R = C.r * this.reach();
      if (tt < C.hit + 0.05) { p.x += Math.sin(p.a) * C.step * dt; p.z += Math.cos(p.a) * C.step * dt; }
      if (tt >= C.hit && !p.done) {
        p.done = true; let any = 0;
        for (const e of foes) {
          const br = e === this.boss ? this.boss!.R : 0.4, dx = e.x - p.x, dz = e.z - p.z, d = hyp(dx, dz);
          if (e.hp > 0 && d < R + br && (d < br + 0.9 || Math.abs(angd(Math.atan2(dx, dz), p.a)) < C.arc + (C.arc < 0.6 ? Math.min(0.3, br / Math.max(d, 0.5)) : 0))) { this.strike(e, C.dmg, last ? 'big' : 'blow', C.arc > 3 ? Math.atan2(dx, dz) : p.a); any += 1; }
        }
        for (const s of this.shots) if (s.own === 'foe' && hyp(s.x - p.x, s.z - p.z) < R + 0.3 && Math.abs(angd(Math.atan2(s.x - p.x, s.z - p.z), p.a)) < Math.max(1, C.arc)) { s.dead = true; p.flare = Math.min(100, p.flare + 5); this.emit('cutshot', { x: s.x, z: s.z }); }
        for (const f of this.fires) if (hyp(f.x - p.x, f.z - p.z) < R + 0.4) {
          const l = level(w, 'bonfire');
          if (!f.lit) this.light(f); else if (l && f.cd <= 0 && Math.abs(angd(Math.atan2(f.x - p.x, f.z - p.z), p.a)) < Math.max(0.9, C.arc)) { f.cd = 5; this.emit('bonfire', { x: f.x, z: f.z }); for (const e of this.near(f.x, f.z, 3.8)) this.strike(e, 18 + 14 * l, 'extra', Math.atan2(e.x - f.x, e.z - f.z)); }
        }
        const l = level(w, 'wave'); if (l && last) { this.shots.push({ id: this.id++, own: 'p', x: p.x + Math.sin(p.a), z: p.z + Math.cos(p.a), vx: Math.sin(p.a) * 13, vz: Math.cos(p.a) * 13, r: 0.9, dmg: 10 + 9 * l, t: 0, life: 0.75, hit: [] }); this.emit('bladewave', { x: p.x, z: p.z, a: p.a }); }
        this.emit('swing', { c: p.c, sw: C.sw, last, any, fam: w.fam });
      }
      if (tt >= C.t) { if (p.q > 0 && !last) { p.c += 1; this.beginAtk(foes, mx, mz, ml); } else { p.st = 'idle'; p.t = 0; p.rest = last ? 0.16 : 0; p.c = 0; } }
    }
    if (p.st === 'idle') {
      p.rest = Math.max(0, p.rest - dt);
      if (ml > 0.12) { const v = 5.6 * Math.min(1, ml); p.x += mx * v * dt; p.z += mz * v * dt; p.a += angd(Math.atan2(mx, mz), p.a) * Math.min(1, dt * 16); p.moving = Math.min(1, p.moving + dt * 7); } else p.moving = Math.max(0, p.moving - dt * 7);
      if (p.q > 0 && p.rest <= 0) { p.c = 0; this.beginAtk(foes, mx, mz, ml); }
    } else p.moving = 0;
    p.x += p.vx * dt; p.z += p.vz * dt; const f = Math.exp(-dt * 9); p.vx *= f; p.vz *= f;
    const b = this.boss; if (b && b.st !== 'die' && !b.hide && p.st !== 'dash') { const m = b.R + (b.kind === 'knight' ? 0.65 : b.kind === 'saint' ? 0.5 : 0.3), d = hyp(p.x - b.x, p.z - b.z) || 0.01; if (d < m) { p.x = b.x + ((p.x - b.x) / d) * m; p.z = b.z + ((p.z - b.z) / d) * m; }
      // the hound is long: its head keeps you off too, so it never swallows you from view
      if (b.kind === 'hound') { const hx = b.x + Math.sin(b.a) * 1.5, hz = b.z + Math.cos(b.a) * 1.5, q = hyp(p.x - hx, p.z - hz) || 0.01; if (q < 0.95) { p.x = hx + ((p.x - hx) / q) * 0.95; p.z = hz + ((p.z - hz) / q) * 0.95; } } }
    this.collide(p, 0.38);
  }

  beginAtk(foes: (Foe | Boss)[], mx: number, mz: number, ml: number): void {
    const p = this.p; p.st = 'atk'; p.t = 0; p.done = false; p.q = 0; let best: { x: number; z: number } | null = null, bs = 1e9; const ma = ml > 0.15 ? Math.atan2(mx, mz) : p.a, far = Math.max(4.2, this.blow().r * this.reach() + 1.2);
    for (const e of foes) { const d = hyp(e.x - p.x, e.z - p.z) - (e === this.boss ? this.boss.R : 0), da = Math.abs(angd(Math.atan2(e.x - p.x, e.z - p.z), ma)); if (d < far) { const s = d + da * (ml > 0.15 ? 1.6 : 0.7); if (s < bs) { bs = s; best = e; } } }
    if (!best) for (const f of this.fires) if (!f.lit && hyp(f.x - p.x, f.z - p.z) < 3) best = f;
    p.a = best ? Math.atan2(best.x - p.x, best.z - p.z) : ma;
  }

  bleedStep(e: Foe | Boss, dt: number): void {
    if (!e.bleed) return; const l = level(this.w, 'bleed'), was = Math.ceil(e.bleedT * 2); e.bleedT -= dt;
    if (Math.ceil(e.bleedT * 2) < was) this.strike(e, e.bleed * (0.6 + 0.6 * l), 'bleed', 0);
    if (e.bleedT <= 0) e.bleed = 0;
  }

  // ── small foes ──
  foeStep(dt: number): void {
    const p = this.p, act = this.foes.filter((h) => (h.st === 'wind' || h.st === 'lunge') && h.kind !== 'caster').length; let slots = (this.boss ? 1 : 2 + (this.tier > 5 ? 1 : 0)) - act;
    for (const h of this.foes) {
      const K = FOE[h.kind]; h.t += dt; h.hitT = Math.max(0, h.hitT - dt); h.slow = Math.max(0, h.slow - dt); h.x += h.vx * dt; h.z += h.vz * dt; const f = Math.exp(-dt * 8); h.vx *= f; h.vz *= f;
      if (h.st !== 'die' && h.st !== 'rise') this.bleedStep(h, dt);
      if (h.hp <= 0 && h.st !== 'die') this.kill(h);
      if (h.st === 'die') continue;
      const dx = p.x - h.x, dz = p.z - h.z, d = hyp(dx, dz) || 0.01, to = Math.atan2(dx, dz);
      if (h.st === 'rise') { if (h.t <= 0) { h.a = to; continue; } if (!h.born) { h.born = true; this.emit('rise', { x: h.x, z: h.z }); } if (h.t > 0.9) { h.st = 'walk'; h.t = 0; } }
      else if (h.st === 'walk') {
        h.cd -= dt; let v = h.spd * (h.slow > 0 ? 0.5 : 1), vx = dx / d, vz = dz / d, goal: Fire | null = null;
        if (h.kind === 'snuffer' && d > 1.9) { let gd = 99; for (const q of this.fires) if (q.lit) { const e = hyp(q.x - h.x, q.z - h.z); if (e < gd) { gd = e; goal = q; } } if (goal) { vx = (goal.x - h.x) / (gd || 1); vz = (goal.z - h.z) / (gd || 1); if (gd < 1.25) { h.st = 'snuff'; h.t = 0; h.aim = goal.i; h.a = Math.atan2(vx, vz); this.emit('snuffing', { x: goal.x, z: goal.z }); continue; } } }
        if (h.kind === 'caster') { if (d < 4.6) { vx = -vx; vz = -vz; } else if (d < 7.4) { const s = h.side; [vx, vz] = [vz * s, -vx * s]; v *= 0.7; } }
        else if (!goal && d < 2.6 && (slots <= 0 || h.cd > 0)) { v *= 0.55; const s = h.side; [vx, vz] = [vz * s - vx * (d < 2 ? 0.8 : 0), -vx * s - vz * (d < 2 ? 0.8 : 0)]; }
        h.a += angd(goal ? Math.atan2(vx, vz) : to, h.a) * Math.min(1, dt * 6);
        for (const o of this.foes) if (o !== h && o.st !== 'die') { const ex = h.x - o.x, ez = h.z - o.z, e = hyp(ex, ez) || 0.01; if (e < 1.1) { vx += (ex / e) * (1.1 - e) * 2.4; vz += (ez / e) * (1.1 - e) * 2.4; } }
        for (const c of this.pillars) if (c.hp > 0) { const ex = h.x - c.x, ez = h.z - c.z, e = hyp(ex, ez); if (e < 1.7) { const s = Math.sign(ex * dz - ez * dx) || 1; vx += (dz / d) * s * 0.9; vz -= (dx / d) * s * 0.9; } }
        h.x += vx * v * dt; h.z += vz * v * dt; h.mv = v;
        if (p.st !== 'dead' && h.cd <= 0) {
          if (h.kind === 'caster') { if (d < 8.5) { h.st = 'wind'; h.t = 0; h.aim = to; this.emit('wind', { x: h.x, z: h.z, id: h.id }); } }
          else if (d < (h.kind === 'runner' ? 3 : 2.3) && slots > 0) { slots -= 1; h.st = 'wind'; h.t = 0; h.aim = to; this.emit('wind', { x: h.x, z: h.z, id: h.id }); }
        }
      } else if (h.st === 'snuff') { if (h.t > 1.15) { const q = this.fires[h.aim]; if (q) this.snuff(q); h.st = 'walk'; h.t = 0; h.cd = 0.6; } }
      else if (h.st === 'wind') {
        h.aim += angd(to, h.aim) * Math.min(1, dt * 3); h.a = h.aim;
        if (h.t > (h.big ? 0.75 : K.wind) - Math.min(0.12, this.tier * 0.012)) {
          if (h.kind === 'caster') { const n = this.tier > 6 ? 3 : 1; for (let i = 0; i < n; i += 1) { const a = h.a + (i - (n - 1) / 2) * 0.32; this.shoot(h.x + Math.sin(a) * 0.6, h.z + Math.cos(a) * 0.6, a, 6.4, K.dmg); } h.st = 'walk'; h.t = 0; h.cd = 2.6 + this.r() * 1.2; h.side *= -1; }
          else { h.st = 'lunge'; h.t = 0; h.did = false; this.emit('claw', { x: h.x, z: h.z }); }
        }
      } else if (h.st === 'lunge') {
        const v = h.t < 0.16 ? (h.kind === 'runner' ? 13 : 9) : 0; h.x += Math.sin(h.a) * v * dt; h.z += Math.cos(h.a) * v * dt;
        if (!h.did && h.t > 0.05 && h.t < 0.3 && d < (h.big ? 1.75 : 1.35) && Math.abs(angd(to, h.a)) < 1) { h.did = true; this.hurt(h.big ? 17 : K.dmg, h.x, h.z, h.kind); }
        if (h.t > 0.5) { h.st = 'walk'; h.t = 0; h.cd = (h.kind === 'runner' ? 0.9 : 1.1) + this.r() * 1.3; h.side *= -1; }
      } else if (h.st === 'stun' && h.t > 0.32) { h.st = 'walk'; h.t = 0; h.cd = Math.max(h.cd, 0.35); }
      this.collide(h, h.big ? 0.5 : K.r);
    }
  }

  shoot(x: number, z: number, a: number, v: number, dmg: number, life = 3.2): void { this.shots.push({ id: this.id++, own: 'foe', x, z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, r: 0.3, dmg, t: 0, life, hit: [] }); this.emit('shoot', { x, z }); }
  shotStep(dt: number): void {
    const p = this.p;
    for (const s of this.shots) {
      s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt;
      if (s.t > s.life || Math.abs(s.x) > ROOM.w || Math.abs(s.z) > ROOM.d) s.dead = true;
      if (s.own === 'foe') {
        if (this.pillars.some((c) => c.hp > 0 && hyp(c.x - s.x, c.z - s.z) < c.r + 0.1)) { s.dead = true; this.emit('fizzle', { x: s.x, z: s.z }); }
        else if (hyp(s.x - p.x, s.z - p.z) < s.r + 0.36) { if (this.hurt(s.dmg, s.x - s.vx, s.z - s.vz, 'shot') || !p.saved) s.dead = true; }
      } else for (const e of this.near(s.x, s.z, s.r + 0.4)) { const id = e === this.boss ? 0 : (e as Foe).id; if (!s.hit.includes(id)) { s.hit.push(id); this.strike(e, s.dmg, 'extra', Math.atan2(s.vx, s.vz)); } }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  // ── wardens ──
  zone(o: Partial<Zone> & Pick<Zone, 'k' | 'x' | 'z' | 'r' | 'life' | 'kn'>): Zone { const z: Zone = { own: 'boss', a: 0, arc: 0, w: 0, t: 0, dmg: 0, tick: 0, ...o }; this.zones.push(z); return z; }
  choice(W: Record<string, number>): string {
    const b = this.boss!; W[b.last] = 0; let s = 0; for (const k in W) s += Math.max(0, W[k]); let x = this.r() * s;
    for (const k in W) { if (W[k] <= 0) continue; x -= W[k]; if (x <= 0) return k; }
    return Object.keys(W)[0];
  }
  go(s: string): void { const b = this.boss!; b.st = s; b.t = 0; b.f = 0; }

  bossStep(dt: number): void {
    const b = this.boss!, p = this.p, dx = p.x - b.x, dz = p.z - b.z, d = hyp(dx, dz) || 0.01, to = Math.atan2(dx, dz), k = b.spd * (1 + 0.1 * (b.ph - 1));
    b.hitT = Math.max(0, b.hitT - dt); if (b.st === 'die') { b.t += dt; return; }
    b.t += dt * (['broken', 'enter', 'roar'].includes(b.st) ? 1 : k); b.brk = Math.max(0, b.brk - dt * 3);
    if (this.phase !== 'boss' && b.st !== 'enter') { b.a += clamp(angd(to, b.a), -dt, dt); return; }
    this.bleedStep(b, dt); if (this.phase !== 'boss') return;
    const ph = b.hp > b.max * 0.66 ? 1 : b.hp > b.max * 0.33 ? 2 : 3;
    if (ph > b.ph && b.st !== 'broken') {
      b.ph = ph; b.hide = false; this.zones = this.zones.filter((z) => z.own !== 'boss'); this.go('roar'); this.emit('phase', { ph, x: b.x, z: b.z });
      for (const f of this.fires) if (f.lit && this.r() < 0.5) this.snuff(f);
      return;
    }
    if (b.st === 'enter') { const z = BOSS[b.kind].z; b.z = Math.min(z, -7.4 + b.t * 2.2); if (!b.f && b.t > 1.5) { b.f = 1; this.emit('roar', { x: b.x, z: b.z }); } if (b.t > 2.9) this.go('stalk'); }
    else if (b.st === 'roar') { if (!b.f && b.t > 0.5) { b.f = 1; this.emit('roar', { x: b.x, z: b.z }); this.waves.push({ x: b.x, z: b.z, r: 0.3, v: 8, dmg: 12 }); this.emit('toll', { x: b.x, z: b.z }); } if (b.t > 1.5) this.go('stalk'); }
    else if (b.st === 'broken') { if (b.t > 3.3) { this.go('roar'); b.f = 1; b.t = 0.9; } }
    else if (b.st === 'daze') { if (b.t > 1.15) this.go('stalk'); }
    else if (b.kind === 'warden') this.warden(dt, d, to, k); else if (b.kind === 'knight') this.knight(dt, d, to, k); else if (b.kind === 'saint') this.saint(dt, d, to, k); else this.hound(dt, d, to, k);
    if (b.st !== 'enter') { const m = b.R + 0.05; b.x = clamp(b.x, -ROOM.w + m, ROOM.w - m); b.z = clamp(b.z, -ROOM.d + m, ROOM.d - m); }
    if (b.st === 'stalk') for (const c of this.pillars) if (c.hp > 0) this.push(b, c, b.R - 0.15);
  }
  turn(to: number, r: number): void { const b = this.boss!; b.a += clamp(angd(to, b.a), -r, r); }
  ready(d: number, wait: number, near: number): boolean { const b = this.boss!; return b.t > (b.n ? wait : 0.4) && (d < near || b.t > 1.6); }
  /** a charge in a straight line; true when it is over. pillars stop it and crack the warden open */
  dashLine(dt: number, v: number, dmg: number, src: string, max: number): boolean {
    const b = this.boss!, p = this.p; b.x += Math.sin(b.ca) * v * dt; b.z += Math.cos(b.ca) * v * dt;
    if (b.f === 1 && hyp(p.x - b.x, p.z - b.z) < b.R + 0.7 && this.hurt(dmg, b.x - Math.sin(b.ca), b.z - Math.cos(b.ca), src)) b.f = 2;
    const c = this.pillars.find((q) => q.hp > 0 && hyp(q.x - b.x, q.z - b.z) < b.R + 0.5);
    if (c) { c.hp = 0; this.emit('pillar', { x: c.x, z: c.z, i: c.i, hp: 0 }); this.breakBoss(); b.x -= Math.sin(b.ca) * 0.4; b.z -= Math.cos(b.ca) * 0.4; return true; }
    if (Math.abs(b.x) > ROOM.w - b.R - 0.1 || Math.abs(b.z) > ROOM.d - b.R - 0.1) { this.emit('wall', { x: b.x, z: b.z }); this.go('daze'); return true; }
    return b.t > max;
  }
  darken(n: number): void { const p = this.p, b = this.boss!; for (const f of this.fires.filter((q) => q.lit).sort((a, c) => hyp(a.x - p.x, a.z - p.z) - hyp(c.x - p.x, c.z - p.z)).slice(0, n)) this.snuff(f); this.emit('snuff', { x: b.x, z: b.z }); }
  callFoes(n: number, kinds: FoeKind[]): void { const b = this.boss!; for (let i = 0; i < n; i += 1) { const a = this.r() * TAU; this.spawn(kinds[(this.r() * kinds.length) | 0], i * 0.2, clamp(b.x + Math.sin(a) * 3, -9, 9), clamp(b.z + Math.cos(a) * 3, -6.5, 6.5)); } this.emit('call', { x: b.x, z: b.z }); }

  warden(dt: number, d: number, to: number, k: number): void {
    const b = this.boss!, p = this.p, lit = this.fires.filter((f) => f.lit).length;
    switch (b.st) {
      case 'stalk': {
        this.turn(to, 2.4 * dt); const v = d > 3 ? 1.75 + 0.3 * b.ph : 0; b.x += Math.sin(b.a) * v * dt; b.z += Math.cos(b.a) * v * dt;
        if (!this.ready(d, 0.75 - 0.12 * b.ph, 6.5)) break;
        const W: Record<string, number> = { slam: d < 6 ? 3 : 1, sweep: d < 4.6 ? 3.4 : 0, toll: 2, charge: d > 4 ? 3 : 1.1, snuff: lit > 1 ? 1.5 : 0, call: b.ph > 1 && this.foes.length < 2 ? 1.3 : 0 };
        if (this.temper === 'echo') W.toll *= 1.8; if (this.temper === 'ashen') { W.call *= 2; W.snuff *= 1.4; } if (this.temper === 'heavy') W.slam *= 1.7;
        if (b.n < 1) W.toll = W.snuff = W.charge = 0;
        const m = this.choice(W); b.last = m; b.n += 1; this.go(m); this.emit('tell', { m, x: b.x, z: b.z });
        if (m === 'slam') { const m2 = Math.min(d, 4.6); b.tx = b.x + Math.sin(to) * m2; b.tz = b.z + Math.cos(to) * m2; b.a = to; this.zone({ k: 'circle', x: b.tx, z: b.tz, r: 2.35, life: 1 / k, dmg: 26, kn: 'slam' }); }
        if (m === 'sweep') { b.sa = to; b.a = to; this.zone({ k: 'cone', x: b.x, z: b.z, r: 4.9, a: to, arc: 1.75, life: 0.85 / k, dmg: 21, kn: 'sweep' }); }
        if (m === 'charge') { b.a = to; b.ca = to; this.zone({ k: 'line', x: b.x, z: b.z, a: to, w: 1.45, r: 15, life: 0.95 / k, kn: 'chargeTell' }); }
        break;
      }
      case 'slam':
        if (b.t > 1 && !b.f) { b.f = 1; this.emit('slam', { x: b.tx, z: b.tz }); this.smash(b.tx, b.tz, 2.35); if (b.ph > 1) { const n = b.ph === 3 ? 5 : 3; for (let i = 0; i < n; i += 1) this.zone({ k: 'line', x: b.tx, z: b.tz, a: b.a + (i - (n - 1) / 2) * 0.42, w: 0.5, r: 8, life: 0.62, dmg: 15, kn: 'fissure' }); } }
        if (b.t > (this.temper === 'heavy' && b.ph > 1 ? 1.9 : 1.65)) this.go('stalk'); break;
      case 'sweep': if (b.t > 0.85 && !b.f) { b.f = 1; this.emit('sweep', { x: b.x, z: b.z, a: b.sa, r: 3.6 }); } if (b.t > 1.5) this.go('stalk'); break;
      case 'toll': { const n = b.ph + (this.temper === 'echo' ? 1 : 0), gap = 0.62; if (b.t > 1.15 + b.f * gap && b.f < n) { b.f += 1; this.waves.push({ x: b.x, z: b.z, r: 0.3, v: 8.2 + b.ph * 0.4, dmg: 17 }); this.emit('toll', { x: b.x, z: b.z }); } if (b.t > 1.15 + n * gap + 0.55) this.go('stalk'); break; }
      case 'charge':
        if (b.t > 0.95) { if (!b.f) { b.f = 1; this.emit('charge', { x: b.x, z: b.z, a: b.ca }); } if (this.dashLine(dt, 13.5, 24, 'charge', 2.2) && b.st === 'charge') this.go('daze'); }
        else if (b.t < 0.5) { this.turn(to, 1.5 * dt); b.ca = b.a; const z = this.zones.find((q) => q.kn === 'chargeTell'); if (z) z.a = b.a; } break;
      case 'snuff': if (b.t > 1.7 && !b.f) { b.f = 1; this.darken(b.ph === 1 ? 1 : 2); } if (b.t > 2.2) this.go('stalk'); break;
      case 'call': if (b.t > 0.8 && !b.f) { b.f = 1; this.callFoes(b.ph, this.temper === 'ashen' ? ['husk', 'snuffer'] : ['husk', 'runner']); } if (b.t > 1.4) this.go('stalk'); break;
      default: this.go('stalk');
    }
    void p;
  }

  // the knight who let the lantern go out. fights with a weapon from the same rack as yours
  knight(dt: number, d: number, to: number, k: number): void {
    const b = this.boss!, p = this.p, m = MOVES[b.w!.fam], lit = this.fires.filter((f) => f.lit).length;
    const cut = () => { const C = m[b.c % m.length], life = (0.42 + C.hit * 0.9) / k; b.a = to; this.zone({ k: 'cone', x: b.x, z: b.z, a: b.a, r: C.r + 1, arc: Math.min(3.14, C.arc + 0.1), life, dmg: 13 + C.dmg * 0.22, kn: 'cut' }); b.t = 0; b.f = 0; b.sa = b.a; b.tx = life * k; };
    switch (b.st) {
      case 'stalk': {
        this.turn(to, 7 * dt); const v = d > 5 ? 4.2 : d > 2.4 ? 2.6 : -1.2, s = b.side * (d < 5 ? 1.9 : 0.4);
        b.x += (Math.sin(b.a) * v + Math.cos(b.a) * s) * dt; b.z += (Math.cos(b.a) * v - Math.sin(b.a) * s) * dt;
        if (!this.ready(d, 0.85 - 0.14 * b.ph, 7)) break; b.side = this.r() < 0.5 ? -1 : 1;
        const W: Record<string, number> = { combo: d < 4.4 ? 4 : 1, lunge: d > 3 ? 3.4 : 1.2, guard: d < 5 ? 1.7 : 0, fan: d > 3.4 ? 2.4 : 0.8, snuff: lit > 1 ? 1.2 : 0 };
        if (this.temper === 'echo') W.fan *= 1.8; if (this.temper === 'ashen') W.snuff *= 2; if (this.temper === 'heavy') W.guard *= 1.7; if (b.n < 1) W.guard = W.snuff = 0;
        const q = this.choice(W); b.last = q; b.n += 1; this.go(q); this.emit('tell', { m: q, x: b.x, z: b.z });
        if (q === 'combo') { b.c = 0; b.cn = Math.min(4, 1 + b.ph); cut(); }
        if (q === 'lunge') { b.ca = to; b.cn = b.ph === 3 ? 2 : 1; this.zone({ k: 'line', x: b.x, z: b.z, a: to, w: 0.85, r: 11, life: 0.62 / k, kn: 'chargeTell' }); }
        break;
      }
      case 'combo':
        if (b.t < b.tx * 0.55 && d > 2.2) { b.x += Math.sin(b.sa) * 4.6 * dt; b.z += Math.cos(b.sa) * 4.6 * dt; const z = this.zones.find((q) => q.kn === 'cut'); if (z) { z.x = b.x; z.z = b.z; } }
        if (b.t >= b.tx && !b.f) { b.f = 1; const C = m[b.c % m.length]; this.emit('sweep', { x: b.x, z: b.z, a: b.sa, r: C.r, knight: true, sw: C.sw }); }
        if (b.t > b.tx + 0.2) { b.c += 1; if (b.c < b.cn) cut(); else if (b.t > b.tx + 0.75) this.go('stalk'); else b.c -= 1; } break;
      case 'lunge':
        if (b.t > 0.62) { if (!b.f) { b.f = 1; this.emit('charge', { x: b.x, z: b.z, a: b.ca, knight: true }); } if (this.dashLine(dt, 19, 20, 'charge', 1.12) && b.st === 'lunge') { if ((b.cn -= 1) > 0) { b.t = 0.05; b.f = 0; b.ca = to; b.a = to; this.zone({ k: 'line', x: b.x, z: b.z, a: to, w: 0.85, r: 11, life: 0.56 / k, kn: 'chargeTell' }); } else this.go('rest'); } }
        else if (b.t < 0.3) { this.turn(to, 4 * dt); b.ca = b.a; const z = this.zones.find((q) => q.kn === 'chargeTell'); if (z) { z.a = b.a; } } break;
      case 'guard': // hold still: a blow from the front is answered
        this.turn(to, 3 * dt); if (b.hitT > 0.1 && !b.f && b.t > 0.35 && d < 4.4) { b.f = 1; b.t = 2; this.emit('parry', { x: b.x, z: b.z }); this.zone({ k: 'circle', x: b.x, z: b.z, r: 3.5, life: 0.42 / k, dmg: 21, kn: 'counter' }); }
        if (b.f ? b.t > 2.95 : b.t > 1.45) this.go(b.f ? 'stalk' : 'rest'); break;
      case 'fan':
        this.turn(to, 4 * dt); { const n = b.ph === 1 ? 1 : 2; if (b.t > 0.8 + b.f * 0.55 && b.f < n) { const c = 3 + b.ph + (this.temper === 'echo' ? 2 : 0); for (let i = 0; i < c; i += 1) this.shoot(b.x + Math.sin(b.a), b.z + Math.cos(b.a), b.a + (i - (c - 1) / 2) * 0.24 + (b.f ? 0.12 : 0), 8.2, 13); b.f += 1; this.emit('fan', { x: b.x, z: b.z, a: b.a }); } if (b.t > 0.8 + n * 0.55 + 0.35) this.go('stalk'); } break;
      case 'snuff': if (b.t > 1.3 && !b.f) { b.f = 1; this.darken(b.ph === 1 ? 1 : 2); } if (b.t > 1.8) this.go('stalk'); break;
      case 'rest': if (b.t > 0.95) this.go('stalk'); break;
      default: this.go('stalk');
    }
    void p;
  }

  // wax melts in the light, so she always moves to where it is dark
  saint(dt: number, d: number, to: number, k: number): void {
    const b = this.boss!, p = this.p;
    const candle = (x: number, z: number, life: number, r = 1.7) => this.zone({ k: 'circle', x: clamp(x, -9.4, 9.4), z: clamp(z, -6.6, 6.6), r, life, dmg: 17, kn: 'candle' });
    switch (b.st) {
      case 'stalk': {
        this.turn(to, 4 * dt); const v = d > 6.5 ? 2 : d < 4 ? -1.7 : 0; b.x += (Math.sin(b.a) * v + Math.cos(b.a) * b.side) * dt; b.z += (Math.cos(b.a) * v - Math.sin(b.a) * b.side) * dt;
        if (!this.ready(d, 0.95 - 0.15 * b.ph, 12)) break; b.side = this.r() < 0.5 ? -1.2 : 1.2;
        const W: Record<string, number> = { candles: 3, beam: b.n ? 2.4 : 0, blink: this.lit(b.x, b.z) ? 4 : d < 3.6 ? 3 : 1.4, drip: 2.4, call: b.ph > 1 && this.foes.length < 2 ? 1.6 : 0 };
        if (this.temper === 'echo') W.drip *= 1.8; if (this.temper === 'ashen') W.call *= 2; if (this.temper === 'heavy') W.candles *= 1.6; if (this.temper === 'hasty') W.blink *= 1.4;
        const q = this.choice(W); b.last = q; b.n += 1; this.go(q); this.emit('tell', { m: q, x: b.x, z: b.z });
        if (q === 'beam') { const n = 1 + b.ph, s = this.r() < 0.5 ? -1 : 1; for (let i = 0; i < n; i += 1) this.zone({ k: 'line', x: b.x, z: b.z, a: to + 0.7 * s + (i / n) * TAU, w: 0.38, r: 13, life: 3.7, hold: 1.1 / k, spin: -s * (0.62 + 0.08 * b.ph), dmg: 15, kn: 'beam' }); }
        break;
      }
      case 'candles': { const n = 2 + b.ph; if (b.t > 0.55 + b.f * 0.42 && b.f < n) { b.f += 1; candle(p.x, p.z, 1.05 / k); for (let i = 0; i < b.ph; i += 1) { const a = this.r() * TAU, q = 2.6 + this.r() * 2.6; candle(p.x + Math.sin(a) * q, p.z + Math.cos(a) * q, 1.15 / k, 1.5); } this.emit('candle', { x: b.x, z: b.z }); } if (b.t > 0.55 + n * 0.42 + 1) this.go('stalk'); break; }
      case 'beam': if (b.t > 1.1 && !b.f) { b.f = 1; this.emit('beam', { x: b.x, z: b.z }); } if (b.t > 3.7 * k + 0.5) this.go('stalk'); break;
      case 'drip': { this.turn(to, 4 * dt); const n = b.ph + 1; if (b.t > 0.75 + b.f * 0.6 && b.f < n) { const c = 12 + b.ph * 2; for (let i = 0; i < c; i += 1) this.shoot(b.x, b.z, to + ((i + (b.f % 2) / 2) / c) * TAU, 5.2, 12); b.f += 1; this.emit('drip', { x: b.x, z: b.z }); } if (b.t > 0.75 + n * 0.6 + 0.6) this.go('stalk'); break; }
      case 'blink':
        if (b.t > 0.5 && b.f === 0) {
          b.f = 1; b.hide = true; this.emit('vanish', { x: b.x, z: b.z }); const dark = this.fires.filter((f) => !f.lit); let g: { x: number; z: number };
          if (dark.length && this.r() < 0.6) g = dark[(this.r() * dark.length) | 0]; else { const a = p.a + Math.PI + (this.r() - 0.5); g = { x: p.x + Math.sin(a) * 2.4, z: p.z + Math.cos(a) * 2.4 }; }
          b.tx = clamp(g.x * 0.86, -9, 9); b.tz = clamp(g.z * 0.86, -6.3, 6.3); this.zone({ k: 'circle', x: b.tx, z: b.tz, r: 2.7, life: 1.15 / k, dmg: 20, kn: 'nova' });
        }
        if (b.t > 1.0 && b.f === 1) { b.f = 2; b.hide = false; b.x = b.tx; b.z = b.tz; b.a = to; this.collide(b, 0.5); this.emit('appear', { x: b.x, z: b.z }); }
        if (b.t > 1.65 && b.f === 2) { b.f = 3; this.emit('nova', { x: b.x, z: b.z }); } if (b.t > 2.5) this.go('stalk'); break;
      case 'call': if (b.t > 0.8 && !b.f) { b.f = 1; this.callFoes(1 + (b.ph > 2 ? 1 : 0), ['caster', 'snuffer', 'husk']); } if (b.t > 1.4) this.go('stalk'); break;
      default: this.go('stalk');
    }
  }

  // a dog on a broken chain. never stops moving; every leap can be led into a pillar
  hound(dt: number, d: number, to: number, k: number): void {
    const b = this.boss!, p = this.p, lit = this.fires.filter((f) => f.lit).length;
    const leap = () => { const q = Math.min(d, 8.5); b.ox = b.x; b.oz = b.z; b.a = to; b.tx = b.x + Math.sin(to) * q; b.tz = b.z + Math.cos(to) * q; b.t = 0; b.f = 0; this.zone({ k: 'circle', x: b.tx, z: b.tz, r: 1.95, life: 0.86 / k, dmg: 20, kn: 'pounce' }); };
    const rush = () => { b.a = to; b.ca = to; b.t = 0; b.f = 0; this.zone({ k: 'line', x: b.x, z: b.z, a: to, w: 1.1, r: 14, life: 0.6 / k, kn: 'chargeTell' }); };
    switch (b.st) {
      case 'stalk': {
        this.turn(to, 3.4 * dt); const v = d > 3 ? 3.4 + 0.3 * b.ph : 0.6, s = b.side * 1.8; b.x += (Math.sin(b.a) * v + Math.cos(b.a) * s) * dt; b.z += (Math.cos(b.a) * v - Math.sin(b.a) * s) * dt;
        if (!this.ready(d, 0.8 - 0.13 * b.ph, 7.5)) break; b.side = this.r() < 0.5 ? -1 : 1;
        const W: Record<string, number> = { pounce: d > 2.6 ? 3.4 : 1.4, bite: d < 3.6 ? 3.6 : 0, rush: d > 3.5 ? 2.6 : 1, whirl: d < 4.4 ? 2 : 0, howl: b.n > 1 && (lit > 1 || b.ph > 1) ? 1.5 : 0 };
        if (this.temper === 'echo') W.pounce *= 1.6; if (this.temper === 'ashen') W.howl *= 2; if (this.temper === 'heavy') W.whirl *= 1.7; if (this.temper === 'hasty') W.rush *= 1.4;
        const q = this.choice(W); b.last = q; b.n += 1; this.go(q); this.emit('tell', { m: q, x: b.x, z: b.z });
        if (q === 'pounce') { b.cn = b.ph; leap(); }
        if (q === 'rush') { b.cn = b.ph === 1 ? 1 : 2; rush(); }
        if (q === 'bite') { b.a = to; b.sa = to; this.zone({ k: 'cone', x: b.x, z: b.z, a: to, r: 3.3, arc: 0.95, life: 0.55 / k, dmg: 16, kn: 'bite' }); }
        if (q === 'whirl') this.zone({ k: 'circle', x: b.x, z: b.z, r: 4.3, life: 0.95 / k, dmg: 19, kn: 'whirl' });
        break;
      }
      case 'pounce':
        if (b.t > 0.5 && b.f < 2) { const u = clamp((b.t - 0.5) / 0.36, 0, 1); b.x = b.ox + (b.tx - b.ox) * u; b.z = b.oz + (b.tz - b.oz) * u; if (!b.f) { b.f = 1; this.emit('leap', { x: b.ox, z: b.oz }); } if (u >= 1) { b.f = 2; this.emit('slam', { x: b.tx, z: b.tz, hound: true }); this.smash(b.tx, b.tz, 1.9); } }
        if (b.t > 1.16) { if ((b.cn -= 1) > 0) leap(); else if (b.t > 1.5 || b.cn < 0) this.go('rest'); } break;
      case 'bite':
        if (b.t > 0.55 && b.f === 0) { b.f = 1; this.emit('sweep', { x: b.x, z: b.z, a: b.sa, r: 2.4, bite: true }); b.a = to; b.sa = to; if (b.ph > 1) this.zone({ k: 'cone', x: b.x, z: b.z, a: to, r: 3.6, arc: 0.95, life: 0.42 / k, dmg: 16, kn: 'bite' }); }
        if (b.t > 0.97 && b.f === 1) { b.f = 2; if (b.ph > 1) this.emit('sweep', { x: b.x, z: b.z, a: b.sa, r: 2.6, bite: true }); } if (b.t > 1.45) this.go('stalk'); break;
      case 'rush':
        if (b.t > 0.6) { if (!b.f) { b.f = 1; this.emit('charge', { x: b.x, z: b.z, a: b.ca }); } if (this.dashLine(dt, 16.5, 21, 'charge', 1.35) && b.st === 'rush') { if ((b.cn -= 1) > 0) rush(); else this.go('rest'); } }
        else if (b.t < 0.32) { this.turn(to, 2.6 * dt); b.ca = b.a; const z = this.zones.find((q) => q.kn === 'chargeTell'); if (z) z.a = b.a; } break;
      case 'whirl': if (b.t > 0.95 && !b.f) { b.f = 1; this.emit('sweep', { x: b.x, z: b.z, a: b.a, r: 3.4, whirl: true }); } if (b.t > 1.6) this.go('stalk'); break;
      case 'howl': if (b.t > 0.9 && !b.f) { b.f = 1; this.emit('roar', { x: b.x, z: b.z }); this.darken(b.ph === 1 ? 1 : 2); if (b.ph > 1) this.callFoes(b.ph - 1, ['runner']); } if (b.t > 1.6) this.go('stalk'); break;
      case 'rest': if (b.t > 0.9) this.go('stalk'); break;
      default: this.go('stalk');
    }
    void p;
  }

  // ── things on the floor ──
  smash(x: number, z: number, r: number): void { for (const c of this.pillars) if (c.hp > 0 && hyp(c.x - x, c.z - z) < r + 0.3) { c.hp -= 1; this.emit('pillar', { x: c.x, z: c.z, i: c.i, hp: c.hp }); } }
  covered(wx: number, wz: number, x: number, z: number): Pillar | undefined {
    const dx = x - wx, dz = z - wz, L = hyp(dx, dz) || 1;
    return this.pillars.find((c) => { if (c.hp <= 0) return false; const t = ((c.x - wx) * dx + (c.z - wz) * dz) / (L * L); return t > 0 && t < 1 && hyp(c.x - wx - dx * t, c.z - wz - dz * t) < c.r + 0.35; });
  }
  inZone(z: Zone, x: number, y: number, pad = 0.3): boolean {
    const dx = x - z.x, dz = y - z.z, d = hyp(dx, dz);
    if (z.k === 'circle' || z.k === 'fire') return d < z.r + pad;
    if (z.k === 'cone') return d < z.r + pad && (d < 1.6 || Math.abs(angd(Math.atan2(dx, dz), z.a)) < z.arc);
    const u = dx * Math.sin(z.a) + dz * Math.cos(z.a), v = Math.abs(dx * Math.cos(z.a) - dz * Math.sin(z.a));
    return u > -0.2 && u < z.r && v < z.w + pad;
  }
  zoneStep(dt: number): void {
    const p = this.p, b = this.boss; for (const f of this.fires) f.cd = Math.max(0, f.cd - dt);
    for (const z of [...this.zones]) {
      z.t += dt;
      if (z.own === 'p') { if ((z.tick -= dt) <= 0) { z.tick = 0.35; for (const e of this.near(z.x, z.z, z.r + 0.3)) this.strike(e, z.dmg, 'burn', 0); } if (z.t > z.life) z.dead = true; continue; }
      if (z.hold != null) { // a turning ray: harmless until it has gathered, then it burns whoever stands in it unless a pillar is between
        if (z.t > z.hold) { z.a += (z.spin ?? 0) * dt; if (this.inZone(z, p.x, p.z, 0.2) && !this.covered(z.x, z.z, p.x, p.z)) this.hurt(z.dmg, z.x, z.z, z.kn); }
        if (z.t >= z.life) z.dead = true; continue;
      }
      if (z.t >= z.life) {
        z.dead = true; const free = z.k === 'circle' && z.kn !== 'whirl';
        if (z.kn === 'stone') { this.emit('rock', { x: z.x, z: z.z }); this.smash(z.x, z.z, z.r); for (const h of this.foes) if (h.st !== 'die' && hyp(h.x - z.x, h.z - z.z) < z.r) this.strike(h, 26, 'extra', 0); }
        if (z.kn === 'candle') this.emit('burst', { x: z.x, z: z.z, r: z.r });
        if (z.dmg && this.inZone(z, p.x, p.z, 0.22)) this.hurt(z.dmg, free ? z.x : b?.x ?? z.x, free ? z.z : b?.z ?? z.z, z.kn);
        if (z.kn === 'fissure') this.emit('fissure', { x: z.x, z: z.z, a: z.a, r: z.r });
      }
    }
    this.zones = this.zones.filter((z) => !z.dead);
    for (const w of this.waves) {
      w.r += w.v * dt; const d = hyp(p.x - w.x, p.z - w.z);
      if (!w.did && Math.abs(d - w.r) < 0.45) {
        const c = this.covered(w.x, w.z, p.x, p.z);
        if (c) { w.did = true; c.hp -= 1; this.emit('pillar', { x: c.x, z: c.z, i: c.i, hp: c.hp, cover: 1 }); this.emit('cover', { x: p.x, z: p.z }); } else if (this.hurt(w.dmg, w.x, w.z, 'toll') || p.saved) w.did = true;
      }
      if (w.r > 25) w.dead = true;
    }
    this.waves = this.waves.filter((w) => !w.dead);
  }

  grade(): 'S' | 'A' | 'B' | 'C' { const s = this.stats, k = s.hurt * 7 + Math.max(0, s.time - 150) * 0.22; return k < 16 ? 'S' : k < 38 ? 'A' : k < 70 ? 'B' : 'C'; }
}
export type { Family };
