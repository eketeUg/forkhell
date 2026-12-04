/**
 * audio.ts
 * Procedural horror audio using the Web Audio API. No external assets.
 *  - SFX: short one-shots (attacks, hurt, doors, growls)
 *  - Ambient: low drone, random drips / whispers / distant growls, heartbeat
 */

let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = false
let noiseBuf: AudioBuffer | null = null

function getCtx(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 1
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function out(): AudioNode {
  getCtx()
  return master!
}

function noise(): AudioBuffer {
  const ac = getCtx()
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

function beep(
  freq: number,
  duration: number,
  type: OscillatorType = 'square',
  gainVal = 0.15,
  endFreq = freq * 0.5
): void {
  try {
    const ac = getCtx()
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.connect(gain)
    gain.connect(out())
    osc.type = type
    osc.frequency.setValueAtTime(freq, ac.currentTime)
    osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), ac.currentTime + duration)
    gain.gain.setValueAtTime(gainVal, ac.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration)
    osc.start(ac.currentTime)
    osc.stop(ac.currentTime + duration)
  } catch {
    // Audio not supported — silently fail
  }
}

/** Filtered noise burst. `sweepTo` slides the filter frequency over the duration. */
function noiseBurst(
  duration: number,
  freq: number,
  q: number,
  gainVal: number,
  type: BiquadFilterType = 'bandpass',
  sweepTo?: number,
  attack = 0.01
): void {
  try {
    const ac = getCtx()
    const src = ac.createBufferSource()
    src.buffer = noise()
    src.loop = true
    const filter = ac.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(freq, ac.currentTime)
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ac.currentTime + duration)
    filter.Q.value = q
    const gain = ac.createGain()
    gain.gain.setValueAtTime(0.0001, ac.currentTime)
    gain.gain.linearRampToValueAtTime(gainVal, ac.currentTime + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(out())
    src.start(ac.currentTime, Math.random())
    src.stop(ac.currentTime + duration + 0.05)
  } catch {
    // ignore
  }
}

// The game loop runs inside a React reducer, which StrictMode calls twice in dev.
// Drop a repeat of the same sound with the same frame key so it plays once.
const lastKey: Record<string, number> = {}
function once(name: string, key: number | undefined, fn: () => void) {
  if (key !== undefined) {
    if (lastKey[name] === key) return
    lastKey[name] = key
  }
  fn()
}

export const SFX = {
  attack() { beep(220, 0.1, 'sawtooth'); noiseBurst(0.12, 2500, 1, 0.08, 'highpass') },
  hit()    { beep(180, 0.08, 'square', 0.1) },
  loot()   { beep(440, 0.05); setTimeout(() => beep(660, 0.05), 60) },
  death()  {
    beep(110, 0.5, 'sawtooth', 0.2, 30)
    noiseBurst(0.5, 600, 0.7, 0.18, 'lowpass', 80)
  },
  levelUp(){ [261, 329, 392, 523].forEach((f, i) => setTimeout(() => beep(f, 0.1), i * 80)) },
  step()   { beep(80, 0.03, 'sine', 0.05) },
  error()  { beep(150, 0.2, 'sawtooth', 0.15); setTimeout(() => beep(100, 0.3, 'sawtooth', 0.15), 150) },

  /** Player takes a hit: heavy thud and wet crunch. */
  hurt(key?: number) {
    once('hurt', key, () => {
      beep(90, 0.35, 'sine', 0.35, 28)
      noiseBurst(0.25, 900, 0.8, 0.22, 'lowpass', 120)
      beep(300, 0.15, 'sawtooth', 0.12, 60)
    })
  },
  /** A monster notices the player. */
  growl(key?: number) {
    once('growl', key, () => {
      beep(75 + Math.random() * 25, 0.7, 'sawtooth', 0.14, 38)
      noiseBurst(0.7, 400, 2, 0.08, 'bandpass', 180, 0.15)
    })
  },
  /** Stone door grinding open. */
  door(key?: number) {
    once('door', key, () => {
      noiseBurst(0.9, 220, 3, 0.2, 'bandpass', 700, 0.1)
      beep(55, 0.9, 'sawtooth', 0.12, 40)
    })
  },
  /** Door is sealed until the room is cleared. */
  locked(key?: number) {
    once('locked', key, () => {
      beep(70, 0.2, 'square', 0.25, 40)
      noiseBurst(0.12, 1800, 4, 0.1)
    })
  },
  /** Called by the game loop with the rAF timestamp so StrictMode double-calls collapse. */
  once,

  /** Thunder: sharp crack, then a long rolling rumble. `near` 0..1 makes it louder and sharper. */
  thunder(near = 0.6) {
    try {
      const ac = getCtx()
      if (ac.state !== 'running') return // no user gesture yet: stay silent
      // crack
      noiseBurst(0.35, 3000, 0.6, 0.25 * near, 'highpass', 600, 0.005)
      // rumble: low noise with a slow wobble in volume
      const src = ac.createBufferSource()
      src.buffer = noise()
      src.loop = true
      const lp = ac.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(400 + near * 400, ac.currentTime)
      lp.frequency.exponentialRampToValueAtTime(60, ac.currentTime + 4)
      const g = ac.createGain()
      const t0 = ac.currentTime
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.linearRampToValueAtTime(0.5 * near + 0.15, t0 + 0.08)
      // a few rolls
      for (let i = 1; i <= 5; i++) {
        g.gain.linearRampToValueAtTime((0.35 * near + 0.1) * (1 - i / 7), t0 + i * 0.55)
        g.gain.linearRampToValueAtTime((0.5 * near + 0.12) * (1 - i / 6), t0 + i * 0.55 + 0.25)
      }
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.2)
      src.connect(lp)
      lp.connect(g)
      g.connect(out())
      src.start(t0, Math.random())
      src.stop(t0 + 4.3)
      beep(45, 2.5, 'sine', 0.25 * near, 25)
    } catch {
      // ignore
    }
  },

  /** Jump-scare shriek: detuned saws sweeping down, a noise blast and a sub boom. */
  scream() {
    try {
      const ac = getCtx()
      const t0 = ac.currentTime
      ;[1180, 1240, 1310, 880].forEach((f, i) => {
        const o = ac.createOscillator()
        o.type = i === 3 ? 'square' : 'sawtooth'
        o.frequency.setValueAtTime(f, t0)
        o.frequency.exponentialRampToValueAtTime(f * 0.35, t0 + 1.1)
        // vibrato makes it sound alive
        const vib = ac.createOscillator()
        vib.frequency.value = 9 + i * 2
        const vg = ac.createGain()
        vg.gain.value = 40
        vib.connect(vg)
        vg.connect(o.frequency)
        const g = ac.createGain()
        g.gain.setValueAtTime(0.0001, t0)
        g.gain.linearRampToValueAtTime(0.09, t0 + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2)
        o.connect(g)
        g.connect(out())
        o.start(t0)
        vib.start(t0)
        o.stop(t0 + 1.25)
        vib.stop(t0 + 1.25)
      })
      noiseBurst(0.9, 2500, 0.5, 0.3, 'bandpass', 500, 0.005)
      beep(70, 0.9, 'sine', 0.5, 25)
    } catch {
      // ignore
    }
  },
}

// ─── Ambient horror bed ─────────────────────────────────────────────────────

let ambientOn = false
let droneNodes: AudioNode[] = []
let eventTimer: ReturnType<typeof setTimeout> | null = null
let beatTimer: ReturnType<typeof setTimeout> | null = null
let intensity = 0 // 0 calm … 1 near death

function dripEvent() {
  const ac = getCtx()
  const f = 900 + Math.random() * 900
  beep(f, 0.12, 'sine', 0.06, f * 0.6)
  // cave echo
  setTimeout(() => beep(f * 0.98, 0.15, 'sine', 0.03, f * 0.55), 180)
  setTimeout(() => beep(f * 0.96, 0.2, 'sine', 0.015, f * 0.5), 400)
  void ac
}

function whisperEvent() {
  const dur = 1.6 + Math.random() * 1.6
  const f = 1800 + Math.random() * 1500
  noiseBurst(dur, f, 6, 0.06, 'bandpass', f * (0.6 + Math.random() * 0.5), dur * 0.45)
  noiseBurst(dur, f * 1.3, 8, 0.03, 'bandpass', f * 0.8, dur * 0.5)
}

function distantGrowl() {
  beep(55 + Math.random() * 30, 1.6, 'sawtooth', 0.07, 30)
  noiseBurst(1.4, 300, 3, 0.05, 'bandpass', 120, 0.4)
}

function scheduleEvent() {
  if (!ambientOn) return
  const wait = 2500 + Math.random() * 6000
  eventTimer = setTimeout(() => {
    if (!ambientOn) return
    const r = Math.random()
    if (r < 0.45) dripEvent()
    else if (r < 0.8) whisperEvent()
    else distantGrowl()
    scheduleEvent()
  }, wait)
}

function heartbeat() {
  if (!ambientOn) return
  const strength = 0.05 + intensity * 0.35
  if (intensity > 0.15) {
    beep(60, 0.18, 'sine', strength, 35)
    setTimeout(() => beep(52, 0.22, 'sine', strength * 0.8, 30), 170)
  }
  // 1.3s calm … 0.45s near death
  beatTimer = setTimeout(heartbeat, 1300 - intensity * 850)
}

export const Ambient = {
  start() {
    if (ambientOn) return
    try {
      const ac = getCtx()
      ambientOn = true

      const droneGain = ac.createGain()
      droneGain.gain.value = 0.11
      const lp = ac.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 140
      lp.Q.value = 4
      lp.connect(droneGain)
      droneGain.connect(out())

      // two slightly detuned saws beat against each other
      const oscs = [55, 55.8, 82.4].map((f, i) => {
        const o = ac.createOscillator()
        o.type = i === 2 ? 'triangle' : 'sawtooth'
        o.frequency.value = f
        const g = ac.createGain()
        g.gain.value = i === 2 ? 0.35 : 1
        o.connect(g)
        g.connect(lp)
        o.start()
        return o
      })

      // slow LFO sweeps the filter so the drone breathes
      const lfo = ac.createOscillator()
      lfo.frequency.value = 0.07
      const lfoGain = ac.createGain()
      lfoGain.gain.value = 70
      lfo.connect(lfoGain)
      lfoGain.connect(lp.frequency)
      lfo.start()

      droneNodes = [...oscs, lfo, droneGain, lp, lfoGain]
      scheduleEvent()
      heartbeat()
    } catch {
      ambientOn = false
    }
  },
  stop() {
    ambientOn = false
    if (eventTimer) clearTimeout(eventTimer)
    if (beatTimer) clearTimeout(beatTimer)
    eventTimer = beatTimer = null
    for (const n of droneNodes) {
      try {
        if (n instanceof OscillatorNode) n.stop()
        n.disconnect()
      } catch {
        // already stopped
      }
    }
    droneNodes = []
  },
  /** 0 = calm, 1 = about to die. Speeds up and strengthens the heartbeat. */
  setIntensity(v: number) {
    intensity = Math.max(0, Math.min(1, v))
  },
  setMuted(m: boolean) {
    muted = m
    if (master) master.gain.value = m ? 0 : 1
  },
  isMuted() {
    return muted
  },
}
