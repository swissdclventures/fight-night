import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { FightLabel as Label } from './fight-label'
import { leaderboardPage, LEADERBOARD_PAGE_SIZE, levelTime, loadLeaderboard, playerIsRanked } from './leaderboard'
import { BLOOD, BONE, BONE_DIM, buttonBg } from './ui-kit'

const wash = Color4.create(.05, 0, 0, .93)
const BOARD_TALL_PX = 640
const rule = Color4.create(BONE.r, BONE.g, BONE.b, .16)

function action(text: string, onPress: () => void, width = 104) {
  return (
    <UiEntity uiTransform={{ width, height: 40, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
      uiBackground={buttonBg()} onMouseDown={onPress}>
      <Label value={text} color={BONE} fontSize={18} uiTransform={{ pointerFilter: 'none' }} />
    </UiEntity>
  )
}

export function leaderboardPanel(close: () => void) {
  const board = leaderboardPage()
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const width = Math.min(560, (canvas?.width || 960) - 32)
  const short = (canvas?.height || 720) < BOARD_TALL_PX
  const compact = width < 390 || short
  const rowHeight = short ? 32 : compact ? 46 : 56
  const rankWidth = compact ? 40 : 56
  const levelWidth = compact ? 56 : 84
  const timeWidth = compact ? 70 : 96
  const nameWidth = width - rankWidth - levelWidth - timeWidth
  const message = board.state === 'loading' ? 'LOADING…'
    : board.state === 'unavailable' ? 'LEADERBOARD UNAVAILABLE'
    : !board.rows.length ? 'NOBODY HAS BEATEN HIM YET' : ''
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%',
      alignItems: 'center', justifyContent: short ? 'flex-start' : 'center', padding: { top: short ? 8 : 0 }, pointerFilter: 'block' }}
      uiBackground={{ color: wash }}>
      <UiEntity uiTransform={{ width, flexDirection: 'column', pointerFilter: 'block' }}>
        <UiEntity uiTransform={{ width, height: short ? 44 : compact ? 54 : 76, flexDirection: 'row', alignItems: 'center',
          justifyContent: 'space-between', pointerFilter: 'none' }}>
          <Label value="LEADERBOARD" color={BONE} fontSize={short ? 32 : compact ? 40 : 64} textAlign="middle-left"
            uiTransform={{ width: width - 116, height: short ? 44 : compact ? 54 : 76 }} />
          {action('CLOSE', close)}
        </UiEntity>
        <Label value="HIGHEST LEVEL BEATEN · THEN THE FASTEST WIN" color={BLOOD} fontSize={compact ? 15 : 20} textAlign="middle-left"
          uiTransform={{ width, height: short ? 20 : 30, margin: { bottom: short ? 4 : 10 } }} />
        {message ? <Label value={message} color={BONE_DIM} fontSize={22} textAlign="middle-left" uiTransform={{ width, height: 56 }} /> : null}
        {board.rows.length > 0 && (
          <UiEntity uiTransform={{ width, height: 26, flexDirection: 'row', alignItems: 'center', pointerFilter: 'none' }}>
            <Label value="#" color={BONE_DIM} fontSize={15} textAlign="middle-left" uiTransform={{ width: rankWidth, height: 26 }} />
            <Label value="FIGHTER" color={BONE_DIM} fontSize={15} textAlign="middle-left" uiTransform={{ width: nameWidth, height: 26 }} />
            <Label value="LEVEL" color={BONE_DIM} fontSize={15} textAlign="middle-center" uiTransform={{ width: levelWidth, height: 26 }} />
            <Label value="TIME" color={BONE_DIM} fontSize={15} textAlign="middle-right" uiTransform={{ width: timeWidth, height: 26 }} />
          </UiEntity>
        )}
        {board.rows.map((row, index) => (
          <UiEntity key={board.page * LEADERBOARD_PAGE_SIZE + index} uiTransform={{ width, flexDirection: 'column', pointerFilter: 'none' }}>
            <UiEntity uiTransform={{ width, height: 1, pointerFilter: 'none' }} uiBackground={{ color: rule }} />
            <UiEntity uiTransform={{ width, height: rowHeight, flexDirection: 'row', alignItems: 'center', pointerFilter: 'none' }}>
              <Label value={String(board.page * LEADERBOARD_PAGE_SIZE + index + 1)} color={BLOOD} fontSize={compact ? 26 : 36}
                textAlign="middle-left" uiTransform={{ width: rankWidth, height: rowHeight }} />
              <UiEntity uiTransform={{ width: nameWidth, height: rowHeight, flexDirection: 'column', justifyContent: 'center', pointerFilter: 'none' }}>
                <Label value={row.name.toUpperCase()} color={BONE} fontSize={compact ? 19 : 24} textAlign="middle-left" textWrap="nowrap"
                  uiTransform={{ width: nameWidth, height: short ? 24 : 28, overflow: 'hidden' }} />
                {short ? null : <Label value={row.wallet} color={BONE_DIM} fontSize={12} textAlign="middle-left" uiTransform={{ width: nameWidth, height: 16 }} />}
              </UiEntity>
              <Label value={String(row.level)} color={BLOOD} fontSize={compact ? 30 : 40} textAlign="middle-center"
                uiTransform={{ width: levelWidth, height: rowHeight }} />
              <Label value={levelTime(row.ms)} color={BONE} fontSize={compact ? 20 : 26} textAlign="middle-right"
                uiTransform={{ width: timeWidth, height: rowHeight }} />
            </UiEntity>
          </UiEntity>
        ))}
        {(board.page > 0 || board.hasNext || board.state === 'unavailable') && (
          <UiEntity uiTransform={{ width, flexDirection: 'row', justifyContent: 'space-between', margin: { top: short ? 6 : 14 }, pointerFilter: 'none' }}>
            <UiEntity uiTransform={{ width: 104, pointerFilter: 'none' }}>
              {board.page > 0 && action('PREVIOUS', () => loadLeaderboard(board.page - 1))}
            </UiEntity>
            {board.state === 'unavailable' ? action('RETRY', () => loadLeaderboard(board.page))
              : board.hasNext && action('NEXT', () => loadLeaderboard(board.page + 1))}
          </UiEntity>
        )}
        {!playerIsRanked() && (
          <Label value="PLAYING AS GUEST · SIGN IN WITH A WALLET TO BE RANKED" color={BONE_DIM} fontSize={compact ? 13 : 15}
            textAlign="middle-center" uiTransform={{ width, height: short ? 20 : 30, margin: { top: short ? 4 : 12 } }} />
        )}
      </UiEntity>
    </UiEntity>
  )
}
