#!/usr/bin/env node
/**
 * ForkHell CLI.
 *   forkhell explain [dir | owner/repo] [--out FORKHELL.md]   repo breakdown + onboarding guide
 *   forkhell issues  [--repo owner/repo]                      issues ranked by haunt score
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

const tty = process.stdout.isTTY && !process.env.NO_COLOR
const paint = (code: string) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s)
const red = paint('31'), dim = paint('2'), bold = paint('1'), yellow = paint('33'), green = paint('32')

function die(msg: string): never {
  console.error(red(`☠ ${msg}`))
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
    } else pos.push(a)
  }
  return { pos, flags }
}

function progress(done: number, total: number) {
  if (process.stderr.isTTY) process.stderr.write(`\r${dim(`  scanning the crypt… ${done}/${total} files`)}`)
  if (process.stderr.isTTY && done === total) process.stderr.write('\n')
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2)
  const { pos, flags } = args(rest)

  if (cmd === 'mcp') return startMcp()

  const gh = new GitHub({ token: token() })

  switch (cmd) {
    case 'explain':
    case 'scan': {
      const t = await resolveTarget(gh, { repo: pos[0] })
      const { analysis } = await scan(t, progress)
      const issues = t.remote ? await gh.issues(t.remote.owner, t.remote.repo).catch(() => []) : []
      const md = buildReport(t.info, analysis, issues)
      if (flags.out) {
        writeFileSync(String(flags.out), md)
        console.log(green(`✝ Breakdown written to ${flags.out}`))
      } else console.log(md)
      return
    }

    case 'map': {
      const t = await resolveTarget(gh, { repo: pos[0] })
      const { analysis } = await scan(t, progress)
      console.log(moduleMermaid(analysis))
      return
    }

    case 'issues': {
      const url = flags.repo ? String(flags.repo) : repoFromGit('.')
      if (!url) die('Not a GitHub repo here. Pass --repo owner/repo.')
      const r = parseRepo(url)
      const issues = await gh.issues(r.owner, r.repo)
      console.log(bold(red(`\n  ☠ ${r.owner}/${r.repo}: ${issues.length} open issues, most haunted first\n`)))
      for (const { issue, haunt } of rankIssues(issues).slice(0, Number(flags.limit ?? 20))) {
        const color = haunt.level === 'haunted' ? red : haunt.level === 'restless' ? yellow : dim
        console.log(`  ${color(String(haunt.total).padStart(3))}  ${bold('#' + issue.number)} ${issue.title.slice(0, 70)}  ${dim(issue.labels.join(', '))}`)
      }
      console.log(dim(`\n  Turn one into a Kiro spec: forkhell fix <number>\n`))
      return
    }

    case 'fix': {
      const n = Number(pos[0])
      if (!Number.isInteger(n) || n <= 0) die('Usage: forkhell fix <issue-number> [--repo owner/repo] [--dir .]')
      const dir = String(flags.dir ?? '.')
      const repo = flags.repo ? String(flags.repo) : repoFromGit(dir)
      if (!repo) die('No GitHub remote found. Pass --repo owner/repo.')
      const t = await resolveTarget(gh, { repo, dir })
      console.error(dim(`  summoning #${n} from ${t.dir ? t.dir : `${t.remote!.owner}/${t.remote!.repo}`}`))
      const { ctx, spec } = await issueSpec(gh, t, n)
      writeSpec(dir, spec)
      console.log(bold(red(`\n  ☠ #${n} "${ctx.issue.title.slice(0, 60)}" bound into a Kiro spec  `)) + dim(`haunt ${ctx.haunt.total}/100`))
      for (const f of ['requirements.md', 'design.md', 'tasks.md']) console.log(`  ${green('✝')} ${join(spec.dir, f)}`)
      console.log(`  ${green('✝')} ${join(spec.dir, 'prompt.md')} ${dim('(for agents without Kiro specs)')}`)
      if (ctx.files.length) {
        console.log(dim('\n  Likely code:'))
        for (const f of ctx.files.slice(0, 5)) console.log(`   ${yellow(String(f.score).padStart(3))}  ${f.path}  ${dim(f.reasons[0] ?? '')}`)
      }
      console.log(dim(`\n  Next: open this folder in Kiro, pick the spec "${spec.dir.split('/').pop()}", and run the tasks.\n`))
      return
    }

    default:
      console.log(`${bold(red('FORKHELL'))} ${dim('· see how a repo works, then send its issues to Kiro')}

  ${bold('forkhell explain')} [dir | owner/repo] [--out FORKHELL.md]   repo breakdown and onboarding guide
  ${bold('forkhell issues')}  [--repo owner/repo] [--limit 20]        open issues, most haunted first
  ${bold('forkhell fix')} <n> [--repo owner/repo] [--dir .]           write .kiro/specs/fix-issue-<n>/
  ${bold('forkhell map')}     [dir | owner/repo]                      module graph (Mermaid)
  ${bold('forkhell mcp')}                                             MCP server for AI agents (stdio)

  ${dim('Token: GITHUB_TOKEN, GH_TOKEN or `gh auth login`. Optional: without one you get 60 GitHub calls per hour.')}
`)
  }
}

main().catch((e) => die(e instanceof Error ? e.message : String(e)))
