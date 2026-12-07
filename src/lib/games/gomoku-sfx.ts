// Gomoku sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download:
//   aim      a soft tick when a phone tap shows where the stone would go
//   place    a slate stone (lower, drier, with a wooden knock) or a shell stone (higher, glassier ring) clacking onto the board, pitched a little differently each time
//   threat   a temple-bowl tone (G4, a faint low hum under it) when a move makes a four or an open three (for either side)
//   wrong    a dull knock when a puzzle move is not a winning four
//   right    two bright notes when a puzzle move is right
//   hint     a soft shimmer
//   win / lose / draw  a short phrase for the ending; stage clear adds a rising run
//   ambience rain on a garden roof with a drip now and then, on while a game or puzzle is in play
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export type GomokuStone = 1 | 2;

export interface GomokuSfx {
  aim(): void;
  place(stone: GomokuStone): void;
  threat(): void;
  wrong(): void;
  right(): void;
  hint(): void;
  win(): void;
  lose(): void;
  draw(): void;
  stageClear(stars: number): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Pitch of a stone clack: slate (black) sits lower than shell (white), with a small spread so repeats do not sound looped. */
export function gomokuClackPitch(stone: GomokuStone, random: () => number = Math.random): number {
  const base = stone === 1 ? 2100 : 2600;
  return base * (0.94 + random() * 0.12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createGomokuSfx(resolveCtor: () => Ctor | undefined = defaultCtor): GomokuSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let rain: { src: AudioBufferSourceNode; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.004, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = 'bandpass') => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = filterHz;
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

  // A temple bowl: a fundamental and two inharmonic partials that ring out.
  const bowl = (start: number, f: number, vol: number, dur = 1.2) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.71, f * 2.71, start, dur * 0.6, vol * 0.3);
    tone('sine', f * 5.2, f * 5.2, start, dur * 0.3, vol * 0.12);
  };

  const drip = () => {
    if (!rain) return;
    const f = 1400 + Math.random() * 900;
    tone('sine', f, f * 0.55, 0, 0.06, 0.012 + Math.random() * 0.01);
    rain.timer = setTimeout(drip, 700 + Math.random() * 2600);
  };

  const startRain = () => {
    const c = ensure();
    if (!c || !master || !noise || rain || muted) return;
    try {
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1600;
      f.Q.value = 0.4;
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.008, c.currentTime + 2.5);
      src.connect(f).connect(gain).connect(master);
      src.start();
      rain = { src, gain, timer: null };
      drip();
    } catch { /* decoration */ }
  };

  const stopRain = () => {
    if (!rain || !ctx) return;
    const r = rain;
    rain = null;
    if (r.timer) clearTimeout(r.timer);
    try {
      r.gain.gain.cancelScheduledValues(ctx.currentTime);
      r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), ctx.currentTime);
      r.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      r.src.stop(ctx.currentTime + 0.65);
    } catch { /* decoration */ }
  };

  return {
    aim() {
      tone('sine', 880, 1040, 0, 0.035, 0.12);
    },
    place(stone) {
      const p = gomokuClackPitch(stone);
      if (stone === 1) {
        // slate: a dense, dry clack with a darker wooden knock under it
        hiss(0, 0.035, 0.24, p, 2.2);
        hiss(0, 0.05, 0.11, 1100, 1.4);
        tone('triangle', p * 0.5, p * 0.32, 0, 0.03, 0.05);
        tone('sine', 300, 200, 0.004, 0.07, 0.05);
      } else {
        // shell: a lighter, glassier click that rings a touch higher, with a thinner body
        hiss(0, 0.02, 0.22, p, 4);
        tone('sine', p * 1.5, p * 1.4, 0, 0.09, 0.045);
        tone('triangle', p * 0.75, p * 0.6, 0, 0.02, 0.04);
        tone('sine', 420, 300, 0.003, 0.04, 0.035);
      }
    },
    threat() {
      // the bowl an octave above the old 196 Hz so phone speakers keep it, with a quiet low hum under it
      bowl(0.05, 392, 0.045, 0.9);
      tone('sine', 196, 196, 0.05, 0.5, 0.012);
    },
    wrong() {
      // a dull knock: a short low body plus a muffled wooden contact so it carries on a phone
      tone('sine', 300, 180, 0, 0.1, 0.07);
      tone('triangle', 620, 420, 0, 0.06, 0.04);
      hiss(0, 0.05, 0.09, 900, 1.2);
    },
    right() {
      tone('triangle', 880, 880, 0, 0.12, 0.05);
      tone('triangle', 1318.5, 1318.5, 0.08, 0.18, 0.05);
    },
    hint() {
      [1567.98, 2093, 2637].forEach((f, i) => tone('sine', f, f, i * 0.05, 0.25, 0.03));
    },
    win() {
      [392, 523.25, 659.25, 783.99].forEach((f, i) => bowl(i * 0.12, f, 0.045, 1.2));
    },
    lose() {
      [329.63, 293.66, 246.94].forEach((f, i) => bowl(i * 0.2, f, 0.04, 1));
    },
    draw() {
      bowl(0, 293.66, 0.04, 1.2);
      bowl(0.2, 293.66, 0.03, 1.2);
    },
    stageClear(stars) {
      [523.25, 659.25, 783.99, 1046.5].slice(0, 1 + stars).forEach((f, i) => bowl(i * 0.1, f, 0.04, 1));
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startRain();
      else stopRain();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopRain();
      else if (ambienceWanted) startRain();
    },
    close() {
      stopRain();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
