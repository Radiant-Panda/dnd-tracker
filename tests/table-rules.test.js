// Run: node tests/table-rules.test.js
const assert = require('assert');
const path = require('path');
const T = require(path.join(__dirname, '..', 'table-rules.js'));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }
const board = { w: 10, h: 10 }, none = new Set();
const p = { id: 'a', x: 5, z: 5, size: 1 };
const wall = (...keys) => new Set(keys);

// ── size and speed ──
test('size words become squares along a side', () => {
  assert.deepStrictEqual(['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan', 'Medium or Small', '', undefined].map(T.pieceSize), [1, 1, 1, 2, 3, 4, 1, 1, 1]);
});
test('walking speed is read from text, objects and numbers', () => {
  assert.deepStrictEqual(['30 ft., fly 60 ft.', 'walk 40, swim 30', { walk: 50 }, { walk: { number: 25 } }, 35, '', 'fly 60 ft.'].map(T.walkSpeed), [30, 40, 50, 25, 35, 30, 0]);
});
test('walking speed: nothing given is 30, an explicit 0 stays 0', () => {
  assert.deepStrictEqual([undefined, null, 0, '0 ft., fly 50 ft. (hover)', { fly: 60 }, 'Walk 30 ft.', 'varies'].map(T.walkSpeed), [30, 30, 0, 0, 0, 30, 30]);
});

// ── squares and fitting ──
test('a piece covers size by size squares', () => {
  assert.strictEqual(T.squareKey(3, 4), '3,4');
  assert.deepStrictEqual(T.pieceSquares({ x: 1, z: 2, size: 2 }), [[1, 2], [2, 2], [1, 3], [2, 3]]);
});
test('a piece fits only on the board, off walls and off others', () => {
  assert.ok(T.fitsAt(p, 2, 2, board, [], none));
  assert.ok(!T.fitsAt({ ...p, size: 2 }, 9, 9, board, [], none));
  assert.ok(!T.fitsAt(p, -1, 2, board, [], none));
  assert.ok(!T.fitsAt({ ...p, size: 2 }, 1, 1, board, [], wall('2,2')));
  assert.ok(!T.fitsAt(p, 2, 2, board, [{ id: 'b', x: 1, z: 1, size: 2 }], none));
});
test('a fallen body does not block, and neither does the piece itself', () => {
  assert.ok(T.fitsAt(p, 2, 2, board, [{ id: 'b', x: 2, z: 2, size: 1, down: true }], none));
  assert.ok(T.fitsAt({ ...p, size: 2 }, 5, 6, board, [{ ...p, size: 2 }], none));
});

// ── moving ──
test('diagonals cost 5 ft', () => {
  const r = T.reachable(p, 10, board, [], none);
  assert.strictEqual(r.get('5,5').feet, 0);
  assert.strictEqual(r.get('7,7').feet, 10);
  assert.ok(!r.has('8,5'));
  assert.strictEqual(r.size, 25);
});
test('a walled-in piece goes nowhere', () => {
  assert.strictEqual(T.reachable(p, 30, board, [], wall('4,4', '4,5', '4,6', '5,4', '5,6', '6,4', '6,5', '6,6')).size, 1);
});
test('a diagonal step cannot cut the corner of a wall', () => {
  const r = T.reachable(p, 5, board, [], wall('6,5'));
  assert.ok(!r.has('6,6') && !r.has('6,4') && r.has('4,4'));
});
test('a wall is walked around, and the distance counts the detour', () => {
  const r = T.reachable(p, 60, board, [], wall(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(z => '6,' + z)));
  assert.strictEqual(r.get('7,5').feet, 50); // 4 down, 2 across, 4 up
});
test('a big piece needs a gap as wide as itself', () => {
  const big = { id: 'a', x: 0, z: 0, size: 2 }, col = [0, 1, 2, 3, 4, 6, 7, 8, 9].map(z => '4,' + z);
  assert.ok(!T.reachable(big, 200, board, [], wall(...col)).has('5,5'));
  assert.ok(T.reachable({ ...big, size: 1 }, 200, board, [], wall(...col)).has('5,5'));
});
test('the path runs square by square from the start', () => {
  const r = T.reachable(p, 10, board, [], none);
  assert.deepStrictEqual(T.pathTo(r, '7,7'), [[5, 5], [6, 6], [7, 7]]);
  assert.deepStrictEqual(T.pathTo(r, '0,0'), []);
});

// ── placing ──
test('placing takes the square asked for, or the nearest free one', () => {
  assert.deepStrictEqual(T.placeNear(p, 3, 3, board, [], none), [3, 3]);
  const [x, z] = T.placeNear(p, 3, 3, board, [{ id: 'b', x: 3, z: 3, size: 1 }], none);
  assert.strictEqual(Math.abs(x - 3) + Math.abs(z - 3), 1);
  assert.deepStrictEqual(T.placeNear({ ...p, size: 2 }, 99, 99, board, [], none), [8, 8]);
});
test('placing finds the last free square, and gives null on a full board', () => {
  const all = []; for (let x = 0; x < 10; x++) for (let z = 0; z < 10; z++) all.push(x + ',' + z);
  assert.deepStrictEqual(T.placeNear(p, 0, 0, board, [], new Set(all.filter(k => k !== '9,9'))), [9, 9]);
  assert.strictEqual(T.placeNear(p, 0, 0, board, [], new Set(all)), null);
});

// ── cleaning stored data ──
test('a map is forced inside its limits', () => {
  const m = T.cleanMap({ w: 999, h: 'x', ground: 'evil', name: 'a'.repeat(500) });
  assert.deepStrictEqual([m.w, m.h, m.ground, m.name.length], [40, 16, 'grass', 80]);
});
test('a map from nothing is a usable default', () => {
  for (const raw of [null, undefined, {}, 'x', []]) {
    const m = T.cleanMap(raw);
    assert.deepStrictEqual([m.w, m.h, m.ground, m.name], [22, 16, 'grass', 'New map']);
  }
});
test('a picture map keeps its picture and small nudges only', () => {
  const m = T.cleanMap({ ground: 'picture', picture: 'pic_1', nudgeX: 0.25, nudgeZ: -9, w: 3 });
  assert.deepStrictEqual([m.ground, m.picture, m.nudgeX, m.nudgeZ, m.w], ['picture', 'pic_1', 0.25, -0.5, 4]);
  assert.strictEqual(T.cleanMap({ picture: '"><img>' }).picture, '');
});
test('a piece is forced onto the board', () => {
  assert.deepStrictEqual(T.cleanPiece({ id: 'a', x: -3, z: 1e9, size: 9 }, board), { id: 'a', x: 0, z: 6, size: 4 });
  assert.deepStrictEqual(T.cleanPiece({ id: 'a', x: 2.4, z: NaN, size: 'big', hp: 7, name: 'Strahd' }, board), { id: 'a', x: 2, z: 0, size: 1 });
});
test('a piece keeps the feet it used this turn, when they make sense', () => {
  assert.deepStrictEqual(T.cleanPiece({ id: 'a', x: 1, z: 1, size: 1, used: 15, turn: '2:cb_9' }, board), { id: 'a', x: 1, z: 1, size: 1, used: 15, turn: '2:cb_9' });
  assert.deepStrictEqual(T.cleanPiece({ id: 'a', x: 1, z: 1, size: 1, used: -5, turn: '<b>' }, board), { id: 'a', x: 1, z: 1, size: 1 });
});
test('a piece without a safe id is refused', () => {
  for (const raw of [null, {}, { id: '' }, { id: "a');alert(1)" }, { id: {} }]) assert.strictEqual(T.cleanPiece(raw, board), null);
});

test('a shown picture is as big as it can be, whole, and at most 2.5 times its size', () => {
  assert.deepStrictEqual(T.fitPicture(1700, 1117, 1372, 600), { w: 913, h: 600 });
  assert.deepStrictEqual(T.fitPicture(850, 2513, 1372, 680), { w: 230, h: 680 });
  assert.deepStrictEqual(T.fitPicture(100, 100, 1000, 1000), { w: 250, h: 250 });
});
test('what is showing is cleaned before anyone sees it', () => {
  const pic = 'data:image/png;base64,AAAA';
  assert.strictEqual(T.cleanShown({ on: true, title: 'x', data: 'https://evil.example/a.png', w: 5, h: 5 }), null);
  assert.strictEqual(T.cleanShown({ on: false, data: pic, w: 5, h: 5 }), null);
  assert.deepStrictEqual(T.cleanShown({ on: true, id: 's1', title: ' The gate ', data: pic, w: 5, h: 7, fill: 1, extra: 2 }), { on: true, id: 's1', title: 'The gate', fill: true, data: pic, w: 5, h: 7 });
  const many = [1, 2, 3, 4, 5].map(n => ({ id: 'p' + n, name: 'N' + n, pic, card: 0 }));
  assert.strictEqual(T.cleanStage({ people: many }).people.length, 4);
  assert.deepStrictEqual(T.cleanStage({ people: [{ id: '"><b', name: 'x', pic }, { id: 'a', name: 5, pic: 'javascript:1' }, { id: 'b', name: 'B', pic, card: true }] }).people, [{ id: 'b', name: 'B', pic, card: true }]);
  assert.deepStrictEqual(T.cleanStage(null), { people: [] });
  assert.deepStrictEqual(T.cleanWords({ speaker: 'a', words: 'x'.repeat(900) }), { speaker: 'a', words: 'x'.repeat(240) });
  assert.deepStrictEqual(T.cleanWords(null), { speaker: '', words: '' });
});
test('bringing people on and sending them off', () => {
  const on = (s, id) => T.stagePress(s, { id, name: id, pic: 'p', card: false });
  let s = { people: [], speaker: '' };
  s = on(s, 'a'); s = on(s, 'b'); assert.deepStrictEqual([s.people.map(p => p.id).join(), s.speaker], ['a,b', 'b']);
  s = on(s, 'a'); assert.deepStrictEqual([s.people.map(p => p.id).join(), s.speaker], ['a,b', 'a']);
  s = on(s, 'c'); s = on(s, 'd'); s = on(s, 'a'); s = on(s, 'e');
  assert.deepStrictEqual([s.people.map(p => p.id).join(), s.speaker], ['a,c,d,e', 'e']); // b stood there longest without speaking now
  s = on(s, 'e'); assert.deepStrictEqual([s.people.map(p => p.id).join(), s.speaker], ['a,c,d', 'd']);
  s = on(on(on(s, 'd'), 'c'), 'a'); assert.deepStrictEqual(s, { people: [], speaker: '' });
});
test('a picture keeps its shape on the board, within the limits', () => {
  assert.deepStrictEqual(T.pictureBoard(20, 4000, 3000), { w: 20, h: 15 });
  assert.deepStrictEqual(T.pictureBoard(40, 1000, 2000), { w: 20, h: 40 });
  assert.deepStrictEqual(T.pictureBoard(1, 1000, 1000), { w: 4, h: 4 });
  assert.deepStrictEqual(T.pictureBoard(30, 5000, 100), { w: 30, h: 4 });
  assert.deepStrictEqual(T.pictureBoard(NaN, 0, 0), { w: 22, h: 22 });
});
const PNG = 'data:image/png;base64,AAAA';
// ── lining a picture up ──
test('a box over squares in the picture fits the grid to them, whatever the margin', () => {
  // The picture is 1000 by 800: squares of 40, the first line 25 from the left and 10 from the top
  for (const across of [22, 17.3, 31]) for (const [nx, nz] of [[0, 0], [.3, -.45]]) {
    const old = 1000 / across, on = (px, py) => [px / old + nx, py / old + nz], [x0, z0] = on(25 + 40 * 3, 10 + 40 * 2), [x1, z1] = on(25 + 40 * 8, 10 + 40 * 6);
    const m = T.lineUp({ w: Math.round(across), h: 18, across, nudgeX: nx, nudgeZ: nz }, { w: 1000, h: 800 }, { x0: x1, z0, x1: x0, z1 }, 5);
    assert.ok(Math.abs(m.across - 25) < 1e-9, 'size ' + m.across);
    for (const [px, axis] of [[25, 'nudgeX'], [10, 'nudgeZ']]) { const line = px / 40 + m[axis]; assert.ok(Math.abs(line - Math.round(line)) < 1e-9, axis); assert.ok(Math.abs(m[axis]) <= .5); }
    assert.deepStrictEqual([m.w, m.h], [Math.round(25 + m.nudgeX), Math.round(20 + m.nudgeZ)]);
  }
});
test('a shaky box still lands close, and the longer the box the closer', () => {
  const m = T.lineUp({ w: 22, h: 16, nudgeX: 0, nudgeZ: 0 }, { w: 2200, h: 1600 }, { x0: 2.05, z0: 3.04, x1: 12.02, z1: 10.95 }, 10);
  assert.ok(Math.abs(m.across - 22) < .15 && Math.abs(m.nudgeX) < .1 && Math.abs(m.nudgeZ) < .1, JSON.stringify(m));
});
test('a box that cannot be right is refused', () => {
  const at = { w: 22, h: 16, nudgeX: 0, nudgeZ: 0 }, pic = { w: 1100, h: 800 };
  assert.strictEqual(T.lineUp(at, pic, { x0: 1, z0: 1, x1: 2, z1: 2 }, 9), null, 'more than 40 squares');
  assert.strictEqual(T.lineUp(at, pic, { x0: 0, z0: 0, x1: 20, z1: 15 }, 1), null, 'fewer than 4');
  assert.strictEqual(T.lineUp(at, pic, { x0: 1, z0: 1, x1: 1.05, z1: 4 }, 1), null, 'no width');
  assert.strictEqual(T.lineUp(at, pic, { x0: 1, z0: 1, x1: 4, z1: 4 }, NaN), null);
});
test('a map keeps the size of its picture in parts of a square; other maps have none', () => {
  assert.strictEqual(T.cleanMap({ ground: 'picture', across: 24.37 }).across, 24.37);
  assert.ok(!('across' in T.cleanMap({ ground: 'picture', across: 'x' }))); assert.ok(!('across' in T.cleanMap({ ground: 'grass', across: 20 })));
  assert.deepStrictEqual(T.pictureFit(24.4, 0, 0, 1000, 500), { across: 24.4, nudgeX: 0, nudgeZ: 0, w: 24, h: 12 });
  assert.deepStrictEqual(T.pictureFit(40, 0, 0, 1000, 2000), { across: 20, nudgeX: 0, nudgeZ: 0, w: 20, h: 40 });
});

test('a picture record holds an embedded picture and nothing else', () => {
  assert.deepStrictEqual(T.cleanPicture({ name: 'Inn', data: PNG, w: 40, h: 30.4, cutOut: 1, evil: 'x' }), { name: 'Inn', data: PNG, w: 40, h: 30, cutOut: true });
  for (const data of ['https://tracker.example/a.png', 'data:image/svg+xml;base64,AAAA', PNG + '"onload=x', '', undefined, 'data:image/png;base64,' + 'A'.repeat(950000)]) assert.strictEqual(T.cleanPicture({ data, w: 1, h: 1 }), null);
  assert.strictEqual(T.cleanPicture(null), null);
});
test('a scene points at its picture and keeps a small preview', () => {
  assert.deepStrictEqual(T.cleanScene({ title: ' The Inn ', picture: 'p1', thumb: PNG, fill: true, junk: 1 }), { title: 'The Inn', picture: 'p1', thumb: PNG, fill: true });
  assert.deepStrictEqual(T.cleanScene({ picture: 'p1', thumb: 'javascript:x' }), { title: '', picture: 'p1', thumb: '', fill: false });
  assert.strictEqual(T.cleanScene({ title: 'No picture' }), null);
});

console.log(`\n${passed} passed`);
