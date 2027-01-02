// A pretend Firestore for browser tests that need the app's real start-up, saving and links.
//   const open = pageOpener(browser, errs); const page = await open('?campaign=…', { docs, locked, uid, local });
// In the page: __docs is the database, __put(path, data) and __del(path) are someone else's changes, __reads what was read.
const path = require('path');
const APP = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');

// Stands in for the Firebase SDK. window.__docs is the database; window.__deny(path) says what the rules refuse.
function fakeFirebase() {
  const docs = window.__docs = window.__docs || {}, reads = window.__reads = [], subs = [], copy = x => JSON.parse(JSON.stringify(x));
  const refuse = p => window.__locked && (/^users\/[^/]+\/campaigns\/[^/]+$/.test(p));
  const snap = (p, mine = false) => { const d = docs[p] && copy(docs[p]); return { id: p.split('/').pop(), exists: !!d, data: () => d, ref: { path: p, delete: async () => del(p, true) }, metadata: { hasPendingWrites: mine } }; };
  const wire = (p, d) => { if (window.__wire) window.__wire(p, d === null ? null : copy(d)); };   // joinPages: other pages hear about it
  // mine: our own write. Firestore tells listeners at once, marked as still on its way, and says nothing when it lands.
  const tell = (p, mine, type) => { subs.filter(s => s.on && s.p === p).forEach(s => s.cb(snap(p, mine))); const c = p.slice(0, p.lastIndexOf('/')); colSubs.filter(s => s.on && s.c === c).forEach(s => s.cb(list(c, [{ type, doc: snap(p, mine) }], mine))); };
  const put = (p, d, mine) => { const type = p in docs ? 'modified' : 'added'; docs[p] = copy(d); tell(p, mine, type); if (mine) wire(p, d); }, del = (p, mine) => { delete docs[p]; tell(p, mine, 'removed'); if (mine) wire(p, null); }, colSubs = [], sleep = () => new Promise(r => setTimeout(r, 1));
  const merge = (p, d) => { if (!(p in docs)) throw new Error('missing'); const o = copy(docs[p]); Object.entries(d).forEach(([k, v]) => { const at = k.split('.'); if (at.length > 1) { const last = at.pop(); at.reduce((x, y) => (x[y] = x[y] || {}), o)[last] = v; } else if (v && v.__del) delete o[k]; else o[k] = v && v.__union ? [...new Set([...(o[k] || []), v.__union])] : v; }); put(p, o, true); };
  window.__put = (p, d) => put(p, d); window.__del = p => del(p);   // someone else's change
  const doc = p => ({ path: p, collection: c => col(`${p}/${c}`),
    get: async () => { await sleep(); reads.push(p); if (refuse(p)) throw Object.assign(new Error('denied'), { code: 'permission-denied' }); return snap(p); },
    set: async d => { if (window.__refuseWrites) throw new Error('offline'); if (window.__holdWrites) await window.__holdWrites; put(p, d, true); }, update: async d => merge(p, d), delete: async () => del(p, true),
    onSnapshot: (cb, err) => { const s = { p, cb, on: true }; reads.push(p); setTimeout(() => { if (!s.on) return; if (refuse(p)) { s.on = false; if (err) err(new Error('denied')); } else { subs.push(s); cb(snap(p)); } }, 1); return () => { s.on = false; }; } });
  const list = (c, changes, mine = false) => { const docsIn = Object.keys(docs).filter(p => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/')).map(p => snap(p)); return { empty: !docsIn.length, docs: docsIn, forEach: f => docsIn.forEach(f), docChanges: () => changes || docsIn.map(doc => ({ type: 'added', doc })), metadata: { hasPendingWrites: mine, fromCache: false } }; };
  const only = (s, f, v) => ({ ...s, docs: s.docs.filter(d => d.data()[f] === v) });
  const col = c => ({ doc: id => doc(`${c}/${id}`), get: async () => { reads.push(c + '/'); return list(c); }, where: (f, _, v) => (f !== 'what' ? col(c + '/none') : { get: async () => { reads.push(c + '/'); return only(list(c), f, v); }, onSnapshot: (...a) => { const cb = a.find(x => typeof x === 'function'); return col(c).onSnapshot(s => cb(only(s, f, v))); } }), onSnapshot: (...a) => { const cb = a.find(x => typeof x === 'function'); reads.push(c + '/'); const s = { c, cb, on: true }; setTimeout(() => { if (!s.on) return; colSubs.push(s); cb(list(c)); }, 1); return () => { s.on = false; }; } });
  const db = { doc, collection: col, settings() {}, enablePersistence: async () => {}, runTransaction: async f => { const ops = [], out = await f({ get: r => r.get(), set: (r, d) => ops.push(() => put(r.path, d, true)), update: (r, d) => ops.push(() => merge(r.path, d)), delete: r => ops.push(() => del(r.path, true)) }); ops.forEach(g => g()); return out; }, batch: () => { const ops = []; return { set: (r, d) => ops.push(() => put(r.path, d, true)), update: (r, d) => ops.push(() => merge(r.path, d)), delete: r => ops.push(() => del(r.path, true)), commit: async () => { if (window.__refuseWrites) throw new Error('offline'); window.__commits = (window.__commits || 0) + 1; ops.forEach(f => f()); await new Promise(r => setTimeout(r, window.__commitDelay || 0)); } }; } };
  const auth = { currentUser: { uid: window.__uid, isAnonymous: window.__uid !== 'gm' }, signInAnonymously: async () => {}, onAuthStateChanged: cb => setTimeout(() => cb(auth.currentUser), 1), signOut: async () => {}, setPersistence: async () => {} };
  const firestore = () => db; firestore.FieldValue = { arrayUnion: v => ({ __union: v }), serverTimestamp: () => 1, delete: () => ({ __del: 1 }) }; const authFn = () => auth; authFn.Auth = { Persistence: { LOCAL: 1 } }; authFn.GoogleAuthProvider = function () {};
  window.firebase = { apps: [], initializeApp() { this.apps.push(1); return {}; }, app: () => ({}), firestore, auth: authFn, storage: () => ({ ref: () => ({}) }) };
}

function pageOpener(b, errs) {
  return async (query, { docs = {}, locked = false, uid = 'player', local = null } = {}) => {
    const ctx = await b.createBrowserContext(), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.setRequestInterception(true);
    pg.on('request', q => (/githubusercontent/.test(q.url()) ? q.abort() : /firebase/.test(q.url()) && /^https?:/.test(q.url()) ? q.respond({ status: 200, contentType: 'text/javascript', body: '' }) : q.continue()));
    await pg.evaluateOnNewDocument(`window.__docs=${JSON.stringify(docs)};window.__locked=${locked};window.__uid=${JSON.stringify(uid)};${local ? `localStorage.setItem('dnd_tracker_v1',${JSON.stringify(local)});localStorage.setItem('dnd_tracker_v1_backup',${JSON.stringify(local)});` : ''}(${fakeFirebase})();`);
    await pg.goto(APP + query, { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 1500)); return pg;
  };
}
// What one page writes, the others see a moment later, like a real database. Only paths that match.
async function joinPages(pages, match = /./) {
  for (const pg of pages) {
    await pg.exposeFunction('__wired', (p, d) => { if (match.test(p)) pages.filter(o => o !== pg && !o.isClosed()).forEach(o => o.evaluate((p, d) => { if (d === null) __del(p); else __put(p, d); }, p, d).catch(() => {})); });
    await pg.evaluate(() => { window.__wire = window.__wired; });
  }
}
module.exports = { pageOpener, joinPages };
