// Where maps, pieces and pictures are kept: in practice mode (two tabs), in a pretend database, in exports and on delete.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { launch } = require('./browser');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + String(JSON.stringify(detail)).slice(0, 500))); };
const PNG = 'data:image/png;base64,AAAA';
const KINDS = {
  maps: { name: 'Inn', w: 20, h: 12, ground: 'stone', picture: 'p1', nudgeX: 0.25, nudgeZ: 0,
    floor: Array(12).fill('o'.repeat(20)).join('/'), things: Array(12).fill('wνя' + '.'.repeat(16) + 'l').join('/'), tops: '', sides: Array(12).fill('....d' + '.'.repeat(16)).join('/'), turns: Array(12).fill('.e' + '.'.repeat(18)).join('/'), rugs: Array(12).fill('bk' + '.'.repeat(18)).join('/') },
  pictures: { name: 'Inn floor', data: PNG, w: 4, h: 4, cutOut: false },
  pieces: { id: 'cb1', x: 3, z: 4, size: 2, map: 'm1' },
  art: { name: 'Dire Wolf', data: PNG, w: 4, h: 4, cutOut: true },
  scenes: { title: 'The gate', picture: 'p1', thumb: PNG, fill: false },
};

// A tiny stand-in for the database, kept in window.__docs
function fakeDb() {
  const docs = window.__docs = {}, subs = new Set(), copy = x => JSON.parse(JSON.stringify(x)), tell = () => subs.forEach(s => s());
  const plain = v => { if (v === undefined) throw new Error('undefined is not allowed'); if (v && typeof v === 'object') Object.values(v).forEach(plain); };
  const snap = p => ({ id: p.split('/').pop(), ref: doc(p), exists: p in docs, data: () => docs[p] && copy(docs[p]) });
  const live = (read, cb) => { const s = () => cb(read()); subs.add(s); setTimeout(() => subs.has(s) && s(), 1); return () => subs.delete(s); };
  const doc = p => ({ path: p, get: async () => snap(p), set: async d => { plain(d); docs[p] = copy(d); tell(); }, delete: async () => { delete docs[p]; tell(); }, onSnapshot: cb => live(() => snap(p), cb) });
  const col = (c, test = () => true) => { const read = () => ({ docs: Object.keys(docs).filter(p => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/') && test(docs[p])).map(snap) }); return { doc: id => doc(`${c}/${id}`), where: (f, op, v) => col(c, d => test(d) && d[f] === v), get: async () => read(), onSnapshot: (o, cb) => live(read, cb) }; };
  return { doc, collection: c => col(c) };
}

setTimeout(() => { console.log('FAIL took longer than 60 seconds'); process.exit(1); }, 60000).unref();
(async () => {
  const server = http.createServer((q, a) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { a.statusCode = 404; return a.end(); }
    a.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(a);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${server.address().port}/?practice=1`, b = await launch(), errs = [], google = [];
  const tab = async () => { const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('request', r => { if (/(firestore|identitytoolkit|securetoken|firebasestorage)\.googleapis|firebaseapp/.test(r.url())) google.push(r.url()); }); await pg.goto(url, { waitUntil: 'load' }); await wait(300); return pg; };
  const camp = (...ids) => ({ campaigns: ids.map(id => ({ id, name: 'Camp ' + id, characters: [], npcs: [], journal: [] })), characters: {}, npcs: {} });
  const tmp = path.join(os.tmpdir(), `tiny-tome-table-${process.pid}.json`);
  // Not pg.click: Chrome never finishes a real click in a tab that is behind another
  const sayYes = pg => pg.evaluate(() => document.querySelector('#modal-content .btn-danger').click());
  const importFile = async (pg, obj) => { fs.writeFileSync(tmp, typeof obj === 'string' ? obj : JSON.stringify(obj)); await (await pg.$('#practice-file')).uploadFile(tmp); await wait(300); await sayYes(pg); await wait(500); };
  try {
    const one = await tab(), two = await tab();
    await importFile(one, camp('c1', 'c2'));

    // ── saving and watching, in two tabs ──
    const watchAll = pg => pg.evaluate(() => { window.got = {}; window.calls = {}; window.stops = ['maps', 'pictures', 'pieces', 'art', 'scenes', 'live'].map(w => tableStore.watch('local', 'c1', w, d => { got[w] = d; calls[w] = (calls[w] || 0) + 1; })); });
    await watchAll(one); await watchAll(two); await wait(200);
    check('with nothing saved, every list arrives empty', await two.evaluate(() => Object.values(got).length === 6 && Object.values(got).every(d => !Object.keys(d).length)), await two.evaluate(() => got));
    const before = await one.evaluate(() => JSON.stringify(db));
    await one.evaluate(async k => { for (const [w, d] of Object.entries(k)) await tableStore.save('local', 'c1', w, w === 'pieces' ? 'm1_cb1' : w[0] + '1', d); await tableStore.save('local', 'c1', 'live', 'scene', { on: true, title: 'Hi' }); await tableStore.save('local', 'c2', 'maps', 'other', { name: 'Elsewhere' }); }, KINDS);
    await wait(300);
    const want = { maps: { m1: KINDS.maps }, pictures: { p1: KINDS.pictures }, pieces: { m1_cb1: KINDS.pieces }, art: { a1: KINDS.art }, scenes: { s1: KINDS.scenes }, live: { scene: { on: true, title: 'Hi' } } };
    const sort = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)), same = (a, c) => sort(a) === sort(c);
    check('this tab hears every kind', same(await one.evaluate(() => got), want), await one.evaluate(() => got));
    check('so does the other tab, and only for its own campaign', same(await two.evaluate(() => got), want), await two.evaluate(() => got));
    check('saving never touches the campaign', before === await one.evaluate(() => JSON.stringify(db)));
    await two.evaluate(() => tableStore.save('local', 'c1', 'pieces', 'm1_cb1', { id: 'cb1', x: 9, z: 9, size: 2, map: 'm1' })); await wait(200);
    check('a move in the other tab shows here', await one.evaluate(() => got.pieces.m1_cb1.x === 9));
    const one1 = await one.evaluate(async () => [await tableStore.get('local', 'c1', 'pictures', 'p1'), await tableStore.get('local', 'c1', 'pictures', 'nope')]);
    check('one picture can be fetched by itself', same(one1[0], KINDS.pictures) && one1[1] === null, one1);
    await one.evaluate(() => tableStore.remove('local', 'c1', 'art', 'a1')); await wait(200);
    check('removing one shows in both tabs', await one.evaluate(() => !got.art.a1) && await two.evaluate(() => !got.art.a1));
    check('after stopping, nothing more arrives', await one.evaluate(async () => { stops.forEach(f => f()); const n = calls.maps; await tableStore.save('local', 'c1', 'maps', 'm1', { name: 'Inn 2' }); await new Promise(r => setTimeout(r, 200)); return calls.maps === n; }));
    const dirty = await one.evaluate(async () => { await tableStore.save('local', 'c1', 'pictures', 'bad', { data: 'https://x.example/a.png', w: 1, h: 1 }); const r = await tableStore.get('local', 'c1', 'pictures', 'bad'); await tableStore.remove('local', 'c1', 'pictures', 'bad'); const tries = await Promise.all([['maps', 'a~b'], ['maps', '../x'], ['nope', 'a'], ['live', 'other']].map(([w, i]) => tableStore.save('local', 'c1', w, i, {}).then(() => 'saved', () => 'refused'))); return { r, tries }; });
    check('unusable records are not handed out, and odd names are refused', dirty.r === null && dirty.tries.every(t => t === 'refused'), dirty);
    await one.evaluate(k => tableStore.save('local', 'c1', 'art', 'a1', k), KINDS.art);

    // ── export and import ──
    const file = await one.evaluate(async () => (await exportText()).text), parsed = JSON.parse(file);
    check('the export gains one key and no live screen', Object.keys(parsed).includes('table') && same(Object.keys(parsed.table).sort(), ['c1', 'c2']) && !file.includes('"live"') && parsed.campaigns.length === 2, Object.keys(parsed.table || {}));
    await one.evaluate(async () => { await tableStore.removeAll('local', 'c1'); await tableStore.save('local', 'c1', 'maps', 'newer', { name: 'Made after the export' }); });
    await importFile(one, file);
    const back = await one.evaluate(() => tableStore.all('local', 'c1'));
    check('import brings back maps, pieces, pictures, art and scenes', back.maps.m1?.name === 'Inn 2' && same(back.pictures.p1, KINDS.pictures) && same(back.art.a1, KINDS.art) && same(back.scenes.s1, KINDS.scenes) && back.pieces.m1_cb1?.x === 9, back);
    check('and replaces what was there, like the rest of an import', !back.maps.newer, Object.keys(back.maps));
    check('map data never ends up inside the campaign data', await one.evaluate(() => !('table' in db) && !localStorage.getItem('practice_dnd_tracker_v1').includes('Inn 2')));
    await importFile(one, camp('c1', 'c2'));
    check('an export from before maps still imports, and leaves the maps alone', await one.evaluate(async () => db.campaigns.length === 2 && !!(await tableStore.all('local', 'c1')).maps.m1));
    await importFile(one, { ...camp('c1', 'c2'), table: { c1: { maps: { 'a"><img src=x>': { name: 'x' }, ok: { name: 'Fine' } }, pictures: { p: { data: 'javascript:alert(1)' } }, live: { scene: {} } }, ghost: { maps: { g: {} } } } });
    const odd = await one.evaluate(async () => [await tableStore.all('local', 'c1'), await tableStore.all('local', 'ghost')]);
    check('a tampered file brings in only what is safe', same(Object.keys(odd[0].maps), ['ok']) && !Object.keys(odd[0].pictures).length && !Object.keys(odd[1].maps).length, odd);

    // ── deleting a campaign ──
    await one.evaluate(async () => { await tableStore.save('local', 'c1', 'live', 'stage', { people: [] }); deleteCampaign('c1'); }); await sayYes(one); await wait(400);
    const left = await one.evaluate(() => new Promise((res, rej) => { const q = indexedDB.open('practice_tiny_tome_table'); q.onerror = rej; q.onsuccess = () => { const a = q.result.transaction('records').objectStore('records').getAllKeys(); a.onsuccess = () => { q.result.close(); res(a.result); }; }; }));
    check('deleting a campaign leaves none of its records, and keeps the other one', left.length === 1 && left[0].includes('c2'), left);
    check('practice mode sends nothing to Google', !google.length, google.slice(0, 3));

    // ── the real database, pretended ──
    const cloud = await one.evaluate(async ([src, kinds]) => {
      _fireDb = new Function('return (' + src + ')()')(); const heard = [], lives = [];
      const stop = tableStore.watch('gm', 'c9', 'maps', d => heard.push(Object.keys(d).join())), stop2 = tableStore.watch('gm', 'c9', 'live', d => lives.push(Object.keys(d).join()));
      for (const [w, d] of Object.entries(kinds)) await tableStore.save('gm', 'c9', w, 'x1', w === 'maps' ? { ...d, extra: undefined } : d);
      await tableStore.save('gm', 'c9', 'live', 'scene', { on: true }); await new Promise(r => setTimeout(r, 50));
      const paths = Object.keys(__docs).sort(), all = await tableStore.all('gm', 'c9'), one = await tableStore.get('gm', 'c9', 'art', 'x1');
      await tableStore.remove('gm', 'c9', 'maps', 'x1'); await new Promise(r => setTimeout(r, 20)); stop(); stop2();
      await tableStore.removeAll('gm', 'c9'); const left = Object.keys(__docs); _fireDb = null; return { heard, lives, paths, all, one, left };
    }, [fakeDb.toString(), KINDS]);
    const at = 'users/gm/campaigns/c9/';
    check("records go to the GM's own shelf, and only live ones where players can read", same(cloud.paths, [at + 'table/scene', ...['art', 'maps', 'pictures', 'pieces', 'scenes'].map(w => `${at}tableGm/${w}~x1`)]), cloud.paths);
    check('the database gives back what was saved', same(cloud.all.maps.x1, KINDS.maps) && same(cloud.one, KINDS.art) && cloud.heard.includes('x1') && cloud.heard.at(-1) === '' && cloud.lives.at(-1) === 'scene', cloud);
    check('and can be emptied', !cloud.left.length, cloud.left);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); server.close(); try { fs.unlinkSync(tmp); } catch {} }
  console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
