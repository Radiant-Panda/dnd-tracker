// The redesign's foundation: fonts, painted forest, calm background, menu.
const http = require('http'), fs = require('fs'), path = require('path');
const { launch } = require('./browser');
const { installSample } = require('./sample-campaign');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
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
  const url = `http://localhost:${server.address().port}/?practice=1`, b = await launch();
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 800 }); const errs = [], google = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('request', r => { if (/fonts\.(googleapis|gstatic)/.test(r.url())) google.push(r.url()); });
    await pg.goto(url, { waitUntil: 'load' }); await wait(500);
    const fonts = await pg.evaluate(async () => { await Promise.all(['700 20px Almendra', '700 20px Texturina', '400 20px "Alegreya Sans"'].map(f => document.fonts.load(f))); return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')); });
    check('the three fonts load from the app', ['Almendra', 'Texturina', 'Alegreya Sans'].every(f => fonts.includes(f)), fonts);
    check('nothing is fetched from Google Fonts', !google.length, google);

    const scenes = await pg.evaluate(() => Object.keys(THEMES).map(k => {
      const before = Look.paintCount; applyTheme(k); const painted = Look.paintCount - before; applyTheme(k); renderApp();
      const c = document.getElementById('scene'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0; for (let i = 0; i < d.length; i += 4001) sum = (sum * 31 + d[i]) % 1e9;
      return { k, painted, again: Look.paintCount - before - painted, sum };
    }));
    check('every theme has its own place', scenes.length === 9 && scenes.every(s => s.k) && await pg.evaluate(() => Object.keys(THEMES).every(k => Look.places.includes(k))) && new Set(scenes.map(s => s.sum)).size === 9, scenes);
    check('a theme is painted once, and never again by normal use', scenes.slice(1).every(s => s.painted === 1 && s.again === 0), scenes);

    check('the lights drift by default', await pg.evaluate(() => !Look.calm && Look.lightsRunning()));
    await pg.evaluate(() => { document.getElementById('app-menu').open = true; }); await pg.click('#calm-toggle'); await wait(150);
    const still = await pg.evaluate(async () => { const c = document.getElementById('scene-lights'), x = c.getContext('2d'); let calls = 0; const real = x.clearRect.bind(x); x.clearRect = (...a) => { calls++; real(...a); }; await new Promise(r => setTimeout(r, 300)); return { calls, blank: !x.getImageData(0, 0, c.width, c.height).data.some(v => v), running: Look.lightsRunning() }; });
    check('Calm background stops and clears the lights', !still.calls && still.blank && !still.running, still);
    const stored = await pg.evaluate(() => Object.keys(localStorage)); check('the setting is kept in the browser, apart from campaign data', stored.includes('practice_dnd_calm_v1') && await pg.evaluate(() => !JSON.stringify(db).includes('calm')), stored);
    await pg.reload({ waitUntil: 'load' }); await wait(300);
    check('Calm background is remembered', await pg.evaluate(() => Look.calm && document.getElementById('calm-toggle').checked));
    await pg.evaluate(() => localStorage.clear()); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await pg.reload({ waitUntil: 'load' }); await wait(200);
    check('Calm background starts on when the computer asks for less motion', await pg.evaluate(() => Look.calm)); await pg.emulateMediaFeatures([]);

    const menu = await pg.evaluate(() => { const m = document.getElementById('app-menu'); m.open = true; const t = m.textContent; const r = { t, themes: m.querySelectorAll('.theme-swatch-item').length }; document.body.click(); r.closed = !m.open; return r; });
    check('the Menu holds nine themes, Calm background, Export, Import and Sign out', menu.themes === 9 && ['Calm background', 'Export', 'Import', 'Sign out'].every(x => menu.t.includes(x)), menu);
    check('the Menu closes when you click elsewhere', menu.closed);
    const player = await pg.evaluate(() => { _pvUpdateHeader('<b>Fern'); const h = document.querySelector('.header-actions'); return { t: h.textContent, tag: !!h.querySelector('b'), themes: h.querySelectorAll('.theme-swatch-item').length }; });
    check('players keep themes and calm, without Export, Import or Sign out', player.t.includes('<b>Fern') && !player.tag && player.themes === 9 && player.t.includes('Calm') && !/Export|Import|Sign out/.test(player.t), player);

    await installSample(pg);
    const endless = await pg.evaluate(async () => { sample.build(); const out = []; for (const [g, name, open] of sample.screens) { await open(); for (const a of document.getAnimations()) if (a.effect.getComputedTiming().iterations === Infinity) out.push(`${g} / ${name}: ${a.animationName}`); } return [...new Set(out)]; });
    check('nothing on any screen animates forever', !endless.length, endless);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); server.close(); }
  console.log(`\n${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
