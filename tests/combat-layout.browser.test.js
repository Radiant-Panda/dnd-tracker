// The redesigned combat screen: turn order, side panel, undo, and what players may see.
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail))); };
(async () => {
  const b = await launch();
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 950 }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await openApp(pg); await installSample(pg);
    await pg.evaluate(() => {
      document.getElementById('auth-gate').style.display = 'none'; ['app-header', 'app'].forEach(i => { document.getElementById(i).style.display = ''; });
      window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)];
      window.fight = () => { sample.build(); IS_PLAYER_VIEW = false; _reqList = []; closeModal(); currentCampaignId = 'c1'; _combatSel = null; showCampaign('c1', 'initiative'); return getInitiative(); };
      window.at = name => getInitiative().combatants.findIndex(c => c.name === name);
      window.cb = name => getInitiative().combatants[at(name)];
      window.row = name => $$('.initiative-row')[at(name)];
      window.panel = () => $('.cbt-panel');
      window.type = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      window.press = (root, text) => [...root.querySelectorAll('button')].find(x => x.textContent.trim() === text).click();
    });

    const top = await pg.evaluate(() => { const i = fight(); return { name: $('.cbt-name').textContent, round: $('.cbt-round').textContent, next: $('.cbt-next').textContent, rows: $$('.initiative-row').length, all: i.combatants.length, sel: panel().querySelector('.cbt-panel-name').textContent, tools: $('.cbt-top').textContent }; });
    check('the top shows whose turn it is, the round and who is next', top.name === 'Fern' && /2/.test(top.round) && /Moss/.test(top.next), top);
    check('everyone is in the turn order, and the panel starts on the current turn', top.rows === top.all && top.sel === 'Fern', top);
    check('the fight tools are at the top', ['Next turn', 'Area damage', 'Find a monster', 'Add combatant', 'Add the party', 'Sort by initiative', 'Auto-apply', 'See what players see', 'End combat'].every(x => top.tools.includes(x)), top.tools);

    const sel = await pg.evaluate(() => {
      fight(); const r = {}; row('Dire Wolf').querySelector('.init-pick').click(); r.wolf = $('.cbt-panel-name').textContent; r.marked = row('Dire Wolf').classList.contains('sel');
      removeCombatant(at('Dire Wolf')); r.removed = $('.cbt-panel-name').textContent;
      selectCombatant(at('Dragon')); nextTurn(); r.next = $('.cbt-panel-name').textContent === $('.cbt-name').textContent; r.saved = JSON.stringify(db).includes('_combatSel'); return r;
    });
    check('pressing a name opens it in the side panel', sel.wolf === 'Dire Wolf' && sel.marked, sel);
    check('removing the open creature goes back to the current turn', sel.removed === 'Fern', sel);
    check('Next turn opens whoever is up', sel.next && !sel.saved, sel);

    const hp = await pg.evaluate(() => {
      const i = fight(), r = {}, fern = db.characters.pc1, state = () => [fern.combat.currentHP, fern.combat.tempHP, fern.deathSaves.failures].join(), minus = () => row('Fern').querySelector('.hp-step-down').click(), plus = () => row('Fern').querySelector('.hp-step-up').click();
      fern.combat.tempHP = 1; fern.deathSaves = { successes: 0, failures: 0 }; renderApp(); const logs = i.log.length; minus(); minus(); minus(); r.temp = state(); r.lines = getInitiative().log.length - logs; r.text = getInitiative().log.at(-1).text;
      $('.req-last .req-undo').click(); r.undone = state();
      fern.combat.tempHP = 0; fern.combat.currentHP = 1; renderApp(); minus(); minus(); r.zero = state(); plus(); r.up = state(); fern.combat.currentHP = 40; renderApp(); plus(); r.max = state();
      const h = row('Dire Wolf').querySelector('.hp-input'); type(h, ''); r.empty = cb('Dire Wolf').hp; type(row('Dire Wolf').querySelector('.hp-input'), '999'); r.big = cb('Dire Wolf').hp; return r;
    });
    check('− takes temporary HP first, and quick presses make one log line', hp.temp === '29,0,0' && hp.lines === 1 && /31→29/.test(hp.text), hp);
    check('one Undo takes the whole run back', hp.undone === '31,1,0', hp);
    check('− stops at 0 without a failed death save, + stops at the maximum', hp.zero === '0,0,0' && hp.up === '1,0,0' && hp.max === '40,0,0', hp);
    check('emptying an HP box changes nothing, and too much becomes the maximum', hp.empty === 22 && hp.big === 22, hp);

    const pan = await pg.evaluate(() => {
      fight(); const r = {}, amount = v => { $('#cb-amount').value = v; $('#cb-amount').dispatchEvent(new Event('input', { bubbles: true })); };
      selectCombatant(at('Dire Wolf')); amount('5'); press(panel(), 'Damage'); r.dmg = cb('Dire Wolf').hp; r.cleared = $('#cb-amount').value; amount('2'); press(panel(), 'Heal'); r.heal = cb('Dire Wolf').hp;
      r.links = $$('#combat-log-entries .req-undo').length; $('.req-last .req-undo').click(); r.one = cb('Dire Wolf').hp; $('.req-last .req-undo').click(); r.two = cb('Dire Wolf').hp;
      press(panel(), 'Damage'); r.none = [cb('Dire Wolf').hp, document.activeElement.id].join();
      type($('#cb-max'), '30'); type($('#cb-ac'), '16'); type($('#cb-temp'), '4'); r.stats = [cb('Dire Wolf').maxHP, cb('Dire Wolf').ac, cb('Dire Wolf').tempHP].join(); type($('#cb-max'), ''); r.blank = cb('Dire Wolf').maxHP;
      type($('#cb-notes'), 'Limping'); r.note = cb('Dire Wolf').notes; renderApp(); r.noteRow = row('Dire Wolf').textContent.includes('Limping');
      selectCombatant(at('Fern')); type($('#cb-max'), '44'); type($('#cb-ac'), '17'); r.sheet = [db.characters.pc1.combat.maxHP, db.characters.pc1.combat.ac].join();
      selectCombatant(at('Moss')); r.own = $('#cb-max').disabled && $('#cb-ac').disabled; return r;
    });
    check('the panel deals damage and heals', pan.dmg === 17 && pan.cleared === '' && pan.heal === 19, pan);
    check('only the newest change to a creature can be undone, then the one before', pan.links === 1 && pan.one === 17 && pan.two === 22, pan);
    check('with no amount nothing happens and the box is ready', pan.none === '22,cb-amount', pan);
    check('maximum, armor, temporary HP and notes are typed in the panel', pan.stats === '30,16,4' && pan.blank === 30 && pan.note === 'Limping' && pan.noteRow, pan);
    check('a character\'s maximum and armor reach the sheet; a companion\'s are worked out', pan.sheet === '44,17' && pan.own, pan);

    const area = await pg.evaluate(() => {
      fight(); const r = {}, bo = db.characters.pc3; addAllPcsToInitiative(); bo.combat.currentHP = 0; bo.deathSaves = { successes: 0, failures: 1 }; renderApp();
      const now = () => JSON.stringify([getInitiative().combatants.map(c => [c.name, c.hp, c.tempHP]), bo.deathSaves]); r.before = now(); openAoeDamageModal(); $('#aoe-dmg').value = '3'; applyAoeDamage(); closeModal(); r.hit = now(); r.fails = bo.deathSaves.failures;
      $('.req-last .req-undo').click(); r.after = now(); return r;
    });
    check('one Undo takes back a whole area hit, death saves included', area.hit !== area.before && area.fails === 2 && JSON.stringify(JSON.parse(area.after)[1]) === JSON.stringify(JSON.parse(area.before)[1]) && JSON.parse(area.before)[0].filter(x => x[0] !== 'Moss').every(x => JSON.stringify(JSON.parse(area.after)[0]).includes(JSON.stringify(x))), area);

    const mon = await pg.evaluate(() => {
      fight(); const r = {}, rnd = Math.random; selectCombatant(at('Dragon'));
      const rowOf = n => $$('.cbt-panel .action-row').find(x => x.querySelector('b').textContent.startsWith(n)), res = n => rowOf(n).querySelector('.action-result').textContent;
      Math.random = () => 0.5; press(rowOf('Rend'), 'Hit'); press(rowOf('Rend'), 'Damage'); r.both = res('Rend');            // 11 + 11; 5+5+6 and 4+4
      renderApp(); r.stays = res('Rend') === r.both;
      Math.random = () => 0.999; press(rowOf('Rend'), 'Hit'); r.fresh = !/Damage/.test(res('Rend')); press(rowOf('Rend'), 'Damage'); r.crit = res('Rend');   // 4d8 + 6 and 4d6
      Math.random = () => 0.5; press(rowOf('Poison Breath'), 'Damage'); r.breath = res('Poison Breath'); r.save = rowOf('Poison Breath').textContent;       // 16 × 4
      rowOf('Poison Breath').querySelector('.action-quick-btn').click(); r.reads = $('.action-popover')?.textContent; rowOf('Poison Breath').querySelector('.action-quick-btn').click(); r.folds = !$('.action-popover');
      selectCombatant(at('Dead Rat')); press(rowOf('Bite'), 'Damage'); r.flat = res('Bite');
      Math.random = rnd; nextTurn(); selectCombatant(at('Dragon')); r.cleared = !res('Rend'); return r;
    });
    check('a monster rolls all of its damage and keeps the attack roll in view', /To hit 22/.test(mon.both) && /Damage 24/.test(mon.both) && /16 slashing/.test(mon.both) && /8 poison/.test(mon.both) && mon.stays && mon.fresh, mon);
    check('a monster critical doubles the dice', /Critical/.test(mon.crit) && /Damage 62/.test(mon.crit), mon.crit);
    check('a breath shows its save and half damage; a flat 1 can be rolled', /Damage 64/.test(mon.breath) && /half: 32/.test(mon.breath) && /Constitution save DC 18/.test(mon.save) && /Damage 1/.test(mon.flat), mon);
    check('an action unfolds to plain wording, and rolls clear on the next turn', /^Constitution save, DC 18/.test(mon.reads) && mon.folds && mon.cleared, mon);

    const conc = await pg.evaluate(() => { const r = {}, spell = () => db.characters.pc1.activeConcentration; fight(); db.characters.pc1.activeConcentration = { spellName: 'Moonbeam', castLevel: 2 }; cb('Fern')._concCheck = { dc: 10, spell: 'Moonbeam' }; renderApp(); press($('.conc-warning'), 'Kept it'); r.kept = !!spell() && !cb('Fern')._concCheck; cb('Fern')._concCheck = { dc: 10, spell: 'Moonbeam' }; renderApp(); press($('.conc-warning'), 'Lost it'); r.lost = !spell() && !cb('Fern')._concCheck; return r; });
    check('a concentration check is answered with Kept it or Lost it', conc.kept && conc.lost, conc);

    const act = await pg.evaluate(() => {
      fight(); const r = {}, said = []; window.showToast = t => said.push(t); db.characters.pc1.attacks[0].name = '<img src=x onerror="window.pwned=1">'; selectCombatant(at('Fern')); r.safe = !panel().querySelector('.cbt-attack img'); r.rows = $$('.cbt-attack').length;
      press($('.cbt-attack'), 'Hit'); press($('.cbt-attack'), 'Damage'); r.said = $('.cbt-attack .action-result').textContent; selectCombatant(at('Dragon')); r.actions = $$('.cbt-panel .action-quick-btn').length; toggleStatBlock(at('Dragon')); r.block = !!$('.stat-block-panel.open'); renderApp(); r.stays = !!$('.stat-block-panel.open'); return r;
    });
    check('characters roll their own attacks from the panel, safely', act.safe && act.rows === 2 && /To hit \d+.*Damage \d+/s.test(act.said), act);
    check('creatures have their actions and full stat block', act.actions > 3 && act.block && act.stays, act);

    // A request that arrives while the GM is typing
    await pg.evaluate(() => { fight(); selectCombatant(at('Dire Wolf')); }); await pg.click('#cb-amount'); await pg.keyboard.type('12'); await pg.evaluate(() => renderApp()); await pg.keyboard.type('3');
    check('typing survives the screen being redrawn', await pg.evaluate(() => $('#cb-amount').value) === '123');
    await pg.evaluate(() => $('.hp-input').focus()); await pg.keyboard.down('Control'); await pg.keyboard.press('a'); await pg.keyboard.up('Control'); await pg.keyboard.type('1'); await pg.evaluate(() => renderApp()); await pg.keyboard.type('4'); await pg.keyboard.press('Enter');
    check('so does a half-typed HP number', await pg.evaluate(() => cb('Dire Wolf').hp) === 14, await pg.evaluate(() => cb('Dire Wolf').hp));
    await pg.evaluate(() => { fight(); scrollTo(0, 0); }); const m = await (await pg.$('.initiative-row .hp-step-down')).boundingBox(); await pg.mouse.move(m.x + 9, m.y + 9); await pg.mouse.down(); await wait(1000); await pg.mouse.up(); await wait(60);
    const held = await pg.evaluate(() => cb('Dire Wolf').hp); await wait(300);
    check('holding − keeps going on that row, and letting go stops it', held < 20 && held > 8 && held === await pg.evaluate(() => cb('Dire Wolf').hp), held);

    const secret = await pg.evaluate(() => {
      const look = () => { const t = $('#app').innerHTML, r = row('Dragon'); return { leaks: ['Hungry', 'stat-block', 'leg-pip', 'Resistances', '90', '200', 'hp-step', 'init-pick', 'combat-log', 'cb-amount', 'Kept it'].filter(x => (x === '90' || x === '200' ? r.textContent + r.innerHTML.replace(/<svg.*?<\/svg>/gs, '') : t).includes(x)), mood: r.textContent.includes('Bloodied') && !r.querySelector('.init-ac') && !row('Dire Wolf').querySelector('.init-ac') && !!row('Fern').querySelector('.init-ac') && !!row('Moss').querySelector('.init-ac'), pcs: /31\s*\/\s*40/.test(row('Fern').textContent) }; };
      fight(); const before = JSON.stringify(db); toggleCombatPreview(); const pre = look(); pre.back = $('.cbt-top').textContent.includes('Back to GM view'); pre.same = JSON.stringify(db) === before; pre.notPlayer = !IS_PLAYER_VIEW; toggleCombatPreview(); pre.returned = !!$('.cbt-panel');
      nextTurn(); while (getInitiative().combatants[getInitiative().currentIndex].name !== 'Dragon') nextTurn(); toggleCombatPreview(); pre.topHides = !/90|200/.test($('.cbt-top').textContent) && !$('.cbt-top .leg-pip'); toggleCombatPreview();
      fight(); IS_PLAYER_VIEW = true; _pvCharId = 'pc1'; renderApp(); const real = look(); real.send = !!$('.req-bar button'); IS_PLAYER_VIEW = false; return { pre, real };
    });
    check('See what players see hides every secret and changes nothing', !secret.pre.leaks.length && secret.pre.mood && secret.pre.pcs && secret.pre.back && secret.pre.same && secret.pre.notPlayer && secret.pre.returned && secret.pre.topHides, secret.pre);
    check('players get the same safe view, with their send button', !secret.real.leaks.length && secret.real.mood && secret.real.pcs && secret.real.send, secret.real);

    const over = [];
    for (const w of [1920, 1200, 1000, 390]) { await pg.setViewport({ width: w, height: 900 }); over.push(...await pg.evaluate(w => { const out = []; fight(); cb('Dire Wolf').name = 'Bartholomew-Ignatius the Extraordinarily Long-Named Wolf'; cb('Dragon').conditions = ['Blinded', 'Charmed', 'Deafened', 'Frightened', 'Restrained'];
      getInitiative().combatants.forEach((c, i) => { selectCombatant(i); toggleStatBlock(i); const x = document.documentElement.scrollWidth - innerWidth; if (x > 1) out.push(`${w}: ${x}px with ${c.name}, ${$$('#app *').filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map(e => e.className).join(' / ')}`); }); return out; }, w)); }
    check('nothing sticks out sideways at any width', !over.length, over);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); }
  console.log(`\n${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
