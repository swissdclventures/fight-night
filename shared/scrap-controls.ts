import { scrapHookSide, type ScrapMoveKind } from "./scrap-moves";

export interface ScrapControlHint {
  caps: readonly string[];
  label: string;
  wide?: boolean;
}

export const SCRAP_DODGE_ENABLED = false;
export const SCRAP_HOOKS_ENABLED = false;

export type ScrapTouchAction = "BLOCK" | "PUNCH" | "HEAVY" | "KICK";
export const SCRAP_TOUCH_ACTIONS: readonly ScrapTouchAction[] = ["BLOCK", "KICK", "HEAVY", "PUNCH"];

export const SCRAP_CONTROL_HINTS: readonly ScrapControlHint[] = [
  { caps: ["CLICK", "F"], label: "PUNCH" },
  { caps: ["SHIFT"], label: "BLOCK" },
  { caps: ["SPACE"], label: "HEAVY" },
  { caps: ["E"], label: "KICK" },
];

export const SCRAP_ARROW_CLUSTER = {
  top: "W",
  bottom: ["A", "S", "D"] as const,
} as const;

export const SCRAP_LEAVE_KEY = "4";
export const SCRAP_DRINK_KEY = "CTRL";
export const SCRAP_BREAKAWAY_HINT: ScrapControlHint = { caps: ["3"], label: "LOOK AROUND" };

export const SCRAP_COMBO_NAME_MS = 900;

export function scrapComboFollowup(move: ScrapMoveKind | null): "punch" | "hook" | null {
  if (!move) return null;
  if (scrapHookSide(move)) return "punch";
  return SCRAP_HOOKS_ENABLED && (move === "jab" || move === "cross") ? "hook" : null;
}

export const SCRAP_LEGEND_FULL_MS = 14000;
export const SCRAP_LEGEND_FADE_MS = 1600;
export const SCRAP_LEGEND_RESTING_ALPHA = 0.75;

export function scrapLegendAlpha(fightMs: number): number {
  if (!(fightMs > 0)) return 1;
  if (fightMs <= SCRAP_LEGEND_FULL_MS) return 1;
  const t = Math.min(1, (fightMs - SCRAP_LEGEND_FULL_MS) / SCRAP_LEGEND_FADE_MS);
  return 1 + (SCRAP_LEGEND_RESTING_ALPHA - 1) * t;
}
