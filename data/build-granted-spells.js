/**
 * Extracts the spells each class and subclass gives for free (both editions), the choices it
 * offers, and the spells it adds to the class list, from 5etools.
 * Run: node data/build-granted-spells.js
 * Outputs: data/granted_spells.js
 *
 * GRANTED_SPELLS = { classes: { Ranger: { '2024': Sub } }, subclasses: { Cleric: { 'Life Domain': { '2024': Sub } } } }
 * Sub = { spells: [{ l: class level, n: name, u?: 'ritual' | 'daily' | 'resource' }],
 *         choose?: [{ l, count, filter }], expanded?: [{ l | sl: spell level, n | all: filter }], variants?: { name: Sub } }
 * filter = { levels?, classes?, school?, src?, names? }
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = 'C:\\Users\\Kiana\\Downloads\\5etools-src-main\\data\\class';
const SCHOOLS = { A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation' };
const canon = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, 'spells.json'), 'utf8')).map(s => [s.name.toLowerCase(), s.name]));
const APP = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'subclasses.js'), 'utf8') + ';SUBCLASS_DATA');
const cap = s => s[0].toUpperCase() + s.slice(1);

function spellName(tag) {
  const raw = tag.split('|')[0].replace(/#c$/, '').trim();
  const name = canon.get(raw.toLowerCase());
  if (!name) console.warn('Not in spells.json:', raw);
  return name || raw;
}
function filter(text) {
  const out = {};
  for (const part of String(text).split('|').filter(Boolean)) {
    const [k, v] = part.split('='), list = v.split(';');
    if (k === 'level') out.levels = list.map(Number);
    else if (k === 'class') out.classes = list.map(cap);
    else if (k === 'school') out.school = SCHOOLS[list[0]];
    else if (k === 'source') out.src = list[0].toLowerCase();
    else console.warn('Filter part left out:', part);
  }
  return out;
}

// One additionalSpells block → Sub
function block(b) {
  const spells = [], choose = [], expanded = [];
  const give = (l, v, u) => {
    if (typeof v === 'string') {
      const n = spellName(v), have = spells.find(s => s.n === n);
      if (!have) spells.push({ l, n, ...(u ? { u } : {}) });
      else { have.l = Math.min(have.l, l); if (u && !have.u) have.u = u; }
    } else if (Array.isArray(v)) v.forEach(x => give(l, x, u));
    else if (v.choose !== undefined) {
      const from = v.choose && v.choose.from;
      choose.push({ l, count: v.count || (from && v.choose.count) || 1, filter: from ? { names: from.map(spellName) } : filter(v.choose) });
    } else for (const [k, x] of Object.entries(v)) {
      if (k === '_') give(l, x, u);
      else if (k === 'ritual') give(l, x, 'ritual');
      else if (k === 'daily' || k === 'resource') Object.values(x).forEach(y => give(l, y, k));
      else console.warn('Unknown use:', k);
    }
  };
  const levels = o => Object.entries(o || {});
  for (const kind of ['prepared', 'known', 'innate']) for (const [l, v] of levels(b[kind])) give(l === '_' ? 3 : +l, v);
  for (const [l, v] of levels(b.expanded)) for (const x of v) {
    const when = l[0] === 's' ? { sl: +l.slice(1) } : { l: +l };
    expanded.push(typeof x === 'string' ? { ...when, n: spellName(x) } : { ...when, all: filter(x.all) });
  }
  // Two equal rules for the same level are one choice of two
  const merged = [];
  for (const c of choose) { const m = merged.find(x => x.l === c.l && JSON.stringify(x.filter) === JSON.stringify(c.filter)); if (m) m.count += c.count; else merged.push(c); }
  spells.sort((a, b) => a.l - b.l || a.n.localeCompare(b.n));
  return { spells, ...(merged.length ? { choose: merged } : {}), ...(expanded.length ? { expanded } : {}) };
}
function sub(blocks) {
  if (!blocks || !blocks.length) return { spells: [] };
  if (blocks.length === 1) return block(blocks[0]);
  if (blocks.every(b => b.name)) return { spells: [], variants: Object.fromEntries(blocks.map(b => [b.name, block(b)])) };
  // Unnamed alternatives ("Druidcraft or Thaumaturgy"): a choice between them
  const alt = blocks.map(block), l = Math.min(...alt.flatMap(a => a.spells.map(s => s.l)));
  return { spells: [], choose: [{ l, count: 1, filter: { names: alt.flatMap(a => a.spells.map(s => s.n)) } }] };
}

const out = { classes: {}, subclasses: {} };
for (const f of fs.readdirSync(SRC).filter(f => /^class-.*\.json$/.test(f))) {
  const d = JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));
  for (const c of d.class || []) {
    if (!c.additionalSpells) continue;
    const s = sub(c.additionalSpells);
    // 2014 Magical Secrets count as ordinary known spells, so they only widen the list
    if (s.choose) { s.expanded = [...(s.expanded || []), { l: Math.min(...s.choose.map(x => x.l)), all: {} }]; delete s.choose; }
    (out.classes[c.name] = out.classes[c.name] || {})[c.source === 'PHB' || c.source === 'TCE' ? '2014' : '2024'] = s;
  }
  for (const s of d.subclass || []) {
    if (s._copy) continue; // the same subclass offered to the other edition's class
    const ed = s.classSource === 'XPHB' || s.source === 'EFA' ? '2024' : '2014', app = APP[s.className] || {};
    const name = ed === '2024' && app[`${s.name} (2024)`] ? `${s.name} (2024)` : s.name;
    if (!app[name]) { if (s.additionalSpells) console.warn('Not in the app:', s.className, s.name, s.source); continue; }
    const byEd = (out.subclasses[s.className] = out.subclasses[s.className] || {})[name] = out.subclasses[s.className][name] || {};
    if (s.additionalSpells || !byEd[ed]) byEd[ed] = sub(s.additionalSpells);
  }
}
// Keep an empty entry only where the other edition has spells (it stops one edition borrowing from the other)
const empty = s => !s.spells.length && !s.choose && !s.expanded && !s.variants;
for (const subs of Object.values(out.subclasses)) for (const [n, eds] of Object.entries(subs)) if (Object.values(eds).every(empty)) delete subs[n];
for (const [c, subs] of Object.entries(out.subclasses)) if (!Object.keys(subs).length) delete out.subclasses[c];

fs.writeFileSync(path.join(__dirname, 'granted_spells.js'), `// AUTO-GENERATED from 5etools data — do not edit by hand
// Run: node data/build-granted-spells.js to regenerate

const GRANTED_SPELLS = ${JSON.stringify(out)};
`);
console.log('Subclasses with spells:', Object.values(out.subclasses).reduce((n, s) => n + Object.keys(s).length, 0));
