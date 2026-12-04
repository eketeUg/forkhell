import { useEffect, useMemo, useState } from 'react'
import { SFX } from '@/engine/audio'

interface Props {
  /** Blood dripping from the top edge. */
  drips?: boolean
  /** Rising embers. */
  embers?: boolean
  /** Occasional lightning flash. */
  lightning?: boolean
  /** Slowly turning occult sigil behind the content. */
  sigil?: boolean
  /** Fog intensity 0..1. */
  fog?: number
}

/** Full-screen horror backdrop. Sits behind content (z-index 0) and never takes clicks. */
export default function Atmosphere({ drips = true, embers = true, lightning = true, sigil = false, fog = 1 }: Props) {
  // Lightning on a random timer, with thunder after a distance delay.
  const [strike, setStrike] = useState<{ n: number; x: number } | null>(null)
  useEffect(() => {
    if (!lightning) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let timer: ReturnType<typeof setTimeout>
    let thunder: ReturnType<typeof setTimeout> | undefined
    let n = 0
    const next = (first: boolean) => {
      timer = setTimeout(() => {
        const near = Math.random()
        if (!reduced) setStrike({ n: ++n, x: 10 + Math.random() * 80 })
        // light travels faster than sound: a near strike rumbles almost at once
        thunder = setTimeout(() => SFX.thunder(0.3 + near * 0.7), 150 + (1 - near) * 1800)
        next(false)
      }, first ? 2500 + Math.random() * 3000 : 9000 + Math.random() * 12000)
    }
    next(true)
    return () => {
      clearTimeout(timer)
      if (thunder) clearTimeout(thunder)
    }
  }, [lightning])

  const dripList = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: (i * 4.7 + Math.random() * 3) % 100,
        h: 30 + Math.random() * 140,
        w: 3 + Math.random() * 6,
        delay: Math.random() * 8,
        dur: 5 + Math.random() * 7,
      })),
    []
  )
  const emberList = useMemo(
    () =>
      Array.from({ length: 28 }, () => ({
        left: Math.random() * 100,
        size: 1 + Math.random() * 3,
        delay: Math.random() * 12,
        dur: 9 + Math.random() * 10,
        drift: (Math.random() - 0.5) * 160,
      })),
    []
  )

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden>
      {/* deep red glow from below, like a pit */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 120%, #3a0000 0%, #120000 35%, transparent 70%)' }} />

      {sigil && (
        <svg viewBox="0 0 200 200" style={{ position: 'absolute', left: '50%', top: '50%', width: 'min(90vh, 90vw)', height: 'min(90vh, 90vw)', transform: 'translate(-50%,-50%)', opacity: 0.12 }}>
          <g style={{ transformOrigin: '100px 100px', animation: 'spin 120s linear infinite' }} fill="none" stroke="#c4161c" strokeWidth="0.8">
            <circle cx="100" cy="100" r="92" />
            <circle cx="100" cy="100" r="84" strokeDasharray="2 3" />
            <polygon points="100,16 149,168 20,74 180,74 51,168" />
            <circle cx="100" cy="100" r="40" />
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * Math.PI * 2
              return <text key={i} x={100 + Math.cos(a) * 88} y={100 + Math.sin(a) * 88 + 2} fill="#c4161c" stroke="none" fontSize="7" textAnchor="middle" fontFamily="serif">{'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i]}</text>
            })}
          </g>
        </svg>
      )}

      {/* fog: two layers drifting at different speeds */}
      {fog > 0 && [0, 1].map((i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: 0,
            bottom: i === 0 ? '-10%' : '10%',
            width: '200%',
            height: i === 0 ? '55%' : '40%',
            opacity: (i === 0 ? 0.55 : 0.3) * fog,
            background:
              'radial-gradient(ellipse at 20% 60%, #3a2a2a 0%, transparent 45%), radial-gradient(ellipse at 55% 40%, #2a1c1c 0%, transparent 40%), radial-gradient(ellipse at 85% 70%, #3a2626 0%, transparent 45%)',
            filter: 'blur(30px)',
            animation: `fog ${i === 0 ? 40 : 65}s linear infinite alternate`,
          }}
        />
      ))}

      {embers && emberList.map((e, i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            bottom: -10,
            left: `${e.left}%`,
            width: e.size,
            height: e.size,
            borderRadius: '50%',
            background: '#ff7a1a',
            boxShadow: '0 0 6px #ff3a00, 0 0 12px #ff1e00',
            animation: `rise ${e.dur}s linear ${e.delay}s infinite`,
            ['--drift' as string]: `${e.drift}px`,
          }}
        />
      ))}

      {drips && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 24, background: 'linear-gradient(180deg, #5a0000, #3a0000 60%, transparent)' }}>
          {dripList.map((d, i) => (
            <span
              key={i}
              style={{
                position: 'absolute',
                top: 0,
                left: `${d.left}%`,
                width: d.w,
                height: d.h,
                borderRadius: `0 0 ${d.w}px ${d.w}px`,
                background: 'linear-gradient(180deg, #5a0000 0%, #8a0000 70%, #b0080e 100%)',
                transformOrigin: 'top',
                animation: `drip ${d.dur}s ease-in ${d.delay}s infinite`,
                boxShadow: 'inset -1px 0 1px #ff3a3a55',
              }}
            />
          ))}
        </div>
      )}

      {lightning && strike && (
        <div
          key={strike.n}
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(ellipse at ${strike.x}% 0%, #e0dcff 0%, #6a6a9a 30%, transparent 70%)`,
            mixBlendMode: 'screen',
            animation: 'strike 0.9s ease-out both',
          }}
        />
      )}
    </div>
  )
}
