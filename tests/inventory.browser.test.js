// The redesign's safety net: every action and field must survive, and looking must never change data.
//   node inventory.browser.test.js           compare with inventory-baseline.json
//   node inventory.browser.test.js --write   save a new baseline (only from a version known to be complete)
// Something renamed or moved to another screen on purpose goes in inventory-moved.json:
//   { "sheet | oldAction()": "why, and where it is now" }
const fs = require('fs'), path = require('path');
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const BASE = path.join(__dirname, 'inventory-baseline.json');
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '\n  ' + [].concat(detail).slice(0, 25).join('\n  '))); };

// Every function that any button or field in the source calls, including ones the sample never shows
function sourceHandlers() {
  const out = new Set(), skip = new Set(['if', 'function', 'return', 'typeof', 'switch', 'for', 'while', 'catch']);
  for (const f of ['app.js', 'index.html', ...fs.readdirSync(path.join(__dirname, '..')).filter(f => f.endsWith('.js') && f !== 'app.js')]) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    for (const m of src.matchAll(/\son(?:click|change|input|keydown|blur|focusout|mousedown|submit)="([^"]*)/g))
      for (const c of m[1].matchAll(/(?<![.\w$])([a-zA-Z_]\w*)\(/g)) if (!skip.has(c[1])) out.add(c[1]);
  }
  return [...out].sort();
}

(async () => {
  const b = await launch();
  let res;
  try {
    const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await openApp(pg); await installSample(pg);
    res = await pg.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      // 'abc123' and 'Fire Bolt' become '#', field names such as 'str' stay
      const norm = s => s.replace(/\s+/g, ' ').trim().replace(/'((?:\\.|[^'\\])*)'/g, (m, v) => /^[a-z][A-Za-z.]{0,20}$/.test(v) ? m : "'#'").replace(/\b\d+(\.\d+)?\b/g, '#');
      const scan = roots => {
        const out = new Set();
        roots.filter(Boolean).forEach(r => r.querySelectorAll('*').forEach(el => {
          for (const a of el.attributes) if (/^on(click|change|input|keydown|blur|focusout|submit)$/.test(a.name)) out.add(norm(a.value));
          if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.id) out.add('#' + el.id.replace(/\d+/g, '#'));
        }));
        return [...out];
      };
      const el = id => document.getElementById(id);
      const openWindow = () => el('char-panel') || (el('modal-overlay').classList.contains('hidden') ? null : el('modal-content'));
      const paths = (o, p, out) => { if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => { const q = Array.isArray(o) ? p + '[]' : p + '.' + (/\d/.test(k) || /^[A-Z]/.test(k) ? '#' : k); out.add(q); paths(v, q, out); }); return out; };
      const walk = async () => {
        const groups = {}, problems = [];
        for (const [group, name, open] of sample.screens) {
          try { await open(); await wait(12); } catch (e) { problems.push(`${group} / ${name}: ${e.message}`); continue; }
          const found = scan(group.startsWith('window') ? [openWindow()] : [el('app'), el('app-header')]);
          if (!found.length) problems.push(`${group} / ${name}: nothing opened`);
          groups[group] = groups[group] || new Set(); found.forEach(x => groups[group].add(x));
        }
        return { groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, [...v].sort()])), problems };
      };
      const data = () => { const d = JSON.parse(JSON.stringify(db)); d.campaigns.forEach(c => { delete c.campaignTab; delete c.activeCharId; }); return JSON.stringify(d); };
      sample.build();
      const first = await walk(); const before = data();
      const second = await walk(); const after = data();
      const diff = []; const cmp = (x, y, p) => { if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') new Set([...Object.keys(x), ...Object.keys(y)]).forEach(k => cmp(x[k], y[k], p + '.' + k)); else diff.push(`${p}: ${JSON.stringify(x)} -> ${JSON.stringify(y)}`.slice(0, 200)); };
      cmp(JSON.parse(before), JSON.parse(after), 'db');

      // One edit changes one thing
      IS_PLAYER_VIEW = false; closeModal(); currentCampaignId = 'c1'; spellViewTab = 'known'; showCharacter('pc4'); await wait(20);
      const edits = {};
      const edit = (name, fn) => { const x = data(); fn(); const y = data(), d = diff.splice(0); cmp(JSON.parse(x), JSON.parse(y), 'db'); edits[name] = diff.splice(0).map(s => s.split(':')[0]); diff.push(...d); };
      edit('name', () => ch_field('name', 'Kitt'));
      edit('gold', () => updateCurrency('gp', '55'));
      edit('current HP', () => { db.characters.pc4.combat.currentHP = 31; combatField('currentHP', 20); });
      return { ...second, firstProblems: first.problems, diff, edits, paths: [...paths(JSON.parse(after), 'db', new Set())].sort() };
    });
    res.errs = errs;
  } finally { await b.close(); }

  const now = { groups: res.groups, paths: res.paths, handlers: sourceHandlers() };
  check('every screen and window opens', !res.problems.length && !res.firstProblems.length, [...new Set([...res.firstProblems, ...res.problems])]);
  check('no page errors', !res.errs.length, res.errs);
  check('looking at every screen changes no data', !res.diff.length, res.diff);
  check('typing a name changes only the name', JSON.stringify(res.edits.name) === '["db.characters.pc4.name"]', res.edits.name);
  check('typing gold changes only gold', JSON.stringify(res.edits.gold) === '["db.characters.pc4.currency.gp"]', res.edits.gold);
  check('changing HP changes only HP', JSON.stringify(res.edits['current HP']) === '["db.characters.pc4.combat.currentHP"]', res.edits['current HP']);
  const count = `${Object.keys(now.groups).length} screens and windows, ${Object.values(now.groups).flat().length} actions and fields, ${now.handlers.length} functions, ${now.paths.length} saved fields`;
  if (process.argv.includes('--write')) {
    if (bad) { console.log('\nNot saved: fix the failures first.'); process.exit(1); }
    fs.writeFileSync(BASE, JSON.stringify(now, null, 1) + '\n'); console.log('\nSaved: ' + count); process.exit(0);
  }
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8')), moved = JSON.parse(fs.readFileSync(path.join(__dirname, 'inventory-moved.json'), 'utf8'));
  const gone = [];
  for (const [g, list] of Object.entries(base.groups)) for (const x of list) if (!(now.groups[g] || []).includes(x) && !moved[`${g} | ${x}`]) gone.push(`${g} | ${x}`);
  check('every action and field is still there', !gone.length, [`${gone.length} missing:`, ...gone]);
  const fns = base.handlers.filter(x => !now.handlers.includes(x) && !moved[`function | ${x}`]);
  check('every function a button uses is still used', !fns.length, fns);
  const lost = base.paths.filter(x => !now.paths.includes(x));
  check('every saved field keeps its name', !lost.length, lost);
  console.log(`\n${n - bad} passed, ${bad} failed (${count})`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
