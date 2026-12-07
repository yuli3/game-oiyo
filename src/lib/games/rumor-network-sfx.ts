// Rumor Network sound (2026-12-08, indie-bar rebuild). Synthesised with Web Audio, nothing to download.
// Art direction "lantern night at the harbor: indigo dusk paper and brass" — paper notes, wooden stamps,
// brass bells and a temple gong over quiet harbor water.
//   send     the folded notice slides along a rope to the next person: a paper swish and a soft knock
//   warp     a person bends the notice: a sour, sliding pair of reeds that drift apart
//   mend     a mender puts a fact back: two clear brass-bell notes going up
//   check    the original is checked at a notice board: a wooden seal stamped on paper
//   deny     a tap that cannot be played: a dry, muted wood tick
//   unfurl   a new network: a paper scroll unrolled
//   fail     the notice arrives bent: a low temple gong that sinks
//   clear    it arrives intact: lantern bells climbing, then sparks
// Ambience: harbor water lapping under a faint evening air, only while a network is in play.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface RumorNetworkSfx {
  send(): void;
  warp(): void;
  mend(): void;
  check(): void;
  deny(): void;
  unfurl(): void;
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

export function createRumorNetworkSfx(resolveCtor: () => Ctor | undefined = defaultCtor): RumorNetworkSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let harbor: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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

  // A small brass lantern bell: a clear fundamental with a faint inharmonic shimmer.
  const bell = (start: number, f: number, vol: number, dur = 0.6) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.35, vol * 0.25);
  };

  const lap = () => {
    if (!harbor) return;
    // One wave against the pier: a slow, dark swell of water noise.
    hiss(0, 1.1, 0.02, 520, 0.7, 'bandpass', 380);
    harbor.timer = setTimeout(lap, 1700);
  };

  const startHarbor = () => {
    const c = ensure();
    if (!c || !master || !noise || harbor || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.011, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      air.connect(lp).connect(gain);
      air.start();
      const hum = c.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 233.08;
      const humGain = c.createGain();
      humGain.gain.value = 0.06;
      hum.connect(humGain).connect(gain);
      hum.start();
      harbor = { nodes: [air, hum], gain, timer: null };
      lap();
    } catch { /* decoration */ }
  };

  const stopHarbor = () => {
    if (!harbor || !ctx) return;
    const h = harbor;
    harbor = null;
    if (h.timer) clearTimeout(h.timer);
    try {
      h.gain.gain.cancelScheduledValues(ctx.currentTime);
      h.gain.gain.setValueAtTime(Math.max(0.0001, h.gain.gain.value), ctx.currentTime);
      h.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      h.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    send() {
      hiss(0, 0.16, 0.34, 1400, 1.1, 'bandpass', 3400);
      tone('sine', 620, 480, 0.13, 0.06, 0.12);
    },
    warp() {
      // Two reeds a semitone apart sliding down and away from each other: the sound of a fact going wrong.
      tone('sawtooth', 523.25, 392, 0, 0.32, 0.05, 0.01);
      tone('sawtooth', 554.37, 370, 0, 0.32, 0.045, 0.01);
      hiss(0, 0.12, 0.05, 2400, 3);
    },
    mend() {
      bell(0, 987.77, 0.06, 0.5);
      bell(0.11, 1318.51, 0.06, 0.55);
    },
    check() {
      // The seal: a woody thump with the paper's crackle, then a dry lift.
      tone('sine', 340, 210, 0, 0.09, 0.14);
      hiss(0, 0.05, 0.22, 1700, 1.2);
      hiss(0.1, 0.05, 0.08, 3200, 1.5);
    },
    deny() {
      tone('triangle', 760, 640, 0, 0.05, 0.15);
      hiss(0, 0.025, 0.1, 2600, 2);
    },
    unfurl() {
      hiss(0, 0.34, 0.28, 600, 0.8, 'bandpass', 2800);
      hiss(0.3, 0.05, 0.16, 1800, 1.4);
      tone('sine', 300, 260, 0.3, 0.07, 0.04);
    },
    fail() {
      // A temple gong: an inharmonic body that sinks a little as it dies away.
      tone('sine', 311.13, 293.66, 0, 1.1, 0.07, 0.006);
      tone('sine', 311.13 * 2.41, 293.66 * 2.41, 0, 0.7, 0.03, 0.006);
      tone('triangle', 233.08, 207.65, 0.28, 0.9, 0.05, 0.01);
    },
    clear() {
      [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => bell(i * 0.11, f, 0.045, 1));
      for (let i = 0; i < 8; i += 1) hiss(0.55 + i * 0.06, 0.05, 0.035, 2600 + i * 300, 1.5);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startHarbor();
      else stopHarbor();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopHarbor();
      else if (ambienceWanted) startHarbor();
    },
    close() {
      stopHarbor();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
