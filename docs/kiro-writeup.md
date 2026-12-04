# How we used Kiro to build ForkHell

> Lines marked **[FILL]** need your own facts. Delete any claim you can't stand behind: judges check the repo.

ForkHell was built entirely in the **Kiro Crew** app, in two phases:

1. **The dungeon game**, built spec-first from `.kiro/specs/forkhell/`.
2. **The pivot into a repo scanner** that turns issues into Kiro specs. In one long Kiro Crew session, the agent researched the hackathon rules and this year's entries, helped us drop weaker ideas, then designed, built, tested and verified the tool.

ForkHell is also a tool *for* Kiro: its main output is a Kiro spec, and it ships an MCP server and steering file so Kiro can use it on any repo.

---

## Which Kiro surfaces we used

| Surface | What we did with it |
|---|---|
| **Kiro Crew** (dashboard app) | The whole build. The agent ran the work end to end: it researched the Kiroween rules and past winners on the web, wrote and refactored code, and ran the typecheck, tests and builds. It checked the web UI with headless Chrome screenshots, and tested the CLI shell and the MCP server in a pseudo-terminal. |
| **Kiro specs, steering, hooks** | `.kiro/specs/forkhell/`, three steering files, and four hooks in `.kiro/hooks/forkhell.json` |
| **Kiro Crew memory** | A correction we gave mid-build ("commit on main, I'll push myself") was saved as a lasting lesson for this repo, so the agent followed it for the rest of the session. |

We used only Kiro Crew. It was enough for a full product: web app, CLI, MCP server and tests. In the dashboard we watched each step, and code changes showed up as diff cards we could review.

**How Crew differed from a plain editor:**
- It held the whole project in context across many turns: game, scanner, CLI, MCP, tests and submission rules.
- It verified its own work instead of claiming it. It ran the CLI against real repos and read the generated specs, re-ran the property tests after each change, and rendered the web app and terminal output to screenshots it then inspected.
- Its safety layer shaped the workflow (see "Guardrails" below).

## Spec-driven development

**The game spec.** `.kiro/specs/forkhell/` holds:
- `requirements.md`: user stories in EARS form (17 `WHEN … SHALL` lines) covering repo ingestion, demo mode, dungeon generation, gameplay, the inspector and progression.
- `design.md`: architecture, data models, the generation algorithm, the game loop, the renderer and state management.
- `tasks.md`: a day-by-day task list.

The dungeon generator follows the design's rules. One room per commit, clamped to 5–15. Monster tier comes from labels, loot type from PR title keywords, and the seed from `owner/repo`. Those same rules later became property-based tests.

**Specs as the product.** The scanner turns *other people's* issues into Kiro specs. We designed the output around Kiro's own format:
- `requirements.md` uses EARS acceptance criteria taken from the issue's "steps to reproduce", "expected" and "actual" sections.
- `design.md` gives Kiro evidence instead of guesses: likely files, code snippets, the import links between them, and prior PRs.
- `tasks.md` is test-first: reproduce, confirm the root cause, fix, run all tests, then open a PR that `Fixes #n`.
- Every guessed line is marked `REFINE`, so Kiro knows what to confirm before it codes.

**Compared with vibe coding:**
- The spec-first game kept the generator's rules stable and testable.
- The pivot was faster but riskier: product decisions were made in conversation.
- In Kiro Crew we moved between both: spec-first for the game rules, conversation for the pivot. Then we wrote the new direction back into steering, so later work followed it.

## Steering

| File | What it steers |
|---|---|
| `.kiro/steering/product.md` | What ForkHell is and the shared core's outputs. Design rules: facts over guesses, no auth walls, read-only on GitHub, horror that does a job. |
| `.kiro/steering/tech.md` | Stack, constraints, file layout, coding conventions |
| `.kiro/steering/forkhell-mcp.md` | `inclusion: always`. Tells Kiro to call `explain_repo` before working in an unfamiliar repo, and `issue_context` before fixing an issue. For anything non-trivial it should use `write_kiro_spec`, and confirm every `REFINE` line first. |

**What made the biggest difference:** keeping steering in step with the product. When the project pivoted from game to scanner, `product.md` was rewritten. Its "facts, not guesses" rule then shaped every later choice: a deterministic core, no AI key, and `REFINE` markers.

## Agent hooks

`.kiro/hooks/forkhell.json`, written in the Kiro v1 hook schema:

| Hook | Trigger | Action |
|---|---|---|
| `typecheck-engine-on-save` | `PostFileSave` on `src/(engine\|hooks\|types)/` | `npm run --silent typecheck` |
| `property-tests-on-core-save` | `PostFileSave` on `src/(core\|engine)/` | `npm test --silent` (17 property tests) |
| `keep-mapping-in-sync` | `PostFileSave` on `src/engine/dungeon.ts` | Agent prompt: keep the GitHub → dungeon mapping in steering and the README in line with the code |
| `horror-theme-guard` | `PostFileSave` on `src/components/*.tsx` | Agent prompt: fonts and colours must come from `src/theme.ts`, and new animations must respect `prefers-reduced-motion` |

**The theme guard is the one that taught us something.** Early on, the horror fonts didn't show. Components hard-coded `"Courier New"` and beat the global CSS. We fixed it by moving every font and colour into `src/theme.ts`, then wrote the hook so it can't happen again. The project also keeps `FONT.code` as the one sanctioned plain monospace, for code snippets.

The hooks use Kiro's v1 schema, so the same file works in any Kiro app that runs hooks, for anyone who opens this repo. During the Kiro Crew build, the agent ran the same checks the command hooks encode, `npm run typecheck` and `npm test`, after every change. That is how the PBT bug below was caught and fixed in the same step.

## MCP

ForkHell **is** an MCP server: `forkhell mcp` (`cli/mcp.ts`).

| Tool | Read-only | What Kiro gets |
|---|---|---|
| `explain_repo` | yes | The full breakdown: how to run it, modules, reading order, haunted issues |
| `module_map` | yes | Mermaid graph plus per-module JSON |
| `list_haunted_issues` | yes | Issues ranked by haunt score |
| `issue_context` | yes | Likely files with reasons and snippets, prior PRs, steps/expected/actual |
| `write_kiro_spec` | writes local spec files only | `.kiro/specs/fix-issue-<n>-…/`, or the full text with `dryRun` |

**What this enables:** a Kiro agent dropped into an unknown repo can orient itself in one call. It can pick the most painful issue and start from a spec built on evidence, instead of grepping blind. Without MCP, that context-gathering is many manual steps and tabs.

We tested the server with a real MCP client over stdio. It listed the five tools, ranked express's issues, found `lib/request.js` for #7532, wrote the spec, and returned a clear error for a missing issue. Kiro config to copy: `examples/kiro-mcp.json`.

## Property-based testing

17 properties with fast-check and vitest (`npm test`), in `src/core/core.property.test.ts` and `src/engine/dungeon.property.test.ts`:
- **Haunt score:** stays in range, components add up, the level matches the thresholds, and it never drops as an issue gets older, quieter or more painful. Ranking keeps every issue, in order.
- **Spec writer:** for any issue text, including full Unicode, markdown, backticks and newlines, the spec has `WHEN`/`THE SYSTEM SHALL`, the issue number and `Fixes #n`.
- **Matching:** a file named in an issue is always ranked first, and a PR that mentions the issue is always linked.
- **Parsing:** every common GitHub address form gives the same `owner/repo`. Imports only resolve to files that exist, and siblings resolve with or without extensions.
- **Zip writer:** matches the standard CRC-32 check value (`0xCBF43926`) and round-trips any set of files.
- **Dungeon:** the same repo gives the same dungeon. It always has 5–15 rooms chained by doors, from entrance to boss, with every issue placed once on a floor tile and a safe entrance.

**What PBT caught that unit tests missed.** The first run passed, which we didn't trust. We widened the generators to hostile input: binary Unicode, plus titles joined with `\n`, `\r\n` or backticks. fast-check then shrank a failure to a one-character title, `"\n"`. A line break in an issue title broke the spec's markdown headings and its PR title. Hand-written unit tests used normal titles and would never have found it. Titles are now cleaned to one line everywhere they're used.

## Kiro powers

We didn't use a Kiro Power. The MCP server plus `forkhell-mcp.md` steering is already the shape of one, and packaging it as a Power is our next step.

## Guardrails that shaped the build

- **No direct pushes to `main`.** Kiro Crew's policy blocked a `git push origin main`. The agent rerouted to a feature branch and opened [PR #1](https://github.com/eketeUg/forkhell/pull/1). After we said we'd rather push ourselves, it saved that as a lasting preference: commit on local `main`, never push.
- **Protected config.** The agent wasn't allowed to write `.kiro/settings/mcp.json`. It shipped `examples/kiro-mcp.json` and told us the exact file to create instead.
- **Read-only by design.** These guardrails matched ForkHell's own rule: never write to GitHub, and only write the spec files you ask for.

## Kiro in numbers

| | |
|---|---|
| Specs | 1 app spec (17 EARS lines). The tool writes a 4-file spec per issue. |
| Steering files | 3 (one `inclusion: always`) |
| Hooks | 4 (2 command, 2 agent) |
| MCP tools shipped | 5 |
| Property tests | 17, which found 1 real bug |
