interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  onDemo: () => void
  loading: boolean
  error: string | null
}

export default function RepoInput({ value, onChange, onSubmit, onDemo, loading, error }: Props) {
  return (
    <div style={styles.wrapper}>
      <div style={styles.logo}>🔱 ForkHell</div>
      <div style={styles.tagline}>Your repo. Your dungeon. Your demons.</div>

      <div style={styles.inputRow}>
        <input
          style={styles.input}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
          placeholder="owner/repo  or  github.com/owner/repo"
          disabled={loading}
          spellCheck={false}
          autoFocus
        />
        <button style={styles.btn} onClick={onSubmit} disabled={loading || !value.trim()}>
          {loading ? '⏳ Descending…' : '⚔️ Descend'}
        </button>
      </div>

      {error && <div style={styles.error}>⚠️ {error}</div>}

      <div style={styles.or}>or</div>
      <button style={styles.demoBtn} onClick={onDemo} disabled={loading}>
        🎮 Try Demo Dungeon (no GitHub needed)
      </button>

      <div style={styles.footnote}>
        Uses public GitHub API · no auth required · results cached for 10 min
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
    padding: 40,
    fontFamily: '"Courier New", monospace',
    color: '#e0d6f7',
    maxWidth: 540,
    width: '100%',
    margin: '0 auto',
  },
  logo: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#c77dff',
    textShadow: '0 0 40px #7b2ff7',
    letterSpacing: 2,
  },
  tagline: {
    fontSize: 14,
    color: '#8b6fbf',
    marginTop: -8,
    letterSpacing: '0.08em',
  },
  inputRow: {
    display: 'flex',
    gap: 8,
    width: '100%',
  },
  input: {
    flex: 1,
    padding: '10px 14px',
    borderRadius: 6,
    border: '2px solid #3d1a6e',
    background: '#0d0117',
    color: '#e0d6f7',
    fontFamily: '"Courier New", monospace',
    fontSize: 14,
    outline: 'none',
  },
  btn: {
    padding: '10px 18px',
    borderRadius: 6,
    border: 'none',
    background: '#7b2ff7',
    color: '#fff',
    fontFamily: '"Courier New", monospace',
    fontSize: 14,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  error: {
    color: '#ff006e',
    fontSize: 12,
    textAlign: 'center',
  },
  or: {
    color: '#3d1a6e',
    fontSize: 12,
  },
  demoBtn: {
    padding: '8px 20px',
    borderRadius: 20,
    border: '1px solid #3d1a6e',
    background: 'transparent',
    color: '#8b6fbf',
    fontFamily: '"Courier New", monospace',
    fontSize: 13,
    cursor: 'pointer',
  },
  footnote: {
    fontSize: 10,
    color: '#3d1a6e',
    marginTop: 8,
  },
}
