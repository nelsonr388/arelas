# Contributing

Thanks for your interest. This is a personal game project, so contributions are by invitation, but bug reports are welcome (see the issue templates).

## Working on the game
1. `npm install`, then `npm start` to play.
2. Make your change.
3. Run `npm test` before committing. CI runs the same check.

## Game data
Content comes from `Arelas_DB.xlsx` and is turned into `data/game_data.json` by `src/seed_data.py` (needs `pandas`). Boss behaviour (phases, escorts, rewards) lives in `data/boss_encounters.json`. Bosses triggered by story events rather than a place should be marked `"eventOnly": true`.

## Commit style
Short, plain-English summary line saying what changed and why.
