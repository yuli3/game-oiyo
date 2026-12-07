// Offline sound audit for the synthesized game sfx modules (2026-12-07).
//
// The studio's indie bar asks for sound that has been checked. This renders each cue offline and
// measures it, so every game and every change gets the same objective check: clipping, level,
// length, clicks, DC, phone-speaker range, and whether cues can be told apart.
//
// It is a small renderer for the slice of Web Audio our sfx modules use: oscillators, noise
// buffers, gains, biquad lowpass/highpass/bandpass, a dynamics compressor, AudioParam automation
// and params driven by other nodes. Time is virtual: the render steps block by block, advancing
// `currentTime` and firing `setTimeout` callbacks at their virtual times, so timer-driven ambience
// loops and stop paths (play, render, stop, render) are rendered the way a browser plays them.
// Calls a browser rejects (a ramp to 0, start twice, an unsupported filter type) throw the same
// errors here and are recorded, because every sfx module swallows audio errors and a voice that
// throws is silent in production.
// Approximations: oscillators are naive (aliased) waveforms, which shifts energy slightly up; the
// compressor uses the spec's static curve, knee and makeup gain with a one-pole attack/release.
// Every sfx module takes a `resolveCtor` argument; give it `ctor` from `createOfflineAudio()`.

const BLOCK = 128;

type Event = { kind: 'set' | 'exp' | 'lin'; time: number; value: number };

class OfflineParam {
  private events: Event[] = [];
  readonly inputs: OfflineNode[] = [];
  constructor(private readonly ctx: OfflineAudio, private base: number) {}

  /** Like the browser: the automated value at the context's current time. */
  get value(): number {
    return this.at(this.ctx.currentTime);
  }
  set value(v: number) {
    this.base = v;
  }
  private check(value: number, time: number, exp: boolean) {
    if (!Number.isFinite(value) || !Number.isFinite(time) || time < 0 || (exp && value === 0)) {
      const error = new RangeError(`AudioParam: invalid ${exp ? 'exponential ramp' : 'value'} (${value} at ${time})`);
      this.ctx.errors.push(error.message);
      throw error;
    }
  }
  setValueAtTime(value: number, time: number) {
    this.check(value, time, false);
    this.insert({ kind: 'set', time, value });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.check(value, time, true);
    this.insert({ kind: 'exp', time, value });
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.check(value, time, false);
    this.insert({ kind: 'lin', time, value });
    return this;
  }
  cancelScheduledValues(time: number) {
    this.events = this.events.filter((e) => e.time < time);
    return this;
  }
  private insert(e: Event) {
    this.events.push(e);
    this.events.sort((a, b) => a.time - b.time);
  }

  /** The intrinsic value at time t (Web Audio automation semantics for set / ramps). */
  at(t: number): number {
    let pt = 0;
    let pv = this.base;
    for (const e of this.events) {
      if (e.time <= t) {
        pt = e.time;
        pv = e.value;
        continue;
      }
      if (e.kind === 'set') return pv;
      const span = e.time - pt;
      if (span <= 0) return e.value;
      const k = (t - pt) / span;
      if (e.kind === 'lin') return pv + (e.value - pv) * k;
      // Exponential ramps from 0 or across a sign change hold the previous value (spec).
      if (pv === 0 || pv * e.value < 0) return pv;
      return pv * Math.pow(e.value / pv, k);
    }
    return pv;
  }

  block(index: number): Float32Array {
    const out = new Float32Array(BLOCK);
    const sr = this.ctx.sampleRate;
    for (let i = 0; i < BLOCK; i += 1) out[i] = this.at((index * BLOCK + i) / sr);
    for (const node of this.inputs) {
      const b = node.output(index);
      for (let i = 0; i < BLOCK; i += 1) out[i] += b[i];
    }
    return out;
  }

  /** True when the param is automated or driven: used to refuse params this renderer ignores. */
  get touched(): boolean {
    return this.events.length > 0 || this.inputs.length > 0;
  }
}

abstract class OfflineNode {
  readonly inputs: OfflineNode[] = [];
  private cacheIndex = -1;
  private cache: Float32Array = new Float32Array(BLOCK);
  constructor(readonly context: OfflineAudio) {
    context.nodes.push(this);
  }
  connect<T>(dest: T): T {
    if (dest instanceof OfflineParam) dest.inputs.push(this);
    else (dest as unknown as OfflineNode).inputs.push(this);
    return dest;
  }
  disconnect() {
    for (const n of this.context.nodes) {
      const at = n.inputs.indexOf(this);
      if (at >= 0) n.inputs.splice(at, 1);
    }
  }
  protected mix(index: number): Float32Array {
    const out = new Float32Array(BLOCK);
    for (const n of this.inputs) {
      const b = n.output(index);
      for (let i = 0; i < BLOCK; i += 1) out[i] += b[i];
    }
    return out;
  }
  output(index: number): Float32Array {
    if (this.cacheIndex !== index) {
      this.cache = this.process(index);
      this.cacheIndex = index;
    }
    return this.cache;
  }
  protected abstract process(index: number): Float32Array;
}

class OfflineGain extends OfflineNode {
  readonly gain = new OfflineParam(this.context, 1);
  protected process(index: number) {
    const x = this.mix(index);
    const g = this.gain.block(index);
    for (let i = 0; i < BLOCK; i += 1) x[i] *= g[i];
    return x;
  }
}

/** DynamicsCompressorNode: the spec's knee curve and makeup gain, with attack/release smoothing. */
class OfflineCompressor extends OfflineNode {
  readonly threshold = new OfflineParam(this.context, -24);
  readonly ratio = new OfflineParam(this.context, 12);
  readonly knee = new OfflineParam(this.context, 30);
  readonly attack = new OfflineParam(this.context, 0.003);
  readonly release = new OfflineParam(this.context, 0.25);
  private reductionDb = 0;

  private curveDb(inDb: number, thr: number, knee: number, ratio: number): number {
    const lo = thr - knee / 2;
    const hi = thr + knee / 2;
    if (inDb <= lo) return inDb;
    if (knee > 0 && inDb < hi) {
      const over = inDb - lo;
      return inDb + ((1 / ratio - 1) * over * over) / (2 * knee);
    }
    return thr + (inDb - thr) / ratio;
  }

  protected process(index: number) {
    const x = this.mix(index);
    const t = this.context.currentTime;
    const thr = this.threshold.at(t);
    const knee = this.knee.at(t);
    const ratio = Math.max(1, this.ratio.at(t));
    const sr = this.context.sampleRate;
    const atk = Math.exp(-1 / (Math.max(0.0001, this.attack.at(t)) * sr));
    const rel = Math.exp(-1 / (Math.max(0.001, this.release.at(t)) * sr));
    // Makeup gain per the spec: (1 / curve(1.0)) ^ 0.6.
    const makeup = Math.pow(1 / Math.pow(10, this.curveDb(0, thr, knee, ratio) / 20), 0.6);
    for (let i = 0; i < BLOCK; i += 1) {
      const a = Math.abs(x[i]);
      const inDb = a > 1e-9 ? 20 * Math.log10(a) : -180;
      const target = inDb - this.curveDb(inDb, thr, knee, ratio);
      const coeff = target > this.reductionDb ? atk : rel;
      this.reductionDb = target + (this.reductionDb - target) * coeff;
      x[i] *= Math.pow(10, -this.reductionDb / 20) * makeup;
    }
    return x;
  }
}

abstract class OfflineSource extends OfflineNode {
  protected startAt = Infinity;
  protected stopAt = Infinity;
  protected offset = 0;
  private started = false;
  onended: (() => void) | null = null;
  start(when = 0, offset = 0) {
    if (this.started) this.fail('InvalidStateError: start() called twice');
    if (when < 0) this.fail('RangeError: start() at a negative time');
    this.started = true;
    this.startAt = when;
    this.offset = offset;
  }
  stop(when = 0) {
    if (!this.started) this.fail('InvalidStateError: stop() before start()');
    if (when < 0) this.fail('RangeError: stop() at a negative time');
    this.stopAt = when;
  }
  protected fail(message: string): never {
    this.context.errors.push(message);
    throw new Error(message);
  }
}

class OfflineOscillator extends OfflineSource {
  type: OscillatorType = 'sine';
  readonly frequency = new OfflineParam(this.context, 440);
  readonly detune = new OfflineParam(this.context, 0);
  private phase = 0;
  protected process(index: number) {
    const out = new Float32Array(BLOCK);
    const sr = this.context.sampleRate;
    const f = this.frequency.block(index);
    const d = this.detune.block(index);
    for (let i = 0; i < BLOCK; i += 1) {
      const t = (index * BLOCK + i) / sr;
      if (t < this.startAt || t >= this.stopAt) continue;
      const p = this.phase;
      let v: number;
      switch (this.type) {
        case 'square': v = p < 0.5 ? 1 : -1; break;
        case 'sawtooth': v = 2 * p - 1; break;
        case 'triangle': v = p < 0.5 ? 4 * p - 1 : 3 - 4 * p; break;
        default: v = Math.sin(2 * Math.PI * p);
      }
      out[i] = v;
      this.phase = (p + (f[i] * Math.pow(2, d[i] / 1200)) / sr) % 1;
      if (this.phase < 0) this.phase += 1;
    }
    return out;
  }
}

class OfflineBufferSource extends OfflineSource {
  buffer: OfflineBuffer | null = null;
  loop = false;
  readonly playbackRate = new OfflineParam(this.context, 1);
  protected process(index: number) {
    const out = new Float32Array(BLOCK);
    if (!this.buffer) return out;
    if (this.playbackRate.touched || this.playbackRate.value !== 1) this.context.errors.push('AudioBufferSourceNode.playbackRate is not supported by the offline renderer');
    const data = this.buffer.getChannelData(0);
    const sr = this.context.sampleRate;
    for (let i = 0; i < BLOCK; i += 1) {
      const t = (index * BLOCK + i) / sr;
      if (t < this.startAt || t >= this.stopAt) continue;
      let pos = Math.floor((t - this.startAt + this.offset) * this.buffer.sampleRate);
      if (pos >= data.length) {
        if (!this.loop) continue;
        pos %= data.length;
      }
      out[i] = data[pos];
    }
    return out;
  }
}

const FILTERS: BiquadFilterType[] = ['lowpass', 'highpass', 'bandpass'];

class OfflineBiquad extends OfflineNode {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new OfflineParam(this.context, 350);
  readonly Q = new OfflineParam(this.context, 1);
  readonly gain = new OfflineParam(this.context, 0);
  readonly detune = new OfflineParam(this.context, 0);
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  protected process(index: number) {
    const x = this.mix(index);
    if (!FILTERS.includes(this.type)) this.context.errors.push(`BiquadFilterNode type '${this.type}' is not supported by the offline renderer`);
    if (this.detune.touched) this.context.errors.push('BiquadFilterNode.detune is not supported by the offline renderer');
    const out = new Float32Array(BLOCK);
    const sr = this.context.sampleRate;
    const fr = this.frequency.block(index);
    const qs = this.Q.block(index);
    for (let i = 0; i < BLOCK; i += 1) {
      const f0 = Math.min(sr / 2 - 1, Math.max(10, fr[i]));
      const w0 = (2 * Math.PI * f0) / sr;
      const cos = Math.cos(w0);
      // Web Audio's Q is in dB for lowpass/highpass and linear for bandpass.
      const qLin = this.type === 'bandpass' ? Math.max(0.0001, qs[i]) : Math.pow(10, qs[i] / 20);
      const alpha = Math.sin(w0) / (2 * qLin);
      let b0: number; let b1: number; let b2: number;
      if (this.type === 'highpass') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; }
      else if (this.type === 'bandpass') { b0 = alpha; b1 = 0; b2 = -alpha; }
      else { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; }
      const a0 = 1 + alpha; const a1 = -2 * cos; const a2 = 1 - alpha;
      const y = (b0 * x[i] + b1 * this.x1 + b2 * this.x2 - a1 * this.y1 - a2 * this.y2) / a0;
      this.x2 = this.x1; this.x1 = x[i]; this.y2 = this.y1; this.y1 = y;
      out[i] = y;
    }
    return out;
  }
}

class OfflineDestination extends OfflineNode {
  protected process(index: number) {
    return this.mix(index);
  }
}

class OfflineBuffer {
  private readonly data: Float32Array[];
  constructor(readonly numberOfChannels: number, readonly length: number, readonly sampleRate: number) {
    this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData(ch: number) {
    return this.data[ch];
  }
}

type Timer = { id: number; at: number; fn: () => void };

export class OfflineAudio {
  readonly nodes: OfflineNode[] = [];
  readonly destination: OfflineDestination;
  /** Calls a browser would have rejected; sfx modules swallow them, so the audit reports them. */
  readonly errors: string[] = [];
  state: AudioContextState = 'running';
  currentTime = 0;
  private rendered: Float32Array[] = [];
  private nextBlock = 0;
  private timers: Timer[] = [];
  private timerSeq = 0;
  constructor(readonly sampleRate = 48000) {
    this.destination = new OfflineDestination(this);
  }
  createGain() { return new OfflineGain(this); }
  createOscillator() { return new OfflineOscillator(this); }
  createBufferSource() { return new OfflineBufferSource(this); }
  createBiquadFilter() { return new OfflineBiquad(this); }
  createDynamicsCompressor() { return new OfflineCompressor(this); }
  createBuffer(channels: number, length: number, sampleRate: number) { return new OfflineBuffer(channels, length, sampleRate); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }

  /** A setTimeout that fires at virtual time; installed by renderCue while it renders. */
  setTimeout = (fn: () => void, ms = 0): number => {
    this.timerSeq += 1;
    this.timers.push({ id: this.timerSeq, at: this.currentTime + Math.max(0, ms) / 1000, fn });
    return this.timerSeq;
  };
  clearTimeout = (id?: number) => {
    this.timers = this.timers.filter((t) => t.id !== id);
  };

  /** Render `seconds` more, block by block, from where the last call stopped. */
  render(seconds: number): Float32Array {
    const blocks = Math.ceil((seconds * this.sampleRate) / BLOCK);
    for (let b = 0; b < blocks; b += 1) {
      this.currentTime = (this.nextBlock * BLOCK) / this.sampleRate;
      for (;;) {
        const due = this.timers.filter((t) => t.at <= this.currentTime).sort((a, b2) => a.at - b2.at)[0];
        if (!due) break;
        this.timers = this.timers.filter((t) => t !== due);
        try { due.fn(); } catch (error) { this.errors.push(`timer threw: ${String(error)}`); }
      }
      this.rendered.push(Float32Array.from(this.destination.output(this.nextBlock)));
      this.nextBlock += 1;
    }
    this.currentTime = (this.nextBlock * BLOCK) / this.sampleRate;
    return this.samples();
  }

  /** Everything rendered so far. */
  samples(): Float32Array {
    const out = new Float32Array(this.rendered.length * BLOCK);
    this.rendered.forEach((b, i) => out.set(b, i * BLOCK));
    return out;
  }
}

/** A constructor to hand to an sfx module's `resolveCtor`, and access to the context it built. */
export function createOfflineAudio(sampleRate = 48000): { ctor: () => new () => AudioContext; last: () => OfflineAudio | null } {
  let last: OfflineAudio | null = null;
  class Ctx extends OfflineAudio {
    constructor() {
      super(sampleRate);
      last = this;
    }
  }
  return { ctor: () => Ctx as unknown as new () => AudioContext, last: () => last };
}

/* ── metrics ─────────────────────────────────────────────────────────── */

export interface CueReport {
  name: string;
  peakDb: number;
  /** Loudest 50 ms RMS window (always divided by the full 50 ms), dBFS. */
  loudnessDb: number;
  /** Seconds from the first to the last sample above -60 dBFS. */
  duration: number;
  /** A start rising 30 dB over the 4 ms before it, or a stop falling 20 dB within 4 ms, while audible. */
  clicks: { at: number; kind: 'onset' | 'cut'; jumpDb: number }[];
  dcOffset: number;
  /** Share of energy above 200 Hz: what a phone speaker can actually play. */
  above200: number;
  centroidHz: number;
  /** Log band energies (24 log-spaced bands, 60 Hz to 16 kHz) in 3 time segments, normalised. */
  profile: number[];
  /** Errors the browser would have thrown (the module would have gone silent there). */
  errors: string[];
}

const SILENCE = 1e-3; // -60 dBFS
const CLICK_FLOOR = Math.pow(10, -40 / 20); // a jump only counts if the louder side is above -40 dBFS
// A start that rises 30 dB over the 4 ms before it, or a stop that falls 20 dB within 4 ms.
// A clean 3 ms exponential attack rises about 13 dB per 0.5 ms, plus up to ~10 dB of noise crest.
const ONSET_JUMP_DB = 30;
const CUT_JUMP_DB = 20;

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1; let ci = 0;
      for (let k = 0; k < len / 2; k += 1) {
        const a = i + k; const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

const BAND_EDGES = Array.from({ length: 25 }, (_, i) => 60 * Math.pow(16000 / 60, i / 24));

function spectrum(x: Float32Array, sampleRate: number) {
  let n = 1;
  while (n < Math.min(x.length, 1 << 17)) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < Math.min(x.length, n); i += 1) re[i] = x[i];
  fft(re, im);
  let total = 0; let high = 0; let weighted = 0;
  const bands = new Array(24).fill(0);
  for (let k = 1; k < n / 2; k += 1) {
    const f = (k * sampleRate) / n;
    const e = re[k] * re[k] + im[k] * im[k];
    total += e;
    weighted += e * f;
    if (f >= 200) high += e;
    for (let b = 0; b < 24; b += 1) if (f >= BAND_EDGES[b] && f < BAND_EDGES[b + 1]) { bands[b] += e; break; }
  }
  return { total, high, weighted, bands };
}

export function analyseCue(name: string, x: Float32Array, sampleRate: number, errors: string[] = []): CueReport {
  let first = -1;
  let last = -1;
  let peak = 0;
  for (let i = 0; i < x.length; i += 1) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    if (a > SILENCE) {
      if (first < 0) first = i;
      last = i;
    }
  }
  const db = (v: number) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  if (first < 0) {
    return { name, peakDb: -Infinity, loudnessDb: -Infinity, duration: 0, clicks: [], dcOffset: 0, above200: 0, centroidHz: 0, profile: [], errors };
  }
  const active = x.subarray(first, last + 1);

  // Loudness: RMS over a fixed 50 ms window, sliding over the cue padded with silence.
  const win = Math.max(1, Math.round(sampleRate * 0.05));
  let loud = 0;
  let acc = 0;
  for (let i = 0; i < active.length + win; i += 1) {
    if (i < active.length) acc += active[i] * active[i];
    if (i >= win && i - win < active.length) acc -= active[i - win] * active[i - win];
    loud = Math.max(loud, Math.sqrt(Math.max(0, acc) / win));
  }

  // Clicks, anywhere in the render: the peak of each 0.5 ms window against the 4 ms before it
  // (a sudden start) and the 4 ms after it (a sudden stop). Four ms of context spans a half
  // period down to 125 Hz, so a low tone's zero crossings do not read as clicks, and a natural
  // decay (even a 30 ms one) falls far less than 20 dB in that time. The render is taken to be
  // preceded by silence, so a sound that starts at full level on sample 0 still counts.
  const step = Math.max(1, Math.round(sampleRate * 0.0005));
  const ctxN = 8;
  const env: number[] = [];
  for (let i = 0; i < x.length; i += step) {
    let p = 0;
    for (let j = i; j < Math.min(x.length, i + step); j += 1) p = Math.max(p, Math.abs(x[j]));
    env.push(p);
  }
  const maxOf = (a: number, b: number) => {
    let p = 1e-7;
    for (let k = Math.max(0, a); k < Math.min(env.length, b); k += 1) p = Math.max(p, env[k]);
    return p;
  };
  const clicks: CueReport['clicks'] = [];
  let lastClick = -Infinity;
  for (let k = 0; k < env.length; k += 1) {
    if (k - lastClick < ctxN) continue;
    const rise = 20 * Math.log10(Math.max(env[k], 1e-7) / maxOf(k - ctxN, k));
    if (rise >= ONSET_JUMP_DB && env[k] >= CLICK_FLOOR) {
      clicks.push({ at: (k * step) / sampleRate, kind: 'onset', jumpDb: rise });
      lastClick = k;
      continue;
    }
    const before = maxOf(k - 2, k);
    const fall = 20 * Math.log10(before / maxOf(k, k + ctxN));
    if (k > 0 && fall >= CUT_JUMP_DB && before >= CLICK_FLOOR) {
      clicks.push({ at: (k * step) / sampleRate, kind: 'cut', jumpDb: fall });
      lastClick = k;
    }
  }

  let sum = 0;
  for (let i = 0; i < active.length; i += 1) sum += active[i];
  const whole = spectrum(active, sampleRate);
  const third = Math.max(1, Math.floor(active.length / 3));
  const profile: number[] = [];
  for (let s = 0; s < 3; s += 1) {
    const seg = spectrum(active.subarray(s * third, s === 2 ? active.length : (s + 1) * third), sampleRate);
    for (const e of seg.bands) profile.push(Math.log10(1 + e * 1e6));
  }
  const norm = Math.sqrt(profile.reduce((acc2, v) => acc2 + v * v, 0)) || 1;
  return {
    name,
    peakDb: db(peak),
    loudnessDb: db(loud),
    duration: (last - first + 1) / sampleRate,
    clicks,
    dcOffset: sum / active.length,
    above200: whole.total > 0 ? whole.high / whole.total : 0,
    centroidHz: whole.total > 0 ? whole.weighted / whole.total : 0,
    profile: profile.map((v) => v / norm),
    errors,
  };
}

/**
 * How alike two cues are, 0 to 1: the shape of their spectra over time (so an up-sweep and a
 * down-sweep differ), their length, and their level, with a smooth penalty for level gaps.
 */
export function cueSimilarity(a: CueReport, b: CueReport): number {
  const cos = a.profile.reduce((s, v, i) => s + v * (b.profile[i] ?? 0), 0);
  const lengthRatio = Math.min(a.duration, b.duration) / Math.max(a.duration, b.duration);
  const levelGap = Math.abs(a.loudnessDb - b.loudnessDb);
  return cos * lengthRatio * Math.exp(-levelGap / 30);
}

export interface CueSpec<S> {
  name: string;
  /** Upper bound on how long the cue should ring, seconds. */
  maxDuration: number;
  /** Seconds to render after `play`; default maxDuration + 0.5. */
  render?: number;
  /** Looped ambience or a held tone: judged on its own quieter band, and not for ring length. */
  ambience?: boolean;
  play: (sfx: S) => void;
  /** Optional second step after the first render (for example, stop the ambience), then `thenRender` seconds more. */
  then?: (sfx: S) => void;
  thenRender?: number;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Render one cue from a fresh sfx instance. While it renders, Math.random is seeded (so a cue
 * measures the same on every run) and setTimeout / clearTimeout run on the render's virtual
 * clock (so timer-driven loops fire at their times).
 */
export function renderCue<S extends { close(): void }>(make: (ctor: () => new () => AudioContext) => S, spec: CueSpec<S>, sampleRate = 48000, seed = 1): CueReport {
  const random = Math.random;
  const g = globalThis as unknown as { setTimeout: unknown; clearTimeout: unknown };
  const realSet = g.setTimeout;
  const realClear = g.clearTimeout;
  Math.random = seeded(seed);
  const offline = createOfflineAudio(sampleRate);
  let ctx: OfflineAudio | null = null;
  // Until the module opens its context, timers have nowhere to run; queue them on a holder.
  const pending: [() => void, number][] = [];
  g.setTimeout = (fn: () => void, ms?: number) => {
    if (ctx) return ctx.setTimeout(fn, ms);
    pending.push([fn, ms ?? 0]);
    return pending.length;
  };
  g.clearTimeout = (id?: number) => ctx?.clearTimeout(id);
  try {
    const sfx = make(offline.ctor);
    spec.play(sfx);
    ctx = offline.last();
    if (!ctx) return analyseCue(spec.name, new Float32Array(0), sampleRate);
    for (const [fn, ms] of pending) ctx.setTimeout(fn, ms);
    ctx.render(spec.render ?? spec.maxDuration + 0.5);
    if (spec.then) {
      spec.then(sfx);
      ctx.render(spec.thenRender ?? 1);
    }
    const samples = ctx.samples();
    sfx.close();
    return analyseCue(spec.name, samples, sampleRate, [...ctx.errors]);
  } finally {
    Math.random = random;
    g.setTimeout = realSet;
    g.clearTimeout = realClear;
  }
}

/** The thresholds every game's cues are held to. */
export const SFX_BAR = {
  maxPeakDb: -1, // headroom below full scale
  cueLoudness: [-40, -8] as const, // dBFS, loudest 50 ms window
  ambienceLoudness: [-58, -28] as const,
  maxSpreadDb: 24, // loudest vs quietest one-shot cue in a game
  maxDc: 0.01,
  minAbove200: 0.5,
  centroidHz: [250, 7000] as const,
  maxSimilarity: 0.95,
};

/** Every failed rule for one game's cue set, as readable lines (empty = pass). */
export function auditCues(reports: { report: CueReport; spec: { maxDuration: number; ambience?: boolean } }[]): string[] {
  const fails: string[] = [];
  const b = SFX_BAR;
  for (const { report: r, spec } of reports) {
    const tag = `${r.name}:`;
    for (const e of r.errors) fails.push(`${tag} ${e}`);
    if (!Number.isFinite(r.peakDb)) { fails.push(`${tag} silent`); continue; }
    if (r.peakDb > b.maxPeakDb) fails.push(`${tag} peak ${r.peakDb.toFixed(1)} dBFS > ${b.maxPeakDb}`);
    const [lo, hi] = spec.ambience ? b.ambienceLoudness : b.cueLoudness;
    if (r.loudnessDb < lo || r.loudnessDb > hi) fails.push(`${tag} loudness ${r.loudnessDb.toFixed(1)} dBFS outside [${lo}, ${hi}]`);
    if (!spec.ambience && r.duration > spec.maxDuration) fails.push(`${tag} rings ${r.duration.toFixed(2)} s > ${spec.maxDuration} s`);
    for (const c of r.clicks) fails.push(`${tag} ${c.kind === 'onset' ? 'hard onset' : 'hard cut'} at ${c.at.toFixed(3)} s (${c.jumpDb.toFixed(0)} dB in 0.5 ms)`);
    if (Math.abs(r.dcOffset) > b.maxDc) fails.push(`${tag} DC offset ${r.dcOffset.toFixed(3)}`);
    if (r.above200 < b.minAbove200) fails.push(`${tag} only ${(r.above200 * 100).toFixed(0)}% of energy above 200 Hz (phone speakers drop it)`);
    if (r.centroidHz < b.centroidHz[0] || r.centroidHz > b.centroidHz[1]) fails.push(`${tag} spectral centroid ${r.centroidHz.toFixed(0)} Hz outside [${b.centroidHz[0]}, ${b.centroidHz[1]}]`);
  }
  const shots = reports.filter((x) => !x.spec.ambience && Number.isFinite(x.report.loudnessDb)).map((x) => x.report);
  if (shots.length > 1) {
    const ls = shots.map((r) => r.loudnessDb);
    const spread = Math.max(...ls) - Math.min(...ls);
    if (spread > b.maxSpreadDb) fails.push(`loudness spread ${spread.toFixed(1)} dB > ${b.maxSpreadDb} across cues`);
    for (let i = 0; i < shots.length; i += 1)
      for (let j = i + 1; j < shots.length; j += 1) {
        const s = cueSimilarity(shots[i], shots[j]);
        if (s > b.maxSimilarity) fails.push(`${shots[i].name} and ${shots[j].name} sound alike (similarity ${s.toFixed(3)})`);
      }
  }
  return fails;
}
