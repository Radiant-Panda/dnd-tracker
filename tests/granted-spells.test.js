// Run: node tests/granted-spells.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const load = (f, name) => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8') + `;${name}`);
const G = load('data/granted_spells.js', 'GRANTED_SPELLS');
const SUBS = load('data/subclasses.js', 'SUBCLASS_DATA');
const names = new Set(JSON.parse(fs.readFileSync(path.join(root, 'data/spells.json'), 'utf8')).map(s => s.name));
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓ ' + name); };
const at = (sub, l) => sub.spells.filter(s => s.l === l).map(s => s.n).sort();
const sub = (c, s, e) => G.subclasses[c][s][e];

test('2024 classes give their own spells at the right level', () => {
  assert.deepStrictEqual(at(G.classes.Ranger['2024'], 1), ["Hunter's Mark"]);
  assert.deepStrictEqual(at(G.classes.Paladin['2024'], 2), ['Divine Smite']);
  assert.deepStrictEqual(at(G.classes.Paladin['2024'], 5), ['Find Steed']);
  assert.deepStrictEqual(at(G.classes.Druid['2024'], 1), ['Speak with Animals']);
  assert.deepStrictEqual(at(G.classes.Warlock['2024'], 9), ['Contact Other Plane']);
  assert.deepStrictEqual(at(G.classes.Bard['2024'], 20), ['Power Word Heal', 'Power Word Kill']);
});
test('Life Domain differs by edition', () => {
  assert.deepStrictEqual(at(sub('Cleric', 'Life Domain', '2024'), 3), ['Aid', 'Bless', 'Cure Wounds', 'Lesser Restoration']);
  assert.ok(at(sub('Cleric', 'Life Domain', '2024'), 5).includes('Revivify'));
  assert.ok(at(sub('Cleric', 'Life Domain', '2014'), 1).includes('Bless'));
});
test('2014 Moon Druids do not get the 2024 list', () => {
  assert.deepStrictEqual(sub('Druid', 'Circle of the Moon', '2014').spells.map(s => [s.l, s.n]), [[14, 'Alter Self']]);
});
test('an edition without free spells says so instead of borrowing the other edition', () => {
  const both = Object.entries(G.subclasses).flatMap(([c, o]) => Object.entries(o).filter(([, e]) => e['2014'] && e['2024']).map(([s]) => c + '/' + s));
  assert.ok(both.includes('Druid/Circle of the Moon') && both.includes('Cleric/Life Domain'), both);
});
test('lands and other variants', () => {
  assert.deepStrictEqual(Object.keys(sub('Druid', 'Circle of the Land', '2024').variants), ['Arid Land', 'Polar Land', 'Temperate Land', 'Tropical Land']);
  assert.ok(Object.keys(sub('Druid', 'Circle of the Land', '2014').variants).includes('Underdark'));
  assert.ok(at(sub('Druid', 'Circle of the Land', '2024').variants['Arid Land'], 5).includes('Fireball'));
  assert.strictEqual(Object.keys(sub('Warlock', 'The Genie', '2014').variants).length, 4);
  assert.strictEqual(Object.keys(sub('Sorcerer', 'Divine Soul', '2014').variants).length, 5);
});
test('subclasses the app had no list for', () => {
  assert.ok(sub('Sorcerer', 'Lunar Sorcery', '2014').spells.length >= 5);
  assert.ok(sub('Sorcerer', 'Spellfire Sorcery', '2024').spells.length >= 5);
});
test('2014 patrons widen the choices and give nothing free', () => {
  const f = sub('Warlock', 'The Fiend', '2014');
  assert.deepStrictEqual(f.spells, []);
  assert.ok(f.expanded.some(x => x.n === 'Fireball' && x.sl === 3));
});
test('choices keep their rules', () => {
  const c = sub('Cleric', 'Nature Domain', '2014').choose;
  assert.deepStrictEqual(c, [{ l: 1, count: 1, filter: { levels: [0], classes: ['Druid'] } }]);
  assert.deepStrictEqual(sub('Barbarian', 'Path of the Giant', '2014').choose[0].filter.names.sort(), ['Druidcraft', 'Thaumaturgy']);
});
const walk = (v, f) => { if (Array.isArray(v)) v.forEach(x => walk(x, f)); else if (v && typeof v === 'object') { f(v); Object.values(v).forEach(x => walk(x, f)); } };
test('every spell name exists in the spell list', () => {
  const bad = new Set(); walk(G, o => { if (o.n && !names.has(o.n)) bad.add(o.n); (Array.isArray(o.names) ? o.names : []).forEach(n => names.has(n) || bad.add(n)); });
  assert.deepStrictEqual([...bad], []);
});
test('every grant belongs to a subclass the app offers', () => {
  const lost = Object.entries(G.subclasses).flatMap(([c, o]) => Object.keys(o).filter(s => !(SUBS[c] || {})[s]).map(s => c + '/' + s));
  assert.deepStrictEqual(lost, []);
});
console.log(`\n${passed} passed`);
