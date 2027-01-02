// Scene pictures and speaking: for the GM on the map, and on a player's own page.
const fs = require('fs'), os = require('os'), path = require('path');
const { launch, tablePage, checker, wait } = require('./table-kit');
const { pageOpener } = require('./fake-firebase');
const { check, end } = checker();
(async () => {
  const b = await launch(), made = [];
  try {
    const { pg, errs } = await tablePage(b);
    const draw = (w, h) => pg.evaluate((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#35c'; g.fillRect(0, 0, w, h); return c.toDataURL('image/png'); }, w, h);
    const file = async (name, w, h) => { const p = path.join(os.tmpdir(), `tiny-tome-${process.pid}-${name}`); fs.writeFileSync(p, Buffer.from((await draw(w, h)).split(',')[1], 'base64')); made.push(p); return p; };
    await pg.evaluate(() => {
      window.live = id => tableStore.get('local', 'c1', 'live', id);
      window.type = (e, v) => { e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      window.box = s => { const r = $(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      window.shown = s => !!$(s) && $(s).getClientRects().length > 0;
      window.rail = t => $$('.tbl-rail button').find(x => x.textContent.includes(t)).click();
      window.folk = n => $$('.stg-folk button').find(x => x.title === n);
    });
    await pg.evaluate(async () => { fight(); showCampaign(currentCampaignId, 'table'); await until(() => $('.tbl-rail')); });

    // ── every shape of picture, on a laptop and a phone ──
    const shapes = { wide: [1700, 1117], tall: [850, 2513], 'very wide': [3000, 300], tiny: [60, 40] };
    for (const [w, h] of [[1440, 810], [390, 800]]) {
      await pg.setViewport({ width: w, height: h });
      for (const [name, size] of Object.entries(shapes)) {
        const data = await draw(...size);
        const r = await pg.evaluate(async (data, pw, ph) => { await tableStore.save('local', 'c1', 'live', 'scene', { on: true, id: 's' + pw, title: 'The Hollow Gate at Dusk', data, w: pw, h: ph, fill: false }); await until(() => stageView.now().scene?.w === pw); stageView.open(); await until(() => $('.stg-art').naturalWidth === pw); await new Promise(r => setTimeout(r, 60)); return { a: box('.stg-art'), t: box('.stg-title') }; }, data, ...size);
        const { a, t } = r, apart = a.r <= t.l + 1 || t.r <= a.l + 1 || a.b <= t.t + 1 || t.b <= a.t + 1, inside = q => q.l >= -1 && q.t >= -1 && q.r <= w + 1 && q.b <= h + 1;
        check(`${name} at ${w} by ${h}: whole, on screen, clear of its title`, inside(a) && inside(t) && apart && Math.abs(a.w / a.h - size[0] / size[1]) < size[0] / size[1] * .03 && a.w <= size[0] * 2.5 + 1, r);
      }
    }
    await pg.setViewport({ width: 1440, height: 810 });
    const fill = await pg.evaluate(async () => { press($('.stg-dock'), 'Fill screen'); await until(async () => (await live('scene')).fill); await until(() => $('.stg.fill')); return box('.stg-art'); });
    check('Fill screen covers the window', fill.w === 1440 && fill.h === 810, fill);
    await pg.keyboard.press('Escape');
    check('Escape makes it small, and it can be opened again', await pg.evaluate(() => { const s = $('.stg').classList.contains('small') && box('.stg-scene').w < 400; $('.stg-scene').click(); return s && !$('.stg').classList.contains('small'); }));
    await pg.evaluate(async () => { press($('.stg-dock'), 'Stop showing'); await until(async () => !(await live('scene'))); });
    check('Stop showing takes it away, also from storage', await pg.evaluate(() => !shown('.stg-scene')));

    const apart = () => pg.evaluate(() => { const over = (a, b) => { const p = box(a), q = box(b); return Math.min(p.r, q.r) - Math.max(p.l, q.l) > 0 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 0; }, list = ['.tbl-rail', '.tbl-tray', '.tbl-notes', '.tbl-card', '.tbl-top', '.tbl-drawer'].filter(shown), bad = []; list.forEach((a, i) => list.slice(i + 1).forEach(b => { if (over(a, b)) bad.push(a + b); })); return [list.length, ...bad]; });
    const closed = await apart(); await pg.evaluate(() => rail('Pictures')); const opened = await apart(); await pg.evaluate(() => rail('Pictures'));
    check('the tools, tray, notices, card and drawer never cover each other', closed.join() === '5' && opened.join() === '6', [closed, opened]);

    // ── preparing pictures ──
    await pg.evaluate(() => rail('Pictures'));
    await (await pg.$('#tbl-scene-file')).uploadFile(await file('secret-ambush.png', 800, 500));
    const prep = await pg.evaluate(async () => { await until(() => $('.tbl-scene')); const all = (await tableStore.all('local', 'c1')).scenes, s = Object.values(all)[0]; return { n: $$('.tbl-scene').length, title: $('.tbl-scene input').value, thumb: s.thumb.length, showing: !!(await live('scene')) }; });
    check('a picture is added to the list, and not shown yet; the file name stays out of it', prep.n === 1 && prep.title === '' && prep.thumb > 50 && prep.thumb < 40000 && !prep.showing, prep);
    await (await pg.$('#tbl-scene-file')).uploadFile(await file('two.png', 300, 900));
    const show = await pg.evaluate(async () => { await until(() => $$('.tbl-scene').length === 2); const i = $$('.tbl-scene input').at(0); type(i, 'The <i>gate'); i.dispatchEvent(new Event('change', { bubbles: true })); await until(async () => Object.values((await tableStore.all('local', 'c1')).scenes).some(s => s.title === 'The <i>gate')); press($$('.tbl-scene').find(x => x.querySelector('input').value), 'Show'); await until(async () => await live('scene')); await until(() => shown('.stg-scene')); const d = box('.stg-dock'); return { tidy: $$('.stg-dock > *').every(x => { const r = x.getBoundingClientRect(); return r.left >= d.l && r.right <= d.r; }) && box('.stg-pick').w > 80, t: $('.stg-title').textContent, i: !!$('.stg-title i'), picks: $$('.stg-pick').length, on: $$('.stg-pick[aria-pressed="true"]').length }; });
    check('Show puts it on every screen with its title', show.t === 'The <i>gate' && !show.i && show.tidy && show.picks === 2 && show.on === 1, show);
    const swapped = await pg.evaluate(async () => { const was = stageView.now().scene.id; $('.stg-pick[aria-pressed="false"]').click(); await until(() => stageView.now().scene.id !== was); return { on: $$('.stg-pick[aria-pressed="true"]').length, t: $('.stg-title').textContent }; });
    check('another one can be picked while showing', swapped.on === 1 && swapped.t === '', swapped);
    await pg.evaluate(async () => { newTableMap('stone'); await until(async () => !(await live('scene'))); });
    check('putting a map on the table ends the picture', await pg.evaluate(() => !shown('.stg-scene')));
    const gone = await pg.evaluate(async () => { if (!$('.tbl-scene')) rail('Pictures'); press($('.tbl-scene'), 'Delete'); $('#modal-content .btn-danger').click(); await until(() => $$('.tbl-scene').length === 1); await new Promise(r => setTimeout(r, 200)); const k = await tableStore.all('local', 'c1'); return [Object.keys(k.scenes).length, Object.keys(k.pictures).length]; });
    check('deleting one deletes its picture', gone.join() === '1,1', gone);

    // ── speaking ──
    const cast = await pg.evaluate(async () => { rail('Speak'); await until(() => shown('.stg-cast')); folk('Fern').click(); await until(async () => (await live('stage'))?.people.length === 1); return { on: await live('stage'), w: await live('words'), now: $$('.stg-fig.now').length, name: $('.stg-words b').textContent }; });
    check('pressing someone brings them on, speaking', cast.on.people[0].name === 'Fern' && cast.w.speaker === cast.on.people[0].id && cast.now === 1 && cast.name === 'Fern' && !/pc1|cb2/.test(cast.on.people[0].id) && cast.on.people[0].pic.startsWith('data:image/'), { ...cast, on: cast.on.people.map(p => [p.id, p.name, p.pic.slice(0, 30)]) });
    const four = await pg.evaluate(async () => { const names = async () => (await live('stage')).people.map(p => p.name).join(); for (const n of ['Dire Wolf', 'Moss', 'Dragon']) { folk(n).click(); await until(() => stageView.now().stage.people.some(p => p.name === n)); } const a = stageView.now().stage.people.length; folk('Fern').click(); await until(() => $('.stg-words b').textContent === 'Fern'); folk('Dead Rat').click(); await until(() => stageView.now().stage.people.some(p => p.name === 'Dead Rat')); await until(async () => /Dead Rat/.test(await names())); const c = await names(); folk('Dead Rat').click(); await until(async () => !/Dead Rat/.test(await names())); return { a, c, d: await names(), size: JSON.stringify(await live('stage')).length }; });
    check('four at most: a fifth replaces the one quiet for longest, and pressing the speaker sends them off', four.a === 4 && four.c === 'Fern,Moss,Dragon,Dead Rat' && four.d === 'Fern,Moss,Dragon', four);
    check('the record always fits in the database', four.size < 900000, four.size);
    const typed = await pg.evaluate(async () => { const i = $('#stg-line'); type(i, 'Who goes there? <b>Speak!'); i.setSelectionRange(3, 3); for (let n = 0; n < 3; n++) renderApp(); const keep = document.activeElement === i && i.value === 'Who goes there? <b>Speak!' && i.selectionStart === 3; await until(async () => (await live('words'))?.words); return { keep, words: (await live('words')).words, html: $('.stg-words').innerHTML, root: $$('.stg').length }; });
    check('typing survives the app redrawing, and is shown as plain text', typed.keep && typed.words === 'Who goes there? <b>Speak!' && /&lt;b&gt;Speak/.test(typed.html) && typed.root === 1, typed);
    const hood = await pg.evaluate(async () => {
      const k = []; const save = tableStore.save; tableStore.save = function (gm, c, what, id, d) { if (what === 'live') k.push(JSON.stringify(d)); return save.call(this, gm, c, what, id, d); };
      folk('Old Mother Bracken').click(); await until(() => stageView.now().stage.people.length === 4); const first = $('.stg-words b').textContent;
      type($('#stg-name'), 'A hooded stranger'); await until(async () => (await live('stage')).people.some(p => p.name === 'A hooded stranger')); tableStore.save = save;
      folk('Old Mother Bracken').click(); await until(() => stageView.now().stage.people.length === 3); folk('Old Mother Bracken').click(); await until(() => stageView.now().stage.people.length === 4);
      return { first, leak: k.some(x => /Bracken|npc1/.test(x)), again: $('.stg-words b').textContent };
    });
    check("someone the players haven't met comes on unnamed; only the shown name is stored, and it is remembered", hood.first === '' && !hood.leak && hood.again === 'A hooded stranger', hood);
    await (await pg.$('#stg-file')).uploadFile(await file('villain.png', 200, 300));
    check('an uploaded picture can speak too, without its file name', await pg.evaluate(async () => { await until(() => stageView.now().stage.people.at(-1)?.name === ''); await until(async () => (await live('stage')).people.at(-1).name === ''); return !/villain/.test(JSON.stringify(await live('stage'))); }));
    const fit = await pg.evaluate(() => $$('.stg-fig img').map(i => { const r = i.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.height > 60; }));
    check('everyone on stage is on screen', fit.length === 4 && fit.every(Boolean), fit);
    const done = await pg.evaluate(async () => { press($('.stg-cast'), 'Done'); const still = $$('.stg-fig').length; const bar = shown('.stg-cast'); press($('.stg-dock'), 'Clear the stage'); await until(async () => !(await live('stage'))); return { still, bar, left: $$('.stg-fig').length, words: await live('words') }; });
    check('Done leaves them standing; Clear the stage sends everyone off', done.still === 4 && !done.bar && !done.left && !done.words, done);
    check('leaving the campaign takes the stage with it', await pg.evaluate(async () => { rail('Speak'); folk('Fern').click(); await until(() => $$('.stg-fig').length === 1); await until(async () => await live('words')); showCampaigns(); return !shown('.stg'); }));
    check('coming back shows it small, out of the way', await pg.evaluate(async () => { showCampaign('c1', 'initiative'); await until(() => shown('.stg')); return $('.stg').classList.contains('small'); }));
    const small = await pg.evaluate(() => $$('.stg *').filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 13.5).map(e => e.className));
    check('no text under 13.5px', !small.length, small);

    // ── a player's page ──
    const full = await pg.evaluate(() => { sample.build(); const d = {}; db.campaigns.forEach(x => { d['users/gm/campaigns/' + x.id] = x; }); Object.entries(db.characters).forEach(([id, x]) => { d['users/gm/characters/' + id] = x; }); Object.entries(db.companions).forEach(([id, x]) => { d['users/gm/companions/' + id] = x; }); return JSON.parse(JSON.stringify(d)); });
    const at = 'users/gm/campaigns/c1/table/', pic = await draw(400, 300), face = await draw(80, 120);
    full[at + 'scene'] = { on: true, id: 'sA', title: 'The gate', data: pic, w: 400, h: 300, fill: false };
    const pl = await pageOpener(b, errs)('?campaign=c1&player=pc1&token=tok1&gm=gm', { docs: full });
    const P = fn => pl.evaluate(`(${fn})()`); await P(`() => { window.$ = s => document.querySelector(s); window.vis = s => !!$(s) && $(s).getClientRects().length > 0; window.at = '${at}'; window.nap = () => new Promise(r => setTimeout(r, 150)); }`);
    check('a player who joins late sees the picture that is showing', await P(`() => vis('.stg-scene') && $('.stg-title').textContent === 'The gate' && !$('.stg').classList.contains('small')`));
    check('the player has no GM buttons', await P(`() => [...document.querySelectorAll('.stg-dock button')].map(x => x.textContent.trim()).join() === 'Make it small' && !vis('.stg-cast')`));
    await P(`() => [...document.querySelectorAll('.stg-dock button')][0].click()`);
    check('they can make it small, use their sheet, and open it again', await P(`() => { const s = $('.stg').classList.contains('small'), b = $('#app').getBoundingClientRect(), hit = document.elementFromPoint(300, 500); const free = !hit.closest('.stg'); $('.stg-scene').click(); return s && free && !$('.stg').classList.contains('small'); }`));
    await pl.evaluate(async (at, face) => { document.querySelector('.stg-dock button').click(); showCampaign('c1', 'initiative'); __put(at + 'stage', { people: [{ id: 'x1', name: '<img src=x onerror=window.bad=1>', pic: face, card: false }, { id: 'x2', name: 'Two', pic: 'https://evil.example/x.png', card: false }] }); __put(at + 'words', { speaker: 'x1', words: '<script>bad=1</script>hello' }); await nap(); }, at, face);
    const said = await P(`() => ({ figs: document.querySelectorAll('.stg-fig').length, name: $('.stg-words b').textContent, p: $('.stg-words p').textContent, bad: window.bad, tags: document.querySelectorAll('.stg-words img, .stg-words script').length, view: currentView, vis: vis('.stg-words') })`);
    check('speakers reach the player on any tab, and nothing in them runs', said.figs === 1 && /<img/.test(said.name) && /hello$/.test(said.p) && !said.bad && !said.tags && said.view === 'campaign' && said.vis, said);
    await pl.evaluate(async (at, pic) => { __put(at + 'scene', { on: true, id: 'sB', title: 'New', data: pic, w: 400, h: 300, fill: true }); await nap(); }, at, pic);
    check('a new picture opens full size again', await P(`() => !$('.stg').classList.contains('small') && $('.stg-title').textContent === 'New'`));
    await pl.evaluate(async at => { __del(at + 'scene'); __del(at + 'stage'); __del(at + 'words'); await nap(); }, at);
    check('when the GM stops, the page is free again', await P(`() => !vis('.stg')`));
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); made.forEach(f => fs.unlinkSync(f)); }
  end();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
