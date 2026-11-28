export type ScrapHookSide = "left" | "right";
export type ScrapHookMove = "left_hook" | "right_hook";
export type ScrapMoveKind = "jab" | "cross" | ScrapHookMove | "uppercut" | "combo" | "front_kick";

export const SCRAP_HOOK_CUE_MS = 1100;

export type ScrapMoveBand = "high" | "mid" | "low";

export interface ScrapMoveContact {
  at: number;
  share: number;
  side: "left" | "right";
}

export interface ScrapMoveSpec {
  id: ScrapMoveKind;
  label: string;
  hudLabel: string;
  band: ScrapMoveBand;
  minRangeM: number;
  maxRangeM: number;
  durationMs: number;
  recoveryMs: number;
  staminaCost: number;
  damageMultiplier: number;
  guardPressure: number;
  contacts: readonly ScrapMoveContact[];
}

function hook(side: ScrapHookSide): ScrapMoveSpec {
  const left = side === "left";
  return {
    id: left ? "left_hook" : "right_hook",
    label: left ? "Left hook" : "Right hook",
    hudLabel: left ? "LEFT HOOK" : "RIGHT HOOK",
    band: "high",
    minRangeM: 0,
    maxRangeM: 2.55,
    durationMs: 600,
    recoveryMs: 610,
    staminaCost: 13,
    damageMultiplier: 1.08,
    guardPressure: 10,
    contacts: [{ at: 0.5, share: 1, side }],
  };
}

export const SCRAP_MOVES: Readonly<Record<ScrapMoveKind, ScrapMoveSpec>> = {
  jab: {
    id: "jab",
    label: "Jab",
    hudLabel: "JAB",
    band: "high",
    minRangeM: 0,
    maxRangeM: 3.05,
    durationMs: 380,
    recoveryMs: 260,
    staminaCost: 7,
    damageMultiplier: 0.72,
    guardPressure: 4,
    contacts: [{ at: 0.52, share: 1, side: "left" }],
  },
  cross: {
    id: "cross",
    label: "Cross",
    hudLabel: "CROSS",
    band: "high",
    minRangeM: 0,
    maxRangeM: 3,
    durationMs: 420,
    recoveryMs: 340,
    staminaCost: 10,
    damageMultiplier: 1,
    guardPressure: 7,
    contacts: [{ at: 0.54, share: 1, side: "right" }],
  },
  left_hook: hook("left"),
  right_hook: hook("right"),
  uppercut: {
    id: "uppercut",
    label: "Uppercut",
    hudLabel: "UPPER",
    band: "high",
    minRangeM: 0,
    maxRangeM: 2.35,
    durationMs: 480,
    recoveryMs: 620,
    staminaCost: 17,
    damageMultiplier: 1.5,
    guardPressure: 14,
    contacts: [{ at: 0.58, share: 1, side: "right" }],
  },
  combo: {
    id: "combo",
    label: "One-two",
    hudLabel: "1–2",
    band: "high",
    minRangeM: 0,
    maxRangeM: 2.9,
    durationMs: 620,
    recoveryMs: 720,
    staminaCost: 21,
    damageMultiplier: 1.14,
    guardPressure: 16,
    contacts: [
      { at: 0.31, share: 0.38, side: "left" },
      { at: 0.68, share: 0.62, side: "right" },
    ],
  },
  front_kick: {
    id: "front_kick",
    label: "Front kick",
    hudLabel: "KICK",
    band: "mid",
    minRangeM: 1.35,
    maxRangeM: 3.45,
    durationMs: 760,
    recoveryMs: 900,
    staminaCost: 24,
    damageMultiplier: 1.35,
    guardPressure: 24,
    contacts: [{ at: 0.57, share: 1, side: "right" }],
  },
};

export function scrapHookSide(move: ScrapMoveKind | undefined): ScrapHookSide | null {
  return move === "left_hook" ? "left" : move === "right_hook" ? "right" : null;
}

export function scrapHookLabel(side: ScrapHookSide): string {
  return SCRAP_MOVES[side === "left" ? "left_hook" : "right_hook"].hudLabel;
}

export function scrapMove(kind: ScrapMoveKind): ScrapMoveSpec {
  return SCRAP_MOVES[kind];
}

export function scrapMoveInRange(kind: ScrapMoveKind, distanceM: number): boolean {
  if (!Number.isFinite(distanceM)) return false;
  const move = scrapMove(kind);
  return distanceM >= move.minRangeM && distanceM <= move.maxRangeM;
}

export function scrapMoveContactDamage(totalDamage: number, kind: ScrapMoveKind): number[] {
  const total = Math.max(0, totalDamage);
  const contacts = scrapMove(kind).contacts;
  if (!contacts.length) return [];
  let assigned = 0;
  return contacts.map((contact, index) => {
    if (index === contacts.length - 1) return Math.max(0, total - assigned);
    const value = total * Math.max(0, contact.share);
    assigned += value;
    return value;
  });
}
