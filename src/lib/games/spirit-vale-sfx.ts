// Spirit Vale sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: "a misty valley shrine" — wind in tall grass, paper talismans and temple bells.
//   rustle      stepping into a thicket: a dry grass brush
//   encounter   a spirit appears: the grass bursts open and a two-note shimmer rises
//   hit         a plain hit: a soft body thump with a short crack
//   superHit    an overcoming (相剋) hit: a heavier crack with a bright metal ring
//   resist      a hit that barely lands or feeds the target: a muffled, padded knock
//   miss        a skill that misses: an empty air swish
//   guard       bracing: a hollow wood-block knock
//   drain       siphoning health: a rising sine glide with a faint sparkle
//   throwCharm  a capture talisman thrown: a paper whoosh that rises, then a tick
//   caught      the capture holds: a temple bell chord
//   escape      the spirit breaks free: a pop, then a slide down
//   faint       your own spirit falls: a low, slow falling pair
//   win         the wild spirit withdraws: a short bamboo-flute phrase
//   levelUp     a spirit grows a stage: a quick climbing arpeggio with a shimmer
// Ambience: valley wind that swells and settles, with a leaf flurry now and then, only while exploring.
// One AudioContext per component; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface SpiritValeSfx {
  rustle(): void;
  encounter(): void;
  hit(): void;
  superHit(): void;
  resist(): void;
  miss(): void;
  guard(): void;
  drain(): void;
  throwCharm(): void;
  caught(): void;
  escape(): void;
  faint(): void;
  win(): void;
  levelUp(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Remembered mute; a new key, so no older save key changes meaning. */
export const SPIRIT_VALE_MUTE_KEY = "spirit-vale:muted";

export function readSpiritValeMuted(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(SPIRIT_VALE_MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeSpiritValeMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(SPIRIT_VALE_MUTE_KEY, muted ? "1" : "0");
  } catch { /* preference only */ }
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createSpiritValeSfx(resolveCtor: () => Ctor | undefined = defaultCtor): SpiritValeSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let wind: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // No AudioContext before the player has touched the page: browsers block it, and
        // opening one during load costs main-thread time on slow phones.
        const activation = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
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

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = "bandpass", sweepTo?: number, attack = 0.003) => {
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
      // A short attack: a noise burst that starts at full level clicks on phone speakers.
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A small temple bell: a clear fundamental with the inharmonic partials a bell has.
  const bell = (start: number, f: number, vol: number, dur = 1) => {
    tone("sine", f, f, start, dur, vol, 0.003);
    tone("sine", f * 2.76, f * 2.76, start, dur * 0.45, vol * 0.25, 0.003);
    tone("sine", f * 5.4, f * 5.4, start, dur * 0.2, vol * 0.1, 0.003);
  };

  const leaves = () => {
    if (!wind) return;
    // A gust carries a few leaves past: three soft, uneven brushes.
    hiss(0, 0.18, 0.025, 3200, 1.4, "bandpass", 2400, 0.04);
    hiss(0.14, 0.14, 0.018, 3800, 1.6, "bandpass", 2800, 0.03);
    hiss(0.3, 0.2, 0.02, 2900, 1.2, "bandpass", 2200, 0.04);
    wind.timer = setTimeout(leaves, 2600 + Math.random() * 2400);
  };

  const startWind = () => {
    const c = ensure();
    if (!c || !master || !noise || wind || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.03, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 700;
      bp.Q.value = 0.7;
      // A slow swell on the band: wind that rises and settles instead of a steady hiss.
      const lfo = c.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.13;
      const depth = c.createGain();
      depth.gain.value = 260;
      lfo.connect(depth).connect(bp.frequency);
      air.connect(bp).connect(gain);
      air.start();
      lfo.start();
      wind = { nodes: [air, lfo], gain, timer: null };
      wind.timer = setTimeout(leaves, 1200);
    } catch { /* decoration */ }
  };

  const stopWind = () => {
    if (!wind || !ctx) return;
    const w = wind;
    wind = null;
    if (w.timer) clearTimeout(w.timer);
    try {
      w.gain.gain.cancelScheduledValues(ctx.currentTime);
      w.gain.gain.setValueAtTime(Math.max(0.0001, w.gain.gain.value), ctx.currentTime);
      w.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      w.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    rustle() {
      hiss(0, 0.09, 0.22, 2600, 1.1, "bandpass", 3400, 0.01);
      hiss(0.08, 0.11, 0.16, 2200, 1.1, "bandpass", 3000, 0.01);
    },
    encounter() {
      hiss(0, 0.28, 0.2, 900, 0.8, "bandpass", 4200, 0.01);
      tone("triangle", 659.25, 659.25, 0.12, 0.25, 0.07);
      tone("triangle", 987.77, 987.77, 0.24, 0.4, 0.07);
    },
    hit() {
      tone("sine", 330, 180, 0, 0.12, 0.18);
      hiss(0, 0.06, 0.22, 1600, 1.2);
    },
    superHit() {
      tone("sine", 300, 160, 0, 0.14, 0.18);
      hiss(0, 0.09, 0.3, 2400, 0.9);
      bell(0.02, 1318.5, 0.06, 0.5);
    },
    resist() {
      hiss(0, 0.12, 0.25, 500, 0.7, "lowpass");
      tone("triangle", 330, 280, 0, 0.14, 0.08, 0.012);
    },
    miss() {
      hiss(0, 0.2, 0.22, 3200, 1.3, "bandpass", 900, 0.04);
    },
    guard() {
      tone("sine", 880, 820, 0, 0.07, 0.12, 0.002);
      tone("sine", 1430, 1380, 0, 0.05, 0.05, 0.002);
      tone("sine", 880, 820, 0.11, 0.07, 0.09, 0.002);
    },
    drain() {
      tone("sine", 480, 1040, 0, 0.35, 0.06, 0.02);
      for (let i = 0; i < 5; i += 1) hiss(0.08 + i * 0.05, 0.04, 0.04, 5200 + i * 300, 3);
    },
    throwCharm() {
      hiss(0, 0.3, 0.22, 600, 0.9, "bandpass", 2600, 0.04);
      tone("square", 1760, 1760, 0.3, 0.025, 0.02, 0.002);
    },
    caught() {
      bell(0, 783.99, 0.05, 1.2);
      bell(0.14, 987.77, 0.045, 1.2);
      bell(0.28, 1174.66, 0.045, 1.4);
    },
    escape() {
      tone("sine", 700, 1400, 0, 0.05, 0.1, 0.003);
      tone("triangle", 620, 260, 0.06, 0.32, 0.07);
      hiss(0.04, 0.12, 0.1, 1500, 1);
    },
    faint() {
      tone("triangle", 392, 370, 0, 0.4, 0.07, 0.01);
      tone("sine", 196, 190, 0, 0.35, 0.025, 0.01);
      tone("triangle", 293.66, 261.63, 0.28, 0.7, 0.07, 0.01);
      tone("sine", 146.83, 130.81, 0.28, 0.6, 0.025, 0.01);
    },
    win() {
      // A bamboo flute: a breathy triangle with a little noise riding the attack.
      [587.33, 659.25, 783.99, 880].forEach((f, i) => {
        tone("triangle", f, f, i * 0.13, i === 3 ? 0.6 : 0.2, 0.06, 0.02);
        hiss(i * 0.13, 0.06, 0.03, f * 2, 4, "bandpass", undefined, 0.01);
      });
    },
    levelUp() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone("sine", f, f, i * 0.06, 0.3, 0.05, 0.003));
      for (let i = 0; i < 8; i += 1) hiss(0.3 + i * 0.07, 0.05, 0.04, 4000 + i * 400, 2.5);
      bell(0.35, 1567.98, 0.04, 0.9);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startWind();
      else stopWind();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopWind();
      else if (ambienceWanted) startWind();
    },
    close() {
      stopWind();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
