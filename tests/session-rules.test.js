// Unit tests for the Session Kit's rules. Run: node tests/session-rules.test.js
const assert = require('assert');
const S = require('../session-rules.js');
let passed = 0, failed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message); } };
const eq = assert.deepStrictEqual, names = { a: 'Agatha', c: 'Claude' };

test('30 things can be asked for, each with a plain name', () => { eq(S.rollChoices().flatMap(g => g.items).length, 30); eq(S.rollLabel('save:dex'), 'Dexterity save'); eq(S.rollLabel('skill:Sleight of Hand'), 'Sleight of Hand'); eq(S.rollLabel('<b>'), 'Roll'); });
test('advantage takes the higher die, disadvantage the lower', () => { eq(S.rollTotal([4, 17], 'adv', 2), 19); eq(S.rollTotal([4, 17], 'dis', 2), 6); eq(S.rollTotal([9], '', -1), 8); });
test('a roll needs the right number of dice', () => { eq(S.rollResult({ dice: [5], bonus: 1 }, 'adv'), null); eq(S.rollResult({ dice: [5, 9], bonus: 1 }, ''), null); eq(S.rollResult({ dice: [5, 9], bonus: 1 }, 'adv').total, 10); });
test('nonsense replies are dropped', () => {
  for (const d of [null, {}, { kind: 'note', text: '   ' }, { kind: 'roll', dice: [21], bonus: 0 }, { kind: 'roll', dice: [0], bonus: 0 }, { kind: 'roll', dice: [1.5], bonus: 0 }, { kind: 'roll', dice: ['9'], bonus: 0 }, { kind: 'roll', dice: [1, 2, 3], bonus: 0 }, { kind: 'roll', dice: [9], bonus: 999 }, { kind: 'roll', dice: [9] }, { kind: 'x' }]) eq(S.cleanReply(d, 'r'), null);
});
test('a good reply is cut to size and dated', () => { const r = S.cleanReply({ kind: 'note', text: 'x'.repeat(900), to: 'm', createdAt: { toMillis: () => 1767300000000 } }, 'r'); eq(r.text.length, 500); eq(r.at, 1767300000000); assert(S.cleanReply({ kind: 'note', text: 'a', createdAt: 1 }, 'r').at > 1e12); });
test('the history reads like sentences', () => {
  eq(S.entryLine({ kind: 'note', who: ['a'], names, text: 'The brooch is warm.' }), 'Secret note to Agatha: “The brooch is warm.”');
  eq(S.entryLine({ kind: 'handout', who: ['a', 'c'], names, title: 'The order', back: true }), 'The order to Agatha and Claude (taken back)');
  eq(S.entryLine({ kind: 'handout', who: ['a', 'c'], all: true, names, title: 'The order' }), 'The order to everyone');
  eq(S.entryLine({ kind: 'roll', what: 'skill:Perception', dc: 14, adv: 'adv', who: ['a', 'c'], names, rolls: { a: { total: 9 } } }), 'Perception with advantage, DC 14: Agatha 9, Claude …');
  eq(S.entryLine({ kind: 'roll', what: 'check:str', closed: true, who: ['c'], names }), 'Strength check: Claude no answer');
  eq(S.entryLine({ kind: 'reply', who: ['a'], names, text: 'No.' }), 'Agatha wrote back: “No.”');
});
test('the summary runs from first to last, with what to keep in mind', () => {
  eq(S.summaryText([{ at: 2, kind: 'jot', text: 'two' }, { at: 1, kind: 'jot', text: 'one' }], [{ at: 0, kind: 'jot', text: 'old' }]), 'one\ntwo\n\nKeep in mind\nold'); eq(S.summaryText([], []), '');
});
test('a jot finds who it is about', () => {
  assert(S.mentions('agatha fed the dogs', 'Agatha Harkness')); assert(S.mentions("Harkness's brooch", 'Agatha Harkness')); assert(S.mentions('Élodie left', 'Élodie')); assert(S.mentions('Bo is down', 'Bo'));
  assert(!S.mentions('Claudette sang', 'Claude')); assert(!S.mentions('the door', 'The Owl')); assert(!S.mentions('x', '')); assert(!S.mentions('a+b', 'C++ (x)'));
});
test("what someone has and knows: sent to them, or jotted about them, newest first", () => {
  eq(S.aboutCharacter([{ at: 1, kind: 'jot', text: 'Agatha fed the dogs' }, { at: 3, kind: 'note', who: ['a'] }, { at: 2, kind: 'note', who: ['c'], text: 'Agatha lies' }], 'a', 'Agatha').map(e => e.at), [3, 1]);
});
test('handouts sort into new, folders, loose and not kept', () => {
  const m = ['1', '2', '3', '4', '5'].map(id => ({ id, kind: 'handout', at: +id })), s = S.sortShelf([...m, { id: '9', kind: 'roll', at: 9 }], { 1: {}, 2: { folder: ' Maps ' }, 3: { away: true, folder: 'Maps' }, 4: { folder: '__proto__' } });
  eq([s.fresh, s.loose, s.away].map(l => l.map(x => x.id).join()), ['5', '1', '3']); eq(s.folders.map(f => f.name + ':' + f.items.map(x => x.id)), ['__proto__:4', 'Maps:2']); eq(S.sortShelf(m, null).fresh.length, 5);
});
test('only real picture data is shown', () => { assert(S.isSafePicture('data:image/jpeg;base64,AAAA')); for (const v of ['javascript:1', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,A" onerror="x', null, 'https://x/y.png']) assert(!S.isSafePicture(v)); });
test('pasted lists become tables', () => { eq(S.parseTable('1. One\n2) Two\r\n\n- Three\n7 copper\n  • Five'), ['One', 'Two', 'Three', '7 copper', 'Five']); eq(S.parseTable('x\n'.repeat(900)).length, 500); });
test('starter tables can be changed or removed', () => {
  const n = S.STARTER_TABLES.length; eq(S.allTables({}).length, n); eq(S.allTables({ 'start-names': { id: 'start-names', hidden: true } }).length, n - 1);
  const t = S.allTables({ 'start-names': { id: 'start-names', name: 'Mine', lines: ['x'] }, z: { id: 'z', name: 'Own', lines: ['y'] } }); eq(t.length, n + 1); eq(t[0].name, 'Own'); assert(t.some(x => x.name === 'Mine')); assert(S.STARTER_TABLES.every(x => x.lines.length >= 10));
});
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
