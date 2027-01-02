// Unit tests for joining two people's changes. Run: node tests/sync-rules.test.js
const assert = require('assert');
const { mergeChanges } = require('../sync-rules.js');
let passed = 0, failed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message); } };
test('each side keeps what only it changed', () => assert.deepStrictEqual(mergeChanges({ a: 1, b: 1, c: 1 }, { a: 2, b: 1, c: 1 }, { a: 1, b: 3, c: 1 }), { a: 2, b: 3, c: 1 }));
test('…also inside', () => assert.deepStrictEqual(mergeChanges({ c: { hp: 9, ac: 1 } }, { c: { hp: 9, ac: 2 } }, { c: { hp: 4, ac: 1 } }), { c: { hp: 4, ac: 2 } }));
test('the same thing changed twice: mine', () => assert.deepStrictEqual(mergeChanges({ a: 1 }, { a: 2 }, { a: 3 }), { a: 2 }));
test('lists are one thing', () => assert.deepStrictEqual(mergeChanges({ l: [1] }, { l: [1, 2] }, { l: [1, 3] }), { l: [1, 2] }));
test('added and removed fields', () => { assert.deepStrictEqual(mergeChanges({ x: 1, y: 1 }, { y: 1, m: 1 }, { x: 1, y: 1, t: 1 }), { y: 1, t: 1, m: 1 }); assert.deepStrictEqual(mergeChanges({ x: 1 }, { x: 1 }, {}), {}); });
test('no earlier copy: both, mine first', () => assert.deepStrictEqual(mergeChanges(undefined, { a: 1, o: { x: 1 } }, { a: 2, b: 2, o: { y: 1 } }), { a: 1, b: 2, o: { y: 1, x: 1 } }));
test('empty values are real changes', () => assert.deepStrictEqual(mergeChanges({ a: 'x', n: 5 }, { a: '', n: null }, { a: 'x', n: 5 }), { a: '', n: null }));
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
