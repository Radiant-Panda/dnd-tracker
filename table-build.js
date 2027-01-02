// ── Tabletop Building ────────────────────────────────────────────────────────
// The Build drawer: what to paint with, and ready-made maps. What a stroke does is in table-build-rules.js, and the
// dragging itself in table-view.js. The brush is kept in memory only.

const BUILD_PAGES = {
  walls: { name: 'Walls' },
  floor: { name: 'Ground', tiles: { grass: 'Grass', path: 'Path', mud: 'Mud', sand: 'Sand', snow: 'Snow', water: 'Water', lava: 'Lava', stone: 'Stone', cobbles: 'Cobbles', wood: 'Wood', marble: 'Marble' } },
  rugs: { name: 'Rugs', tiles: { rugRed: 'Red rug', rugBlue: 'Blue rug', rugGreen: 'Green rug', rugRound: 'Round rug', runner: 'Runner', bearskin: 'Bearskin' } },
  home: { name: 'Home, tavern', tiles: { table: 'Round table', longTable: 'Long table', chair: 'Chair', stool: 'Stool', bench: 'Bench', armchair: 'Armchair', sofa: 'Sofa', counter: 'Bar counter', wineRack: 'Wine rack', bed: 'Bed', doubleBed: 'Double bed', dresser: 'Dresser', wardrobe: 'Wardrobe', mirror: 'Mirror', bath: 'Bath', desk: 'Desk', shelf: 'Bookshelf', piano: 'Piano', hearth: 'Fireplace', stove: 'Stove', cauldron: 'Cauldron', pottedPlant: 'Potted plant', chest: 'Chest', barrel: 'Barrel' } },
  temple: { name: 'Temple', tiles: { altar: 'Altar', pew: 'Pew', lectern: 'Lectern', font: 'Font', prayerCandles: 'Prayer candles', candles: 'Candles', banner: 'Holy banner', bell: 'Bell', statue: 'Statue', pillar: 'Pillar', throne: 'Throne', sarcophagus: 'Sarcophagus', coffin: 'Coffin', grave: 'Grave' } },
  town: { name: 'Town, docks', tiles: { stall: 'Market stall', lampPost: 'Lamp post', cart: 'Cart', sign: 'Signpost', well: 'Well', fountain: 'Fountain', barrel: 'Barrel', crate: 'Crates', sacks: 'Sacks', hay: 'Hay bales', trough: 'Trough', anvil: 'Anvil', boat: 'Rowing boat', crane: 'Crane', fishBarrels: 'Fish barrels' } },
  dungeon: { name: 'Dungeon', tiles: { stairs: 'Stairs', pillar: 'Pillar', torch: 'Torch', statue: 'Statue', trapdoor: 'Trapdoor', cage: 'Cage', weapons: 'Weapon rack', dummy: 'Training dummy', alchemy: 'Alchemy table', magicCircle: 'Magic circle', portal: 'Portal', crystals: 'Crystals', web: 'Spider web', rubble: 'Rubble', bones: 'Bones', coffin: 'Coffin', gold: 'Treasure', chest: 'Chest' } },
  garden: { name: 'Garden', tiles: { flowers: 'Wild flowers', roses: 'Roses', tulips: 'Tulips', sunflowers: 'Sunflowers', lavender: 'Lavender', flowerBed: 'Flower bed', planter: 'Planter', pottedPlant: 'Potted plant', bush: 'Bush', fountain: 'Fountain', gardenBench: 'Garden bench', well: 'Well' } },
  wild: { name: 'Wild', tiles: { tree: 'Pine', oak: 'Oak', deadTree: 'Dead tree', bush: 'Bush', flowers: 'Wild flowers', tallGrass: 'Tall grass', reeds: 'Reeds', lilyPads: 'Lily pads', mushrooms: 'Mushrooms', stump: 'Stump', log: 'Fallen log', rock: 'Rock', fire: 'Campfire', tent: 'Tent' } },
  ready: { name: 'Ready-made' },
};
// name: [as a block, as a thin line]
const BUILD_WALLS = { Stone: ['wall', 'line'], Brick: ['brickWall', 'lineBrick'], Timber: ['timberWall', 'lineTimber'], Planks: ['plankWall', 'linePlank'], Cave: ['caveWall', ''], Hedge: ['hedge', 'lineHedge'], Fence: ['', 'lineFence'], 'Iron bars': ['', 'lineBars'],
  Door: ['door', 'lineDoor'], 'Locked door': ['locked', 'lineLocked'], Gate: ['gate', 'lineGate'], Window: ['window', 'lineWindow'], Archway: ['arch', 'lineArch'] };
let _bld = { page: 'walls', what: 'wall', thin: false, wide: false };
function tableBrush() { return { what: _bld.what, wide: _bld.wide }; }
function _buildTiles() { return _bld.page === 'walls' ? Object.fromEntries(Object.entries(BUILD_WALLS).filter(([, w]) => w[+_bld.thin]).map(([name, w]) => [w[+_bld.thin], name])) : BUILD_PAGES[_bld.page].tiles; }
function setBuildPage(page) {
  _bld.page = page; const tiles = _buildTiles();
  if (tiles && _bld.what !== 'rub' && !tiles[_bld.what]) _bld.what = Object.keys(tiles)[0];
  renderApp();
}
function setBuildBrush(what) { _bld.what = what; renderApp(); }
function setBuildWide(wide) { _bld.wide = wide; renderApp(); }
// The same style, as the other sort of wall
function setBuildThin(thin) { const twin = Object.values(BUILD_WALLS).find(w => w.includes(_bld.what)); _bld.thin = thin; if (_bld.what !== 'rub') _bld.what = (twin && twin[+thin]) || (thin ? 'line' : 'wall'); renderApp(); }

function _buildHint() {
  const w = _bld.what;
  if (w === 'rub') return 'Takes away what you press first: a thin wall, things, a rug, or the ground you painted.';
  if (_bld.page === 'floor') return 'Drag to paint.';
  if (_bld.page === 'rugs') return 'Drag to make the rug bigger. It lies on any ground, and furniture can stand on it.';
  if (_bld.page !== 'walls') return ['longTable', 'counter', 'pew', 'sofa'].includes(w) ? `Drag to make it longer. Press it again to turn the whole row round.${w === 'pew' ? ' Pews look at the altar.' : ''}` : w === 'bench' ? 'Drag to make it longer.' : 'Press to put it down. Press it again to turn it.';
  if (/locked/i.test(w)) return 'Press a wall to put it there. You can open it, and it stays locked when you close it again.';
  if (/door|gate|window|arch/i.test(w)) return 'Press a wall to put it there. Outside Build, press a door or gate to open and close it.';
  return _bld.thin ? 'Drag from the lit line. The wall follows the grid and turns when you do. Good for walls on your own map picture.' : 'Drag to draw a run of walls.';
}
function _tableBuildHtml() {
  const tiles = _buildTiles(), pics = tableView.photos(tiles ? Object.keys(tiles) : Object.keys(BUILD_READY).map(k => 'map-' + k));
  const seg = (label, list, now, call, more = '') => `<div class="stg-seg bld-seg${more}" role="group" aria-label="${label}">${list.map(([v, n]) => `<button data-k="bld-${call}-${v}" aria-pressed="${v === now}" onclick="${call}(${typeof v === 'boolean' ? v : `'${v}'`})">${n}</button>`).join('')}</div>`;
  const tile = (key, name, call, on, mark = '') => `<button class="bld-tile" data-k="bld-${key}"${on === undefined ? '' : ` aria-pressed="${on}"`} onclick="${call}"><i>${pics[key] ? `<img src="${pics[key]}" alt="">` : mark}</i>${name}</button>`;
  return `<section class="tbl-maps tbl-build"><h2>Build the map</h2>
    ${seg('What to build', Object.entries(BUILD_PAGES).map(([k, p]) => [k, p.name]), _bld.page, 'setBuildPage', ' bld-pages')}
    ${tiles ? `${_bld.page === 'walls' ? seg('Sort of wall', [[false, 'Thick blocks'], [true, 'Thin, on the lines']], _bld.thin, 'setBuildThin') : _bld.page === 'floor' || _bld.page === 'rugs' ? seg('Size of the brush', [[false, 'One square'], [true, 'Three by three']], _bld.wide, 'setBuildWide') : ''}
      <p>${_buildHint()}</p>
      <div class="bld-tiles">${Object.entries(tiles).map(([k, n]) => tile(k, n, `setBuildBrush('${k}')`, _bld.what === k)).join('')}${tile('rub', 'Rub out', "setBuildBrush('rub')", _bld.what === 'rub', '×')}</div>
      <p>Right-drag slides the map. Hold Shift and drag to turn it.</p>`
    : `<p>This replaces what is on the map now. Undo brings it back.</p>
      <div class="bld-tiles two">${Object.entries(BUILD_READY).map(([k, n]) => tile('map-' + k, n, `fillTableMap('${k}')`)).join('')}${tile('map-empty', 'Clear everything', "fillTableMap('empty')", undefined, '×')}</div>
      <p>Press Random dungeon again for a different one. It fills the whole map, so a bigger map gets more rooms. Change the size under Maps.</p>`}
  </section>`;
}
// A map picture is only replaced after asking
function fillTableMap(kind) {
  if (!tableView.loaded()) return tableView.notYet();
  const at = tableView.map(); if (at.ground !== 'picture' || !BUILD_READY[kind]) return _fillTableMap(kind);
  showConfirm(`Replace your picture with a ready-made map? "${at.name}" loses its picture and what you built on it. Undo brings it back.`, () => tableView.map().id === at.id && _fillTableMap(kind));
}
function _fillTableMap(kind) {
  if (!tableView.loaded()) return tableView.notYet();
  const { id, shown, ...now } = tableView.map();
  tableView.putMap(id, { ...now, ...clearUnder(readyMap(kind, now.w, now.h, Math.random() * 1e9), tableView.stands()) }); renderApp();
}
