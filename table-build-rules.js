// ── Tabletop Building Rules ──────────────────────────────────────────────────
// Pure logic (no DOM) for building maps: what a drag of the brush does, doors, what stops people, and ready-made maps.
// A map keeps layers of letters (cleanMap in table-rules.js): the floor, rugs and the things on them, one letter a square,
// and thin walls along the lines: tops (the line above a square) and sides (the line to its left).
// Nothing here changes the map it is given: every function returns a new one, or the same one when nothing changed.

if (typeof module !== 'undefined') Object.assign(globalThis, require('./table-rules.js'));

const BUILD_FLOORS = { grass: 'g', path: 'p', water: 'w', sand: 's', stone: 't', wood: 'o', cobbles: 'c', marble: 'm', rug: 'r', snow: 'n', mud: 'u', lava: 'l' };
// The rug floor is from before rugs had a layer of their own: saved maps still hold it, but it has no button.
const BUILD_RUGS = { rugRed: 'r', rugBlue: 'b', rugGreen: 'g', rugRound: 'o', runner: 'n', bearskin: 'k' };
// doorOpen and lockedOpen are the same two doors standing open
const BUILD_THINGS = {
  wall: 'w', brickWall: 'B', timberWall: 'P', plankWall: 'W', caveWall: 'C', hedge: 'H', window: 'Q', arch: '7', gate: '8', gateOpen: '9', door: 'd', locked: 'l', doorOpen: 'o', lockedOpen: 'u',
  table: 'b', longTable: 'T', chair: 'i', stool: 'j', bench: 'n', desk: 'y', counter: 'N', bed: 'e', wardrobe: 'A', shelf: 's', chest: 'c', barrel: 'k', crate: 'x', sacks: 'z', hearth: 'E', cauldron: 'K', candles: 'm', torch: 'h', fire: 'f',
  throne: 'R', altar: 'L', statue: 'S', coffin: 'D', weapons: 'M', anvil: 'V', lectern: 'Y', gold: 'g', pillar: 'p', stairs: 'a', well: 'O',
  tree: 't', oak: 'q', deadTree: 'X', bush: 'v', flowers: 'G', stump: 'J', log: 'U', mushrooms: 'Z', rock: 'r', crystals: '5', tent: '1', cart: '2', sign: '3', grave: '4', bones: '6',
  roses: 'α', tulips: 'β', sunflowers: 'γ', lavender: 'δ', flowerBed: 'ε', pottedPlant: 'ζ', planter: 'η', tallGrass: 'θ', reeds: 'ι', lilyPads: 'κ', fountain: 'λ', gardenBench: 'μ',
  pew: 'ν', font: 'ξ', prayerCandles: 'π', banner: 'ρ', bell: 'σ', sarcophagus: 'τ',
  doubleBed: 'φ', armchair: 'χ', sofa: 'ψ', dresser: 'ω', mirror: 'Γ', bath: 'Δ', stove: 'Θ', piano: 'Λ', wineRack: 'Ξ',
  stall: 'Π', lampPost: 'Σ', hay: 'Φ', trough: 'Ψ', boat: 'Ω', crane: 'б', fishBarrels: 'г',
  cage: 'д', trapdoor: 'ж', web: 'з', rubble: 'ц', magicCircle: 'ш', portal: 'щ', alchemy: 'ю', dummy: 'я',
};
const BUILD_LINES = { line: 'w', lineBrick: 'B', lineTimber: 'P', linePlank: 'W', lineHedge: 'H', lineFence: 'F', lineBars: 'I', lineWindow: 'Q', lineArch: '7', lineGate: '8', lineDoor: 'd', lineLocked: 'l' };
// Walls are drawn in runs; doors, windows and arches one at a time
// _TB_TALL: what stops people besides walls and doors
const _TB_WALLS = 'wBPWCHFI', _TB_TALL = 'trpsqXSAEO1λσΓΘΞΠдбя', _TB_SOLID = _TB_WALLS + 'Qdl8' + _TB_TALL, _TB_PRESSED = { d: 'o', o: 'd', l: 'u', u: 'l', 8: '9', 9: '8' };
const _tbName = list => Object.fromEntries(Object.entries(list).map(([name, letter]) => [letter, name]));
const _TB_FLOOR_OF = _tbName(BUILD_FLOORS), _TB_THING_OF = _tbName(BUILD_THINGS), _TB_RUG_OF = _tbName(BUILD_RUGS);

// ── Reading and writing ──
function builtAt(map, layer, x, z) { const c = map[layer] && x >= 0 && z >= 0 && map[layer][z * (layerSize(map, layer)[0] + 1) + x]; return !c || c === '.' || c === '/' ? '' : c; }
function floorAt(map, x, z) { return x < map.w ? _TB_FLOOR_OF[builtAt(map, 'floor', x, z)] || '' : ''; }
function rugAt(map, x, z) { return x < map.w ? _TB_RUG_OF[builtAt(map, 'rugs', x, z)] || '' : ''; }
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
  const s = { what, wide, avoid, at: p, start: p, base: map, corner: null };
  // Rubbing out takes whatever was pressed first, all along the drag: a thin wall, things, a rug, or else the floor
  if (what === 'rub') { const e = nearestEdge(map, p); s.rub = e.far < .22 && builtAt(map, e.layer, e.x, e.z) ? 'lines' : thingAt(map, Math.floor(p.x), Math.floor(p.z)) ? 'things' : rugAt(map, Math.floor(p.x), Math.floor(p.z)) ? 'rugs' : 'floor'; }
  return s;
}
function _tbEdge(map, e, letter) { return _tbWrite(map, e.layer, [[e.x, e.z, letter]]); }
function brush(map, s, from, to) {
  const first = s.at === to; s.at = to;
  const run = BUILD_LINES[s.what];
  if (run && _TB_WALLS.includes(run)) {
    // The line that was lit up comes first. Once the drag has a direction, the wall grows from one corner of the grid to the
    // next, and only turns when the pointer has clearly left the line: a hand that wobbles must not draw a staircase.
    if (first) return _tbEdge(map, nearestEdge(map, to), run);
    if (!s.corner) {
      const dx = to.x - s.start.x, dz = to.z - s.start.z; if (Math.max(Math.abs(dx), Math.abs(dz)) < .5) return map;
      s.flat = Math.abs(dx) > Math.abs(dz);
      const e = nearestEdge(s.base, s.start), flat = e.layer === 'tops', along = Math.abs(dx) > Math.abs(dz) === flat;
      if (along) s.corner = flat ? [e.x + (dx > 0 ? 1 : 0), e.z] : [e.x, e.z + (dz > 0 ? 1 : 0)];
      else { map = s.base; s.corner = _tbCorner(map, s.start); }
    }
    for (let n = 0; n < 90; n++) {
      const [x, z] = s.corner, dx = Math.max(0, Math.min(map.w, to.x)) - x, dz = Math.max(0, Math.min(map.h, to.z)) - z, ready = Math.abs(dx) / (s.flat ? .55 : .7), down = Math.abs(dz) / (s.flat ? .7 : .55), across = ready >= down;
      if (Math.max(ready, down) < 1) break;
      s.flat = across;
      if (across) { const a = x + Math.sign(dx); map = _tbWrite(map, 'tops', [[Math.min(x, a), z, run]]); s.corner = [a, z]; }
      else { const b = z + Math.sign(dz); map = _tbWrite(map, 'sides', [[x, Math.min(z, b), run]]); s.corner = [x, b]; }
    }
    return map;
  }
  if (BUILD_LINES[s.what]) return first ? _tbEdge(map, nearestEdge(map, to), BUILD_LINES[s.what]) : map;
  if (s.rub === 'lines') {
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) * 4));
    for (let i = 0; i <= n; i++) { const e = nearestEdge(map, { x: from.x + (to.x - from.x) * i / n, z: from.z + (to.z - from.z) * i / n }); if (e.far < .35) map = _tbEdge(map, e, ''); }
    return map;
  }
  const floor = s.rub ? s.rub !== 'things' && s.rub : BUILD_FLOORS[s.what] ? 'floor' : BUILD_RUGS[s.what] ? 'rugs' : '', letter = s.rub ? '' : BUILD_FLOORS[s.what] || BUILD_RUGS[s.what] || BUILD_THINGS[s.what];
  let squares = lineSquares(from, to);
  if (s.wide && floor) squares = squares.flatMap(([x, z]) => [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [x + a, z + b])));
  if (!floor && letter && _TB_SOLID.includes(letter)) squares = squares.filter(([x, z]) => !s.avoid.has(squareKey(x, z)));
  if (floor) return _tbWrite(map, floor, squares.map(([x, z]) => [x, z, letter]));
  // Pressing furniture with the same brush turns it; a row of pews turns as one. Dragging on from a row was meant to make it longer.
  if (s.turned && squares.length > 1) { map = s.base; s.turned = false; }
  const [a, b] = squares[0] || []; if (first && letter && !_TB_WALLS.includes(letter) && !_TB_PRESSED[letter] && builtAt(map, 'things', a, b) === letter) {
    const row = joinOf(map, a, b); s.turned = !!row;
    return _tbWrite(map, 'turns', row ? row.squares.map(([x, z]) => [x, z, _TB_TURNS[(row.q + 2) % 4]]) : [[a, b, _TB_TURNS[(facing(map, a, b) + 1) % 4]]]);
  }
  const fresh = squares.filter(([x, z]) => x < map.w && builtAt(map, 'things', x, z) !== letter);
  return _tbWrite(_tbWrite(map, 'things', fresh.map(([x, z]) => [x, z, letter])), 'turns', fresh.map(([x, z]) => [x, z, '']));
}
function endStroke(map) { return map; }

// ── Which way things face: 0 is towards the bottom of the map (its back to the top), then 1 right, 2 up, 3 left ──
const _TB_TURNS = 'nesw', _TB_TABLES = 'bTyN', _TB_JOIN = 'TNνψ';
const _tbOwn = (map, x, z) => _TB_TURNS.indexOf(builtAt(map, 'turns', x, z) || '-');
// Long tables, counters, pews and sofas side by side are one long piece. q: which way the piece looks; left and right:
// whether it goes on at that end, seen from behind. null for anything that stands alone.
function joinOf(map, x, z) {
  const c = builtAt(map, 'things', x, z), is = (a, b) => a < map.w && builtAt(map, 'things', a, b) === c; if (!c || !_TB_JOIN.includes(c)) return null;
  const level = is(x - 1, z) || is(x + 1, z); if (!level && !is(x, z - 1) && !is(x, z + 1)) return null;
  const [dx, dz] = level ? [1, 0] : [0, 1], squares = [[x, z]];
  for (let a = x - dx, b = z - dz; is(a, b); a -= dx, b -= dz) squares.unshift([a, b]);
  for (let a = x + dx, b = z + dz; is(a, b); a += dx, b += dz) squares.push([a, b]);
  const fits = q => q >= 0 && !(q % 2) === level, way = f => squares.map(s => f(map, ...s)).find(fits);
  const q = way(_tbOwn) ?? _tbToAltar(map, x, z, c, level) ?? way(_tbFacing) ?? (level ? 0 : 1), before = is(x - dx, z - dz), after = is(x + dx, z + dz);
  return { q, squares, ...(q === 0 || q === 3 ? { left: before, right: after } : { left: after, right: before }) };
}
// Pews look at the altar, if there is one. level: in a row from left to right, or from top to bottom; undefined for one alone
function _tbToAltar(map, x, z, c, level) {
  const k = c === 'ν' ? (map.things || '').indexOf('L') : -1; if (k < 0) return undefined;
  const dx = k % (map.w + 1) - x, dz = Math.floor(k / (map.w + 1)) - z, up = level ?? Math.abs(dz) >= Math.abs(dx);
  return up ? (dz < 0 ? 2 : 0) : dx < 0 ? 3 : 1;
}
function facing(map, x, z) {
  const row = joinOf(map, x, z); if (row) return row.q;
  const own = _tbOwn(map, x, z); return own >= 0 ? own : _tbToAltar(map, x, z, builtAt(map, 'things', x, z)) ?? _tbFacing(map, x, z);
}
function _tbFacing(map, x, z) {
  const c = builtAt(map, 'things', x, z), at = (a, b) => x + a < map.w ? builtAt(map, 'things', x + a, z + b) || '-' : '-';
  // Seats look at a table, everything else has its back to a wall
  if ('ijnχ'.includes(c || '-')) { const to = [[0, 1], [1, 0], [0, -1], [-1, 0]].findIndex(([a, b]) => _TB_TABLES.includes(at(a, b))); if (to >= 0) return to; }
  const wall = (a, b) => (_TB_WALLS + 'Qdoul').includes(at(a, b)), line = (layer, a, b) => !!builtAt(map, layer, a, b);
  return wall(0, -1) || line('tops', x, z) ? 0 : wall(-1, 0) || line('sides', x, z) ? 1 : wall(0, 1) || line('tops', x, z + 1) ? 2 : wall(1, 0) || line('sides', x + 1, z) ? 3 : 0;
}

// No tree, rock, pillar or shelf lands on someone's head. Walls stay, or a room would have a hole in it.
function clearUnder(map, squares) { return _tbWrite(map, 'things', [...squares].map(k => k.split(',').map(Number)).filter(([x, z]) => _TB_TALL.includes(builtAt(map, 'things', x, z) || '-')).map(([x, z]) => [x, z, ''])); }

// ── Doors. at: { layer: 'things', 'tops' or 'sides', x, z } ──
function doorState(map, at) { const c = builtAt(map, at.layer, at.x, at.z); return _TB_PRESSED[c] ? { open: 'ou9'.includes(c), locked: c === 'l' || c === 'u' } : null; }
function pressDoor(map, at) { const to = _TB_PRESSED[builtAt(map, at.layer, at.x, at.z)]; return to ? _tbWrite(map, at.layer, [[at.x, at.z, to]]) : map; }

// ── What stops people: the set that reachable, fitsAt and placeNear take ──
// Tables, chests, barrels, beds, stairs, torches and fires don't: people climb over them, and the GM decides what that costs.
function mapBlocked(map) {
  const out = new Set(), lines = (layer, mark) => { if (map[layer]) map[layer].split('/').forEach((row, z) => { for (let x = 0; x < row.length; x++) if (_TB_SOLID.includes(row[x])) out.add(squareKey(x, z) + mark); }); };
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const c = builtAt(map, 'things', x, z);
    if (c && _TB_SOLID.includes(c) || map.ground === 'rock' && !builtAt(map, 'floor', x, z)) out.add(squareKey(x, z));
  }
  lines('tops', '|t'); lines('sides', '|s');
  return out;
}

// ── Ready-made maps. Each gives { w, h, ground, floor, rugs, things, tops, sides } for a board of w by h. ──
const BUILD_READY = { forest: 'Forest', tavern: 'Tavern', dungeon: 'Random dungeon' };
function forestPath(x, h) { return h * .4 + Math.sin(x * .3) * 1.1; }
function forestStream(x, h) { return h * .72 + Math.sin(x * .45) * 1.3; }
function _tbRandom(seed) { let s = (Math.abs(Math.floor(seed)) * 7919 + 1) % 2147483647 || 1; const R = () => (s = s * 16807 % 2147483647) / 2147483647; R(); R(); return R; }

function readyMap(kind, w, h, seed = 1) {
  const board = { w, h, floor: '', rugs: '', things: '', tops: '', sides: '', turns: '' }, R = _tbRandom(seed);
  const m = kind === 'forest' ? _tbForest(board, R) : kind === 'tavern' ? _tbTavern(board, R) : kind === 'dungeon' ? _tbDungeon(board, R) : board;
  const { ground, floor, rugs, things, tops, sides } = m;
  return { w, h, ...(ground ? { ground } : {}), floor, rugs, things, tops, sides, turns: '' };
}
function _tbForest(m, R) {
  const puts = [];
  for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) {
    const a = x + .5, b = z + .5, clear = Math.abs(b - forestPath(a, m.h)) < 1.5 || Math.abs(b - forestStream(a, m.h)) < 1.6;
    const edge = Math.min(x, z, m.w - 1 - x, m.h - 1 - z), n = R();
    if (clear) continue;
    if (n < (edge < 1 ? .5 : edge < 2 ? .3 : .06)) puts.push([x, z, R() < .3 ? 'q' : 't']); else if (n > .84) puts.push([x, z, 'rvvGGJUZ'[Math.floor((n - .84) / .02)]]);
  }
  m = _tbWrite({ ...m, ground: 'forest' }, 'things', puts);
  const x = Math.floor(m.w * .25), z = Math.max(0, Math.floor(forestPath(x + .5, m.h) - 1.4)); return _tbWrite(m, 'things', [[x, z, 'f'], [x + 2, z, 'U'], [x - 2, z, '1']]);
}
function _tbTavern(m, R) {
  const bw = Math.min(16, m.w - 2), bh = Math.min(12, m.h - 2), x0 = (m.w - bw) >> 1, z0 = (m.h - bh) >> 1, x1 = x0 + bw - 1, z1 = z0 + bh - 1, floor = [], rugs = [], things = new Map();
  const put = (x, z, c) => things.set(squareKey(x, z), [x, z, c]), inside = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { floor.push([x, z, 'o']); if (!inside(x, z)) put(x, z, 'P'); }
  const rooms = bw >= 12 && bh >= 8, wall = rooms ? x1 - 6 : x1, door = x0 + Math.max(1, (wall - x0) >> 1), half = z0 + (bh >> 1) - 1;
  if (rooms) {
    for (let z = z0; z <= z1; z++) put(wall, z, 'P');
    for (let x = wall; x <= x1; x++) put(x, half, 'P');
    put(wall, half - 2, 'd'); put(wall, half + 2, 'd');
    put(x1 - 1, z0 + 1, 'e'); put(x1 - 3, z0 + 1, 'A'); put(x1 - 3, z1 - 1, 'x'); put(x1 - 4, z1 - 1, 'z'); for (const z of [half - 2, half - 1]) rugs.push([x1 - 3, z, 'r'], [x1 - 2, z, 'r']); put(x1 - 1, half - 1, 'c'); put(x1 - 1, z1 - 1, 'k'); put(x1 - 2, z1 - 1, 'k'); put(x1 - 1, half + 1, 'h');
  }
  put(door, z1, 'd');
  if (wall - x0 >= 6 && bh >= 7) for (const x of [x0 + 2, wall - 2]) for (const z of [z0 + 3, z1 - 3]) { put(x, z, 'b'); if (bh >= 10) { put(x, z - 1, 'i'); put(x, z + 1, 'i'); } }
  if (wall - x0 >= 8 && bh >= 10) { for (let z = z0 + 4; z <= z1 - 4; z++) { put(x0 + 4, z, 'T'); put(x0 + 3, z, 'n'); put(x0 + 5, z, 'n'); } for (let x = x0 + 3; x < wall - 3; x++) put(x, z0 + 2, 'N'); put(x0 + 3, z0 + 1, 's'); put(x0 + 4, z0 + 1, 'k'); for (const x of [x0, x1]) put(x, z0 + 3, 'Q'); }
  if (bh >= 7 && wall - x0 >= 6) { put(x0 + 1, z0 + (bh >> 1), 'E'); put(x0 + 1, z0 + 1, 'k'); }
  for (let z = z1 + 1; z < m.h; z++) floor.push([door, z, 'p'], [door + 1, z, 'p']);
  for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) if ((x < x0 || x > x1 || z < z0 || z > z1) && Math.abs(x - door - .5) > 1.5 && R() < .14) put(x, z, R() < .5 ? 'q' : 't');
  return _tbWrite(_tbWrite(_tbWrite({ ...m, ground: 'grass' }, 'floor', floor), 'rugs', rugs), 'things', [...things.values()]);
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
    drop(R() < .5 ? 'h' : 'm');
    const cells = []; for (let z = r.z; z <= z1; z++) for (let x = r.x; x <= x1; x++) cells.push([x, z]);
    // Nothing that stops people may cut off a part of the room
    const whole_ = () => { const free = cells.filter(c => !'prsSAEO'.includes(things.get(at(...c))?.[2] || '-')), seen = new Set([String(free[0])]), go = [free[0]]; for (const [x, z] of go) for (const c of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) if (!seen.has(String(c)) && free.some(f => String(f) === String(c))) { seen.add(String(c)); go.push(c); } return seen.size === free.length; };
    const set = (c, letter) => { if (things.has(at(...c)) || byDoor(...c)) return; put(...c, letter); if (!whole_()) things.delete(at(...c)); };
    const sides = cells.filter(([x, z]) => x === r.x || x === x1 || z === r.z || z === z1), mid = middle(r), some = (list, n) => { for (let i = 0; i < n; i++) set(sides[whole(0, sides.length - 1)], list[whole(0, list.length - 1)]); };
    const n = Math.round((r.w + r.h) / 3);
    switch (whole(0, 7)) {
      case 0: if (r.w > 4 && r.h > 4) for (const c of [[r.x + 1, r.z + 1], [x1 - 1, r.z + 1], [r.x + 1, z1 - 1], [x1 - 1, z1 - 1]]) set(c, 'p'); set(mid, 'L'); some('mS', 2); break;   // shrine
      case 1: some('sssY', n + 2); set(mid, 'y'); set([mid[0], mid[1] + 1], 'i'); break;            // library
      case 2: some('kxxzk', n + 2); break;                                                          // storeroom
      case 3: for (let x = r.x + 1; x < x1; x++) set([x, mid[1]], 'T'); for (let x = r.x + 1; x < x1; x++) { set([x, mid[1] - 1], 'i'); set([x, mid[1] + 1], 'i'); } some('Ek', 1); break;   // dining hall
      case 4: some('ee', 2); some('Acj', 2); break;                                                 // bedroom
      case 5: some('DDD', n); some('6m', 2); break;                                                 // crypt
      case 6: some('MMMx', n); set(mid, 'V'); break;                                                // armoury
      default: some('66rZ5', n);                                                                    // left to itself
    }
    if (r === far && r !== rooms[0]) set(mid, 'g');
  }
  const puts = []; floor.forEach((f, k) => { if (f) puts.push([k % w, Math.floor(k / w), 't']); });
  return _tbWrite(_tbWrite({ ...m, ground: 'rock' }, 'floor', puts), 'things', [...things.values()]);
}

if (typeof module !== 'undefined') {
  module.exports = { BUILD_FLOORS, BUILD_RUGS, rugAt, joinOf, BUILD_THINGS, BUILD_LINES, BUILD_READY, builtAt, floorAt, thingAt, lineSquares, nearestEdge, startStroke, brush, endStroke, clearUnder, facing, doorState, pressDoor, mapBlocked, readyMap, forestPath, forestStream };
}
