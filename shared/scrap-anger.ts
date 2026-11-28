import { scrapLine, type ScrapPersona } from "./scrap-lines";

export const SCRAP_ANGER_PRESSES = 3;
export const SCRAP_ANGER_PER_PRESS = 1 / SCRAP_ANGER_PRESSES + 0.001;
export const SCRAP_ANGER_DECAY_PER_SEC = 0.05;
export const SCRAP_ANGER_PRESS_COOLDOWN_MS = 320;
export const SCRAP_ANGER_FULL = 1;

export const SCRAP_ANGER_BOIL_HOLD_MS = 1400;

export interface ScrapAngerState {
  value: number;
  lastPressAtMs: number;
  fullSinceMs: number;
  boiled: boolean;
}

export function emptyScrapAnger(): ScrapAngerState {
  return { value: 0, lastPressAtMs: 0, fullSinceMs: 0, boiled: false };
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

export function scrapAngerGain(_skill: number): number {
  return SCRAP_ANGER_PER_PRESS;
}

export function scrapAngerPress(
  state: ScrapAngerState,
  nowMs: number,
  skill: number
): ScrapAngerState {
  if (state.boiled) return state;
  if (nowMs - state.lastPressAtMs < SCRAP_ANGER_PRESS_COOLDOWN_MS) return state;
  const value = clamp01(state.value + scrapAngerGain(skill));
  const full = value >= SCRAP_ANGER_FULL;
  return {
    value,
    lastPressAtMs: nowMs,
    fullSinceMs: full ? state.fullSinceMs || nowMs : 0,
    boiled: false,
  };
}

export function scrapAngerTick(state: ScrapAngerState, dtMs: number, nowMs = 0): ScrapAngerState {
  if (state.boiled) return state;
  if (state.value >= SCRAP_ANGER_FULL) {
    const since = state.fullSinceMs || nowMs;
    if (nowMs && nowMs - since >= SCRAP_ANGER_BOIL_HOLD_MS) {
      return { ...state, fullSinceMs: since, boiled: true };
    }
    return state.fullSinceMs ? state : { ...state, fullSinceMs: since };
  }
  if (state.value <= 0) return state;
  const drop = (SCRAP_ANGER_DECAY_PER_SEC * Math.min(500, Math.max(0, dtMs))) / 1000;
  const value = clamp01(state.value - drop);
  return value === state.value ? state : { ...state, value, fullSinceMs: 0 };
}

export function scrapAngerPressesToBoil(skill: number): number {
  return Math.ceil(SCRAP_ANGER_FULL / scrapAngerGain(skill));
}

export type ScrapAngerMood = "cold" | "warming" | "hot" | "boiling";

export function scrapAngerMood(value: number): ScrapAngerMood {
  if (value >= SCRAP_ANGER_FULL) return "boiling";
  if (value >= 0.66) return "hot";
  if (value > 0) return "warming";
  return "cold";
}

export type ScrapProvocationStage = 0 | 1 | 2 | 3;

export function scrapProvocationStage(value: number): ScrapProvocationStage {
  if (value >= 1) return 3;
  if (value >= 0.66) return 2;
  if (value > 0.33) return 1;
  return 0;
}

export interface ScrapProvocationBeat {
  stage: ScrapProvocationStage;
  emotes: readonly ScrapProvocationEmote[];
  shove: boolean;
  approach: boolean;
}

export type ScrapProvocationEmote = "attention" | "taunt1" | "taunt2" | "taunt3" | "push";

export const SCRAP_PROVOCATION_BEATS: readonly ScrapProvocationBeat[] = [
  { stage: 1, emotes: ["attention"], shove: false, approach: false },
  { stage: 2, emotes: ["taunt1", "taunt2", "taunt3"], shove: false, approach: false },
  { stage: 3, emotes: ["push"], shove: true, approach: true },
];

export function scrapProvocationBeat(stage: ScrapProvocationStage): ScrapProvocationBeat | null {
  return SCRAP_PROVOCATION_BEATS.find((b) => b.stage === stage) ?? null;
}

export function scrapProvocationEmote(stage: ScrapProvocationStage, seed: number): ScrapProvocationEmote | null {
  const beat = scrapProvocationBeat(stage);
  if (!beat) return null;
  return beat.emotes[Math.abs(seed) % beat.emotes.length] ?? null;
}

export function scrapPlayerProvokeRole(_stage: ScrapProvocationStage = 1): ScrapProvocationEmote {
  return "taunt1";
}

export function scrapProvocationLine(
  stage: ScrapProvocationStage,
  seed: number,
  persona: ScrapPersona = "default"
): string | null {
  if (stage < 1) return null;
  return scrapLine(persona, stage as 1 | 2 | 3, seed);
}
