// Slow and missing answers: acting before the maps have arrived, leaving halfway, and pictures that come late.
const fs = require('fs'), os = require('os'), path = require('path');
const { launch, tablePage, checker, wait } = require('./table-kit');
const { check, end } = checker();
(async () => {
  const b = await launch(), made = [];
  try {
    const { pg, errs } = await tablePage(b);
    const file = async (name, w, h, paint) => { const d = await pg.evaluate((w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; new Function('g', 'w', 'h', f)(c.getContext('2d'), w, h); return c.toDataURL(); }, w, h, paint), p = path.join(os.tmpdir(), `tiny-tome-${process.pid}-${name}`); fs.writeFileSync(p, Buffer.from(d.split(',')[1], 'base64')); made.push(p); return p; };
    await pg.evaluate(() => {
      window.kept = (c = 'c1') => tableStore.all('local', c); window.nap = ms => new Promise(r => setTimeout(r, ms));
      window.rail = t => $$('.tbl-rail button').find(x => x.textContent.includes(t)).click();
      window.watchNow = tableStore.watch;
      window.yard = async () => { await tableStore.removeAll('local', 'c1'); await tableStore.save('local', 'c1', 'maps', 'first', { name: 'Castle yard', w: 30, h: 20, ground: 'stone' }); await tableStore.save('local', 'c1', 'state', 'now', { map: 'first', free: false }); await tableStore.save('local', 'c1', 'pieces', 'first_pc-pc1', { id: 'pc-pc1', x: 20, y: 0, z: 15, size: 1, map: 'first' }); };
      window.poke = () => { rail('Free'); newTableMap('snow'); tableView.placeAll(); tableView.useMap('zz'); deleteTableMap('first'); $('#modal-content .btn-danger')?.click(); closeModal(); };
      window.safe = async () => { const k = await kept(); return { map: k.maps.first, n: Object.keys(k.maps).length, state: k.state.now, fern: k.pieces['first_pc-pc1'], pieces: Object.keys(k.pieces).length }; };
      window.whole = s => s.n === 1 && s.map?.name === 'Castle yard' && s.map.w === 30 && s.map.ground === 'stone' && s.state.map === 'first' && !s.state.free && s.fern?.x === 20 && s.pieces === 1;
    });
    const early = await pg.evaluate(async () => {
      await yard(); window.said = []; showToast = h => said.push(h);
      tableStore.watch = function (g, c, w, f) { return watchNow.call(tableStore, g, c, w, d => setTimeout(() => f(d), w === 'live' ? 0 : 900)); };
      fight(); showCampaign(currentCampaignId, 'table'); await nap(150); poke(); await nap(200); const s = await safe(), told = said.length;
      await until(() => tableView.map().name === 'Castle yard'); await until(() => tableView.pieces().length === 1); rail('Free'); await nap(150); const after = (await kept()).state.now; tableStore.watch = watchNow; return { s, ok: whole(s), told, after };
    });
    check('pressing things before the maps arrive changes nothing, and says so', early.ok && early.told > 0, early);
    check('once they are here everything works', early.after.free && early.after.map === 'first', early.after);
    const never = await pg.evaluate(async () => { showCampaign(currentCampaignId, 'initiative'); await yard(); tableStore.watch = (g, c, w, f) => w === 'live' ? watchNow.call(tableStore, g, c, w, f) : () => {}; showCampaign(currentCampaignId, 'table'); await nap(150); poke(); await nap(250); tableStore.watch = watchNow; const s = await safe(); showCampaign(currentCampaignId, 'initiative'); return { s, ok: whole(s) }; });
    check('maps that never arrive are never overwritten', never.ok, never);

    // ── leaving while a picture is prepared ──
    const pic = await file('inn.png', 600, 400, "g.fillStyle='#865';g.fillRect(0,0,w,h)");
    await pg.evaluate(async () => { await yard(); showCampaign(currentCampaignId, 'table'); await until(() => tableView.map().name === 'Castle yard'); rail('Maps'); await until(() => $('#tbl-map-file')); window.shrinkNow = shrinkPicture; shrinkPicture = async (...a) => { await nap(500); return shrinkNow(...a); }; });
    await (await pg.$('#tbl-map-file')).uploadFile(pic);
    const left = await pg.evaluate(async () => { showCampaign(currentCampaignId, 'initiative'); await until(async () => Object.keys((await kept()).maps).length === 2); await nap(200); shrinkPicture = shrinkNow; const k = await kept(), m = Object.values(k.maps).find(x => x.ground === 'picture'); return { m, pic: !!k.pictures[m?.picture], yard: k.maps.first?.name, now: k.state.now.map, stray: Object.keys((await kept('null')).maps).length }; });
    check('a picture map is kept when the GM leaves the map meanwhile', left.m && left.pic && left.yard === 'Castle yard' && left.now === 'first' && !left.stray, left);

    // ── scene pictures that come late ──
    const late = await pg.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = c.height = 20; c.getContext('2d').fillRect(0, 0, 20, 20); const data = c.toDataURL();
      for (const id of ['sa', 'sb']) { await tableStore.save('local', 'c1', 'pictures', 'p' + id, { data, w: 20, h: 20 }); await tableStore.save('local', 'c1', 'scenes', id, { title: id, picture: 'p' + id, thumb: data }); }
      stageView.scenes(); await until(() => stageView.scenes().length === 2);
      const get = tableStore.get, on = async () => (await get.call(tableStore, 'local', 'c1', 'live', 'scene'))?.title || ''; tableStore.get = async function (...a) { if (a[3] === 'psa') await nap(400); return get.apply(tableStore, a); };
      stageView.show('sa'); await stageView.show('sb'); await nap(600); const swap = await on();
      stageView.stop(); await nap(50); stageView.show('sa'); stageView.stop(); await nap(600); const stopped = await on(); tableStore.get = get; return { swap, stopped };
    });
    check('a picture that loads late never replaces the one chosen after it', late.swap === 'sb', late);
    check('nor does it appear after Stop showing', late.stopped === '', late);

    // ── monster art ──
    const art = await pg.evaluate(async () => {
      const other = JSON.parse(JSON.stringify(getInitiative())); other.combatId = 'other'; db.campaigns.find(c => c.id === 'c2').initiative = other;
      const c = document.createElement('canvas'); c.width = 90; c.height = 50; const g = c.getContext('2d'); g.fillStyle = '#00f'; g.fillRect(0, 0, 90, 50); window.blue = await new Promise(r => c.toBlob(r));
      const wolf = () => tableView.pieces().find(p => p.id === 'cb1');
      await tableStore.removeAll('local', 'c1'); await tableStore.removeAll('local', 'c2'); showCampaign(currentCampaignId, 'table'); await until(() => $('.tbl-tray')); tableView.placeAll(); await until(() => wolf()?.art);
      await tableView.keepArt(getInitiative().combatants.find(x => x.id === 'cb1'), blue); await until(() => wolf()?.cutOut === false); const mine = wolf().cutOut;
      showCampaigns(); await nap(50); showCampaign('c2', 'table'); await until(() => $('.tbl-tray')); tableView.placeAll(); await until(() => wolf()?.art); await nap(300); return { mine, theirs: wolf().cutOut };
    });
    check("one campaign's own monster picture stays out of another", art.mine === false && art.theirs === true, art);
    const slow = await pg.evaluate(async () => {
      await tableStore.removeAll('local', 'c2'); showCampaign(currentCampaignId, 'initiative'); tableView.forget(); const load = loadArt; let free; const gate = new Promise(r => { free = r; }); loadArt = async (src, o) => { if (/^https/.test(src)) await gate; return load(src, o); };
      showCampaign(currentCampaignId, 'table'); await until(() => $('.tbl-tray')); tableView.placeAll(); const wolf = () => tableView.pieces().find(p => p.id === 'cb1'); const t = performance.now(); await until(() => tableView.pieces().length > 3 && tableView.pieces().every(p => p.art)); const ms = performance.now() - t;
      await tableStore.save('local', 'c2', 'art', 'dire-wolf_XMM', { name: 'Dire Wolf', data: await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blue); }), w: 90, h: 50 });
      free(); await nap(700); loadArt = load; return { ms, w: (await kept('c2')).art['dire-wolf_XMM'].w, cut: wolf().cutOut };
    });
    check('while the picture site is slow, drawings stand in', slow.ms < 2500, slow);
    check("a fetched picture never replaces the GM's own", slow.w === 90 && slow.cut === false, slow);

    // ── a very tall map, and a name with an apostrophe ──
    await pg.evaluate(async () => { if (!$('#tbl-map-file')) rail('Maps'); await until(() => $('#tbl-map-file')); });
    await (await pg.$('#tbl-map-file')).uploadFile(await file("tall.png", 100, 3000, "g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle='#f00';g.fillRect(0,h-300,w,300)"));
    const tall = await pg.evaluate(async () => { await until(() => tableView.map().shown); await still(); const i = new Image(); i.src = tableView.ground(); await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let red = 0; for (let n = 0; n < d.length; n += 4) if (d[n] > 180 && d[n + 1] < 80) red++; return red; });
    check('a very tall picture is shown whole', tall > 50, tall);
    check('the delete question shows the name as written', await pg.evaluate(async () => { renameTableMap(tableView.map().id, "Kiana's yard"); deleteTableMap(tableView.map().id); const t = $('#modal-content').textContent; closeModal(); return t.includes("Kiana's yard"); }));
    // ── the database offline, or refusing ──
    const cloud = await pg.evaluate(async () => {
      const was = _fireDb, got = [], asked = []; let h; const q = { where: () => q, onSnapshot: (o, cb, err) => { h = { cb, err }; return () => {}; }, get: async o => { asked.push(o?.source); throw new Error('offline'); } };
      const answer = (fromCache, ...ids) => h.cb({ metadata: { fromCache }, docs: ids.map(id => ({ data: () => ({ what: 'maps', id, data: { name: id } }) })) });
      _fireDb = { collection: () => q }; const stop = tableStore.watch('gm', 'c1', 'maps', d => got.push(Object.keys(d).join()));
      answer(true); const guess = got.length; answer(false, 'm1'); answer(true, 'm1', 'm2'); h.err(new Error('denied')); stop();
      const refused = await tableStore.all('gm', 'c1').then(() => false, () => true); _fireDb = was; return { guess, got, refused, asked };
    });
    check('an offline guess or an error is never taken for "no maps"', cloud.guess === 0 && cloud.got.join('|') === 'm1|m1,m2', cloud);
    check('an export asks the database itself, so it can say when maps are missing', cloud.refused && cloud.asked[0] === 'server', cloud);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); made.forEach(f => fs.unlinkSync(f)); }
  end();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
