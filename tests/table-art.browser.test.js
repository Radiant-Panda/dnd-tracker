// Pictures for the 3D map: finding, loading, trimming and shrinking them.
const http = require('http'), path = require('path');
const { launch, openApp } = require('./browser');
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail))); };
(async () => {
  const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const server = http.createServer((q, a) => {
    if (q.url.startsWith('/silent')) return; // accepts the call and never answers
    if (q.url.startsWith('/open')) a.setHeader('access-control-allow-origin', '*');
    a.setHeader('content-type', 'image/png'); a.end(dot);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const site = `http://127.0.0.1:${server.address().port}`, b = await launch();
  try {
    const pg = await b.newPage(), errs = [], outside = [];
    pg.on('pageerror', e => errs.push(e.message));
    await openApp(pg);
    pg.on('request', r => { if (/githubusercontent/.test(r.url())) outside.push(r.url()); });
    if (!await pg.evaluate(() => typeof loadArt === 'function')) await pg.addScriptTag({ path: path.join(__dirname, '..', 'table-art.js') });
    await pg.evaluate(() => {
      window.T = {
        draw(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; },
        file(c, name = 'pic.png') { return new Promise(r => c.toBlob(bl => r(new File([bl], name, { type: bl.type })), 'image/png')); },
        noise(w, h) { // random blocks of pixels, which compress very badly
          return T.draw(w, h, g => { const d = g.createImageData(w, h), a = new Uint32Array(d.data.buffer); let s = 1; for (let i = 0; i < a.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822507) + i | 0; a[i] = s | 0xff000000; } g.putImageData(d, 0, 0); });
        },
        said: p => p.then(() => 'it worked', e => e.message),
      };
    });

    // ── which picture ──
    const urls = await pg.evaluate(async () => { const before = artUrl('Dire Wolf', 'XMM'); await loadArtIndex(); return { before, wolf: artUrl('Dire Wolf', 'XMM'), rothe: artUrl('Rothé', 'VGM'), own: artUrl('My Homebrew Thing', 'XMM'), trap: artUrl('constructor', ''), blank: artUrl() }; });
    check('a monster leads to its picture, with the address made safe', urls.wolf === 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/bestiary/XMM/Dire%20Wolf.webp' && urls.rothe.endsWith('bestiary/tokens/VGM/Rothe.webp'), urls);
    check('no picture for a homebrew monster, or before the list has loaded', [urls.before, urls.own, urls.trap, urls.blank].every(u => u === null), urls);

    // ── loadArt ──
    const cut = await pg.evaluate(async () => {
      const src = T.draw(400, 300, g => { g.fillStyle = '#c33'; g.beginPath(); g.ellipse(200, 150, 50, 100, 0, 0, 7); g.fill(); }).toDataURL();
      const r = await loadArt(src), d = r.canvas.getContext('2d').getImageData(0, 0, r.w, r.h).data;
      return { w: r.w, h: r.h, same: r.canvas.width === r.w && r.canvas.height === r.h, cutOut: r.cutOut, corner: d[3], middle: d[(100 * r.w + 50) * 4 + 3] };
    });
    check('a see-through picture is a cut-out and loses its empty edges', cut.cutOut && Math.abs(cut.w - 100) <= 2 && Math.abs(cut.h - 200) <= 2 && cut.same && cut.corner === 0 && cut.middle === 255, cut);
    const solid = await pg.evaluate(async () => { const r = await loadArt(T.draw(3000, 500, (g, w, h) => { g.fillStyle = '#369'; g.fillRect(0, 0, w, h); }).toDataURL()); return [r.w, r.h, r.cutOut]; });
    check('a wide solid picture is shrunk whole, and is a card', solid.join() === '512,85,false', solid);
    const edged = await pg.evaluate(async () => { const r = await loadArt(T.draw(300, 300, g => { g.fillStyle = '#369'; g.fillRect(50, 20, 200, 260); }).toDataURL()); return [r.w, r.h, r.cutOut]; });
    check('a plain picture with an empty border is still a card', edged.join() === '200,260,false', edged);
    const big = await pg.evaluate(async () => { const r = await loadArt(T.draw(2000, 2000, g => { g.fillStyle = '#c33'; g.beginPath(); g.arc(300, 300, 200, 0, 7); g.fill(); }).toDataURL(), { max: 400 }); return [r.w, r.h]; });
    check('a small figure in a big empty picture keeps its detail', big.every(v => v >= 395 && v <= 400), big);
    const thin = await pg.evaluate(async () => { const r = await loadArt(T.draw(3000, 2, (g, w, h) => { g.fillStyle = '#369'; g.fillRect(0, 0, w, h); }).toDataURL()), t = await loadArt(T.draw(1, 1, g => g.fillRect(0, 0, 1, 1)).toDataURL()); return [r.w, r.h, t.w, t.h]; });
    check('very thin and very tiny pictures still have a size', thin.join() === '512,1,1,1', thin);
    check('a completely empty picture is refused in plain words', await pg.evaluate(() => T.said(loadArt(T.draw(50, 50, () => {}).toDataURL()))) === 'That picture is empty.');
    check('a file can be used directly', await pg.evaluate(async () => (await loadArt(await T.file(T.draw(40, 30, g => g.fillRect(0, 0, 40, 30))))).w) === 40);

    // ── web addresses ──
    const web = await pg.evaluate(async s => { const r = await loadArt(s + '/open.png'); let readable = true; try { r.canvas.toDataURL(); } catch { readable = false; } return [r.w, readable]; }, site);
    check('a picture from the web can be kept afterwards', web.join() === '1,true', web);
    const gone = await pg.evaluate(async s => { const t = performance.now(), said = await Promise.all([s + '/closed.png', s + '/silent.png', 'http://127.0.0.1:1/x.png'].map(u => T.said(loadArt(u)))); return { said, ms: performance.now() - t }; }, site);
    check('an unreachable picture gives up within 10 seconds', gone.ms < 10000 && gone.said.every(s => s === 'That picture could not be loaded.'), gone);

    // ── shrinkPicture ──
    const noisy = await pg.evaluate(async () => { const r = await shrinkPicture(await T.file(T.noise(4000, 4000))), im = new Image(); im.src = r.data; await im.decode(); return { len: r.data.length, w: r.w, h: r.h, real: [im.naturalWidth, im.naturalHeight] }; });
    check('a noisy 4000 by 4000 picture fits in a record', noisy.len <= 900000 && noisy.w === noisy.h && noisy.w > 300 && noisy.w <= 2048 && noisy.real.join() === `${noisy.w},${noisy.h}`, noisy);
    const plain = await pg.evaluate(async () => { const r = await shrinkPicture(await T.file(T.draw(4000, 3000, (g, w, h) => { g.fillStyle = '#284'; g.fillRect(0, 0, w, h); }))), s = await shrinkPicture(await T.file(T.draw(120, 80, g => g.fillRect(0, 0, 60, 80)))), im = new Image(); im.src = s.data; await im.decode(); const a = T.draw(120, 80, g => g.drawImage(im, 0, 0)).getContext('2d').getImageData(100, 40, 1, 1).data[3]; return [r.w, r.h, s.w, s.h, a]; });
    check('an easy picture keeps 2048, a small one is not enlarged, see-through stays', plain.join() === '2048,1536,120,80,0', plain);
    const refused = await pg.evaluate(async () => Promise.all([new File(['just some words'], 'map.png', { type: 'image/png' }), new File([], 'empty.png', { type: 'image/png' }), null].map(f => T.said(shrinkPicture(f)))));
    check('a file that is not a picture is refused in plain words', refused.every(m => m === "That file isn't a picture Tiny Tome can read."), refused);

    check('nothing was fetched from the picture site', !outside.length, outside);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); server.closeAllConnections(); server.close(); }
  console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
