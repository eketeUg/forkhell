# ForkHell — Kiro Steering: Tech Stack

## Stack
- **Web**: Vite 5 + React 18 + TypeScript 5 (strict mode), inline `CSSProperties` plus `src/index.css`
- **Game rendering**: HTML5 Canvas API (no game engine)
- **Audio**: Web Audio API in the browser; synthesised WAV files in the CLI (no audio assets)
- **Data**: GitHub REST API (no auth needed) + raw.githubusercontent.com for file contents
- **CLI / MCP**: Node 18+, bundled with esbuild to `bin/forkhell.mjs`; `@modelcontextprotocol/sdk` + `zod`
- **Tests**: vitest + fast-check property-based tests
- **Deploy**: static build (`dist/`) on Vercel

## Constraints
- **The core (`src/core/`) must not use DOM or Node APIs**: the web app, CLI and MCP server all share it
- **Deterministic**: no AI calls and no randomness in analysis; seeded RNG (Mulberry32) for the dungeon
- **Read-only on GitHub**: never write to GitHub; only write the spec files a user asks for
- **No backend** for the web app
- **Light on the API**: about 5 GitHub API calls per repo; cache answers
- **TypeScript strict mode**; path alias `@/` → `src/`
- **Fonts and colours come from `src/theme.ts`** (`FONT`, `C`); `FONT.code` is the only plain monospace
- **Motion respects `prefers-reduced-motion`**; CLI decoration only on a TTY and only on stderr

## File structure
```
src/
  core/        github.ts · analyze.ts · issues.ts · spec.ts · report.ts · zip.ts · types.ts
  components/  Atlas · ModuleMap · RepoInput · GameCanvas · HUD · Inspector · Minimap · JumpScare · Atmosphere
  engine/      dungeon.ts (generator) · audio.ts (Web Audio)
  hooks/       useGameLoop.ts
  types/       game types
  data/        demoRepo.ts (offline demo)
  theme.ts
cli/           forkhell.ts · commands.ts · shell.ts · mcp.ts · shared.ts · sound.ts · ui.ts
```

## Conventions
- Pure functions in `src/core` and `src/engine`; no side effects at import time
- Treat issue text as untrusted: clean it before putting it in markdown headings or commands
- Every new core rule gets a property-based test
- Run `npm run typecheck` and `npm test` after changes; rebuild the CLI with `npm run build:cli`
