export const SCRAP_RESULT_KO_MS = 1100;
export const SCRAP_RESULT_PUNCH_MS = 180;
export const SCRAP_RESULT_STAMP_MS = 1050;
export const SCRAP_RESULT_PROCEED_MS = 5500;

export interface ScrapResultBanner {
  headline: string;
  kicker: string;
  detail: string;
  punch: number;
  flash: number;
  won: boolean;
  canProceed: boolean;
}

function clamp01(n: number): number {
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

export function scrapResultBanner(input: {
  won: boolean;
  ageMs: number;
  detail: string;
  kicker?: string;
}): ScrapResultBanner {
  const age = Math.max(0, input.ageMs);
  const punch = clamp01(age / SCRAP_RESULT_PUNCH_MS);
  const flash = clamp01(1 - age / 420);
  const stamped = age >= SCRAP_RESULT_STAMP_MS;
  return {
    headline: stamped ? input.detail || (input.won ? "HE STAYS DOWN" : "YOU WENT DOWN") : "",
    kicker: stamped ? input.kicker ?? "" : "",
    detail: "",
    punch,
    flash,
    won: input.won,
    canProceed: age >= SCRAP_RESULT_PROCEED_MS,
  };
}
