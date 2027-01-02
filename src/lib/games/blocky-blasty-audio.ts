import { CORE_CUES, type CoreCue, type CueNote, type CueTable } from "./game-audio";
import { createTonePlayer } from "./tone";

// 2027-01-02 independent audit: phone speakers need an audible tap and failure tones above 200 Hz.
function tune(name: CoreCue): readonly CueNote[] {
  return CORE_CUES[name].map(([delay, frequency, duration, volume]) => [
    delay,
    name === "fail" ? (frequency === 170 ? 340 : 260) : frequency,
    duration,
    volume * 3,
  ]);
}
export const BB_CUES: CueTable<CoreCue> = {
  tap: tune("tap"),
  place: tune("place"),
  success: tune("success"),
  fail: tune("fail"),
  combo: tune("combo"),
  win: tune("win"),
  lose: tune("lose"),
};

export const BB_ENVELOPE = { attackSeconds: 0.008, releaseSeconds: 0.008 };
export function createBBTonePlayer() {
  return createTonePlayer(undefined, BB_ENVELOPE);
}
