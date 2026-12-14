// Living Maze sound (2026-12-14, indie-bar rebuild). Synthesised with Web Audio, nothing to download.
// Art direction "moss-lit catacomb: wet slate and glow-moss" — damp stone, breath, a hand lantern and a hollow echo.
//   step     a footstep on wet slate: a short scuff with a soft knock
//   observe  the wall whispers: a breathy band of air that rises and falls
//   offer    light given to a wall: a small glass chime with a warm flicker
//   open     a living wall draws back: a stone sigh that slides up into a hum
//   refuse   a wall turns light away: a sour low growl and a stone knock
//   hush     a quiet wait: a slow out-breath
//   shout    your call into the dark: a bright vowel and its echo coming back
//   moss     glow-moss picked up: three tiny rising sparks
//   deny     a step into rock: a dry, muted tap
//   unfurl   a new maze: one cave drip and its ring
//   fail     the walls close in: a grinding fall with a dull thud
//   clear    out into the air: a rising lantern arpeggio
// Ambience: slow cave drips over a faint, low draught, only while a maze is in play.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface LivingMazeSfx {
  step(): void;
  observe(): void;
  offer(): void;
  open(): void;
  refuse(): void;
  hush(): void;
  shout(): void;
  moss(): void;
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

export function createLivingMazeSfx(resolveCtor: () => Ctor | undefined = defaultCtor): LivingMazeSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let cave: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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
      // At least a 3 ms attack: a noise burst that starts at full level clicks on phone speakers (sfx audit).
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.max(0.003, Math.min(attack, dur / 2)));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.3);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const drip = (start: number, f: number, vol: number) => {
    tone('sine', f, f * 1.9, start, 0.09, vol, 0.003);
    tone('sine', f * 2.2, f * 2.1, start + 0.04, 0.28, vol * 0.3);
  };

  const plink = () => {
    if (!cave) return;
    drip(0, 900 + Math.random() * 500, 0.02);
    cave.timer = setTimeout(plink, 1300 + Math.random() * 1500);
  };

  const startCave = () => {
    const c = ensure();
    if (!c || !master || !noise || cave || muted) return;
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
      hum.frequency.value = 261.63;
      const humGain = c.createGain();
      humGain.gain.value = 0.05;
      hum.connect(humGain).connect(gain);
      hum.start();
      cave = { nodes: [air, hum], gain, timer: null };
      plink();
    } catch { /* decoration */ }
  };

  const stopCave = () => {
    if (!cave || !ctx) return;
    const h = cave;
    cave = null;
    if (h.timer) clearTimeout(h.timer);
    try {
      h.gain.gain.cancelScheduledValues(ctx.currentTime);
      h.gain.gain.setValueAtTime(Math.max(0.0001, h.gain.gain.value), ctx.currentTime);
      h.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      h.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    step() {
      hiss(0, 0.07, 0.3, 900, 1.2, 'bandpass', 500);
      tone('sine', 260, 200, 0.01, 0.06, 0.12);
    },
    observe() {
      // Air through a crack: a slow swell, a turn, and gone.
      hiss(0, 0.5, 0.4, 2200, 4, 'bandpass', 3400, 0.18);
      hiss(0.12, 0.36, 0.2, 1500, 5, 'bandpass', 1100, 0.12);
    },
    offer() {
      tone('sine', 1567.98, 1567.98, 0, 0.45, 0.07);
      tone('sine', 2349.32, 2349.32, 0.06, 0.35, 0.035);
      hiss(0, 0.12, 0.04, 5000, 2);
    },
    open() {
      // The wall breathes out: grit sliding, then a warm hum lifting a fifth.
      hiss(0, 0.42, 0.16, 500, 1.4, 'bandpass', 1200, 0.05);
      tone('triangle', 293.66, 440, 0.08, 0.5, 0.08, 0.06);
      tone('sine', 587.33, 880, 0.12, 0.42, 0.04, 0.06);
    },
    refuse() {
      tone('sawtooth', 233.08, 174.61, 0, 0.34, 0.06, 0.02);
      tone('sawtooth', 246.94, 164.81, 0, 0.34, 0.05, 0.02);
      tone('sine', 330, 220, 0.02, 0.1, 0.14);
    },
    hush() {
      // An out-breath: dark air sinking.
      hiss(0, 0.6, 0.3, 1100, 0.9, 'lowpass', 450, 0.2);
    },
    shout() {
      // A bright "hey" and its echo coming back from the vault, quieter and later.
      tone('sawtooth', 392, 440, 0, 0.18, 0.06, 0.012);
      tone('square', 784, 880, 0, 0.16, 0.025, 0.012);
      hiss(0, 0.12, 0.08, 1800, 2);
      tone('sawtooth', 392, 440, 0.26, 0.16, 0.022, 0.012);
      tone('sawtooth', 392, 440, 0.5, 0.14, 0.009, 0.012);
    },
    moss() {
      [1318.51, 1760, 2637.02].forEach((f, i) => tone('sine', f, f * 1.02, i * 0.06, 0.14, 0.06));
    },
    deny() {
      tone('triangle', 520, 430, 0, 0.05, 0.16);
      hiss(0, 0.03, 0.1, 2000, 2);
    },
    unfurl() {
      drip(0, 740, 0.12);
      hiss(0.05, 0.3, 0.03, 900, 1, 'bandpass', 600, 0.05);
    },
    fail() {
      // Stone grinding shut, a dull thud, the last of the light going out.
      hiss(0, 0.9, 0.14, 700, 1.2, 'bandpass', 260, 0.04);
      tone('triangle', 349.23, 233.08, 0, 0.9, 0.07, 0.02);
      tone('sine', 311.13, 207.65, 0.55, 0.6, 0.12, 0.006);
    },
    clear() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        tone('sine', f, f, i * 0.09, 0.8, 0.05);
        tone('sine', f * 2, f * 2, i * 0.09, 0.3, 0.012);
      });
      hiss(0.4, 0.5, 0.03, 4000, 1.2, 'bandpass', 6000, 0.1);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startCave();
      else stopCave();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopCave();
      else if (ambienceWanted) startCave();
    },
    close() {
      stopCave();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
