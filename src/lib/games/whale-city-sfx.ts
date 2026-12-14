// City on a Whale sound (2026-12-14, indie-bar rebuild). Synthesised with Web Audio, nothing to download.
// Art direction "Sea-glass and whale-hide at dusk": glass clinks, wet timber, rope, a whale's voice and the surf.
//   select   a building is picked up: a small clink of sea glass
//   move     it slides across the whale's hide: a wet timber scrape and a soft set-down knock
//   brace    ropes pulled tight and a mallet on a post
//   soothe   a low hum the whale answers with a rising call
//   undo     the last action pulled back: a short whoosh in reverse and a tick
//   deny     a tap that cannot be played: a dull, muted knock
//   wave     the wave washes over the back: a swelling wash of water
//   crash    a building takes a hit: a timber crack over splashing water
//   breath   the whale breathes: the hiss of the blowhole rising and settling
//   start    set sail: two horn notes going up
//   fail     the village is lost: a whale's falling moan under bubbles
//   clear    harbour reached: harbour bells climbing, then glints
// Ambience: surf against the whale's flank, only while a voyage is under way.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface WhaleCitySfx {
  select(): void;
  move(): void;
  brace(): void;
  soothe(): void;
  undo(): void;
  deny(): void;
  wave(): void;
  crash(): void;
  breath(): void;
  start(): void;
  fail(): void;
  clear(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createWhaleCitySfx(resolveCtor: () => Ctor | undefined = defaultCtor): WhaleCitySfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let surf: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // No sound before the player has touched the page: browsers block it, and opening an
        // AudioContext during load costs main-thread time on slow phones.
        const activation = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 0.8);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.004) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + start;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = 'bandpass', sweepTo?: number, attack = 0.003) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(filterHz, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      f.Q.value = q;
      const g = c.createGain();
      // A soft attack: a noise burst that starts at full level clicks on phone speakers (sfx audit).
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.2);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A small harbour bell: a clear fundamental with a faint inharmonic shimmer.
  const bell = (start: number, f: number, vol: number, dur = 0.6) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.35, vol * 0.25);
  };

  const swell = () => {
    if (!surf) return;
    // One wave folding against the whale's flank: a slow wash of water noise.
    hiss(0, 1.6, 0.018, 700, 0.6, 'bandpass', 420, 0.5);
    surf.timer = setTimeout(swell, 2300);
  };

  const startSurf = () => {
    const c = ensure();
    if (!c || !master || !noise || surf || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      air.connect(lp).connect(gain);
      air.start();
      surf = { nodes: [air], gain, timer: null };
      swell();
    } catch { /* decoration */ }
  };

  const stopSurf = () => {
    if (!surf || !ctx) return;
    const h = surf;
    surf = null;
    if (h.timer) clearTimeout(h.timer);
    try {
      h.gain.gain.cancelScheduledValues(ctx.currentTime);
      h.gain.gain.setValueAtTime(Math.max(0.0001, h.gain.gain.value), ctx.currentTime);
      h.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      h.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    select() {
      tone('sine', 1760, 1760, 0, 0.09, 0.09);
      tone('sine', 2637, 2637, 0.01, 0.06, 0.04);
      hiss(0, 0.03, 0.05, 5200, 2);
    },
    move() {
      hiss(0, 0.22, 0.2, 900, 1.4, 'bandpass', 1800);
      tone('triangle', 330, 260, 0.2, 0.08, 0.12);
    },
    brace() {
      // The rope creaks tight (a rising, rough band), then the mallet lands on the post.
      hiss(0, 0.14, 0.12, 700, 6, 'bandpass', 1500, 0.02);
      tone('triangle', 440, 300, 0.13, 0.09, 0.16);
      hiss(0.13, 0.04, 0.16, 2400, 1.2);
    },
    soothe() {
      tone('sine', 392, 392, 0, 0.5, 0.06, 0.08);
      tone('sine', 523.25, 659.25, 0.18, 0.5, 0.05, 0.08);
      tone('sine', 784, 988, 0.22, 0.38, 0.015, 0.08);
    },
    undo() {
      hiss(0, 0.16, 0.14, 3200, 1.2, 'bandpass', 900, 0.1);
      tone('sine', 980, 980, 0.15, 0.04, 0.08);
    },
    deny() {
      tone('triangle', 520, 470, 0, 0.06, 0.16);
      hiss(0, 0.03, 0.06, 1500, 2);
    },
    wave() {
      hiss(0, 0.62, 0.22, 500, 0.8, 'bandpass', 1700, 0.18);
      hiss(0.3, 0.4, 0.12, 2600, 0.9, 'bandpass', 1200, 0.05);
    },
    crash() {
      tone('triangle', 300, 150, 0, 0.16, 0.2);
      hiss(0, 0.12, 0.3, 1800, 1.1);
      hiss(0.06, 0.32, 0.14, 1100, 0.8, 'bandpass', 600, 0.02);
    },
    breath() {
      // The blowhole opens with a soft thump of air, hisses up and settles.
      tone('sine', 300, 220, 0, 0.22, 0.05, 0.02);
      hiss(0, 0.3, 0.18, 1800, 0.6, 'bandpass', 4200, 0.1);
      hiss(0.26, 0.34, 0.08, 2400, 0.8, 'bandpass', 900, 0.04);
    },
    start() {
      tone('sawtooth', 392, 392, 0, 0.22, 0.04, 0.03);
      tone('sine', 392, 392, 0, 0.22, 0.06, 0.03);
      tone('sawtooth', 587.33, 587.33, 0.2, 0.36, 0.04, 0.03);
      tone('sine', 587.33, 587.33, 0.2, 0.36, 0.06, 0.03);
    },
    fail() {
      tone('sine', 466.16, 233.08, 0, 1.1, 0.08, 0.05);
      tone('sine', 699.24, 349.62, 0.05, 0.9, 0.025, 0.05);
      for (let i = 0; i < 6; i += 1) tone('sine', 900 + i * 140, 1500 + i * 160, 0.3 + i * 0.11, 0.05, 0.03);
    },
    clear() {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => bell(i * 0.12, f, 0.05, 1));
      for (let i = 0; i < 7; i += 1) hiss(0.6 + i * 0.07, 0.05, 0.03, 3000 + i * 300, 1.5);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startSurf();
      else stopSurf();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopSurf();
      else if (ambienceWanted) startSurf();
    },
    close() {
      stopSurf();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
