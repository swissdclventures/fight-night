export const AVATAR_HIDE_PARCEL_M = 16;
export const AVATAR_HIDE_HEIGHT_M = 800;
export const AVATAR_HIDE_FALLBACK_HALF_M = 1024;
export const AVATAR_HIDE_CONNECTED_POLL_S = 2;
export const AVATAR_HIDE_REASSERT_S = 3600;

export type SceneExtent = { minX: number; maxX: number; minZ: number; maxZ: number };

export type AvatarHideRequest = ReadonlySet<string> | "all";

export type AvatarHidePlan = {
  hideAll: boolean;
  hidden: string[];
  excludeIds: string[];
};

export function normalizePlayerId(id: unknown): string {
  return typeof id === "string" ? id.trim().toLowerCase() : "";
}

function parcel(raw: unknown): [number, number] | null {
  if (typeof raw !== "string") return null;
  const [x, y] = raw.split(",").map((part) => Number(part.trim()));
  return Number.isFinite(x) && Number.isFinite(y) ? [x!, y!] : null;
}

export function sceneExtentFromMetadata(json: string | null | undefined, parcelM = AVATAR_HIDE_PARCEL_M): SceneExtent | null {
  if (!json) return null;
  let meta: { scene?: { base?: unknown; parcels?: unknown } };
  try {
    meta = JSON.parse(json);
  } catch {
    return null;
  }
  const base = parcel(meta?.scene?.base);
  const parcels = Array.isArray(meta?.scene?.parcels) ? meta.scene!.parcels.map(parcel) : [];
  if (!base || parcels.length === 0 || parcels.some((p) => p === null)) return null;
  const xs = parcels.map((p) => p![0] - base[0]);
  const zs = parcels.map((p) => p![1] - base[1]);
  return {
    minX: Math.min(...xs) * parcelM,
    maxX: (Math.max(...xs) + 1) * parcelM,
    minZ: Math.min(...zs) * parcelM,
    maxZ: (Math.max(...zs) + 1) * parcelM,
  };
}

export function avatarHideBox(extent: SceneExtent | null): { centre: { x: number; y: number; z: number }; size: { x: number; y: number; z: number } } {
  const e = extent ?? {
    minX: -AVATAR_HIDE_FALLBACK_HALF_M,
    maxX: AVATAR_HIDE_FALLBACK_HALF_M,
    minZ: -AVATAR_HIDE_FALLBACK_HALF_M,
    maxZ: AVATAR_HIDE_FALLBACK_HALF_M,
  };
  return {
    centre: { x: (e.minX + e.maxX) / 2, y: 0, z: (e.minZ + e.maxZ) / 2 },
    size: { x: e.maxX - e.minX, y: AVATAR_HIDE_HEIGHT_M, z: e.maxZ - e.minZ },
  };
}

export function avatarHidePlan(requests: Iterable<AvatarHideRequest>, known: Iterable<string | null | undefined>): AvatarHidePlan | null {
  let hideAll = false;
  const hidden = new Set<string>();
  for (const request of requests) {
    if (request === "all") {
      hideAll = true;
      continue;
    }
    for (const id of request) {
      const normal = normalizePlayerId(id);
      if (normal) hidden.add(normal);
    }
  }
  if (hideAll) return { hideAll: true, hidden: [], excludeIds: [] };
  if (hidden.size === 0) return null;
  const visible = new Set<string>();
  for (const id of known) {
    const raw = typeof id === "string" ? id.trim() : "";
    if (!raw || hidden.has(raw.toLowerCase())) continue;
    visible.add(raw);
    visible.add(raw.toLowerCase());
  }
  return { hideAll: false, hidden: [...hidden].sort(), excludeIds: [...visible].sort() };
}
