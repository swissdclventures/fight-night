import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { leaderboardPage, LEADERBOARD_PAGE_SIZE, loadLeaderboard } from './leaderboard'
import { FIGHT_FONT, panelBg, UI } from './ui-kit'

const backdrop = Color4.create(0, 0, 0, .6)
const panel = Color4.create(.09, .061, .048, .98)
const rowFill = Color4.create(.14, .097, .075, 1)

function action(text: string, onPress: () => void, width = 92) {
  return (
    <UiEntity uiTransform={{ width, height: 40, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
      uiBackground={panelBg(rowFill)} onMouseDown={onPress}>
      <Label value={text} color={UI.text} fontSize={16} uiTransform={{ pointerFilter: 'none' }} />
    </UiEntity>
  )
}

export function leaderboardPanel(close: () => void) {
  const board = leaderboardPage()
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const width = Math.min(484, (canvas?.width || 960) - 32)
  const compact = width < 390
  const innerWidth = width - 32
  const rankWidth = 46
  const countWidth = compact ? 66 : 84
  const nameWidth = innerWidth - rankWidth - countWidth - 12
  const message = board.state === 'loading' ? 'Loading results…'
    : board.state === 'unavailable' ? 'Leaderboard unavailable'
    : !board.rows.length ? 'No wins recorded yet.' : ''
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%',
      alignItems: 'center', justifyContent: 'center', pointerFilter: 'block' }} uiBackground={{ color: backdrop }}>
      <UiEntity uiTransform={{ width, flexDirection: 'column', padding: 16, pointerFilter: 'block' }}
        uiBackground={panelBg(panel)}>
        <UiEntity uiTransform={{ width: innerWidth, minHeight: 44, flexDirection: 'row',
          alignItems: 'center', justifyContent: 'space-between', pointerFilter: 'none' }}>
          <Label value="Leaderboard" color={UI.text} fontSrc={FIGHT_FONT} font="serif" fontSize={compact ? 25 : 34}
            uiTransform={{ width: innerWidth - 82, height: 42, pointerFilter: 'none' }} />
          {action('Close', close, 70)}
        </UiEntity>
        <Label value="Attempts to beat the Landlord for the first time" color={UI.textDim}
          fontSize={compact ? 14 : 16} textWrap="wrap" textAlign="middle-left"
          uiTransform={{ width: innerWidth, height: 34, margin: { bottom: 8 }, pointerFilter: 'none' }} />
        {message && (
          <Label value={message} color={UI.textDim} fontSize={16}
            uiTransform={{ width: innerWidth, height: 48, pointerFilter: 'none' }} />
        )}
        {board.rows.length > 0 && (
          <UiEntity uiTransform={{ width: innerWidth, height: 24, flexDirection: 'row', alignItems: 'center', pointerFilter: 'none' }}>
            <Label value="Rank" color={UI.textDim} fontSize={13} uiTransform={{ width: rankWidth, height: 24 }} />
            <Label value="Player" color={UI.textDim} fontSize={13} textAlign="middle-left"
              uiTransform={{ width: nameWidth, height: 24 }} />
            <Label value="Attempts" color={UI.textDim} fontSize={13} uiTransform={{ width: countWidth, height: 24 }} />
          </UiEntity>
        )}
        {board.rows.map((row, index) => (
          <UiEntity key={board.page * LEADERBOARD_PAGE_SIZE + index}
            uiTransform={{ width: innerWidth, height: 45, flexDirection: 'row', alignItems: 'center',
              margin: { bottom: 4 }, pointerFilter: 'none' }} uiBackground={panelBg(rowFill)}>
            <Label value={String(board.page * LEADERBOARD_PAGE_SIZE + index + 1)} color={UI.warn} fontSize={17}
              uiTransform={{ width: rankWidth, height: 24 }} />
            <UiEntity uiTransform={{ width: nameWidth, height: 41, flexDirection: 'column', justifyContent: 'center' }}>
              <Label value={row.name} color={UI.text} fontSize={16} textAlign="middle-left" textWrap="nowrap"
                uiTransform={{ width: nameWidth, height: 20, overflow: 'hidden' }} />
              <Label value={row.wallet} color={UI.textDim} fontSize={12} textAlign="middle-left"
                uiTransform={{ width: nameWidth, height: 17 }} />
            </UiEntity>
            <Label value={String(row.attempts)} color={UI.text} fontSize={18} uiTransform={{ width: countWidth, height: 24 }} />
          </UiEntity>
        ))}
        {(board.page > 0 || board.hasNext || board.state === 'unavailable') && (
          <UiEntity uiTransform={{ width: innerWidth, flexDirection: 'row', justifyContent: 'space-between',
            margin: { top: 12 }, pointerFilter: 'none' }}>
            <UiEntity uiTransform={{ width: 92 }}>
              {board.page > 0 && action('Previous', () => loadLeaderboard(board.page - 1))}
            </UiEntity>
            {board.state === 'unavailable' ? action('Retry', () => loadLeaderboard(board.page))
              : board.hasNext && action('Next', () => loadLeaderboard(board.page + 1))}
          </UiEntity>
        )}
      </UiEntity>
    </UiEntity>
  )
}
