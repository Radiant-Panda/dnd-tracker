// Run: node tests/table-play.test.js
const assert = require('assert');
const path = require('path');
const P = require(path.join(__dirname, '..', 'table-play-rules.js'));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

const fern = rowMark('pc1'), owl = rowMark('comp1'), moss = rowMark('pc2');
const people = [
  { id: 'pc-pc1', name: 'Fern', party: true, fight: true, hp: 7, maxHP: 28, speed: 30 },
  { id: 'cb1', name: 'Dire Wolf', fight: true, hp: 17, maxHP: 37, speed: 50, ac: 14, statBlock: { cr: 1 } },
  { id: 'pc-pc2', name: 'Moss', party: true, fight: true, hp: 20, maxHP: 20, speed: 25 },
  { id: 'co-comp1', name: 'Owl', party: true, fight: false, hp: 1, maxHP: 1, speed: 5 },
];
const places = () => ({ 'pc-pc1': { x: 2, z: 2, size: 1, used: 10, turn: '1:a' }, cb1: { x: 6, z: 2, size: 2, used: 20, turn: '1:a' }, 'pc-pc2': { x: 2, z: 5, size: 1 }, 'co-comp1': { x: 3, z: 3, size: 1 } });
const blank = () => cleanMap({ name: 'The Ambush at Dawn', w: 12, h: 10, ground: 'grass' });
const make = (more = {}) => P.playersBoard({ map: blank(), people, places: places(), free: false, turn: '1:a', now: 'pc-pc1', ...more });
const mine = new Set([fern, owl]);
const ask = more => ({ kind: 'move', charId: 'pc1', turn: '1:a', piece: fern, x: 5, z: 2, dash: false, ...more });

test('the board tells players no stats, no map name and no ids', () => {
  const b = make(), text = JSON.stringify(b), wolf = b.people[1];
  for (const secret of ['Ambush', 'pc1', 'comp1', '"ac"', 'statBlock', '37', 'speed":50']) assert.ok(!text.includes(secret), secret);
  assert.deepStrictEqual(wolf, { id: 'cb1', name: 'Dire Wolf', fight: true, down: false, pic: '', part: .5 });
  assert.ok(!('used' in b.pieces[1]));
  assert.strictEqual(b.people[0].part, .25); assert.strictEqual(b.pieces[0].used, 10);
});
test('people who neither fight nor stand on the map are left out, and doubles count once', () => {
  const b = make({ people: [...people, people[0], { id: 'pc-x', name: 'Away', party: true }] });
  assert.strictEqual(b.people.length, 4);
});
test('feet used in an earlier turn are forgotten', () => assert.ok(!('used' in make({ turn: '2:a' }).pieces[0])));
test('a board survives cleaning, and a hostile one is made harmless', () => {
  const b = make({ done: [{ id: 'q1', no: 'Locked' }] }), c = P.cleanBoard(JSON.parse(JSON.stringify(b)));
  assert.strictEqual(c.people.length, 4); assert.strictEqual(c.pieces[0].used, 10); assert.strictEqual(c.now, fern); assert.deepStrictEqual(c.done, [{ id: 'q1', no: 'Locked' }]);
  assert.strictEqual(P.cleanBoard({ on: false }), null); assert.strictEqual(P.cleanBoard(null), null);
  const bad = P.cleanBoard({ on: true, people: [{ id: '"><img>' }, { id: 'ok', name: 5, part: 9 }], pieces: [{ id: 'ghost', x: 1, z: 1 }, { id: 'ok', x: 999, z: -4, size: 99 }], turn: '<b>' });
  assert.deepStrictEqual(bad.people.map(p => p.id), ['ok']); assert.strictEqual(bad.people[0].part, 1); assert.strictEqual(bad.pieces.length, 1); assert.strictEqual(bad.turn, '');
});
test('asks are cleaned', () => {
  assert.deepStrictEqual(P.cleanAsk({ ...ask(), extra: 1 }), ask());
  assert.strictEqual(P.cleanAsk({ ...ask(), x: 1.5 }), null); assert.strictEqual(P.cleanAsk({ ...ask(), piece: 'a b' }), null); assert.strictEqual(P.cleanAsk({ ...ask(), charId: '' }), null);
  assert.strictEqual(P.cleanAsk({ kind: 'door', charId: 'pc1', layer: 'floor', x: 1, z: 1 }), null); assert.strictEqual(P.cleanAsk({ kind: 'win', charId: 'pc1', x: 1, z: 1 }), null);
  assert.deepStrictEqual(P.cleanAsk({ kind: 'undo', charId: 'pc1' }), { kind: 'undo', charId: 'pc1', turn: '' });
});
test('you move your own pieces on your turn', () => {
  const b = make(); assert.ok(P.mayMove(b, fern, mine)); assert.ok(!P.mayMove(b, 'cb1', mine)); assert.ok(!P.mayMove(b, moss, mine)); assert.ok(!P.mayMove(b, moss, new Set([moss])));
});
test("a companion outside the turn order moves on its owner's turn", () => {
  assert.ok(P.mayMove(make(), owl, mine)); assert.ok(!P.mayMove(make({ now: 'cb1' }), owl, mine));
  const own = people.map(p => p.name === 'Owl' ? { ...p, fight: true } : p); assert.ok(!P.mayMove(make({ people: own }), owl, mine));
});
test('a move costs feet and stops at the speed; Dash doubles it', () => {
  assert.deepStrictEqual(P.answerAsk(make(), ask(), mine), { move: { id: fern, x: 5, z: 2, cost: 15 } });
  assert.ok(P.answerAsk(make(), ask({ x: 2, z: 7 }), mine).no); assert.strictEqual(P.answerAsk(make(), ask({ x: 2, z: 7, dash: true }), mine).move.cost, 25);
});
test("someone else's piece, a taken square and an old turn are refused", () => {
  assert.match(P.answerAsk(make(), ask({ piece: moss }), mine).no, /your piece/); assert.ok(P.answerAsk(make(), ask({ x: 6 }), mine).no);
  assert.match(P.answerAsk(make({ turn: '1:b', now: 'cb1' }), ask(), mine).no, /moved on/); assert.match(P.answerAsk(make({ now: 'cb1' }), ask(), mine).no, /your turn/);
});
// A wall right across the board at x = 4, with a door at z = 2
const walled = letter => ({ ...blank(), things: Array.from({ length: 10 }, (_, z) => '....' + (z === 2 ? letter : 'w') + '.......').join('/') });
test('free movement has no limit, but a player still needs a way through', () => {
  const go = (map, x = 11) => P.answerAsk(make({ map, free: true }), ask({ x, z: 9, turn: 'old' }), mine);
  assert.deepStrictEqual(go(blank()), { move: { id: fern, x: 11, z: 9, cost: 0 } }); assert.ok(go(walled('d')).no); assert.ok(go(walled('o')).move);
});
test('with free movement you can walk past a friend but not stop on them', () => {
  const p = places(); p['co-comp1'] = { x: 4, z: 2, size: 1 }; const b = make({ map: walled('o'), places: p, free: true });
  assert.ok(P.answerAsk(b, ask({ x: 9, z: 9 }), mine).move); assert.ok(P.answerAsk(b, ask({ x: 4, z: 2 }), mine).no);
});
test('doors open when you stand beside them and they are not locked', () => {
  const door = { kind: 'door', charId: 'pc1', turn: '1:a', layer: 'things', x: 4, z: 2 }, by = (letter, x = 3, more) => { const p = places(); p['pc-pc1'].x = x; p['co-comp1'] = { x: 0, z: 9, size: 1 }; return P.answerAsk(make({ map: walled(letter), places: p, ...more }), door, mine); };
  assert.strictEqual(builtAt(by('d').door, 'things', 4, 2), 'o'); assert.strictEqual(builtAt(by('o').door, 'things', 4, 2), 'd');
  assert.match(by('d', 2).no, /next to/); assert.match(by('l').no, /locked/); assert.match(by('o', 4).no, /doorway/); assert.match(by('w').no, /no door/); assert.match(by('d', 3, { now: 'cb1' }).no, /turn/);
});
test('a thin door is reached from the squares on either side', () => {
  const sides = Array.from({ length: 10 }, (_, z) => '....' + (z === 2 ? 'd' : 'w') + '........').join('/'), at = { layer: 'sides', x: 4, z: 2 };
  const by = x => { const p = places(); p['pc-pc1'].x = x; p['co-comp1'] = { x: 0, z: 9, size: 1 }; return P.doorRefusal(make({ map: { ...blank(), sides }, places: p }), at, mine); };
  assert.deepStrictEqual([by(3), by(4)], ['', '']); assert.ok(by(2)); assert.ok(by(5));
});
console.log(`\n${passed} passed`);
