// ── Tabletop View ────────────────────────────────────────────────────────────
// The Tabletop section of a campaign: the 3D scene and the controls around it. Who is fighting, HP, conditions and turns
// are always read from the fight; the map only knows where everyone stands (table-store.js).
//
// There is one canvas for as long as the page is open. renderApp() replaces the page's HTML, so mountTable() puts
// that canvas back afterwards. Nothing is drawn unless something changed: every change calls draw().

// ── Who is who ──
// Characters and companions keep their place on a map from one fight to the next, so their piece is named after them
function _pieceId(cb) {
  return cb.piece ? cb.piece : cb.charId ? 'pc-' + cb.charId : cb.companionId ? 'co-' + cb.companionId : cb.ownCompanion ? 'oc-' + cb.ownCompanion.companionId : cb.id;
}
function _rowSpeed(cb) { const ch = db.characters[cb.charId]; return ch ? walkSpeed(ch.combat?.speed) : walkSpeed(_rowStatBlock(cb)?.speed); }
function _rowSize(cb) { return cb.charId ? 1 : pieceSize(_rowStatBlock(cb)?.size); }
// "Dire Wolf|XMM" for anything that has, or can be given, a monster's picture
function _rowMonster(cb) {
  if (cb.charId || cb.type === 'player') return '';
  const own = _ownForRow(cb); if (own) return own.oc.templateKey || '';
  if (cb.monster) return cb.monster;
  const linked = (db.companions || {})[cb.companionId] || db.npcs[cb.npcId];
  return artFind(linked ? linked.statSource : String(cb.name || '').replace(/ \d+$/, ''));
}

// ── The page around the canvas ──
let _tblSide = '';   // what the drawer shows: '', 'panel', 'fight', 'maps', 'build' or 'scenes'. While it is 'build', dragging paints.
function toggleTableSide(side) { _tblSide = _tblSide === side ? '' : side; renderApp(); }

const _TBL_ICONS = {
  free: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  show: '<path d="M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>',
  maps: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  build: '<path d="M3 5h18v14H3zM3 12h18M9 5v7M15 12v7"/>',
  scenes: '<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M16 9.500h.01"/>',
  speak: '<path d="M4 5h16v11h-8l-5 4v-4H4zM8 9h8M8 12h5"/>',
  above: '<path d="M12 3v11M8 10l4 4 4-4M4 17l8 4 8-4"/>',
  fight: '<path d="M5 4l11 11M19 4L8 15M4 14l6 6M20 14l-6 6"/>',
};
function _railButton(icon, label, call, { on, badge, off } = {}) {
  return `<button data-k="rail-${icon}" onclick="${call}"${on === undefined ? '' : ` aria-pressed="${!!on}"`}${off ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${_TBL_ICONS[icon]}</svg>${label}${badge ? `<span class="req-count">${badge}</span>` : ''}</button>`;
}
function _tableTurnsHtml(init, sel) {
  const active = (init.currentIndex || 0) % init.combatants.length;
  return init.combatants.map((cb, i) => {
    const part = cb.maxHP > 0 ? Math.max(0, Math.min(1, cb.hp / cb.maxHP)) : 1;
    return `<button class="tbl-who${i === active ? ' now' : ''}${i === sel ? ' sel' : ''}${cb.maxHP > 0 && cb.hp <= 0 ? ' is-down' : ''}" data-k="who-${esc(cb.id)}"${i === active ? ' aria-current="true"' : ''} title="${esc(cb.name)}" onclick="tableView.select('${esc(jsStr(cb.id))}')">
      <span class="tbl-pic" data-pic="${esc(_pieceId(cb))}">${tableView.face(cb)}<i style="width:${(part * 100).toFixed(1)}%" class="${part <= .5 ? 'is-low' : ''}"></i></span><span class="tbl-who-name">${esc(cb.name)}</span></button>`;
  }).join('');
}
// i is -1 for a party member who stands on the map while there is no fight
function _tableCardHtml(cb, i) {
  const marks = i < 0 ? '' : _conditionRowHtml(i, cb.conditions, { ..._condOpts(cb), noAdd: true }), m = tableView.movement(cb), id = esc(jsStr(_pieceId(cb)));
  const sizes = ['1 square', '2 by 2', '3 by 3', '4 by 4'];
  return `<section class="tbl-card" aria-label="${esc(cb.name)}">
    ${i >= 0 && cb.type === 'monster' && !_combatPictureOwner(cb)?.portrait ? `<button class="tbl-card-pic" data-k="tbl-pic" onclick="pickMonsterPicture('${esc(jsStr(cb.id))}')" title="Choose a picture for every ${esc(cb.name.replace(/ \d+$/, ''))}"><span class="tbl-pic" data-pic="${esc(_pieceId(cb))}">${tableView.face(cb)}</span><small>Change</small></button>` : `<span class="tbl-pic" data-pic="${esc(_pieceId(cb))}">${tableView.face(cb)}</span>`}
    <div class="tbl-card-main"><h2>${esc(cb.name)}</h2><p>Armor ${esc(cb.ac)}, ${!m.placed ? `speed ${m.speed} ft. Press a square to put them down.` : m.used || m.dash ? `${m.left} of ${m.speed} ft left` : `speed ${m.speed} ft`}</p>${marks.trim() ? `<div class="condition-row">${marks}</div>` : ''}</div>
    ${i < 0 ? `<span class="cbt-hp"><span class="cbt-hp-nums"><b>${esc(cb.hp)}</b> / ${esc(cb.maxHP)}</span></span>` : _combatHpHtml(cb, i)}
    <div class="tbl-card-tools">
      ${i < 0 ? '' : `<button class="btn btn-sm" data-k="tbl-panel" aria-expanded="${_tblSide === 'panel'}" onclick="toggleTableSide('panel')">${_tblSide === 'panel' ? 'Close panel' : 'Full panel'}</button>`}
      ${m.placed && m.counts ? `<button class="btn btn-sm" data-k="tbl-dash" aria-pressed="${m.dash}" onclick="tableView.dash('${id}')">${m.dash ? 'Dashing' : 'Dash'}</button>` : ''}
      ${m.placed ? `<select data-k="tbl-size" aria-label="Size of ${esc(cb.name)} on the map" onchange="tableView.resize('${id}',+this.value)">${sizes.map((t, s) => `<option value="${s + 1}"${m.size === s + 1 ? ' selected' : ''}>${t}</option>`).join('')}</select>` : ''}
    </div>
  </section>`;
}
function _tableFightHtml(init) {
  return `<section class="tbl-fight"><h2>Running the fight</h2>
    <div class="cbt-tools"><button class="btn btn-sm" onclick="openMonsterSearchModal()">Find a monster</button><button class="btn btn-sm" onclick="openAddCombatantModal()">Add combatant</button>
      <button class="btn btn-sm" onclick="addAllPcsToInitiative()">Add the party</button><button class="btn btn-sm" onclick="openAoeDamageModal()">Area damage</button>
      <button class="btn btn-sm" onclick="sortInitiative()">Sort by initiative</button><button class="btn btn-sm" onclick="toggleCombatPreview()">See what players see</button>
      <button class="btn btn-sm btn-danger" onclick="clearInitiative()">End combat</button></div>
    <label class="req-auto" title="Apply players' damage and healing as soon as it arrives. Save effects still wait for you to mark saves."><input type="checkbox" id="req-auto-toggle" ${init.autoApply ? 'checked' : ''} onchange="toggleAutoApply()"> Apply what players send by itself</label>
    ${_lastAppliedHtml(init)}${_renderRequestsPanel(init)}${_combatLogHtml(init)}</section>`;
}
// Everyone in the fight who doesn't stand on this map yet. Without a fight, the party.
function _tableTrayHtml(init) {
  const waiting = tableView.waiting(); if (!waiting.length) return '';
  return `<div class="tbl-tray" aria-label="Not on the map yet"><p>Drag onto the map</p><div>${waiting.map(cb => `<button data-k="tray-${esc(cb.id)}" data-tray="${esc(_pieceId(cb))}" title="${esc(cb.name)}" aria-label="${esc(cb.name)}" onclick="tableView.select('${esc(jsStr(cb.id))}')"><span class="tbl-pic" data-pic="${esc(_pieceId(cb))}">${tableView.face(cb)}</span></button>`).join('')}</div>
    <button class="btn btn-sm" data-k="tray-all" onclick="tableView.placeAll()">Place everyone</button></div>`;
}
function renderTable(init) {
  const list = init.combatants || [], sel = list.length ? _combatSelIndex(init) : -1, card = list[sel] || tableView.outsider(), side = list.length || ['maps', 'build', 'scenes'].includes(_tblSide) ? _tblSide : '', building = side === 'build';
  const notes = list.map((cb, i) => _concCheckHtml(cb, i)).join('');
  return `<section class="tbl${side ? ' has-side' : ''}" aria-label="Map">
    <div id="table-slot"></div>
    ${building ? '' : list.length ? `<div class="tbl-top"><div class="tbl-round">Round<b>${esc(init.round)}</b></div><div class="tbl-turns" data-keep="turns">${_tableTurnsHtml(init, sel)}</div>
      <button class="btn btn-primary" data-k="next" onclick="nextTurn()">Next turn</button></div>`
    : `<div class="tbl-top tbl-quiet"><span>No fight right now.</span><button class="btn btn-primary" onclick="addAllPcsToInitiative()">Start one with the party</button><button class="btn" onclick="openMonsterSearchModal()">Find a monster</button><button class="btn" onclick="openAddCombatantModal()">Add combatant</button></div>`}
    <nav class="tbl-rail" aria-label="Map tools">
      ${list.length ? _railButton('free', 'Free', 'tableView.toggleFree()', { on: tableView.free() }) : ''}
      ${_railButton('maps', 'Maps', "toggleTableSide('maps')", { on: side === 'maps' })}
      ${_railButton('build', 'Build', "toggleTableSide('build')", { on: building })}
      ${_railButton('show', tableView.sharing() ? 'Shown' : 'Show players', 'tableView.share()', { on: tableView.sharing() })}
      ${_railButton('scenes', 'Pictures', "toggleTableSide('scenes')", { on: side === 'scenes' })}
      ${_railButton('speak', 'Speak', 'stageView.cast()', { on: stageView.casting() })}
      ${_railButton('undo', 'Undo', 'tableView.undo()', { off: !tableView.canUndo() })}
      ${_railButton('above', 'Above', 'tableView.above()', { on: tableView.camera().flat })}
      ${list.length ? _railButton('fight', 'Fight', "toggleTableSide('fight')", { on: side === 'fight', badge: _reqCampaign === currentCampaignId ? _reqList.length : 0 }) : ''}
    </nav>
    ${notes && !building ? `<div class="tbl-notes">${notes}</div>` : ''}
    ${building ? '' : _tableTrayHtml(init)}
    ${card && !building ? _tableCardHtml(card, list.indexOf(card)) : ''}
    ${side ? `<aside class="tbl-drawer cbt-low" data-keep="${side}">${side === 'panel' ? _combatPanelHtml(init) : side === 'maps' ? _tableMapsHtml() : building ? _tableBuildHtml() : side === 'scenes' ? _tableScenesHtml() : _tableFightHtml(init)}</aside>` : ''}
  </section>`;
}

// What a player sees around the map: whose turn it is, their own piece, and the few things they can do
function renderPlayerTable() {
  const told = tableView.told(); if (!told) return `<div class="empty cbt-empty"><h2>No map right now</h2><p>The map appears here as soon as your GM shows one.</p></div>`;
  const fighters = told.people.filter(p => p.fight), cb = tableView.own(), m = cb && tableView.movement(cb), may = cb && tableView.may(cb.id), more = tableView.owns();
  return `<section class="tbl is-player" aria-label="Map">
    <div id="table-slot"></div>
    ${fighters.length ? `<div class="tbl-top"><div class="tbl-turns" data-keep="turns">${fighters.map(p => `<button class="tbl-who${p.id === told.now ? ' now' : ''}${p.down ? ' is-down' : ''}" data-k="who-${esc(p.id)}"${p.id === told.now ? ' aria-current="true"' : ''} title="${esc(p.name)}" onclick="tableView.lookAt('${esc(p.id)}')">
      <span class="tbl-pic" data-pic="${esc(p.id)}">${tableView.face(p)}<i style="width:${(p.part * 100).toFixed(1)}%" class="${p.part <= .5 ? 'is-low' : ''}"></i></span><span class="tbl-who-name">${esc(p.name)}</span></button>`).join('')}</div></div>` : ''}
    <nav class="tbl-rail" aria-label="Map tools">
      ${_railButton('undo', 'Undo', 'tableView.undo()', { off: !tableView.canUndo() })}
      ${_railButton('above', 'Above', 'tableView.above()', { on: tableView.camera().flat })}
    </nav>
    <section class="tbl-card" aria-label="Your piece">${!cb ? '<p class="tbl-card-wait">Your GM hasn\'t put you on the map yet.</p>' : `
      <span class="tbl-pic" data-pic="${esc(cb.id)}">${tableView.face(cb)}</span>
      <div class="tbl-card-main"><h2>${esc(cb.name)}</h2><p>${told.free ? 'Move freely. Drag your piece, or press a square.' : may ? `Your turn: ${m.left} of ${m.speed} ft left` : 'You can move on your turn.'}</p></div>
      <div class="tbl-card-tools">${may && !told.free ? `<button class="btn btn-sm" data-k="tbl-dash" aria-pressed="${m.dash}"${cb.dash ? ' disabled' : ''} onclick="tableView.dash('${esc(cb.id)}')">${m.dash ? 'Dashing' : 'Dash'}</button>` : ''}
        ${more.length > 1 ? more.filter(p => p.id !== cb.id).map(p => `<button class="btn btn-sm" data-k="own-${esc(p.id)}" onclick="tableView.select('${esc(p.id)}')">${esc(p.name)}</button>`).join('') : ''}</div>`}
    </section>
  </section>`;
}

function renderTabletop(campaign) {
  if (IS_PLAYER_VIEW) return renderPlayerTable();
  const init = campaign.initiative || { round: 1, currentIndex: 0, combatants: [] };
  if (_ensureCombatIds(init)) setTimeout(() => saveData(db));
  _syncLinkedCombatants(init);
  return renderTable(init);
}

// When someone is removed from the fight, or it ends, their piece goes too (app.js calls this)
function _tidyPieces(list) { tableView.tidy(list.map(_pieceId)).catch(e => console.warn('[Table] Pieces not removed:', e)); }

// Called after every renderApp
function mountTable() {
  const slot = document.getElementById('table-slot');
  if (slot) tableView.open(slot); else tableView.close();
  stageView.mount(); tableShare.mount();
}
// Where the turn row and the drawer were scrolled to, so a redraw doesn't jump
const _tblScroll = {};
document.addEventListener('scroll', e => { const k = e.target.dataset?.keep; if (k) _tblScroll[k] = [e.target.scrollLeft, e.target.scrollTop]; }, true);

const tableView = (() => {
  const SORRY = "This browser can't show the 3D map. Combat works without it.";
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const key = squareKey;

  // ── State ──
  let T = null, ren, scene, cam, hemi, sun, boardGroup, groundTex, halo, mark, woodMat, brassMat, baseMat;
  let host = null, canvas, gl = null, status = '';        // status: '', 'loading', 'ready', 'none' (no 3D here) or 'failed' (not downloaded)
  let framesDrawn = 0, queued = false, shown = false;
  const jobs = new Set();
  let camp = null, stops = [], data = {}, mapId = 'first', board = cleanMap(null), boardSig = '', builtSig = '';
  let scenery = null, builtGroup = null, baseCanvas = null, blocked = new Set(), stroke = null, stale = false, owed = false, floorWas = '', beside = false, buildUndo = [], aimMark, boxMark, lining = null, painted = null; const pics = {};
  const figs = new Map();                                   // piece id → figure
  let undos = [], dashed = {}, outside = '', drag = null, lit = new Map(), tiles, way, tag;
  // On a player's page: the board as last heard, their own pieces, the one they picked, and a move the GM's app hasn't answered yet
  const me = () => IS_PLAYER_VIEW;
  let told = null, toldBy = '', picked = '', hold = null, lastMove = null;
  const view = { yaw: .35, pitch: .86, dist: 20, x: 0, z: 0, flat: false };

  // ── Drawing ──
  function draw() { if (status === 'ready' && shown && !queued) { queued = true; requestAnimationFrame(frame); } }
  function frame(now) {
    queued = false; if (!shown) return;
    if (stale) { stale = false; choose(); setBoard(); }     // however fast the brush moves, the map is redrawn once a frame
    jobs.forEach(j => { if (j(now)) jobs.delete(j); });
    aim(); ren.render(scene, cam); framesDrawn++;
    if (jobs.size) draw();
  }
  // Runs fn(0..1) over some time, then end. At once for people who asked for less motion.
  function tween(ms, fn, end) {
    let start; jobs.add(now => { start = start ?? now; const k = calm ? 1 : Math.min((now - start) / ms, 1); fn(k); if (k < 1) return false; if (end) end(); return true; });
    draw();
  }
  const wx = x => x - board.w / 2 + .5, wz = z => z - board.h / 2 + .5;   // a square's middle in the 3D world

  function aim() {
    const p = view.flat ? 1.5 : view.pitch, y = view.flat ? 0 : view.yaw;
    cam.position.set(view.x + Math.sin(y) * Math.cos(p) * view.dist, Math.sin(p) * view.dist, view.z + Math.cos(y) * Math.cos(p) * view.dist);
    cam.lookAt(view.x, 0, view.z);
    figs.forEach(f => {
      f.card.rotation.set(f.down ? -1.45 : view.flat ? -1.15 : 0, y, 0, 'YXZ');
      f.card.position.z = view.flat && !f.down ? f.size * .36 : 0;
    });
  }
  const far = () => Math.max(board.w, board.h * 1.5) * 1.7;
  function keepInside() {
    view.pitch = Math.max(.3, Math.min(1.4, view.pitch)); view.dist = Math.max(6, Math.min(far(), view.dist));
    view.x = Math.max(-board.w / 2, Math.min(board.w / 2, view.x)); view.z = Math.max(-board.h / 2, Math.min(board.h / 2, view.z));
  }

  // ── Starting 3D: once per page ──
  function start() {
    if (status && status !== 'failed') return;
    if (!gl) gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'default' });
    if (!gl) { status = 'none'; return tell(); }
    status = 'loading'; tell();
    const ready = () => { T = window.THREE; build(); status = 'ready'; tell(); sync(); if (building()) renderApp(); };
    if (window.THREE) return ready();
    const s = document.createElement('script');
    s.src = 'lib/three.min.js?v=159'; s.onload = ready;
    s.onerror = () => { s.remove(); status = 'failed'; tell(); };
    document.head.append(s);
  }
  function tell() {
    const box = host.querySelector('.tbl-status');
    box.innerHTML = status === 'none' ? `<p class="tbl-sorry">${SORRY}</p>`
      : status === 'failed' ? '<p class="tbl-sorry">The 3D map could not be downloaded. Check your connection.</p><button class="btn" onclick="tableView.retry()">Try again</button>'
      : status === 'loading' ? '<p>Setting the table</p>' : '';
    canvas.style.visibility = status === 'ready' ? '' : 'hidden';
  }
  function build() {
    ren = new T.WebGLRenderer({ canvas, context: gl, antialias: true });
    ren.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
    ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.15;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(40, 1, .1, 300);
    hemi = new T.HemisphereLight(0xcfe6dc, 0x2a3a26, 1.2);
    sun = new T.DirectionalLight(0xffe3b0, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0008; sun.shadow.normalBias = .03;
    woodMat = new T.MeshStandardMaterial({ color: 0x241d19, roughness: .7 });
    brassMat = new T.MeshStandardMaterial({ color: 0xc9a55c, metalness: .7, roughness: .35 });
    baseMat = new T.MeshStandardMaterial({ color: 0x26302a, metalness: .4, roughness: .45 });
    const ring = (r, color) => { const m = new T.Mesh(new T.RingGeometry(r, r + .14, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color })); m.visible = false; scene.add(m); return m; };
    halo = ring(1.08, 0xffd977); mark = ring(1.3, 0xf3f7f1); halo.position.y = mark.position.y = .05;
    scene.add(hemi, sun, sun.target);
    const many = (geo, mat, n, y) => { const m = new T.InstancedMesh(geo.rotateX(-Math.PI / 2), mat, n); m.position.y = y; m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
    tiles = many(new T.PlaneGeometry(.9, .9), new T.MeshBasicMaterial({ color: 0xe8fff0, transparent: true, opacity: .26, depthWrite: false }), 1600, .025);
    way = many(new T.CircleGeometry(.14, 16), new T.MeshBasicMaterial({ color: 0xffe9a8 }), 400, .045);
    scenery = makeScenery(T);
    aimMark = new T.Mesh(new T.BoxGeometry(1, .03, 1), new T.MeshBasicMaterial({ color: 0xffd977, transparent: true, opacity: .5, depthTest: false })); aimMark.renderOrder = 9; aimMark.visible = false; scene.add(aimMark);
    boxMark = new T.Mesh(new T.BoxGeometry(1, .03, 1), new T.MeshBasicMaterial({ color: 0xffd977, transparent: true, opacity: .42, depthTest: false })); boxMark.renderOrder = 9; boxMark.visible = false; scene.add(boxMark);
    new ResizeObserver(resize).observe(host); resize();
    canvas.addEventListener('webglcontextrestored', () => draw());
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!ren || !w || !h) return;
    ren.setSize(w, h, false); cam.aspect = w / h;
    // The Build drawer stays open while the GM works, so the map is drawn in the middle of what it leaves free
    beside = building() && w > 1000; if (beside) cam.setViewOffset(w, h, 180, 0, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); draw();
  }

  // ── The ground ──
  // The GM's own map picture: one is kept in memory, fetched when its map comes onto the table
  let photo = { id: '', img: null };
  function needPhoto(id) {
    if (photo.id === id) return; photo = { id, img: null }; if (!id) return;
    const mine = photo;
    (me() ? tableStore.get(toldBy, currentCampaignId, 'pics', id) : tableStore.get(_FS_USER, currentCampaignId, 'pictures', id)).then(p => p && loadArt(p.data, { max: 2048, trim: false })).then(got => {
      if (photo !== mine) return; if (!got) throw new Error('missing');
      photo.img = got; if (status === 'ready' && shown) { drawBoard(); draw(); }
    }).catch(e => { console.warn('[Table] Map picture:', e); if (photo === mine) showToast('The picture of this map could not be opened.'); });
  }
  // Which map is on the table. Only looks at the data, so the page around the map is right even before 3D has started.
  function choose() {
    const maps = data.maps || {}, want = data.state?.now?.map;
    mapId = maps[want] ? want : Object.keys(maps).sort()[0] || 'first';
    board = stroke?.id === mapId ? stroke.map : maps[mapId] || { ...cleanMap(null), name: 'First map', ground: 'forest' };
  }
  let drawnSize = '';
  function setBoard() {
    choose(); const next = board, { name, floor, rugs, things, tops, sides, turns, ...base } = next, sig = mapId + JSON.stringify(base), built = [floor, rugs, things, tops, sides, turns].join('|');
    if (sig === boardSig) { if (built !== builtSig || (owed && !stroke)) { builtSig = built; drawBuilt(); } return; }
    builtSig = built;
    const sized = !boardSig || drawnSize !== next.w + 'x' + next.h; drawnSize = next.w + 'x' + next.h;
    boardSig = sig; needPhoto(next.ground === 'picture' ? next.picture : '');
    if (sized) { view.dist = Math.max(board.w, board.h * 1.4) * .9; view.x = view.z = 0; keepInside(); }
    drawBoard();
  }
  function drawBoard() {
    const { w, h } = board, px = Math.min(128, Math.floor((board.ground === 'picture' ? 2048 : 2816) / Math.max(w, h)));
    if (boardGroup) { scene.remove(boardGroup); dispose(boardGroup); }
    boardGroup = new T.Group(); scene.add(boardGroup);
    const c = baseCanvas = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = w * px; c.height = h * px;
    if (board.ground === 'picture') {
      g.fillStyle = '#1b231f'; g.fillRect(0, 0, c.width, c.height);
      if (photo.img) { g.imageSmoothingQuality = 'high'; const tall = photo.img.h / photo.img.w, wide = board.across ? board.across * px : tall > 10 ? c.height / tall : c.width; g.drawImage(photo.img.canvas, board.nudgeX * px, board.nudgeZ * px, wide, wide * tall); }
    } else groundArt.paintGround(g, board, px);
    const top = document.createElement('canvas'); top.width = c.width; top.height = c.height; top.getContext('2d', { willReadFrequently: true });   // kept in ordinary memory: it is sent to the graphics card after every stroke
    groundTex = new T.CanvasTexture(top); groundTex.colorSpace = T.SRGBColorSpace; groundTex.anisotropy = 8; drawBuilt();
    const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; boardGroup.add(m); return m; };
    add(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: groundTex, roughness: .95 }), 0, 0, 0);
    add(new T.BoxGeometry(w + 1, .7, h + 1), woodMat, 0, -.37, 0);
    for (const s of [-1, 1]) {
      add(new T.BoxGeometry(w + 1.2, .35, .5), woodMat, 0, .05, s * (h / 2 + .3)); add(new T.BoxGeometry(.5, .35, h + 1.2), woodMat, s * (w / 2 + .3), .05, 0);
      for (const q of [-1, 1]) add(new T.CylinderGeometry(.42, .42, .5, 20), brassMat, s * (w / 2 + .3), .06, q * (h / 2 + .3));
    }
    const r = Math.max(w, h) * .72;
    sun.position.set(-r * .8, r * 1.35, r * .6);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 }); sun.shadow.camera.updateProjectionMatrix();
    figs.forEach(f => put(f));
  }
  // The floor and everything standing on it. The plain ground underneath is kept, so a brush stroke doesn't paint it again.
  function drawBuilt() {
    // Painting the ground again is the slow part. In the middle of a stroke of walls only their shadow is missing, and that can wait.
    const floors = board.floor + '|' + board.rugs; owed = !!stroke && floors === floorWas; if (!owed) { floorWas = floors; drawGround(); }
    if (builtGroup) { scene.remove(builtGroup); scenery.drop(builtGroup); }
    builtGroup = scenery.meshes(board); scene.add(builtGroup); blocked = mapBlocked(board);
    figs.forEach(f => { if (!f.walking) put(f); });
  }
  // Only the changed piece goes to the graphics card: the whole picture is over 20 MB. False when the card doesn't have the rest yet.
  function sendPart(c, [x0, y0, x1, y1]) {
    const there = ren.properties.get(groundTex); if (!there.__webglTexture || there.__version !== groundTex.version) return false;
    const piece = document.createElement('canvas'); piece.width = x1 - x0; piece.height = y1 - y0; piece.getContext('2d', { willReadFrequently: true }).drawImage(c, -x0, -y0);
    ren.state.activeTexture(ren.getContext().TEXTURE0);   // three.js forgets this when the ground is already in place, and would write over another texture
    ren.copyTextureToTexture(new T.Vector2(x0, c.height - y1), new T.CanvasTexture(piece), groundTex); return true;
  }
  function drawGround() {
    const { w, h } = board, c = groundTex.image, px = c.width / w, g = c.getContext('2d'), whole = [0, 0, w, h], plain = liningUp();
    // Only the squares that changed are painted again. painted: what this canvas shows now.
    const part = painted?.on === c && !plain ? groundArt.changed(painted.map, board) : whole; painted = plain ? null : { on: c, map: board }; if (!part) return;
    g.save(); g.beginPath(); g.rect(part[0] * px, part[1] * px, (part[2] - part[0]) * px, (part[3] - part[1]) * px); g.clip();
    g.drawImage(baseCanvas, 0, 0); paintFloor(g, board, px, part);
    if (plain) { g.restore(); groundTex.needsUpdate = true; return; }   // only the picture's own squares show
    g.strokeStyle = 'rgba(12,20,12,.34)'; g.lineWidth = Math.max(1, px / 42); g.beginPath();
    for (let x = 0; x <= w; x++) { g.moveTo(x * px, 0); g.lineTo(x * px, h * px); }
    for (let z = 0; z <= h; z++) { g.moveTo(0, z * px); g.lineTo(w * px, z * px); }
    g.stroke(); g.restore();
    if (part === whole || !sendPart(c, part.map(v => v * px))) groundTex.needsUpdate = true;
  }
  function dispose(group) {
    const shared = [woodMat, brassMat, baseMat];
    group.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); [].concat(o.material).forEach(m => { if (shared.includes(m)) return; if (m.map) m.map.dispose(); m.dispose(); }); });
  }

  // ── Pictures: own portrait, a picture kept for that monster, 5etools, then the app's drawing ──
  const art = new Map();                                    // what it is → { art, face } once it has arrived
  const artId = name => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').split('|').map((s, i) => i ? s.replace(/[^A-Za-z0-9]/g, '') : s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100)).join('_');
  function drawingOf(cb) { return cb.piece ? (cb.party ? Look.shade() : Look.creature('figure')) : cb.charId || cb.type === 'player' ? Look.shade() : Look.creature(_creatureKind(cb)); }
  // The app's drawings are coloured by the theme through the page; on their own they need the colours written in
  function drawingUrl(svg) {
    const css = getComputedStyle(document.documentElement), colour = s => s.replace(/var\((--[\w-]+)\)/g, (_, v) => css.getPropertyValue(v).trim() || '#888');
    const style = '<style>.creature{fill:color-mix(in srgb,var(--bg) 90%,#000);stroke:var(--gold-lt);stroke-width:1.2}.creature ellipse{stroke:none}.creature .rim{fill:none;stroke-opacity:.55;stroke-width:1.5}.creature .lit{fill:var(--gold-lt);stroke:none;opacity:.5}</style>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(colour(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="440" ').replace('<defs>', style + '<defs>')));
  }
  async function monsterArt(name, gm, campId) {
    const id = artId(name), kept = await tableStore.get(gm, campId, 'art', id).catch(() => null);
    if (kept) return loadArt(kept.data);
    const url = artUrl(...name.split('|')); if (!url) return null;
    const got = await loadArt(url), pic = { name: name.split('|')[0], data: got.canvas.toDataURL('image/webp', .9), w: got.w, h: got.h, cutOut: got.cutOut };
    // The GM may have chosen their own picture while this one was on its way
    const own = await tableStore.get(gm, campId, 'art', id).catch(() => null); if (own) return loadArt(own.data);
    tableStore.save(gm, campId, 'art', id, pic).catch(e => console.warn('[Table] Picture not kept:', e));
    return got;
  }
  // A player's page: the one small copy the GM's app made of it
  function toldArt(cb) {
    const k = cb.pic || 'none' + !!cb.party + getComputedStyle(document.documentElement).getPropertyValue('--bg'); let entry = art.get(k); if (entry) return entry;
    entry = { art: null, face: '' }; art.set(k, entry); const gm = toldBy, campId = currentCampaignId;
    (async () => {
      const kept = cb.pic ? await tableStore.get(gm, campId, 'pics', cb.pic).catch(() => null) : null, got = kept && await loadArt(kept.data).catch(() => null);
      if (got) entry.face = kept.data; else if (cb.pic) setTimeout(() => { if (art.get(k) === entry) { art.delete(k); sync(); } }, 4000);   // not there yet: the drawing stands in, and it is asked for again
      entry.art = got || await loadArt(drawingUrl(drawingOf(cb))); if (art.get(k) === entry) { faces(); sync(); }
    })().catch(e => console.warn('[Table] No picture:', e));
    return entry;
  }
  // real: the picture itself once it is in, null when there is only a drawing
  function artOf(cb) {
    if (cb.piece) return toldArt(cb);
    const portrait = _combatPictureOwner(cb)?.portrait || '', monster = _rowMonster(cb), drawing = drawingOf(cb);
    const k = [_FS_USER, currentCampaignId, portrait, monster, portrait ? '' : getComputedStyle(document.documentElement).getPropertyValue('--bg'), _creatureKind(cb)].join('|');
    let entry = art.get(k); if (entry) return entry;
    entry = { art: null, face: '' }; art.set(k, entry);
    const gm = _FS_USER, campId = currentCampaignId;
    (async () => {
      let got = null;
      // A slow site must not leave an empty base: the drawing stands in until the picture arrives
      const wait = setTimeout(() => loadArt(drawingUrl(drawing)).then(d => { if (!entry.art && art.get(k) === entry) { entry.art = d; sync(); } }).catch(() => {}), 500);
      if (portrait) got = await loadArt(portrait).catch(() => null);
      if (!got && monster) got = await monsterArt(monster, gm, campId).catch(() => null);
      if (got) entry.face = got.canvas.toDataURL('image/webp', .85);
      entry.real = got || null; tableShare.soon();
      clearTimeout(wait); entry.art = got || entry.art || await loadArt(drawingUrl(drawing));
      if (art.get(k) === entry) { faces(); sync(); }
    })().catch(e => console.warn('[Table] No picture:', e));
    return entry;
  }
  // The same picture, bigger, for someone on stage
  async function standing(cb) {
    await loadArtIndex();
    const portrait = _combatPictureOwner(cb)?.portrait, monster = _rowMonster(cb);
    return (portrait && await loadArt(portrait, { max: 900 }).catch(() => null)) || (monster && await monsterArt(monster, _FS_USER, currentCampaignId).catch(() => null)) || loadArt(drawingUrl(drawingOf(cb)));
  }
  // The picture in the turn row and on the card: what stands on the map, or what the list shows
  function face(cb) {
    if (cb.piece) return toldArt(cb).face ? `<img src="${toldArt(cb).face}" alt="">` : drawingOf(cb);
    const own = _combatPictureOwner(cb)?.portrait, url = !own && artReady() && artOf(cb).face;
    return url ? `<img src="${url}" alt="">` : _combatPicture(cb);
  }
  function faces() {
    for (const cb of people()) document.querySelectorAll(`[data-pic="${CSS.escape(_pieceId(cb))}"]`).forEach(el => { const bar = el.querySelector(':scope > i'); el.innerHTML = face(cb); if (bar) el.append(bar); });
    stageView.draw();
  }

  // ── Figures ──
  function makeFig(id, size) {
    const g = new T.Group(), r = size * .43, f = { id, g, size, r, card: new T.Group(), ring: null, art: null, hp: -1, x: 0, z: 0 };
    const base = new T.Mesh(new T.CylinderGeometry(r, r * 1.06, .12, 40), baseMat); base.position.y = .07; base.castShadow = base.receiveShadow = true;
    f.ring = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff })); f.ring.rotation.x = -Math.PI / 2; f.ring.position.y = .14;
    f.card.position.y = .13; g.add(base, f.ring, f.card); g.traverse(o => { o.userData.fig = f; });
    scene.add(g); figs.set(id, f); return f;
  }
  function dropFig(f) { scene.remove(f.g); dispose(f.g); figs.delete(f.id); }
  const lift = (size, x, z) => size === 1 ? SCENERY_TOP[thingAt(board, x, z)] || 0 : 0;   // standing on a table, or up on a wall
  function put(f) { const o = (f.size - 1) / 2; f.walking = false; f.g.position.set(wx(f.x) + o, lift(f.size, f.x, f.z), wz(f.z) + o); }
  // A cut-out stands by its own outline; anything else becomes a card in the picture's own shape
  function dress(f, got) {
    dispose(f.card); f.card.clear(); f.art = got; if (!got) return;
    const a = got.w / got.h, S = f.size, h = Math.min(S * (S > 1 ? 1.35 : 2.05), S * 1.16 / a), w = h * a;
    const tex = new T.CanvasTexture(got.canvas); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const faceMat = new T.MeshBasicMaterial({ map: tex, toneMapped: false, side: T.DoubleSide, alphaTest: got.cutOut ? .4 : 0, alphaToCoverage: got.cutOut });
    const add = (geo, mat, z) => { const m = new T.Mesh(geo, mat); m.position.z = z; m.castShadow = true; m.userData.fig = f; f.card.add(m); };
    if (got.cutOut) return add(new T.PlaneGeometry(w, h).translate((.5 - got.foot) * w, h / 2, 0), faceMat, 0);   // on its feet, or it swings round its base as the camera turns
    const r = Math.min(w, h) * .1, q = new T.Shape();
    q.moveTo(-w / 2, 0); q.lineTo(w / 2, 0); q.lineTo(w / 2, h - r); q.quadraticCurveTo(w / 2, h, w / 2 - r, h); q.lineTo(-w / 2 + r, h); q.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
    const front = new T.ShapeGeometry(q, 8), p = front.attributes.position;
    for (let i = 0; i < p.count; i++) front.attributes.uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h);
    add(new T.ExtrudeGeometry(q, { depth: .04, bevelEnabled: true, bevelSize: .02, bevelThickness: .01, bevelSegments: 1 }), brassMat, -.06);
    add(front, faceMat, 0);
  }
  function setHp(f, part) {
    if (f.hp === part) return; f.hp = part;
    f.ring.geometry.dispose(); f.ring.geometry = new T.RingGeometry(f.r * .74, f.r * .96, 48, 1, Math.PI / 2, Math.PI * 2 * Math.max(part, .001));
    f.ring.material.color.set(part > .5 ? '#8fce7c' : part > .25 ? '#e9b44c' : '#e0705c');
  }

  // ── Matching the scene to the fight ──
  const fighters = () => (told?.people || []).filter(p => p.fight);
  const init = () => me() ? told && { round: 1, currentIndex: Math.max(0, fighters().findIndex(p => p.id === told.now)), combatants: fighters() } : db.campaigns.find(c => c.id === currentCampaignId)?.initiative || null;
  const rows = () => init()?.combatants || [];
  // The party can stand on the map without a fight, and keeps standing when one is over
  function outsiders(at = places(), list = rows()) {
    if (me()) return (told?.people || []).filter(p => !p.fight);
    const c = db.campaigns.find(x => x.id === currentCampaignId), here = new Set(list.map(_pieceId)); if (!c) return [];
    const row = (o, more) => ({ name: o.name, ac: o.ac, hp: o.hp, maxHP: o.maxHP, conditions: [], ...more });
    return [...(c.characters || []).map(id => db.characters[id]).filter(Boolean).map(ch => row({ name: ch.name, ac: ch.combat?.ac, hp: ch.combat?.currentHP, maxHP: ch.combat?.maxHP }, { id: 'pc-' + ch.id, charId: ch.id, type: 'player' })),
      ...Object.values(db.companions || {}).filter(x => x.campaignId === c.id).map(x => row(x, { id: 'co-' + x.id, companionId: x.id, type: 'npc' }))].filter(cb => !here.has(cb.id) && (at[cb.id] || !here.size));
  }
  const people = () => [...rows(), ...outsiders()];
  // A player's own pieces on the map, and the one their presses move: what they picked, or whoever may move now
  const marks = () => { const ch = db.characters[_pvMyCharId()] || {}; return new Set([_pvMyCharId(), ...(ch.ownCompanions || []).map(o => o.id), ...(ch.companionIds || []).filter(id => db.companions?.[id] && db.companions[id].playerAccess !== 'view')].map(rowMark)); };
  const may = id => !me() || !!told && !hold && mayMove(told, id, marks());
  function owns() { const mine = marks(), at = places(); return (told?.people || []).filter(p => mine.has(p.id) && at[p.id]); }
  function own() { const list = owns(), first = list.find(p => p.id === rowMark(_pvMyCharId())); return list.find(p => p.id === picked) || (first && mayMove(told, first.id, marks()) ? first : list.find(p => mayMove(told, p.id, marks()))) || first || list[0] || null; }
  function selected() {
    if (me()) return own();
    const out = outside && outsiders().find(c => c.id === outside); if (out) return out;
    return rows().length ? rows()[_combatSelIndex(init())] : null;
  }
  function places() {                                       // piece id → where it stands on this map
    const out = {};
    Object.values(data.pieces || {}).forEach(p => { if (p.map === mapId) out[p.id] = { ...cleanPiece(p, board) }; });
    if (hold?.to && out[hold.id]) out[hold.id] = { ...out[hold.id], x: hold.to[0], z: hold.to[1] };   // already drawn where it is going
    return out;
  }
  function sync() {
    choose();
    if (lining && !liningUp()) stopLining();
    if (status !== 'ready' || !shown || !(me() || artReady())) return;
    const css = getComputedStyle(document.documentElement);
    scene.background = new T.Color(css.getPropertyValue('--bg').trim() || '#0e1a16').multiplyScalar(.8);
    setBoard(); if (beside !== (building() && host.clientWidth > 1000)) resize();
    const at = places(), list = people(), now = rows()[(init()?.currentIndex || 0) % (rows().length || 1)], sel = selected(), here = new Set();
    halo.visible = mark.visible = false;
    for (const cb of list) {
      const id = _pieceId(cb), p = at[id]; if (!p || here.has(id)) continue;
      here.add(id);
      let f = figs.get(id); if (f && f.size !== p.size) { dropFig(f); f = null; }
      f = f || makeFig(id, p.size);
      f.cbId = cb.id; f.down = cb.piece ? cb.down : cb.maxHP > 0 && cb.hp <= 0;
      if (!f.set) { f.x = p.x; f.z = p.z; f.set = true; put(f); }
      else if (f.x !== p.x || f.z !== p.z) { const was = [f.x, f.z]; f.x = p.x; f.z = p.z; if (drag?.id !== id) walk(f, trail(f, was)); }
      const got = artOf(cb).art; if (got !== f.art) dress(f, got);
      setHp(f, cb.piece ? cb.part : cb.maxHP > 0 ? Math.max(0, Math.min(1, cb.hp / cb.maxHP)) : 1);
      if (cb === now) ringUnder(halo, f); else if (cb === sel) ringUnder(mark, f);
    }
    figs.forEach(f => { if (!here.has(f.id)) dropFig(f); });
    if (drag && !(here.has(drag.id) || (drag.tray && list.some(cb => _pieceId(cb) === drag.id)))) { drag = null; point(null); }
    light();
    draw();
  }
  function ringUnder(ring, f) { ring.visible = true; ring.under = f; ring.scale.setScalar(f.size * .46); ring.position.x = f.g.position.x; ring.position.z = f.g.position.z; ring.position.y = f.g.position.y + .05; }

  // ── Moving ──
  const turnKey = () => { if (me()) return told?.turn || ''; const i = init(), c = i?.combatants?.[(i.currentIndex || 0) % (i.combatants.length || 1)]; return c ? `${i.round || 1}:${c.id}` : ''; };
  const isFree = () => me() ? !!told?.free : !rows().length || !!data.state?.now?.free;
  const others = id => Object.values(places()).filter(p => p.id !== id).map(p => ({ ...p, down: !!figs.get(p.id)?.down })).filter(p => figs.has(p.id));
  function movement(cb) {
    if (me()) { const on = dashed[cb.id] === told.turn && !!told.turn, f = playerFeet(told, cb.id, on); return { placed: true, size: places()[cb.id]?.size || 1, ...f, dash: on || cb.dash, counts: !told.free }; }
    const id = _pieceId(cb), p = places()[id], turn = turnKey(), dash = !!turn && dashed[id] === turn, speed = _rowSpeed(cb) * (dash ? 2 : 1), used = p && p.turn === turn ? p.used || 0 : 0;
    return { placed: !!p, size: p?.size || _rowSize(cb), speed, used, dash, left: Math.max(0, speed - used), counts: !isFree() };
  }
  // Lights the squares the selected piece can still reach. With free movement every square is allowed, so none is lit.
  function light() {
    const cb = selected(), id = cb && _pieceId(cb), p = id && places()[id], show = new Map();
    lit = me() ? (p && may(id) ? playerReach(told, id, movement(cb).dash, blocked) : new Map()) : p && !isFree() && !building() ? reachable(p, movement(cb).left, board, others(id), blocked) : new Map();
    if (lit.size > 1 && !isFree()) lit.forEach((_, k) => { const [x, z] = k.split(',').map(Number); pieceSquares({ x, z, size: p.size }).forEach(s => show.set(key(...s), s)); });
    lay(tiles, [...show.values()]);
  }
  function lay(mesh, list) {
    const m = new T.Matrix4(); mesh.count = Math.min(list.length, mesh.instanceMatrix.count);
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, m.makeTranslation(wx(list[i][0]), 0, wz(list[i][1])));
    mesh.instanceMatrix.needsUpdate = true;
  }
  // Where a piece would stand if it is pointed at square sq; null when it can't
  function goal(id, sq) {
    const cb = people().find(c => _pieceId(c) === id); if (!cb || !sq || !loaded()) return null;
    const p = places()[id], m = movement(cb), size = m.size, tries = [];
    for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) tries.push([sq[0] - i, sq[1] - j]);
    tries.sort((a, b) => Math.hypot(a[0] - sq[0] + (size - 1) / 2, a[1] - sq[1] + (size - 1) / 2) - Math.hypot(b[0] - sq[0] + (size - 1) / 2, b[1] - sq[1] + (size - 1) / 2));
    if (p && (me() || !isFree())) {
      const to = tries.find(t => lit.has(key(...t)) && !lit.get(key(...t)).full); if (!to) return null;
      return { x: to[0], z: to[1], path: pathTo(lit, key(...to)), feet: lit.get(key(...to)).feet, cost: lit.get(key(...to)).feet };
    }
    const to = tries.find(t => fitsAt({ id, size }, t[0], t[1], board, others(id), new Set())); if (!to) return null;
    return { x: to[0], z: to[1], path: p ? [[p.x, p.z], to] : [], feet: p ? 5 * Math.max(Math.abs(to[0] - p.x), Math.abs(to[1] - p.z)) : 0, cost: 0 };
  }
  // The dots along the way and the label beside the pointer
  function point(g, e, text = '') {
    const dots = g?.path?.length > 1 && !isFree() ? g.path : [], size = g?.size || 1, sig = JSON.stringify(dots), words = text || (g?.feet ? g.feet + ' ft' : '');
    if (way && way.sig !== sig) { way.sig = sig; lay(way, dots.map(([x, z]) => [x + (size - 1) / 2, z + (size - 1) / 2])); draw(); }
    tag.style.display = words && e ? 'block' : 'none'; if (!words || !e) return;
    const b = host.getBoundingClientRect(); tag.textContent = words; tag.style.left = e.clientX - b.left + 'px'; tag.style.top = e.clientY - b.top + 'px';
  }
  function walk(f, path) {
    const o = (f.size - 1) / 2, run = f.run = (f.run || 0) + 1; f.walking = true;
    tween(Math.min(path.length * 150, 1200), k => {
      if (f.run !== run) return;
      const at = k * (path.length - 1), i = Math.min(at | 0, path.length - 2), q = at - i, a = path[i], b = path[i + 1];
      f.g.position.set(wx(a[0] + (b[0] - a[0]) * q) + o, Math.sin(q * Math.PI) * .16 + lift(f.size, ...a) * (1 - q) + lift(f.size, ...b) * q, wz(a[1] + (b[1] - a[1]) * q) + o);
      for (const r of [halo, mark]) if (r.under === f) { r.position.y = f.g.position.y + .05; r.position.x = f.g.position.x; r.position.z = f.g.position.z; }
    }, () => { if (f.run === run) put(f); });
  }
  // The way a piece came: round walls and through doors when that is not much longer, else straight there
  function trail(f, was) {
    const to = [f.x, f.z], far = Math.max(Math.abs(to[0] - was[0]), Math.abs(to[1] - was[1])); if (far < 2 || !blocked.size) return [was, to];
    const way = pathTo(reachable({ id: f.id, x: was[0], z: was[1], size: f.size }, (far * 2 + 4) * 5, board, [], blocked), key(...to)); return way.length > 1 ? way : [was, to];
  }
  const oops = e => { console.warn('[Table] Not saved:', e); showToast('The map could not be saved.'); };
  // Until the saved maps have arrived, the board on screen is only a stand-in. Saving anything then could replace a real map.
  const loaded = () => !!camp && ['state', 'maps', 'pieces'].every(k => data[k]);
  const notYet = () => showToast('Your maps are still loading. Try again in a moment.');
  function store(id, rec) {
    if (!loaded()) return notYet();
    const gm = _FS_USER, k = mapId + '_' + id; data.pieces = { ...data.pieces };
    if (rec) data.pieces[k] = { ...rec, map: mapId }; else delete data.pieces[k];
    if (rec && !data.maps?.[mapId]) { data.maps = { ...data.maps, [mapId]: board }; tableStore.save(gm, camp, 'maps', mapId, board).catch(oops); }
    (rec ? tableStore.save(gm, camp, 'pieces', k, data.pieces[k]) : tableStore.remove(gm, camp, 'pieces', k)).catch(oops);
  }
  // ── A player's page: asking the GM's app, and hearing back ──
  function ask(what, more) {
    const id = uid(), ch = db.characters[_pvMyCharId()], user = firebase.auth().currentUser; if (!ch || !user || hold) return;
    hold = { ask: id, ...more }; const mine = hold, gm = toldBy, campId = currentCampaignId, drop = text => { if (hold !== mine) return; hold = null; showToast(text); renderApp(); };
    _askStore.send(gm, campId, id, { uid: user.uid, charId: ch.id || _pvMyCharId(), shareToken: ch.shareToken, turn: told.turn, ...what }).catch(e => { console.warn('[Table] Not sent:', e); drop('That could not be sent to your GM.'); });
    hold.timer = setTimeout(() => { if (hold !== mine) return; _askStore.remove(gm, campId, id).catch(() => {}); drop("Your GM's Tiny Tome didn't answer. It has to be open for you to move."); }, 8000);
  }
  function hear(raw) {
    const was = told, next = cleanBoard(raw), answer = hold && next?.done.find(d => d.id === hold.ask); told = next;
    if (told) told.people.forEach(p => { p.piece = p.id; });
    if (hold && (answer || !told)) {
      const h = hold; clearTimeout(h.timer); hold = null;
      if (answer?.no) showToast(esc(answer.no)); else if (answer) lastMove = h.to ? { id: h.id, to: h.to, turn: h.turn } : h.undo ? null : lastMove;
    }
    data = told ? { state: { now: { map: 'shown', free: told.free } }, maps: { shown: told.map }, pieces: Object.fromEntries(told.pieces.map(p => ['shown_' + p.id, { ...p, map: 'shown' }])) } : {};
    if (!told) { drag = null; dashed = {}; lastMove = null; }
    choose();                                               // the page around the map is drawn before the map itself
    if (currentView !== 'campaign') { if (!was !== !told) renderApp(); return; }
    if (getCampaign()?.campaignTab !== 'table') { if (!was !== !told) renderApp(); return; }
    // Only the pieces moved: the page around the map may still change, so it is drawn again, but not in the middle of a drag
    if (!drag) renderApp(); else sync();
  }
  function settle(id, to) {
    if (me()) { const d = movement(own()).dash, f = figs.get(id); ask({ kind: 'move', piece: id, x: to.x, z: to.z, dash: d && !told.free }, { id, to: [to.x, to.z], turn: told.turn }); if (f) { f.x = to.x; f.z = to.z; if (drag) put(f); else if (to.path.length > 1) walk(f, to.path); } return; }
    const cb = people().find(c => _pieceId(c) === id), was = places()[id] || null, m = movement(cb), f = figs.get(id), turn = turnKey();
    undos.push({ id, was, turn, map: mapId, to: [to.x, to.z] });
    if (f && was) { f.x = to.x; f.z = to.z; if (drag) put(f); else if (to.path.length > 1) walk(f, to.path); }
    store(id, { id, x: to.x, z: to.z, size: m.size, ...(m.used + to.cost > 0 && turn ? { used: m.used + to.cost, turn } : {}) });
  }
  const undoable = () => { if (me()) { const u = lastMove, p = u && places()[u.id]; return !!u && !!told && !hold && u.turn === told.turn && !!p && p.x === u.to[0] && p.z === u.to[1]; } const u = undos.at(-1), p = u && places()[u.id]; return !!u && u.turn === turnKey() && u.map === mapId && !!p && p.x === u.to[0] && p.z === u.to[1]; };
  function placeAll() {
    if (!loaded()) return notYet();
    const side = cb => cb.type === 'monster' ? .72 : .25;
    waiting().forEach(cb => {
      const id = _pieceId(cb), size = _rowSize(cb), stand = Object.values(places()).map(p => ({ ...p }));
      // Nowhere open, such as solid rock with nothing dug out yet: then anywhere
      const spot = walls => placeNear({ id, size }, Math.round(board.w * side(cb)), Math.round(board.h / 2 - size / 2), board, stand, walls), to = spot(blocked) || spot(new Set());
      if (to) settle(id, { x: to[0], z: to[1], path: [], cost: 0 });
    });
    renderApp();
  }
  function waiting() { if (me() || !data.pieces) return []; const at = places(), seen = new Set(); return (rows().length ? rows() : outsiders()).filter(cb => { const id = _pieceId(cb), no = at[id] || seen.has(id); seen.add(id); return !no; }); }

  // ── Pointer: drag turns, right-drag or Above slides, wheel or pinch zooms, a press selects ──
  const pts = new Map(); let down = null, pinch = 0;
  function at(e) {                                          // what is under the pointer
    const b = canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    // The see-through parts of a cut-out are not the figure
    const solid = h => { const a = h.object.material.map && h.object.userData.fig.art; if (!a?.cutOut || !h.uv) return true; const c = a.canvas, r = Math.ceil(c.width * .02), d = c.getContext('2d').getImageData(Math.floor(h.uv.x * c.width) - r, Math.floor((1 - h.uv.y) * c.height) - r, r * 2 + 1, r * 2 + 1).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) return true; return false; };
    const wall = builtGroup && !stroke?.by.corner ? ray.intersectObject(builtGroup, true)[0] : null, built = wall?.object.userData.at[wall.instanceId] || null, door = !building() && built && doorState(board, built) ? built : null;
    const hit = ray.intersectObjects([...figs.values()].filter(f => f.id !== drag?.id).map(f => f.g), true).find(solid), p = new T.Vector3(), ok = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p);
    const sq = ok ? [Math.floor(p.x + board.w / 2), Math.floor(p.z + board.h / 2)] : null;
    return { p: ok ? p : null, built, on: ok ? { x: p.x + board.w / 2, z: p.z + board.h / 2 } : null, door: door && (!hit || wall.distance < hit.distance) ? door : null, fig: hit?.object.userData.fig || null, sq: sq && sq[0] >= 0 && sq[1] >= 0 && sq[0] < board.w && sq[1] < board.h ? sq : null };
  }
  function onDown(e) {
    if (status !== 'ready') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    down = { x: e.clientX, y: e.clientY, button: e.button, moved: pts.size > 1 };
    if (pts.size > 1) { dropStroke(); if (lining?.drawing) endBox(false); return endDrag(); }
    if (liningUp()) { if (!e.button) drawBox(e, true); return; }
    if (building()) { if (!e.button && !e.shiftKey) paint(e, true); return; }
    const f = !e.button && at(e).fig; if (f && me() && !owns().some(p => p.id === f.id)) return;   // somebody else's: the drag turns the camera
    if (f && !may(f.id)) return;
    if (f) { down.fig = f.id; if (_pieceId(selected() || {}) !== f.id) select(f.cbId); }
  }
  // From the tray: the picture's own press has already started
  function onTray(e) {
    const el = e.target.closest?.('[data-tray]'); if (!el || e.button || status !== 'ready') return;
    e.preventDefault(); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY, button: 0, moved: false, tray: el.dataset.tray };
  }
  function endDrag() { const f = drag && figs.get(drag.id); if (f) put(f); drag = null; point(null); draw(); }
  function dragTo(e) {
    const h = at(e), f = figs.get(drag.id), over = e.target === canvas || !e.target.closest?.('.tbl') || e.target.closest('.tbl-host'), g = over ? goal(drag.id, h.sq) : null;
    if (g) g.size = f?.size || 1;
    drag.to = g; if (f && h.p) { f.g.position.set(h.p.x, .25, h.p.z); draw(); }
    point(g, e, g ? (drag.tray ? 'Here' : '') : over && h.sq ? (isFree() ? 'No room' : 'Too far') : '');
  }
  function hover(e) {
    if (status !== 'ready' || !shown || e.pointerType === 'touch') return;
    if (e.target !== canvas) { if (tag.style.display === 'block') point(null); if (aimMark.visible) { aimMark.visible = false; draw(); } return; }
    if (liningUp()) return point(null);
    const h = at(e), cb = selected(); if (building()) { point(null); return aimAt(h); }
    if (h.door && me()) return point(null, e, told && (doorRefusal(told, h.door, marks()) || (doorState(board, h.door).open ? 'Close' : 'Open')));
    if (h.door) { const d = doorState(board, h.door); if (d) return point(null, e, d.open ? 'Close' : d.locked ? 'Locked. Open it anyway' : 'Open'); }
    if (h.fig) return point(null, e, people().find(c => _pieceId(c) === h.fig.id)?.name);
    const g = cb && h.sq ? goal(_pieceId(cb), h.sq) : null; if (g) g.size = movement(cb).size;
    point(g, e);
  }
  // On the window, because a redraw takes the canvas out of the page for a moment and would end a capture
  function onMove(e) {
    const o = pts.get(e.pointerId); if (!o || !down) return hover(e);
    const dx = e.clientX - o.x, dy = e.clientY - o.y; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) view.dist *= pinch / d; pinch = d; down.moved = true; keepInside(); return draw();
    }
    if (stroke) return paint(e);
    if (lining?.drawing) return drawBox(e);
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
    if (!down.moved) return;
    if ((down.fig || down.tray) && !drag && !down.lost) { drag = { id: down.fig || down.tray, tray: !!down.tray }; down.dragging = true; }
    if (drag) return dragTo(e);
    if (down.dragging || down.tray) return;                 // what was being dragged has left the fight
    if (down.button || view.flat) {
      const k = view.dist / 900, y = view.flat ? 0 : view.yaw;
      view.x -= (dx * Math.cos(y) + dy * Math.sin(y)) * k; view.z -= (dy * Math.cos(y) - dx * Math.sin(y)) * k;
    } else { view.yaw -= dx * .006; view.pitch += dy * .005; }
    keepInside(); draw();
  }
  function onUp(e) {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size < 2) pinch = 0;
    const d = down; if (pts.size || !d) return;
    down = null;
    if (stroke) return e.type === 'pointercancel' ? dropStroke() : finishStroke();
    if (lining?.drawing) return endBox(e.type !== 'pointercancel');
    if (building() || liningUp()) return;
    if (drag) {
      const { id, to } = drag; if (e.type === 'pointercancel' || !to) return endDrag();
      settle(id, to); drag = null; point(null); return renderApp();
    }
    if (e.type === 'pointercancel' || d.moved || d.button || d.tray || d.fig) return;
    if (me()) {
      const h = at(e); if (!told || hold) return;
      if (h.door) { const no = doorRefusal(told, h.door, marks()); if (no) return showToast(no); point(null); return ask({ kind: 'door', ...h.door }, { door: true }); }
    }
    const h = at(e), cb = selected(), door = h.door && pressDoor(board, h.door);
    if (door && door !== board) { point(null); if (!loaded()) return notYet(); return api.putMap(mapId, door, false); }
    if (h.fig || !cb || !may(_pieceId(cb))) return;
    const to = goal(_pieceId(cb), h.sq), p = places()[_pieceId(cb)];
    if (to && !(p && p.x === to.x && p.z === to.z)) { settle(_pieceId(cb), to); point(null); renderApp(); }
  }

  // ── Lining a map picture up with the grid: a box is drawn over some of its squares ──
  // lining: { id, box: { x0, z0, x1, z1 } in squares of the board, drawing }. The tool closes with the Maps drawer.
  const liningUp = () => !!lining && shown && _tblSide === 'maps' && lining.id === mapId && board.ground === 'picture';
  function stopLining() { if (!lining) return; lining = null; if (boxMark) boxMark.visible = false; if (groundTex) { drawGround(); draw(); } }
  function drawBox(e, first) {
    const p = at(e).on; if (!p) return;
    const x = Math.max(0, Math.min(board.w, p.x)), z = Math.max(0, Math.min(board.h, p.z));
    if (first) { if (p.x < 0 || p.z < 0 || p.x > board.w || p.z > board.h) return; lining.was = lining.box; lining.drawing = true; lining.box = { x0: x, z0: z }; }
    Object.assign(lining.box, { x1: x, z1: z }); showBox();
  }
  function showBox() {
    const b = lining?.box, w = b && Math.abs(b.x1 - b.x0), h = b && Math.abs(b.z1 - b.z0); boxMark.visible = !!b && w > .01 && h > .01;
    if (boxMark.visible) { boxMark.scale.set(w, 1, h); boxMark.position.set((b.x0 + b.x1 - board.w) / 2, .05, (b.z0 + b.z1 - board.h) / 2); } draw();
  }
  // A tap or a drag that was broken off is no box: the one before it comes back
  function endBox(keep) {
    const b = lining.box; lining.drawing = false; if (!keep || Math.abs(b.x1 - b.x0) < .3 || Math.abs(b.z1 - b.z0) < .3) lining.box = lining.was || null;
    showBox(); renderApp();
  }

  // ── Building: a drag is one stroke, saved and undone as a whole ──
  const building = () => shown && _tblSide === 'build', 
    shut = s => s.replace(/o/g, 'd').replace(/u/g, 'l').replace(/9/g, '8'),     // a door opened or closed in play doesn't count as building
    layers = m => [m.w, m.h, m.ground, m.across || '', m.floor, m.rugs || '', shut(m.things), shut(m.tops), shut(m.sides), m.turns].join('|');
  const stands = () => new Set(Object.values(places()).filter(o => figs.has(o.id)).flatMap(o => pieceSquares(o).map(s => key(...s))));
  function paint(e, first) {
    const p = (first || e.target === canvas) && spot(at(e)); if (!p) return;     // not underneath the drawer
    if (first) {
      if (p.x < 0 || p.z < 0 || p.x > board.w || p.z > board.h) return;   // beside the board: turns the camera
      if (!loaded()) return notYet();
      stroke = { id: mapId, map: board, was: board, last: p, by: startStroke(board, { ...tableBrush(), avoid: stands() }, p) };
    }
    if (stroke.id !== mapId) return dropStroke();
    const next = brush(stroke.map, stroke.by, stroke.last, p); stroke.last = p;
    if (next !== stroke.map) { stroke.map = next; stale = true; }
    aimAt({ on: p });
  }
  // Pressing the face of a wall means that wall, not the ground behind it. Runs of wall and floors follow the ground.
  function spot({ on, built }) {
    const what = tableBrush().what, thin = BUILD_LINES[what]; if (!built || !(what === 'rub' || thin && !_TB_WALLS.includes(thin) || BUILD_THINGS[what] && !_TB_WALLS.includes(BUILD_THINGS[what]))) return on;
    if (what !== 'rub' && !!thin === (built.layer === 'things')) return on;
    return { x: built.x + (built.layer === 'sides' ? 0 : .5), z: built.z + (built.layer === 'tops' ? 0 : .5) };
  }
  function dropStroke() { if (stroke) { stroke = null; stale = true; draw(); } }
  function finishStroke() {
    const s = stroke, next = s.id === mapId ? endStroke(s.map, s.by) : s.was; stroke = null; if (s.id === mapId) board = s.was;
    if (next === s.was) { stale = true; return draw(); }
    api.putMap(s.id, next); renderApp();
  }
  // Shows what a press would change: a square, three by three, or a line
  function aimAt(h) {
    const on = spot(h), b = tableBrush(), here = on && on.x >= 0 && on.z >= 0 && on.x <= board.w && on.z <= board.h, edge = here && nearestEdge(board, on);
    aimMark.visible = !!here; if (!here) return draw();
    if (BUILD_LINES[b.what] || b.what === 'rub' && edge.far < .22 && builtAt(board, edge.layer, edge.x, edge.z)) {
      const up = edge.layer === 'sides'; aimMark.scale.set(up ? .16 : 1, 1, up ? 1 : .16); aimMark.position.set(edge.x - board.w / 2 + (up ? 0 : .5), .06, edge.z - board.h / 2 + (up ? .5 : 0));
    } else { const n = b.wide && (BUILD_FLOORS[b.what] || BUILD_RUGS[b.what]) ? 3 : 1; aimMark.scale.set(n, 1, n); aimMark.position.set(wx(Math.floor(on.x)), .06, wz(Math.floor(on.z))); }
    draw();
  }
  const buildUndoable = () => { const u = buildUndo.at(-1); return !!u && u.id === mapId && u.after === layers(board); };
  function undoBuild() {
    const u = buildUndo.pop(), { nudgeX, nudgeZ } = board;
    api.putMap(u.id, { ...u.was, name: board.name, ...(u.was.ground === board.ground && u.was.across === board.across ? { nudgeX, nudgeZ } : {}) }, false); renderApp();
  }
  // Pictures for the builder's buttons, each taken once, when its page is first opened
  function photos(names) {
    const lack = names.filter(n => !pics[n]); if (!lack.length || status !== 'ready') return pics;
    const ground = m => { const c = document.createElement('canvas'), px = 32; c.width = m.w * px; c.height = m.h * px; const g = c.getContext('2d'); groundArt.paintGround(g, m, px); paintFloor(g, m, px); return c; };
    Object.assign(pics, scenery.photos(ren, lack.filter(n => !n.startsWith('map-')), Object.fromEntries(lack.filter(n => n.startsWith('map-')).map(n => { const m = readyMap(n.slice(4), 22, 16, 5); return [n, { map: m, ground: ground(m) }]; }))));
    resize(); draw(); return pics;
  }

  function makeHost() {
    host = document.createElement('div'); host.className = 'tbl-host';
    host.innerHTML = '<canvas aria-label="The map. Use the turn order to pick someone with the keyboard."></canvas><div class="tbl-status" role="status"></div><div class="tbl-tag"></div>'; tag = host.querySelector('.tbl-tag');
    canvas = host.querySelector('canvas');
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { e.preventDefault(); view.dist *= 1 + Math.sign(e.deltaY) * .09; keepInside(); draw(); }, { passive: false });
    document.addEventListener('pointerdown', onTray);
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  }

  // ── Opening and closing ──
  let waitingWas = '';
  function watch(campId) {
    if (me()) { camp = campId; return; }                  // a player's page hears the board from the start (listen)
    if (camp === campId) return;
    unwatch(); camp = campId;
    const gm = _FS_USER, mine = camp;
    stops = ['state', 'maps', 'pieces'].map(what => tableStore.watch(gm, campId, what, d => {
      if (camp !== mine) return;
      data[what] = d; if (!['state', 'maps', 'pieces'].every(k => data[k])) return;
      choose();
      // What is built is left out: the 3D picture shows it, and the page around it doesn't change
      const n = JSON.stringify([waiting().map(c => c.id), data.state, Object.entries(data.maps).map(([id, m]) => [id, { ...m, floor: '', things: '', tops: '', sides: '', turns: '' }])]); if (n !== waitingWas) { waitingWas = n; renderApp(); } else sync();
    }));
  }
  function unwatch() { if (me()) return; stops.forEach(f => f()); stops = []; camp = null; data = {}; waitingWas = ''; }
  function select(cbId) {
    if (me()) { if (owns().some(p => p.id === cbId)) picked = cbId; return renderApp(); }
    const i = rows().findIndex(c => c.id === cbId); outside = i < 0 ? cbId : '';
    if (i >= 0) selectCombatant(i); else renderApp();
  }
  // Pieces of creatures that are gone for good. Characters and companions keep their place for the next fight.
  async function tidy(ids) {
    const gm = _FS_USER, campId = currentCampaignId, lost = ids.filter(id => !/^(pc|co)-/.test(id)); if (!lost.length) return;
    if (data.pieces) data.pieces = Object.fromEntries(Object.entries(data.pieces).filter(([, p]) => !lost.includes(p.id)));
    const all = await tableStore.list(gm, campId, 'pieces');
    await Promise.all(Object.entries(all).filter(([, p]) => lost.includes(p.id)).map(([k]) => tableStore.remove(gm, campId, 'pieces', k)));
  }

  let lastTurn = '', lastHome = '', named = false;
  const api = {
    open(slot) {
      if (!host) makeHost();
      const box = slot.closest('.tbl'), head = document.querySelector('#app > .tabs') || document.getElementById('app-header');
      box.style.setProperty('--tbl-top', Math.max(0, head?.getBoundingClientRect().bottom || 0) + 'px');
      slot.append(host); shown = true;
      box.querySelectorAll('[data-keep]').forEach(el => { const was = _tblScroll[el.dataset.keep]; if (was) [el.scrollLeft, el.scrollTop] = was; });
      const turn = `${init()?.round}:${init()?.currentIndex}`; if (turn !== lastTurn) { lastTurn = turn; undos = undos.filter(u => u.turn === turnKey()); if (rows().length) outside = ''; box.querySelector('.tbl-who.now')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
      const home = _FS_USER + '/' + currentCampaignId;
      if (lastHome !== home) { lastHome = home; figs.forEach(dropFig); art.clear(); boardSig = ''; photo = { id: '', img: null }; undos = []; buildUndo = []; stroke = null; }
      watch(currentCampaignId); start();
      if (!named && !me()) { named = true; loadArtIndex().then(() => { faces(); sync(); }); }
      sync();
    },
    close() { if (!shown) return; stopLining(); shown = false; host.remove(); pts.clear(); down = drag = stroke = null; if (aimMark) aimMark.visible = false; figs.forEach(f => { f.set = false; }); point(null); jobs.clear(); queued = false; unwatch(); },
    retry() { start(); },
    // Maps. The first one exists only on the screen until something is done with it.
    map: () => ({ id: mapId, ...board, shown: photo.img ? { w: photo.img.w, h: photo.img.h } : null }),
    maps: () => { const all = Object.entries(data.maps || {}).map(([id, m]) => ({ id, ...m })); return all.length ? all.sort((a, b) => a.id < b.id ? -1 : 1) : [{ id: mapId, ...board }]; },
    loaded, notYet,
    // Anything that changes what is built can be undone in Build. undoes: false for doors opened in play.
    putMap(id, map, undoes = true) {
      if (!loaded()) return notYet();
      const gm = _FS_USER, clean = cleanMap(map);
      const was = data.maps?.[id] || (id === mapId ? board : null);
      if (undoes && was && layers(was) !== layers(clean)) { buildUndo.push({ id, was, after: layers(clean) }); if (buildUndo.length > 60) buildUndo.shift(); }
      // Making a second map: the first stops being only on the screen, or it would vanish from the list
      if (!Object.keys(data.maps || {}).length && id !== mapId) { data.maps = { [mapId]: board }; tableStore.save(gm, camp, 'maps', mapId, board).catch(oops); }
      data.maps = { ...data.maps, [id]: clean }; tableStore.save(gm, camp, 'maps', id, clean).catch(oops); sync();
    },
    // Lining up: null when closed, else the box that has been drawn so far
    lining: () => liningUp() ? { box: lining.box && !lining.drawing ? { ...lining.box } : null } : null,
    lineUp(on) {
      if (!on) return stopLining();
      if (!loaded() || board.ground !== 'picture' || !photo.img || status !== 'ready') return notYet();
      lining = { id: mapId, box: null }; view.flat = true; point(null); drawGround(); draw();
    },
    tryMap(change) { if (!loaded()) return; const was = data.maps; data.maps = { ...was, [mapId]: cleanMap({ ...board, ...change }) }; sync(); },
    useMap(id) { if (!loaded()) return notYet(); const now = { ...data.state?.now, map: id, free: !!data.state?.now?.free }; data.state = { now }; tableStore.save(_FS_USER, camp, 'state', 'now', now).catch(oops); undos = []; sync(); },
    async dropMap(id) {
      if (!loaded()) return notYet();
      const gm = _FS_USER, campId = camp, maps = { ...data.maps }, gone = maps[id]; delete maps[id]; data.maps = maps;
      const pieces = Object.entries(data.pieces || {}).filter(([, p]) => p.map === id).map(([k]) => k); data.pieces = Object.fromEntries(Object.entries(data.pieces || {}).filter(([k]) => !pieces.includes(k)));
      sync();
      const scenes = gone?.picture ? Object.values(await tableStore.list(gm, campId, 'scenes')) : [], free = gone?.picture && ![...Object.values(maps), ...scenes].some(x => x.picture === gone.picture);
      await Promise.all([tableStore.remove(gm, campId, 'maps', id), ...pieces.map(k => tableStore.remove(gm, campId, 'pieces', k)), ...(free ? [tableStore.remove(gm, campId, 'pictures', gone.picture)] : [])]);
    },
    async keepArt(cb, file, campId = currentCampaignId) {
      const name = _rowMonster(cb), gm = _FS_USER, got = await loadArt(file, { problem: ART_NOT_A_PICTURE });
      await tableStore.save(gm, campId, 'art', artId(name), { name: name.split('|')[0], data: got.canvas.toDataURL('image/webp', .9), w: got.w, h: got.h, cutOut: got.cutOut });
      art.clear(); faces(); sync();
    },
    // Showing players this map, or stopping. They keep what they have while the GM prepares another.
    sharing: () => !!data.state?.now?.share && data.state.now.share === mapId, sharedMap: () => data.state?.now?.share || '',
    share() {
      if (!loaded()) return notYet(); const on = !api.sharing(), now = { map: mapId, free: !!data.state?.now?.free, ...(on ? { share: mapId } : {}) };
      if (on && !data.maps[mapId]) { data.maps = { ...data.maps, [mapId]: board }; tableStore.save(_FS_USER, camp, 'maps', mapId, board).catch(oops); }
      data.state = { now }; tableStore.save(_FS_USER, camp, 'state', 'now', now).catch(oops); renderApp();
      showToast(on ? 'Players now see this whole map and everyone on it.' : 'Players no longer see the map.');
    },
    // For table-share.js: everyone in the fight and the party beside it, their pictures, Dash, and a player's move for the GM's Undo
    everyone: (list, at) => [...list, ...outsiders(at, list)], entry: artOf, dashing: (id, turn) => !!turn && dashed[id] === turn, setDash(id, turn) { dashed = { ...dashed, [id]: turn }; }, noteMove(u) { undos.push(u); },
    // For players
    listen(gm, campId) { toldBy = gm; return tableStore.watch(gm, campId, 'board', d => hear(d.board)); },
    told: () => told, own, owns, may, waitingFor: () => hold && { ...hold },
    lookAt(id) { const p = places()[id]; if (!p) return; view.x = wx(p.x) + (p.size - 1) / 2; view.z = wz(p.z) + (p.size - 1) / 2; keepInside(); draw(); },
    refresh: sync, standing, select, face, movement, waiting, placeAll, tidy, free: isFree,
    outsider: () => (rows().length && !outside ? null : selected()),
    photos, stands,
    canUndo: () => building() ? buildUndoable() : undoable(),
    undo() { if (building()) { if (buildUndoable()) undoBuild(); return; } if (!undoable()) return; if (me()) return ask({ kind: 'undo' }, { undo: true }); const u = undos.pop(); store(u.id, u.was); renderApp(); },
    dash(id) { const t = turnKey(); dashed = dashed[id] === t ? { ...dashed, [id]: '' } : { ...dashed, [id]: t }; renderApp(); },
    toggleFree() { if (!loaded()) return notYet(); const now = { ...data.state?.now, map: data.state?.now?.map || (data.maps[mapId] ? mapId : ''), free: !data.state?.now?.free }; data.state = { now }; tableStore.save(_FS_USER, currentCampaignId, 'state', 'now', now).catch(oops); renderApp(); },
    resize(id, size) {
      const p = places()[id]; if (!p) return;
      const spot = walls => placeNear({ id, size }, p.x, p.z, board, others(id), walls), to = spot(blocked) || spot(new Set()); if (to) store(id, { ...p, size, x: to[0], z: to[1] }); else showToast('There is no room for that size.');
      renderApp();
    },
    reach: () => new Set(lit.keys()),
    above() { view.flat = !view.flat; renderApp(); },
    camera: () => ({ ...view }),
    get framesDrawn() { return framesDrawn; },
    memory: () => ren ? { ...ren.info.memory } : null,   // how many shapes and pictures the graphics card holds; tests check it stays steady
    // For tests and for finding faults: what is on the board, a square's place on the screen, and a snapshot
    pieces: () => [...figs.values()].map(f => ({ id: f.id, x: f.x, z: f.z, size: f.size, hp: f.hp, down: !!f.down, art: !!f.art, cutOut: !!f.art?.cutOut })),
    squareToScreen(x, z) { const v = new T.Vector3(wx(x), 0, wz(z)).project(cam), b = canvas.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; },
    picture() { aim(); ren.render(scene, cam); return canvas.toDataURL(); },
    pointToScreen(x, z, y = 0) { const v = new T.Vector3(x - board.w / 2, y, z - board.h / 2).project(cam), b = canvas.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; },
    built: () => scenery.plan(board), heightOf: id => figs.get(id)?.g.position.y,
    look(change) { Object.assign(view, change); keepInside(); aim(); cam.updateMatrixWorld(); draw(); },
    ground: () => groundTex.image.toDataURL('image/jpeg', .5),
    forget() { art.clear(); photo = { id: '', img: null }; boardSig = ''; },
  };
  return api;
})();
