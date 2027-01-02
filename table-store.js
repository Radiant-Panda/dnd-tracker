// ── Tabletop Storage ─────────────────────────────────────────────────────────
// Maps, pieces and pictures are small records beside the campaign, never inside it: the campaign is always
// saved whole, so a moved piece must not be able to overwrite the fight.
//
//   users/{gm}/campaigns/{id}/table/{scene|stage|words}     what is showing now; players may open these
//   users/{gm}/campaigns/{id}/table/board                 the map the GM is showing (table-play-rules.js); players may open it
//   users/{gm}/campaigns/{id}/table/pic-{hash}            a picture on that map, named after what is in it
//   users/{gm}/campaigns/{id}/tableAsks/{id}              what a player wants to do on it; the GM's app answers and deletes it
//   users/{gm}/campaigns/{id}/tableGm/{what}~{id}     { what, id, data }; GM only
//
// In practice mode, and when nobody is signed in, the same records are kept in this browser (IndexedDB).
// Everything read is cleaned first, and records that can't be used are left out.

// state holds one record, now: which map is on the table
const TABLE_KINDS = ['state', 'maps', 'pictures', 'pieces', 'art', 'scenes'];
const TABLE_LIVE = ['scene', 'stage', 'words'];
const TABLE_OPEN = { live: /^(scene|stage|words)$/, board: /^board$/, pics: /^pic-[a-z0-9]{1,40}$/ };   // what players may open
const TABLE_DB = practiceKey('tiny_tome_table');

// Pieces are checked against the biggest board here; the map view puts them on their own
function _tableClean(what, raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (what === 'maps') return cleanMap(raw);
  if (what === 'pieces') { const p = cleanPiece(raw, { w: 40, h: 40 }); return p && { ...p, map: _trId(raw.map) }; }
  if (what === 'state') return { map: _trId(raw.map), free: !!raw.free, ...(_trId(raw.share) ? { share: raw.share } : {}) };   // share: the map players see
  if (what === 'scenes') return cleanScene(raw);
  if (what === 'live' || what === 'board') return raw; // cleaned where it is shown (table-stage.js, table-view.js)
  return cleanPicture(raw);
}
function _tableCheck(what, id) {
  const ok = TABLE_OPEN[what] ? TABLE_OPEN[what].test(id) : TABLE_KINDS.includes(what) && /^[A-Za-z0-9_-]{1,170}$/.test(id);
  if (!ok) throw new Error(`Not a table record: ${what}/${id}`);
}
function _tableGather(what, rows) {
  const out = {};
  for (const { id, data } of rows) { const clean = _tableClean(what, data); if (clean) out[id] = clean; }
  return out;
}

// ── In the database ──
const _tableCloud = {
  _camp(gm, camp) { return `users/${gm}/campaigns/${camp}`; },
  _doc(gm, camp, what, id) { return _fireDb.doc(TABLE_OPEN[what] ? `${this._camp(gm, camp)}/table/${id}` : `${this._camp(gm, camp)}/tableGm/${what}~${id}`); },
  _shelf(gm, camp) { return _fireDb.collection(`${this._camp(gm, camp)}/tableGm`); },
  watch(gm, camp, what, onRows) {
    // An error is not an empty answer: whoever listens keeps what they had
    const failed = err => console.warn(`[Table] Listener error (${what}):`, err);
    // Offline, the first answer is an empty guess. Nothing counts until the database itself has answered once.
    let heard = false;
    if (what === 'board') return this._doc(gm, camp, what, 'board').onSnapshot(d => onRows(d.exists ? [{ id: 'board', data: d.data() }] : []), failed);
    if (what !== 'live') return this._shelf(gm, camp).where('what', '==', what).onSnapshot({ includeMetadataChanges: true }, s => {
      if (!heard && s.metadata?.fromCache) return;
      heard = true; onRows(s.docs.map(d => d.data()));
    }, failed);
    // Players may open these records but not list them, so each has its own listener
    const now = {}, stops = TABLE_LIVE.map(id => this._doc(gm, camp, 'live', id).onSnapshot(d => {
      now[id] = d.exists ? { id, data: d.data() } : null;
      if (TABLE_LIVE.every(k => k in now)) onRows(Object.values(now).filter(Boolean));
    }, failed));
    return () => stops.forEach(f => f());
  },
  async get(gm, camp, what, id) { const d = await this._doc(gm, camp, what, id).get(); return !d.exists ? null : TABLE_OPEN[what] ? d.data() : d.data().data; },
  save(gm, camp, what, id, data) { return this._doc(gm, camp, what, id).set(TABLE_OPEN[what] ? data : { what, id, data }); },
  remove(gm, camp, what, id) { return this._doc(gm, camp, what, id).delete(); },
  // sure: fail when offline, instead of answering with what happens to be in memory
  async rows(gm, camp, what, sure) {
    if (what === 'pics') return (await _fireDb.collection(`${this._camp(gm, camp)}/table`).get()).docs.filter(d => TABLE_OPEN.pics.test(d.id)).map(d => ({ id: d.id, data: d.data() }));
    const all = this._shelf(gm, camp); return (await (what ? all.where('what', '==', what) : all).get(sure ? { source: 'server' } : undefined)).docs.map(d => d.data()); },
  async removeAll(gm, camp) {
    const [found, open, asks] = await Promise.all([this._shelf(gm, camp), ...['table', 'tableAsks'].map(c => _fireDb.collection(`${this._camp(gm, camp)}/${c}`))].map(c => c.get({ source: 'server' })));
    await Promise.all([...found.docs, ...open.docs, ...asks.docs].map(d => d.ref.delete()));
  },
};

// ── In this browser ──
const _tableLocal = {
  _open: null, _watchers: new Set(), _channel: null,
  _db() {
    return this._open = this._open || new Promise((resolve, reject) => {
      const q = indexedDB.open(TABLE_DB, 1);
      q.onupgradeneeded = () => q.result.createObjectStore('records', { keyPath: 'key' });
      q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); this._open = null; }; resolve(q.result); };
      q.onerror = () => { this._open = null; reject(q.error); };
    });
  },
  // Runs one transaction; resolves when it is safely stored
  async _run(mode, act) {
    const t = (await this._db()).transaction('records', mode), q = act(t.objectStore('records'));
    return new Promise((resolve, reject) => { t.oncomplete = () => resolve(q && q.result); t.onerror = t.onabort = () => reject(t.error); });
  },
  _range(camp, what) { const start = what ? `${camp}/${what}~` : `${camp}/`; return IDBKeyRange.bound(start, start + '\uffff'); },
  _tell(camp, what) { this._watchers.forEach(w => { if (w.camp === camp && (!what || w.what === what)) w.read(); }); },
  // Other tabs of this browser hear about changes too
  _listen() {
    if (this._channel || typeof BroadcastChannel === 'undefined') return;
    this._channel = new BroadcastChannel(TABLE_DB);
    this._channel.onmessage = e => this._tell(e.data.camp, e.data.what);
  },
  _changed(camp, what) { this._listen(); this._tell(camp, what); if (this._channel) this._channel.postMessage({ camp, what }); },
  watch(gm, camp, what, onRows) {
    this._listen();
    const w = { camp, what, read: () => this._run('readonly', s => s.getAll(this._range(camp, what)))
      .catch(err => { console.warn('[Table] This browser could not open its map storage:', err); return null; })
      .then(rows => { if (rows && this._watchers.has(w)) onRows(rows); }) };
    this._watchers.add(w); w.read();
    return () => this._watchers.delete(w);
  },
  async get(gm, camp, what, id) { const r = await this._run('readonly', s => s.get(`${camp}/${what}~${id}`)); return r ? r.data : null; },
  async save(gm, camp, what, id, data) { await this._run('readwrite', s => s.put({ key: `${camp}/${what}~${id}`, what, id, data })); this._changed(camp, what); },
  async remove(gm, camp, what, id) { await this._run('readwrite', s => s.delete(`${camp}/${what}~${id}`)); this._changed(camp, what); },
  rows(gm, camp, what) { return this._run('readonly', s => s.getAll(this._range(camp, what))); },
  async removeAll(gm, camp) { await this._run('readwrite', s => s.delete(this._range(camp))); this._changed(camp); },
};

// what: state | maps | pictures | pieces | art | scenes | live | board | pics. Watching pictures or art downloads all of them: use get for one.
var tableStore = {
  _place(gm) { return _fireDb && gm && gm !== 'local' ? _tableCloud : _tableLocal; },
  // onData gets { id: record } now and after every change, here or elsewhere. Returns a function that stops it.
  watch(gm, camp, what, onData) {
    let on = true;
    const stop = this._place(gm).watch(gm, camp, what, rows => { if (on) onData(_tableGather(what, rows)); });
    return () => { on = false; stop(); };
  },
  async get(gm, camp, what, id) { _tableCheck(what, id); return _tableClean(what, await this._place(gm).get(gm, camp, what, id)); },
  // Everything of one kind, once
  async list(gm, camp, what) { return _tableGather(what, await this._place(gm).rows(gm, camp, what)); },
  // The database refuses undefined values, so they are dropped here
  async save(gm, camp, what, id, data) { _tableCheck(what, id); await this._place(gm).save(gm, camp, what, id, JSON.parse(JSON.stringify(data))); },
  async remove(gm, camp, what, id) { _tableCheck(what, id); await this._place(gm).remove(gm, camp, what, id); },
  async removeAll(gm, camp) { await this._place(gm).removeAll(gm, camp); },
  // Everything the GM has prepared, by kind. What is showing right now is left out.
  async all(gm, camp) {
    const rows = await this._place(gm).rows(gm, camp, undefined, true);
    return Object.fromEntries(TABLE_KINDS.map(k => [k, _tableGather(k, rows.filter(r => r.what === k))]));
  },
  // For imports. New records are written before old ones go, so a failure never leaves less than there was.
  async replaceAll(gm, camp, kept) {
    const had = await this.all(gm, camp), saves = [], old = [];
    for (const what of TABLE_KINDS) {
      const now = {};
      for (const [id, raw] of Object.entries((kept && kept[what]) || {})) {
        try { _tableCheck(what, id); } catch { continue; }
        const clean = _tableClean(what, raw);
        if (clean) { if (what === 'state') delete clean.share; now[id] = clean; }   // players don't suddenly see a map because of an import
      }
      // All at once, so they are all queued even if the page is closed soon after
      saves.push(...Object.entries(now).map(([id, data]) => this.save(gm, camp, what, id, data)));
      old.push(...Object.keys(had[what]).filter(id => !now[id]).map(id => [what, id]));
    }
    await Promise.all(saves);
    await Promise.all(old.map(([what, id]) => this.remove(gm, camp, what, id)));
  },
};

// What players ask for. Only the GM's app reads them all; a player can add one and take their own back.
// Like _reqStore, tests swap this for one in memory.
var _askStore = {
  _col(gm, camp) { return _fireDb.collection(`users/${gm}/campaigns/${camp}/tableAsks`); },
  send(gm, camp, id, ask) { return this._col(gm, camp).doc(id).set({ ...ask, createdAt: firebase.firestore.FieldValue.serverTimestamp() }); },
  remove(gm, camp, id) { return this._col(gm, camp).doc(id).delete(); },
  // True only for the one GM window that gets to answer
  claim(gm, camp, id) { const ref = this._col(gm, camp).doc(id); return _fireDb.runTransaction(async t => { const s = await t.get(ref); if (!s.exists) return false; t.delete(ref); return true; }); },
  listen(gm, camp, onAsks) {
    return this._col(gm, camp).onSnapshot(s => onAsks(s.docs.map(d => ({ id: d.id, data: d.data({ serverTimestamps: 'estimate' }) }))), e => console.warn('[Table] Asks listener error:', e));
  },
};
