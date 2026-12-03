# ForkHell — Kiro Steering: Product Context

## What is ForkHell?
ForkHell is a Frankenstein web application that maps a live GitHub repository's
telemetry onto a playable retro 2D dungeon crawler.

## Core Chimera Mapping

| GitHub Source         | Dungeon Element                        |
|-----------------------|----------------------------------------|
| Commits               | Dungeon rooms (1 room per commit)      |
| Open Issues (bug)     | Demons / monsters to slay              |
| Open Issues (feature) | Orcs / mid-tier monsters               |
| Critical/security     | Boss monsters                          |
| Merged PRs            | Loot drops (weapons, shields, potions) |
| Stale issues >30d     | Traps / hazards (Day 3 feature)        |
| Repo description      | Dungeon lore / intro text              |
| Star count            | Dungeon prestige level                 |

## User Journey
1. User enters any public GitHub repo URL (or clicks Demo Mode)
2. App fetches commits, issues, and PRs from GitHub REST API
3. Deterministic seeded dungeon is generated from that data
4. User navigates the dungeon with WASD/arrow keys
5. User attacks monsters (GitHub Issues) with Space
6. User clicks any entity to open the Inspector and view the real GitHub source
7. User clears all rooms to win — or dies trying

## Design Principles
- **Data = Story**: Every dungeon element must trace back to real repo data
- **Inspector is the killer feature**: Clicking a monster and seeing the actual GitHub issue is the wow moment
- **Instant gratification**: Demo Mode must load in < 1s, live repos in < 5s
- **No auth walls**: Only public GitHub REST API, no tokens required
- **Offline first**: localStorage cache for 10 minutes per repo
