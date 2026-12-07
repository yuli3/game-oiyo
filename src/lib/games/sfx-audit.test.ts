import { describe, expect, it } from 'vitest';
import { analyseCue, auditCues, cueSimilarity, OfflineAudio, renderCue } from './sfx-audit';

function sine(ctx: OfflineAudio, f: number, vol: number, attack: number, dur: number) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = f;
  g.gain.setValueAtTime(attack > 0 ? 0.0001 : vol, 0);
  if (attack > 0) g.gain.exponentialRampToValueAtTime(vol, attack);
  g.gain.exponentialRampToValueAtTime(0.0001, dur);
  o.connect(g).connect(ctx.destination);
  o.start(0);
  o.stop(dur + 0.02);
}

describe('offline renderer', () => {
  it('renders a 1 kHz sine at the level it was given', () => {
    const ctx = new OfflineAudio(48000);
    sine(ctx, 1000, 0.5, 0.004, 0.3);
    const r = analyseCue('sine', ctx.render(0.5), 48000);
    expect(r.peakDb).toBeGreaterThan(-6.6);
    expect(r.peakDb).toBeLessThan(-5.9);
    expect(r.centroidHz).toBeGreaterThan(900);
    expect(r.centroidHz).toBeLessThan(1150);
    expect(r.above200).toBeGreaterThan(0.95);
    expect(Math.abs(r.dcOffset)).toBeLessThan(0.01);
    expect(r.duration).toBeGreaterThan(0.15);
    expect(r.duration).toBeLessThan(0.3);
  });

  it('follows a param driven by another node (an LFO on a gain)', () => {
    const ctx = new OfflineAudio(8000);
    const src = ctx.createOscillator();
    src.frequency.value = 500;
    const amp = ctx.createGain();
    amp.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 2;
    lfo.connect(amp.gain);
    src.connect(amp).connect(ctx.destination);
    src.start(0);
    lfo.start(0);
    const x = ctx.render(0.5);
    const peakAt = (a: number, b: number) => Math.max(...Array.from(x.subarray(a, b), Math.abs));
    // sin(2π·2t) peaks at t = 0.125 s and crosses zero at t = 0.25 s.
    expect(peakAt(900, 1100)).toBeGreaterThan(0.9);
    expect(peakAt(1990, 2010)).toBeLessThan(0.1);
  });

  it('low-passes noise: a 300 Hz lowpass pulls the centroid down', () => {
    const make = (cutoff: number) => {
      const ctx = new OfflineAudio(48000);
      const buf = ctx.createBuffer(1, 48000, 48000);
      const d = buf.getChannelData(0);
      let seed = 7;
      for (let i = 0; i < d.length; i += 1) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; }
      const s = ctx.createBufferSource();
      s.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      s.connect(f).connect(ctx.destination);
      s.start(0);
      return analyseCue('noise', ctx.render(0.5), 48000);
    };
    expect(make(300).centroidHz).toBeLessThan(make(8000).centroidHz / 4);
  });
});

describe('the sound bar', () => {
  const render = (attack: number, f = 1000, vol = 0.3) => {
    const ctx = new OfflineAudio(48000);
    sine(ctx, f, vol, attack, 0.2);
    return analyseCue(`sine ${f}`, ctx.render(0.4), 48000);
  };

  it('flags a hard onset, and passes the same tone with an attack', () => {
    expect(auditCues([{ report: render(0), spec: { maxDuration: 0.3 } }]).join()).toMatch(/hard onset/);
    expect(auditCues([{ report: render(0.004), spec: { maxDuration: 0.3 } }])).toEqual([]);
  });

  it('flags a cue that lives below what a phone speaker plays', () => {
    expect(auditCues([{ report: render(0.004, 80), spec: { maxDuration: 0.3 } }]).join()).toMatch(/above 200 Hz/);
  });

  it('finds a click in the middle of a cue, not only at its start', () => {
    const ctx = new OfflineAudio(48000);
    sine(ctx, 1000, 0.3, 0.004, 0.3);
    const late = ctx.createOscillator();
    late.frequency.value = 1500;
    const g = ctx.createGain();
    g.gain.value = 0.3; // no attack
    late.connect(g).connect(ctx.destination);
    late.start(0.15);
    late.stop(0.2); // and a hard cut
    const r = analyseCue('late voice', ctx.render(0.5), 48000);
    expect(r.clicks.map((c) => c.kind)).toEqual(expect.arrayContaining(['cut']));
    expect(auditCues([{ report: r, spec: { maxDuration: 0.4 } }]).join()).toMatch(/hard cut/);
  });

  it('flags clipping, over-long cues and two cues that sound alike', () => {
    expect(auditCues([{ report: render(0.004, 1000, 1.2), spec: { maxDuration: 0.3 } }]).join()).toMatch(/peak/);
    expect(auditCues([{ report: render(0.004), spec: { maxDuration: 0.05 } }]).join()).toMatch(/rings/);
    const a = render(0.004, 1000);
    const b = { ...render(0.004, 1010), name: 'twin' };
    expect(cueSimilarity(a, b)).toBeGreaterThan(0.97);
    expect(auditCues([{ report: a, spec: { maxDuration: 0.3 } }, { report: b, spec: { maxDuration: 0.3 } }]).join()).toMatch(/sound alike/);
  });
});

describe('renderCue', () => {
  // A minimal module in the shape of the real ones: a context from resolveCtor, errors swallowed.
  const make = (resolve: () => new () => AudioContext) => {
    let ctx: AudioContext | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let bed: { gain: GainNode; osc: OscillatorNode } | null = null;
    const ensure = () => (ctx ??= new (resolve())());
    const blip = (f: number, at: number, vol = 0.2) => {
      const c = ensure();
      try {
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, c.currentTime + at);
        g.gain.exponentialRampToValueAtTime(vol, c.currentTime + at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + 0.08);
        o.connect(g).connect(c.destination);
        o.start(c.currentTime + at);
        o.stop(c.currentTime + at + 0.1);
      } catch { /* decoration */ }
    };
    const tick = () => { blip(2000, 0, 0.05); timer = setTimeout(tick, 250); };
    return {
      blip,
      badRamp() { const c = ensure(); try { c.createGain().gain.exponentialRampToValueAtTime(0, 1); } catch { /* swallowed */ } },
      loop(on: boolean) {
        if (on) tick();
        else if (timer) clearTimeout(timer);
      },
      bedOn() {
        const c = ensure();
        const gain = c.createGain();
        gain.gain.setValueAtTime(0.0001, 0);
        gain.gain.exponentialRampToValueAtTime(0.1, 0.3);
        const osc = c.createOscillator();
        osc.frequency.value = 600;
        osc.connect(gain).connect(c.destination);
        osc.start(0);
        bed = { gain, osc };
      },
      bedOff(hard: boolean) {
        const c = ensure();
        if (!bed) return;
        const t = c.currentTime;
        if (hard) { bed.osc.stop(t); return; }
        bed.gain.gain.cancelScheduledValues(t);
        bed.gain.gain.setValueAtTime(Math.max(0.0001, bed.gain.gain.value), t);
        bed.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        bed.osc.stop(t + 0.25);
      },
      close() { if (timer) clearTimeout(timer); },
    };
  };

  it('fires a module\'s setTimeout loop on the virtual clock', () => {
    const r = renderCue(make, { name: 'ticks', maxDuration: 2, render: 1, ambience: true, play: (s) => s.loop(true) });
    // Ticks at 0, 0.25, 0.5, 0.75: the active span covers the whole second, not one tick.
    expect(r.duration).toBeGreaterThan(0.75);
  });

  it('renders a stop path: a fade passes, a hard stop is caught', () => {
    const soft = renderCue(make, { name: 'bed soft', maxDuration: 3, render: 1, ambience: true, play: (s) => s.bedOn(), then: (s) => s.bedOff(false), thenRender: 0.5 });
    const hard = renderCue(make, { name: 'bed hard', maxDuration: 3, render: 1, ambience: true, play: (s) => s.bedOn(), then: (s) => s.bedOff(true), thenRender: 0.5 });
    expect(soft.clicks).toEqual([]);
    expect(hard.clicks.some((c) => c.kind === 'cut')).toBe(true);
  });

  it('reports a call the browser would reject, even though the module swallowed it', () => {
    const r = renderCue(make, { name: 'bad', maxDuration: 0.3, play: (s) => { s.blip(800, 0); s.badRamp(); } });
    expect(r.errors.join()).toMatch(/exponential ramp/);
    expect(auditCues([{ report: r, spec: { maxDuration: 0.3 } }]).join()).toMatch(/exponential ramp/);
  });

  it('restores the real timers and Math.random afterwards', () => {
    const before = [globalThis.setTimeout, Math.random];
    renderCue(make, { name: 'x', maxDuration: 0.2, play: (s) => s.loop(true) });
    expect([globalThis.setTimeout, Math.random]).toEqual(before);
  });
});

describe('compressor', () => {
  it('adds makeup gain to quiet audio and holds loud audio down', () => {
    const run = (vol: number) => {
      const ctx = new OfflineAudio(48000);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      comp.connect(ctx.destination);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = vol;
      o.connect(g).connect(comp);
      o.start(0);
      return analyseCue('c', ctx.render(0.5), 48000).peakDb - 20 * Math.log10(vol);
    };
    expect(run(0.01)).toBeGreaterThan(2); // well below threshold: makeup gain shows
    expect(run(0.9)).toBeLessThan(run(0.01)); // above threshold: less gain than makeup alone
  });
});
