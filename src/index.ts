import { setScrapKoGround } from '@shared/scrap-ko-ground'
import { initActionKeys } from './action-keys'
import { buildArena } from './arena'
import { createBoss } from './boss'
import { startBout } from './bout'
import { createCrowd } from './crowd'
import { PLOT_M } from './layout'
import { mountUi } from './ui'
import { startQueue } from './queue'
import { startSpectating } from './spectate'
import { startFightNightSound } from './fight-night-sound'
import { startSideScraps } from './side-scrap'
import { startNightDrive } from './night-drive'
import { startRingGuard } from './ring-guard'
import { startAudience } from './audience'
import { startFighterProxy } from './fighter-proxy'

export function main(): void {
  initActionKeys()
  setScrapKoGround({ solids: [], sceneMin: 1, sceneMax: PLOT_M - 1 })
  buildArena()
  createCrowd()
  startFightNightSound()
  createBoss()
  startQueue()
  startRingGuard()
  startSpectating()
  startSideScraps()
  startAudience()
  startFighterProxy()
  startBout()
  startNightDrive()
  mountUi()
}
