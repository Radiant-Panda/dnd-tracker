// ── Session Kit storage ──────────────────────────────────────────────────────
// Records sit beside the campaign and characters, never inside them:
//   campaigns/{id}/log, handouts, handoutPics, tables    the GM's only
//   characters/{id}/mail, mailPics                       what one player was sent; they may read it
//   characters/{id}/replies                              a player's answers; only the GM can read them
// Paths here start below users/{gm}/. Without a database (practice copy, signed out) records live in memory.
const sessionStore = (() => {
  const mem = new Map(), subs = new Set(), CAMPAIGN = ['log', 'handouts', 'handoutPics', 'tables'], CHARACTER = ['mail', 'mailPics'];
  const user = () => (IS_PLAYER_VIEW ? _pvGmUid : _FS_USER);
  const cloud = () => !!(_firestoreReady && user() && user() !== 'local');
  const ref = p => _fireDb.doc(`users/${user()}/${p}`), folder = p => p.slice(0, p.lastIndexOf('/')), copy = x => JSON.parse(JSON.stringify(x));
  const inFolder = f => [...mem].filter(([p]) => folder(p) === f).map(([p, d]) => ({ ...copy(d), id: p.slice(f.length + 1) }));
  function put(d, k, v) { const at = k.split('.'), last = at.pop(); at.reduce((o, x) => (o[x] = o[x] || {}), d)[last] = v; }
  // ops: [path, data] saves, [path, null] deletes, [path, { 'rolls.x': … }, true] changes only those fields. All or nothing.
  async function write(ops) {
    if (!cloud()) {
      ops.forEach(([p, d, part]) => { if (!d) mem.delete(p); else if (part) { const o = mem.get(p); if (o) Object.entries(copy(d)).forEach(([k, v]) => put(o, k, v)); } else mem.set(p, copy(d)); });
      const hit = new Set(ops.map(o => folder(o[0]))); subs.forEach(s => { if (hit.has(s.f)) s.cb(inFolder(s.f)); }); return;
    }
    for (let i = 0; i < ops.length; i += 400) {
      const batch = _fireDb.batch();
      ops.slice(i, i + 400).forEach(([p, d, part]) => { if (!d) batch.delete(ref(p)); else if (part) batch.update(ref(p), copy(d)); else batch.set(ref(p), copy(d)); });
      await batch.commit();
    }
  }
  // cb gets every record in the folder each time one changes
  function listen(f, cb, failed) {
    if (!cloud()) { const s = { f, cb }; subs.add(s); cb(inFolder(f)); return () => subs.delete(s); }
    return _fireDb.collection(`users/${user()}/${f}`).onSnapshot(s => cb(s.docs.map(d => ({ ...d.data(), id: d.id }))), e => { console.warn('[Session] listener error:', e.message); if (failed) failed(e); });
  }
  async function get(p) { if (!cloud()) return mem.has(p) ? copy(mem.get(p)) : null; const s = await ref(p).get(); return s.exists ? s.data() : null; }
  async function list(f) { if (!cloud()) return inFolder(f); const s = await _fireDb.collection(`users/${user()}/${f}`).get(), out = []; s.forEach(d => out.push({ ...d.data(), id: d.id })); return out; }
  // A player's answer. The rules only let players add these.
  async function reply(charId, d) {
    const p = `characters/${charId}/replies/${uid()}`;
    if (!cloud()) return write([[p, { ...d, createdAt: Date.now() }]]);
    await ref(p).set({ ...d, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
  }
  const gather = async folders => (await Promise.all(folders.map(async f => (await list(f)).map(({ id, ...d }) => [`${f}/${id}`, d])))).flat();
  const foldersOf = (camps, chars, replies) => [...camps.flatMap(c => CAMPAIGN.map(k => `campaigns/${c}/${k}`)), ...chars.flatMap(c => [...CHARACTER, ...(replies ? ['replies'] : [])].map(k => `characters/${c}/${k}`))];
  // Everything, for the export file: { path: record }
  async function exportAll(camps, chars) { return Object.fromEntries(await gather(foldersOf(camps, chars))); }
  async function importAll(records, camps, chars) {
    const ok = new Set(foldersOf(camps, chars)), ops = Object.entries(records || {}).filter(([p, d]) => ok.has(folder(p)) && d && typeof d === 'object');
    for (let i = 0; i < ops.length; i += 10) await write(ops.slice(i, i + 10));   // pictures are big, and one save has a size limit
  }
  // Deleting a campaign or character does not delete what is stored beside it, so this does
  async function remove(camps, chars) { const all = await gather(foldersOf(camps, chars, true)); if (all.length) await write(all.map(([p]) => [p, null])); }
  return { write, listen, get, list, reply, exportAll, importAll, remove, cloud };
})();
