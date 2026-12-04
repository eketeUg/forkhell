/**
 * Property-based tests for the ForkHell core (fast-check + vitest).
 * Each property states a rule the code must keep for ANY input, then fast-check
 * tries hundreds of generated inputs (and shrinks any failure to the smallest case).
 */

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { IssueData, PRData, RepoAnalysis, RepoInfo } from './types'
import { hauntScore, rankIssues, issueSections, buildIssueContext } from './issues'
import { buildKiroSpec } from './spec'
import { parseRepo } from './github'
import { resolveImport, moduleOf, parseImports } from './analyze'
import { crc32, zip } from './zip'

const NOW = Date.parse('2026-12-04T00:00:00Z')
const DAY = 86_400_000

// ─── generators ───────────────────────────────────────────────────────────────

const isoBefore = (maxDays: number) => fc.integer({ min: 0, max: maxDays }).map((d) => new Date(NOW - d * DAY).toISOString())

const issueArb: fc.Arbitrary<IssueData> = fc.record({
  number: fc.integer({ min: 1, max: 99999 }),
  // full Unicode, newlines, markdown and backticks: issue text is untrusted
  title: fc.oneof(
    fc.string({ unit: 'binary', minLength: 1, maxLength: 120 }),
    fc.tuple(fc.string({ maxLength: 30 }), fc.constantFrom('\n', '\r\n', '\n\n# ', '`', '``'), fc.string({ maxLength: 30 })).map(([a, sep, b]) => `${a}${sep}${b}`)
  ),
  body: fc.oneof(fc.string({ unit: 'binary', maxLength: 2000 }), fc.constantFrom('### Steps to reproduce\n1. run it\n### Expected behavior\nworks\n### Actual behavior\ncrash', '```js\nthrow new TypeError("x is undefined")\n```', '**Expected**\n\n`[]`\n\n**Actual**\n\n`[1]`')),
  labels: fc.array(fc.constantFrom('bug', 'critical', 'security', 'enhancement', 'docs', 'good first issue', 'p0', 'crash', 'question'), { maxLength: 4 }),
  url: fc.constant('https://github.com/o/r/issues/1'),
  author: fc.constant('someone'),
  createdAt: isoBefore(3000),
  updatedAt: isoBefore(3000),
  comments: fc.nat({ max: 500 }),
  reactions: fc.nat({ max: 2000 }),
  assignees: fc.nat({ max: 3 }),
})

const name = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_-]{0,20}$/)

const repoInfo: RepoInfo = {
  owner: 'o', name: 'r', description: '', stars: 0, forks: 0, openIssues: 0, language: 'TypeScript', url: 'https://github.com/o/r', defaultBranch: 'main',
}

function analysisOf(paths: string[]): RepoAnalysis {
  return {
    files: paths.map((p) => ({ path: p, module: moduleOf(p), language: 'TypeScript', lines: 10, imports: [], importedBy: 0, exports: [], isTest: false })),
    modules: [], edges: [], languages: {}, frameworks: [], entryPoints: [], hubs: [], scripts: {}, testFiles: 0, testDirs: [],
    readmeSummary: '', readingOrder: [], totalFiles: paths.length, scannedFiles: paths.length,
  }
}

// ─── haunt score ──────────────────────────────────────────────────────────────

describe('haunt score', () => {
  it('always stays within its limits and adds up', () => {
    fc.assert(
      fc.property(issueArb, (issue) => {
        const h = hauntScore(issue, NOW)
        expect(h.age).toBeGreaterThanOrEqual(0)
        expect(h.age).toBeLessThanOrEqual(40)
        expect(h.silence).toBeGreaterThanOrEqual(0)
        expect(h.silence).toBeLessThanOrEqual(30)
        expect(h.pain).toBeGreaterThanOrEqual(0)
        expect(h.pain).toBeLessThanOrEqual(30)
        expect(h.total).toBe(h.age + h.silence + h.pain)
        expect(h.total).toBeLessThanOrEqual(100)
      })
    )
  })

  it('labels each score with the right level', () => {
    fc.assert(
      fc.property(issueArb, (issue) => {
        const h = hauntScore(issue, NOW)
        const want = h.total >= 60 ? 'haunted' : h.total >= 30 ? 'restless' : 'at-rest'
        expect(h.level).toBe(want)
      })
    )
  })

  it('never drops when an issue gets older, quieter or more painful', () => {
    fc.assert(
      fc.property(issueArb, fc.integer({ min: 1, max: 900 }), fc.nat({ max: 50 }), (issue, days, extra) => {
        const base = hauntScore(issue, NOW).total
        const older = { ...issue, createdAt: new Date(Date.parse(issue.createdAt) - days * DAY).toISOString() }
        const quieter = { ...issue, updatedAt: new Date(Date.parse(issue.updatedAt) - days * DAY).toISOString() }
        const louder = { ...issue, reactions: issue.reactions + extra, comments: issue.comments + extra }
        expect(hauntScore(older, NOW).total).toBeGreaterThanOrEqual(base)
        expect(hauntScore(quieter, NOW).total).toBeGreaterThanOrEqual(base)
        expect(hauntScore(louder, NOW).total).toBeGreaterThanOrEqual(base)
      })
    )
  })

  it('ranks issues from most to least haunted, keeping every issue', () => {
    fc.assert(
      fc.property(fc.array(issueArb, { maxLength: 40 }), (issues) => {
        const ranked = rankIssues(issues, NOW)
        expect(ranked).toHaveLength(issues.length)
        for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].haunt.total).toBeGreaterThanOrEqual(ranked[i].haunt.total)
      })
    )
  })
})

// ─── issue parsing and Kiro specs ─────────────────────────────────────────────

describe('issue to Kiro spec', () => {
  it('never throws on any issue text, even hostile markdown', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 3000 }), (body) => {
        expect(() => issueSections(body)).not.toThrow()
      })
    )
  })

  it('always writes a valid spec for any issue: EARS criteria, the issue number, and a PR that fixes it', () => {
    const files = ['src/app.ts', 'src/routes/users.ts', 'lib/request.js']
    const contents = new Map(files.map((f) => [f, 'export function handleUser() {}\n']))
    fc.assert(
      fc.property(issueArb, (issue) => {
        const ctx = buildIssueContext(issue, analysisOf(files), contents, [], NOW)
        const spec = buildKiroSpec(ctx, analysisOf(files), repoInfo)
        expect(spec.dir).toMatch(new RegExp(`^\\.kiro/specs/fix-issue-${issue.number}-[a-z0-9-]*$`))
        expect(spec.requirements).toContain('WHEN')
        expect(spec.requirements).toContain('THE SYSTEM SHALL')
        expect(spec.requirements).toContain(`#${issue.number}`)
        expect(spec.tasks).toContain(`Fixes #${issue.number}`)
        expect(spec.prompt).toContain(`#${issue.number}`)
        // an issue title must never break a heading or the PR title onto a second line
        for (const doc of [spec.requirements, spec.design, spec.tasks]) {
          const [heading, next] = doc.split('\n')
          expect(heading.startsWith('# ')).toBe(true)
          expect(next).toBe('')
        }
        const prTitle = spec.tasks.split('\n').find((l) => l.includes('Title: `Fix #'))!
        expect(prTitle.trim().endsWith('`')).toBe(true)
      }),
      { numRuns: 200 }
    )
  })

  it('always finds a file whose path is named in the issue', () => {
    fc.assert(
      fc.property(name, name, issueArb, (dir, file, issue) => {
        const path = `src/${dir}/${file}.ts`
        const files = [path, 'src/other.ts']
        const contents = new Map(files.map((f) => [f, '']))
        const named = { ...issue, body: `It crashes in ${path}:42\n\n${issue.body}` }
        const ctx = buildIssueContext(named, analysisOf(files), contents, [], NOW)
        expect(ctx.files[0]?.path).toBe(path)
      })
    )
  })

  it('links a PR that mentions the issue number', () => {
    fc.assert(
      fc.property(issueArb, fc.integer({ min: 1, max: 99999 }), (issue, prNumber) => {
        const pr: PRData = { number: prNumber, title: 'Fix things', body: `Fixes #${issue.number}`, url: '', state: 'merged', mergedAt: null }
        const ctx = buildIssueContext(issue, analysisOf([]), new Map(), [pr], NOW)
        expect(ctx.relatedPRs.map((r) => r.pr.number)).toContain(prNumber)
      })
    )
  })
})

// ─── repo parsing and import resolution ───────────────────────────────────────

describe('repo and import parsing', () => {
  it('reads owner/repo from every common GitHub address form', () => {
    fc.assert(
      fc.property(name, name, (owner, repo) => {
        const forms = [
          `${owner}/${repo}`,
          `https://github.com/${owner}/${repo}`,
          `https://github.com/${owner}/${repo}.git`,
          `git@github.com:${owner}/${repo}.git`,
          `github.com/${owner}/${repo}/issues/12`,
        ]
        for (const f of forms) expect(parseRepo(f)).toEqual({ owner, repo })
      })
    )
  })

  it('only resolves imports to files that exist in the repo', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.tuple(name, name).map(([d, f]) => `src/${d}/${f}.ts`), { minLength: 1, maxLength: 20 }), name, (paths, spec) => {
        const set = new Set(paths)
        for (const from of paths) {
          const r = resolveImport(from, `./${spec}`, set)
          if (r !== null) expect(set.has(r)).toBe(true)
          const r2 = resolveImport(from, `../${spec}`, set)
          if (r2 !== null) expect(set.has(r2)).toBe(true)
        }
      })
    )
  })

  it('resolves a relative import to its sibling file, with or without an extension', () => {
    fc.assert(
      fc.property(name, name, name, fc.constantFrom('', '.js', '.ts'), (dir, a, b, ext) => {
        fc.pre(a !== b)
        const from = `src/${dir}/${a}.ts`
        const to = `src/${dir}/${b}.ts`
        expect(resolveImport(from, `./${b}${ext}`, new Set([from, to]))).toBe(to)
      })
    )
  })

  it('finds every import statement it is given', () => {
    fc.assert(
      fc.property(fc.uniqueArray(name, { minLength: 1, maxLength: 8 }), (mods) => {
        const src = mods.map((m, i) => (i % 2 ? `import { x } from './${m}'` : `const y = require("./${m}")`)).join('\n')
        expect(new Set(parseImports('src/a.ts', src))).toEqual(new Set(mods.map((m) => `./${m}`)))
      })
    )
  })
})

// ─── zip writer ───────────────────────────────────────────────────────────────

describe('zip writer', () => {
  it('matches the standard CRC-32 check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('writes a well-formed archive for any set of files', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.record({ path: name.map((n) => `.kiro/specs/x/${n}.md`), text: fc.string({ maxLength: 500 }) }), { selector: (f) => f.path, maxLength: 6 }),
        (files) => {
          const out = zip(files)
          const view = new DataView(out.buffer)
          const end = out.length - 22
          expect(view.getUint32(end, true)).toBe(0x06054b50) // end-of-central-directory signature
          expect(view.getUint16(end + 10, true)).toBe(files.length) // entry count
          // walk the local headers and read every file back
          let p = 0
          const dec = new TextDecoder()
          for (const f of files) {
            expect(view.getUint32(p, true)).toBe(0x04034b50)
            const size = view.getUint32(p + 18, true)
            const nameLen = view.getUint16(p + 26, true)
            expect(dec.decode(out.slice(p + 30, p + 30 + nameLen))).toBe(f.path)
            const data = out.slice(p + 30 + nameLen, p + 30 + nameLen + size)
            expect(dec.decode(data)).toBe(f.text)
            expect(view.getUint32(p + 14, true)).toBe(crc32(data))
            p += 30 + nameLen + size
          }
        }
      )
    )
  })
})
