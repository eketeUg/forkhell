import React, { useCallback, useEffect, useRef } from 'react'
import type { GameState, Monster, Loot } from '@/types'
import { getRoomById } from '@/engine/dungeon'

const TILE = 32
const COLORS = {
  floor: '#1a0a2e',
  wall: '#3d1a6e',
  player: '#00ff88',
  goblin: '#ff6b35',
  orc: '#e63946',
  demon: '#c77dff',
  boss: '#ff006e',
  potion: '#06d6a0',
  weapon: '#ffd60a',
  shield: '#4895ef',
  artifact: '#f72585',
  fog: '#0d0117',
  doorLight: '#ffa500',
}

interface Props {
  state: GameState
  onEntityClick: (entity: Monster | Loot | null) => void
}

export default function GameCanvas({ state, onEntityClick }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !state.dungeon) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const room = getRoomById(state.dungeon, state.player.currentRoomId)
    if (!room) return

    const W = room.width * TILE
    const H = room.height * TILE
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
    }

    // ── Background ──────────────────────────────────────────────────────────
    ctx.fillStyle = COLORS.fog
    ctx.fillRect(0, 0, W, H)

    // ── Tiles ───────────────────────────────────────────────────────────────
    for (const tile of room.tiles) {
      ctx.fillStyle = tile.type === 'wall' ? COLORS.wall : COLORS.floor
      ctx.fillRect(tile.x * TILE, tile.y * TILE, TILE, TILE)
      if (tile.type === 'wall') {
        ctx.strokeStyle = '#5b2d8e'
        ctx.lineWidth = 1
        ctx.strokeRect(tile.x * TILE, tile.y * TILE, TILE, TILE)
      }
    }

    // ── Door hints (connections) ─────────────────────────────────────────────
    if (room.connections.length > 0) {
      ctx.fillStyle = COLORS.doorLight
      ctx.fillRect(Math.floor(room.width / 2) * TILE, 0, TILE, 4)
      ctx.fillRect(Math.floor(room.width / 2) * TILE, H - 4, TILE, 4)
    }

    // ── Loot ────────────────────────────────────────────────────────────────
    ctx.font = `${TILE - 4}px serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const loot of room.loot) {
      if (loot.collected) continue
      const px = loot.position.x * TILE + TILE / 2
      const py = loot.position.y * TILE + TILE / 2
      // Glow
      ctx.shadowColor = COLORS[loot.tier]
      ctx.shadowBlur = 12
      ctx.fillText(loot.sprite, px, py)
      ctx.shadowBlur = 0
    }

    // ── Monsters ────────────────────────────────────────────────────────────
    for (const monster of room.monsters) {
      if (monster.defeated) continue
      const px = monster.position.x * TILE + TILE / 2
      const py = monster.position.y * TILE + TILE / 2

      // HP bar
      const barW = TILE - 4
      const hpPct = monster.hp / monster.maxHp
      ctx.fillStyle = '#333'
      ctx.fillRect(px - barW / 2, py - TILE / 2 - 6, barW, 4)
      ctx.fillStyle = hpPct > 0.5 ? '#00ff88' : hpPct > 0.25 ? '#ffd60a' : '#ff006e'
      ctx.fillRect(px - barW / 2, py - TILE / 2 - 6, barW * hpPct, 4)

      // Sprite
      ctx.shadowColor = COLORS[monster.tier]
      ctx.shadowBlur = 10
      ctx.fillText(monster.sprite, px, py)
      ctx.shadowBlur = 0
    }

    // ── Player ──────────────────────────────────────────────────────────────
    const { x, y } = state.player.position
    ctx.shadowColor = COLORS.player
    ctx.shadowBlur = 20
    ctx.fillStyle = COLORS.player
    ctx.beginPath()
    ctx.arc(x, y, TILE / 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0

    // HP indicator above player
    ctx.fillStyle = '#fff'
    ctx.font = '10px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(
      `${state.player.stats.hp}/${state.player.stats.maxHp}`,
      x,
      y - TILE / 2
    )
  }, [state])

  useEffect(() => {
    draw()
  }, [draw])

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!state.dungeon) return
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const mx = (e.clientX - rect.left) * (canvas.width / rect.width)
      const my = (e.clientY - rect.top) * (canvas.height / rect.height)
      const tileX = Math.floor(mx / TILE)
      const tileY = Math.floor(my / TILE)

      const room = getRoomById(state.dungeon, state.player.currentRoomId)
      if (!room) return

      const monster = room.monsters.find(
        (m) => !m.defeated && m.position.x === tileX && m.position.y === tileY
      )
      if (monster) { onEntityClick(monster); return }

      const loot = room.loot.find(
        (l) => !l.collected && l.position.x === tileX && l.position.y === tileY
      )
      if (loot) { onEntityClick(loot); return }

      onEntityClick(null)
    },
    [state, onEntityClick]
  )

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{
        display: 'block',
        imageRendering: 'pixelated',
        maxWidth: '100%',
        cursor: 'crosshair',
        border: '2px solid #3d1a6e',
        borderRadius: 4,
        boxShadow: '0 0 32px #7b2ff755',
      }}
    />
  )
}
