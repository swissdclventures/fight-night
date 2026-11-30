import { createFightFist, tintFightFist } from "../pit-fists";
import { playFloorImpact, preloadFloorImpact } from "../floor-dust";
import { scrapTouchControls } from "./scrap-platform";
import { sendSide, type SideFight } from "../side-scrap";
import { SCRAP_PVP_HP, scrapPvpApplyHit, scrapPvpBlockCue, scrapPvpInReach, scrapPvpResolve, scrapPvpThrow, scrapPvpTick } from "@shared/scrap-pvp";
import { hideOwnBody } from "../own-body";
import {
  AssetLoad,
  AudioSource,
  Billboard,
  ColliderLayer,
  AvatarBase,
  engine,
  Entity,
  GltfContainer,
  InputAction,
  InputModifier,
  MainCamera,
  Material,
  MaterialTransparencyMode,
  MeshRenderer,
  ParticleSystem,
  PBParticleSystem_SimulationSpace,
  PointerEventType,
  PointerLock,
  TextShape,
  Transform,
  VirtualCamera,
  VisibilityComponent,
  inputSystem,
} from "@dcl/sdk/ecs";
import { Color3, Color4, Quaternion, Vector3 } from "@dcl/sdk/math";
import {
  SCRAP_BREATHER_MS,
  SCRAP_FIGHT_PUNCH_COOLDOWN_MS,
  SCRAP_FIGHT_YOUR_HP,
  SCRAP_HYPE_STAMINA,
  scrapBreatherCycle,
  scrapBeatAt,
  scrapNextSwing,
  SCRAP_GUARD_MIN_STAMINA,
  scrapBlockSide,
  scrapFinishWindow,
  emptyScrapFight,
  scrapCueAt,
  scrapDodgeLean,
  scrapFightDodge,
  scrapFightHypeBank,
  scrapFightHypeClap,
  scrapHypeBankReady,
  scrapHypeDecay,
  scrapHypeGain,
  scrapFightReleaseDodge,
  scrapFightPunch,
  scrapFightQuit,
  scrapFightTick,
  scrapHypeClapElapsed,
  scrapHypeClapping,
  scrapHypePowerLive,
  scrapLandedHitFeel,
  scrapReceivedHitFeel,
  scrapShakeMotion,
  scrapKoCutPose,
  type ScrapShakeStage,
  scrapTheirLock,
  scrapKnockdownsFor,
  type ScrapKnockdownPlan,
  type ScrapCue,
  type ScrapDefendHands,
  type ScrapDodgeDir,
  type ScrapFightState,
  type ScrapFightTiming,
  type ScrapKoStyle,
  type ScrapSwingKind,
} from "@shared/scrap-fight";
import { scrapHookSide, scrapMove, scrapMoveInRange, SCRAP_HOOK_CUE_MS, type ScrapHookSide, type ScrapMoveKind } from "@shared/scrap-moves";
import type { ScrapConfig } from "@shared/scrap-contract";
import type { ScrapSession } from "@shared/scrap-session";
import { PIT_CHAIN_MS, PIT_DRINK_MS, PIT_PICKUP_SOUNDS, PIT_SWALLOW_MS, sipPitDrink, type DrinkOffer, type PitDrink } from "@shared/pit-arcade";
import { keepEyeOutsideLandlord, LANDLORD_ARRIVAL_GAP_M, LANDLORD_BODY_RADIUS_M } from "@shared/pit-close-range";
import { LAST_RESORT_HANDOFF_MS, RESORT_AIM_EMOTE, resortResultText } from "@shared/pit-last-resort";
import { scrapSkillTuning } from "@shared/scrap-skill";
import {
  LANDLORD_GROUND_KICKS, LANDLORD_KNOCKDOWNS_TO_FINISH, LANDLORD_LAST_STAND_HP, landlordBars, landlordLevel, landlordPhaseFor, landlordTiming,
  type LandlordPhase,
} from "@shared/pit-boss";
import {
  scrapEmoteBinding,
  scrapSwingVisualRole,
  type ScrapEmoteRole,
} from "@shared/scrap-emotes";
import { SCRAP_RESULT_PROCEED_MS } from "@shared/scrap-result";
import {
  VICTORY_DURATION_MS, VICTORY_EMOTES, VICTORY_POSE_MS, VICTORY_SECOND_POSE_MS, victorySlam, winnerCamera,
  type VictoryFrame, type VictoryStyle,
} from "@shared/pit-victory";
import {
  scrapDefendGuard,
  scrapDodgeGuard,
  scrapGlovePunchDuration,
  scrapGloveTuckPose,
  scrapGloveViewPose,
  scrapGuardBob,
  scrapHypeClapPose,
  scrapKickHidesGloves,
  type ScrapHitBand,
  type ScrapPunchKind,
} from "@shared/scrap-glove-view";
import { scrapKickViewPose } from "@shared/scrap-kick-view";
import {
  SCRAP_GLOVE_GLOW_LINGER_MS,
  scrapBarDrain,
  scrapBlockCue,
  scrapChipDrain,
  scrapGloveBlockGlow,
  scrapHealthFraction,
  scrapLowHealthPulse,
  type ScrapBlockCue,
} from "@shared/scrap-hud";
import { SCRAP_COMBO_NAME_MS, SCRAP_DODGE_ENABLED, SCRAP_HOOKS_ENABLED, scrapComboFollowup } from "@shared/scrap-controls";
import { movePlayerTo, triggerSceneEmote } from "~system/RestrictedActions";
import { playWorldShockwave, stopWorldShockwave } from "../shockwave";
import { playSweat } from "../pit-sweat";
import { pitFootSource, playerFeminine } from "../pit-foot";
import { BOSS_CHEST_HEIGHT, BOSS_INDEX, CENTRE_X, CENTRE_Z, DECK_Y, FIGHT_FLOOR_Y, PLAYER_MARK, insideFightCircle } from "../layout";
import { FALL_COLLAPSE_CONTACT_MS, FLOOR_COLLAPSE_EMOTE } from "../fall-motion";
import { floorDrinkInReach, nearestDrinkDrop, resortAllyPoint, stirCrowd } from "../crowd";
import { bossSpecialActive, stageBossSpecial } from "../boss";
import {
  CHARGE_HALF_WIDTH_M, LEAP_RADIUS_M, SLAM_RADIUS_M, SPECIAL_CALL, SPECIAL_FIRST_MS, nextSpecial, planSpecial, specialDamage, specialGapMs,
  specialHits, type BossSpecial, type SpecialPlan,
} from "@shared/pit-specials";
import { makeDrinkView, poseDrinkView, type DrinkView } from "../pit-drinks";
import { hideLastResortOffer, lastResortView, resetLastResort, tickLastResort } from "../last-resort";
import { onActionKey } from "../action-keys";
import { scrapHitKnockSpec } from "@shared/scrap-hit-physics";
import { cancelScrapHitKnock, executeScrapHitKnock, scrapHitKnockBusy, tickScrapHitKnock } from "./scrap-knock";
import {
  SCRAP_INTRO_CUT_MS,
  SCRAP_INTRO_SHIFT_MS,
  scrapFrozenElapsed,
  scrapHitStopMs,
  scrapIntroCamPose,
  scrapIntroCard,
  scrapIntroCardAlpha,
  scrapIntroSkipMs,
  scrapIntroStage,
  type ScrapIntroCard,
  type ScrapRecord,
} from "@shared/scrap-show";
import type { ScrapPersona } from "@shared/scrap-lines";
import { registerAppActivity } from "../app-activity";

const HEAD_Y = 1.62;
const MARK_Y = BOSS_CHEST_HEIGHT;
const DESKTOP_FIST_SCALE = 1.4;
const TOUCH_FIST_SCALE = 1.25;
const FINISH_REACH_M = 3.6;
const BLOCK_LEAD_MS = 450;
const LANDLORD_WALK_SPEED = 2.35;
const SWING_VISUAL_LEAD_MS = 330;
const ATTACK_BUFFER_MS = 390;
const PUNCH_POWER = .8;
const PRESS_REPEAT_GUARD_MS = 90;
const EYE_HEIGHT = 1.68;
const EYE_FORWARD = 0.42;
const HIDDEN = Vector3.create(0.0001, 0.0001, 0.0001);
const VERDICT_MS = 900;
const WHITE = { r: 0.95, g: 0.95, b: 0.97 };
const RED = { r: 1, g: 0.14, b: 0.08 };

const SFX_WHOOSH = "sounds/scrap/whoosh.wav";
const DEFEND_EMOTE = "emotes/defend_emote.glb";
const BREAKAWAY_GAP_M = 4.4;
const BREAKAWAY_FAR_MS = 300;
const RETREAT_INPUT_GRACE_MS = 110;
const SAFE_RETREAT_MS = 700;

export type ScrapFightFx =
  | { kind: "npc_swing"; swing: ScrapSwingKind; visual: ScrapEmoteRole }
  | { kind: "npc_heavy"; inMs: number }
  | { kind: "enrage"; phase: 1 | 2 }
  | { kind: "last_resort_offer" | "last_resort_rush" }
  | { kind: "npc_breather"; ms: number }
  | { kind: "npc_guard" }
  | { kind: "stance" }
  | { kind: "tell"; taunt?: boolean }
  | { kind: "landed"; tier: "turbo" | "close"; charge: number; score: number; damage: number }
  | { kind: "miss" }
  | { kind: "soaked" }
  | { kind: "hurt"; heavy: boolean }
  | { kind: "dodged"; how?: "block" | "perfect" | "dodge" | "slip" }
  | { kind: "combo"; hits: 2 | 3 }
  | { kind: "drank"; drink: PitDrink }
  | { kind: "ground_kick" | "timeout" }
  | { kind: "attack"; move: ScrapMoveKind }
  | { kind: "weave"; dir: ScrapDodgeDir }
  | { kind: "finisher" }
  | { kind: "ko"; style: ScrapKoStyle }
  | { kind: "lost" }
  | { kind: "intro" }
  | { kind: "knockdown"; style: ScrapKoStyle; getUpAtMs: number; kneel: boolean; resumeRush?: boolean };

export interface ScrapFightActor {
  npcIndex: number;
  entity: Entity;
  x: number;
  y: number;
  z: number;
}

export interface ScrapFightOpponent {
  name?: string | null;
  persona: ScrapPersona;
}

interface FightRig {
  cam: Entity;
  koCam: Entity;
  leftHud: Entity;
  rightHud: Entity;
  leftGlow: Entity;
  rightGlow: Entity;
  leftGlowParts: Entity[];
  rightGlowParts: Entity[];
  kickLeg: Entity;
  kickFoot: Entity;
  drink: DrinkView;
  worldAim: Entity;
  worldAimRing: Entity;
  wash: Entity;
  vignette: Entity;
  impact: Entity;
  impactParts: Entity[];
  hurtImpact: Entity;
  hurtImpactParts: Entity[];
  dmgText: Entity;
  promptText: Entity;
}

let rig: FightRig | null = null;
let rigVisible = false;
let promptVisible = false;
let glovesVisible = true;
let glowLingerSide: ScrapBlockCue = null;
let glowLingerUntil = 0;
let bodyHidden = false;
let angerValue = 0;
let fight: ScrapFightState | null = null;
let timing: ScrapFightTiming = scrapSkillTuning(0.5);
let fightNpcIndex: number | null = null;
let punchUntil = 0;
let punchStartMs = 0;
let punchKind: ScrapPunchKind = "cross";
let lastHook: { side: ScrapHookSide; at: number } | null = null;
let punchBand: ScrapHitBand = "mid";
let nextAutoPunch: ScrapPunchKind = "jab";
let npcSwingCount = 0;
let npcBreatherUntil = 0;
let fightEndsAt = 0;
let timedOut = false;
let offer: (DrinkOffer & { expiresAt: number }) | null = null;
let nextOfferAt = 0;
let drinkOfferIndex = 0;
let drinksTaken = 0;
let drinking: { kind: PitDrink; start: number; swallowed: boolean } | null = null;
let drinkNotice: { kind: PitDrink; gain: number; until: number } | null = null;
let drinkKeyHeld = false;
let drinkKeyTap: { offer: DrinkOffer; at: number } | null = null;
let drinkAudio: Entity | null = null;
let meleeCursor: { wasLocked: boolean | undefined } | null = null;
let pendingResult: "player_win" | "npc_win" | "walk_away" | null = null;
let pendingPunch: { kind: ScrapPunchKind; charge: number; expiresAt: number; grounded: boolean } | null = null;
let pendingQuit = false;
let keyboardSideWasDown: ScrapDodgeDir | null = null;
let pointerWasDown = false;
let hookLeftKeyWasDown = false;
let hookRightKeyWasDown = false;
const lastPressAt = new Map<InputAction, number>();
let punchKeyWasDown = false;
let uppercutKeyWasDown = false;
let kickKeyWasDown = false;
let leaveKeyWasDown = false;
let lastAttackKind: ScrapPunchKind | null = null;
let chainHits = 0;
let chainUntil = 0;
let comboName = "";
let comboAt = 0;
let hypeMeter = 0;
let upperTellUntil = 0;
let heavyTellUntil = 0;
let groundKicks = 0;
let groundDamage = 0;
let contactCall: { text: string; side: -1 | 0 | 1; at: number; block?: "perfect" | "guard" } | null = null;
let fightBeganAt = 0;
let landedCount = 0;
let hurtCount = 0;
let lossCauses = { open: 0, big: 0, held: 0, missed: 0, special: 0 };
let victoryStats = { seconds: 0, ms: 0, level: 1, hits: 0, drinks: 0, kicks: 0 };
let bossLevel = 1;
let victoryEncore = false;
let victorySlamHeard = -1;
let lastClockCall = 0;
let bossPhase: LandlordPhase = 0;
let bossPhaseAt = 0;
let followupContactAt = 0;
let followupNpc: ScrapFightActor | null = null;
let systemOn = false;
let lastSessionId: string | null = null;
let shakeUntil = 0;
let shakeStrength = 0;
let shakeStartedAt = 0;
let shakeMs = 320;
let shakeStage: ScrapShakeStage = "medium";
let lungeUntil = 0;
let fistReach = Infinity;
const TOUCH_COLLAPSE_DELAY_MS = 220;
let lungeStrength = 0;
let lastFrameMs = 0;
let theirShown = 1;
let theirChipShown = 1;
let theirDmgAt = 0;
let yourShown = SCRAP_FIGHT_YOUR_HP;
let yourChipShown = SCRAP_FIGHT_YOUR_HP;
let yourDmgAt = 0;
let impactAt = 0;
let dmgAt = 0;
let dmgLabel = "";
let hurtFlinchAt = 0;
let dmgTier: "turbo" | "close" | "miss" | "info" = "info";
let impactPos = Vector3.create(0, 0, 0);
let impactLocal: { x: number; y: number } | null = null;
let fxQueue: ScrapFightFx[] = [];
let sfxEntity: Entity | null = null;
let effortEntity: Entity | null = null;
let lastAirAt = -Infinity;
let lastEffortAt = -Infinity;
let bedEntity: Entity | null = null;
let bedOn = false;
let lastSfxAt = 0;
let camBound = false;
let lastFightEndedAt = 0;
let faultLogged = false;
let resolveStartMs = 0;
let resortCut: { origin: Vector3; focus: Vector3 } | null = null;
let victoryStyle: VictoryStyle | null = null;
let nextVictoryStyle: VictoryStyle = 0;
let victoryPosePlayed = false;
let playerFellAt = 0;
let playerLandingPlayed = false;
let playerKnockedOut = false;
let koCamOx = 0;
let koCamOy = 0;
let koCamOz = 0;
let koCamNpcX = 0;
let koCamNpcY = 0;
let koCamNpcZ = 0;
let koCamLocked = false;
let pendingProceed = false;
let koCutAt = 0;
let lastSyncAt = 0;

let show = { ringIntro: true, hitStop: true, knockdowns: true };

let introAt = 0;
let introPersona: ScrapPersona = "default";
let introCard: ScrapIntroCard | null = null;

let introCutDone = false;

let knockdownPlan: ScrapKnockdownPlan | null = null;

let finishOpensAt = 0;
let roundBarAt = 0;
let freezeAtMs = -1;
let freezeMs = 0;
let impactHoldMs = 0;
let scheduled: { at: number; run: () => void }[] = [];
const records = new Map<number, ScrapRecord>();
let eyeCamLive = false;
let landlordBreakaway = false;
let breakawaySince = 0;
let outOfReachSince = 0;
const STEP_IN_AFTER_MS = 1_600;
const LOOK_AROUND_HINT_MS = 3_200;

export function scrapLookAroundHint(nowMs: number): number {
  if (!landlordBreakaway || !breakawaySince) return 0;
  const age = nowMs - breakawaySince;
  return age >= LOOK_AROUND_HINT_MS ? 0 : Math.min(1, (LOOK_AROUND_HINT_MS - age) / 600);
}
let lastNpcSpot: { x: number; y: number; z: number } | null = null;
let retreatStartedAt: number | null = null;
let retreatPosition: { x: number; z: number } | null = null;
let retreatMovingUntil = 0;
let safeRetreatUntil = 0;
let guardWasDown = false;
let outcomeRevealAt = 0;

function noteRecord(npcIndex: number | null, result: "win" | "loss"): void {
  if (npcIndex == null) return;
  const row = records.get(npcIndex) ?? { wins: 0, losses: 0 };
  records.set(npcIndex, result === "win" ? { ...row, wins: row.wins + 1 } : { ...row, losses: row.losses + 1 });
}

const FIGHT_DRIVER_STALE_MS = 2000;

function pushFx(fx: ScrapFightFx): void {
  fxQueue.push(fx);
}

export function consumeScrapFightFx(): ScrapFightFx[] {
  const out = fxQueue;
  fxQueue = [];
  return out;
}

export type ScrapVerdictKind = "hit" | "close" | "miss" | "hurt" | "dodge" | "info";

export interface ScrapFightHudState {
  fighting: boolean;
  result: "won" | "lost" | null;
  resultDetail: string;
  resultKicker?: string;
  resultTip?: string;
  victoryCinematic?: boolean;
  resultAgeMs: number;
  resultCanProceed: boolean;
  theirHp: number;
  theirMax: number;
  yourHp: number;
  yourMax: number;
  theirChip: number;
  yourChip: number;
  cue: ScrapCue;
  verdict: string;
  verdictKind: ScrapVerdictKind;
  verdictLife: number;
  instruction: string;
  argument: { presses: number; of: number; label: string } | null;
  lockedOn: boolean;
  lowPulse: number;
  breakaway: boolean;
  exposed: boolean;
  dodging: boolean;
  upperTell: boolean;
  heavyTell: boolean;
  bossFight: boolean;
  knockdowns: number;
  knockdownsToFinish: number;
  phase: LandlordPhase;
  phaseAgeMs: number;
  tired: boolean;
  patternRead: string;
  hookReady: boolean;
  punchReady: boolean;
  kickReady: boolean;
  stamina: number;
  staminaMax: number;
  blockSide: ScrapBlockCue;
  gloveGlowLeft: number;
  gloveGlowRight: number;
  hypeReady: boolean;
  hypePower: boolean;
  hype: number;
  fightMs: number;
  timeLeftMs: number | null;
  comboName: string;
  comboLife: number;
  introCard: ScrapIntroCard | null;
  introAlpha: number;
}

let hud: ScrapFightHudState = emptyHud();
let opponentName = "Landlord";

export function scrapFightOpponentName(): string {
  return opponentName;
}

function emptyHud(): ScrapFightHudState {
  return {
    fighting: false,
    result: null,
    resultDetail: "",
    resultAgeMs: 0,
    resultCanProceed: false,
    theirHp: 0,
    theirMax: 1,
    yourHp: 0,
    yourMax: 1,
    theirChip: 0,
    yourChip: 0,
    cue: "wait",
    verdict: "",
    verdictKind: "info",
    verdictLife: 0,
    instruction: "",
    argument: null,
    lockedOn: false,
    lowPulse: 0,
    breakaway: false,
    exposed: false,
    dodging: false,
    upperTell: false,
    heavyTell: false,
    bossFight: false,
    knockdowns: 0,
    knockdownsToFinish: 0,
    phase: 0,
    phaseAgeMs: 0,
    tired: false,
    patternRead: "",
    hookReady: false,
    punchReady: false,
    kickReady: false,
    stamina: 100,
    staminaMax: 100,
    blockSide: null,
    gloveGlowLeft: 0,
    gloveGlowRight: 0,
    hypeReady: false,
    hypePower: false,
    hype: 0,
    fightMs: 0,
    timeLeftMs: null,
    comboName: "",
    comboLife: 0,
    introCard: null,
    introAlpha: 0,
  };
}

export function scrapFightHud(): ScrapFightHudState {
  return hud;
}

export function scrapDamageText(damage: number): string {
  return `-${Math.max(1, Math.round(damage * 10))}`;
}

const HIT_POP_MS = 950;
let hitPop: { text: string; at: number; x: number; y: number; heavy: boolean } | null = null;

export function scrapHitPop(nowMs: number): { text: string; ageMs: number; x: number; y: number; heavy: boolean } | null {
  if (!hitPop || !fight) return null;
  const ageMs = nowMs - hitPop.at;
  return ageMs >= 0 && ageMs < HIT_POP_MS ? { ...hitPop, ageMs } : null;
}

const HURT_POP_MS = 1_250;
let hurtPop: { text: string; at: number; blocked: boolean } | null = null;

export function scrapHurtPop(nowMs: number): { text: string; ageMs: number; blocked: boolean } | null {
  if (!hurtPop || !fight) return null;
  const ageMs = nowMs - hurtPop.at;
  return ageMs >= 0 && ageMs < HURT_POP_MS ? { ...hurtPop, ageMs } : null;
}

function showHurtPop(damage: number, blocked: boolean): void {
  const points = Math.round(Math.max(0, damage) * 10);
  hurtPop = { text: points > 0 ? `-${points}` : "0", at: Date.now(), blocked };
}

function showHitPop(damage: number, kind: ScrapMoveKind | "ground", heavy: boolean): void {
  const side = kind === "jab" || kind === "left_hook" ? -1 : kind === "cross" || kind === "right_hook" ? 1 : 0;
  const low = kind === "ground" ? .2 : kind === "front_kick" ? .1 : kind === "uppercut" ? -.02 : -.05;
  hitPop = {
    text: scrapDamageText(damage), at: Date.now(), heavy,
    x: side * .075 + (Math.random() - .5) * .03, y: low + (Math.random() - .5) * .025,
  };
}

let specialPlan: SpecialPlan | null = null;
let specialPrev: BossSpecial | null = null;
let specialCount = 0;
let specialResolved = false;
let nextSpecialAt = 0;
let specialMarker: Entity | null = null;
let markerRadius = 0;

export function scrapSpecialCall(nowMs: number): { text: string; touch: string } | null {
  if (!specialPlan || nowMs < specialPlan.warnAt || nowMs >= specialPlan.impactAt || specialResolved) return null;
  const call = SPECIAL_CALL[specialPlan.kind];
  return { text: call.warn, touch: call.touch };
}

function scheduleSpecial(nowMs: number, delayMs: number): void {
  nextSpecialAt = nowMs + delayMs;
}

function markDanger(at: { x: number; z: number } | null, radius: number): void {
  if (at === null) {
    if (specialMarker !== null && ParticleSystem.has(specialMarker)) ParticleSystem.getMutable(specialMarker).rate = 0;
    return;
  }
  if (specialMarker === null) {
    specialMarker = engine.addEntity();
    Transform.create(specialMarker);
    ParticleSystem.create(specialMarker, {
      active: true, rate: 0, loop: true, billboard: true, texture: { src: "images/hit-glow.png" },
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      maxParticles: 90, lifetime: .9, gravity: -.15,
      shape: ParticleSystem.Shape.Sphere({ radius: 1 }),
      initialVelocitySpeed: { start: .05, end: .25 },
      initialSize: { start: .09, end: .2 },
      sizeOverTime: { start: 1, end: .3 },
      initialColor: { start: Color4.create(1, .18, .05, .85), end: Color4.create(1, .45, .1, .7) },
      colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, 0) },
    });
  }
  Transform.getMutable(specialMarker).position = Vector3.create(at.x, FIGHT_FLOOR_Y + .08, at.z);
  const particles = ParticleSystem.getMutable(specialMarker);
  if (markerRadius !== radius) {
    markerRadius = radius;
    particles.shape = ParticleSystem.Shape.Sphere({ radius });
  }
  particles.rate = 34 * radius * radius;
}

function clearSpecial(): void {
  specialPlan = null;
  specialResolved = false;
  markDanger(null, 0);
}

function landSpecialHit(kind: BossSpecial, nowMs: number, npc: ScrapFightActor): void {
  if (!fight) return;
  const damage = specialDamage(kind, landlordLevel(bossLevel).damage);
  const yourHp = Math.max(0, fight.yourHp - damage);
  fight = { ...fight, yourHp, hurtAtMs: nowMs, exposedUntilMs: 0 };
  showHurtPop(damage, false);
  yourDmgAt = nowMs;
  hurtFlinchAt = Date.now();
  hurtCount += 1;
  lossCauses.special += 1;
  contactCall = { text: SPECIAL_CALL[kind].hit, side: 0, at: nowMs };
  shake(.42, 620, nowMs, "heavy");
  lunge(-.6);
  playImpact("heavy", 1);
  const knock = scrapHitKnockSpec({ side: "received", charge: 1, turbo: true, heavy: true, score: 0 });
  if (knock) executeScrapHitKnock(npc.x, npc.z, knock);
  void triggerSceneEmote({ src: scrapEmoteBinding("hurt").ref, loop: false });
  pushFx({ kind: "hurt", heavy: true });
  if (yourHp <= 0) fight = { ...fight, outcome: "npc_win" };
}

function missSpecial(kind: BossSpecial, nowMs: number): void {
  if (!fight) return;
  fight = { ...fight, counterUntilMs: nowMs + 1_800 };
  contactCall = { text: SPECIAL_CALL[kind].dodged, side: 0, at: nowMs };
  hypeMeter = scrapHypeGain(hypeMeter, "dodge");
  playSfx(SFX_WHOOSH, .9);
  pushFx({ kind: "dodged", how: "dodge" });
}

function tickSpecial(nowMs: number, npc: ScrapFightActor): boolean {
  if (!fight || fightNpcIndex !== BOSS_INDEX) return false;
  const me = Transform.getOrNull(engine.PlayerEntity)?.position;
  if (!me) return false;
  if (specialPlan && (knockdownPlan || fight.outcome !== "pending")) {
    clearSpecial();
    scheduleSpecial(nowMs, 6_000);
    return false;
  }
  if (!specialPlan) {
    if (!nextSpecialAt || nowMs < nextSpecialAt || fight.outcome !== "pending" || knockdownPlan || drinking || introAt ||
        nowMs < npcBreatherUntil || nowMs < fight.startedAtMs + 2_500 || bossSpecialActive()) return false;
    const kind = nextSpecial(specialPrev, fight.seed + specialCount * 7);
    specialCount += 1;
    specialPrev = kind;
    specialPlan = planSpecial(kind, nowMs, bossLevel, { x: npc.x, z: npc.z }, { x: me.x, z: me.z });
    specialResolved = false;
    stageBossSpecial(specialPlan);
    npcBreatherUntil = specialPlan.endAt;
    heavyTellUntil = 0;
    upperTellUntil = 0;
    stirCrowd("rally");
  }
  const plan = specialPlan;
  if (plan.kind === "leap" && nowMs < plan.warnAt + (plan.impactAt - 650 - plan.warnAt) * .5) {
    plan.target = { x: me.x, z: me.z };
    plan.to = plan.target;
  }
  const marking = !specialResolved && nowMs < plan.impactAt && (plan.kind !== "leap" || nowMs >= plan.warnAt);
  markDanger(marking && plan.kind !== "charge" ? plan.target : null, plan.kind === "slam" ? SLAM_RADIUS_M : LEAP_RADIUS_M);
  if (!specialResolved) {
    const runAt = plan.impactAt - Math.round(Math.hypot(plan.to.x - plan.from.x, plan.to.z - plan.from.z) / 7.5 * 1000);
    if (plan.kind === "charge" && nowMs >= runAt && nowMs < plan.impactAt) {
      if (Math.hypot(me.x - npc.x, me.z - npc.z) <= CHARGE_HALF_WIDTH_M + .15) {
        specialResolved = true;
        landSpecialHit(plan.kind, nowMs, npc);
      }
    } else if (nowMs >= plan.impactAt) {
      specialResolved = true;
      if (plan.kind !== "charge" && specialHits(plan, { x: me.x, z: me.z })) landSpecialHit(plan.kind, nowMs, npc);
      else missSpecial(plan.kind, nowMs);
    }
  }
  if (nowMs >= plan.endAt) {
    clearSpecial();
    scheduleSpecial(nowMs, specialGapMs(bossLevel) * (.85 + Math.random() * .3));
  }
  return true;
}

function lossTip(): string {
  const touch = scrapTouchControls();
  if (timedOut) return "TIP · PUNCH IN EVERY OPENING TO BEAT THE CLOCK";
  const { open, big, held, missed, special } = lossCauses;
  const worst = Math.max(open, big * 2, held * 2, missed, special * 3);
  if (worst === 0) return "TIP · BLOCK, THEN COUNTER";
  if (worst === special * 3) return "TIP · WHEN HE ROARS FOR A SPECIAL MOVE, GET AWAY FROM HIM";
  if (worst === big * 2) return touch ? "TIP · HOLD BLOCK WHEN HE WINDS UP THE BIG SWING" : "TIP · HOLD SHIFT WHEN HE WINDS UP THE BIG SWING";
  if (worst === held * 2) return "TIP · LET GO OF BLOCK BETWEEN HIS PUNCHES";
  if (worst === missed) return "TIP · ONLY PUNCH ON COUNTER OR PUNCH NOW";
  return touch ? "TIP · HOLD BLOCK WHEN THE WARNING SHOWS" : "TIP · HOLD SHIFT WHEN BLOCK SHOWS";
}

export function scrapFightCounters() {
  return { landed: landedCount, hurt: hurtCount };
}

export function setScrapBossLevel(level: number): void {
  bossLevel = landlordLevel(level).level;
}

export function scrapBossLevel(): number {
  return bossLevel;
}

export function scrapVictoryStats() {
  return victoryStats;
}

export function scrapContactCall(now: number) {
  return contactCall && now - contactCall.at < 900 ? contactCall : null;
}

function setBreakaway(active: boolean, now: number): void {
  landlordBreakaway = active;
  breakawaySince = active ? now : 0;
  retreatStartedAt = null;
  if (!active) return;
  const me = Transform.getOrNull(engine.PlayerEntity)?.position;
  const him = lastNpcSpot;
  if (me && him) {
    void movePlayerTo({
      newRelativePosition: Vector3.create(me.x, me.y, me.z),
      cameraTarget: Vector3.create(him.x, him.y + BOSS_CHEST_HEIGHT, him.z)
    });
  }
  pendingPunch = null;
  resetChain();
  if (now < safeRetreatUntil && now >= npcBreatherUntil) {
    npcBreatherUntil = now + SAFE_RETREAT_MS;
    pushFx({ kind: "npc_breather", ms: SAFE_RETREAT_MS });
  }
  safeRetreatUntil = 0;
}

export function scrapUiBreakaway(): void {
  if (fightNpcIndex === BOSS_INDEX && fight?.outcome === "pending" && !scrapFightIntroOn()) {
    setBreakaway(!landlordBreakaway, Date.now());
  }
}

function tickBreakaway(
  now: number, guarding: boolean, enabled: boolean, player: Vector3 | undefined, npc: ScrapFightActor
): void {
  lastNpcSpot = { x: npc.x, y: npc.y, z: npc.z };
  const far = enabled && !!player && Math.hypot(player.x - npc.x, player.z - npc.z) > BREAKAWAY_GAP_M;
  if (far && !landlordBreakaway) {
    retreatStartedAt ??= now;
    if (now - retreatStartedAt >= BREAKAWAY_FAR_MS) setBreakaway(true, now);
  } else {
    retreatStartedAt = null;
  }
  if (enabled && landlordBreakaway && ((guarding && !guardWasDown) || pendingPunch)) setBreakaway(false, now);
  guardWasDown = guarding;
}

export function scrapBossPhase(): LandlordPhase {
  return fight && fightNpcIndex === BOSS_INDEX ? bossPhase : 0;
}

export function scrapUiDodge(): void {
  if (!SCRAP_DODGE_ENABLED || !fight || drinking || knockdownPlan || scrapFightIntroOn()) return;
  const dodged = scrapFightDodge(fight, Date.now(), "left");
  if (dodged !== fight) pushFx({ kind: "weave", dir: "left" });
  fight = dodged;
}

export function scrapBossAdvanceSpeed(now: number): number {
  if (fightNpcIndex !== BOSS_INDEX || fight?.outcome !== "pending" || introAt || knockdownPlan ||
      now < npcBreatherUntil || lastResortView().showdown) return 0;
  return LANDLORD_WALK_SPEED;
}

export function scrapDrinkOffer(): DrinkOffer | null {
  return offer;
}

export function scrapDrinkNotice(now: number) {
  return drinkNotice && now < drinkNotice.until ? drinkNotice : null;
}

export function canReachScrapDrink(): boolean {
  const player = Transform.getOrNull(engine.PlayerEntity)?.position;
  return !!offer && !!player && floorDrinkInReach(offer, player);
}

function playDrinkSound(clip: string, volume: number): void {
  if (drinkAudio === null) {
    drinkAudio = engine.addEntity();
    Transform.create(drinkAudio);
  }
  AudioSource.createOrReplace(drinkAudio, { audioClipUrl: clip, playing: true, loop: false, volume, global: true, currentTime: 0 });
}

export function requestScrapDrink(expected: DrinkOffer | null = offer): void {
  const now = Date.now();
  if (!offer || expected !== offer || !fight || fight.outcome !== "pending" || now >= offer.expiresAt || now >= fightEndsAt ||
      introAt || drinking || !canReachScrapDrink()) return;
  const kind = offer.kind;
  const refilled = sipPitDrink(fight, kind);
  const gain = kind === "burger" ? refilled.yourHp - fight.yourHp : refilled.yourStamina - fight.yourStamina;
  if (gain === 0 && drinkNotice?.kind === kind && now < drinkNotice.until) return;
  drinkNotice = { kind, gain, until: now + 1_450 };
  if (gain === 0) {
    playDrinkSound("sounds/pit/pickup-ready.wav", .44);
    return;
  }
  fight = refilled;
  drinking = { kind, start: now, swallowed: false };
  drinkNotice = { kind, gain, until: now + 2_300 };
  offer = null;
  drinksTaken += 1;
  pushFx({ kind: "drank", drink: kind });
  pendingPunch = null;
  resetChain();
  const sounds = PIT_PICKUP_SOUNDS[kind];
  if (sounds.grab) playCue(sounds.grab, .9);
  playDrinkSound(sounds.consume, 1);
}

function tickDrink(now: number): void {
  if (!rig || !fight) return;
  if (!fightEndsAt || now >= fightEndsAt || fight.outcome !== "pending") {
    offer = null;
    drinking = null;
  }
  const pressed = !scrapTouchControls() && inputSystem.isPressed(InputAction.IA_WALK);
  if (pressed && !drinkKeyHeld) {
    drinkKeyTap = offer && canReachScrapDrink() ? { offer, at: now } : null;
  } else if (!pressed && drinkKeyHeld) {
    if (drinkKeyTap && now - drinkKeyTap.at <= 300) requestScrapDrink(drinkKeyTap.offer);
    drinkKeyTap = null;
  }
  drinkKeyHeld = pressed;
  if (drinking) {
    const age = now - drinking.start;
    if (age >= PIT_SWALLOW_MS && !drinking.swallowed) {
      drinking.swallowed = true;
      playCue("sounds/pit/power-up.mp3", .9);
    }
    if (age >= PIT_DRINK_MS) drinking = null;
  }
  if (offer && now >= offer.expiresAt) offer = null;
  const hurt = fight.yourHp <= fight.yourMaxHp * .62;
  const winded = fight.yourStamina <= fight.yourMaxStamina * .4;
  if (fightEndsAt > now && now >= nextOfferAt && fight.outcome === "pending" && (hurt || winded) &&
      !offer && !drinking && !introAt && !knockdownPlan && drinksTaken < 4) {
    drinkOfferIndex += 1;
    const kind = hurt && (!winded || fight.yourHp / fight.yourMaxHp <= fight.yourStamina / fight.yourMaxStamina) ? "burger" : "energy";
    const player = Transform.getOrNull(engine.PlayerEntity)?.position;
    offer = { kind, holder: nearestDrinkDrop(kind, player), expiresAt: now + 12_000 };
    nextOfferAt = now + 15_000 + Math.random() * 4_000;
    if (now >= npcBreatherUntil) {
      npcBreatherUntil = now + 900;
      pushFx({ kind: "npc_breather", ms: 900 });
    }
  }
  poseDrinkView(rig.drink, drinking?.kind ?? null, drinking ? now - drinking.start : 0);
}

function offerResultProceed(): boolean {
  return hud.result != null && hud.resultCanProceed;
}

function requestResultProceed(): boolean {
  if (!offerResultProceed()) return false;
  pendingProceed = true;
  return true;
}

export function scrapUiProceed(): void {
  requestResultProceed();
}

export function scrapUiPunchStart(kind?: ScrapPunchKind): void {
  if (requestResultProceed()) return;
  if (!fight) return;
  startAttack(kind ?? nextAutoPunch, Date.now());
}

function resetChain(): void {
  chainHits = 0;
  chainUntil = 0;
  lastAttackKind = null;
}

function attackReadyAt(state: ScrapFightState): number {
  return Math.max(state.startedAtMs, state.hypeClapUntilMs, state.recoveryUntilMs,
    state.lastPunchAtMs + SCRAP_FIGHT_PUNCH_COOLDOWN_MS);
}

function groundReadyAt(): number {
  return Math.max(punchUntil, finishOpensAt);
}

function startAttack(kind: ScrapPunchKind, nowMs: number): void {
  if (!fight || fight.outcome !== "pending" || scrapFightIntroOn()) return;
  if (drinking) {
    showVerdict("info", "FINISH IT FIRST", nowMs);
    return;
  }
  const charge = scrapHypePowerLive(fight, nowMs) ? 1 : PUNCH_POWER;
  if (knockdownPlan) {
    if (kind !== "front_kick") {
      showVerdict("info", scrapTouchControls() ? "USE THE KICK BUTTON" : "PRESS E", nowMs);
      return;
    }
    if (nowMs >= knockdownPlan.getUpAtMs) {
      showVerdict("info", "HE'S GETTING UP", nowMs);
      return;
    }
    const opensIn = Math.max(0, groundReadyAt() - nowMs);
    pendingPunch = { kind, charge, grounded: true, expiresAt: nowMs + opensIn + ATTACK_BUFFER_MS };
    return;
  }
  if (nowMs < fight.startedAtMs) {
    showVerdict("info", "NOT YET · WAIT FOR HIM", nowMs);
    return;
  }
  const waitMs = attackReadyAt(fight) - nowMs;
  if (waitMs > ATTACK_BUFFER_MS) {
    showVerdict("info", "RECOVERING", nowMs);
    return;
  }
  pendingPunch = { kind, charge, grounded: false, expiresAt: nowMs + Math.max(0, waitMs) + 250 };
}

function tryHypeClap(nowMs: number): boolean {
  if (!fight || fight.outcome !== "pending") return false;
  const next = scrapFightHypeClap(fight, nowMs);
  if (!next.ok) return false;
  fight = next.state;
  showVerdict("info", "POWER HIT READY", nowMs);
  return true;
}

function guardHeld(): boolean {
  return inputSystem.isPressed(InputAction.IA_MODIFIER) || guardHoldTouch;
}

function defendHandsThisFrame(nowMs = Date.now()): ScrapDefendHands {
  if (!guardHeld()) return null;
  if (nowMs < punchUntil || (pendingPunch !== null && !pendingPunch.grounded)) return null;
  return "both";
}

function tickSideInput(nowMs: number, enabled: boolean): void {
  const left = inputSystem.isPressed(InputAction.IA_LEFT);
  const right = inputSystem.isPressed(InputAction.IA_RIGHT);
  const keyboardSide = left === right ? null : left ? "left" : "right";
  const dodge = keyboardSide !== keyboardSideWasDown ? keyboardSide : null;
  keyboardSideWasDown = keyboardSide;
  if (!SCRAP_DODGE_ENABLED || !enabled || !fight || !dodge) return;
  const dodged = scrapFightDodge(fight, nowMs, dodge);
  if (dodged !== fight) {
    pushFx({ kind: "weave", dir: dodge });
    void triggerSceneEmote({ src: scrapEmoteBinding(dodge === "left" ? "weaveLeft" : "weaveRight").ref, loop: false });
  }
  fight = dodged;
}

function pressedNow(action: InputAction, held: boolean, previous: boolean, nowMs: number): boolean {
  if (!(held && !previous) && !inputSystem.isTriggered(action, PointerEventType.PET_DOWN)) return false;
  if (nowMs - (lastPressAt.get(action) ?? -Infinity) < PRESS_REPEAT_GUARD_MS) return false;
  lastPressAt.set(action, nowMs);
  return true;
}

function tickAttackInput(nowMs: number, introOwnsCam: boolean, sideInputEnabled: boolean): void {
  const keyboard = !scrapTouchControls();
  const pointerDown = keyboard && inputSystem.isPressed(InputAction.IA_POINTER);
  const punchDown = keyboard && inputSystem.isPressed(InputAction.IA_SECONDARY);
  const hookLeftDown = SCRAP_HOOKS_ENABLED && keyboard && inputSystem.isPressed(InputAction.IA_ACTION_3);
  const hookRightDown = SCRAP_HOOKS_ENABLED && keyboard && inputSystem.isPressed(InputAction.IA_ACTION_4);
  const kickDown = keyboard && inputSystem.isPressed(InputAction.IA_PRIMARY);
  const uppercutDown = keyboard && inputSystem.isPressed(InputAction.IA_JUMP);
  const leaveDown = inputSystem.isPressed(InputAction.IA_ACTION_6);

  if (!fight || fight.outcome !== "pending" || introOwnsCam) {
    tickSideInput(nowMs, false);
  } else {
    if (leaveDown && !leaveKeyWasDown) pendingQuit = true;
    const press = (action: InputAction, held: boolean, previous: boolean) =>
      keyboard && pressedNow(action, held, previous, nowMs);
    const clicked = press(InputAction.IA_POINTER, pointerDown, pointerWasDown);
    const punched = press(InputAction.IA_SECONDARY, punchDown, punchKeyWasDown);
    if (clicked || punched) startAttack(nextAutoPunch, nowMs);
    if (press(InputAction.IA_ACTION_3, hookLeftDown, hookLeftKeyWasDown)) startAttack("left_hook", nowMs);
    if (press(InputAction.IA_ACTION_4, hookRightDown, hookRightKeyWasDown)) startAttack("right_hook", nowMs);
    tickSideInput(nowMs, sideInputEnabled);
    if (press(InputAction.IA_PRIMARY, kickDown, kickKeyWasDown)) startAttack("front_kick", nowMs);
    if (press(InputAction.IA_JUMP, uppercutDown, uppercutKeyWasDown)) startAttack("uppercut", nowMs);
    if (inputSystem.isTriggered(InputAction.IA_ACTION_5, PointerEventType.PET_DOWN)) scrapUiBreakaway();
  }

  pointerWasDown = pointerDown;
  punchKeyWasDown = punchDown;
  hookLeftKeyWasDown = hookLeftDown;
  hookRightKeyWasDown = hookRightDown;
  uppercutKeyWasDown = uppercutDown;
  kickKeyWasDown = kickDown;
  leaveKeyWasDown = leaveDown;
}

let guardHoldTouch = false;

export function scrapUiGuard(on: boolean): void {
  guardHoldTouch = on;
}

export function scrapUiQuit(): void {
  if (fight) pendingQuit = true;
}

export function scrapUiHype(): void {
  tryHypeClap(Date.now());
}

function colorMat(entity: Entity, color: Color4, emissive = 0): void {
  Material.setPbrMaterial(entity, {
    albedoColor: color,
    roughness: 0.62,
    metallic: 0.02,
    emissiveColor: Color3.create(color.r, color.g, color.b),
    emissiveIntensity: emissive,
  });
}

function glowMat(entity: Entity, r: number, g: number, b: number, alpha: number, emissive: number): void {
  Material.setPbrMaterial(entity, {
    albedoColor: Color4.create(r, g, b, alpha),
    roughness: 1,
    metallic: 0,
    emissiveColor: Color3.create(r, g, b),
    emissiveIntensity: emissive,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
  });
}

function box(parent: Entity | undefined, pos: Vector3, scale: Vector3, color: Color4, emissive = 0): Entity {
  const e = engine.addEntity();
  Transform.create(e, parent === undefined ? { position: pos, scale } : { parent, position: pos, scale });
  MeshRenderer.setBox(e);
  colorMat(e, color, emissive);
  return e;
}

const outlineKids = new Map<Entity, Entity[]>();

function tintOutline(root: Entity, tint: { r: number; g: number; b: number }, emissive: number): void {
  const kids = outlineKids.get(root);
  if (!kids) return;
  for (const kid of kids) colorMat(kid, Color4.create(tint.r, tint.g, tint.b, 1), emissive);
}

function outlineEntity(parent: Entity, tint: { r: number; g: number; b: number }, emissive: number): Entity {
  const root = engine.addEntity();
  Transform.create(root, { parent, position: Vector3.create(0, 0, 1), scale: HIDDEN });
  const t = 0.09;
  const c = Color4.create(tint.r, tint.g, tint.b, 1);
  outlineKids.set(root, [
    box(root, Vector3.create(0, 0.5 - t / 2, 0), Vector3.create(1, t, 0.02), c, emissive),
    box(root, Vector3.create(0, -0.5 + t / 2, 0), Vector3.create(1, t, 0.02), c, emissive),
    box(root, Vector3.create(0.5 - t / 2, 0, 0), Vector3.create(t, 1, 0.02), c, emissive),
    box(root, Vector3.create(-0.5 + t / 2, 0, 0), Vector3.create(t, 1, 0.02), c, emissive),
  ]);
  return root;
}

function kickLimb(parent: Entity, src: string): { root: Entity; foot: Entity } {
  const rest = scrapKickViewPose(0);
  const root = engine.addEntity();
  Transform.create(root, {
    parent,
    position: Vector3.create(rest.x, rest.y, rest.z),
    rotation: Quaternion.fromEulerDegrees(rest.rx, rest.ry, rest.rz),
    scale: HIDDEN,
  });
  const foot = engine.addEntity();
  Transform.create(foot, {
    parent: root,
  });
  GltfContainer.create(foot, {
    src,
    visibleMeshesCollisionMask: ColliderLayer.CL_NONE,
    invisibleMeshesCollisionMask: ColliderLayer.CL_NONE,
  });
  return { root, foot };
}

function gloveHalo(parent: Entity): { root: Entity; parts: Entity[] } {
  const root = engine.addEntity();
  Transform.create(root, { parent, position: Vector3.create(0, 0, 0), scale: HIDDEN });
  const parts: Entity[] = [];
  const n = 12;
  const radius = 0.16;
  const arc = (Math.PI * 2) / n;
  const len = radius * 2 * Math.tan(Math.PI / n) * 1.12;
  for (let i = 0; i < n; i++) {
    const a = i * arc;
    const e = engine.addEntity();
    Transform.create(e, {
      parent: root,
      position: Vector3.create(Math.cos(a) * radius, Math.sin(a) * radius, 0.02),
      rotation: Quaternion.fromEulerDegrees(0, 0, (a * 180) / Math.PI),
      scale: Vector3.create(len, 0.02, 0.02),
    });
    MeshRenderer.setBox(e);
    glowMat(e, 0.22, 0.7, 1, 0, 0);
    parts.push(e);
  }
  return { root, parts };
}

function hurtScratch(): { root: Entity; parts: Entity[] } {
  const root = engine.addEntity();
  Transform.create(root, { position: Vector3.create(0, HEAD_Y, 0), scale: HIDDEN });
  Billboard.create(root);
  const tint = Color4.create(0.68, 0.12, 0.5, 0.88);
  const parts = [
    box(root, Vector3.create(-0.08, 0.1, 0), Vector3.create(0.5, 0.035, 0.018), tint, 3),
    box(root, Vector3.create(0.02, 0, -0.004), Vector3.create(0.62, 0.028, 0.018), tint, 4),
    box(root, Vector3.create(0.1, -0.1, -0.008), Vector3.create(0.42, 0.032, 0.018), tint, 2),
  ];
  const rotations = [-22, -13, -27];
  parts.forEach((part, index) => {
    const tf = Transform.getMutableOrNull(part);
    if (tf) tf.rotation = Quaternion.fromEulerDegrees(0, 0, rotations[index]!);
  });
  return { root, parts };
}

function playSfx(clip: string, volume = 0.7): void {
  const now = Date.now();
  if (now - lastSfxAt < 40) return;
  if (clip === SFX_WHOOSH) {
    if (now - lastAirAt < 3_200) return;
    lastAirAt = now;
    volume *= .32;
  }
  lastSfxAt = now;
  if (!sfxEntity) {
    sfxEntity = engine.addEntity();
    Transform.create(sfxEntity, { position: Vector3.Zero() });
  }
  AudioSource.createOrReplace(sfxEntity, {
    audioClipUrl: clip,
    playing: true,
    loop: false,
    volume,
    global: true,
  });
}

const cueEntities: Entity[] = [];
let cueTurn = 0;

function playCue(clip: string, volume: number): void {
  const index = cueTurn++ % 3;
  if (cueEntities[index] === undefined) {
    cueEntities[index] = engine.addEntity();
    Transform.create(cueEntities[index]!, { position: Vector3.Zero() });
  }
  AudioSource.createOrReplace(cueEntities[index]!, {
    audioClipUrl: clip, playing: true, loop: false, volume, global: true, currentTime: 0,
  });
}

type PitSound = "body" | "heavy" | "block";
const lastTake: Record<PitSound, number> = { body: -1, heavy: -1, block: -1 };

function playImpact(kind: PitSound, volume: number): void {
  const take = (lastTake[kind] + 1 + Math.floor(Math.random() * 2)) % 3;
  lastTake[kind] = take;
  playSfx(`sounds/pit/${kind}-${take}.wav`, volume);
}

function playComboExhale(nowMs: number): void {
  if (nowMs - lastEffortAt < 2_800) return;
  lastEffortAt = nowMs;
  if (effortEntity === null) {
    effortEntity = engine.addEntity();
    Transform.create(effortEntity);
  }
  AudioSource.createOrReplace(effortEntity, {
    audioClipUrl: "sounds/pit/combo-exhale.wav",
    playing: true, loop: false, volume: .33, global: true,
    pitch: .96 + Math.random() * .1
  });
}

function runScheduled(nowMs: number): void {
  if (!scheduled.length) return;
  const due = scheduled.filter((item) => nowMs >= item.at);
  if (!due.length) return;
  scheduled = scheduled.filter((item) => nowMs < item.at);
  for (const item of due) {
    try {
      item.run();
    } catch (err) {
      console.log(`[scrap] scheduled fx fault: ${String(err)}`);
    }
  }
}

function onContact(atMs: number, nowMs: number, run: () => void): void {
  if (atMs <= nowMs) run();
  else scheduled.push({ at: atMs, run });
}

function setBed(on: boolean, config: ScrapConfig): void {
  if (!bedEntity) {
    bedEntity = engine.addEntity();
    Transform.create(bedEntity, { position: Vector3.Zero() });
  }
  const src = config.fightMusic.trim();
  const normalizedSrc = src.toLowerCase().replace(/\\/g, "/");
  const legacyApplauseBed = normalizedSrc === "bed" || normalizedSrc === "sounds/scrap/bed.wav";
  const wantOn = on && !!src && normalizedSrc !== "off" && !legacyApplauseBed;
  if (wantOn === bedOn) return;
  bedOn = wantOn;
  if (!wantOn) {
    if (AudioSource.has(bedEntity)) {
      const a = AudioSource.getMutable(bedEntity);
      a.playing = false;
    }
    return;
  }
  AudioSource.createOrReplace(bedEntity, {
    audioClipUrl: src,
    playing: true,
    loop: true,
    volume: 0.32,
    global: true,
  });
}

function ensureRig(): FightRig {
  if (rig) return rig;
  const cam = engine.addEntity();
  Transform.create(cam, { position: Vector3.create(0, 1.6, 0) });
  VirtualCamera.create(cam, {
    defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0.12) },
  });
  const koCam = engine.addEntity();
  Transform.create(koCam, { position: Vector3.create(0, 1.6, 0) });
  VirtualCamera.create(koCam, {
    defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0.45) },
  });
  AssetLoad.create(koCam, { assets: [FLOOR_COLLAPSE_EMOTE] });
  preloadFloorImpact();

  const leftHud = createFightFist(cam, false);
  const rightHud = createFightFist(cam, true);
  const leftHalo = gloveHalo(cam);
  const rightHalo = gloveHalo(cam);
  const avatar = AvatarBase.getOrNull(engine.PlayerEntity);
  const kick = kickLimb(cam, pitFootSource());
  const drink = makeDrinkView(cam, createFightFist(cam, true));

  const worldAim = engine.addEntity();
  Transform.create(worldAim, { position: Vector3.create(0, HEAD_Y, 0), scale: HIDDEN });
  Billboard.create(worldAim);
  const worldAimRing = outlineEntity(worldAim, WHITE, 6);
  Transform.getMutable(worldAimRing).position = Vector3.create(0, 0, 0);

  const wash = engine.addEntity();
  Transform.create(wash, { parent: cam, position: Vector3.create(0, 0, 0.3), scale: HIDDEN });
  MeshRenderer.setBox(wash);
  VisibilityComponent.createOrReplace(wash, { visible: false });

  const vignette = engine.addEntity();
  Transform.create(vignette, { parent: cam, position: Vector3.create(0, 0, 0.36), scale: HIDDEN });
  MeshRenderer.setBox(vignette);
  VisibilityComponent.createOrReplace(vignette, { visible: false });

  const impact = engine.addEntity();
  Transform.create(impact, { position: Vector3.create(0, HEAD_Y, 0), scale: HIDDEN });
  Billboard.create(impact);
  const impactParts = [
    box(impact, Vector3.create(0, 0, 0), Vector3.create(1, 0.12, 0.02), Color4.White(), 12),
    box(impact, Vector3.create(0, 0, -0.004), Vector3.create(0.12, 1, 0.02), Color4.White(), 12),
  ];
  const hurt = hurtScratch();

  const dmgText = engine.addEntity();
  Transform.create(dmgText, { position: Vector3.create(0, HEAD_Y, 0), scale: HIDDEN });
  TextShape.create(dmgText, {
    text: "",
    fontSize: 4.6,
    textColor: Color4.White(),
    outlineColor: Color4.Black(),
    outlineWidth: 0.28,
  });
  Billboard.create(dmgText);

  const promptText = engine.addEntity();
  Transform.create(promptText, { position: Vector3.create(0, 2.5, 0) });
  TextShape.create(promptText, {
    text: "",
    fontSize: 1.5,
    textColor: Color4.create(1, 0.86, 0.3, 1),
    outlineColor: Color4.Black(),
    outlineWidth: 0.22,
  });
  Billboard.create(promptText);

  rig = {
    cam,
    koCam,
    leftHud,
    rightHud,
    leftGlow: leftHalo.root,
    rightGlow: rightHalo.root,
    leftGlowParts: leftHalo.parts,
    rightGlowParts: rightHalo.parts,
    kickLeg: kick.root,
    kickFoot: kick.foot,
    drink,
    worldAim,
    worldAimRing,
    wash,
    vignette,
    impact,
    impactParts,
    hurtImpact: hurt.root,
    hurtImpactParts: hurt.parts,
    dmgText,
    promptText,
  };
  rigVisible = true;
  showRig(false);
  return rig;
}

function rigEntities(r: FightRig): Entity[] {
  return [
    r.leftHud,
    r.rightHud,
    r.leftGlow,
    r.rightGlow,
    r.kickLeg,
    r.kickFoot,
    ...r.leftGlowParts,
    ...r.rightGlowParts,
    r.wash,
    r.vignette,
    r.dmgText,
    ...r.impactParts,
    ...r.hurtImpactParts,
  ];
}

function hideCameraFlash(): void {
  if (!rig) return;
  for (const e of [rig.wash, rig.vignette]) {
    const tf = Transform.getMutableOrNull(e);
    if (tf) tf.scale = HIDDEN;
    VisibilityComponent.createOrReplace(e, { visible: false });
  }
}

function showRig(visible: boolean): void {
  if (!rig || visible === rigVisible) return;
  rigVisible = visible;
  for (const e of rigEntities(rig)) {
    if (e === rig.wash || e === rig.vignette) continue;
    VisibilityComponent.createOrReplace(e, { visible });
  }
  hideCameraFlash();
  if (!visible) {
    for (const e of [rig.impact, rig.hurtImpact, rig.dmgText]) {
      const tf = Transform.getMutableOrNull(e);
      if (tf) tf.scale = HIDDEN;
    }
  }
}

function setGlovesVisible(visible: boolean): void {
  if (!rig || glovesVisible === visible) return;
  glovesVisible = visible;
  VisibilityComponent.createOrReplace(rig.leftHud, { visible });
  VisibilityComponent.createOrReplace(rig.rightHud, { visible });
  VisibilityComponent.createOrReplace(rig.leftGlow, { visible });
  VisibilityComponent.createOrReplace(rig.rightGlow, { visible });
  VisibilityComponent.createOrReplace(rig.kickLeg, { visible });
  VisibilityComponent.createOrReplace(rig.kickFoot, { visible });
  for (const part of [...rig.leftGlowParts, ...rig.rightGlowParts]) {
    VisibilityComponent.createOrReplace(part, { visible });
  }
}

function setOwnBodyHidden(hidden: boolean): void {
  if (hidden === bodyHidden) return;
  bodyHidden = hidden;
  hideOwnBody("scrap:fighter", hidden);
}

function releaseFightCam(): void {
  if (!camBound) return;
  camBound = false;
  eyeCamLive = false;
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined });
}

function useNativeFightCamera(): void {
  releaseFightCam();
  setOwnBodyHidden(false);
  const live = Transform.getOrNull(engine.CameraEntity);
  if (!live || !rig) return;
  const view = Transform.getMutable(rig.cam);
  view.position = Vector3.clone(live.position);
  const { x, y, z, w } = live.rotation;
  view.rotation = Quaternion.create(x, y, z, w);
}

function shakeOffset(nowMs: number): { x: number; y: number; z: number; roll: number } {
  return scrapShakeMotion(nowMs - shakeStartedAt, shakeMs, shakeStrength, shakeStage);
}

function lungeOffset(nowMs: number): number {
  const left = Math.min(220, lungeUntil - nowMs);
  if (left <= 0) return 0;
  return lungeStrength * (left / 220) ** 2;
}

function aimFightCam(npc: ScrapFightActor, nowMs: number, dtMs = 0): void {
  const cam = ensureRig().cam;
  const player = Transform.getOrNull(engine.PlayerEntity);
  const px = player?.position.x ?? npc.x;
  const pz = player?.position.z ?? npc.z + 1.6;
  const py = player?.position.y ?? npc.y;
  const boss = npc.npcIndex === BOSS_INDEX;
  const tf = Transform.getMutable(cam);
  const feetGap = Math.hypot(npc.x - px, npc.z - pz);
  const previous = Vector3.rotate(Vector3.Forward(), tf.rotation);
  const facing = boss && eyeCamLive && feetGap < .85 ? previous : { x: npc.x - px, z: npc.z - pz };
  const length = Math.hypot(facing.x, facing.z) || 1;
  const dx = facing.x / length;
  const dz = facing.z / length;
  const rx = dz;
  const rz = -dx;
  const shake = shakeOffset(nowMs);
  const steady = boss ? .22 : 1;
  const push = boss ? Math.min(.16, lungeOffset(nowMs) * .6) : lungeOffset(nowMs);
  const lean = fight ? scrapDodgeLean(fight, nowMs) : 0;
  const side = fight?.dodgeDir === "right" ? 1 : -1;
  const slide = lean * side * 0.28;
  const pos = Vector3.create(
    px + dx * (EYE_FORWARD + push) + rx * slide + shake.x * steady,
    py + EYE_HEIGHT - lean * 0.08 + shake.y * steady,
    pz + dz * (EYE_FORWARD + push) + rz * slide + shake.z * steady
  );
  if (npc.npcIndex === BOSS_INDEX) {
    const safe = keepEyeOutsideLandlord(pos, { x: px, z: pz }, npc);
    pos.x = safe.x;
    pos.z = safe.z;
  }
  fistReach = boss ? Math.max(.42, Math.hypot(npc.x - pos.x, npc.z - pos.z) - LANDLORD_BODY_RADIUS_M - .03) : Infinity;
  const faceY = npc.y + (knockdownPlan ? .86 : MARK_Y);
  const flat = Math.max(0.6, Math.hypot(npc.x - pos.x, npc.z - pos.z));
  const pitchDeg = (Math.atan2(pos.y - faceY, flat) * 180) / Math.PI;
  const yawDeg = Math.atan2(boss ? dx : npc.x - pos.x, boss ? dz : npc.z - pos.z) * 180 / Math.PI;
  const rotation = Quaternion.fromEulerDegrees(pitchDeg, yawDeg, (shake.roll - lean * side * 9) * steady);
  tf.position = pos;
  tf.rotation = boss && eyeCamLive && dtMs > 0
    ? Quaternion.slerp(tf.rotation, rotation, 1 - Math.exp(-Math.min(dtMs, 80) / 95))
    : rotation;
  if (!camBound || !eyeCamLive) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: cam });
    camBound = true;
    eyeCamLive = true;
  }
  setOwnBodyHidden(true);
}

function introFightCam(npc: ScrapFightActor, nowMs: number): void {
  const rigNow = ensureRig();
  const player = Transform.getOrNull(engine.PlayerEntity);
  const pose = scrapIntroCamPose((nowMs - introAt) / SCRAP_INTRO_CUT_MS, {
    playerX: player?.position.x ?? npc.x,
    playerZ: player?.position.z ?? npc.z + 1.6,
    npcX: npc.x,
    npcY: npc.y,
    npcZ: npc.z,
  });
  const tf = Transform.getMutableOrNull(rigNow.koCam);
  if (tf) {
    tf.position = Vector3.create(pose.x, pose.y, pose.z);
    tf.rotation = Quaternion.fromEulerDegrees(pose.pitchDeg, pose.yawDeg, 0);
  }
  if (eyeCamLive || !camBound) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: rigNow.koCam });
    camBound = true;
    eyeCamLive = false;
  }
  setOwnBodyHidden(true);
}

function koFightCam(
  npc: ScrapFightActor, nowMs: number, progress: number, playerDown: boolean
): void {
  const rigNow = ensureRig();
  const px = koCamLocked ? koCamOx : npc.x;
  const pz = koCamLocked ? koCamOz : npc.z + 1.6;
  const py = koCamLocked ? koCamOy : npc.y;
  const pose = scrapKoCutPose(progress, {
    playerX: playerDown ? npc.x : px,
    playerY: py,
    playerZ: playerDown ? npc.z : pz,
    npcX: playerDown ? px : npc.x,
    npcY: playerDown ? py : npc.y,
    npcZ: playerDown ? pz : npc.z,
  });
  let { x, y, z, pitchDeg, yawDeg } = pose;
  if (playerDown) {
    const dx = pose.x - px;
    const dz = pose.z - pz;
    const span = Math.max(.1, Math.hypot(dx, dz));
    const distance = 2.75 + .65 * progress;
    x = px + dx / span * distance;
    z = pz + dz / span * distance;
    y = py + 2.7;
    const focusY = py + .34 + .45 * Math.max(0, 1 - progress * 5);
    pitchDeg = Math.atan2(y - focusY, distance) * 180 / Math.PI;
    yawDeg = Math.atan2(px - x, pz - z) * 180 / Math.PI;
  }
  const shake = shakeOffset(nowMs);
  const tf = Transform.getMutableOrNull(rigNow.koCam);
  if (tf) {
    tf.position = Vector3.create(x + shake.x, y + shake.y, z + shake.z);
    tf.rotation = Quaternion.fromEulerDegrees(pitchDeg, yawDeg, shake.roll * 0.25);
  }
  if (!camBound || eyeCamLive) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: rigNow.koCam });
    camBound = true;
    eyeCamLive = false;
  }
  setOwnBodyHidden(false);
}

function lastResortEndingCam(npc: ScrapFightActor, rival: number, held: number): void {
  if (!rig) return;
  if (!resortCut) {
    const eye = Transform.getOrNull(engine.CameraEntity)?.position;
    const player = Transform.getOrNull(engine.PlayerEntity)?.position ?? PLAYER_MARK;
    const ally = resortAllyPoint(rival);
    const count = ally ? 3 : 2;
    resortCut = {
      origin: eye ? Vector3.create(eye.x, eye.y, eye.z) : Vector3.create(player.x, player.y + 1.65, player.z),
      focus: Vector3.create((player.x + npc.x + (ally?.x ?? 0)) / count, DECK_Y + .89,
        (player.z + npc.z + (ally?.z ?? 0)) / count)
    };
  }
  const { origin, focus } = resortCut;
  const start = Math.atan2(origin.x - focus.x, origin.z - focus.z);
  const radius = Math.max(.85, Math.hypot(origin.x - focus.x, origin.z - focus.z));
  const u = Math.min(1, held / 2450);
  const slide = u * u * (3 - 2 * u);
  const angle = start + slide * 1.53;
  const distance = radius + (5.8 - radius) * slide;
  const x = focus.x + Math.sin(angle) * distance;
  const z = focus.z + Math.cos(angle) * distance;
  const y = origin.y + (DECK_Y + 2.6 - origin.y) * slide;
  const camera = Transform.getMutable(rig.koCam);
  camera.position = Vector3.create(x, y, z);
  camera.rotation = Quaternion.fromEulerDegrees(
    Math.atan2(y - focus.y, distance) * 180 / Math.PI,
    Math.atan2(focus.x - x, focus.z - z) * 180 / Math.PI, 0
  );
  if (!camBound) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: rig.koCam });
    camBound = true;
  }
}

export function scrapVictoryFrame(now: number): VictoryFrame | null {
  return victoryStyle === null || !resolveStartMs ? null : { ageMs: Math.max(0, now - resolveStartMs), style: victoryStyle };
}

function prepareVictory(): void {
  victoryStyle = nextVictoryStyle;
  nextVictoryStyle = nextVictoryStyle === 0 ? 1 : 0;
  victoryPosePlayed = false;
  victoryEncore = false;
  victorySlamHeard = -1;
  victoryStats = {
    seconds: Math.max(1, Math.round((Date.now() - fightBeganAt) / 1000)), ms: Math.max(1000, Date.now() - fightBeganAt), level: bossLevel,
    hits: landedCount, drinks: drinksTaken, kicks: groundDamage,
  };
  cancelScrapHitKnock();
  const p = Transform.getOrNull(engine.PlayerEntity)?.position;
  if (!p || !insideFightCircle(p) || Math.hypot(p.x - CENTRE_X, p.z - CENTRE_Z) > 1.95) {
    void movePlayerTo({
      newRelativePosition: Vector3.create(PLAYER_MARK.x, DECK_Y + .08, PLAYER_MARK.z),
      cameraTarget: Vector3.create(CENTRE_X, FIGHT_FLOOR_Y + 1.5, CENTRE_Z)
    });
  }
}

function tickVictory(frame: VictoryFrame, npc: ScrapFightActor): void {
  if (!rig) return;
  const player = Transform.getOrNull(engine.PlayerEntity);
  const forward = player ? Vector3.rotate(Vector3.Forward(), player.rotation) : Vector3.Forward();
  const fallen = Transform.getOrNull(npc.entity)?.position ?? npc;
  const pose = winnerCamera(frame, player?.position ?? PLAYER_MARK, Math.atan2(forward.x, forward.z), {
    x: CENTRE_X, y: FIGHT_FLOOR_Y, z: CENTRE_Z
  }, fallen);
  const tf = Transform.getMutable(rig.koCam);
  const quake = shakeOffset(Date.now());
  tf.position = Vector3.create(pose.x + quake.x, pose.y + quake.y, pose.z + quake.z);
  tf.rotation = Quaternion.fromEulerDegrees(pose.pitch, pose.yaw, quake.roll * .3);
  if (!camBound || eyeCamLive) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: rig.koCam });
    camBound = true;
    eyeCamLive = false;
  }
  setOwnBodyHidden(false);
  const slam = victorySlam(frame.ageMs);
  if (slam && slam.index !== victorySlamHeard) {
    victorySlamHeard = slam.index;
    playCue("sounds/scrap/punch-heavy.wav", .8);
    shake(.16, 220, Date.now(), "medium");
  }
  if (!victoryPosePlayed && frame.ageMs >= VICTORY_POSE_MS) {
    victoryPosePlayed = true;
    void triggerSceneEmote({ src: VICTORY_EMOTES[frame.style], loop: false });
  }
  if (!victoryEncore && frame.ageMs >= VICTORY_SECOND_POSE_MS) {
    victoryEncore = true;
    void triggerSceneEmote({ src: VICTORY_EMOTES[frame.style === 0 ? 1 : 0], loop: false });
  }
}

export function slamFloor(at: { x: number; z: number }, nowMs: number, ownLanding = false): void {
  shake(.44, 550, nowMs, "heavy");
  stopWorldShockwave();
  playFloorImpact(at, ownLanding);
}

function shake(strength: number, ms: number, nowMs = Date.now(), stage: ScrapShakeStage = "medium"): void {
  shakeStartedAt = nowMs;
  shakeUntil = nowMs + ms;
  shakeStrength = strength;
  shakeMs = ms;
  shakeStage = stage;
}

function lunge(strength: number, holdMs = 0): void {
  lungeUntil = Date.now() + 220 + Math.max(0, holdMs);
  lungeStrength = strength;
}

function gloveElapsed(nowMs: number): number {
  return scrapFrozenElapsed(nowMs - punchStartMs, freezeAtMs, freezeMs);
}

function flash(_hurt: boolean, _ms: number): void {
}

type ScrapLock = "none" | "bout" | "ko";

let inputLock: ScrapLock = "none";

function setInputLock(lock: ScrapLock): void {
  if (lock === inputLock) {
    if (lock !== "bout") return;
    const mode = InputModifier.getOrNull(engine.PlayerEntity)?.mode;
    if (mode?.$case === "standard" && !mode.standard.disableAll &&
        !mode.standard.disableWalk && !mode.standard.disableJog && !mode.standard.disableRun &&
        mode.standard.disableJump && mode.standard.disableDoubleJump && mode.standard.disableGliding) return;
  }
  inputLock = lock;
  if (lock === "none") {
    if (InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity);
    return;
  }
  const freeze = lock === "ko";
  InputModifier.createOrReplace(engine.PlayerEntity, {
    mode: {
      $case: "standard",
      standard: {
        disableWalk: freeze,
        disableJog: freeze,
        disableRun: freeze,
        disableJump: true,
        disableDoubleJump: true,
        disableGliding: true,
      },
    },
  });
}

function punchedThisFrame(nowMs: number) {
  if (!pendingPunch || !fight) return null;
  const attack = pendingPunch;
  if (nowMs > attack.expiresAt || attack.grounded !== (knockdownPlan !== null) || drinking) {
    pendingPunch = null;
    if (!attack.grounded && !drinking) showVerdict("info", "ATTACK EXPIRED · TRY AGAIN", nowMs);
    return null;
  }
  if (nowMs < (attack.grounded ? groundReadyAt() : attackReadyAt(fight))) return null;
  pendingPunch = null;
  return attack;
}

function poseGlove(entity: Entity, isRight: boolean, nowMs: number, defendHands: ScrapDefendHands): void {
  const tf = Transform.getMutableOrNull(entity);
  if (!tf) return;
  const fistScale = scrapTouchControls() ? TOUCH_FIST_SCALE : DESKTOP_FIST_SCALE;
  const clapElapsed = fight ? scrapHypeClapElapsed(fight, nowMs) : -1;
  if (clapElapsed >= 0) {
    const clap = scrapHypeClapPose(isRight, clapElapsed);
    tf.position = Vector3.create(clap.x, clap.y, clap.z);
    tf.rotation = Quaternion.fromEulerDegrees(clap.rx, clap.ry, clap.rz);
    tf.scale = Vector3.create(fistScale, fistScale, fistScale);
    return;
  }
  const punching = nowMs < punchUntil;
  const punchElapsed = punching ? gloveElapsed(nowMs) : 0;
  const kickingBehindGuard =
    punching && punchKind === "front_kick" && !!defendHands;
  if (scrapKickHidesGloves(punchKind, punchElapsed, defendHands)) {
    const tuck = scrapGloveTuckPose(isRight);
    tf.position = Vector3.create(tuck.x, tuck.y, tuck.z);
    tf.rotation = Quaternion.fromEulerDegrees(tuck.rx, tuck.ry, tuck.rz);
    tf.scale = HIDDEN;
    return;
  }
  const scale = defendHands ? fistScale * 0.88 : fistScale;
  tf.scale = Vector3.create(scale, scale, scale);
  const pose = scrapGloveViewPose(
    isRight,
    punching && !kickingBehindGuard ? punchElapsed : 0,
    punchBand,
    punching && !kickingBehindGuard ? punchKind : isRight ? "cross" : "jab"
  );
  const bob = punching
    ? { x: 0, y: 0, z: 0, rx: 0, rz: 0 }
    : scrapGuardBob(isRight, nowMs, hurtFlinchAt ? nowMs - hurtFlinchAt : Infinity);
  const lean = fight ? scrapDodgeLean(fight, nowMs) : 0;
  const side = fight?.dodgeDir === "right" ? 1 : -1;
  const guard =
    punching && !kickingBehindGuard
      ? { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
      : defendHands
        ? scrapDefendGuard(isRight, defendHands)
        : scrapDodgeGuard(isRight, fight?.dodgeDir ?? null, lean);
  const striking = punching && !kickingBehindGuard;
  const spread = 0;
  const lower = 0;
  const reach = pose.z + bob.z + guard.z;
  tf.position = Vector3.create(
    pose.x + bob.x + guard.x - lean * side * 0.12 + (isRight ? spread : -spread),
    pose.y + bob.y + guard.y - lean * 0.05 - lower,
    striking ? Math.min(reach, fistReach) : reach
  );
  tf.rotation = Quaternion.fromEulerDegrees(
    pose.rx + bob.rx + guard.rx,
    pose.ry + guard.ry,
    pose.rz + bob.rz + guard.rz + lean * side * 10
  );
}

function poseKick(nowMs: number): void {
  if (!rig) return;
  const outgoingTf = Transform.getMutableOrNull(rig.kickLeg);
  const outgoing = nowMs < punchUntil && punchKind === "front_kick";
  const outgoingPose = scrapKickViewPose(outgoing ? gloveElapsed(nowMs) : 0);
  if (!outgoing) {
    const avatar = AvatarBase.getOrNull(engine.PlayerEntity);
    const foot = GltfContainer.getMutable(rig.kickFoot);
    const src = pitFootSource();
    if (foot.src !== src) foot.src = src;
  }
  if (outgoingTf) {
    outgoingTf.position = Vector3.create(outgoingPose.x, outgoingPose.y, outgoingPose.z);
    outgoingTf.rotation = Quaternion.fromEulerDegrees(outgoingPose.rx, outgoingPose.ry, outgoingPose.rz);
    outgoingTf.scale = outgoingPose.visible && (glovesVisible || knockdownPlan !== null)
      ? Vector3.create(playerFeminine() ? 1.12 : 1.3, playerFeminine() ? 1.12 : 1.3, playerFeminine() ? 1.12 : 1.3) : HIDDEN;
  }

}

function poseGloves(nowMs: number, defendHands: ScrapDefendHands = null): void {
  if (!rig) return;
  poseGlove(rig.leftHud, false, nowMs, defendHands);
  poseGlove(rig.rightHud, true, nowMs, defendHands);
  poseKick(nowMs);
  paintGloveHalos(nowMs);
}

function paintHalo(root: Entity, parts: Entity[], glove: Entity, intensity: number, lockedLook: boolean): void {
  const gtf = Transform.getOrNull(glove);
  const rtf = Transform.getMutableOrNull(root);
  if (!gtf || !rtf) return;
  if (intensity <= 0.02 || !glovesVisible) {
    rtf.scale = HIDDEN;
    return;
  }
  rtf.position = Vector3.create(gtf.position.x, gtf.position.y, gtf.position.z);
  rtf.rotation = Quaternion.fromEulerDegrees(0, 0, 0);
  const grow = 0.88 + 0.4 * intensity;
  rtf.scale = Vector3.create(grow, grow, grow);
  const r = lockedLook ? 1 : 0.22;
  const g = lockedLook ? 0.16 : 0.72;
  const b = lockedLook ? 0.1 : 1;
  const alpha = 0.2 + 0.54 * intensity;
  const emissive = 2 + 7 * intensity;
  for (const part of parts) glowMat(part, r, g, b, alpha, emissive);
}

function paintGloveHalos(_nowMs: number): void {
  if (!rig) return;
  paintHalo(rig.leftGlow, rig.leftGlowParts, rig.leftHud, 0, false);
  paintHalo(rig.rightGlow, rig.rightGlowParts, rig.rightHud, 0, false);
}

function hideWorldAim(): void {
  if (!rig) return;
  const tf = Transform.getMutableOrNull(rig.worldAim);
  if (tf) tf.scale = HIDDEN;
  const ring = Transform.getMutableOrNull(rig.worldAimRing);
  if (ring) ring.scale = HIDDEN;
}

function showWorldAim(npc: ScrapFightActor): void {
  const r = ensureRig();
  const tf = Transform.getMutableOrNull(r.worldAim);
  if (!tf) return;
  tf.position = Vector3.create(npc.x, npc.y + HEAD_Y, npc.z);
  tf.scale = Vector3.create(1, 1, 1);
  const ring = Transform.getMutableOrNull(r.worldAimRing);
  if (ring) {
    ring.position = Vector3.create(0, 0, 0);
    ring.scale = Vector3.create(0.28, 0.28, 0.28);
  }
  tintOutline(r.worldAimRing, RED, 10);
}

function paintResultWash(_won: boolean, _heldMs: number): void {
  hideCameraFlash();
}

function paintOverlays(_nowMs: number, _yourFraction: number): void {
  hideCameraFlash();
}

function paintImpact(nowMs: number): void {
  if (!rig) return;
  const impactTf = Transform.getMutableOrNull(rig.impact);
  const hurtTf = Transform.getMutableOrNull(rig.hurtImpact);
  if (impactTf) impactTf.scale = HIDDEN;
  if (hurtTf) hurtTf.scale = HIDDEN;
  const dmgTf = Transform.getMutableOrNull(rig.dmgText);
  if (dmgTf) dmgTf.scale = HIDDEN;
}

let verdictAt = 0;
let verdictKind: ScrapVerdictKind = "info";
let verdictLabel = "";
function showVerdict(kind: ScrapVerdictKind, label: string, nowMs: number): void {
  verdictKind = kind;
  verdictLabel = label;
  verdictAt = nowMs;
}

function externalRoleForMove(move: ScrapMoveKind): Parameters<typeof scrapEmoteBinding>[0] {
  if (move === "jab" || move === "combo") return "jab";
  if (move === "uppercut") return "uppercut";
  if (move === "left_hook") return "leftHook";
  if (move === "right_hook") return "rightHook";
  if (move === "front_kick") return "frontKick";
  return "cross";
}

export function scrapFightHook(nowMs: number): { side: ScrapHookSide; ageMs: number } | null {
  if (!lastHook) return null;
  const ageMs = nowMs - lastHook.at;
  return ageMs >= 0 && ageMs < SCRAP_HOOK_CUE_MS ? { side: lastHook.side, ageMs } : null;
}

function playAttackEmote(move: ScrapMoveKind, nowMs: number): void {
  const side = scrapHookSide(move);
  if (side) lastHook = { side, at: nowMs };
  pushFx({ kind: "attack", move });
  void triggerSceneEmote({ src: scrapEmoteBinding(externalRoleForMove(move)).ref, loop: false });
}

function scheduleFollowupContact(move: ScrapMoveKind, npc: ScrapFightActor, nowMs: number): void {
  const contacts = scrapMove(move).contacts;
  if (contacts.length < 2) return;
  followupContactAt = nowMs + Math.round((contacts[1]!.at - contacts[0]!.at) * scrapMove(move).durationMs);
  followupNpc = npc;
}

function tickFollowupContact(nowMs: number): void {
  if (!followupContactAt || nowMs < followupContactAt || !followupNpc) return;
  const npc = followupNpc;
  followupContactAt = 0;
  followupNpc = null;
  impactLocal = null;
  impactPos = Vector3.create(npc.x, npc.y + HEAD_Y - 0.08, npc.z);
  impactAt = nowMs;
  impactHoldMs = freezeMs;
  lunge(0.24, freezeMs);
  playImpact("heavy", 0.86);
  void triggerSceneEmote({ src: scrapEmoteBinding("cross").ref, loop: false });
}

function setText(entity: Entity, text: string): void {
  const shape = TextShape.getMutableOrNull(entity);
  if (shape && shape.text !== text) shape.text = text;
}

const PROMPT_RANGE_M = 9;

function nearestActor(actors: readonly ScrapFightActor[]): ScrapFightActor | null {
  const player = Transform.getOrNull(engine.PlayerEntity) ?? Transform.getOrNull(engine.CameraEntity);
  if (!player) return null;
  let best: ScrapFightActor | null = null;
  let bestGap = PROMPT_RANGE_M;
  for (const actor of actors) {
    const gap = Math.hypot(actor.x - player.position.x, actor.z - player.position.z);
    if (gap < bestGap) {
      bestGap = gap;
      best = actor;
    }
  }
  return best;
}

function showPrompt(npc: ScrapFightActor, text: string): void {
  const r = ensureRig();
  if (!promptVisible) {
    promptVisible = true;
    VisibilityComponent.createOrReplace(r.promptText, { visible: true });
  }
  const tf = Transform.getMutableOrNull(r.promptText);
  if (tf) tf.position = Vector3.create(npc.x, npc.y + 2.5, npc.z);
  setText(r.promptText, text);
}

function hidePrompt(): void {
  if (!rig || !promptVisible) return;
  promptVisible = false;
  VisibilityComponent.createOrReplace(rig.promptText, { visible: false });
}

function resetHud(state: ScrapFightState): void {
  theirShown = state.theirHp;
  theirChipShown = state.theirHp;
  yourShown = state.yourHp;
  yourChipShown = state.yourHp;
  theirDmgAt = 0;
  yourDmgAt = 0;
  impactAt = 0;
  dmgAt = 0;
  lungeUntil = 0;
  fistReach = Infinity;
  impactLocal = null;
  verdictAt = 0;
  npcSwingCount = 0;
  npcBreatherUntil = 0;
}

function tickBars(state: ScrapFightState, nowMs: number, dtMs: number): number {
  theirShown = scrapBarDrain(theirShown, state.theirHp, dtMs);
  theirChipShown = scrapChipDrain(theirChipShown, state.theirHp, nowMs, theirDmgAt, dtMs);
  yourShown = scrapBarDrain(yourShown, state.yourHp, dtMs);
  yourChipShown = scrapChipDrain(yourChipShown, state.yourHp, nowMs, yourDmgAt, dtMs);
  return scrapHealthFraction(yourShown, state.yourMaxHp);
}

function argumentLabel(presses: number): string {
  if (presses <= 0) return "press E to start something";
  if (presses === 1) return "they noticed you — E again";
  if (presses === 2) return "that got a reaction — one more E";
  return "here it comes";
}

function startFight(
  session: ScrapSession,
  nowMs: number,
  config: ScrapConfig,
  npc: ScrapFightActor,
  opponent: ScrapFightOpponent | null
): void {
  const fightRig = ensureRig();
  VirtualCamera.getMutable(fightRig.koCam).defaultTransition = { transitionMode: VirtualCamera.Transition.Time(.45) };
  showRig(true);
  glovesVisible = true;
  setOwnBodyHidden(true);
  show = {
    ringIntro: config.ringIntro !== false,

    hitStop: config.hitStop !== false,
    knockdowns: config.knockdowns !== false,
  };
  bossPhase = 0;
  bossPhaseAt = 0;
  heavyTellUntil = 0;
  timing = session.npcIndex === BOSS_INDEX ? landlordTiming(0, bossLevel) : scrapSkillTuning(session.skill, session.npcIndex);
  fight = emptyScrapFight(
    nowMs,
    session.seed,
    timing,
    session.fightPenalty,
    show.knockdowns ? Math.max(session.npcIndex === BOSS_INDEX ? 1 : 0, scrapKnockdownsFor(timing)) : 0
  );
  scheduled = [];
  outcomeRevealAt = 0;
  freezeAtMs = -1;
  freezeMs = 0;
  impactHoldMs = 0;
  knockdownPlan = null;

  finishOpensAt = 0;
  roundBarAt = 0;
  introPersona = opponent?.persona ?? "default";
  introCard = show.ringIntro
    ? scrapIntroCard({
        name: opponent?.name ?? null,
        persona: introPersona,
        skill: session.skill,
        record: records.get(session.npcIndex) ?? null,
      })
    : null;
  introAt = show.ringIntro ? nowMs : 0;
  fightBeganAt = Date.now();
  landedCount = 0;
  hurtCount = 0;
  lossCauses = { open: 0, big: 0, held: 0, missed: 0, special: 0 };
  clearSpecial();
  specialPrev = null;
  specialCount = 0;
  scheduleSpecial(nowMs, SPECIAL_FIRST_MS);
  lastClockCall = 0;
  groundKicks = 0;
  groundDamage = 0;
  contactCall = null;
  if (session.npcIndex === BOSS_INDEX) {
    onContact(nowMs + (show.ringIntro ? SCRAP_INTRO_CUT_MS : 0) + 150, nowMs, () => playCue("sounds/pit/crowd-roar-2.mp3", .9));
  }

  introCutDone = false;

  if (show.ringIntro) fight = { ...fight, startedAtMs: fight.startedAtMs + SCRAP_INTRO_SHIFT_MS };
  fightNpcIndex = session.npcIndex;
  fightEndsAt = session.npcIndex === BOSS_INDEX ? session.phaseUntilMs : 0;
  timedOut = false;
  offer = null;
  drinking = null;
  drinkNotice = null;
  drinkKeyHeld = inputSystem.isPressed(InputAction.IA_WALK);
  drinkKeyTap = null;
  drinksTaken = 0;
  drinkOfferIndex = 0;
  nextOfferAt = nowMs + 9_000;
  lastSessionId = session.id;
  pendingResult = null;
  pendingPunch = null;
  keyboardSideWasDown = null;
  upperTellUntil = 0;
  followupContactAt = 0;
  followupNpc = null;
  punchUntil = 0;
  punchStartMs = 0;
  lastHook = null;
  punchKind = "cross";
  nextAutoPunch = "jab";
  shakeUntil = 0;
  lastFrameMs = nowMs;
  faultLogged = false;
  resolveStartMs = 0;
  resortCut = null;
  victoryStyle = null;
  playerFellAt = 0;
  playerLandingPlayed = false;
  pendingProceed = false;
  koCutAt = 0;
  koCamLocked = false;
  resetHud(fight);
  resetLastResort();
  landlordBreakaway = false;
  retreatStartedAt = null;
  retreatPosition = null;
  retreatMovingUntil = 0;
  guardWasDown = false;
  safeRetreatUntil = 0;
  lastAirAt = -Infinity;
  lastEffortAt = -Infinity;
  hypeMeter = 0;
  comboName = "";
  comboAt = 0;
  resetChain();
  setInputLock("bout");
  if (rig) {
    for (const hand of [rig.leftHud, rig.rightHud, rig.drink.grip]) tintFightFist(hand);
  }
  if (fightEndsAt && !scrapTouchControls()) {
    meleeCursor = { wasLocked: PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked };
    PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: true });
  }
  setBed(true, config);
  if (show.ringIntro) {
    setGlovesVisible(false);
    pushFx({ kind: "intro" });
  } else {
    pushFx({ kind: "stance" });

  }
  console.log(
    `[scrap] fight ${session.id} vs npc ${session.npcIndex} — skill ${session.skill.toFixed(2)}, ` +
      `${timing.theirHp}hp, pattern ${timing.pattern.id} @${timing.speed.toFixed(2)}, ko ${fight.koStyle}` +
      (session.fightPenalty ? `, you start ${session.fightPenalty} down` : "") +
      `, show intro:${show.ringIntro} stop:${show.hitStop} kd:${fight.knockdownsLeft}`
  );
}

export function scrapFightIntroOn(): boolean {
  return introAt > 0 && !introCutDone;
}

function tickIntro(npc: ScrapFightActor, nowMs: number): boolean {
  if (!introAt || !fight) return false;
  if (!introCutDone && nowMs - introAt >= 450 && !kickKeyWasDown && inputSystem.isPressed(InputAction.IA_PRIMARY)) {
    const skip = scrapIntroSkipMs(nowMs - introAt);
    if (skip > 0) {
      introAt -= skip;
      fight = { ...fight, startedAtMs: fight.startedAtMs - skip };
    }
  }
  const elapsed = nowMs - introAt;
  const stage = scrapIntroStage(elapsed);
  if (stage === "closeup") {
    introFightCam(npc, nowMs);
    return true;
  }
  if (!introCutDone) {
    introCutDone = true;
    setGlovesVisible(true);
    pushFx({ kind: "stance" });
  }
  if (stage === "done") {
    introAt = 0;
    introCard = null;
  }
  return false;
}

function canFinish(nowMs: number): boolean {
  return !!fight && scrapFinishWindow(fight, knockdownPlan, finishOpensAt, nowMs, fightNpcIndex === BOSS_INDEX ? 2 : 0);
}

function groundedAction(nowMs: number): "kick" | "finish" | null {
  if (!fight || !knockdownPlan || nowMs < finishOpensAt || nowMs >= knockdownPlan.getUpAtMs) return null;
  if (canFinish(nowMs)) return "finish";
  return fightNpcIndex === BOSS_INDEX && fight.knockdowns === 1 && groundKicks < LANDLORD_GROUND_KICKS ? "kick" : null;
}

function tickKnockdown(nowMs: number): void {
  if (roundBarAt && fight && nowMs >= roundBarAt) {
    roundBarAt = 0;
    const back = landlordBars(bossLevel).back;
    fight = { ...fight, theirHp: back, theirMaxHp: back };
    theirShown = theirChipShown = back;
  }
  if (knockdownPlan && nowMs >= knockdownPlan.resumeAtMs) {
    knockdownPlan = null;
    if (fight && fightNpcIndex === BOSS_INDEX && fightEndsAt) {
      const phase = landlordPhaseFor(fight.knockdowns);
      if (phase !== bossPhase && phase !== 0) {
        bossPhase = phase;
        bossPhaseAt = nowMs;
        timing = landlordTiming(phase, bossLevel);
        heavyTellUntil = 0;
        const lastStand = fight.knockdowns >= 2;
        if (lastStand) theirShown = theirChipShown = LANDLORD_LAST_STAND_HP;
        fight = {
          ...fight,
          theirHp: lastStand ? LANDLORD_LAST_STAND_HP : fight.theirHp,
          theirMaxHp: lastStand ? LANDLORD_LAST_STAND_HP : fight.theirMaxHp,
          startedAtMs: nowMs + 900, beatKey: null, resolvedSwingKey: null, punishAtMs: 0,
        };
        npcBreatherUntil = 0;
        scheduleSpecial(nowMs, 7_000);
        pushFx({ kind: "enrage", phase });
        playCue("sounds/pit/phase-sting.mp3", .9);
        onContact(nowMs + 260, nowMs, () => playCue("sounds/pit/landlord-roar.mp3", 1));
        playWorldShockwave(true);
        shake(0.2, 520, nowMs, "heavy");
      }
    }
    setGlovesVisible(true);
  }
}

function stopFight(): void {
  resetLastResort();
  if (meleeCursor) {
    if (meleeCursor.wasLocked === undefined) PointerLock.deleteFrom(engine.CameraEntity);
    else PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: meleeCursor.wasLocked });
    meleeCursor = null;
  }
  resortCut = null;
  victoryStyle = null;
  if (rig) poseDrinkView(rig.drink, null, 0);
  offer = null;
  drinking = null;
  drinkNotice = null;
  fightEndsAt = 0;
  cancelScrapHitKnock();
  if (playerKnockedOut) {
    void triggerSceneEmote({
      src: scrapEmoteBinding("rise").ref,
      loop: false,
    });
  }
  if (fight || rigVisible) lastFightEndedAt = Date.now();
  fight = null;
  scheduled = [];
  introAt = 0;
  introCard = null;
  knockdownPlan = null;
  freezeAtMs = -1;
  freezeMs = 0;
  impactHoldMs = 0;
  glowLingerSide = null;
  glowLingerUntil = 0;
  fightNpcIndex = null;
  lastSessionId = null;
  playerFellAt = 0;
  playerKnockedOut = false;
  pendingProceed = false;
  koCamLocked = false;
  punchUntil = 0;
  punchStartMs = 0;
  lastHook = null;
  pendingPunch = null;
  pendingQuit = false;
  followupContactAt = 0;
  followupNpc = null;
  showRig(false);
  setOwnBodyHidden(false);
  releaseFightCam();
  setInputLock("none");
  setBed(false, { fightMusic: "" } as ScrapConfig);
  hud = emptyHud();
}

export function cancelScrapFight(): void {
  if (fight || rigVisible || camBound) stopFight();
  pendingResult = null;
  hideWorldAim();
  hidePrompt();
  hud = emptyHud();
}

export function consumeScrapFightResult(): "player_win" | "npc_win" | "walk_away" | null {
  const result = pendingResult;
  pendingResult = null;
  return result;
}

export function consumeScrapFightProceed(): boolean {
  const go = pendingProceed;
  pendingProceed = false;
  return go;
}

export function setScrapAngerValue(value: number): void {
  angerValue = Math.max(0, Math.min(1, value));
}

export function scrapFightNpcIndex(): number | null {
  return fightNpcIndex;
}

export function isScrapFightActive(): boolean {
  return fight !== null || rigVisible;
}
registerAppActivity("scrap-fight", { active: isScrapFightActive });

export function scrapFightOwnsInput(nowMs = Date.now()): boolean {
  return fight !== null || rigVisible || nowMs - lastFightEndedAt < 400;
}

export function ensureScrapFightSystem(): void {
  if (systemOn) return;
  systemOn = true;
  onActionKey("primary", () => {
    requestResultProceed();
  });
  engine.addSystem(scrapFightSystem);
}

export function syncScrapFight(input: {
  nowMs: number;
  config: ScrapConfig;
  session: ScrapSession | null;
  actors: readonly ScrapFightActor[];
  selectedNpcIndex?: number | null;
  hoveredNpcIndex?: number | null;
  opponent?: ScrapFightOpponent | null;
  peer?: SideFight;
  lastResortAllowed?: boolean;
}): void {
  lastSyncAt = input.nowMs;
  try {
    syncScrapFightUnsafe(input);
  } catch (err) {
    if (!faultLogged) {
      faultLogged = true;
      console.log(`[scrap] fight view fault, ending bout: ${String(err)}`);
    }
    try {
      stopFight();
    } catch {
      fight = null;
      camBound = false;
      rigVisible = false;
      setInputLock("none");
      setOwnBodyHidden(false);
    }
  }
}

function tickSideCombat(
  peer: SideFight, npc: ScrapFightActor, now: number, dt: number, gap: number,
  hands: ScrapDefendHands, punch: ReturnType<typeof punchedThisFrame>
): void {
  if (!fight) return;
  fight = scrapPvpTick(fight, now, hands);

  while (peer.incoming.length && peer.incoming[0]!.contactAtMs <= now) {
    const swing = peer.incoming.shift()!;
    const hit = scrapPvpResolve({ state: fight, nowMs: now, swing, hands, distanceM: gap });
    fight = hit.state;
    sendSide(peer, {
      t: "hit", id: swing.id, result: hit.result, damage: hit.damage, hp: fight.yourHp,
      maxHp: fight.yourMaxHp, ko: hit.ko
    });
    if (hit.result === "landed") {
      yourDmgAt = now;
      hurtFlinchAt = now;
      const heavy = swing.move !== "jab";
      shake(heavy ? .18 : .07, heavy ? 350 : 180, now, heavy ? "heavy" : "light");
      lunge(-.25);
      playImpact(heavy ? "heavy" : "body", .85);
      if (heavy && fight.outcome === "pending") {
        const knock = scrapHitKnockSpec({ side: "received", charge: swing.charge, turbo: swing.max, heavy, score: 0 });
        if (knock) executeScrapHitKnock(npc.x, npc.z, knock);
      }
    } else if (hit.result === "blocked" || hit.result === "perfect") {
      playImpact("block", .69);
      showVerdict("dodge", "BLOCKED", now);
    }
  }

  for (const hit of peer.hits.splice(0)) {
    fight = scrapPvpApplyHit(fight, hit, now);
    if (hit.result === "landed") {
      theirDmgAt = now;
      playImpact("body", .76);
      playSweat(Vector3.create(npc.x, npc.y + 1.35, npc.z), npc.x, npc.z);
      showVerdict("hit", "HIT", now);
    } else showVerdict(hit.result === "whiff" ? "miss" : "info", hit.result === "whiff" ? "MISS" : "BLOCKED", now);
  }

  if (punch && fight.outcome === "pending") {
    const thrown = scrapPvpThrow({
      state: fight, nowMs: now, move: punch.kind, charge: punch.charge,
      align: 1, distanceM: gap
    });
    fight = thrown.state;
    if (thrown.result !== "ignored") {
      punchKind = punch.kind;
      punchBand = scrapMove(punch.kind).band;
      punchStartMs = now;
      punchUntil = now + scrapGlovePunchDuration(punchKind);
      freezeAtMs = -1;
      freezeMs = 0;
      if (punchKind === "jab" || punchKind === "cross") nextAutoPunch = punchKind === "jab" ? "cross" : "jab";
      playAttackEmote(punch.kind, now);
      playSfx(SFX_WHOOSH, .58);
      if (thrown.result === "sent") {
        sendSide(peer, {
          t: "swing", id: fight.punchIndex, move: thrown.move, charge: thrown.charge,
          max: thrown.max, counter: thrown.counter
        });
      } else showVerdict("miss", thrown.tooClose ? "STEP BACK" : "STEP IN", now);
    } else if (thrown.reason === "tired") showVerdict("info", "TIRED", now);
  }

  const fraction = tickBars(fight, now, dt);
  paintOverlays(now, fraction);
  setGlovesVisible(true);
  poseGloves(now, hands);
  const incoming = peer.incoming[0];
  const outOfRange = !scrapPvpInReach("cross", gap, 0);
  hud = {
    ...hud, fighting: true, yourHp: yourShown, theirHp: theirShown, yourChip: yourChipShown, theirChip: theirChipShown,
    yourMax: fight.yourMaxHp, theirMax: fight.theirMaxHp, stamina: fight.yourStamina, staminaMax: fight.yourMaxStamina,
    cue: incoming ? "incoming" : "wait", blockSide: incoming ? scrapPvpBlockCue(incoming.move) : null,
    instruction: incoming ? "HOLD SHIFT" : outOfRange ? "STEP IN" : "",
    lowPulse: scrapLowHealthPulse(scrapHealthFraction(fight.yourHp, fight.yourMaxHp), now),
    hookReady: scrapPvpInReach("uppercut", gap, 0), kickReady: scrapPvpInReach("front_kick", gap, 0),
    verdict: now - verdictAt < VERDICT_MS ? verdictLabel : "", verdictKind, verdictLife: 1,
    fightMs: Math.max(0, now - peer.started)
  };
  if (fight.outcome !== "pending") pendingResult = fight.outcome;
}

function tickBossLastResort(npc: ScrapFightActor, now: number, allowed: boolean, config: ScrapConfig): boolean {
  if (!fight || !rig || !fightEndsAt) return false;
  if (fight.outcome !== "pending") {
    hideLastResortOffer();
    return false;
  }
  const activity = tickLastResort({
    now, deadline: fightEndsAt, allowed, landlord: npc, seed: fight.seed,
    eligible: !introAt && !knockdownPlan && !drinking,
    healthFraction: fight.yourHp / fight.yourMaxHp
  });
  if (activity.offeredNow) {
    npcBreatherUntil = Math.max(npcBreatherUntil, now + LAST_RESORT_HANDOFF_MS);
    pushFx({ kind: "last_resort_offer" });
    pushFx({ kind: "npc_breather", ms: LAST_RESORT_HANDOFF_MS });
  }
  if (!activity.showdown) return false;
  if (activity.startedNow) {
    cancelScrapHitKnock();
    resetChain();
    scheduled = [];
    followupContactAt = 0;
    followupNpc = null;
    pendingPunch = null;
    drinking = null;
    offer = null;
    drinkNotice = null;
    poseDrinkView(rig.drink, null, 0);
    hideCameraFlash();
    releaseFightCam();
    setInputLock("ko");
    setGlovesVisible(false);
    setBed(false, config);
    const current = Transform.getOrNull(engine.PlayerEntity)?.position;
    const inCircle = current && Math.hypot(current.x - CENTRE_X, current.z - CENTRE_Z) <= 4 &&
      Math.hypot(current.x - npc.x, current.z - npc.z) >= LANDLORD_ARRIVAL_GAP_M;
    const position = inCircle ? current : PLAYER_MARK;
    const cameraTargetY = npc.y + BOSS_CHEST_HEIGHT - (scrapTouchControls() ? EYE_HEIGHT : 0);
    void movePlayerTo({
      newRelativePosition: Vector3.create(position.x, position.y + .08, position.z),
      cameraTarget: Vector3.create(npc.x, cameraTargetY, npc.z),
      avatarTarget: Vector3.create(npc.x, position.y, npc.z)
    }).then(() => {
      const showdown = lastResortView().showdown;
      if (showdown && !showdown.result) void triggerSceneEmote({ src: RESORT_AIM_EMOTE, loop: false });
    });
    pushFx({ kind: "last_resort_rush" });
  }
  hud = {
    ...hud, fighting: true, instruction: "", introCard: null, introAlpha: 0, upperTell: false,
    timeLeftMs: Math.max(0, fightEndsAt - now)
  };
  if (pendingQuit || inputSystem.isTriggered(InputAction.IA_ACTION_6, PointerEventType.PET_DOWN)) {
    pendingQuit = false;
    void triggerSceneEmote({ src: "emotes/idle_shakeoff_emote.glb", loop: false });
    pendingResult = "walk_away";
    return true;
  }
  if (activity.landlordDownNow && activity.showdown.landlordRiseAt !== null) {
    pushFx({ kind: "knockdown", style: "spin", getUpAtMs: activity.showdown.landlordRiseAt, kneel: true, resumeRush: true });
  }
  if (activity.landlordDefeatedNow) pushFx({ kind: "soaked" });
  const result = activity.showdown.result;
  if (result) {
    const won = result === "won";
    if (result !== "rush") {
      void triggerSceneEmote({ src: "emotes/idle_shakeoff_emote.glb", loop: false });
    }
    pendingResult = won ? "player_win" : "npc_win";
    fight = { ...fight, outcome: pendingResult, theirHp: activity.showdown.landlordDefeated ? 0 : fight.theirHp };
    noteRecord(fightNpcIndex, won ? "win" : "loss");
    if (!won && !activity.showdown.landlordDefeated) pushFx({ kind: "lost" });
    playSfx(won ? "sounds/scrap/victory.wav" : "sounds/scrap/game-over.wav", .65);
  }
  return true;
}

function syncScrapFightUnsafe(input: {
  nowMs: number;
  config: ScrapConfig;
  session: ScrapSession | null;
  actors: readonly ScrapFightActor[];
  selectedNpcIndex?: number | null;
  hoveredNpcIndex?: number | null;
  opponent?: ScrapFightOpponent | null;
  peer?: SideFight;
  lastResortAllowed?: boolean;
}): void {
  ensureScrapFightSystem();
  const session = input.session;
  const talking =
    session &&
    (session.phase === "tease" || session.phase === "escalate" || session.phase === "challenge");
  const approaching = session?.phase === "approach";
  const inFight = session?.phase === "fight";
  const resolving = session?.phase === "resolve";
  const won = resolving === true && session!.outcome === "player_win";
  const lost = resolving === true && session!.outcome === "npc_win";

  if (!inFight && !won && !lost) {
    if (fight || rigVisible) stopFight();
    const pickIndex = input.selectedNpcIndex ?? input.hoveredNpcIndex ?? session?.npcIndex ?? null;
    const pick = pickIndex != null ? input.actors.find((row) => row.npcIndex === pickIndex) : undefined;
    const hassle = !!(talking || approaching);
    const punchable =
      !!pick &&
      (hassle || input.selectedNpcIndex === pick.npcIndex || input.hoveredNpcIndex === pick.npcIndex);
    if (punchable && pick) {
      showWorldAim(pick);
      showPrompt(pick, hassle ? "PUNCH — they're on you" : "PUNCH");
    } else {
      hideWorldAim();
      hidePrompt();
    }
    hud = emptyHud();
    return;
  }
  hidePrompt();
  hideWorldAim();

  const npc = input.actors.find((row) => row.npcIndex === session!.npcIndex);
  if (!npc) return;

  if (inFight && lastSessionId !== session!.id) {
    const config = input.peer ? { ...input.config, ringIntro: false, knockdowns: false } : input.config;
    startFight(session!, input.nowMs, config, npc, input.opponent ?? null);
    opponentName = input.opponent?.name || "Landlord";
    if (input.peer && fight) {
      fight = {
        ...fight, startedAtMs: input.nowMs + 520,
        yourHp: SCRAP_PVP_HP, yourMaxHp: SCRAP_PVP_HP,
        theirHp: SCRAP_PVP_HP, theirMaxHp: SCRAP_PVP_HP
      };
      resetHud(fight);
    }
  }
  runScheduled(input.nowMs);

  const dtMs = Math.max(0, Math.min(250, input.nowMs - lastFrameMs));
  lastFrameMs = input.nowMs;

  if (won || lost) {
    if (!rigVisible || !rig) return;
    const resort = lastResortView();
    const resortResult = resort.showdown?.result ?? null;
    hideLastResortOffer();
    if (!resolveStartMs) {
      resolveStartMs = input.nowMs;
      const me = Transform.getOrNull(engine.PlayerEntity);
      koCamOx = me?.position.x ?? npc.x;
      koCamOy = me?.position.y ?? npc.y;
      koCamOz = me?.position.z ?? npc.z;
      koCamNpcX = npc.x;
      koCamNpcY = npc.y;
      koCamNpcZ = npc.z;
      koCamLocked = true;
      if (won && fightNpcIndex === BOSS_INDEX) prepareVictory();
    }
    const held = input.nowMs - resolveStartMs;
    const victory = scrapVictoryFrame(input.nowMs);
    const knockedOut = lost && !timedOut && (!resortResult || resortResult === "rush");
    setInputLock("ko");
    if (!playerFellAt) {
      playerFellAt = input.nowMs;
      setBed(false, input.config);
      if (resortResult) {
        setOwnBodyHidden(false);
      }
      if (knockedOut) {
        playerKnockedOut = true;
        cancelScrapHitKnock();
        setOwnBodyHidden(false);
        VirtualCamera.getMutable(rig.koCam).defaultTransition = { transitionMode: VirtualCamera.Transition.Time(0) };
        if (scrapTouchControls()) {
          onContact(input.nowMs + TOUCH_COLLAPSE_DELAY_MS, input.nowMs, () => {
            if (playerKnockedOut) void triggerSceneEmote({ src: FLOOR_COLLAPSE_EMOTE, loop: false });
          });
        } else void triggerSceneEmote({ src: FLOOR_COLLAPSE_EMOTE, loop: false });
        stopWorldShockwave();
      }
    }
    if (victory) {
      setGlovesVisible(false);
      tickVictory(victory, npc);
    } else if (resortResult) {
      setGlovesVisible(false);
      setOwnBodyHidden(false);
      lastResortEndingCam(npc, resort.rival, held);
    } else if (knockedOut) {
      if (!playerLandingPlayed && held >= FALL_COLLAPSE_CONTACT_MS) {
        playerLandingPlayed = true;
        slamFloor({ x: koCamOx, z: koCamOz }, input.nowMs, true);
      }
      setGlovesVisible(false);
      koFightCam(npc, input.nowMs, Math.min(1, held / 3900), true);
    } else if (timedOut) {
      setGlovesVisible(false);
      aimFightCam(npc, input.nowMs);
    } else if (held < 100) {
      aimFightCam(npc, input.nowMs);
    } else {
      if (!koCutAt) koCutAt = input.nowMs;
      setGlovesVisible(false);
      koFightCam(npc, input.nowMs, Math.min(1, (input.nowMs - koCutAt) / 3900), false);
    }
    const yourFraction = fight ? tickBars(fight, input.nowMs, dtMs) : 1;
    if (!victory) paintResultWash(won, held);
    paintImpact(input.nowMs);
    poseGloves(Date.now());
    hud = {
      ...hud,
      fighting: false,
      result: won ? "won" : "lost",
      resultAgeMs: held,
      resultCanProceed: held >= (victory ? VICTORY_DURATION_MS : SCRAP_RESULT_PROCEED_MS),
      victoryCinematic: !!victory,
      resultDetail: resortResult ? resortResultText(resortResult) : timedOut ? "TIME'S UP" : "",
      resultTip: lost && !resortResult ? lossTip() : "",
      resultKicker: resortResult === "won" ? resort.showdown?.closeCall ? "Down to the last drop." : "Thread locked."
        : resortResult ? "The Landlord keeps the ring." : undefined,
      theirHp: theirShown,
      yourHp: yourShown,
      theirChip: theirChipShown,
      yourChip: yourChipShown,
      verdict: "",
      verdictLife: 0,
      instruction: "",
      argument: null,
      lockedOn: false,
      lowPulse: 0,
      cue: "wait",
      gloveGlowLeft: 0,
      gloveGlowRight: 0,
      introCard: null,
      introAlpha: 0,
    };
    if (hud.resultCanProceed) pendingProceed = true;
    void yourFraction;
    return;
  }

  if (!fight || !rig) return;
  if (tickBossLastResort(npc, input.nowMs, input.lastResortAllowed === true, input.config)) return;

  const wasIntroCut = scrapFightIntroOn();
  const introOwnsCam = tickIntro(npc, input.nowMs);
  setInputLock("bout");
  tickKnockdown(input.nowMs);
  const me = Transform.getOrNull(engine.PlayerEntity) ?? Transform.getOrNull(engine.CameraEntity);
  const gapM = me ? Math.hypot(me.position.x - npc.x, me.position.z - npc.z) : 99;
  const landlordMelee = npc.npcIndex === BOSS_INDEX && !input.peer;

  if (pendingQuit) {
    pendingQuit = false;
    fight = scrapFightQuit(fight);
    showVerdict("miss", "WALKED OUT", input.nowMs);
  }

  tickAttackInput(input.nowMs, wasIntroCut, !drinking && !knockdownPlan);
  const guardDown = !drinking && guardHeld();
  const defendHands = drinking ? null : defendHandsThisFrame(input.nowMs);
  if (landlordMelee) {
    tickBreakaway(input.nowMs, guardDown, !wasIntroCut && !drinking && fight.outcome === "pending", me?.position, npc);
  }
  const aimedCamera = !landlordMelee || !landlordBreakaway;
  if (!introOwnsCam) {
    if (aimedCamera) aimFightCam(npc, input.nowMs, dtMs);
    else useNativeFightCamera();
  }
  tickScrapHitKnock(input.nowMs);
  const punched = punchedThisFrame(input.nowMs);
  if (fight.dodgeHeld) fight = scrapFightReleaseDodge(fight);

  if (input.peer) {
    tickSideCombat(input.peer, npc, input.nowMs, dtMs, gapM, defendHands, punched);
    return;
  }

  const specialLive = tickSpecial(input.nowMs, npc);
  const beat = scrapBeatAt(fight, input.nowMs, timing);
  if (!specialLive && !beat.grace && beat.index === 0 && fight.beatKey !== `${beat.cycle}:0` &&
      scrapBreatherCycle(beat.cycle) && input.nowMs >= npcBreatherUntil) {
    const breakMs = fightEndsAt ? 1_480 : SCRAP_BREATHER_MS;
    npcBreatherUntil = input.nowMs + breakMs;
    upperTellUntil = 0;
    pushFx({ kind: "npc_breather", ms: breakMs });
  }
  const ranOut = fightEndsAt > 0 && input.nowMs >= fightEndsAt && fight.outcome === "pending";
  const ticked = scrapFightTick(fight, input.nowMs, timing, defendHands, gapM, input.nowMs < npcBreatherUntil, fightEndsAt || undefined);
  fight = ticked.state;
  if (ranOut && fight.outcome === "npc_win") timedOut = true;
  tickDrink(input.nowMs);
  for (const ev of ticked.events) {
    if (ev.kind === "swing_start") {
      npcSwingCount += 1;
      const visual = scrapSwingVisualRole(ev.swing, npcSwingCount, fight.seed);
      pushFx({ kind: "npc_swing", swing: ev.swing, visual });
    } else if (ev.kind === "beat" && ev.beat === "tell") {
      pushFx({ kind: "tell", taunt: fightEndsAt > 0 });
    } else if (ev.kind === "beat" && ev.beat === "guard") {
      pushFx({ kind: "npc_guard" });
    } else if (ev.kind === "swing_land") {
      showHurtPop(ev.damage, false);
      resetChain();
      const heavy = ev.swing === "cross" || ev.exposed;
      yourDmgAt = input.nowMs;
      hurtFlinchAt = Date.now();
      hurtCount += 1;
      if (!guardDown) lossCauses.open += 1;
      else if (ev.exposed) lossCauses.missed += 1;
      const blockFailed = !guardDown ? "" : ev.exposed ? "OPEN AFTER A MISS"
        : fight.yourStamina < SCRAP_GUARD_MIN_STAMINA ? "TOO TIRED TO BLOCK"
        : input.nowMs < punchUntil ? "HIT WHILE PUNCHING" : "";
      contactCall = { text: blockFailed ? `HE HIT YOU · ${blockFailed}` : ev.swing === "jab" ? "HE HIT YOU · RIGHT" : "HE HIT YOU · LEFT",
        side: ev.swing === "jab" ? 1 : -1, at: input.nowMs };
      impactLocal = { x: ev.swing === "jab" ? 0.64 : -0.64, y: 0.03 };
      impactAt = input.nowMs;
      impactHoldMs = 0;
      const hitFeel = scrapReceivedHitFeel({ swing: ev.swing, exposed: ev.exposed });
      flash(true, hitFeel.stage === "heavy" ? 420 : hitFeel.stage === "medium" ? 220 : 110);
      shake(hitFeel.shakeStrength, hitFeel.shakeMs, input.nowMs, hitFeel.stage);
      lunge(hitFeel.stage === "heavy" ? -0.55 : hitFeel.stage === "medium" ? -0.28 : -0.12);
      playImpact(heavy ? "heavy" : "body", heavy ? 0.95 : 0.73);
      if (fight.outcome === "pending" && hitFeel.shockwave !== "none") playWorldShockwave(hitFeel.shockwave === "heavy");
      if (fight.outcome === "pending") void triggerSceneEmote({ src: scrapEmoteBinding("hurt").ref, loop: false });
      pushFx({ kind: "hurt", heavy });
    } else if (ev.kind === "swing_blocked") {
      showHurtPop(ev.chip, true);
      playImpact("block", ev.perfect ? 0.84 : 0.65);
      const side = scrapBlockSide(ev.swing).toUpperCase();
      contactCall = { text: ev.perfect ? `PERFECT BLOCK · ${side}` : `BLOCKED ${side}`,
        side: 0, at: input.nowMs, block: ev.perfect ? "perfect" : "guard" };
      if (ev.perfect) safeRetreatUntil = input.nowMs + SAFE_RETREAT_MS;

      if (ev.chip > 0) {
        yourDmgAt = input.nowMs;
        flash(true, 120);
        shake(0.03, 140, input.nowMs, "light");
      }
      hypeMeter = scrapHypeGain(hypeMeter, "block");
      void triggerSceneEmote({ src: DEFEND_EMOTE, loop: false });
      pushFx({ kind: "dodged", how: ev.perfect ? "perfect" : "block" });
    } else if (ev.kind === "swing_dodged") {
      safeRetreatUntil = input.nowMs + SAFE_RETREAT_MS;
      hypeMeter = scrapHypeGain(hypeMeter, "dodge");
      pushFx({ kind: "dodged" });
    } else if (ev.kind === "swing_whiffed") {
      playSfx(SFX_WHOOSH, 0.45);
    } else if (ev.kind === "upper_tell") {
      upperTellUntil = input.nowMs + ev.inMs;

      playSfx(SFX_WHOOSH, 0.9);
      onContact(input.nowMs + Math.max(0, ev.inMs - SWING_VISUAL_LEAD_MS), input.nowMs, () => {
        pushFx({ kind: "npc_swing", swing: "cross", visual: "uppercut" });
      });
    } else if (ev.kind === "upper_avoided") {
      upperTellUntil = 0;
      if (ev.reason === "dodge") safeRetreatUntil = input.nowMs + SAFE_RETREAT_MS;

      playSfx(SFX_WHOOSH, 0.5);
      pushFx({ kind: "dodged", how: ev.reason === "dodge" ? "dodge" : "slip" });
    } else if (ev.kind === "heavy_start") {
      heavyTellUntil = input.nowMs + ev.inMs;
      pushFx({ kind: "npc_heavy", inMs: ev.inMs });
      onContact(input.nowMs + Math.max(0, ev.inMs - 330), input.nowMs, () => {
        pushFx({ kind: "npc_swing", swing: "cross", visual: "uppercut" });
      });
    } else if (ev.kind === "heavy_avoided") {
      heavyTellUntil = 0;
      if (ev.reason === "dodge") safeRetreatUntil = input.nowMs + SAFE_RETREAT_MS;
      playSfx(SFX_WHOOSH, 0.8);
      showVerdict("dodge", ev.reason === "dodge" ? "DODGED · HIT BACK" : "HE MISSED · HIT BACK", input.nowMs);
      hypeMeter = scrapHypeGain(hypeMeter, "dodge");
      pushFx({ kind: "dodged", how: ev.reason === "dodge" ? "dodge" : "slip" });
    } else if (ev.kind === "heavy_blocked") {
      showHurtPop(ev.damage, true);
      heavyTellUntil = 0;
      yourDmgAt = input.nowMs;
      playImpact("block", 1);
      playImpact("body", .5);
      flash(true, 160);
      shake(0.09, 260, input.nowMs, "medium");
      lunge(-0.22);
      contactCall = { text: "BIG SWING BLOCKED · HIT BACK", side: 0, at: input.nowMs, block: "guard" };
      hypeMeter = scrapHypeGain(hypeMeter, "block");
      void triggerSceneEmote({ src: DEFEND_EMOTE, loop: false });
      pushFx({ kind: "dodged", how: "block" });
    } else if (ev.kind === "heavy_land" || ev.kind === "upper_land") {
      showHurtPop(ev.damage, false);
      resetChain();
      heavyTellUntil = 0;
      upperTellUntil = 0;
      yourDmgAt = input.nowMs;
      hurtFlinchAt = Date.now();
      hurtCount += 1;
      if (ev.kind === "upper_land") lossCauses.held += 1;
      else lossCauses.big += 1;
      contactCall = { text: ev.kind === "upper_land" ? "UPPERCUT · YOU HELD BLOCK TOO LONG"
        : guardDown ? "BIG SWING · TOO TIRED TO BLOCK" : "BIG SWING · HOLD BLOCK NEXT TIME", side: 0, at: input.nowMs };
      impactLocal = { x: 0, y: -0.42 };
      impactAt = input.nowMs;
      impactHoldMs = 0;
      const upperFeel = scrapReceivedHitFeel({ swing: "upper", exposed: true });
      flash(true, 420);
      shake(upperFeel.shakeStrength, upperFeel.shakeMs, input.nowMs, upperFeel.stage);
      lunge(-0.5);
      playImpact("heavy", 1);
      if (fight.outcome === "pending") playWorldShockwave(true);
      if (fight.outcome === "pending") void triggerSceneEmote({ src: scrapEmoteBinding("hurt").ref, loop: false });
      pushFx({ kind: "hurt", heavy: true });
    }
  }

  const hookReady = scrapMoveInRange("uppercut", gapM);
  const kickReady = scrapMoveInRange("front_kick", gapM);

  const groundAction = groundedAction(input.nowMs);
  const followup = input.nowMs <= chainUntil ? scrapComboFollowup(lastAttackKind) : null;
  if (punched && fight.outcome === "pending" && knockdownPlan &&
      (gapM > FINISH_REACH_M || !groundAction || punched.kind !== "front_kick")) {
    showVerdict("info", gapM > FINISH_REACH_M ? "STEP CLOSER"
      : !groundAction ? input.nowMs < knockdownPlan.getUpAtMs && groundKicks >= LANDLORD_GROUND_KICKS ? "GROUND KICKS COMPLETE" : "HE'S GETTING UP"
      : scrapTouchControls() ? "USE THE KICK BUTTON" : "PRESS E", input.nowMs);
  } else if (punched && fight.outcome === "pending" && groundAction === "finish") {
    heavyTellUntil = 0;
    punchKind = "uppercut";
    const move = scrapMove(punchKind);
    const contact = Math.round(move.contacts[0]!.at * move.durationMs);
    knockdownPlan = null;
    theirDmgAt = input.nowMs;
    punchBand = move.band;
    punchStartMs = Date.now();
    punchUntil = punchStartMs + scrapGlovePunchDuration(punchKind) + 110;
    freezeAtMs = contact;
    freezeMs = 110;
    impactLocal = null;
    impactPos = Vector3.create(npc.x, npc.y + 1.08, npc.z);
    pushFx({ kind: "finisher" });
    void triggerSceneEmote({ src: "emotes/fn_finisher_emote.glb", loop: false });
    fight = { ...fight, theirHp: 0, outcome: "player_win", koStyle: "slam" };
    outcomeRevealAt = input.nowMs + contact + freezeMs;
    onContact(input.nowMs + contact, input.nowMs, () => {
      impactAt = Date.now();
      impactHoldMs = 110;
      playImpact("heavy", 1);
      playSweat(impactPos, npc.x, npc.z);
    });
  } else if (punched && fight.outcome === "pending" && groundAction === "kick") {
    groundKicks += 1;
    punchKind = "front_kick";
    punchBand = "low";
    punchStartMs = Date.now();
    punchUntil = punchStartMs + scrapGlovePunchDuration(punchKind);
    freezeAtMs = -1;
    freezeMs = 0;
    impactLocal = null;
    impactPos = Vector3.create(npc.x, npc.y + 0.7, npc.z);
    pushFx({ kind: "attack", move: "front_kick" });
    void triggerSceneEmote({ src: scrapEmoteBinding("frontKick").ref, loop: false });
    onContact(input.nowMs + Math.round(scrapMove("front_kick").durationMs * 0.57), input.nowMs, () => {
      groundDamage += 1;
      pushFx({ kind: "ground_kick" });
      if (fight) fight = { ...fight, theirHp: Math.max(landlordBars(bossLevel).back - LANDLORD_GROUND_KICKS, fight.theirHp - 1) };
      theirDmgAt = Date.now();
      showHitPop(1, "ground", true);
      impactAt = Date.now();
      impactHoldMs = 90;
      playImpact("heavy", 1);
      playSweat(impactPos, npc.x, npc.z);
      const landed = Math.min(LANDLORD_GROUND_KICKS, groundDamage);
      shake(0.1 + 0.05 * landed, 200 + 70 * landed, Date.now(), landed >= LANDLORD_GROUND_KICKS ? "heavy" : "medium");
      playWorldShockwave(landed >= LANDLORD_GROUND_KICKS);
      showVerdict("hit", landed >= LANDLORD_GROUND_KICKS
        ? `KICK ${landed}/${LANDLORD_GROUND_KICKS} · HE COMES BACK WEAKER` : `KICK ${landed}/${LANDLORD_GROUND_KICKS} · KICK AGAIN`, Date.now());
    });
  } else if (punched && fight.outcome === "pending" && !knockdownPlan) {
    const moveKind = punched.kind;
    const reachOk = scrapMoveInRange(moveKind, gapM);
    const continues = followup === "hook" ? !!scrapHookSide(moveKind)
      : followup === "punch" && (moveKind === "jab" || moveKind === "cross");
    const chain = chainHits && continues ? (chainHits === 1 ? 2 : 3) : undefined;
    const swung = scrapFightPunch({
      state: fight,
      nowMs: input.nowMs,
      timing,
      charge: punched.charge,
      align: 1,
      reachOk,
      move: moveKind,
      chain,
    });
    const attackName = scrapMove(moveKind).hudLabel;
    if (swung.result === "ignored") {
      showVerdict("info", swung.reason === "tired" ? "LOW STAMINA · RECOVER"
        : swung.reason === "grace" ? "NOT YET · WAIT FOR HIM" : "RECOVERING", input.nowMs);
    } else {
      fight = swung.state;
      punchKind = punched.kind;
      if (punched.kind === "jab" || punched.kind === "cross") {
        nextAutoPunch = punched.kind === "jab" ? "cross" : "jab";
      }
      punchBand = scrapMove(punched.kind).band;
      punchStartMs = Date.now();
      punchUntil = punchStartMs + scrapGlovePunchDuration(punchKind);
      freezeAtMs = -1;
      freezeMs = 0;
      impactLocal = null;
      impactPos = Vector3.create(
        npc.x,
        npc.y + (swung.result === "turbo" || punched.kind === "uppercut" ? HEAD_Y - 0.05 : MARK_Y),
        npc.z
      );
      playAttackEmote(punched.kind, input.nowMs);

      if (swung.result === "miss") {
        if (reachOk) lossCauses.missed += 1;
        resetChain();
        dmgTier = "miss";
        dmgLabel = "";
        showVerdict(
          "miss",
          !reachOk
            ? gapM < scrapMove(moveKind).minRangeM ? "TOO CLOSE · STEP BACK" : "OUT OF RANGE · STEP IN"
            : swung.punished ? "HE BLOCKED · WATCH FOR A COUNTER"
            : swung.cue === "now" ? attackName + " · MISSED" : "WAIT FOR PUNCH NOW",
          input.nowMs
        );
        if (swung.punished) {
          npcSwingCount += 1;
          playImpact("block", 0.7);
          pushFx({ kind: "npc_swing", swing: "jab", visual: "jab" });
        }
        playSfx(SFX_WHOOSH, 0.6);
        lunge(0.1);
        pushFx({ kind: "miss" });
      } else {
        landedCount += 1;
        if (landlordMelee && !swung.knockdown && chain !== 3 && scrapComboFollowup(moveKind)) {
          lastAttackKind = moveKind;
          chainHits = chain ?? 1;
          chainUntil = input.nowMs + PIT_CHAIN_MS;
        } else resetChain();
        const turbo = swung.result === "turbo";
        const finisher = !!swung.knockdown || swung.state.outcome === "player_win";
        const move = scrapMove(punched.kind);
        const firstContactMs = show.hitStop ? Math.round((move.contacts[0]?.at ?? 0) * move.durationMs) : 0;
        const lastContactMs = show.hitStop
          ? Math.round((move.contacts[move.contacts.length - 1]?.at ?? 0) * move.durationMs)
          : 0;
        const stopMs = show.hitStop ? scrapHitStopMs({ tier: turbo ? "turbo" : "close", score: swung.score, finisher }) : 0;
        freezeAtMs = show.hitStop ? lastContactMs : -1;
        freezeMs = stopMs;
        punchUntil += stopMs;
        const contactAt = input.nowMs + firstContactMs;
        const reactAt = input.nowMs + lastContactMs + stopMs;
        const singleContact = move.contacts.length < 2;
        scheduleFollowupContact(punched.kind, npc, contactAt);
        const feel = scrapLandedHitFeel(turbo ? "turbo" : "close", swung.score);
        const power = Math.max(0.35, swung.charge);
        const punchVol = turbo ? 1 : .8 + .2 * power;
        const knockdown = swung.knockdown ?? null;
        onContact(contactAt, input.nowMs, () => {
          const t = Date.now();
          showVerdict(turbo ? "hit" : "close",
            attackName + (!turbo ? " · GLANCING" : swung.counter ? " · COUNTER HIT" : " · CLEAN HIT"), t);
          if (chain) {
            if (chain === 2) playComboExhale(t);
            comboName = chain === 3 ? "COMBO ×3" : "COMBO ×2";
            pushFx({ kind: "combo", hits: chain });
            comboAt = t;
            hypeMeter = scrapHypeGain(hypeMeter, "combo");
          }
          theirDmgAt = t;
          impactAt = t;
          impactHoldMs = singleContact ? stopMs : 0;
          showHitPop(swung.damage, punched.kind, turbo);

          flash(false, turbo ? 200 : 110);
          lunge(
            (turbo ? (punched.kind === "combo" || punched.kind === "uppercut" ? 0.5 : 0.42) : 0.16) * power,
            singleContact ? stopMs : 0
          );
          const heavy = turbo || punched.kind === "uppercut" || punched.kind === "front_kick";
          playImpact(heavy ? "heavy" : "body", punchVol);
          const felt = Math.min(3, swung.damage);
          shake(.05 + .04 * felt, 150 + 50 * felt, t, felt >= 2 ? "heavy" : "medium");
          playSweat(impactPos, npc.x, npc.z);
          if (!knockdown && swung.state.outcome === "pending") {
            if (feel.shockwave === "heavy" && (swung.score >= 100 || swung.charge >= 0.85)) playWorldShockwave(true);
            else if (feel.shockwave === "light" || (feel.shockwave === "heavy" && swung.charge >= 0.55)) playWorldShockwave(false);
          }
        });
        if (knockdown) {
          knockdownPlan = knockdown;
          groundKicks = 0;

          finishOpensAt = reactAt + 460;
          if (landlordMelee) {
            fight = { ...fight, theirHp: 0 };
            roundBarAt = fight.knockdowns === 1 ? finishOpensAt : 0;
          }
          const style = swung.state.koStyle;
          onContact(reactAt, input.nowMs, () => {
            stopWorldShockwave();
            pushFx({ kind: "knockdown", style, getUpAtMs: knockdown.getUpAtMs, kneel: true });
          });
        } else {
          if (swung.state.outcome === "player_win") outcomeRevealAt = reactAt;
          onContact(reactAt, input.nowMs, () => {
            pushFx({ kind: "landed", tier: turbo ? "turbo" : "close", charge: swung.charge, score: swung.score, damage: swung.damage });
          });
        }
        hypeMeter = scrapHypeGain(hypeMeter, "landed");
        if (turbo) hypeMeter = scrapHypeGain(hypeMeter, "turbo");
      }
    }
  }

  hypeMeter = scrapHypeDecay(hypeMeter, dtMs);
  if (scrapHypeBankReady(fight, hypeMeter, input.nowMs)) {
    fight = scrapFightHypeBank(fight, input.nowMs);
    hypeMeter = 0;
    showVerdict("info", "POWER HIT READY", input.nowMs);
  }

  if (fightEndsAt && fight.outcome === "pending") {
    const secondsLeft = Math.ceil((fightEndsAt - input.nowMs) / 1000);
    if (secondsLeft > 0 && secondsLeft <= 10 && secondsLeft !== lastClockCall) {
      lastClockCall = secondsLeft;
      playCue("sounds/pit/clock-warning.mp3", .8);
    }
  }
  const cueNow = scrapCueAt(fight, input.nowMs, timing);
  const theirLock = scrapTheirLock(fight, input.nowMs, timing);
  const theirInRange = theirLock.swing ? scrapMoveInRange(theirLock.swing, gapM) : false;
  const outOfReach = !scrapMoveInRange("jab", gapM) && !scrapMoveInRange("cross", gapM);
  if (!outOfReach) outOfReachSince = 0;
  else if (!outOfReachSince) outOfReachSince = input.nowMs;
  const outsideStrikeRange = outOfReach && input.nowMs - outOfReachSince >= STEP_IN_AFTER_MS;
  const opening = cueNow.cue === "now" || input.nowMs < fight.counterUntilMs;
  const showPaused = introAt > 0 || knockdownPlan !== null || drinking !== null;
  const yourFraction = tickBars(fight, input.nowMs, dtMs);
  paintOverlays(input.nowMs, yourFraction);
  paintImpact(input.nowMs);
  tickFollowupContact(input.nowMs);
  if (drinking || knockdownPlan && input.nowMs >= punchUntil) setGlovesVisible(false);
  else if (!introOwnsCam) setGlovesVisible(aimedCamera);
  poseGloves(Date.now(), defendHands);

  const exposed = input.nowMs < fight.exposedUntilMs;
  const verdictLeft = verdictAt ? VERDICT_MS - (input.nowMs - verdictAt) : 0;
  const blockSide = scrapBlockCue(theirLock.swing, timing.pattern.id);
  const resting = input.nowMs < npcBreatherUntil;
  const beatNow = scrapBeatAt(fight, input.nowMs, timing);
  const swingLive = !resting && !beatNow.grace && fight.resolvedSwingKey !== `${beatNow.cycle}:${beatNow.index}`;
  const incoming = swingLive && (theirLock.aiming || theirLock.locked) && theirInRange;
  const nextSwing = scrapNextSwing(fight, input.nowMs, timing);
  const blockSoon = !!nextSwing && nextSwing.kind !== "heavy" && nextSwing.inMs <= BLOCK_LEAD_MS &&
    input.nowMs + nextSwing.inMs >= npcBreatherUntil && scrapMoveInRange(nextSwing.kind, gapM);
  if (incoming && blockSide) {
    glowLingerSide = blockSide;
    glowLingerUntil = input.nowMs + SCRAP_GLOVE_GLOW_LINGER_MS;
  }
  const linger =
    glowLingerSide && input.nowMs < glowLingerUntil
      ? (glowLingerUntil - input.nowMs) / SCRAP_GLOVE_GLOW_LINGER_MS
      : 0;
  if (!incoming && linger <= 0) glowLingerSide = null;
  const leftGlow = scrapGloveBlockGlow({
    threatened: incoming && (blockSide === "left" || blockSide === "both"),
    locked: theirLock.locked && theirInRange && (blockSide === "left" || blockSide === "both"),
    settle: blockSide === "left" || blockSide === "both" ? theirLock.settle : 0,
    linger: (glowLingerSide === "left" || glowLingerSide === "both") && !incoming ? linger : 0,
    nowMs: input.nowMs,
  });
  const rightGlow = scrapGloveBlockGlow({
    threatened: incoming && (blockSide === "right" || blockSide === "both"),
    locked: theirLock.locked && theirInRange && (blockSide === "right" || blockSide === "both"),
    settle: blockSide === "right" || blockSide === "both" ? theirLock.settle : 0,
    linger: (glowLingerSide === "right" || glowLingerSide === "both") && !incoming ? linger : 0,
    nowMs: input.nowMs,
  });
  hud = {
    fighting: true,
    result: null,
    resultDetail: "",
    resultAgeMs: 0,
    resultCanProceed: false,
    theirHp: theirShown,
    theirMax: fight.theirMaxHp,
    yourHp: yourShown,
    yourMax: fight.yourMaxHp,
    theirChip: theirChipShown,
    yourChip: yourChipShown,
    cue: cueNow.cue,
    verdict: verdictLeft > 0 ? verdictLabel : "",
    verdictKind,
    verdictLife: verdictLeft > 0 ? (verdictLeft > VERDICT_MS / 3 ? 1 : verdictLeft / (VERDICT_MS / 3)) : 0,
    instruction: knockdownPlan
      ? groundAction ? (gapM > FINISH_REACH_M ? "HE'S DOWN · STEP IN" : groundAction === "kick" ? "GROUND KICK" : "FINISH")
        : input.nowMs < finishOpensAt ? (fightNpcIndex === BOSS_INDEX && fight.knockdowns === 1 ? "GROUND KICK" : "FINISH")
          : input.nowMs < knockdownPlan.getUpAtMs && groundKicks >= LANDLORD_GROUND_KICKS ? "GROUND KICKS COMPLETE" : "HE'S GETTING UP"
      : showPaused
        ? ""
        : input.nowMs < heavyTellUntil
          ? "BIG SWING"
          : input.nowMs < upperTellUntil
          ? "LET GO OF BLOCK"
          : (incoming || blockSoon) && !guardDown
            ? "HOLD SHIFT"
            : outsideStrikeRange ? "STEP IN"
              : chainHits > 0 && input.nowMs <= chainUntil ? (scrapComboFollowup(lastAttackKind) === "hook" ? "FOLLOW WITH HOOK" : "FOLLOW WITH PUNCH")
                : opening ? (cueNow.cue === "now" || resting ? "HIT NOW" : "COUNTER") : "",
    argument: null,
    lockedOn: theirLock.locked && theirInRange,
    lowPulse: scrapLowHealthPulse(scrapHealthFraction(fight.yourHp, fight.yourMaxHp), input.nowMs),
    breakaway: landlordBreakaway,
    exposed,
    dodging: !!defendHands,
    upperTell: input.nowMs < upperTellUntil && !showPaused,
    heavyTell: input.nowMs < heavyTellUntil && !showPaused,
    bossFight: fightEndsAt > 0,
    knockdowns: fight.knockdowns,
    knockdownsToFinish: fightEndsAt ? LANDLORD_KNOCKDOWNS_TO_FINISH : 0,
    phase: bossPhase,
    phaseAgeMs: bossPhaseAt ? input.nowMs - bossPhaseAt : 0,
    tired: fight.yourStamina < scrapMove("jab").staminaCost + 1,
    patternRead: timing.pattern.read,
    hookReady,
    punchReady: scrapMoveInRange("cross", gapM),
    kickReady,
    stamina: fight.yourStamina,
    staminaMax: fight.yourMaxStamina,
    blockSide,
    gloveGlowLeft: leftGlow.intensity,
    gloveGlowRight: rightGlow.intensity,
    hypeReady:
      input.nowMs >= fight.hypeReadyAtMs &&
      fight.yourStamina >= SCRAP_HYPE_STAMINA &&
      !scrapHypeClapping(fight, input.nowMs),
    hypePower: scrapHypePowerLive(fight, input.nowMs),
    hype: scrapHypePowerLive(fight, input.nowMs) ? 1 : hypeMeter,
    fightMs: Math.max(0, input.nowMs - fight.startedAtMs),
    timeLeftMs: fightEndsAt ? Math.max(0, fightEndsAt - input.nowMs) : null,
    comboName: input.nowMs - comboAt < SCRAP_COMBO_NAME_MS ? comboName : "",
    comboLife:
      input.nowMs - comboAt < SCRAP_COMBO_NAME_MS
        ? Math.max(0, 1 - (input.nowMs - comboAt) / SCRAP_COMBO_NAME_MS)
        : 0,
    introCard: introAt ? introCard : null,
    introAlpha: introAt ? scrapIntroCardAlpha(input.nowMs - introAt) : 0,
  };
  paintGloveHalos(input.nowMs);

  if (fight.outcome !== "pending" && !pendingResult && input.nowMs >= outcomeRevealAt) {
    if (fight.outcome === "player_win") {
      pendingResult = "player_win";
      lunge(0.55);
      flash(false, 380);
      stopWorldShockwave();
      pushFx({ kind: "ko", style: fight.koStyle });

      noteRecord(fightNpcIndex, "win");
    } else if (fight.outcome === "npc_win") {
      pendingResult = "npc_win";
      if (timedOut) {
        playSfx("sounds/scrap/game-over.wav", .55);
        pushFx({ kind: "timeout" });
      } else {
        shake(0.42, 900, input.nowMs, "heavy");
        flash(true, 720);
        playImpact("heavy", 1);
        stopWorldShockwave();
        pushFx({ kind: "lost" });
      }

      noteRecord(fightNpcIndex, "loss");
    } else {
      pendingResult = "walk_away";
      stopFight();
    }
  }
}

function scrapFightWatchdog(nowMs: number): void {
  if (!rigVisible && !fight) return;
  if (lastSyncAt === 0) return;
  if (nowMs - lastSyncAt < FIGHT_DRIVER_STALE_MS) return;
  console.log(
    `[scrap] fight driver stalled ${nowMs - lastSyncAt}ms — releasing the rig, ` +
      `the camera and the player (flight/jump were blocked)`
  );
  stopFight();
}

function scrapFightSystem(_dt: number): void {
  scrapFightWatchdog(Date.now());
  tickScrapHitKnock();
  if (!rigVisible || !fight) return;
  try {
    poseGloves(Date.now(), defendHandsThisFrame());
    paintImpact(Date.now());
  } catch {
  }
}

export const SCRAP_FIGHT_CLICK_GUARD_MS = SCRAP_FIGHT_PUNCH_COOLDOWN_MS;
