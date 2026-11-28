export const WORLD_CLAPPING_AUDIO_DISABLED = true;
export const WORLD_CROWD_REACTION_AUDIO_DISABLED = true;

export function isClappingAudioEmote(emote: string): boolean {
  const id = emote.trim().toLowerCase();
  if (!id) return false;
  if (id === "clap" || id === "fistpump") return true;
  if (/(?:^|\/|:)(?:clap|clapping|applause)(?:-|$)/.test(id)) return true;
  if (/(?:^|\/|:)fistpump(?:-|$)/.test(id)) return true;
  const file = id.includes("/") ? id.slice(id.lastIndexOf("/") + 1) : id;
  const stem = file.replace(/\.(glb|gltf)$/i, "");
  return stem === "clap" || stem === "fistpump";
}

export function silenceClappingAudioEmote(emote: string): string {
  return WORLD_CLAPPING_AUDIO_DISABLED && isClappingAudioEmote(emote) ? "shrug" : emote;
}

export function worldCrowdReactionAudioEnabled(): boolean {
  return !WORLD_CROWD_REACTION_AUDIO_DISABLED;
}
