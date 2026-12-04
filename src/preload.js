/**
 * Preload script — runs in a privileged context before the renderer page loads.
 * Exposes a safe, sandboxed API bridge via window.arelas so HTML/JS can talk
 * to SQLite without ever touching Node.js directly.
 */
const { contextBridge, ipcRenderer } = require('electron');

// Every call goes through here so a failed save is reported instead of vanishing.
const errorListeners = [];
function invoke(channel, ...args) {
  return ipcRenderer.invoke(channel, ...args).catch(err => {
    const detail = { channel, message: String((err && err.message) || err) };
    errorListeners.forEach(cb => { try { cb(detail); } catch (e) {} });
    throw err;
  });
}

contextBridge.exposeInMainWorld('arelas', {
  // ── Errors ──────────────────────────────────────────────────────
  onError:        (cb)           => { errorListeners.push(cb); },

  // ── Bosses ──────────────────────────────────────────────────────
  getBosses:      ()             => invoke('bosses:get'),
  getBoss:        (id)           => invoke('bosses:getOne', id),

  // ── Combat hand-off ─────────────────────────────────────────────
  startCombat:    (setup)        => invoke('combat:start', setup),
  getCombatSetup: ()             => invoke('combat:getSetup'),
  finishCombat:   (result)       => invoke('combat:finish', result),
  getPendingCombat: ()           => invoke('combat:getPending'),
  ackPendingCombat: ()           => invoke('combat:ackPending'),

  // ── Player ──────────────────────────────────────────────────────
  getPlayer:      ()             => invoke('player:get'),
  updatePlayer:   (fields)       => invoke('player:update', fields),

  // ── Inventory ───────────────────────────────────────────────────
  getInventory:   ()             => invoke('inventory:get'),
  addItem:        (id, qty)      => invoke('inventory:add', id, qty),
  removeItem:     (id, qty)      => invoke('inventory:remove', id, qty),

  // ── Missions ────────────────────────────────────────────────────
  getActiveMissions:  ()                 => invoke('missions:getActive'),
  getAllMissions:      ()                 => invoke('missions:getAll'),
  getSavedMissions:   ()                 => invoke('missions:getSaved'),
  updateMission:      (id, status, data) => invoke('missions:updateStatus', id, status, data),

  // ── Equipped ────────────────────────────────────────────────────
  getEquipped:    ()             => invoke('equipped:get'),
  setEquipped:    (slot, itemId) => invoke('equipped:set', slot, itemId),

  // ── Skills ──────────────────────────────────────────────────────
  getSkills:      ()             => invoke('skills:get'),
  setSkill:       (key, val)     => invoke('skills:set', key, val),

  // ── Crew ────────────────────────────────────────────────────────
  getCrew:        ()             => invoke('crew:get'),
  updateCrew:     (id, fields)   => invoke('crew:update', id, fields),
  recruitCrew:    (crewId)       => invoke('crew:recruit', crewId),
  dismissCrew:    (crewId)       => invoke('crew:dismiss', crewId),
  assignCrew:     (crewId, to)   => invoke('crew:assign', crewId, to),
  getCrewRoster:  ()             => invoke('crew_roster:get'),
  getCrewUnlocks: ()             => invoke('crew_unlocks:get'),
  addCrewUnlock:  (crewId)       => invoke('crew_unlocks:add', crewId),

  // ── Businesses ──────────────────────────────────────────────────
  getBusinesses:  ()             => invoke('businesses:getAll'),
  collectBiz:     (id)           => invoke('businesses:collect', id),
  bizAssignCrew:  (bizId,crewId) => invoke('businesses:assignCrew', bizId, crewId),

  // ── Territory ───────────────────────────────────────────────────
  getTerritory:   ()             => invoke('territory:get'),

  // ── Factions ────────────────────────────────────────────────────
  getFactionRep:  ()             => invoke('factions:getRep'),
  updateFactionRep: (id, delta)  => invoke('factions:updateRep', id, delta),

  // ── Arena Pool ──────────────────────────────────────────────────
  getArenaPool:   ()             => invoke('arena:getPool'),

  // ── Content ─────────────────────────────────────────────────────
  getEnemies:     (filters)      => invoke('enemies:get', filters),
  getAreas:       ()             => invoke('areas:get'),
  getEncounters:  (area)         => invoke('encounters:get', area),
  getNarrative:   ()             => invoke('narrative:get'),

  // ── Session Log ─────────────────────────────────────────────────
  addLog:         (icon, msg, cat) => invoke('log:add', icon, msg, cat),
  getLog:         (limit)        => invoke('log:get', limit),

  // ── Story Flags ─────────────────────────────────────────────────
  getFlag:        (key)          => invoke('flags:get', key),
  setFlag:        (key, val)     => invoke('flags:set', key, val),

  // ── Save Slots ───────────────────────────────────────────────────
  getSlotsMeta:   ()    => invoke('slots:getMeta'),
  selectSlot:     (n)   => invoke('slots:select', n),
  newGameSlot:    (n)   => invoke('slots:newGame', n),
  deleteSlot:     (n)   => invoke('slots:delete', n),
  getCurrentSlot: ()    => invoke('slots:current'),

  // ── Dev Utilities ────────────────────────────────────────────────
  devHardReset:   ()             => invoke('dev:hardReset'),
  devGrant:       ()             => invoke('dev:grant'),
});
