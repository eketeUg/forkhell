/**
 * demoRepo.ts
 * Offline demo data so the app works instantly during judging
 * without hitting GitHub API rate limits.
 * Modelled loosely on a realistic open-source repo.
 */

import type { GitCommit, GitIssue, GitPR, RepoMeta } from '@/types'

export const DEMO_META: RepoMeta = {
  owner: 'forkhell',
  name: 'demo-repo',
  description: '🔱 A demo repo for ForkHell — dive into the dungeon!',
  stars: 1337,
  forks: 42,
  openIssues: 7,
  language: 'TypeScript',
  url: 'https://github.com/forkhell/demo-repo',
}

export const DEMO_COMMITS: GitCommit[] = [
  { sha: 'abc001', message: 'Initial commit: project scaffold', author: 'Alice', date: '2024-01-01T10:00:00Z', url: '#' },
  { sha: 'abc002', message: 'feat: add user authentication flow', author: 'Bob', date: '2024-01-03T14:00:00Z', url: '#' },
  { sha: 'abc003', message: 'fix: resolve null pointer in auth service', author: 'Alice', date: '2024-01-05T09:30:00Z', url: '#' },
  { sha: 'abc004', message: 'refactor: extract shared utilities', author: 'Carol', date: '2024-01-08T11:00:00Z', url: '#' },
  { sha: 'abc005', message: 'feat: dashboard v1 with live charts', author: 'Dave', date: '2024-01-10T16:00:00Z', url: '#' },
  { sha: 'abc006', message: 'fix: memory leak in WebSocket handler', author: 'Bob', date: '2024-01-12T08:00:00Z', url: '#' },
  { sha: 'abc007', message: 'chore: upgrade all dependencies', author: 'Alice', date: '2024-01-14T13:00:00Z', url: '#' },
  { sha: 'abc008', message: 'feat: add export to CSV', author: 'Carol', date: '2024-01-16T10:00:00Z', url: '#' },
  { sha: 'abc009', message: 'fix: critical XSS in comment renderer', author: 'Dave', date: '2024-01-18T17:00:00Z', url: '#' },
  { sha: 'abc010', message: 'release: v1.0.0 🎉', author: 'Alice', date: '2024-01-20T12:00:00Z', url: '#' },
]

export const DEMO_ISSUES: GitIssue[] = [
  { id: 1, number: 101, title: 'Login fails on Safari 17', labels: ['bug'], state: 'open', url: '#', createdAt: '2024-01-21T10:00:00Z' },
  { id: 2, number: 102, title: 'Dashboard crashes on mobile viewport', labels: ['bug', 'critical'], state: 'open', url: '#', createdAt: '2024-01-22T10:00:00Z' },
  { id: 3, number: 103, title: 'Add dark mode toggle', labels: ['enhancement', 'help wanted'], state: 'open', url: '#', createdAt: '2024-01-23T10:00:00Z' },
  { id: 4, number: 104, title: 'API rate limiting not enforced', labels: ['security', 'critical'], state: 'open', url: '#', createdAt: '2024-01-24T10:00:00Z' },
  { id: 5, number: 105, title: 'Pagination broken on page 3+', labels: ['bug'], state: 'open', url: '#', createdAt: '2024-01-25T10:00:00Z' },
  { id: 6, number: 106, title: 'Add CSV import feature', labels: ['feature', 'enhancement'], state: 'open', url: '#', createdAt: '2024-01-26T10:00:00Z' },
  { id: 7, number: 107, title: 'Memory usage spikes after 24h', labels: ['bug', 'performance'], state: 'open', url: '#', createdAt: '2024-01-27T10:00:00Z' },
]

export const DEMO_PRS: GitPR[] = [
  { id: 201, number: 201, title: 'fix: patch XSS vulnerability in renderer', state: 'merged', mergedAt: '2024-01-15T12:00:00Z', url: '#' },
  { id: 202, number: 202, title: 'feat: implement OAuth2 login', state: 'merged', mergedAt: '2024-01-13T10:00:00Z', url: '#' },
  { id: 203, number: 203, title: 'refactor: performance pass on data layer', state: 'merged', mergedAt: '2024-01-11T09:00:00Z', url: '#' },
  { id: 204, number: 204, title: 'fix: memory leak in WebSocket service', state: 'merged', mergedAt: '2024-01-09T14:00:00Z', url: '#' },
  { id: 205, number: 205, title: 'feat: add CSV export capability', state: 'merged', mergedAt: '2024-01-07T11:00:00Z', url: '#' },
]
