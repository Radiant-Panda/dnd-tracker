// The Map view of the fight: the switch, one lasting canvas, drawing only on change, the turn row and the card.
const { launch, tablePage, checker, wait } = require('./table-kit');
const { check, end } = checker();
(async () => {
  const b = await launch();
  try {
    const { pg, errs, asked } = await tablePage(b);
    const libs = () => asked.filter(u => /three\.min\.js/.test(u)).length;

    // ── List stays as it was ──
    const list = await pg.evaluate(() => { fight(); return { tabs: $$('.tabs .tab').map(x => x.textContent.replace(/[^A-Za-z ]/g, '').trim()).join(), rows: $$('.initiative-row').length, all: getInitiative().combatants.length, slot: !!$('#table-slot') }; });
    check('Combat is the list, and the table has its own tab', list.rows === list.all && !list.slot && list.tabs === 'Session,Characters,NPCs,Combat,Tabletop,Journal,Random tables', list);
    check('the 3D library is not downloaded until a map is opened', libs() === 0);

    // ── opening the map ──
    await pg.evaluate(async () => {
      for (const [id, x, z, size] of [['cb1', 4, 4, 2], ['pc-pc1', 8, 8, 1], ['cb5', 10, 3, 1]]) await tableStore.save('local', 'c1', 'pieces', 'first_' + id, { id, x, z, size, map: 'first' });
      $$('.tab').find(x => /Tabletop/.test(x.textContent)).click(); window.canvas0 = null; await until(() => tableView.framesDrawn > 0); await until(() => tableView.pieces().length === 3 && tableView.pieces().every(p => p.art)); await still();
      window.canvas0 = $('#table-slot canvas'); window.gl0 = canvas0.getContext('webgl2');
    });
    const open = await pg.evaluate(() => ({ canvases: $$('#app canvas').length, fills: (r => [r.left, r.right, r.bottom].join())($('#table-slot').getBoundingClientRect()), want: [0, innerWidth, innerHeight].join(), pieces: tableView.pieces(), over: $$('.tabs .tab').every(t => { const r = t.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.tab') === t; }), tab: getCampaign().campaignTab }));
    check('the map opens edge to edge, with the placed pieces on it', open.canvases === 1 && open.fills === open.want && open.pieces.length === 3, open);
    check('the tabs stay in reach above the map', open.over && open.tab === 'table', open);
    const lit = await pg.evaluate(async () => { const s = tableView.picture(); const im = new Image(); im.src = s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 404) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return seen.size; });
    check('something is really drawn', lit > 20, lit);

    const again = await pg.evaluate(async () => { for (let i = 0; i < 20; i++) renderApp(); await still(); return { one: $$('canvas').filter(c => c.closest('#app')).length, same: $('#table-slot canvas') === canvas0, gl: canvas0.getContext('webgl2') === gl0 && !gl0.isContextLost(), pieces: tableView.pieces().length }; });
    check('20 redraws keep the one canvas and its 3D context', again.one === 1 && again.same && again.gl && again.pieces === 3, again);
    check('the library was downloaded once', libs() === 1, libs());
    const idle = await pg.evaluate(async () => { const n = tableView.framesDrawn; await new Promise(r => setTimeout(r, 1000)); return tableView.framesDrawn - n; });
    check('nothing is drawn while nothing happens', idle === 0, idle);

    // ── art ──
    const art = await pg.evaluate(async () => ({ p: Object.fromEntries(tableView.pieces().map(p => [p.id, p])), kept: Object.keys((await tableStore.all('local', 'c1')).art), db: JSON.stringify(db).includes('githubusercontent') }));
    check('a monster stands as a cut-out of its 5etools picture, kept for next time', art.p.cb1.cutOut && art.kept.includes('dire-wolf_XMM') && !art.db, art);
    const fetched = asked.filter(u => /Dire%20Wolf/.test(u)).length;
    await pg.evaluate(async () => { showCampaign(currentCampaignId, 'initiative'); tableView.forget(); showCampaign(currentCampaignId, 'table'); await until(() => tableView.pieces().length === 3 && tableView.pieces().every(p => p.art)); });
    check('opening the map again does not fetch it again', fetched === 1 && asked.filter(u => /Dire%20Wolf/.test(u)).length === 1, fetched);

    // ── the turn row and the card ──
    const row = await pg.evaluate(() => ({ who: $$('.tbl-who').map(x => x.textContent.trim()), names: getInitiative().combatants.map(c => c.name), pics: $$('.tbl-who .tbl-pic').every(p => p.firstElementChild), now: $$('.tbl-who.now').map(x => x.textContent.trim()), mark: $('.tbl-who.now').getAttribute('aria-current'), round: $('.tbl-round').textContent }));
    check('everyone has a portrait in the turn row', row.who.join() === row.names.join() && row.pics, row);
    check('the current one is marked', row.now.join() === 'Fern' && row.mark === 'true' && /2/.test(row.round), row);
    const next = await pg.evaluate(async () => { press($('.tbl'), 'Next turn'); await still(); return { now: $('.tbl-who.now').textContent.trim(), want: getInitiative().combatants[getInitiative().currentIndex].name, card: $('.tbl-card h2').textContent }; });
    check('Next turn moves the mark, and the card follows', next.now === next.want && next.now !== 'Fern' && next.card === next.now, next);
    const pick = await pg.evaluate(() => { $$('.tbl-who')[at('Dire Wolf')].click(); return { card: $('.tbl-card').textContent, sel: $('.tbl-who.sel').textContent.trim() }; });
    check('pressing a portrait shows its card: armor, speed and conditions', /Dire Wolf/.test(pick.card) && /Armor 14/.test(pick.card) && /50 ft/.test(pick.card) && /Prone/.test(pick.card) && pick.sel === 'Dire Wolf', pick);
    const hp = await pg.evaluate(async () => { const was = cb('Dire Wolf').hp; $('.tbl-card .hp-step-down').click(); const down = cb('Dire Wolf').hp, ring = tableView.pieces().find(p => p.id === 'cb1').hp; return { was, down, ring, log: getInitiative().log.at(-1).text }; });
    check('hit points on the card change the real fight, and the ring follows', hp.down === hp.was - 1 && Math.abs(hp.ring - hp.down / 22) < .001 && /Dire Wolf/.test(hp.log), hp);
    const click = await pg.evaluate(async () => { await still(); return tableView.squareToScreen(8, 8); });
    await pg.mouse.click(click.x, click.y - 12); check('pressing a piece selects it', await pg.evaluate(() => $('.tbl-card h2').textContent) === 'Fern');

    // ── the full panel and the fight tools, in the drawer ──
    const panel = await pg.evaluate(() => { press($('.tbl-card'), 'Full panel'); const r = { attacks: $$('.tbl-drawer .action-row[data-type="attack"]').length, notes: !!$('.tbl-drawer #cb-notes') }; const a = $('.tbl-drawer #cb-amount'); a.focus(); a.value = '7'; a.dispatchEvent(new Event('input', { bubbles: true })); renderApp(); r.kept = $('#cb-amount').value; r.focus = document.activeElement.id; press($('.tbl-card'), 'Close panel'); r.closed = !$('.tbl-drawer'); return r; });
    check('Full panel opens the usual side panel, and typing in it survives a redraw', panel.attacks > 0 && panel.notes && panel.kept === '7' && panel.focus === 'cb-amount' && panel.closed, panel);
    const tools = await pg.evaluate(() => { _reqCampaign = 'c1'; _reqList = [{ id: 'r1', fromName: 'Wren', note: 'Fireball', kind: 'damage', targets: [{ cbId: 'cb1', parts: [{ amount: 5, type: 'fire' }] }] }]; renderApp(); const badge = $('.tbl-rail .req-count')?.textContent; press2('Fight'); function press2(t) { $$('.tbl-rail button').find(x => x.textContent.includes(t)).click(); } const t = $('.tbl-drawer').textContent; _reqList = []; renderApp(); return { badge, t }; });
    check('everything else for running the fight is under Fight, with waiting requests counted', tools.badge === '1' && ['Area damage', 'Find a monster', 'Add combatant', 'Add the party', 'Sort by initiative', 'See what players see', 'End combat', 'Wren', 'What happened'].every(x => tools.t.includes(x)), tools);
    const conc = await pg.evaluate(() => { cb('Fern')._concCheck = { dc: 11, spell: 'Moonbeam' }; renderApp(); return $('.tbl-notes').textContent; });
    check('a concentration save is asked for on the map too', /Fern.*Moonbeam.*DC 11/.test(conc), conc);

    // ── looking around ──
    const mid = { x: 300, y: 600 };
    const cam0 = await pg.evaluate(() => JSON.stringify(tableView.camera())); await pg.mouse.move(mid.x, mid.y); await pg.mouse.down(); await pg.mouse.move(mid.x + 120, mid.y + 20, { steps: 4 }); await pg.mouse.up();
    const cam1 = await pg.evaluate(() => JSON.stringify(tableView.camera())); await pg.mouse.wheel({ deltaY: -300 }); await wait(100);
    const cam2 = await pg.evaluate(() => { const c = JSON.stringify(tableView.camera()); $$('.tbl-rail button').find(x => x.textContent.includes('Above')).click(); return { c, flat: tableView.camera().flat, on: $$('.tbl-rail button').find(x => x.textContent.includes('Above')).getAttribute('aria-pressed') }; });
    check('dragging turns the map, the wheel zooms, Above looks straight down', cam0 !== cam1 && cam1 !== cam2.c && cam2.flat && cam2.on === 'true', [cam0, cam1, cam2]);

    // ── things going away ──
    const gone = await pg.evaluate(async () => { selectCombatant(at('Dire Wolf')); removeCombatant(at('Dire Wolf')); await still(); const left = tableView.pieces().map(p => p.id); getCampaign().initiative = { round: 1, currentIndex: 0, combatants: [], log: [] }; renderApp(); await still(); return { left, empty: $('.tbl').textContent, canvas: $('#table-slot canvas') === canvas0 }; });
    check('removing someone removes the piece, and ending the fight leaves the map standing', !gone.left.includes('cb1') && gone.canvas && /Start one with the party/.test(gone.empty), gone);
    const away = await pg.evaluate(async () => { fight(); showCharacter('pc1'); const none = !$('#app canvas'); showCampaign('c1', 'table'); await until(() => $('#table-slot canvas')); return { none, back: $('#table-slot canvas') === canvas0 }; });
    check('leaving and coming back keeps the same canvas', away.none && away.back, away);

    // ── players, and browsers without 3D ──
    const player = await pg.evaluate(() => { IS_PLAYER_VIEW = true; _pvCharId = 'pc1'; renderApp(); const r = { tab: /Map/.test($('.tabs').textContent) && !/Tabletop/.test($('.tabs').textContent), slot: !!$('#table-slot'), says: /No map right now/.test($('#app').textContent) }; IS_PLAYER_VIEW = false; _combatPreview = true; renderApp(); r.preview = !$('#table-slot') && $$('.initiative-row').length > 0; _combatPreview = false; renderApp(); return r; });
    check('players have a Map tab, which is empty until a map is shown', player.tab && !player.slot && player.says && player.preview, player);
    check('no page errors', !errs.length, errs);
    await pg.close();

    const two = await tablePage(b);
    const none = await two.pg.evaluate(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : real.call(this, k, ...a); }; fight(); showCampaign(currentCampaignId, 'table'); return until(() => $('.tbl-sorry')).then(e => { const t = e?.textContent, who = $$('.tbl-who').length; $$('.tab').find(x => /Combat/.test(x.textContent)).click(); return { t, who, rows: $$('.initiative-row').length }; }); });
    check("without 3D the page says so, and Combat works", none.t?.includes("This browser can't show the 3D map. Combat works without it.") && none.who > 0 && none.rows > 0, none);
    check('and no page errors there', !two.errs.length, two.errs);
  } finally { await b.close(); }
  end();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
