// Aim Trainer sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: steel plates on a floodlit night range, run by a shot timer.
//   hit       a supersonic crack, then the plate's ring: inharmonic steel partials. Each hit in a
//             streak rings a step higher, so a clean run climbs audibly.
//   miss      a round thudding into the sand berm behind the plates (low-passed noise, no pitch)
//   expire    a plate dropping out unshot: a short falling whoomp
//   tick      the shot timer's standby beep (countdown)
//   go        the shot timer's long start beep
//   lock      tracking mode: a steady servo hum while the reticle sits on the target
//   result    the plates ringing out together; a new best adds a rising run
//   cue       flash-dodge's own cues, voiced as a small plate at the pitch that mode asks for
// Ambience: the range at night under the round, the buzz of the floodlights over a low wind,
// on from the countdown to the result.
// One AudioContext per trainer; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface AimSfx {
  hit(streak: number): void;
  miss(): void;
  expire(): void;
  tick(): void;
  go(): void;
  setLock(on: boolean): void;
  cue(frequency: number, duration?: number): void;
  setAmbience(on: boolean): void;
  result(newBest: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Steel-plate ring pitch for the nth hit of a streak: a pentatonic climb, capped two octaves up. */
export function aimPlatePitch(streak: number): number {
  const steps = [0, 2, 4, 7, 9];
  const n = Math.max(0, Math.min(10, Math.round(streak) - 1));
  const semitones = steps[n % 5] + 12 * Math.floor(n / 5);
  return 740 * 2 ** (semitones / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createAimSfx(resolveCtor: () => Ctor | undefined = defaultCtor): AimSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let lock: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  let lockOn = false;
  let air: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  let airWanted = false;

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
        // A gentle compressor keeps a fast gridshot run from stacking into clipping.
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(comp).connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 0.6);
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

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number) => {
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.003, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const burst = (start: number, dur: number, vol: number, filterHz: number, q: number, type: BiquadFilterType, sweepTo?: number) => {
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
      // A 3 ms attack: a noise burst that starts at full level clicks on every speaker.
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.003, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.3);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A struck steel plate: inharmonic partials (a flat plate's modes run near 1, 2.1, 3.6, 5.4)
  // with the high ones dying first, so it sounds like metal and not like a synth beep.
  const plate = (start: number, f: number, vol: number, dur = 0.45) => {
    tone('sine', f, f * 0.995, start, dur, vol);
    tone('sine', f * 2.13, f * 2.12, start, dur * 0.5, vol * 0.45);
    tone('sine', f * 3.62, f * 3.6, start, dur * 0.26, vol * 0.22);
    tone('triangle', f * 5.41, f * 5.4, start, dur * 0.12, vol * 0.1);
  };

  const startLock = () => {
    const c = ensure();
    if (!c || !master || lock || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.015, c.currentTime + 0.06);
      gain.connect(master);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.connect(gain);
      // A servo whine: two detuned saws a fifth apart, filtered soft.
      const nodes = [220, 330.6].map((f, i) => {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = i === 0 ? -6 : 6;
        o.connect(lp);
        o.start();
        return o;
      });
      lock = { nodes, gain };
    } catch { /* decoration */ }
  };

  const stopLock = () => {
    if (!lock || !ctx) return;
    const l = lock;
    lock = null;
    try {
      const t = ctx.currentTime;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setValueAtTime(Math.max(0.0001, l.gain.gain.value), t);
      l.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      l.nodes.forEach((n) => n.stop(t + 0.1));
    } catch { /* decoration */ }
  };

  const startAir = () => {
    const c = ensure();
    if (!c || !master || !noise || air || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.014, c.currentTime + 1.2);
      gain.connect(master);
      // Floodlight ballast buzz, voiced on its 240 Hz and 720 Hz harmonics: the mains
      // fundamental itself is below what a phone speaker can play.
      const buzz = [240, 720].map((f, i) => {
        const o = c.createOscillator();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = f;
        const g = c.createGain();
        g.gain.value = i === 0 ? 0.25 : 0.06;
        o.connect(g).connect(gain);
        o.start();
        return o;
      });
      // Night wind: low-passed noise whose cutoff drifts with a slow LFO.
      const wind = c.createBufferSource();
      wind.buffer = noise;
      wind.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.13;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 400;
      lfo.connect(lfoGain).connect(lp.frequency);
      wind.connect(lp).connect(gain);
      wind.start();
      lfo.start();
      air = { nodes: [...buzz, wind, lfo], gain };
    } catch { /* decoration */ }
  };

  const stopAir = () => {
    if (!air || !ctx) return;
    const a = air;
    air = null;
    try {
      const t = ctx.currentTime;
      a.gain.gain.cancelScheduledValues(t);
      a.gain.gain.setValueAtTime(Math.max(0.0001, a.gain.gain.value), t);
      a.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      a.nodes.forEach((n) => n.stop(t + 0.55));
    } catch { /* decoration */ }
  };

  return {
    hit(streak) {
      // The crack: a very short high band of noise, then the plate.
      burst(0, 0.03, 0.22, 3800, 0.9, 'highpass');
      tone('sine', 150, 60, 0, 0.08, 0.16);
      plate(0.006, aimPlatePitch(streak), 0.06);
    },
    miss() {
      // A round into packed sand: a dull mid-band thump a phone speaker can actually play,
      // with only a little low body under it.
      burst(0, 0.14, 0.26, 900, 0.9, 'bandpass', 380);
      burst(0, 0.05, 0.08, 2200, 1.2, 'bandpass');
      tone('sine', 220, 120, 0, 0.1, 0.06);
    },
    expire() {
      tone('triangle', 420, 160, 0, 0.18, 0.05);
      burst(0, 0.12, 0.04, 900, 0.8, 'bandpass', 300);
    },
    tick() {
      tone('square', 2100, 2100, 0, 0.07, 0.025);
    },
    go() {
      tone('square', 2700, 2700, 0, 0.32, 0.03);
      tone('sine', 1350, 1350, 0, 0.32, 0.03);
    },
    setLock(on) {
      lockOn = on;
      if (on) startLock();
      else stopLock();
    },
    cue(frequency, duration = 0.05) {
      plate(0, Math.max(80, frequency), 0.05, Math.max(0.12, duration * 3));
    },
    setAmbience(on) {
      airWanted = on;
      if (on) startAir();
      else stopAir();
    },
    result(newBest) {
      stopLock();
      [0, 4, 7].forEach((s, i) => plate(i * 0.07, 523.25 * 2 ** (s / 12), 0.05, 0.9));
      if (newBest) [12, 16, 19, 24].forEach((s, i) => plate(0.3 + i * 0.08, 523.25 * 2 ** (s / 12), 0.04, 0.7));
    },
    setMuted(m) {
      muted = m;
      if (m) {
        stopLock();
        stopAir();
      } else {
        if (lockOn) startLock();
        if (airWanted) startAir();
      }
    },
    close() {
      stopLock();
      stopAir();
      const c = ctx;
      ctx = null;
      master = null;
      noise = null;
      try { void c?.close(); } catch { /* decoration */ }
    },
  };
}
