<p align="center"><img src="public/logo.svg" width="160" alt="ForkHell emblem: a trident whose shaft forks like a git branch"></p>

<h1 align="center">ForkHell 🔱</h1>

<p align="center"><b>See how any GitHub repo really works. Find the bugs that haunt it. Bind each one to a Kiro spec.</b></p>

<p align="center">
  <a href="https://forkhell.vercel.app">Live app</a> ·
  <a href="https://forkhell.vercel.app/?repo=expressjs/express&issue=7532">Try it on express #7532</a> ·
  <a href="https://youtu.be/YLWUL20rQB8">Demo video</a> ·
  <a href="#-the-cli">CLI</a> ·
  <a href="#-the-mcp-server-for-ai-agents">MCP server</a> ·
  <a href="docs/kiro-writeup.md">How we used Kiro</a>
</p>

<p align="center"><i>Kiroween 2026 · Frankenstein category · MIT license · built with Kiro Crew</i></p>

<p align="center"><a href="https://youtu.be/YLWUL20rQB8"><img src="docs/screenshots/title.jpg" width="900" alt="ForkHell title screen. Click to watch the 2:40 demo video on YouTube."></a><br><a href="https://youtu.be/YLWUL20rQB8">▶ Watch the 2:40 demo</a></p>

---

## Contents

- [What is ForkHell?](#-what-is-forkhell)
- [Who it is for](#-who-it-is-for-use-cases)
- [Quick start](#-quick-start)
- [How it works (the core)](#-how-it-works-the-core)
- [The web app](#-the-web-app)
- [The CLI](#-the-cli)
- [The MCP server for AI agents](#-the-mcp-server-for-ai-agents)
- [The dungeon (bonus mode)](#️-the-dungeon-bonus-mode)
- [A real example: express #7532](#-a-real-example-expressjs-express-7532)
- [Running and building the project](#️-running-and-building-the-project)
- [Tests](#-property-based-tests)
- [Built with Kiro](#-built-with-kiro)
- [Project layout](#-project-layout)
- [Privacy, limits and safety](#-privacy-limits-and-safety)
- [Roadmap](#-roadmap)

---

## 👻 What is ForkHell?

ForkHell is a **repo scanner for developers and AI agents**, dressed as a horror game.

Give it any public GitHub repo. It will:

1. **Explain the repo.** What it is, its languages and frameworks, how to run it, where the code starts, its modules and how they connect, and which files matter most.
2. **Guide new developers.** A reading order, good first issues, and the risky files to be careful with.
3. **Rank every open issue by its _haunt score_.** How old it is, how long nobody has touched it, and how much it hurts.
4. **Find where each issue lives in the code.** It checks file paths, stack traces, function names and error messages from the issue, and shows the likely files with code snippets. It also lists earlier pull requests that tried to fix it.
5. **Turn any issue into a Kiro spec.** It writes `requirements.md` (EARS rules), `design.md` (the code context) and `tasks.md` (a test-first fix plan), ready to run in Kiro, plus a plain prompt for other AI tools.
6. **Let you fight it.** In the dungeon, commits are rooms, issues are monsters and merged PRs are loot. Click a monster to jump to its Kiro spec.

It has **three front doors** on one shared engine:

| Door | For | Start it with |
|---|---|---|
| 🌐 **Web app** | Anyone with a browser | [forkhell.vercel.app](https://forkhell.vercel.app) |
| 💀 **CLI** | Developers in a terminal | `npx github:eketeUg/forkhell` |
| 🤖 **MCP server** | AI agents (Kiro, Claude Code, Cursor…) | `npx github:eketeUg/forkhell mcp` |

**No AI key and no sign-in needed.** ForkHell gathers the facts with plain, repeatable code. Kiro, or another agent, does the thinking.

---

## 🎯 Who it is for (use cases)

| You are… | Your problem | What ForkHell gives you |
|---|---|---|
| **A new contributor** | "Where do I even start in this repo?" | **Start here**: a reading order, entry points, good first issues, and the files that ripple widely |
| **A maintainer** | Hundreds of open issues, no idea which matter | Issues ranked by **haunt score**, so the old, ignored, painful ones rise to the top |
| **A developer fixing a bug** | An hour of grepping before you find the code | **Where the demon hides**: the likely files and the exact lines, plus earlier PRs so you don't repeat a failed fix |
| **A Kiro user** | Turning a messy issue into requirements, design and tasks by hand | A ready `.kiro/specs/fix-issue-<n>/` folder, built from evidence |
| **An AI agent** | Dropped into an unknown repo with no context | Five MCP tools: explain the repo, map it, rank issues, find the code, write the spec |
| **A team lead or reviewer** | Getting to know a repo before a review, audit or takeover | A downloadable `FORKHELL.md` breakdown with a module graph |
| **A hackathon judge or student** | Learning how a real project is built | The **Map**: modules as graves, arrows for imports, click to explore |

---

## 🚀 Quick start

### In the browser (nothing to install)

Open **[forkhell.vercel.app](https://forkhell.vercel.app)**, type `owner/repo` (for example `expressjs/express`), and press **Open the crypt**.

Or jump straight in with a link:

```
https://forkhell.vercel.app/?repo=expressjs/express
https://forkhell.vercel.app/?repo=expressjs/express&issue=7532
https://forkhell.vercel.app/?repo=pallets/flask&tab=map
```

### In the terminal

Needs **Node.js 18 or newer**.

```bash
# run it straight from GitHub, nothing to install
npx github:eketeUg/forkhell

# or install the `forkhell` command for good
npm install -g github:eketeUg/forkhell
forkhell
```

### For an AI agent in Kiro

Add this to `.kiro/settings/mcp.json` in your workspace, or `~/.kiro/settings/mcp.json` for every workspace:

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

---

## 🧠 How it works (the core)

All three doors call the same engine in `src/core/`. It has no browser or Node-only code, so it runs everywhere, and the same repo always gives the same answer.

```
GitHub repo ─► 1. Fetch ─► 2. Scan ─► 3. Score issues ─► 4. Find the code ─► 5. Write the Kiro spec
```

### 1. Fetch (`src/core/github.ts`)

- It makes **about 5 GitHub API calls** per repo: repo info, open issues, pull requests, recent commits, and the file tree.
- It downloads file contents from `raw.githubusercontent.com`, which **does not count** against GitHub's limit of 60 calls per hour.
- The web app caches answers for 10 minutes. The CLI and MCP server also keep scans in memory.
- When you scan a **local folder** with the CLI, it reads your disk instead of GitHub.

### 2. Scan (`src/core/analyze.ts`)

It reads up to about 300 code files. It skips `node_modules`, build output, minified and lock files, and reads `src/` files first.

| It finds | How |
|---|---|
| **Languages** | File extensions (JS/TS, Python, Go, Rust, Java, Kotlin, C#, Ruby, PHP, Swift, Solidity, and more) |
| **Imports** | Patterns per language (`import`, `require`, `from … import`, Go `import`, Rust `mod`/`use`), resolved to real files in the repo |
| **Exports** | Functions, classes, types, CommonJS `exports.x`, and HTTP routes like `GET /users` |
| **Modules** | Files grouped by folder. A module that holds most of the code is split one level deeper, so the map stays useful. |
| **Module roles** | Guessed from folder names: `routes` means HTTP handlers, `models` means data, `utils` means shared helpers… |
| **Central files** | The files that the most other files import |
| **Entry points** | `package.json` `main`/`bin`, plus names like `index.ts`, `main.go`, `app.py`, `cmd/*/main.go` |
| **Frameworks** | From `package.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml` |
| **Tests** | Paths like `test/`, `__tests__/`, `*.test.ts`, `*_test.go`, `test_*.py` |
| **Reading order** | README, then entry points, then central files, then one key file per big module |

### 3. Score issues: the haunt score (`src/core/issues.ts`)

| Part | Max | What raises it |
|---|---|---|
| **Age** | 40 | How old the issue is (full at 2 years) |
| **Silence** | 30 | Days since anyone touched it (full at 1 year) |
| **Pain** | 30 | 👍 reactions, comments, `critical`/`security`/`crash` (+8) or `bug` (+5) labels, nobody assigned (+4) |

| Total | Level | Look |
|---|---|---|
| 60–100 | ☠ **Haunted** | Glowing blood red |
| 30–59 | 🕯 **Restless** | Ember orange |
| 0–29 | ✝ **At rest** | Dim bone |

### 4. Find the code behind an issue

It pulls clues out of the issue's title and body: file paths and stack frames, code names in backticks or camelCase, error lines, and the "Steps to reproduce", "Expected" and "Actual" sections. Then it scores every scanned file:

| Clue | Points |
|---|---|
| The file's path is named in the issue | +12 |
| Same file name as one in the issue | +6 |
| The file **defines** a name from the issue | +5 each (up to 3) |
| The file **uses** a name from the issue | +2 each (up to 4) |
| The file name matches a word in the title | +3 each |
| The file contains the error message | +10 |
| It is a test file | × 0.6 |

To keep it sharp:
- Names found in more than 25% of all files are dropped, because they point nowhere.
- Snippets show the line that **defines** a name before a comment that mentions it.
- The best file's direct import neighbours are added too.
- **Earlier PRs** that mention `#<issue>`, or share two or more title words, are listed as prior attempts.

### 5. Write the Kiro spec (`src/core/spec.ts`)

```
.kiro/specs/fix-issue-<n>-<title>/
  requirements.md   user stories + EARS rules ("WHEN … THE SYSTEM SHALL …") from steps / expected / actual
  design.md         clues, likely files with code snippets, how they connect, prior PRs, blanks for root cause
  tasks.md          reproduce with a test → confirm root cause → fix → run all tests → open PR "Fixes #n"
  prompt.md         the same facts as one prompt, for agents that don't read Kiro specs
```

Anything ForkHell had to guess is marked `<!-- REFINE -->`, so Kiro confirms it before coding. Issue text is treated as untrusted: titles are cleaned to one line, so they can't break headings or the PR title.

---

## 🌐 The web app

**[forkhell.vercel.app](https://forkhell.vercel.app)**

### Title screen

- Type `owner/repo` or paste a GitHub URL, or click an example (`expressjs/express`, `pallets/flask`).
- **Open the crypt** runs the scan with live progress: "Reading the bones… 42/142 files".
- **Just play the demo dungeon** starts the game with built-in data, with no network needed.

### The Atlas: four tabs

**Overview**: what the repo is, how it's built and how to run it.

![Atlas Overview of expressjs/express: language bar, counts, frameworks, run scripts, entry points, central files and the parts table](docs/screenshots/overview.jpg)

**Map**: modules as graves, arrows for imports. Click one to explore it.

![Module map of pallets/flask: src/flask modules connected by red import arrows, with a side panel for the chosen module](docs/screenshots/map.jpg)

**Issues**: most haunted first, where the bug hides, earlier PRs, and the live Kiro spec.

![Issues tab for expressjs/express #7532: ranked issue list, haunt bars, lib/request.js code snippet at line 383, prior PRs and the Kiro spec preview](docs/screenshots/issues.jpg)

**Start here**: a reading order and first quests for new developers.

![Start here tab: reading order, good first issues and risky files for expressjs/express](docs/screenshots/start-here.jpg)

| Tab | What you see |
|---|---|
| **Overview** | Description, language bar, counts (files, modules, tests, issues, stars), frameworks, npm scripts, entry points, central files, and the parts table (each module's job, size, what it uses, what uses it). **Download full breakdown** saves `FORKHELL-<repo>.md` with a Mermaid graph. |
| **Map** | Modules drawn as glowing graves, sized by lines of code. Arrows show imports, and thicker means more. Click a grave for its role, key files (linked to GitHub), what it defines, and the modules it uses or is used by. |
| **Issues** | Left: every open issue, most haunted first. Right: the chosen issue's age, silence and pain bars. **Where the demon hides** lists likely files with reasons and code snippets that link to the exact GitHub line. **Prior attempts** lists earlier PRs. **Bind it to a Kiro spec** previews all four spec files live. |
| **Start here** | Reading order for new developers, **your first quest** (good first issues), and **before you change anything** (risky files, where tests live). |

From the Issues tab you can:
- **Download spec (.zip)**: unzip it in your clone's root, open it in Kiro, and run the tasks.
- **Copy this file**: copy the spec file you're looking at.
- **Copy CLI command**: get `npx github:eketeUg/forkhell fix <n> --repo owner/repo`.

### Shareable links

| Parameter | Does |
|---|---|
| `?repo=owner/repo` | Opens that repo's Atlas straight away |
| `&issue=7532` | Opens the Issues tab on that issue |
| `&tab=map` | Opens a tab: `overview`, `map`, `issues` or `start` |
| `?demo` | Opens the demo dungeon straight away |

### Atmosphere

- Horror fonts are bundled locally: **Nosifer** (dripping logo), **Creepster** (headings), **Special Elite** (typewriter text).
- Blood drips, drifting fog, rising embers, random lightning with thunder, film grain and a vignette.
- The haunt level sets each issue's colour and glow, so the spooky look carries real data.
- Every motion effect turns off under your system's **reduce motion** setting.

---

## 💀 The CLI

The CLI is one bundled file, `bin/forkhell.mjs`. It works two ways.

![forkhell help: blood-red ASCII logo with drips, an omen line, and the list of rituals](docs/screenshots/cli-help.png)

### A. The interactive crypt (stays open)

```bash
forkhell          # or: npx github:eketeUg/forkhell
```

1. The logo rises, blood runs down it, and lightning strikes twice with thunder. Then a random omen appears ("The oldest bugs are the hungriest.").
2. A prompt opens and **stays open** until you type `exit` or press **Ctrl+C twice**.
3. It **remembers your repo**. Inside a git clone, it picks the repo from `git remote`.

```
  ☠ no repo › use expressjs/express
  ✝ Now haunting expressjs/express · ★ 69816 · 15 open issues and PRs
  ☠ expressjs/express › issues
  ☠ expressjs/express › fix 7532
  ☠ expressjs/express › explain
  ☠ expressjs/express › exit
  The crypt seals behind you. ✝
```

| Shell command | Does |
|---|---|
| `use <owner/repo>` | Choose the repo to haunt, which it remembers |
| `issues [--limit N]` | Open issues, most haunted first, with haunt bars |
| `fix <issue number>` | Write the Kiro spec for that issue |
| `explain [owner/repo \| dir]` | Full breakdown and onboarding guide |
| `map [owner/repo \| dir]` | Module graph as Mermaid |
| `sound on` / `sound off` | Toggle the sound |
| `help`, `clear`, `exit` | Help, wipe the screen, leave |

- **Tab** completes commands, and **↑** recalls history.
- Mistakes don't close the shell, and typing `forkhell fix 12` inside it still works.
- If you type a haunt score instead of an issue number (`fix 6` when #6 is a closed issue from 2009), it stops and suggests the open issue with that score. Use `--force` to bind a closed issue anyway.

### B. One-shot commands (for scripts and pipes)

```bash
forkhell explain expressjs/express --out FORKHELL.md   # breakdown of any GitHub repo, saved to a file
forkhell explain .                                     # breakdown of the folder you're in
forkhell issues --repo expressjs/express --limit 10    # issues ranked by haunt score
forkhell fix 7532 --repo expressjs/express --dir .     # write .kiro/specs/fix-issue-7532-…/
forkhell map .                                         # module graph as Mermaid
forkhell mcp                                           # start the MCP server
forkhell help                                          # every command and flag
forkhell --version
```

When you run `fix` inside a clone of the same repo, it reads **your local files**. That's faster, and it includes your own changes. Anywhere else, it reads the repo from GitHub.

### What you see

- **Spinner** while it works: "Reading the bones… 88/142 files".
- **`issues`**: a coloured haunt bar per issue (bone → ember → blood) and a `HAUNTED` / `RESTLESS` / `AT REST` tag.
- **`fix`**: a tombstone box with the issue, its haunt score, the four spec files, **where the demon hides** (top files) and **those who tried before** (earlier PRs).
- **`explain`**: the markdown breakdown, coloured for the terminal.

![forkhell issues and forkhell fix 7532 on expressjs/express: haunt bars, then a tombstone box with the spec files, where the demon hides and earlier PRs](docs/screenshots/cli-fix.png)

### Sound 🔊

The CLI ships **no audio files**. `cli/sound.ts` synthesises each sound into a small WAV in your temp folder, then plays it in the background: with `afplay` on macOS, `paplay`/`aplay` on Linux, or PowerShell on Windows.

| Moment | Sound |
|---|---|
| Logo | Drip, then thunder |
| `issues` | Heartbeat, or a growl if anything is haunted |
| `fix` finished | Scream |
| `explain` finished, or exit | Bell toll |
| Error | Growl |

### Settings

| Setting | Effect |
|---|---|
| `GITHUB_TOKEN` or `GH_TOKEN`, or `gh auth login` | More GitHub calls (optional; 60 per hour without) |
| `NO_COLOR=1` | No colour |
| `--quiet` or `FORKHELL_NO_ANIM=1` | No animation |
| `--mute` or `FORKHELL_NO_SOUND=1` | No sound |

Decoration only appears on a live terminal and always goes to **stderr**. Piped output, `--out` files and `forkhell mcp` stay plain text, and silent.

---

## 🤖 The MCP server for AI agents

`forkhell mcp` runs a [Model Context Protocol](https://modelcontextprotocol.io) server over stdio. It gives any MCP client the same powers as the CLI.

| Tool | Writes? | The agent gets |
|---|---|---|
| `explain_repo` | no | The full breakdown as markdown: how to run it, modules, reading order, haunted issues |
| `module_map` | no | A Mermaid graph plus JSON for each module (role, size, key files, links) |
| `list_haunted_issues` | no | Open issues ranked by haunt score, as JSON (`limit` up to 50) |
| `issue_context` | no | Likely files with reasons and snippets, prior PRs, steps/expected/actual, errors, keywords |
| `write_kiro_spec` | spec files only | Writes `.kiro/specs/fix-issue-<n>-…/` into `dir`, or returns the text with `dryRun: true` |

Every tool takes `repo` (`owner/repo` or a URL) and/or `dir` (a local clone). Scans are cached in memory, so later calls on the same repo are fast.

### How an agent uses it

```
agent dropped into an unknown repo
  → explain_repo          learn how it works and where to start
  → list_haunted_issues   pick what to fix
  → issue_context         find the code, read earlier failed attempts
  → write_kiro_spec       get requirements, design and tasks
  → Kiro runs the tasks   test → fix → PR "Fixes #n"
```

### Connect it

**Kiro**: `.kiro/settings/mcp.json`, also in [`examples/kiro-mcp.json`](examples/kiro-mcp.json):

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

Inside this repo you can point at the local build instead: `"command": "node", "args": ["bin/forkhell.mjs", "mcp"]`.

**Any other MCP client** (Claude Code, Cursor and others): use the same command, `npx -y github:eketeUg/forkhell mcp`.

The steering file [`.kiro/steering/forkhell-mcp.md`](.kiro/steering/forkhell-mcp.md) tells Kiro when to call each tool, and to confirm every `REFINE` line before it implements.

---

## ⚔️ The dungeon (bonus mode)

Press **Descend into the dungeon** in the Atlas. The scanned repo becomes a horror crawler. Or open the demo straight away: [forkhell.vercel.app/?demo](https://forkhell.vercel.app/?demo).

![The dungeon: a hooded figure with a torch in a dark stone crypt with bones, blood and wall torches, the Blood/Souls/Depth bars above and the commit map on the right](docs/screenshots/dungeon.jpg)

| GitHub | Dungeon |
|---|---|
| Commits (5–15) | Rooms, with the commit message as the room's epitaph |
| Open issues | Monsters. Labels set the type: `critical`/`security` → boss 💀, `bug`/`crash` → demon 😈, `enhancement` → orc 👹, other → goblin 👺 |
| Merged PRs | Relics: 🧪 potion +30 HP, ⚔️ weapon +2 attack, 🛡️ shield +2 defense, 💎 artifact +30 XP |
| The repo name | The seed: the same repo always builds the same dungeon |

| Key | Action |
|---|---|
| `WASD` / arrow keys | Move |
| `Space` / `Enter` | Strike (short cooldown) |
| Walk over a relic | Claim it |
| Click a monster or relic | Inspect its real GitHub issue or PR |

- Monsters hunt you by torchlight and bite on contact. Your defense lowers the damage, and you get a short safe moment after each hit.
- The top door leads back. The bottom door stays **sealed until the room is cleared**.
- **Bind it to a Kiro spec**, in a monster's inspector, jumps to that issue in the Atlas.
- There's blood, screen shake, red eyes in the dark, jump scares that show the issue title, thunder, and a heartbeat that quickens as your HP drops.
- 🔊 mutes it and 👁 turns jump scares off. Effects respect reduced motion.
- Win by clearing every room. Lose at 0 HP.

---

## 🔎 A real example: expressjs/express #7532

[Issue #7532](https://github.com/expressjs/express/issues/7532): `req.subdomains` splits an IPv6 host that contains dots.

```bash
forkhell fix 7532 --repo expressjs/express
```

ForkHell:
- ranked **`lib/request.js`** first (score 20), and showed the `subdomains` getter at **line 383**, where the bug lives;
- found **5 earlier PRs** that tried to fix it, such as #7556 "fix: req.subdomains should not split a dotted IPv6 host";
- wrote the acceptance criteria:

```
1. WHEN the steps to reproduce in issue #7532 are followed THE SYSTEM SHALL produce the expected result: [] for [::ffff:127.0.0.1], the same as for [::1].
2. WHEN the steps to reproduce in issue #7532 are followed THE SYSTEM SHALL NOT produce the reported result: ["0","[::ffff:127"].
```

See it live: [forkhell.vercel.app/?repo=expressjs/express&issue=7532](https://forkhell.vercel.app/?repo=expressjs/express&issue=7532)

---

## 🛠️ Running and building the project

### Requirements

- Node.js **18 or newer**
- npm
- Optional: the GitHub CLI (`gh auth login`) for a higher GitHub limit

### Set up

```bash
git clone https://github.com/eketeUg/forkhell.git
cd forkhell
npm install
```

### Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start the web app at http://localhost:5173 |
| `npm run typecheck` | Type-check the web app and the CLI |
| `npm test` | Run the 17 property-based tests |
| `npm run build` | Typecheck, build the web app to `dist/`, and bundle the CLI to `bin/forkhell.mjs` |
| `npm run build:cli` | Bundle only the CLI |
| `npm run preview` | Serve the built web app locally |

### Use your local CLI

```bash
npm run build:cli
node bin/forkhell.mjs            # run it directly
npm link                         # or make `forkhell` a command everywhere (undo: npm unlink -g forkhell)
forkhell
```

### Deploy the web app

The web app is a static site, so any static host works. Ours is on **Vercel**:
- Framework preset: **Vite**
- Build command: `npm run build`
- Output folder: `dist`

No environment variables are needed.

---

## 🧪 Property-based tests

```bash
npm test
```

There are **17 properties**, tested with [fast-check](https://fast-check.dev/) and vitest. Each one states a rule for *any* input, and fast-check tries hundreds of generated cases:

| Area | The rule |
|---|---|
| Haunt score | Always in range, parts add up, level matches the thresholds, never drops as an issue gets older, quieter or more painful |
| Ranking | Keeps every issue, most haunted first |
| Spec writer | For any issue text (Unicode, markdown, backticks, newlines): has `WHEN … THE SYSTEM SHALL`, the issue number, `Fixes #n`, and unbroken headings |
| Matching | A file named in an issue is always ranked first; a PR mentioning the issue is always linked |
| Parsing | Every GitHub address form gives the same `owner/repo`; imports only resolve to real files |
| Zip writer | Matches the CRC-32 check value and round-trips any set of files |
| Dungeon | Same repo, same dungeon; 5–15 chained rooms from entrance to boss; every issue placed once, on a floor tile |

**A real catch:** the tests found that a line break in an issue title broke the spec's headings and its PR title. Titles are now cleaned to one line.

---

## 🧰 Built with Kiro

ForkHell was built entirely in **Kiro Crew**. The full story is in [`docs/kiro-writeup.md`](docs/kiro-writeup.md).

| `.kiro/` | What it holds |
|---|---|
| `specs/forkhell/` | Requirements (EARS), design and tasks for the app |
| `steering/product.md` | What ForkHell is and its design rules: facts over guesses, read-only, horror that does a job |
| `steering/tech.md` | Stack, constraints and conventions |
| `steering/forkhell-mcp.md` | When Kiro should call each ForkHell MCP tool (always included) |
| `hooks/forkhell.json` | Four hooks (below) |
| `settings/mcp.json` | Connects the ForkHell MCP server in this workspace |

| Hook | Runs when | Does |
|---|---|---|
| `typecheck-engine-on-save` | Engine, hook or type files are saved | `npm run typecheck` |
| `property-tests-on-core-save` | Core or engine files are saved | `npm test` |
| `keep-mapping-in-sync` | `src/engine/dungeon.ts` is saved | Asks Kiro to keep steering and the README in line with the dungeon mapping |
| `horror-theme-guard` | A component is saved | Asks Kiro to keep fonts and colours on `src/theme.ts`, and to respect reduced motion |

ForkHell is also built **for** Kiro: its main output is a Kiro spec, and its MCP server lets Kiro use it on any repo.

---

## 📁 Project layout

```
src/
  core/            the shared engine (no DOM or Node APIs)
    github.ts        GitHub client, repo source, caching
    analyze.ts       languages, imports, exports, modules, entry points, reading order
    issues.ts        haunt score, issue clues, code matching, prior PRs
    spec.ts          Kiro spec writer (requirements, design, tasks, prompt)
    report.ts        markdown breakdown and Mermaid module graph
    zip.ts           tiny zip writer for the spec download
    *.property.test.ts
  components/      web UI: Atlas, ModuleMap, RepoInput, GameCanvas, HUD, Inspector, Minimap, JumpScare, Atmosphere
  engine/          dungeon generator and procedural Web Audio
  hooks/           game loop
  theme.ts         fonts and colours shared by every component
cli/
  forkhell.ts      CLI entry: one-shot commands and the shell
  commands.ts      explain, issues, fix, map, help
  shell.ts         the interactive crypt
  mcp.ts           MCP server
  shared.ts        Node helpers shared by the CLI and MCP
  sound.ts         synthesised sounds
  ui.ts            terminal colours, logo, spinner, haunt bars, boxes
bin/forkhell.mjs   bundled CLI (built by npm run build:cli)
public/            logo, favicons
examples/          Kiro MCP config to copy
docs/              Devpost description and Kiro write-up
.kiro/             specs, steering, hooks, MCP settings
```

---

## 🔒 Privacy, limits and safety

- **Read-only on GitHub.** ForkHell never comments, labels, closes or pushes anything. The only files it writes are the spec files you ask for, and the `--out` file.
- **Public repos.** File contents are read from `raw.githubusercontent.com` with no sign-in, so private repos only work in the CLI or MCP when you scan a **local clone** (`forkhell explain .`, or `dir` in MCP).
- **Your token stays local.** The CLI and MCP read it from your environment or `gh`, and send it only to `api.github.com`. The web app never asks for one.
- **Rate limit:** without a token, GitHub allows 60 API calls per hour. One repo needs about 5, and answers are cached for 10 minutes.
- **Large repos:** up to about 300 code files are read (250 in the web app), shallow and `src/` files first. Huge monorepos are sampled, not fully read.
- **Matching is evidence-based, not AI.** On vague issues it may miss the right file. The spec marks every guess `REFINE`, so Kiro confirms it.

---

## 🗺️ Roadmap

- An optional AI pass to spot duplicate issues, and issues already fixed by a merged PR
- A GitHub Action that posts a weekly haunting report
- "Sign in with GitHub" for one-click label, close and comment actions from the Atlas
- Packaging the MCP server and steering as a Kiro Power
- Publishing to npm as `forkhell`

---

## 📄 License

[MIT](LICENSE) © 2026 eketeUg
