/**
 * Spooky sound for the CLI, with no audio files shipped: each sound is synthesised into a small WAV
 * (cached in the OS temp folder) and played in the background by the system player:
 * afplay on macOS, paplay/aplay on Linux, PowerShell's SoundPlayer on Windows.
 * Off when not on a terminal, in CI, with FORKHELL_NO_SOUND=1 or --mute, or after `sound off`.
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export type SoundName = 'thunder' | 'toll' | 'scream' | 'growl' | 'heartbeat' | 'drip'

const RATE = 22050
let enabled = !!process.stderr.isTTY && !process.env.CI && !process.env.FORKHELL_NO_SOUND && !process.argv.includes('--mute')

export function setSound(on: boolean) {
  enabled = on
}
export function soundOn() {
  return enabled
}

// ─── synthesis ────────────────────────────────────────────────────────────────

function buffer(seconds: number) {
  return new Float32Array(Math.ceil(seconds * RATE))
}

/** Seeded noise so every machine gets the same sound. */
function noiseGen(seed = 1) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s / 0xffffffff) * 2 - 1
  }
}

function tone(out: Float32Array, at: number, dur: number, f0: number, f1: number, gain: number, shape: 'sine' | 'saw' | 'square' = 'sine', decay = 4, vibrato = 0) {
  let phase = 0
  const start = Math.floor(at * RATE)
  const n = Math.floor(dur * RATE)
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / n
    const f = f0 * Math.pow(f1 / f0, t) + (vibrato ? Math.sin((i / RATE) * 2 * Math.PI * 7) * vibrato : 0)
    phase += f / RATE
    const p = phase % 1
    const w = shape === 'sine' ? Math.sin(2 * Math.PI * p) : shape === 'saw' ? 2 * p - 1 : p < 0.5 ? 1 : -1
    const env = Math.min(1, i / (0.01 * RATE)) * Math.exp(-decay * t)
    out[start + i] += w * env * gain
  }
}

/** Noise through a one-pole filter. `lowpass` near 1 = darker, `highpass` true = hiss. */
function noise(out: Float32Array, at: number, dur: number, gain: number, lowpass: number, highpass = false, decay = 3, wobble = 0, seed = 7) {
  const rnd = noiseGen(seed)
  let y = 0
  const start = Math.floor(at * RATE)
  const n = Math.floor(dur * RATE)
  for (let i = 0; i < n && start + i < out.length; i++) {
    const x = rnd()
    y = lowpass * y + (1 - lowpass) * x
    const v = highpass ? x - y : y
    const t = i / n
    const roll = wobble ? 0.6 + 0.4 * Math.sin(t * Math.PI * wobble) ** 2 : 1
    const env = Math.min(1, i / (0.005 * RATE)) * Math.exp(-decay * t) * roll
    out[start + i] += v * env * gain
  }
}

const RECIPES: Record<SoundName, () => Float32Array> = {
  thunder: () => {
    const b = buffer(3.2)
    noise(b, 0, 0.25, 0.9, 0.2, true, 8, 0, 3) // crack
    noise(b, 0.05, 3.1, 2.8, 0.985, false, 1.6, 5, 11) // rolling rumble
    tone(b, 0, 2.6, 52, 34, 0.35, 'sine', 1.5) // sub boom
    return b
  },
  toll: () => {
    const b = buffer(3)
    // church bell: inharmonic partials of a low fundamental
    for (const [ratio, g] of [[0.5, 0.35], [1, 0.5], [1.19, 0.25], [1.56, 0.2], [2, 0.18], [2.51, 0.1], [2.66, 0.08]]) {
      tone(b, 0, 3, 196 * ratio, 196 * ratio * 0.998, g, 'sine', 2.2 + ratio)
    }
    return b
  },
  scream: () => {
    const b = buffer(1.3)
    for (const [f, g] of [[1180, 0.12], [1250, 0.1], [1320, 0.08], [880, 0.08]]) tone(b, 0, 1.2, f, f * 0.35, g, 'saw', 2.5, 40)
    noise(b, 0, 1.0, 0.35, 0.5, true, 3, 0, 5)
    tone(b, 0, 0.9, 70, 30, 0.5, 'sine', 3)
    return b
  },
  growl: () => {
    const b = buffer(0.9)
    tone(b, 0, 0.85, 78, 38, 0.35, 'saw', 2, 6)
    noise(b, 0, 0.8, 0.6, 0.95, false, 2.5, 3, 9)
    return b
  },
  heartbeat: () => {
    const b = buffer(1.1)
    tone(b, 0, 0.22, 62, 38, 0.9, 'sine', 5)
    tone(b, 0.2, 0.26, 54, 32, 0.7, 'sine', 5)
    return b
  },
  drip: () => {
    const b = buffer(0.7)
    tone(b, 0, 0.12, 1500, 900, 0.35, 'sine', 6)
    tone(b, 0.2, 0.15, 1460, 860, 0.15, 'sine', 6)
    tone(b, 0.42, 0.2, 1420, 820, 0.07, 'sine', 6)
    return b
  },
}

function wav(samples: Float32Array): Buffer {
  let peak = 0
  for (const s of samples) peak = Math.max(peak, Math.abs(s))
  const norm = peak > 0 ? 0.85 / peak : 1
  const data = Buffer.alloc(samples.length * 2)
  samples.forEach((s, i) => data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(s * norm * 32767))), i * 2))
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + data.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20) // PCM
  h.writeUInt16LE(1, 22) // mono
  h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

const DIR = join(tmpdir(), 'forkhell-sounds-v1')

function fileFor(name: SoundName): string | null {
  try {
    const p = join(DIR, `${name}.wav`)
    if (!existsSync(p)) {
      mkdirSync(DIR, { recursive: true })
      writeFileSync(p, wav(RECIPES[name]()))
    }
    return p
  } catch {
    return null
  }
}

// ─── playback ─────────────────────────────────────────────────────────────────

function player(file: string, volume: number): Array<[string, string[]]> {
  if (process.platform === 'darwin') return [['afplay', ['-v', String(volume), file]]]
  if (process.platform === 'win32') return [['powershell', ['-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`]]]
  return [['paplay', [file]], ['aplay', ['-q', file]]]
}

/** Play a sound in the background. Never throws and never blocks; does nothing when sound is off. */
export function play(name: SoundName, volume = 0.6) {
  if (!enabled) return
  const file = fileFor(name)
  if (!file) return
  const tryNext = (list: Array<[string, string[]]>) => {
    const [cmd, args] = list[0] ?? []
    if (!cmd) return
    try {
      const child = spawn(cmd, args, { stdio: 'ignore', detached: true })
      child.on('error', () => tryNext(list.slice(1)))
      child.unref()
    } catch {
      tryNext(list.slice(1))
    }
  }
  tryNext(player(file, volume))
}
