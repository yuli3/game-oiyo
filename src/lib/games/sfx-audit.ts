// Offline sound audit for the synthesized game sfx modules (2026-12-07).
//
// The studio's indie bar asks for sound that has been checked. A person listening on a phone
// does not scale to every game and every change, so this renders each cue offline and measures
// it instead. docs/indie-bar.md names this check as the accepted substitute for human listening.
//
// It is a small renderer for the slice of Web Audio our sfx modules use (oscillators, noise
// buffers, gains, biquad filters, AudioParam automation, params driven by other nodes). It is not
// a full Web Audio implementation:
//   - DynamicsCompressorNode passes audio through unchanged, so measured peaks are the worst case
//     (a real compressor only lowers them).
//   - Oscillators are naive (aliased) waveforms; that moves energy up slightly, never down.
// Every sfx module takes a `resolveCtor` argument; give it `ctor` from `createOfflineAudio()`.


const BLOCK = 128;

type Event = { kind: 'set' | 'exp' | 'lin'; time: number; value: number };

class OfflineParam {
  private events: Event[] = [];
  readonly inputs: OfflineNode[] = [];
  constructor(private readonly ctx: OfflineAudio, private base: number) {}

  get value(): number {
    return this.base;
  }
  set value(v: number) {
    this.base = v;
  }
  setValueAtTime(value: number, time: number) {
    this.insert({ kind: 'set', time, value });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.insert({ kind: 'exp', time, value });
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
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
      if (pv <= 0 || e.value <= 0 || pv * e.value <= 0) return pv;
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

class OfflinePass extends OfflineNode {
  // DynamicsCompressor stand-in; its params exist so modules can set them.
  readonly threshold = new OfflineParam(this.context, -24);
  readonly ratio = new OfflineParam(this.context, 12);
  readonly knee = new OfflineParam(this.context, 30);
  readonly attack = new OfflineParam(this.context, 0.003);
  readonly release = new OfflineParam(this.context, 0.25);
  protected process(index: number) {
    return this.mix(index);
  }
}

abstract class OfflineSource extends OfflineNode {
  protected startAt = Infinity;
  protected stopAt = Infinity;
  protected offset = 0;
  onended: (() => void) | null = null;
  start(when = 0, offset = 0) {
    this.startAt = when;
    this.offset = offset;
  }
  stop(when = 0) {
    this.stopAt = when;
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

class OfflineBiquad extends OfflineNode {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new OfflineParam(this.context, 350);
  readonly Q = new OfflineParam(this.context, 1);
  readonly gain = new OfflineParam(this.context, 0);
  readonly detune = new OfflineParam(this.context, 0);
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  protected process(index: number) {
    const x = this.mix(index);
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

export class OfflineAudio {
  readonly nodes: OfflineNode[] = [];
  readonly destination: OfflineDestination;
  state: AudioContextState = 'running';
  currentTime = 0;
  constructor(readonly sampleRate = 48000) {
    this.destination = new OfflineDestination(this);
  }
  createGain() { return new OfflineGain(this); }
  createOscillator() { return new OfflineOscillator(this); }
  createBufferSource() { return new OfflineBufferSource(this); }
  createBiquadFilter() { return new OfflineBiquad(this); }
  createDynamicsCompressor() { return new OfflinePass(this); }
  createBuffer(channels: number, length: number, sampleRate: number) { return new OfflineBuffer(channels, length, sampleRate); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }

  render(seconds: number): Float32Array {
    const blocks = Math.ceil((seconds * this.sampleRate) / BLOCK);
    const out = new Float32Array(blocks * BLOCK);
    for (let b = 0; b < blocks; b += 1) out.set(this.destination.output(b), b * BLOCK);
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
  /** Loudest 50 ms RMS window, dBFS: a momentary-loudness proxy. */
  loudnessDb: number;
  /** Seconds from the first to the last sample above -60 dBFS. */
  duration: number;
  /** Peak in the first 0.5 ms after onset, as a share of the cue's peak (a hard onset clicks). */
  onsetShare: number;
  /** Peak in the last 2 ms before the cue goes quiet, as a share of its peak (a hard cut clicks). */
  tailShare: number;
  dcOffset: number;
  /** Share of energy above 200 Hz: what a phone speaker can actually play. */
  above200: number;
  centroidHz: number;
  /** Energy in 24 log-spaced bands from 60 Hz to 16 kHz, normalised, for telling cues apart. */
  bands: number[];
}

const SILENCE = 1e-3; // -60 dBFS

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

export function analyseCue(name: string, x: Float32Array, sampleRate: number): CueReport {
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
    return { name, peakDb: -Infinity, loudnessDb: -Infinity, duration: 0, onsetShare: 0, tailShare: 0, dcOffset: 0, above200: 0, centroidHz: 0, bands: [] };
  }
  const active = x.subarray(first, last + 1);
  const win = Math.max(1, Math.round(sampleRate * 0.05));
  let loud = 0;
  let acc = 0;
  for (let i = 0; i < active.length; i += 1) {
    acc += active[i] * active[i];
    if (i >= win) acc -= active[i - win] * active[i - win];
    const n = Math.min(i + 1, win);
    loud = Math.max(loud, Math.sqrt(Math.max(0, acc) / n));
  }
  const peakIn = (a: number, b: number) => {
    let p = 0;
    for (let i = Math.max(0, a); i < Math.min(x.length, b); i += 1) p = Math.max(p, Math.abs(x[i]));
    return p;
  };
  const onsetShare = peakIn(first, first + Math.round(sampleRate * 0.0005)) / peak;
  const tailShare = peakIn(last - Math.round(sampleRate * 0.002), last + 1) / peak;
  let sum = 0;
  for (let i = 0; i < active.length; i += 1) sum += active[i];
  const dcOffset = sum / active.length;

  let n = 1;
  while (n < Math.min(active.length, 1 << 17)) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < Math.min(active.length, n); i += 1) re[i] = active[i];
  fft(re, im);
  let total = 0; let high = 0; let weighted = 0;
  const edges = Array.from({ length: 25 }, (_, i) => 60 * Math.pow(16000 / 60, i / 24));
  const bands = new Array(24).fill(0);
  for (let k = 1; k < n / 2; k += 1) {
    const f = (k * sampleRate) / n;
    const e = re[k] * re[k] + im[k] * im[k];
    total += e;
    weighted += e * f;
    if (f >= 200) high += e;
    for (let b = 0; b < 24; b += 1) if (f >= edges[b] && f < edges[b + 1]) { bands[b] += e; break; }
  }
  const norm = Math.sqrt(bands.reduce((s, v) => s + v * v, 0)) || 1;
  return {
    name,
    peakDb: db(peak),
    loudnessDb: db(loud),
    duration: (last - first + 1) / sampleRate,
    onsetShare,
    tailShare,
    dcOffset,
    above200: total > 0 ? high / total : 0,
    centroidHz: total > 0 ? weighted / total : 0,
    bands: bands.map((v) => v / norm),
  };
}

/** How alike two cues are: 1 = the same spectrum shape, length and level. */
export function cueSimilarity(a: CueReport, b: CueReport): number {
  const cos = a.bands.reduce((s, v, i) => s + v * (b.bands[i] ?? 0), 0);
  const lengthRatio = Math.min(a.duration, b.duration) / Math.max(a.duration, b.duration);
  const levelGap = Math.abs(a.loudnessDb - b.loudnessDb);
  return cos * lengthRatio * (levelGap > 6 ? 0.8 : 1);
}

export interface CueSpec<S> {
  name: string;
  /** Upper bound on how long the cue should ring, seconds. */
  maxDuration: number;
  /** Seconds to render; default maxDuration + 0.5. */
  render?: number;
  /** Looped ambience: judged on its own quieter band, and not for clicks at its end. */
  ambience?: boolean;
  play: (sfx: S) => void;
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
 * Render one cue from a fresh sfx instance. Math.random (noise buffers, jitter) is seeded for the
 * render, so a cue measures the same on every run.
 */
export function renderCue<S extends { close(): void }>(make: (ctor: () => new () => AudioContext) => S, spec: CueSpec<S>, sampleRate = 48000, seed = 1): CueReport {
  const random = Math.random;
  Math.random = seeded(seed);
  try {
    const offline = createOfflineAudio(sampleRate);
    const sfx = make(offline.ctor);
    spec.play(sfx);
    const ctx = offline.last();
    const samples = ctx ? ctx.render(spec.render ?? spec.maxDuration + 0.5) : new Float32Array(0);
    sfx.close();
    return analyseCue(spec.name, samples, sampleRate);
  } finally {
    Math.random = random;
  }
}

/** The thresholds every game's cues are held to. */
export const SFX_BAR = {
  maxPeakDb: -1, // headroom below full scale
  cueLoudness: [-38, -8] as const, // dBFS, loudest 50 ms window
  ambienceLoudness: [-56, -28] as const,
  maxSpreadDb: 22, // loudest vs quietest one-shot cue in a game
  maxOnsetShare: 0.35,
  maxTailShare: 0.12,
  maxDc: 0.01,
  minAbove200: 0.5,
  centroidHz: [250, 7000] as const,
  maxSimilarity: 0.97,
};

/** Every failed rule for one game's cue set, as readable lines (empty = pass). */
export function auditCues(reports: { report: CueReport; spec: { maxDuration: number; ambience?: boolean } }[]): string[] {
  const fails: string[] = [];
  const b = SFX_BAR;
  for (const { report: r, spec } of reports) {
    const tag = `${r.name}:`;
    if (!Number.isFinite(r.peakDb)) { fails.push(`${tag} silent`); continue; }
    if (r.peakDb > b.maxPeakDb) fails.push(`${tag} peak ${r.peakDb.toFixed(1)} dBFS > ${b.maxPeakDb}`);
    const [lo, hi] = spec.ambience ? b.ambienceLoudness : b.cueLoudness;
    if (r.loudnessDb < lo || r.loudnessDb > hi) fails.push(`${tag} loudness ${r.loudnessDb.toFixed(1)} dBFS outside [${lo}, ${hi}]`);
    if (!spec.ambience && r.duration > spec.maxDuration) fails.push(`${tag} rings ${r.duration.toFixed(2)} s > ${spec.maxDuration} s`);
    if (r.onsetShare > b.maxOnsetShare) fails.push(`${tag} hard onset (${(r.onsetShare * 100).toFixed(0)}% of peak in 0.5 ms)`);
    if (!spec.ambience && r.tailShare > b.maxTailShare) fails.push(`${tag} hard cut (${(r.tailShare * 100).toFixed(0)}% of peak in last 2 ms)`);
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
