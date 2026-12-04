#!/usr/bin/env node
/**
 * ForkHell CLI.
 *   forkhell explain [dir | owner/repo] [--out FORKHELL.md]   repo breakdown + onboarding guide
 *   forkhell issues  [--repo owner/repo]                      issues ranked by haunt score
 *   forkhell fix <n> [--repo owner/repo] [--dir .]            write a Kiro spec for issue #n
 *   forkhell map     [dir | owner/repo]                       module graph as Mermaid
 * GitHub token: GITHUB_TOKEN / GH_TOKEN, else `gh auth token` if the GitHub CLI is signed in. Optional.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import {
  GitHub, analyzeRepo, buildIssueContext, buildKiroSpec, buildReport, moduleMermaid, parseRepo, rankIssues,
  type RepoFile, type RepoInfo, type RepoSource,
} from '../src/core/index'

// ─── tiny helpers ─────────────────────────────────────────────────────────────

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

function token(): string | undefined {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined
  } catch {
    return undefined
  }
}

function repoFromGit(dir: string): string | undefined {
  try {
    const url = execFileSync('git', ['-C', dir, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return /github\.com/.test(url) ? url : undefined
  } catch {
    return undefined
  }
}

const SKIP = /(^|[/\\])(node_modules|dist|build|out|vendor|\.git|\.next|coverage|target|__pycache__|\.venv|venv)([/\\]|$)/

function localSource(root: string): RepoSource {
  const files: RepoFile[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const rel = relative(root, full).split(sep).join('/')
      if (SKIP.test(rel)) continue
      const st = statSync(full)
      if (st.isDirectory()) walk(full)
      else files.push({ path: rel, size: st.size })
    }
  }
  walk(root)
  return {
    label: root,
    listFiles: async () => files,
    readFile: async (p) => {
      try {
        return readFileSync(join(root, p), 'utf8')
      } catch {
        return null
      }
    },
  }
}

function localInfo(dir: string): RepoInfo {
  let name = resolve(dir).split(sep).pop() ?? 'repo'
  let description = ''
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    name = pkg.name ?? name
    description = pkg.description ?? ''
  } catch {
    // not a node project
  }
  return { owner: 'local', name, description, stars: 0, forks: 0, openIssues: 0, language: '', url: resolve(dir), defaultBranch: '' }
}

function progress(done: number, total: number) {
  if (tty) process.stderr.write(`\r${dim(`  scanning the crypt… ${done}/${total} files`)}`)
  if (tty && done === total) process.stderr.write('\n')
}

/** Resolve the target: a local folder, or owner/repo on GitHub. */
async function target(arg: string | undefined, gh: GitHub) {
  const isDir = !arg || existsSync(arg)
  if (isDir) {
    const dir = arg ?? '.'
    const remote = repoFromGit(dir)
    return { dir, source: localSource(resolve(dir)), info: localInfo(dir), remote: remote ? parseRepo(remote) : undefined }
  }
  const { owner, repo } = parseRepo(arg!)
  const info = await gh.repo(owner, repo)
  return { dir: undefined, source: gh.source(owner, repo, info.defaultBranch), info, remote: { owner, repo } }
}

// ─── commands ─────────────────────────────────────────────────────────────────

async function main() {
  const [cmd, ...rest] = process.argv.slice(2)
  const { pos, flags } = args(rest)
  const gh = new GitHub({ token: token() })

  switch (cmd) {
    case 'explain':
    case 'scan': {
      const t = await target(pos[0], gh)
      const { analysis } = await analyzeRepo(t.source, { onProgress: progress })
      let info = t.info
      let issues: Awaited<ReturnType<GitHub['issues']>> = []
      if (t.remote) {
        info = t.dir ? { ...(await gh.repo(t.remote.owner, t.remote.repo).catch(() => info)) } : info
        issues = await gh.issues(t.remote.owner, t.remote.repo).catch(() => [])
      }
      const md = buildReport(info, analysis, issues)
      if (flags.out) {
        writeFileSync(String(flags.out), md)
        console.log(green(`✝ Breakdown written to ${flags.out}`))
      } else console.log(md)
      return
    }

    case 'map': {
      const t = await target(pos[0], gh)
      const { analysis } = await analyzeRepo(t.source, { onProgress: progress })
      console.log(moduleMermaid(analysis))
      return
    }

    case 'issues': {
      const r = flags.repo ? parseRepo(String(flags.repo)) : (() => {
        const url = repoFromGit('.')
        return url ? parseRepo(url) : die('Not a GitHub repo here. Pass --repo owner/repo.')
      })()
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
      const remoteArg = flags.repo ? String(flags.repo) : repoFromGit(dir)
      if (!remoteArg) die('No GitHub remote found. Pass --repo owner/repo.')
      const { owner, repo } = parseRepo(remoteArg)
      // scan the local folder only when it is a clone of the same repo; otherwise read it from GitHub
      const here = repoFromGit(dir)
      const hereRepo = here ? parseRepo(here) : undefined
      const local = !!hereRepo && hereRepo.owner.toLowerCase() === owner.toLowerCase() && hereRepo.repo.toLowerCase() === repo.toLowerCase()
      const [info, issue, prs] = await Promise.all([gh.repo(owner, repo), gh.issue(owner, repo, n), gh.pulls(owner, repo).catch(() => [])])
      const source = local ? localSource(resolve(dir)) : gh.source(owner, repo, info.defaultBranch)
      console.error(dim(`  summoning #${n} "${issue.title}" from ${local ? resolve(dir) : `${owner}/${repo}`}`))
      const { analysis, contents } = await analyzeRepo(source, { onProgress: progress })
      const ctx = buildIssueContext(issue, analysis, contents, prs)
      const spec = buildKiroSpec(ctx, analysis, info)
      const outDir = join(dir, spec.dir)
      mkdirSync(outDir, { recursive: true })
      writeFileSync(join(outDir, 'requirements.md'), spec.requirements)
      writeFileSync(join(outDir, 'design.md'), spec.design)
      writeFileSync(join(outDir, 'tasks.md'), spec.tasks)
      writeFileSync(join(outDir, 'prompt.md'), spec.prompt)
      console.log(bold(red(`\n  ☠ #${n} bound into a Kiro spec  `)) + dim(`haunt ${ctx.haunt.total}/100`))
      console.log(`  ${green('✝')} ${join(spec.dir, 'requirements.md')}`)
      console.log(`  ${green('✝')} ${join(spec.dir, 'design.md')}`)
      console.log(`  ${green('✝')} ${join(spec.dir, 'tasks.md')}`)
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

  ${dim('Token: GITHUB_TOKEN, GH_TOKEN or `gh auth login`. Optional: without one you get 60 GitHub calls per hour.')}
`)
  }
}

main().catch((e) => die(e instanceof Error ? e.message : String(e)))
