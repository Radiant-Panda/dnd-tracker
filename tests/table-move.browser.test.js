// Moving pieces on the map: speed, dash, free movement, undo, the tray, sizes, and redraws in the middle of a drag.
const { launch, tablePage, checker, wait } = require('./table-kit');
const { check, end } = checker();
(async () => {
  const b = await launch();
  try {
    const { pg, errs } = await tablePage(b);
    await pg.evaluate(() => {
      window.P = id => tableView.pieces().find(p => p.id === id);
      window.rec = async (id, map = 'first') => (await tableStore.all('local', 'c1')).pieces[map + '_' + id];
      window.railB = t => $$('.tbl-rail button').find(x => x.textContent.includes(t));
      // A fresh fight with Fern (30 ft) at 8,8, her owl, and a wolf
      window.setUp = async (more = {}) => {
        await tableStore.removeAll('local', 'c1'); fight(); tableView.camera().flat || 0;
        const at = { 'pc-pc1': [8, 8, 1], cb1: [13, 4, 2], ...more };
        for (const [id, [x, z, size]] of Object.entries(at)) await tableStore.save('local', 'c1', 'pieces', 'first_' + id, { id, x, z, size, map: 'first' });
        setTableMode('map'); renderApp(); await until(() => tableView.pieces().length === Object.keys(at).length && tableView.pieces().every(p => p.art) && Object.entries(at).every(([id, [x]]) => P(id)?.x === x)); await still();
      };
    });
    const spot = (x, z) => pg.evaluate((x, z) => tableView.squareToScreen(x, z), x, z);
    const click = async (x, z) => { const s = await spot(x, z); await pg.mouse.move(s.x, s.y); await pg.mouse.click(s.x, s.y); await pg.evaluate(() => still()); };
    const grab = async id => { const p = await pg.evaluate(id => P(id), id), s = await spot(p.x, p.z); await pg.mouse.move(s.x, s.y - 6); await pg.mouse.down(); };
    const carry = async (x, z) => { const s = await spot(x, z); await pg.mouse.move(s.x, s.y, { steps: 5 }); };
    const drop = async () => { await pg.mouse.up(); await pg.evaluate(() => still()); };
    const where = id => pg.evaluate(async id => { const p = P(id), r = await rec(id); return p && { x: p.x, z: p.z, kept: r && [r.x, r.z], used: r?.used || 0, card: $('.tbl-card')?.textContent, undo: !railB('Undo').disabled }; }, id);

    // ── a click, a drag ──
    await pg.evaluate(() => setUp());
    check('Undo is empty at first, and lit squares show where Fern can go', await pg.evaluate(() => railB('Undo').disabled && tableView.reach().has('14,8') && !tableView.reach().has('15,8')));
    const far = await spot(10, 9); await pg.mouse.move(far.x, far.y); await wait(50);
    check('pointing at a lit square shows the distance', await pg.evaluate(() => $('.tbl-tag').textContent) === '10 ft', await pg.evaluate(() => $('.tbl-tag').textContent));
    await click(11, 8); let f = await where('pc-pc1');
    check('pressing a lit square walks there and keeps the place', f.x === 11 && f.z === 8 && f.kept.join() === '11,8' && f.used === 15, f);
    check('15 ft used leaves 15 of 30', /15 of 30 ft left/.test(f.card) && f.undo && await pg.evaluate(() => tableView.reach().has('14,8') && !tableView.reach().has('15,8')), f.card);
    await click(20, 8); f = await where('pc-pc1'); check('a square out of reach does nothing', f.x === 11, f);
    await grab('pc-pc1'); await carry(9, 10); const label = await pg.evaluate(() => $('.tbl-tag').textContent); await drop(); f = await where('pc-pc1');
    check('dragging does the same, with the distance shown', label === '10 ft' && f.x === 9 && f.z === 10 && f.used === 25, [label, f]);
    await grab('pc-pc1'); await carry(16, 10); await drop(); f = await where('pc-pc1');
    check('dropped too far away, it goes back', f.x === 9 && f.z === 10 && f.used === 25, f);

    // ── dash, undo, a new turn ──
    await pg.evaluate(() => press($('.tbl-card'), 'Dash')); f = await where('pc-pc1');
    check('Dash doubles the distance', /35 of 60 ft left/.test(f.card), f.card);
    const pressUndo = () => pg.evaluate(async () => { railB('Undo').click(); await still(); });
    await pressUndo(); f = await where('pc-pc1'); check('Undo gives back the square and the feet', f.x === 11 && f.z === 8 && f.used === 15 && f.kept.join() === '11,8', f);
    await pressUndo(); f = await where('pc-pc1'); check('and again, until nothing is left to undo', f.x === 8 && f.used === 0 && !f.undo, f);
    await click(10, 8); await pg.evaluate(async () => { nextTurn(); await still(); tableView.select('cb2'); await still(); }); f = await where('pc-pc1');
    check('a new turn gives the distance back and empties Undo', /speed 30 ft/.test(f.card) && !f.undo && f.x === 10 && await pg.evaluate(() => tableView.reach().has('16,8')), f);

    // ── free movement ──
    await pg.evaluate(() => railB('Free').click()); await click(19, 2); f = await where('pc-pc1');
    check('Free movement puts anyone anywhere, and costs nothing', f.x === 19 && f.z === 2 && f.used === 0 && await pg.evaluate(() => railB('Free').getAttribute('aria-pressed')) === 'true', f);
    await click(13, 4); await pg.evaluate(() => still()); check('but never onto somebody', (await where('pc-pc1')).x === 19);
    await pg.evaluate(() => railB('Free').click());

    // ── the tray ──
    await pg.evaluate(() => setUp());
    const tray = await pg.evaluate(() => $$('.tbl-tray [data-tray]').map(x => x.title));
    check('everyone not placed yet waits in the tray', tray.join() === 'Moss,Dragon,Pip,Dead Rat', tray);
    const from = await pg.evaluate(() => { const r = $('.tbl-tray [title="Pip"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await pg.mouse.move(from.x, from.y); await pg.mouse.down(); await carry(5, 5); await drop();
    const pip = await pg.evaluate(async () => ({ p: P('co-comp1'), r: await rec('co-comp1'), tray: $$('.tbl-tray [data-tray]').map(x => x.title).join() }));
    check('one can be dragged on', pip.p?.x === 5 && pip.p.z === 5 && pip.r.x === 5 && pip.tray === 'Moss,Dragon,Dead Rat', pip);
    await pressUndo(); check('and Undo puts it back in the tray', await pg.evaluate(async () => !P('co-comp1') && !(await rec('co-comp1')) && $$('.tbl-tray [data-tray]').length === 4));
    await pg.evaluate(() => $('.tbl-tray [title="Moss"]').click()); await click(6, 12);
    check('or picked by pressing it and then a square', await pg.evaluate(() => P('oc-own1')?.x === 6 && P('oc-own1').z === 12), await pg.evaluate(() => tableView.pieces()));
    const all = await pg.evaluate(async () => { press($('.tbl-tray'), 'Place everyone'); await still(); const ps = tableView.pieces(), taken = new Set(); let clash = 0; ps.filter(p => !p.down).forEach(p => pieceSquares(p).forEach(([x, z]) => { const k = x + ',' + z; if (taken.has(k) || x < 0 || z < 0 || x > 21 || z > 15) clash++; taken.add(k); })); return { n: ps.length, clash, tray: !!$('.tbl-tray'), dragon: P('cb3').size, kept: Object.keys((await tableStore.all('local', 'c1')).pieces).length, map: Object.keys((await tableStore.all('local', 'c1')).maps) }; });
    check('Place everyone puts the rest on free squares, in their own size', all.n === 6 && !all.clash && !all.tray && all.dragon === 3 && all.kept === 6 && all.map.join() === 'first', all);

    // ── size ──
    const size = await pg.evaluate(async () => { tableView.select('cb5'); const s = $('.tbl-card select'); s.value = '4'; s.dispatchEvent(new Event('change', { bubbles: true })); await still(); return { p: P('cb5'), r: await rec('cb5'), shown: $('.tbl-card select').value }; });
    check('the size can be changed on the card', size.p.size === 4 && size.r.size === 4 && size.shown === '4', size);

    // ── redraws and people leaving, in the middle of things ──
    await pg.evaluate(() => setUp());
    await grab('pc-pc1'); await carry(10, 9); await pg.evaluate(() => { for (let i = 0; i < 3; i++) renderApp(); }); await carry(11, 10); await drop(); f = await where('pc-pc1');
    check('a redraw during a drag does not end it', f.x === 11 && f.z === 10 && f.kept.join() === '11,10' && await pg.evaluate(() => $$('#app canvas').length) === 1, f);
    await pg.evaluate(() => { tableView.select('cb1'); }); await grab('cb1'); await carry(14, 7);
    await pg.evaluate(() => removeCombatant(at('Dire Wolf'))); await carry(15, 8); await drop();
    const left = await pg.evaluate(async () => { await new Promise(r => setTimeout(r, 200)); return { p: P('cb1'), r: await rec('cb1'), tag: getComputedStyle($('.tbl-tag')).display, fern: P('pc-pc1')?.x }; });
    check('a creature removed while being dragged is just gone, also from the saved map', !left.p && !left.r && left.tag === 'none' && left.fern === 11, left);
    await pg.evaluate(async () => { await setUp({ cb3: [3, 3, 3] }); tableView.select('cb3'); clearInitiative(); $('#modal-content .btn-danger').click(); await new Promise(r => setTimeout(r, 200)); await still(); });
    const over = await pg.evaluate(async () => ({ ids: tableView.pieces().map(p => p.id).join(), kept: Object.keys((await tableStore.all('local', 'c1')).pieces).join(), text: $('.tbl').textContent }));
    check('ending the fight clears the monsters and keeps the party standing', over.ids === 'pc-pc1' && over.kept === 'first_pc-pc1' && /No fight right now/.test(over.text), over);
    await click(8, 8); await click(18, 2); f = await where('pc-pc1');
    check('outside a fight the party moves freely', f.x === 18 && f.z === 2 && f.used === 0 && /Fern/.test(f.card), f);
    await pg.evaluate(async () => { addAllPcsToInitiative(); await new Promise(r => setTimeout(r, 100)); await still(); });
    check('and still stands there when the next fight starts', await pg.evaluate(() => P('pc-pc1')?.x === 18 && getInitiative().combatants.length > 1), await pg.evaluate(() => tableView.pieces()));

    // ── somebody else's copy of the page ──
    await pg.evaluate(async () => { await tableStore.save('local', 'c1', 'pieces', 'first_pc-pc1', { id: 'pc-pc1', x: 2, z: 2, size: 1, map: 'first' }); await until(() => P('pc-pc1').x === 2); await still(); });
    const shown = await pg.evaluate(() => ({ x: P('pc-pc1').x, fight: JSON.stringify(getCampaign().initiative).includes('"x"') }));
    check('a move made elsewhere shows here, and never enters the fight', shown.x === 2 && !shown.fight, shown);
    const idle = await pg.evaluate(async () => { const n = tableView.framesDrawn; await new Promise(r => setTimeout(r, 600)); return tableView.framesDrawn - n; });
    check('nothing is drawn afterwards', idle === 0, idle);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); }
  end();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
