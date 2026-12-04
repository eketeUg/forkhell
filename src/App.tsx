import { useCallback, useEffect, useReducer, useState } from 'react'
import type { GameState, Monster, Loot } from '@/types'
import { generateDungeon } from '@/engine/dungeon'
import { fetchAllRepoData } from '@/engine/github'
import { Ambient, SFX } from '@/engine/audio'
import { DEMO_META, DEMO_COMMITS, DEMO_ISSUES, DEMO_PRS } from '@/data/demoRepo'
import { useGameLoop } from '@/hooks/useGameLoop'
import GameCanvas from '@/components/GameCanvas'
import HUD from '@/components/HUD'
import Minimap from '@/components/Minimap'
import Atmosphere from '@/components/Atmosphere'
import JumpScare from '@/components/JumpScare'
import { C, FONT } from '@/theme'
import RepoInput from '@/components/RepoInput'
import Inspector from '@/components/Inspector'

// ─── Initial State ────────────────────────────────────────────────────────────

const INITIAL_STATE: GameState = {
  phase: 'menu',
  dungeon: null,
  player: {
    position: { x: 64, y: 64 },
    currentRoomId: '',
    stats: { hp: 100, maxHp: 100, attack: 10, defense: 5, level: 1, xp: 0, xpToNextLevel: 100 },
    inventory: [],
    defeatedMonsters: [],
  },
  repoInput: '',
  selectedEntity: null,
  errorMessage: null,
  isDemo: false,
}

// ─── Reducer ──────────────────────────────────────────────────────────────────

function reducer(state: GameState, updater: (prev: GameState) => GameState): GameState {
  return updater(state)
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE)

  useGameLoop(state, dispatch)

  const [muted, setMuted] = useState(false)
  const [scares, setScares] = useState(true)
  const playing = state.phase === 'playing'
  useEffect(() => {
    if (playing) Ambient.start()
    else Ambient.stop()
    return () => Ambient.stop()
  }, [playing])
  useEffect(() => {
    if (state.phase === 'gameover') SFX.death()
  }, [state.phase])
  // Heartbeat quickens as HP drops below 70%.
  useEffect(() => {
    const ratio = state.player.stats.hp / state.player.stats.maxHp
    Ambient.setIntensity(playing ? Math.max(0, (0.7 - ratio) / 0.7) : 0)
  }, [playing, state.player.stats.hp, state.player.stats.maxHp])
  const toggleMute = useCallback(() => {
    setMuted((m) => {
      Ambient.setMuted(!m)
      return !m
    })
  }, [])

  const startGame = useCallback((dungeon: ReturnType<typeof generateDungeon>, isDemo: boolean) => {
    const firstRoom = dungeon.rooms[0]
    dispatch((prev) => ({
      ...prev,
      phase: 'playing',
      dungeon,
      isDemo,
      errorMessage: null,
      player: {
        ...INITIAL_STATE.player,
        currentRoomId: firstRoom.id,
        position: {
          x: Math.floor(firstRoom.width / 2) * 32,
          y: Math.floor(firstRoom.height / 2) * 32,
        },
      },
    }))
  }, [])

  const handleDescend = useCallback(async () => {
    if (!state.repoInput.trim()) return
    dispatch((prev) => ({ ...prev, phase: 'loading', errorMessage: null }))
    try {
      const { meta, commits, issues, prs } = await fetchAllRepoData(state.repoInput)
      const dungeon = generateDungeon(meta, commits, issues, prs)
      startGame(dungeon, false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      dispatch((prev) => ({ ...prev, phase: 'menu', errorMessage: msg }))
    }
  }, [state.repoInput, startGame])

  const handleDemo = useCallback(() => {
    const dungeon = generateDungeon(DEMO_META, DEMO_COMMITS, DEMO_ISSUES, DEMO_PRS)
    startGame(dungeon, true)
  }, [startGame])

  const handleEntityClick = useCallback((entity: Monster | Loot | null) => {
    dispatch((prev) => ({ ...prev, selectedEntity: entity }))
  }, [])

  const handleReset = useCallback(() => {
    dispatch(() => INITIAL_STATE)
  }, [])

  // ── Render phases ────────────────────────────────────────────────────────

  if (state.phase === 'menu' || state.phase === 'loading') {
    return (
      <div style={containerStyle}>
        <RepoInput
          value={state.repoInput}
          onChange={(v) => dispatch((prev) => ({ ...prev, repoInput: v }))}
          onSubmit={handleDescend}
          onDemo={handleDemo}
          loading={state.phase === 'loading'}
          error={state.errorMessage}
        />
      </div>
    )
  }

  if (state.phase === 'victory') {
    const slain = state.dungeon?.rooms.flatMap((r) => r.monsters.filter((m) => m.defeated)) ?? []
    return (
      <div style={{ ...containerStyle, flexDirection: 'column', gap: 14, textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        <Atmosphere drips={false} sigil fog={0.6} />
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: 24, animation: 'fadein 2s ease-out' }}>
          <div style={{ fontFamily: FONT.horror, color: C.dust, letterSpacing: '0.5em', fontSize: 16 }}>THE PIT FALLS SILENT</div>
          <h1 className="fh-blood-title" style={{ fontSize: 'clamp(32px, 7vw, 64px)', color: C.ember, textShadow: `0 0 10px ${C.ember}, 0 0 40px #7a2a00, 3px 3px 0 #000` }}>PURGED</h1>
          <p style={{ fontFamily: FONT.body, color: C.parchment, fontSize: 17 }}>
            {state.dungeon?.repoMeta.owner}/{state.dungeon?.repoMeta.name} has been cleansed of its demons… for now.
          </p>
          <p style={{ fontFamily: FONT.body, color: C.dust, fontSize: 14 }}>
            {slain.length} demons slain · {state.player.inventory.length} relics claimed · Level {state.player.stats.level}
          </p>
          {slain.length > 0 && (
            <div className="fh-panel" style={{ maxHeight: 180, overflowY: 'auto', padding: '10px 18px', textAlign: 'left', minWidth: 320, maxWidth: 520 }}>
              {slain.map((m) => (
                <div key={m.id} style={{ fontFamily: FONT.body, fontSize: 13, padding: '2px 0', color: C.parchment }}>
                  <span style={{ color: C.wound }}>✝</span>{' '}
                  <a href={m.sourceIssue.url} target="_blank" rel="noreferrer">#{m.sourceIssue.number} {m.sourceIssue.title}</a>
                </div>
              ))}
            </div>
          )}
          <button className="fh-btn-blood" onClick={handleReset}>Descend again</button>
        </div>
      </div>
    )
  }

  if (state.phase === 'gameover') {
    return (
      <div style={{ ...containerStyle, flexDirection: 'column', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        {/* blood floods down the screen */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #3a0000 0%, #1a0000 55%, #050000 100%)', animation: 'bloodfall 1.6s cubic-bezier(.3,.1,.4,1) both' }} />
        <Atmosphere embers={false} lightning={false} fog={0.8} />
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, animation: 'fadein 3s ease-in 0.8s both' }}>
          <h1 className="fh-blood-title" style={{ fontSize: 'clamp(48px, 12vw, 120px)', lineHeight: 1 }}>YOU DIED</h1>
          <p style={{ fontFamily: FONT.body, color: C.parchment, fontSize: 18 }}>
            The bugs fed on you. The repo lives on.
          </p>
          <p style={{ fontFamily: FONT.body, color: C.dust, fontSize: 14 }}>
            You reached Level {state.player.stats.level} with {state.player.inventory.length} relics.
          </p>
          <button className="fh-btn-blood" onClick={handleReset}>Rise again</button>
        </div>
      </div>
    )
  }

  // ── Playing ──────────────────────────────────────────────────────────────
  const lowHp = state.player.stats.hp / state.player.stats.maxHp <= 0.3
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', height: '100vh', background: C.void, gap: 10, padding: 10 }}>
      <Atmosphere drips={false} fog={0.5} />
      <HUD state={state} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <GameCanvas state={state} onEntityClick={handleEntityClick} />
      </div>
      <Minimap state={state} />
      {/* near death: the screen edges pulse red */}
      {lowHp && <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 30, animation: 'lowhp 0.9s ease-in-out infinite' }} />}
      {state.player.toast && performance.now() - state.player.toast.at < 2500 && (
        <div className="fh-panel" style={{ position: 'fixed', bottom: 56, left: '50%', transform: 'translateX(-50%)', padding: '8px 22px', color: C.ember, fontFamily: FONT.horror, fontSize: 22, letterSpacing: '0.06em', zIndex: 20, textShadow: `0 0 10px #7a2a00` }}>
          {state.player.toast.text}
        </div>
      )}
      <Inspector entity={state.selectedEntity} onClose={() => handleEntityClick(null)} />
      <JumpScare key={state.dungeon?.generatedAt} state={state} enabled={scares} />
      <div style={{ position: 'fixed', bottom: 12, right: 12, zIndex: 20, display: 'flex', gap: 8 }}>
        <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 14px' }} onClick={() => setScares((s) => !s)} title="Jump scares">
          {scares ? '👁 Scares on' : '🙈 Scares off'}
        </button>
        <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 14px' }} onClick={toggleMute} title={muted ? 'Unmute' : 'Mute'}>
          {muted ? '🔇 Silence' : '🔊 Sound'}
        </button>
        <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 14px' }} onClick={handleReset}>
          Flee the pit
        </button>
      </div>
    </div>
  )
}

const containerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100vh',
  background: '#030000',
}
