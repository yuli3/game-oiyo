// Sudoku sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: "a letterpress puzzle page" — a pen and a pencil on thick paper at a desk.
//   pen        a digit written in ink: a short nib scratch with a soft tap
//   pencil     a pencil note: a dry, lighter tick
//   erase      a rubber eraser: a soft back-and-forth rub
//   wrong      a red-pen strike: a quick scratch, then a muted woody knock
//   hint       two soft desk-bell notes
//   unit       a row, column or box completed: a small chime, higher for each unit finished this game
//   page       a new puzzle: a page turned over
//   undo       a reverse swish
//   fail       a low falling pair: three mistakes
//   win        a chime phrase that climbs, then a page flutter
// Ambience: the desk room, soft air with a faint hum and a slow wall clock, only while a puzzle is in play.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface SudokuSfx {
  pen(): void;
  pencil(): void;
  erase(): void;
  wrong(): void;
  hint(): void;
  unit(count: number): void;
  page(): void;
  undo(): void;
  fail(): void;
  win(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Chime pitch for the n-th unit completed (1-based): a pentatonic climb, two octaves at most. */
export function sudokuUnitPitch(count: number): number {
  const steps = [0, 2, 4, 7, 9];
  const n = Math.max(0, Math.min(10, Math.round(count) - 1));
  return 523.25 * 2 ** ((steps[n % 5] + 12 * Math.floor(n / 5)) / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createSudokuSfx(resolveCtor: () => Ctor | undefined = defaultCtor): SudokuSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let room: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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

  // A small desk bell: a clear fundamental with a faint inharmonic shimmer.
  const chime = (start: number, f: number, vol: number, dur = 0.6) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.4, vol * 0.2);
  };

  const tick = () => {
    if (!room) return;
    hiss(0, 0.012, 0.018, 2200, 6);
    tone('sine', 1900, 1900, 0, 0.012, 0.004);
    room.timer = setTimeout(tick, 1000);
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.01, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      air.connect(lp).connect(gain);
      air.start();
      const hum = c.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 220;
      const humGain = c.createGain();
      humGain.gain.value = 0.08;
      hum.connect(humGain).connect(gain);
      hum.start();
      room = { nodes: [air, hum], gain, timer: null };
      tick();
    } catch { /* decoration */ }
  };

  const stopRoom = () => {
    if (!room || !ctx) return;
    const r = room;
    room = null;
    if (r.timer) clearTimeout(r.timer);
    try {
      r.gain.gain.cancelScheduledValues(ctx.currentTime);
      r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), ctx.currentTime);
      r.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      r.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    pen() {
      hiss(0, 0.05, 0.17, 3600, 2.2, 'bandpass', 2600);
      tone('sine', 260, 170, 0, 0.05, 0.12);
    },
    pencil() {
      hiss(0, 0.035, 0.5, 4600, 2);
    },
    erase() {
      hiss(0, 0.06, 0.4, 1500, 0.8);
      hiss(0.07, 0.06, 0.32, 1300, 0.8);
    },
    wrong() {
      hiss(0, 0.07, 0.14, 2800, 1.6, 'bandpass', 1800);
      // The knock: a short body with a woody upper partial and a contact click, so a phone plays it.
      tone('sine', 300, 190, 0.05, 0.1, 0.07);
      tone('sine', 780, 520, 0.05, 0.06, 0.05);
      hiss(0.05, 0.03, 0.08, 1200, 1.5);
    },
    hint() {
      tone('sine', 1174.66, 1174.66, 0, 0.3, 0.055);
      tone('sine', 1567.98, 1567.98, 0.09, 0.35, 0.055);
    },
    unit(count) {
      chime(0, sudokuUnitPitch(count), 0.035);
    },
    page() {
      hiss(0, 0.22, 0.24, 900, 0.7, 'bandpass', 3800);
      hiss(0.18, 0.05, 0.19, 2400, 1.2);
    },
    undo() {
      hiss(0, 0.09, 0.22, 4200, 0.9, 'bandpass', 1600);
    },
    fail() {
      // A falling fourth (E4 to B3) with a quiet octave-down body, so it stays low but carries on a phone.
      tone('triangle', 329.63, 329.63, 0, 0.35, 0.05);
      tone('sine', 164.81, 164.81, 0, 0.3, 0.015);
      tone('triangle', 246.94, 246.94, 0.22, 0.6, 0.05);
      tone('sine', 123.47, 123.47, 0.22, 0.5, 0.015);
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chime(i * 0.12, f, 0.04, 1.1));
      for (let i = 0; i < 10; i += 1) hiss(0.6 + i * 0.05, 0.04, 0.03, 2000 + i * 200, 1.2);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startRoom();
      else stopRoom();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopRoom();
      else if (ambienceWanted) startRoom();
    },
    close() {
      stopRoom();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
