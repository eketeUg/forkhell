# ForkHell — Design

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                    Browser (SPA)                    │
│                                                     │
│  RepoInput ──► fetchAllRepoData() ──► generateDungeon()
│      │              (github.ts)         (dungeon.ts)  │
│      │                                      │        │
│      └──────────────── GameState ◄───────────┘       │
│                            │                         │
│          ┌─────────────────┼──────────────┐          │
│          ▼                 ▼              ▼          │
│      GameCanvas          HUD          Inspector      │
│    (Canvas API)      (React)          (React)        │
│          │                                           │
│      useGameLoop() ──► rAF tick ──► dispatch        │
│    (keyboard input,                                  │
│     combat, loot,                                    │
│     level up)                                        │
└─────────────────────────────────────────────────────┘
```

## Data Models

### DungeonGraph
```
seed: string           // "{owner}/{repo}"
repoMeta: RepoMeta     // repo name, stars, forks, etc.
rooms: Room[]          // ordered by commit date (oldest = entrance)
generatedAt: string    // ISO timestamp
```

### Room
```
id: string             // = commit SHA
type: RoomType         // entrance | corridor | chamber | boss | exit
width/height: number   // in tiles (TILE_SIZE = 32px)
tiles: Tile[]          // wall/floor grid
monsters: Monster[]    // 0–3 per room (1 per boss room)
loot: Loot[]           // 0–2 per room
connections: string[]  // adjacent room IDs
sourceCommit: GitCommit
cleared: boolean
```

### Monster
```
id: string
tier: 'goblin' | 'orc' | 'demon' | 'boss'
hp/maxHp/attack: number
position: { x, y }     // tile coordinates
sourceIssue: GitIssue  // the real GitHub issue
sprite: string         // emoji
defeated: boolean
```

### Loot
```
id: string
tier: 'potion' | 'weapon' | 'shield' | 'artifact'
value: number
position: { x, y }     // tile coordinates
sourcePR: GitPR        // the real merged PR
sprite: string
collected: boolean
```

## Dungeon Generation Algorithm

1. **Seed** the RNG with `hashStr("{owner}/{repo}")` using Mulberry32.
2. **Rooms**: Take the N most-recent commits (max 15). Assign room type:
   - Index 0 → `entrance`
   - Index N-1 → `boss`
   - Index N/2 → `exit` (stairs)
   - Others → `corridor` or `chamber` (every 4th)
3. **Tiles**: Build a rectangular tile grid with wall border and walkable interior.
4. **Monsters**: Distribute open issues across rooms (not entrance). Tier from labels.
5. **Loot**: Distribute merged PRs across rooms. Tier from PR title keywords.
6. **Connections**: Linear graph (room[i] ↔ room[i+1]); doors on the top and bottom walls.

## Game Loop (useGameLoop)

```
rAF tick(dt):
  if (phase !== 'playing') return
  read keyboard state →
    WASD/arrows → move player (clamp to room bounds)
    Space/Enter → attack nearest monster in range
  walk over loot → collect it
  check XP → level up if threshold crossed
  check all rooms cleared → phase = 'victory'
  check player HP ≤ 0 → phase = 'gameover'
  dispatch(newState)
```

## Canvas Renderer (GameCanvas)

Redraws on every React render (driven by state changes from rAF):
1. Clear to background colour
2. Draw floor/wall tiles
3. Draw door hints at room edges
4. Draw loot sprites (glow effect)
5. Draw monster sprites + HP bars
6. Draw player circle + HP label

## Inspector Flow

```
User clicks canvas →
  GameCanvas.handleClick() →
    hit-test monster tiles →
    hit-test loot tiles →
    dispatch selectedEntity →
Inspector renders modal with real GitHub data
```

## State Management

Single `GameState` object managed with `useReducer` + updater functions:
```typescript
type Dispatch = (updater: (prev: GameState) => GameState) => void
```
No external state library needed.

## GitHub API

| Endpoint                              | Used for          |
|---------------------------------------|-------------------|
| `GET /repos/{owner}/{repo}`           | RepoMeta          |
| `GET /repos/{owner}/{repo}/commits`   | Rooms             |
| `GET /repos/{owner}/{repo}/issues`    | Monsters          |
| `GET /repos/{owner}/{repo}/pulls`     | Loot              |

All calls unauthenticated. Cached in `localStorage` for 10 minutes.
Rate limit: 60 req/hr unauthenticated (sufficient for demo).
