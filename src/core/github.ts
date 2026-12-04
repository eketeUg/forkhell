/**
 * GitHub client shared by the web app and the CLI.
 * - API calls (5 per repo) go to api.github.com, which allows 60 per hour without a token.
 * - File contents come from raw.githubusercontent.com, which does not count against that limit.
 */

import type { CommitData, IssueData, PRData, RepoFile, RepoInfo, RepoSource } from './types'

export interface Cache {
  get(key: string): string | null
  set(key: string, value: string): void
}

export interface GitHubOptions {
  token?: string
  cache?: Cache
  cacheTtlMs?: number
}

const API = 'https://api.github.com'
const RAW = 'https://raw.githubusercontent.com'

export function parseRepo(input: string): { owner: string; repo: string } {
  const m = input.trim().match(/(?:github\.com[/:])?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?].*)?$/)
  if (!m) throw new Error('Use "owner/repo" or a GitHub URL.')
  return { owner: m[1], repo: m[2] }
}

export class GitHub {
  constructor(private opts: GitHubOptions = {}) {}

  private async api<T>(path: string): Promise<T> {
    const key = `forkhell:gh:${path}`
    const ttl = this.opts.cacheTtlMs ?? 10 * 60 * 1000
    const hit = this.opts.cache?.get(key)
    if (hit) {
      try {
        const { ts, data } = JSON.parse(hit)
        if (Date.now() - ts < ttl) return data as T
      } catch {
        // ignore a broken cache entry
      }
    }
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json' }
    if (this.opts.token) headers.Authorization = `Bearer ${this.opts.token}`
    const res = await fetch(`${API}${path}`, { headers })
    if (!res.ok) {
      if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
        throw new Error('GitHub rate limit reached (60 requests per hour without a token). Try again later.')
      }
      if (res.status === 404) {
        const issue = path.match(/\/issues\/(\d+)$/)
        throw new Error(issue ? `Issue #${issue[1]} not found in this repository.` : 'Repository not found, or it is private.')
      }
      throw new Error(`GitHub error ${res.status}`)
    }
    const data = (await res.json()) as T
    try {
      this.opts.cache?.set(key, JSON.stringify({ ts: Date.now(), data }))
    } catch {
      // cache full: carry on without it
    }
    return data
  }

  async repo(owner: string, repo: string): Promise<RepoInfo> {
    const d = await this.api<any>(`/repos/${owner}/${repo}`)
    return {
      owner: d.owner?.login ?? owner,
      name: d.name,
      description: d.description ?? '',
      stars: d.stargazers_count,
      forks: d.forks_count,
      openIssues: d.open_issues_count,
      language: d.language ?? 'Unknown',
      url: d.html_url,
      defaultBranch: d.default_branch ?? 'main',
    }
  }

  async issues(owner: string, repo: string, limit = 50): Promise<IssueData[]> {
    const d = await this.api<any[]>(`/repos/${owner}/${repo}/issues?state=open&per_page=${limit}`)
    return d.filter((i) => !i.pull_request).map(toIssue)
  }

  async issue(owner: string, repo: string, n: number): Promise<IssueData> {
    const d = await this.api<any>(`/repos/${owner}/${repo}/issues/${n}`)
    if (d.pull_request) throw new Error(`#${n} is a pull request, not an issue.`)
    return toIssue(d)
  }

  async pulls(owner: string, repo: string, limit = 50): Promise<PRData[]> {
    const d = await this.api<any[]>(`/repos/${owner}/${repo}/pulls?state=all&per_page=${limit}`)
    return d.map((p) => ({
      number: p.number,
      title: p.title,
      body: p.body ?? '',
      url: p.html_url,
      state: p.merged_at ? 'merged' : p.state === 'open' ? 'open' : 'closed',
      mergedAt: p.merged_at,
    }))
  }

  async commits(owner: string, repo: string, limit = 20): Promise<CommitData[]> {
    const d = await this.api<any[]>(`/repos/${owner}/${repo}/commits?per_page=${limit}`)
    return d.map((c) => ({
      sha: c.sha,
      message: String(c.commit.message).split('\n')[0].slice(0, 90),
      author: c.commit.author?.name ?? 'unknown',
      date: c.commit.author?.date ?? '',
      url: c.html_url,
    }))
  }

  async tree(owner: string, repo: string, branch: string): Promise<{ files: RepoFile[]; truncated: boolean }> {
    const d = await this.api<any>(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`)
    const files = (d.tree as any[]).filter((t) => t.type === 'blob').map((t) => ({ path: t.path as string, size: (t.size as number) ?? 0 }))
    return { files, truncated: !!d.truncated }
  }

  /** A RepoSource that reads a GitHub repo without using the API rate limit for file contents. */
  source(owner: string, repo: string, branch: string): RepoSource {
    let listed: RepoFile[] | null = null
    return {
      label: `${owner}/${repo}`,
      listFiles: async () => (listed ??= (await this.tree(owner, repo, branch)).files),
      readFile: async (path) => {
        const res = await fetch(`${RAW}/${owner}/${repo}/${encodeURIComponent(branch)}/${path.split('/').map(encodeURIComponent).join('/')}`)
        return res.ok ? res.text() : null
      },
    }
  }
}

function toIssue(i: any): IssueData {
  return {
    number: i.number,
    title: i.title,
    body: i.body ?? '',
    labels: (i.labels ?? []).map((l: any) => (typeof l === 'string' ? l : l.name)),
    url: i.html_url,
    author: i.user?.login ?? 'unknown',
    createdAt: i.created_at,
    updatedAt: i.updated_at,
    comments: i.comments ?? 0,
    reactions: i.reactions?.total_count ?? 0,
    assignees: (i.assignees ?? []).length,
    state: i.state === 'closed' ? 'closed' : 'open',
  }
}
