/**
 * ForkHell MCP server (stdio). Gives AI agents (Kiro, Claude Code, Cursor, …) the same powers as the CLI:
 *   explain_repo · module_map · list_haunted_issues · issue_context · write_kiro_spec
 * Read-only on GitHub. The only write is write_kiro_spec, into a folder the agent names.
 * Logs go to stderr: stdout belongs to the MCP protocol.
 */

import { resolve } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { GitHub, buildReport, moduleMermaid, rankIssues } from '../src/core/index'
import { issueSpec, resolveTarget, scan, token, writeSpec } from './shared'

const VERSION = '0.3.0'

const repoArg = z
  .string()
  .optional()
  .describe('GitHub repo as "owner/repo" or a URL. Omit to use the local folder in "dir" (or the current folder).')
const dirArg = z
  .string()
  .optional()
  .describe('Local folder of a clone. Its code is read from disk, and its GitHub remote is used for issues.')

function text(t: string) {
  return { content: [{ type: 'text' as const, text: t }] }
}

function fail(e: unknown) {
  return { isError: true, content: [{ type: 'text' as const, text: `ForkHell: ${e instanceof Error ? e.message : String(e)}` }] }
}

export async function startMcp() {
  const gh = new GitHub({ token: token() })
  const server = new McpServer({ name: 'forkhell', version: VERSION })

  server.registerTool(
    'explain_repo',
    {
      title: 'Explain a repo',
      description:
        'Breakdown of a codebase: purpose, languages, frameworks, how to run it, entry points, modules and how they connect, central files, a reading order for new developers, good first issues and the most haunted issues. Returns markdown. Use it before working in an unfamiliar repo.',
      inputSchema: { repo: repoArg, dir: dirArg },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ repo, dir }) => {
      try {
        const t = await resolveTarget(gh, { repo, dir })
        const { analysis } = await scan(t)
        const issues = t.remote ? await gh.issues(t.remote.owner, t.remote.repo).catch(() => []) : []
        return text(buildReport(t.info, analysis, issues))
      } catch (e) {
        return fail(e)
      }
    }
  )

  server.registerTool(
    'module_map',
    {
      title: 'Module dependency map',
      description: 'Mermaid graph of how the repo\'s modules import each other, plus a JSON list of modules with their role, size, key files and links.',
      inputSchema: { repo: repoArg, dir: dirArg },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ repo, dir }) => {
      try {
        const t = await resolveTarget(gh, { repo, dir })
        const { analysis } = await scan(t)
        const mods = analysis.modules.map(({ name, role, files, lines, keyFiles, dependsOn, usedBy }) => ({ name, role, files, lines, keyFiles, dependsOn, usedBy }))
        return text(`\`\`\`mermaid\n${moduleMermaid(analysis)}\n\`\`\`\n\n${JSON.stringify(mods, null, 2)}`)
      } catch (e) {
        return fail(e)
      }
    }
  )

  server.registerTool(
    'list_haunted_issues',
    {
      title: 'Rank open issues',
      description:
        'Open GitHub issues ranked by haunt score (0-100 = age up to 40 + silence up to 30 + pain up to 30). Higher means more neglected and more painful: fix those first. Returns JSON.',
      inputSchema: {
        repo: repoArg,
        dir: dirArg,
        limit: z.number().int().min(1).max(50).optional().describe('How many to return (default 15).'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ repo, dir, limit }) => {
      try {
        const t = await resolveTarget(gh, { repo, dir })
        if (!t.remote) return fail(new Error('No GitHub remote found. Pass repo "owner/repo".'))
        const issues = await gh.issues(t.remote.owner, t.remote.repo)
        const ranked = rankIssues(issues).slice(0, limit ?? 15).map(({ issue, haunt }) => ({
          number: issue.number, title: issue.title, url: issue.url, labels: issue.labels,
          haunt: haunt.total, level: haunt.level, age: haunt.age, silence: haunt.silence, pain: haunt.pain,
          comments: issue.comments, reactions: issue.reactions, assigned: issue.assignees > 0,
        }))
        return text(JSON.stringify({ repo: `${t.remote.owner}/${t.remote.repo}`, open: issues.length, issues: ranked }, null, 2))
      } catch (e) {
        return fail(e)
      }
    }
  )

  server.registerTool(
    'issue_context',
    {
      title: 'Find the code behind an issue',
      description:
        'For one GitHub issue: the files most likely involved (with reasons and code snippets), earlier pull requests that touched it, the steps/expected/actual sections, error messages and keywords. Use it before fixing an issue.',
      inputSchema: { repo: repoArg, dir: dirArg, issue: z.number().int().positive().describe('Issue number.') },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ repo, dir, issue }) => {
      try {
        const t = await resolveTarget(gh, { repo, dir })
        const { ctx } = await issueSpec(gh, t, issue)
        return text(JSON.stringify({
          issue: { number: ctx.issue.number, title: ctx.issue.title, url: ctx.issue.url, labels: ctx.issue.labels },
          haunt: ctx.haunt,
          sections: ctx.sections,
          errors: ctx.errors,
          keywords: ctx.keywords,
          files: ctx.files,
          relatedPRs: ctx.relatedPRs.map((r) => ({ number: r.pr.number, title: r.pr.title, state: r.pr.state, url: r.pr.url, why: r.why })),
        }, null, 2))
      } catch (e) {
        return fail(e)
      }
    }
  )

  server.registerTool(
    'write_kiro_spec',
    {
      title: 'Turn an issue into a Kiro spec',
      description:
        'Write .kiro/specs/fix-issue-<n>-<slug>/ with requirements.md (EARS acceptance criteria), design.md (code context and map), tasks.md (test-first fix plan) and prompt.md, into the folder "dir" (default: current folder). Lines marked REFINE are guesses to confirm. Returns the paths and the agent prompt. Set dryRun to get the files without writing.',
      inputSchema: {
        repo: repoArg,
        dir: dirArg,
        issue: z.number().int().positive().describe('Issue number.'),
        dryRun: z.boolean().optional().describe('Return the spec without writing files.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ repo, dir, issue, dryRun }) => {
      try {
        const t = await resolveTarget(gh, { repo, dir })
        const { ctx, spec } = await issueSpec(gh, t, issue)
        if (dryRun) {
          return text(`# ${spec.dir}\n\n## requirements.md\n\n${spec.requirements}\n\n## design.md\n\n${spec.design}\n\n## tasks.md\n\n${spec.tasks}`)
        }
        const root = resolve(dir ?? '.')
        const written = writeSpec(root, spec)
        return text(
          `Wrote a Kiro spec for #${ctx.issue.number} "${ctx.issue.title}" (haunt ${ctx.haunt.total}/100):\n${written.map((w) => `- ${w}`).join('\n')}\n\n` +
            `Next: confirm the REFINE lines in requirements.md and design.md, then run tasks.md.\n\n---\n\n${spec.prompt}`
        )
      } catch (e) {
        return fail(e)
      }
    }
  )

  await server.connect(new StdioServerTransport())
  console.error(`forkhell MCP server ${VERSION} ready on stdio`)
}
