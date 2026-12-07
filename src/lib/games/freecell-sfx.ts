// FreeCell sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: a card table of green baize under a brass lamp, late at night.
//   deal       a riffle: a fast run of paper snaps
//   pick       a card lifting off the felt (a short paper slide)
//   place      a card landing on felt: a soft thock under a paper tap
//   home       a card going to its foundation: a small brass bell, higher for higher ranks
//   invalid    a dull knock on the table's wooden edge
//   undo       a reverse swish
//   hint       a lamp-chime of two soft notes
//   deadEnd    a low falling pair (D4 to A3): the position can no longer be won
//   win        a brass-bell phrase, then a flutter of cards
// Ambience: the room under the lamp, a warm hum with a faint record crackle, on while a deal is in play.
// One AudioContext per table; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface FreeCellSfx {
  deal(): void;
  pick(): void;
  place(): void;
  home(power: number): void;
  invalid(): void;
  undo(): void;
  hint(): void;
  deadEnd(): void;
  win(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** Bell pitch for a card reaching its foundation: one step of a major scale per rank, Ace lowest. */
export function freeCellHomePitch(power: number): number {
  const steps = [0, 2, 4, 5, 7, 9, 11];
  const p = Math.max(1, Math.min(13, Math.round(power))) - 1;
  const semitones = steps[p % 7] + 12 * Math.floor(p / 7);
  return 659.25 * 2 ** (semitones / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createFreeCellSfx(resolveCtor: () => Ctor | undefined = defaultCtor): FreeCellSfx {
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

  // A small brass bell: a bright fundamental with an inharmonic shimmer.
  const bell = (start: number, f: number, vol: number, dur = 0.7) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.45, vol * 0.25);
    tone('triangle', f * 4.07, f * 4.07, start, dur * 0.2, vol * 0.08);
  };

  const snap = (start: number, vol: number) => hiss(start, 0.018, vol, 3200 + Math.random() * 1400, 1.6);

  const crackle = () => {
    if (!room) return;
    // 14 ms with a soft tail: a 6 ms tick fell 20 dB inside 4 ms and read as a hard cut (sfx audit, 1 seed in 40).
    hiss(0, 0.014, 0.02 + Math.random() * 0.02, 5000 + Math.random() * 3000, 3);
    room.timer = setTimeout(crackle, 120 + Math.random() * 900);
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.012, c.currentTime + 2.5);
      gain.connect(master);
      // Lamp hum: two soft sines a fifth apart, slowly beating (kept above 200 Hz so a phone plays it).
      const hum = [220, 330].map((f) => {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.connect(gain);
        o.start();
        return o;
      });
      // Room air: band-passed noise around the low mids.
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 900;
      lp.Q.value = 0.7;
      const airGain = c.createGain();
      airGain.gain.value = 0.6;
      air.connect(lp).connect(airGain).connect(gain);
      air.start();
      room = { nodes: [...hum, air], gain, timer: null };
      crackle();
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
    deal() {
      for (let i = 0; i < 14; i += 1) snap(i * 0.028, 0.24 + Math.random() * 0.08);
      // The deck squaring up on the felt: a short body with a papery contact on top.
      tone('sine', 300, 210, 0.4, 0.08, 0.04);
      hiss(0.4, 0.04, 0.12, 1400, 1.2);
    },
    pick() {
      hiss(0, 0.05, 0.3, 2600, 0.9, 'bandpass', 4200);
    },
    place() {
      tone('sine', 280, 190, 0, 0.07, 0.06);
      tone('triangle', 560, 380, 0, 0.04, 0.025);
      hiss(0, 0.03, 0.2, 1800, 1.2);
    },
    home(power) {
      hiss(0, 0.02, 0.05, 3000, 1.4);
      bell(0.01, freeCellHomePitch(power), 0.035);
    },
    invalid() {
      // Wood: a short low body, a hollow upper partial and a knock of filtered noise.
      tone('sine', 240, 160, 0, 0.1, 0.07);
      tone('triangle', 620, 430, 0, 0.06, 0.04);
      hiss(0, 0.04, 0.25, 900, 1.5);
    },
    undo() {
      hiss(0, 0.09, 0.25, 4200, 0.9, 'bandpass', 1600);
    },
    hint() {
      tone('sine', 1174.66, 1174.66, 0, 0.3, 0.035);
      tone('sine', 1567.98, 1567.98, 0.09, 0.35, 0.035);
    },
    deadEnd() {
      tone('triangle', 293.66, 293.66, 0, 0.35, 0.05);
      tone('triangle', 220, 220, 0.22, 0.6, 0.05);
      // A soft octave over each note so the pair still reads on a phone speaker.
      tone('sine', 587.33, 587.33, 0, 0.25, 0.015);
      tone('sine', 440, 440, 0.22, 0.45, 0.015);
    },
    win() {
      [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => bell(i * 0.13, f, 0.04, 1.1));
      for (let i = 0; i < 24; i += 1) snap(0.6 + i * 0.045, 0.035);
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
