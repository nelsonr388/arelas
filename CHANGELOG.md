# Changelog

## [Unreleased]
### Added
- Boss and mini-boss fights (38 encounters) with phases, escorts, summons, damage-over-time, counters, and one-time rewards. Listed under "Challenges" in each area's pop-up.
- Crew health: wounds carry between fights, knocked-out crew rest for two days, and healing happens as days pass.
- Synthesized sound effects with a mute button.
- Mission rewards are now real numbers (coin, XP, item).
- `npm test` sanity checks and GitHub Actions CI.

### Changed
- Combat is stat-based: weapon dice plus ATK minus half the target's DEF, with speed-based turn order, misses, and crits.
- Combat results are handed to the main process, which applies coin, XP, and penalties, so progress has one owner.
- Fleeing now has a real chance of failing; defeat has penalties (lose coin, lose time, crew morale).

### Fixed
- Saves are written atomically so a crash can't corrupt them.
- Removed stray header rows from the boss data.

## [1.0.0]
- Starting snapshot of Arelas Chronicles.
