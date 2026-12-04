import React, { useCallback, useEffect, useRef } from 'react'
import type { GameState, Monster, Loot, Room } from '@/types'
import { getRoomById, isRoomCleared, doorCol, roomNeighbors } from '@/engine/dungeon'
import { monsterCenter } from '@/hooks/useGameLoop'

const TILE = 32
const COLORS = {
  floor: '#120405',
  wall: '#5a0a0a',
  player: '#ffb347',
  goblin: '#ff6b35',
  orc: '#e63946',
  demon: '#d9c7a0',
  boss: '#ff006e',
  potion: '#06d6a0',
  weapon: '#ffd60a',
  shield: '#4895ef',
  artifact: '#ff1e2d',
  fog: '#080102',
  doorLight: '#ffa500',
}

interface Props {
  state: GameState
  onEntityClick: (entity: Monster | Loot | null) => void
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number }
interface Decal { x: number; y: number; r: number; a: number }
interface FloatText { x: number; y: number; text: string; life: number }

// ── Procedural stone texture, built once per room ───────────────────────────

const textureCache = new Map<string, HTMLCanvasElement>()

function seeded(str: string) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildRoomTexture(room: Room): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = room.width * TILE
  c.height = room.height * TILE
  const g = c.getContext('2d')!
  const rnd = seeded(room.id)
  const boss = room.type === 'boss'

  for (const tile of room.tiles) {
    const x = tile.x * TILE
    const y = tile.y * TILE
    if (tile.type === 'wall') {
      // bricks: two rows per tile, offset every other row
      g.fillStyle = '#0a0404'
      g.fillRect(x, y, TILE, TILE)
      for (let row = 0; row < 2; row++) {
        const off = (tile.y * 2 + row) % 2 === 0 ? 0 : TILE / 2
        for (let bx = -off; bx < TILE; bx += TILE / 2 + 0.01) {
          const v = 26 + Math.floor(rnd() * 22)
          g.fillStyle = `rgb(${v + (boss ? 18 : 8)},${v * 0.45},${v * 0.4})`
          const w = Math.min(TILE / 2 - 2, TILE - bx - 1)
          const sx = Math.max(x + bx + 1, x + 1)
          g.fillRect(sx, y + row * (TILE / 2) + 1, Math.max(0, w - (sx - (x + bx + 1))), TILE / 2 - 2)
        }
      }
      // grime and moss
      for (let i = 0; i < 4; i++) {
        g.fillStyle = rnd() < 0.3 ? 'rgba(40,60,20,0.35)' : 'rgba(0,0,0,0.35)'
        g.fillRect(x + rnd() * TILE, y + rnd() * TILE, 2 + rnd() * 4, 2 + rnd() * 3)
      }
      // top-lit edge
      g.fillStyle = 'rgba(255,120,80,0.05)'
      g.fillRect(x, y, TILE, 2)
    } else {
      // floor slab
      const v = 14 + Math.floor(rnd() * 8)
      g.fillStyle = `rgb(${v + (boss ? 10 : 4)},${v * 0.55},${v * 0.5})`
      g.fillRect(x, y, TILE, TILE)
      g.strokeStyle = 'rgba(0,0,0,0.65)'
      g.lineWidth = 1
      g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1)
      // speckle
      for (let i = 0; i < 10; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.4)' : 'rgba(120,80,70,0.08)'
        g.fillRect(x + rnd() * TILE, y + rnd() * TILE, 1, 1)
      }
      // cracks
      if (rnd() < 0.22) {
        g.strokeStyle = 'rgba(0,0,0,0.8)'
        g.beginPath()
        let cx = x + rnd() * TILE
        let cy = y + rnd() * TILE
        g.moveTo(cx, cy)
        for (let k = 0; k < 4; k++) {
          cx += (rnd() - 0.5) * 14
          cy += (rnd() - 0.5) * 14
          g.lineTo(cx, cy)
        }
        g.stroke()
      }
      // old dried blood
      if (rnd() < (boss ? 0.25 : 0.08)) {
        g.fillStyle = `rgba(70,0,4,${0.4 + rnd() * 0.4})`
        g.beginPath()
        g.ellipse(x + rnd() * TILE, y + rnd() * TILE, 4 + rnd() * 10, 3 + rnd() * 6, rnd() * 3, 0, Math.PI * 2)
        g.fill()
      }
      // bones and skulls
      if (rnd() < 0.06) {
        g.font = `${12 + Math.floor(rnd() * 6)}px serif`
        g.globalAlpha = 0.55
        g.fillText(rnd() < 0.5 ? '💀' : '🦴', x + 6, y + 22)
        g.globalAlpha = 1
      }
    }
  }

  // wall shadow onto the floor (inner edge)
  const sh = g.createLinearGradient(0, TILE, 0, TILE * 1.8)
  sh.addColorStop(0, 'rgba(0,0,0,0.7)')
  sh.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = sh
  g.fillRect(TILE, TILE, c.width - TILE * 2, TILE * 0.8)

  // chains hanging from the top wall
  for (let i = 0; i < 3; i++) {
    const cx = TILE * (1.5 + rnd() * (room.width - 3))
    if (Math.abs(cx - doorCol(room) * TILE - TILE / 2) < TILE * 1.5) continue
    const len = 3 + Math.floor(rnd() * 5)
    g.strokeStyle = 'rgba(90,80,75,0.8)'
    g.lineWidth = 1.2
    for (let k = 0; k < len; k++) {
      g.beginPath()
      g.ellipse(cx, TILE * 0.8 + k * 5, 1.6, 2.8, k % 2 ? 0 : Math.PI / 2, 0, Math.PI * 2)
      g.stroke()
    }
  }
  return c
}

/** Hooded wanderer holding a torch. Blinks red for a moment after being hurt. */
function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, hurtAt: number) {
  const hurt = performance.now() - hurtAt < 300 && Math.floor(t * 20) % 2 === 0
  const bob = Math.sin(t * 6) * 1
  ctx.save()
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.beginPath()
  ctx.ellipse(x, y + 12, 10, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  // cloak
  ctx.fillStyle = hurt ? '#c4161c' : '#2a2422'
  ctx.strokeStyle = '#000'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x, y - 14 + bob)
  ctx.quadraticCurveTo(x + 11, y - 6 + bob, x + 11, y + 12)
  ctx.lineTo(x - 11, y + 12)
  ctx.quadraticCurveTo(x - 11, y - 6 + bob, x, y - 14 + bob)
  ctx.fill()
  ctx.stroke()
  // hood opening
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.ellipse(x, y - 5 + bob, 5, 6, 0, 0, Math.PI * 2)
  ctx.fill()
  // pale eyes inside the hood
  ctx.fillStyle = '#e8d8c0'
  ctx.fillRect(x - 3, y - 6 + bob, 2, 1.5)
  ctx.fillRect(x + 1, y - 6 + bob, 2, 1.5)
  // torch
  const tx = x + 12
  const ty = y - 4 + bob
  ctx.strokeStyle = '#4a3020'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(tx - 2, ty + 10)
  ctx.lineTo(tx, ty)
  ctx.stroke()
  const f = 0.85 + Math.sin(t * 17) * 0.1 + Math.sin(t * 31) * 0.05
  ctx.shadowColor = '#ff7a1a'
  ctx.shadowBlur = 16
  ctx.fillStyle = '#ff9a2a'
  ctx.beginPath()
  ctx.ellipse(tx, ty - 4, 3.5 * f, 6 * f, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffe08a'
  ctx.beginPath()
  ctx.ellipse(tx, ty - 3, 1.6, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function burst(list: Particle[], x: number, y: number, n: number, power: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = (0.4 + Math.random()) * power
    const max = 500 + Math.random() * 600
    list.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: max, max, size: 1.5 + Math.random() * 3 })
  }
}

export default function GameCanvas({ state, onEntityClick }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawRef = useRef<() => void>(() => {})
  const fx = useRef({
    particles: [] as Particle[],
    decals: {} as Record<string, Decal[]>,
    floats: [] as FloatText[],
    shake: 0,
    flash: 0,
    last: 0,
    prevMonsterHp: {} as Record<string, number>,
    prevPlayerHp: -1,
  })
  const reduced = useRef(
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )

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

    // ── Effects: detect hits / kills / player damage by diffing state ───────
    const f = fx.current
    const now = performance.now()
    const dtMs = f.last ? Math.min(now - f.last, 50) : 16
    f.last = now
    const decals = (f.decals[room.id] ??= [])
    for (const m of room.monsters) {
      const prevHp = f.prevMonsterHp[m.id]
      const { x: cx, y: cy } = monsterCenter(m)
      if (prevHp !== undefined && m.hp < prevHp) {
        const dead = m.defeated
        burst(f.particles, cx, cy, dead ? 40 : 10, dead ? 5 : 3)
        decals.push({ x: cx + (Math.random() - 0.5) * 20, y: cy + (Math.random() - 0.5) * 20, r: dead ? 18 + Math.random() * 14 : 5 + Math.random() * 6, a: 0.7 })
        if (dead) for (let i = 0; i < 6; i++) decals.push({ x: cx + (Math.random() - 0.5) * 50, y: cy + (Math.random() - 0.5) * 50, r: 3 + Math.random() * 7, a: 0.6 })
        f.floats.push({ x: cx, y: cy - 10, text: `-${prevHp - m.hp}`, life: 700 })
        f.shake = Math.max(f.shake, dead ? 12 : 4)
      }
      f.prevMonsterHp[m.id] = m.hp
    }
    if (f.prevPlayerHp >= 0 && state.player.stats.hp < f.prevPlayerHp) {
      burst(f.particles, state.player.position.x, state.player.position.y, 22, 4)
      f.shake = Math.max(f.shake, 14)
      f.flash = 1
    }
    f.prevPlayerHp = state.player.stats.hp
    if (decals.length > 120) decals.splice(0, decals.length - 120)

    for (const p of f.particles) {
      p.x += p.vx * (dtMs / 16); p.y += p.vy * (dtMs / 16)
      p.vy += 0.15 * (dtMs / 16); p.vx *= 0.97
      p.life -= dtMs
      if (p.life <= 0 && p.y < H - 4) decals.push({ x: p.x, y: p.y, r: p.size, a: 0.5 })
    }
    f.particles = f.particles.filter((p) => p.life > 0)
    f.floats.forEach((t) => { t.life -= dtMs; t.y -= 0.5 })
    f.floats = f.floats.filter((t) => t.life > 0)
    f.shake = Math.max(0, f.shake - dtMs * 0.03)
    f.flash = Math.max(0, f.flash - dtMs / 400)

    canvas.style.transform = f.shake > 0.3 && !reduced.current
      ? `translate(${(Math.random() - 0.5) * f.shake * 2}px, ${(Math.random() - 0.5) * f.shake * 2}px)`
      : ''

    // ── Background ──────────────────────────────────────────────────────────
    ctx.fillStyle = COLORS.fog
    ctx.fillRect(0, 0, W, H)

    // ── Tiles: cached stone texture per room ────────────────────────────────
    let tex = textureCache.get(room.id)
    if (!tex) {
      tex = buildRoomTexture(room)
      textureCache.set(room.id, tex)
    }
    ctx.drawImage(tex, 0, 0)

    // wall torches beside the doors, flickering
    {
      const tt = performance.now() / 1000
      const spots = [
        [doorCol(room) * TILE - TILE * 0.6, TILE * 0.55],
        [doorCol(room) * TILE + TILE * 1.6, TILE * 0.55],
        [doorCol(room) * TILE - TILE * 0.6, H - TILE * 0.45],
        [doorCol(room) * TILE + TILE * 1.6, H - TILE * 0.45],
      ]
      spots.forEach(([sx, sy], i) => {
        const fl = 0.8 + Math.sin(tt * 13 + i * 2) * 0.12 + Math.sin(tt * 29 + i) * 0.08
        const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, TILE * 2.2 * fl)
        g.addColorStop(0, 'rgba(255,140,40,0.45)')
        g.addColorStop(1, 'rgba(255,60,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(sx - TILE * 2.5, sy - TILE * 2.5, TILE * 5, TILE * 5)
        ctx.fillStyle = '#2a1a10'
        ctx.fillRect(sx - 2, sy, 4, 8)
        ctx.fillStyle = `rgba(255,${160 + Math.floor(fl * 60)},60,0.95)`
        ctx.beginPath()
        ctx.ellipse(sx, sy - 2, 3 * fl, 6 * fl, 0, 0, Math.PI * 2)
        ctx.fill()
      })
    }

    // ── Blood decals on the floor ───────────────────────────────────────────
    for (const d of decals) {
      ctx.fillStyle = `rgba(110,0,5,${d.a})`
      ctx.beginPath()
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.7, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    // ── Doors (top → previous room, bottom → next room) ─────────────────────
    const { prev: prevRoom, next: nextRoom } = roomNeighbors(state.dungeon, room)
    const dx = doorCol(room) * TILE
    const drawDoor = (y: number, locked: boolean) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(dx, y, TILE, TILE)
      ctx.strokeStyle = locked ? '#8a0f14' : '#d9822b'
      ctx.lineWidth = 2
      ctx.strokeRect(dx + 1, y + 1, TILE - 2, TILE - 2)
      if (locked) {
        ctx.strokeStyle = '#5a0a0a'
        for (let i = 1; i < 4; i++) {
          ctx.beginPath()
          ctx.moveTo(dx + (i * TILE) / 4, y + 3)
          ctx.lineTo(dx + (i * TILE) / 4, y + TILE - 3)
          ctx.stroke()
        }
      } else {
        const g = ctx.createRadialGradient(dx + TILE / 2, y + TILE / 2, 2, dx + TILE / 2, y + TILE / 2, TILE)
        g.addColorStop(0, 'rgba(255,120,30,0.55)')
        g.addColorStop(1, 'rgba(255,120,30,0)')
        ctx.fillStyle = g
        ctx.fillRect(dx - TILE / 2, y - TILE / 2, TILE * 2, TILE * 2)
      }
    }
    if (prevRoom) drawDoor(0, false)
    if (nextRoom) drawDoor(H - TILE, !isRoomCleared(room))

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
    const tNow = performance.now() / 1000
    const px0 = state.player.position
    const SCALE: Record<string, number> = { goblin: 1, orc: 1.25, demon: 1.35, boss: 2 }
    for (const monster of room.monsters) {
      if (monster.defeated) continue
      const c = monsterCenter(monster)
      const seed = monster.id.length * 1.7 + monster.sourceIssue.number
      const near = Math.hypot(px0.x - c.x, px0.y - c.y) < TILE * 7
      const sc = SCALE[monster.tier] * (1 + Math.sin(tNow * 2.2 + seed) * 0.04) // breathing
      const jx = near ? (Math.random() - 0.5) * 2 : 0                               // twitch when hunting
      const jy = near ? (Math.random() - 0.5) * 2 : 0
      const px = c.x + jx
      const py = c.y + jy + Math.sin(tNow * 1.5 + seed) * 1.5

      // blood-red aura on the floor
      const auraR = TILE * sc * (0.9 + Math.sin(tNow * (near ? 7 : 2.5) + seed) * 0.15)
      const aura = ctx.createRadialGradient(px, py, 2, px, py, auraR)
      aura.addColorStop(0, monster.tier === 'boss' ? 'rgba(255,0,30,0.55)' : 'rgba(180,0,10,0.4)')
      aura.addColorStop(1, 'rgba(120,0,0,0)')
      ctx.fillStyle = aura
      ctx.fillRect(px - auraR, py - auraR, auraR * 2, auraR * 2)

      // HP bar
      const barW = TILE * Math.min(sc, 1.6)
      const barY = py - TILE * sc * 0.5 - 8
      const hpPct = monster.hp / monster.maxHp
      ctx.fillStyle = '#1a0000'
      ctx.fillRect(px - barW / 2, barY, barW, 4)
      ctx.fillStyle = hpPct > 0.5 ? '#b3121b' : hpPct > 0.25 ? '#ff4d1a' : '#ff1e2d'
      ctx.fillRect(px - barW / 2, barY, barW * hpPct, 4)

      // Sprite: dark, tinted red, and larger by tier
      ctx.save()
      ctx.shadowColor = '#ff0010'
      ctx.shadowBlur = monster.tier === 'boss' ? 26 : 14
      ctx.font = `${Math.round((TILE - 4) * sc)}px serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.filter = 'saturate(1.6) contrast(1.3) brightness(0.8) hue-rotate(-20deg)'
      ctx.fillText(monster.sprite, px, py)
      ctx.filter = 'none'
      ctx.restore()

      // Boss: slow drip of blood under it
      if (monster.tier === 'boss') {
        const drip = (tNow * 30 + seed * 10) % 40
        ctx.fillStyle = 'rgba(160,0,10,0.8)'
        ctx.fillRect(px - 6, py + TILE * sc * 0.35 + drip, 2, 4)
        ctx.fillRect(px + 8, py + TILE * sc * 0.35 + ((drip + 17) % 40), 2, 4)
      }
    }

    // ── Player ──────────────────────────────────────────────────────────────
    const { x, y } = state.player.position
    drawPlayer(ctx, x, y, performance.now() / 1000, (state.player.lastHurtAt ?? -1e9))

    // ── Torchlight: darkness everywhere except around the player ────────────
    const t = performance.now() / 1000
    const flick = 1 + Math.sin(t * 11) * 0.03 + Math.sin(t * 23.7) * 0.02
    const r = TILE * 5 * flick
    const grad = ctx.createRadialGradient(x, y, TILE * 0.8, x, y, r)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.45, 'rgba(20,0,0,0.55)')
    grad.addColorStop(1, 'rgba(0,0,0,0.96)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    // warm torch tint
    const warm = ctx.createRadialGradient(x, y, 0, x, y, r * 0.8)
    warm.addColorStop(0, 'rgba(255,90,20,0.14)')
    warm.addColorStop(1, 'rgba(255,90,20,0)')
    ctx.fillStyle = warm
    ctx.fillRect(0, 0, W, H)

    // ── Eyes glowing in the dark (drawn above the darkness) ─────────────────
    for (const monster of room.monsters) {
      if (monster.defeated) continue
      const c = monsterCenter(monster)
      const dist = Math.hypot(x - c.x, y - c.y)
      if (dist < r * 0.55) continue // already lit by the torch
      const seed = monster.sourceIssue.number
      if (Math.sin(t * 0.9 + seed * 3.1) > 0.93) continue // blink
      const hunting = dist < TILE * 7
      const big = monster.tier === 'boss' ? 1.8 : monster.tier === 'goblin' ? 0.8 : 1.1
      const alpha = hunting ? 1 : 0.6
      ctx.save()
      ctx.shadowColor = '#ff0010'
      ctx.shadowBlur = hunting ? 14 : 8
      ctx.fillStyle = `rgba(255,${hunting ? 20 : 50},20,${alpha})`
      const gap = 5 * big
      ctx.beginPath()
      ctx.ellipse(c.x - gap, c.y - 3, 2.6 * big, 1.5 * big, -0.3, 0, Math.PI * 2)
      ctx.ellipse(c.x + gap, c.y - 3, 2.6 * big, 1.5 * big, 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // ── Blood particles + damage numbers (above the darkness) ───────────────
    for (const p of f.particles) {
      ctx.fillStyle = `rgba(${150 + Math.floor(Math.random() * 60)},0,8,${Math.min(1, p.life / p.max + 0.2)})`
      ctx.fillRect(p.x, p.y, p.size, p.size)
    }
    ctx.font = '20px Creepster, fantasy'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const t of f.floats) {
      ctx.fillStyle = `rgba(255,40,40,${Math.min(1, t.life / 300)})`
      ctx.fillText(t.text, t.x, t.y)
    }
    if (f.flash > 0) {
      const fl = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.8)
      fl.addColorStop(0, 'rgba(160,0,0,0)')
      fl.addColorStop(1, `rgba(200,0,0,${f.flash * 0.6})`)
      ctx.fillStyle = fl
      ctx.fillRect(0, 0, W, H)
    }

  }, [state])

  drawRef.current = draw
  useEffect(() => {
    let raf = 0
    const loop = () => { drawRef.current(); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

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

  // Scale the small pixel room up to fill the space between the HUD and the bottom bar.
  const curRoom = state.dungeon ? getRoomById(state.dungeon, state.player.currentRoomId) : undefined
  const rw = (curRoom?.width ?? 10) * TILE
  const rh = (curRoom?.height ?? 8) * TILE
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const scale = Math.max(1, Math.min((vw - 160) / rw, (vh - 230) / rh, 2.5))

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{
        display: 'block',
        imageRendering: 'pixelated',
        width: Math.floor(rw * scale),
        height: Math.floor(rh * scale),
        cursor: 'crosshair',
        border: '3px solid #1a0505',
        outline: '1px solid #5a0a0a',
        borderRadius: 2,
        boxShadow: '0 0 60px #8a000088, 0 0 0 6px #050000, 0 0 0 7px #2a0a0a',
      }}
    />
  )
}
