/**
 * audio.ts
 * Procedural 8-bit SFX using the Web Audio API.
 * No external assets required.
 */

let ctx: AudioContext | null = null

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function beep(
  freq: number,
  duration: number,
  type: OscillatorType = 'square',
  gainVal = 0.15
): void {
  try {
    const ac = getCtx()
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.connect(gain)
    gain.connect(ac.destination)
    osc.type = type
    osc.frequency.setValueAtTime(freq, ac.currentTime)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, ac.currentTime + duration)
    gain.gain.setValueAtTime(gainVal, ac.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration)
    osc.start(ac.currentTime)
    osc.stop(ac.currentTime + duration)
  } catch {
    // Audio not supported — silently fail
  }
}

export const SFX = {
  attack() { beep(220, 0.1, 'sawtooth') },
  hit()    { beep(180, 0.08, 'square', 0.1) },
  loot()   { beep(440, 0.05); setTimeout(() => beep(660, 0.05), 60) },
  death()  { beep(110, 0.3, 'sawtooth', 0.2) },
  levelUp(){ [261, 329, 392, 523].forEach((f, i) => setTimeout(() => beep(f, 0.1), i * 80)) },
  step()   { beep(80, 0.03, 'sine', 0.05) },
  error()  { beep(150, 0.2, 'sawtooth', 0.15); setTimeout(() => beep(100, 0.3, 'sawtooth', 0.15), 150) },
}
