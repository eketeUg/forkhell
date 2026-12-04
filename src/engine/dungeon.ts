/**
 * dungeon.ts
 * Deterministically generates a DungeonGraph from GitHub repo data.
 *
 * Mapping rules:
 *  - Commits     → Rooms (1 room per commit, type based on position)
 *  - Open Issues → Monsters (severity from labels)
 *  - Merged PRs  → Loot (tier from PR title keywords)
 *  - Stale issues (>30d old) → Traps / hazards (future feature)
 */

import type {
  DungeonGraph,
  Room,
  Monster,
  Loot,
  Tile,
  Position,
  MonsterTier,
  LootTier,
  RoomType,
  GitCommit,
  GitIssue,
  GitPR,
  RepoMeta,
} from '@/types'

// ─── Seeded RNG (Mulberry32) ──────────────────────────────────────────────────

function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// ─── Monster tier from issue labels ──────────────────────────────────────────

function issueToMonsterTier(issue: GitIssue): MonsterTier {
  const labels = issue.labels.map((l) => l.toLowerCase())
  if (labels.some((l) => ['critical', 'blocker', 'p0', 'urgent', 'security'].includes(l))) return 'boss'
  if (labels.some((l) => ['bug', 'error', 'crash', 'regression'].includes(l))) return 'demon'
  if (labels.some((l) => ['enhancement', 'feature', 'help wanted'].includes(l))) return 'orc'
  return 'goblin'
}

function monsterSprite(tier: MonsterTier): string {
  return { goblin: '👺', orc: '👹', demon: '😈', boss: '💀' }[tier]
}

function monsterStats(tier: MonsterTier): { hp: number; attack: number } {
  return {
    goblin: { hp: 10, attack: 2 },
    orc: { hp: 25, attack: 5 },
    demon: { hp: 50, attack: 10 },
    boss: { hp: 100, attack: 20 },
  }[tier]
}

function monsterName(tier: MonsterTier, issue: GitIssue): string {
  const prefixes: Record<MonsterTier, string> = {
    goblin: 'Bug Sprite',
    orc: 'Feature Brute',
    demon: 'Crash Demon',
    boss: 'BOSS',
  }
  return `${prefixes[tier]} #${issue.number}`
}

// ─── Loot tier from PR keywords ───────────────────────────────────────────────

function prToLootTier(pr: GitPR): LootTier {
  const title = pr.title.toLowerCase()
  if (title.match(/security|fix|patch|critical|hotfix/)) return 'shield'
  if (title.match(/refactor|cleanup|performance|optim/)) return 'weapon'
  if (title.match(/feature|add|implement|new/)) return 'artifact'
  return 'potion'
}

function lootSprite(tier: LootTier): string {
  return { potion: '🧪', weapon: '⚔️', shield: '🛡️', artifact: '💎' }[tier]
}

function lootName(tier: LootTier, pr: GitPR): string {
  const names: Record<LootTier, string> = {
    potion: 'Merge Potion',
    weapon: 'Refactor Blade',
    shield: 'Patch Shield',
    artifact: 'Feature Gem',
  }
  return `${names[tier]} #${pr.number}`
}

// ─── Room tile builder ────────────────────────────────────────────────────────

function buildRoomTiles(width: number, height: number): Tile[] {
  const tiles: Tile[] = []
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const isWall = tx === 0 || ty === 0 || tx === width - 1 || ty === height - 1
      tiles.push({
        x: tx,
        y: ty,
        walkable: !isWall,
        type: isWall ? 'wall' : 'floor',
      })
    }
  }
  return tiles
}

function randomFloorPosition(width: number, height: number, rng: () => number): Position {
  return {
    x: 1 + Math.floor(rng() * (width - 2)),
    y: 1 + Math.floor(rng() * (height - 2)),
  }
}

// ─── Room type from position in commit list ───────────────────────────────────

function commitToRoomType(index: number, total: number): RoomType {
  if (index === 0) return 'entrance'
  if (index === total - 1) return 'boss'
  if (index === Math.floor(total / 2)) return 'exit'
  return index % 4 === 0 ? 'chamber' : 'corridor'
}

// ─── Main generator ───────────────────────────────────────────────────────────

export function generateDungeon(
  meta: RepoMeta,
  commits: GitCommit[],
  issues: GitIssue[],
  prs: GitPR[]
): DungeonGraph {
  const seed = `${meta.owner}/${meta.name}`
  const rng = mulberry32(hashStr(seed))

  // Clamp to a sane dungeon size
  const roomCount = Math.max(5, Math.min(commits.length, 15))
  const usedCommits = commits.slice(0, roomCount)

  // Distribute monsters across rooms
  const issuePool = [...issues]
  // Distribute loot across rooms
  const prPool = prs.filter((p) => p.state === 'merged').slice(0, 15)

  const rooms: Room[] = usedCommits.map((commit, i) => {
    const roomSeed = mulberry32(hashStr(commit.sha))
    const type: RoomType = commitToRoomType(i, roomCount)
    const width = type === 'boss' ? 14 : type === 'chamber' ? 12 : 8 + Math.floor(roomSeed() * 4)
    const height = type === 'boss' ? 10 : type === 'chamber' ? 9 : 6 + Math.floor(roomSeed() * 3)
    const tiles = buildRoomTiles(width, height)

    // Assign 0–3 monsters to this room from issue pool
    const monsterCount = type === 'entrance' ? 0 : type === 'boss' ? 1 : Math.floor(roomSeed() * 3)
    const monsters: Monster[] = []
    for (let m = 0; m < monsterCount && issuePool.length > 0; m++) {
      const issue = issuePool.shift()!
      const tier = issueToMonsterTier(issue)
      const stats = monsterStats(tier)
      monsters.push({
        id: `monster-${issue.id}`,
        name: monsterName(tier, issue),
        tier,
        hp: stats.hp,
        maxHp: stats.hp,
        attack: stats.attack,
        position: randomFloorPosition(width, height, roomSeed),
        roomId: commit.sha,
        sourceIssue: issue,
        defeated: false,
        sprite: monsterSprite(tier),
      })
    }

    // Assign 0–2 loot drops to this room
    const lootCount = type === 'entrance' ? 0 : Math.floor(roomSeed() * 2)
    const loot: Loot[] = []
    for (let l = 0; l < lootCount && prPool.length > 0; l++) {
      const pr = prPool.shift()!
      const tier = prToLootTier(pr)
      loot.push({
        id: `loot-${pr.id}`,
        name: lootName(tier, pr),
        tier,
        value: { potion: 10, weapon: 25, shield: 20, artifact: 50 }[tier],
        position: randomFloorPosition(width, height, roomSeed),
        roomId: commit.sha,
        sourcePR: pr,
        collected: false,
        sprite: lootSprite(tier),
      })
    }

    // Connect to previous room
    const connections: string[] = i > 0 ? [usedCommits[i - 1].sha] : []
    if (i < roomCount - 1) connections.push(usedCommits[i + 1].sha)

    return {
      id: commit.sha,
      type,
      x: i * 2,     // simple linear layout; renderer positions freely
      y: Math.floor(rng() * 3),
      width,
      height,
      tiles,
      monsters,
      loot,
      connections,
      sourceCommit: commit,
      cleared: false,
      discovered: i === 0,
    }
  })

  return {
    rooms,
    seed,
    repoMeta: meta,
    generatedAt: new Date().toISOString(),
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function getRoomById(dungeon: DungeonGraph, id: string): Room | undefined {
  return dungeon.rooms.find((r) => r.id === id)
}

export function isRoomCleared(room: Room): boolean {
  return room.monsters.every((m) => m.defeated)
}

export function dungeonProgress(dungeon: DungeonGraph): number {
  const total = dungeon.rooms.length
  const cleared = dungeon.rooms.filter(isRoomCleared).length
  return Math.round((cleared / total) * 100)
}

// ─── Doors ────────────────────────────────────────────────────────────────────

/** Tile column of the doors in a room (top door → previous room, bottom door → next room). */
export function doorCol(room: Room): number {
  return Math.floor(room.width / 2)
}

/** Linear neighbours: rooms are generated in commit order, so index ± 1. */
export function roomNeighbors(dungeon: DungeonGraph, room: Room): { prev?: Room; next?: Room } {
  const i = dungeon.rooms.findIndex((r) => r.id === room.id)
  return { prev: dungeon.rooms[i - 1], next: dungeon.rooms[i + 1] }
}
