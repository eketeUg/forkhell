/**
 * Turns an issue and its code context into a Kiro spec:
 *   .kiro/specs/fix-issue-<n>/requirements.md  (EARS acceptance criteria)
 *   .kiro/specs/fix-issue-<n>/design.md        (code context, map, prior PRs)
 *   .kiro/specs/fix-issue-<n>/tasks.md         (test-first fix plan)
 * plus a single prompt for agents that do not read Kiro specs.
 * ForkHell gathers facts; Kiro does the reasoning. Lines marked REFINE are guesses for Kiro to confirm.
 */

import type { IssueContext, KiroSpec, RepoAnalysis, RepoInfo } from './types'

const REFINE = '<!-- REFINE: ForkHell guessed this from the issue text. Kiro, confirm or rewrite. -->'

function oneLine(s: string | undefined, max = 220): string {
  return (s ?? '').replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** First real paragraph of an issue body: skips headings, templates and code blocks. */
function intro(body: string): string {
  const para = body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p.length > 20 && !/^#{1,6}\s|^\*\*[^*]+\*\*:?\s*$|^[-*]\s*\[[ x]\]/.test(p))
  return oneLine(para, 500)
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
}

export function specDir(ctx: IssueContext): string {
  return `.kiro/specs/fix-issue-${ctx.issue.number}-${slug(ctx.issue.title)}`
}

export function buildKiroSpec(ctx: IssueContext, analysis: RepoAnalysis, repo: RepoInfo): KiroSpec {
  const { issue, sections } = ctx
  // Issue titles are untrusted text: one line, no markdown control characters, never empty.
  const title = oneLine(issue.title, 200) || `Issue #${issue.number}`
  const isBug = issue.labels.some((l) => /bug|crash|error|regression|broken/i.test(l)) || !!sections.actual || ctx.errors.length > 0
  // Keep EARS clauses short: the full text lives in design.md.
  const firstSentence = (s: string | undefined) => {
    const t = oneLine(s, 400).replace(/[:;,.]+$/, '')
    const cut = t.split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, '')
    return cut.length <= 140 ? cut : ''
  }
  const trigger = sections.steps
    ? `the steps to reproduce in issue #${issue.number} are followed`
    : `the scenario described in issue #${issue.number} occurs`
  const expectedText = firstSentence(sections.expected)
  const expected = expectedText
    ? `produce the expected result: ${expectedText}`
    : isBug ? 'complete the operation without the reported failure' : `provide the behaviour requested in issue #${issue.number}`
  const actual = firstSentence(sections.actual) || (ctx.errors[0] ? oneLine(ctx.errors[0], 120) : '')
  const files = ctx.files.filter((f) => f.score > 0)
  const fileByPath = new Map(analysis.files.map((f) => [f.path, f]))

  const requirements = `# Requirements: ${title}

Source: [${repo.owner}/${repo.name}#${issue.number}](${issue.url}) · opened by @${issue.author} · labels: ${issue.labels.join(', ') || 'none'}
Haunt score: **${ctx.haunt.total}/100** (${ctx.haunt.level}) · age ${ctx.haunt.age} · silence ${ctx.haunt.silence} · pain ${ctx.haunt.pain}

## Introduction

${intro(issue.body) || title}

## Requirement 1: ${isBug ? 'Fix the reported behaviour' : 'Deliver the requested change'}

**User story:** As a user of ${repo.name}, I want ${isBug ? 'this to stop failing' : 'this change'}, so that ${isBug ? 'I can rely on it' : 'my use case is supported'}.

### Acceptance criteria

${REFINE}
1. WHEN ${trigger} THE SYSTEM SHALL ${expected}.
${actual ? `2. WHEN ${trigger} THE SYSTEM SHALL NOT produce the reported result: ${actual}.\n` : ''}${ctx.errors.length ? `${actual ? 3 : 2}. IF the input that triggers \`${oneLine(ctx.errors[0], 80)}\` is received THEN THE SYSTEM SHALL handle it without an unhandled error.\n` : ''}
## Requirement 2: Prove it stays fixed

**User story:** As a maintainer, I want an automated test for this issue, so that it cannot come back unnoticed.

### Acceptance criteria

1. WHEN the test suite runs THE SYSTEM SHALL include a test that reproduces issue #${issue.number} and fails without the fix.
2. WHEN the fix is applied THE SYSTEM SHALL pass that test and every existing test.
`

  const mapLines = files.slice(0, 6).map((f) => {
    const node = fileByPath.get(f.path)
    const out = node?.imports.filter((i) => files.some((x) => x.path === i)) ?? []
    return `- \`${f.path}\`${node ? ` (${node.module}, ${node.lines} lines, used by ${node.importedBy})` : ''}${out.length ? ` → imports ${out.map((o) => `\`${o}\``).join(', ')}` : ''}`
  })

  const design = `# Design: ${title}

## Overview

Fix [#${issue.number}](${issue.url}) in ${repo.owner}/${repo.name}. ForkHell scanned ${analysis.scannedFiles} of ${analysis.totalFiles} files and found the code below by matching paths, stack frames and names from the issue. Kiro: read these files first, confirm the root cause, then fill in **Root cause** and **Approach**.

## Clues from the issue

- Keywords: ${ctx.keywords.map((k) => `\`${k}\``).join(', ') || 'none found'}
${ctx.errors.length ? ctx.errors.map((e) => `- Error: \`${e}\``).join('\n') : '- No error message in the issue'}
${sections.steps ? `- Steps to reproduce: ${oneLine(sections.steps, 500)}` : '- No reproduction steps in the issue'}
${sections.expected ? `- Expected: ${oneLine(sections.expected, 400)}` : ''}
${sections.actual ? `- Actual: ${oneLine(sections.actual, 400)}` : ''}

## Likely code

${files.length ? files.map((f, i) => `### ${i + 1}. \`${f.path}\` (match score ${f.score})

Why: ${f.reasons.join('; ')}
${f.snippet ? `\n\`\`\`\n${f.snippet.lines.map((l, j) => `${String(f.snippet!.startLine + j).padStart(4)}  ${l}`).join('\n')}\n\`\`\`\n` : ''}`).join('\n') : 'ForkHell found no confident match. Search the repo for the keywords above.\n'}
## How these files connect

${mapLines.join('\n') || '- (no import links between the matched files)'}

## Prior attempts

${ctx.relatedPRs.length ? ctx.relatedPRs.map((r) => `- [#${r.pr.number} ${r.pr.title}](${r.pr.url}) (${r.pr.state}): ${r.why}`).join('\n') : '- No related pull requests found'}

## Root cause

${REFINE}
_To be confirmed by Kiro after reading the files above._

## Approach

${REFINE}
_To be written by Kiro: the smallest change that satisfies Requirement 1._

## Testing strategy

- Add a failing test that reproduces #${issue.number}${analysis.testDirs.length ? ` next to the existing tests in \`${analysis.testDirs[0]}\`` : ''}.
- Run the full suite${analysis.scripts.test ? ` (\`npm test\`: \`${analysis.scripts.test}\`)` : ''}.
`

  const tasks = `# Tasks: ${title}

- [ ] 1. Reproduce issue #${issue.number}
  - Write a test that fails the way the issue describes
  - _Requirements: 2.1_
- [ ] 2. Confirm the root cause
  - Read ${files.slice(0, 3).map((f) => `\`${f.path}\``).join(', ') || 'the code that matches the issue keywords'}
  - Write the root cause into design.md
  - _Requirements: 1.1_
- [ ] 3. Implement the fix
  - Smallest change that makes the new test pass
  - _Requirements: 1.1${actual ? ', 1.2' : ''}_
- [ ] 4. Run every test and fix any fallout
  - _Requirements: 2.2_
- [ ] 5. Open a pull request
  - Title: \`Fix #${issue.number}: ${title.replace(/`/g, "'").slice(0, 60)}\`
  - Body starts with \`Fixes #${issue.number}\` and explains the root cause
`

  const prompt = `You are fixing GitHub issue #${issue.number} in ${repo.owner}/${repo.name}: "${title}" (${issue.url}).

Issue summary: ${intro(issue.body) || title}
${sections.steps ? `Steps to reproduce: ${oneLine(sections.steps, 400)}\n` : ''}${sections.expected ? `Expected: ${oneLine(sections.expected, 300)}\n` : ''}${actual ? `Actual: ${oneLine(actual, 300)}\n` : ''}
Start with these files (found by matching the issue against the code):
${files.slice(0, 6).map((f) => `- ${f.path}: ${f.reasons.join('; ')}`).join('\n') || '- none matched; search for: ' + ctx.keywords.join(', ')}
${ctx.relatedPRs.length ? `\nRelated pull requests:\n${ctx.relatedPRs.map((r) => `- #${r.pr.number} ${r.pr.title} (${r.pr.state})`).join('\n')}\n` : ''}
Do this:
1. Write a test that reproduces the issue and fails.
2. Find and explain the root cause.
3. Make the smallest fix that passes the new test and all existing tests.
4. Open a pull request whose body starts with "Fixes #${issue.number}".
Do not change unrelated code.
`

  return { dir: specDir(ctx), requirements, design, tasks, prompt }
}
