/**
 * useGameLoop.ts
 * Drives the main requestAnimationFrame game loop.
 * Returns dispatch helpers for game actions.
 */

import { useEffect, useRef, useCallback } from 'react'
import type { GameState, Position } from '@/types'
import { getRoomById, isRoomCleared } from '@/engine/dungeon'
import { SFX } from '@/engine/audio'

const PLAYER_SPEED = 4           // px per frame
const TILE_SIZE = 32             // px
const ATTACK_RANGE = TILE_SIZE * 1.5

type Dispatch = (updater: (prev: GameState) => GameState) => void

function distance(a: Position, b: Position): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val))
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
        rafRef.current = requestAnimationFrame(tick)
        return
      }

      const dt = Math.min((timestamp - lastTime.current) / 16.67, 3) // cap at 3× slow
      lastTime.current = timestamp

      dispatch((prev) => {
        if (prev.phase !== 'playing' || !prev.dungeon) return prev

        const player = { ...prev.player }
        const pos = { ...player.position }
        const room = getRoomById(prev.dungeon, player.currentRoomId)

        if (!room) return prev

        // ── Movement ──────────────────────────────────────────────────────────
        const pressed = keys.current
        let moved = false
        if (pressed.has('ArrowLeft') || pressed.has('a') || pressed.has('A')) { pos.x -= PLAYER_SPEED * dt; moved = true }
        if (pressed.has('ArrowRight') || pressed.has('d') || pressed.has('D')) { pos.x += PLAYER_SPEED * dt; moved = true }
        if (pressed.has('ArrowUp') || pressed.has('w') || pressed.has('W')) { pos.y -= PLAYER_SPEED * dt; moved = true }
        if (pressed.has('ArrowDown') || pressed.has('s') || pressed.has('S')) { pos.y += PLAYER_SPEED * dt; moved = true }

        if (moved) {
          // Simple boundary clamp — proper collision coming in Day 2
          pos.x = clamp(pos.x, TILE_SIZE, (room.width - 2) * TILE_SIZE)
          pos.y = clamp(pos.y, TILE_SIZE, (room.height - 2) * TILE_SIZE)
          SFX.step()
          player.position = pos
        }

        // ── Attack (Space / Enter) ────────────────────────────────────────────
        if (pressed.has(' ') || pressed.has('Enter')) {
          const updatedRooms = prev.dungeon.rooms.map((r) => {
            if (r.id !== player.currentRoomId) return r
            const updatedMonsters = r.monsters.map((m) => {
              if (m.defeated) return m
              if (distance(player.position, { x: m.position.x * TILE_SIZE, y: m.position.y * TILE_SIZE }) > ATTACK_RANGE) return m
              const newHp = m.hp - player.stats.attack
              SFX.attack()
              if (newHp <= 0) {
                SFX.death()
                player.stats.xp += m.tier === 'boss' ? 100 : m.tier === 'demon' ? 40 : m.tier === 'orc' ? 20 : 10
                return { ...m, hp: 0, defeated: true }
              }
              return { ...m, hp: newHp }
            })
            return { ...r, monsters: updatedMonsters, cleared: updatedMonsters.every((m) => m.defeated) }
          })

          return {
            ...prev,
            player,
            dungeon: { ...prev.dungeon, rooms: updatedRooms },
          }
        }

        // ── Loot pickup (walk over) ───────────────────────────────────────────
        const updatedRooms = prev.dungeon.rooms.map((r) => {
          if (r.id !== player.currentRoomId) return r
          const updatedLoot = r.loot.map((l) => {
            if (l.collected) return l
            if (distance(player.position, { x: l.position.x * TILE_SIZE, y: l.position.y * TILE_SIZE }) < TILE_SIZE) {
              SFX.loot()
              player.inventory = [...player.inventory, l]
              return { ...l, collected: true }
            }
            return l
          })
          return { ...r, loot: updatedLoot }
        })

        // ── Level up ─────────────────────────────────────────────────────────
        const stats = { ...player.stats }
        if (stats.xp >= stats.xpToNextLevel) {
          stats.level += 1
          stats.xp -= stats.xpToNextLevel
          stats.xpToNextLevel = Math.floor(stats.xpToNextLevel * 1.5)
          stats.maxHp += 10
          stats.hp = stats.maxHp
          stats.attack += 2
          SFX.levelUp()
        }
        player.stats = stats

        // ── Check victory ────────────────────────────────────────────────────
        const allCleared = updatedRooms.every(isRoomCleared)

        return {
          ...prev,
          phase: allCleared ? 'victory' : prev.phase,
          player,
          dungeon: { ...prev.dungeon, rooms: updatedRooms },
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
