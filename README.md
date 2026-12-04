# ForkHell 🔱

> **Kiroween 2026 · Frankenstein category**

ForkHell stitches **live GitHub repository data** and a **playable horror dungeon crawler** into one app. Every commit becomes a crypt, every open issue becomes a monster that hunts you in the dark, and every merged PR becomes a relic that makes you stronger. Your repo's health turns into a dungeon you can descend into and fight. Built spec-first with Kiro.

## 🎮 Live Demo

> _Link coming after deployment_

## 🚀 Run Locally

Needs Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173, enter any public GitHub repo (for example `facebook/react`), and descend. Or press **Wander the demo crypt** to play offline with built-in data. No sign-in or API key is needed. GitHub responses are cached for 10 minutes to stay under the public rate limit.

## 🔱 How it Works

| GitHub Source | Dungeon Element |
|---|---|
| Repository name | Seed: the same repo always builds the same dungeon |
| Commits (up to 15) | Rooms, with the commit message shown as the room's epitaph |
| Open issue | Monster |
| Issue labels | Monster tier: `critical`/`security` → boss 💀, `bug`/`crash` → demon 😈, `enhancement` → orc 👹, other → goblin 👺 |
| Merged PR | Relic (loot) |
| PR title keywords | Relic type: `fix`/`security` → shield, `refactor`/`perf` → weapon, `feature`/`add` → artifact, other → potion |

Click any monster or relic to open the real GitHub issue or PR behind it.

## ⌨️ Controls

| Key | Action |
|---|---|
| `WASD` / `↑↓←→` | Move |
| `Space` / `Enter` | Strike (short cooldown) |
| Walk over a relic | Claim it and its bonus |
| Click a monster or relic | Inspect its GitHub source |

## 👹 Gameplay

- **Monsters hunt you.** Goblins and demons are fast, orcs and bosses are slow. A touch costs blood (monster attack − your defense), then you get 800 ms of safety and a knockback.
- **Doors.** The top door leads to the previous commit room, the bottom door to the next. The bottom door stays sealed until the room is cleared.
- **Relics change your stats.**

| Relic (from merged PR) | Effect |
|---|---|
| 🧪 Potion | +30 HP (up to max) |
| ⚔️ Weapon | +2 attack |
| 🛡️ Shield | +2 defense |
| 💎 Artifact | +30 XP, +1 attack, +1 defense |

- **Map.** The right-side chain shows every commit room: unknown (`?`), visited, cleared, and current (glowing). Hover a room for its commit message.
- **Win** by clearing every room. **Lose** at 0 HP.

## 🩸 Atmosphere

- Horror type: Nosifer, Creepster and Special Elite, bundled locally.
- Torchlight darkness, procedural stone crypts with blood, bones and chains, and red eyes glowing outside the light.
- Blood sprays, floor stains, screen shake, and a red pulse at low HP.
- Lightning with distance-timed thunder, fog, embers and dripping blood.
- Jump scares that show the real issue title of the monster behind them.
- All audio is generated live with the Web Audio API, with no asset files: drone, drips, whispers, growls, and a heartbeat that quickens as your HP drops.
- Use 🔊 to mute and 👁 to turn off jump scares. Motion effects and scares switch off under `prefers-reduced-motion`.

## 🧰 Built with Kiro

This project was built spec-first with [Kiro](https://kiro.dev/). The `.kiro/` folder holds:

- **`.kiro/specs/forkhell/requirements.md`**: EARS-format user stories and acceptance criteria
- **`.kiro/specs/forkhell/design.md`**: architecture, data models, generation algorithm
- **`.kiro/specs/forkhell/tasks.md`**: implementation checklist
- **`.kiro/steering/product.md`**: product rules and the Git → dungeon mapping
- **`.kiro/steering/tech.md`**: stack constraints and conventions
- **`.kiro/hooks/forkhell.json`**: agent hooks:
  - `typecheck-engine-on-save` runs `tsc` whenever engine, hook or type files change
  - `keep-mapping-in-sync` asks the agent to update steering and the README when the dungeon mapping changes
  - `horror-theme-guard` keeps every component on the shared theme and reduced-motion rules

## 🏗️ Build

```bash
npm run typecheck # TypeScript only
npm run build     # TypeScript compile + Vite bundle → dist/
npm run preview   # Preview the production build locally
```

## 📄 License

[MIT](LICENSE)
