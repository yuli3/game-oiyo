// Sound for 마지막 종지기. Bells, stone and fire are built here from partials and filtered noise; a few CC0 recordings
// (Kenney, see THIRD_PARTY_NOTICES.md) lie on top for the bite of metal. Music comes as two loops that cross over at the boss.
type Ctor = new () => AudioContext;
export type Bed = 'calm' | 'war';
export interface BellWardenSfx {
  swing(heavy?: number): void; hit(kind?: 'flesh' | 'stone' | 'heavy'): void; dash(): void; dodge(): void; hurt(): void; heal(): void;
  growl(low?: boolean): void; die(): void; slam(): void; toll(far?: boolean): void; stone(): void; shatter(): void;
  ignite(): void; snuff(): void; flare(): void; roar(kind?: number): void; bell(): void; end(won: boolean): void; pick(): void; anvil(): void; step(heavy?: boolean): void; bolt(): void;
  setBed(b: Bed | null): void; setDuck(on: boolean): void; setMuted(m: boolean): void; load(): Promise<void>; close(): void;
}
const BASE = '/games/bell-warden/sfx/';
const TAKES = ['metal0', 'metal1', 'metal2', 'thud', 'rubble', 'step0', 'step1'] as const;
type Take = (typeof TAKES)[number];
const defaultCtor = (): Ctor | undefined => (typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as Window & { webkitAudioContext?: Ctor }).webkitAudioContext);
/** partials of a cast church bell: hum, prime, minor third, fifth, nominal and the tin above them */
const CAST: [number, number, number][] = [[0.5, 0.2, 1], [1, 0.62, 0.8], [1.19, 0.55, 0.62], [1.5, 0.3, 0.42], [2, 0.62, 0.5], [2.51, 0.26, 0.28], [3.01, 0.2, 0.2], [4.17, 0.13, 0.13], [5.43, 0.08, 0.09]];

export function createBellWardenSfx(resolveCtor: () => Ctor | undefined = defaultCtor): BellWardenSfx {
  let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null, muted = false, duck = false, want: Bed | null = null, closed = false;
  const takes: Partial<Record<Take, AudioBuffer>> = {}, beds: Partial<Record<Bed, { b: AudioBuffer; s?: AudioBufferSourceNode; g?: GainNode }>> = {}, last: Record<string, number> = {};
  const ensure = (): AudioContext | null => {
    try {
      if (closed) return null;
      if (!ctx) {
        const act = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (act && !act.hasBeenActive) return null;
        const C = resolveCtor(); if (!C) return null;
        const c = ctx = new C(); out = c.createGain(); out.gain.value = 0.9;
        const k = c.createDynamicsCompressor(); k.threshold.value = -13; k.ratio.value = 4; k.attack.value = 0.004; k.release.value = 0.16;
        const trim = c.createGain(); trim.gain.value = 0.62; out.connect(k); k.connect(trim); trim.connect(c.destination);
        const n = Math.floor(c.sampleRate * 2.2), b = noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i += 1) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch { return null; }
  };
  const soon = (k: string, gap: number): boolean => { const c = ensure(); if (!c || muted) return true; const t = c.currentTime; if (last[k] !== undefined && t - last[k] < gap) return true; last[k] = t; return false; };
  const env = (g: GainNode, t: number, a: number, d: number, v: number) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0005, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); };
  const tone = (type: OscillatorType, f0: number, f1: number, at: number, d: number, v: number, a = 0.006, lp = 0) => {
    const c = ctx, o = out; if (!c || !o || muted) return;
    try {
      const t = c.currentTime + at, q = c.createOscillator(), g = c.createGain(); q.type = type; q.frequency.setValueAtTime(f0, t); if (f1 !== f0) q.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
      env(g, t, Math.min(a, d * 0.4), d, v);
      if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(lp, t); q.connect(f); f.connect(g); } else q.connect(g);
      g.connect(o); q.start(t); q.stop(t + d + 0.03);
    } catch { /* sound is never worth stopping a fight for */ }
  };
  const air = (type: BiquadFilterType, f0: number, f1: number, at: number, d: number, v: number, q = 0.9, a = 0.006) => {
    const c = ctx, o = out; if (!c || !o || !noise || muted) return;
    try {
      const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d);
      env(g, t, Math.min(a, d * 0.6), d, v); s.connect(f); f.connect(g); g.connect(o); s.start(t, Math.random() * 0.4); s.stop(t + d + 0.03);
    } catch { /* as above */ }
  };
  const take = (k: Take, v: number, r = 1) => {
    const c = ctx, o = out, b = takes[k]; if (!c || !o || !b || muted) return;
    try { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = r * (0.94 + Math.random() * 0.12); g.gain.value = v; s.connect(g); g.connect(o); s.start(); } catch { /* as above */ }
  };
  const cast = (hz: number, v: number, d: number, at = 0, bright = 1) => { for (const [r, a, l] of CAST) { const k = r > 1.4 ? bright : 1; tone('sine', hz * r, hz * r, at, d * l, v * a * k, 0.005); if (r <= 2) tone('sine', hz * r * 1.0035, hz * r * 1.0035, at, d * l * 0.9, v * a * k * 0.5, 0.006); } air('bandpass', hz * 6, hz * 4, at, 0.09, v * 0.7 * bright, 1.2, 0.003); };
  const jit = (v: number) => v * (0.95 + Math.random() * 0.1);

  const playBed = (k: Bed) => {
    const c = ctx, o = out, b = beds[k]; if (!c || !o || !b || b.s) return;
    try { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b.b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(o); s.start(); b.s = s; b.g = g; } catch { /* as above */ }
  };
  const mixBeds = () => {
    const c = ctx; if (!c) return;
    for (const k of ['calm', 'war'] as const) { const on = want === k && !muted; if (on) playBed(k); const b = beds[k]; if (b?.g) try { b.g.gain.setTargetAtTime(on ? (k === 'war' ? 0.5 : 0.42) * (duck ? 0.4 : 1) : 0, c.currentTime, k === 'war' ? 0.7 : 1.1); } catch { /* as above */ } }
  };
  return {
    swing: (h = 0) => { if (soon('swing', 0.05)) return; const d = 0.17 + h * 0.13; air('bandpass', jit(1500 - h * 700), jit(520 - h * 190), 0, d, 0.5 + h * 0.22, 1.5, d * 0.35); air('highpass', 3800, 2600, 0.01, d * 0.7, 0.1, 0.7, d * 0.3); },
    hit: (kind = 'flesh') => {
      if (soon('hit', 0.045)) return;
      if (kind === 'flesh') { air('lowpass', jit(1500), 260, 0, 0.13, 0.95, 0.8, 0.003); tone('triangle', jit(210), 82, 0, 0.14, 0.5, 0.004); air('bandpass', 2600, 1700, 0, 0.05, 0.4, 1, 0.003); take('thud', 0.35); }
      else if (kind === 'stone') { air('bandpass', jit(3100), 1500, 0, 0.09, 0.6, 1.4, 0.003); tone('sine', jit(2140), 2090, 0, 0.24, 0.16, 0.004); tone('sine', jit(3470), 3400, 0, 0.17, 0.1, 0.004); tone('triangle', 260, 205, 0, 0.11, 0.34, 0.004); air('bandpass', 1250, 700, 0, 0.12, 0.5, 1, 0.003); take(Math.random() < 0.5 ? 'metal0' : 'metal1', 0.5); }
      else { air('bandpass', 1500, 420, 0, 0.3, 1, 0.7, 0.003); tone('triangle', jit(165), 44, 0, 0.3, 0.32, 0.004); tone('square', jit(430), 225, 0, 0.2, 0.16, 0.004, 1800); for (const f of [1320, 1985, 2790]) tone('sine', jit(f), f, 0, 0.42, 0.1, 0.004); take('metal2', 0.7, 0.86); take('thud', 0.5, 0.8); }
    },
    dash: () => { if (soon('dash', 0.1)) return; air('bandpass', 420, 1250, 0, 0.24, 0.5, 0.9, 0.07); air('lowpass', 480, 220, 0.12, 0.16, 0.42, 0.8, 0.02); },
    dodge: () => { if (soon('dodge', 0.2)) return; tone('sine', 880, 1320, 0, 0.3, 0.22, 0.03); tone('sine', 1320, 1980, 0.05, 0.42, 0.14, 0.03); air('highpass', 5200, 7000, 0, 0.3, 0.09, 0.7, 0.1); },
    hurt: () => { if (soon('hurt', 0.2)) return; tone('sawtooth', 175, 62, 0, 0.34, 0.5, 0.004, 900); air('lowpass', 1150, 240, 0, 0.24, 0.9, 0.8, 0.003); tone('triangle', 455, 210, 0.01, 0.2, 0.3, 0.005); take('thud', 0.6, 0.7); },
    heal: () => { if (soon('heal', 0.15)) return; tone('sine', 523, 523, 0, 0.42, 0.2, 0.02); tone('sine', 784, 784, 0.09, 0.5, 0.17, 0.02); tone('triangle', 1046, 1046, 0.18, 0.5, 0.08, 0.02); },
    growl: (low = false) => { if (soon('growl', low ? 0.4 : 0.16)) return; const k = low ? 0.55 : 1, d = low ? 0.8 : 0.4, v = low ? 0.62 : 0.3; for (let i = 0; i < 5; i += 1) { tone('sawtooth', jit(128 * k), 82 * k, (i * d) / 7, d / 3.2, v * 0.32, 0.03, 1500); air('bandpass', jit(760 * k), 520 * k, (i * d) / 7, d / 3.5, v * 2.4, 2, 0.03); } },
    die: () => { if (soon('die', 0.09)) return; air('bandpass', 950, 260, 0, 0.62, 0.62, 1.3, 0.03); tone('sawtooth', jit(235), 66, 0, 0.5, 0.2, 0.03, 800); air('highpass', 3000, 5200, 0.1, 0.5, 0.09, 0.7, 0.1); },
    slam: () => { if (soon('slam', 0.12)) return; tone('sine', 105, 34, 0, 0.7, 0.24, 0.004); air('bandpass', 1050, 380, 0, 0.6, 1.3, 0.6, 0.003); air('bandpass', 1900, 800, 0.03, 0.45, 0.8, 0.9, 0.01); take('rubble', 0.7, 0.8); },
    toll: (far = false) => { if (soon('toll', 0.3)) return; if (far) cast(196, 0.13, 2.4, 0, 0.5); else { cast(220, 0.24, 3, 0, 1.25); tone('sine', 82, 74, 0, 0.6, 0.12, 0.005); } },
    stone: () => { if (soon('stone', 0.07)) return; for (let i = 0; i < 4; i += 1) air('bandpass', jit(900 + i * 420), 420, i * 0.045 + Math.random() * 0.02, 0.13, 0.85 - i * 0.1, 1.2, 0.004); tone('triangle', 135, 62, 0, 0.14, 0.14, 0.004); take('rubble', 0.45, 1.2); },
    shatter: () => { if (soon('shatter', 0.4)) return; cast(262, 0.22, 1.7, 0, 1.5); air('lowpass', 2700, 170, 0, 0.55, 0.9, 0.8, 0.003); for (let i = 0; i < 8; i += 1) tone('sine', 1500 + Math.random() * 3200, 1400, 0.04 + i * 0.045, 0.13, 0.07, 0.004); take('rubble', 0.7); take('metal2', 0.6, 0.7); },
    ignite: () => { if (soon('ignite', 0.1)) return; air('bandpass', 300, 1500, 0, 0.55, 0.62, 0.8, 0.13); for (let i = 0; i < 6; i += 1) air('bandpass', 3000, 2600, 0.12 + Math.random() * 0.5, 0.025, 0.3, 0.9, 0.004); },
    snuff: () => { if (soon('snuff', 0.1)) return; air('bandpass', 2700, 340, 0, 0.75, 0.5, 0.9, 0.05); tone('sine', 215, 88, 0.05, 0.5, 0.2, 0.05); },
    flare: () => { if (soon('flare', 0.3)) return; air('lowpass', 420, 4300, 0, 0.32, 0.55, 0.8, 0.24); air('bandpass', 1900, 480, 0.3, 1.1, 1.2, 0.6, 0.01); tone('sine', 120, 38, 0.3, 0.7, 0.24, 0.006); for (const f of [392, 588, 784]) tone('triangle', f, f, 0.3, 1.2, 0.1, 0.01); },
    roar: (kind = 0) => { if (soon('roar', 0.8)) return; const k = [1, 1.5, 1.9, 0.72][kind] ?? 1; for (let i = 0; i < 9; i += 1) { tone('sawtooth', jit(96 * k), 58 * k, i * 0.1, 0.3, 0.12, 0.07, 1500); air('bandpass', jit(820 * k), 520 * k, i * 0.1, 0.28, 0.95, 1.4, 0.07); } tone('sine', 62, 40, 0, 1.2, 0.1, 0.09); if (kind === 0) cast(196, 0.07, 2, 0.1, 0.8); },
    bell: () => { if (soon('bell', 0.12)) return; cast(523, 0.13, 1.1, 0, 0.9); },
    end: (won) => { if (soon('end', 1)) return; if (won) { cast(220, 0.22, 3.8); cast(330, 0.14, 3.2, 0.55); cast(440, 0.11, 2.9, 1.1, 0.8); } else { cast(165, 0.24, 3.6, 0, 0.7); air('lowpass', 900, 130, 0, 1.6, 0.42, 0.8, 0.12); } },
    pick: () => { if (soon('pick', 0.08)) return; tone('triangle', 392, 392, 0, 0.16, 0.3, 0.005); tone('sine', 784, 784, 0.05, 0.26, 0.17, 0.006); },
    anvil: () => { if (soon('anvil', 0.2)) return; for (const at of [0, 0.23]) { for (const [f, d] of [[1174, 0.75], [1760, 0.5], [2637, 0.36], [3951, 0.22]]) tone('sine', jit(f), f, at, d, 0.15, 0.004); air('bandpass', 3700, 2100, at, 0.05, 0.6, 1, 0.003); } take('metal2', 0.45); },
    step: (heavy = false) => { if (soon('step', 0.12)) return; if (heavy) { tone('sine', 88, 42, 0, 0.3, 0.6, 0.006); air('lowpass', 750, 170, 0, 0.23, 0.6, 0.8, 0.004); take('thud', 0.3, 0.6); } else { air('bandpass', jit(1150), 560, 0, 0.07, 0.17, 1, 0.005); take(Math.random() < 0.5 ? 'step0' : 'step1', 0.16); } },
    bolt: () => { if (soon('bolt', 0.09)) return; air('bandpass', 750, 1900, 0, 0.2, 0.38, 1.6, 0.03); tone('sine', 340, 620, 0, 0.18, 0.18, 0.02); },
    setBed: (b) => { want = b; if (ensure()) mixBeds(); },
    setDuck: (on) => { duck = on; mixBeds(); },
    setMuted: (m) => { muted = m; const c = ctx; if (c && out) try { out.gain.setTargetAtTime(m ? 0.0001 : 0.9, c.currentTime, 0.04); } catch { /* as above */ } mixBeds(); },
    load: async () => {
      const c = ensure(); if (!c) return;
      const get = async (n: string) => c.decodeAudioData(await (await fetch(`${BASE}${n}.mp3`)).arrayBuffer());
      await Promise.all([...TAKES.map(async (k) => { try { takes[k] ??= await get(k); } catch { /* the built sound still plays */ } }), ...(['calm', 'war'] as const).map(async (k) => { try { if (!beds[k]) beds[k] = { b: await get(k) }; mixBeds(); } catch { /* silence is fine */ } })]);
    },
    close: () => { closed = true; const c = ctx; ctx = null; out = null; if (c && c.state !== 'closed') void c.close(); },
  };
}
