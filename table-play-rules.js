// ── Tabletop Playing Rules ───────────────────────────────────────────────────
// Pure logic (no DOM) for players using the map: what they are told about it, and what they may do on it.
//
// The GM's app writes one record, the board (campaigns/{id}/table/board). Players never write it: they send an ask
// ("my piece to there", "open that door", "take it back"), and the GM's app answers by moving the piece. Both sides use
// the same functions on the same board, so a player's screen only offers what the GM's app will accept.
//
// Every field of the board is listed by name below, so something new stays private until it is added here on purpose.
// A character's or companion's id would open their whole sheet, so pieces are named after its mark (rowMark).

if (typeof module !== 'undefined') Object.assign(globalThis, require('./table-rules.js'), require('./table-build-rules.js'), { rowMark: require('./player-copy-rules.js').rowMark });

const PLAY_KEPT = 40;   // how many answered asks the board remembers

function pieceMark(id) { return /^(pc|co|oc)-/.test(id) ? rowMark(id.slice(3)) : id; }

// people: everyone who matters, fighters first and in turn order: { id (piece id), name, party, hp, maxHP, speed, dash, fight, pic }
// places: piece id → { x, z, size, used, turn }. turn: '' outside a fight. now: the piece whose turn it is.
// A monster is Healthy, Bloodied or Defeated, and its speed is part of its stats, so that isn't told either.
function playersBoard({ map, pic = '', people, places, free, turn, now, done = [] }) {
  const { name, picture, ...ground } = map, seen = new Set(), folk = [], pieces = [];
  for (const p of people) {
    if (seen.has(p.id) || !(p.fight || places[p.id])) continue; seen.add(p.id);
    const id = pieceMark(p.id), part = p.maxHP > 0 ? Math.max(0, Math.min(1, p.hp / p.maxHP)) : 1, at = places[p.id];
    folk.push({ id, name: String(p.name || ''), fight: !!p.fight, down: p.maxHP > 0 && p.hp <= 0, pic: p.pic || '',
      ...(p.party ? { party: true, part, speed: p.speed, ...(p.dash ? { dash: true } : {}) } : { part: part > .5 ? 1 : part > 0 ? .5 : 0 }) });
    if (at) pieces.push({ id, x: at.x, z: at.z, size: at.size, ...(p.party && turn && at.turn === turn && at.used ? { used: at.used } : {}) });
  }
  return { on: true, map: { ...ground, picture: pic }, free: !!free, turn: turn || '', now: now ? pieceMark(now) : '', people: folk, pieces, done: done.slice(-PLAY_KEPT) };
}

// A player's page shows nothing that hasn't been through this
function cleanBoard(raw) {
  if (!raw || raw.on !== true) return null;
  const map = cleanMap(raw.map), list = v => (Array.isArray(v) ? v.slice(0, 200) : []), people = [], ids = new Set();
  for (const p of list(raw.people)) {
    const id = _trId(p && p.id); if (!id || ids.has(id)) continue; ids.add(id);
    people.push({ id, name: _trText(p.name, 80), fight: !!p.fight, down: !!p.down, pic: _trId(p.pic), party: !!p.party, part: _trNumber(p.part, 0, 1, 1), speed: p.party ? _trWhole(p.speed, 0, 1000, 0) : 0, dash: !!p.dash });
  }
  const pieces = list(raw.pieces).map(p => { const c = cleanPiece(p, map); return c && ids.has(c.id) ? { ...c, used: _trWhole(p.used, 0, 10000, 0) } : null; }).filter(Boolean);
  return { map, free: !!raw.free, turn: typeof raw.turn === 'string' && /^\d{1,6}:[A-Za-z0-9_-]{1,80}$/.test(raw.turn) ? raw.turn : '', now: _trId(raw.now), people, pieces,
    done: list(raw.done).map(d => ({ id: _trId(d && d.id), no: _trText(d && d.no, 120) })).filter(d => d.id) };
}

// What a player asked for, as far as it can be trusted. Null when it makes no sense.
function cleanAsk(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, charId = typeof r.charId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(r.charId) ? r.charId : '', whole = v => Number.isInteger(v) && v >= 0 && v <= 41;
  if (!charId) return null;
  const turn = typeof r.turn === 'string' ? r.turn.slice(0, 90) : '';
  if (r.kind === 'undo') return { kind: 'undo', charId, turn };
  if (!whole(r.x) || !whole(r.z)) return null;
  if (r.kind === 'move' && _trId(r.piece)) return { kind: 'move', charId, turn, piece: r.piece, x: r.x, z: r.z, dash: r.dash === true };
  if (r.kind === 'door' && ['things', 'tops', 'sides'].includes(r.layer)) return { kind: 'door', charId, turn, layer: r.layer, x: r.x, z: r.z };
  return null;
}

// ── Whose turn it is. mine: the marks of the pieces this player runs. ──
// A companion that isn't in the turn order itself acts on its owner's turn
function mayMove(board, id, mine) {
  const who = board.people.find(p => p.id === id); if (!who || !mine.has(id) || !board.pieces.some(p => p.id === id)) return false;
  return board.free || board.now === id || (!who.fight && mine.has(board.now));
}
// How far this piece has left: { speed, used, left }
function playerFeet(board, id, dash) {
  const who = board.people.find(p => p.id === id) || {}, used = (board.pieces.find(p => p.id === id) || {}).used || 0, speed = (who.speed || 0) * (who.dash || dash ? 2 : 1);
  return { speed, used, left: Math.max(0, speed - used) };
}
// Squares this piece can walk to. With free movement there is no limit, but walls and closed doors still stop a player,
// while friends standing in a corridor don't.
function playerReach(board, id, dash, blocked = mapBlocked(board.map)) {
  const p = board.pieces.find(x => x.id === id), down = new Set(board.people.filter(x => x.down).map(x => x.id)); if (!p) return new Map();
  const others = board.pieces.filter(x => x.id !== id).map(x => ({ ...x, down: down.has(x.id) }));
  if (!board.free) return reachable(p, playerFeet(board, id, dash).left, board.map, others, blocked);
  const all = reachable(p, 1e6, board.map, [], blocked), key = squareKey(p.x, p.z);
  const taken = new Set(others.filter(o => !o.down).flatMap(o => pieceSquares(o).map(s => squareKey(...s))));
  // Squares where somebody stands stay in the way-finding, marked as no place to stop
  for (const [k, v] of all) { const [x, z] = k.split(',').map(Number); if (k !== key && pieceSquares({ x, z, size: p.size }).some(s => taken.has(squareKey(...s)))) v.full = true; }
  return all;
}

// ── Doors: unlocked ones, right beside one of your pieces that may move now ──
function doorSquares({ layer, x, z }) { return layer === 'tops' ? [[x, z - 1], [x, z]] : layer === 'sides' ? [[x - 1, z], [x, z]] : [[x, z]]; }
// '' when the player may press it, else why not
function doorRefusal(board, at, mine) {
  const d = doorState(board.map, at); if (!d) return 'There is no door there.';
  const gaps = doorSquares(at), reach = at.layer === 'things' ? 1 : 0;
  const near = p => pieceSquares(p).some(([a, b]) => gaps.some(([x, z]) => Math.max(Math.abs(a - x), Math.abs(b - z)) <= reach)), beside = board.pieces.filter(p => mine.has(p.id) && near(p));
  if (!beside.length) return 'You are not next to that door.';
  if (!beside.some(p => mayMove(board, p.id, mine))) return "It isn't your turn.";
  if (d.locked) return 'It is locked.';
  if (d.open && at.layer === 'things' && board.pieces.some(p => pieceSquares(p).some(([a, b]) => a === at.x && b === at.z))) return 'Someone is standing in the doorway.';
  return '';
}

// The GM's app decides: { move: { id, x, z, cost } }, { door: the new map } or { no: why not }
function answerAsk(board, ask, mine) {
  if (!board.free && ask.turn !== board.turn) return { no: 'The turn has moved on.' };
  if (ask.kind === 'door') { const no = doorRefusal(board, ask, mine); return no ? { no } : { door: pressDoor(board.map, ask) }; }
  if (!mayMove(board, ask.piece, mine)) return { no: mine.has(ask.piece) ? "It isn't your turn." : "That isn't your piece." };
  const to = playerReach(board, ask.piece, ask.dash).get(squareKey(ask.x, ask.z));
  if (!to || to.full) return { no: 'There is no way to stand there now.' };
  return { move: { id: ask.piece, x: ask.x, z: ask.z, cost: board.free ? 0 : to.feet } };
}

if (typeof module !== 'undefined') module.exports = { pieceMark, playersBoard, cleanBoard, cleanAsk, mayMove, playerFeet, playerReach, doorRefusal, answerAsk };
