# ForkHell — Kiro Steering: Product Context

## What is ForkHell?
ForkHell is a repo scanner for developers and AI agents, dressed as a horror game.
Point it at any GitHub repo and it explains how the repo works, ranks its open
issues by how neglected they are, and turns any issue into a ready Kiro spec.
The same repo can also be played as a dungeon where its issues are the monsters.

It has two doors on one shared core (`src/core`, no DOM or Node APIs):
- **Web app** (`src/components/Atlas.tsx`): the Atlas, with Overview, Map, Issues and Start here tabs.
- **CLI** (`cli/forkhell.ts` → `bin/forkhell.mjs`): `explain`, `issues`, `fix <n>`, `map`.

## What the core produces

| Input | Output |
|---|---|
| File tree + file contents | Languages, frameworks, modules, import graph, entry points, central files, reading order |
| Open issues | Haunt score 0-100 = age (40) + silence (30) + pain (30) |
| One issue + scanned code + PRs | Likely files with reasons and snippets, prior PRs, reproduction sections |
| Issue context | `.kiro/specs/fix-issue-<n>-<slug>/` with requirements.md (EARS), design.md, tasks.md, prompt.md |

## Dungeon mapping (bonus mode)

| GitHub Source | Dungeon Element |
|---|---|
| Commits | Rooms (1 per commit, 5-15) |
| Open issues | Monsters, tier from labels (critical → boss, bug → demon, enhancement → orc) |
| Merged PRs | Relics (loot), type from title keywords |
| Monster in the inspector | "Bind it to a Kiro spec" jumps to that issue in the Atlas |

## Design principles
- **Facts, not guesses**: the core is deterministic. It gathers evidence; Kiro does the reasoning. Anything guessed is marked `REFINE` in the spec.
- **No auth walls**: public repos work with no token. The web app makes 5 GitHub API calls per repo and reads files from raw.githubusercontent.com. The CLI uses `GITHUB_TOKEN`, `GH_TOKEN` or `gh auth token` when present.
- **Read-only**: ForkHell never writes to GitHub. It writes spec files locally only when the user runs `fix`.
- **The horror look does a job**: haunt level drives colour and glow, monsters are real issues, slaying leads to a spec.
- **Every link goes to the real source**: files link to their GitHub blob line, issues and PRs to GitHub.
