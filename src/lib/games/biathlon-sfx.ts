// Biathlon sound (2026-12-28). Synthesised with Web Audio, nothing to download.
//   stroke   a ski edge biting packed snow, then sliding out; harder strokes are brighter
//   heart    the double thump you hear in your own ears; the page calls it at the real heart rate
//   hit      a .22 crack, then the steel plate falling over white
//   miss     the same crack, then a dull thud in the snow bank
//   arrive   the rifle coming off the back: two wooden clicks
//   leave    the crowd's cowbells as you ski off
//   finish   bells and a rising run for a win, a short falling pair for a loss
// Ambience: wind over open snow, stronger in the windy chapters.
// Sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface BiathlonSfx {
  stroke(force: number): void;
  heart(level: number): void;
  hit(nth: number): void;
  miss(): void;
  arrive(): void;
  leave(): void;
  finish(won: boolean): void;
  select(): void;
  setAmbience(on: boolean, wind?: number): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createBiathlonSfx(resolveCtor: () => Ctor | undefined = defaultCtor): BiathlonSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let air: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  let airWanted = false;
  let airWind = 0;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // Browsers block sound before the first touch, and opening an AudioContext during load costs time on slow phones.
        const activation = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(comp).connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 1.2);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === "suspended") void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.004) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + start, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const burst = (start: number, dur: number, vol: number, hz: number, q: number, type: BiquadFilterType, sweepTo?: number, attack = 0.003) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noise;
      f.type = type;
      f.frequency.setValueAtTime(hz, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const crack = () => {
    burst(0, 0.035, 0.24, 3400, 0.8, "highpass");
    burst(0.004, 0.2, 0.1, 1200, 0.7, "bandpass", 420);
    tone("sine", 190, 80, 0, 0.07, 0.12);
  };
  // A cowbell is two square-ish partials a rough fifth apart, dying fast.
  const cowbell = (start: number, f: number, vol: number) => {
    tone("triangle", f, f * 0.995, start, 0.22, vol);
    tone("triangle", f * 1.48, f * 1.47, start, 0.16, vol * 0.7);
    tone("sine", f * 2.7, f * 2.69, start, 0.07, vol * 0.3);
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
  const startAir = () => {
    const c = ensure();
    if (!c || !master || !noise || air || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.03 + 0.03 * airWind, c.currentTime + 1.2);
      gain.connect(master);
      const wind = c.createBufferSource(), band = c.createBiquadFilter(), lfo = c.createOscillator(), depth = c.createGain();
      wind.buffer = noise;
      wind.loop = true;
      band.type = "bandpass";
      band.frequency.value = 520;
      band.Q.value = 0.9;
      lfo.frequency.value = 0.17;
      depth.gain.value = 160 + 160 * airWind;
      lfo.connect(depth).connect(band.frequency);
      wind.connect(band).connect(gain);
      wind.start();
      lfo.start();
      air = { nodes: [wind, lfo], gain };
    } catch { /* decoration */ }
  };

  return {
    stroke(force) {
      const k = Math.max(0, Math.min(1, force));
      burst(0, 0.26, 0.07 + 0.05 * k, 1500 + 900 * k, 0.8, "bandpass", 700, 0.05);
      burst(0.01, 0.05, 0.05, 3200, 1, "bandpass");
    },
    heart(level) {
      const k = Math.max(0, Math.min(1, level));
      // Phone speakers start near 200 Hz, so the thump is voiced above that, with only a little body under it.
      tone("sine", 160, 90, 0, 0.11, 0.05 + 0.04 * k, 0.012);
      tone("triangle", 430, 250, 0, 0.09, 0.1 + 0.14 * k, 0.012);
      burst(0, 0.07, 0.05 + 0.05 * k, 480, 1.2, "bandpass", 260, 0.012);
      tone("sine", 140, 84, 0.13, 0.1, 0.03 + 0.03 * k, 0.012);
      tone("triangle", 360, 230, 0.13, 0.08, 0.07 + 0.09 * k, 0.012);
    },
    hit(nth) {
      crack();
      const f = 880 * 2 ** ([0, 2, 4, 7, 12][Math.max(0, Math.min(4, nth))] / 12);
      tone("sine", f, f * 0.996, 0.1, 0.4, 0.07);
      tone("sine", f * 2.13, f * 2.12, 0.1, 0.2, 0.035);
      tone("sine", f * 3.62, f * 3.6, 0.1, 0.1, 0.016);
    },
    miss() {
      crack();
      burst(0.1, 0.16, 0.2, 620, 0.8, "bandpass", 300);
      tone("triangle", 260, 170, 0.12, 0.22, 0.06);
    },
    arrive() {
      burst(0, 0.05, 0.16, 1700, 2, "bandpass");
      tone("triangle", 420, 300, 0, 0.05, 0.07);
      burst(0.14, 0.05, 0.18, 2300, 2, "bandpass");
      tone("triangle", 560, 380, 0.14, 0.05, 0.08);
    },
    leave() {
      [0, 0.12, 0.2, 0.34, 0.42].forEach((t, i) => cowbell(t, i % 2 ? 660 : 560, 0.045));
    },
    finish(won) {
      if (won) {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          tone("triangle", f, f, i * 0.11, 0.5, 0.08);
          tone("sine", f * 2, f * 2, i * 0.11, 0.3, 0.03);
        });
        [0.5, 0.6, 0.72, 0.8, 0.92, 1.0].forEach((t, i) => cowbell(t, i % 2 ? 660 : 560, 0.035));
      } else {
        tone("triangle", 440, 415, 0, 0.32, 0.08);
        tone("triangle", 349.23, 311, 0.28, 0.5, 0.08);
      }
    },
    select() {
      burst(0, 0.04, 0.12, 2000, 2.5, "bandpass");
      tone("triangle", 620, 540, 0, 0.06, 0.06);
    },
    setAmbience(on, wind = 0) {
      if (air && Math.abs(wind - airWind) > 0.2) stopAir();
      airWanted = on;
      airWind = wind;
      if (on) startAir();
      else stopAir();
    },
    setMuted(m) {
      muted = m;
      if (m) stopAir();
      else if (airWanted) startAir();
    },
    close() {
      stopAir();
      const c = ctx;
      ctx = null;
      master = null;
      noise = null;
      try { void c?.close(); } catch { /* decoration */ }
    },
  };
}
