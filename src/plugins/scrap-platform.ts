import { getExplorerInformation } from '~system/Runtime'

let touch = false
let asked = false
let known = false

async function loadPlatform(): Promise<void> {
  try {
    const info = await getExplorerInformation({})
    const platform = (info?.platform ?? '').toLowerCase()
    touch = ['mobile', 'android', 'ios', 'vr'].includes(platform)
    console.log(`[scrap] explorer platform "${platform}" — ${touch ? 'touch' : 'keyboard'} controls`)
  } catch (err) {
    console.log(`[scrap] platform probe failed, assuming keyboard: ${String(err)}`)
    touch = false
  }
  known = true
}

export function scrapTouchControls(): boolean {
  if (!asked) {
    asked = true
    void loadPlatform()
  }
  return touch
}

export function scrapPlatformKnown(): boolean {
  scrapTouchControls()
  return known
}

export function setScrapTouchControls(value: boolean): void {
  asked = true
  known = true
  touch = value
}
