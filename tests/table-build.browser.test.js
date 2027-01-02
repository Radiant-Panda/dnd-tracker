// Building maps with the mouse: brushes, thin walls, doors, undo, ready-made maps, and walls that stop people.
const fs = require('fs'), path = require('path');
const { launch, tablePage, checker } = require('./table-kit');
const { check, end } = checker(), SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch();
  try {
    const { pg, errs } = await tablePage(b); pg.on('pageerror', e => console.log('PAGE ERROR', e.stack.split('\n').slice(0, 3).join(' ')));
    const shot = async n => { if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, n + '.png') }); };
    await pg.evaluate(() => {
      window.kept = () => tableStore.all('local', 'c1'); window.keptMap = async () => (await kept()).maps[tableView.map().id];
      window.rail = t => $$('.tbl-rail button').find(x => x.textContent.trim().startsWith(t)); window.tile = t => $$('.bld-tile').find(x => x.textContent.trim().replace('×', '') === t);
      window.P = id => tableView.pieces().find(p => p.id === id); window.T = (x, z) => thingAt(tableView.map(), x, z); window.F = (x, z) => floorAt(tableView.map(), x, z);
      window.said = []; const was = showToast; showToast = (h, ...a) => { said.push(h); was(h, ...a); };
    });
    const pt = (x, z, y) => pg.evaluate((x, z, y) => tableView.pointToScreen(x, z, y), x, z, y);
    const still = () => pg.evaluate(() => still());
    const drag = async (pts, o = {}) => { const to = []; for (const p of pts) to.push(await pt(...p)); await pg.mouse.move(to[0].x, to[0].y); await pg.mouse.down(o); for (const t of to.slice(1)) await pg.mouse.move(t.x, t.y, { steps: 3 }); if (o.before) await o.before(); await pg.mouse.up(o); await still(); };
    const pick = t => pg.evaluate(t => tile(t).click(), t);

    await pg.evaluate(async () => { fight(); showCampaign('c1', 'table'); await until(() => $('.tbl-tray')); $$('.tbl-rail button').find(x => x.textContent.includes('Maps')).click(); press($('.tbl-maps'), 'Grass'); await until(() => tableView.map().ground === 'grass'); rail('Build').click(); await until(() => $('.tbl-build img')); tableView.look({ flat: true, dist: 26, x: 0 }); await still(); });
    const open = await pg.evaluate(() => ({ tiles: $$('.bld-tile').length, pics: $$('.bld-tile img').length, tray: !!$('.tbl-tray'), card: !!$('.tbl-card, .tbl-top, .tbl-notes'), on: rail('Build').getAttribute('aria-pressed'), undo: rail('Undo').disabled, canvases: document.querySelectorAll('.tbl-host canvas').length }));
    check('Build opens with a picture on every button, and the pieces out of the way', open.tiles === 12 && open.pics === 11 && !open.tray && !open.card && open.on === 'true' && open.undo && open.canvases === 1, open);

    // ── painting ──
    const cam0 = await pg.evaluate(() => JSON.stringify(tableView.camera()));
    await drag([[2.5, 2.5], [8.5, 2.5]]);
    const wall = await pg.evaluate(async () => ({ row: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(x => T(x, 2)).join(), cam: JSON.stringify(tableView.camera()), kept: (await keptMap()).things === tableView.map().things, drawn: tableView.built().wall?.length, undo: rail('Undo').disabled }));
    check('dragging puts down a run of walls, saves it, and leaves the camera alone', wall.row === ',' + Array(7).fill('wall').join() + ',' && wall.cam === cam0 && wall.kept && wall.drawn === 7 && !wall.undo, wall);
    { const was = await pg.evaluate(() => tableView.ground()); let mid; await drag([[12.5, 2.5], [15.5, 2.5]], { before: async () => { await still(); mid = await pg.evaluate(() => [tableView.ground(), tableView.built().wall.length]); } }); check('the ground waits for the end of a stroke of walls, then gets their shadow', mid[0] === was && mid[1] === 11 && was !== await pg.evaluate(() => tableView.ground()), mid[1]); await pg.evaluate(() => rail('Undo').click()); }
    await pick('Door'); await drag([[5.5, 2.5]]); await pick('Locked door'); await drag([[7.5, 2.5]]);
    await pg.evaluate(() => press($$('.bld-seg')[1], 'Thin, on the lines')); await pick('Stone'); await drag([[3.3, 5.1], [8, 5], [8, 9]]); await pick('Door'); await drag([[5.5, 5.02]]);
    const lines = await pg.evaluate(() => { const m = tableView.map(), p = tableView.built(); return { top: m.tops.split('/')[5], side: m.sides.split('/').map(r => r[8]).join(''), door: T(5, 2), locked: T(7, 2), frames: p.frame.length, leaves: [p.leaf.length, p.lockedLeaf.length] }; });
    check('doors go into walls, and thin walls and doors along the lines', lines.top.startsWith('...wwdww.') && lines.side.startsWith('.....wwww.') && lines.door === 'door' && lines.locked === 'locked' && lines.frames === 3 && lines.leaves.join() === '2,1', lines);
    await pg.evaluate(() => press($('.bld-seg'), 'Ground')); await pick('Water'); await pg.evaluate(() => press($$('.bld-seg')[1], 'Three by three')); const g0 = await pg.evaluate(() => tableView.ground()); await drag([[11.5, 11.5], [14.5, 11.5]]);
    const water = await pg.evaluate(() => { let n = 0; for (let x = 0; x < 22; x++) for (let z = 0; z < 16; z++) if (F(x, z) === 'water') n++; return n; });
    check('ground is painted, three squares wide', water === 18 && g0 !== await pg.evaluate(() => tableView.ground()), water);
    await pick('Rub out'); await drag([[11.5, 10.5], [15.5, 10.5]]); check('rubbing out takes the ground away again', await pg.evaluate(() => F(12, 10) === '' && F(12, 9) === '') );
    await pg.evaluate(() => tableView.look({ flat: false, yaw: .5, pitch: .8, dist: 24 })); await still(); await shot('build-1');

    // ── undo ──
    const undo = await pg.evaluate(async () => { const steps = []; for (let i = 0; i < 20 && !rail('Undo').disabled; i++) { rail('Undo').click(); steps.push(1); } const m = tableView.map(); await until(async () => !(await keptMap()).things); return { n: steps.length, empty: [m.floor, m.things, m.tops, m.sides].join('') === '', kept: (await keptMap()).things, name: m.name }; });
    check('Undo takes back one stroke at a time, all the way', undo.n === 7 && undo.empty && undo.kept === '' && undo.name === 'Grass', undo);

    // ── strokes that go wrong ──
    await pg.evaluate(() => { press($('.bld-seg'), 'Walls'); press($$('.bld-seg')[1], 'Thick blocks'); tableView.look({ flat: true, dist: 26, x: 0, z: 0 }); }); await pick('Door'); await drag([[4.5, 12.5]]);
    check('a door opened in play does not use up Undo in Build', await pg.evaluate(async () => { rail('Build').click(); const m = tableView.map(); tableView.putMap(m.id, pressDoor(m, { layer: 'things', x: 4, z: 12 }), false); renderApp(); rail('Build').click(); const ok = T(4, 12) === 'doorOpen' && !rail('Undo').disabled; rail('Undo').click(); await still(); return ok && T(4, 12) === ''; }));
    await pick('Stone'); { const a = await pt(12.5, 13.5), d = await pg.evaluate(() => { const r = $('.tbl-drawer').getBoundingClientRect(); return { x: r.left + 60, y: r.bottom - 40 }; }); await pg.evaluate(() => tableView.look({ x: -9 })); await still(); const s = await pt(12.5, 13.5); await pg.mouse.move(s.x, s.y); await pg.mouse.down(); await pg.mouse.move(d.x, d.y, { steps: 2 }); await pg.mouse.up(); await still(); }
    check('a stroke stops at the drawer', await pg.evaluate(() => { const n = tableView.map().things.replace(/[./]/g, '').length; rail('Undo').click(); return n >= 1 && n < 9; }), await pg.evaluate(() => tableView.map().things));
    await pg.evaluate(() => { tableView.look({ flat: true, dist: 26, x: 0 }); press($('.bld-seg'), 'Walls'); press($$('.bld-seg')[1], 'Thick blocks'); }); await pick('Stone'); await still();
    await drag([[2.5, 8.5], [6.5, 8.5], [9.5, 8.5]], { before: () => pg.evaluate(async () => { const m = tableView.map(); await tableStore.save('local', 'c1', 'maps', m.id, { ...(await keptMap()), name: 'Renamed' }); renderApp(); }) });
    check('a redraw and news from elsewhere in the middle of a stroke lose nothing', await pg.evaluate(() => [2, 5, 9].every(x => T(x, 8) === 'wall')));
    await drag([[2.5, 12.5], [6.5, 12.5]], { before: () => pg.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }))) });
    check('a stroke the browser breaks off leaves nothing behind', await pg.evaluate(async () => T(3, 12) === '' && !(await keptMap()).things.split('/')[12].includes('w')));
    await drag([[5.5, 5.5], [8.5, 7.5]], { button: 'right' }); const slid = await pg.evaluate(() => ({ cam: tableView.camera(), t: T(5, 5) })); check('right-drag slides the map and paints nothing', slid.t === '' && (slid.cam.x !== 0 || slid.cam.z !== 0), slid);
    const other = await pg.evaluate(async () => { const id = tableView.map().id; showCampaign('c1', 'initiative'); showCampaign('c1', 'table'); await until(() => tableView.map().id === id); return !rail('Undo').disabled; }); check('undo is still there after a look at another tab', other);

    // ── thin walls, seen from an angle ──
    await pg.evaluate(async () => { tile; fillTableMap('empty'); press($('.bld-seg'), 'Walls'); press($$('.bld-seg')[1], 'Thin, on the lines'); tableView.look({ flat: false, yaw: 0, pitch: .6, dist: 22, x: 0, z: 0 }); await still(); });
    await pick('Brick'); await drag([[5.5, 8.5], [7, 8.58], [8.5, 8.41], [10, 8.6], [11.5, 8.45]]);
    const straight = await pg.evaluate(() => { const m = tableView.map(); return { tops: m.tops.split('/').map((r, z) => r.includes('B') ? z + ':' + r.match(/B+/)[0].length : '').filter(Boolean), sides: m.sides }; });
    check('a hand that wobbles still draws one straight wall', straight.tops.length === 1 && +straight.tops[0].split(':')[1] >= 6 && straight.sides === '', straight);
    const z0 = +straight.tops[0].split(':')[0]; await pick('Door'); await drag([[8.5, z0, .8]]);
    const face = await pg.evaluate(z => { const rows = tableView.map().tops.split('/'); return { row: rows[z], other: rows.filter((r, i) => i !== z && /[^.]/.test(r)).length, sides: tableView.map().sides }; }, z0);
    check('pressing the face of a thin wall puts the door in that wall, not behind it', face.row[8] === 'd' && !face.other && face.sides === '', face);
    await pick('Rub out'); await drag([[6.5, z0, .8]]); check('so does rubbing out', await pg.evaluate(z => tableView.map().tops.split('/')[z][6] === '.', z0)); await shot('thin');
    await pg.evaluate(() => press($('.bld-seg'), 'Home, tavern')); await pick('Bookshelf'); await drag([[4.5, 4.5]]); await drag([[4.5, 4.5, .6]]);
    check('pressing furniture again turns it', await pg.evaluate(() => facing(tableView.map(), 4, 4) === 1 && tableView.map().things.replace(/[./]/g, '') === 's'));
    const all = await pg.evaluate(async () => { const ids = Object.values(BUILD_THINGS), lines = Object.values(BUILD_LINES), m = tableView.map(), rows = Array.from({ length: 16 }, (_, z) => (z < 11 ? ids.slice(z * 11, z * 11 + 11).join('.') : '').padEnd(22, '.').slice(0, 22)); tableView.putMap(m.id, { ...m, things: rows.join('/'), tops: Array(12).fill('').concat([lines.join('')]).join('/') }); tableView.look({ pitch: 1, dist: 24 }); await still(); const drawn = tableView.built(), fitted = /^(door|locked|gate)/; return [...Object.keys(BUILD_THINGS).filter(k => !fitted.test(k)), 'frame', 'leaf', 'lockedLeaf', 'gateFrame', 'gateBars', 'gateUp', ...['wall', 'brickWall', 'timberWall', 'plankWall', 'hedge', 'fence', 'bars'].map(k => 'thin-' + k)].filter(k => !drawn[k]); });
    check('every kind of wall, door and thing can be drawn', !all.length, all); await shot('everything');

    // ── pages, rugs and rows ──
    const pages = await pg.evaluate(async () => { const out = {}; for (const b of [...$('.bld-pages').children].map(x => x.textContent)) { press($('.bld-seg'), b); await still(); out[b] = [$$('.bld-tile').length, $$('.bld-tile').filter(t => !t.querySelector('img') && !/Rub out|Clear/.test(t.textContent)).map(t => t.textContent).join(), new Set($$('.bld-tile img').map(i => i.src)).size]; } const shown = new Set(Object.values(BUILD_PAGES).flatMap(p => Object.keys(p.tiles || {}))), walls = new Set(Object.values(BUILD_WALLS).flat()); return { out, unreachable: [...Object.keys(BUILD_THINGS), ...Object.keys(BUILD_RUGS)].filter(k => !shown.has(k) && !walls.has(k) && !/Open$/.test(k)) }; });
    check('every page has a different picture on every button, and everything has a button', Object.values(pages.out).every(([n, none, pics]) => n > 1 && !none && pics === n - 1) && !pages.unreachable.length, pages);
    await pg.evaluate(async () => { fillTableMap('empty'); tableView.look({ flat: true, dist: 26, x: 0, z: 0, yaw: 0 }); press($('.bld-seg'), 'Rugs'); press($$('.bld-seg')[1], 'One square'); await still(); }); await pick('Blue rug'); const bare = await pg.evaluate(() => tableView.ground()); await drag([[4.5, 4.5], [8.5, 4.5]]);
    const rug = await pg.evaluate(async () => ({ kept: (await keptMap()).rugs.split('/')[4], on: tableView.ground() })); check('a rug is painted and saved', rug.kept.startsWith('....bbbbb.') && rug.on !== bare, rug.kept);
    await pg.evaluate(() => press($('.bld-seg'), 'Temple')); await pick('Altar'); await drag([[6.5, 1.5]]); await pick('Pew'); await drag([[4.5, 4.5], [8.5, 4.5]]);
    const pews = await pg.evaluate(() => { const b = tableView.built(); return { n: b.pew.length, ends: [b.pewEnd.length, b.pewEndRight.length], turn: new Set(b.pew.map(p => p.turn)).size === 1 && Math.abs(b.pew[0].turn - Math.PI) < .01, rug: rugAt(tableView.map(), 6, 4) }; }); check('pews on a rug join into one row, closed at both ends, looking at the altar', pews.n === 5 && pews.ends.join() === '1,1' && pews.turn && pews.rug === 'rugBlue', pews);
    await drag([[6.5, 4.5]]); check('pressing the row turns all of it', await pg.evaluate(() => tableView.built().pew.every(p => p.turn === 0))); await shot('pews');
    await pg.evaluate(() => { for (let i = 0; i < 2; i++) rail('Undo').click(); }); check('undo takes the row back and leaves the rug', await pg.evaluate(() => T(6, 4) === '' && rugAt(tableView.map(), 6, 4) === 'rugBlue'));

    // ── only the changed squares are painted and sent to the graphics card: the screen must show the same as painting it all ──
    const same = await pg.evaluate(async () => {
      const id = tableView.map().id, rows = f => Array.from({ length: 16 }, (_, z) => Array.from({ length: 22 }, (_, x) => f(x, z)).join('')).join('/');
      tableView.putMap(id, { ...tableView.map(), floor: rows((x, z) => 'gpwsutnoc.'[((x / 5 | 0) + (z / 4 | 0) * 3) % 10]), rugs: '', things: rows((x, z) => x % 7 === 3 && z % 5 === 2 ? 'h' : '.') });
      tableView.look({ flat: true, dist: 20, x: 0, z: 0, yaw: 0 }); await still(); const start = tableView.picture();
      for (const [what, x, z] of [['water', 6.5, 7.5], ['path', 7.5, 7.5], ['rugBlue', 3.5, 5.5], ['rugBlue', 5.5, 5.5], ['rugBlue', 4.5, 5.5], ['lampPost', 11.5, 9.5], ['lava', 13.5, 8.5], ['line', 8, 11], ['rub', 3.5, 5.5], ['rub', 11.5, 9.5]]) { const now = tableView.map(), s = startStroke(now, { what }, { x, z }); tableView.putMap(id, brush(now, s, { x, z }, { x, z })); tableView.picture(); }
      const parts = tableView.picture(); tableView.forget(); tableView.refresh(); tableView.look({ flat: true, dist: 20, x: 0, z: 0, yaw: 0 }); await still();
      const dots = async d => { const i = new Image(); i.src = d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }, far = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 24) n++; return n; };
      const [a, b, c] = [await dots(start), await dots(parts), await dots(tableView.picture())]; return { off: far(b, c), moved: far(a, c) };
    });
    check('painting a few squares shows the same as painting the whole map again', same.moved > 10000 && same.off < 400, same);

    // ── walls stop people; doors ──
    await pg.evaluate(async () => { _tblSide = ''; tableView.putMap(tableView.map().id, { ...tableView.map(), floor: '', things: '', tops: '', sides: Array(16).fill('...........w').join('/') }); tableView.placeAll(); await until(() => tableView.pieces().length === 6); const c = getInitiative(); c.currentIndex = at(db.characters.pc1.name); tableView.select(c.combatants[c.currentIndex].id); tableView.look({ flat: false, yaw: 0, pitch: .9, dist: 26, x: 0, z: 0 }); await still(); });
    const stop = await pg.evaluate(() => { const p = P('pc-pc1'), r = [...tableView.reach()].map(k => +k.split(',')[0]); return { x: p.x, max: Math.max(...r), n: r.length }; });
    check('a thin wall limits the lit squares', stop.x < 11 && stop.n > 1 && stop.max <= 10, stop);
    const z = await pg.evaluate(async () => { const m = tableView.map(), p = P('pc-pc1'), rows = m.sides.split('/'); rows[p.z] = rows[p.z].slice(0, 11) + 'l' + rows[p.z].slice(12); tableView.putMap(m.id, { ...m, sides: rows.join('/') }); await still(); return p.z; });
    await pg.evaluate(() => tableView.look({ yaw: .9 })); await still();
    const doorAt = await pt(11, z + .5, .7); await pg.mouse.move(doorAt.x, doorAt.y); await still(); const tag = await pg.evaluate(() => $('.tbl-tag').textContent); await shot('door-closed');
    await pg.mouse.click(doorAt.x, doorAt.y); await still();
    const opened = await pg.evaluate(async z => { const at = { layer: 'sides', x: 11, z }; await until(async () => doorState(await keptMap(), at)?.open); return { s: doorState(await keptMap(), at), max: Math.max(...[...tableView.reach()].map(k => +k.split(',')[0])), undoB: 0, x: P('pc-pc1').x }; }, z); await shot('door-open');
    check('the GM can open a locked door by pressing it, and people can then walk through', /Locked/.test(tag) && opened.s?.open && opened.s.locked && opened.max > 10 && opened.x === stop.x, { tag, opened });
    const top = await pg.evaluate(async () => { const m = tableView.map(), p = P('pc-pc1'), rows = Array(16).fill('.'.repeat(22)); rows[p.z] = '.'.repeat(p.x) + 'b' + '.'.repeat(21 - p.x); tableView.putMap(m.id, { ...m, things: rows.join('/') }); await still(); return tableView.heightOf('pc-pc1'); });
    check('someone on a table stands on it, not in it', top > .5, top);

    // ── ready-made ──
    await pg.evaluate(async () => { rail('Build').click(); press($('.bld-seg'), 'Ready-made'); await until(() => $('.bld-tiles.two img')); tableView.look({ yaw: .35, pitch: .9, dist: 27 }); await still(); });
    for (const [t, n] of [['Forest', 'forest'], ['Tavern', 'tavern'], ['Random dungeon', 'dungeon']]) {
      await pick(t); await still(); await shot('ready-' + n);
      const r = await pg.evaluate(() => ({ ground: tableView.map().ground, things: tableView.map().things.replace(/[./]/g, '').length, size: [tableView.map().w, tableView.map().h].join(), undo: !rail('Undo').disabled, under: [...tableView.stands()].filter(k => ['tree', 'rock', 'pillar', 'shelf'].includes(T(...k.split(',').map(Number)))) })); check(`${t} fills the map, can be undone, and drops nothing on anyone`, r.things > 20 && r.size === '22,16' && r.undo && !r.under.length, r);
    }
    const again = await pg.evaluate(async () => { let n = 0; Math.random = () => (++n * .377) % 1; const a = tableView.map().things; tile('Random dungeon').click(); const b = tableView.map().things; rail('Undo').click(); const c = tableView.map().things; tile('Clear everything').click(); return [a !== b, c === a, tableView.map().things === '']; }); check('another dungeon each time; undo brings the last one back; everything can be cleared', again.every(Boolean), again);
    const news = await pg.evaluate(async () => { rail('Maps').click(); press($('.tbl-maps'), 'Random dungeon'); await until(() => tableView.map().w === 30); await still(); tableView.placeAll(); await until(() => tableView.pieces().length === 6); const m = tableView.map(), solid = mapBlocked(m); return { name: m.name, inRooms: tableView.pieces().every(p => !solid.has(p.x + ',' + p.z)) }; });
    check('a new dungeon from the Maps list; the party is put down inside the rooms', news.name === 'Dungeon' && news.inRooms, news); await pg.evaluate(() => { _tblSide = ''; renderApp(); tableView.look({ dist: 28 }); }); await still(); await shot('dungeon-party');
    const small = await pg.evaluate(async () => { rail('Maps').click(); said.length = 0; const e = $('#tbl-w'); e.value = '12'; e.dispatchEvent(new Event('change', { bubbles: true })); await until(() => tableView.map().w === 12); const told = said.some(s => /no longer fits/.test(s)); rail('Build').click(); rail('Undo').click(); return { told, w: tableView.map().w, wide: tableView.map().things.split('/')[0].length }; });
    check('making a built map smaller says so, and Undo brings it all back', small.told && small.w === 30 && small.wide === 30, small);

    // ── cost ──
    const mem = await pg.evaluate(async () => { rail('Build').click(); if (!$('.tbl-build')) rail('Build').click(); press($('.bld-seg'), 'Ready-made'); const fill = async () => { tile('Forest').click(); await still(); tile('Random dungeon').click(); await still(); }; await fill(); await fill(); const a = tableView.memory(); for (let i = 0; i < 4; i++) await fill(); const b = tableView.memory(), f = tableView.framesDrawn; await new Promise(r => setTimeout(r, 400)); return { a, b, idle: tableView.framesDrawn - f }; });
    check('filling a map again and again keeps memory steady, and nothing is drawn while idle', mem.a.geometries === mem.b.geometries && mem.a.textures === mem.b.textures && mem.idle === 0, mem);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); }
  end();
})().catch(e => { console.error('CRASH', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
