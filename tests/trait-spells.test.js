// Spells from species and feats. Run: node tests/trait-spells.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const load = (f, name) => { globalThis[name] = vm.runInThisContext(`(()=>{${fs.readFileSync(path.join(root, f), 'utf8')};return ${name}})()`); };
load('data/spellcasting_data.js', 'SPELLCASTING_DATA'); load('data/granted_spells.js', 'GRANTED_SPELLS'); load('data/trait_spells.js', 'TRAIT_SPELLS');
load('data/species_backgrounds.js', 'SPECIES_DATA'); load('data/feats_items.js', 'FEATS_ITEMS_DATA');
const B = require(path.join(root, 'spellbook-rules.js'));
const DB = JSON.parse(fs.readFileSync(path.join(root, 'data/spells.json'), 'utf8')), names = new Set(DB.map(s => s.name));
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓ ' + name); };
const finder = ch => item => { const n = typeof item === 'object' ? item.name : item, m = DB.filter(s => s.name === n); return m.find(s => (s.edition || '2024') === ch.edition) || m[0] || null; };
const slim = n => { const s = DB.find(x => x.name === n); return { name: n, level_int: s.level_int, dnd_class: s.dnd_class }; };
// mk('2024', 'Elf|2024', 'Wizard 3', ['Cartomancer'])
function mk(edition, race, classes = 'Fighter 1', feats = [], more = {}) {
  const list = classes.split(', ').map(t => { const [c, l] = t.split(' '); return { class: c, level: +l, subclass: '' }; }), [r, ed] = race.split('|');
  return { edition, race: r, raceEdition: ed, classes: list, class: list[0].class, level: list.reduce((n, c) => n + c.level, 0), abilities: { con: 12, int: 10, wis: 16, cha: 14 }, resources: [],
    featuresList: feats.map(n => ({ name: n, _feat: true })), spells: { known: [], prepared: [], slots: {}, slotsMax: {} }, ...more };
}
const view = ch => B.spellbookView(ch, finder(ch)), list = ch => view(ch).entries.map(e => e.name).sort();
const one = (ch, n) => { const x = view(ch).entries.filter(e => e.name === n); assert.strictEqual(x.length, 1, `${n}: ${x.length}`); return x[0]; };
const sec = (ch, c) => view(ch).sections.find(s => s.cls === c);

test('every name in the table exists', () => {
  const bad = new Set(), walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') {
    if (v.n && !names.has(v.n)) bad.add(v.n); (v.names || []).forEach(n => names.has(n) || bad.add(n));
    if (v.sl && !DB.some(s => s.name === v.n && s.level_int === v.sl)) bad.add('level of ' + v.n); Object.values(v).forEach(walk); } };
  walk(TRAIT_SPELLS); assert.deepStrictEqual([...bad], []);
  const D = SPECIES_DATA, all = new Set([...D.species_2024.map(s => s.name + '|2024'), ...D.races_2014.concat(D.races_mpmm).map(s => s.name + '|2014'), ...D.species_more.map(s => `${s.name}|${s.edition}`)]);
  assert.deepStrictEqual(Object.keys(TRAIT_SPELLS.species).filter(k => !all.has(k)), []);
  assert.deepStrictEqual(Object.keys(TRAIT_SPELLS.feats).filter(n => !FEATS_ITEMS_DATA.feats.some(f => f.name === n)), []);
});
test('free cantrips and spells follow the character level', () => {
  assert.deepStrictEqual(list(mk('2014', 'Fairy|2014', 'Fighter 2')), ['Druidcraft']);
  assert.deepStrictEqual(list(mk('2014', 'Fairy|2014', 'Fighter 2, Rogue 1')), ['Druidcraft', 'Faerie Fire']);
  assert.deepStrictEqual(list(mk('2014', 'Fairy|2014', 'Fighter 5')), ['Druidcraft', 'Enlarge/Reduce', 'Faerie Fire']);
  const e = one(mk('2014', 'Fairy|2014', 'Fighter 3'), 'Faerie Fire');
  assert.deepStrictEqual([e.cls, e.origin, e.source, e.castable, e.free.left, e.free.max, e.ability], ['species', 'grant', 'Fairy', true, 1, 1, 'wis']);
});
test('a 2024 lineage has to be picked, and can change', () => {
  const ch = mk('2024', 'Elf|2024', 'Fighter 5');
  assert.deepStrictEqual(list(ch), []); assert.strictEqual(sec(ch, 'species').left, 1);
  ch.terrainPicks = { Elf: 'Drow' };
  assert.deepStrictEqual(list(ch), ['Dancing Lights', 'Darkness', 'Faerie Fire']); assert.strictEqual(sec(ch, 'species').left, 0);
  ch.terrainPicks = { Elf: 'Wood Elf' }; assert.ok(list(ch).includes('Longstrider'));
});
test('2014 subraces are optional, and a tiefling keeps the usual spells until a bloodline is picked', () => {
  const elf = mk('2014', 'Elf|2014', 'Fighter 5'); assert.strictEqual(sec(elf, 'species').left, 0);
  elf.terrainPicks = { Elf: 'High Elf' }; assert.strictEqual(sec(elf, 'species').choices.length, 1);
  const t = mk('2014', 'Tiefling|2014', 'Fighter 3'); assert.deepStrictEqual(list(t), ['Hellish Rebuke', 'Thaumaturgy']);
  assert.strictEqual(one(t, 'Hellish Rebuke').at, 2); assert.strictEqual(one(t, 'Hellish Rebuke').noSlots, true);
  t.terrainPicks = { Tiefling: 'Glasya' }; assert.deepStrictEqual(list(t), ['Disguise Self', 'Minor Illusion']);
});
test('species without spells, and editions, stay apart', () => {
  assert.strictEqual(sec(mk('2024', 'Human|2024'), 'species'), undefined);
  assert.strictEqual(sec(mk('2024', 'Orc|2024'), 'species'), undefined);
  assert.ok(sec(mk('2014', 'Human|2014'), 'species'));
  const plain = mk('2024', 'Halfling'); delete plain.raceEdition; assert.strictEqual(sec(plain, 'species'), undefined);
  const fairy = mk('2024', 'Fairy'); delete fairy.raceEdition; assert.deepStrictEqual(list(fairy), ['Druidcraft']);
  assert.strictEqual(sec(mk('2024', 'constructor|2024'), 'species'), undefined);
});
test('free casts are counted and come back on the right rest', () => {
  const ch = mk('2024', 'Gnome|2024', 'Fighter 5', ['Aberrant Dragonmark', 'Mark of Finding'], { terrainPicks: { Gnome: 'Forest Gnome' } });
  const c = sec(ch, 'feat').choices.find(x => !x.filter.levels.includes(0)); B.setSwap(ch, c.id, 'Sleep');
  assert.strictEqual(one(ch, 'Speak with Animals').free.max, 3); // proficiency bonus
  B.useFree(ch, one(ch, 'Speak with Animals')); B.useFree(ch, one(ch, 'Sleep')); B.useFree(ch, one(ch, "Hunter's Mark"));
  const left = () => ['Speak with Animals', 'Sleep', "Hunter's Mark"].map(n => one(ch, n).free.left);
  assert.deepStrictEqual(left(), [2, 0, 0]);
  B.restFree(ch, 'short'); assert.deepStrictEqual(left(), [2, 1, 0]);
  B.useFree(ch, one(ch, 'Sleep')); B.restFree(ch, 'long'); assert.deepStrictEqual(left(), [3, 1, 1]);
});
test('trackers of older feats still count down', () => {
  const ch = mk('2024', 'Orc|2024', 'Fighter 1', []); ch.resources = [{ name: 'Fey-Touched: Misty Step', current: 1, max: 1, _sfId: 'a', _fromFeat: 'Fey-Touched' }];
  ch.spells.known = [{ ...slim('Misty Step'), _fromFeat: 'Fey-Touched', _sfId: 'a' }];
  B.useFree(ch, one(ch, 'Misty Step')); assert.strictEqual(ch.resources[0].current, 0);
});
test('a feat already on the sheet gives its spells', () => {
  assert.deepStrictEqual(list(mk('2024', 'Orc|2024', 'Fighter 2', ['Mark of Detection'])), ['Detect Magic', 'Detect Poison and Disease']);
  assert.ok(list(mk('2024', 'Orc|2024', 'Fighter 3', ['Mark of Detection'])).includes('See Invisibility'));
  assert.strictEqual(sec(mk('2024', 'Orc|2024', 'Fighter 3', ['Svirfneblin Magic']), 'feat').left, 0);
  assert.strictEqual(one(mk('2024', 'Orc|2024', 'Fighter 3', ['Svirfneblin Magic']), 'Nondetection').uses, 'will');
  const typed = mk('2024', 'Orc|2024'); typed.featuresList = [{ name: 'Mark of Detection' }, null]; assert.deepStrictEqual(list(typed), []); // a note, not a feat
});
test('dragonmarks widen the class list for casters', () => {
  const w = mk('2024', 'Orc|2024', 'Sorcerer 5', ['Mark of Healing']), heal = DB.find(s => s.name === 'Healing Word');
  assert.strictEqual(B.spellReason(w, heal).group, 'add'); assert.strictEqual(B.spellReason(mk('2024', 'Orc|2024', 'Sorcerer 5'), heal).group, 'other');
});
test('Potent Dragonmark prepares the mark list and adds a slot', () => {
  const ch = mk('2024', 'Orc|2024', 'Wizard 5', ['Mark of Storm', 'Potent Dragonmark']);
  assert.ok(list(ch).includes('Sleet Storm') && !list(ch).includes('Control Water'));
  const e = one(ch, 'Shatter'); assert.deepStrictEqual([e.source, e.mark.level, e.mark.left], ['Potent Dragonmark', 3, 1]);
  B.useMark(ch, e); assert.strictEqual(one(ch, 'Gust of Wind').mark.left, 0);
  B.restFree(ch, 'short'); assert.strictEqual(one(ch, 'Shatter').mark.left, 1);
  assert.deepStrictEqual(list(mk('2024', 'Orc|2024', 'Fighter 5', ['Potent Dragonmark'])), []);
});
test('choices: how many, and what fits', () => {
  assert.deepStrictEqual([1, 9, 17].map(l => sec(mk('2024', 'Orc|2024', 'Fighter ' + l, ['Rune Shaper']), 'feat').choices.length), [1, 2, 3]);
  const fits = (ch, name) => B.spellMatches(sec(ch, 'feat').choices[0].filter, DB.find(s => s.name === name));
  const card = mk('2024', 'Orc|2024', 'Wizard 5', ['Cartomancer']);
  assert.deepStrictEqual(['Fireball', 'Shield', 'Cure Wounds', 'Dimension Door', 'Fire Bolt'].map(n => fits(card, n)), [true, false, false, false, false]);
  assert.strictEqual(sec(mk('2024', 'Orc|2024', 'Fighter 5', ['Cartomancer']), 'feat').choices.length, 0);
  const sib = mk('2024', 'Orc|2024', 'Fighter 19', ['Boon of Siberys']); assert.deepStrictEqual(['Symbol', 'Fireball', 'Cure Wounds'].map(n => fits(sib, n)), [true, true, false]);
  const vamp = mk('2024', 'Orc|2024', 'Fighter 4', ['Vampire Touched']); assert.deepStrictEqual(['Sleep', 'Silent Image', 'Shield'].map(n => fits(vamp, n)), [true, true, false]);
  const quick = mk('2014', 'Orc|2014', 'Fighter 4', ['Quicksmithing']); assert.deepStrictEqual(['Alarm', 'Shield'].map(n => fits(quick, n)), [true, false]);
});
test('swaps work and keep the free cast', () => {
  const ch = mk('2014', 'Fairy|2014', 'Fighter 3'); B.setSwap(ch, 'Fairy|Faerie Fire', 'Sleep');
  const e = one(ch, 'Sleep'); assert.deepStrictEqual([e.was, e.free.left], ['Faerie Fire', 1]);
  B.removeSpell(ch, e); assert.deepStrictEqual(sec(ch, 'species').removed.map(r => r.name), ['Faerie Fire']);
});
test('no saved spell gets lost', () => {
  const own = (ch, n) => view(ch).entries.filter(e => e.name === n).map(e => e.cls).sort();
  const f = mk('2014', 'Fairy|2014', 'Fighter 3'); f.spells.known = [slim('Faerie Fire')]; assert.deepStrictEqual(own(f, 'Faerie Fire'), ['species']); // added by hand before
  const d = mk('2014', 'Fairy|2014', 'Druid 3'); d.spells.known = [slim('Faerie Fire')]; assert.deepStrictEqual(own(d, 'Faerie Fire'), ['Druid', 'species']); // may be a class choice
});
test('the ability can be fixed, chosen, or the best of three', () => {
  const ch = mk('2014', 'Fairy|2014', 'Fighter 3'); assert.strictEqual(one(ch, 'Faerie Fire').ability, 'wis');
  ch.spells.traitAbility = { Fairy: 'int' }; assert.strictEqual(one(ch, 'Faerie Fire').ability, 'int');
  assert.deepStrictEqual(sec(ch, 'species').abilities, [{ source: 'Fairy', value: 'int' }]);
  assert.strictEqual(one(mk('2014', 'Tiefling|2014'), 'Thaumaturgy').ability, 'cha');
});
test('looking changes nothing', () => {
  const ch = mk('2024', 'Elf|2024', 'Wizard 9', Object.keys(TRAIT_SPELLS.feats)), before = JSON.stringify(ch); view(ch); assert.strictEqual(JSON.stringify(ch), before);
  const keys = view(ch).entries.map(e => e.key); assert.strictEqual(new Set(keys).size, keys.length);
});
console.log(`\n${passed} passed`);
