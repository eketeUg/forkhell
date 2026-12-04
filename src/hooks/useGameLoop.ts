/**
 * useGameLoop.ts
 * Drives the main requestAnimationFrame game loop.
 * Handles movement, combat, monster AI, door transitions, loot and level-ups.
 */

import { useEffect, useRef, useCallback } from 'react'
import type { GameState, Monster, Position, MonsterTier, LootTier } from '@/types'
import { getRoomById, isRoomCleared, doorCol, roomNeighbors } from '@/engine/dungeon'
import { SFX } from '@/engine/audio'

const PLAYER_SPEED = 4           // px per frame
const TILE_SIZE = 32             // px
const ATTACK_RANGE = TILE_SIZE * 1.5
const ATTACK_COOLDOWN = 350      // ms between swings
const STEP_COOLDOWN = 260        // ms between footstep sounds
const HURT_INVULN = 800          // ms of invulnerability after a hit
const CONTACT_RANGE = 26         // px between centres for a monster to hit

const MONSTER_AI: Record<MonsterTier, { aggro: number; speed: number }> = {
  goblin: { aggro: TILE_SIZE * 5, speed: 1.9 },
  orc:    { aggro: TILE_SIZE * 6, speed: 1.3 },
  demon:  { aggro: TILE_SIZE * 7, speed: 1.7 },
  boss:   { aggro: TILE_SIZE * 9, speed: 1.1 },
}

type Dispatch = (updater: (prev: GameState) => GameState) => void

function distance(a: Position, b: Position): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val))
}

/** Apply a loot drop to the player's stats. Returns a short message for the toast. */
function applyLoot(stats: GameState['player']['stats'], tier: LootTier, name: string): string {
  switch (tier) {
    case 'potion': {
      const heal = Math.min(30, stats.maxHp - stats.hp)
      stats.hp += heal
      return `${name}: +${heal} HP`
    }
    case 'weapon':
      stats.attack += 2
      return `${name}: +2 ATK`
    case 'shield':
      stats.defense += 2
      return `${name}: +2 DEF`
    case 'artifact':
      stats.xp += 30
      stats.attack += 1
      stats.defense += 1
      return `${name}: +30 XP, +1 ATK, +1 DEF`
  }
}

/** Pixel-centre of a monster (live position once it has moved, else its tile centre). */
export function monsterCenter(m: Monster): Position {
  return {
    x: m.fx ?? m.position.x * TILE_SIZE + TILE_SIZE / 2,
    y: m.fy ?? m.position.y * TILE_SIZE + TILE_SIZE / 2,
  }
}

export function useKeyboard() {
  const keys = useRef<Set<string>>(new Set())
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return  // don't steal input focus
      keys.current.add(e.key)
      e.preventDefault()
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])
  return keys
}

export function useGameLoop(state: GameState, dispatch: Dispatch) {
  const keys = useKeyboard()
  const rafRef = useRef<number>(0)
  const lastTime = useRef<number>(0)

  const tick = useCallback(
    (timestamp: number) => {
      if (state.phase !== 'playing' || !state.dungeon) {
        lastTime.current = timestamp
        rafRef.current = requestAnimationFrame(tick)
        return
      }

      const dt = Math.min((timestamp - (lastTime.current || timestamp)) / 16.67, 3) // cap at 3× slow
      lastTime.current = timestamp

      // Snapshot keys so a StrictMode double-call of the updater sees identical input.
      const pressed = new Set(keys.current)

      dispatch((prev) => {
        if (prev.phase !== 'playing' || !prev.dungeon) return prev

        let player = { ...prev.player, stats: { ...prev.player.stats } }
        const pos = { ...player.position }
        let room = getRoomById(prev.dungeon, player.currentRoomId)
        if (!room) return prev
        const dungeon = prev.dungeon
        const { prev: prevRoom, next: nextRoom } = roomNeighbors(dungeon, room)
        const roomDone = isRoomCleared(room)

        // ── Movement ──────────────────────────────────────────────────────────
        let moved = false
        if (pressed.has('ArrowLeft') || pressed.has('a') || pressed.has('A')) { pos.x -= PLAYER_SPEED * dt; moved = true }
        if (pressed.has('ArrowRight') || pressed.has('d') || pressed.has('D')) { pos.x += PLAYER_SPEED * dt; moved = true }
        if (pressed.has('ArrowUp') || pressed.has('w') || pressed.has('W')) { pos.y -= PLAYER_SPEED * dt; moved = true }
        if (pressed.has('ArrowDown') || pressed.has('s') || pressed.has('S')) { pos.y += PLAYER_SPEED * dt; moved = true }

        // Doors: only walkable inside the door column. The forward door is sealed until the room is cleared.
        const dc = doorCol(room)
        const inDoorCol = Math.floor(pos.x / TILE_SIZE) === dc
        const backOpen = !!prevRoom && inDoorCol
        const fwdOpen = !!nextRoom && inDoorCol && roomDone
        const fwdSealed = !!nextRoom && inDoorCol && !roomDone

        let transition: 'prev' | 'next' | null = null
        if (moved) {
          pos.x = clamp(pos.x, TILE_SIZE, (room.width - 2) * TILE_SIZE)
          const minY = backOpen ? 0 : TILE_SIZE
          const maxY = fwdOpen ? (room.height - 1) * TILE_SIZE : (room.height - 2) * TILE_SIZE
          const wantedY = pos.y
          pos.y = clamp(pos.y, minY, maxY)
          if (fwdSealed && wantedY > (room.height - 2) * TILE_SIZE + 6) {
            SFX.locked(Math.floor(timestamp / 400))
          }
          if (backOpen && pos.y <= 2) transition = 'prev'
          if (fwdOpen && pos.y >= (room.height - 1) * TILE_SIZE - 2) transition = 'next'

          if (timestamp - (player.lastStepAt ?? 0) > STEP_COOLDOWN) {
            SFX.step()
            player.lastStepAt = timestamp
          }
          player.position = pos
        }

        // ── Room transition ───────────────────────────────────────────────────
        if (transition) {
          const target = transition === 'next' ? nextRoom! : prevRoom!
          SFX.door(timestamp)
          player.currentRoomId = target.id
          player.position = {
            x: doorCol(target) * TILE_SIZE,
            y: transition === 'next' ? TILE_SIZE * 1.3 : (target.height - 2) * TILE_SIZE - TILE_SIZE * 0.3,
          }
          player.lastHurtAt = timestamp // brief grace period on arrival
          const rooms = dungeon.rooms.map((r) => (r.id === target.id ? { ...r, discovered: true } : r))
          return { ...prev, player, selectedEntity: null, dungeon: { ...dungeon, rooms } }
        }

        // ── Attack (Space / Enter) with cooldown ──────────────────────────────
        let swung = false
        if ((pressed.has(' ') || pressed.has('Enter')) && timestamp - (player.lastAttackAt ?? -1e9) >= ATTACK_COOLDOWN) {
          swung = true
          player.lastAttackAt = timestamp
          SFX.once('attack', timestamp, () => SFX.attack())
        }

        // ── Monsters: chase, contact damage, take hits ───────────────────────
        let hurtNow = false
        let gotAggro = false
        const monsters = room.monsters.map((m) => {
          if (m.defeated) return m
          let cur = m
          const c = monsterCenter(cur)

          // player attack
          if (swung && distance(player.position, c) <= ATTACK_RANGE) {
            const newHp = cur.hp - player.stats.attack
            if (newHp <= 0) {
              SFX.once('death', timestamp, () => SFX.death())
              player.stats.xp += cur.tier === 'boss' ? 100 : cur.tier === 'demon' ? 40 : cur.tier === 'orc' ? 20 : 10
              return { ...cur, hp: 0, defeated: true }
            }
            SFX.once('hit', timestamp, () => SFX.hit())
            cur = { ...cur, hp: newHp }
          }

          // chase
          const ai = MONSTER_AI[cur.tier]
          const d = distance(player.position, c)
          if (d < ai.aggro && d > CONTACT_RANGE * 0.8) {
            if (d > ai.aggro * 0.85) gotAggro = true
            const nx = c.x + ((player.position.x - c.x) / d) * ai.speed * dt
            const ny = c.y + ((player.position.y - c.y) / d) * ai.speed * dt
            const fx = clamp(nx, TILE_SIZE * 1.5, (room!.width - 1) * TILE_SIZE - TILE_SIZE / 2)
            const fy = clamp(ny, TILE_SIZE * 1.5, (room!.height - 1) * TILE_SIZE - TILE_SIZE / 2)
            cur = {
              ...cur,
              fx,
              fy,
              position: { x: Math.floor(fx / TILE_SIZE), y: Math.floor(fy / TILE_SIZE) },
            }
          }

          // contact damage
          if (distance(player.position, monsterCenter(cur)) <= CONTACT_RANGE &&
              timestamp - (player.lastHurtAt ?? -1e9) >= HURT_INVULN) {
            const dmg = Math.max(1, cur.attack - player.stats.defense)
            player.stats.hp = Math.max(0, player.stats.hp - dmg)
            player.lastHurtAt = timestamp
            hurtNow = true
            // knock the player back, away from the monster
            const mc = monsterCenter(cur)
            const kd = Math.max(1, distance(player.position, mc))
            player.position = {
              x: clamp(player.position.x + ((player.position.x - mc.x) / kd) * 28, TILE_SIZE, (room!.width - 2) * TILE_SIZE),
              y: clamp(player.position.y + ((player.position.y - mc.y) / kd) * 28, TILE_SIZE, (room!.height - 2) * TILE_SIZE),
            }
          }
          return cur
        })

        if (hurtNow) SFX.hurt(timestamp)
        if (gotAggro) SFX.growl(Math.floor(timestamp / 3000))

        room = { ...room, monsters, cleared: monsters.every((m) => m.defeated) }
        const roomId = room.id

        // ── Loot pickup (walk over) ───────────────────────────────────────────
        const loot = room.loot.map((l) => {
          if (l.collected) return l
          const lc = { x: l.position.x * TILE_SIZE + TILE_SIZE / 2, y: l.position.y * TILE_SIZE + TILE_SIZE / 2 }
          if (distance(player.position, lc) < TILE_SIZE * 0.8) {
            SFX.once('loot', timestamp, () => SFX.loot())
            player.inventory = [...player.inventory, l]
            player.toast = { text: applyLoot(player.stats, l.tier, l.name), at: timestamp }
            return { ...l, collected: true }
          }
          return l
        })
        room = { ...room, loot }
        const updatedRooms = dungeon.rooms.map((r) => (r.id === roomId ? room! : r))

        // ── Level up ─────────────────────────────────────────────────────────
        const stats = player.stats
        if (stats.xp >= stats.xpToNextLevel) {
          stats.level += 1
          stats.xp -= stats.xpToNextLevel
          stats.xpToNextLevel = Math.floor(stats.xpToNextLevel * 1.5)
          stats.maxHp += 10
          stats.hp = stats.maxHp
          stats.attack += 2
          SFX.once('levelUp', timestamp, () => SFX.levelUp())
        }

        // ── Game over / victory ──────────────────────────────────────────────
        if (stats.hp <= 0) {
          return { ...prev, phase: 'gameover', player, dungeon: { ...dungeon, rooms: updatedRooms } }
        }
        const totalMonsters = updatedRooms.reduce((n, r) => n + r.monsters.length, 0)
        const inLastRoom = updatedRooms[updatedRooms.length - 1].id === roomId
        const allCleared = updatedRooms.every(isRoomCleared) && (totalMonsters > 0 || inLastRoom)

        return {
          ...prev,
          phase: allCleared ? 'victory' : prev.phase,
          player,
          dungeon: { ...dungeon, rooms: updatedRooms },
        }
      })

      rafRef.current = requestAnimationFrame(tick)
    },
    [state.phase, state.dungeon, dispatch, keys]
  )

  useEffect(() => {
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [tick])
}
