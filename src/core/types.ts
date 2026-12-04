/**
 * Shared types for the ForkHell core (repo scanner, issue context, Kiro spec writer).
 * The core runs in the browser and in Node (CLI), so it must not touch DOM or Node APIs.
 */

export interface RepoFile {
  path: string
  size: number
}

/** Anything ForkHell can read code from: a GitHub repo over HTTP, or a local folder. */
export interface RepoSource {
  label: string
  listFiles(): Promise<RepoFile[]>
  readFile(path: string): Promise<string | null>
}

export interface RepoInfo {
  owner: string
  name: string
  description: string
  stars: number
  forks: number
  openIssues: number
  language: string
  url: string
  defaultBranch: string
}

export interface IssueData {
  number: number
  title: string
  body: string
  labels: string[]
  url: string
  author: string
  createdAt: string
  updatedAt: string
  comments: number
  reactions: number
  assignees: number
  /** 'closed' only appears when a single issue is fetched by number. */
  state?: 'open' | 'closed'
}

export interface PRData {
  number: number
  title: string
  body: string
  url: string
  state: 'open' | 'closed' | 'merged'
  mergedAt: string | null
}

export interface CommitData {
  sha: string
  message: string
  author: string
  date: string
  url: string
}

// ─── Analysis ─────────────────────────────────────────────────────────────────

export interface FileNode {
  path: string
  module: string
  language: string
  lines: number
  /** Repo paths this file imports (resolved). */
  imports: string[]
  /** Number of repo files that import this one. */
  importedBy: number
  exports: string[]
  isTest: boolean
}

export interface ModuleInfo {
  name: string
  files: number
  lines: number
  role: string
  languages: Record<string, number>
  keyFiles: string[]
  exports: string[]
  dependsOn: string[]
  usedBy: string[]
}

export interface ModuleEdge {
  from: string
  to: string
  weight: number
}

export interface RepoAnalysis {
  files: FileNode[]
  modules: ModuleInfo[]
  edges: ModuleEdge[]
  languages: Record<string, number>
  frameworks: string[]
  entryPoints: string[]
  hubs: Array<{ path: string; importedBy: number }>
  scripts: Record<string, string>
  testFiles: number
  testDirs: string[]
  readmeSummary: string
  readingOrder: Array<{ path: string; why: string }>
  totalFiles: number
  scannedFiles: number
}

// ─── Issues ───────────────────────────────────────────────────────────────────

export interface HauntScore {
  total: number
  age: number
  silence: number
  pain: number
  level: 'haunted' | 'restless' | 'at-rest'
}

export interface ContextFile {
  path: string
  score: number
  reasons: string[]
  snippet?: { startLine: number; lines: string[] }
}

export interface IssueContext {
  issue: IssueData
  haunt: HauntScore
  files: ContextFile[]
  relatedPRs: Array<{ pr: PRData; why: string }>
  keywords: string[]
  sections: { steps?: string; expected?: string; actual?: string }
  errors: string[]
}

export interface KiroSpec {
  dir: string
  requirements: string
  design: string
  tasks: string
  prompt: string
}
