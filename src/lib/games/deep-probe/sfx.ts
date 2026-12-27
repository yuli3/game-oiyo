// 심해 탐사정 / Deep Probe sound. Synthesised with Web Audio, nothing to download.
// Art direction "inside a small steel sphere in the dark: sonar, servos, a camera, the hull taking the weight":
//   select a cockpit switch · ping the sonar going out, a round falling sine · found its echo coming back from metal
//   echo a faint return from far off · sample a scoop and a glassy two-note rise · photo a shutter and a soft chime
//   ring a bright note that climbs with each ring passed · missed a short low buzz · sensor a latch and three beeps
//   bump steel knocking rock · sting a crackle of jellyfish · hot sizzling water · creak the hull groaning
//   low the battery alarm, two pips · scared a swirl of water as an animal bolts · allDone a warm chord
//   clear the lift's motor and a rising arpeggio · fail a sinking reed.
//   hook a winch clunk and the cable going taut · drop the cable snapping and a crate thudding down
//   deliver the crate settling into the cage and a bell · caught a float bumping the arm and a bright pop
//   knock a hollow plastic bonk · cell a soft sonar tick that rises as the map fills · surveyed a sweep and a chord.
// Under play: a deep room hum, the thrusters' whine that follows the throttle, water rushing past, and hot vents.
// One AudioContext per board; every call swallows audio errors, because sound is decoration.

type Ctor = new () => AudioContext;
export interface DiveSound { thrust: number; speed: number; heat: number; creak: number; depth: number; silt: number }
export interface DeepSfx {
  select(): void; ping(): void; found(): void; echo(): void; sample(): void; photo(): void; ring(n?: number): void; missed(): void; sensor(): void;
  hook(): void; drop(): void; deliver(): void; caught(): void; knock(): void; cell(n?: number): void; surveyed(): void;
  bump(power?: number): void; sting(): void; hot(): void; creak(): void; low(): void; scared(): void; allDone(): void; clear(): void; fail(): void;
  setDive(s: DiveSound): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as Window & { webkitAudioContext?: Ctor }).webkitAudioContext;
}
const unit = (v: number) => Math.max(0, Math.min(1, v));

export function createDeepSfx(resolveCtor: () => Ctor | undefined = defaultCtor): DeepSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let wanted = false;
  let room: { nodes: AudioScheduledSourceNode[]; gain: GainNode; hum: GainNode; whine: GainNode; whineTones: OscillatorNode[]; rush: GainNode; rushBand: BiquadFilterNode; sizzle: GainNode; groan: number } | null = null;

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
        const len = Math.floor(ctx.sampleRate * 2.4);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch { return null; }
  };

  const envelope = (c: AudioContext, t: number, dur: number, vol: number, attack: number) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  };
  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.006) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + start;
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      o.connect(envelope(c, t, dur, vol, attack)).connect(master);
      o.start(t); o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };
  const hiss = (start: number, dur: number, vol: number, hz: number, q = 1, type: BiquadFilterType = 'bandpass', sweepTo?: number, attack = 0.006) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(hz, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      f.Q.value = q;
      s.connect(f).connect(envelope(c, t, dur, vol, attack)).connect(master);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };
  /** Glass: a clean sine with a quiet fifth above. */
  const glass = (start: number, f: number, dur: number, vol: number) => { tone('sine', f, f, start, dur, vol, 0.008); tone('sine', f * 3, f * 3, start, dur * 0.4, vol * 0.18, 0.008); };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 1.5);
      gain.connect(master);
      const nodes: AudioScheduledSourceNode[] = [];
      const layer = (type: BiquadFilterType, hz: number, q: number, level: number, from = 0) => {
        const s = c.createBufferSource();
        s.buffer = noise; s.loop = true;
        const f = c.createBiquadFilter();
        f.type = type; f.frequency.value = hz; f.Q.value = q;
        const g = c.createGain();
        g.gain.value = level;
        s.connect(f).connect(g).connect(gain);
        s.start(c.currentTime, from);
        nodes.push(s);
        return { f, g };
      };
      // The room: low water pressing in, and a pump far off.
      const hum = layer('bandpass', 320, 0.6, 0.5, 0.3).g;
      const pump = c.createOscillator();
      pump.type = 'triangle'; pump.frequency.value = 233;
      const pumpGain = c.createGain(); pumpGain.gain.value = 0.05;
      pump.connect(pumpGain).connect(gain); pump.start(); nodes.push(pump);
      const rush = layer('bandpass', 700, 0.6, 0.02, 1.1);
      const sizzle = layer('bandpass', 2600, 0.8, 0.0001, 1.7).g;
      const whine = c.createGain();
      whine.gain.value = 0.02;
      whine.connect(gain);
      const whineTones = [420, 423.5, 840].map((f, i) => {
        const o = c.createOscillator();
        o.type = i === 2 ? 'sine' : 'triangle';
        o.frequency.value = f;
        const g = c.createGain();
        g.gain.value = [0.3, 0.25, 0.12][i];
        o.connect(g).connect(whine);
        o.start();
        nodes.push(o);
        return o;
      });
      room = { nodes, gain, hum, whine, whineTones, rush: rush.g, rushBand: rush.f, sizzle, groan: 0 };
    } catch { /* decoration */ }
  };
  const stopRoom = () => {
    if (!room || !ctx) return;
    const r = room;
    room = null;
    try {
      r.gain.gain.cancelScheduledValues(ctx.currentTime);
      r.gain.gain.setValueAtTime(Math.max(0.0001, r.gain.gain.value), ctx.currentTime);
      r.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      r.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.55));
    } catch { /* decoration */ }
  };

  return {
    select() { tone('triangle', 1250, 1190, 0, 0.055, 0.12); hiss(0, 0.03, 0.08, 4200, 2.2); },
    ping() { tone('sine', 1480, 1180, 0, 0.9, 0.2, 0.004); tone('sine', 2960, 2360, 0, 0.25, 0.04, 0.004); },
    found() { tone('sine', 1180, 1170, 0, 0.32, 0.14, 0.01); tone('sine', 1180, 1170, 0.36, 0.5, 0.1, 0.01); glass(0.2, 1760, 0.45, 0.06); },
    echo() { tone('sine', 1100, 1050, 0, 0.45, 0.06, 0.03); },
    sample() {
      hiss(0, 0.22, 0.2, 420, 0.8, 'bandpass', 1400, 0.01);
      tone('triangle', 180, 120, 0, 0.18, 0.14, 0.004);
      glass(0.16, 784, 0.36, 0.12); glass(0.3, 1174.7, 0.5, 0.12);
    },
    photo() {
      hiss(0, 0.04, 0.3, 3500, 1.2, 'bandpass', undefined, 0.002);
      tone('square', 2100, 1900, 0, 0.025, 0.05, 0.002);
      hiss(0.07, 0.05, 0.22, 2600, 1.4, 'bandpass', undefined, 0.002);
      glass(0.16, 1046.5, 0.5, 0.1);
    },
    ring(n = 1) {
      const f = 523.3 * 2 ** (Math.min(7, Math.max(0, n - 1)) * 2 / 12);
      glass(0, f, 0.45, 0.14); glass(0.08, f * 1.5, 0.38, 0.08);
    },
    missed() { tone('sawtooth', 330, 290, 0, 0.22, 0.05, 0.01); tone('triangle', 415, 370, 0, 0.22, 0.1, 0.01); },
    sensor() {
      tone('square', 900, 860, 0, 0.05, 0.05, 0.003); hiss(0, 0.08, 0.14, 1800, 2);
      for (let i = 0; i < 3; i += 1) tone('sine', 1568, 1568, 0.18 + i * 0.14, 0.08, 0.1, 0.006);
    },
    hook() { tone('triangle', 420, 300, 0, 0.16, 0.12, 0.004); hiss(0, 0.12, 0.16, 1400, 2, 'bandpass', 900, 0.004); tone('sawtooth', 440, 660, 0.12, 0.35, 0.04, 0.03); glass(0.3, 1174.7, 0.3, 0.06); },
    drop() { tone('square', 1400, 500, 0, 0.08, 0.06, 0.002); tone('triangle', 330, 200, 0.1, 0.3, 0.14, 0.004); hiss(0.1, 0.3, 0.22, 1300, 1, 'bandpass', 700, 0.004); },
    deliver() { tone('triangle', 140, 100, 0, 0.25, 0.16, 0.004); hiss(0, 0.1, 0.1, 1200, 2); [659.3, 987.8].forEach((f, i) => glass(0.2 + i * 0.12, f, 0.6, 0.12)); },
    caught() { tone('sine', 300, 240, 0, 0.12, 0.14, 0.004); tone('sine', 880, 1320, 0.08, 0.16, 0.1, 0.006); glass(0.2, 1318.5, 0.45, 0.1); },
    knock() { tone('sine', 420, 300, 0, 0.16, 0.16, 0.003); tone('triangle', 840, 620, 0, 0.1, 0.06, 0.003); },
    cell(n = 1) { const f = 880 * 2 ** (Math.min(15, Math.max(0, n - 1)) / 15); tone('sine', f, f * 0.98, 0, 0.12, 0.07, 0.006); },
    surveyed() { tone('sine', 600, 1500, 0, 0.45, 0.06, 0.03); [523.3, 784, 1046.5].forEach((f, i) => glass(0.3 + i * 0.07, f, 0.8, 0.09)); },
    bump(power = 0.6) {
      const p = 0.4 + 0.6 * unit(power);
      tone('triangle', 280, 180, 0, 0.3, 0.24 * p, 0.003);
      tone('sine', 612, 590, 0, 0.5, 0.08 * p, 0.003);
      hiss(0, 0.18, 0.3 * p, 1100, 1, 'bandpass', 520, 0.003);
    },
    sting() { for (let i = 0; i < 6; i += 1) hiss(i * 0.035, 0.03, 0.18, 3000 + i * 400, 3, 'bandpass', undefined, 0.002); tone('sawtooth', 880, 620, 0, 0.2, 0.04, 0.004); },
    hot() { hiss(0, 0.6, 0.14, 3200, 1.2, 'bandpass', 2400, 0.05); tone('sine', 300, 340, 0, 0.5, 0.05, 0.05); },
    creak() { tone('sawtooth', 185, 160, 0, 0.75, 0.05, 0.12); tone('triangle', 370, 300, 0.05, 0.7, 0.09, 0.12); hiss(0, 0.6, 0.05, 620, 3, 'bandpass', 420, 0.1); },
    low() { tone('square', 988, 988, 0, 0.09, 0.05); tone('square', 784, 784, 0.16, 0.12, 0.05); },
    scared() { hiss(0, 0.5, 0.16, 500, 0.9, 'bandpass', 1600, 0.06); tone('sine', 260, 180, 0, 0.4, 0.06, 0.05); },
    allDone() { [392, 493.9, 587.3].forEach((f, i) => glass(i * 0.05, f, 1.0, 0.09)); },
    clear() {
      tone('sawtooth', 220, 330, 0, 0.8, 0.04, 0.2); hiss(0, 0.8, 0.06, 500, 1, 'bandpass', 900, 0.2);
      [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => glass(0.5 + i * 0.12, f, 0.8, 0.09));
    },
    fail() {
      tone('sawtooth', 392, 196, 0, 1.0, 0.045, 0.04);
      tone('triangle', 330, 165, 0.05, 1.0, 0.12, 0.04);
      hiss(0.1, 0.9, 0.06, 700, 0.7, 'bandpass', 320, 0.1);
    },
    setDive(s) {
      if (!room || !ctx) return;
      try {
        const t = ctx.currentTime + 0.09;
        const to = (p: AudioParam, v: number) => p.linearRampToValueAtTime(v, t);
        to(room.hum.gain, 0.4 + 0.4 * unit(s.depth));
        to(room.whine.gain, 0.015 + 0.16 * unit(s.thrust));
        const rev = 0.8 + 0.7 * unit(s.thrust);
        [420, 423.5, 840].forEach((f, i) => to(room!.whineTones[i].frequency, f * rev));
        to(room.rush.gain, 0.01 + 0.3 * unit(s.speed) + 0.1 * unit(s.silt));
        to(room.rushBand.frequency, 500 + 900 * unit(s.speed));
        to(room.sizzle.gain, 0.0001 + 0.2 * unit(s.heat));
        // Deep under its rating the hull groans now and then, more often the worse it gets.
        if (s.creak > 0.15 && ctx.currentTime > room.groan) {
          room.groan = ctx.currentTime + 2.6 - 1.8 * unit(s.creak);
          tone('sawtooth', 185 + 60 * s.creak, 160 + 40 * s.creak, 0, 0.7, 0.03 + 0.04 * unit(s.creak), 0.12);
        }
      } catch { /* decoration */ }
    },
    setAmbience(on) { wanted = on; if (on && !muted) startRoom(); else stopRoom(); },
    setMuted(value) { muted = value; if (muted) stopRoom(); else if (wanted) startRoom(); },
    close() {
      stopRoom();
      try { void ctx?.close(); } catch { /* decoration */ }
      ctx = null; master = null;
    },
  };
}
