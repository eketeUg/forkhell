#!/usr/bin/env node
/**
 * ForkHell CLI.
 *   forkhell                                                  the interactive crypt (stays open until exit)
 *   forkhell explain [dir | owner/repo] [--out FORKHELL.md]   repo breakdown + onboarding guide
 *   forkhell issues  [--repo owner/repo] [--limit 20]         issues ranked by haunt score
 *   forkhell fix <n> [--repo owner/repo] [--dir .]            write a Kiro spec for issue #n
 *   forkhell map     [dir | owner/repo]                       module graph as Mermaid
 *   forkhell mcp                                              MCP server on stdio, for AI agents
 * GitHub token: GITHUB_TOKEN / GH_TOKEN, else `gh auth token` if the GitHub CLI is signed in. Optional.
 */

import { GitHub } from '../src/core/index'
import * as cmd from './commands'
import { startMcp } from './mcp'
import { startShell } from './shell'
import { token } from './shared'
import { play } from './sound'
import * as ui from './ui'

const VERSION = '0.3.0'

function args(argv: string[]) {
  const pos: string[] = []
  const flags: cmd.Flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=')
      if (v !== undefined) flags[k] = v
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[k] = argv[++i]
      else flags[k] = true
    } else if (a === '-h') flags.help = true
    else pos.push(a)
  }
  return { pos, flags }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  const { pos, flags } = args(rest)

  if (command === 'mcp') return startMcp() // stdout belongs to the protocol: no decoration, no sound
  if (command === '--version' || command === '-v') return console.log(VERSION)

  const gh = new GitHub({ token: token() })
  const session: cmd.Session = {}
  const interactive = !!process.stdin.isTTY && !!process.stderr.isTTY

  if (!command || command === 'shell') {
    if (interactive) return startShell(gh, VERSION)
    process.stderr.write(ui.logoLines().join('\n') + '\n\n')
    return cmd.help(session, VERSION)
  }
  if (command === 'help' || command === '--help' || command === '-h' || flags.help) {
    process.stderr.write(ui.logoLines().join('\n') + '\n\n')
    return cmd.help(session, VERSION)
  }

  switch (command) {
    case 'explain':
    case 'scan':
      return cmd.explain(gh, session, pos[0], flags)
    case 'map':
      return cmd.map(gh, session, pos[0])
    case 'issues':
      return cmd.issues(gh, session, flags)
    case 'fix':
      return cmd.fix(gh, session, pos[0], flags)
    default:
      throw new cmd.RitualError(`Unknown ritual "${command}". Run forkhell help.`)
  }
}

main().catch((e) => {
  play('growl', 0.4)
  process.stderr.write(`\n  ${ui.red('☠')} ${ui.bold(ui.red('The ritual failed:'))} ${ui.bone(e instanceof Error ? e.message : String(e))}\n\n`)
  // let the growl start before exiting
  setTimeout(() => process.exit(1), 100)
})
