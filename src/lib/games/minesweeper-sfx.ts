// Minesweeper sound (2026-12-03, indie bar: at least six distinct cues and an ambience under play).
// Everything is synthesised with Web Audio, so there is nothing to download:
//   dig      a short thud (body around 240 Hz with an octave partial) with a puff of dirt noise
//   cascade  a rising run of wooden ticks, one per ring of the flood fill (capped)
//   flag     a stake knocked into turf: a knock and a bright ping
//   unflag   the stake pulled out: a falling pluck with a scuff of turf
//   chord    three quick ticks rising into a small triad
//   hint     a sonar ping
//   boom     a noise blast (mid-weighted so phones carry it) over a short falling low body
//   chain    a small pop for each other mine going off after the first, higher and drier than boom
//   clear    a five-note arpeggio over a soft pad
//   ambience a quiet wind loop (filtered noise, a slow swell), on while a run is in play
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface MinesweeperSfx {
  dig(): void;
  cascade(rings: number): void;
  flag(): void;
  unflag(): void;
  chord(): void;
  hint(): void;
  boom(): void;
  chain(index: number): void;
  clear(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** How many ticks a flood of `rings` rings plays: one per ring, at most eight. */
export function cascadeTickCount(rings: number): number {
  return Math.max(0, Math.min(8, Math.floor(rings)));
}

/** Pitch of the i-th cascade tick: a major-pentatonic climb from A4. */
export function cascadeTickHz(i: number): number {
  const steps = [0, 2, 4, 7, 9, 12, 14, 16];
  return 440 * Math.pow(2, steps[Math.max(0, Math.min(steps.length - 1, i))] / 12);
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createMinesweeperSfx(resolveCtor: () => Ctor | undefined = defaultCtor): MinesweeperSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let wind: { src: AudioBufferSourceNode; gain: GainNode; lfo: OscillatorNode } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 1.5);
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 0.8, type: BiquadFilterType = 'bandpass') => {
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
      s.start(t, Math.random() * 0.5);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const startWind = () => {
    const c = ensure();
    if (!c || !master || !noise || wind || muted) return;
    try {
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 520;
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.018, c.currentTime + 1.5);
      // a slow swell: the wind rises and falls over about eight seconds
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.12;
      const depth = c.createGain();
      depth.gain.value = 0.008;
      lfo.connect(depth).connect(gain.gain);
      src.connect(f).connect(gain).connect(master);
      src.start();
      lfo.start();
      wind = { src, gain, lfo };
    } catch { /* decoration */ }
  };

  const stopWind = () => {
    if (!wind || !ctx) return;
    const w = wind;
    wind = null;
    try {
      w.gain.gain.cancelScheduledValues(ctx.currentTime);
      w.gain.gain.setValueAtTime(Math.max(0.0001, w.gain.gain.value), ctx.currentTime);
      w.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
      w.src.stop(ctx.currentTime + 0.45);
      w.lfo.stop(ctx.currentTime + 0.45);
    } catch { /* decoration */ }
  };

  return {
    dig() {
      tone('sine', 240, 120, 0, 0.08, 0.1);
      tone('triangle', 480, 260, 0, 0.06, 0.07);
      hiss(0, 0.07, 0.16, 1400, 0.7);
    },
    cascade(rings) {
      const n = cascadeTickCount(rings);
      for (let i = 0; i < n; i += 1) {
        tone('triangle', cascadeTickHz(i), cascadeTickHz(i) * 0.98, 0.03 + i * 0.035, 0.06, 0.07);
        hiss(0.03 + i * 0.035, 0.03, 0.05, 3200, 2);
      }
    },
    flag() {
      tone('square', 220, 160, 0, 0.04, 0.05);
      hiss(0, 0.04, 0.06, 900, 1.2);
      tone('sine', 880, 1320, 0.03, 0.12, 0.05);
    },
    unflag() {
      tone('triangle', 660, 330, 0, 0.09, 0.09);
      hiss(0, 0.04, 0.05, 1100, 1);
    },
    chord() {
      [523.25, 659.25, 783.99].forEach((f, i) => tone('triangle', f, f, i * 0.035, 0.14, 0.045));
      hiss(0, 0.05, 0.05, 1800, 0.9);
    },
    hint() {
      tone('sine', 1250, 1250, 0, 0.22, 0.04);
      tone('sine', 1250, 1250, 0.26, 0.18, 0.018);
    },
    boom() {
      tone('sine', 180, 60, 0, 0.3, 0.12);
      tone('sawtooth', 220, 90, 0, 0.35, 0.1);
      hiss(0, 0.6, 0.35, 900, 0.5);
      hiss(0, 0.25, 0.25, 2600, 0.6);
    },
    chain(index) {
      const f = 360 - Math.min(10, index) * 12;
      tone('triangle', f, f * 0.5, 0, 0.16, 0.08);
      hiss(0, 0.12, 0.12, 1600, 0.8);
    },
    clear() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone('triangle', f, f, 0.08 + i * 0.09, i === 4 ? 0.7 : 0.22, 0.06));
      [261.63, 329.63, 392].forEach((f) => tone('sine', f, f, 0.08, 1.1, 0.025));
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startWind();
      else stopWind();
    },
    setMuted(next) {
      muted = next;
      if (muted) stopWind();
      else if (ambienceWanted) startWind();
    },
    close() {
      stopWind();
      const c = ctx;
      ctx = null;
      master = null;
      if (c && c.state !== 'closed') void c.close().catch(() => undefined);
    },
  };
}
