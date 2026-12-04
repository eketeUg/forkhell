import { useEffect, useRef, useState } from 'react'
import type { GameState, Monster } from '@/types'
import { getRoomById } from '@/engine/dungeon'
import { SFX } from '@/engine/audio'
import { FONT } from '@/theme'

const COOLDOWN_MS = 12_000    // minimum gap between any two scares (boss ignores it)
const NEW_ROOM_CHANCE = 0.65  // first visit to a room with monsters
const REVISIT_CHANCE = 0.25   // walking back into a room that still has monsters
const LURK_PER_SEC = 0.05     // while you stand in a room with live monsters: about one every 20s
const SCARE_MS = 1100

interface Scare { n: number; sprite: string; text: string; boss: boolean }

const TIER_RANK = { goblin: 0, orc: 1, demon: 2, boss: 3 } as const

function strongest(monsters: Monster[]): Monster | undefined {
  return monsters.filter((m) => !m.defeated).sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier])[0]
}

function randomLive(monsters: Monster[]): Monster | undefined {
  const live = monsters.filter((m) => !m.defeated)
  return live[Math.floor(Math.random() * live.length)]
}

/**
 * Full-screen scares. The monster's real GitHub issue title is scrawled on screen.
 *  - Boss room, first visit: always.
 *  - Other rooms with monsters: 65% on first visit, 25% on a revisit.
 *  - Standing in a room with live monsters: random lurker scare, about one every 20s.
 *  - Never two within 12 seconds (except the boss).
 */
export default function JumpScare({ state, enabled }: { state: GameState; enabled: boolean }) {
  const [scare, setScare] = useState<Scare | null>(null)
  const lastRoom = useRef(state.player.currentRoomId)
  const lastScareAt = useRef(performance.now()) // grace period at the start of a run
  const seen = useRef(new Set<string>([state.player.currentRoomId]))
  const n = useRef(0)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state

  const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const fire = (m: Monster, boss: boolean, delay: number) => {
    // Reserve the slot now. Not cleared on re-render: the dungeon changes every frame.
    lastScareAt.current = performance.now()
    pending.current = setTimeout(() => {
      if (stateRef.current.phase !== 'playing') return
      lastScareAt.current = performance.now()
      SFX.scream()
      setScare({ n: ++n.current, sprite: m.sprite, text: m.sourceIssue.title, boss })
    }, delay)
  }

  // Room entry
  useEffect(() => {
    const roomId = state.player.currentRoomId
    if (roomId === lastRoom.current || !state.dungeon) return
    lastRoom.current = roomId
    const firstVisit = !seen.current.has(roomId)
    seen.current.add(roomId)
    if (!enabled || reduced()) return

    const room = getRoomById(state.dungeon, roomId)
    const m = room && strongest(room.monsters)
    if (!room || !m) return
    const boss = room.type === 'boss' && firstVisit
    const cooling = performance.now() - lastScareAt.current < COOLDOWN_MS
    const chance = firstVisit ? NEW_ROOM_CHANCE : REVISIT_CHANCE
    if (!boss && (cooling || Math.random() > chance)) return
    fire(m, boss, 350 + Math.random() * 600) // a short silence before it hits
  }, [state.player.currentRoomId, state.dungeon, enabled])

  // Lurker: random scares while you linger near live monsters
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => {
      const s = stateRef.current
      if (s.phase !== 'playing' || !s.dungeon || s.selectedEntity || reduced()) return
      if (performance.now() - lastScareAt.current < COOLDOWN_MS) return
      if (Math.random() > LURK_PER_SEC) return
      const room = getRoomById(s.dungeon, s.player.currentRoomId)
      const m = room && randomLive(room.monsters)
      if (m) fire(m, m.tier === 'boss', 0)
    }, 1000)
    return () => clearInterval(id)
  }, [enabled])

  useEffect(() => () => { if (pending.current) clearTimeout(pending.current) }, [])

  useEffect(() => {
    if (!scare) return
    const t = setTimeout(() => setScare(null), SCARE_MS)
    return () => clearTimeout(t)
  }, [scare])

  if (!scare) return null

  return (
    <div key={scare.n} style={styles.overlay} aria-hidden>
      <div style={styles.bg} />
      <div style={styles.face}>
        <span style={{ ...styles.sprite, fontSize: scare.boss ? '78vh' : '62vh' }}>{scare.sprite}</span>
        {/* chromatic ghosts of the same face */}
        <span style={{ ...styles.sprite, ...styles.ghostR, fontSize: scare.boss ? '78vh' : '62vh' }}>{scare.sprite}</span>
        <span style={{ ...styles.sprite, ...styles.ghostC, fontSize: scare.boss ? '78vh' : '62vh' }}>{scare.sprite}</span>
      </div>
      <div style={styles.text}>{scare.text}</div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, zIndex: 9000, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bg: { position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, #5a0000 0%, #120000 55%, #000 100%)', animation: `scare-bg ${SCARE_MS}ms ease-out both` },
  face: { position: 'relative', animation: `scare-in ${SCARE_MS}ms cubic-bezier(.2,.9,.3,1) both`, lineHeight: 1 },
  sprite: {
    display: 'block',
    filter: 'saturate(2) contrast(1.8) brightness(.75) hue-rotate(-25deg) drop-shadow(0 0 40px #ff0010)',
  },
  ghostR: { position: 'absolute', inset: 0, transform: 'translate(10px, 0)', opacity: 0.35, mixBlendMode: 'screen', filter: 'sepia(1) saturate(8) hue-rotate(-40deg)' },
  ghostC: { position: 'absolute', inset: 0, transform: 'translate(-10px, 0)', opacity: 0.25, mixBlendMode: 'screen', filter: 'sepia(1) saturate(6) hue-rotate(140deg)' },
  text: {
    position: 'absolute',
    bottom: '8vh',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: FONT.blood,
    fontSize: 'clamp(18px, 3.4vw, 40px)',
    color: '#d0080e',
    textShadow: '0 0 12px #ff1e2d, 3px 3px 0 #000',
    padding: '0 5vw',
    animation: `scare-bg ${SCARE_MS}ms ease-out both`,
  },
}
