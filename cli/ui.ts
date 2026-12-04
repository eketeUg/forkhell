/**
 * Terminal look for the ForkHell CLI: palette, logo, spinner, haunt bars, boxes and an arrow-key menu.
 * Rules: colour and motion only on an interactive terminal; NO_COLOR, pipes and CI get plain text;
 * FORKHELL_NO_ANIM or --quiet turns the animation off. Decoration goes to stderr so stdout stays clean.
 */

import { emitKeypressEvents } from 'node:readline'
import { createInterface } from 'node:readline/promises'

const env = process.env
const outTTY = !!process.stdout.isTTY
const errTTY = !!process.stderr.isTTY
export const colorOn = !env.NO_COLOR && env.TERM !== 'dumb' && (outTTY || errTTY || !!env.FORCE_COLOR)
const truecolor = /truecolor|24bit/i.test(env.COLORTERM ?? '') || /iTerm|WezTerm|vscode|ghostty|Hyper/i.test(env.TERM_PROGRAM ?? '')
export const animOn = errTTY && !env.CI && !env.FORKHELL_NO_ANIM && !process.argv.includes('--quiet')

type RGB = [number, number, number]

/** The UI palette, matched to src/theme.ts. */
export const P = {
  wound: [255, 30, 45] as RGB,
  fresh: [196, 22, 28] as RGB,
  blood: [138, 0, 0] as RGB,
  rust: [90, 10, 10] as RGB,
  ember: [255, 122, 26] as RGB,
  bone: [216, 203, 180] as RGB,
  parchment: [185, 165, 138] as RGB,
  dust: [122, 106, 88] as RGB,
  bile: [122, 138, 42] as RGB,
}

function to256([r, g, b]: RGB): number {
  const q = (v: number) => Math.round((v / 255) * 5)
  return 16 + 36 * q(r) + 6 * q(g) + q(b)
}

export function fg(rgb: RGB, s: string): string {
  if (!colorOn) return s
  return truecolor ? `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m${s}\x1b[39m` : `\x1b[38;5;${to256(rgb)}m${s}\x1b[39m`
}
export const bold = (s: string) => (colorOn ? `\x1b[1m${s}\x1b[22m` : s)
export const dim = (s: string) => (colorOn ? `\x1b[2m${s}\x1b[22m` : s)
export const italic = (s: string) => (colorOn ? `\x1b[3m${s}\x1b[23m` : s)
export const red = (s: string) => fg(P.wound, s)
export const blood = (s: string) => fg(P.fresh, s)
export const ember = (s: string) => fg(P.ember, s)
export const bone = (s: string) => fg(P.bone, s)
export const dust = (s: string) => fg(P.dust, s)
export const parch = (s: string) => fg(P.parchment, s)
export const bile = (s: string) => fg(P.bile, s)

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g
export const visible = (s: string) => s.replace(ANSI, '').length

const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB

// ─── logo ─────────────────────────────────────────────────────────────────────

const LOGO = [
  '███████╗ ██████╗ ██████╗ ██╗  ██╗██╗  ██╗███████╗██╗     ██╗     ',
  '██╔════╝██╔═══██╗██╔══██╗██║ ██╔╝██║  ██║██╔════╝██║     ██║     ',
  '█████╗  ██║   ██║██████╔╝█████╔╝ ███████║█████╗  ██║     ██║     ',
  '██╔══╝  ██║   ██║██╔══██╗██╔═██╗ ██╔══██║██╔══╝  ██║     ██║     ',
  '██║     ╚██████╔╝██║  ██║██║  ██╗██║  ██║███████╗███████╗███████╗',
  '╚═╝      ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚══════╝╚══════╝',
]
// blood running off the letters: column → drip length
const DRIPS: Record<number, number> = { 1: 2, 4: 1, 9: 3, 14: 1, 19: 2, 25: 1, 28: 3, 34: 2, 40: 1, 44: 3, 49: 2, 55: 1, 58: 2, 63: 3 }

function dripLines(): string[] {
  const out: string[] = []
  for (let row = 0; row < 3; row++) {
    let line = ''
    for (let c = 0; c < LOGO[0].length; c++) {
      const len = DRIPS[c] ?? 0
      line += len > row ? (len === row + 1 ? '▾' : '┃') : ' '
    }
    out.push(line)
  }
  return out
}

/** Logo lines, coloured top-to-bottom from wound red into dried blood. Falls back to one line when narrow. */
export function logoLines(): string[] {
  const cols = process.stderr.columns || 80
  if (cols < LOGO[0].length + 4) return [`  ${bold(red('☠  F O R K H E L L  ☠'))}`]
  const rows = LOGO.map((l, i) => '  ' + fg(mix(P.wound, P.blood, i / (LOGO.length - 1)), l))
  const drips = dripLines().map((l, i) => '  ' + fg(mix(P.fresh, P.rust, i / 2), l))
  return [...rows, ...drips]
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Print the logo to stderr. On a live terminal it rises line by line and flickers once, under a second in all. */
export async function showLogo() {
  const lines = logoLines()
  if (!animOn) {
    process.stderr.write('\n' + lines.join('\n') + '\n')
    return
  }
  process.stderr.write('\n\x1b[?25l') // hide cursor
  for (const l of lines) {
    process.stderr.write(l + '\n')
    await sleep(45)
  }
  // one flicker, like a dying torch
  const up = `\x1b[${lines.length}A`
  await sleep(120)
  process.stderr.write(up + lines.map((l) => dim(l.replace(ANSI, ''))).join('\n') + '\n')
  await sleep(70)
  process.stderr.write(up + lines.join('\n') + '\n\x1b[?25h')
}

const OMENS = [
  'The crypt remembers every commit you forgot.',
  'Something in the backlog has been waiting for you.',
  'Every unanswered issue is a door left open in the dark.',
  'The oldest bugs are the hungriest.',
  'Read the bones before you raise the dead.',
  'It compiles. That is what they all said.',
  'Somewhere, a TODO is whispering your name.',
  'No test has ever been written down here.',
]

export function omen(): string {
  return OMENS[Math.floor(Math.random() * OMENS.length)]
}

/** Small banner for a command: one line on stderr, never on stdout. */
export function banner(what: string) {
  process.stderr.write(`\n  ${red('☠')} ${bold(blood('FORKHELL'))} ${dust('·')} ${bone(what)}\n`)
}

// ─── spinner ──────────────────────────────────────────────────────────────────

const FRAMES = ['◜', '◠', '◝', '◞', '◡', '◟']

export function spinner(text: string) {
  let msg = text
  let i = 0
  let timer: ReturnType<typeof setInterval> | undefined
  const draw = () => process.stderr.write(`\r\x1b[2K  ${red(FRAMES[i++ % FRAMES.length])} ${parch(msg)}`)
  if (errTTY) {
    process.stderr.write('\x1b[?25l')
    draw()
    timer = setInterval(draw, 90)
  }
  const stop = (final?: string) => {
    if (timer) clearInterval(timer)
    if (errTTY) process.stderr.write(`\r\x1b[2K${final ? `  ${final}\n` : ''}\x1b[?25h`)
    else if (final) process.stderr.write(`  ${final.replace(ANSI, '')}\n`)
  }
  return {
    update: (t: string) => {
      msg = t
    },
    succeed: (t: string) => stop(`${bile('✝')} ${bone(t)}`),
    fail: (t: string) => stop(`${red('☠')} ${red(t)}`),
    stop: () => stop(),
  }
}

// ─── pieces ───────────────────────────────────────────────────────────────────

/** A 10-cell bar that runs from bone to ember to wound red as the score rises. */
export function hauntBar(score: number, width = 10): string {
  const filled = Math.round((score / 100) * width)
  let s = ''
  for (let i = 0; i < width; i++) {
    const t = i / (width - 1)
    const c = t < 0.5 ? mix(P.parchment, P.ember, t * 2) : mix(P.ember, P.wound, (t - 0.5) * 2)
    s += i < filled ? fg(c, '█') : fg(P.rust, '░')
  }
  return s
}

export function levelTag(level: string): string {
  if (level === 'haunted') return bold(red('HAUNTED '))
  if (level === 'restless') return ember('RESTLESS')
  return dust('AT REST ')
}

/** A tombstone-style box around lines of text. */
export function box(title: string, lines: string[]): string {
  const width = Math.min(Math.max(visible(title) + 4, ...lines.map(visible)) + 2, (process.stdout.columns || 100) - 4)
  const pad = (s: string) => s + ' '.repeat(Math.max(0, width - visible(s)))
  const edge = (s: string) => blood(s)
  return [
    `  ${edge('╭─')} ${bold(red(title))} ${edge('─'.repeat(Math.max(0, width - visible(title) - 2)) + '╮')}`,
    ...lines.map((l) => `  ${edge('│')} ${pad(l)}${edge('│')}`),
    `  ${edge('╰' + '─'.repeat(width + 1) + '╯')}`,
  ].join('\n')
}

/** Light colour for markdown printed to a terminal: headings, tables, code and links. */
export function colorMarkdown(md: string): string {
  if (!colorOn || !outTTY) return md
  let inCode = false
  return md
    .split('\n')
    .map((l) => {
      if (l.startsWith('```')) {
        inCode = !inCode
        return dust(l)
      }
      if (inCode) return parch(l)
      if (/^# /.test(l)) return bold(red(l))
      if (/^#{2,} /.test(l)) return bold(blood(l))
      if (/^\|[-| ]+\|$/.test(l)) return fg(P.rust, l)
      if (l.startsWith('|')) return l.split('|').map((c, i, a) => (i === 0 || i === a.length - 1 ? c : bone(c))).join(fg(P.rust, '|'))
      if (/^> /.test(l)) return italic(parch(l))
      return l
        .replace(/`([^`]+)`/g, (_, c) => ember(c))
        .replace(/\*\*([^*]+)\*\*/g, (_, c) => bold(bone(c)))
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, u) => `${bone(t)} ${dust(`(${u})`)}`)
    })
    .join('\n')
}

// ─── interactive menu ─────────────────────────────────────────────────────────

export interface MenuItem {
  key: string
  label: string
  hint: string
}

/** Arrow-key menu on stderr. Returns the chosen key, or null on Esc / q / Ctrl-C. */
export function menu(title: string, items: MenuItem[]): Promise<string | null> {
  return new Promise((resolveChoice) => {
    const stdin = process.stdin
    if (!stdin.isTTY) return resolveChoice(null)
    let sel = 0
    const render = (first: boolean) => {
      if (!first) process.stderr.write(`\x1b[${items.length + 2}A`)
      process.stderr.write(`\r\x1b[2K  ${bold(bone(title))}  ${dust('↑↓ to move · enter to choose · q to flee')}\n\x1b[2K\n`)
      items.forEach((it, i) => {
        const on = i === sel
        const pointer = on ? red('🕯 ') : '   '
        const label = on ? bold(red(it.label.padEnd(10))) : blood(it.label.padEnd(10))
        process.stderr.write(`\x1b[2K  ${pointer}${label} ${on ? bone(it.hint) : dust(it.hint)}\n`)
      })
    }
    emitKeypressEvents(stdin)
    stdin.setRawMode(true)
    stdin.resume()
    process.stderr.write('\x1b[?25l')
    render(true)
    const done = (v: string | null) => {
      stdin.off('keypress', onKey)
      stdin.setRawMode(false)
      stdin.pause()
      process.stderr.write('\x1b[?25h\n')
      resolveChoice(v)
    }
    const onKey = (_: string, key: { name?: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === 'c') return done(null)
      if (key.name === 'up' || key.name === 'k') sel = (sel - 1 + items.length) % items.length
      else if (key.name === 'down' || key.name === 'j') sel = (sel + 1) % items.length
      else if (key.name === 'return') return done(items[sel].key)
      else if (key.name === 'escape' || key.name === 'q') return done(null)
      render(false)
    }
    stdin.on('keypress', onKey)
  })
}

/** Ask one question on stderr. Empty answer returns the default. */
export async function ask(question: string, def = ''): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr })
  const answer = await rl.question(`  ${red('›')} ${bone(question)}${def ? dust(` (${def})`) : ''} `)
  rl.close()
  return answer.trim() || def
}
