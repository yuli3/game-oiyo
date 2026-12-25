// True Orbit sound. Synthesised with Web Audio, nothing to download.
// Art direction "headset and hull": what a crew would hear, the radio in the headset and the craft around them.
//   tick     a dial moves one notch          select   a switch on the panel
//   lock     the computer has an answer      ignite   the engine lights, heard through the hull
//   beep     the tone that opened and closed each radio call from Houston (2,525 and 2,475 Hz)
//   pass     closest approach: a rising sweep, like a radio signal bending past a world
//   near     30 m to go: two calls            contact  the feet meet the ground
//   cut      the engine stops: valves shut   crash    the hull gives way               clear    the mission is done
//   miss     the pass was wide
// Ambience: cabin fans and a quiet hum. The landing engine is a steady roar that follows the throttle.
type Ctor = new () => AudioContext;

export interface OrbitSfx {
  tick(): void;
  select(): void;
  lock(): void;
  ignite(power?: number): void;
  cut(): void;
  beep(end?: boolean): void;
  pass(): void;
  near(): void;
  contact(): void;
  crash(): void;
  clear(): void;
  miss(): void;
  /** 0 to 1; 0 stops it. */
  setEngine(power: number): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}
interface Loop {
  gain: GainNode;
  nodes: AudioScheduledSourceNode[];
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as Window & { webkitAudioContext?: Ctor }).webkitAudioContext;
}

export function createOrbitSfx(resolveCtor: () => Ctor | undefined = defaultCtor): OrbitSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let wanted = false;
  let cabin: Loop | null = null;
  let engine: Loop | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // Browsers block sound before the first touch, and opening a context costs time while loading.
        const touched = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (touched && !touched.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };
  // Sound is decoration: a browser that refuses a node must not stop the game.
  const quietly = (f: (c: AudioContext, out: GainNode, n: AudioBuffer) => void) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      f(c, master, noise);
    } catch {
      // Play on without this sound.
    }
  };
  const envelope = (c: AudioContext, t: number, dur: number, vol: number, attack: number) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  };
  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.006) =>
    quietly((c, out) => {
      const t = c.currentTime + start;
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      o.connect(envelope(c, t, dur, vol, attack)).connect(out);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  const hiss = (start: number, dur: number, vol: number, hz: number, q: number, type: BiquadFilterType = 'bandpass', sweep?: number, attack = 0.004) =>
    quietly((c, out, n) => {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = n;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(hz, t);
      if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
      f.Q.value = q;
      s.connect(f).connect(envelope(c, t, dur, vol, attack)).connect(out);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    });
  const stop = (l: Loop | null, over: number) => {
    if (!l || !ctx) return;
    try {
      const t = ctx.currentTime;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setValueAtTime(Math.max(0.0001, l.gain.gain.value), t);
      l.gain.gain.exponentialRampToValueAtTime(0.0001, t + over);
      l.nodes.forEach((n) => n.stop(t + over + 0.05));
    } catch {
      // Already gone.
    }
  };
  const loop = (level: number, over: number, parts: { hz: number; q: number; v: number }[], hums: [number, number][]): Loop | null => {
    let made: Loop | null = null;
    quietly((c, out, n) => {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(level, c.currentTime + over);
      gain.connect(out);
      const nodes: AudioScheduledSourceNode[] = [];
      for (const p of parts) {
        const s = c.createBufferSource();
        s.buffer = n;
        s.loop = true;
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = p.hz;
        f.Q.value = p.q;
        const g = c.createGain();
        g.gain.value = p.v;
        s.connect(f).connect(g).connect(gain);
        s.start();
        nodes.push(s);
      }
      for (const [hz, v] of hums) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = hz;
        const g = c.createGain();
        g.gain.value = v;
        o.connect(g).connect(gain);
        o.start();
        nodes.push(o);
      }
      made = { gain, nodes };
    });
    return made;
  };
  const openCabin = () => {
    if (!cabin) cabin = loop(0.016, 1.6, [{ hz: 480, q: 0.6, v: 0.5 }, { hz: 1500, q: 0.8, v: 0.16 }], [[233, 0.05], [349.5, 0.022], [466, 0.012]]);
  };
  const closeCabin = () => {
    stop(cabin, 0.6);
    cabin = null;
  };
  const cutEngine = () => {
    stop(engine, 0.25);
    engine = null;
  };

  return {
    tick() {
      hiss(0, 0.022, 0.42, 3000, 4);
      tone('triangle', 1700, 1500, 0, 0.03, 0.09, 0.004);
    },
    select() {
      hiss(0, 0.03, 0.2, 1500, 3);
      hiss(0.055, 0.03, 0.3, 2300, 4);
      tone('triangle', 620, 560, 0, 0.09, 0.07);
    },
    lock() {
      [988, 1318.5, 1976].forEach((f, i) => tone('triangle', f, f, i * 0.07, 0.13, 0.085));
    },
    ignite(power = 1) {
      const p = Math.min(1, Math.max(0.4, power));
      tone('sine', 300, 215, 0, 0.35, 0.2 * p, 0.012);
      hiss(0, 1.5, 0.34 * p, 1500, 0.7, 'lowpass', 520, 0.05);
      hiss(0.04, 0.9, 0.08 * p, 2600, 1, 'bandpass', 1200, 0.08);
    },
    cut() {
      hiss(0, 0.05, 0.42, 1300, 2, 'bandpass', 500);
      tone('triangle', 420, 240, 0, 0.16, 0.16, 0.004);
      hiss(0.03, 0.3, 0.12, 1800, 0.8, 'bandpass', 500, 0.02);
    },
    beep(end = false) {
      const f = end ? 2475 : 2525;
      tone('sine', f, f, 0, 0.25, 0.055, 0.01);
    },
    pass() {
      tone('sine', 420, 1260, 0, 1.3, 0.075, 0.35);
      tone('sine', 634, 1892, 0.06, 1.2, 0.03, 0.4);
      hiss(0, 1.3, 0.09, 700, 2, 'bandpass', 2600, 0.5);
    },
    near() {
      tone('square', 1046.5, 1046.5, 0, 0.09, 0.045, 0.008);
      tone('square', 1046.5, 1046.5, 0.16, 0.09, 0.045, 0.008);
    },
    contact() {
      tone('triangle', 330, 210, 0, 0.24, 0.2, 0.004);
      hiss(0, 0.5, 0.2, 900, 0.8, 'lowpass', 320);
      hiss(0.09, 0.45, 0.05, 3400, 1.4, 'bandpass', 1800);
    },
    crash() {
      tone('sawtooth', 260, 110, 0, 0.45, 0.14, 0.004);
      hiss(0, 0.5, 0.4, 1100, 0.6, 'bandpass', 300);
      for (let i = 0; i < 7; i++) hiss(0.08 + i * 0.075, 0.08, 0.09, 1900 + ((i * 5) % 7) * 430, 5);
    },
    clear() {
      const chord = [392, 493.88, 587.33, 783.99];
      chord.forEach((f, i) => {
        tone('triangle', f, f, i * 0.12, 1.5 - i * 0.12, 0.07, 0.02);
        tone('sine', f * 2, f * 2, i * 0.12 + 0.02, 1.0, 0.03, 0.03);
      });
      tone('sine', 1174.7, 1174.7, 0.55, 1.1, 0.05, 0.03);
    },
    miss() {
      tone('triangle', 466.2, 440, 0, 0.32, 0.1, 0.02);
      tone('triangle', 369.99, 349.2, 0.28, 0.55, 0.1, 0.02);
    },
    setEngine(power) {
      if (power < 0.02 || muted) return cutEngine();
      if (!engine) engine = loop(0.02, 0.15, [{ hz: 340, q: 0.5, v: 1 }, { hz: 1150, q: 0.7, v: 0.35 }], [[221, 0.08]]);
      if (engine && ctx) engine.gain.gain.setTargetAtTime?.(0.02 + 0.09 * power, ctx.currentTime, 0.09);
    },
    setAmbience(on) {
      wanted = on;
      if (on && !muted) openCabin();
      else closeCabin();
    },
    setMuted(value) {
      muted = value;
      if (muted) {
        closeCabin();
        cutEngine();
      } else if (wanted) openCabin();
    },
    close() {
      closeCabin();
      cutEngine();
      try {
        void ctx?.close();
      } catch {
        // Already closed.
      }
      ctx = null;
      master = null;
    },
  };
}
