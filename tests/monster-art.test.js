// Run: node tests/monster-art.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8'));
const art = read('monster-art.json'), index = read('monsters-index.json');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

test('every monster in the app has a picture, and nothing else is listed', () => {
  assert.deepStrictEqual(Object.keys(art).sort(), index.map(m => m.name + '|' + m.book).sort());
});
test('an illustration added on top of a copied entry wins', () => {
  assert.strictEqual(art['Dire Wolf|XMM'], 'bestiary/XMM/Dire Wolf');
});
test('a scene shared by many animals is not used for one of them', () => {
  assert.strictEqual(art['Killer Whale|XMM'], 'bestiary/tokens/XMM/Killer Whale');
  assert.deepStrictEqual(Object.values(art).filter(p => /\/Animals/.test(p)), []);
});
test('token names lose their accents, as the picture files do', () => {
  const paths = Object.values(art).filter(p => p.startsWith('bestiary/tokens/'));
  assert.ok(paths.length > 0);
  assert.ok(paths.every(p => /^[ -~]+$/.test(p) && !p.includes('"')));
});
test('at least 795 are full illustrations', () => {
  const n = Object.values(art).filter(p => !p.startsWith('bestiary/tokens/')).length;
  assert.ok(n >= 795, String(n));
});
test('paths stay inside the picture collection', () => {
  const bad = Object.values(art).filter(p => p.includes('..') || /^(http|\/)/.test(p) || p.endsWith('.webp'));
  assert.deepStrictEqual(bad, []);
});

console.log(`\n${passed} passed`);
