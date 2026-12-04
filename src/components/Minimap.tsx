import type { GameState } from '@/types'
import { isRoomCleared } from '@/engine/dungeon'

const TYPE_ICON: Record<string, string> = {
  entrance: '⛩',
  exit: '🚪',
  boss: '💀',
}

/** Vertical chain of commit rooms: doors lead down the list. */
export default function Minimap({ state }: { state: GameState }) {
  const dungeon = state.dungeon
  if (!dungeon) return null

  return (
    <div style={styles.wrap} aria-label="Dungeon map">
      <div style={styles.title}>MAP</div>
      {dungeon.rooms.map((room, i) => {
        const current = room.id === state.player.currentRoomId
        const cleared = isRoomCleared(room) && room.discovered
        const known = room.discovered
        const border = current ? '#ff1e2d' : cleared ? '#4a6a3a' : known ? '#8a7a66' : '#2b0a0a'
        const msg = room.sourceCommit?.message.split('\n')[0] ?? room.id.slice(0, 7)
        return (
          <div key={room.id}>
            {i > 0 && <div style={{ ...styles.link, background: known ? '#5a0a0a' : '#1a0505' }} />}
            <div
              title={known ? `${room.sourceCommit?.sha.slice(0, 7) ?? ''} ${msg}` : '???'}
              style={{
                ...styles.room,
                borderColor: border,
                background: current ? '#3a0508' : known ? '#160506' : '#080102',
                boxShadow: current ? '0 0 10px #ff1e2d' : 'none',
                animation: current ? 'pulse 1.6s ease-in-out infinite' : undefined,
              }}
            >
              {known ? (TYPE_ICON[room.type] ?? (cleared ? '✓' : '·')) : '?'}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    position: 'fixed',
    top: 150,
    right: 12,
    zIndex: 20,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '6px 8px',
    background: '#080102cc',
    border: '1px solid #5a0a0a',
    borderRadius: 4,
    maxHeight: 'calc(100vh - 160px)',
    overflowY: 'auto',
  },
  title: { fontFamily: '"Creepster", fantasy', fontSize: 15, color: '#c4161c', letterSpacing: '0.2em', marginBottom: 4, textShadow: '0 0 6px #8a0000' },
  room: {
    width: 26,
    height: 22,
    border: '2px solid',
    borderRadius: 3,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 12,
    color: '#d8cbb4',
    cursor: 'help',
  },
  link: { width: 2, height: 8, margin: '0 auto' },
}
