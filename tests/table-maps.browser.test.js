// The Maps list: making, renaming, copying and deleting maps, the GM's own pictures, and pictures for monsters.
const fs = require('fs'), os = require('os'), path = require('path');
const { launch, tablePage, checker, wait } = require('./table-kit');
const { check, end } = checker();
(async () => {
  const b = await launch(), tmp = n => path.join(os.tmpdir(), `tiny-tome-${process.pid}-${n}`), made = [];
  try {
    const { pg, errs } = await tablePage(b);
    const file = async (name, w, h, fn) => { const d = await pg.evaluate((w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; new Function('g', 'w', 'h', f)(c.getContext('2d'), w, h); return c.toDataURL(); }, w, h, fn); fs.writeFileSync(tmp(name), Buffer.from(d.split(',')[1], 'base64')); made.push(tmp(name)); return tmp(name); };
    await pg.evaluate(() => {
      window.P = id => tableView.pieces().find(p => p.id === id);
      window.kept = () => tableStore.all('local', 'c1');
      window.card = name => $$('.tbl-map').find(x => x.querySelector('input').value === name);
      window.drawer = () => $('.tbl-drawer');
      window.openMaps = () => { if (!$('.tbl-maps')) $$('.tbl-rail button').find(x => x.textContent.includes('Maps')).click(); };
      window.type = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    });
    await pg.evaluate(async () => { fight(); showCampaign(currentCampaignId, 'table'); await until(() => $('.tbl-tray')); tableView.placeAll(); await until(() => tableView.pieces().length === 6); openMaps(); await still(); });
    const one = await pg.evaluate(async () => ({ names: $$('.tbl-map > input').map(x => x.value), on: $$('.tbl-map.on').length, kept: Object.keys((await kept()).maps) }));
    check('the first map is in the list, on the table', one.names.join() === 'First map' && one.on === 1, one);

    // ── making maps ──
    const made1 = await pg.evaluate(async () => { const was = P('pc-pc1'); press(drawer(), 'Stone'); await until(() => tableView.map().ground === 'stone'); await still(); openMaps(); const k = await kept(); return { was, names: $$('.tbl-map > input').map(x => x.value), on: $$('.tbl-map.on > input').map(x => x.value), ground: tableView.map().ground, pieces: tableView.pieces().length, tray: $$('.tbl-tray [data-tray]').length, now: k.state.now.map, maps: Object.keys(k.maps).length }; });
    check('a new map goes on the table, alone, with nobody on it yet', made1.names.length === 2 && made1.on.length === 1 && made1.on[0] !== 'First map' && made1.pieces === 0 && made1.tray === 6 && made1.maps === 2, made1);
    const swap = await pg.evaluate(async () => {
      const fern = (await kept()).pieces['first_pc-pc1'];
      type(card(tableView.map().name).querySelector('input'), 'Crypt <b>'); await until(async () => Object.values((await kept()).maps).some(m => m.name === 'Crypt <b>')); tableView.placeAll(); await until(() => tableView.pieces().length === 6); await still();
      const there = P('pc-pc1'); press(card('First map'), 'Put on the table'); await until(() => tableView.map().name === 'First map'); await still(); const back = P('pc-pc1');
      return { fern: [fern.x, fern.z], back: [back.x, back.z], there, all: Object.keys((await kept()).pieces).length, bold: !!$('.tbl-map b'), on: $$('.tbl-map.on').length };
    });
    check('each map remembers where everyone stood', swap.fern.join() === swap.back.join() && swap.all === 12 && swap.on === 1 && !swap.bold, swap);
    const copy = await pg.evaluate(async () => { press(card('Crypt <b>'), 'Copy'); await until(() => card('Crypt <b> copy')); const on = tableView.map().name; press(card('Crypt <b>'), 'Delete'); const asked = !!$('#modal-content .btn-danger') && Object.keys((await kept()).maps).length === 3; $('#modal-content .btn-danger').click(); await until(() => !card('Crypt <b>')); await new Promise(r => setTimeout(r, 200)); const k = await kept(); return { on, asked, names: Object.values(k.maps).map(m => m.name).sort(), pieces: Object.keys(k.pieces).length, ground: Object.values(k.maps).find(m => /copy/.test(m.name)).ground }; });
    check('copy makes another without changing the table; delete asks first and takes its pieces along', copy.on === 'First map' && copy.asked && copy.names.join() === 'Crypt <b> copy,First map' && copy.pieces === 6 && copy.ground === 'stone', copy);
    const last = await pg.evaluate(async () => { press(card('First map'), 'Delete'); $('#modal-content .btn-danger').click(); await until(() => tableView.map().name === 'Crypt <b> copy'); await still(); return { on: $$('.tbl-map.on > input').map(x => x.value).join(), pieces: tableView.pieces().length }; });
    check('deleting the one on the table puts another one out', last.on === 'Crypt <b> copy' && last.pieces === 0, last);
    const size = await pg.evaluate(async () => { type($('#tbl-w'), '30'); await until(() => tableView.map().w === 30); type($('#tbl-h'), '99'); await until(() => tableView.map().h === 40); const r = [tableView.map().w, tableView.map().h, $('#tbl-h').value]; type($('#tbl-h'), '12'); return r; });
    check('a plain map can be made bigger or smaller, within limits', size.join() === '30,40,40', size);

    // ── the GM's own picture ──
    const noisy = await file('big.png', 4000, 3000, "const d=g.createImageData(w,h),a=new Uint32Array(d.data.buffer);let s=1;for(let i=0;i<a.length;i++){s=Math.imul(s^(s>>>15),2246822507)+i|0;a[i]=s|0xff000000}g.putImageData(d,0,0)");
    await (await pg.$('#tbl-map-file')).uploadFile(noisy);
    const pic = await pg.evaluate(async () => { await until(() => tableView.map().ground === 'picture' && tableView.map().shown, 20000); await still(); const k = await kept(), m = tableView.map(), p = k.pictures[m.picture]; return { m, len: p?.data.length, w: p?.w, h: p?.h, grid: !!$('#tbl-nudge-x'), noH: !$('#tbl-h') }; });
    check('a 4000 by 3000 picture becomes a map, stored under the limit, in its own shape', pic.len <= 900000 && Math.abs(pic.w / pic.h - 4 / 3) < .01 && Math.abs(pic.m.w / pic.m.h - 4 / 3) < .1 && pic.grid && pic.noH, pic);
    const look = () => pg.evaluate(() => { const s = tableView.ground(); let h = 0; for (let i = 0; i < s.length; i += 97) h = (h * 31 + s.charCodeAt(i)) | 0; return h; });
    const g0 = await look(); await pg.evaluate(async () => { type($('#tbl-w'), '28'); await until(() => tableView.map().w === 28); type($('#tbl-nudge-x'), '0.25'); type($('#tbl-nudge-z'), '-0.4'); await still(); }); const g1 = await look();
    await pg.evaluate(async () => { await new Promise(r => setTimeout(r, 200)); showCampaign(currentCampaignId, 'initiative'); tableView.forget(); showCampaign(currentCampaignId, 'table'); await until(() => tableView.map().shown); await still(); });
    const again = await pg.evaluate(async () => ({ m: tableView.map(), k: (await kept()).maps[tableView.map().id] }));
    check('squares across and the nudges change the grid and are remembered', g0 !== g1 && again.m.w === 28 && again.m.h === 21 && again.k.nudgeX === .25 && again.k.nudgeZ === -.4, again);

    fs.writeFileSync(tmp('broken.png'), 'not a picture'); made.push(tmp('broken.png'));
    await pg.evaluate(() => { openMaps(); window.said = []; showToast = h => said.push(h); window.before = [tableView.map().id, $$('.tbl-map').length].join(); });
    await (await pg.$('#tbl-map-file')).uploadFile(tmp('broken.png')); await pg.evaluate(() => until(() => said.length > 1));
    check('a broken file is refused in plain words and the map stays', await pg.evaluate(() => said.at(-1) === esc(ART_NOT_A_PICTURE)) && await pg.evaluate(() => before === [tableView.map().id, $$('.tbl-map').length].join()), await pg.evaluate(() => said));
    check('the list still marks the map on the table after coming back', await pg.evaluate(() => $('.tbl-map.on > input')?.value === tableView.map().name));
    await pg.evaluate(async () => { press($('.tbl-map.on'), 'Delete'); $('#modal-content .btn-danger').click(); await until(() => tableView.map().ground !== 'picture'); await new Promise(r => setTimeout(r, 200)); });
    check('deleting a picture map deletes its picture', await pg.evaluate(async () => !Object.keys((await kept()).pictures).length));

    // ── a picture for a kind of monster ──
    const art = await file('wolf.png', 300, 200, "g.fillStyle='#2244ff';g.fillRect(0,0,w,h)");
    await pg.evaluate(async () => { addMonsterToCombat((await (await fetch('./data/monsters.json?v=3')).json()).find(m => m.name === 'Dire Wolf')); tableView.placeAll(); tableView.select('cb1'); await still(); });
    check('a monster whose row was renamed still knows its picture', await pg.evaluate(() => getInitiative().combatants.find(c => c.monster)?.monster) === 'Dire Wolf|XMM');
    const [chooser] = await Promise.all([pg.waitForFileChooser({ timeout: 5000 }), pg.evaluate(() => $('.tbl-card-pic').click())]); await chooser.accept([art]);
    const wolves = await pg.evaluate(async () => { await until(async () => (await kept()).art['dire-wolf_XMM']?.w === 300); await until(() => P('cb1')?.art && !P('cb1').cutOut); await still(); const two = getInitiative().combatants.filter(c => /^Dire Wolf/.test(c.name)).map(c => P(_pieceId(c))); return two.map(p => p?.cutOut); });
    check('an uploaded picture is used for every one of that kind', wolves.length === 2 && wolves.every(c => c === false), wolves);
    check('characters get theirs from their sheet, not here', await pg.evaluate(() => { tableView.select('cb2'); return !$('.tbl-card-pic'); }));
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); made.forEach(f => fs.unlinkSync(f)); }
  end();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
