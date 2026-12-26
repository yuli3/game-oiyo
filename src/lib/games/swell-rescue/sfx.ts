// 너울 구조대 / Swell Rescue sound. Synthesised with Web Audio, nothing to download.
// Art direction "a small wheelhouse at sea: bell buoys, rope, wet deck, a radio voice made of pips":
//   select a switch on the dash · gate a bell buoy struck twice · pickup a hand on the rail, warm rising third
//   hooked a shackle closing on wire · snapped the line parting like a whip · slam the bow falling into a trough
//   surge the roar of a breaker coming from the side · bump rock on hull · home two notes of the harbour horn · cold radio warning pips · clear the full ship's horn and bells
//   whistle a pea whistle over water · doused steam off hot steel · relit a gulp of flame · fast rope running off a drum · closed two shackles and a bright chord
//   torn cloth ripping · short a drum run dry · found a short lift of two notes
//   fail a falling reed · duck a rubber squeak · thunder far off
// Under play: surf that rises with the sea, wind that sings with the gusts, rain on the roof, and the twin diesels.
// One AudioContext per board; every call swallows audio errors, because sound is decoration.

type Ctor = new () => AudioContext;
export interface SeaSound { throttle: number; speed: number; wind: number; sea: number; rain: number; wet: number; tension: number; far: number;
  /** The water cannon, and a fire close by, 0..1. */
  jet: number; fire: number }
export interface SwellSfx {
  select(): void; gate(): void; pickup(): void; hooked(): void; snapped(): void; slam(power?: number): void; bump(power?: number): void; home(): void;
  cold(): void; surge(): void; clear(): void; fail(): void; duck(): void; thunder(): void;
  /** Somebody's whistle: `near` 0 far .. 1 close, `pan` -1 left .. 1 right. */
  whistle(near?: number, pan?: number): void;
  doused(): void; relit(): void; fast(): void; closed(): void; torn(): void; short(): void; found(): void;
  setSea(s: SeaSound): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as Window & { webkitAudioContext?: Ctor }).webkitAudioContext;
}
const unit = (v: number) => Math.max(0, Math.min(1, v));

export function createSwellSfx(resolveCtor: () => Ctor | undefined = defaultCtor): SwellSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let wanted = false;
  let room: {
    nodes: AudioScheduledSourceNode[]; gain: GainNode; surf: GainNode; wind: GainNode; windBand: BiquadFilterNode; rain: GainNode; wash: GainNode; jet: GainNode; fire: GainNode; fireBand: BiquadFilterNode;
    engine: GainNode; engineTones: OscillatorNode[]; creak: number;
  } | null = null;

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
  /** Struck bronze: a hum, a strike note and two out-of-tune partials. */
  const bell = (start: number, f: number, vol: number, dur: number) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.02, f * 2.02, start, dur * 0.6, vol * 0.45);
    tone('sine', f * 2.98, f * 2.98, start, dur * 0.35, vol * 0.3);
    tone('sine', f * 5.4, f * 5.4, start, dur * 0.12, vol * 0.18);
  };
  /** A ship's horn: stacked reeds with a slow mouth. */
  const horn = (start: number, f: number, dur: number, vol: number) => {
    for (const [k, v] of [[1, 1], [1.5, 0.6], [2.003, 0.5], [3.01, 0.22]] as const) tone('sawtooth', f * k * 0.985, f * k, start, dur, vol * v * 0.5, 0.09);
    tone('triangle', f, f, start, dur, vol, 0.09);
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.034, c.currentTime + 1.5);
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
      const surf = layer('bandpass', 480, 0.45, 0.4, 0.7).g;
      const w = layer('bandpass', 760, 2.2, 0.1);
      const rain = layer('highpass', 3600, 0.6, 0.0001, 1.3).g;
      const wash = layer('bandpass', 1500, 0.5, 0.02, 1.9).g;
      const jet = layer('bandpass', 2300, 0.55, 0.0001, 0.4).g;
      const blaze = layer('bandpass', 420, 0.9, 0.0001, 1.1);
      // Two diesels a hair apart, so they beat against each other.
      const engine = c.createGain();
      engine.gain.value = 0.12;
      engine.connect(gain);
      const engineTones = [92, 93.1, 184.6, 277].map((f, i) => {
        const o = c.createOscillator();
        o.type = i < 2 ? 'sawtooth' : 'triangle';
        o.frequency.value = f;
        const g = c.createGain();
        g.gain.value = [0.35, 0.3, 0.5, 0.25][i];
        o.connect(g).connect(engine);
        o.start();
        nodes.push(o);
        return o;
      });
      room = { nodes, gain, surf, wind: w.g, windBand: w.f, rain, wash, jet, fire: blaze.g, fireBand: blaze.f, engine, engineTones, creak: 0 };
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
    select() { tone('triangle', 1180, 1120, 0, 0.055, 0.13); hiss(0, 0.03, 0.09, 4200, 2.2); },
    gate() { bell(0, 698.5, 0.13, 0.85); bell(0.24, 698.5, 0.08, 0.75); hiss(0, 0.03, 0.05, 3000, 2); },
    pickup() {
      tone('triangle', 440, 440, 0, 0.3, 0.17, 0.02);
      tone('triangle', 554.4, 554.4, 0.13, 0.32, 0.15, 0.02);
      tone('triangle', 659.3, 659.3, 0.26, 0.5, 0.17, 0.02);
      hiss(0, 0.3, 0.12, 900, 0.8, 'bandpass', 2400, 0.05);
    },
    hooked() {
      tone('square', 1420, 1380, 0, 0.05, 0.05);
      tone('sine', 2250, 2210, 0.01, 0.28, 0.07);
      tone('square', 980, 960, 0.12, 0.06, 0.06);
      tone('sine', 1610, 1590, 0.13, 0.36, 0.08);
      hiss(0.12, 0.09, 0.14, 2600, 2.4);
    },
    snapped() {
      hiss(0, 0.07, 0.46, 3800, 0.7, 'bandpass', 1200, 0.002);
      tone('sawtooth', 1900, 240, 0, 0.18, 0.09, 0.003);
      hiss(0.07, 0.42, 0.09, 1500, 1.6, 'bandpass', 500, 0.02);
    },
    slam(power = 0.6) {
      const p = 0.35 + 0.65 * unit(power);
      tone('sine', 300, 150, 0, 0.3, 0.2 * p);
      tone('triangle', 430, 220, 0, 0.18, 0.16 * p);
      hiss(0, 0.4, 0.26 * p, 620, 0.6, 'bandpass', 1500, 0.012);
      hiss(0.08, 0.6, 0.09 * p, 3400, 0.6, 'bandpass', 2200, 0.08);
    },
    bump(power = 0.6) {
      const p = 0.4 + 0.6 * unit(power);
      tone('triangle', 260, 170, 0, 0.3, 0.26 * p, 0.003);
      tone('sine', 743, 706, 0, 0.26, 0.1 * p, 0.003);
      hiss(0, 0.2, 0.3 * p, 1100, 1.1, 'bandpass', 480, 0.003);
      hiss(0.1, 0.22, 0.12 * p, 2100, 3);
    },
    home() { horn(0, 220, 0.34, 0.1); horn(0.4, 293.7, 0.6, 0.11); },
    cold() { for (let i = 0; i < 3; i += 1) tone('square', 1568, 1568, i * 0.16, 0.085, 0.045); hiss(0, 0.45, 0.02, 2400, 1.5); },
    surge() { hiss(0, 0.75, 0.2, 520, 0.8, 'bandpass', 1500, 0.24); tone('sine', 196, 330, 0, 0.6, 0.11, 0.18); tone('triangle', 392, 660, 0.05, 0.5, 0.06, 0.16); },
    clear() {
      horn(0, 174.6, 1.0, 0.1); horn(0.12, 220, 0.9, 0.08);
      [698.5, 880, 1046.5, 1396.9].forEach((f, i) => bell(0.45 + i * 0.15, f, 0.07, 0.8));
    },
    fail() {
      tone('sawtooth', 311, 147, 0, 1.0, 0.045, 0.04);
      tone('triangle', 233, 110, 0.05, 1.0, 0.12, 0.04);
      hiss(0.1, 0.9, 0.07, 700, 0.7, 'bandpass', 300, 0.1);
    },
    duck() { tone('triangle', 720, 1080, 0, 0.09, 0.13); tone('triangle', 980, 610, 0.085, 0.13, 0.12); hiss(0, 0.16, 0.03, 1900, 3); },
    whistle(near = 0.6, pan = 0) {
      const c = ensure();
      if (!c || !master || !noise || muted) return;
      const loud = 0.05 + 0.11 * unit(near);
      try {
        const out = c.createGain();
        out.gain.value = 1;
        if (typeof c.createStereoPanner === 'function') { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.9, Math.min(0.9, pan)); out.connect(p).connect(master); } else out.connect(master);
        for (const [start, dur] of [[0, 0.24], [0.33, 0.52]] as const) {
          const t = c.currentTime + start;
          const mouth = envelope(c, t, dur, loud, 0.03);
          // The pea chops the note about thirty times a second.
          const pea = c.createGain();
          pea.gain.value = 0.68;
          const chop = c.createOscillator(), depth = c.createGain();
          chop.type = 'triangle'; chop.frequency.value = 31; depth.gain.value = 0.32;
          chop.connect(depth).connect(pea.gain);
          chop.start(t); chop.stop(t + dur + 0.02);
          for (const [f, v] of [[2090, 1], [2168, 0.7]] as const) {
            const o = c.createOscillator(), g = c.createGain();
            o.type = 'sine'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
            g.gain.value = v;
            o.connect(g).connect(pea);
            o.start(t); o.stop(t + dur + 0.02);
          }
          pea.connect(mouth).connect(out);
        }
      } catch { /* decoration */ }
    },
    doused() { hiss(0, 0.85, 0.24, 2600, 0.7, 'bandpass', 900, 0.03); tone('triangle', 523.3, 523.3, 0.12, 0.3, 0.12, 0.02); tone('triangle', 784, 784, 0.26, 0.42, 0.12, 0.02); },
    relit() { hiss(0, 0.5, 0.24, 300, 0.8, 'bandpass', 1100, 0.1); tone('sawtooth', 165, 247, 0, 0.42, 0.06, 0.08); },
    fast() { for (let i = 0; i < 6; i += 1) { tone('triangle', 330 + i * 34, 300 + i * 34, i * 0.075, 0.07, 0.11, 0.008); hiss(i * 0.075, 0.05, 0.08, 1500 + i * 160, 2); } },
    closed() {
      tone('square', 1180, 1150, 0, 0.05, 0.05); hiss(0, 0.08, 0.12, 2300, 2.2);
      [392, 523.3, 659.3, 784].forEach((f, i) => tone('triangle', f, f, 0.1 + i * 0.09, 0.62 - i * 0.05, 0.1, 0.02));
    },
    torn() { for (let i = 0; i < 7; i += 1) hiss(i * 0.045, 0.06, 0.24 - i * 0.02, 900 + i * 330, 1.4, 'bandpass', undefined, 0.008); tone('triangle', 415, 208, 0.05, 0.42, 0.13, 0.02); },
    short() { tone('triangle', 370, 349, 0, 0.13, 0.15, 0.01); tone('triangle', 294, 277, 0.17, 0.26, 0.15, 0.01); hiss(0, 0.1, 0.09, 700, 1.6); },
    found() { tone('triangle', 659.3, 659.3, 0, 0.16, 0.13, 0.012); tone('triangle', 987.8, 987.8, 0.12, 0.34, 0.13, 0.012); },
    thunder() {
      hiss(0, 0.25, 0.09, 900, 0.5, 'bandpass', 420, 0.02);
      hiss(0.12, 2.3, 0.2, 300, 0.6, 'lowpass', 140, 0.25);
      hiss(0.9, 1.5, 0.11, 340, 0.7, 'bandpass', 190, 0.3);
    },
    setSea(s) {
      if (!room || !ctx) return;
      try {
        const t = ctx.currentTime + 0.09;
        const near = 1 - 0.6 * unit(s.far);
        const to = (p: AudioParam, v: number) => p.linearRampToValueAtTime(v, t);
        to(room.surf.gain, 0.22 + 0.62 * Math.sqrt(unit(s.sea)));
        to(room.wind.gain, 0.03 + 0.62 * unit(s.wind) ** 1.5);
        to(room.windBand.frequency, 480 + 760 * unit(s.wind));
        to(room.rain.gain, 0.0001 + 0.16 * unit(s.rain));
        to(room.wash.gain, (0.01 + 0.34 * unit(s.speed)) * unit(s.wet) * near);
        to(room.jet.gain, 0.0001 + 0.42 * unit(s.jet));
        // A fire breathes: its roar comes and goes.
        to(room.fire.gain, 0.0001 + unit(s.fire) * (0.5 + 0.3 * Math.sin(t * 7.3) * Math.sin(t * 3.1)));
        to(room.fireBand.frequency, 400 + 160 * Math.sin(t * 4.7));
        to(room.engine.gain, (0.08 + 0.26 * unit(s.throttle)) * near * (s.wet > 0.2 ? 1 : 1.35));
        const rev = 1 + 0.75 * unit(s.throttle) + (s.wet > 0.2 ? 0 : 0.3);
        [92, 93.1, 184.6, 277].forEach((f, i) => to(room!.engineTones[i].frequency, f * rev));
        // The tow line groans before it parts.
        if (s.tension > 0.72 && ctx.currentTime > room.creak) {
          room.creak = ctx.currentTime + 0.42 - 0.24 * unit((s.tension - 0.72) / 0.28);
          tone('sawtooth', 300 + 260 * s.tension, 250 + 240 * s.tension, 0, 0.13, 0.035, 0.03);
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
