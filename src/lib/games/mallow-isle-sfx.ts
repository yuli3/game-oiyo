// Mallow Isle sound (2026-12-07, indie bar 2). Synthesised with Web Audio, nothing to download.
// Art direction: "a marshmallow meadow" — soft clay ground, seed pouches, a straw broom and a
// little brass bell on the island post. Everything is round and quiet; nothing should startle.
//   tool      picking a tool from the pouch: a small wooden tick
//   raise     ground pushed up: a soft puff that rises
//   lower     ground pressed down: a soft squish that sinks
//   place     a tree, flowers or a bench set down: a seed plop with a plucked note
//   erase     tidying a decoration away: two straw-broom strokes
//   blocked   no room there (crowded, shoreline, full): a muted double knock on wood
//   goal      an island goal reached: three bell notes climbing
//   sell      goods sold: a handful of coins into a wooden tray
//   grow      a bed gets better: a rising pluck; doubled adds a small chord
//   water     the watering can: a soft patter
//   find      something picked up: two glassy notes; a new one gets a third
//   light     a lighthouse lit: a warm swell, then the bell
//   sail      the boat leaves: canvas and a wave
//   allGoals  every goal reached: a longer bell phrase with a sparkle tail
// Ambience: a sea breeze with a slow, soft pad chord and a rare bird, quiet under play.
// One AudioContext per island; sound is decoration, so every call swallows audio errors.

type Ctor = new () => AudioContext;

export const MALLOW_SOUND_MUTED_KEY = "oiyo:mallow-isle:sound-muted:v1";

export interface MallowIsleSfx {
  tool(): void;
  raise(): void;
  lower(): void;
  place(kind?: "tree" | "flowers" | "bench"): void;
  erase(): void;
  blocked(): void;
  goal(): void;
  allGoals(): void;
  sell(): void;
  grow(doubled?: boolean): void;
  water(): void;
  find(isNew?: boolean): void;
  light(): void;
  sail(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

/** The remembered mute (a viewer preference, not the island save). Storage blocked: not muted. */
export function readMallowMuted(): boolean {
  try { return window.localStorage.getItem(MALLOW_SOUND_MUTED_KEY) === "1"; } catch { return false; }
}

export function writeMallowMuted(muted: boolean): void {
  try { window.localStorage.setItem(MALLOW_SOUND_MUTED_KEY, muted ? "1" : "0"); } catch { /* private mode */ }
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

// A soft pad progression in a comfortable mid register (an octave above the old loop, so a
// phone speaker plays it): Dm9, C, Am7, Bb-ish, as plain triads.
const PAD = [
  [293.66, 349.23, 440],
  [261.63, 329.63, 392],
  [220, 293.66, 349.23],
  [233.08, 311.13, 392],
];

export function createMallowIsleSfx(resolveCtor: () => Ctor | undefined = defaultCtor): MallowIsleSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let room: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timers: ReturnType<typeof setTimeout>[]; chord: number } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // No AudioContext before the player has touched the page.
        const activation = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 1.2);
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

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, dest?: AudioNode) => {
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
      o.connect(g).connect(dest ?? master);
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
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.5);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // The island post bell: a clear fundamental and a faint inharmonic shimmer.
  const bell = (start: number, f: number, vol: number, dur = 0.7) => {
    tone("sine", f, f, start, dur, vol);
    tone("sine", f * 2.76, f * 2.76, start, dur * 0.35, vol * 0.22);
  };

  const scheduleChord = () => {
    const c = ctx;
    if (!room || !c || muted) return;
    const chord = PAD[room.chord % PAD.length];
    room.chord += 1;
    try {
      const t = c.currentTime + 0.02;
      chord.forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = i === 1 ? "triangle" : "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16 / (i + 1), t + 1.2);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 5.6);
        o.connect(g).connect(room!.gain);
        o.start(t);
        o.stop(t + 5.7);
      });
    } catch { /* decoration */ }
    room.timers.push(setTimeout(scheduleChord, 6000));
  };

  const scheduleBird = () => {
    const c = ctx;
    if (!room || !c || muted) return;
    try {
      const t = c.currentTime + 0.02;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(1180, t);
      o.frequency.exponentialRampToValueAtTime(1780, t + 0.16);
      o.frequency.exponentialRampToValueAtTime(1260, t + 0.36);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g).connect(room.gain);
      o.start(t);
      o.stop(t + 0.45);
    } catch { /* decoration */ }
    room.timers.push(setTimeout(scheduleBird, 11000));
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.06, c.currentTime + 2.5);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 820;
      bp.Q.value = 0.6;
      const airGain = c.createGain();
      airGain.gain.value = 0.22;
      air.connect(bp).connect(airGain).connect(gain);
      air.start();
      room = { nodes: [air], gain, timers: [], chord: 0 };
      scheduleChord();
      room.timers.push(setTimeout(scheduleBird, 3500));
    } catch { /* decoration */ }
  };

  const stopRoom = () => {
    if (!room || !ctx) return;
    const r = room;
    room = null;
    r.timers.forEach((id) => clearTimeout(id));
    try {
      r.gain.gain.cancelScheduledValues(ctx.currentTime);
      r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), ctx.currentTime);
      r.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      r.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    tool() {
      hiss(0, 0.03, 0.22, 2600, 3);
      tone("sine", 990, 880, 0, 0.05, 0.08);
    },
    raise() {
      // A puff of air that climbs, over a soft clay body gliding up.
      hiss(0, 0.13, 0.2, 520, 1.4, "bandpass", 1500, 0.02);
      tone("triangle", 260, 390, 0, 0.12, 0.05);
    },
    lower() {
      // A squish that sinks: darker, a touch longer, gliding down.
      hiss(0, 0.16, 0.24, 1300, 1.2, "lowpass", 420, 0.01);
      tone("sine", 420, 250, 0, 0.15, 0.07);
      tone("sine", 840, 500, 0, 0.08, 0.02);
    },
    place(kind = "tree") {
      // A seed plop, then a plucked note: the pitch says what was placed.
      const pluck = kind === "bench" ? 523.25 : kind === "flowers" ? 783.99 : 659.25;
      tone("sine", 360, 720, 0, 0.06, 0.09);
      hiss(0, 0.03, 0.08, 1800, 2);
      tone("triangle", pluck, pluck, 0.05, 0.28, 0.06);
      tone("sine", pluck * 2, pluck * 2, 0.05, 0.12, 0.015);
    },
    erase() {
      hiss(0, 0.08, 0.22, 3200, 0.9, "bandpass", 2200, 0.015);
      hiss(0.1, 0.09, 0.18, 2800, 0.9, "bandpass", 1900, 0.015);
    },
    blocked() {
      // Two muted knocks on wood, the second lower: "not here".
      tone("triangle", 392, 330, 0, 0.09, 0.07);
      hiss(0, 0.02, 0.05, 1500, 2);
      tone("triangle", 311.13, 262, 0.12, 0.12, 0.07);
      hiss(0.12, 0.02, 0.05, 1200, 2);
    },
    goal() {
      [1046.5, 1318.51, 1567.98].forEach((f, i) => bell(i * 0.11, f, 0.045, 0.6));
    },
    allGoals() {
      [783.99, 1046.5, 1318.51, 1567.98, 2093].forEach((f, i) => bell(i * 0.13, f, 0.045, 1.0));
      for (let i = 0; i < 10; i += 1) hiss(0.7 + i * 0.06, 0.05, 0.04, 3000 + i * 250, 2);
    },
    sell() {
      [1760, 2093, 1864.66, 2349.32].forEach((f, i) => {
        tone("sine", f, f * 0.99, i * 0.045, 0.16, 0.045);
        tone("sine", f * 1.51, f * 1.5, i * 0.045, 0.07, 0.016);
        hiss(i * 0.045, 0.02, 0.05, 3800, 3);
      });
      tone("triangle", 330, 262, 0.17, 0.1, 0.05);
    },
    grow(doubled = false) {
      tone("triangle", 523.25, 659.25, 0, 0.1, 0.06);
      tone("sine", 1046.5, 1318.51, 0.02, 0.12, 0.03);
      hiss(0, 0.04, 0.06, 2200, 2);
      if (doubled) [783.99, 987.77, 1174.66].forEach((f, i) => bell(0.09 + i * 0.07, f, 0.045, 0.5));
    },
    water() {
      for (let i = 0; i < 9; i += 1) {
        hiss(i * 0.055, 0.09, 0.13, 2400 + ((i * 7) % 5) * 380, 2.4);
        tone("sine", 900 + ((i * 5) % 7) * 90, 640, i * 0.055 + 0.01, 0.06, 0.055);
      }
    },
    find(isNew = false) {
      bell(0, 1318.51, 0.05, 0.5);
      bell(0.1, 1760, 0.05, 0.6);
      if (isNew) { bell(0.2, 2217.46, 0.045, 0.8); for (let i = 0; i < 6; i += 1) hiss(0.24 + i * 0.05, 0.04, 0.04, 3400 + i * 300, 2); }
    },
    light() {
      // The lamp catches: breath, warm swell, then the harbour bell answers.
      hiss(0, 0.5, 0.14, 500, 0.8, "bandpass", 1600, 0.2);
      [261.63, 392, 523.25].forEach((f, i) => tone("triangle", f, f, 0.18 + i * 0.09, 1.3, 0.045));
      [1046.5, 1567.98, 2093].forEach((f, i) => bell(0.75 + i * 0.16, f, 0.045, 0.9));
    },
    sail() {
      hiss(0, 0.6, 0.18, 420, 0.7, "bandpass", 1100, 0.22);
      hiss(0.32, 0.55, 0.12, 1300, 0.7, "bandpass", 520, 0.16);
      tone("sine", 330, 440, 0.06, 0.4, 0.035);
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
