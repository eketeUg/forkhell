import { useMemo, useState } from 'react'
import type { RepoAnalysis } from '@/core'
import { C, FONT } from '@/theme'

const W = 760
const H = 520

/** Modules as glowing graves in a circle; lines show which module imports which. */
export default function ModuleMap({ analysis, fileUrl }: { analysis: RepoAnalysis; fileUrl: (p: string) => string }) {
  const mods = analysis.modules.slice(0, 16)
  // start on the most-used non-test module: usually the heart of the project
  const [sel, setSel] = useState<string | null>(
    () => [...mods].filter((m) => m.role !== 'Tests').sort((a, b) => b.usedBy.length - a.usedBy.length || b.lines - a.lines)[0]?.name ?? mods[0]?.name ?? null
  )

  const pos = useMemo(() => {
    const maxLines = Math.max(...mods.map((m) => m.lines), 1)
    return new Map(
      mods.map((m, i) => {
        const a = (i / mods.length) * Math.PI * 2 - Math.PI / 2
        const r = mods.length <= 2 ? 120 : 200
        return [m.name, { x: W / 2 + Math.cos(a) * r * 1.35, y: H / 2 + Math.sin(a) * r, r: 12 + Math.sqrt(m.lines / maxLines) * 26 }]
      })
    )
  }, [mods])

  const maxW = Math.max(...analysis.edges.map((e) => e.weight), 1)
  const selected = analysis.modules.find((m) => m.name === sel)
  const related = (name: string) => !sel || name === sel || selected?.dependsOn.includes(name) || selected?.usedBy.includes(name)

  if (!mods.length) return <div style={{ color: C.dust }}>No code modules found.</div>

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: 16 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', background: 'radial-gradient(ellipse at center, #140405 0%, #050101 75%)', border: '1px solid #2a0a0a' }} role="img" aria-label="Module dependency map">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={C.fresh} />
          </marker>
          <radialGradient id="grave" cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#3a1414" />
            <stop offset="100%" stopColor="#0a0202" />
          </radialGradient>
        </defs>
        {analysis.edges.map((e) => {
          const a = pos.get(e.from)
          const b = pos.get(e.to)
          if (!a || !b) return null
          const hot = sel && (e.from === sel || e.to === sel)
          const dx = b.x - a.x
          const dy = b.y - a.y
          const len = Math.hypot(dx, dy) || 1
          return (
            <line
              key={e.from + e.to}
              x1={a.x + (dx / len) * a.r}
              y1={a.y + (dy / len) * a.r}
              x2={b.x - (dx / len) * (b.r + 4)}
              y2={b.y - (dy / len) * (b.r + 4)}
              stroke={hot ? C.wound : C.rust}
              strokeOpacity={sel && !hot ? 0.15 : 0.35 + (e.weight / maxW) * 0.6}
              strokeWidth={1 + (e.weight / maxW) * 4}
              markerEnd="url(#arrow)"
            />
          )
        })}
        {mods.map((m) => {
          const p = pos.get(m.name)!
          const on = m.name === sel
          return (
            <g key={m.name} onClick={() => setSel(m.name)} style={{ cursor: 'pointer', opacity: related(m.name) ? 1 : 0.35 }} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel(m.name)}>
              <circle cx={p.x} cy={p.y} r={p.r + 6} fill={on ? '#ff1e2d33' : 'transparent'} />
              <circle cx={p.x} cy={p.y} r={p.r} fill="url(#grave)" stroke={on ? C.wound : C.rust} strokeWidth={on ? 2.5 : 1.5} style={{ filter: on ? 'drop-shadow(0 0 8px #ff1e2d)' : undefined }} />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fill={C.bone} fontSize="11" fontFamily="Special Elite, monospace">{m.lines}</text>
              <text x={p.x} y={p.y + p.r + 16} textAnchor="middle" fill={on ? C.wound : C.parchment} fontSize="13" fontFamily="Special Elite, monospace">{m.name}</text>
            </g>
          )
        })}
      </svg>

      <div className="fh-panel" style={{ padding: 16, fontFamily: FONT.body, fontSize: 13, color: C.bone, alignSelf: 'start' }}>
        {selected ? (
          <>
            <div style={{ fontFamily: FONT.horror, fontSize: 24, color: C.fresh, letterSpacing: '0.04em' }}>{selected.name}</div>
            <div style={{ color: C.parchment, marginBottom: 10 }}>{selected.role}</div>
            <div style={{ color: C.dust, marginBottom: 10 }}>{selected.files} files · {selected.lines} lines</div>
            <Row label="Uses" items={selected.dependsOn} onPick={setSel} />
            <Row label="Used by" items={selected.usedBy} onPick={setSel} />
            <div style={label}>Key files</div>
            {selected.keyFiles.map((f) => (
              <div key={f}><a href={fileUrl(f)} target="_blank" rel="noreferrer">{f}</a></div>
            ))}
            {selected.exports.length > 0 && (
              <>
                <div style={label}>Defines</div>
                <div style={{ color: C.parchment, lineHeight: 1.6 }}>{selected.exports.map((e) => <code key={e} style={chip}>{e}</code>)}</div>
              </>
            )}
          </>
        ) : (
          <div style={{ color: C.dust }}>Click a module to see what it does.</div>
        )}
        <div style={{ color: C.shadow, marginTop: 14, fontSize: 11 }}>Arrows point from a module to the modules it imports. Thicker means more imports. Numbers are lines of code.</div>
      </div>
    </div>
  )
}

function Row({ label: l, items, onPick }: { label: string; items: string[]; onPick: (n: string) => void }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={label}>{l}</div>
      {items.length ? items.map((i) => (
        <button key={i} onClick={() => onPick(i)} style={{ ...chip, cursor: 'pointer', border: '1px solid #3a1010' }}>{i}</button>
      )) : <span style={{ color: C.shadow }}>nothing</span>}
    </div>
  )
}

const label: React.CSSProperties = { fontFamily: FONT.horror, color: C.dust, letterSpacing: '0.12em', fontSize: 14, margin: '8px 0 4px' }
const chip: React.CSSProperties = { display: 'inline-block', background: '#120405', color: C.parchment, padding: '1px 6px', margin: '0 4px 4px 0', fontFamily: FONT.body, fontSize: 12, borderRadius: 2 }
