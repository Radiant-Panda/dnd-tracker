// ── Tabletop View ────────────────────────────────────────────────────────────
// The Map view of the fight: the 3D scene and the controls around it. Who is fighting, HP, conditions and turns
// are always read from the fight; the map only knows where everyone stands (table-store.js).
//
// There is one canvas for as long as the page is open. renderApp() replaces the page's HTML, so mountTable() puts
// that canvas back afterwards. Nothing is drawn unless something changed: every change calls draw().

const TABLE_MODE_KEY = practiceKey('table_mode');
// Players get the map in a later step, so for them, and in "See what players see", it is always the list
function tableMode() {
  if (_asPlayer()) return 'list';
  try { return localStorage.getItem(TABLE_MODE_KEY) === 'map' ? 'map' : 'list'; } catch { return 'list'; }
}
function setTableMode(mode) { try { localStorage.setItem(TABLE_MODE_KEY, mode); } catch {} renderApp(); }

function _tableSwitchHtml() {
  if (_asPlayer()) return '';
  const now = tableMode(), b = (m, t) => `<button data-k="tbl-${m}" aria-pressed="${now === m}" onclick="setTableMode('${m}')">${t}</button>`;
  return `<div class="tbl-switch" role="group" aria-label="Show the fight as">${b('list', 'List')}${b('map', 'Map')}</div>`;
}

// ── Who is who ──
// Characters and companions keep their place on a map from one fight to the next, so their piece is named after them
function _pieceId(cb) {
  return cb.charId ? 'pc-' + cb.charId : cb.companionId ? 'co-' + cb.companionId : cb.ownCompanion ? 'oc-' + cb.ownCompanion.companionId : cb.id;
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
let _tblSide = '';   // what the drawer shows: '', 'panel' or 'fight'
function toggleTableSide(side) { _tblSide = _tblSide === side ? '' : side; renderApp(); }

const _TBL_ICONS = {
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
    return `<button class="tbl-who${i === active ? ' now' : ''}${i === sel ? ' sel' : ''}${cb.maxHP > 0 && cb.hp <= 0 ? ' is-down' : ''}" data-k="who-${esc(cb.id)}"${i === active ? ' aria-current="true"' : ''} title="${esc(cb.name)}" onclick="selectCombatant(${i})">
      <span class="tbl-pic" data-pic="${esc(_pieceId(cb))}">${tableView.face(cb)}<i style="width:${(part * 100).toFixed(1)}%" class="${part <= .5 ? 'is-low' : ''}"></i></span><span class="tbl-who-name">${esc(cb.name)}</span></button>`;
  }).join('');
}
function _tableCardHtml(init, i) {
  const cb = init.combatants[i], marks = _conditionRowHtml(i, cb.conditions, { ..._condOpts(cb), noAdd: true });
  return `<section class="tbl-card" aria-label="${esc(cb.name)}">
    <span class="tbl-pic" data-pic="${esc(_pieceId(cb))}">${tableView.face(cb)}</span>
    <div class="tbl-card-main"><h2>${esc(cb.name)}</h2><p>Armor ${esc(cb.ac)}, speed ${_rowSpeed(cb)} ft</p>${marks.trim() ? `<div class="condition-row">${marks}</div>` : ''}</div>
    ${_combatHpHtml(cb, i)}
    <button class="btn btn-sm" data-k="tbl-panel" aria-expanded="${_tblSide === 'panel'}" onclick="toggleTableSide('panel')">${_tblSide === 'panel' ? 'Close panel' : 'Full panel'}</button>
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
function renderTable(init) {
  const list = init.combatants || [], sel = list.length ? _combatSelIndex(init) : -1, side = list.length ? _tblSide : '';
  const notes = list.map((cb, i) => _concCheckHtml(cb, i)).join('');
  return `<section class="tbl${side ? ' has-side' : ''}" aria-label="Map">
    <div id="table-slot"></div>
    ${list.length ? `<div class="tbl-top"><div class="tbl-round">Round<b>${esc(init.round)}</b></div><div class="tbl-turns" data-keep="turns">${_tableTurnsHtml(init, sel)}</div>
      <button class="btn btn-primary" data-k="next" onclick="nextTurn()">Next turn</button></div>`
    : `<div class="tbl-top tbl-quiet"><span>No fight right now.</span><button class="btn btn-primary" onclick="addAllPcsToInitiative()">Add the party</button><button class="btn" onclick="openMonsterSearchModal()">Find a monster</button><button class="btn" onclick="openAddCombatantModal()">Add combatant</button></div>`}
    ${_tableSwitchHtml()}
    <nav class="tbl-rail" aria-label="Map tools">
      ${_railButton('above', 'Above', 'tableView.above()', { on: tableView.camera().flat })}
      ${list.length ? _railButton('fight', 'Fight', "toggleTableSide('fight')", { on: side === 'fight', badge: _reqCampaign === currentCampaignId ? _reqList.length : 0 }) : ''}
    </nav>
    ${notes ? `<div class="tbl-notes">${notes}</div>` : ''}
    ${list.length ? _tableCardHtml(init, sel) : ''}
    ${side ? `<aside class="tbl-drawer cbt-low" data-keep="${side}">${side === 'panel' ? _combatPanelHtml(init) : _tableFightHtml(init)}</aside>` : ''}
  </section>`;
}

// Called after every renderApp
function mountTable() {
  const slot = document.getElementById('table-slot');
  if (slot) tableView.open(slot); else tableView.close();
}
// Where the turn row and the drawer were scrolled to, so a redraw doesn't jump
const _tblScroll = {};
document.addEventListener('scroll', e => { const k = e.target.dataset?.keep; if (k) _tblScroll[k] = [e.target.scrollLeft, e.target.scrollTop]; }, true);

const tableView = (() => {
  const SORRY = "This browser can't show the 3D map. The list still works.";
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const key = squareKey;

  // ── State ──
  let T = null, ren, scene, cam, hemi, sun, boardGroup, groundTex, halo, mark, woodMat, brassMat, baseMat;
  let host = null, canvas, gl = null, status = '';        // status: '', 'loading', 'ready', 'none' (no 3D here) or 'failed' (not downloaded)
  let framesDrawn = 0, queued = false, shown = false;
  const jobs = new Set();
  let camp = null, stops = [], data = {}, mapId = 'first', board = cleanMap(null), boardSig = '';
  const figs = new Map();                                   // piece id → figure
  const view = { yaw: .35, pitch: .86, dist: 20, x: 0, z: 0, flat: false };

  // ── Drawing ──
  function draw() { if (status === 'ready' && shown && !queued) { queued = true; requestAnimationFrame(frame); } }
  function frame(now) {
    queued = false; if (!shown) return;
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
    const ready = () => { T = window.THREE; build(); status = 'ready'; tell(); sync(); };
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
    new ResizeObserver(resize).observe(host); resize();
    canvas.addEventListener('webglcontextrestored', () => draw());
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!ren || !w || !h) return;
    ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw();
  }

  // ── The ground ──
  function scatter(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
  const PLAIN = { grass: ['#55713f', '#45603a', '#6f8a4e'], sand: ['#bfa671', '#ab9260', '#d6c08c'], snow: ['#d5dfe4', '#bccbd4', '#eef4f6'] };
  function paintGround(g, w, h, px) {
    const R = scatter(11), blots = (n, colours, alpha) => { for (let i = 0; i < n; i++) { g.fillStyle = colours[i % colours.length] + alpha; g.beginPath(); g.ellipse(R() * w, R() * h, (8 + R() * 32) * px / 64, (5 + R() * 18) * px / 64, R() * 3, 0, 7); g.fill(); } };
    const many = board.w * board.h;
    if (board.ground === 'stone') {
      g.fillStyle = '#474d4a'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < board.w * 2; x++) for (let z = 0; z < board.h * 2; z++) { const v = 104 + R() * 34 | 0; g.fillStyle = `rgb(${v},${v + 4},${v})`; g.fillRect(x * px / 2 + 1.5, z * px / 2 + 1.5, px / 2 - 3, px / 2 - 3); }
      return;
    }
    const plain = PLAIN[board.ground] || PLAIN.grass;
    g.fillStyle = plain[0]; g.fillRect(0, 0, w, h);
    if (board.ground !== 'forest') return blots(many * 6, plain.slice(1), '55');
    // A clearing in the woods, with a path and a stream
    blots(many * 7, ['#4a6638', '#637f46', '#6f8a4e', '#45603a'], '66');
    const line = (f, colour, wide) => { g.strokeStyle = colour; g.lineWidth = wide * px; g.lineCap = 'round'; g.beginPath(); for (let x = -1; x <= board.w + 1; x += .25) g.lineTo(x * px, f(x) * px); g.stroke(); };
    const path = x => board.h * .4 + Math.sin(x * .3) * 1.1, stream = x => board.h * .72 + Math.sin(x * .45) * 1.3;
    line(path, '#8a7650', 1.7); line(path, '#9d885e', 1.1); line(stream, '#6d6a4c', 2.2); line(stream, '#2f6a70', 1.7); line(x => stream(x) - .15, '#4b909055', .7);
    for (let i = 0; i < many * 14; i++) { g.fillStyle = R() < .5 ? '#c8d08a22' : '#16240f33'; g.fillRect(R() * w, R() * h, 2, 5); }
  }
  function setBoard() {
    const maps = data.maps || {}, want = data.state?.now?.map;
    mapId = maps[want] ? want : Object.keys(maps).sort()[0] || 'first';
    const next = maps[mapId] || { ...cleanMap(null), name: 'First map', ground: 'forest' }, sig = mapId + JSON.stringify(next);
    if (sig === boardSig) return;
    const sized = !boardSig || next.w !== board.w || next.h !== board.h;
    board = next; boardSig = sig;
    if (sized) { view.dist = Math.max(board.w, board.h * 1.4) * .9; view.x = view.z = 0; keepInside(); }
    drawBoard();
  }
  function drawBoard() {
    const { w, h } = board, px = Math.min(64, Math.floor(2048 / Math.max(w, h)));
    if (boardGroup) { scene.remove(boardGroup); dispose(boardGroup); }
    boardGroup = new T.Group(); scene.add(boardGroup);
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w * px; c.height = h * px;
    paintGround(g, c.width, c.height, px);
    g.strokeStyle = 'rgba(12,20,12,.34)'; g.lineWidth = Math.max(1, px / 42); g.beginPath();
    for (let x = 0; x <= w; x++) { g.moveTo(x * px, 0); g.lineTo(x * px, h * px); }
    for (let z = 0; z <= h; z++) { g.moveTo(0, z * px); g.lineTo(w * px, z * px); }
    g.stroke();
    groundTex = new T.CanvasTexture(c); groundTex.colorSpace = T.SRGBColorSpace; groundTex.anisotropy = 8;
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
  function dispose(group) {
    const shared = [woodMat, brassMat, baseMat];
    group.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); [].concat(o.material).forEach(m => { if (shared.includes(m)) return; if (m.map) m.map.dispose(); m.dispose(); }); });
  }

  // ── Pictures: own portrait, a picture kept for that monster, 5etools, then the app's drawing ──
  const art = new Map();                                    // what it is → { art, face } once it has arrived
  const artId = name => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').split('|').map((s, i) => i ? s.replace(/[^A-Za-z0-9]/g, '') : s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100)).join('_');
  function drawingOf(cb) { return cb.charId || cb.type === 'player' ? Look.shade() : Look.creature(_creatureKind(cb)); }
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
    tableStore.save(gm, campId, 'art', id, pic).catch(e => console.warn('[Table] Picture not kept:', e));
    return got;
  }
  function artOf(cb) {
    const portrait = _combatPictureOwner(cb)?.portrait || '', monster = _rowMonster(cb), drawing = drawingOf(cb);
    const k = [portrait, monster, portrait ? '' : getComputedStyle(document.documentElement).getPropertyValue('--bg'), _creatureKind(cb)].join('|');
    let entry = art.get(k); if (entry) return entry;
    entry = { art: null, face: '' }; art.set(k, entry);
    const gm = _FS_USER, campId = currentCampaignId;
    (async () => {
      let got = null;
      if (portrait) got = await loadArt(portrait).catch(() => null);
      if (!got && monster) got = await monsterArt(monster, gm, campId).catch(() => null);
      if (got) entry.face = got.canvas.toDataURL('image/webp', .85);
      entry.art = got || await loadArt(drawingUrl(drawing));
      if (art.get(k) === entry) { faces(); sync(); }
    })().catch(e => console.warn('[Table] No picture:', e));
    return entry;
  }
  // The picture in the turn row and on the card: what stands on the map, or what the list shows
  function face(cb) {
    const own = _combatPictureOwner(cb)?.portrait, url = !own && artReady() && artOf(cb).face;
    return url ? `<img src="${url}" alt="">` : _combatPicture(cb);
  }
  function faces() {
    for (const cb of rows()) document.querySelectorAll(`[data-pic="${CSS.escape(_pieceId(cb))}"]`).forEach(el => { const bar = el.querySelector(':scope > i'); el.innerHTML = face(cb); if (bar) el.append(bar); });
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
  function put(f) { const o = (f.size - 1) / 2; f.g.position.set(wx(f.x) + o, 0, wz(f.z) + o); }
  // A cut-out stands by its own outline; anything else becomes a card in the picture's own shape
  function dress(f, got) {
    dispose(f.card); f.card.clear(); f.art = got; if (!got) return;
    const a = got.w / got.h, S = f.size, h = Math.min(S * (S > 1 ? 1.35 : 2.05), S * 1.16 / a), w = h * a;
    const tex = new T.CanvasTexture(got.canvas); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const faceMat = new T.MeshBasicMaterial({ map: tex, toneMapped: false, side: T.DoubleSide, alphaTest: got.cutOut ? .35 : 0 });
    const add = (geo, mat, z) => { const m = new T.Mesh(geo, mat); m.position.z = z; m.castShadow = true; m.userData.fig = f; f.card.add(m); };
    if (got.cutOut) return add(new T.PlaneGeometry(w, h).translate(0, h / 2, 0), faceMat, 0);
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
  const init = () => db.campaigns.find(c => c.id === currentCampaignId)?.initiative || null;
  const rows = () => init()?.combatants || [];
  function places() {                                       // piece id → where it stands on this map
    const out = {};
    Object.values(data.pieces || {}).forEach(p => { if (p.map === mapId) out[p.id] = { ...cleanPiece(p, board) }; });
    return out;
  }
  function sync() {
    if (status !== 'ready' || !shown || !artReady()) return;
    const css = getComputedStyle(document.documentElement);
    scene.background = new T.Color(css.getPropertyValue('--bg').trim() || '#0e1a16').multiplyScalar(.8);
    setBoard();
    const at = places(), list = rows(), now = list[(init()?.currentIndex || 0) % (list.length || 1)], sel = list.length ? list[_combatSelIndex(init())] : null, here = new Set();
    halo.visible = mark.visible = false;
    for (const cb of list) {
      const id = _pieceId(cb), p = at[id]; if (!p || here.has(id)) continue;
      here.add(id);
      let f = figs.get(id); if (f && f.size !== p.size) { dropFig(f); f = null; }
      f = f || makeFig(id, p.size);
      f.cbId = cb.id; f.down = cb.maxHP > 0 && cb.hp <= 0;
      if (f.x !== p.x || f.z !== p.z || !f.set) { f.x = p.x; f.z = p.z; f.set = true; put(f); }
      const got = artOf(cb).art; if (got !== f.art) dress(f, got);
      setHp(f, cb.maxHP > 0 ? Math.max(0, Math.min(1, cb.hp / cb.maxHP)) : 1);
      if (cb === now) ringUnder(halo, f); else if (cb === sel) ringUnder(mark, f);
    }
    figs.forEach(f => { if (!here.has(f.id)) dropFig(f); });
    draw();
  }
  function ringUnder(ring, f) { ring.visible = true; ring.scale.setScalar(f.size * .46); ring.position.x = f.g.position.x; ring.position.z = f.g.position.z; }

  // ── Pointer: drag turns, right-drag or Above slides, wheel or pinch zooms, a press selects ──
  const pts = new Map(); let down = null, pinch = 0;
  function at(e) {                                          // what is under the pointer
    const b = canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    const hit = ray.intersectObjects([...figs.values()].map(f => f.g), true)[0], p = new T.Vector3(), ok = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p);
    const sq = ok ? [Math.floor(p.x + board.w / 2), Math.floor(p.z + board.h / 2)] : null;
    return { fig: hit?.object.userData.fig || null, sq: sq && sq[0] >= 0 && sq[1] >= 0 && sq[0] < board.w && sq[1] < board.h ? sq : null };
  }
  function onDown(e) {
    if (status !== 'ready') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    down = { x: e.clientX, y: e.clientY, button: e.button, moved: pts.size > 1 };
  }
  // On the window, because a redraw takes the canvas out of the page for a moment and would end a capture
  function onMove(e) {
    const o = pts.get(e.pointerId); if (!o || !down) return;
    const dx = e.clientX - o.x, dy = e.clientY - o.y; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) view.dist *= pinch / d; pinch = d; down.moved = true; keepInside(); return draw();
    }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
    if (!down.moved) return;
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
    if (e.type === 'pointercancel' || d.moved || d.button) return;
    const h = at(e); if (h.fig) select(h.fig.cbId);
  }
  function makeHost() {
    host = document.createElement('div'); host.className = 'tbl-host';
    host.innerHTML = '<canvas aria-label="The map. Use the turn order to pick someone with the keyboard."></canvas><div class="tbl-status" role="status"></div>';
    canvas = host.querySelector('canvas');
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { e.preventDefault(); view.dist *= 1 + Math.sign(e.deltaY) * .09; keepInside(); draw(); }, { passive: false });
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  }

  // ── Opening and closing ──
  function watch(campId) {
    if (camp === campId) return;
    unwatch(); camp = campId;
    const gm = _FS_USER, mine = camp;
    stops = ['state', 'maps', 'pieces'].map(what => tableStore.watch(gm, campId, what, d => {
      if (camp !== mine) return;
      data[what] = d; if (['state', 'maps', 'pieces'].every(k => data[k])) sync();
    }));
  }
  function unwatch() { stops.forEach(f => f()); stops = []; camp = null; data = {}; }
  function select(cbId) { const i = rows().findIndex(c => c.id === cbId); if (i >= 0) selectCombatant(i); }

  let lastTurn = '', named = false;
  return {
    open(slot) {
      if (!host) makeHost();
      const box = slot.closest('.tbl'), head = document.getElementById('app-header');
      box.style.setProperty('--tbl-top', Math.max(0, head?.getBoundingClientRect().bottom || 0) + 'px');
      slot.append(host); shown = true;
      box.querySelectorAll('[data-keep]').forEach(el => { const was = _tblScroll[el.dataset.keep]; if (was) [el.scrollLeft, el.scrollTop] = was; });
      const turn = `${init()?.round}:${init()?.currentIndex}`; if (turn !== lastTurn) { lastTurn = turn; box.querySelector('.tbl-who.now')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
      if (camp && camp !== currentCampaignId) { figs.forEach(dropFig); art.clear(); boardSig = ''; }
      watch(currentCampaignId); start();
      if (!named) { named = true; loadArtIndex().then(() => { faces(); sync(); }); }
      sync();
    },
    close() { if (!shown) return; shown = false; host.remove(); pts.clear(); down = null; jobs.clear(); queued = false; unwatch(); },
    retry() { start(); },
    refresh: sync, select, face,
    above() { view.flat = !view.flat; renderApp(); },
    camera: () => ({ ...view }),
    get framesDrawn() { return framesDrawn; },
    // For tests and for finding faults: what is on the board, a square's place on the screen, and a snapshot
    pieces: () => [...figs.values()].map(f => ({ id: f.id, x: f.x, z: f.z, size: f.size, hp: f.hp, down: !!f.down, art: !!f.art, cutOut: !!f.art?.cutOut })),
    squareToScreen(x, z) { const v = new T.Vector3(wx(x), 0, wz(z)).project(cam), b = canvas.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; },
    picture() { aim(); ren.render(scene, cam); return canvas.toDataURL(); },
    forget() { art.clear(); },
  };
})();
