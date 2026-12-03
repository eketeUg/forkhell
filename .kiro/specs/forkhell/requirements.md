# ForkHell — Requirements

## Overview
ForkHell is a Frankenstein web application combining live GitHub repository
telemetry with a playable retro 2D dungeon crawler.

## User Stories (EARS Format)

### Repo Ingestion
- **US-01**: WHEN a user enters a valid GitHub `owner/repo` URL and clicks Descend, the system SHALL fetch commits, open issues, and merged PRs from the GitHub REST API within 5 seconds.
- **US-02**: WHEN the GitHub API rate limit is reached, the system SHALL surface a friendly error and suggest Demo Mode.
- **US-03**: WHILE the app has cached data for a repo (< 10 minutes old), the system SHALL use cached data and NOT re-fetch from the API.

### Demo Mode
- **US-04**: WHEN a user clicks "Try Demo Dungeon", the system SHALL load a pre-built dungeon from local data within 1 second, requiring no API calls or network access.

### Dungeon Generation
- **US-05**: The system SHALL generate a dungeon deterministically from the repo name as seed, so the same repo always produces the same dungeon layout.
- **US-06**: Each commit in the repo SHALL map to exactly one dungeon room.
- **US-07**: Each open GitHub Issue SHALL map to a monster in the dungeon room corresponding to the nearest commit, with tier (Goblin/Orc/Demon/Boss) derived from issue labels.
- **US-08**: Each merged PR SHALL map to a loot item (Potion/Weapon/Shield/Artifact), with tier derived from PR title keywords.

### Gameplay
- **US-09**: The player SHALL move using WASD or Arrow keys.
- **US-10**: The player SHALL attack the nearest monster in range by pressing Space or Enter.
- **US-11**: The player SHALL automatically collect loot by walking over it.
- **US-12**: WHEN a monster's HP reaches 0, the system SHALL mark it defeated and award the player XP.
- **US-13**: WHEN all monsters in all rooms are defeated, the system SHALL display a Victory screen.
- **US-14**: WHEN the player's HP reaches 0, the system SHALL display a Game Over screen.

### Inspector (Killer Feature)
- **US-15**: WHEN a user clicks on any monster in the canvas, the system SHALL display an Inspector panel showing the real GitHub Issue (number, title, labels, date, link).
- **US-16**: WHEN a user clicks on any loot in the canvas, the system SHALL display an Inspector panel showing the real merged PR (number, title, merge date, link).

### Progression
- **US-17**: WHEN the player earns enough XP, the system SHALL level them up, increase their stats, and restore full HP, with an audio cue.

## Acceptance Criteria
- AC-01: Demo Mode loads a playable dungeon in < 1s.
- AC-02: Live repo loads in < 5s on a standard connection.
- AC-03: Clicking a monster opens its Inspector with correct GitHub data.
- AC-04: The dungeon is visually navigable and monsters/loot are distinguishable.
- AC-05: The app runs entirely in the browser with no backend.
