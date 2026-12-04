/** Node-only helpers shared by the CLI and the MCP server. */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import {
  GitHub, analyzeRepo, buildIssueContext, buildKiroSpec, parseRepo,
  type IssueContext, type KiroSpec, type RepoAnalysis, type RepoFile, type RepoInfo, type RepoSource, type ScanResult,
} from '../src/core/index'

export function token(): string | undefined {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined
  } catch {
    return undefined
  }
}

export function repoFromGit(dir: string): string | undefined {
  try {
    const url = execFileSync('git', ['-C', dir, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return /github\.com/.test(url) ? url : undefined
  } catch {
    return undefined
  }
}

const SKIP = /(^|[/\\])(node_modules|dist|build|out|vendor|\.git|\.next|coverage|target|__pycache__|\.venv|venv)([/\\]|$)/

export function localSource(root: string): RepoSource {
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

export function localInfo(dir: string): RepoInfo {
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

export interface Target {
  /** Local folder when scanning a clone, otherwise undefined. */
  dir?: string
  source: RepoSource
  info: RepoInfo
  remote?: { owner: string; repo: string }
}

/**
 * Resolve what to scan. `repo` may be "owner/repo" / a GitHub URL, or omitted.
 * `dir` is a local folder. When both point at the same repo, the local folder is read.
 */
export async function resolveTarget(gh: GitHub, opts: { repo?: string; dir?: string }): Promise<Target> {
  const dir = opts.dir
  if (opts.repo && !existsSync(opts.repo)) {
    const { owner, repo } = parseRepo(opts.repo)
    const here = dir ? repoFromGit(dir) : undefined
    const hereRepo = here ? parseRepo(here) : undefined
    const same = !!hereRepo && hereRepo.owner.toLowerCase() === owner.toLowerCase() && hereRepo.repo.toLowerCase() === repo.toLowerCase()
    const info = await gh.repo(owner, repo)
    return same
      ? { dir, source: localSource(resolve(dir!)), info, remote: { owner, repo } }
      : { source: gh.source(owner, repo, info.defaultBranch), info, remote: { owner, repo } }
  }
  const folder = opts.repo ?? dir ?? '.'
  const remote = repoFromGit(folder)
  const r = remote ? parseRepo(remote) : undefined
  const info = r ? await gh.repo(r.owner, r.repo).catch(() => localInfo(folder)) : localInfo(folder)
  return { dir: folder, source: localSource(resolve(folder)), info, remote: r }
}

/** Scans are slow on big repos: keep the last few in memory (MCP server sessions reuse them). */
const scans = new Map<string, Promise<ScanResult>>()
export function scan(t: Target, onProgress?: (d: number, n: number) => void): Promise<ScanResult> {
  const key = t.dir ? `dir:${resolve(t.dir)}` : `gh:${t.remote?.owner}/${t.remote?.repo}`
  let p = scans.get(key)
  if (!p) {
    p = analyzeRepo(t.source, { onProgress })
    p.catch(() => scans.delete(key))
    scans.set(key, p)
    if (scans.size > 6) scans.delete(scans.keys().next().value!)
  }
  return p
}

export async function issueSpec(gh: GitHub, t: Target, n: number): Promise<{ ctx: IssueContext; spec: KiroSpec; analysis: RepoAnalysis }> {
  if (!t.remote) throw new Error('Issues live on GitHub: this folder has no GitHub remote. Pass repo "owner/repo".')
  const [issue, prs, { analysis, contents }] = await Promise.all([
    gh.issue(t.remote.owner, t.remote.repo, n),
    gh.pulls(t.remote.owner, t.remote.repo).catch(() => []),
    scan(t),
  ])
  const ctx = buildIssueContext(issue, analysis, contents, prs)
  return { ctx, spec: buildKiroSpec(ctx, analysis, t.info), analysis }
}

/** Write the four spec files under `<root>/<spec.dir>/`. Returns the written paths. */
export function writeSpec(root: string, spec: KiroSpec): string[] {
  const outDir = join(root, spec.dir)
  mkdirSync(outDir, { recursive: true })
  const files: Array<[string, string]> = [
    ['requirements.md', spec.requirements],
    ['design.md', spec.design],
    ['tasks.md', spec.tasks],
    ['prompt.md', spec.prompt],
  ]
  return files.map(([name, text]) => {
    const p = join(outDir, name)
    writeFileSync(p, text)
    return p
  })
}
