// ── Showing Players the Map ──────────────────────────────────────────────────
// The GM's half of playing on the map. While a map is being shown (state/now.share is its id) this writes the board
// players see whenever something on it changes, and answers what they ask for. It works from any page of the campaign,
// not only the Tabletop. What goes in the board, and what a player may do, is in table-play-rules.js.
//
// Fog comes in a later step. Until then players see everything on the map that is shown.

const tableShare = (() => {
  let gm = '', camp = '', key = '', stops = [], stopAsks = null, data = {}, timer = null, sent = null, done = [], last = {}, line = Promise.resolve();
  let there = null, ground = { id: '', pic: '' };          // there: the picture records that exist, null until looked up
  const taken = new Set();                                  // asks being answered
  const loaded = () => ['state', 'maps', 'pieces'].every(k => data[k]);
  const shownId = () => { const id = data.state?.now?.share; return id && data.maps?.[id] ? id : ''; };
  const warn = e => console.warn('[Table] Players may not see this:', e);

  // The GM's app calls this after every redraw
  function mount() {
    if (IS_PLAYER_VIEW || IS_SETUP_VIEW) return;
    const c = currentView === 'campaigns' ? '' : currentCampaignId || '';
    if (key === (c && _FS_USER + '/' + c)) return soon();
    leave(); if (!c) return;
    gm = _FS_USER; camp = c; key = gm + '/' + c;
    stops = ['state', 'maps', 'pieces'].map(what => tableStore.watch(gm, c, what, d => { data[what] = d; soon(); }));
  }
  function leave() {
    stops.forEach(f => f()); stops = []; if (stopAsks) stopAsks(); stopAsks = null; clearTimeout(timer); timer = null;
    key = gm = camp = ''; data = {}; sent = null; done = []; last = {}; there = null; ground = { id: '', pic: '' }; taken.clear();
  }
  // Not started over by later changes, or a busy fight would keep players waiting
  function soon() { if (key && !timer && loaded()) timer = setTimeout(() => { timer = null; publish(); }, 60); }

  // ── The board ──
  // Which characters run a piece is only known here; players work out their own
  function marksOf(charId) {
    const own = (db.characters[charId]?.ownCompanions || []).map(o => o.id);
    const shared = Object.values(db.companions || {}).filter(c => c.campaignId === camp && c.playerAccess !== 'view' && companionOwnerIds(c).includes(charId)).map(c => c.id);
    return new Set([charId, ...own, ...shared].map(rowMark));
  }
  // { board, names: mark → piece id, places, entries: the pictures used }
  function build() {
    const id = shownId(), c = db.campaigns.find(x => x.id === camp); if (!id || !c) return null;
    const map = data.maps[id], init = JSON.parse(JSON.stringify(c.initiative || { combatants: [] })), rows = init.combatants || [], places = {}; _syncLinkedCombatants(init);
    Object.values(data.pieces).forEach(p => { if (p.map === id) places[p.id] = cleanPiece(p, map); });
    const now = rows.length ? rows[(init.currentIndex || 0) % rows.length] : null, turn = now ? `${init.round || 1}:${now.id}` : '', entries = [], was = _combatPreview;
    _combatPreview = false;   // looking at the players' list must not change the pictures on their map
    try {
      const people = tableView.everyone(rows, places).map((cb, i) => {
        const pid = _pieceId(cb), entry = tableView.entry(cb); entries.push(entry);
        return { id: pid, name: cb.name, party: !!(cb.charId || cb.companionId || cb.ownCompanion || cb.type === 'player'), hp: cb.hp, maxHP: cb.maxHP, speed: _rowSpeed(cb), dash: tableView.dashing(pid, turn), fight: i < rows.length, pic: entry.shared?.id || '' };
      });
      const board = playersBoard({ map, pic: map.ground === 'picture' ? ground.id === map.picture ? ground.pic : '' : '', people, places, free: !rows.length || !!data.state.now.free, turn, now: now && _pieceId(now), done });
      return { board, entries, names: new Map(people.map(p => [pieceMark(p.id), p.id])), places };
    } finally { _combatPreview = was; }
  }
  function keepPic(pic) {
    const id = 'pic-' + rowMark(pic.data); if (there.has(id)) return id;
    there.add(id); tableStore.save(gm, camp, 'pics', id, pic).catch(e => { there?.delete(id); warn(e); }); return id;
  }
  // Pictures go out before the board that names them. Anything still loading comes along with a later board.
  function pictures(entries, map) {
    for (const e of entries) if (e.real && !(e.shared && there.has(e.shared.id))) {
      const k = Math.min(1, 384 / Math.max(e.real.w, e.real.h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(e.real.w * k)); c.height = Math.max(1, Math.round(e.real.h * k));
      c.getContext('2d').drawImage(e.real.canvas, 0, 0, c.width, c.height);
      e.shared = { id: keepPic({ data: c.toDataURL('image/webp', .85), w: c.width, h: c.height, cutOut: e.real.cutOut }) };
    }
    if (map.ground === 'picture' && map.picture && ground.id !== map.picture) {
      const want = ground = { id: map.picture, pic: '' }, k = key;
      tableStore.get(gm, camp, 'pictures', map.picture).then(p => { if (p && k === key && ground === want) { want.pic = keepPic({ data: p.data, w: p.w, h: p.h }); soon(); } }).catch(e => { if (ground === want) ground = { id: '', pic: '' }; warn(e); });
    }
  }
  async function publish() {
    const k = key; if (!k || !loaded()) return;
    if (!there) { const found = new Set(Object.keys(await tableStore.list(gm, camp, 'pics').catch(() => ({})))); if (k !== key) return; there = there || found; }
    if (!artReady()) { await loadArtIndex(); if (k !== key) return; }
    const id = shownId();
    if (!id) return stop();
    if (!stopAsks && _fireDb && gm !== 'local') stopAsks = _askStore.listen(gm, camp, asks => asks.forEach(a => { if (!taken.has(a.id)) { taken.add(a.id); line = line.then(() => answer(k, a)).catch(e => { taken.delete(a.id); warn(e); }); } }));
    const first = build(); if (!first) return;
    pictures(first.entries, data.maps[id]);
    const { board, entries } = build(), json = JSON.stringify(board); if (json === sent) return;
    sent = json; tableStore.save(gm, camp, 'board', 'board', board).catch(e => { if (sent === json) sent = null; warn(e); });
    // Once every picture has settled, those nobody needs any more go
    const used = new Set([board.map.picture, ...board.people.map(p => p.pic)]); if (entries.every(e => e.real !== undefined) && (board.map.ground !== 'picture' || board.map.picture)) [...there].filter(p => !used.has(p)).forEach(drop);
  }
  function drop(id) { there.delete(id); tableStore.remove(gm, camp, 'pics', id).catch(warn); }
  function stop() {
    if (stopAsks) { stopAsks(); stopAsks = null; }
    if (sent === '') return; sent = ''; done = []; last = {};
    tableStore.remove(gm, camp, 'board', 'board').catch(warn); [...there].forEach(drop); ground = { id: '', pic: '' };
  }

  // ── Answering players, one at a time ──
  async function answer(k, { id, data: raw }) {
    if (k !== key) return;
    const mine = await _askStore.claim(gm, camp, id); taken.delete(id); if (!mine || k !== key) return;
    const ask = cleanAsk(raw), sentAt = raw?.createdAt?.toMillis?.() ?? Date.now(), c = db.campaigns.find(x => x.id === camp), b = ask && build();
    if (!b || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || !(c.characters || []).includes(ask.charId) || Date.now() - sentAt > 600000) return;
    const marks = marksOf(ask.charId), no = ask.kind === 'undo' ? takeBack(ask, b) : act(ask, b, answerAsk(b.board, ask, marks));
    done = [...done, { id, no: no || '' }].slice(-40); await publish();
  }
  function act(ask, { names, places }, a) {
    if (a.no) return a.no;
    const map = shownId();
    if (a.door) { const next = cleanMap({ ...data.maps[map], things: a.door.things, tops: a.door.tops, sides: a.door.sides }); data.maps = { ...data.maps, [map]: next }; tableStore.save(gm, camp, 'maps', map, next).catch(warn); return ''; }
    const id = names.get(a.move.id), was = places[id], turn = tableTurn(), used = (was.turn === turn ? was.used || 0 : 0) + a.move.cost;
    if (ask.dash) tableView.setDash(id, turn);
    place(map, id, { id, x: a.move.x, z: a.move.z, size: was.size, ...(used > 0 && turn ? { used, turn } : {}) });
    last[ask.charId] = { id, was, turn, map, to: [a.move.x, a.move.z] }; tableView.noteMove(last[ask.charId]);
    return '';
  }
  const tableTurn = () => { const i = db.campaigns.find(c => c.id === camp)?.initiative, n = i?.combatants?.length; return n ? `${i.round || 1}:${i.combatants[(i.currentIndex || 0) % n].id}` : ''; };
  function place(map, id, rec) { const k = map + '_' + id; data.pieces = { ...data.pieces, [k]: { ...rec, map } }; tableStore.save(gm, camp, 'pieces', k, data.pieces[k]).catch(warn); }
  function takeBack(ask, { places, board }) {
    const u = last[ask.charId], p = u && places[u.id], gone = 'That move can no longer be taken back.';
    if (!u || u.map !== shownId() || u.turn !== tableTurn() || !p || p.x !== u.to[0] || p.z !== u.to[1]) return gone;
    const mark = pieceMark(u.id), down = new Set(board.people.filter(x => x.down).map(x => x.id));
    if (!fitsAt({ id: mark, size: p.size }, u.was.x, u.was.z, board.map, board.pieces.map(x => ({ ...x, down: down.has(x.id) })), new Set())) return 'Someone is standing there now.';
    delete last[ask.charId]; place(u.map, u.id, u.was); return '';
  }

  return { mount, leave, soon, shown: shownId, board: () => build()?.board || null };
})();
