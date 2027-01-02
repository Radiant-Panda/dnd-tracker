// The Session Kit from end to end: a real GM page and real player pages, each with a pretend database that the test keeps in step.
//   cd tests && npm i --no-save puppeteer-core@23 && node session.browser.test.js
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const { pageOpener } = require('./fake-firebase');
const nap = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await launch(), out = [], errs = [], SHOTS = process.argv[2];
  setTimeout(async () => { out.forEach(l => console.log(l)); console.log('FAIL took longer than 80 seconds'); await b.close(); process.exit(1); }, 80000).unref();
  const check = (name, ok, detail) => out.push((ok === true ? 'PASS ' : 'FAIL ') + name + (ok === true ? '' : '  → ' + String(JSON.stringify(detail)).slice(0, 500)));
  const open = pageOpener(b, errs), shot = async (pg, n) => { if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const maker = await b.newPage(); await openApp(maker); await installSample(maker);
  const docs = await maker.evaluate(() => { sample.build(); const d = {}; db.characters.pc2.shareToken = 'tok2'; db.campaigns.forEach(x => { d['users/gm/campaigns/' + x.id] = x; }); ['characters', 'npcs', 'companions'].forEach(k => Object.entries(db[k]).forEach(([id, x]) => { d[`users/gm/${k}/${id}`] = x; })); return JSON.parse(JSON.stringify(d)); });
  await maker.close();
  const gm = await open('', { docs, uid: 'gm' }); await nap(1800);
  const all = await gm.evaluate(() => __docs), link = (n, t) => `?campaign=c1&player=${n}&token=${t}&gm=gm`;
  const [p1, p2] = await Promise.all([open(link('pc1', 'tok1'), { docs: all, locked: true }), open(link('pc2', 'tok2'), { docs: all, locked: true })]);
  await gm.setViewport({ width: 1400, height: 950 }); await p1.setViewport({ width: 390, height: 844 }); await p2.setViewport({ width: 1200, height: 800 });
  for (const pg of [gm, p1, p2]) await pg.evaluate(() => { window.__said = []; showToast = t => __said.push(t); window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)]; window.press = (t, in_ = 'body') => { const e = $$(in_ + ' button').find(x => x.textContent.trim() === t); if (!e) throw new Error('no button ' + t); e.click(); }; window.keys = re => Object.keys(__docs).filter(k => re.test(k)); window.text = () => $('#app').innerText; });
  // Carries records between the pages' databases, as the real one would
  const carry = async (from, to, re) => { const have = await from.evaluate(r => Object.fromEntries(Object.entries(__docs).filter(([k]) => new RegExp(r).test(k))), re); await to.evaluate((h, r) => { Object.keys(__docs).filter(k => new RegExp(r).test(k) && !(k in h)).forEach(k => __del(k)); Object.entries(h).forEach(([k, v]) => { if (JSON.stringify(__docs[k]) !== JSON.stringify(v)) __put(k, v); }); }, have, re); await nap(60); };
  const mail = async () => { await carry(gm, p1, 'characters/pc1/mail'); await carry(gm, p2, 'characters/pc2/mail'); }, back = async (pg, c) => { await carry(pg, gm, `characters/${c}/replies`); await nap(60); };
  const pop = pg => pg.evaluate(() => $('#ml-pop')?.innerText || '');

  check('a campaign that never uses it: nothing is written, and it opens on Characters', await gm.evaluate(() => { showCampaign('c1'); const r = keys(/\/(log|handouts|tables|mail|replies)\//).length === 0 && $('.tab.active').textContent === 'Characters'; return r || [keys(/log|mail/), $('.tab.active').textContent]; }));
  check('players who were sent nothing see no Handouts tab', await p1.evaluate(() => !$('#ml-tab') && !$('#ml-pop')));

  // A secret note, to one person
  await gm.evaluate(async () => { showCampaign('c1', 'session'); await new Promise(r => setTimeout(r, 50)); ssNoteModal(); $('#ss-note').value = 'The brooch is warm. <img src=x onerror=boom()>'; $('#ss-who [data-id="pc1"]').click(); press('Send', '#modal-content'); }); await nap(80);
  check('a note goes to one character only', await gm.evaluate(() => { const k = keys(/\/mail\//); return (k.length === 1 && /pc1/.test(k[0]) && !('names' in __docs[k[0]]) && !('who' in __docs[k[0]])) || k; }));
  check('the history writes itself', await gm.evaluate(() => /Secret note to Fern: “The brooch is warm/.test(text()) || text().slice(0, 900)));
  await mail(); await shot(p1, 's1'); await shot(gm, 's2');
  check('it opens on that player\'s page, as plain text', await p1.evaluate(() => (/A note from your GM/.test($('#ml-pop').innerText) && /<img src=x/.test($('#ml-pop').innerText) && !$('#ml-pop img')) || $('#ml-pop')?.innerHTML));
  check('nobody else\'s page gets or asks for it', await p2.evaluate(() => !$('#ml-pop') && !__reads.some(r => /pc1|\/log|\/handouts|\/tables|replies/.test(r))) || await p2.evaluate(() => __reads));
  // Writing back
  await p1.evaluate(() => { $('#ml-back').value = 'I tell <b>nobody</b>.'; press('Send', '#ml-pop'); }); await nap(60); await back(p1, 'pc1');
  check('a reply reaches the GM\'s history, and its record is cleared away', await gm.evaluate(() => (/Fern wrote back: “I tell <b>nobody<\/b>.”/.test(text()) && !keys(/replies/).length && __said.some(s => /Fern wrote back/.test(s) && !/<b>nobody/.test(s))) || [text().slice(0, 600), keys(/replies/), __said]));
  await p1.evaluate(() => press('Keep it', '#ml-pop')); check('kept things live in Handouts', await p1.evaluate(() => { pvShowTab('handouts'); return (!$('#ml-pop') && /A note from your GM/.test(text()) && /Only you can see this/.test(text()) && Object.keys(__docs['users/gm/characters/pc1'].handoutShelf).length === 1) || text(); }));
  await back(p1, 'pc1');

  // A handout with a picture, to both
  await gm.evaluate(async () => { ssHandoutModal(); $('#ss-title').value = 'Redacted order'; $('#ss-text').value = 'Do not respond.\nRemove every mention.'; const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 7},70%,50%)`; x.fillRect((i * 97) % 2400, (i * 61) % 1800, 60, 60); } const f = new File([await new Promise(r => c.toBlob(r))], 'm.png', { type: 'image/png' }), dt = new DataTransfer(); dt.items.add(f); $('#ss-file').files = dt.files; $('#ss-file').dispatchEvent(new Event('change')); await ssSaveHandout(''); }); await nap(100);
  check('a picture is made small enough to save', await gm.evaluate(() => { const k = keys(/handoutPics/); return (k.length === 1 && __docs[k[0]].data.length <= 500000 && isSafePicture(__docs[k[0]].data)) || k.map(x => __docs[x].data.length); }));
  await gm.evaluate(() => { ssSendModal(Object.keys(_ss.handouts)[0]); $$('#ss-who button').forEach(x => { if (!['pc1', 'pc2'].includes(x.dataset.id) && x.getAttribute('aria-pressed') === 'true') x.click(); }); press('Send', '#modal-content'); }); await nap(150); await mail(); await nap(150); await shot(p1, 's3');
  check('a handout opens with its words and picture', await p2.evaluate(() => (/Redacted order[\s\S]*Do not respond/.test($('#ml-pop')?.innerText || '') && !!$('#ml-pop img')?.src.startsWith('data:image/jpeg')) || $('#ml-pop')?.innerText));
  await p2.evaluate(() => { press("Don't keep it", '#ml-pop'); pvShowTab('handouts'); });
  check('a player can choose not to keep it, and bring it back', await p2.evaluate(() => { const gone = /Not kept \(1\)/.test(text()), id = _ml.list[0].id, rec = __docs['users/gm/characters/pc2'].handoutShelf[id].away; $('details').open = true; $('details .ml-item').click(); press('Bring it back', '#ml-pop'); return (gone && rec === true && !/Not kept/.test(text()) && /Redacted order/.test(text())) || [gone, rec, text()]; }));
  await p2.evaluate(() => { mailOpen(_ml.list[0].id); press('Get rid of it', '#ml-pop'); }); await carry(p2, gm, 'characters/pc2$'); await nap(60);
  check('the GM can see it was not kept', await gm.evaluate(() => { ssWhoModal('pc2'); const t = $('#modal-content').innerText; closeModal(); return (/Redacted order to .*\(not kept\)/.test(t) && !/brooch/.test(t)) || t; }));
  await p1.evaluate(() => { press('Keep it', '#ml-pop'); mailOpen(_ml.list.find(m => m.title).id); $('#ml-folder').value = '  Vadalis   papers '; press('Done', '#ml-pop'); });
  check('a player can sort things into their own folders', await p1.evaluate(() => { const h = $$('.ml-shelf h3').map(x => x.textContent); return h.join() === 'Vadalis papers,Everything else' || h; })); await shot(p1, 's4');
  const again = await open(link('pc1', 'tok1'), { docs: await p1.evaluate(() => __docs), locked: true }); check('folders and what was read survive a reload', await again.evaluate(() => { pvShowTab('handouts'); return (!document.getElementById('ml-pop') && /Vadalis papers/.test(document.getElementById('app').innerText)) || document.getElementById('app').innerText.slice(0, 300); })); await again.browserContext().close();

  // Arriving while someone is typing
  await p1.evaluate(() => { pvShowTab('character'); const f = $$('#app input[type="text"], #app textarea').find(x => x.offsetParent); window.__field = f; f.focus(); f.value = 'half a sen'; });
  await gm.evaluate(() => { ssNoteModal('Second'); $('#ss-who [data-id="pc1"]').click(); press('Send', '#modal-content'); }); await nap(60); await mail();
  check('it waits in a bar while the player is typing', await p1.evaluate(() => (!$('#ml-pop') && /Something arrived/.test($('#ml-bar')?.innerText || '') && document.activeElement === __field && __field.value === 'half a sen' && __field.isConnected) || [!!$('#ml-pop'), $('#ml-bar')?.innerText, __field.isConnected]));
  await p1.evaluate(() => press('Open', '#ml-bar')); check('and opens when they choose to', /Second/.test(await pop(p1)), await pop(p1));
  // Taken back while it is open
  await gm.evaluate(() => { const e = _ssTonight().find(x => x.text === 'Second'); ssTakeBack(e.id); }); await nap(60); await mail();
  check('taking it back removes it from their page', await p1.evaluate(() => (!$('#ml-pop') && !$('#ml-bar') && !_ml.list.some(m => m.text === 'Second')) || $('#ml-pop')?.innerText)); check('and the history says so', await gm.evaluate(() => /“Second” \(taken back\)/.test(text()) || text().slice(0, 500)));

  // Rolls
  await p1.evaluate(() => { document.activeElement.blur(); });
  await gm.evaluate(() => { ssAskModal(); $('#ss-what').value = 'save:wis'; $('#ss-adv').value = 'adv'; $('#ss-dc').value = '14'; $('#ss-tell').checked = true; $$('#ss-who button').forEach(x => { if (!['pc1', 'pc2', 'pc3'].includes(x.dataset.id)) x.click(); }); press('Ask', '#modal-content'); }); await nap(80); await mail(); await nap(1700); await shot(p1, 's5');
  check('the DC is nowhere in what players get', await p1.evaluate(() => { const m = _ml.list.find(x => x.kind === 'roll'); return (m && !/14|"dc"|tell/.test(JSON.stringify({ ...m, id: '', at: 0 })) && !/DC/.test($('#ml-pop').innerText)) || [m, $('#ml-pop')?.innerText]; }));
  const want = await p1.evaluate(() => { const b = rollBonusFor(db.characters.pc1, 'save:wis'), ok = $('#ml-pop .btn-primary').textContent.includes('with advantage'); $('#ml-d1').value = 3; $('#ml-d2').value = 12; press('Send', '#ml-pop'); return { b, ok, sheet: (() => { const d = document.createElement('div'); d.innerHTML = renderSavingThrows(db.characters.pc1, profBonus(db.characters.pc1.level)); return Number([...d.querySelectorAll('li')].find(l => /Wisdom/.test(l.textContent)).querySelector('.skill-mod').textContent); })() }; }); await nap(60);
  check('the bonus is the one on their sheet', want.ok && want.b === want.sheet, want);
  check('real dice count, with the higher one kept', new RegExp('\\b' + (12 + want.b) + '\\b').test(await pop(p1)) && /Your GM has it/.test(await pop(p1)), await pop(p1));
  await back(p1, 'pc1'); await mail();
  check('the GM sees the result', await gm.evaluate(t => { const e = _ssTonight().find(x => x.kind === 'roll'); return (e.rolls.pc1.total === t && e.rolls.pc1.dice.join() === '3,12' && new RegExp('Fern ' + t).test(text())) || [e, t]; }, 12 + want.b));
  check('"tell them" says passed or failed, still without the DC', await p1.evaluate(ok => $('#ml-pop').innerText.includes(ok ? 'You passed.' : 'You failed.') || $('#ml-pop').innerText, 12 + want.b >= 14));
  await gm.evaluate(() => { const e = _ssTonight().find(x => x.kind === 'roll'); ssRollFor(e.id, 'pc3'); }); await nap(60); await shot(gm, 's6');
  check('the GM can roll for someone else, even without a player link', await gm.evaluate(() => _ssTonight().find(x => x.kind === 'roll').rolls.pc3?.dice.length === 2));
  // A forged or repeated answer
  await gm.evaluate(() => { const e = _ssTonight().find(x => x.kind === 'roll'); __put('users/gm/characters/pc1/replies/again', { kind: 'roll', to: e.mail.pc1, campaignId: 'c1', dice: [20, 20], bonus: 9, createdAt: 1 }); __put('users/gm/characters/pc2/replies/odd', { kind: 'roll', to: e.mail.pc2, campaignId: 'c1', dice: [99], bonus: 9, createdAt: 1 }); __put('users/gm/characters/pc2/replies/other', { kind: 'note', to: 'x', campaignId: 'c2', text: 'for the other campaign', createdAt: 1 }); }); await nap(80);
  check('a second or impossible answer changes nothing', await gm.evaluate(t => { const e = _ssTonight().find(x => x.kind === 'roll'); return (e.rolls.pc1.total === t && !e.rolls.pc2 && keys(/replies/).join() === 'users/gm/characters/pc2/replies/other') || [e.rolls, keys(/replies/)]; }, 12 + want.b));
  // A roll that does not get through
  await p2.evaluate(() => { drawMail(true); window.__refuseWrites = true; $('#ml-pop .btn-primary').click(); }); await nap(60);
  check('a roll that fails to send says so, and can be sent again as it was', await p2.evaluate(async () => { const t = $('.ml-big').textContent, said = /did not reach/.test($('#ml-pop').innerText); window.__refuseWrites = false; press('Try again', '#ml-pop'); await new Promise(r => setTimeout(r, 50)); const k = keys(/pc2\/replies/); return (said && $('.ml-big').textContent === t && k.length === 1 && rollTotal(__docs[k[0]].dice, 'adv', __docs[k[0]].bonus) === Number(t)) || [said, k]; }));
  await gm.evaluate(() => __del('users/gm/characters/pc2/replies/other')); await back(p2, 'pc2');

  // Jots, keeping in mind, and typing that survives a redraw
  check('what the GM is typing survives news arriving', await gm.evaluate(async () => { const j = $('#ss-jot'); j.focus(); j.value = 'Fern fed the d'; j.setSelectionRange(4, 4); __put('users/gm/characters/pc2', { ...__docs['users/gm/characters/pc2'], notes: 'x' }); await new Promise(r => setTimeout(r, 50)); const n = $('#ss-jot'); return (n.value === 'Fern fed the d' && document.activeElement === n && n.selectionStart === 4) || [n.value, n === j]; }));
  await gm.evaluate(() => { $('#ss-jot').value = 'Fern fed the dogs'; $('.ss-jot .btn').click(); }); await nap(60); await gm.evaluate(() => press('Keep in mind', '[data-entry="' + _ssTonight()[0].id + '"]')); await nap(60); await shot(gm, 's7');
  check('a jot can be kept in mind, and counts as something known about them', await gm.evaluate(() => { ssWhoModal('pc1'); const t = $('#modal-content').innerText; closeModal(); return (/Fern fed the dogs/.test($('.ss-mind').innerText) && /Fern fed the dogs/.test(t) && /brooch/.test(t)) || t; }));
  check('a save that fails gives the words back', await gm.evaluate(async () => { window.__refuseWrites = true; $('#ss-jot').value = 'precious'; $('.ss-jot .btn').click(); await new Promise(r => setTimeout(r, 50)); window.__refuseWrites = false; const v = $('#ss-jot').value; $('#ss-jot').value = ''; return v === 'precious' || v; }));
  // Saving the night
  await gm.evaluate(() => press('Save tonight to the Journal', '#app')); await shot(gm, 's8'); await gm.evaluate(() => press('Save', '#modal-content')); await nap(1800);
  check('the night becomes a Journal entry', await gm.evaluate(() => { const j = __docs['users/gm/campaigns/c1'].journal[0]; return (/Secret note to Fern[\s\S]*Fern wrote back[\s\S]*Wisdom save with advantage, DC 14: Fern \d+[\s\S]*Fern fed the dogs[\s\S]*Keep in mind\nFern fed/.test(j.body) && !_ssTonight().length && !!$('.ss-mind')) || j.body; }));
  check('roll requests are cleared away, letters stay', await gm.evaluate(() => { const k = keys(/\/mail\//).map(x => __docs[x].kind); return (!k.includes('roll') && k.length === 3) || k; }));
  check('the history is still there for each person', await gm.evaluate(() => { ssWhoModal('pc1'); const t = $('#modal-content').innerText; closeModal(); return (/brooch/.test(t) && !/Tonight/.test(t)) || t; }));
  check('none of it is in what players can read about the campaign', await gm.evaluate(() => !/brooch|Redacted|fed the dogs/.test(JSON.stringify(__docs['users/gm/campaigns/c1/shared/campaign']))));

  // Tables
  const tables = await gm.evaluate(async () => { const r = {}, w = () => new Promise(z => setTimeout(z, 50)); showCampaign('c1', 'tables'); r.start = $$('.ss-tables nav > button').length; press('Roll', '#app'); r.hit = $('.ss-tables .is-hit')?.textContent === $('.ss-rolled').textContent; press('Jot it', '#app'); await w(); r.jot = _ssTonight()[0]?.text.startsWith('People: ');
    ssTableModal(); $('#ss-tname').value = 'Omens <i>'; $('#ss-tlines').value = '1. Crows\n2. Ash'; press('Save', '#modal-content'); await w(); r.mine = $('.ss-tables h3').textContent + $$('.ss-tables li').map(x => x.textContent); ssTableModal('start-names'); press('Delete', '#modal-content'); _modalAccept(); closeModal(); await w(); r.after = $$('.ss-tables nav > button').length; return r; }); await shot(gm, 's9');
  check('tables roll, take pasted lists, and starters can be removed', tables.start === 5 && tables.hit && tables.jot && tables.mine === 'Omens <i>Crows,Ash' && tables.after === 5, tables);

  // Export, import, deleting
  const file = await gm.evaluate(async () => { let blob; const old = URL.createObjectURL; URL.createObjectURL = x => { blob = x; return 'blob:x'; }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = () => {}; await exportData(); URL.createObjectURL = old; HTMLAnchorElement.prototype.click = click; return blob.text(); });
  const f = JSON.parse(file); check('the export file has all of it, and the usual data', f.campaigns.length === 2 && Object.keys(f.session).some(k => /\/log\//.test(k)) && Object.keys(f.session).some(k => /mailPics/.test(k)) && Object.keys(f.session).some(k => /handoutPics/.test(k)), Object.keys(f.session || {}));
  const fresh = await open('', { docs: {}, uid: 'gm' });
  const imp = await fresh.evaluate(async file => { const dt = new DataTransfer(); dt.items.add(new File([file], 'a.json')); const i = document.getElementById('import-file'); i.files = dt.files; importData({ target: i }); await new Promise(r => setTimeout(r, 400)); _modalAccept(); await new Promise(r => setTimeout(r, 2300)); return { n: Object.keys(__docs).filter(k => /\/(log|mail|mailPics|handouts|handoutPics|tables)\//.test(k)).length, leak: 'session' in db }; }, file);
  check('importing brings it back', imp.n === Object.keys(f.session).length && !imp.leak, imp); await fresh.browserContext().close();
  check('deleting a campaign deletes its history and its players\' letters', await gm.evaluate(async () => { const had = keys(/\/(log|mail)\//).length; _deleteCampaignData('c1'); await new Promise(r => setTimeout(r, 80)); return (had > 0 && !keys(/c1\/(log|handouts|handoutPics|tables)\/|\/mail(Pics)?\/|replies/).length) || keys(/log|mail|hand/); }));

  // Narrow screens
  const wide = await p1.evaluate(() => document.documentElement.scrollWidth); check('a phone has nothing sticking out sideways', wide <= 390, wide);
  out.forEach(l => console.log(l)); if (errs.length) console.log('FAIL page errors: ' + [...new Set(errs)].join(' | '));
  const bad = out.filter(l => l.startsWith('FAIL')).length + (errs.length ? 1 : 0); console.log(`\n${out.length - out.filter(l => l.startsWith('FAIL')).length}/${out.length} passed`);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL stopped: ' + e.stack); process.exit(1); });
