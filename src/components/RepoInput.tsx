import { C, FONT } from '@/theme'
import Atmosphere from './Atmosphere'

interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  onDemo: () => void
  loading: boolean
  error: string | null
  loadingMsg?: string
}

const EXAMPLES = ['expressjs/express', 'pallets/flask', 'eketeUg/forkhell']

export default function RepoInput({ value, onChange, onSubmit, onDemo, loading, error, loadingMsg }: Props) {
  return (
    <div style={styles.screen}>
      <Atmosphere sigil />

      <div style={styles.wrapper}>
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={108} height={108} style={styles.emblem} />
        <div style={styles.kicker} className="fh-flicker">✝ abandon all hope ✝</div>
        <h1 className="fh-blood-title" style={styles.logo}>FORKHELL</h1>
        <div style={styles.tagline}>
          See how any repo <span style={styles.red}>really</span> works. Find the bugs that <span style={styles.red}>haunt</span> it.
          <br />Bind each one to a Kiro spec, and send it back to the grave.
        </div>

        <div className="fh-panel" style={styles.panel}>
          <label style={styles.label} htmlFor="fh-repo">Speak the name of the cursed repository</label>
          <input
            id="fh-repo"
            className="fh-input"
            style={styles.input}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
            placeholder="owner/repo …if you dare"
            disabled={loading}
            spellCheck={false}
            autoFocus
          />
          <button className="fh-btn-blood" style={styles.btn} onClick={onSubmit} disabled={loading || !value.trim()}>
            {loading ? <span className="fh-heartbeat" style={{ display: 'inline-block' }}>Summoning…</span> : 'Open the crypt'}
          </button>
          {loading && loadingMsg && <div style={styles.progress}>{loadingMsg}</div>}

          {!loading && (
            <div style={styles.examples}>
              try:{' '}
              {EXAMPLES.map((ex) => (
                <button key={ex} style={styles.example} onClick={() => onChange(ex)}>{ex}</button>
              ))}
            </div>
          )}

          {error && <div style={styles.error}>☠ The ritual failed: {error}</div>}
        </div>

        <button className="fh-btn-ghost" onClick={onDemo} disabled={loading}>
          Just play the demo dungeon
        </button>

        <div style={styles.footnote}>
          Public GitHub repos · no sign-in · read-only · CLI: <code>npx github:eketeUg/forkhell</code>
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  screen: {
    position: 'relative',
    width: '100%',
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: C.void,
    overflow: 'hidden',
  },
  wrapper: {
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 18,
    padding: 40,
    color: C.bone,
    maxWidth: 620,
    width: '100%',
    textAlign: 'center',
    animation: 'fadein 2.5s ease-out',
  },
  emblem: { marginBottom: -6, filter: 'drop-shadow(0 0 18px #8a0000)' },
  kicker: { fontFamily: FONT.horror, color: C.dust, fontSize: 18, letterSpacing: '0.4em', textTransform: 'uppercase' },
  logo: { fontSize: 'clamp(40px, 9vw, 84px)', lineHeight: 1.1, margin: '0 0 4px' },
  tagline: { fontFamily: FONT.body, fontSize: 16, color: C.parchment, lineHeight: 1.6 },
  red: { color: C.wound, textShadow: `0 0 8px ${C.blood}` },
  panel: { width: '100%', padding: '26px 24px 22px', display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 },
  label: { fontFamily: FONT.horror, fontSize: 20, color: C.bone, letterSpacing: '0.08em' },
  input: { width: '100%', textAlign: 'center' },
  btn: { width: '100%' },
  progress: { fontFamily: FONT.body, fontSize: 14, color: C.parchment },
  examples: { fontFamily: FONT.body, fontSize: 13, color: C.dust },
  example: { fontFamily: FONT.body, fontSize: 13, letterSpacing: 0, background: 'transparent', border: 'none', color: C.parchment, textDecoration: 'underline', textDecorationColor: C.blood, margin: '0 4px', padding: 0 },
  error: { fontFamily: FONT.body, color: C.wound, fontSize: 14, textShadow: `0 0 6px ${C.blood}` },
  footnote: { fontFamily: FONT.body, fontSize: 12, color: C.dust, marginTop: 6 },
}
