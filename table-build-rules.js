// ── Tabletop Building Rules ──────────────────────────────────────────────────
// Pure logic (no DOM) for building maps: what a drag of the brush does, doors, what stops people, and ready-made maps.
// A map keeps four layers of letters (cleanMap in table-rules.js): the floor and the things on it, one letter a square,
// and thin walls along the lines: tops (the line above a square) and sides (the line to its left).
// Nothing here changes the map it is given: every function returns a new one, or the same one when nothing changed.

if (typeof module !== 'undefined') Object.assign(globalThis, require('./table-rules.js'));

const BUILD_FLOORS = { grass: 'g', path: 'p', water: 'w', sand: 's', stone: 't', wood: 'o' };
// doorOpen and lockedOpen are the same two doors standing open
const BUILD_THINGS = { wall: 'w', door: 'd', locked: 'l', doorOpen: 'o', lockedOpen: 'u', tree: 't', rock: 'r', pillar: 'p', table: 'b', chest: 'c', barrel: 'k', shelf: 's', bed: 'e', stairs: 'a', torch: 'h', fire: 'f' };
const BUILD_LINES = { line: 'w', lineDoor: 'd', lineLocked: 'l' };
const _TB_SOLID = 'wdltrps', _TB_PRESSED = { d: 'o', o: 'd', l: 'u', u: 'l' };
const _tbName = list => Object.fromEntries(Object.entries(list).map(([name, letter]) => [letter, name]));
const _TB_FLOOR_OF = _tbName(BUILD_FLOORS), _TB_THING_OF = _tbName(BUILD_THINGS);

// ── Reading and writing ──
function builtAt(map, layer, x, z) { const c = map[layer] && x >= 0 && z >= 0 && map[layer][z * (layerSize(map, layer)[0] + 1) + x]; return !c || c === '.' || c === '/' ? '' : c; }
function floorAt(map, x, z) { return x < map.w ? _TB_FLOOR_OF[builtAt(map, 'floor', x, z)] || '' : ''; }
function thingAt(map, x, z) { return x < map.w ? _TB_THING_OF[builtAt(map, 'things', x, z)] || '' : ''; }

// puts: [[x, z, letter], …]; anything off the board is skipped
function _tbWrite(map, layer, puts) {
  const [w, h] = layerSize(map, layer), text = map[layer] || Array(h).fill('.'.repeat(w)).join('/'), all = text.split('');
  for (const [x, z, c] of puts) if (x >= 0 && z >= 0 && x < w && z < h) all[z * (w + 1) + x] = c || '.';
  const next = all.join(''), now = /[^./]/.test(next) ? next : '';
  return now === (map[layer] || '') ? map : { ...map, [layer]: now };
}

// ── The brush. Points are on the board, in squares: { x: 2.5, z: .5 } is the middle of the third square. ──
function lineSquares(from, to) {
  let x = Math.floor(from.x), z = Math.floor(from.z); const a = Math.floor(to.x), b = Math.floor(to.z), out = [[x, z]];
  const n = Math.max(Math.abs(a - x), Math.abs(b - z)), dx = (a - x) / n, dz = (b - z) / n, x0 = x, z0 = z;
  for (let i = 1; i <= n; i++) out.push([Math.round(x0 + dx * i), Math.round(z0 + dz * i)]);
  return out;
}
// The line of the grid closest to a point, and how far away it is
function nearestEdge(map, p) {
  const rx = Math.round(p.x), rz = Math.round(p.z), fx = Math.abs(p.x - rx), fz = Math.abs(p.z - rz), clip = (v, top) => Math.max(0, Math.min(top, v));
  return fx < fz ? { layer: 'sides', x: clip(rx, map.w), z: clip(Math.floor(p.z), map.h - 1), far: fx } : { layer: 'tops', x: clip(Math.floor(p.x), map.w - 1), z: clip(rz, map.h), far: fz };
}
const _tbCorner = (map, p) => [Math.max(0, Math.min(map.w, Math.round(p.x))), Math.max(0, Math.min(map.h, Math.round(p.z)))];

// brush: { what, wide, avoid }. what is a floor, a thing, a thin line or 'rub'; avoid holds the squares where someone stands.
function startStroke(map, { what, wide = false, avoid = new Set() }, p) {
  const s = { what, wide, avoid, at: p, corner: _tbCorner(map, p), drew: false };
  // Rubbing out takes whatever was pressed first, all along the drag: a thin wall, things, or else the floor
  if (what === 'rub') { const e = nearestEdge(map, p); s.rub = e.far < .22 && builtAt(map, e.layer, e.x, e.z) ? 'lines' : thingAt(map, Math.floor(p.x), Math.floor(p.z)) ? 'things' : 'floor'; }
  return s;
}
function _tbEdge(map, e, letter) { return _tbWrite(map, e.layer, [[e.x, e.z, letter]]); }
function brush(map, s, from, to) {
  const first = s.at === to; s.at = to;
  if (s.what === 'line') {
    let [x, z] = s.corner; const [a, b] = s.corner = _tbCorner(map, to);
    while (x !== a) { const n = x + Math.sign(a - x); map = _tbWrite(map, 'tops', [[Math.min(x, n), z, 'w']]); x = n; s.drew = true; }
    while (z !== b) { const n = z + Math.sign(b - z); map = _tbWrite(map, 'sides', [[x, Math.min(z, n), 'w']]); z = n; s.drew = true; }
    return map;
  }
  if (BUILD_LINES[s.what]) return first ? _tbEdge(map, nearestEdge(map, to), BUILD_LINES[s.what]) : map;
  if (s.rub === 'lines') {
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) * 4));
    for (let i = 0; i <= n; i++) { const e = nearestEdge(map, { x: from.x + (to.x - from.x) * i / n, z: from.z + (to.z - from.z) * i / n }); if (e.far < .35) map = _tbEdge(map, e, ''); }
    return map;
  }
  const floor = s.rub ? s.rub === 'floor' : !!BUILD_FLOORS[s.what], letter = s.rub ? '' : BUILD_FLOORS[s.what] || BUILD_THINGS[s.what];
  let squares = lineSquares(from, to);
  if (s.wide && floor) squares = squares.flatMap(([x, z]) => [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [x + a, z + b])));
  if (!floor && letter && _TB_SOLID.includes(letter)) squares = squares.filter(([x, z]) => !s.avoid.has(squareKey(x, z)));
  return _tbWrite(map, floor ? 'floor' : 'things', squares.map(([x, z]) => [x, z, letter]));
}
// A press without a drag makes the nearest thin wall
function endStroke(map, s) { return s.what === 'line' && !s.drew ? _tbEdge(map, nearestEdge(map, s.at), 'w') : map; }

// No tree, rock, pillar or shelf lands on someone's head. Walls stay, or a room would have a hole in it.
function clearUnder(map, squares) { return _tbWrite(map, 'things', [...squares].map(k => k.split(',').map(Number)).filter(([x, z]) => 'trps'.includes(builtAt(map, 'things', x, z) || '-')).map(([x, z]) => [x, z, ''])); }

// ── Doors. at: { layer: 'things', 'tops' or 'sides', x, z } ──
function doorState(map, at) { const c = builtAt(map, at.layer, at.x, at.z); return _TB_PRESSED[c] ? { open: c === 'o' || c === 'u', locked: c === 'l' || c === 'u' } : null; }
function pressDoor(map, at) { const to = _TB_PRESSED[builtAt(map, at.layer, at.x, at.z)]; return to ? _tbWrite(map, at.layer, [[at.x, at.z, to]]) : map; }

// ── What stops people: the set that reachable, fitsAt and placeNear take ──
// Tables, chests, barrels, beds, stairs, torches and fires don't: people climb over them, and the GM decides what that costs.
function mapBlocked(map) {
  const out = new Set(), lines = (layer, mark) => { if (map[layer]) map[layer].split('/').forEach((row, z) => { for (let x = 0; x < row.length; x++) if ('wdl'.includes(row[x])) out.add(squareKey(x, z) + mark); }); };
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const c = builtAt(map, 'things', x, z);
    if (c && _TB_SOLID.includes(c) || map.ground === 'rock' && !builtAt(map, 'floor', x, z)) out.add(squareKey(x, z));
  }
  lines('tops', '|t'); lines('sides', '|s');
  return out;
}

// ── Ready-made maps. Each gives { w, h, ground, floor, things, tops, sides } for a board of w by h. ──
const BUILD_READY = { forest: 'Forest', tavern: 'Tavern', dungeon: 'Random dungeon' };
function forestPath(x, h) { return h * .4 + Math.sin(x * .3) * 1.1; }
function forestStream(x, h) { return h * .72 + Math.sin(x * .45) * 1.3; }
function _tbRandom(seed) { let s = (Math.abs(Math.floor(seed)) * 7919 + 1) % 2147483647 || 1; const R = () => (s = s * 16807 % 2147483647) / 2147483647; R(); R(); return R; }

function readyMap(kind, w, h, seed = 1) {
  const board = { w, h, floor: '', things: '', tops: '', sides: '' }, R = _tbRandom(seed);
  const m = kind === 'forest' ? _tbForest(board, R) : kind === 'tavern' ? _tbTavern(board, R) : kind === 'dungeon' ? _tbDungeon(board, R) : board;
  const { ground, floor, things, tops, sides } = m;
  return { w, h, ...(ground ? { ground } : {}), floor, things, tops, sides };
}
function _tbForest(m, R) {
  const puts = [];
  for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) {
    const a = x + .5, b = z + .5, clear = Math.abs(b - forestPath(a, m.h)) < 1.5 || Math.abs(b - forestStream(a, m.h)) < 1.6;
    const edge = Math.min(x, z, m.w - 1 - x, m.h - 1 - z), n = R();
    if (clear) continue;
    if (n < (edge < 1 ? .5 : edge < 2 ? .3 : .06)) puts.push([x, z, 't']); else if (n > .98) puts.push([x, z, 'r']);
  }
  m = _tbWrite({ ...m, ground: 'forest' }, 'things', puts);
  const x = Math.floor(m.w * .25), z = Math.max(0, Math.floor(forestPath(x + .5, m.h) - 1.4)); return _tbWrite(m, 'things', [[x, z, 'f']]);
}
function _tbTavern(m, R) {
  const bw = Math.min(16, m.w - 2), bh = Math.min(12, m.h - 2), x0 = (m.w - bw) >> 1, z0 = (m.h - bh) >> 1, x1 = x0 + bw - 1, z1 = z0 + bh - 1, floor = [], things = new Map();
  const put = (x, z, c) => things.set(squareKey(x, z), [x, z, c]), inside = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { floor.push([x, z, 'o']); if (!inside(x, z)) put(x, z, 'w'); }
  const rooms = bw >= 12 && bh >= 8, wall = rooms ? x1 - 6 : x1, door = x0 + Math.max(1, (wall - x0) >> 1), half = z0 + (bh >> 1) - 1;
  if (rooms) {
    for (let z = z0; z <= z1; z++) put(wall, z, 'w');
    for (let x = wall; x <= x1; x++) put(x, half, 'w');
    put(wall, half - 2, 'd'); put(wall, half + 2, 'd');
    put(x1 - 1, z0 + 1, 'e'); put(x1 - 1, half - 1, 'c'); put(x1 - 1, z1 - 1, 'k'); put(x1 - 2, z1 - 1, 'k'); put(x1 - 1, half + 1, 'h');
  }
  put(door, z1, 'd');
  if (wall - x0 >= 6 && bh >= 7) for (const x of [x0 + 2, wall - 2]) for (const z of [z0 + 3, z1 - 3]) put(x, z, 'b');
  if (bh >= 7) { put(x0 + 1, z0 + (bh >> 1), 'f'); put(x0 + 1, z0 + 1, 'k'); }
  for (let z = z1 + 1; z < m.h; z++) floor.push([door, z, 'p'], [door + 1, z, 'p']);
  for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) if ((x < x0 || x > x1 || z < z0 || z > z1) && Math.abs(x - door - .5) > 1.5 && R() < .14) put(x, z, 't');
  return _tbWrite(_tbWrite({ ...m, ground: 'grass' }, 'floor', floor), 'things', [...things.values()]);
}

// Rooms first, then corridors that join each new room to the nearest one already joined, so every room can be reached
function _tbDungeon(m, R) {
  const { w, h } = m, whole = (a, b) => a + Math.floor(R() * (b - a + 1)), rooms = [], want = Math.max(1, Math.min(18, Math.round(w * h / 52)));
  const size = top => whole(Math.min(3, top), Math.max(Math.min(3, top), Math.min(7, top, Math.ceil(top * .6))));
  for (let n = 0; n < 400 && rooms.length < want; n++) {
    const rw = size(w - 2), rh = size(h - 2), x = whole(1, w - 1 - rw), z = whole(1, h - 1 - rh);
    if (rooms.every(r => x > r.x + r.w || r.x > x + rw || z > r.z + r.h || r.z > z + rh)) rooms.push({ x, z, w: rw, h: rh });
  }
  const at = (x, z) => z * w + x, room = new Int8Array(w * h), ring = new Float32Array(w * h), floor = new Uint8Array(w * h);
  for (const r of rooms) for (let z = r.z - 1; z <= r.z + r.h; z++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
    const out = (x < r.x || x >= r.x + r.w) + (z < r.z || z >= r.z + r.h);
    if (!out) room[at(x, z)] = floor[at(x, z)] = 1; else ring[at(x, z)] = Math.max(ring[at(x, z)], out === 2 ? 400 : 14);   // through a wall, never through a corner
  }
  const middle = r => [r.x + (r.w >> 1), r.z + (r.h >> 1)], apart = (a, b) => Math.hypot(middle(a)[0] - middle(b)[0], middle(a)[1] - middle(b)[1]);
  const join = (a, b) => {
    const cost = new Float32Array(w * h).fill(Infinity), from = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h), start = at(...middle(a)), goal = at(...middle(b)), open = [start]; cost[start] = 0;
    while (open.length) {
      let best = 0; for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[best]]) best = i;
      const k = open.splice(best, 1)[0]; if (done[k]) continue; done[k] = 1; if (k === goal) break;
      const x = k % w, z = (k - x) / w;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, n = at(nx, nz); if (nx < 1 || nz < 1 || nx > w - 2 || nz > h - 2 || done[n]) continue;
        const c = cost[k] + (floor[n] ? 1 : 2 + ring[n]); if (c < cost[n]) { cost[n] = c; from[n] = k; open.push(n); }
      }
    }
    for (let k = goal; k >= 0; k = from[k]) floor[k] = 1;
  };
  const joined = rooms.slice(0, 1), left = rooms.slice(1);
  while (left.length) {
    let best = null; for (const a of joined) for (const b of left) { const d = apart(a, b); if (!best || d < best[2]) best = [a, b, d]; }
    join(best[0], best[1]); joined.push(best[1]); left.splice(left.indexOf(best[1]), 1);
  }
  // A second way round here and there
  for (let i = 0; i < rooms.length >> 2; i++) { const a = rooms[whole(0, rooms.length - 1)], b = rooms[whole(0, rooms.length - 1)]; if (a !== b) join(a, b); }

  const things = new Map(), put = (x, z, c) => things.set(at(x, z), [x, z, c]), dug = (x, z) => x >= 0 && z >= 0 && x < w && z < h && !!floor[at(x, z)];
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    if (!dug(x, z)) { if ([-1, 0, 1].some(a => [-1, 0, 1].some(b => dug(x + a, z + b)))) put(x, z, 'w'); continue; }
    if (room[at(x, z)] || !ring[at(x, z)]) continue;
    const across = !dug(x - 1, z) && !dug(x + 1, z), along = !dug(x, z - 1) && !dug(x, z + 1), beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => things.get(at(x + a, z + b))?.[2] === 'd');
    if ((across || along) && !beside && R() < .8) put(x, z, 'd');
  }
  // Furniture stays out of doorways. Only corners get things that stop people, so no room is ever cut in two.
  const byDoor = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => dug(x + a, z + b) && !room[at(x + a, z + b)]);
  const far = rooms.reduce((a, b) => apart(rooms[0], b) > apart(rooms[0], a) ? b : a, rooms[0]);
  for (const r of rooms) {
    const x1 = r.x + r.w - 1, z1 = r.z + r.h - 1, corners = [[r.x, r.z], [x1, r.z], [r.x, z1], [x1, z1]].filter(c => !byDoor(...c)), drop = c => { if (corners.length) put(...corners.splice(whole(0, corners.length - 1), 1)[0], c); };
    if (r.w < 3 || r.h < 3) continue;
    if (r === rooms[0]) drop('a');
    if (r === far && r !== rooms[0]) drop('c');
    drop('h');
    if (r.w > 4 && r.h > 4 && R() < .5) for (const [x, z] of [[r.x + 1, r.z + 1], [x1 - 1, r.z + 1], [r.x + 1, z1 - 1], [x1 - 1, z1 - 1]]) put(x, z, 'p');
    else if (R() < .45) put(...middle(r), 'b');
    if (R() < .5) drop('kkrs'[whole(0, 3)]);
  }
  const puts = []; floor.forEach((f, k) => { if (f) puts.push([k % w, Math.floor(k / w), 't']); });
  return _tbWrite(_tbWrite({ ...m, ground: 'rock' }, 'floor', puts), 'things', [...things.values()]);
}

if (typeof module !== 'undefined') {
  module.exports = { BUILD_FLOORS, BUILD_THINGS, BUILD_LINES, BUILD_READY, builtAt, floorAt, thingAt, lineSquares, nearestEdge, startStroke, brush, endStroke, clearUnder, doorState, pressDoor, mapBlocked, readyMap, forestPath, forestStream };
}
