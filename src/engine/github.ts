/**
 * github.ts
 * Fetches commits, issues, PRs, and repo metadata from the GitHub REST API.
 * Falls back gracefully to cached localStorage data on rate-limit errors.
 */

import type {
  GitCommit,
  GitIssue,
  GitPR,
  RepoMeta,
  GithubApiCommit,
  GithubApiIssue,
  GithubApiPR,
  GithubApiRepo,
} from '@/types'

const BASE = 'https://api.github.com'
const CACHE_TTL_MS = 1000 * 60 * 10 // 10 minutes

function cacheKey(path: string) {
  return `forkhell:cache:${path}`
}

async function apiFetch<T>(path: string): Promise<T> {
  const key = cacheKey(path)
  const cached = localStorage.getItem(key)
  if (cached) {
    const { data, ts } = JSON.parse(cached)
    if (Date.now() - ts < CACHE_TTL_MS) return data as T
  }

  const res = await fetch(`${BASE}${path}`, {
    headers: { Accept: 'application/vnd.github+json' },
  })

  if (!res.ok) {
    const remaining = res.headers.get('x-ratelimit-remaining')
    if (remaining === '0') {
      throw new Error('GitHub API rate limit hit. Using cached data or switch to Demo Mode.')
    }
    throw new Error(`GitHub API error ${res.status}: ${res.statusText}`)
  }

  const data = await res.json() as T
  localStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }))
  return data
}

export function parseOwnerRepo(input: string): { owner: string; repo: string } {
  // Accept: "owner/repo", "https://github.com/owner/repo", "github.com/owner/repo"
  const match = input.match(/(?:github\.com\/)?([^/\s]+)\/([^/\s]+)/)
  if (!match) throw new Error('Invalid repo format. Use "owner/repo" or a GitHub URL.')
  return { owner: match[1], repo: match[2].replace(/\.git$/, '') }
}

export async function fetchRepoMeta(owner: string, repo: string): Promise<RepoMeta> {
  const data = await apiFetch<GithubApiRepo>(`/repos/${owner}/${repo}`)
  return {
    owner,
    name: data.name,
    description: data.description || 'No description.',
    stars: data.stargazers_count,
    forks: data.forks_count,
    openIssues: data.open_issues_count,
    language: data.language || 'Unknown',
    url: data.html_url,
  }
}

export async function fetchCommits(owner: string, repo: string, perPage = 20): Promise<GitCommit[]> {
  const data = await apiFetch<GithubApiCommit[]>(
    `/repos/${owner}/${repo}/commits?per_page=${perPage}`
  )
  return data.map((c) => ({
    sha: c.sha,
    message: c.commit.message.split('\n')[0].slice(0, 72),
    author: c.commit.author.name,
    date: c.commit.author.date,
    url: c.html_url,
  }))
}

export async function fetchIssues(owner: string, repo: string, perPage = 20): Promise<GitIssue[]> {
  const data = await apiFetch<GithubApiIssue[]>(
    `/repos/${owner}/${repo}/issues?state=open&per_page=${perPage}`
  )
  // GitHub issues endpoint also returns PRs — filter them out
  return data
    .filter((i) => !('pull_request' in i))
    .map((i) => ({
      id: i.id,
      number: i.number,
      title: i.title.slice(0, 80),
      labels: i.labels.map((l) => l.name),
      state: i.state as 'open' | 'closed',
      url: i.html_url,
      createdAt: i.created_at,
    }))
}

export async function fetchPRs(owner: string, repo: string, perPage = 20): Promise<GitPR[]> {
  const data = await apiFetch<GithubApiPR[]>(
    `/repos/${owner}/${repo}/pulls?state=closed&per_page=${perPage}`
  )
  return data
    .filter((pr) => pr.merged_at !== null)
    .map((pr) => ({
      id: pr.id,
      number: pr.number,
      title: pr.title.slice(0, 80),
      state: 'merged' as const,
      mergedAt: pr.merged_at,
      url: pr.html_url,
    }))
}

export async function fetchAllRepoData(input: string) {
  const { owner, repo } = parseOwnerRepo(input)
  const [meta, commits, issues, prs] = await Promise.all([
    fetchRepoMeta(owner, repo),
    fetchCommits(owner, repo),
    fetchIssues(owner, repo),
    fetchPRs(owner, repo),
  ])
  return { meta, commits, issues, prs }
}
