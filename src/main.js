const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs   = require('fs');

// ─── File paths ───────────────────────────────────────────────────
const DATA_DIR     = path.join(__dirname, '..', 'data');
const GAME_DATA    = path.join(DATA_DIR, 'game_data.json');    // static content (enemies, missions…)
const SAVE_TMPL    = path.join(DATA_DIR, 'save_template.json');// bundled default save

let saveFile;        // path to active slot file — set by loadSlot()
let gameData;        // static content — loaded once at startup
let bossEnc = {};    // hand-authored boss fight definitions (data/boss_encounters.json)
let saveData;        // live player state — loaded and saved on changes
let currentSlot = 1; // which slot (1/2/3) is active

// ─── Fresh save template ──────────────────────────────────────────
function freshSave() {
  return {
    player: {
      name: 'Charles', level: 1, xp: 0, xp_next: 200,
      coin: 0, hp: 60, hp_max: 60, atk: 8, def: 5, spd: 8, lck: 5,
      current_area: 'A01',
      game_day: 1, day_hours: 0, arena_bets_today: {}, daily_completed: {}
    },
    inventory:  [
      { item_id: 'I06', quantity: 1 },
      { item_id: 'I07', quantity: 1 },
      { item_id: 'I08', quantity: 1 },
      { item_id: 'I11', quantity: 1 },
    ],
    equipped:    { weapon: 'I06', armor: 'I07', accessory: 'I08' },
    skills:      {
      street_fight: 1, stealth: 1, pickpocket: 0,
      intimidate: 0, barter: 0, street_medicine: 0,
      lockpick: 0, forgery: 0
    },
    missions:    [],
    crew:        [],
    crew_unlocks:[],
    businesses:  [],
    story_flags: {},
    session_log: [],
    slot_meta:   { created_at: new Date().toISOString(), last_played: null },
  };
}

// ─── Slot helpers ─────────────────────────────────────────────────
function slotPath(n) {
  return path.join(app.getPath('userData'), `save_slot_${n}.json`);
}

function loadSlot(n) {
  currentSlot = n;
  saveFile    = slotPath(n);
  if (!fs.existsSync(saveFile)) {
    saveData = freshSave();
    writeJSON(saveFile, saveData);
    console.log(`[Arelas] Slot ${n} — created fresh.`);
  } else {
    saveData = loadJSON(saveFile);
    if (!saveData.slot_meta) saveData.slot_meta = { created_at: new Date().toISOString(), last_played: null };
    console.log(`[Arelas] Slot ${n} loaded — ${saveData.player.name} Lv${saveData.player.level}`);
  }
}

// ─── Load helpers ─────────────────────────────────────────────────
function loadJSON(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

// Write to a temp file, then swap it in — a crash mid-write can't corrupt the save.
function writeJSON(filePath, obj) {
  const tmp = filePath + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function initData() {
  gameData = loadJSON(GAME_DATA);
  try { bossEnc = loadJSON(path.join(DATA_DIR, 'boss_encounters.json')); }
  catch (e) { console.warn('[Arelas] boss_encounters.json missing or invalid:', e.message); bossEnc = {}; }
  console.log('[Arelas] Game data loaded:', Object.keys(gameData).join(', '));
  // Default to slot 1 on startup; renderer slot picker can switch before initFromDB runs
  loadSlot(1);
}

function persist() {
  if (!saveFile) return;
  if (!saveData.slot_meta) saveData.slot_meta = {};
  saveData.slot_meta.last_played = new Date().toISOString();
  writeJSON(saveFile, saveData);
}

// ─── Window ───────────────────────────────────────────────────────
function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'Arelas Chronicles',
    backgroundColor: '#090B10',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  // win.webContents.openDevTools(); // uncomment to debug
}

app.whenReady().then(() => {
  initData();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ─── IPC Handlers ────────────────────────────────────────────────

// ── Player ──────────────────────────────────────────────────────
ipcMain.handle('player:get', () => saveData.player);

// Crew recover as days pass: +25% health per day; knocked-out crew return once their days are up.
const CREW_REGEN_PER_DAY = 25;
function healCrewForDays(prevDay, newDay) {
  const days = newDay - prevDay;
  if (days <= 0) return;
  (saveData.crew || []).forEach(c => {
    if (c.hp_pct != null) c.hp_pct = Math.min(100, c.hp_pct + days * CREW_REGEN_PER_DAY);
    if (c.injured_until != null && newDay >= c.injured_until) {
      c.injured_until = null;
      c.hp_pct = Math.max(c.hp_pct ?? 100, 50);
    }
    if (c.hp_pct != null && c.hp_pct >= 100 && c.injured_until == null) delete c.hp_pct;
  });
}

ipcMain.handle('player:update', (_, fields) => {
  const prevDay = saveData.player.game_day || 1;
  Object.assign(saveData.player, fields);
  healCrewForDays(prevDay, saveData.player.game_day || 1);
  persist();
  return saveData.player;
});

// ── Inventory ───────────────────────────────────────────────────
ipcMain.handle('inventory:get', () => {
  // Join inventory quantities with item definitions
  return saveData.inventory.map(entry => {
    const item = (gameData.items || []).find(i => i.item_id === entry.item_id) || {};
    return { ...item, ...entry };
  });
});

ipcMain.handle('inventory:add', (_, itemId, qty = 1) => {
  const existing = saveData.inventory.find(i => i.item_id === itemId);
  if (existing) {
    existing.quantity = (existing.quantity || 1) + qty;
  } else {
    saveData.inventory.push({ item_id: itemId, quantity: qty });
  }
  persist();
  return { ok: true };
});

ipcMain.handle('inventory:remove', (_, itemId, qty = 1) => {
  const idx = saveData.inventory.findIndex(i => i.item_id === itemId);
  if (idx === -1) return { ok: false, error: 'Not found' };
  saveData.inventory[idx].quantity -= qty;
  if (saveData.inventory[idx].quantity <= 0) saveData.inventory.splice(idx, 1);
  persist();
  return { ok: true };
});

// ── Missions ────────────────────────────────────────────────────
ipcMain.handle('missions:getActive', () => {
  return saveData.missions
    .filter(m => m.status !== 'completed')
    .map(pm => {
      const def = (gameData.missions || []).find(m => m.mission_id === pm.mission_id) || {};
      return { ...def, ...pm };
    });
});

ipcMain.handle('missions:getAll', () => gameData.missions || []);

ipcMain.handle('missions:updateStatus', (_, missionId, status, data = null) => {
  if (!saveData.missions) saveData.missions = [];
  const existing = saveData.missions.find(m => m.mission_id === missionId);
  if (existing) {
    existing.status = status;
    if (data) Object.assign(existing, data);
    existing.updated_at = new Date().toISOString();
  } else {
    saveData.missions.push({
      mission_id: missionId, status,
      ...(data || {}),
      updated_at: new Date().toISOString()
    });
  }
  persist();
  return { ok: true };
});

ipcMain.handle('missions:getSaved', () => saveData.missions || []);

// ── Equipped ────────────────────────────────────────────────────
ipcMain.handle('equipped:get', () => saveData.equipped || {});

ipcMain.handle('equipped:set', (_, slot, itemId) => {
  if (!saveData.equipped) saveData.equipped = {};
  if (itemId === null) {
    delete saveData.equipped[slot];
  } else {
    saveData.equipped[slot] = itemId;
  }
  persist();
  return { ok: true };
});

// ── Skills ──────────────────────────────────────────────────────
ipcMain.handle('skills:get', () => saveData.skills || {});

ipcMain.handle('skills:set', (_, skillKey, value) => {
  if (!saveData.skills) saveData.skills = {};
  saveData.skills[skillKey] = value;
  persist();
  return { ok: true };
});

// ── Crew ────────────────────────────────────────────────────────
ipcMain.handle('crew:get', () => saveData.crew);

ipcMain.handle('crew:update', (_, crewId, fields) => {
  const member = saveData.crew.find(c => c.id === crewId);
  if (member) Object.assign(member, fields);
  persist();
  return { ok: true };
});

// ── Businesses ── (see full handlers below near businesses:getAll) ──────

// ── Territory ───────────────────────────────────────────────────
ipcMain.handle('territory:get', () => saveData.territory);

// ── Faction Rep ─────────────────────────────────────────────────
ipcMain.handle('factions:getRep', () => saveData.faction_rep);

ipcMain.handle('factions:updateRep', (_, factionId, delta) => {
  const f = saveData.faction_rep.find(f => f.faction_id === factionId);
  if (f) {
    f.rep = Math.max(0, Math.min(100, f.rep + delta));
    if (f.rep >= 60) f.status = 'allied';
    else if (f.rep <= 15) f.status = 'hostile';
    else f.status = 'neutral';
  }
  persist();
  return f;
});

// ── Content (read-only) ─────────────────────────────────────────
ipcMain.handle('enemies:get', (_, filters = {}) => {
  let enemies = gameData.enemies || [];
  if (filters.area)       enemies = enemies.filter(e => e.location_found && e.location_found.includes(filters.area));
  if (filters.difficulty) enemies = enemies.filter(e => e.difficulty === filters.difficulty);
  return enemies;
});

ipcMain.handle('areas:get',      () => gameData.areas      || []);
ipcMain.handle('encounters:get', (_, area) => {
  const enc = gameData.encounters || [];
  return area ? enc.filter(e => e.area && e.area.includes(area)) : enc;
});

// ── Session Log ─────────────────────────────────────────────────
ipcMain.handle('log:add', (_, icon, message, category = 'general') => {
  if (!saveData.session_log) saveData.session_log = [];
  saveData.session_log.unshift({ icon, message, category, ts: new Date().toISOString() });
  if (saveData.session_log.length > 200) saveData.session_log = saveData.session_log.slice(0, 200);
  persist();
  return { ok: true };
});

ipcMain.handle('log:get', (_, limit = 50) => {
  return (saveData.session_log || []).slice(0, limit);
});

// ── Story flags ─────────────────────────────────────────────────
ipcMain.handle('flags:get', (_, key) => {
  return saveData.story_flags ? saveData.story_flags[key] : null;
});

ipcMain.handle('flags:set', (_, key, value) => {
  if (!saveData.story_flags) saveData.story_flags = {};
  saveData.story_flags[key] = value;
  persist();
  return { ok: true };
});

// ── Crew Roster (read-only from gameData) ───────────────────────
ipcMain.handle('crew_roster:get', () => gameData.crew_roster || []);

ipcMain.handle('crew:recruit', (_, crewId) => {
  if (!saveData.crew) saveData.crew = [];
  if (!saveData.crew_unlocks) saveData.crew_unlocks = [];
  if (saveData.crew.find(c => c.id === crewId)) return { ok: false, error: 'Already recruited' };
  const def = (gameData.crew_roster || []).find(c => c.crew_id === crewId);
  if (!def) return { ok: false, error: 'Unknown crew member' };
  saveData.crew.push({
    id: crewId, name: def.name, role: def.role,
    loyalty: def.loyalty_base, morale: def.morale_base,
    status: 'idle', assigned_to: null,
    recruited_at: new Date().toISOString()
  });
  persist();
  return { ok: true };
});

ipcMain.handle('crew:dismiss', (_, crewId) => {
  if (!saveData.crew) return { ok: false, error: 'No crew' };
  const idx = saveData.crew.findIndex(c => c.id === crewId);
  if (idx === -1) return { ok: false, error: 'Not found' };
  saveData.crew.splice(idx, 1);
  persist();
  return { ok: true };
});

ipcMain.handle('crew:assign', (_, crewId, assignedTo) => {
  if (!saveData.crew) return { ok: false, error: 'No crew' };
  const member = saveData.crew.find(c => c.id === crewId);
  if (!member) return { ok: false, error: 'Not found' };
  member.assigned_to = assignedTo;
  member.status = assignedTo ? 'assigned' : 'idle';
  persist();
  return { ok: true };
});

ipcMain.handle('crew_unlocks:get', () => saveData.crew_unlocks || []);

ipcMain.handle('crew_unlocks:add', (_, crewId) => {
  if (!saveData.crew_unlocks) saveData.crew_unlocks = [];
  if (!saveData.crew_unlocks.includes(crewId)) {
    saveData.crew_unlocks.push(crewId);
    persist();
  }
  return { ok: true };
});

// ── Businesses (data-driven) ─────────────────────────────────────
ipcMain.handle('businesses:getAll', () => {
  const bizDefs = gameData.businesses || [];
  const bizSave = saveData.businesses || [];
  return bizDefs.map(def => {
    const sv = bizSave.find(b => b.id === def.id) || {};
    const merged = { ...def, ...sv };
    // Use status_default if no saveData entry exists yet
    if (!sv.id) merged.status = def.status_default || 'available';
    return merged;
  });
});

ipcMain.handle('businesses:collect', (_, bizId) => {
  if (!saveData.businesses) saveData.businesses = [];
  let biz = saveData.businesses.find(b => b.id === bizId);
  if (!biz) {
    // Auto-initialize from gameData on first collect
    const def = (gameData.businesses || []).find(d => d.id === bizId);
    if (!def) return { ok: false, error: 'Business not found' };
    biz = { id: bizId, status: def.status_default || 'available', income_per_session: def.income_daily || 0, last_collected: null, assigned_crew: null };
    saveData.businesses.push(biz);
  }
  if (biz.status === 'damaged') return { ok: false, error: 'Business is damaged' };
  const def = (gameData.businesses || []).find(d => d.id === bizId) || {};
  const earned = biz.income_per_session || def.income_daily || 0;
  saveData.player.coin += earned;
  biz.last_collected = new Date().toISOString();
  persist();
  return { ok: true, earned, newBalance: saveData.player.coin };
});

ipcMain.handle('businesses:assignCrew', (_, bizId, crewId) => {
  if (!saveData.businesses) saveData.businesses = [];
  let biz = saveData.businesses.find(b => b.id === bizId);
  if (!biz) {
    // Auto-initialize from gameData
    const def = (gameData.businesses || []).find(d => d.id === bizId);
    if (!def) return { ok: false, error: 'Business not found' };
    biz = { id: bizId, status: def.status_default || 'available', income_per_session: def.income_daily || 0, last_collected: null, assigned_crew: null };
    saveData.businesses.push(biz);
  }
  const prev = biz.assigned_crew;
  biz.assigned_crew = crewId || null;
  // Update crew member assignment status
  if (!saveData.crew) saveData.crew = [];
  if (prev) {
    const prevMember = saveData.crew.find(c => c.id === prev);
    if (prevMember) { prevMember.assigned_to = null; prevMember.status = 'idle'; }
  }
  if (crewId) {
    const member = saveData.crew.find(c => c.id === crewId);
    if (member) { member.assigned_to = 'biz_' + bizId; member.status = 'assigned'; }
  }
  persist();
  return { ok: true };
});

// ── Save Slots ───────────────────────────────────────────────────────────────
ipcMain.handle('slots:getMeta', () => {
  return [1, 2, 3].map(n => {
    const p = slotPath(n);
    if (!fs.existsSync(p)) return { slot: n, empty: true };
    try {
      const d = loadJSON(p);
      const completed = (d.missions || []).filter(m => m.status === 'completed').length;
      return {
        slot:        n,
        empty:       false,
        active:      n === currentSlot,
        name:        d.player?.name       || 'Charles',
        level:       d.player?.level      || 1,
        coin:        d.player?.coin       || 0,
        completed,
        last_played: d.slot_meta?.last_played || null,
      };
    } catch(e) {
      return { slot: n, empty: true };
    }
  });
});

ipcMain.handle('slots:select', (_, n) => {
  try {
    loadSlot(n);
    return { ok: true, slot: n };
  } catch(e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('slots:newGame', (_, n) => {
  try {
    const fresh = freshSave();
    writeJSON(slotPath(n), fresh);
    loadSlot(n);
    return { ok: true, slot: n };
  } catch(e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('slots:current', () => currentSlot);

ipcMain.handle('slots:delete', (_, n) => {
  try {
    const p = slotPath(n);
    const wasActive = (n === currentSlot);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    // If the active slot was deleted, fall back to slot 1 (creates fresh)
    if (wasActive) loadSlot(1);
    return { ok: true, wasActive };
  } catch(e) {
    return { ok: false, error: e.message };
  }
});

// ── Combat (main process owns the whole hand-off) ────────────────────────────
// The dashboard calls combat:start, the combat window reads combat:getSetup, and
// when the fight ends combat:finish applies every result to the save in one place.
// Nothing travels through the browser's localStorage any more.
let combatSetup = null;

// ── Bosses ──────────────────────────────────────────────────────────────────
// Stats and story text come from the spreadsheet (game_data.json bosses);
// escorts, phases and tricks come from boss_encounters.json.
const bossDefeated = id => !!((saveData.story_flags || {})['boss_defeated_' + id]);

function bossView(id) {
  const row = (gameData.bosses || []).find(b => b.boss_id === id);
  const enc = bossEnc[id];
  if (!row || !enc) return null;
  return { boss: row, enc, defeated: bossDefeated(id) };
}

ipcMain.handle('bosses:get', () => Object.keys(bossEnc).map(id => {
  const v = bossView(id); if (!v) return null;
  return {
    id, name: v.boss.name, title: v.boss.title, areas: v.enc.areas || [],
    recLevel: v.enc.recLevel, minLevel: v.enc.minLevel || 0,
    coin: v.enc.coin, xp: v.enc.xp, defeated: v.defeated,
    isBoss: id.startsWith('B') && !id.startsWith('MB'),
  };
}).filter(Boolean));

ipcMain.handle('bosses:getOne', (_, id) => bossView(id));

ipcMain.handle('combat:start', (_, setup = {}) => {
  combatSetup = {
    area:         setup.area         || 'Bone Alley',
    difficulty:   setup.difficulty   || 'Medium',
    playerLevel:  saveData.player.level || 1,   // always from the save, never from the page
    missionId:    setup.missionId    || null,
    missionTitle: setup.missionTitle || null,
    returnTab:    setup.returnTab    || null,
    bossId:       setup.bossId       || null,
    bossRematch:  setup.bossId ? bossDefeated(setup.bossId) : false,   // a beaten boss pays nothing again
  };
  return { ok: true };
});

ipcMain.handle('combat:getSetup', () => combatSetup);

function addXp(amount) {
  const p = saveData.player;
  p.xp = (p.xp || 0) + amount;
  let levels = 0;
  while (p.xp >= p.xp_next) {
    p.xp -= p.xp_next;
    p.level += 1;
    p.xp_next = Math.floor(p.xp_next * 1.4);
    levels++;
  }
  return levels;
}

// Crew keep their wounds between fights. A crew member who fell is laid up for 2 days
// (not dead for good) and comes back at half health or better.
function applyCrewResults(list) {
  const day = saveData.player.game_day || 1;
  const out = [];
  (Array.isArray(list) ? list : []).forEach(e => {
    const m = (saveData.crew || []).find(c => c.id === e.id);
    if (!m) return;
    if (e.fell) {
      m.hp_pct = 25;
      m.injured_until = day + 2;
      out.push({ name: m.name, fell: true, hpPct: 25 });
    } else {
      const pct = Math.max(1, Math.min(100, Math.round(Number(e.hpPct) || 100)));
      if (pct >= 100) delete m.hp_pct; else m.hp_pct = pct;
      out.push({ name: m.name, fell: false, hpPct: pct });
    }
  });
  return out;
}

ipcMain.handle('combat:finish', (_, r = {}) => {
  const setup = combatSetup || {};
  const p = saveData.player;
  const whole = v => Math.max(0, Math.floor(Number(v) || 0));
  const out = {
    outcome: r.outcome || 'victory',
    returnTab: setup.returnTab || null,
    missionCompleted: null,
    coin: 0, xp: 0, levelsGained: 0, penalties: null,
  };

  if (out.outcome === 'victory') {
    out.coin = whole(r.coin);
    p.coin = (p.coin || 0) + out.coin;
    out.crew = applyCrewResults(r.crew);
    if (setup.bossId) {
      const first = !bossDefeated(setup.bossId);
      if (!saveData.story_flags) saveData.story_flags = {};
      saveData.story_flags['boss_defeated_' + setup.bossId] = true;
      out.bossDefeated = { id: setup.bossId, firstTime: first };
    }
    if (setup.missionId) {
      // Mission rewards are applied by the dashboard (completeMission); don't double-pay XP.
      out.missionCompleted = setup.missionId;
    } else {
      out.xp = whole(r.xp);
      out.levelsGained = addXp(out.xp);
    }
    p.hp = Math.max(1, Math.min(p.hp_max || 9999, whole(r.charlesHp)));
  } else if (out.outcome === 'defeat') {
    // The penalties the defeat screen promises — now actually applied.
    const fee = Math.min(20, p.coin || 0);
    p.coin = (p.coin || 0) - fee;
    (saveData.crew || []).forEach(c => { c.morale = Math.max(0, (c.morale ?? 50) - 15); });
    p.game_day = (p.game_day || 1) + 2;
    p.day_hours = 0;
    p.arena_bets_today = {};
    p.daily_completed = {};
    p.hp = Math.max(1, Math.floor((p.hp_max || 60) / 2));   // patched up at the clinic
    (saveData.crew || []).forEach(c => { delete c.hp_pct; delete c.injured_until; });   // crew healed too
    out.crew = []; 
    out.penalties = { fee, morale: 15, days: 2 };
  } else {
    // fled: no rewards, keep the wounds
    out.crew = applyCrewResults(r.crew);
    p.hp = Math.max(1, Math.min(p.hp_max || 9999, whole(r.charlesHp)));
  }

  saveData.pending_combat = out;   // saved with the file, so a crash can't lose it
  persist();
  combatSetup = null;
  return out;
});

ipcMain.handle('combat:getPending', () => saveData.pending_combat || null);

ipcMain.handle('combat:ackPending', () => {
  delete saveData.pending_combat;
  persist();
  return { ok: true };
});

// ── Arena Pool ────────────────────────────────────────────────────────────────
ipcMain.handle('arena:getPool', () => ({
  fighters: gameData.arena_fighters || [],
  beasts:   gameData.arena_beasts   || [],
}));

// ── Narrative ─────────────────────────────────────────────────────────────────
ipcMain.handle('narrative:get', () => gameData.character_narrative || []);

// ── Dev: Hard Reset — wipes save to level 1 (runs once, flag-guarded) ──────
ipcMain.handle('dev:hardReset', () => {
  try {
    if (!saveData.story_flags) saveData.story_flags = {};
    if (saveData.story_flags['dev_reset_v3']) return { ok: true, skipped: true };

    saveData.player = {
      name: 'Charles', level: 1, xp: 0, xp_next: 200,
      coin: 0, hp: 60, hp_max: 60, atk: 8, def: 5, spd: 8, lck: 5,
      current_area: 'A01',
      game_day: 1, day_hours: 0, arena_bets_today: {}
    };
    saveData.inventory  = [
      { item_id: 'I06', quantity: 1 },
      { item_id: 'I07', quantity: 1 },
      { item_id: 'I08', quantity: 1 },
      { item_id: 'I11', quantity: 1 }
    ];
    saveData.equipped   = { weapon: 'I06', armor: 'I07', accessory: 'I08' };
    saveData.skills     = {
      street_fight: 1, stealth: 1, pickpocket: 0,
      intimidate: 0, barter: 0, street_medicine: 0,
      lockpick: 0, forgery: 0
    };
    saveData.missions      = [];
    saveData.crew          = [];
    saveData.crew_unlocks  = [];
    saveData.businesses    = [];
    saveData.story_flags   = { dev_reset_v3: true };
    saveData.session_log   = [];
    persist();
    console.log('[Arelas] dev:hardReset applied — clean Level 1 save written (v3)');
    return { ok: true, applied: true };
  } catch(e) {
    console.error('[dev:hardReset] error:', e.message);
    return { ok: false, error: e.message };
  }
});

// ── Dev: Grant — 99 Healing Draughts + 1000 coin (runs once, flag-guarded) ──
ipcMain.handle('dev:grant', () => {
  try {
    if (!saveData.story_flags) saveData.story_flags = {};
    if (saveData.story_flags['dev_grant_v1']) return { ok: true, skipped: true };

    const draught = saveData.inventory.find(i => i.item_id === 'I11');
    if (draught) { draught.quantity += 99; }
    else         { saveData.inventory.push({ item_id: 'I11', quantity: 99 }); }
    saveData.player.coin = (saveData.player.coin || 0) + 1000;
    saveData.story_flags['dev_grant_v1'] = true;
    persist();
    return { ok: true, applied: true, newCoin: saveData.player.coin };
  } catch(e) {
    console.error('[dev:grant] error:', e.message);
    return { ok: false, error: e.message };
  }
});
