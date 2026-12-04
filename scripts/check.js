// Quick sanity checks: run with `npm test`. Also runs on every push via GitHub Actions.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
let failed = 0;
const fail = m => { failed++; console.error('FAIL ' + m); };

// 1. JSON data files must parse
for (const f of fs.readdirSync(path.join(root, 'data')).filter(f => f.endsWith('.json'))) {
  try { JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8')); console.log('ok   data/' + f); }
  catch (e) { fail('data/' + f + ' — ' + e.message); }
}
// 2. JavaScript must have no syntax errors (main process + the script inside each screen)
const syntax = (label, code) => { try { new vm.Script(code, { filename: label }); console.log('ok   ' + label); } catch (e) { fail(label + ' — ' + e.message); } };
for (const f of ['src/main.js', 'src/preload.js']) syntax(f, fs.readFileSync(path.join(root, f), 'utf8'));
for (const f of ['renderer/index.html', 'renderer/combat.html']) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => syntax(f + ' script ' + (i + 1), m[1]));
}
// 3. Every boss fight must point at a real boss and have sane numbers
const game = JSON.parse(fs.readFileSync(path.join(root, 'data/game_data.json'), 'utf8'));
const enc = JSON.parse(fs.readFileSync(path.join(root, 'data/boss_encounters.json'), 'utf8'));
const ids = new Set((game.bosses || []).map(b => String(b.boss_id || '')));
for (const [id, e] of Object.entries(enc)) {
  if (ids.size && !ids.has(id)) fail('boss_encounters.json: ' + id + ' is not in game_data.json');
  if (!Array.isArray(e.areas) || (!e.areas.length && !e.eventOnly)) fail(id + ' has no areas (mark it "eventOnly" if a story event triggers it)');
  if (!(e.coin >= 0) || !(e.xp >= 0)) fail(id + ' has a bad coin/xp value');
}
console.log(failed ? `\n${failed} problem(s)` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
