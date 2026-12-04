"""
seed_data.py — Run this once to generate the two JSON files the game uses:

  data/game_data.json     — all static content from Arelas_DB.xlsx
  data/save_template.json — default starting save (Charles Lv8, 340g, etc.)

Usage (from inside arelas-app folder):
  python3 src/seed_data.py

Requires: pip3 install pandas openpyxl
"""

import json, os, re, sys, pandas as pd

# ── Paths ──────────────────────────────────────────────────────────
SCRIPT_DIR  = os.path.dirname(os.path.abspath(__file__))
# Default: Arelas_DB.xlsx sitting next to the arelas-app folder. Or pass a path:  python3 src/seed_data.py "/path/to/file.xlsx"
EXCEL_PATH  = sys.argv[1] if len(sys.argv) > 1 else os.path.join(SCRIPT_DIR, '..', '..', 'Arelas_DB.xlsx')
DATA_DIR    = os.path.join(SCRIPT_DIR, '..', 'data')
GAME_JSON   = os.path.join(DATA_DIR, 'game_data.json')
SAVE_JSON   = os.path.join(DATA_DIR, 'save_template.json')

os.makedirs(DATA_DIR, exist_ok=True)

def clean(val):
    if val is None: return None
    try:
        if pd.isna(val): return None
    except Exception: pass
    if isinstance(val, float) and val == int(val): return int(val)
    return val

def rows(sheet, id_prefix, header=0):
    df = pd.read_excel(EXCEL_PATH, sheet_name=sheet, header=header)
    df.columns = [str(c).strip() for c in df.columns]
    result = []
    for _, row in df.iterrows():
        d = {k: clean(v) for k, v in row.items()}
        first = list(d.values())[0]
        if first and str(first).startswith(id_prefix):
            result.append(d)
    return result

def boss_rows():
    df = pd.read_excel(EXCEL_PATH, sheet_name='Bosses', header=None)
    cols = ['boss_id','name','title','affiliation','location','description',
            'combat_style','phase_notes','weakness','defeat_cond','reward',
            'story_impact','hp','atk','def','spd','lck']
    result = []
    for _, row in df.iterrows():
        bid = str(row[0]) if row[0] else ''
        if re.fullmatch(r'(B|MB)\d+', bid):   # real boss ids only — skips the repeated header rows
            d = {cols[i]: clean(row[i]) for i in range(min(len(cols), len(row)))}
            result.append(d)
    return result

# ── Build game_data.json ───────────────────────────────────────────
print("Building game_data.json ...")

def make_enemy(r):
    return {
        'enemy_id':       r.get('ENEMY ID'),
        'name':           r.get('NAME'),
        'type':           r.get('TYPE'),
        'affiliation':    r.get('AFFILIATION'),
        'location_found': r.get('LOCATION FOUND'),
        'description':    r.get('DESCRIPTION'),
        'combat_style':   r.get('COMBAT STYLE'),
        'difficulty':     r.get('DIFFICULTY'),
        'reward':         r.get('REWARD ON DEFEAT'),
        'notes':          r.get('NOTES'),
        'hp':  int(r.get('HP')  or 0),
        'atk': int(r.get('ATK') or 0),
        'def': int(r.get('DEF') or 0),
        'spd': int(r.get('SPD') or 0),
        'lck': int(r.get('LCK') or 0),
    }

def make_mission(r):
    return {
        'mission_id':      r.get('MISSION ID'),
        'name':            r.get('NAME'),
        'type':            r.get('TYPE'),
        'giver':           r.get('GIVER'),
        'location':        r.get('LOCATION'),
        'objective':       r.get('OBJECTIVE'),
        'steps':           r.get('STEPS'),
        'reward':          r.get('REWARD'),
        'outcome_success': r.get('OUTCOME SUCCESS'),
        'outcome_fail':    r.get('OUTCOME FAIL'),
        'chapter':         int(r.get('CHAPTER') or 1),
        'notes':           r.get('NOTES'),
    }

def make_item(r):
    val = r.get('VALUE COPPER', 0)
    try: val = int(val) if val else 0
    except: val = 0
    return {
        'item_id':      r.get('ITEM ID'),
        'name':         r.get('NAME'),
        'type':         r.get('TYPE'),
        'rarity':       r.get('RARITY'),
        'obtained_from':r.get('OBTAINED FROM'),
        'location':     r.get('LOCATION FOUND'),
        'description':  r.get('DESCRIPTION'),
        'effect':       r.get('EFFECT'),
        'value_copper': val,
        'notes':        r.get('NOTES'),
    }

def make_event(r):
    return {
        'event_id':    r.get('EVENT ID'),
        'name':        r.get('NAME'),
        'type':        r.get('TYPE'),
        'trigger':     r.get('TRIGGER'),
        'location':    r.get('LOCATION'),
        'description': r.get('DESCRIPTION'),
        'outcome':     r.get('OUTCOME'),
        'consequence': r.get('CONSEQUENCE'),
        'chapter':     int(r.get('CHAPTER') or 1),
        'notes':       r.get('NOTES'),
    }

def make_encounter(r):
    def si(v):
        try: return int(v or 0)
        except: return 0
    return {
        'enc_id':         r.get('ENC ID'),
        'area':           r.get('AREA'),
        'danger':         r.get('DANGER'),
        'time_of_day':    r.get('TIME'),
        'encounter':      r.get('ENCOUNTER'),
        'enemy_comp':     r.get('ENEMY COMPOSITION'),
        'total_hp':       si(r.get('TOTAL HP')),
        'avg_atk':        si(r.get('AVG ATK')),
        'avg_def':        si(r.get('AVG DEF')),
        'reward_copper':  si(r.get('REWARD (COPPER)')),
        'loot_drop':      r.get('LOOT DROP'),
        'xp_reward':      si(r.get('XP REWARD')),
        'probability':    r.get('PROBABILITY'),
        'notes':          r.get('NOTES'),
    }

def make_area(r):
    vals = list(r.values())
    def g(i): return vals[i] if i < len(vals) else None
    return {'area_id': g(0), 'name': g(1), 'district': g(2),
            'danger_level': g(3), 'description': g(4),
            'factions': g(5), 'key_npcs': g(6), 'notes': g(7)}

game_data = {
    'enemies':    [make_enemy(r)    for r in rows('Enemies',    'E')],
    'bosses':     boss_rows(),
    'missions':   [make_mission(r)  for r in rows('Missions',   'M')],
    'items':      [make_item(r)     for r in rows('Items',       'I')],
    'events':     [make_event(r)    for r in rows('Events',     'EV')],
    'encounters': [make_encounter(r)for r in rows('Encounters','ENC')],
    'areas':      [make_area(r)     for r in rows('Areas',       'A')],
}

with open(GAME_JSON, 'w') as f:
    json.dump(game_data, f, indent=2, ensure_ascii=False)

for key, lst in game_data.items():
    print(f"  {key:15s}: {len(lst)} entries")

# ── Build save_template.json ──────────────────────────────────────
print("\nBuilding save_template.json ...")

save = {
    "player": {
        "name":         "Charles",
        "level":        8,
        "xp":           2100,
        "xp_next":      3200,
        "coin":         340,
        "hp":           95,
        "hp_max":       95,
        "atk":          14,
        "def":          11,
        "spd":          16,
        "lck":          20,
        "current_area": "A04"
    },
    "inventory": [
        {"item_id": "I01", "quantity": 1},
        {"item_id": "I02", "quantity": 1},
        {"item_id": "I03", "quantity": 1},
        {"item_id": "I11", "quantity": 2},
        {"item_id": "I12", "quantity": 3}
    ],
    "equipped": {
        "weapon":    "I02",
        "armor":     "I03",
        "accessory": None
    },
    "missions": [
        {"mission_id": "M10", "status": "active"},
        {"mission_id": "M15", "status": "active"},
        {"mission_id": "M22", "status": "active"},
        {"mission_id": "M24", "status": "active"}
    ],
    "crew": [
        {"id": 1, "name": "Uzo",          "role": "Enforcer", "hp": 70, "hp_max": 70, "atk": 14, "def": 9,  "spd": 14, "loyalty": 75, "status": "active", "notes": "Silent, loyal. Gladius specialist."},
        {"id": 2, "name": "Mira",         "role": "Scout",    "hp": 45, "hp_max": 45, "atk": 8,  "def": 5,  "spd": 18, "loyalty": 80, "status": "active", "notes": "Eyes and ears. Greyblood contact."},
        {"id": 3, "name": "Ratchet Juno", "role": "Fence",    "hp": 35, "hp_max": 35, "atk": 5,  "def": 4,  "spd": 10, "loyalty": 60, "status": "active", "notes": "Connects Charles to the Crimson Ledger."},
        {"id": 4, "name": "Philo",        "role": "Healer",   "hp": 30, "hp_max": 30, "atk": 4,  "def": 3,  "spd": 8,  "loyalty": 70, "status": "active", "notes": "Bone-setter. Post-combat healing."}
    ],
    "businesses": [
        {"id": 1, "name": "The Cracked Cup",  "type": "Tavern",         "location": "Bone Alley A04",      "income_per_session": 35, "status": "active",  "last_collected": None},
        {"id": 2, "name": "Undercroft Den",   "type": "Gambling House", "location": "Festered Hollow A12", "income_per_session": 65, "status": "active",  "last_collected": None},
        {"id": 3, "name": "Dockside Cache",   "type": "Smuggling Drop", "location": "Dockside A03",        "income_per_session": 45, "status": "active",  "last_collected": None},
        {"id": 4, "name": "Ashgate Stall",    "type": "Street Vendor",  "location": "Ashgate Slums A02",   "income_per_session": 20, "status": "active",  "last_collected": None},
        {"id": 5, "name": "Sabri's Annex",    "type": "Healer Outpost", "location": "Sabri's Veil A16",    "income_per_session": 0,  "status": "damaged", "last_collected": None}
    ],
    "territory": [
        {"id": 1, "area_id": "A01", "name": "Ash Hollow Corner",   "status": "claimed",   "income": 5},
        {"id": 2, "area_id": "A04", "name": "Bone Alley Junction", "status": "claimed",   "income": 10},
        {"id": 3, "area_id": "A02", "name": "Ashgate Crossroads",  "status": "unclaimed", "income": 5},
        {"id": 4, "area_id": "A12", "name": "Hollow Entry",        "status": "contested", "income": 8}
    ],
    "faction_rep": [
        {"faction_id": "F01", "name": "The Fangsmen",   "rep": 35, "status": "neutral"},
        {"faction_id": "F02", "name": "Crimson Ledger", "rep": 20, "status": "neutral"},
        {"faction_id": "F03", "name": "Glass Wives",    "rep": 10, "status": "neutral"},
        {"faction_id": "F04", "name": "Blacktongues",   "rep": 5,  "status": "hostile"},
        {"faction_id": "F05", "name": "Emberborn",      "rep": 15, "status": "neutral"},
        {"faction_id": "F06", "name": "Greybloods",     "rep": 40, "status": "neutral"},
        {"faction_id": "F07", "name": "Forum Council",  "rep": 5,  "status": "hostile"},
        {"faction_id": "F08", "name": "Pallid Court",   "rep": 10, "status": "neutral"},
        {"faction_id": "F09", "name": "Needle Priests", "rep": 15, "status": "neutral"},
        {"faction_id": "F10", "name": "Bitter Chain",   "rep": 0,  "status": "hostile"}
    ],
    "story_flags": {
        "coin_acquired":       True,
        "pit_discovered":      True,
        "eye_arena_unlocked":  True,
        "cracked_cup_owned":   True,
        "pheressa_arc_active": True,
        "grellan_incident":    True
    },
    "session_log": [
        {"icon": "⚔", "message": "Arelas Chronicles — Save loaded. Bone Alley, A04. The coin is warm.", "category": "system", "ts": "2080-04-12T00:00:00"}
    ]
}

with open(SAVE_JSON, 'w') as f:
    json.dump(save, f, indent=2, ensure_ascii=False)

print(f"  save_template.json written")
print(f"\nAll done!")
print(f"  {GAME_JSON}")
print(f"  {SAVE_JSON}")
