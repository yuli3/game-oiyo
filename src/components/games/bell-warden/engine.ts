// Runs one descent: fixed 120 Hz rules, the picture on every frame, input, sound and the bars. React only decides which panel is open.
import type { BellCopy } from '../../../lib/games/bell-warden/copy/ko';
import type { BellWardenSfx } from '../../../lib/games/bell-warden-sfx';
import { BELLS, BOSSES, Sim, type Ev, type Input } from '../../../lib/games/bell-warden/sim';
import { bellScore, partScore, type Run } from '../../../lib/games/bell-warden/save';
import { bellLine, fill } from '../../../lib/games/bell-warden/text';
import type { Weapon } from '../../../lib/games/bell-warden/weapons';
import { loadBoss, loadCore } from './assets';
import { View, type Assets } from './view';

export interface Ending { won: boolean; run: Run; left: number | null; sim: Sim }
export interface Hooks { offer(sim: Sim): void; hold(w: Weapon): void; bell(run: Run): void; end(e: Ending): void; pause(): void; broken(): void; buzz(k: 'hurt' | 'break' | 'big'): void }
type Act = 'atk' | 'dash' | 'flare';
const MOVE: Record<string, 'u' | 'd' | 'l' | 'r'> = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
const DO: Record<string, Act> = { KeyJ: 'atk', KeyZ: 'atk', Space: 'dash', KeyK: 'dash', ShiftLeft: 'dash', KeyL: 'flare', KeyX: 'flare' };
const H = 1 / 120;

export class Engine {
  sim: Sim | null = null; run: Run | null = null; live = false; paused = false;
  private A: Assets | null = null; private view: View | null = null; private raf = 0; private last = 0; private acc = 0; private dpr = 1; private n = 0; private sum = 0; private cuts = 0; private still = 0; private endAt = 0; private wait = false; private dead = false;
  private el: Record<string, HTMLElement> = {}; private txt: Record<string, string> = {}; private nx: CanvasRenderingContext2D; private nk = 1; private capT = 0; private ghost = 1; private hinted = false; private off: (() => void)[] = [];
  private key: Record<string, boolean> = {}; private press: Partial<Record<Act, boolean>> = {}; private holding = false; private joy = { id: -1, x: 0, y: 0, mx: 0, mz: 0 };
  /** a test may drive the knight instead of the keyboard */
  pilot: ((s: Sim) => Input) | null = null;

  constructor(private root: HTMLElement, private canvas: HTMLCanvasElement, private nums: HTMLCanvasElement, private c: BellCopy, private sfx: BellWardenSfx, private hooks: Hooks, private touch: boolean) {
    for (const e of root.querySelectorAll<HTMLElement>('[data-b]')) this.el[e.dataset.b!] = e;
    this.nx = nums.getContext('2d')!; this.dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.25 : 1.5);
    this.listen();
  }

  async open(calm: boolean, progress: (k: number) => void): Promise<void> {
    if (this.view) return;
    const A = this.A ??= await loadCore(progress); if (this.dead) return;
    this.view = new View(this.canvas, A, { low: this.touch, calm }); this.view.tx = this.c.nums; this.size();
  }
  setCalm(v: boolean): void { if (this.view) this.view.calm = v; }

  /** walk down to a bell; the warden waiting there is fetched while the first ashes rise */
  start(run: Run): void {
    if (!this.view || !this.A) return;
    this.run = run; const s = this.sim = new Sim(run.seed, run.tier, run.carry); this.view.load(s); this.ghost = 1; this.hinted = run.tier > 0; this.acc = 0; this.wait = false; this.endAt = 0;
    void loadBoss(this.A, s.bossKind).then(() => { for (const k of BOSSES) void loadBoss(this.A!, k).catch(() => {}); }, () => {});
    this.sfx.setBed('calm'); this.sfx.setDuck(false); s.start(); this.live = true; this.paused = false; this.hooks.hold(run.carry.w);
    const [o, od] = this.c.omens[s.omen]; if (o) this.caption(`${bellLine(this.c.bell, run.tier + 1)} · ${o}`, od, 3.4); else this.caption(bellLine(this.c.bell, run.tier + 1), this.c.halls[s.hall], 2.6);
    this.go();
  }
  choose(i: number): void {
    const s = this.sim, v = this.view; if (!s?.offer || !v) return; const c = s.offer[i]; s.choose(i); if (c && c.k !== 'boon') { this.hooks.hold(c.w); if (c.k === 'forge') this.sfx.anvil(); else this.sfx.pick(); } else this.sfx.pick();
    for (const e of [...s.ev]) this.on(e); this.sfx.setDuck(false); this.go();
  }
  pause(on: boolean): void { this.paused = on; this.sfx.setDuck(on); this.clear(); if (!on) this.go(); }
  stop(): void { this.live = false; cancelAnimationFrame(this.raf); this.raf = 0; this.sfx.setBed(null); this.caption('', '', 0); }
  dispose(): void { this.dead = true; this.stop(); for (const f of this.off) f(); this.view?.dispose(); this.view = null; }

  // ── time ──
  private go(): void { this.still = 0; if (this.raf || !this.live) return; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  private loop = (t: number): void => {
    this.raf = 0; if (!this.live || !this.view) return; const dt = Math.min(0.05, Math.max(0.001, (t - this.last) / 1000)); this.last = t;
    // resizing clears the canvas, so quality only ever goes down, before a frame is drawn, and a few times at most: going up and down again showed as black blinks
    this.n += 1; this.sum += dt; if (this.n === 90) { if (this.sum / this.n > 0.024 && this.dpr > 0.75 && this.cuts < 4) { this.cuts += 1; this.dpr = Math.max(0.75, this.dpr * 0.85); this.size(); } this.n = 0; this.sum = 0; }
    this.tick(dt);
    // nothing moves behind an open panel, so after a moment the frame is left standing
    if (this.paused || this.sim?.offer) this.still += dt; if (this.still < 0.4) this.raf = requestAnimationFrame(this.loop);
  };
  tick(dt: number): void {
    const s = this.sim, v = this.view; if (!s || !v) return; let sd = 0;
    if (!this.paused) {
      if (s.phase === 'gate' && s.pt > 1.1 && !this.A!.boss[s.bossKind]) { if (!this.wait) { this.wait = true; void loadBoss(this.A!, s.bossKind).then(() => { this.wait = false; }, () => { this.wait = false; }); } }
      else { sd = v.time(dt); this.acc += sd; let i = this.input(s); while (this.acc >= H) { this.acc -= H; for (const e of s.step(H, i)) this.on(e); i = { mx: i.mx, mz: i.mz }; } }
      if (this.endAt && (this.endAt -= dt) <= 0) { this.endAt = 0; this.lost(s); }
    }
    if (this.capT > 0 && (this.capT -= dt) <= 0) this.el.cap.dataset.on = '0';
    v.frame(s, dt, sd); if (v.foot) { v.foot = false; this.sfx.step(); } if (v.bossStep) { v.bossStep = false; this.sfx.step(s.bossKind !== 'knight'); }
    this.bars(s); v.drawNums(this.nx, this.paused ? 0 : dt, this.nk);
  }

  // ── what happened ──
  private on(e: Ev): void {
    const s = this.sim!, x = this.sfx; this.view!.react(s, e);
    switch (e.k) {
      case 'swing': x.swing(e.last ? 1.4 : ['great', 'axe', 'mace', 'scythe'].includes(e.fam) ? 0.9 : 0); break;
      case 'hit': if (e.kind === 'burn' || e.kind === 'bleed') break; x.hit(e.big ? 'heavy' : e.boss && s.bossKind !== 'hound' ? 'stone' : 'flesh'); if (e.big) this.hooks.buzz('big'); break;
      case 'dash': x.dash(); break; case 'dodge': x.dodge(); break; case 'hurt': x.hurt(); this.hooks.buzz('hurt'); break; case 'heal': case 'revive': x.heal(); break;
      case 'wind': case 'rise': x.growl(); break; case 'kill': x.die(); break; case 'chime': x.bell(); break; case 'parry': x.bell(); break; case 'shoot': case 'bladewave': x.bolt(); break; case 'burst': case 'bonfire': x.ignite(); break;
      case 'slam': x.slam(); break; case 'sweep': x.swing(1.6); break; case 'toll': case 'nova': x.toll(!!e.far); break; case 'charge': case 'howl': x.growl(true); break; case 'beam': x.flare(); break; case 'vanish': x.snuff(); break;
      case 'wall': case 'pillar': case 'rock': case 'fissure': x.stone(); break; case 'break': x.shatter(); this.hooks.buzz('break'); break; case 'light': x.ignite(); break; case 'snuffed': x.snuff(); break; case 'flareBurst': x.flare(); break;
      case 'roar': case 'phase': x.roar(BOSSES.indexOf(s.bossKind)); break;
      case 'wave': if (e.n > 1 || s.tier === 0) this.caption(this.c.waves[e.n - 1], '', 2); break;
      case 'offer': x.setDuck(true); this.clear(); window.setTimeout(() => { if (!this.dead && this.sim === s && s.offer) this.hooks.offer(s); }, 420); break;
      case 'gate': x.setBed('war'); x.toll(); break;
      case 'boss': { const [a, b] = this.c.temper[s.temper]; this.caption(this.c.boss[s.bossKind], `${a} · ${b}`, 3); break; }
      case 'won': x.setBed('calm'); x.end(true); this.hooks.buzz('break'); break;
      case 'cleared': this.cleared(s); break;
      case 'lost': x.setBed(null); x.end(false); this.clear(); this.endAt = 2.3; break;
    }
  }
  private add(s: Sim, score: number, bells: number): Run {
    const r = this.run!, t = r.tot, q = s.stats;
    return { ...r, tot: { score: t.score + score, bells: t.bells + bells, time: t.time + q.time, kills: t.kills + q.kills, hurt: t.hurt + q.hurt, best: Math.max(t.best, q.best), perfect: t.perfect + q.perfect } };
  }
  private cleared(s: Sim): void {
    const r = this.add(s, bellScore(s.tier, s.stats.hurt, s.stats.time), 1), next: Run = { ...r, tier: s.tier + 1, carry: s.carry() }; this.run = next; this.hooks.bell(next);
    if (next.tier === BELLS) { this.live = false; this.hooks.end({ won: true, run: next, left: null, sim: s }); return; }
    this.start(next);
  }
  private lost(s: Sim): void { const b = s.boss, left = b ? Math.max(0, b.hp / b.max) : null; this.live = false; this.sfx.setBed('calm'); this.hooks.end({ won: false, run: this.add(s, partScore(s.tier, s.wave, left), 0), left, sim: s }); }

  // ── bars ──
  private put(k: string, v: string): void { if (this.txt[k] !== v) { this.txt[k] = v; if (this.el[k]) this.el[k].textContent = v; } }
  private flag(k: string, n: string, v: boolean): void { const e = this.el[k]; if (e && e.dataset[n] !== (v ? '1' : '0')) e.dataset[n] = v ? '1' : '0'; }
  private fillBar(k: string, v: number): void { const e = this.el[k], q = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`; if (e && this.txt[`_${k}`] !== q) { this.txt[`_${k}`] = q; e.style.transform = q; } }
  caption(a: string, b: string, s: number): void { this.put('capA', a); this.put('capB', b); this.flag('cap', 'on', s > 0); this.capT = s; }
  private bars(s: Sim): void {
    const p = s.p, b = s.boss, full = p.flare >= 100; this.fillBar('hp', p.hp / p.max); this.put('hpN', String(Math.max(0, p.hp))); this.fillBar('lan', p.flare / 100); this.flag('lanBox', 'full', full); this.fillBar('sta', p.stam / s.stamMax());
    if (this.touch) { this.flag('bFlare', 'full', full); this.el.bFlare?.style.setProperty('--k', (p.flare / 100).toFixed(3)); this.el.bDash?.style.setProperty('--k', Math.min(1, p.stam / s.stamMax()).toFixed(3)); }
    if (full && !this.hinted && s.phase === 'fight') { this.hinted = true; this.caption(this.c.ready, this.c.burst[this.touch ? 1 : 0], 2.6); }
    const on = !!b && b.st !== 'enter' && s.phase !== 'done'; this.flag('boss', 'on', on); if (this.view) this.view.numTop = on ? this.el.boss.offsetTop + this.el.boss.offsetHeight + 6 : 0;
    if (b) { const v = Math.max(0, b.hp / b.max), lit = s.lit(b.x, b.z); this.ghost += (v - this.ghost) * 0.045; this.fillBar('bHp', v); this.fillBar('bGhost', this.ghost); this.fillBar('bBrk', b.st === 'broken' ? 1 - b.t / 3.3 : b.brk / b.brkMax); this.flag('boss', 'broken', b.st === 'broken'); this.flag('boss', 'lit', lit); this.put('bName', this.c.boss[b.kind]); this.put('bLit', lit ? this.c.lit : this.c.dark); }
    const n = s.stats.combo; this.flag('combo', 'on', n > 2); if (n > 2) this.put('comboN', String(n)); this.put('bell', bellLine(this.c.bell, s.tier + 1));
  }

  // ── hands ──
  private clear(): void { this.key = {}; this.press = {}; this.holding = false; this.joy.id = -1; this.joy.mx = this.joy.mz = 0; this.flag('joy', 'on', false); }
  private input(s: Sim): Input {
    if (this.pilot) return this.pilot(s); const k = this.key, p = this.press, j = this.joy; this.press = {};
    return { mx: (k.r ? 1 : 0) - (k.l ? 1 : 0) + j.mx, mz: (k.d ? 1 : 0) - (k.u ? 1 : 0) + j.mz, atk: p.atk || this.holding, dash: p.dash, flare: p.flare };
  }
  private get playing(): boolean { return this.live && !this.paused && !this.sim?.offer; }
  private bind<K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions): void { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); }
  private listen(): void {
    this.bind(window, 'keydown', (e) => { if (!this.playing || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); this.hooks.pause(); return; } if (MOVE[e.code]) this.key[MOVE[e.code]] = true; else if (DO[e.code]) { if (!e.repeat) { this.press[DO[e.code]] = true; if (DO[e.code] === 'atk') this.holding = true; } } else return; e.preventDefault(); });
    this.bind(window, 'keyup', (e) => { if (MOVE[e.code]) this.key[MOVE[e.code]] = false; else if (DO[e.code] === 'atk') this.holding = false; });
    this.bind(window, 'blur', () => this.clear()); this.bind(window, 'resize', () => this.size());
    const vis = () => { if (document.hidden && this.playing) this.hooks.pause(); }; document.addEventListener('visibilitychange', vis); this.off.push(() => document.removeEventListener('visibilitychange', vis));
    const ro = new ResizeObserver(() => this.size()); ro.observe(this.root); this.off.push(() => ro.disconnect());
    const lost = (e: Event) => { e.preventDefault(); if (!this.dead) this.hooks.broken(); }; this.canvas.addEventListener('webglcontextlost', lost); this.off.push(() => this.canvas.removeEventListener('webglcontextlost', lost));
    const cv = this.canvas, j = this.joy, knob = this.el.knob;
    this.bind(cv, 'contextmenu', (e) => e.preventDefault());
    this.bind(cv, 'pointerdown', (e) => {
      if (!this.playing) return;
      if (e.pointerType === 'mouse' && !this.touch) { if (e.button === 2) this.press.dash = true; else { this.press.atk = true; this.holding = true; } return; }
      if (j.id !== -1) return; const b = this.root.getBoundingClientRect(); j.id = e.pointerId; j.x = e.clientX; j.y = e.clientY; j.mx = j.mz = 0; this.el.joy.style.transform = `translate(${e.clientX - b.left}px,${e.clientY - b.top}px)`; if (knob) knob.style.transform = ''; this.flag('joy', 'on', true); cv.setPointerCapture?.(e.pointerId);
    });
    this.bind(window, 'pointermove', (e) => { if (e.pointerId !== j.id) return; let x = e.clientX - j.x, y = e.clientY - j.y; const d = Math.hypot(x, y), m = 46; if (d > m) { x *= m / d; y *= m / d; } const off = Math.hypot(x, y) < 6; j.mx = off ? 0 : x / m; j.mz = off ? 0 : y / m; if (knob) knob.style.transform = `translate(${x}px,${y}px)`; });
    const up = (e: PointerEvent) => { if (e.pointerId === j.id) { j.id = -1; j.mx = j.mz = 0; this.flag('joy', 'on', false); } if (e.pointerType === 'mouse') this.holding = false; }; this.bind(window, 'pointerup', up); this.bind(window, 'pointercancel', up);
    for (const [k, a] of [['bAtk', 'atk'], ['bDash', 'dash'], ['bFlare', 'flare']] as const) { const b = this.el[k]; if (!b) continue; this.bind(b, 'pointerdown', (e) => { e.preventDefault(); if (!this.playing) return; this.press[a] = true; if (a === 'atk') this.holding = true; }); for (const q of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.bind(b, q, () => { if (a === 'atk') this.holding = false; }); }
  }
  size(): void { const w = this.root.clientWidth, h = this.root.clientHeight; if (!w || !h) return; const k = Math.min(2, window.devicePixelRatio || 1); if (this.nk !== k || this.nums.width !== Math.round(w * k) || this.nums.height !== Math.round(h * k)) { this.nk = k; this.nums.width = Math.round(w * k); this.nums.height = Math.round(h * k); } this.view?.size(w, h, this.dpr); if (this.live && !this.raf) this.go(); }
}
