// 고철 기사단 sound. Synthesised with Web Audio, nothing to download.
// Art direction "night harbour scrapyard: rust, steel and diesel":
//   tap      a relay click on a cockpit switch
//   move     a short servo whirr as a mech strides
//   rivet    the rivet gun: a hard, bright crack with a metallic ring
//   scatter  the scatter gun: a burst of gravel-like pellets
//   clank    the hammer lands: a heavy steel clang
//   mortar   a hollow tube thump, then the shell's falling whistle
//   hit      a round strikes plating: a short dull ping
//   break    a part tears off: a twisting metal snap with sparks
//   boom     a mech goes down: a low, crunchy blast with debris
//   alarm    an enemy spots us: two klaxon beeps
//   start    a sortie: engines spinning up
//   win      a yard secured: a rising brass call
//   lose     the squad is lost: a sinking, detuned groan
// One AudioContext per game; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export const SCRAP_KNIGHTS_CUES = ['tap', 'move', 'rivet', 'scatter', 'clank', 'mortar', 'hit', 'break', 'boom', 'alarm', 'start', 'win', 'lose'] as const;
export type ScrapKnightsCue = (typeof SCRAP_KNIGHTS_CUES)[number];

export interface ScrapKnightsSfx {
  play(cue: ScrapKnightsCue): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createScrapKnightsSfx(resolveCtor: () => Ctor | undefined = defaultCtor): ScrapKnightsSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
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

  // every voice starts from silence with a 6 ms ramp: a full-level start clicks on phone speakers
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

  const hiss = (start: number, dur: number, vol: number, hz: number, q = 1, sweepTo?: number) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(hz, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.006, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const cues: Record<ScrapKnightsCue, () => void> = {
    tap: () => { tone('square', 1800, 1500, 0, 0.04, 0.05); hiss(0, 0.03, 0.08, 3000, 2); },
    move: () => { tone('sawtooth', 260, 420, 0, 0.16, 0.05); hiss(0, 0.14, 0.05, 1200, 3, 2000); },
    rivet: () => { hiss(0, 0.07, 0.35, 2600, 1.2); tone('square', 1400, 900, 0, 0.09, 0.08); tone('triangle', 2400, 2350, 0.02, 0.18, 0.04); },
    scatter: () => { for (let i = 0; i < 4; i += 1) hiss(i * 0.025, 0.06, 0.22, 1600 + i * 300, 1.5); tone('square', 700, 300, 0, 0.12, 0.06); },
    clank: () => { tone('square', 420, 300, 0, 0.18, 0.09); tone('triangle', 1250, 1200, 0, 0.28, 0.06); hiss(0, 0.08, 0.18, 1800, 2); },
    mortar: () => { tone('sine', 300, 180, 0, 0.12, 0.2); hiss(0, 0.1, 0.12, 700, 1); tone('sine', 2200, 900, 0.12, 0.38, 0.04); },
    hit: () => { tone('triangle', 900, 600, 0, 0.1, 0.1); hiss(0, 0.05, 0.12, 2200, 2); },
    break: () => { hiss(0, 0.22, 0.25, 3200, 1.5, 900); tone('sawtooth', 700, 220, 0, 0.26, 0.07); tone('triangle', 1900, 1800, 0.03, 0.2, 0.04); },
    boom: () => { hiss(0, 0.5, 0.4, 900, 0.8, 300); tone('sawtooth', 320, 120, 0, 0.45, 0.12); for (let i = 0; i < 3; i += 1) hiss(0.12 + i * 0.07, 0.05, 0.1, 2500 - i * 400, 3); },
    alarm: () => { tone('square', 740, 740, 0, 0.11, 0.06); tone('square', 740, 740, 0.15, 0.11, 0.06); },
    start: () => { tone('sawtooth', 180, 520, 0, 0.5, 0.06); hiss(0, 0.45, 0.06, 800, 1.5, 2400); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i * 0.12, 0.32, 0.1)); tone('square', 1047, 1047, 0.48, 0.5, 0.04); },
    lose: () => { tone('sawtooth', 440, 260, 0, 0.7, 0.07); tone('sawtooth', 452, 250, 0, 0.7, 0.05); tone('triangle', 330, 196, 0.3, 0.8, 0.07); },
  };

  return {
    play(cue) { if (!muted) cues[cue](); },
    setMuted(m) { muted = m; },
    close() { try { void ctx?.close(); } catch { /* ignore */ } ctx = null; master = null; },
  };
}
