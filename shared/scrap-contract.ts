import type { HostOverrideId } from "./plugin-contract";
import { SCRAP_GUARD_MARKER } from "./scrap-emotes";
import type { ScrapMechanic } from "./scrap-fight";
import { normalizeZoneLogoAsset, type ZoneLogoAsset } from "./zone-entry-card";

export const SCRAP_VERSION = 1 as const;

export type ScrapIntensity = "tease" | "bully";

export const SCRAP_INTENSITIES: readonly ScrapIntensity[] = ["tease", "bully"];

export interface ScrapConfig {
  enabled: boolean;
  grantNpcAsTarget: boolean;
  npcCanInitiate: boolean;
  playerCanInitiate: boolean;
  npcNames?: string[];
  npcApproachEverySeconds: number;
  maxConcurrent: number;
  guestCooldownSeconds: number;
  npcCooldownSeconds: number;
  approachRadiusM: number;
  playerInitiateRadiusM: number;
  intensity: ScrapIntensity;
  playerWinBias: number;
  mechanic: ScrapMechanic;
  maxBackers: number;
  fightMusic: string;
  shovePushM: number;
  skillByGroup: Record<string, number>;
  humanEdition: boolean;
  ringIntro: boolean;
  announcer: boolean;
  hitStop: boolean;
  knockdowns: boolean;
}

export interface ScrapHumanAppConfig {
  enabled: boolean;
  groundLogo?: ZoneLogoAsset;
  groundLogoFile?: string;
}

export const DEFAULT_SCRAP_HUMAN_APP_CONFIG: ScrapHumanAppConfig = { enabled: false };

export function defaultScrapHumanAppConfig(): ScrapHumanAppConfig {
  return { ...DEFAULT_SCRAP_HUMAN_APP_CONFIG };
}

export function normalizeScrapHumanAppConfig(raw: unknown): ScrapHumanAppConfig {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const logo = normalizeZoneLogoAsset(input.groundLogo);
  const file = typeof input.groundLogoFile === "string" ? input.groundLogoFile.trim() : "";
  return {
    enabled: input.enabled === true,
    ...(logo ? { groundLogo: logo } : {}),
    ...(file ? { groundLogoFile: file } : {}),
  };
}

export const DEFAULT_SCRAP_CONFIG: ScrapConfig = {
  enabled: false,
  grantNpcAsTarget: true,
  npcCanInitiate: true,
  playerCanInitiate: true,
  npcApproachEverySeconds: 90,
  maxConcurrent: 1,
  guestCooldownSeconds: 180,
  npcCooldownSeconds: 120,
  approachRadiusM: 8,
  playerInitiateRadiusM: 3,
  intensity: "bully",
  playerWinBias: 0.85,
  mechanic: "aim",
  maxBackers: 0,
  fightMusic: "",
  shovePushM: 0.7,
  skillByGroup: {},
  humanEdition: false,
  ringIntro: true,
  announcer: true,
  hitStop: true,
  knockdowns: true,
};

function normalizeSkillByGroup(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const id = key.trim();
    if (!id) continue;
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n)) continue;
    out[id] = Math.min(1, Math.max(0, n));
  }
  return out;
}

function normalizeFightMusic(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const value = raw.trim().slice(0, 400);
  const legacy = value.toLowerCase().replace(/\\/g, "/");
  return legacy === "bed" || legacy === "sounds/scrap/bed.wav" ? "" : value;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function num(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, min, max);
}

export function normalizeScrapConfig(raw: unknown): ScrapConfig {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const intensity = SCRAP_INTENSITIES.includes(input.intensity as ScrapIntensity)
    ? (input.intensity as ScrapIntensity)
    : DEFAULT_SCRAP_CONFIG.intensity;
  return {
    enabled: input.enabled === true,
    grantNpcAsTarget: input.grantNpcAsTarget !== false,
    npcCanInitiate: input.npcCanInitiate !== false,
    playerCanInitiate: input.playerCanInitiate !== false,
    npcNames: Array.isArray(input.npcNames) ? [...new Set(input.npcNames.filter((name): name is string => typeof name === 'string').map(name => name.trim()).filter(Boolean))] : [],
    npcApproachEverySeconds: num(
      input.npcApproachEverySeconds,
      DEFAULT_SCRAP_CONFIG.npcApproachEverySeconds,
      15,
      600
    ),
    maxConcurrent: Math.round(num(input.maxConcurrent, DEFAULT_SCRAP_CONFIG.maxConcurrent, 1, 4)),
    guestCooldownSeconds: num(
      input.guestCooldownSeconds,
      DEFAULT_SCRAP_CONFIG.guestCooldownSeconds,
      30,
      900
    ),
    npcCooldownSeconds: num(
      input.npcCooldownSeconds,
      DEFAULT_SCRAP_CONFIG.npcCooldownSeconds,
      20,
      600
    ),
    approachRadiusM: num(input.approachRadiusM, DEFAULT_SCRAP_CONFIG.approachRadiusM, 3, 20),
    playerInitiateRadiusM: num(
      input.playerInitiateRadiusM,
      DEFAULT_SCRAP_CONFIG.playerInitiateRadiusM,
      1.5,
      8
    ),
    intensity,
    playerWinBias: num(input.playerWinBias, DEFAULT_SCRAP_CONFIG.playerWinBias, 0.5, 0.95),
    mechanic: input.mechanic === "cue" ? "cue" : "aim",
    maxBackers: Math.round(num(input.maxBackers, DEFAULT_SCRAP_CONFIG.maxBackers, 0, 4)),
    fightMusic: normalizeFightMusic(input.fightMusic),
    shovePushM: num(input.shovePushM, DEFAULT_SCRAP_CONFIG.shovePushM, 0, 2),
    skillByGroup: normalizeSkillByGroup(input.skillByGroup),
    humanEdition: input.humanEdition === true,
    ringIntro: input.ringIntro !== false,
    announcer: input.announcer !== false,
    hitStop: input.hitStop !== false,
    knockdowns: input.knockdowns !== false,
  };
}

export function defaultScrapConfig(): ScrapConfig {
  return { ...DEFAULT_SCRAP_CONFIG };
}

export function scrapAllowsNpc(config: ScrapConfig, name: string): boolean {
  return !config.npcNames?.length || config.npcNames.some(allowed => allowed.toLowerCase() === name.trim().toLowerCase());
}

export function scrapReservesNamedNpc(config: ScrapConfig, name: string): boolean {
  return config.enabled && !!config.npcNames?.length
    && (config.playerCanInitiate || config.npcCanInitiate) && scrapAllowsNpc(config, name);
}

export function grantedOverridesFromApps(apps: {
  scrap?: { enabled?: boolean; grantNpcAsTarget?: boolean };
}): HostOverrideId[] {
  if (apps.scrap?.enabled === true && apps.scrap.grantNpcAsTarget !== false) {
    return ["npc.asTarget"];
  }
  return [];
}

export interface ScrapBeatCard {
  id: string;
  emote: string;
  lines: readonly string[];
  holdMs: number;
}

export const SCRAP_APPROACH_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "hey_you",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Hey — you. Press E.", "Hold up. Scrap.", "You. Yeah you."],
    holdMs: 1600,
  },
  {
    id: "come_here",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Come here. Press E.", "Don't walk off.", "Gloves. Now."],
    holdMs: 1600,
  },
];

export const SCRAP_TEASE_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "look",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Put 'em up. Press E.", "Scrap. Right now.", "Don't freeze. Fight."],
    holdMs: 1800,
  },
  {
    id: "crowd",
    emote: SCRAP_GUARD_MARKER,
    lines: ["We run this block.", "Cute outfit.", "You just gonna stand there?"],
    holdMs: 1800,
  },
];

export const SCRAP_ESCALATE_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "push",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Say something.", "Don't freeze up.", "You hearing me?"],
    holdMs: 1800,
  },
  {
    id: "circle",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Friends, look.", "This one's shy.", "Back up — give them room."],
    holdMs: 1900,
  },
];

export const SCRAP_CHALLENGE_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "gloves",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Put these on.", "Scrap. Right here.", "Don't make me wait."],
    holdMs: 1600,
  },
];

export const SCRAP_FIGHT_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "guard",
    emote: SCRAP_GUARD_MARKER,
    lines: ["Come on.", "Hands up.", "Hit me."],
    holdMs: 2000,
  },
];

export const SCRAP_PLAYER_WIN_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "down",
    emote: "shrug",
    lines: ["Alright, alright.", "Okay — you got it.", "We're good. We're good."],
    holdMs: 2000,
  },
];

export const SCRAP_NPC_WIN_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "easy",
    emote: "dab",
    lines: ["That's it?", "Next time bring friends.", "Walk it off."],
    holdMs: 2000,
  },
];

export const SCRAP_WALK_AWAY_CARDS: readonly ScrapBeatCard[] = [
  {
    id: "whatever",
    emote: "shrug",
    lines: ["Whatever.", "Not worth it.", "Go on then."],
    holdMs: 1400,
  },
];

export function scrapEngageHoverText(input: {
  scrapOn: boolean;
  pinned: boolean;
  guestBusy: boolean;
  label: string;
}): string {
  if (!input.scrapOn) return `Select ${input.label}`;
  if (input.pinned) return "At the bag";
  if (input.guestBusy) return "Finish your turn";
  return "Fight";
}
