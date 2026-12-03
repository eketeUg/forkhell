# ForkHell 🔱

> **Frankenstein category** — Kiro Hackathon 2024

ForkHell stitches together **live GitHub repository telemetry** and a **playable retro 2D dungeon crawler** into one unexpectedly powerful developer tool. Every commit becomes a dungeon room, every open bug becomes a demon you must slay, and every merged PR drops loot — turning your repo's health into a game you can literally descend into and fight. Built spec-first with Kiro, ForkHell makes abstract codebase chaos tangible, fun, and impossible to ignore.

## 🎮 Live Demo

> _Link here after deployment_

## 🚀 Run Locally

```bash
npm install
npm run dev
```
Open http://localhost:5173, enter any public GitHub repo (e.g., `facebook/react`), and descend.

## 🔱 How it Works

| GitHub Source | Dungeon Element |
|---|---|
| Commits | Dungeon rooms |
| Open Issues (bug) | Demons 😈 |
| Open Issues (critical) | Boss 💀 |
| Merged PRs | Loot ⚔️🛡️💎 |
| Stale issues | Traps |

## ⌨️ Controls

| Key | Action |
|---|---|
| `WASD` / `↑↓←→` | Move |
| `Space` / `Enter` | Attack nearest monster |
| Walk over loot | Collect automatically |
| Click entity | Inspect (see real GitHub source) |

## 🧰 Built with Kiro

This project was built spec-first using [Kiro](https://kiro.dev/). See `.kiro/` for:
- **`.kiro/specs/forkhell/requirements.md`** — EARS-format user stories
- **`.kiro/specs/forkhell/design.md`** — Architecture, data models, algorithm
- **`.kiro/specs/forkhell/tasks.md`** — 4-day implementation checklist
- **`.kiro/steering/product.md`** — Git→Dungeon mapping rules
- **`.kiro/steering/tech.md`** — Stack constraints and conventions
- **`.kiro/hooks/typecheck.md`** — Auto-typecheck on engine file save

## 🏗️ Build

```bash
npm run build     # TypeScript compile + Vite bundle → dist/
npm run preview   # Preview production build locally
```

## 📄 License

MIT
