// One-Room Spaceship sound (2026-12-14, indie-bar rebuild). Synthesised with Web Audio, nothing to download.
// Art direction "olive enamel cabin with brass fittings": brass toggles, relays, a two-tone klaxon and the hum of a
// small ship's air plant.
//   station  the captain throws a brass toggle at a station: a short clunk with a metal tick
//   launch   the engine lights: a rising roar of air and a climbing tone
//   alarm    an incident is announced: a two-tone klaxon, twice
//   tick     an alarm's last beats: a dry relay click on the cabin clock
//   fix      the captain answers an alarm in time: a wrench knock and two bright chimes
//   miss     an alarm nobody answered: a hull bang and a sour drop
//   deny     a station that cannot be taken: a dull buzzer
//   fail     the ship is lost: the power plant winds down with a falling hiss
//   clear    home in the window: a climbing chime and a soft rush of air
// Ambience: the air plant's hum and a vent that breathes every few seconds, only while the ship is flying.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface ShipSfx {
  station(): void;
  launch(): void;
  alarm(): void;
  tick(): void;
  fix(): void;
  miss(): void;
  deny(): void;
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

export function createShipSfx(resolveCtor: () => Ctor | undefined = defaultCtor): ShipSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let plant: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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

  // A small brass chime: a clear fundamental with a faint inharmonic shimmer.
  const chime = (start: number, f: number, vol: number, dur = 0.5) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.3, vol * 0.22);
  };

  const breathe = () => {
    if (!plant) return;
    // The vent: a slow sigh of filtered air.
    hiss(0, 1.3, 0.016, 700, 0.8, 'bandpass', 480);
    plant.timer = setTimeout(breathe, 2600);
  };

  const startPlant = () => {
    const c = ensure();
    if (!c || !master || !noise || plant || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2);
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
      hum.type = 'triangle';
      hum.frequency.value = 240;
      const humGain = c.createGain();
      humGain.gain.value = 0.05;
      hum.connect(humGain).connect(gain);
      hum.start();
      plant = { nodes: [air, hum], gain, timer: null };
      breathe();
    } catch { /* decoration */ }
  };

  const stopPlant = () => {
    if (!plant || !ctx) return;
    const p = plant;
    plant = null;
    if (p.timer) clearTimeout(p.timer);
    try {
      p.gain.gain.cancelScheduledValues(ctx.currentTime);
      p.gain.gain.setValueAtTime(Math.max(0.0001, p.gain.gain.value), ctx.currentTime);
      p.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      p.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    station() {
      tone('triangle', 420, 300, 0, 0.08, 0.16);
      hiss(0, 0.03, 0.12, 3200, 2);
      tone('sine', 1250, 1250, 0.05, 0.04, 0.05);
    },
    launch() {
      hiss(0, 0.6, 0.14, 300, 0.9, 'bandpass', 1700);
      tone('triangle', 220, 440, 0.05, 0.55, 0.06, 0.05);
    },
    alarm() {
      // Two-tone klaxon, high then low, twice.
      [880, 659.25, 880, 659.25].forEach((f, i) => tone('triangle', f, f, i * 0.14, 0.13, 0.07, 0.01));
    },
    tick() {
      tone('square', 1600, 1500, 0, 0.05, 0.12);
      hiss(0, 0.03, 0.1, 4200, 2);
    },
    fix() {
      tone('triangle', 520, 380, 0, 0.07, 0.12);
      hiss(0, 0.04, 0.1, 2400, 1.5);
      chime(0.08, 1046.5, 0.06, 0.45);
      chime(0.2, 1568, 0.05, 0.5);
    },
    miss() {
      // A hull bang, then a sour drop.
      hiss(0, 0.22, 0.3, 700, 0.7, 'lowpass', 300);
      tone('sawtooth', 330, 196, 0.04, 0.45, 0.05, 0.01);
      tone('sawtooth', 349.23, 185, 0.04, 0.45, 0.04, 0.01);
    },
    deny() {
      tone('square', 240, 230, 0, 0.12, 0.04, 0.006);
      hiss(0, 0.03, 0.06, 1800, 2);
    },
    fail() {
      // The power plant winds down.
      tone('sawtooth', 440, 110, 0, 1.2, 0.05, 0.01);
      tone('triangle', 660, 160, 0.05, 1.1, 0.04, 0.01);
      hiss(0, 1.1, 0.08, 1800, 0.8, 'bandpass', 300);
    },
    clear() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => chime(i * 0.1, f, 0.045, 0.8));
      hiss(0.45, 0.7, 0.05, 900, 0.7, 'bandpass', 2600);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startPlant();
      else stopPlant();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopPlant();
      else if (ambienceWanted) startPlant();
    },
    close() {
      stopPlant();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
