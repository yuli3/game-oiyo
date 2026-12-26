// Swell Rescue: the sea lab's controls and its live wave spectrum.
import { useMemo } from "react";
import { Bird, Trash2 } from "lucide-react";
import { SEAS } from "../../../lib/games/swell-rescue/stages";
import type { SwellCopy } from "../../../lib/games/swell-rescue/copy";
import type { LabState } from "./engine";

export const LAB_PRESETS: readonly LabState[] = [
  { ...SEAS[0].weather, hour: 7.2 },
  { ...SEAS[1].weather, hour: 15 },
  { ...SEAS[2].weather, hour: 10 },
  { ...SEAS[3].weather, hour: 13 },
];
/** Beaufort force from wind speed in m/s (v = 0.836 B^1.5). */
export const beaufort = (wind: number) => Math.min(12, Math.round((wind / 0.836) ** (2 / 3)));

const W = 240, H = 64, LOW = 0.25, HIGH = 2.2;
const deg = Math.PI / 180;

interface Props {
  c: SwellCopy; lab: LabState; waves: number; ducks: number; spectrum(w: number): number;
  onChange(l: LabState): void; onDucks(): void; onClearDucks(): void;
}

export function LabPanel({ c, lab, waves, ducks, spectrum, onChange, onDucks, onClearDucks }: Props) {
  // The sea is rebuilt a moment after a slider rests, so `waves` tells us when to draw the curve again.
  const path = useMemo(() => {
    const v = Array.from({ length: 81 }, (_, i) => spectrum(LOW + ((HIGH - LOW) * i) / 80));
    const top = Math.max(...v, 1e-6);
    return v.map((e, i) => `${i ? "L" : "M"}${((i / 80) * W).toFixed(1)} ${(H - 3 - Math.sqrt(e / top) * (H - 10)).toFixed(1)}`).join("");
  }, [waves, spectrum]);
  const row = (key: string, label: string, value: number, min: number, max: number, step: number, text: string, set: (v: number) => LabState) => (
    <label key={key} className="grid gap-0.5 text-xs font-semibold">
      <span className="flex justify-between gap-2"><span className="text-swell-dim">{label}</span><span className="whitespace-nowrap tabular-nums">{text}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(set(Number(e.target.value)))} className="h-7 w-full cursor-pointer accent-swell-lamp" />
    </label>
  );
  const turn = (r: number) => Math.round(((r / deg) % 360 + 360) % 360);
  const clock = `${Math.floor(lab.hour)}:${String(Math.round((lab.hour % 1) * 60) % 60).padStart(2, "0")}`;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label={c.presets}>
        {c.seas.map((name, i) => (
          <button key={name} type="button" onClick={() => onChange({ ...LAB_PRESETS[i] })} className="min-h-11 rounded-lg border border-swell-rim px-1.5 text-xs font-bold leading-tight transition-transform active:scale-95">{name}</button>
        ))}
      </div>
      <div className="rounded-lg bg-swell-night/60 p-2">
        <p className="flex justify-between text-xs font-semibold"><span className="text-swell-dim">{c.spectrum}</span><span className="tabular-nums">{c.waves} {waves.toFixed(1)} m · {beaufort(lab.wind)} {c.beaufort[beaufort(lab.wind)]}</span></p>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full" preserveAspectRatio="none" role="img" aria-label={c.spectrumNote}>
          <path d={`${path}L${W} ${H}L0 ${H}Z`} className="fill-swell-sea/25" />
          <path d={path} fill="none" className="stroke-swell-sea" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <p className="text-xs text-swell-dim">{c.spectrumNote}</p>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        {row("wind", c.wind, lab.wind, 1, 30, 0.5, `${lab.wind.toFixed(1)} m/s`, (wind) => ({ ...lab, wind }))}
        {row("fetch", c.fetch, lab.fetch, 5, 400, 5, `${lab.fetch} km`, (fetch) => ({ ...lab, fetch }))}
        {row("swell", c.swell, lab.swell, 0, 6, 0.1, `${lab.swell.toFixed(1)} m`, (swell) => ({ ...lab, swell }))}
        {row("period", c.period, lab.period, 6, 18, 0.5, `${lab.period.toFixed(1)} s`, (period) => ({ ...lab, period }))}
        {row("wd", c.windDir, turn(lab.windDir), 0, 355, 5, `${turn(lab.windDir)}°`, (v) => ({ ...lab, windDir: v * deg }))}
        {row("sd", c.swellDir, turn(lab.swellDir), 0, 355, 5, `${turn(lab.swellDir)}°`, (v) => ({ ...lab, swellDir: v * deg }))}
      </div>
      {row("hour", c.hour, lab.hour, 0, 23.75, 0.25, clock, (hour) => ({ ...lab, hour }))}
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" disabled={ducks >= 64} onClick={onDucks} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-swell-lamp px-2 text-sm font-black text-swell-night transition-transform active:scale-95 disabled:opacity-50"><Bird className="size-4" aria-hidden="true" /><span>{c.ducks}</span></button>
        <button type="button" disabled={ducks === 0} onClick={onClearDucks} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-swell-rim px-2 text-sm font-bold transition-transform active:scale-95 disabled:opacity-50"><Trash2 className="size-4" aria-hidden="true" /><span>{c.clearDucks}</span></button>
      </div>
    </div>
  );
}
