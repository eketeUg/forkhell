# ForkHell — Implementation Tasks

## Day 1 — Foundation ✅ (scaffold complete)

- [x] Project scaffold: Vite + React + TypeScript
- [x] `.kiro/` specs and steering files
- [x] TypeScript types (`src/types/index.ts`)
- [x] GitHub API fetcher with localStorage cache (`src/engine/github.ts`)
- [x] Deterministic dungeon generator (`src/engine/dungeon.ts`)
- [x] Demo repo offline data (`src/data/demoRepo.ts`)
- [x] Procedural 8-bit audio SFX (`src/engine/audio.ts`)
- [x] Game loop hook with keyboard + combat + loot pickup (`src/hooks/useGameLoop.ts`)
- [x] Canvas renderer (`src/components/GameCanvas.tsx`)
- [x] HUD component (`src/components/HUD.tsx`)
- [x] Repo input / landing screen (`src/components/RepoInput.tsx`)
- [x] Inspector modal (`src/components/Inspector.tsx`)
- [x] App state machine (`src/App.tsx`)

## Day 2 — Core Gameplay Loop

- [ ] Tile-based collision detection (replace boundary clamp with per-tile walkability check)
- [ ] Room navigation — move player between connected rooms (walk to room edge → transition)
- [ ] Monster AI — simple patrol/wander within room bounds each frame
- [ ] Player receives damage from monsters on contact
- [ ] Game Over trigger when player HP ≤ 0
- [ ] Minimap component (top-right corner, shows discovered rooms)
- [ ] Room discovery: adjacent rooms reveal on enter
- [ ] Boss room door locks until all previous rooms are cleared

## Day 3 — Polish & Atmosphere

- [ ] Particle effects on monster defeat and loot pickup (Canvas confetti/sparks)
- [ ] Screen shake on hit received
- [ ] Fog of war — undiscovered rooms hidden on minimap
- [ ] Torch flicker ambient animation on floor tiles
- [ ] Animated entrance portal / descent cutscene (3-second intro)
- [ ] "Repo lore" intro text panel (repo description + stars displayed as dungeon inscription)
- [ ] Trap tiles for stale issues (>30 days old) — step on them, lose HP
- [ ] Victory screen: list all slain issues and collected loot with GitHub links
- [ ] Responsive layout (mobile-friendly HUD and canvas scaling)

## Day 4 — Submission

- [ ] Deploy to Vercel / Netlify / GitHub Pages
- [ ] Record 2-minute demo video (use own repo, zoom into Inspector moment)
- [ ] Write README.md with:
  - What it is + category (Frankenstein)
  - How to run it
  - How Kiro was used (spec-driven build, `.kiro/` folder tour)
  - Screenshots
- [ ] Hackathon submission form

## Stretch Goals (if time allows)
- [ ] GitHub token optional input (for private repos / higher rate limit)
- [ ] Kiro Spec Mode: load a repo that has `.kiro/specs/*/tasks.md` and render `[ ]`/`[x]` tasks as dungeon quests
- [ ] Share link: encode repo URL in URL hash so dungeons are shareable
- [ ] Leaderboard: top repos by "demon count" (open issues)
