import type { GameState } from '@/types'
import { dungeonProgress, getRoomById } from '@/engine/dungeon'

interface Props {
  state: GameState
}

export default function HUD({ state }: Props) {
  const { player, dungeon } = state
  if (!dungeon) return null

  const room = getRoomById(dungeon, player.currentRoomId)
  const progress = dungeonProgress(dungeon)
  const hpPct = (player.stats.hp / player.stats.maxHp) * 100
  const xpPct = (player.stats.xp / player.stats.xpToNextLevel) * 100

  return (
    <div style={styles.hud}>
      {/* Repo info */}
      <div style={styles.repoBar}>
        <span style={styles.repoName}>🔱 {dungeon.repoMeta.owner}/{dungeon.repoMeta.name}</span>
        <span style={styles.repoBadge}>⭐ {dungeon.repoMeta.stars}</span>
        <span style={styles.repoBadge}>🍴 {dungeon.repoMeta.forks}</span>
        <span style={styles.repoBadge}>🐛 {dungeon.repoMeta.openIssues} open</span>
      </div>

      {/* Player stats row */}
      <div style={styles.statsRow}>
        {/* HP */}
        <div style={styles.statBlock}>
          <label style={styles.label}>HP</label>
          <div style={styles.barTrack}>
            <div style={{ ...styles.barFill, width: `${hpPct}%`, background: hpPct > 50 ? '#00ff88' : hpPct > 25 ? '#ffd60a' : '#ff006e' }} />
          </div>
          <span style={styles.statNum}>{player.stats.hp}/{player.stats.maxHp}</span>
        </div>

        {/* XP */}
        <div style={styles.statBlock}>
          <label style={styles.label}>XP  Lv.{player.stats.level}</label>
          <div style={styles.barTrack}>
            <div style={{ ...styles.barFill, width: `${xpPct}%`, background: '#c77dff' }} />
          </div>
          <span style={styles.statNum}>{player.stats.xp}/{player.stats.xpToNextLevel}</span>
        </div>

        {/* ATK */}
        <div style={styles.miniStat}>⚔️ <b>{player.stats.attack}</b></div>
        <div style={styles.miniStat}>🛡️ <b>{player.stats.defense}</b></div>
        <div style={styles.miniStat}>🎒 <b>{player.inventory.length}</b></div>
      </div>

      {/* Dungeon progress */}
      <div style={styles.progressRow}>
        <span style={styles.label}>Dungeon Progress</span>
        <div style={styles.barTrack}>
          <div style={{ ...styles.barFill, width: `${progress}%`, background: '#f72585' }} />
        </div>
        <span style={styles.statNum}>{progress}%</span>
      </div>

      {/* Current room */}
      {room && (
        <div style={styles.roomInfo}>
          <span style={styles.roomTag}>{room.type.toUpperCase()}</span>
          <span style={styles.roomCommit}>
            {room.sourceCommit ? `💬 ${room.sourceCommit.message}` : 'Entrance'}
          </span>
          <span style={styles.roomAuthor}>
            {room.sourceCommit ? `by ${room.sourceCommit.author}` : ''}
          </span>
        </div>
      )}

      {/* Controls hint */}
      <div style={styles.controls}>WASD/↑↓←→ Move &nbsp;|&nbsp; Space Attack &nbsp;|&nbsp; Click entity to inspect</div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  hud: {
    background: '#0d0117ee',
    border: '1px solid #3d1a6e',
    borderRadius: 6,
    padding: '8px 12px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    fontFamily: '"Courier New", monospace',
    color: '#e0d6f7',
    fontSize: 12,
    minWidth: 300,
  },
  repoBar: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  repoName: { color: '#c77dff', fontWeight: 'bold', fontSize: 13 },
  repoBadge: { background: '#1a0a2e', padding: '1px 6px', borderRadius: 10, fontSize: 11 },
  statsRow: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
  statBlock: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 100 },
  label: { fontSize: 10, color: '#8b6fbf', letterSpacing: '0.05em' },
  barTrack: { width: '100%', height: 6, background: '#1a0a2e', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, transition: 'width 0.2s ease' },
  statNum: { fontSize: 10, color: '#c77dff' },
  miniStat: { fontSize: 13, padding: '2px 6px', background: '#1a0a2e', borderRadius: 4 },
  progressRow: { display: 'flex', gap: 6, alignItems: 'center' },
  roomInfo: { display: 'flex', gap: 8, alignItems: 'center', background: '#1a0a2e', padding: '4px 8px', borderRadius: 4 },
  roomTag: { background: '#3d1a6e', padding: '1px 6px', borderRadius: 10, fontSize: 10, color: '#f72585', fontWeight: 'bold' },
  roomCommit: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11 },
  roomAuthor: { color: '#8b6fbf', fontSize: 10 },
  controls: { fontSize: 10, color: '#5b4080', textAlign: 'center', borderTop: '1px solid #3d1a6e', paddingTop: 4 },
}
