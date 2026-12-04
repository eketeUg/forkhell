/**
 * The interactive crypt: a prompt that stays open, remembers the repo you are haunting,
 * completes commands with Tab, keeps history, and only leaves on `exit` or Ctrl+C twice.
 */

import { createInterface } from 'node:readline'
import { GitHub, parseRepo } from '../src/core/index'
import * as cmd from './commands'
import { repoFromGit } from './shared'
import { play, setSound, soundOn } from './sound'
import * as ui from './ui'

const WORDS = ['use', 'explain', 'issues', 'fix', 'map', 'sound', 'help', 'clear', 'exit', 'quit']

/** Split a typed line into words, keeping "quoted parts" together. */
function words(line: string): string[] {
  return [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3])
}

function flagsOf(argv: string[]) {
  const pos: string[] = []
  const flags: cmd.Flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=')
      if (v !== undefined) flags[k] = v
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[k] = argv[++i]
      else flags[k] = true
    } else pos.push(a)
  }
  return { pos, flags }
}

export async function startShell(gh: GitHub, version: string) {
  const session: cmd.Session = { shell: true }
  const here = repoFromGit('.')
  if (here) {
    const r = parseRepo(here)
    session.repo = `${r.owner}/${r.repo}`
  }

  await ui.showLogo((name) => play(name, name === 'thunder' ? 0.5 : 0.35))
  process.stderr.write(`\n  ${ui.italic(ui.dust(ui.omen()))}\n`)
  process.stderr.write(`  ${ui.dust('Type')} ${ui.red('help')} ${ui.dust('for the rituals,')} ${ui.red('exit')} ${ui.dust('or Ctrl+C twice to leave.')}${session.repo ? ` ${ui.dust('Haunting')} ${ui.bone(session.repo)}${ui.dust('.')}` : ` ${ui.dust('Start with')} ${ui.red('use owner/repo')}${ui.dust('.')}`}\n\n`)

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    historySize: 200,
    completer: (line: string) => {
      const hits = WORDS.filter((w) => w.startsWith(line.trim()))
      return [hits.length ? hits : WORDS, line]
    },
  })

  const prompt = () => {
    const where = session.repo ? ui.blood(session.repo) : ui.dust('no repo')
    rl.setPrompt(`  ${ui.red('☠')} ${where} ${ui.red('›')} `)
    rl.prompt()
  }

  let busy = false
  let lastInterrupt = 0
  const leave = () => {
    process.stderr.write(`\n  ${ui.dust('The crypt seals behind you.')} ${ui.red('✝')}\n\n`)
    play('toll', 0.4)
    rl.close()
    // give the bell a moment to start before the process goes
    setTimeout(() => process.exit(0), 150)
  }

  rl.on('SIGINT', () => {
    const now = Date.now()
    if (now - lastInterrupt < 2000) return leave()
    lastInterrupt = now
    if (busy) {
      process.stderr.write(`\n  ${ui.ember('A ritual is under way.')} ${ui.dust('Press Ctrl+C again to flee anyway.')}\n`)
      return
    }
    process.stderr.write(`\n  ${ui.dust('Press Ctrl+C again to leave the crypt.')}\n`)
    rl.write(null, { ctrl: true, name: 'u' }) // clear the half-typed line
    prompt()
  })
  rl.on('close', () => {
    if (!busy) process.exit(0)
  })

  rl.on('line', async (line) => {
    // Keep listening while a ritual runs (so Ctrl+C still works), but ignore typed lines.
    if (busy) return
    const [verb, ...rest] = words(line.trim())
    if (!verb) return prompt()
    const { pos, flags } = flagsOf(rest)
    busy = true
    try {
      switch (verb.toLowerCase().replace(/^forkhell$/, '')) {
        case '':
          // someone typed "forkhell fix 12" out of habit: run the rest
          busy = false
          rl.emit('line', rest.join(' '))
          return
        case 'use': {
          if (!pos[0]) throw new cmd.RitualError('use owner/repo')
          const r = parseRepo(pos[0])
          const info = await gh.repo(r.owner, r.repo)
          session.repo = `${info.owner}/${info.name}`
          play('drip', 0.35)
          process.stderr.write(`  ${ui.bile('✝')} ${ui.bone('Now haunting')} ${ui.bold(ui.blood(session.repo))} ${ui.dust(`· ★ ${info.stars} · ${info.openIssues} open issues and PRs`)}\n`)
          break
        }
        case 'explain':
        case 'scan':
          await cmd.explain(gh, session, pos[0], flags)
          break
        case 'map':
          await cmd.map(gh, session, pos[0])
          break
        case 'issues':
        case 'ls':
          await cmd.issues(gh, session, flags)
          break
        case 'fix':
        case 'bind':
          await cmd.fix(gh, session, pos[0], flags)
          break
        case 'sound':
          setSound(pos[0] ? pos[0] !== 'off' : !soundOn())
          process.stderr.write(`  ${ui.bone(soundOn() ? 'Sound on. Listen…' : 'Sound off. The silence is worse.')}\n`)
          if (soundOn()) play('thunder', 0.45)
          break
        case 'clear':
        case 'cls':
          process.stdout.write('\x1b[2J\x1b[H')
          break
        case 'help':
        case '?':
          cmd.help(session, version)
          break
        case 'exit':
        case 'quit':
        case 'q':
        case 'flee':
          busy = false
          return leave()
        default:
          throw new cmd.RitualError(`Unknown ritual "${verb}". Type help.`)
      }
    } catch (e) {
      play('growl', 0.4)
      process.stderr.write(`  ${ui.red('☠')} ${ui.bone(e instanceof Error ? e.message : String(e))}\n`)
    } finally {
      busy = false
    }
    prompt()
  })

  prompt()
}
