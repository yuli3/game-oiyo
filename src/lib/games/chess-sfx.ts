// Chess sound (2026-12-07, indie bar: distinct cues for every kind of move and every ending).
// Synthesised with Web Audio, nothing to download:
//   pick     a light lift of the piece off the felt
//   move     a wooden knock on the board
//   capture  a heavier double knock with a short scrape
//   castle   two knocks, king then rook
//   check    a small bell over the knock
//   promote  a rising three-note chime
//   tick     the last ten seconds of a blitz clock
//   win / lose / draw  a short phrase for the ending
//   ambience a quiet fire in the club room: a low hush with a soft crackle now and then, on while a game is in play
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export type ChessMoveCue = 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'mate';

/** Which cue a move plays. Mate outranks check, which outranks promotion, capture and castling. */
export function chessMoveCue(move: { captured: boolean; check: boolean; mate: boolean; castle: boolean; promotion: boolean }): ChessMoveCue {
  if (move.mate) return 'mate';
  if (move.check) return 'check';
  if (move.promotion) return 'promote';
  if (move.captured) return 'capture';
  if (move.castle) return 'castle';
  return 'move';
}

export interface ChessSfx {
  pick(): void;
  play(cue: ChessMoveCue): void;
  tick(urgent: boolean): void;
  win(): void;
  lose(): void;
  draw(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createChessSfx(resolveCtor: () => Ctor | undefined = defaultCtor): ChessSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let fire: { src: AudioBufferSourceNode; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.006, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterHz;
      f.Q.value = q;
      const g = c.createGain();
      // A 3 ms attack: a noise burst that starts at full level clicks on phone speakers (sfx audit).
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.003, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.3);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A wooden knock: a short pitched body, a hollow wood partial and a click of noise.
  // The body starts above 200 Hz and drops only briefly; most of the weight is in the partial and
  // the contact click so phone speakers still play the knock (sfx audit).
  const knock = (start: number, pitch = 210, vol = 0.18) => {
    tone('sine', pitch * 1.4, pitch * 0.9, start, 0.045, vol * 0.7);
    tone('triangle', pitch * 2.6, pitch * 2.1, start, 0.05, vol * 0.6);
    tone('sine', pitch * 4.3, pitch * 3.6, start, 0.025, vol * 0.25);
    hiss(start, 0.03, vol * 0.8, 1600, 1.2);
  };

  const bell = (start: number, f: number, vol: number, dur = 0.5) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.5, vol * 0.25);
  };

  const crackle = () => {
    if (!fire) return;
    hiss(0, 0.02 + Math.random() * 0.03, 0.012 + Math.random() * 0.02, 1800 + Math.random() * 2400, 3);
    fire.timer = setTimeout(crackle, 250 + Math.random() * 1400);
  };

  const startFire = () => {
    const c = ensure();
    if (!c || !master || !noise || fire || muted) return;
    try {
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 380;
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2);
      src.connect(f).connect(gain).connect(master);
      src.start();
      fire = { src, gain, timer: null };
      crackle();
    } catch { /* decoration */ }
  };

  const stopFire = () => {
    if (!fire || !ctx) return;
    const f = fire;
    fire = null;
    if (f.timer) clearTimeout(f.timer);
    try {
      f.gain.gain.cancelScheduledValues(ctx.currentTime);
      f.gain.gain.setValueAtTime(Math.max(0.0001, f.gain.gain.value), ctx.currentTime);
      f.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      f.src.stop(ctx.currentTime + 0.55);
    } catch { /* decoration */ }
  };

  return {
    pick() {
      tone('sine', 520, 640, 0, 0.05, 0.08);
      hiss(0, 0.03, 0.05, 3800, 2);
    },
    play(cue) {
      switch (cue) {
        case 'move':
          knock(0);
          break;
        case 'capture':
          knock(0, 170, 0.22);
          hiss(0.02, 0.09, 0.06, 900, 0.7);
          knock(0.07, 240, 0.12);
          break;
        case 'castle':
          knock(0, 200, 0.16);
          knock(0.11, 230, 0.14);
          break;
        case 'check':
          knock(0, 220, 0.18);
          bell(0.05, 1318.5, 0.05);
          break;
        case 'promote':
          knock(0);
          [783.99, 987.77, 1318.5].forEach((f, i) => bell(0.06 + i * 0.07, f, 0.04, 0.35));
          break;
        case 'mate':
          knock(0, 150, 0.26);
          hiss(0, 0.2, 0.08, 700, 0.6);
          bell(0.08, 659.25, 0.07, 1.1);
          bell(0.08, 987.77, 0.04, 1.1);
          break;
      }
    },
    tick(urgent) {
      tone('square', urgent ? 1760 : 1320, urgent ? 1760 : 1320, 0, 0.025, urgent ? 0.09 : 0.075);
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(0.1 + i * 0.11, f, 0.05, i === 3 ? 0.9 : 0.3));
    },
    lose() {
      [392, 349.23, 293.66].forEach((f, i) => tone('triangle', f, f * 0.98, 0.1 + i * 0.18, i === 2 ? 0.8 : 0.22, 0.05));
    },
    draw() {
      [523.25, 523.25].forEach((f, i) => bell(0.1 + i * 0.16, f, 0.04, 0.35));
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startFire();
      else stopFire();
    },
    setMuted(next) {
      muted = next;
      if (muted) stopFire();
      else if (ambienceWanted) startFire();
    },
    close() {
      stopFire();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null;
      master = null;
    },
  };
}
