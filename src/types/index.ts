// ─── Core Dungeon Types ───────────────────────────────────────────────────────

export type MonsterTier = 'goblin' | 'orc' | 'demon' | 'boss'
export type LootTier = 'potion' | 'weapon' | 'shield' | 'artifact'
export type RoomType = 'corridor' | 'chamber' | 'boss' | 'entrance' | 'exit'

export interface Position {
  x: number
  y: number
}

export interface Tile {
  x: number
  y: number
  walkable: boolean
  type: 'floor' | 'wall' | 'door' | 'stairs'
}

// ─── GitHub Source Data ───────────────────────────────────────────────────────

export interface GitCommit {
  sha: string
  message: string
  author: string
  date: string
  url: string
}

export interface GitIssue {
  id: number
  number: number
  title: string
  labels: string[]
  state: 'open' | 'closed'
  url: string
  createdAt: string
}

export interface GitPR {
  id: number
  number: number
  title: string
  state: 'open' | 'closed' | 'merged'
  mergedAt: string | null
  url: string
}

export interface RepoMeta {
  owner: string
  name: string
  description: string
  stars: number
  forks: number
  openIssues: number
  language: string
  url: string
}

// ─── Dungeon Entities ─────────────────────────────────────────────────────────

export interface Monster {
  id: string
  name: string
  tier: MonsterTier
  hp: number
  maxHp: number
  attack: number
  position: Position
  roomId: string
  sourceIssue: GitIssue        // The real GitHub issue behind this monster
  defeated: boolean
  sprite: string               // emoji or sprite key
  fx?: number                  // live pixel-centre position (set once the monster moves)
  fy?: number
}

export interface Loot {
  id: string
  name: string
  tier: LootTier
  value: number
  position: Position
  roomId: string
  sourcePR: GitPR              // The real merged PR behind this loot
  collected: boolean
  sprite: string
}

export interface Room {
  id: string
  type: RoomType
  x: number                   // grid position
  y: number
  width: number               // in tiles
  height: number
  tiles: Tile[]
  monsters: Monster[]
  loot: Loot[]
  connections: string[]       // connected room ids
  sourceCommit?: GitCommit    // The commit this room represents
  cleared: boolean
  discovered: boolean
}

export interface DungeonGraph {
  rooms: Room[]
  seed: string                // deterministic seed = repo full name
  repoMeta: RepoMeta
  generatedAt: string
}

// ─── Player ───────────────────────────────────────────────────────────────────

export interface PlayerStats {
  hp: number
  maxHp: number
  attack: number
  defense: number
  level: number
  xp: number
  xpToNextLevel: number
}

export interface Player {
  position: Position
  currentRoomId: string
  stats: PlayerStats
  inventory: Loot[]
  defeatedMonsters: string[]  // monster ids
  lastAttackAt?: number       // rAF timestamps, for cooldowns
  lastStepAt?: number
  lastHurtAt?: number
  toast?: { text: string; at: number }  // latest pickup message
}

// ─── Game State ───────────────────────────────────────────────────────────────

export type GamePhase = 'menu' | 'loading' | 'atlas' | 'playing' | 'paused' | 'gameover' | 'victory'

export interface GameState {
  phase: GamePhase
  dungeon: DungeonGraph | null
  player: Player
  repoInput: string
  selectedEntity: Monster | Loot | null   // for the inspector panel
  errorMessage: string | null
  isDemo: boolean
}

// ─── GitHub API Response Shapes ───────────────────────────────────────────────

export interface GithubApiCommit {
  sha: string
  commit: {
    message: string
    author: { name: string; date: string }
  }
  html_url: string
}

export interface GithubApiIssue {
  id: number
  number: number
  title: string
  labels: Array<{ name: string }>
  state: string
  html_url: string
  created_at: string
}

export interface GithubApiPR {
  id: number
  number: number
  title: string
  state: string
  merged_at: string | null
  html_url: string
}

export interface GithubApiRepo {
  full_name: string
  name: string
  owner: { login: string }
  description: string
  stargazers_count: number
  forks_count: number
  open_issues_count: number
  language: string
  html_url: string
}
