// Players on the map: the GM's page and a player's page, joined by a pretend database, moving pieces and opening doors.
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const { pageOpener, joinPages } = require('./fake-firebase');
const { checker, wait } = require('./table-kit');
const { check, end } = checker();
const SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch(), errs = [], open = pageOpener(b, errs);
  try {
    const maker = await b.newPage(); await openApp(maker); await installSample(maker);
    const docs = await maker.evaluate(async () => {
      sample.build(); const d = {}, c = db.campaigns[0], at = 'users/gm/campaigns/c1/';
      db.campaigns.forEach(x => { d['users/gm/campaigns/' + x.id] = x; }); ['characters', 'npcs', 'companions', 'statBlocks'].forEach(k => Object.entries(db[k]).forEach(([id, x]) => { d[`users/gm/${k}/${id}`] = x; }));
      // Two rooms with a door between them at 12,7, and a locked one at 12,3
      const things = Array.from({ length: 16 }, (_, z) => '............' + (z === 7 ? 'd' : z === 3 ? 'l' : 'w') + '.........').join('/');
      const maps = { m1: { ...cleanMap({ name: 'HUSH ambush', ground: 'grass' }), things }, m2: cleanMap({ name: 'HUSH lair' }) }, pieces = { 'pc-pc1': [8, 8, 1], cb1: [16, 5, 2], 'pc-pc2': [8, 11, 1] };
      Object.entries(maps).forEach(([id, data]) => { d[`${at}tableGm/maps~${id}`] = { what: 'maps', id, data }; });
      Object.entries(pieces).forEach(([id, [x, z, size]]) => { d[`${at}tableGm/pieces~m1_${id}`] = { what: 'pieces', id: 'm1_' + id, data: { id, x, z, size, map: 'm1' } }; });
      d[at + 'tableGm/state~now'] = { what: 'state', id: 'now', data: { map: 'm1', free: false } };
      // Wren has a portrait, and the second map is the GM's own picture
      const pic = (w, h, colour) => { const k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, w, h); return k.toDataURL('image/webp'); };
      d['users/gm/characters/pc2'].portrait = pic(60, 90, '#a33'); Object.assign(d[at + 'tableGm/maps~m2'].data, { ground: 'picture', picture: 'p1' });
      d[at + 'tableGm/pictures~p1'] = { what: 'pictures', id: 'p1', data: { name: 'HUSH file name', data: pic(220, 160, '#36a'), w: 220, h: 160, cutOut: false } };
      c.initiative.currentIndex = c.initiative.combatants.findIndex(x => x.charId === 'pc1');
      return JSON.parse(JSON.stringify(d));
    });
    await maker.close();
    const gm = await open('', { docs, uid: 'gm' }), pl = await open('?campaign=c1&player=pc1&token=tok1&gm=gm', { docs, uid: 'anon1', locked: false });
    await joinPages([gm, pl], /\/(table|tableAsks|shared)\//);
    for (const p of [gm, pl]) { await p.setViewport({ width: 1280, height: 760 }); await p.evaluate(() => {
      window.until = async (fn, ms = 6000) => { const end = Date.now() + ms; let v; while (!(v = await fn()) && Date.now() < end) await new Promise(r => setTimeout(r, 25)); return v; };
      window.still = async () => { let n = -1; while (n !== tableView.framesDrawn) { n = tableView.framesDrawn; await new Promise(r => setTimeout(r, 120)); } };
      window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)]; window.P = id => tableView.pieces().find(p => p.id === id); window.text = () => document.getElementById('app').textContent.replace(/\s+/g, ' ');
      window.btn = t => $$('.tbl button').find(x => x.textContent.trim() === t); window.toast = () => document.body.textContent; window.AT = 'users/gm/campaigns/c1/';
    }); }
    const fern = await pl.evaluate(() => rowMark('pc1')), here = () => pl.evaluate(f => { const p = P(f); return p && [p.x, p.z].join(); }, fern);
    const press = async (pg, x, z, y = 0) => { await pg.bringToFront(); const s = await pg.evaluate((x, z, y) => y ? tableView.pointToScreen(x + .5, z + .5, y) : tableView.squareToScreen(x, z), x, z, y); await pg.mouse.move(s.x, s.y); await pg.mouse.click(s.x, s.y); };
    const kept = id => gm.evaluate(id => __docs[AT + 'tableGm/pieces~m1_' + id].data, id);
    const gmUntil = (fn, ...a) => gm.evaluate(`until(${fn})`), plUntil = fn => pl.evaluate(`until(${fn})`);

    // ── Nothing until the GM says so ──
    await pl.evaluate(() => showCampaign('c1', 'table'));
    check('a player sees no map until one is shown', /No map right now/.test(await pl.evaluate(() => text())) && !await gm.evaluate(() => __docs[AT + 'table/board']));
    await gm.bringToFront(); await gm.evaluate(async () => { showCampaign('c1', 'table'); await until(() => tableView.pieces().length === 3); $$('.tbl-rail button').find(x => /Show players/.test(x.textContent)).click(); await until(() => __docs[AT + 'table/board']); });
    check('the button turns into Shown', await gm.evaluate(() => $$('.tbl-rail button').find(x => /Shown/.test(x.textContent))?.getAttribute('aria-pressed')) === 'true');
    await pl.bringToFront(); await plUntil("() => tableView.pieces().length === 3 && tableView.pieces().every(p => p.art)"); await pl.evaluate(() => still());
    check('the map and everyone on it arrive', await here() === '8,8' && await pl.evaluate(() => tableView.pieces().length) === 3, await pl.evaluate(() => tableView.pieces()));
    check('the player is told it is their turn and how far they can go', /Your turn: 30 of 30 ft left/.test(await pl.evaluate(() => text())), await pl.evaluate(() => $('.tbl-card')?.textContent));
    if (SHOTS) await pl.screenshot({ path: SHOTS + '/player.png' });

    const wren = await pl.evaluate(async () => { const m = () => tableView.told().people.find(p => p.name === 'Wren'); await until(() => m()?.pic && /<img/.test(tableView.face(m()))); return { pic: m()?.pic, kept: __docs[AT + 'table/' + m()?.pic], face: /<img/.test(tableView.face(m())), wolf: tableView.told().people.find(p => p.name === 'Dire Wolf').pic }; });
    check('a portrait reaches the player as a copy of its own, and a missing one leaves the drawing', /^pic-/.test(wren.pic) && wren.kept?.w === 60 && wren.face && wren.wolf === '', wren);
    const secrets = await pl.evaluate(() => { const r = Object.entries(__docs).filter(([k]) => /\/table\//.test(k)); return JSON.stringify(r.map(([k, v]) => [k, { ...v, data: '' }])); });
    const found = ['HUSH', 'pc1', 'pc2', 'comp1', '"ac"', 'statBlock', 'notes', 'm1_'].filter(x => secrets.includes(x));
    check('the board holds no stats, map names or ids', !found.length && /Dire Wolf/.test(secrets), found);
    check('a wolf at full health shows as healthy, with no numbers', await pl.evaluate(() => { const w = tableView.told().people.find(p => p.name === 'Dire Wolf'); return w.speed === 0 && [0, .5, 1].includes(w.part); }));

    // ── Moving ──
    await press(pl, 10, 8); await gmUntil("() => __docs[AT + 'tableGm/pieces~m1_pc-pc1'].data.x === 10"); await plUntil('() => !tableView.waitingFor()');
    const k = await kept('pc-pc1'); check("a pressed square moves the piece in the GM's records, with the feet it cost", k.x === 10 && k.z === 8 && k.used === 10, k);
    check('the GM sees it land', await gm.evaluate(async () => { await until(() => P('pc-pc1').x === 10); return P('pc-pc1').x === 10; }));
    check('20 ft are left', /20 of 30 ft left/.test(await pl.evaluate(() => $('.tbl-card').textContent)), await pl.evaluate(() => $('.tbl-card').textContent));
    await press(pl, 2, 2); await wait(300); check('too far does nothing', await here() === '10,8' && !await pl.evaluate(() => tableView.waitingFor()));
    await press(pl, 8, 11); await wait(300); check("pressing someone else's piece does nothing", (await kept('pc-pc2')).x === 8);
    await pl.evaluate(() => btn('Undo').click()); await plUntil(`() => P('${fern}').x === 8 && !tableView.waitingFor()`);
    check('Undo gives back the square and the feet', (await kept('pc-pc1')).x === 8 && !(await kept('pc-pc1')).used && await pl.evaluate(() => btn('Undo').disabled), await kept('pc-pc1'));
    await pl.evaluate(() => still()); const from = await pl.evaluate(() => tableView.squareToScreen(8, 8)), to = await pl.evaluate(() => tableView.squareToScreen(6, 6));
    await pl.mouse.move(from.x, from.y - 6); await pl.mouse.down(); await pl.mouse.move(to.x, to.y, { steps: 5 }); await pl.mouse.up(); await gmUntil("() => __docs[AT + 'tableGm/pieces~m1_pc-pc1'].data.x === 6");
    check('dragging works too', (await kept('pc-pc1')).z === 6, await kept('pc-pc1')); await plUntil('() => !tableView.waitingFor()');
    check("the GM's own Undo can take it back", await gm.evaluate(async () => { await until(() => P('pc-pc1').x === 6); renderApp(); const ok = tableView.canUndo(); tableView.undo(); await until(() => __docs[AT + 'tableGm/pieces~m1_pc-pc1'].data.x === 8); return ok && P('pc-pc1').x === 8; }));
    await plUntil(`() => P('${fern}').x === 8`);
    await pl.evaluate(() => btn('Dash').click()); check('Dash doubles it', /60 of 60 ft left/.test(await pl.evaluate(() => $('.tbl-card').textContent)), await pl.evaluate(() => $('.tbl-card').textContent));
    await press(pl, 11, 1); await plUntil('() => !tableView.waitingFor()'); await pl.evaluate(() => still()); check('and the GM accepts a dash', await here() === '11,1' && (await kept('pc-pc1')).used === 35 && await gm.evaluate(() => tableView.movement(getInitiative().combatants.find(c => c.charId === 'pc1')).dash), [await here(), await kept('pc-pc1')]);

    // ── Doors ──
    const door = (x, z) => gm.evaluate((x, z) => builtAt(__docs[AT + 'tableGm/maps~m1'].data, 'things', x, z), x, z);
    await press(pl, 12, 3, 1); await wait(300); check('a door that is not beside you stays as it is', await door(12, 3) === 'l' && /not next to that door/.test(await pl.evaluate(() => toast())));
    await press(pl, 11, 2); await plUntil('() => !tableView.waitingFor()'); await pl.evaluate(() => still()); await press(pl, 12, 3, 1); await wait(300); check('a locked door stays shut', await door(12, 3) === 'l' && /It is locked/.test(await pl.evaluate(() => toast())));
    await press(pl, 11, 6); await plUntil('() => !tableView.waitingFor()'); await pl.evaluate(() => still()); await pl.evaluate(() => { tableView.look({ yaw: -.9 }); return still(); }); await press(pl, 12, 7, 1); await gmUntil("() => builtAt(__docs[AT + 'tableGm/maps~m1'].data, 'things', 12, 7) === 'o'");
    check('an unlocked one beside you opens, for everyone', await door(12, 7) === 'o' && await plUntil("() => builtAt(tableView.told().map, 'things', 12, 7) === 'o'"), [await here(), await door(12, 7)]);
    await plUntil('() => !tableView.waitingFor()'); if (SHOTS) await pl.evaluate(() => still()), await pl.screenshot({ path: SHOTS + '/door.png' });

    // ── A cheat ──
    const cheat = async ask => { const id = 'cheat' + Math.random().toString(36).slice(2); await pl.evaluate((id, a) => _askStore.send('gm', 'c1', id, { uid: 'anon1', charId: 'pc1', shareToken: 'tok1', turn: tableView.told().turn, ...a }), id, ask); await plUntil(`() => tableView.told().done.some(d => d.id === '${id}')`); return pl.evaluate(id => tableView.told().done.find(d => d.id === id)?.no, id); };
    const wolfWas = JSON.stringify(await kept('cb1')), fernWas = JSON.stringify(await kept('pc-pc1'));
    const said = [await cheat({ kind: 'move', piece: 'cb1', x: 1, z: 1, dash: false }), await cheat({ kind: 'move', piece: fern, x: 21, z: 15, dash: false }), await cheat({ kind: 'move', piece: await pl.evaluate(() => rowMark('pc2')), x: 1, z: 1, dash: false })];
    check("a made-up ask moves nobody else's piece and nothing too far", said.every(Boolean) && JSON.stringify(await kept('cb1')) === wolfWas && JSON.stringify(await kept('pc-pc1')) === fernWas, said);
    check('asks are cleared away', await gm.evaluate(() => !Object.keys(__docs).some(k => /tableAsks/.test(k))));

    // ── The next turn, free movement, and the GM on another page ──
    await gm.evaluate(() => nextTurn()); await plUntil("() => /You can move on your turn/.test(text())");
    check("on someone else's turn nothing can be moved", await pl.evaluate(() => !tableView.may(tableView.own().id) && tableView.reach().size === 0 && !btn('Dash')));
    await gm.evaluate(() => { tableView.toggleFree(); }); await plUntil('() => tableView.told().free'); await gm.evaluate(() => showCharacter('pc2')); await pl.evaluate(() => still());
    await press(pl, 18, 12); await plUntil(`() => P('${fern}').x === 18 && !tableView.waitingFor()`);
    check('free movement goes anywhere there is a way, while the GM has a character sheet open', (await kept('pc-pc1')).x === 18 && !(await kept('pc-pc1')).used, await kept('pc-pc1'));

    // ── No answer, and nothing drawn while idle ──
    await gm.evaluate(() => { window.__wireWas = __wire; tableShare.leave(); }); await pl.evaluate(() => still()); await press(pl, 17, 12);
    check('the move shows at once', await here() === '17,12'); await wait(8600);
    check("when the GM's app doesn't answer, the piece goes back and the player is told", await here() === '18,12' && /didn't answer/.test(await pl.evaluate(() => toast())));
    check('the ask is taken back', await pl.evaluate(() => !Object.keys(__docs).some(k => /tableAsks/.test(k))));
    await pl.evaluate(() => still()); const n = await pl.evaluate(() => tableView.framesDrawn); await wait(700); check('nothing is drawn while nothing happens', await pl.evaluate(() => tableView.framesDrawn) === n);

    // ── Another map, and stopping ──
    await gm.evaluate(async () => { showCampaign('c1', 'table'); await until(() => tableView.loaded()); useTableMap('m2'); await new Promise(r => setTimeout(r, 400)); });
    check('players keep their map while the GM prepares another', await pl.evaluate(() => tableView.pieces().length) === 3 && await gm.evaluate(() => tableView.map().id === 'm2' && !tableView.sharing()));
    await gm.evaluate(() => tableView.share()); await plUntil("() => tableView.map().ground === 'picture' && tableView.map().shown");
    const own = await pl.evaluate(() => ({ map: tableView.map(), all: JSON.stringify(Object.entries(__docs).filter(([k]) => /\/table\//.test(k))) }));
    check("the GM's own map picture reaches players, without its file name", own.map.shown?.w === 220 && /^pic-/.test(own.map.picture) && !/HUSH/.test(own.all), own.map);
    if (SHOTS) await gm.evaluate(() => { useTableMap('m1'); toggleTableSide('maps'); }), await gm.bringToFront(), await wait(900), await gm.screenshot({ path: SHOTS + '/gm.png' }), await gm.evaluate(() => toggleTableSide('maps'));
    await gm.evaluate(async () => { useTableMap('m2'); tableView.share(); await until(() => !__docs[AT + 'table/board']); }); await plUntil("() => /No map right now/.test(text())");
    check('pressing Shown takes the map and its pictures away', /No map right now/.test(await pl.evaluate(() => text())) && await gm.evaluate(() => !Object.keys(__docs).some(k => /table\/(pic|board)/.test(k))), await gm.evaluate(() => Object.keys(__docs).filter(k => /\/table\//.test(k))));
    check('no errors on either page', !errs.length, errs);
  } finally { await b.close(); }
  end();
})().catch(e => { console.log('FAIL stopped: ' + e.stack); process.exit(1); });
