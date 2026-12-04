import { useCallback, useEffect, useReducer, useState } from 'react'
import type { GameState, Monster, Loot } from '@/types'
import { generateDungeon } from '@/engine/dungeon'
import { GitHub, analyzeRepo, parseRepo } from '@/core'
import Atlas, { type AtlasData } from '@/components/Atlas'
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

  // ── Atlas: scan the repo, then explore it or descend into it ────────────
  const [atlas, setAtlas] = useState<AtlasData | null>(null)
  const [commits, setCommits] = useState<Awaited<ReturnType<GitHub['commits']>>>([])
  const [loadingMsg, setLoadingMsg] = useState('')
  const [focusIssue, setFocusIssue] = useState<number | null>(null)

  const handleDescend = useCallback(async () => {
    if (!state.repoInput.trim()) return
    dispatch((prev) => ({ ...prev, phase: 'loading', errorMessage: null }))
    try {
      const { owner, repo } = parseRepo(state.repoInput)
      const gh = new GitHub({ cache: localCache })
      setLoadingMsg('Opening the crypt…')
      const info = await gh.repo(owner, repo)
      setLoadingMsg('Counting the demons…')
      const [issues, prs, cms] = await Promise.all([
        gh.issues(owner, repo),
        gh.pulls(owner, repo).catch(() => []),
        gh.commits(owner, repo).catch(() => []),
      ])
      const { analysis, contents } = await analyzeRepo(gh.source(owner, repo, info.defaultBranch), {
        maxFiles: 250,
        onProgress: (d, t) => setLoadingMsg(`Reading the bones… ${d}/${t} files`),
      })
      setAtlas({ repo: info, analysis, contents, issues, prs })
      setCommits(cms)
      setFocusIssue(null)
      dispatch((prev) => ({ ...prev, phase: 'atlas' }))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      dispatch((prev) => ({ ...prev, phase: 'menu', errorMessage: msg }))
    }
  }, [state.repoInput])

  // Shareable links: ?repo=owner/repo opens that repo's atlas straight away (&issue=N focuses an issue).
  const [autoRepo] = useState(() => new URLSearchParams(window.location.search).get('repo'))
  useEffect(() => {
    if (autoRepo && state.phase === 'menu' && !atlas && state.repoInput !== autoRepo) {
      dispatch((prev) => ({ ...prev, repoInput: autoRepo }))
    }
  }, [autoRepo, state.phase, atlas, state.repoInput])
  const [autoStarted, setAutoStarted] = useState(false)
  useEffect(() => {
    if (autoRepo && !autoStarted && state.repoInput === autoRepo) {
      setAutoStarted(true)
      handleDescend().then(() => {
        const n = Number(new URLSearchParams(window.location.search).get('issue'))
        if (n) setFocusIssue(n)
      })
    }
  }, [autoRepo, autoStarted, state.repoInput, handleDescend])
  useEffect(() => {
    if (atlas) {
      const url = new URL(window.location.href)
      url.searchParams.set('repo', `${atlas.repo.owner}/${atlas.repo.name}`)
      window.history.replaceState(null, '', url)
    }
  }, [atlas])

  /** Play the scanned repo as a dungeon: commits → rooms, issues → monsters, merged PRs → relics. */
  const enterDungeon = useCallback(() => {
    if (!atlas) return
    const { repo, issues, prs } = atlas
    const meta = { owner: repo.owner, name: repo.name, description: repo.description, stars: repo.stars, forks: repo.forks, openIssues: repo.openIssues, language: repo.language, url: repo.url }
    const gIssues = issues.map((i) => ({ id: i.number, number: i.number, title: i.title.slice(0, 80), labels: i.labels, state: 'open' as const, url: i.url, createdAt: i.createdAt }))
    const gPRs = prs.filter((p) => p.state === 'merged').map((p) => ({ id: p.number, number: p.number, title: p.title.slice(0, 80), state: 'merged' as const, mergedAt: p.mergedAt, url: p.url }))
    const rooms = commits.length >= 5 ? commits : [...commits, ...Array.from({ length: 5 - commits.length }, (_, k) => ({ sha: `void-${k}`, message: 'An empty crypt', author: 'nobody', date: '', url: repo.url }))]
    startGame(generateDungeon(meta, rooms, gIssues, gPRs), false)
  }, [atlas, commits, startGame])

  /** From a monster in the dungeon straight to its Kiro spec in the atlas. */
  const bindToSpec = useCallback((issueNumber: number) => {
    setFocusIssue(issueNumber)
    dispatch((prev) => ({ ...prev, phase: 'atlas', selectedEntity: null }))
  }, [])

  const backToAtlas = useCallback(() => {
    dispatch((prev) => ({ ...prev, phase: atlas ? 'atlas' : 'menu', selectedEntity: null }))
  }, [atlas])

  const handleDemo = useCallback(() => {
    const dungeon = generateDungeon(DEMO_META, DEMO_COMMITS, DEMO_ISSUES, DEMO_PRS)
    startGame(dungeon, true)
  }, [startGame])

  // ?demo opens the demo dungeon straight away (handy for sharing and for judges).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('demo')) handleDemo()
  }, [handleDemo])

  const handleEntityClick = useCallback((entity: Monster | Loot | null) => {
    dispatch((prev) => ({ ...prev, selectedEntity: entity }))
  }, [])

  const handleReset = useCallback(() => {
    setAtlas(null)
    dispatch((prev) => ({ ...INITIAL_STATE, repoInput: prev.repoInput }))
  }, [])

  /** Leaving the dungeon returns to the atlas of a scanned repo, or to the title screen for the demo. */
  const exitGame = useCallback(() => {
    if (atlas && !state.isDemo) backToAtlas()
    else handleReset()
  }, [atlas, state.isDemo, backToAtlas, handleReset])

  // ── Render phases ────────────────────────────────────────────────────────

  if (state.phase === 'atlas' && atlas) {
    return (
      <Atlas
        key={`${atlas.repo.owner}/${atlas.repo.name}:${focusIssue ?? ''}`}
        data={atlas}
        initialIssue={focusIssue}
        onDescend={enterDungeon}
        onLeave={handleReset}
      />
    )
  }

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
          loadingMsg={loadingMsg}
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
          <button className="fh-btn-blood" onClick={exitGame}>{atlas && !state.isDemo ? "Back to the atlas" : "Descend again"}</button>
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
          <button className="fh-btn-blood" onClick={exitGame}>{atlas && !state.isDemo ? "Back to the atlas" : "Rise again"}</button>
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
      <Inspector entity={state.selectedEntity} onClose={() => handleEntityClick(null)} onSpec={atlas && !state.isDemo ? bindToSpec : undefined} />
      <JumpScare key={state.dungeon?.generatedAt} state={state} enabled={scares} />
      <div style={{ position: 'fixed', bottom: 12, right: 12, zIndex: 20, display: 'flex', gap: 8 }}>
        <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 14px' }} onClick={() => setScares((s) => !s)} title="Jump scares">
          {scares ? '👁 Scares on' : '🙈 Scares off'}
        </button>
        <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 14px' }} onClick={toggleMute} title={muted ? 'Unmute' : 'Mute'}>
          {muted ? '🔇 Silence' : '🔊 Sound'}
        </button>
        <button className="fh-btn-ghost" style={{ fontSize: 15, padding: '4px 14px' }} onClick={exitGame}>
          Flee the pit
        </button>
      </div>
    </div>
  )
}

/** localStorage cache for GitHub API answers (10 min), so a reload does not spend the 60-per-hour limit. */
const localCache = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      // storage full or blocked: skip caching
    }
  },
}

const containerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100vh',
  background: '#030000',
}
