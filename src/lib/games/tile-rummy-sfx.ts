// Tile Rummy sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: a late-night card club. Bakelite tiles on a mahogany rack, green felt, a room
// of quiet players.
//   tap      a fingertip on a bakelite tile: a dry tick with a small hollow body
//   place    a tile set down on felt: a soft thock under the tick
//   draw     a tile slid out of the pool: a short felt swish, then the tick
//   meld     tiles clacking into a row (one clack per step of the combo), then a mahogany
//            marimba note that climbs with the combo
//   error    two dull knocks on the rack's wooden rail
//   win      the rack swept into a clatter, then a marimba phrase
//   lose     a slow falling marimba phrase
// Ambience: the club room, a low murmur of players and the odd tile clacking at a far table,
// on while a hand is being played.
// One AudioContext per table; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export type TileRummyCue = 'tap' | 'place' | 'meld' | 'error' | 'draw' | 'win' | 'lose';

export interface TileRummySfx {
  play(cue: TileRummyCue, step?: number): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Marimba pitch for the nth meld in a combo: a pentatonic climb from D5, capped at two octaves. */
export function tileRummyMeldPitch(step: number): number {
  const steps = [0, 2, 4, 7, 9];
  const n = Math.max(0, Math.min(10, Math.round(step) - 1));
  return 587.33 * 2 ** ((steps[n % 5] + 12 * Math.floor(n / 5)) / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createTileRummySfx(resolveCtor: () => Ctor | undefined = defaultCtor): TileRummySfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let roomWanted = false;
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
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 3;
        master = ctx.createGain();
        master.gain.value = 0.8;
        master.connect(comp).connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 0.7);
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

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q: number, type: BiquadFilterType, sweepTo?: number) => {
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
      // A 3 ms attack: noise that starts at full level clicks.
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.003, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A bakelite tile meeting another hard surface: a bright band of noise and a short hollow body.
  const clack = (start: number, vol: number, body = 1900) => {
    hiss(start, 0.022, vol, 3400 + Math.random() * 900, 1.8, 'bandpass');
    tone('sine', body, body * 0.92, start, 0.035, vol * 0.35);
  };

  // A mahogany marimba bar: the fundamental and the tuned fourth partial, struck with a soft mallet.
  const marimba = (start: number, f: number, vol: number, dur = 0.5) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 4, f * 4, start, dur * 0.25, vol * 0.18);
    hiss(start, 0.012, vol * 0.5, f * 2, 2, 'bandpass');
  };

  const distantClack = () => {
    if (!room) return;
    clack(0, 0.012 + Math.random() * 0.01, 1500);
    if (Math.random() < 0.4) clack(0.09 + Math.random() * 0.05, 0.01, 1500);
    room.timer = setTimeout(distantClack, 1400 + Math.random() * 3200);
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 2);
      gain.connect(master);
      // The murmur of a room of players: noise in the voice band, its level drifting slowly.
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 520;
      band.Q.value = 0.7;
      const swell = c.createGain();
      swell.gain.value = 0.5;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.09;
      const depth = c.createGain();
      depth.gain.value = 0.25;
      lfo.connect(depth).connect(swell.gain);
      air.connect(band).connect(swell).connect(gain);
      air.start();
      lfo.start();
      room = { nodes: [air, lfo], gain, timer: null };
      room.timer = setTimeout(distantClack, 900);
    } catch { /* decoration */ }
  };

  const stopRoom = () => {
    if (!room || !ctx) return;
    const r = room;
    room = null;
    if (r.timer) clearTimeout(r.timer);
    try {
      const t = ctx.currentTime;
      r.gain.gain.cancelScheduledValues(t);
      r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), t);
      r.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      r.nodes.forEach((n) => n.stop(t + 0.65));
    } catch { /* decoration */ }
  };

  return {
    play(cue, step = 1) {
      switch (cue) {
        case 'tap':
          clack(0, 0.16, 2300);
          break;
        case 'place':
          tone('sine', 260, 150, 0, 0.07, 0.12);
          hiss(0, 0.05, 0.06, 900, 0.8, 'lowpass');
          clack(0.004, 0.06);
          break;
        case 'draw':
          hiss(0, 0.09, 0.14, 1200, 0.8, 'bandpass', 2600);
          clack(0.085, 0.13, 2100);
          break;
        case 'meld': {
          const n = Math.max(3, Math.min(6, Math.round(step) + 2));
          for (let i = 0; i < n; i += 1) clack(i * 0.032, 0.05 + i * 0.006, 1800 + i * 60);
          marimba(n * 0.032 + 0.01, tileRummyMeldPitch(step), 0.07);
          break;
        }
        case 'error':
          // Knuckles on the hardwood rail: a woody body near 330 Hz with the knock's crack above it.
          tone('sine', 340, 280, 0, 0.09, 0.1);
          hiss(0, 0.05, 0.12, 1300, 1.1, 'bandpass');
          tone('sine', 310, 250, 0.11, 0.1, 0.09);
          hiss(0.11, 0.05, 0.11, 1200, 1.1, 'bandpass');
          break;
        case 'win': {
          for (let i = 0; i < 9; i += 1) clack(i * 0.024, 0.035 + Math.random() * 0.025, 1700 + Math.random() * 500);
          [0, 4, 7, 12].forEach((s, i) => marimba(0.26 + i * 0.12, 587.33 * 2 ** (s / 12), 0.07, 0.7));
          break;
        }
        case 'lose':
          [7, 4, 0, -5].forEach((s, i) => marimba(i * 0.18, 440 * 2 ** (s / 12), 0.06, 0.6));
          break;
      }
    },
    setAmbience(on) {
      roomWanted = on;
      if (on) startRoom();
      else stopRoom();
    },
    setMuted(m) {
      muted = m;
      if (m) stopRoom();
      else if (roomWanted) startRoom();
    },
    close() {
      stopRoom();
      const c = ctx;
      ctx = null;
      master = null;
      noise = null;
      try { void c?.close(); } catch { /* decoration */ }
    },
  };
}
