import { getBestForConditions } from "./records";
import { saveUnityResult, UNITY_BEST_CONDITIONS } from "./unity-main-shell";

// This is the Unity ruleset port, including its star bonus. Keep that edition's
// existing score cohort so the fallback's quick-play best is never overwritten (2026-12-29).
export function readUrbanStrikeBest(): number {
  return getBestForConditions("urban-strike", UNITY_BEST_CONDITIONS)?.value ?? 0;
}
export function saveUrbanStrikeResult(won: boolean, score: number): number {
  saveUnityResult({ slug: "urban-strike", outcome: won ? "w" : "l", score });
  return readUrbanStrikeBest();
}
