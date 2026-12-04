import type { GameState } from '@/types'
import { dungeonProgress, getRoomById } from '@/engine/dungeon'
import { C, FONT } from '@/theme'

interface Props {
  state: GameState
}

const ROOM_NAME: Record<string, string> = {
  entrance: 'The Threshold',
  corridor: 'Bone Corridor',
  chamber: 'Flesh Chamber',
  exit: 'The Weeping Gate',
  boss: 'Lair of the Beast',
}

function Bar({ pct, fill, glow, low }: { pct: number; fill: string; glow: string; low?: boolean }) {
  return (
    <div style={{ ...styles.track, animation: low ? 'pulse 0.6s ease-in-out infinite' : undefined }}>
      <div style={{ ...styles.fill, width: `${Math.max(0, Math.min(100, pct))}%`, background: fill, boxShadow: `0 0 10px ${glow}` }} />
      <div style={styles.shine} />
    </div>
  )
}

export default function HUD({ state }: Props) {
  const { player, dungeon } = state
  if (!dungeon) return null

  const room = getRoomById(dungeon, player.currentRoomId)
  const roomIdx = dungeon.rooms.findIndex((r) => r.id === player.currentRoomId)
  const progress = dungeonProgress(dungeon)
  const hpPct = (player.stats.hp / player.stats.maxHp) * 100
  const xpPct = (player.stats.xp / player.stats.xpToNextLevel) * 100
  const low = hpPct <= 30

  return (
    <div className="fh-panel" style={styles.hud}>
      {/* Left: the cursed repo */}
      <div style={styles.col}>
        <div style={styles.repoName}>{dungeon.repoMeta.owner}/{dungeon.repoMeta.name}</div>
        <div style={styles.badges}>
          <span>★ {dungeon.repoMeta.stars}</span>
          <span>⑂ {dungeon.repoMeta.forks}</span>
          <span style={{ color: C.wound }}>☠ {dungeon.repoMeta.openIssues} demons</span>
        </div>
      </div>

      {/* Middle: vitals */}
      <div style={{ ...styles.col, flex: 2, minWidth: 260 }}>
        <div style={styles.vital}>
          <span style={{ ...styles.label, color: low ? C.wound : C.bone }}>Blood</span>
          <Bar pct={hpPct} fill="linear-gradient(180deg, #e0242b, #7a0008)" glow="#ff1e2d" low={low} />
          <span style={styles.num}>{player.stats.hp}/{player.stats.maxHp}</span>
        </div>
        <div style={styles.vital}>
          <span style={styles.label}>Souls</span>
          <Bar pct={xpPct} fill="linear-gradient(180deg, #a6b8ff, #3a3a8a)" glow="#6a7aff" />
          <span style={styles.num}>Lv {player.stats.level}</span>
        </div>
        <div style={styles.vital}>
          <span style={styles.label}>Depth</span>
          <Bar pct={progress} fill="linear-gradient(180deg, #ff8a3a, #7a2a00)" glow="#ff7a1a" />
          <span style={styles.num}>{progress}%</span>
        </div>
      </div>

      {/* Right: power */}
      <div style={{ ...styles.col, alignItems: 'flex-end' }}>
        <div style={styles.power}>
          <span title="Attack">🗡 {player.stats.attack}</span>
          <span title="Defense">🛡 {player.stats.defense}</span>
          <span title="Relics">⚱ {player.inventory.length}</span>
        </div>
        <div style={styles.controls}>
          <kbd>WASD</kbd> move · <kbd>Space</kbd> strike · click to inspect
        </div>
      </div>

      {/* Bottom: the current crypt, its commit carved like an epitaph */}
      {room && (
        <div style={styles.epitaph}>
          <span style={styles.roomTag}>
            {ROOM_NAME[room.type] ?? room.type} · {roomIdx + 1}/{dungeon.rooms.length}
          </span>
          <span style={styles.commit}>
            “{room.sourceCommit ? room.sourceCommit.message.split('\n')[0] : 'Here it begins'}”
          </span>
          {room.sourceCommit && <span style={styles.author}>— {room.sourceCommit.author}</span>}
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  hud: {
    zIndex: 2,
    padding: '10px 18px 8px',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px 22px',
    alignItems: 'center',
    fontFamily: FONT.body,
    color: C.bone,
    fontSize: 13,
  },
  col: { display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 160 },
  repoName: { fontFamily: FONT.horror, fontSize: 24, color: C.fresh, textShadow: `0 0 10px ${C.blood}, 2px 2px 0 #000`, letterSpacing: '0.04em', lineHeight: 1 },
  badges: { display: 'flex', gap: 12, color: C.dust, fontSize: 12 },
  vital: { display: 'grid', gridTemplateColumns: '58px 1fr 54px', alignItems: 'center', gap: 8 },
  label: { fontFamily: FONT.horror, fontSize: 16, letterSpacing: '0.12em', color: C.bone },
  num: { fontSize: 12, color: C.parchment, textAlign: 'right' },
  track: { position: 'relative', height: 10, background: '#050000', border: '1px solid #3a1010', borderRadius: 1, overflow: 'hidden', boxShadow: 'inset 0 0 6px #000' },
  fill: { height: '100%', transition: 'width 0.25s ease' },
  shine: { position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #ffffff22 0%, transparent 45%)' },
  power: { display: 'flex', gap: 14, fontSize: 18, fontFamily: FONT.horror, letterSpacing: '0.06em' },
  controls: { fontSize: 11, color: C.shadow },
  epitaph: {
    flexBasis: '100%',
    display: 'flex',
    alignItems: 'baseline',
    gap: 12,
    borderTop: '1px solid #2a0a0a',
    paddingTop: 6,
    overflow: 'hidden',
  },
  roomTag: { fontFamily: FONT.horror, fontSize: 16, color: C.wound, letterSpacing: '0.1em', whiteSpace: 'nowrap' },
  commit: { flex: 1, color: C.parchment, fontStyle: 'italic', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  author: { color: C.dust, fontSize: 12, whiteSpace: 'nowrap' },
}
