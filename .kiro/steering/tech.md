# ForkHell — Kiro Steering: Tech Stack

## Stack
- **Framework**: Vite 5 + React 18 + TypeScript 5 (strict mode)
- **Rendering**: HTML5 Canvas API (no game engine dependency)
- **Styling**: Inline React CSSProperties (no external CSS framework)
- **Audio**: Web Audio API procedural SFX (no external audio files)
- **Data**: GitHub REST API v3 (no auth, public repos only) + localStorage cache
- **Build**: `npm run build` → static files, deploy to Vercel/Netlify/GitHub Pages

## Constraints
- **No external game engine** (Phaser, Kaplay, etc.) — keep bundle lean
- **No backend** — pure client-side SPA
- **No auth required** — only unauthenticated GitHub API calls
- **TypeScript strict mode on** — no `any` except in Canvas drawing contexts
- **Path alias**: `@/` maps to `src/`

## File Structure
```
src/
  engine/
    dungeon.ts     # Git → DungeonGraph generator (pure, testable)
    github.ts      # GitHub API fetch + localStorage cache
    audio.ts       # Procedural Web Audio SFX
  components/
    GameCanvas.tsx # Canvas renderer
    HUD.tsx        # Stats, progress, room info
    RepoInput.tsx  # Landing / repo URL entry
    Inspector.tsx  # Entity detail modal (the killer feature)
  hooks/
    useGameLoop.ts # rAF game loop + keyboard input
  types/
    index.ts       # All shared TypeScript interfaces
  data/
    demoRepo.ts    # Offline demo data (no API needed)
```

## Coding Conventions
- Functions over classes for engine logic
- Each engine file exports pure functions only (no side effects at import time)
- Use seeded RNG (Mulberry32) for all procedural generation — same repo = same dungeon every time
- Prefer `const` and immutable updates (spread) in state management
- Comments on every exported function explaining its role
