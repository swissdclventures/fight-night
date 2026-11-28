export const SCRAP_GUARD_MARKER = "__fight_guard__";
export const SCRAP_GLOAT_MARKER = "__fight_gloat__";

import type { ScrapKoStyle } from "./scrap-fight";
import type { ScrapProvocationEmote } from "./scrap-anger";

export type ScrapEmoteRole =
  | "guard"
  | "footwork"
  | "weaveLeft"
  | "weaveRight"
  | "stepForward"
  | "jab"
  | "cross"
  | "leftHook"
  | "rightHook"
  | "uppercut"
  | "frontKick"
  | "hurt"
  | "hurtIdle"
  | "dizzy"
  | "down"
  | "rise"
  | "shake"
  | "victory"
  | "attention"
  | "taunt1"
  | "taunt2"
  | "taunt3"
  | "push"
  | "koFlyBack"
  | "koSlam"
  | "koCrumple"
  | "koFaceDown"
  | "koKnees"
  | "koSpin"
  | "koRoll"
  | "koThreePoint"
  | "koCrouch"
  | "koHeap"
  | "tired"
  | "fistPump"
  | "downIdle";

export interface ScrapEmoteBinding {
  role: ScrapEmoteRole;
  ref: string;
  fallback: string;
  clip: string;
}

export const SCRAP_EMOTES: readonly ScrapEmoteBinding[] = [
  { role: "guard", ref: "emotes/fighting_idle_emote.glb", fallback: "", clip: "Fighting Idle" },
  { role: "footwork", ref: "emotes/state_footwork_bounce_emote.glb", fallback: "", clip: "state.footwork.bounce" },
  { role: "weaveLeft", ref: "emotes/defense_evade_weave_left_emote.glb", fallback: "", clip: "defense.evade.weave.left" },
  { role: "weaveRight", ref: "emotes/defense_evade_weave_right_emote.glb", fallback: "", clip: "defense.evade.weave.right" },
  { role: "stepForward", ref: "emotes/move_combat_step_forward_emote.glb", fallback: "", clip: "move.combat.step.forward" },
  { role: "jab", ref: "emotes/punch_jab_emote.glb", fallback: "", clip: "Punch_Jab" },
  { role: "cross", ref: "emotes/punch_cross_emote.glb", fallback: "", clip: "Punch_Cross" },
  { role: "leftHook", ref: "emotes/scrap_left_hook_emote.glb", fallback: "", clip: "scrap_left_hook" },
  { role: "rightHook", ref: "emotes/scrap_right_hook_emote.glb", fallback: "", clip: "scrap_right_hook" },
  { role: "uppercut", ref: "emotes/scrap_uppercut_emote.glb", fallback: "", clip: "scrap_uppercut" },
  { role: "frontKick", ref: "emotes/scrap_front_kick_emote.glb", fallback: "", clip: "scrap_front_kick" },
  { role: "hurt", ref: "emotes/hit_knockback_emote.glb", fallback: "dontsee", clip: "Hit_Knockback" },
  { role: "hurtIdle", ref: "emotes/idle_hurt_emote.glb", fallback: "", clip: "Idle Hurt" },
  { role: "dizzy", ref: "emotes/dizzy_emote.glb", fallback: "", clip: "Dizzy" },
  { role: "down", ref: "emotes/death_c_emote.glb", fallback: "dontsee", clip: "Death_C" },
  { role: "rise", ref: "emotes/laytoidle_emote.glb", fallback: "", clip: "LayToIdle" },
  { role: "shake", ref: "emotes/idle_shakeoff_emote.glb", fallback: "", clip: "Idle_ShakeOff" },
  { role: "victory", ref: "emotes/victory_emote.glb", fallback: "handsair", clip: "Victory" },
  { role: "attention", ref: "emotes/angry_emote.glb", fallback: "", clip: "Angry" },
  { role: "taunt1", ref: "emotes/chest_open_emote.glb", fallback: "shrug", clip: "Chest Open" },
  { role: "taunt2", ref: "emotes/reject_emote.glb", fallback: "shrug", clip: "Reject" },
  { role: "taunt3", ref: "emotes/defend_emote.glb", fallback: "", clip: "Defend" },
  { role: "push", ref: "emotes/push_emote.glb", fallback: "", clip: "Push" },
  { role: "koFlyBack", ref: "emotes/death_b_emote.glb", fallback: "dontsee", clip: "Death_B" },
  { role: "koSlam", ref: "emotes/death_b_emote.glb", fallback: "dontsee", clip: "Death_B" },
  { role: "koCrumple", ref: "emotes/death_c_emote.glb", fallback: "dontsee", clip: "Death_C" },
  { role: "koFaceDown", ref: "emotes/death_a_emote.glb", fallback: "dontsee", clip: "Death_A" },
  { role: "koKnees", ref: "emotes/kneeling_tired_emote.glb", fallback: "dontsee", clip: "Kneeling_Tired" },
  { role: "koSpin", ref: "emotes/death_d_emote.glb", fallback: "dontsee", clip: "Death_D" },
  { role: "koRoll", ref: "emotes/roll_emote.glb", fallback: "dontsee", clip: "Roll" },
  { role: "koThreePoint", ref: "emotes/land_three_point_emote.glb", fallback: "dontsee", clip: "Land_Three_Point" },
  { role: "koCrouch", ref: "emotes/crouch_idle_emote.glb", fallback: "dontsee", clip: "Crouch_Idle" },
  { role: "koHeap", ref: "emotes/zombie_idle_crouch_emote.glb", fallback: "dontsee", clip: "Zombie_Idle_Crouch" },
  { role: "tired", ref: "emotes/tired_hunched_emote.glb", fallback: "", clip: "Tired_Hunched" },
  { role: "fistPump", ref: "emotes/victory_fist_pump_emote.glb", fallback: "fistpump", clip: "Victory_Fist_Pump" },
  { role: "downIdle", ref: "emotes/sleeping_emote.glb", fallback: "dontsee", clip: "Sleeping" },
];

export function scrapKoClipMs(style: ScrapKoStyle): number {
  switch (style) {
    case "fly_back":
    case "slam":
      return 1900;
    case "crumple":
    case "daze":
      return 2200;
    case "face_down":
    case "stagger":
      return 4500;
    case "knees":
    case "crouch":
    case "heap":
      return Infinity;
    case "spin":
      return 2200;
    case "roll":
      return 1900;
    case "three_point":
      return 1400;
  }
}

export function scrapKoReactionRole(style: ScrapKoStyle): ScrapEmoteRole {
  return style === "daze" ? "dizzy" : "hurt";
}

export function scrapKoRole(style: ScrapKoStyle): ScrapEmoteRole {
  switch (style) {
    case "fly_back":
      return "koFlyBack";
    case "slam":
      return "koSlam";
    case "crumple":
    case "daze":
      return "koCrumple";
    case "face_down":
    case "stagger":
      return "koFaceDown";
    case "knees":
      return "koKnees";
    case "spin":
      return "koSpin";
    case "roll":
      return "koRoll";
    case "three_point":
      return "koThreePoint";
    case "crouch":
      return "koCrouch";
    case "heap":
      return "koHeap";
  }
}

export function scrapKoLoopRole(role: ScrapEmoteRole): boolean {
  return (
    role === "downIdle" ||
    role === "koKnees" ||
    role === "koCrouch" ||
    role === "koHeap" ||
    role === "guard" ||
    role === "footwork" ||
    role === "hurtIdle"
  );
}

export function scrapProvocationRole(emote: ScrapProvocationEmote): ScrapEmoteRole {
  return emote;
}

const BY_ROLE = new Map<ScrapEmoteRole, ScrapEmoteBinding>(
  SCRAP_EMOTES.map((binding) => [binding.role, binding])
);

export function scrapEmoteBinding(role: ScrapEmoteRole): ScrapEmoteBinding {
  const binding = BY_ROLE.get(role);
  if (!binding) throw new Error(`unknown scrap emote role: ${role}`);
  return binding;
}

export function scrapEmotePaths(): string[] {
  return SCRAP_EMOTES.map((binding) => binding.ref);
}

export function scrapFightBoutRoles(koStyle: ScrapKoStyle = "fly_back"): ScrapEmoteRole[] {
  const chosen = scrapKoRole(koStyle);
  const families: ScrapEmoteRole[] = ["koFlyBack", "koFaceDown", "koSpin", "koRoll"];
  const extras = families.filter((role) => role !== chosen);
  const roles: ScrapEmoteRole[] = [
    "jab",
    "cross",
    "uppercut",
    "frontKick",
    "hurt",
    "downIdle",
    "guard",
    "rise",
    chosen,
    ...extras,
  ];
  const out: ScrapEmoteRole[] = [];
  for (const role of roles) {
    if (out.includes(role)) continue;
    out.push(role);
    if (out.length >= 10) break;
  }
  return out;
}

export function scrapLoopEmotePaths(): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const binding of SCRAP_EMOTES) {
    if (!scrapKoLoopRole(binding.role)) continue;
    if (seen.has(binding.ref)) continue;
    seen.add(binding.ref);
    out.push(binding.ref);
  }
  return out;
}

export function scrapEmoteRef(role: ScrapEmoteRole, resolves: (ref: string) => boolean): string {
  const binding = scrapEmoteBinding(role);
  return resolves(binding.ref) ? binding.ref : binding.fallback;
}

export function scrapSwingRole(swingIndex: number): ScrapEmoteRole {
  return swingIndex % 2 === 0 ? "jab" : "cross";
}

export function scrapSwingVisualRole(
  swing: "jab" | "cross",
  swingIndex: number,
  seed: number
): ScrapEmoteRole {
  if (swing === "jab") return "jab";
  const pick = (seed + swingIndex * 7) % 6;
  if (pick === 2) return "uppercut";
  if (pick === 5) return "frontKick";
  return "cross";
}
