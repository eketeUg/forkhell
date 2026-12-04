# ForkHell — Implementation Tasks

## Phase 1 — Foundation ✅

- [x] Project scaffold: Vite + React + TypeScript
- [x] `.kiro/` specs and steering files
- [x] TypeScript types (`src/types/index.ts`)
- [x] GitHub API fetcher with localStorage cache (now `src/core/github.ts`)
- [x] Deterministic dungeon generator (`src/engine/dungeon.ts`)
- [x] Demo repo offline data (`src/data/demoRepo.ts`)
- [x] Procedural audio SFX (`src/engine/audio.ts`)
- [x] Game loop hook with keyboard, combat and loot pickup (`src/hooks/useGameLoop.ts`)
- [x] Canvas renderer, HUD, landing screen, Inspector, App state machine

## Phase 2 — Core gameplay loop ✅

- [x] Room navigation: doors on the top/bottom walls move the player between connected rooms
- [x] Monster AI: chase the player inside an aggro range, per-tier speed
- [x] Contact damage (attack − defense) with 800 ms invulnerability and knockback
- [x] Game Over when player HP ≤ 0
- [x] Attack and footstep cooldowns
- [x] Loot applies stats (potion, weapon, shield, artifact)
- [x] Minimap of commit rooms with discovered / cleared / current states
- [x] Forward door sealed until the room is cleared
- [x] Zero-issue repos are still winnable
- [ ] Tile-based collision (still a room-bounds clamp)

## Phase 3 — Horror atmosphere ✅

- [x] Bundled horror fonts and a shared theme (`src/theme.ts`)
- [x] Procedural stone crypt textures, torchlight darkness, red eyes in the dark
- [x] Blood particles and floor stains, screen shake, low-HP pulse
- [x] Lightning with distance-timed thunder, fog, embers, blood drips
- [x] Jump scares showing the real issue title, with a toggle
- [x] Ambient drone, heartbeat, growls and screams (Web Audio, no files)
- [x] Victory screen listing slain issues with GitHub links
- [x] `prefers-reduced-motion` respected everywhere
- [ ] Trap tiles for stale issues

## Phase 4 — Repo scanner and Kiro spec writer ✅

- [x] Shared core with no DOM or Node APIs (`src/core/`)
- [x] Repo analysis: languages, imports/exports per language, modules, module graph, entry points, central files, reading order
- [x] Haunt score (age 40 + silence 30 + pain 30)
- [x] Issue context: match paths, stack frames, names and errors to files; snippets; prior PRs
- [x] Kiro spec writer: requirements (EARS), design, tasks, agent prompt; `REFINE` markers for guesses
- [x] Markdown breakdown with a Mermaid module graph
- [x] Web Atlas: Overview, Map, Issues, Start here; spec `.zip` download; shareable links
- [x] Dungeon monsters link back to their Kiro spec

## Phase 5 — CLI and MCP ✅

- [x] CLI: `explain`, `issues`, `fix`, `map`, bundled to `bin/forkhell.mjs`
- [x] Interactive crypt shell that remembers the repo, with history and Tab completion
- [x] Animated ASCII logo, spinner, haunt bars, synthesised sounds; plain output for pipes
- [x] MCP server: `explain_repo`, `module_map`, `list_haunted_issues`, `issue_context`, `write_kiro_spec`
- [x] Steering for when Kiro should call each MCP tool

## Phase 6 — Quality and submission ✅

- [x] 17 property-based tests (fast-check + vitest)
- [x] Hooks: typecheck and property tests on save, mapping sync, theme guard
- [x] Logo and favicons
- [x] Deploy to Vercel
- [x] README with screenshots, demo video, Devpost description and Kiro write-up

## Next

- [ ] Optional AI pass for duplicate and already-fixed issues
- [ ] GitHub Action posting a weekly haunting report
- [ ] "Sign in with GitHub" for one-click label/close/comment
- [ ] Package the MCP server and steering as a Kiro Power
