// ── Tabletop Rules ───────────────────────────────────────────────────────────
// Pure logic (no DOM) for the 3D map: how big a piece is, how far it can walk, where it fits,
// and cleaning map records before anything uses them. Squares are 5 ft; x runs across, z down.

const TABLE_GROUNDS = ['grass', 'stone', 'sand', 'snow', 'forest', 'rock', 'picture'];
const TABLE_SIZES = { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };
// Straight steps first, so a path only turns when it has to
const _TR_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function pieceSize(sizeText) {
  const word = String(sizeText || '').toLowerCase().match(/tiny|small|medium|large|huge|gargantuan/);
  return word ? TABLE_SIZES[word[0]] : 1;
}

// Reads "30 ft., fly 60 ft.", "walk 40, swim 30", { walk: 50 }, { walk: { number: 25 } } or 35.
// A creature that lists only other ways to move ("swim 40 ft.") walks 0; nothing listed means 30.
function walkSpeed(speed) {
  if (typeof speed === 'number') return speed >= 0 ? speed : 30;
  if (speed && typeof speed === 'object') {
    if (speed.walk == null) return Object.keys(speed).length ? 0 : 30;
    return walkSpeed(typeof speed.walk === 'object' ? speed.walk.number : speed.walk);
  }
  const text = String(speed || '');
  const walk = text.match(/(?:^|,)\s*(?:walk(?:ing)?:?\s*)?(\d+)/i);
  if (walk) return +walk[1];
  return /\d/.test(text) ? 0 : 30;
}

function squareKey(x, z) { return x + ',' + z; }

function pieceSquares({ x, z, size }) {
  const out = [];
  for (let dz = 0; dz < size; dz++) for (let dx = 0; dx < size; dx++) out.push([x + dx, z + dz]);
  return out;
}

// What stops people is one set of keys: 'x,z' for a whole square, 'x,z|t' for a thin wall along the top of a square
// and 'x,z|s' for one along its left side (mapBlocked in table-build-rules.js). True when a thin wall runs through this block of squares.
function _trSplit(blocked, x, z, w, h) {
  for (let b = z; b < z + h; b++) for (let a = x; a < x + w; a++)
    if (a > x && blocked.has(squareKey(a, b) + '|s') || b > z && blocked.has(squareKey(a, b) + '|t')) return true;
  return false;
}
// Squares a piece can't stand on: walls, and everyone else who is still up
function _trTaken(piece, others, blocked) {
  const taken = new Set(blocked);
  for (const o of others) if (o.id !== piece.id && !o.down) for (const [x, z] of pieceSquares(o)) taken.add(squareKey(x, z));
  return taken;
}
function _trFree(size, x, z, board, taken) {
  if (x < 0 || z < 0 || x + size > board.w || z + size > board.h) return false;
  return pieceSquares({ x, z, size }).every(([a, b]) => !taken.has(squareKey(a, b))) && !_trSplit(taken, x, z, size, size);
}

function fitsAt(piece, x, z, board, others, blocked) {
  return _trFree(piece.size, x, z, board, _trTaken(piece, others, blocked));
}

// Every square the piece can walk to, with the feet it costs and the square it came from.
// Each step is 5 ft, diagonals too. Diagonals can't cut the corner of a wall, but can slip between creatures.
function reachable(piece, feet, board, others, blocked) {
  const taken = _trTaken(piece, others, blocked), size = piece.size;
  const found = new Map([[squareKey(piece.x, piece.z), { feet: 0, from: null }]]);
  const queue = [[piece.x, piece.z]];
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i], from = squareKey(x, z), cost = found.get(from).feet + 5;
    if (cost > feet) break; // breadth-first: everything after this costs at least as much
    for (const [dx, dz] of _TR_STEPS) {
      const nx = x + dx, nz = z + dz, key = squareKey(nx, nz);
      if (found.has(key) || !_trFree(size, nx, nz, board, taken)) continue;
      if (_trSplit(blocked, Math.min(x, nx), Math.min(z, nz), size + Math.abs(dx), size + Math.abs(dz))) continue;
      if (dx && dz && !(_trFree(size, nx, z, board, blocked) && _trFree(size, x, nz, board, blocked))) continue;
      found.set(key, { feet: cost, from });
      queue.push([nx, nz]);
    }
  }
  return found;
}

function pathTo(map, key) {
  const path = [];
  for (let k = map.has(key) ? key : null; k; k = map.get(k).from) path.unshift(k.split(',').map(Number));
  return path;
}

// The free spot nearest to x, z, or null when the piece fits nowhere
function placeNear(piece, x, z, board, others, blocked) {
  const taken = _trTaken(piece, others, blocked);
  let best = null, bestFar = Infinity;
  for (let b = 0; b < board.h; b++) for (let a = 0; a < board.w; a++) {
    const far = (a - x) ** 2 + (b - z) ** 2;
    if (far < bestFar && _trFree(piece.size, a, b, board, taken)) { best = [a, b]; bestFar = far; }
  }
  return best;
}

// How many squares a picture covers when it is `across` squares wide. Tall pictures get fewer, so all of it fits;
// one more than ten times as tall as wide is drawn smaller on the narrowest board.
function pictureBoard(across, width, height) {
  const ratio = width > 0 && height > 0 ? height / width : 1;
  let w = _trWhole(across, 4, 40, 22);
  if (w * ratio > 40) w = Math.max(4, Math.floor(40 / ratio));
  return { w, h: _trWhole(w * ratio, 4, 40, 16) };
}

// across: how many squares wide the whole picture is, in parts of a square too. The board is the nearest whole number.
function pictureFit(across, nudgeX, nudgeZ, width, height) {
  const ratio = width > 0 && height > 0 ? height / width : 1, a = Math.min(_trNumber(across, 4, 40, 22), Math.max(4, 40 / ratio));
  return { across: a, nudgeX, nudgeZ, w: _trWhole(a + nudgeX, 4, 40, 22), h: _trWhole(a * ratio + nudgeZ, 4, 40, 16) };
}
// A box was drawn over count squares (across) of the picture. Gives the size and nudges that make the grid fall on them,
// or null when that can't be right. Both sides of the box are used, so a shaky hand matters less.
function lineUp(map, pic, box, count) {
  const wide = Math.abs(box.x1 - box.x0), deep = Math.abs(box.z1 - box.z0), ratio = pic.h / pic.w; if (!(count >= 1) || !(wide > .2) || !(deep > .2)) return null;
  const rows = Math.max(1, Math.round(deep / (wide / count))), size = (wide + deep) / (count + rows), across = (map.across || map.w) / size;
  if (!(across >= 4 && across <= 40.49 && across * ratio <= 40.49)) return null;
  const nudge = (a, b, was, n) => { const first = ((a + b) / 2 - was) / size - n / 2; return Math.round(first) - first; };   // how far the first line is from a whole square
  const nudgeX = nudge(box.x0, box.x1, map.nudgeX, count), nudgeZ = nudge(box.z0, box.z1, map.nudgeZ, rows);
  return { across, nudgeX, nudgeZ, w: _trWhole(across + nudgeX, 4, 40, 22), h: _trWhole(across * ratio + nudgeZ, 4, 40, 16) };
}

// A shown picture: whole, as big as fits, at most 2.5 times its real size
function fitPicture(picW, picH, boxW, boxH) {
  const k = Math.max(0, Math.min(boxW / picW, boxH / picH, 2.5));
  return { w: Math.round(picW * k), h: Math.round(picH * k) };
}
// Pressing someone: on stage and speaking, then off. With four there, the quiet one who came first makes room.
function stagePress({ people, speaker }, person) {
  const list = people.slice(), i = list.findIndex(p => p.id === person.id);
  if (i >= 0 && person.id !== speaker) return { people: list, speaker: person.id };
  if (i >= 0) { list.splice(i, 1); return { people: list, speaker: list.length ? list[list.length - 1].id : '' }; }
  if (list.length >= 4) list.splice(list.findIndex(p => p.id !== speaker), 1);
  return { people: [...list, person], speaker: person.id };
}

// ── Cleaning stored records ──
function _trNumber(value, min, max, fallback) {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}
function _trWhole(value, min, max, fallback) { return Math.round(_trNumber(value, min, max, fallback)); }
// Ids end up in onclick handlers and record names, so only plain characters pass
function _trId(value) { return typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : ''; }

// What is built on a map, one letter a square, rows joined by '/', '' when there is nothing. Because the rows are
// kept apart, a board can get bigger or smaller and everything stays where it was. The letters are in table-build-rules.js.
const TABLE_LAYERS = {
  floor: 'gpwstocmrnul', things: 'wdoultrpbcksehafBPWCHQ789TijnyNxzAEKRLSDMVmOYgqXvGJUZ123456' + 'αβγδεζηθικλμνξπρστφχψωΓΔΘΛΞΠΣΦΨΩбгджзцшщюя',
  tops: 'wdoulBPWHFIQ789', sides: 'wdoulBPWHFIQ789', turns: 'nesw', rugs: 'rbgonk',
};
function layerSize(map, layer) { return [map.w + (layer === 'sides' ? 1 : 0), map.h + (layer === 'tops' ? 1 : 0)]; }
function _trLayer(text, layer, board) {
  if (typeof text !== 'string' || !text) return '';
  const [w, h] = layerSize(board, layer), from = text.slice(0, 4000).split('/'), rows = [];
  for (let z = 0; z < h; z++) { let row = ''; for (let x = 0; x < w; x++) { const c = (from[z] || '')[x]; row += c && TABLE_LAYERS[layer].includes(c) ? c : '.'; } rows.push(row); }
  const clean = rows.join('/'); return /[^./]/.test(clean) ? clean : '';
}

// Nudges line a picture up with the grid, in fractions of a square
function cleanMap(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, size = { w: _trWhole(r.w, 4, 40, 22), h: _trWhole(r.h, 4, 40, 16) }, across = r.ground === 'picture' ? _trNumber(r.across, 4, 40.5, 0) : 0;
  return {
    name: (typeof r.name === 'string' && r.name.trim().slice(0, 80)) || 'New map',
    ...size,
    ground: TABLE_GROUNDS.includes(r.ground) ? r.ground : 'grass',
    picture: _trId(r.picture),
    ...(across ? { across } : {}),
    nudgeX: _trNumber(r.nudgeX, -0.5, 0.5, 0),
    nudgeZ: _trNumber(r.nudgeZ, -0.5, 0.5, 0),
    ...Object.fromEntries(Object.keys(TABLE_LAYERS).map(k => [k, _trLayer(r[k], k, size)])),
  };
}

// Position, size and movement used only: HP and names are never stored on the map. Null when the id is unsafe.
function cleanPiece(raw, board) {
  const id = _trId(raw && raw.id);
  if (!id) return null;
  const size = _trWhole(raw.size, 1, 4, 1);
  const piece = { id, x: _trWhole(raw.x, 0, board.w - size, 0), z: _trWhole(raw.z, 0, board.h - size, 0), size };
  if (typeof raw.turn === 'string' && /^\d{1,6}:[A-Za-z0-9_-]{1,80}$/.test(raw.turn) && raw.used > 0) {
    piece.used = _trWhole(raw.used, 0, 10000, 0);
    piece.turn = raw.turn;
  }
  return piece;
}

// A picture kept with the campaign: embedded, never a web address, and small enough for a database record
function _trPicture(data) {
  return typeof data === 'string' && data.length <= 940000 && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(data) ? data : '';
}
function _trText(value, max) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }

function cleanPicture(raw) {
  const data = _trPicture(raw && raw.data);
  if (!data) return null;
  return { name: _trText(raw.name, 80), data, w: _trWhole(raw.w, 1, 4096, 1), h: _trWhole(raw.h, 1, 4096, 1), cutOut: !!raw.cutOut };
}

// A prepared scene: the big picture is its own record, so a list of scenes stays light
function cleanScene(raw) {
  const picture = _trId(raw && raw.picture);
  return picture ? { title: _trText(raw.title, 120), picture, thumb: _trPicture(raw.thumb), fill: !!raw.fill } : null;
}

// What everyone sees right now. A player's page shows nothing that hasn't been through these.
function cleanShown(raw) {
  const p = raw && raw.on === true ? cleanPicture(raw) : null;
  return p && { on: true, id: _trId(raw.id), title: _trText(raw.title, 120), fill: !!raw.fill, data: p.data, w: p.w, h: p.h };
}
function cleanStage(raw) {
  const list = raw && Array.isArray(raw.people) ? raw.people : [], seen = new Set(), people = [];
  for (const p of list) {
    const id = _trId(p && p.id), pic = _trPicture(p && p.pic);
    if (!id || !pic || seen.has(id) || people.length === 4) continue;
    seen.add(id); people.push({ id, name: _trText(p.name, 40), pic, card: !!p.card });
  }
  return { people };
}
function cleanWords(raw) { return { speaker: _trId(raw && raw.speaker), words: _trText(raw && raw.words, 240) }; }

if (typeof module !== 'undefined') {
  module.exports = { TABLE_GROUNDS, TABLE_LAYERS, layerSize, pieceSize, walkSpeed, squareKey, pieceSquares, fitsAt, reachable, pathTo, placeNear, pictureBoard, pictureFit, lineUp, fitPicture, stagePress, cleanMap, cleanPiece, cleanPicture, cleanScene, cleanShown, cleanStage, cleanWords, _trId, _trText, _trNumber, _trWhole };
}
