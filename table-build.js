// ── Tabletop Building ────────────────────────────────────────────────────────
// The Build drawer: what to paint with, and ready-made maps. What a stroke does is in table-build-rules.js, and the
// dragging itself in table-view.js. The brush is kept in memory only.

const BUILD_PAGES = {
  things: { name: 'Place', tiles: { wall: 'Wall', door: 'Door', locked: 'Locked door', line: 'Thin wall', lineDoor: 'Thin door', lineLocked: 'Thin locked door', tree: 'Tree', rock: 'Rock', pillar: 'Pillar', table: 'Table', chest: 'Chest', barrel: 'Barrel', shelf: 'Shelf', bed: 'Bed', stairs: 'Stairs', torch: 'Torch', fire: 'Campfire' } },
  floor: { name: 'Ground', tiles: { grass: 'Grass', path: 'Path', water: 'Water', sand: 'Sand', stone: 'Stone', wood: 'Wood' } },
  ready: { name: 'Ready-made' },
};
const BUILD_HINTS = {
  wall: 'Drag to draw a run of walls.', line: 'Drag along the lines of the grid. Good for walls on your own map picture.', lineDoor: 'Press a line of the grid, or a thin wall, to put a door there.', lineLocked: 'Press a line of the grid, or a thin wall, to put a locked door there.',
  door: 'Press a wall to put a door in it. Outside Build, press a door to open or close it.', locked: 'You can open it, and it stays locked when you close it again.',
  rub: 'Takes away what you press first: a thin wall, things, or the ground you painted.',
};
let _bld = { page: 'things', what: 'wall', wide: false };
function tableBrush() { return { what: _bld.what, wide: _bld.wide }; }
function setBuildPage(page) {
  _bld.page = page; const tiles = BUILD_PAGES[page].tiles;
  if (tiles && _bld.what !== 'rub' && !tiles[_bld.what]) _bld.what = Object.keys(tiles)[0];
  renderApp();
}
function setBuildBrush(what) { _bld.what = what; renderApp(); }
function setBuildWide(wide) { _bld.wide = wide; renderApp(); }

function _tableBuildHtml() {
  const pics = tableView.photos(), { tiles } = BUILD_PAGES[_bld.page];
  const seg = (label, list, now, call) => `<div class="stg-seg bld-seg" role="group" aria-label="${label}">${list.map(([v, n]) => `<button data-k="bld-${call}-${v}" aria-pressed="${v === now}" onclick="${call}(${typeof v === 'boolean' ? v : `'${v}'`})">${n}</button>`).join('')}</div>`;
  const tile = (key, name, call, on, mark = '') => `<button class="bld-tile" data-k="bld-${key}"${on === undefined ? '' : ` aria-pressed="${on}"`} onclick="${call}"><i>${pics[key] ? `<img src="${pics[key]}" alt="">` : mark}</i>${name}</button>`;
  return `<section class="tbl-maps tbl-build"><h2>Build the map</h2>
    ${seg('What to build', Object.entries(BUILD_PAGES).map(([k, p]) => [k, p.name]), _bld.page, 'setBuildPage')}
    ${tiles ? `<p>${_bld.what !== 'rub' && _bld.page === 'floor' ? 'Drag to paint.' : BUILD_HINTS[_bld.what] || 'Press or drag to put some down.'}</p>
      ${_bld.page === 'floor' ? seg('Size of the brush', [[false, 'One square'], [true, 'Three by three']], _bld.wide, 'setBuildWide') : ''}
      <div class="bld-tiles">${Object.entries(tiles).map(([k, n]) => tile(k, n, `setBuildBrush('${k}')`, _bld.what === k)).join('')}${tile('rub', 'Rub out', "setBuildBrush('rub')", _bld.what === 'rub', '×')}</div>
      <p>Right-drag slides the map. Hold Shift and drag to turn it.</p>`
    : `<p>This replaces what is on the map now. Undo brings it back.</p>
      <div class="bld-tiles two">${Object.entries(BUILD_READY).map(([k, n]) => tile('map-' + k, n, `fillTableMap('${k}')`)).join('')}${tile('map-empty', 'Clear everything', "fillTableMap('empty')", undefined, '×')}</div>
      <p>Press Random dungeon again for a different one. It fills the whole map, so a bigger map gets more rooms. Change the size under Maps.</p>`}
  </section>`;
}
function fillTableMap(kind) {
  if (!tableView.loaded()) return tableView.notYet();
  const { id, shown, ...now } = tableView.map();
  tableView.putMap(id, { ...now, ...clearUnder(readyMap(kind, now.w, now.h, Math.random() * 1e9), tableView.stands()) }); renderApp();
}
