// Orbit Gardener sound (2026-12-14, indie-bar rebuild). Synthesised with Web Audio, nothing to download.
// Art direction "midnight greenhouse: night glass, wrought iron and a grow-lamp sun" — glass taps, soil, shears,
// iron and water drops under the hum of the lamp.
//   select   a planet is picked: a fingertip on a glass pane
//   plant    a flower goes in: a soft pop of soil and a little rising bloom
//   prune    a flower comes off: two quick snips of garden shears
//   deny     a tap that cannot be played: a dull tick on the iron frame
//   launch   the garden is set turning: a breath of air rising past the glass
//   pass     two planets slip past each other: a falling whoosh, near and gone
//   clear    the harvest: glass chimes climbing, then dew sparkling
//   collide  two planets meet: a thud with breaking glass
//   wither   a planet runs dry: a slow reed sinking
//   scorch   a planet strays too near the lamp: a crackling sizzle
// Ambience: the grow lamp's low hum, warm air and a drop of condensation now and then, only while a garden turns.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface OrbitGardenerSfx {
  select(): void;
  plant(): void;
  prune(): void;
  deny(): void;
  launch(): void;
  pass(): void;
  clear(): void;
  collide(): void;
  wither(): void;
  scorch(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createOrbitGardenerSfx(resolveCtor: () => Ctor | undefined = defaultCtor): OrbitGardenerSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let lamp: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = 'bandpass', sweepTo?: number) => {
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
      // A 3 ms attack: a noise burst that starts at full level clicks on phone speakers (sfx audit).
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.003, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A struck glass: a clear partial with a faint inharmonic ring above it.
  const glass = (start: number, f: number, vol: number, dur = 0.6) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.92, f * 2.92, start, dur * 0.3, vol * 0.3);
  };

  const drip = () => {
    if (!lamp) return;
    // A drop of condensation falling from the glass roof onto a leaf.
    tone('sine', 1500, 1050, 0, 0.09, 0.012);
    lamp.timer = setTimeout(drip, 2300);
  };

  const startLamp = () => {
    const c = ensure();
    if (!c || !master || !noise || lamp || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 900;
      lp.Q.value = 0.6;
      air.connect(lp).connect(gain);
      air.start();
      const hum = c.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 246.94;
      const humGain = c.createGain();
      humGain.gain.value = 0.05;
      hum.connect(humGain).connect(gain);
      hum.start();
      const fifth = c.createOscillator();
      fifth.type = 'sine';
      fifth.frequency.value = 369.99;
      const fifthGain = c.createGain();
      fifthGain.gain.value = 0.025;
      fifth.connect(fifthGain).connect(gain);
      fifth.start();
      lamp = { nodes: [air, hum, fifth], gain, timer: null };
      lamp.timer = setTimeout(drip, 1200);
    } catch { /* decoration */ }
  };

  const stopLamp = () => {
    if (!lamp || !ctx) return;
    const h = lamp;
    lamp = null;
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
      glass(0, 1760, 0.07, 0.22);
      hiss(0, 0.02, 0.05, 5200, 2);
    },
    plant() {
      // Soil giving way, then the bud opening upward.
      hiss(0, 0.07, 0.3, 700, 1.2, 'bandpass', 420);
      tone('sine', 392, 784, 0.04, 0.16, 0.12, 0.01);
      tone('triangle', 784, 988, 0.12, 0.1, 0.04);
    },
    prune() {
      hiss(0, 0.05, 0.6, 3400, 2.2);
      hiss(0.08, 0.05, 0.55, 2900, 2.2);
      tone('triangle', 1900, 1600, 0.08, 0.05, 0.06);
    },
    deny() {
      tone('triangle', 520, 440, 0, 0.06, 0.15);
      hiss(0, 0.03, 0.08, 1400, 2);
    },
    launch() {
      hiss(0, 0.55, 0.16, 400, 1, 'bandpass', 2600);
      tone('sine', 220, 440, 0.05, 0.5, 0.06, 0.08);
      tone('sine', 330, 660, 0.12, 0.42, 0.035, 0.06);
    },
    pass() {
      // A doppler slide: near, then gone.
      hiss(0, 0.38, 0.14, 2600, 1.4, 'bandpass', 700);
      tone('sine', 880, 560, 0, 0.36, 0.05, 0.05);
    },
    clear() {
      [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => glass(i * 0.12, f, 0.045, 1));
      for (let i = 0; i < 7; i += 1) hiss(0.6 + i * 0.07, 0.05, 0.03, 3000 + i * 350, 1.6);
    },
    collide() {
      tone('triangle', 260, 110, 0, 0.35, 0.16, 0.004);
      hiss(0, 0.18, 0.3, 900, 0.8, 'bandpass', 300);
      for (let i = 0; i < 5; i += 1) hiss(0.04 + i * 0.05, 0.08, 0.08, 3400 + i * 500, 2.5);
    },
    wither() {
      tone('sawtooth', 440, 220, 0, 0.9, 0.035, 0.03);
      tone('sine', 466.16, 233.08, 0.05, 0.85, 0.04, 0.03);
    },
    scorch() {
      hiss(0, 0.6, 0.12, 2600, 0.9, 'bandpass', 1800);
      for (let i = 0; i < 6; i += 1) hiss(0.03 + i * 0.08, 0.03, 0.16, 1500 + (i % 3) * 700, 3);
      tone('sine', 300, 200, 0, 0.45, 0.08, 0.02);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startLamp();
      else stopLamp();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopLamp();
      else if (ambienceWanted) startLamp();
    },
    close() {
      stopLamp();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
