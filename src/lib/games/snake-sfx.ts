// Snake sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: "a moonlit pixel garden" — wet grass, crisp apples and a little 8-bit marimba.
//   turn     a grass flick: the head brushes the blades as it turns (quiet, it plays a lot)
//   eat      an apple bite: two quick crunches and a wooden pluck that climbs with the apples eaten
//   streak   apples eaten close together: a marimba double stop that climbs with the combo
//   offer    an augment draft opens: a rising shimmer that ends on a bell
//   pick     an augment chosen: a soft thump under a bright major chord
//   warn     danger one step ahead (a wall or the body): two thin alarm blips
//   death    a pixel crash: a falling square tone over a dusty burst
//   best     a new personal best in this run: a quick three-note square arpeggio with sparkle
//   clear    the daily goal reached: a marimba fanfare that climbs an octave, then dew sparkles
// Ambience: the garden at night, a soft breeze with far crickets, only while the snake moves.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface SnakeSfx {
  turn(): void;
  eat(apples: number): void;
  streak(combo: number): void;
  offer(): void;
  pick(): void;
  warn(): void;
  death(): void;
  best(): void;
  clear(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

const PENTATONIC = [0, 2, 4, 7, 9];

/** Pluck pitch for the n-th apple of a run (1-based): a pentatonic climb, two octaves at most. */
export function snakeEatPitch(apples: number): number {
  const n = Math.max(0, Math.min(9, Math.round(apples) - 1));
  return 392 * 2 ** ((PENTATONIC[n % 5] + 12 * Math.floor(n / 5)) / 12);
}

/** Root pitch of the streak cue for a combo count (3+): climbs a pentatonic step per apple. */
export function snakeStreakPitch(combo: number): number {
  const n = Math.max(0, Math.min(9, Math.round(combo) - 3));
  return 523.25 * 2 ** ((PENTATONIC[n % 5] + 12 * Math.floor(n / 5)) / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createSnakeSfx(resolveCtor: () => Ctor | undefined = defaultCtor): SnakeSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let garden: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, dest?: AudioNode) => {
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.004, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(dest ?? master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = 'bandpass', sweepTo?: number, dest?: AudioNode) => {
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
      s.connect(f).connect(g).connect(dest ?? master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A small wooden bar: a fundamental with the marimba's 4th partial, which dies fast.
  const marimba = (start: number, f: number, vol: number, dur = 0.35) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 3.93, f * 3.93, start, dur * 0.25, vol * 0.35);
  };

  const chirp = () => {
    if (!garden) return;
    // A far cricket: three quick pulses near 4.4 kHz, under the breeze.
    for (let i = 0; i < 3; i += 1) tone('sine', 4400, 4300, i * 0.045, 0.03, 0.05, garden.gain);
    garden.timer = setTimeout(chirp, 900);
  };

  const startGarden = () => {
    const c = ensure();
    if (!c || !master || !noise || garden || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.06, c.currentTime + 2);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 700;
      bp.Q.value = 0.6;
      const airGain = c.createGain();
      airGain.gain.value = 0.25;
      air.connect(bp).connect(airGain).connect(gain);
      air.start();
      garden = { nodes: [air], gain, timer: null };
      chirp();
    } catch { /* decoration */ }
  };

  const stopGarden = () => {
    if (!garden || !ctx) return;
    const r = garden;
    garden = null;
    if (r.timer) clearTimeout(r.timer);
    try {
      r.gain.gain.cancelScheduledValues(ctx.currentTime);
      r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), ctx.currentTime);
      r.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      r.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    turn() {
      hiss(0, 0.035, 0.3, 3200, 1.4, 'bandpass', 2200);
      tone('sine', 880, 660, 0, 0.03, 0.05);
    },
    eat(apples) {
      hiss(0, 0.045, 0.32, 1900, 1.3);
      hiss(0.05, 0.05, 0.26, 2700, 1.3);
      tone('triangle', snakeEatPitch(apples), snakeEatPitch(apples) * 1.02, 0.01, 0.14, 0.1);
    },
    streak(combo) {
      const f = snakeStreakPitch(combo);
      marimba(0, f, 0.08);
      marimba(0.07, f * 1.5, 0.08);
      tone('square', f * 2, f * 2, 0.07, 0.05, 0.015);
    },
    offer() {
      tone('sine', 420, 1680, 0, 0.38, 0.06);
      tone('sine', 630, 2520, 0.03, 0.35, 0.025);
      marimba(0.36, 1567.98, 0.05, 0.5);
    },
    pick() {
      tone('triangle', 200, 120, 0, 0.09, 0.12);
      hiss(0, 0.03, 0.12, 900, 1.2);
      [523.25, 659.25, 783.99].forEach((f) => tone('sine', f, f, 0.02, 0.3, 0.045));
    },
    warn() {
      tone('triangle', 1320, 1320, 0, 0.05, 0.1);
      tone('triangle', 1320, 1320, 0.09, 0.05, 0.1);
    },
    death() {
      tone('square', 330, 55, 0, 0.45, 0.05);
      tone('sine', 160, 60, 0, 0.3, 0.06);
      hiss(0, 0.32, 0.35, 1400, 0.8, 'bandpass', 500);
    },
    best() {
      [1046.5, 1318.51, 1567.98].forEach((f, i) => tone('square', f, f, i * 0.07, 0.09, 0.045));
      for (let i = 0; i < 5; i += 1) hiss(0.2 + i * 0.04, 0.03, 0.05, 5000 + i * 400, 3);
    },
    clear() {
      [783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => marimba(i * 0.11, f, 0.07, 0.4));
      [1046.5, 1318.51, 1567.98, 2093].forEach((f) => marimba(0.5, f, 0.035, 0.9));
      for (let i = 0; i < 8; i += 1) hiss(0.7 + i * 0.06, 0.04, 0.04, 3000 + i * 300, 2);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startGarden();
      else stopGarden();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopGarden();
      else if (ambienceWanted) startGarden();
    },
    close() {
      stopGarden();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
