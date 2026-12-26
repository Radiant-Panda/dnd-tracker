// Run: node tests/spellbook.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const load = (f, name) => { globalThis[name] = vm.runInThisContext(`(()=>{${fs.readFileSync(path.join(root, f), 'utf8')};return ${name}})()`); };
load('data/spellcasting_data.js', 'SPELLCASTING_DATA'); load('data/granted_spells.js', 'GRANTED_SPELLS');
const B = require(path.join(root, 'spellbook-rules.js'));
const DB = JSON.parse(fs.readFileSync(path.join(root, 'data/spells.json'), 'utf8'));
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ✓ ' + name); };

const finder = ch => item => {
  const n = typeof item === 'object' ? item.name : item, m = DB.filter(s => s.name === n);
  return m.find(s => (s.edition || '2024') === ch.edition) || m[0] || null;
};
const slim = n => { const s = DB.find(x => x.name === n); return { name: n, level_int: s.level_int, dnd_class: s.dnd_class, ritual: s.ritual }; };
// mk('2024', 'Cleric 3 Life Domain, Fighter 8', known, prepared)
function mk(edition, classes, known = [], prepared = [], extra = {}) {
  const list = classes.split(', ').map(t => { const [, c, l, s] = t.match(/^(\w+) (\d+) ?(.*)$/); return { class: c, level: +l, subclass: s }; });
  const item = x => typeof x === 'string' ? slim(x) : x.raw !== undefined ? x.raw : { ...slim(x.name), ...x };
  return { edition, classes: list, class: list[0].class, subclass: list[0].subclass, level: list.reduce((n, c) => n + c.level, 0),
    abilities: { int: 16, wis: 16, cha: 16 }, resources: [], featuresList: [],
    spells: { known: known.map(item), prepared: prepared.map(item), slots: {}, slotsMax: {} }, ...extra };
}
const view = ch => B.spellbookView(ch, finder(ch));
const all = (ch, n) => view(ch).entries.filter(e => e.name === n), one = (ch, n) => { const x = all(ch, n); assert.strictEqual(x.length, 1, `${n}: ${x.length}`); return x[0]; };
const sec = (ch, c) => view(ch).sections.find(s => s.cls === c);
const own = (n, cls) => ({ name: n, _cls: cls });

test('free spells follow the class level, not the total', () => {
  const ch = mk('2024', 'Cleric 3 Life Domain, Fighter 8');
  assert.deepStrictEqual(view(ch).entries.map(e => e.name).sort(), ['Aid', 'Bless', 'Cure Wounds', 'Lesser Restoration']);
  assert.ok(one(mk('2024', 'Cleric 5 Life Domain'), 'Revivify').castable);
  assert.strictEqual(sec(ch, 'Cleric').counts.prepared, 0);
  assert.strictEqual(one(ch, 'Bless').source, 'Life Domain');
});
test('2024 class spells arrive by themselves', () => {
  assert.strictEqual(one(mk('2024', 'Ranger 1'), "Hunter's Mark").origin, 'grant');
  assert.strictEqual(all(mk('2014', 'Ranger 2'), "Hunter's Mark").length, 0);
});
test('a free spell added by hand before is shown once and not counted', () => {
  const ch = mk('2024', 'Cleric 3 Life Domain', ['Bless'], ['Bless']);
  assert.strictEqual(one(ch, 'Bless').origin, 'grant');
  assert.strictEqual(sec(ch, 'Cleric').counts.prepared, 0);
  const chosen = mk('2024', 'Cleric 3 Life Domain', [own('Bless', 'Cleric')], [own('Bless', 'Cleric')]);
  assert.deepStrictEqual(all(chosen, 'Bless').map(e => e.origin).sort(), ['grant', 'own']);
  assert.strictEqual(sec(chosen, 'Cleric').counts.prepared, 1);
});
test('swaps replace, remove, and wait when their spell is gone', () => {
  const ch = mk('2024', 'Cleric 3 Life Domain', ['Bless'], ['Bless']);
  ch.spells.swaps = { 'Life Domain|Bless': 'Alarm' };
  assert.strictEqual(all(ch, 'Bless').length, 0);
  assert.deepStrictEqual([one(ch, 'Alarm').was, one(ch, 'Alarm').castable, one(ch, 'Alarm').id], ['Bless', true, 'Life Domain|Bless']);
  assert.strictEqual(sec(ch, 'Cleric').counts.prepared, 0);
  ch.spells.swaps = { 'Life Domain|Bless': null };
  assert.strictEqual(all(ch, 'Bless').length, 0);
  assert.deepStrictEqual(sec(ch, 'Cleric').removed, [{ id: 'Life Domain|Bless', name: 'Bless', source: 'Life Domain' }]);
  const other = mk('2024', 'Cleric 3 War Domain'); other.spells.swaps = { 'Life Domain|Bless': 'Alarm' };
  assert.strictEqual(all(other, 'Alarm').length, 0);
});
test('each class keeps its own rules and counts', () => {
  const ch = mk('2014', 'Sorcerer 1, Wizard 3', [own('Shield', 'Sorcerer'), own('Sleep', 'Wizard')]);
  assert.strictEqual(one(ch, 'Shield').castable, true);
  assert.strictEqual(one(ch, 'Sleep').castable, false);
  assert.deepStrictEqual([sec(ch, 'Sorcerer').counts.known, sec(ch, 'Sorcerer').limits.known, sec(ch, 'Sorcerer').kind], [1, 2, 'known']);
  assert.deepStrictEqual([sec(ch, 'Wizard').counts.known, sec(ch, 'Wizard').limits.known, sec(ch, 'Wizard').counts.prepared, sec(ch, 'Wizard').limits.prepared, sec(ch, 'Wizard').kind], [1, 10, 0, 6, 'book']);
});
test('untagged spells go to the class that can take them', () => {
  const ch = mk('2024', 'Cleric 5, Wizard 3', ['Fireball', 'Shield', 'Spirit Guardians', 'Healing Spirit'], ['Shield', 'Spirit Guardians']);
  assert.strictEqual(one(ch, 'Shield').cls, 'Wizard');
  assert.strictEqual(one(ch, 'Spirit Guardians').cls, 'Cleric');
  assert.strictEqual(one(ch, 'Fireball').cls, 'Wizard');
  assert.ok(/above/i.test(one(ch, 'Fireball').note));
  assert.strictEqual(one(ch, 'Healing Spirit').cls, 'Cleric');
});
test('Wizard rituals can be cast from the book', () => {
  const e = one(mk('2024', 'Wizard 3', ['Detect Magic']), 'Detect Magic');
  assert.deepStrictEqual([e.castable, e.ritual], [false, true]);
  assert.strictEqual(B.bookGuide(3), 10);
  assert.strictEqual(sec(mk('2024', 'Wizard 3 Evoker'), 'Wizard').limits.known, 12);
});
test('Mystic Arcanum', () => {
  const ch = mk('2024', 'Warlock 11', ['Eyebite'], ['Eyebite'], { resources: [{ name: 'Mystic Arcanum (6th)', max: 1, current: 1 }] });
  const e = one(ch, 'Eyebite');
  assert.deepStrictEqual([e.origin, e.free, e.castable, e.note], ['arcanum', { res: 0, left: 1 }, true, '']);
  assert.strictEqual(sec(ch, 'Warlock').counts.prepared, 0);
});
test('feat spells keep their free cast', () => {
  const res = [{ name: 'Fey-Touched: Misty Step', max: 1, current: 1, _sfId: 'x' }];
  const feat = { name: 'Misty Step', _fromFeat: 'Fey-Touched', _sfId: 'x', _sfAbility: 'wis', _sfFreeCast: true };
  const e = one(mk('2024', 'Fighter 4', [feat], [], { resources: res }), 'Misty Step');
  assert.deepStrictEqual([e.origin, e.castable, e.free, e.source, e.ability], ['feat', true, { res: 0, left: 1 }, 'Fey-Touched', 'wis']);
  const both = all(mk('2024', 'Wizard 4', ['Misty Step'], ['Misty Step'], { resources: res }), 'Misty Step');
  assert.deepStrictEqual(both.map(x => [x.origin, x.free && x.free.left]).sort(), [['feat', 1], ['own', null]]);
  const w = mk('2024', 'Wizard 4', [feat], ['Misty Step'], { resources: res });
  assert.strictEqual(sec(w, 'Wizard').counts.prepared, 0, 'a prepared feat spell is not a Wizard spell');
});
test('odd data never crashes and never casts for free', () => {
  const ch = mk('2024', 'Cleric 3 The Homebrew Domain', [{ raw: 'Nonsense' }, { raw: null }, { raw: { name: 'Zap', _custom: true, level_int: 2 } }], [{ raw: 'Nonsense' }]);
  assert.deepStrictEqual([one(ch, 'Nonsense').level, one(ch, 'Nonsense').castable], [null, false]);
  assert.strictEqual(one(ch, 'Zap').level, 2);
  assert.strictEqual(view(ch).entries.filter(e => e.origin === 'grant').length, 0);
  assert.strictEqual(view(mk('2024', 'Fighter 3')).entries.length, 0);
  assert.strictEqual(B.spellbookView({ class: 'Wizard', level: 1, spells: {}, abilities: {} }, () => null).sections.length, 1);
});
test('lands: ask, switch, and leave the count alone', () => {
  const ch = mk('2024', 'Druid 5 Circle of the Land', ['Fireball'], ['Fireball']);
  assert.deepStrictEqual([sec(ch, 'Druid').variant.picked, sec(ch, 'Druid').variant.options.length], [null, 4]);
  ch.terrainPicks = { 'Circle of the Land': 'Arid Land' };
  assert.strictEqual(one(ch, 'Fireball').origin, 'grant');
  ch.terrainPicks['Circle of the Land'] = 'Polar Land';
  assert.strictEqual(one(ch, 'Sleet Storm').origin, 'grant');
  assert.strictEqual(sec(ch, 'Druid').counts.prepared, 0);
  assert.ok(/another/i.test(one(ch, 'Fireball').note));
});
test('choices show as empty free spells, then as the pick', () => {
  const ch = mk('2024', 'Bard 6 College of Lore');
  const c = sec(ch, 'Bard').choices;
  assert.strictEqual(c.length, 2);
  ch.spells.swaps = { [c[0].id]: 'Fireball' };
  assert.strictEqual(sec(ch, 'Bard').choices.length, 1);
  assert.deepStrictEqual([one(ch, 'Fireball').origin, one(ch, 'Fireball').choice], ['grant', true]);
});
test('spells of a class that is gone stay visible', () => {
  const e = one(mk('2024', 'Fighter 5', [own('Fireball', 'Wizard')], [own('Fireball', 'Wizard')]), 'Fireball');
  assert.strictEqual(e.cls, 'other'); assert.ok(/Wizard/.test(e.note));
});
test('why a spell can or cannot be added', () => {
  const ch = mk('2024', 'Cleric 5'), r = n => B.spellReason(ch, finder(ch)(n));
  assert.deepStrictEqual([r('Bless').group, r('Bless').classes], ['add', ['Cleric']]);
  assert.deepStrictEqual([r('Heal').group, r('Heal').text], ['later', 'Unlocks at Cleric level 11']);
  assert.strictEqual(r('Healing Spirit').group, 'other');
  const wl = mk('2014', 'Warlock 5 The Fiend');
  assert.strictEqual(B.spellReason(wl, finder(wl)('Fireball')).group, 'add');
  assert.strictEqual(B.spellReason(mk('2024', 'Warlock 5'), finder(ch)('Eyebite')).text, 'Unlocks at Warlock level 11');
});
test('looking changes nothing', () => {
  const ch = mk('2024', 'Cleric 5 Life Domain, Wizard 3', ['Bless', 'Shield'], ['Bless', 'Shield']);
  const before = JSON.stringify(ch); view(ch); B.slotTotals && B.slotTotals(ch); assert.strictEqual(JSON.stringify(ch), before);
});
/* CHANGES */
console.log(`\n${passed} passed`);
