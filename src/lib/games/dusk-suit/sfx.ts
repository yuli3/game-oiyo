// 노을 슈트 / Dusk Suit sound. Synthesised with Web Audio, nothing to download.
// Art direction "a warm city at dusk heard from the air: brass suit, glass towers, wind and far traffic".
//   select   a panel is touched: a fingertip on the visor
//   ring     a ring is passed: a bright bell pair with a gust through it
//   pickup   someone takes your hand: a warm rising third
//   drop     they are set down safely: two settling notes and a soft step
//   tag      the drone is caught: a quick electric snap
//   boost    the back jets light: a thump and a rising roar
//   dry      the charge runs out: the jets sputter
//   bump     a wall is grazed: a metal knock
//   crash    the suit gives out: a heavy thud and falling debris
//   clear    the stage is done: a brass call and glass sparkle
//   timeout  time ran out: a falling reed
// Under play: the city (a low traffic hum and the odd far horn), the wind that grows with speed, and the
// hover jets, whose hiss follows the thrust. One AudioContext per board; every call swallows audio errors.

type Ctor = new () => AudioContext;

export interface SuitSfx {
  select(): void;
  ring(): void;
  pickup(): void;
  drop(): void;
  tag(): void;
  boost(): void;
  dry(): void;
  bump(power?: number): void;
  crash(): void;
  clear(): void;
  timeout(): void;
  /** Thrust 0..1, speed 0..1 and whether the back jets are lit; called every frame while flying. */
  setFlight(thrust: number, speed: number, boosting: boolean): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createSuitSfx(resolveCtor: () => Ctor | undefined = defaultCtor): SuitSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let room: { nodes: AudioScheduledSourceNode[]; gain: GainNode; jet: GainNode; jetBand: BiquadFilterNode; air: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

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
        const len = Math.floor(ctx.sampleRate * 1.2);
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

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.004) => {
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = 'bandpass', sweepTo?: number, attack = 0.003) => {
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

  const bell = (start: number, f: number, vol: number, dur = 0.6) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.4, f * 2.4, start, dur * 0.35, vol * 0.3);
  };
  const brass = (start: number, f: number, vol: number, dur: number) => {
    tone('sawtooth', f, f, start, dur, vol * 0.4, 0.025);
    tone('triangle', f / 2, f / 2, start, dur, vol, 0.025);
  };

  const horn = () => {
    if (!room) return;
    // A far car horn or a ferry, very quiet, every so often.
    const f = 311 + Math.random() * 120;
    tone('sawtooth', f, f * 0.99, 0, 0.5, 0.004, 0.05);
    tone('sawtooth', f * 1.26, f * 1.25, 0, 0.5, 0.003, 0.05);
    room.timer = setTimeout(horn, 6500 + Math.random() * 5000);
  };

  const loopNoise = (c: AudioContext, filter: BiquadFilterType, hz: number, q: number, out: AudioNode) => {
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = filter;
    f.frequency.value = hz;
    f.Q.value = q;
    s.connect(f).connect(out);
    s.start();
    return { s, f };
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.03, c.currentTime + 1.5);
      gain.connect(master);
      const nodes: AudioScheduledSourceNode[] = [];
      // The city: traffic far below, a band of noise with a slow low hum.
      const city = c.createGain();
      city.gain.value = 0.25;
      city.connect(gain);
      nodes.push(loopNoise(c, 'bandpass', 380, 0.6, city).s);
      for (const [f, v] of [[233.1, 0.05], [233.8, 0.04], [349.2, 0.02]] as const) {
        const o = c.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const g = c.createGain();
        g.gain.value = v;
        o.connect(g).connect(gain);
        o.start();
        nodes.push(o);
      }
      // Wind past the helmet, louder with speed.
      const air = c.createGain();
      air.gain.value = 0.08;
      air.connect(gain);
      nodes.push(loopNoise(c, 'bandpass', 900, 0.4, air).s);
      // The hover jets: a breathy hiss that follows thrust.
      const jet = c.createGain();
      jet.gain.value = 0.12;
      jet.connect(gain);
      const j = loopNoise(c, 'bandpass', 1400, 0.9, jet);
      nodes.push(j.s);
      room = { nodes, gain, jet, jetBand: j.f, air, timer: null };
      room.timer = setTimeout(horn, 3000);
    } catch { /* decoration */ }
  };

  const stopRoom = () => {
    if (!room || !ctx) return;
    const h = room;
    room = null;
    if (h.timer) clearTimeout(h.timer);
    try {
      h.gain.gain.cancelScheduledValues(ctx.currentTime);
      h.gain.gain.setValueAtTime(Math.max(0.0001, h.gain.gain.value), ctx.currentTime);
      h.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      h.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.55));
    } catch { /* decoration */ }
  };

  return {
    select() {
      tone('triangle', 1760, 1680, 0, 0.06, 0.12);
      hiss(0, 0.025, 0.08, 6000, 2);
    },
    ring() {
      bell(0, 1318.5, 0.08, 0.45);
      bell(0.07, 1975.5, 0.06, 0.5);
      hiss(0, 0.22, 0.06, 4200, 1.4, 'bandpass', 7000, 0.03);
    },
    pickup() {
      tone('triangle', 523.25, 523.25, 0, 0.3, 0.16, 0.02);
      tone('triangle', 659.25, 659.25, 0.12, 0.45, 0.16, 0.02);
      tone('sine', 1046.5, 1046.5, 0.12, 0.35, 0.05, 0.02);
    },
    drop() {
      tone('sine', 880, 880, 0, 0.22, 0.12, 0.01);
      tone('sine', 659.25, 659.25, 0.16, 0.42, 0.14, 0.01);
      hiss(0.16, 0.09, 0.12, 700, 1.2);
    },
    tag() {
      tone('square', 1800, 600, 0, 0.12, 0.05);
      tone('sawtooth', 2400, 900, 0.03, 0.14, 0.04);
      hiss(0, 0.12, 0.16, 5200, 2.5, 'bandpass', 2600);
    },
    boost() {
      tone('triangle', 300, 220, 0, 0.16, 0.12, 0.004);
      tone('sawtooth', 220, 440, 0.04, 0.5, 0.025, 0.05);
      hiss(0, 0.62, 0.32, 700, 0.9, 'lowpass', 2000, 0.03);
    },
    dry() {
      for (let i = 0; i < 4; i += 1) hiss(i * 0.07, 0.045, 0.2 - i * 0.03, 1700 - i * 200, 1.6);
      tone('triangle', 520, 260, 0, 0.32, 0.08, 0.01);
    },
    bump(power = 0.5) {
      const p = Math.max(0.3, Math.min(1, power));
      tone('triangle', 420, 300, 0, 0.14, 0.18 * p);
      tone('sine', 1250, 1150, 0, 0.12, 0.06 * p);
      hiss(0, 0.08, 0.2 * p, 1500, 1.4);
    },
    crash() {
      tone('triangle', 300, 150, 0, 0.45, 0.14, 0.004);
      hiss(0, 0.3, 0.34, 1200, 0.8, 'bandpass', 420);
      for (let i = 0; i < 7; i += 1) hiss(0.08 + i * 0.07, 0.06, 0.06, 2200 + ((i * 5) % 4) * 600, 2.4);
    },
    clear() {
      [392, 523.25, 659.25, 783.99].forEach((f, i) => brass(i * 0.12, f, 0.06, 0.45));
      brass(0.5, 1046.5, 0.05, 0.8);
      [2093, 2637, 3136].forEach((f, i) => bell(0.6 + i * 0.09, f, 0.03, 0.7));
    },
    timeout() {
      tone('sawtooth', 349.2, 174.6, 0, 0.95, 0.035, 0.04);
      tone('sine', 370, 185, 0.05, 0.9, 0.05, 0.04);
    },
    setFlight(thrust, speed, boosting) {
      if (!room || !ctx) return;
      try {
        const t = ctx.currentTime + 0.08;
        const th = Math.max(0, Math.min(1, thrust));
        const sp = Math.max(0, Math.min(1, speed));
        room.jet.gain.linearRampToValueAtTime(0.06 + th * (boosting ? 0.55 : 0.28), t);
        room.jetBand.frequency.linearRampToValueAtTime(boosting ? 700 + sp * 600 : 1200 + th * 900, t);
        room.air.gain.linearRampToValueAtTime(0.05 + sp * sp * 0.6, t);
      } catch { /* decoration */ }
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
