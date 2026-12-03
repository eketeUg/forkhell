import { useCallback, useReducer } from 'react'
import type { GameState, Monster, Loot } from '@/types'
import { generateDungeon } from '@/engine/dungeon'
import { fetchAllRepoData } from '@/engine/github'
import { DEMO_META, DEMO_COMMITS, DEMO_ISSUES, DEMO_PRS } from '@/data/demoRepo'
import { useGameLoop } from '@/hooks/useGameLoop'
import GameCanvas from '@/components/GameCanvas'
import HUD from '@/components/HUD'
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
    return (
      <div style={{ ...containerStyle, flexDirection: 'column', gap: 16, textAlign: 'center' }}>
        <div style={{ fontSize: 64 }}>🏆</div>
        <h1 style={{ color: '#ffd60a', fontFamily: 'monospace' }}>DUNGEON CLEARED!</h1>
        <p style={{ color: '#c77dff', fontFamily: 'monospace' }}>
          {state.dungeon?.repoMeta.owner}/{state.dungeon?.repoMeta.name} has been purged of its demons.
        </p>
        <p style={{ color: '#8b6fbf', fontFamily: 'monospace', fontSize: 13 }}>
          {state.player.inventory.length} loot collected · Level {state.player.stats.level}
        </p>
        <button onClick={handleReset} style={{ padding: '10px 24px', background: '#7b2ff7', color: '#fff', border: 'none', borderRadius: 6, fontFamily: 'monospace', fontSize: 15, cursor: 'pointer' }}>
          ⚔️ Descend Again
        </button>
      </div>
    )
  }

  if (state.phase === 'gameover') {
    return (
      <div style={{ ...containerStyle, flexDirection: 'column', gap: 16, textAlign: 'center' }}>
        <div style={{ fontSize: 64 }}>💀</div>
        <h1 style={{ color: '#ff006e', fontFamily: 'monospace' }}>YOU DIED</h1>
        <p style={{ color: '#8b6fbf', fontFamily: 'monospace', fontSize: 13 }}>
          The bugs consumed you. The repo lives on.
        </p>
        <button onClick={handleReset} style={{ padding: '10px 24px', background: '#ff006e', color: '#fff', border: 'none', borderRadius: 6, fontFamily: 'monospace', fontSize: 15, cursor: 'pointer' }}>
          🔄 Try Again
        </button>
      </div>
    )
  }

  // ── Playing ──────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#06000f', gap: 8, padding: 8 }}>
      <HUD state={state} />
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <GameCanvas state={state} onEntityClick={handleEntityClick} />
      </div>
      <Inspector entity={state.selectedEntity} onClose={() => handleEntityClick(null)} />
      <button
        onClick={handleReset}
        style={{ position: 'fixed', bottom: 12, right: 12, background: '#1a0a2e', border: '1px solid #3d1a6e', color: '#5b4080', padding: '4px 10px', borderRadius: 4, fontFamily: 'monospace', fontSize: 11, cursor: 'pointer' }}
      >
        ← Exit Dungeon
      </button>
    </div>
  )
}

const containerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100vh',
  background: '#06000f',
}
