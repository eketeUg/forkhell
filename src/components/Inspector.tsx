import type { Monster, Loot } from '@/types'

interface Props {
  entity: Monster | Loot | null
  onClose: () => void
}

function isMonster(e: Monster | Loot): e is Monster {
  return 'sourceIssue' in e
}

export default function Inspector({ entity, onClose }: Props) {
  if (!entity) return null

  const isM = isMonster(entity)

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.panel} onClick={(e) => e.stopPropagation()}>
        <button style={styles.close} onClick={onClose}>✕</button>

        <div style={styles.sprite}>{entity.sprite}</div>
        <h2 style={styles.title}>{entity.name}</h2>

        {isM ? (
          <>
            <div style={styles.badge(entity.tier === 'boss' ? '#ff006e' : entity.tier === 'demon' ? '#c77dff' : '#ff6b35')}>
              {entity.tier.toUpperCase()} · {entity.defeated ? '☠️ Defeated' : `❤️ ${entity.hp}/${entity.maxHp} HP`}
            </div>
            <div style={styles.section}>
              <div style={styles.label}>📋 GitHub Issue #{entity.sourceIssue.number}</div>
              <div style={styles.value}>{entity.sourceIssue.title}</div>
              <div style={styles.meta}>
                Labels: {entity.sourceIssue.labels.join(', ') || 'none'} &nbsp;·&nbsp;
                Opened: {new Date(entity.sourceIssue.createdAt).toLocaleDateString()}
              </div>
              <a href={entity.sourceIssue.url} target="_blank" rel="noreferrer" style={styles.link}>
                → View on GitHub
              </a>
            </div>
            <div style={styles.tip}>
              ⚔️ Get within range and press <kbd style={styles.kbd}>Space</kbd> to slay this demon.
            </div>
          </>
        ) : (
          <>
            <div style={styles.badge('#06d6a0')}>
              {(entity as Loot).tier.toUpperCase()} LOOT · {(entity as Loot).collected ? '✅ Collected' : `+${(entity as Loot).value} value`}
            </div>
            <div style={styles.section}>
              <div style={styles.label}>🔀 Merged PR #{(entity as Loot).sourcePR.number}</div>
              <div style={styles.value}>{(entity as Loot).sourcePR.title}</div>
              <div style={styles.meta}>
                Merged: {(entity as Loot).sourcePR.mergedAt
                  ? new Date((entity as Loot).sourcePR.mergedAt!).toLocaleDateString()
                  : '—'}
              </div>
              <a href={(entity as Loot).sourcePR.url} target="_blank" rel="noreferrer" style={styles.link}>
                → View on GitHub
              </a>
            </div>
            <div style={styles.tip}>
              🧲 Walk over this loot to collect it automatically.
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, any> = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    background: '#00000088',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  panel: {
    background: '#0d0117',
    border: '2px solid #3d1a6e',
    borderRadius: 8,
    padding: 24,
    maxWidth: 380,
    width: '90%',
    fontFamily: '"Courier New", monospace',
    color: '#e0d6f7',
    position: 'relative' as const,
    boxShadow: '0 0 60px #7b2ff755',
  },
  close: {
    position: 'absolute' as const,
    top: 10,
    right: 12,
    background: 'none',
    border: 'none',
    color: '#8b6fbf',
    fontSize: 18,
    cursor: 'pointer',
  },
  sprite: { fontSize: 48, textAlign: 'center' as const, margin: '8px 0' },
  title: { textAlign: 'center' as const, fontSize: 16, margin: '0 0 8px', color: '#c77dff' },
  badge: (color: string): React.CSSProperties => ({
    textAlign: 'center',
    fontSize: 11,
    color,
    border: `1px solid ${color}`,
    borderRadius: 20,
    padding: '2px 10px',
    marginBottom: 12,
  }),
  section: { background: '#1a0a2e', padding: '10px 12px', borderRadius: 6, marginBottom: 12 },
  label: { fontSize: 10, color: '#8b6fbf', marginBottom: 4 },
  value: { fontSize: 13, marginBottom: 6, lineHeight: 1.4 },
  meta: { fontSize: 10, color: '#8b6fbf', marginBottom: 6 },
  link: { fontSize: 11, color: '#c77dff' },
  tip: { fontSize: 11, color: '#5b4080', textAlign: 'center' as const },
  kbd: {
    background: '#3d1a6e',
    padding: '1px 5px',
    borderRadius: 3,
    fontSize: 11,
    fontFamily: 'monospace',
  },
}
