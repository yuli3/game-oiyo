// Echo Shift sound (2026-12-14, indie-bar rebuild). Synthesised with Web Audio, nothing to download.
// Art direction "sonar vault: wet basalt and phosphor teal" — wet stone underfoot, sonar pings, crystal and glass.
//   step     a footstep on wet basalt: a soft, damp scuff
//   bump     you feel a wall: a dull knock on stone
//   soft     a soft pulse: one clear sonar ping
//   loud     a loud pulse: a wide sweep that rings through the whole vault
//   echo     the ping comes back off a hunter: a thin return, higher when the hunter is near
//   relic    the relic is in your hands: two crystal notes and a shimmer
//   heard    a hunter heard you: a low, rising growl of metal
//   glass    glass cracks under your foot: a bright splintering snap
//   near     a hunter is right beside you: a double heartbeat thump
//   deny     a tap that cannot be played: a dry tick
//   start    a floor opens: the vault door's hum sliding down
//   fail     you are caught or the time runs out: a heavy stone thud that sinks
//   clear    you escape: a phosphor arpeggio rising into a shimmer
// Ambience: slow water drips into a dark pool over a faint low hum, only while a run is in play.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface EchoShiftSfx {
  step(): void;
  bump(): void;
  soft(): void;
  loud(): void;
  /** `near` 0..1: 1 when the hunter is beside you. `pan` -1..1: left to right. */
  echo(near: number, pan: number): void;
  relic(): void;
  heard(): void;
  glass(): void;
  near(): void;
  deny(): void;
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

export function createEchoShiftSfx(resolveCtor: () => Ctor | undefined = defaultCtor): EchoShiftSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let pool: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null; k: number } | null = null;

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

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.004, pan = 0) => {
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
      let out: AudioNode = o.connect(g);
      if (pan !== 0 && typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        out = out.connect(p);
      }
      out.connect(master);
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

  const drip = () => {
    if (!pool) return;
    // One drop into the pool: a short falling plink, never twice the same.
    const f = 900 + (pool.k * 337) % 700;
    pool.k += 1;
    tone('sine', f, f * 0.55, 0, 0.16, 0.012, 0.004);
    pool.timer = setTimeout(drip, 900 + ((pool.k * 613) % 1300));
  };

  const startPool = () => {
    const c = ensure();
    if (!c || !master || !noise || pool || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 700;
      bp.Q.value = 0.6;
      air.connect(bp).connect(gain);
      air.start();
      const hum = c.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 220;
      const humGain = c.createGain();
      humGain.gain.value = 0.05;
      hum.connect(humGain).connect(gain);
      hum.start();
      pool = { nodes: [air, hum], gain, timer: null, k: 0 };
      pool.timer = setTimeout(drip, 600);
    } catch { /* decoration */ }
  };

  const stopPool = () => {
    if (!pool || !ctx) return;
    const p = pool;
    pool = null;
    if (p.timer) clearTimeout(p.timer);
    try {
      p.gain.gain.cancelScheduledValues(ctx.currentTime);
      p.gain.gain.setValueAtTime(Math.max(0.0001, p.gain.gain.value), ctx.currentTime);
      p.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      p.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    step() {
      hiss(0, 0.09, 0.4, 1000, 0.9, 'bandpass', 600);
      hiss(0.03, 0.05, 0.14, 3200, 2);
    },
    bump() {
      tone('sine', 300, 200, 0, 0.12, 0.18);
      hiss(0, 0.05, 0.16, 1400, 1.4);
    },
    soft() {
      tone('sine', 1320, 1240, 0, 0.42, 0.11, 0.003);
      tone('sine', 2640, 2480, 0, 0.12, 0.03, 0.003);
    },
    loud() {
      tone('sine', 520, 1560, 0, 0.5, 0.1, 0.01);
      tone('triangle', 780, 2340, 0.02, 0.6, 0.05, 0.01);
      hiss(0, 0.5, 0.06, 1800, 1.2, 'bandpass', 5200);
    },
    echo(near, pan) {
      const f = 1800 + Math.max(0, Math.min(1, near)) * 1400;
      tone('triangle', f, f * 0.97, 0, 0.16, 0.06, 0.004, pan);
      tone('sine', f * 1.5, f * 1.45, 0.07, 0.1, 0.025, 0.004, pan);
    },
    relic() {
      tone('sine', 1567.98, 1567.98, 0, 0.6, 0.06);
      tone('sine', 2093, 2093, 0.12, 0.7, 0.06);
      for (let i = 0; i < 6; i += 1) hiss(0.2 + i * 0.07, 0.05, 0.03, 5200 + i * 300, 3);
    },
    heard() {
      tone('sawtooth', 260, 440, 0, 0.42, 0.06, 0.02);
      tone('sawtooth', 268, 456, 0, 0.42, 0.05, 0.02);
      hiss(0, 0.36, 0.05, 700, 2, 'bandpass', 1400);
    },
    glass() {
      hiss(0, 0.05, 0.3, 4800, 3);
      hiss(0.04, 0.08, 0.16, 6200, 4);
      tone('square', 2900, 2300, 0.01, 0.07, 0.03);
      hiss(0.1, 0.12, 0.06, 3600, 2);
    },
    near() {
      tone('sine', 330, 250, 0, 0.12, 0.2, 0.006);
      tone('sine', 330, 250, 0.2, 0.12, 0.15, 0.006);
      hiss(0, 0.05, 0.05, 900, 1);
    },
    deny() {
      tone('triangle', 900, 760, 0, 0.05, 0.12);
      hiss(0, 0.025, 0.08, 2600, 2);
    },
    start() {
      tone('sawtooth', 440, 247, 0, 0.55, 0.035, 0.03);
      tone('sine', 880, 494, 0, 0.55, 0.05, 0.03);
      hiss(0.4, 0.1, 0.08, 1100, 1);
    },
    fail() {
      tone('sine', 300, 140, 0, 1, 0.12, 0.006);
      tone('triangle', 450, 210, 0, 0.8, 0.06, 0.006);
      hiss(0, 0.3, 0.12, 600, 0.8, 'bandpass', 250);
    },
    clear() {
      [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
        tone('sine', f, f, i * 0.1, 0.8, 0.05);
        tone('sine', f * 2, f * 2, i * 0.1, 0.3, 0.012);
      });
      for (let i = 0; i < 8; i += 1) hiss(0.5 + i * 0.06, 0.05, 0.03, 4200 + i * 250, 2.5);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startPool();
      else stopPool();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopPool();
      else if (ambienceWanted) startPool();
    },
    close() {
      stopPool();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
