import { useMemo, useState } from 'react'
import type { IssueData, PRData, RepoAnalysis, RepoInfo } from '@/core'
import { buildIssueContext, buildKiroSpec, buildReport, goodFirstIssues, rankIssues, zip } from '@/core'
import { C, FONT } from '@/theme'
import Atmosphere from './Atmosphere'
import ModuleMap from './ModuleMap'

export interface AtlasData {
  repo: RepoInfo
  analysis: RepoAnalysis
  contents: Map<string, string>
  issues: IssueData[]
  prs: PRData[]
}

type Tab = 'overview' | 'map' | 'issues' | 'start'

interface Props {
  data: AtlasData
  initialIssue?: number | null
  onDescend: () => void
  onLeave: () => void
}

const CLI = 'npx github:eketeUg/forkhell'

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function ago(iso: string) {
  const d = (Date.now() - Date.parse(iso)) / 86_400_000
  if (d < 1) return 'today'
  if (d < 60) return `${Math.round(d)} days ago`
  if (d < 730) return `${Math.round(d / 30)} months ago`
  return `${(d / 365).toFixed(1)} years ago`
}

export default function Atlas({ data, initialIssue, onDescend, onLeave }: Props) {
  const { repo, analysis, issues } = data
  const [tab, setTab] = useState<Tab>(() => {
    if (initialIssue) return 'issues'
    const t = new URLSearchParams(window.location.search).get('tab')
    return t === 'map' || t === 'issues' || t === 'start' ? t : 'overview'
  })
  const fileUrl = (p: string) => `${repo.url}/blob/${repo.defaultBranch}/${p}`

  return (
    <div style={{ position: 'relative', minHeight: '100vh', height: '100vh', overflowY: 'auto', background: C.void }}>
      <Atmosphere drips={false} embers fog={0.35} />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1180, margin: '0 auto', padding: '18px 20px 60px' }}>
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
          <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 12px' }} onClick={onLeave}>← Leave</button>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div className="fh-flicker" style={{ fontFamily: FONT.horror, color: C.dust, letterSpacing: '0.4em', fontSize: 13 }}>THE ATLAS OF</div>
            <a href={repo.url} target="_blank" rel="noreferrer" style={{ fontFamily: FONT.horror, fontSize: 34, color: C.fresh, textDecoration: 'none', textShadow: `0 0 12px ${C.blood}, 2px 2px 0 #000` }}>
              {repo.owner}/{repo.name}
            </a>
          </div>
          <button className="fh-btn-blood" onClick={onDescend} title="Play the repo as a horror dungeon">⚔ Descend into the dungeon</button>
        </div>

        {/* tabs */}
        <div role="tablist" style={{ display: 'flex', gap: 4, borderBottom: '1px solid #3a1010', marginBottom: 18 }}>
          {([
            ['overview', 'Overview'],
            ['map', 'Map'],
            ['issues', `Issues (${issues.length})`],
            ['start', 'Start here'],
          ] as Array<[Tab, string]>).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              style={{
                fontFamily: FONT.horror, fontSize: 20, letterSpacing: '0.08em', padding: '6px 16px',
                background: tab === id ? 'linear-gradient(180deg, #3a0508, #120203)' : 'transparent',
                color: tab === id ? C.wound : C.dust, border: '1px solid', borderColor: tab === id ? '#5a0a0a' : 'transparent',
                borderBottom: 'none', transform: 'none',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'overview' && <Overview data={data} fileUrl={fileUrl} />}
        {tab === 'map' && <ModuleMap analysis={analysis} fileUrl={fileUrl} />}
        {tab === 'issues' && <Issues data={data} fileUrl={fileUrl} initial={initialIssue ?? null} />}
        {tab === 'start' && <StartHere data={data} fileUrl={fileUrl} />}
      </div>
    </div>
  )
}

// ─── Overview ─────────────────────────────────────────────────────────────────

function Overview({ data, fileUrl }: { data: AtlasData; fileUrl: (p: string) => string }) {
  const { repo, analysis: a, issues } = data
  const langs = Object.entries(a.languages).sort((x, y) => y[1] - x[1])
  const langTotal = langs.reduce((s, [, n]) => s + n, 0) || 1
  const worst = rankIssues(issues)[0]
  const palette = ['#c4161c', '#ff7a1a', '#b9a58a', '#7a8a2a', '#6a7aff', '#8a0000', '#5a3a32']

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="fh-panel" style={{ padding: 18 }}>
        <div style={{ fontFamily: FONT.body, fontSize: 17, color: C.bone, lineHeight: 1.6 }}>{repo.description || a.readmeSummary || 'No description.'}</div>
        {repo.description && a.readmeSummary && <div style={{ fontFamily: FONT.body, color: C.parchment, fontStyle: 'italic', marginTop: 8 }}>“{a.readmeSummary}”</div>}
        <div style={{ display: 'flex', height: 10, marginTop: 14, border: '1px solid #2a0a0a' }} aria-label="Languages">
          {langs.map(([l, n], i) => <div key={l} title={`${l} ${Math.round((n / langTotal) * 100)}%`} style={{ width: `${(n / langTotal) * 100}%`, background: palette[i % palette.length] }} />)}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6, fontFamily: FONT.body, fontSize: 12, color: C.parchment }}>
          {langs.slice(0, 6).map(([l, n], i) => <span key={l}><span style={{ color: palette[i % palette.length] }}>●</span> {l} {Math.round((n / langTotal) * 100)}%</span>)}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
        <Stat label="Files" value={a.totalFiles} sub={`${a.scannedFiles} code files read`} />
        <Stat label="Modules" value={a.modules.length} sub={`${a.edges.length} links between them`} />
        <Stat label="Tests" value={a.testFiles} sub={a.testFiles ? a.testDirs.slice(0, 2).join(', ') : 'none found'} warn={!a.testFiles} />
        <Stat label="Open issues" value={issues.length} sub={worst ? `worst haunt ${worst.haunt.total}` : 'at peace'} warn={!!worst && worst.haunt.total >= 60} />
        <Stat label="Stars" value={repo.stars} sub={`${repo.forks} forks`} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <Card title="Built with">
          {a.frameworks.length ? a.frameworks.map((f) => <span key={f} style={chip}>{f}</span>) : <span style={{ color: C.dust }}>No framework detected</span>}
          <div style={h}>How to run it</div>
          {Object.entries(a.scripts).filter(([k]) => /^(dev|start|build|test|lint|serve|typecheck)$/.test(k)).map(([k, v]) => (
            <div key={k} style={{ fontSize: 13 }}><code style={code}>npm run {k}</code> <span style={{ color: C.dust }}>{v}</span></div>
          ))}
          {!Object.keys(a.scripts).length && <div style={{ color: C.dust }}>No npm scripts. See the README.</div>}
        </Card>
        <Card title="Where it starts">
          {a.entryPoints.length ? a.entryPoints.map((e) => <div key={e}><a href={fileUrl(e)} target="_blank" rel="noreferrer">{e}</a></div>) : <div style={{ color: C.dust }}>No obvious entry point.</div>}
          <div style={h}>Central files</div>
          {a.hubs.length ? a.hubs.slice(0, 6).map((hb) => (
            <div key={hb.path} style={{ fontSize: 13 }}><a href={fileUrl(hb.path)} target="_blank" rel="noreferrer">{hb.path}</a> <span style={{ color: C.dust }}>used by {hb.importedBy}</span></div>
          )) : <div style={{ color: C.dust }}>No shared files found.</div>}
        </Card>
      </div>

      <Card title="The parts">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: FONT.body, fontSize: 13 }}>
            <thead>
              <tr style={{ color: C.dust, textAlign: 'left' }}>
                {['Module', 'Job', 'Files', 'Lines', 'Uses', 'Used by'].map((t) => <th key={t} style={{ padding: '4px 8px', borderBottom: '1px solid #2a0a0a', fontWeight: 400 }}>{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {a.modules.slice(0, 16).map((m) => (
                <tr key={m.name}>
                  <td style={td}><code style={code}>{m.name}</code></td>
                  <td style={{ ...td, color: C.parchment }}>{m.role}</td>
                  <td style={td}>{m.files}</td>
                  <td style={td}>{m.lines}</td>
                  <td style={{ ...td, color: C.dust }}>{m.dependsOn.slice(0, 3).join(', ') || '-'}</td>
                  <td style={{ ...td, color: C.dust }}>{m.usedBy.slice(0, 3).join(', ') || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="fh-btn-blood" style={{ fontSize: 17 }} onClick={() => download(`FORKHELL-${repo.name}.md`, buildReport(repo, a, issues), 'text/markdown')}>
          Download full breakdown (.md)
        </button>
        <CopyButton text={`${CLI} explain ${repo.owner}/${repo.name} --out FORKHELL.md`} label="Copy CLI command" />
      </div>
    </div>
  )
}

// ─── Issues ───────────────────────────────────────────────────────────────────

function Issues({ data, fileUrl, initial }: { data: AtlasData; fileUrl: (p: string) => string; initial: number | null }) {
  const ranked = useMemo(() => rankIssues(data.issues), [data.issues])
  const [sel, setSel] = useState<number | null>(initial ?? ranked[0]?.issue.number ?? null)
  const [view, setView] = useState<'requirements' | 'design' | 'tasks' | 'prompt'>('requirements')

  const ctx = useMemo(() => {
    const issue = data.issues.find((i) => i.number === sel)
    return issue ? buildIssueContext(issue, data.analysis, data.contents, data.prs) : null
  }, [sel, data])
  const spec = useMemo(() => (ctx ? buildKiroSpec(ctx, data.analysis, data.repo) : null), [ctx, data])

  if (!ranked.length) return <Card title="No open issues">This repo is at peace. Nothing to exorcise.</Card>

  const levelColor = (l: string) => (l === 'haunted' ? C.wound : l === 'restless' ? C.ember : C.dust)

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(0, 2fr)', gap: 16, alignItems: 'start' }}>
      {/* the graveyard */}
      <div className="fh-panel" style={{ padding: 8, maxHeight: '75vh', overflowY: 'auto' }}>
        <div style={{ fontFamily: FONT.body, fontSize: 11, color: C.dust, padding: '4px 8px 8px' }}>Most haunted first. Score = age + silence + pain.</div>
        {ranked.map(({ issue, haunt }) => (
          <button
            key={issue.number}
            onClick={() => setSel(issue.number)}
            style={{
              display: 'flex', width: '100%', gap: 10, alignItems: 'center', textAlign: 'left', padding: '8px 10px', marginBottom: 4,
              background: sel === issue.number ? '#2a0508' : '#0a0203', border: '1px solid', borderColor: sel === issue.number ? C.fresh : '#1a0505',
              color: C.bone, fontFamily: FONT.body, fontSize: 13, letterSpacing: 0, transform: 'none',
            }}
          >
            <span style={{ fontFamily: FONT.horror, fontSize: 22, width: 34, color: levelColor(haunt.level), textShadow: haunt.level === 'haunted' ? `0 0 8px ${C.blood}` : 'none' }}>{haunt.total}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ color: C.dust }}>#{issue.number}</span> {issue.title}
              <span style={{ display: 'block', fontSize: 11, color: C.shadow }}>{ago(issue.createdAt)} · {issue.comments} comments{issue.labels.length ? ` · ${issue.labels.slice(0, 3).join(', ')}` : ''}</span>
            </span>
          </button>
        ))}
      </div>

      {/* the chosen grave */}
      {ctx && spec && (
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="fh-panel" style={{ padding: 16 }}>
            <a href={ctx.issue.url} target="_blank" rel="noreferrer" style={{ fontFamily: FONT.horror, fontSize: 26, color: C.fresh, textDecoration: 'none' }}>
              #{ctx.issue.number} {ctx.issue.title}
            </a>
            <div style={{ fontFamily: FONT.body, fontSize: 12, color: C.dust, margin: '4px 0 12px' }}>
              by @{ctx.issue.author} · opened {ago(ctx.issue.createdAt)} · last touched {ago(ctx.issue.updatedAt)} · {ctx.issue.reactions} reactions
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <Meter label="Age" v={ctx.haunt.age} max={40} />
              <Meter label="Silence" v={ctx.haunt.silence} max={30} />
              <Meter label="Pain" v={ctx.haunt.pain} max={30} />
            </div>
          </div>

          <Card title="Where the demon hides">
            {ctx.files.length ? ctx.files.map((f, idx) => (
              <details key={f.path} open={idx < 2} style={{ marginBottom: 10 }}>
                <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
                <div style={{ fontSize: 13 }}>
                  <span style={{ color: C.ember, fontFamily: FONT.horror, fontSize: 16, marginRight: 6 }}>{f.score}</span>
                  <a href={fileUrl(f.path) + (f.snippet ? `#L${f.snippet.startLine}` : '')} target="_blank" rel="noreferrer">{f.path}</a>
                  <span style={{ color: C.dust }}> · {f.reasons.join('; ')}</span>
                </div>
                </summary>
                {f.snippet && (
                  <pre style={pre}>{f.snippet.lines.map((l, i) => `${String(f.snippet!.startLine + i).padStart(4)}  ${l}`).join('\n')}</pre>
                )}
              </details>
            )) : <div style={{ color: C.dust }}>No confident match. The spec lists the keywords to search for.</div>}
            {ctx.relatedPRs.length > 0 && (
              <>
                <div style={h}>Prior attempts</div>
                {ctx.relatedPRs.map((r) => (
                  <div key={r.pr.number} style={{ fontSize: 13 }}><a href={r.pr.url} target="_blank" rel="noreferrer">#{r.pr.number} {r.pr.title}</a> <span style={{ color: C.dust }}>({r.pr.state}, {r.why})</span></div>
                ))}
              </>
            )}
          </Card>

          <div className="fh-panel" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <div style={{ fontFamily: FONT.horror, fontSize: 22, color: C.bone, flex: 1 }}>Bind it to a Kiro spec</div>
              {(['requirements', 'design', 'tasks', 'prompt'] as const).map((v) => (
                <button key={v} onClick={() => setView(v)} className={view === v ? 'fh-btn-blood' : 'fh-btn-ghost'} style={{ fontSize: 14, padding: '3px 10px' }}>{v === 'prompt' ? 'agent prompt' : `${v}.md`}</button>
              ))}
            </div>
            <div style={{ fontFamily: FONT.body, fontSize: 11, color: C.dust, marginBottom: 6 }}>{spec.dir}/{view === 'prompt' ? 'prompt.md' : `${view}.md`}</div>
            <pre style={{ ...pre, maxHeight: 360 }}>{spec[view]}</pre>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <button
                className="fh-btn-blood"
                style={{ fontSize: 16 }}
                onClick={() => download(
                  `fix-issue-${ctx.issue.number}.zip`,
                  zip([
                    { path: `${spec.dir}/requirements.md`, text: spec.requirements },
                    { path: `${spec.dir}/design.md`, text: spec.design },
                    { path: `${spec.dir}/tasks.md`, text: spec.tasks },
                    { path: `${spec.dir}/prompt.md`, text: spec.prompt },
                  ]),
                  'application/zip'
                )}
              >
                Download spec (.zip)
              </button>
              <CopyButton text={spec[view]} label="Copy this file" />
              <CopyButton text={`${CLI} fix ${ctx.issue.number} --repo ${data.repo.owner}/${data.repo.name}`} label="Copy CLI command" />
            </div>
            <div style={{ fontFamily: FONT.body, fontSize: 12, color: C.dust, marginTop: 10, lineHeight: 1.5 }}>
              Unzip into the root of your clone, open it in Kiro, pick the spec, and run its tasks. Or run the CLI command inside your clone to write the spec straight into <code style={code}>.kiro/specs/</code>. Other agents: use the agent prompt.
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Start here ───────────────────────────────────────────────────────────────

function StartHere({ data, fileUrl }: { data: AtlasData; fileUrl: (p: string) => string }) {
  const { analysis: a, issues } = data
  const firsts = goodFirstIssues(issues)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, alignItems: 'start' }}>
      <Card title="Read these, in this order">
        <ol style={{ paddingLeft: 22, fontFamily: FONT.body, fontSize: 14, lineHeight: 1.7 }}>
          {a.readingOrder.map((r) => (
            <li key={r.path}><a href={fileUrl(r.path)} target="_blank" rel="noreferrer">{r.path}</a><div style={{ color: C.dust, fontSize: 12 }}>{r.why}</div></li>
          ))}
        </ol>
      </Card>
      <div style={{ display: 'grid', gap: 16 }}>
        <Card title="Your first quest">
          {firsts.length ? firsts.map((i) => (
            <div key={i.number} style={{ fontSize: 14, marginBottom: 6 }}><a href={i.url} target="_blank" rel="noreferrer">#{i.number} {i.title}</a>
              <div style={{ color: C.dust, fontSize: 12 }}>{i.labels.join(', ') || 'small and quiet'}</div>
            </div>
          )) : <div style={{ color: C.dust }}>No easy issues found.</div>}
        </Card>
        <Card title="Before you change anything">
          <ul style={{ paddingLeft: 20, fontSize: 13, lineHeight: 1.7 }}>
            <li>Files used by many others ripple widely: {a.hubs.slice(0, 3).map((hb) => <code key={hb.path} style={code}>{hb.path}</code>)}{!a.hubs.length && 'none found'}</li>
            <li>{a.testFiles ? <>Tests live in {a.testDirs.slice(0, 3).map((d) => <code key={d} style={code}>{d}</code>)}. Run them before and after.</> : 'No tests found. Add one with your first change.'}</li>
            {a.scripts.test && <li>Run <code style={code}>npm test</code></li>}
          </ul>
        </Card>
      </div>
    </div>
  )
}

// ─── bits ─────────────────────────────────────────────────────────────────────

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="fh-panel" style={{ padding: 16, fontFamily: FONT.body, color: C.bone }}>
      <div style={{ fontFamily: FONT.horror, fontSize: 22, color: C.fresh, letterSpacing: '0.05em', marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  )
}

function Stat({ label, value, sub, warn }: { label: string; value: number; sub: string; warn?: boolean }) {
  return (
    <div className="fh-panel" style={{ padding: '12px 14px' }}>
      <div style={{ fontFamily: FONT.horror, color: C.dust, letterSpacing: '0.12em', fontSize: 14 }}>{label}</div>
      <div style={{ fontFamily: FONT.horror, fontSize: 34, color: warn ? C.wound : C.bone, lineHeight: 1.1 }}>{value.toLocaleString()}</div>
      <div style={{ fontFamily: FONT.body, fontSize: 11, color: C.dust, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</div>
    </div>
  )
}

function Meter({ label, v, max }: { label: string; v: number; max: number }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: FONT.body, fontSize: 12, color: C.parchment }}><span>{label}</span><span>{v}/{max}</span></div>
      <div style={{ height: 8, background: '#050000', border: '1px solid #3a1010' }}>
        <div style={{ height: '100%', width: `${(v / max) * 100}%`, background: 'linear-gradient(180deg, #e0242b, #7a0008)', boxShadow: '0 0 8px #ff1e2d' }} />
      </div>
    </div>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="fh-btn-ghost"
      style={{ fontSize: 15, padding: '6px 14px' }}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        })
      }}
    >
      {done ? 'Copied ✝' : label}
    </button>
  )
}

const chip: React.CSSProperties = { display: 'inline-block', background: '#120405', border: '1px solid #3a1010', color: C.parchment, padding: '2px 8px', margin: '0 6px 6px 0', fontSize: 13 }
const code: React.CSSProperties = { background: '#120405', color: C.parchment, padding: '0 5px', margin: '0 3px', fontFamily: FONT.body, fontSize: 12 }
const h: React.CSSProperties = { fontFamily: FONT.horror, color: C.dust, letterSpacing: '0.1em', fontSize: 16, margin: '14px 0 6px' }
const td: React.CSSProperties = { padding: '5px 8px', borderBottom: '1px solid #1a0505', verticalAlign: 'top' }
const pre: React.CSSProperties = { background: '#050101', border: '1px solid #2a0a0a', color: C.parchment, padding: 10, overflow: 'auto', fontSize: 12, lineHeight: 1.45, fontFamily: FONT.code, whiteSpace: 'pre-wrap', margin: '6px 0 0' }
