# Arelas Chronicles — Setup Guide

The game lives in this folder:
`path/to/arelas-app`

## First time only
```bash
cd "path/to/arelas-app"
npm install
```

## Run the game
```bash
cd "path/to/arelas-app"
npm start
```

## Build a standalone Mac app
```bash
npm run build
```
The `.app` appears in `dist/`. Drag it to Applications.

## Update game data from the spreadsheet (only if you edit Arelas_DB.xlsx)
```bash
pip3 install pandas openpyxl   # one time only
python3 src/seed_data.py
```
Reads `../Arelas_DB.xlsx` (next to this folder) and rewrites `data/game_data.json`.
To use a different file: `python3 src/seed_data.py "/path/to/file.xlsx"`.
Your saves are not touched. They live in `~/Library/Application Support/arelas-chronicles/save_slot_1.json` (and _2, _3).

## What's where
```
arelas-app/
  src/
    main.js          main program: saves, fights hand-off, all game state
    preload.js       safe bridge between the game screens and main.js
    seed_data.py     spreadsheet -> data/game_data.json
  renderer/
    index.html       the dashboard (map, missions, crew, arena, ...)
    combat.html      the combat screen
    images/
  data/
    game_data.json   enemies, bosses, items, areas, ... (generated)
    save_template.json
```
Missions on the board and daily jobs are written directly in `renderer/index.html`
(`BOARD_MISSIONS`, `DAILY_MISSIONS`). Their rewards are plain numbers: `coin: 20, xp: 55`.

Old versions and unused files are in `../_archive_2026-12-04/` (see README.txt there).
