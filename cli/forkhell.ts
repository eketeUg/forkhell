#!/usr/bin/env node
/**
 * ForkHell CLI.
 *   forkhell                                                  welcome screen + arrow-key menu (on a terminal)
 *   forkhell explain [dir | owner/repo] [--out FORKHELL.md]   repo breakdown + onboarding guide
 *   forkhell issues  [--repo owner/repo] [--limit 20]         issues ranked by haunt score
 *   forkhell fix <n> [--repo owner/repo] [--dir .]            write a Kiro spec for issue #n
 *   forkhell map     [dir | owner/repo]                       module graph as Mermaid
 *   forkhell mcp                                              MCP server on stdio, for AI agents
 * GitHub token: GITHUB_TOKEN / GH_TOKEN, else `gh auth token` if the GitHub CLI is signed in. Optional.
 */

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GitHub, buildReport, moduleMermaid, parseRepo, rankIssues } from '../src/core/index'
import { issueSpec, repoFromGit, resolveTarget, scan, token, writeSpec } from './shared'
import { startMcp } from './mcp'
import * as ui from './ui'

const VERSION = '0.2.0'

function die(msg: string): never {
  process.stderr.write(`\n  ${ui.red('☠')} ${ui.bold(ui.red('The ritual failed:'))} ${ui.bone(msg)}\n\n`)
  process.exit(1)
}

function args(argv: string[]) {
  const pos: string[] = []
  const flags: Record<string, string | true> = {}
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

// ─── help ─────────────────────────────────────────────────────────────────────

const RITUALS: Array<[string, string, string]> = [
  ['explain', '[dir | owner/repo] [--out FILE]', 'Read the bones: how a repo works, where to start'],
  ['issues', '[--repo owner/repo] [--limit N]', 'Count the demons, most haunted first'],
  ['fix <n>', '[--repo owner/repo] [--dir .]', 'Bind an issue into a Kiro spec'],
  ['map', '[dir | owner/repo]', "Draw the crypt's module map (Mermaid)"],
  ['mcp', '', 'Open a door for AI agents (MCP on stdio)'],
]

function help() {
  const w = (s: string) => process.stderr.write(s + '\n')
  w(`  ${ui.italic(ui.dust(ui.omen()))}  ${ui.dust(`v${VERSION}`)}\n`)
  w(`  ${ui.bold(ui.bone('RITUALS'))}`)
  for (const [cmd, a, d] of RITUALS) w(`    ${ui.bold(ui.red(cmd.padEnd(8)))} ${ui.ember(a.padEnd(34))} ${ui.parch(d)}`)
  w(`\n  ${ui.bold(ui.bone('EXAMPLES'))}`)
  for (const ex of ['forkhell explain expressjs/express', 'forkhell issues --repo pallets/flask', 'forkhell fix 7532 --repo expressjs/express', 'forkhell explain . --out FORKHELL.md']) {
    w(`    ${ui.dust('$')} ${ui.bone(ex)}`)
  }
  w(`\n  ${ui.bold(ui.bone('SPELLS'))}`)
  w(`    ${ui.ember('GITHUB_TOKEN')}${ui.dust(' · ')}${ui.ember('GH_TOKEN')}${ui.dust(' · ')}${ui.ember('gh auth login')}   ${ui.parch('more GitHub calls (optional, 60/hour without)')}`)
  w(`    ${ui.ember('NO_COLOR=1')}                                ${ui.parch('plain text')}`)
  w(`    ${ui.ember('FORKHELL_NO_ANIM=1')}${ui.dust(' · ')}${ui.ember('--quiet')}              ${ui.parch('no animation')}\n`)
  w(`  ${ui.dust('Read-only on GitHub. The only files it writes are the specs you ask for.')}\n`)
}

// ─── commands ─────────────────────────────────────────────────────────────────

type Flags = Record<string, string | true>

async function cmdExplain(gh: GitHub, target: string | undefined, flags: Flags) {
  ui.banner(`reading the bones of ${target ?? 'this folder'}`)
  const spin = ui.spinner('Opening the crypt…')
  try {
    const t = await resolveTarget(gh, { repo: target })
    const { analysis } = await scan(t, (d, n) => spin.update(`Reading the bones… ${d}/${n} files`))
    spin.update('Counting the demons…')
    const issues = t.remote ? await gh.issues(t.remote.owner, t.remote.repo).catch(() => []) : []
    const md = buildReport(t.info, analysis, issues)
    spin.succeed(`${analysis.scannedFiles} files read · ${analysis.modules.length} modules · ${issues.length} open issues`)
    if (flags.out) {
      writeFileSync(String(flags.out), md)
      process.stderr.write(`  ${ui.bile('✝')} ${ui.bone('Breakdown written to')} ${ui.ember(String(flags.out))}\n\n`)
    } else process.stdout.write('\n' + ui.colorMarkdown(md) + '\n')
  } catch (e) {
    spin.fail('The crypt would not open')
    throw e
  }
}

async function cmdMap(gh: GitHub, target: string | undefined) {
  ui.banner(`mapping ${target ?? 'this folder'}`)
  const spin = ui.spinner('Tracing the passages…')
  const t = await resolveTarget(gh, { repo: target })
  const { analysis } = await scan(t, (d, n) => spin.update(`Tracing the passages… ${d}/${n} files`))
  spin.succeed(`${analysis.modules.length} modules · ${analysis.edges.length} passages between them`)
  process.stdout.write(moduleMermaid(analysis) + '\n')
}

async function cmdIssues(gh: GitHub, flags: Flags) {
  const url = flags.repo ? String(flags.repo) : repoFromGit('.')
  if (!url) die('This folder has no GitHub remote. Pass --repo owner/repo.')
  const r = parseRepo(url)
  ui.banner(`counting the demons of ${r.owner}/${r.repo}`)
  const spin = ui.spinner('Listening at the graves…')
  const issues = await gh.issues(r.owner, r.repo)
  const ranked = rankIssues(issues).slice(0, Number(flags.limit ?? 20))
  spin.succeed(`${issues.length} open issues`)
  const cols = process.stdout.columns || 100
  const titleW = Math.max(20, Math.min(70, cols - 40))
  console.log('')
  for (const { issue, haunt } of ranked) {
    const score = haunt.level === 'haunted' ? ui.bold(ui.red(String(haunt.total).padStart(3))) : haunt.level === 'restless' ? ui.ember(String(haunt.total).padStart(3)) : ui.dust(String(haunt.total).padStart(3))
    const title = issue.title.length > titleW ? issue.title.slice(0, titleW - 1) + '…' : issue.title.padEnd(titleW)
    console.log(`  ${score} ${ui.hauntBar(haunt.total)} ${ui.levelTag(haunt.level)} ${ui.blood(('#' + issue.number).padEnd(7))} ${ui.bone(title)} ${ui.dust(issue.labels.slice(0, 3).join(', '))}`)
  }
  if (!ranked.length) console.log(`  ${ui.bile('✝')} ${ui.bone('No open issues. This repo is at peace.')}`)
  console.log(`\n  ${ui.dust('Bind one into a Kiro spec:')} ${ui.bone(`forkhell fix <number> --repo ${r.owner}/${r.repo}`)}\n`)
}

async function cmdFix(gh: GitHub, nArg: string | undefined, flags: Flags) {
  const n = Number(nArg)
  if (!Number.isInteger(n) || n <= 0) die('Name the issue: forkhell fix <number> [--repo owner/repo] [--dir .]')
  const dir = String(flags.dir ?? '.')
  const repo = flags.repo ? String(flags.repo) : repoFromGit(dir)
  if (!repo) die('This folder has no GitHub remote. Pass --repo owner/repo.')
  const r = parseRepo(repo)
  ui.banner(`summoning #${n} from ${r.owner}/${r.repo}`)
  const spin = ui.spinner('Opening the crypt…')
  try {
    const t = await resolveTarget(gh, { repo, dir })
    spin.update(t.dir ? 'Reading your clone…' : 'Reading the repo from GitHub…')
    scan(t, (d, m) => spin.update(`Reading the bones… ${d}/${m} files`))
    const { ctx, spec } = await issueSpec(gh, t, n)
    spin.update('Binding the spec…')
    writeSpec(dir, spec)
    spin.succeed(`#${n} bound into a Kiro spec`)

    const h = ctx.haunt
    const lines = [
      `${ui.bone(ctx.issue.title.slice(0, 70))}`,
      `${ui.hauntBar(h.total)} ${ui.bold(String(h.total))}${ui.dust('/100')} ${ui.levelTag(h.level)} ${ui.dust(`age ${h.age} · silence ${h.silence} · pain ${h.pain}`)}`,
      '',
      ...['requirements.md', 'design.md', 'tasks.md', 'prompt.md'].map((f) => `${ui.bile('✝')} ${ui.parch(join(spec.dir, f))}`),
    ]
    if (ctx.files.length) {
      lines.push('', ui.bold(ui.bone('Where the demon hides')))
      for (const f of ctx.files.slice(0, 5)) lines.push(`${ui.ember(String(f.score).padStart(3))} ${ui.bone(f.path)} ${ui.dust(f.reasons[0] ?? '')}`)
    }
    if (ctx.relatedPRs.length) {
      lines.push('', ui.bold(ui.bone('Those who tried before')))
      for (const p of ctx.relatedPRs.slice(0, 3)) lines.push(`${ui.blood('#' + p.pr.number)} ${ui.parch(p.pr.title.slice(0, 60))} ${ui.dust(`(${p.pr.state})`)}`)
    }
    console.log('\n' + ui.box(`☠ #${n}`, lines))
    console.log(`\n  ${ui.dust('Next:')} ${ui.bone('open this folder in Kiro, pick the spec, confirm the REFINE lines, run the tasks.')}\n`)
  } catch (e) {
    spin.fail('The summoning failed')
    throw e
  }
}

/** No command on a terminal: welcome screen, then pick a ritual from a menu. */
async function welcome(gh: GitHub) {
  await ui.showLogo()
  process.stderr.write(`\n  ${ui.italic(ui.dust(ui.omen()))}\n\n`)
  const here = repoFromGit('.')
  const hereRepo = here ? parseRepo(here) : undefined
  const choice = await ui.menu('Choose your ritual', [
    { key: 'explain', label: 'explain', hint: 'how a repo works, where to start' },
    { key: 'issues', label: 'issues', hint: 'the most haunted issues first' },
    { key: 'fix', label: 'fix', hint: 'bind an issue into a Kiro spec' },
    { key: 'map', label: 'map', hint: 'module map as Mermaid' },
    { key: 'help', label: 'help', hint: 'every command and flag' },
  ])
  if (!choice) {
    process.stderr.write(`  ${ui.dust('You fled. Wise.')}\n\n`)
    return
  }
  const def = hereRepo ? `${hereRepo.owner}/${hereRepo.repo}` : ''
  if (choice === 'help') return help()
  if (choice === 'explain' || choice === 'map') {
    const target = await ui.ask('Which repo? owner/repo, or . for this folder', def || '.')
    return choice === 'explain' ? cmdExplain(gh, target, {}) : cmdMap(gh, target)
  }
  const repo = await ui.ask('Which repo? owner/repo', def)
  if (!repo) die('A ritual needs a repo.')
  if (choice === 'issues') return cmdIssues(gh, { repo })
  const num = await ui.ask('Which issue number?')
  return cmdFix(gh, num, { repo })
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2)
  const { pos, flags } = args(rest)

  if (cmd === 'mcp') return startMcp() // stdout belongs to the protocol: no decoration
  if (cmd === '--version' || cmd === '-v') return console.log(VERSION)

  const gh = new GitHub({ token: token() })

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || flags.help) {
    if (!cmd && process.stdin.isTTY && process.stderr.isTTY) return welcome(gh)
    process.stderr.write(ui.logoLines().join('\n') + '\n\n')
    return help()
  }

  switch (cmd) {
    case 'explain':
    case 'scan':
      return cmdExplain(gh, pos[0], flags)
    case 'map':
      return cmdMap(gh, pos[0])
    case 'issues':
      return cmdIssues(gh, flags)
    case 'fix':
      return cmdFix(gh, pos[0], flags)
    default:
      die(`Unknown ritual "${cmd}". Run forkhell help.`)
  }
}

main().catch((e) => die(e instanceof Error ? e.message : String(e)))
