// Run: node tests/table-build.test.js
const assert = require('assert');
const path = require('path');
const T = require(path.join(__dirname, '..', 'table-rules.js'));
const B = require(path.join(__dirname, '..', 'table-build-rules.js'));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }
const map = (more = {}) => T.cleanMap({ w: 6, h: 5, ...more });
const mid = (x, z) => ({ x: x + .5, z: z + .5 });
const stroke = (m, what, pts, more = {}) => { const s = B.startStroke(m, { what, ...more }, pts[0]); return B.endStroke(pts.slice(1).reduce((now, p, i) => B.brush(now, s, pts[i], p), B.brush(m, s, pts[0], pts[0])), s); };
const all = (m, f) => { for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) f(x, z); };
const openDoors = m => T.cleanMap({ ...m, things: m.things.replace(/[dl]/g, 'o').replace(/8/g, '9'), tops: m.tops.replace(/[dl]/g, 'o'), sides: m.sides.replace(/[dl]/g, 'o') });
const walk = (m, x, z, size = 1) => T.reachable({ id: 'a', x, z, size }, 9999, m, [], B.mapBlocked(m));

// ── stored maps ──
test('a map from before the builder has nothing built on it', () => {
  const m = map(); assert.deepStrictEqual([m.floor, m.things, m.tops, m.sides], ['', '', '', '']);
});
test('layers are cleaned: wrong letters, wrong lengths and wrong types cannot get in', () => {
  const m = T.cleanMap({ w: 4, h: 4, floor: 'g<t/gggggggg', things: { a: 1 }, tops: 'w', sides: '..../....w' });
  assert.strictEqual(m.floor, 'g.t./gggg/..../....');
  assert.strictEqual(m.things, '');
  assert.strictEqual(m.tops, 'w.../..../..../..../....');
  assert.strictEqual(m.sides, '...../....w/...../.....');
});
test('a bigger or smaller board keeps what still fits', () => {
  const m = stroke(map(), 'wall', [mid(5, 4)]), big = T.cleanMap({ ...m, w: 8, h: 8 });
  assert.strictEqual(B.thingAt(big, 5, 4), 'wall');
  assert.strictEqual(T.cleanMap({ ...m, w: 4 }).things, '');
});

// ── brushes ──
test('a fast drag leaves no gaps', () => {
  const m = stroke(map(), 'wall', [mid(0, 1), mid(5, 1)]);
  all(m, (x, z) => assert.strictEqual(B.thingAt(m, x, z), z === 1 ? 'wall' : ''));
});
test('painting does not change the map it started from', () => {
  const m = map(), was = JSON.stringify(m); stroke(m, 'water', [mid(0, 0), mid(3, 3)]); assert.strictEqual(JSON.stringify(m), was);
});
test('the wide brush paints three by three and stops at the edge', () => {
  const m = stroke(map(), 'water', [mid(0, 0)], { wide: true }); let n = 0; all(m, (x, z) => { if (B.floorAt(m, x, z) === 'water') n++; }); assert.strictEqual(n, 4);
  const walls = stroke(map(), 'wall', [mid(2, 2)], { wide: true }); assert.strictEqual(walls.things.match(/w/g).length, 1, 'only ground is painted wide');
});
test('a stroke that leaves the board and comes back is fine', () => {
  const m = stroke(map(), 'wall', [mid(4, 2), mid(9, 2), mid(9, -3), mid(4, 0)]); assert.strictEqual(B.thingAt(m, 5, 2), 'wall');
});
test('solid things are not put on top of someone; a rug of ground is', () => {
  const avoid = new Set(['2,2']);
  assert.strictEqual(B.thingAt(stroke(map(), 'wall', [mid(1, 2), mid(3, 2)], { avoid }), 2, 2), '');
  assert.strictEqual(B.floorAt(stroke(map(), 'wood', [mid(2, 2)], { avoid }), 2, 2), 'wood');
});
test('thin walls follow the lines from corner to corner', () => {
  const m = stroke(map(), 'line', [{ x: 1.3, z: .95 }, { x: 3.9, z: 1.1 }, { x: 4.05, z: 2.9 }]);
  assert.strictEqual(m.tops.split('/')[1], '.www..'); assert.deepStrictEqual(m.sides.split('/').map(r => r[4]), ['.', 'w', 'w', '.', '.']);
  assert.strictEqual((m.tops + m.sides).match(/w/g).length, 5);
});
test('a thin wall dragged through the middle of squares stays on one line', () => {
  const wobble = [0, .1, -.08, .12, -.1, .06, -.12, .1].map((d, i) => ({ x: .5 + i * .65, z: 2.5 + d })), m = stroke(map(), 'line', wobble);
  assert.strictEqual(m.sides, ''); assert.strictEqual(m.tops.split('/').filter(r => r.includes('w')).length, 1); assert.ok(m.tops.includes('wwwww'));
});
test('a thin wall starts with the line that was lit up, whichever way it is dragged', () => {
  assert.strictEqual(stroke(map(), 'line', [{ x: 1.6, z: 2.05 }, { x: 2.5, z: 2 }, { x: 3.6, z: 2 }]).tops.split('/')[2], '.www..');
  assert.strictEqual(stroke(map(), 'line', [{ x: 3.4, z: 2.05 }, { x: 2.5, z: 2 }, { x: 1.4, z: 2 }]).tops.split('/')[2], '.www..');
  const down = stroke(map(), 'line', [{ x: 2.9, z: 1.05 }, { x: 3, z: 2 }, { x: 3, z: 3 }]); assert.strictEqual(down.tops, ''); assert.deepStrictEqual(down.sides.split('/').map(r => r[3]).join(''), '.ww..');
});
test('a press with the thin brush makes the nearest line, at the outer edge too', () => {
  assert.strictEqual(stroke(map(), 'line', [{ x: 2.5, z: 2.1 }]).tops.split('/')[2], '..w...');
  assert.strictEqual(stroke(map(), 'lineDoor', [{ x: 5.95, z: 2.5 }]).sides.split('/')[2], '......d');
});
test('rubbing out takes one layer at a time', () => {
  let m = stroke(stroke(map(), 'wood', [mid(0, 0), mid(4, 0)]), 'wall', [mid(1, 0)]);
  m = stroke(m, 'rub', [mid(1, 0), mid(3, 0)]); assert.strictEqual(B.thingAt(m, 1, 0), ''); assert.strictEqual(B.floorAt(m, 3, 0), 'wood');
  m = stroke(m, 'rub', [mid(1, 0), mid(3, 0)]); assert.strictEqual(B.floorAt(m, 0, 0), 'wood'); assert.strictEqual(B.floorAt(m, 2, 0), '');
});
test('rubbing along a thin wall takes the thin wall and leaves the ground', () => {
  let m = stroke(stroke(map(), 'wood', [mid(0, 1), mid(5, 1)]), 'line', [{ x: 0, z: 1 }, { x: 4, z: 1 }]);
  m = stroke(m, 'rub', [{ x: .5, z: 1.05 }, { x: 3.5, z: .95 }]); assert.strictEqual(m.tops, ''); assert.ok(m.floor.includes('oooooo'));
});
test('ready-made trees leave room for whoever stands there; walls stay', () => {
  const m = stroke(stroke(map(), 'tree', [mid(0, 0), mid(3, 0)]), 'wall', [mid(0, 2), mid(3, 2)]), c = B.clearUnder(m, new Set(['1,0', '1,2', '5,4']));
  assert.deepStrictEqual([B.thingAt(c, 1, 0), B.thingAt(c, 2, 0), B.thingAt(c, 1, 2)], ['', 'tree', 'wall']);
});
test('every thing has its own letter that can be stored', () => {
  for (const [list, layer] of [[B.BUILD_THINGS, 'things'], [B.BUILD_LINES, 'tops'], [B.BUILD_LINES, 'sides'], [B.BUILD_FLOORS, 'floor']]) { const l = Object.values(list); assert.strictEqual(new Set(l).size, l.length, layer); l.forEach(c => assert.ok(T.TABLE_LAYERS[layer].includes(c), layer + ' ' + c)); }
});
test('furniture turns when it is pressed again, backs onto walls by itself, and forgets its turn when it goes', () => {
  let m = stroke(stroke(map(), 'wall', [mid(1, 0)]), 'shelf', [mid(1, 1)]); assert.strictEqual(B.facing(m, 1, 1), 0);
  m = stroke(m, 'shelf', [mid(1, 1)]); assert.strictEqual(B.facing(m, 1, 1), 1); m = T.cleanMap(m); assert.strictEqual(B.facing(m, 1, 1), 1);
  for (let i = 0; i < 3; i++) m = stroke(m, 'shelf', [mid(1, 1)]); assert.strictEqual(B.facing(m, 1, 1), 0);
  m = stroke(stroke(stroke(m, 'shelf', [mid(1, 1)]), 'rub', [mid(1, 1)]), 'shelf', [mid(1, 1)]); assert.strictEqual(B.facing(m, 1, 1), 0);
  const left = stroke(stroke(map(), 'line', [{ x: 2, z: 2.5 }]), 'bed', [mid(2, 2)]); assert.strictEqual(B.facing(left, 2, 2), 1);
});
test('chairs look at the table beside them', () => {
  const m = stroke(stroke(map(), 'longTable', [mid(2, 2), mid(3, 2)]), 'chair', [mid(2, 1)]); assert.strictEqual(B.facing(m, 2, 1), 0); assert.strictEqual(B.facing(stroke(m, 'chair', [mid(3, 3)]), 3, 3), 2); assert.strictEqual(B.facing(stroke(m, 'chair', [mid(4, 2)]), 4, 2), 3);
});
test('windows, bars and fences stop people; an archway and a raised gate do not', () => {
  for (const what of ['lineWindow', 'lineBars', 'lineFence', 'lineGate', 'lineBrick']) assert.strictEqual(B.mapBlocked(stroke(map(), what, [{ x: 2, z: 2.5 }])).size, 1, what);
  const g = stroke(map(), 'lineGate', [{ x: 2, z: 2.5 }]), up = { layer: 'sides', x: 2, z: 2 }; assert.deepStrictEqual([B.doorState(g, up).open, B.doorState(B.pressDoor(g, up), up).open], [false, true]); assert.strictEqual(B.mapBlocked(B.pressDoor(g, { layer: 'sides', x: 2, z: 2 })).size, 0); assert.strictEqual(B.mapBlocked(stroke(map(), 'lineArch', [{ x: 2, z: 2.5 }])).size, 0);
});
test('doors: pressing opens and closes, and a locked one stays lockable', () => {
  const at = { layer: 'things', x: 2, z: 2 }; let m = stroke(map(), 'door', [mid(2, 2)]);
  const seen = []; for (let i = 0; i < 2; i++) { m = B.pressDoor(m, at); seen.push(B.doorState(m, at).open); } assert.deepStrictEqual(seen, [true, false]);
  m = stroke(m, 'locked', [mid(2, 2)]); assert.deepStrictEqual(B.doorState(m, at), { open: false, locked: true });
  m = B.pressDoor(B.pressDoor(m, at), at); assert.deepStrictEqual(B.doorState(m, at), { open: false, locked: true });
  assert.strictEqual(B.doorState(m, { layer: 'things', x: 0, z: 0 }), null); assert.strictEqual(B.pressDoor(m, { layer: 'things', x: 0, z: 0 }), m);
});

// ── rugs, rows and the newer things ──
test('a rug lies on the floor without replacing it, and is rubbed out before the floor', () => {
  let m = stroke(stroke(map(), 'wood', [mid(0, 0), mid(4, 0)]), 'rugBlue', [mid(1, 0), mid(3, 0)]);
  assert.deepStrictEqual([B.rugAt(m, 2, 0), B.floorAt(m, 2, 0), B.rugAt(T.cleanMap(m), 2, 0)], ['rugBlue', 'wood', 'rugBlue']);
  m = stroke(m, 'table', [mid(2, 0)]); assert.strictEqual(B.rugAt(m, 2, 0), 'rugBlue');
  m = stroke(m, 'rub', [mid(2, 0)]); assert.deepStrictEqual([B.thingAt(m, 2, 0), B.rugAt(m, 2, 0)], ['', 'rugBlue']);
  m = stroke(m, 'rub', [mid(1, 0), mid(4, 0)]); assert.deepStrictEqual([m.rugs, B.floorAt(m, 2, 0)], ['', 'wood']);
  assert.strictEqual(stroke(map(), 'rugRound', [mid(2, 2)], { wide: true }).rugs.match(/o/g).length, 9);
});
test('maps saved with the old rug floor still show it', () => assert.strictEqual(B.floorAt(map({ floor: 'rr' }), 1, 0), 'rug'));
test('every rug has its own letter that can be stored', () => { const l = Object.values(B.BUILD_RUGS); assert.strictEqual(new Set(l).size, l.length); l.forEach(c => assert.ok(T.TABLE_LAYERS.rugs.includes(c))); });
test('pews side by side make one row that looks at the altar', () => {
  const m = stroke(stroke(map(), 'altar', [mid(2, 0)]), 'pew', [mid(1, 3), mid(3, 3)]);
  assert.deepStrictEqual([1, 2, 3].map(x => B.facing(m, x, 3)), [2, 2, 2]);
  assert.deepStrictEqual([1, 2, 3].map(x => { const j = B.joinOf(m, x, 3); return [j.left, j.right]; }), [[true, false], [true, true], [false, true]], 'seen from behind');
  const down = stroke(stroke(map(), 'altar', [mid(5, 2)]), 'pew', [mid(1, 1), mid(1, 3)]); assert.deepStrictEqual([1, 2, 3].map(z => B.facing(down, 1, z)), [1, 1, 1]);
  assert.strictEqual(B.facing(stroke(map(), 'pew', [mid(2, 2)]), 2, 2), 0);
});
test('pressing a row turns all of it round; dragging on from it makes it longer, the same way round', () => {
  let m = stroke(map(), 'sofa', [mid(1, 2), mid(3, 2)]); assert.strictEqual(B.facing(m, 2, 2), 0);
  m = stroke(m, 'sofa', [mid(2, 2)]); assert.deepStrictEqual([1, 2, 3].map(x => B.facing(m, x, 2)), [2, 2, 2]);
  m = stroke(m, 'sofa', [mid(3, 2), mid(5, 2)]); assert.deepStrictEqual([1, 2, 3, 4, 5].map(x => B.facing(m, x, 2)), [2, 2, 2, 2, 2]);
  m = stroke(m, 'sofa', [mid(2, 2)]); assert.deepStrictEqual([1, 5].map(x => B.facing(m, x, 2)), [0, 0]);
});
test('a row turned one way takes the other way when it grows round a corner', () => {
  let m = stroke(map(), 'pew', [mid(2, 1)]); m = stroke(m, 'pew', [mid(2, 1)]); assert.strictEqual(B.facing(m, 2, 1), 1);
  m = stroke(m, 'pew', [mid(3, 1)]); assert.strictEqual(B.facing(m, 2, 1) % 2, 0); assert.strictEqual(B.facing(m, 2, 1), B.facing(m, 3, 1));
});
test('fountains, stalls and cages stop people; pews, beds, portals and boats do not', () => {
  const stops = what => B.mapBlocked(stroke(map(), what, [mid(2, 2)])).has('2,2');
  for (const t of ['fountain', 'bell', 'mirror', 'stove', 'wineRack', 'stall', 'cage', 'crane', 'dummy']) assert.ok(stops(t), t);
  for (const t of ['pew', 'doubleBed', 'portal', 'boat', 'magicCircle', 'trapdoor', 'roses', 'web', 'lampPost']) assert.ok(!stops(t), t);
  assert.strictEqual(B.clearUnder(stroke(map(), 'fountain', [mid(2, 2)]), new Set(['2,2'])).things, '');
});

// ── what stops people ──
test('walls, closed doors and trees stop people; open doors, tables and fires do not', () => {
  const stops = what => B.mapBlocked(stroke(map(), what, [mid(2, 2)])).has('2,2');
  assert.deepStrictEqual(['wall', 'door', 'locked', 'tree', 'rock', 'pillar', 'shelf'].map(stops), Array(7).fill(true));
  assert.deepStrictEqual(['table', 'chest', 'barrel', 'bed', 'stairs', 'torch', 'fire'].map(stops), Array(7).fill(false));
  assert.ok(!B.mapBlocked(openDoors(stroke(map(), 'door', [mid(2, 2)]))).size);
});
test('a thin wall across the board stops everyone until its door is open', () => {
  let m = stroke(map(), 'line', [{ x: 3, z: 0 }, { x: 3, z: 5 }]);
  assert.ok(!walk(m, 0, 0).has('3,0')); assert.strictEqual(walk(m, 0, 0).size, 15);
  m = stroke(m, 'lineDoor', [{ x: 3.02, z: 2.5 }]); assert.strictEqual(walk(m, 0, 0).size, 15);
  const open = walk(openDoors(m), 0, 0); assert.strictEqual(open.size, 30); assert.strictEqual(walk(openDoors(m), 0, 0, 2).has('3,0'), false, 'a large creature does not fit through');
});
test('nobody slips diagonally round the end of a thin wall', () => {
  const m = stroke(map(), 'line', [{ x: 3, z: 0 }, { x: 3, z: 2 }]), to = T.reachable({ id: 'a', x: 2, z: 1, size: 1 }, 5, m, [], B.mapBlocked(m));
  assert.ok(!to.has('3,2')); assert.ok(to.has('2,2'));
});
test('a big creature cannot stand across a thin wall', () => {
  const m = stroke(map(), 'line', [{ x: 3, z: 0 }, { x: 3, z: 5 }]), big = { id: 'a', size: 2 };
  assert.ok(!T.fitsAt(big, 2, 1, m, [], B.mapBlocked(m))); assert.ok(T.fitsAt(big, 1, 1, m, [], B.mapBlocked(m)));
});
test('in solid rock only what has been dug out can be walked on', () => {
  const m = stroke(map({ ground: 'rock' }), 'stone', [mid(1, 1), mid(3, 1)]); assert.strictEqual(walk(m, 1, 1).size, 3);
});

// ── ready-made maps ──
test('every random dungeon can be walked from end to end, at any size', () => {
  let rooms = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const w = 4 + seed * 7 % 37, h = 4 + seed * 11 % 37, d = B.readyMap('dungeon', w, h, seed), m = T.cleanMap(d);
    assert.deepStrictEqual([d.floor, d.things], [m.floor, m.things], 'already clean');
    const blocked = B.mapBlocked(openDoors(m)), floor = []; all(m, (x, z) => { if (B.floorAt(m, x, z)) { floor.push([x, z]); assert.ok(x && z && x < w - 1 && z < h - 1, 'walls all round'); } });
    const free = floor.filter(s => !blocked.has(s.join())); assert.ok(free.length >= 4, `seed ${seed}: nothing to stand on`);
    assert.strictEqual(walk(openDoors(m), ...free[0]).size, free.length, `seed ${seed} (${w} by ${h}) has a closed-off part`);
    rooms += (m.things.match(/d/g) || []).length;
  }
  assert.ok(rooms > 1500, 'dungeons have doors: ' + rooms);
});
test('the same seed gives the same dungeon, another seed another', () => {
  assert.deepStrictEqual(B.readyMap('dungeon', 30, 22, 5), B.readyMap('dungeon', 30, 22, 5)); assert.notDeepStrictEqual(B.readyMap('dungeon', 30, 22, 5), B.readyMap('dungeon', 30, 22, 6));
});
test('a dungeon door always stands in a wall', () => {
  for (let seed = 1; seed < 80; seed++) {
    const m = T.cleanMap(B.readyMap('dungeon', 30, 22, seed)), W = (x, z) => B.thingAt(m, x, z) === 'wall';
    all(m, (x, z) => { if (B.thingAt(m, x, z) === 'door') assert.ok(W(x - 1, z) && W(x + 1, z) || W(x, z - 1) && W(x, z + 1), `seed ${seed} ${x},${z}`); });
  }
});
test('forest and tavern work at any size, and the tavern can be walked through', () => {
  for (let w = 4; w <= 40; w++) for (const h of [4, 7, 9, 11, 16, 40]) for (const kind of ['forest', 'tavern', 'empty']) {
    const d = B.readyMap(kind, w, h, w * h), m = T.cleanMap(d); for (const k of ['floor', 'things', 'tops', 'sides']) assert.strictEqual(d[k], m[k], `${kind} ${w} by ${h}`);
    if (kind !== 'tavern') continue;
    const blocked = B.mapBlocked(openDoors(m)), floor = []; all(m, (x, z) => { if (B.floorAt(m, x, z) === 'wood' && !blocked.has(x + ',' + z)) floor.push(x + ',' + z); });
    if (floor.length) { const to = walk(openDoors(m), ...floor[0].split(',').map(Number)); assert.ok(floor.every(k => to.has(k)), `tavern ${w} by ${h}`); }
  }
});
test('the path and stream of the forest stay clear of trees', () => {
  const m = T.cleanMap(B.readyMap('forest', 22, 16, 3)); assert.ok((m.things.match(/t/g) || []).length > 20);
  for (let x = 0; x < 22; x++) assert.strictEqual(B.thingAt(m, x, Math.floor(B.forestPath(x + .5, 16))), '');
});

console.log(`\n${passed} passed`);
