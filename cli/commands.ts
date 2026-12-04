/** The CLI rituals. They throw RitualError instead of exiting, so the interactive shell survives mistakes. */

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GitHub, buildReport, moduleMermaid, parseRepo, rankIssues } from '../src/core/index'
import { issueSpec, repoFromGit, resolveTarget, scan, writeSpec } from './shared'
import { play } from './sound'
import * as ui from './ui'

export class RitualError extends Error {}

export type Flags = Record<string, string | true>

/** What the shell remembers between commands. One-shot commands start empty. */
export interface Session {
  repo?: string
  /** True inside the interactive shell: hints say `fix 12`, not `forkhell fix 12`. */
  shell?: boolean
}

const cmdName = (s: Session, rest: string) => (s.shell ? rest : `forkhell ${rest}`)

/** The repo to use: an explicit one, then the session's, then this folder's git remote. */
function pickRepo(s: Session, explicit?: string, dir = '.'): string {
  const r = explicit ?? s.repo ?? repoFromGit(dir)
  if (!r) throw new RitualError(s.shell ? 'No repo yet. Type: use owner/repo' : 'This folder has no GitHub remote. Pass --repo owner/repo.')
  const { owner, repo } = parseRepo(r)
  s.repo = `${owner}/${repo}`
  return s.repo
}

export async function explain(gh: GitHub, s: Session, target: string | undefined, flags: Flags) {
  const what = target ?? s.repo ?? '.'
  ui.banner(`reading the bones of ${what === '.' ? 'this folder' : what}`)
  const spin = ui.spinner('Opening the crypt…')
  try {
    const t = await resolveTarget(gh, { repo: what })
    if (t.remote) s.repo = `${t.remote.owner}/${t.remote.repo}`
    const { analysis } = await scan(t, (d, n) => spin.update(`Reading the bones… ${d}/${n} files`))
    spin.update('Counting the demons…')
    const issues = t.remote ? await gh.issues(t.remote.owner, t.remote.repo).catch(() => []) : []
    const md = buildReport(t.info, analysis, issues)
    spin.succeed(`${analysis.scannedFiles} files read · ${analysis.modules.length} modules · ${issues.length} open issues`)
    play('toll', 0.4)
    if (flags.out) {
      writeFileSync(String(flags.out), md)
      process.stderr.write(`  ${ui.bile('✝')} ${ui.bone('Breakdown written to')} ${ui.ember(String(flags.out))}\n\n`)
    } else process.stdout.write('\n' + ui.colorMarkdown(md) + '\n')
  } catch (e) {
    spin.fail('The crypt would not open')
    throw e
  }
}

export async function map(gh: GitHub, s: Session, target: string | undefined) {
  const what = target ?? s.repo ?? '.'
  ui.banner(`mapping ${what === '.' ? 'this folder' : what}`)
  const spin = ui.spinner('Tracing the passages…')
  try {
    const t = await resolveTarget(gh, { repo: what })
    if (t.remote) s.repo = `${t.remote.owner}/${t.remote.repo}`
    const { analysis } = await scan(t, (d, n) => spin.update(`Tracing the passages… ${d}/${n} files`))
    spin.succeed(`${analysis.modules.length} modules · ${analysis.edges.length} passages between them`)
    process.stdout.write(moduleMermaid(analysis) + '\n')
  } catch (e) {
    spin.fail('The passages are blocked')
    throw e
  }
}

export async function issues(gh: GitHub, s: Session, flags: Flags) {
  const full = pickRepo(s, flags.repo ? String(flags.repo) : undefined)
  const r = parseRepo(full)
  ui.banner(`counting the demons of ${full}`)
  const spin = ui.spinner('Listening at the graves…')
  let list
  try {
    list = await gh.issues(r.owner, r.repo)
  } catch (e) {
    spin.fail('The graves are silent')
    throw e
  }
  const ranked = rankIssues(list).slice(0, Number(flags.limit ?? 20))
  spin.succeed(`${list.length} open issues`)
  play(ranked.some((x) => x.haunt.level === 'haunted') ? 'growl' : 'heartbeat', 0.5)
  const cols = process.stdout.columns || 100
  const titleW = Math.max(20, Math.min(70, cols - 44))
  console.log(`\n  ${ui.dust('score haunt      level    issue   title')}`)
  for (const { issue, haunt } of ranked) {
    const n = String(haunt.total).padStart(3)
    const score = haunt.level === 'haunted' ? ui.bold(ui.red(n)) : haunt.level === 'restless' ? ui.ember(n) : ui.dust(n)
    const title = issue.title.length > titleW ? issue.title.slice(0, titleW - 1) + '…' : issue.title.padEnd(titleW)
    console.log(`  ${score}   ${ui.hauntBar(haunt.total)} ${ui.levelTag(haunt.level)} ${ui.blood(('#' + issue.number).padEnd(7))} ${ui.bone(title)} ${ui.dust(issue.labels.slice(0, 3).join(', '))}`)
  }
  if (!ranked.length) console.log(`  ${ui.bile('✝')} ${ui.bone('No open issues. This repo is at peace.')}`)
  else console.log(`\n  ${ui.dust('Bind one into a Kiro spec:')} ${ui.bone(cmdName(s, `fix ${ranked[0].issue.number}`))} ${ui.dust('(use the issue number, not the score)')}\n`)
}

export async function fix(gh: GitHub, s: Session, nArg: string | undefined, flags: Flags) {
  const n = Number(String(nArg ?? '').replace(/^#/, ''))
  if (!Number.isInteger(n) || n <= 0) throw new RitualError(`Name the issue by its number: ${cmdName(s, 'fix <number>')}`)
  const dir = String(flags.dir ?? '.')
  const full = pickRepo(s, flags.repo ? String(flags.repo) : undefined, dir)
  const r = parseRepo(full)
  ui.banner(`summoning #${n} from ${full}`)
  const spin = ui.spinner('Opening the crypt…')
  try {
    const t = await resolveTarget(gh, { repo: full, dir })
    spin.update(t.dir ? 'Reading your clone…' : 'Reading the repo from GitHub…')
    scan(t, (d, m) => spin.update(`Reading the bones… ${d}/${m} files`))
    const { ctx, spec } = await issueSpec(gh, t, n)
    // A closed issue is usually a typo or a haunt score typed by mistake: stop unless --force.
    if (ctx.issue.state === 'closed' && !flags.force) {
      const open = await gh.issues(r.owner, r.repo).catch(() => [])
      const byScore = rankIssues(open).filter((x) => x.haunt.total === n).map((x) => x.issue.number)
      const year = new Date(ctx.issue.createdAt).getFullYear()
      spin.fail(`#${n} is already dead`)
      throw new RitualError(
        `#${n} "${ctx.issue.title.slice(0, 50)}" is a closed issue from ${year}.` +
          (byScore.length ? ` ${n} is the haunt score of ${byScore.slice(0, 3).map((x) => `#${x}`).join(', ')}. Try: ${cmdName(s, `fix ${byScore[0]}`)}.` : '') +
          ` To bind the closed one anyway: ${cmdName(s, `fix ${n} --force`)}`
      )
    }
    spin.update('Binding the spec…')
    writeSpec(dir, spec)
    spin.succeed(`#${n} bound into a Kiro spec`)
    play('scream', 0.45)

    const h = ctx.haunt
    const lines = [
      ui.bone(ctx.issue.title.slice(0, 70)),
      `${ui.hauntBar(h.total)} ${ui.bold(String(h.total))}${ui.dust('/100')} ${ui.levelTag(h.level)} ${ui.dust(`age ${h.age} · silence ${h.silence} · pain ${h.pain}`)}`,
      '',
      ...['requirements.md', 'design.md', 'tasks.md', 'prompt.md'].map((f) => `${ui.bile('✝')} ${ui.parch(join(spec.dir, f))}`),
    ]
    if (ctx.files.length) {
      lines.push('', ui.bold(ui.bone('Where the demon hides')))
      for (const f of ctx.files.slice(0, 5)) lines.push(`${ui.ember(String(f.score).padStart(3))} ${ui.bone(f.path)} ${ui.dust(f.reasons[0] ?? '')}`)
    }
    if (ctx.relatedPRs.length) {
      lines.push('', ui.bold(ui.bone('Those who tried before')))
      for (const p of ctx.relatedPRs.slice(0, 3)) lines.push(`${ui.blood('#' + p.pr.number)} ${ui.parch(p.pr.title.slice(0, 60))} ${ui.dust(`(${p.pr.state})`)}`)
    }
    console.log('\n' + ui.box(`☠ #${n}`, lines))
    console.log(`\n  ${ui.dust('Next:')} ${ui.bone('open this folder in Kiro, pick the spec, confirm the REFINE lines, run the tasks.')}\n`)
  } catch (e) {
    spin.fail('The summoning failed')
    // `fix 6` right after `issues` usually means a haunt score, not an issue number: say so.
    if (e instanceof Error && /not found/i.test(e.message)) {
      const open = await gh.issues(r.owner, r.repo).catch(() => [])
      const byScore = rankIssues(open).filter((x) => x.haunt.total === n).map((x) => `#${x.issue.number}`)
      if (byScore.length) throw new RitualError(`There is no issue #${n}. ${n} is the haunt score of ${byScore.slice(0, 3).join(', ')}. Try: ${cmdName(s, `fix ${byScore[0].slice(1)}`)}`)
    }
    throw e
  }
}

// ─── help ─────────────────────────────────────────────────────────────────────

export function help(s: Session, version: string) {
  const w = (t: string) => process.stderr.write(t + '\n')
  const rituals: Array<[string, string, string]> = s.shell
    ? [
        ['use', '<owner/repo>', 'Choose the repo to haunt (remembered)'],
        ['explain', '[owner/repo | dir]', 'Read the bones: how it works, where to start'],
        ['issues', '[--limit N]', 'Count the demons, most haunted first'],
        ['fix', '<issue number>', 'Bind an issue into a Kiro spec'],
        ['map', '[owner/repo | dir]', "Draw the crypt's module map (Mermaid)"],
        ['sound', 'on | off', 'Thunder, tolls and screams'],
        ['clear', '', 'Wipe the screen'],
        ['exit', '', 'Leave the crypt (or Ctrl+C twice)'],
      ]
    : [
        ['explain', '[dir | owner/repo] [--out FILE]', 'Read the bones: how a repo works, where to start'],
        ['issues', '[--repo owner/repo] [--limit N]', 'Count the demons, most haunted first'],
        ['fix <n>', '[--repo owner/repo] [--dir .]', 'Bind an issue into a Kiro spec'],
        ['map', '[dir | owner/repo]', "Draw the crypt's module map (Mermaid)"],
        ['shell', '', 'Stay in the crypt: an interactive prompt'],
        ['mcp', '', 'Open a door for AI agents (MCP on stdio)'],
      ]
  w(`  ${ui.italic(ui.dust(ui.omen()))}  ${ui.dust(`v${version}`)}\n`)
  w(`  ${ui.bold(ui.bone('RITUALS'))}`)
  for (const [c, a, d] of rituals) w(`    ${ui.bold(ui.red(c.padEnd(8)))} ${ui.ember(a.padEnd(s.shell ? 20 : 34))} ${ui.parch(d)}`)
  if (s.shell) {
    w(`\n  ${ui.bold(ui.bone('TRY'))}`)
    for (const ex of ['use expressjs/express', 'issues', 'fix 7532', 'explain pallets/flask']) w(`    ${ui.red('›')} ${ui.bone(ex)}`)
  } else {
    w(`\n  ${ui.bold(ui.bone('EXAMPLES'))}`)
    for (const ex of ['forkhell', 'forkhell issues --repo pallets/flask', 'forkhell fix 7532 --repo expressjs/express', 'forkhell explain . --out FORKHELL.md']) w(`    ${ui.dust('$')} ${ui.bone(ex)}`)
    w(`\n  ${ui.bold(ui.bone('SPELLS'))}`)
    w(`    ${ui.ember('GITHUB_TOKEN')}${ui.dust(' · ')}${ui.ember('GH_TOKEN')}${ui.dust(' · ')}${ui.ember('gh auth login')}   ${ui.parch('more GitHub calls (optional, 60/hour without)')}`)
    w(`    ${ui.ember('NO_COLOR=1')}                                ${ui.parch('plain text')}`)
    w(`    ${ui.ember('FORKHELL_NO_ANIM=1')}${ui.dust(' · ')}${ui.ember('--quiet')}              ${ui.parch('no animation')}`)
    w(`    ${ui.ember('FORKHELL_NO_SOUND=1')}${ui.dust(' · ')}${ui.ember('--mute')}              ${ui.parch('no sound')}`)
  }
  w(`\n  ${ui.dust('Read-only on GitHub. The only files it writes are the specs you ask for.')}\n`)
}

