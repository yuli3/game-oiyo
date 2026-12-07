// Spatial Memory sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: "a night planetarium" — glass beacons hung in a dark dome around the player.
//   show      a beacon lights during playback: a glass bell, its pitch set by which beacon it is
//   rotate    the dome turns: a soft air sweep
//   correct   a right pick: a crisp glass tick that climbs with each step of the round
//   wrong     a wrong pick: two detuned reeds beating against each other over a dull knock
//   clear     a round cleared: three bells climbing
//   streak    a streak milestone: a rising shimmer of air and a high sweep
//   over      the run ends: a falling pair, low and soft
//   best      a new best: a bright chord with sparkles
// Ambience: the dome itself, filtered air and a faint two-note drone, only while a round is in play.
// One AudioContext per game; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface SpatialMemorySfx {
  show(marker: number): void;
  rotate(): void;
  correct(step: number): void;
  wrong(): void;
  clear(): void;
  streak(): void;
  over(): void;
  best(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Bell pitch for a beacon: a pentatonic ladder across two octaves, so neighbours sound apart. */
export function spatialBeaconPitch(marker: number): number {
  const steps = [0, 2, 4, 7, 9];
  const n = Math.max(0, Math.floor(marker)) % 10;
  return 440 * 2 ** ((steps[n % 5] + 12 * Math.floor(n / 5)) / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createSpatialMemorySfx(resolveCtor: () => Ctor | undefined = defaultCtor): SpatialMemorySfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let dome: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;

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
      // A short attack: a noise burst that starts at full level clicks on phone speakers (sfx audit).
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A glass bell: a clear fundamental with two faint inharmonic partials.
  const bell = (start: number, f: number, vol: number, dur = 0.5) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.45, vol * 0.3);
    tone('sine', f * 5.4, f * 5.4, start, dur * 0.2, vol * 0.12);
  };

  const startDome = () => {
    const c = ensure();
    if (!c || !master || !noise || dome || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.7;
      air.connect(bp).connect(gain);
      air.start();
      const nodes: AudioScheduledSourceNode[] = [air];
      // A soft open fifth (E4 and B4): the dome's own tone, never loud enough to hide a beacon.
      for (const f of [329.63, 493.88]) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const og = c.createGain();
        og.gain.value = 0.06;
        o.connect(og).connect(gain);
        o.start();
        nodes.push(o);
      }
      dome = { nodes, gain };
    } catch { /* decoration */ }
  };

  const stopDome = () => {
    if (!dome || !ctx) return;
    const d = dome;
    dome = null;
    try {
      d.gain.gain.cancelScheduledValues(ctx.currentTime);
      d.gain.gain.setValueAtTime(Math.max(0.0001, d.gain.gain.value), ctx.currentTime);
      d.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      d.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    show(marker) {
      bell(0, spatialBeaconPitch(marker), 0.06, 0.45);
      hiss(0, 0.04, 0.03, 5000, 2);
    },
    rotate() {
      hiss(0, 0.2, 0.32, 600, 0.8, 'bandpass', 2400, 0.05);
    },
    correct(step) {
      const f = 1600 * 2 ** (Math.min(11, Math.max(0, step)) / 24);
      tone('triangle', f, f * 0.98, 0, 0.07, 0.1);
      hiss(0, 0.02, 0.2, 6000, 3);
    },
    wrong() {
      tone('sawtooth', 233.08, 220, 0, 0.32, 0.035);
      tone('sawtooth', 246.94, 233.08, 0, 0.32, 0.035);
      tone('sine', 220, 150, 0, 0.15, 0.04);
      hiss(0, 0.05, 0.08, 900, 1.2);
    },
    clear() {
      [659.25, 830.61, 987.77].forEach((f, i) => bell(i * 0.09, f, 0.045, 0.6));
    },
    streak() {
      hiss(0, 0.5, 0.07, 1500, 1.4, 'bandpass', 7000, 0.08);
      tone('sine', 1200, 2400, 0.05, 0.45, 0.03, 0.05);
    },
    over() {
      // A falling fourth (E4 to B3) with a quiet octave-down body, so it stays low but carries on a phone.
      tone('triangle', 329.63, 311.13, 0, 0.4, 0.05);
      tone('sine', 164.81, 164.81, 0, 0.3, 0.012);
      tone('triangle', 246.94, 233.08, 0.28, 0.7, 0.05);
      tone('sine', 123.47, 123.47, 0.28, 0.5, 0.012);
    },
    best() {
      [523.25, 659.25, 783.99].forEach((f) => tone('triangle', f, f, 0, 1, 0.03, 0.01));
      tone('triangle', 1046.5, 1046.5, 0.18, 1.1, 0.035, 0.01);
      for (let i = 0; i < 6; i += 1) bell(0.3 + i * 0.08, 1567.98 + i * 220, 0.015, 0.25);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startDome();
      else stopDome();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopDome();
      else if (ambienceWanted) startDome();
    },
    close() {
      stopDome();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
