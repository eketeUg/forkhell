# ForkHell

**See how any GitHub repo really works. Find the bugs that haunt it. Bind each one to a Kiro spec.**

Category: **Frankenstein**

Links: [Live app](https://forkhell.vercel.app) · [GitHub](https://github.com/eketeUg/forkhell) · [Demo video](https://youtu.be/YLWUL20rQB8)

---

## Inspiration

Every developer has opened an unfamiliar repo with 300 open issues and felt the dread. Where does the code start? Which modules matter? Which issue should I fix first, and where in the code does it live? Has anyone already tried?

Answering those questions takes an hour of clicking through GitHub before you write a line of code. Kiro's spec-driven workflow is the best way to fix a non-trivial bug, but somebody still has to turn a messy issue into requirements, design and tasks first.

So we built a tool that does that groundwork, and dressed it as a horror game. Neglected issues are literally monsters lurking in the dark.

## What it does

Give ForkHell any public GitHub repo. It never needs a sign-in or an AI key.

**1. Explains the repo (the Atlas)**
- **Overview:** what the project is, its language mix, frameworks, how to run it, where it starts, and the central files that ripple widely when changed.
- **Map:** every module drawn as a grave, with arrows for imports. Click one to see its job, key files and what it defines.
- **Start here:** a reading order for new developers, good first issues, and the risky files to be careful with.
- A downloadable `FORKHELL.md` breakdown with a Mermaid module graph.

**2. Ranks every open issue by its haunt score (0–100)**
- **Age:** up to 40 points.
- **Silence:** up to 30, for how long nobody has touched it.
- **Pain:** up to 30, from reactions, comments, severity labels and having nobody assigned.
- Scores of 60 or more are **haunted**. The haunt level drives the UI's colour and glow, so the spooky look carries real information.

**3. Finds where each issue lives in the code**
- It matches file paths, stack frames, function names and error messages from the issue against the scanned code.
- It shows the likely files with the reasons and the exact code snippet.
- It lists earlier pull requests that mention the issue or share its words, so you don't repeat a failed fix.

**4. Turns any issue into a Kiro spec**
- `requirements.md`: EARS acceptance criteria built from the issue's "steps", "expected" and "actual" sections.
- `design.md`: the likely code, how those files connect, and prior attempts.
- `tasks.md`: a test-first plan that ends with a PR that `Fixes #n`.
- `prompt.md`: the same context as one prompt, for agents that don't read Kiro specs.
- Anything ForkHell had to guess is marked `REFINE` for Kiro to confirm. ForkHell gathers the facts, and Kiro does the reasoning.

**5. Three ways in**
- **Web app:** the Atlas, with a one-click `.zip` of the spec, and shareable links like `?repo=expressjs/express&issue=7532`.
- **CLI:** run `forkhell` for an interactive "crypt" shell that remembers your repo (`use`, `issues`, `fix 7532`, `explain`), with an animated ASCII logo and synthesised thunder, tolls and screams. Single commands work too, and pipes stay plain text.
- **MCP server:** run `forkhell mcp` to give Kiro or any MCP agent five tools: `explain_repo`, `module_map`, `list_haunted_issues`, `issue_context` and `write_kiro_spec`.

**6. Lets you fight it**

"Descend into the dungeon" plays the repo as a horror crawler:
- Commits become rooms, issues become monsters that hunt you by torchlight, and merged PRs become relics that make you stronger.
- Click a monster and **"Bind it to a Kiro spec"** jumps straight to that issue's spec.

### A real example

[expressjs/express#7532](https://github.com/expressjs/express/issues/7532) reports that `req.subdomains` splits an IPv6 host with dots. ForkHell:
- ranked `lib/request.js` first and showed the `subdomains` getter at line 383, where the bug lives;
- found five earlier PRs that tried to fix it;
- wrote the acceptance criterion `WHEN the steps to reproduce in issue #7532 are followed THE SYSTEM SHALL produce the expected result: [] for [::ffff:127.0.0.1]`.

## How we built it

- **One shared core** (`src/core`, TypeScript, no DOM or Node APIs) powers all three ways in. It holds the GitHub client, repo analysis, haunt score, issue matching, the spec writer and the report.
- **The analysis is deterministic, with no AI.** It parses imports and exports for JS/TS, Python, Go, Rust, Java, Kotlin, C# and Solidity. It resolves them into a module graph, and splits a dominant module one level deeper so the map stays readable. It detects entry points from `package.json`, `go.mod` and common file names.
- **It stays light on GitHub.** The web app makes 5 API calls per repo and reads file contents from `raw.githubusercontent.com`, which doesn't count against the 60-per-hour limit. The CLI and MCP reuse your `gh` login when present.
- **Web:** React 18 + Vite, HTML5 Canvas for the dungeon, and the Web Audio API for all game sound, with no audio files. Fonts are bundled locally: Nosifer, Creepster and Special Elite.
- **CLI:** bundled to one file with esbuild. The terminal palette matches the web theme. It has a readline shell, and its sounds are synthesised into WAV files and played by the system player.
- **MCP:** `@modelcontextprotocol/sdk` over stdio, with zod schemas and read-only tool annotations.
- **Tests:** 17 property-based tests with fast-check and vitest.

## Challenges we ran into

- **Finding the right code without AI.** Plain keyword matching ranked comment lines and common words highly. We added document-frequency filtering, which drops words found in more than 25% of files. We also preferred lines that define a name over lines that mention it, and ranked words from the issue title first. After that, express#7532 pointed at the real getter, not a `require` line.
- **Messy issue templates.** GitHub issue forms use headings like "What steps will reproduce the bug?". We made the section parser match the words anywhere in a heading line, and kept each EARS clause to one short sentence.
- **Untrusted text everywhere.** Issue titles can contain newlines, backticks and markdown. Property-based testing found that a newline in a title broke the generated spec's headings and its PR title (details in the Kiro write-up).
- **Rate limits.** Reading file contents from the raw CDN, instead of the contents API, keeps a full scan to 5 API calls.

## Accomplishments that we're proud of

- It gives a correct, useful answer on real, popular repos (express, flask) with zero AI calls and zero setup.
- One core serves three very different ways in: a web app, a terminal and AI agents.
- The horror theme carries meaning: haunt level is colour, monsters are real issues, and slaying one leads to a spec.
- Accessibility: motion and jump scares respect `prefers-reduced-motion`, and there are mute and scare toggles. The CLI respects `NO_COLOR` and gives plain output to pipes.

## What we learned

- Spec-driven development works best when the requirements come from evidence. ForkHell's job is to collect that evidence so Kiro starts from facts.
- Property-based tests are the right tool for code that eats untrusted text.
- A deterministic core makes the agent layer (MCP) trustworthy: the same repo always gives the same answer.

## What's next for ForkHell

- An optional AI pass to spot duplicate issues, and issues an already-merged PR has fixed.
- A GitHub Action that posts a weekly haunting report.
- "Sign in with GitHub" for one-click label, close and comment actions from the Atlas.
- Packaging the MCP server and steering as a Kiro Power.

## Built with

TypeScript · React · Vite · HTML5 Canvas · Web Audio API · Node.js · esbuild · Model Context Protocol SDK · zod · fast-check · vitest · GitHub REST API · Kiro Crew (specs, steering, hooks)
