export type SoundChannel = 'music' | 'crowd' | 'voice' | 'effects'

const MUSIC = new Set([
  'sounds/pit/fight-night-bed.mp3', 'sounds/pit/fight-music.mp3', 'sounds/pit/fight-music-frantic.mp3',
  'sounds/pit/victory-music.mp3', 'sounds/pit/victory-fanfare.mp3', 'sounds/pit/drive-away-song.mp3'
])
const VOICE = new Set(['sounds/intro/friend.mp3'])

export function soundChannel(clip: string): SoundChannel {
  const path = clip.trim().toLowerCase()
  if (MUSIC.has(path)) return 'music'
  if (VOICE.has(path)) return 'voice'
  const file = path.slice(path.lastIndexOf('/') + 1)
  if (/^(crowd|lobby|laugh)-/.test(file)) return 'crowd'
  return 'effects'
}
