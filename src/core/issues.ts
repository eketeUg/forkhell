/**
 * Issue intelligence: how neglected an issue is (haunt score), and which code it touches.
 * Deterministic: matches paths, stack frames and identifiers from the issue against the scanned repo.
 */

import type { ContextFile, HauntScore, IssueContext, IssueData, PRData, RepoAnalysis } from './types'

const DAY = 86_400_000

export function hauntScore(issue: IssueData, now = Date.now()): HauntScore {
  const ageDays = Math.max(0, (now - Date.parse(issue.createdAt)) / DAY)
  const silentDays = Math.max(0, (now - Date.parse(issue.updatedAt)) / DAY)
  const labels = issue.labels.map((l) => l.toLowerCase())
  // Age: up to 40 points, full at 2 years
  const age = Math.round(Math.min(1, ageDays / 730) * 40)
  // Silence: up to 30 points, full after a year with no activity
  const silence = Math.round(Math.min(1, silentDays / 365) * 30)
  // Pain: reactions, comments, severity labels, nobody assigned (max 30)
  let pain = Math.min(12, issue.reactions * 1.5) + Math.min(6, issue.comments * 0.5)
  if (labels.some((l) => /critical|security|blocker|p0|urgent|crash|regression/.test(l))) pain += 8
  else if (labels.some((l) => /bug|error|broken/.test(l))) pain += 5
  if (issue.assignees === 0) pain += 4
  pain = Math.round(Math.min(30, pain))
  const total = Math.min(100, age + silence + pain)
  return { total, age, silence, pain, level: total >= 60 ? 'haunted' : total >= 30 ? 'restless' : 'at-rest' }
}

const STOP = new Set(
  ('the and for with this that from when then have has not but are was were will would should could into ' +
    'there their they them what which while where your you our use using used also only just like than ' +
    'error errors issue issues bug bugs problem works working work does doesnt dont cant cannot please ' +
    'expected actual behavior behaviour steps reproduce version versions describe description happens ' +
    'same some more most other after before about because being been make makes made need needs true false ' +
    'null undefined return returns value values file files code line lines function method class type').split(' ')
)

/** Pull search clues out of an issue: paths, stack frames, identifiers, error messages. */
export function issueClues(issue: IssueData) {
  const text = `${issue.title}\n${issue.body}`
  const paths = new Set<string>()
  for (const m of text.matchAll(/([\w@.-]+(?:\/[\w@.-]+)*\.(?:tsx?|jsx?|mjs|cjs|py|go|rs|java|kt|rb|php|cs|swift|vue|svelte|sol|c|cpp|h))(?::\d+)?/g)) {
    paths.add(m[1].replace(/^\.\//, '').replace(/^.*?node_modules\/[^/]+\//, ''))
  }
  for (const m of text.matchAll(/File "([^"]+)", line \d+/g)) paths.add(m[1])
  const idents = new Set<string>()
  const noisy = (w: string) => w.length < 4 || /^[a-f0-9]+$/i.test(w) || /^(npm|npx|yarn|pnpm|curl|wget|http|https|localhost|repro|run|node|git|sudo)$/i.test(w)
  for (const m of text.matchAll(/`([^`\n]{2,60})`/g)) for (const w of m[1].match(/[A-Za-z_$][\w$]{2,}/g) ?? []) if (!noisy(w)) idents.add(w)
  for (const m of text.matchAll(/\b([a-z]+[A-Z][A-Za-z0-9]+|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]+|[a-z0-9]+_[a-z0-9_]+)\b/g)) idents.add(m[1])
  for (const m of text.matchAll(/at\s+([\w$.<>]+)\s+\(/g)) idents.add(m[1].split('.').pop()!)
  const words = new Set(
    (issue.title.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter((w) => !STOP.has(w))
  )
  const errors = [...new Set((text.match(/^.*\b(?:\w*Error|Exception|panic|FATAL|Traceback)\b.*$/gm) ?? []).map((l) => l.trim().slice(0, 160)))].slice(0, 4)
  return {
    paths: [...paths].slice(0, 20),
    idents: [...idents].filter((w) => !STOP.has(w.toLowerCase())).slice(0, 25),
    words: [...words].slice(0, 12),
    errors,
  }
}

/** Find markdown sections like "Steps to reproduce", "Expected behavior", "Actual behavior". */
export function issueSections(body: string): IssueContext['sections'] {
  const grab = (re: RegExp) => {
    const m = body.match(re)
    if (!m) return undefined
    const t = m[1].replace(/<!--[\s\S]*?-->/g, '').trim()
    return t ? t.slice(0, 800) : undefined
  }
  // A heading line (markdown # or **bold**) that contains the words anywhere, e.g. "## What steps will reproduce the bug?"
  const head = (words: string) =>
    new RegExp(`(?:^|\\n)[ \\t]*(?:#{1,6}[ \\t]+|\\*\\*)[^\\n]*?(?:${words})[^\\n]*\\n([\\s\\S]*?)(?=\\n[ \\t]*#{1,6}[ \\t]|\\n[ \\t]*\\*\\*[^\\n]+\\*\\*[ \\t:]*\\n|$)`, 'i')
  return {
    steps: grab(head('reproduc|\\brepro\\b|steps')),
    expected: grab(head('expected|should happen|desired')),
    actual: grab(head('actual|current behaviou?r|what happens|what happened|observed|instead')),
  }
}

function snippetAround(src: string, needles: string[]): ContextFile['snippet'] {
  const lines = src.split('\n')
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const defRe = (n: string) =>
    new RegExp(`(function\\s+${esc(n)}\\b|\\b${esc(n)}\\s*[:=]\\s*(async\\s+)?(function|\\(|[A-Za-z_$]+\\s*=>)|def\\s+${esc(n)}\\b|func\\s+(\\([^)]*\\)\\s*)?${esc(n)}\\b|class\\s+${esc(n)}\\b|['"]${esc(n)}['"]\\s*,\\s*(async\\s+)?function)`)
  // Pass 1: the first needle that this file defines. Pass 2: the first needle used in code, not comments.
  const passes: Array<(n: string) => number> = [
    (n) => lines.findIndex((l) => defRe(n).test(l)),
    (n) => lines.findIndex((l) => l.includes(n) && !/^\s*(\/\/|\*|#|\/\*)/.test(l)),
    (n) => lines.findIndex((l) => l.includes(n)),
  ]
  for (const pass of passes) for (const n of needles) {
    const i = pass(n)
    if (i >= 0) {
      const start = Math.max(0, i - 3)
      return { startLine: start + 1, lines: lines.slice(start, i + 6).map((l) => l.slice(0, 160)) }
    }
  }
  return undefined
}

export function buildIssueContext(
  issue: IssueData,
  analysis: RepoAnalysis,
  contents: Map<string, string>,
  prs: PRData[],
  now = Date.now()
): IssueContext {
  const clues = issueClues(issue)
  const scored: ContextFile[] = []
  // Words found in many files say little about where the bug is: drop the common ones.
  const docFreq = new Map<string, number>()
  for (const i of clues.idents) {
    let n = 0
    for (const src of contents.values()) if (src.includes(i)) n++
    docFreq.set(i, n)
  }
  const total = Math.max(1, contents.size)
  clues.idents = clues.idents.filter((i) => (docFreq.get(i) ?? 0) / total <= 0.25)
  const rarity = (i: string) => docFreq.get(i) ?? 0
  const titleLower = issue.title.toLowerCase()

  for (const f of analysis.files) {
    let score = 0
    const reasons: string[] = []
    const base = f.path.split('/').pop()!
    const stem = base.replace(/\.[^.]+$/, '').toLowerCase()
    const src = contents.get(f.path) ?? ''

    for (const p of clues.paths) {
      if (f.path === p || f.path.endsWith('/' + p)) {
        score += 12
        reasons.push(`named in the issue (${p})`)
      } else if (p.split('/').pop() === base) {
        score += 6
        reasons.push(`same file name as ${p}`)
      }
    }
    const hitExports = clues.idents.filter((i) => f.exports.includes(i))
    if (hitExports.length) {
      score += 5 * Math.min(3, hitExports.length)
      reasons.push(`defines ${hitExports.slice(0, 3).join(', ')}`)
    }
    const hitIdents = clues.idents.filter((i) => !hitExports.includes(i) && i.length > 3 && src.includes(i))
    if (hitIdents.length) {
      score += 2 * Math.min(4, hitIdents.length)
      reasons.push(`uses ${hitIdents.slice(0, 3).join(', ')}`)
    }
    const hitWords = clues.words.filter((w) => stem.includes(w) || f.path.toLowerCase().includes(`/${w}`))
    if (hitWords.length) {
      score += 3 * hitWords.length
      reasons.push(`path matches "${hitWords.join('", "')}"`)
    }
    for (const e of clues.errors) {
      const msg = e.replace(/^.*?(?:Error|Exception):\s*/, '').slice(0, 40)
      if (msg.length > 12 && src.includes(msg)) {
        score += 10
        reasons.push('contains the error message')
        break
      }
    }
    if (f.isTest) score *= 0.6
    if (score > 0) {
      scored.push({
        path: f.path,
        score: Math.round(score),
        reasons,
        // show the code around the rarest matching name: the most specific clue
        snippet: src
          ? snippetAround(src, [
              ...hitExports,
              ...[...hitIdents].sort((a, b) => Number(titleLower.includes(b.toLowerCase())) - Number(titleLower.includes(a.toLowerCase())) || rarity(a) - rarity(b)),
              ...clues.errors.map((e) => e.slice(-30)),
            ])
          : undefined,
      })
    }
  }
  scored.sort((a, b) => b.score - a.score)

  // pull in direct neighbours of the best match (callers and callees)
  const top = scored.slice(0, 6)
  if (top[0]) {
    const best = analysis.files.find((f) => f.path === top[0].path)
    const near = analysis.files.filter((f) => best && (best.imports.includes(f.path) || f.imports.includes(best.path)))
    for (const n of near.slice(0, 3)) {
      if (!top.some((t) => t.path === n.path)) {
        top.push({ path: n.path, score: 1, reasons: [best!.imports.includes(n.path) ? `imported by ${top[0].path}` : `imports ${top[0].path}`] })
      }
    }
  }

  // related PRs: explicit links first, then shared title words
  const titleWords = new Set(clues.words)
  const related = prs
    .map((pr) => {
      const linked = new RegExp(`#${issue.number}\\b`).test(`${pr.title} ${pr.body}`)
      const shared = (pr.title.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter((w) => titleWords.has(w))
      return { pr, linked, shared }
    })
    .filter((r) => r.linked || r.shared.length >= 2)
    .sort((a, b) => Number(b.linked) - Number(a.linked) || b.shared.length - a.shared.length)
    .slice(0, 5)
    .map((r) => ({ pr: r.pr, why: r.linked ? `mentions #${issue.number}` : `shares "${r.shared.join('", "')}"` }))

  return {
    issue,
    haunt: hauntScore(issue, now),
    files: top,
    relatedPRs: related,
    keywords: [...clues.idents.slice(0, 8), ...clues.words.slice(0, 6)],
    sections: issueSections(issue.body),
    errors: clues.errors,
  }
}

export function rankIssues(issues: IssueData[], now = Date.now()) {
  return issues
    .map((issue) => ({ issue, haunt: hauntScore(issue, now) }))
    .sort((a, b) => b.haunt.total - a.haunt.total)
}
