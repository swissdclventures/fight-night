export interface ZoneLogoAsset {
  src: string;
}

export function normalizeZoneLogoAsset(input: unknown): ZoneLogoAsset | undefined {
  if (!input || typeof input !== "object") return undefined;
  const src = (input as { src?: unknown }).src;
  return typeof src === "string" && src ? { src } : undefined;
}
