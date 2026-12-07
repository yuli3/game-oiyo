import { describe, expect, it } from 'vitest';
import { analyseCue, auditCues, cueSimilarity, OfflineAudio } from './sfx-audit';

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

  it('flags clipping, over-long cues and two cues that sound alike', () => {
    expect(auditCues([{ report: render(0.004, 1000, 1.2), spec: { maxDuration: 0.3 } }]).join()).toMatch(/peak/);
    expect(auditCues([{ report: render(0.004), spec: { maxDuration: 0.05 } }]).join()).toMatch(/rings/);
    const a = render(0.004, 1000);
    const b = { ...render(0.004, 1010), name: 'twin' };
    expect(cueSimilarity(a, b)).toBeGreaterThan(0.97);
    expect(auditCues([{ report: a, spec: { maxDuration: 0.3 } }, { report: b, spec: { maxDuration: 0.3 } }]).join()).toMatch(/sound alike/);
  });
});
