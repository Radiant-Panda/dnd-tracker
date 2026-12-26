// Browser test for practice mode. Serves the app on localhost, because the flag only works there.
const http = require('http'), fs = require('fs'), path = require('path');
const { launch } = require('./browser');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail))); };
(async () => {
  const server = http.createServer((q, a) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { a.statusCode = 404; return a.end(); }
    a.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(a);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://localhost:${server.address().port}/`;
  const b = await launch();
  try {
    const pg = await b.newPage(); const errs = [], cloud = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('request', r => { if (/(googleapis\.com|firebaseapp\.com|firebasestorage\.app)$/.test(new URL(r.url()).hostname) && !/^fonts\./.test(new URL(r.url()).hostname)) cloud.push(r.url()); });

    // Without the flag it is the normal app
    await pg.goto(base, { waitUntil: 'load' }); await wait(600);
    check('no practice label without the flag', await pg.evaluate(() => !document.getElementById('practice-banner') && PRACTICE_MODE === false));
    await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('dnd_tracker_v1', 'REAL'); localStorage.setItem('dnd_tracker_v1_backup', 'REAL'); localStorage.setItem('dnd_theme_v1', 'arcane'); });
    cloud.length = 0;

    await pg.goto(base + '?practice=1', { waitUntil: 'load' }); await wait(600);
    const s = await pg.evaluate(() => ({ fb: typeof firebase, db: _fireDb, ready: _firestoreReady || _storageReady || _authReady,
      label: document.getElementById('practice-banner')?.textContent || '', app: document.getElementById('app').style.display, camps: db.campaigns.length }));
    check('the database code is gone', s.fb === 'undefined' && s.db === null && !s.ready, s);
    check('the page says Practice copy', s.label.includes('Practice copy'), s.label);
    check('the app opens without signing in, and empty', s.app === '' && s.camps === 0, s);

    // Load a file the way a person would
    const tmp = path.join(require('os').tmpdir(), `tiny-tome-practice-${process.pid}.json`);
    const load = async text => { fs.writeFileSync(tmp, text); await (await pg.$('#practice-file')).uploadFile(tmp); await wait(300); };
    await load(JSON.stringify({ campaigns: [{ id: 'c1', name: 'Hollow Wood', characters: [], npcs: [], journal: [] }], characters: {}, npcs: {} }));
    await pg.click('#modal-content .btn-danger'); await wait(200);
    check('an exported file loads', await pg.evaluate(() => db.campaigns[0]?.name === 'Hollow Wood'));
    await load('not a real file');
    check('a damaged file keeps what was there', await pg.evaluate(() => db.campaigns[0]?.name === 'Hollow Wood' && /Invalid file/.test(document.getElementById('modal-content').textContent)));
    fs.unlinkSync(tmp);

    await pg.evaluate(() => { db.campaigns[0].name = 'Changed'; saveData(db); applyTheme('crimson'); showCampaign('c1'); openSetupLinkModal(); });
    await wait(1800); // longer than the cloud save delay
    const keys = await pg.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    check('real saved data is untouched', keys.dnd_tracker_v1 === 'REAL' && keys.dnd_tracker_v1_backup === 'REAL' && keys.dnd_theme_v1 === 'arcane', Object.keys(keys));
    check('practice saves use their own names', (keys.practice_dnd_tracker_v1 || '').includes('Changed'), Object.keys(keys));
    await pg.reload({ waitUntil: 'load' }); await wait(500);
    check('the practice copy survives a reload', await pg.evaluate(() => db.campaigns[0]?.name === 'Changed'));
    check('nothing was sent to the database', cloud.length === 0, cloud.slice(0, 3));
    check('no page errors', errs.length === 0, errs);
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - bad} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
