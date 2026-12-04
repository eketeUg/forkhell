<p align="center"><img src="public/logo.svg" width="160" alt="ForkHell emblem: a trident whose shaft forks like a git branch"></p>

# ForkHell 🔱

> **Kiroween 2026 · Frankenstein category**

**See how any GitHub repo really works. Find the bugs that haunt it. Bind each one to a Kiro spec.**

ForkHell is a repo scanner for developers and AI agents, wearing the skin of a horror game. Give it any public GitHub repo and it:

1. **Explains the repo**: languages, frameworks, how to run it, where it starts, its modules and how they connect, and the files that matter most.
2. **Guides new developers**: a reading order, good first issues, and what to be careful with.
3. **Ranks every open issue by its haunt score**: how old it is, how long nobody has touched it, and how much it hurts.
4. **Finds the code behind each issue**: files named in the issue, stack frames, matching function names, and earlier PRs that tried to fix it.
5. **Turns any issue into a Kiro spec**: `requirements.md` (EARS), `design.md` (code context and map) and `tasks.md` (test-first plan), ready to run in Kiro. It also writes a plain prompt for other agents.
6. **Lets you fight it**: descend into a dungeon where commits are rooms and issues are monsters. Click a monster to bind it to its Kiro spec.

It needs no AI key and no sign-in. ForkHell gathers the facts, and Kiro does the thinking.

## 🎮 Live Demo

> [forkhell.vercel.app](https://forkhell.vercel.app) · try it on [expressjs/express #7532](https://forkhell.vercel.app/?repo=expressjs/express&issue=7532)

## 🚀 Web app

Needs Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173 and enter a repo such as `expressjs/express`. You can link straight to a repo, an issue or a tab:

```
http://localhost:5173/?repo=expressjs/express&issue=7532
http://localhost:5173/?repo=pallets/flask&tab=map
```

| Tab | What you get |
|---|---|
| Overview | Description, language mix, frameworks, run scripts, entry points, central files, module table, downloadable `FORKHELL.md` breakdown |
| Map | Modules as graves, arrows for imports. Click one to see its job, key files and what it defines. |
| Issues | Issues ranked by haunt score. Each one shows the likely code with snippets, prior PRs and a live Kiro spec you can download as a `.zip`. |
| Start here | Reading order for new developers, good first issues, and risky files |

## 💀 CLI

```bash
npx github:eketeUg/forkhell explain expressjs/express --out FORKHELL.md   # breakdown of any repo
npx github:eketeUg/forkhell explain .                                     # or a local folder
npx github:eketeUg/forkhell issues --repo expressjs/express               # issues, most haunted first
npx github:eketeUg/forkhell fix 7532 --repo expressjs/express             # write .kiro/specs/fix-issue-7532-…/
npx github:eketeUg/forkhell map .                                         # module graph as Mermaid
```

To get a `forkhell` command on your machine from a clone, run `npm link` once. Otherwise use `node bin/forkhell.mjs`.

### The interactive crypt

Run `forkhell` with no command and the crypt stays open until you type `exit` or press Ctrl+C twice. The logo rises, blood runs down it, and lightning strikes twice with thunder. The prompt remembers the repo you are haunting:

```
  ☠ no repo › use expressjs/express
  ✝ Now haunting expressjs/express · ★ 69816 · 15 open issues and PRs
  ☠ expressjs/express › issues
  ☠ expressjs/express › fix 7532
  ☠ expressjs/express › explain
  ☠ expressjs/express › exit
```

Tab completes commands, ↑ recalls history, and `sound off` silences it. If you type a haunt score instead of an issue number (`fix 6` when #6 is a closed issue from 2009), it stops and suggests the right issue.

### Sound

The CLI ships no audio files. It synthesises each sound into a small WAV in your temp folder: thunder, a bell toll, a drip, a heartbeat, a growl and a scream. It plays them in the background with `afplay` on macOS, `paplay`/`aplay` on Linux, or PowerShell on Windows. The drip and thunder go with the logo, the toll with a finished breakdown, the heartbeat or growl with the issue list, the scream with a bound spec, and the growl with an error.

### Look

Every command shows a spinner while it reads the repo. `issues` draws a haunt bar for each issue, and `fix` ends with a tombstone box listing the spec files, the likely code and earlier attempts.

The decoration only appears on a live terminal and always goes to stderr. Piped output, `--out` files and `forkhell mcp` stay plain and silent. `NO_COLOR=1` turns off colour, `FORKHELL_NO_ANIM=1` or `--quiet` turns off animation, and `FORKHELL_NO_SOUND=1` or `--mute` turns off sound.

Inside a clone, `fix <n>` reads the local code and finds the repo from `git remote`. It writes:

```
.kiro/specs/fix-issue-<n>-<slug>/
  requirements.md   EARS acceptance criteria from the issue's steps, expected and actual sections
  design.md         likely files with reasons and code snippets, how they connect, prior PRs
  tasks.md          reproduce → confirm root cause → fix → run tests → open PR "Fixes #n"
  prompt.md         the same context as one prompt, for agents that do not read Kiro specs
```

Then open the folder in Kiro, pick the spec, and run its tasks.

A token is optional. The CLI uses `GITHUB_TOKEN`, `GH_TOKEN` or `gh auth token` if present. Without one, GitHub allows 60 API calls per hour, and each repo needs about 5.

## 🤖 MCP server for AI agents

`forkhell mcp` runs an MCP server on stdio, so Kiro, Claude Code, Cursor or any MCP client can use ForkHell:

| Tool | What the agent gets |
|---|---|
| `explain_repo` | The full breakdown as markdown: how the repo runs, its modules, reading order, haunted issues |
| `module_map` | Mermaid graph plus JSON for every module (role, size, key files, links) |
| `list_haunted_issues` | Open issues ranked by haunt score, as JSON |
| `issue_context` | The likely files with reasons and snippets, prior PRs, steps/expected/actual, errors |
| `write_kiro_spec` | Writes `.kiro/specs/fix-issue-<n>-…/` into a folder (or returns it with `dryRun`) |

Every tool takes `repo` (`owner/repo`) and/or `dir` (a local clone). Only `write_kiro_spec` writes, and only spec files on your disk. Nothing is ever written to GitHub.

**Add it to Kiro**: create `.kiro/settings/mcp.json` in your workspace (or `~/.kiro/settings/mcp.json` for every workspace) with the contents of [`examples/kiro-mcp.json`](examples/kiro-mcp.json):

```json
{
  "mcpServers": {
    "forkhell": {
      "command": "npx",
      "args": ["-y", "github:eketeUg/forkhell", "mcp"],
      "autoApprove": ["explain_repo", "module_map", "list_haunted_issues", "issue_context"]
    }
  }
}
```

In this repo you can point it at the local build instead: `"command": "node", "args": ["bin/forkhell.mjs", "mcp"]`. The steering file `.kiro/steering/forkhell-mcp.md` tells Kiro when to call each tool.

## 🧪 Property-based tests

```bash
npm test
```

17 properties run with [fast-check](https://fast-check.dev/) and vitest. Each one states a rule for *any* input, and fast-check tries hundreds of generated cases:

- The haunt score stays in range, adds up, matches its level, and never drops as an issue gets older, quieter or more painful.
- For any issue text, even hostile Unicode and markdown, the Kiro spec has EARS criteria, the issue number and `Fixes #n`, and no title can break its headings.
- A file named in an issue is always ranked first. A PR that mentions the issue is always linked.
- Every common GitHub address form parses to the same `owner/repo`. Imports only resolve to files that exist.
- The zip writer matches the CRC-32 check value and round-trips any set of files.
- The dungeon is the same for the same repo, has 5 to 15 chained rooms, and places every issue once, on a floor tile.

These tests caught a real bug: an issue title with a line break split the spec's markdown headings and the PR title. Titles are now cleaned to one line.

## 🔥 Haunt score

| Part | Max | What raises it |
|---|---|---|
| Age | 40 | Full at 2 years old |
| Silence | 30 | Full after a year with no activity |
| Pain | 30 | 👍 reactions, comments, `critical`/`security`/`bug` labels, nobody assigned |

60 or more is **haunted**, 30 to 59 is **restless**, and below 30 is **at rest**.

## ⚔️ The dungeon (bonus mode)

| GitHub Source | Dungeon Element |
|---|---|
| Commits | Rooms, with the commit message as the room's epitaph |
| Open issues | Monsters. Labels set the tier: `critical` → boss 💀, `bug` → demon 😈, `enhancement` → orc 👹 |
| Merged PRs | Relics: 🧪 +30 HP, ⚔️ +2 attack, 🛡️ +2 defense, 💎 +30 XP |

`WASD` to move, `Space` to strike, click a monster or relic to inspect it. Doors lead between commit rooms, and the next door stays sealed until the room is cleared. Torchlight, blood, jump scares, thunder and a heartbeat that quickens as you weaken are all generated live. Use 🔊 to mute and 👁 to turn off jump scares. Motion effects respect `prefers-reduced-motion`.

## 🧰 Built with Kiro

The `.kiro/` folder holds:

- **`.kiro/specs/forkhell/`**: requirements (EARS), design and tasks for the app
- **`.kiro/steering/product.md`**: what ForkHell is, what the core produces, design rules
- **`.kiro/steering/tech.md`**: stack constraints and conventions
- **`.kiro/steering/forkhell-mcp.md`**: when Kiro should call each ForkHell MCP tool
- **`.kiro/hooks/forkhell.json`**: agent hooks:
  - `typecheck-engine-on-save` runs `tsc` when engine, hook or type files change
  - `property-tests-on-core-save` runs the property tests when core or engine files change
  - `keep-mapping-in-sync` keeps steering and this README in line with the dungeon mapping
  - `horror-theme-guard` keeps every component on the shared theme and reduced-motion rules

ForkHell also produces Kiro specs for other repos, so Kiro can fix their issues spec-first.

## 🏗️ Project layout

```
src/core/        shared scanner: GitHub client, analysis, haunt score, issue context, spec writer, report
src/components/  Atlas, module map, dungeon canvas, HUD, inspector, horror atmosphere
cli/forkhell.ts  CLI, bundled to bin/forkhell.mjs with esbuild
cli/mcp.ts       MCP server (forkhell mcp)
cli/shared.ts    Node helpers shared by the CLI and the MCP server
examples/        Kiro MCP config to copy
```

```bash
npm run typecheck   # web + CLI
npm run build       # web bundle → dist/, CLI → bin/forkhell.mjs
```

## 📄 License

[MIT](LICENSE)
