import { scrapMove, scrapMoveInRange, type ScrapMoveKind } from "./scrap-moves";

export type ScrapMechanic = "aim" | "cue";

export const SCRAP_FIGHT_MAX_MS = 210_000;
export const SCRAP_FIGHT_PHASE_MS = SCRAP_FIGHT_MAX_MS + 30_000;
export const SCRAP_FIGHT_YOUR_HP = 10;
export const SCRAP_FIGHT_TURBO_DAMAGE = 2;
export const SCRAP_FIGHT_CLOSE_DAMAGE = 0.8;
export const SCRAP_FIGHT_PUNCH_COOLDOWN_MS = 260;
export const SCRAP_CHARGE_FULL_MS = 400;
export const SCRAP_CHARGE_MAX_HOLD_MS = 4100;
export const SCRAP_CHARGE_MIN = 0.28;
export const SCRAP_CHARGE_TAP_MS = 90;
export const SCRAP_STAMINA_MAX = 100;
export const SCRAP_STAMINA_REGEN_PER_SEC = 22;
export const SCRAP_STAMINA_REGEN_DELAY_MS = 650;
export const SCRAP_GUARD_DRAIN_PER_SEC = 10;
export const SCRAP_DOUBLE_GUARD_DRAIN_PER_SEC = 10;
export const SCRAP_PUNISH_DELAY_MS = 320;
export const SCRAP_HEAVY_RANGE_M = 3.3;
export const SCRAP_HEAVY_DAMAGE = 2;
export const SCRAP_HEAVY_BLOCK_FRACTION = 0.25;
export const SCRAP_HEAVY_BLOCK_STAMINA = 10;
export const SCRAP_GUARD_MIN_STAMINA = 5;
export const SCRAP_GUARD_CHIP_FRACTION = 0.12;
export const SCRAP_DOUBLE_GUARD_CHIP_FRACTION = 0.12;
export const SCRAP_PERFECT_GUARD_MS = 450;
export const SCRAP_TURTLE_UPPER_AFTER_MS = 2000;
export const SCRAP_TURTLE_UPPER_TELL_MS = 750;
export const SCRAP_TURTLE_UPPER_COOLDOWN_MS = 2800;
export const SCRAP_TURTLE_UPPER_STAMINA = 12;
export const SCRAP_TURTLE_UPPER_DAMAGE = 1.18;
export const SCRAP_COUNTER_WINDOW_MS = 1250;
export const SCRAP_FIGHT_EXPOSED_MS = 800;
export const SCRAP_DODGE_MS = 520;
export const SCRAP_DODGE_COOLDOWN_MS = 380;
export const SCRAP_SWING_CONTACT = 0.7;
export const SCRAP_OPEN_SHOULDER_MS = 380;
export const SCRAP_FIGHT_FIRST_BEAT_MS = 2000;
export const SCRAP_LOCK_SETTLE = 0.4;
export const SCRAP_STILL_SPEED = 0.12;
export const SCRAP_ALIGN_FULL_MS = 400;
export const SCRAP_ALIGN_DECAY_PER_SEC = 1.35;
export const SCRAP_ALIGN_MATCH = 0.58;
export const SCRAP_ALIGN_GLANCE = 0.22;
export const SCRAP_HOOK_RANGE_M = 2.35;
export const SCRAP_HYPE_CLAP_MS = 420;
export const SCRAP_HYPE_COOLDOWN_MS = 8000;
export const SCRAP_HYPE_STAMINA = 18;
export const SCRAP_HYPE_POWER_HOLD_MS = 2500;

export type ScrapFightOutcome = "pending" | "player_win" | "npc_win" | "walk_away";
export type ScrapPunchResult = "turbo" | "close" | "miss" | "ignored";
export type ScrapSwingKind = "jab" | "cross";
export type ScrapOverlapQuality = "miss" | "glance" | "locked";

export type ScrapDefendHands = "both" | "left" | "right" | null;

export function scrapDefendHandsFromInput(input: {
  leftHand?: boolean;
  rightHand?: boolean;
  defend?: boolean;
}): ScrapDefendHands {
  const left = !!input.leftHand;
  const right = !!input.rightHand;
  if (!left && !right) return null;
  if (left && !right) return "left";
  if (right && !left) return "right";
  return "both";
}

export function scrapBlocksSwing(hands: ScrapDefendHands, swing: ScrapSwingKind): boolean {
  if (!hands) return false;
  if (hands === "both") return true;
  if (swing === "jab") return hands === "right";
  return hands === "left";
}

export function scrapBlockSide(swing: ScrapSwingKind): "left" | "right" {
  return swing === "jab" ? "right" : "left";
}

export function scrapAlignStep(align: number, holding: boolean, dtMs: number): number {
  const cur = Math.min(1, Math.max(0, align));
  const dt = Math.max(0, dtMs);
  if (holding) {
    return Math.min(1, cur + dt / SCRAP_ALIGN_FULL_MS);
  }
  return Math.max(0, cur - (dt / 1000) * SCRAP_ALIGN_DECAY_PER_SEC);
}

export function scrapOverlapQuality(cue: ScrapCue, align: number): ScrapOverlapQuality {
  const a = Math.min(1, Math.max(0, align));
  if (cue === "now" && a >= SCRAP_ALIGN_MATCH) return "locked";
  if (cue === "now") return "glance";
  if (cue === "close" && a >= SCRAP_ALIGN_GLANCE) return "glance";
  return "miss";
}

export function scrapHitCallout(quality: ScrapOverlapQuality): "miss" | "hit" | "max" {
  if (quality === "locked") return "max";
  if (quality === "glance") return "hit";
  return "miss";
}

export function scrapHookReachable(distM: number): boolean {
  return Number.isFinite(distM) && distM <= SCRAP_HOOK_RANGE_M;
}
export type ScrapBeatKind = "guard" | "tell" | "jab" | "cross" | "open" | "heavy";
export type ScrapCue = "wait" | "close" | "now" | "incoming";
export type ScrapDodgeDir = "left" | "right";
export type ScrapKoStyle =
  | "fly_back"
  | "slam"
  | "crumple"
  | "face_down"
  | "knees"
  | "spin"
  | "daze"
  | "stagger"
  | "roll"
  | "three_point"
  | "crouch"
  | "heap";
export const SCRAP_KO_STYLES: readonly ScrapKoStyle[] = [
  "fly_back",
  "slam",
  "face_down",
  "stagger",
  "spin",
  "roll",
];

export interface ScrapKoHit {
  move?: ScrapMoveKind;
  charge?: number;
  turbo?: boolean;
  score?: number;
  side?: "front" | "left" | "right";
}

export interface ScrapKoTravel {
  durationMs: number;
  backM: number;
  upM: number;
  spinDeg: number;
}

export function scrapKoTravel(style: ScrapKoStyle): ScrapKoTravel {
  switch (style) {
    case "fly_back":
      return { durationMs: 1700, backM: 2.4, upM: 0.85, spinDeg: 0 };
    case "slam":
      return { durationMs: 1500, backM: 2.8, upM: 0.95, spinDeg: 25 };
    case "crumple":
      return { durationMs: 1300, backM: 0.9, upM: 0.25, spinDeg: 0 };
    case "face_down":
      return { durationMs: 2100, backM: 1.8, upM: 0.4, spinDeg: 0 };
    case "knees":
      return { durationMs: 900, backM: 0.35, upM: 0, spinDeg: 0 };
    case "spin":
      return { durationMs: 1600, backM: 1.6, upM: 0.7, spinDeg: 420 };
    case "daze":
      return { durationMs: 1400, backM: 0.8, upM: 0.2, spinDeg: 0 };
    case "stagger":
      return { durationMs: 1800, backM: 1.5, upM: 0.45, spinDeg: 0 };
    case "roll":
      return { durationMs: 1600, backM: 2.2, upM: 0.55, spinDeg: 180 };
    case "three_point":
      return { durationMs: 1200, backM: 1.1, upM: 0.6, spinDeg: 0 };
    case "crouch":
      return { durationMs: 800, backM: 0.4, upM: 0, spinDeg: 0 };
    case "heap":
      return { durationMs: 1100, backM: 0.7, upM: 0.15, spinDeg: 40 };
  }
}

export function scrapKoPreludeMs(style: ScrapKoStyle): number {
  if (style === "daze" || style === "stagger") return 900;
  return 720;
}

export function scrapKoFaceYawDeg(
  style: ScrapKoStyle,
  originX: number,
  originZ: number,
  foeX: number,
  foeZ: number
): number {
  const toward = (Math.atan2(foeX - originX, foeZ - originZ) * 180) / Math.PI;
  if (style === "face_down") return toward;
  if (style === "roll") return toward + 90;
  return toward + 180;
}

export function scrapKoPose(
  u: number,
  travel: ScrapKoTravel
): { back: number; lift: number; yawAdd: number } {
  const t = u <= 0 ? 0 : u >= 1 ? 1 : u;
  const ease = t * t * (3 - 2 * t);
  return {
    back: travel.backM * ease,
    lift: travel.upM * Math.sin(t * Math.PI),
    yawAdd: travel.spinDeg * ease,
  };
}

export function scrapKoBodyAngles(
  style: ScrapKoStyle,
  u: number
): { pitchDeg: number; rollDeg: number; floorLiftM: number } {
  const t = u <= 0 ? 0 : u >= 1 ? 1 : u;
  const fall = 1 - (1 - t) ** 2;
  const wobble = Math.sin(t * Math.PI);
  switch (style) {
    case "face_down":
      return { pitchDeg: 92 * fall, rollDeg: 5 * wobble, floorLiftM: 0.15 * fall };
    case "roll":
      return { pitchDeg: -38 * fall, rollDeg: 92 * fall, floorLiftM: 0.11 * fall };
    case "spin":
      return { pitchDeg: -82 * fall, rollDeg: 18 * wobble, floorLiftM: 0.15 * fall };
    case "slam":
      return { pitchDeg: -104 * fall, rollDeg: 12 * wobble, floorLiftM: 0.16 * fall };
    case "knees":
    case "crouch":
    case "three_point":
      return { pitchDeg: -68 * fall, rollDeg: -8 * wobble, floorLiftM: 0.12 * fall };
    case "heap":
      return { pitchDeg: -86 * fall, rollDeg: 28 * fall, floorLiftM: 0.13 * fall };
    case "fly_back":
    case "crumple":
    case "daze":
    case "stagger":
    default:
      return { pitchDeg: -90 * fall, rollDeg: -7 * wobble, floorLiftM: 0.15 * fall };
  }
}

export const SCRAP_KO_CAM_HOLD_MS = 420;
export const SCRAP_KO_CAM_ORBIT_MS = 7200;
export const SCRAP_KO_CAM_SWEEP = Math.PI * 1.15;

export function scrapKoCutPose(
  progress: number,
  input: {
    playerX: number;
    playerY: number;
    playerZ: number;
    npcX: number;
    npcY: number;
    npcZ: number;
  }
): { x: number; y: number; z: number; yawDeg: number; pitchDeg: number } {
  const t = progress <= 0 ? 0 : progress >= 1 ? 1 : progress;
  const ease = 1 - (1 - t) ** 3;
  let dx = input.npcX - input.playerX;
  let dz = input.npcZ - input.playerZ;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  const midX = (input.playerX + input.npcX) / 2;
  const midZ = (input.playerZ + input.npcZ) / 2;
  const rightX = -dz;
  const rightZ = dx;
  const ang = -SCRAP_KO_CAM_SWEEP * ease;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const ox = rightX * cos - rightZ * sin;
  const oz = rightX * sin + rightZ * cos;
  const dist = 4.4 + 2.6 * ease;
  const lookY = input.npcY + 1.45 - 1.05 * ease;
  const camY = input.playerY + 1.55 + 1.85 * ease;
  const x = midX + ox * dist;
  const z = midZ + oz * dist;
  const flat = Math.max(0.6, Math.hypot(input.npcX - x, input.npcZ - z));
  const pitchDeg = (Math.atan2(camY - lookY, flat) * 180) / Math.PI;
  const yawDeg = (Math.atan2(input.npcX - x, input.npcZ - z) * 180) / Math.PI;
  return { x, y: camY, z, yawDeg, pitchDeg };
}

export interface ScrapBeat {
  kind: ScrapBeatKind;
  ms: number;
}

export interface ScrapPattern {
  id: string;
  read: string;
  beats: readonly ScrapBeat[];
}

export const SCRAP_PATTERNS: readonly ScrapPattern[] = [
  {
    id: "braggart",
    read: "taunts, then drops the guard — hit right after the taunt",
    beats: [
      { kind: "guard", ms: 900 },
      { kind: "tell", ms: 700 },
      { kind: "open", ms: 760 },
      { kind: "cross", ms: 820 },
      { kind: "guard", ms: 520 },
    ],
  },
  {
    id: "jabber",
    read: "two quick jabs, a breath, then open",
    beats: [
      { kind: "jab", ms: 780 },
      { kind: "jab", ms: 780 },
      { kind: "guard", ms: 460 },
      { kind: "open", ms: 800 },
      { kind: "guard", ms: 720 },
    ],
  },
  {
    id: "heavy",
    read: "winds up, throws the big one, and is wide open after it — dodge, then hit",
    beats: [
      { kind: "guard", ms: 1200 },
      { kind: "tell", ms: 620 },
      { kind: "cross", ms: 860 },
      { kind: "open", ms: 900 },
      { kind: "guard", ms: 420 },
    ],
  },
  {
    id: "counterpuncher",
    read: "guards the cheek, checks with a jab, then leaves a short counter lane",
    beats: [
      { kind: "guard", ms: 720 },
      { kind: "jab", ms: 740 },
      { kind: "open", ms: 800 },
      { kind: "cross", ms: 800 },
      { kind: "guard", ms: 680 },
    ],
  },
  {
    id: "switch",
    read: "opens with the rear hand, resets, feints, then switches into an opening",
    beats: [
      { kind: "cross", ms: 800 },
      { kind: "guard", ms: 540 },
      { kind: "tell", ms: 430 },
      { kind: "open", ms: 800 },
      { kind: "jab", ms: 720 },
      { kind: "guard", ms: 480 },
    ],
  },
  {
    id: "rusher",
    read: "rushes a one-two, overcommits, then snaps one last jab",
    beats: [
      { kind: "jab", ms: 720 },
      { kind: "cross", ms: 780 },
      { kind: "open", ms: 800 },
      { kind: "jab", ms: 700 },
      { kind: "guard", ms: 760 },
    ],
  },
  {
    id: "boss",
    read: "jab, cross, feint, jab — the opening is short and comes after the fourth beat",
    beats: [
      { kind: "jab", ms: 720 },
      { kind: "cross", ms: 800 },
      { kind: "guard", ms: 360 },
      { kind: "tell", ms: 440 },
      { kind: "jab", ms: 720 },
      { kind: "open", ms: 700 },
      { kind: "guard", ms: 620 },
    ],
  },
];

export interface ScrapFightTiming {
  speed: number;
  theirHp: number;
  jabDamage: number;
  crossDamage: number;
  pattern: ScrapPattern;
  heavyDamage?: number;
  punish?: boolean;
  missStamina?: number;
  knockdownCount?: number;
}

export interface ScrapFightState {
  startedAtMs: number;
  seed: number;
  theirHp: number;
  theirMaxHp: number;
  yourHp: number;
  yourMaxHp: number;
  punchIndex: number;
  lastPunchAtMs: number;
  recoveryUntilMs: number;
  yourStamina: number;
  yourMaxStamina: number;
  lastTickAtMs: number;
  guardHands: ScrapDefendHands;
  guardStartedAtMs: number;
  bothGuardSinceMs: number;
  upperTellAtMs: number;
  upperReadyAtMs: number;
  counterUntilMs: number;
  exposedUntilMs: number;
  dodgeAtMs: number;
  dodgeDir: ScrapDodgeDir | null;
  dodgeHeld: boolean;
  hypeClapUntilMs: number;
  hypePowerUntilMs: number;
  hypeReadyAtMs: number;
  resolvedSwingKey: string | null;
  beatKey: string | null;
  landedAtMs: number;
  hurtAtMs: number;
  lastResult: ScrapPunchResult | null;
  lastMove: ScrapMoveKind | null;
  lastCharge: number;
  outcome: ScrapFightOutcome;
  koStyle: ScrapKoStyle;
  knockdownsLeft: number;
  knockdowns: number;
  downAtMs: number;
  downUntilMs: number;
  punishAtMs: number;
}

export type ScrapFightEvent =
  | { kind: "beat"; beat: ScrapBeatKind; index: number; cycle: number }
  | { kind: "swing_start"; swing: ScrapSwingKind }
  | { kind: "swing_land"; swing: ScrapSwingKind; damage: number; exposed: boolean }
  | { kind: "swing_whiffed"; swing: ScrapSwingKind; distanceM: number }
  | { kind: "swing_dodged"; swing: ScrapSwingKind; dir: ScrapDodgeDir }
  | { kind: "swing_blocked"; swing: ScrapSwingKind; hands: Exclude<ScrapDefendHands, null>; perfect: boolean; chip: number }
  | { kind: "upper_tell"; inMs: number }
  | { kind: "upper_land"; damage: number }
  | { kind: "upper_avoided"; reason: "guard_dropped" | "dodge" | "range" }
  | { kind: "heavy_start"; inMs: number }
  | { kind: "heavy_land"; damage: number }
  | { kind: "heavy_blocked"; damage: number }
  | { kind: "heavy_avoided"; reason: "dodge" | "range" }
  | { kind: "npc_win" };

function mix(a: number, b: number): number {
  return Math.imul((a ^ 0x9e3779b9) + b, 2654435761) >>> 0;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function scrapKoStyleFor(seed: number, hit?: ScrapKoHit): ScrapKoStyle {
  if (!hit) {
    return SCRAP_KO_STYLES[mix(seed, 0x4b0) % SCRAP_KO_STYLES.length]!;
  }
  const charge = hit.charge ?? 0;
  const force = !!hit.turbo || charge >= 0.88 || (hit.score ?? 0) >= 100;
  const move = hit.move ?? "cross";
  const side = hit.side ?? "front";
  let pool: readonly ScrapKoStyle[];
  if (side === "left" || side === "right") {
    pool = force ? ["roll", "spin", "slam"] : ["roll", "stagger", "face_down"];
  } else if (move === "front_kick" || move === "combo") {
    pool = force ? ["slam", "spin", "fly_back"] : ["fly_back", "slam", "roll"];
  } else if (move === "uppercut") {
    pool = force ? ["slam", "stagger", "spin"] : ["stagger", "face_down", "crumple"];
  } else if (move === "jab") {
    pool = force ? ["fly_back", "stagger", "face_down"] : ["stagger", "roll", "face_down"];
  } else {
    pool = force ? ["slam", "spin", "fly_back"] : ["fly_back", "face_down", "stagger"];
  }
  const pick = mix(seed, mix(hit.score ?? 0, Math.round(charge * 97) + (force ? 11 : 0)));
  return pool[pick % pool.length]!;
}

export function scrapPatternCycleMs(pattern: ScrapPattern, speed = 1): number {
  return pattern.beats.reduce((sum, beat) => sum + beat.ms, 0) * speed;
}

export const SCRAP_BREATHER_EVERY_CYCLES = 3;
export const SCRAP_BREATHER_MS = 3000;
export const SCRAP_BREATHER_STEP_M = 1.6;

export function scrapBreatherCycle(cycle: number): boolean {
  return cycle > 0 && cycle % SCRAP_BREATHER_EVERY_CYCLES === 0;
}

export const SCRAP_KNOCKDOWN_GETUP_HP = 2;
export const SCRAP_KNOCKDOWN_FIRST_COUNT_MS = 1100;
export const SCRAP_KNOCKDOWN_COUNT_STEP_MS = 620;
export const SCRAP_KNOCKDOWN_GETUP_AFTER_MS = 450;
export const SCRAP_KNOCKDOWN_RISE_MS = 2200;
export const SCRAP_KNOCKDOWN_SETTLE_MS = 500;
export const SCRAP_KNOCKDOWN_MIN_COUNT = 4;
export const SCRAP_KNOCKDOWN_MAX_COUNT = 7;

export function scrapKnockdownsFor(timing: Pick<ScrapFightTiming, "theirHp">): number {
  if (timing.theirHp >= 8) return 2;
  if (timing.theirHp >= 5) return 1;
  return 0;
}

export interface ScrapKnockdownPlan {
  atMs: number;
  getUpCount: number;
  countAtMs: number[];
  getUpAtMs: number;
  resumeAtMs: number;
}

export function scrapFinishWindow(
  state: ScrapFightState, plan: ScrapKnockdownPlan | null, opensAtMs: number, nowMs: number, minimumKnockdowns = 0
): boolean {
  return state.outcome === "pending" && state.knockdowns >= minimumKnockdowns &&
    plan !== null && nowMs >= opensAtMs && nowMs < plan.getUpAtMs;
}

export function scrapKnockdownPlan(atMs: number, seed: number, index: number, fixedCount?: number): ScrapKnockdownPlan {
  const span = SCRAP_KNOCKDOWN_MAX_COUNT - SCRAP_KNOCKDOWN_MIN_COUNT + 1;
  const getUpCount = fixedCount === undefined
    ? SCRAP_KNOCKDOWN_MIN_COUNT + (mix(seed, 0x6d0 + index * 31) % span)
    : clamp(Math.round(fixedCount), SCRAP_KNOCKDOWN_MIN_COUNT, SCRAP_KNOCKDOWN_MAX_COUNT);
  const countAtMs: number[] = [];
  for (let i = 0; i < getUpCount; i += 1) {
    countAtMs.push(atMs + SCRAP_KNOCKDOWN_FIRST_COUNT_MS + i * SCRAP_KNOCKDOWN_COUNT_STEP_MS);
  }
  const getUpAtMs = countAtMs[countAtMs.length - 1]! + SCRAP_KNOCKDOWN_GETUP_AFTER_MS;
  return {
    atMs,
    getUpCount,
    countAtMs,
    getUpAtMs,
    resumeAtMs: getUpAtMs + SCRAP_KNOCKDOWN_RISE_MS + SCRAP_KNOCKDOWN_SETTLE_MS,
  };
}

export function scrapKnockdownCountAt(plan: ScrapKnockdownPlan, nowMs: number): number {
  if (nowMs >= plan.getUpAtMs) return 0;
  let n = 0;
  for (const at of plan.countAtMs) if (nowMs >= at) n += 1;
  return n;
}

export function scrapKnockedDown(state: ScrapFightState, nowMs: number): boolean {
  return nowMs < state.downUntilMs;
}

export function emptyScrapFight(
  nowMs: number,
  seed: number,
  timing: ScrapFightTiming,
  yourPenalty = 0,
  knockdowns = 0
): ScrapFightState {
  return {
    startedAtMs: nowMs + SCRAP_FIGHT_FIRST_BEAT_MS,
    seed,
    theirHp: timing.theirHp,
    theirMaxHp: timing.theirHp,
    yourHp: Math.max(1, SCRAP_FIGHT_YOUR_HP - Math.max(0, yourPenalty)),
    yourMaxHp: SCRAP_FIGHT_YOUR_HP,
    punchIndex: 0,
    lastPunchAtMs: nowMs - SCRAP_FIGHT_PUNCH_COOLDOWN_MS,
    recoveryUntilMs: nowMs,
    yourStamina: SCRAP_STAMINA_MAX,
    yourMaxStamina: SCRAP_STAMINA_MAX,
    lastTickAtMs: nowMs,
    guardHands: null,
    guardStartedAtMs: 0,
    bothGuardSinceMs: 0,
    upperTellAtMs: 0,
    upperReadyAtMs: nowMs,
    counterUntilMs: 0,
    exposedUntilMs: 0,
    dodgeAtMs: 0,
    dodgeDir: null,
    dodgeHeld: false,
    hypeClapUntilMs: 0,
    hypePowerUntilMs: 0,
    hypeReadyAtMs: 0,
    resolvedSwingKey: null,
    beatKey: null,
    landedAtMs: 0,
    hurtAtMs: 0,
    lastResult: null,
    lastMove: null,
    lastCharge: 0,
    outcome: "pending",
    koStyle: scrapKoStyleFor(seed),
    knockdownsLeft: Math.max(0, Math.round(knockdowns)),
    knockdowns: 0,
    downAtMs: 0,
    downUntilMs: 0,
    punishAtMs: 0,
  };
}

export interface ScrapBeatAt {
  beat: ScrapBeat;
  index: number;
  cycle: number;
  progress: number;
  intoMs: number;
  lengthMs: number;
  grace: boolean;
}

export function scrapBeatAt(state: ScrapFightState, nowMs: number, timing: ScrapFightTiming): ScrapBeatAt {
  const beats = timing.pattern.beats;
  const cycleMs = scrapPatternCycleMs(timing.pattern, timing.speed);
  const elapsed = nowMs - state.startedAtMs;
  if (elapsed < 0 || nowMs < state.downUntilMs) {
    const first = beats[0]!;
    return { beat: first, index: 0, cycle: -1, progress: 0, intoMs: 0, lengthMs: first.ms * timing.speed, grace: true };
  }
  const cycle = Math.floor(elapsed / cycleMs);
  let into = elapsed - cycle * cycleMs;
  for (let index = 0; index < beats.length; index += 1) {
    const beat = beats[index]!;
    const lengthMs = beat.ms * timing.speed;
    if (into < lengthMs || index === beats.length - 1) {
      return { beat, index, cycle, progress: clamp(into / lengthMs, 0, 1), intoMs: into, lengthMs, grace: false };
    }
    into -= lengthMs;
  }
  const last = beats[beats.length - 1]!;
  return { beat: last, index: beats.length - 1, cycle, progress: 1, intoMs: 0, lengthMs: last.ms * timing.speed, grace: false };
}

export function scrapMsToOpen(state: ScrapFightState, nowMs: number, timing: ScrapFightTiming): number {
  const beats = timing.pattern.beats;
  const cycleMs = scrapPatternCycleMs(timing.pattern, timing.speed);
  const elapsed = nowMs - state.startedAtMs;
  let offset = 0;
  let openOffset = -1;
  for (const beat of beats) {
    if (beat.kind === "open") {
      openOffset = offset;
      break;
    }
    offset += beat.ms * timing.speed;
  }
  if (openOffset < 0) return Infinity;
  if (elapsed < 0) return openOffset - elapsed;
  const cycle = Math.floor(elapsed / cycleMs);
  const thisCycle = cycle * cycleMs + openOffset;
  const target = thisCycle >= elapsed ? thisCycle : thisCycle + cycleMs;
  return Math.max(0, target - elapsed);
}

export function scrapNextSwing(
  state: ScrapFightState,
  nowMs: number,
  timing: ScrapFightTiming
): { inMs: number; kind: "jab" | "cross" | "heavy" } | null {
  if (state.outcome !== "pending" || nowMs < state.downUntilMs) return null;
  const beats = timing.pattern.beats;
  const elapsed = nowMs - state.startedAtMs;
  let index = 0;
  let inMs = -elapsed;
  if (elapsed >= 0) {
    const at = scrapBeatAt(state, nowMs, timing);
    index = at.index + 1;
    inMs = at.lengthMs - at.intoMs;
  }
  for (let step = 0; step < beats.length; step += 1) {
    const beat = beats[(index + step) % beats.length]!;
    if (beat.kind === "jab" || beat.kind === "cross" || beat.kind === "heavy") return { inMs, kind: beat.kind };
    inMs += beat.ms * timing.speed;
  }
  return null;
}

export function scrapCueAt(
  state: ScrapFightState,
  nowMs: number,
  timing: ScrapFightTiming
): { cue: ScrapCue; fuel: number; swing: ScrapSwingKind | null } {
  const at = scrapBeatAt(state, nowMs, timing);
  if (at.grace) return { cue: "wait", fuel: 0, swing: null };
  const kind = at.beat.kind;
  if ((kind === "jab" || kind === "cross") && at.progress < SCRAP_SWING_CONTACT) {
    return { cue: "incoming", fuel: 1 - at.progress / SCRAP_SWING_CONTACT, swing: kind };
  }
  if (kind === "tell" && timing.punish) return { cue: "close", fuel: 0, swing: null };
  if (kind === "heavy" && at.progress < SCRAP_SWING_CONTACT) {
    return { cue: "incoming", fuel: 1 - at.progress / SCRAP_SWING_CONTACT, swing: null };
  }
  if (kind === "open") {
    return { cue: "now", fuel: 1 - at.progress, swing: null };
  }
  const shoulder = SCRAP_OPEN_SHOULDER_MS * timing.speed;
  const toOpen = scrapMsToOpen(state, nowMs, timing);
  if (toOpen <= shoulder) return { cue: "close", fuel: 0, swing: null };
  const beats = timing.pattern.beats;
  const prevIndex = (at.index + beats.length - 1) % beats.length;
  if (beats[prevIndex]!.kind === "open" && at.intoMs <= shoulder && at.cycle >= 0) {
    return { cue: "close", fuel: 0, swing: null };
  }
  return { cue: "wait", fuel: 0, swing: null };
}

export function scrapPunchScore(cue: ScrapCue, fuel: number): number {
  if (cue === "now") {
    if (fuel >= 0.55) return 100;
    return Math.round(40 + (fuel / 0.55) * 60);
  }
  if (cue === "close") return 30;
  return 0;
}

export type ScrapShockwave = "none" | "light" | "heavy";

export type ScrapShakeStage = "light" | "medium" | "heavy";

export interface ScrapHitFeel {
  shakeStrength: number;
  shakeMs: number;
  shockwave: ScrapShockwave;
  stage: ScrapShakeStage;
}

const SHAKE_STAGE = {
  light: { shatter: 0, rollDeg: 3.2 },
  medium: { shatter: 0.32, rollDeg: 7.5 },
  heavy: { shatter: 1, rollDeg: 13 },
} as const;

export function scrapLandedHitFeel(result: "close" | "turbo", score: number): ScrapHitFeel {
  if (result === "close") {
    return { stage: "light", shakeStrength: 0, shakeMs: 0, shockwave: "none" };
  }
  if (score >= 100) {
    return { stage: "heavy", shakeStrength: 0, shakeMs: 0, shockwave: "heavy" };
  }
  return { stage: "medium", shakeStrength: 0, shakeMs: 0, shockwave: "light" };
}

export function scrapReceivedHitFeel(input: {
  swing: ScrapSwingKind | "upper";
  exposed: boolean;
}): ScrapHitFeel {
  if (input.swing === "upper" || (input.swing === "cross" && input.exposed)) {
    return { stage: "heavy", shakeStrength: 0.4, shakeMs: 620, shockwave: "heavy" };
  }
  if (input.swing === "cross" || input.exposed) {
    return { stage: "medium", shakeStrength: 0.26, shakeMs: 420, shockwave: "light" };
  }
  return { stage: "light", shakeStrength: 0.16, shakeMs: 300, shockwave: "none" };
}

export function scrapShakeEnvelope(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0 || elapsedMs < 0 || elapsedMs >= durationMs) return 0;
  const u = elapsedMs / durationMs;
  if (u < 0.28) return 1;
  return 1 - (u - 0.28) / 0.72;
}

export function scrapShakeMotion(
  elapsedMs: number,
  durationMs: number,
  strengthM: number,
  stage: ScrapShakeStage,
): { x: number; y: number; z: number; roll: number } {
  const envelope = scrapShakeEnvelope(elapsedMs, durationMs);
  if (envelope <= 0) return { x: 0, y: 0, z: 0, roll: 0 };
  const t = elapsedMs / 1000;
  const spec = SHAKE_STAGE[stage];
  const shatter =
    (Math.sin(t * 240) * 0.35 + Math.sin(t * 410) * 0.22 + Math.sin(t * 610) * 0.12) * spec.shatter;
  const s = strengthM * envelope;
  return {
    x: (Math.sin(t * 71) + Math.sin(t * 113) * 0.45) * s + shatter * s * 0.55,
    y: Math.sin(t * 93) * s * 0.6 + shatter * s * 0.35,
    z: Math.sin(t * 57 + 1.4) * s * 0.6 + shatter * s * 0.4,
    roll: (Math.sin(t * 79) * spec.rollDeg + Math.sin(t * 190) * 6 * spec.shatter) * envelope,
  };
}

export function scrapPunchTier(cue: ScrapCue): Exclude<ScrapPunchResult, "ignored"> {
  if (cue === "now") return "turbo";
  if (cue === "close") return "close";
  return "miss";
}

export function scrapPunchTierFromOverlap(quality: ScrapOverlapQuality): Exclude<ScrapPunchResult, "ignored"> {
  if (quality === "locked") return "turbo";
  if (quality === "glance") return "close";
  return "miss";
}

export function scrapChargePower(heldMs: number): number {
  if (heldMs <= 0) return 0;
  if (heldMs <= SCRAP_CHARGE_TAP_MS) return SCRAP_CHARGE_MIN;
  const progress = (heldMs - SCRAP_CHARGE_TAP_MS) / (SCRAP_CHARGE_FULL_MS - SCRAP_CHARGE_TAP_MS);
  return SCRAP_CHARGE_MIN + (1 - SCRAP_CHARGE_MIN) * clamp(progress, 0, 1);
}

export function scrapChargeFull(heldMs: number): boolean {
  return scrapChargePower(heldMs) >= 0.98;
}

export function scrapChargeExhausted(heldMs: number): boolean {
  return heldMs >= SCRAP_CHARGE_MAX_HOLD_MS;
}

export type ScrapHypeFail = "cooldown" | "tired" | "busy" | "dead";

export type ScrapHypeEvent = "landed" | "turbo" | "combo" | "dodge" | "block";

export const SCRAP_HYPE_GAIN: Readonly<Record<ScrapHypeEvent, number>> = {
  landed: 0.16,
  turbo: 0.1,
  combo: 0.12,
  dodge: 0.12,
  block: 0.07,
};

export const SCRAP_HYPE_DECAY_PER_SEC = 0.035;

export function scrapHypeGain(meter: number, event: ScrapHypeEvent): number {
  return clamp(meter + SCRAP_HYPE_GAIN[event], 0, 1);
}

export function scrapHypeDecay(meter: number, dtMs: number): number {
  if (!(dtMs > 0)) return clamp(meter, 0, 1);
  const step = (SCRAP_HYPE_DECAY_PER_SEC * Math.min(dtMs, 250)) / 1000;
  return clamp(meter - step, 0, 1);
}

export function scrapHypeBankReady(state: ScrapFightState, meter: number, nowMs: number): boolean {
  if (state.outcome !== "pending") return false;
  if (meter < 1) return false;
  return nowMs >= state.hypeReadyAtMs;
}

export function scrapFightHypeBank(state: ScrapFightState, nowMs: number): ScrapFightState {
  if (state.outcome !== "pending") return state;
  return {
    ...state,
    hypePowerUntilMs: nowMs + SCRAP_HYPE_POWER_HOLD_MS,
    hypeReadyAtMs: nowMs + SCRAP_HYPE_COOLDOWN_MS,
  };
}

export function scrapHypeClapping(state: ScrapFightState, nowMs: number): boolean {
  return nowMs < state.hypeClapUntilMs;
}

export function scrapHypePowerLive(state: ScrapFightState, nowMs: number): boolean {
  return nowMs < state.hypePowerUntilMs;
}

export function scrapHypeClapElapsed(state: ScrapFightState, nowMs: number): number {
  if (!scrapHypeClapping(state, nowMs)) return -1;
  return Math.max(0, SCRAP_HYPE_CLAP_MS - (state.hypeClapUntilMs - nowMs));
}

export function scrapFightHypeClap(
  state: ScrapFightState,
  nowMs: number
): { state: ScrapFightState; ok: boolean; reason?: ScrapHypeFail } {
  if (state.outcome !== "pending") return { state, ok: false, reason: "dead" };
  if (nowMs < state.hypeClapUntilMs || nowMs < state.recoveryUntilMs) {
    return { state, ok: false, reason: "busy" };
  }
  if (nowMs < state.hypeReadyAtMs) return { state, ok: false, reason: "cooldown" };
  if (state.yourStamina < SCRAP_HYPE_STAMINA) return { state, ok: false, reason: "tired" };
  return {
    ok: true,
    state: {
      ...state,
      yourStamina: Math.max(0, state.yourStamina - SCRAP_HYPE_STAMINA),
      hypeClapUntilMs: nowMs + SCRAP_HYPE_CLAP_MS,
      hypePowerUntilMs: nowMs + SCRAP_HYPE_POWER_HOLD_MS,
      hypeReadyAtMs: nowMs + SCRAP_HYPE_COOLDOWN_MS,
      exposedUntilMs: Math.max(state.exposedUntilMs, nowMs + SCRAP_HYPE_CLAP_MS),
      guardHands: null,
      guardStartedAtMs: 0,
    },
  };
}

export function scrapPunchDamage(
  tier: Exclude<ScrapPunchResult, "ignored">,
  charge = 1
): number {
  const power = Math.min(1, Math.max(0, charge));
  if (tier === "turbo") return SCRAP_FIGHT_TURBO_DAMAGE * power;
  if (tier === "close") return SCRAP_FIGHT_CLOSE_DAMAGE * power;
  return 0;
}

export function scrapFightOver(state: ScrapFightState): boolean {
  return state.outcome !== "pending";
}

export function scrapFightQuit(state: ScrapFightState): ScrapFightState {
  if (state.outcome !== "pending") return state;
  return { ...state, outcome: "walk_away" };
}

export function scrapIsDodging(state: ScrapFightState, nowMs: number): boolean {
  if (state.dodgeHeld && state.dodgeDir) return true;
  return state.dodgeAtMs > 0 && nowMs - state.dodgeAtMs < SCRAP_DODGE_MS;
}

export function scrapDodgeLean(state: ScrapFightState, nowMs: number): number {
  if (!scrapIsDodging(state, nowMs)) return 0;
  const u = (nowMs - state.dodgeAtMs) / SCRAP_DODGE_MS;
  if (state.dodgeHeld && u >= 1) return 0.85;
  return Math.sin(Math.min(1, u) * Math.PI);
}

export function scrapFightDodge(state: ScrapFightState, nowMs: number, dir: ScrapDodgeDir): ScrapFightState {
  if (state.outcome !== "pending") return state;
  if (state.dodgeAtMs && nowMs - state.dodgeAtMs < SCRAP_DODGE_MS + SCRAP_DODGE_COOLDOWN_MS) return state;
  return { ...state, dodgeAtMs: nowMs, dodgeDir: dir, dodgeHeld: false };
}

export function scrapFightHoldDodge(state: ScrapFightState, nowMs: number, dir: ScrapDodgeDir): ScrapFightState {
  if (state.outcome !== "pending") return state;
  if (state.dodgeHeld && state.dodgeDir === dir) return state;
  return { ...state, dodgeAtMs: nowMs, dodgeDir: dir, dodgeHeld: true };
}

export function scrapFightReleaseDodge(state: ScrapFightState): ScrapFightState {
  if (!state.dodgeHeld) return state;
  return { ...state, dodgeHeld: false };
}

export function scrapTheirLock(
  state: ScrapFightState,
  nowMs: number,
  timing: ScrapFightTiming
): { aiming: boolean; settle: number; locked: boolean; swing: ScrapSwingKind | null } {
  const at = scrapCueAt(state, nowMs, timing);
  if (at.cue !== "incoming") return { aiming: false, settle: 0, locked: false, swing: null };
  const settle = 1 - at.fuel;
  return { aiming: true, settle, locked: settle >= SCRAP_LOCK_SETTLE, swing: at.swing };
}

export function scrapTurtleUpperTell(
  state: ScrapFightState,
  nowMs: number
): { live: boolean; settle: number } {
  if (state.upperTellAtMs <= 0) return { live: false, settle: 0 };
  const through = (nowMs - state.upperTellAtMs) / SCRAP_TURTLE_UPPER_TELL_MS;
  return { live: true, settle: Math.min(1, Math.max(0, through)) };
}

function resolveTurtleUpper(
  state: ScrapFightState,
  nowMs: number,
  timing: ScrapFightTiming,
  hands: ScrapDefendHands,
  opponentDistanceM: number | undefined,
  events: ScrapFightEvent[]
): ScrapFightState {
  const inRange = opponentDistanceM === undefined || scrapMoveInRange("uppercut", opponentDistanceM);

  if (state.upperTellAtMs > 0) {
    if (nowMs - state.upperTellAtMs < SCRAP_TURTLE_UPPER_TELL_MS) return state;
    const settled: ScrapFightState = {
      ...state,
      upperTellAtMs: 0,
      upperReadyAtMs: nowMs + SCRAP_TURTLE_UPPER_COOLDOWN_MS,
      bothGuardSinceMs: hands === "both" ? nowMs : 0,
    };
    if (!inRange) {
      events.push({ kind: "upper_avoided", reason: "range" });
      return settled;
    }
    if (scrapIsDodging(settled, nowMs)) {
      events.push({ kind: "upper_avoided", reason: "dodge" });
      return settled;
    }
    if (hands !== "both") {
      events.push({ kind: "upper_avoided", reason: "guard_dropped" });
      return settled;
    }
    const damage = timing.crossDamage * SCRAP_TURTLE_UPPER_DAMAGE;
    const yourHp = Math.max(0, settled.yourHp - damage);
    const hit: ScrapFightState = {
      ...settled,
      yourHp,
      hurtAtMs: nowMs,
      exposedUntilMs: 0,
      yourStamina: Math.max(0, settled.yourStamina - SCRAP_TURTLE_UPPER_STAMINA),
    };
    events.push({ kind: "upper_land", damage });
    if (yourHp <= 0) {
      events.push({ kind: "npc_win" });
      return { ...hit, outcome: "npc_win" };
    }
    return hit;
  }

  const turtling =
    hands === "both" &&
    state.bothGuardSinceMs > 0 &&
    nowMs - state.bothGuardSinceMs >= SCRAP_TURTLE_UPPER_AFTER_MS;
  if (!turtling || !inRange || nowMs < state.upperReadyAtMs) return state;
  events.push({ kind: "upper_tell", inMs: SCRAP_TURTLE_UPPER_TELL_MS });
  return { ...state, upperTellAtMs: nowMs };
}

export function scrapFightTick(
  state: ScrapFightState,
  nowMs: number,
  timing: ScrapFightTiming,
  defendHands: ScrapDefendHands = null,
  opponentDistanceM?: number,
  opponentResting = false,
  endsAtMs = state.startedAtMs + SCRAP_FIGHT_MAX_MS
): { state: ScrapFightState; events: ScrapFightEvent[] } {
  const events: ScrapFightEvent[] = [];
  if (state.outcome !== "pending") return { state, events };
  if (nowMs >= endsAtMs) {
    events.push({ kind: "npc_win" });
    return { state: { ...state, outcome: "npc_win" }, events };
  }
  const clapping = scrapHypeClapping(state, nowMs);
  const hands = clapping ? null : defendHands;
  const dtMs = Math.min(250, Math.max(0, nowMs - state.lastTickAtMs));
  const changedGuard = hands !== state.guardHands;
  const drainRate = hands === "both" ? SCRAP_DOUBLE_GUARD_DRAIN_PER_SEC : SCRAP_GUARD_DRAIN_PER_SEC;
  const staminaDelta = hands
    ? -(drainRate * dtMs) / 1000
    : nowMs - state.lastPunchAtMs < SCRAP_STAMINA_REGEN_DELAY_MS
      ? 0
      : (SCRAP_STAMINA_REGEN_PER_SEC * dtMs) / 1000;
  let next: ScrapFightState = {
    ...state,
    lastTickAtMs: nowMs,
    guardHands: hands,
    guardStartedAtMs: changedGuard && hands ? nowMs : hands ? state.guardStartedAtMs : 0,
    bothGuardSinceMs:
      hands === "both" ? (state.guardHands === "both" ? state.bothGuardSinceMs || nowMs : nowMs) : 0,
    yourStamina: clamp(state.yourStamina + staminaDelta, 0, state.yourMaxStamina),
  };
  const at = scrapBeatAt(next, nowMs, timing);
  if (at.grace) return { state: next, events };

  const key = `${at.cycle}:${at.index}`;
  if (opponentResting) {
    return {
      state: {
        ...next, beatKey: key, resolvedSwingKey: key, upperTellAtMs: 0,
        bothGuardSinceMs: 0, counterUntilMs: nowMs + 220, punishAtMs: 0,
      },
      events,
    };
  }

  const upperResolved = resolveTurtleUpper(next, nowMs, timing, hands, opponentDistanceM, events);
  next = upperResolved;
  if (next.outcome !== "pending") return { state: next, events };
  if (next.punishAtMs > 0 && nowMs >= next.punishAtMs) {
    next = { ...next, punishAtMs: 0 };
    if (opponentDistanceM === undefined || scrapMoveInRange("jab", opponentDistanceM)) {
      const damage = timing.jabDamage * 0.75;
      const yourHp = Math.max(0, next.yourHp - damage);
      next = { ...next, yourHp, hurtAtMs: nowMs, exposedUntilMs: 0 };
      events.push({ kind: "swing_land", swing: "jab", damage, exposed: true });
      if (yourHp <= 0) {
        events.push({ kind: "npc_win" });
        return { state: { ...next, outcome: "npc_win" }, events };
      }
    } else {
      events.push({ kind: "swing_whiffed", swing: "jab", distanceM: opponentDistanceM });
    }
  }
  if (key !== state.beatKey) {
    next = { ...next, beatKey: key };
    events.push({ kind: "beat", beat: at.beat.kind, index: at.index, cycle: at.cycle });
    if (at.beat.kind === "jab" || at.beat.kind === "cross") {
      events.push({ kind: "swing_start", swing: at.beat.kind });
    }
    if (at.beat.kind === "heavy") {
      events.push({ kind: "heavy_start", inMs: at.lengthMs * SCRAP_SWING_CONTACT - at.intoMs });
    }
  }
  if (at.beat.kind === "heavy" && at.progress >= SCRAP_SWING_CONTACT && next.resolvedSwingKey !== key) {
    next = { ...next, resolvedSwingKey: key };
    if (opponentDistanceM !== undefined && opponentDistanceM > SCRAP_HEAVY_RANGE_M) {
      events.push({ kind: "heavy_avoided", reason: "range" });
      next = { ...next, counterUntilMs: nowMs + SCRAP_COUNTER_WINDOW_MS };
    } else if (scrapIsDodging(next, nowMs) || (next.dodgeAtMs > 0 && next.dodgeAtMs >= nowMs - at.intoMs)) {
      events.push({ kind: "heavy_avoided", reason: "dodge" });
      next = { ...next, counterUntilMs: nowMs + SCRAP_COUNTER_WINDOW_MS };
    } else if (hands && nowMs >= next.exposedUntilMs && next.yourStamina >= SCRAP_GUARD_MIN_STAMINA) {
      const damage = (timing.heavyDamage ?? SCRAP_HEAVY_DAMAGE) * SCRAP_HEAVY_BLOCK_FRACTION;
      const yourHp = Math.max(0, next.yourHp - damage);
      next = {
        ...next,
        yourHp,
        counterUntilMs: nowMs + SCRAP_COUNTER_WINDOW_MS,
        bothGuardSinceMs: next.bothGuardSinceMs ? nowMs : 0,
        yourStamina: Math.max(0, next.yourStamina - SCRAP_HEAVY_BLOCK_STAMINA),
      };
      events.push({ kind: "heavy_blocked", damage });
      if (yourHp <= 0) {
        events.push({ kind: "npc_win" });
        next = { ...next, outcome: "npc_win" };
      }
    } else {
      const damage = timing.heavyDamage ?? SCRAP_HEAVY_DAMAGE;
      const yourHp = Math.max(0, next.yourHp - damage);
      next = { ...next, yourHp, hurtAtMs: nowMs, exposedUntilMs: 0 };
      events.push({ kind: "heavy_land", damage });
      if (yourHp <= 0) {
        events.push({ kind: "npc_win" });
        next = { ...next, outcome: "npc_win" };
      }
    }
  }
  const swinging = at.beat.kind === "jab" || at.beat.kind === "cross";
  if (swinging && at.progress >= SCRAP_SWING_CONTACT && next.resolvedSwingKey !== key) {
    next = { ...next, resolvedSwingKey: key };
    const swing = at.beat.kind as ScrapSwingKind;
    const exposed = nowMs < next.exposedUntilMs;
    const inRange = opponentDistanceM === undefined || scrapMoveInRange(swing, opponentDistanceM);
    if (!inRange) {
      events.push({ kind: "swing_whiffed", swing, distanceM: opponentDistanceM! });
    } else if (!exposed && next.yourStamina >= SCRAP_GUARD_MIN_STAMINA && scrapBlocksSwing(hands, swing)) {
      const perfect = next.guardStartedAtMs > 0 && nowMs - next.guardStartedAtMs <= SCRAP_PERFECT_GUARD_MS;
      const rawDamage = swing === "jab" ? timing.jabDamage : timing.crossDamage;
      const chipFraction = hands === "both" ? SCRAP_DOUBLE_GUARD_CHIP_FRACTION : SCRAP_GUARD_CHIP_FRACTION;
      const chip = perfect ? 0 : rawDamage * chipFraction;
      const yourHp = Math.max(0, next.yourHp - chip);
      next = {
        ...next,
        yourHp,
        counterUntilMs: nowMs + SCRAP_COUNTER_WINDOW_MS,
        bothGuardSinceMs: next.bothGuardSinceMs ? nowMs : 0,
        yourStamina: Math.max(0, next.yourStamina - (perfect ? 2 : hands === "both" ? 6 : 4)),
      };
      events.push({ kind: "swing_blocked", swing, hands: hands!, perfect, chip });
      if (yourHp <= 0) {
        events.push({ kind: "npc_win" });
        next = { ...next, outcome: "npc_win" };
      }
    } else if (!exposed && scrapIsDodging(next, nowMs)) {
      events.push({ kind: "swing_dodged", swing, dir: next.dodgeDir ?? "left" });
    } else {
      const damage = swing === "jab" ? timing.jabDamage : timing.crossDamage;
      const yourHp = Math.max(0, next.yourHp - damage);
      next = { ...next, yourHp, hurtAtMs: nowMs, exposedUntilMs: 0 };
      events.push({ kind: "swing_land", swing, damage, exposed });
      if (yourHp <= 0) {
        events.push({ kind: "npc_win" });
        next = { ...next, outcome: "npc_win" };
      }
    }
  }
  return { state: next, events };
}

export function scrapFightPunch(input: {
  state: ScrapFightState;
  nowMs: number;
  timing: ScrapFightTiming;
  charge?: number;
  align?: number;
  reachOk?: boolean;
  move?: ScrapMoveKind;
  chain?: 2 | 3;
}): {
  state: ScrapFightState;
  result: ScrapPunchResult;
  score: number;
  cue: ScrapCue;
  charge: number;
  align: number;
  overlap: ScrapOverlapQuality;
  move: ScrapMoveKind;
  damage: number;
  counter: boolean;
  punished?: boolean;
  reason?: "grace" | "cooldown" | "tired";
  knockdown?: ScrapKnockdownPlan;
} {
  const { state, nowMs, timing } = input;
  const move = input.move ?? "cross";
  const moveSpec = scrapMove(move);
  const charge = Math.min(1, Math.max(0, input.charge ?? 1));
  const align = Math.min(1, Math.max(0, input.align ?? 1));
  const at = scrapCueAt(state, nowMs, timing);
  const empty = {
    state,
    result: "ignored" as const,
    score: 0,
    cue: at.cue,
    charge,
    align,
    overlap: "miss" as const,
    move,
    damage: 0,
    counter: false,
  };
  if (state.outcome !== "pending") return empty;
  if (scrapBeatAt(state, nowMs, timing).grace) return { ...empty, reason: "grace" as const };
  if (scrapHypeClapping(state, nowMs)) return { ...empty, reason: "cooldown" as const };
  if (nowMs < state.recoveryUntilMs || nowMs - state.lastPunchAtMs < SCRAP_FIGHT_PUNCH_COOLDOWN_MS) {
    return { ...empty, reason: "cooldown" as const };
  }
  if (state.yourStamina < moveSpec.staminaCost) return { ...empty, reason: "tired" as const };

  const reachOk = input.reachOk !== false;
  const counter = nowMs <= state.counterUntilMs;
  const overlap = reachOk
    ? counter || input.chain
      ? "locked"
      : scrapOverlapQuality(at.cue, align)
    : "miss";
  const tier = scrapPunchTierFromOverlap(overlap);
  const score =
    tier === "miss"
      ? 0
      : tier === "close"
        ? Math.round(30 + align * 25)
        : align >= 0.95 && at.fuel >= 0.95
          ? 100
          : Math.round(55 + align * 45 * at.fuel);
  const chainBoost = input.chain === 3 ? 1.35 : input.chain === 2 ? 1.2 : 1;
  const damage = scrapPunchDamage(tier, charge) * moveSpec.damageMultiplier * (counter ? 1.18 : 1) * chainBoost;
  const theirHp = Math.max(0, state.theirHp - damage);
  const usedHype = scrapHypePowerLive(state, nowMs) && charge >= 0.98;
  const punished = tier === "miss" && reachOk && timing.punish === true && at.cue === "wait" && state.punishAtMs === 0;
  const next: ScrapFightState = {
    ...state,
    punchIndex: state.punchIndex + 1,
    lastPunchAtMs: nowMs,
    recoveryUntilMs: nowMs + (input.chain && move === "combo" ? 650 : moveSpec.recoveryMs),
    yourStamina: Math.max(0, state.yourStamina - moveSpec.staminaCost - (tier === "miss" ? timing.missStamina ?? 0 : 0)),
    punishAtMs: punished ? nowMs + SCRAP_PUNISH_DELAY_MS : state.punishAtMs,
    theirHp,
    landedAtMs: damage > 0 ? nowMs : state.landedAtMs,
    lastResult: tier,
    lastMove: move,
    lastCharge: charge,
    exposedUntilMs: tier === "miss" ? nowMs + SCRAP_FIGHT_EXPOSED_MS : state.exposedUntilMs,
    hypePowerUntilMs: usedHype ? 0 : state.hypePowerUntilMs,
  };
  if (theirHp <= 0 && state.knockdownsLeft > 0) {
    const plan = scrapKnockdownPlan(nowMs, state.seed, state.knockdowns, timing.knockdownCount);
    const beat = scrapBeatAt(state, nowMs, timing);
    const cycleMs = scrapPatternCycleMs(timing.pattern, timing.speed);
    const nextCycle = beat.grace ? 0 : beat.cycle + 1;
    const down: ScrapFightState = {
      ...next,
      theirHp: Math.min(state.theirMaxHp, SCRAP_KNOCKDOWN_GETUP_HP),
      knockdownsLeft: state.knockdownsLeft - 1,
      knockdowns: state.knockdowns + 1,
      downAtMs: nowMs,
      downUntilMs: plan.resumeAtMs,
      startedAtMs: plan.resumeAtMs - nextCycle * cycleMs,
      exposedUntilMs: 0,
      counterUntilMs: 0,
      upperTellAtMs: 0,
      bothGuardSinceMs: 0,
      upperReadyAtMs: plan.resumeAtMs + SCRAP_TURTLE_UPPER_AFTER_MS,
      punishAtMs: 0,
    };
    return { state: down, result: tier, score, cue: at.cue, charge, align, overlap, move, damage, counter, knockdown: plan };
  }
  if (theirHp <= 0) {
    const koStyle = scrapKoStyleFor(state.seed, {
      move,
      charge,
      turbo: tier === "turbo",
      score,
    });
    return {
      state: { ...next, outcome: "player_win", koStyle },
      result: tier,
      score,
      cue: at.cue,
      charge,
      align,
      overlap,
      move,
      damage,
      counter,
    };
  }
  return { state: next, result: tier, score, cue: at.cue, charge, align, overlap, move, damage, counter, punished };
}
