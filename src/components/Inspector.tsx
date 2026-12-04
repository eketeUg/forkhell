import type { Monster, Loot } from '@/types'
import { C, FONT } from '@/theme'

interface Props {
  entity: Monster | Loot | null
  onClose: () => void
  /** When set, monsters get a button that opens their issue as a Kiro spec in the atlas. */
  onSpec?: (issueNumber: number) => void
}

function isMonster(e: Monster | Loot): e is Monster {
  return 'sourceIssue' in e
}

const TIER_LORE: Record<string, string> = {
  goblin: 'A lesser pest. It skitters in the dark.',
  orc: 'A hulking brute, born of unmet wishes.',
  demon: 'A crash-born horror. It hungers for uptime.',
  boss: 'An ancient evil. The whole repo bleeds for it.',
  potion: 'A vial of something warm and red.',
  weapon: 'Forged in the fires of a refactor.',
  shield: 'Hammered from a hard-won patch.',
  artifact: 'It hums with the power of a new feature.',
}

export default function Inspector({ entity, onClose, onSpec }: Props) {
  if (!entity) return null
  const isM = isMonster(entity)
  const tier = entity.tier

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div className="fh-panel" style={styles.panel} onClick={(e) => e.stopPropagation()}>
        <button style={styles.close} onClick={onClose} aria-label="Close">✕</button>

        <div style={styles.header}>{isM ? 'Bestiary' : 'Relic'}</div>
        <div style={{ ...styles.sprite, filter: isM ? 'saturate(1.6) contrast(1.3) brightness(.8) drop-shadow(0 0 16px #ff0010)' : 'drop-shadow(0 0 14px #ffaa55)' }}>
          {entity.sprite}
        </div>
        <h2 style={styles.title}>{entity.name}</h2>
        <div style={styles.lore}>{TIER_LORE[tier]}</div>

        {isM ? (
          <>
            <div style={styles.badge}>
              {tier} · {entity.defeated ? 'slain' : `${entity.hp}/${entity.maxHp} blood`} · bites for {entity.attack}
            </div>
            <div style={styles.section}>
              <div style={styles.label}>Born from issue #{entity.sourceIssue.number}</div>
              <div style={styles.value}>{entity.sourceIssue.title}</div>
              <div style={styles.meta}>
                Marks: {entity.sourceIssue.labels.join(', ') || 'none'} · Spawned {new Date(entity.sourceIssue.createdAt).toLocaleDateString()}
              </div>
              <a href={entity.sourceIssue.url} target="_blank" rel="noreferrer" style={styles.link}>
                Read the curse on GitHub →
              </a>
            </div>
            {onSpec && (
              <button className="fh-btn-blood" style={{ fontSize: 17, width: '100%', marginBottom: 10 }} onClick={() => onSpec(entity.sourceIssue.number)}>
                Bind it to a Kiro spec
              </button>
            )}
            <div style={styles.tip}>Get close and press <kbd>Space</kbd> to strike.</div>
          </>
        ) : (
          <>
            <div style={{ ...styles.badge, color: C.ember, borderColor: '#7a3a10' }}>
              {tier} · {(entity as Loot).collected ? 'claimed' : 'unclaimed'}
            </div>
            <div style={styles.section}>
              <div style={styles.label}>Forged from merged PR #{(entity as Loot).sourcePR.number}</div>
              <div style={styles.value}>{(entity as Loot).sourcePR.title}</div>
              <div style={styles.meta}>
                Merged {(entity as Loot).sourcePR.mergedAt ? new Date((entity as Loot).sourcePR.mergedAt!).toLocaleDateString() : '—'}
              </div>
              <a href={(entity as Loot).sourcePR.url} target="_blank" rel="noreferrer" style={styles.link}>
                See it on GitHub →
              </a>
            </div>
            <div style={styles.tip}>Walk over it to claim its power.</div>
          </>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'radial-gradient(ellipse at center, #1a0000cc 0%, #000000ee 70%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    animation: 'fadein .25s ease-out',
  },
  panel: { padding: '22px 26px 20px', maxWidth: 420, width: '92%', color: C.bone, fontFamily: FONT.body, textAlign: 'center' },
  close: { position: 'absolute', top: 8, right: 12, background: 'none', border: 'none', color: C.dust, fontSize: 18, fontFamily: FONT.body },
  header: { fontFamily: FONT.horror, fontSize: 14, letterSpacing: '0.5em', color: C.dust, textTransform: 'uppercase' },
  sprite: { fontSize: 64, margin: '6px 0 2px' },
  title: { fontFamily: FONT.horror, fontSize: 28, margin: 0, color: C.fresh, textShadow: `0 0 10px ${C.blood}, 2px 2px 0 #000` },
  lore: { fontStyle: 'italic', color: C.parchment, fontSize: 13, margin: '4px 0 12px' },
  badge: {
    display: 'inline-block',
    fontFamily: FONT.horror,
    fontSize: 15,
    letterSpacing: '0.1em',
    color: C.wound,
    border: '1px solid #5a0a0a',
    padding: '2px 12px',
    marginBottom: 12,
    textTransform: 'uppercase',
  },
  section: { background: '#0a0203', border: '1px solid #2a0a0a', padding: '10px 14px', marginBottom: 12, textAlign: 'left', boxShadow: 'inset 0 0 20px #000' },
  label: { fontSize: 11, color: C.dust, marginBottom: 4, letterSpacing: '0.08em', textTransform: 'uppercase' },
  value: { fontSize: 15, marginBottom: 6, lineHeight: 1.4, color: C.bone },
  meta: { fontSize: 11, color: C.dust, marginBottom: 6 },
  link: { fontSize: 13 },
  tip: { fontSize: 12, color: C.dust },
}
