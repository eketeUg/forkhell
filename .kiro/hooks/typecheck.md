# typecheck — Auto-run TypeScript type check on engine file save

## Trigger
onChange: src/engine/**/*.ts, src/hooks/**/*.ts, src/types/**/*.ts

## Command
```bash
npm run typecheck
```

## Purpose
Catch type errors in the dungeon generator and game loop early, without running
the full browser build. Keeps the engine logic strongly typed at all times.
