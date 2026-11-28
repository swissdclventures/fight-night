import { SCRAP_FIGHT_FIRST_BEAT_MS } from "./scrap-fight";
import type { ScrapPersona } from "./scrap-lines";
import { scrapSkillStarText, scrapSkillTier } from "./scrap-skill";

export const SCRAP_INTRO_CUT_MS = 2300;
export const SCRAP_INTRO_BELL_MS = 2450;
export const SCRAP_INTRO_BELL_GAP_MS = 240;
export const SCRAP_INTRO_BELLS = 3;
export const SCRAP_INTRO_FIGHT_MS = 3250;
export const SCRAP_INTRO_FIRST_BEAT_AFTER_MS = 900;
export const SCRAP_INTRO_CALL_MS = 150;

export const SCRAP_INTRO_SHIFT_MS =
  SCRAP_INTRO_FIGHT_MS + SCRAP_INTRO_FIRST_BEAT_AFTER_MS - SCRAP_FIGHT_FIRST_BEAT_MS;

export type ScrapIntroStage = "closeup" | "bell" | "fight" | "done";

export function scrapIntroStage(elapsedMs: number): ScrapIntroStage {
  if (elapsedMs < SCRAP_INTRO_CUT_MS) return "closeup";
  if (elapsedMs < SCRAP_INTRO_FIGHT_MS) return "bell";
  if (elapsedMs < SCRAP_INTRO_FIGHT_MS + SCRAP_INTRO_FIRST_BEAT_AFTER_MS) return "fight";
  return "done";
}

export function scrapIntroBellTimes(): number[] {
  const out: number[] = [];
  for (let i = 0; i < SCRAP_INTRO_BELLS; i += 1) out.push(SCRAP_INTRO_BELL_MS + i * SCRAP_INTRO_BELL_GAP_MS);
  return out;
}

export function scrapIntroSkipMs(elapsedMs: number): number {
  return Math.max(0, SCRAP_INTRO_CUT_MS - elapsedMs);
}

export interface ScrapIntroCamInput {
  playerX: number;
  playerZ: number;
  npcX: number;
  npcY: number;
  npcZ: number;
}

export interface ScrapCamPose {
  x: number;
  y: number;
  z: number;
  pitchDeg: number;
  yawDeg: number;
}

const INTRO_FACE_Y = 1.62;
const INTRO_FROM_M = 1.3;
const INTRO_TO_M = 0.92;
const INTRO_SIDE_FROM_M = 0.46;
const INTRO_SIDE_TO_M = 0.3;
const INTRO_LOW_Y = 1.28;
const INTRO_HIGH_Y = 1.42;

export function scrapIntroCamPose(progress: number, input: ScrapIntroCamInput): ScrapCamPose {
  const t = Math.max(0, Math.min(1, progress));
  const ease = 1 - (1 - t) ** 2;
  let dx = input.playerX - input.npcX;
  let dz = input.playerZ - input.npcZ;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) {
    dx = 0;
    dz = 1;
  } else {
    dx /= len;
    dz /= len;
  }
  const rx = dz;
  const rz = -dx;
  const dist = INTRO_FROM_M + (INTRO_TO_M - INTRO_FROM_M) * ease;
  const side = INTRO_SIDE_FROM_M + (INTRO_SIDE_TO_M - INTRO_SIDE_FROM_M) * ease;
  const x = input.npcX + dx * dist + rx * side;
  const z = input.npcZ + dz * dist + rz * side;
  const y = input.npcY + INTRO_LOW_Y + (INTRO_HIGH_Y - INTRO_LOW_Y) * ease;
  const faceY = input.npcY + INTRO_FACE_Y;
  const flat = Math.max(0.3, Math.hypot(input.npcX - x, input.npcZ - z));
  return {
    x,
    y,
    z,
    pitchDeg: (Math.atan2(y - faceY, flat) * 180) / Math.PI,
    yawDeg: (Math.atan2(input.npcX - x, input.npcZ - z) * 180) / Math.PI,
  };
}

const PERSONA_TITLES: Record<ScrapPersona, string> = {
  lowlife: "STREET BRAWLER",
  bouncer: "THE BOUNCER",
  socialite: "THE SOCIALITE",
  tourist: "THE TOURIST",
  default: "THE CHALLENGER",
};

export interface ScrapRecord {
  wins: number;
  losses: number;
}

export interface ScrapIntroCard {
  headline: string;
  title: string;
  stars: string;
  tier: string;
  record: string;
}

export function scrapIntroCard(input: {
  name?: string | null;
  persona: ScrapPersona;
  skill: number;
  record?: ScrapRecord | null;
}): ScrapIntroCard {
  const title = PERSONA_TITLES[input.persona] ?? PERSONA_TITLES.default;
  const name = (input.name ?? "").trim().toUpperCase().slice(0, 24);
  const tier = scrapSkillTier(input.skill);
  const rec = input.record;
  const met = !!rec && rec.wins + rec.losses > 0;
  return {
    headline: name || title,
    title: name ? title : "",
    stars: scrapSkillStarText(input.skill),
    tier: tier === "boss" ? "BOSS" : tier === "mid" ? "CONTENDER" : "ROOKIE",
    record: met ? `REMATCH · YOU ${rec!.wins}–${rec!.losses}` : "FIRST MEETING",
  };
}

export function scrapIntroCardAlpha(elapsedMs: number): number {
  if (elapsedMs < 0 || elapsedMs >= SCRAP_INTRO_CUT_MS) return 0;
  const fadeIn = Math.min(1, elapsedMs / 220);
  const fadeOut = Math.min(1, (SCRAP_INTRO_CUT_MS - elapsedMs) / 260);
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

export const SCRAP_ANNOUNCER_CALLS = [
  "intro-lowlife",
  "intro-bouncer",
  "intro-socialite",
  "intro-tourist",
  "intro-default",
  "fight",
  "knockdown",
  "count-1",
  "count-2",
  "count-3",
  "count-4",
  "count-5",
  "count-6",
  "count-7",
  "fight-on",
  "ko",
  "ko-lost",
  "perfect",
  "counter",
  "max-power",
  "combo-12",
  "combo-upper",
  "combo-kick",
] as const;

export type ScrapCall = (typeof SCRAP_ANNOUNCER_CALLS)[number];

export const SCRAP_ANNOUNCER_DIR = "sounds/scrap/announcer";

export function scrapCallPath(call: ScrapCall): string {
  return `${SCRAP_ANNOUNCER_DIR}/${call}.mp3`;
}

export function scrapIntroCall(persona: ScrapPersona): ScrapCall {
  return `intro-${persona}` as ScrapCall;
}

export function scrapCountCall(n: number): ScrapCall | null {
  if (!Number.isInteger(n) || n < 1 || n > 7) return null;
  return `count-${n}` as ScrapCall;
}

export function scrapComboCall(comboName: string): ScrapCall | null {
  if (comboName === "1–2") return "combo-12";
  if (comboName === "UPPERCUT COMBO") return "combo-upper";
  if (comboName === "PUNCH + KICK") return "combo-kick";
  return null;
}

const PRIORITY_CALLS: ReadonlySet<ScrapCall> = new Set<ScrapCall>([
  "intro-lowlife",
  "intro-bouncer",
  "intro-socialite",
  "intro-tourist",
  "intro-default",
  "fight",
  "knockdown",
  "count-1",
  "count-2",
  "count-3",
  "count-4",
  "count-5",
  "count-6",
  "count-7",
  "fight-on",
  "ko",
  "ko-lost",
]);

export function scrapCallIsPriority(call: ScrapCall): boolean {
  return PRIORITY_CALLS.has(call);
}

export const SCRAP_FLOURISH_GAP_MS = 2600;
export const SCRAP_PRIORITY_HOLD_MS = 1400;

export function scrapCallAllowed(input: {
  call: ScrapCall;
  nowMs: number;
  lastCallAtMs: number;
  lastWasPriority: boolean;
}): boolean {
  if (scrapCallIsPriority(input.call)) return true;
  const since = input.nowMs - input.lastCallAtMs;
  if (input.lastWasPriority && since < SCRAP_PRIORITY_HOLD_MS) return false;
  return since >= SCRAP_FLOURISH_GAP_MS;
}

export function scrapHitStopMs(input: {
  tier: "close" | "turbo";
  score: number;
  finisher?: boolean;
}): number {
  if (input.finisher) return 170;
  if (input.tier === "turbo" && input.score >= 100) return 120;
  if (input.tier === "turbo") return 85;
  return 55;
}

export function scrapFrozenElapsed(elapsedMs: number, freezeAtMs: number, freezeMs: number): number {
  if (freezeMs <= 0 || freezeAtMs < 0) return elapsedMs;
  const into = elapsedMs - freezeAtMs;
  if (into <= 0) return elapsedMs;
  return elapsedMs - Math.min(into, freezeMs);
}
