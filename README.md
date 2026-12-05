# Arelas Chronicles

A Roman-era criminal-empire RPG for Mac, built with Electron. You play Charles, a nobody in a city run by gangs, and work your way up through missions, crew, businesses, the fighting pits, and boss fights.

## Features
- **Stat-based turn combat** — weapon dice, ATK/DEF/SPD/LCK, crits, misses, turn order by speed, and a one-shot Black-Gold Coin.
- **Crew system** — recruit fighters, bring them into battle, and watch their health. Fallen crew are knocked out for two days, then recover over time.
- **Bosses and mini-bosses** — 38 fightable encounters with phases, escorts, summons, and damage-over-time. Each is listed under "Challenges" in the area where it lives. Rewards are paid once.
- **Missions, daily work, arena betting, businesses, and a day/hours clock.**
- **Sound effects** — synthesized in the app; no audio files needed. Mute button included.
- **Three save slots**, written safely so a crash can't corrupt a save.

## Download and play
Grab the latest Mac (`.dmg`) or Windows (`.exe`) build from the [Releases page](https://github.com/nelsonr388/arelas/releases). The app isn't signed, so on Mac right-click it and choose **Open** the first time; on Windows choose **More info → Run anyway**.

## Run from source
Requires [Node.js](https://nodejs.org) 18+ on macOS.

```bash
git clone https://github.com/nelsonr388/arelas.git
cd arelas
npm install
npm start
```

Build a standalone app: `npm run build` (output in `dist/`).

## Project layout
```
src/main.js       Main process: saves, game state, combat hand-off, boss rules
src/preload.js    Safe bridge between the screens and the main process
src/seed_data.py  Spreadsheet (Arelas_DB.xlsx) -> data/game_data.json
renderer/         The two screens: index.html (world) and combat.html (fights)
data/             game_data.json, boss_encounters.json, save_template.json
scripts/check.js  Sanity checks (npm test)
```
More detail, including how to refresh game data from the spreadsheet, is in [SETUP.md](SETUP.md).

## Testing
```bash
npm test
```
Checks that all data files parse, all code has no syntax errors, and every boss fight is wired to a real boss. This also runs automatically on every push.

## Saves
Saves live outside the project, in `~/Library/Application Support/arelas-chronicles/` (`save_slot_1.json`, and so on). Updating the game never touches them.

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md). Version history is in [CHANGELOG.md](CHANGELOG.md).

## License
Copyright (c) 2025–2026 the author. All rights reserved. See [LICENSE](LICENSE).
