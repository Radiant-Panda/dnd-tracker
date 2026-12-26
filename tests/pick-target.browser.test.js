// Picking who a damage roll hit: the GM's list under the roll, and a player's "Send to GM".
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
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
      window.fight = () => { sample.build(); IS_PLAYER_VIEW = false; _reqList = []; _actionRolls = {}; closeModal(); currentCampaignId = 'c1'; _combatSel = null; showCampaign('c1', 'initiative'); return getInitiative(); };
      window.at = name => getInitiative().combatants.findIndex(c => c.name === name);
      window.cb = name => getInitiative().combatants[at(name)];
      window.press = (root, text) => [...root.querySelectorAll('button')].find(x => x.textContent.trim().startsWith(text)).click();
      window.rowOf = name => $$('.cbt-panel .action-row').find(x => x.querySelector('b').textContent.startsWith(name));
      window.pick = (r, name) => [...rowOf(r).querySelectorAll('.roll-target')].find(x => x.querySelector('.roll-target-name').textContent === name);
      window.tick = (r, name) => pick(r, name).querySelector('input[type=checkbox]').click();
      window.box = (r, name) => pick(r, name).querySelector('input[type=number]');
      window.type = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      window.apply = r => rowOf(r).querySelector('.roll-apply');
      window.dragon = () => { fight(); Math.random = () => 0.5; selectCombatant(at('Dragon')); };
    });

    const one = await pg.evaluate(() => {
      dragon(); const r = {}; r.before = !rowOf('Rend').querySelector('.roll-targets'); press(rowOf('Rend'), 'Damage');   // 16 slashing + 8 poison
      r.names = [...rowOf('Rend').querySelectorAll('.roll-target-name')].map(x => x.textContent); r.ac = pick('Rend', 'Dire Wolf').textContent; r.off = apply('Rend').disabled; r.noSave = !/Saved/.test(rowOf('Rend').querySelector('.roll-targets').textContent);
      tick('Rend', 'Dire Wolf'); cb('Dire Wolf').hp = cb('Dire Wolf').maxHP = 60; r.label = apply('Rend').textContent; const logs = getInitiative().log.length; r.clean = JSON.stringify(db).includes('"pick"');
      apply('Rend').click(); r.hp = cb('Dire Wolf').hp; r.lines = getInitiative().log.length - logs; r.log = getInitiative().log.at(-1).text; r.done = rowOf('Rend').querySelector('.action-result').textContent; r.gone = !apply('Rend');
      $('.req-last .req-undo').click(); r.undone = cb('Dire Wolf').hp; r.back = !!apply('Rend') && pick('Rend', 'Dire Wolf').querySelector('input').checked; return r;
    });
    check('targets appear only after a damage roll, with their AC and nothing ticked', one.before && one.names.includes('Fern') && one.names.includes('Dire Wolf') && /AC 14/.test(one.ac) && one.off && one.noSave, one);
    check('defeated creatures are left out', !one.names.includes('Dead Rat'), one.names);
    check('Apply deals the rolled damage in one log line', one.label === 'Apply 24 damage' && one.hp === 36 && one.lines === 1 && /^Dragon \(Rend\): Dire Wolf takes 24 slashing \+ poison/.test(one.log), one);
    check('applied damage cannot be applied twice', one.gone && /Applied: Dire Wolf 24/.test(one.done), one);
    check('Undo takes it back and opens the choice again', one.undone === 60 && one.back && !one.clean, one);

    const many = await pg.evaluate(() => {
      dragon(); const r = {}; cb('Dire Wolf').hp = cb('Dire Wolf').maxHP = 200; press(rowOf('Poison Breath'), 'Damage');
      const total = _actionRolls[Object.keys(_actionRolls)[0]].damage.total; r.total = total;
      tick('Poison Breath', 'Dire Wolf'); tick('Poison Breath', 'Pip'); tick('Poison Breath', 'Dragon');
      pick('Poison Breath', 'Dire Wolf').querySelectorAll('input[type=checkbox]')[1].click(); r.half = +box('Poison Breath', 'Dire Wolf').value; r.immune = +box('Poison Breath', 'Dragon').value; r.why = pick('Poison Breath', 'Dragon').textContent; r.word = pick('Poison Breath', 'Pip').textContent;
      type(box('Poison Breath', 'Pip'), '7'); r.label = apply('Poison Breath').textContent; const d = cb('Dragon').hp, p = cb('Pip').hp; apply('Poison Breath').click();
      r.wolf = 200 - cb('Dire Wolf').hp; r.pip = p - cb('Pip').hp; r.dragon = d - cb('Dragon').hp; $('.req-last .req-undo').click(); r.undone = cb('Dire Wolf').hp === 200 && cb('Pip').hp === p; return r;
    });
    check('a saved target takes half, each on its own', many.half === Math.floor(many.total / 2) && many.wolf === many.half && /half/i.test(many.word), many);
    check('immunity is worked out and explained', many.immune === 0 && many.dragon === 0 && /immune to poison/.test(many.why), many);
    check('a typed number wins', many.pip === 7 && many.label === 'Apply to 3 targets', many);
    check('one Undo takes back every target', many.undone, many);

    const odd = await pg.evaluate(() => {
      dragon(); const r = {};
      Math.random = () => 0.999; press(rowOf('Rend'), 'Hit'); press(rowOf('Rend'), 'Damage'); tick('Rend', 'Dire Wolf'); r.crit = _actionRolls[_actionKey(at('Dragon'), 0, 'action')] || 1; apply('Rend').click();
      press(rowOf('Rend'), 'Damage'); r.next = rowOf('Rend').querySelector('.action-result').textContent; r.fresh = apply('Rend').disabled;
      fight(); Math.random = () => 0.5; selectCombatant(at('Dragon')); press(rowOf('Rend'), 'Damage'); tick('Rend', 'Dire Wolf'); removeCombatant(at('Dire Wolf')); r.goneOk = apply('Rend').disabled && !pick('Rend', 'Dire Wolf');
      tick('Rend', 'Fern'); renderApp(); r.kept = pick('Rend', 'Fern').querySelector('input').checked; box('Rend', 'Fern').focus(); type(box('Rend', 'Fern'), ''); r.blank = apply('Rend').textContent;
      const f = db.characters.pc1.combat, had = f.currentHP + f.tempHP; type(box('Rend', 'Fern'), '-5'); r.neg = apply('Rend').textContent; type(box('Rend', 'Fern'), '3'); apply('Rend').click(); r.sheet = had - f.currentHP - f.tempHP;
      cb('Fern').name = '<img src=x onerror="window.pwned=1">'; press(rowOf('Rend'), 'Damage'); r.safe = !rowOf('Rend').querySelector('.roll-targets img'); return r;
    });
    check('a critical that was applied does not double the next roll', !/Critical/.test(odd.next) && odd.fresh, odd.next);
    check('a target that left the fight is dropped', odd.goneOk, odd);
    check('the choice survives a redraw, and an empty box means the rolled number', odd.kept && odd.blank === 'Apply 24 damage' && odd.neg === 'Apply 0 damage', odd);
    check('damage to a character reaches the sheet', odd.sheet === 3 && odd.safe, odd);

    await pg.evaluate(() => { dragon(); press(rowOf('Rend'), 'Damage'); tick('Rend', 'Dire Wolf'); window.was = cb('Dire Wolf').hp; pick('Rend', 'Dire Wolf').scrollIntoView({ block: 'center' }); });
    await (await pg.evaluateHandle(() => box('Rend', 'Dire Wolf'))).click({ clickCount: 3 }); await pg.keyboard.type('5'); await (await pg.evaluateHandle(() => apply('Rend'))).click();
    check('typing a number and pressing Apply straight away works', await pg.evaluate(() => was - cb('Dire Wolf').hp) === 5);

    const pc = await pg.evaluate(() => {
      fight(); const r = {}; Math.random = () => 0.5; const fern = db.characters.pc1; fern.attacks = [{ name: 'Flametongue', auto: false, bonus: '+7', damage: '1d8+3 slashing + 2d6 fire' }, { name: 'Bare', auto: false, bonus: '', damage: '' }]; selectCombatant(at('Fern'));
      press(rowOf('Flametongue'), 'Hit'); press(rowOf('Flametongue'), 'Damage'); r.text = rowOf('Flametongue').querySelector('.action-result').textContent; tick('Flametongue', 'Dire Wolf'); const hp = cb('Dire Wolf').hp; apply('Flametongue').click(); r.dealt = hp - cb('Dire Wolf').hp; r.log = getInitiative().log.at(-1).text;
      const said = []; window.showToast = t => said.push(t); press(rowOf('Bare'), 'Damage'); r.bare = said.join();
      fern.attacks = [{ name: 'Sacred Flame', weaponType: 'spell', cantrip: 'Sacred Flame', auto: true, bonus: '', damage: '' }]; renderApp(); r.cantrip = rowOf('Sacred Flame').textContent; r.hitBtn = [...rowOf('Sacred Flame').querySelectorAll('button')].map(x => x.textContent); press(rowOf('Sacred Flame'), 'Damage'); tick('Sacred Flame', 'Dire Wolf'); r.saved = rowOf('Sacred Flame').textContent; return r;
    });
    check('a character\'s attack rolls every part in the panel and is applied the same way', /To hit 16/.test(pc.text) && pc.dealt === 16 && /\(Flametongue\): Dire Wolf takes 16 slashing \+ fire/.test(pc.log), pc);
    check('an attack without damage says so', /No damage/.test(pc.bare), pc.bare);
    check('a save cantrip shows its save, no Hit button, and Saved means no damage', /DC \d+ DEX save/.test(pc.cantrip) && !/to hit/i.test(pc.cantrip) && !pc.hitBtn.includes('Hit') && /Saved \(no damage\)/.test(pc.saved), pc);

    const pv = await pg.evaluate(async () => {
      fight(); const r = {}, sent = []; Math.random = () => 0.5; window.showToast = () => {}; _reqStore = { send: (g, c, d) => { sent.push(d); return Promise.resolve({ id: 'x' }); }, remove: () => Promise.resolve(), listenOwn: () => () => {}, listenAll: () => () => {} };
      const fern = db.characters.pc1; fern.shareToken = 'tok'; fern.attacks = [{ name: 'Flametongue', auto: false, bonus: '+7', damage: '1d8+3 slashing + 2d6 fire' }, { name: 'Odd', auto: false, bonus: '', damage: '1d6' }];
      showCharacter('pc1'); showSheetTab('actions'); rollDamage(0); r.gm = !$('.roll-send button');
      IS_PLAYER_VIEW = true; _pvCharId = 'pc1'; renderApp(); r.none = !$('.roll-send button'); rollDamage(0); r.line = $('.roll-send').textContent;
      renderApp(); r.stays = !!$('.roll-send button'); $('.roll-send button').click();
      r.parts = $$('#modal-content .form-group > .req-part-row').map(x => x.querySelector('input').value + ' ' + x.querySelector('select').value); r.note = $('#req-note').value; r.ac = /AC/.test($('.req-pick-list').textContent);
      $(`.req-pick[data-cb="${getInitiative().combatants.find(c => c.name === 'Dire Wolf').id}"] input`).click(); await sendCombatRequest(); r.sent = sent[0]; r.cleared = !$('.roll-send button');
      rollDamage(1); $('.roll-send button').click(); r.warn = $('#modal-content .req-error')?.textContent; closeModal();
      const id = fern.ownCompanions[0].id; pvShowTab(id); const act = $$('#app .action-row').find(x => x.querySelector('.damage-roll-btn')); act.querySelector('.damage-roll-btn').click(); r.comp = act.querySelector('.action-result').textContent; r.noList = !$('.roll-targets'); act.querySelector('.roll-send button').click(); r.from = $('#req-from').value === id; closeModal();
      db.campaigns.find(c => c.id === 'c1').initiative.combatants = []; pvShowTab('character'); rollDamage(0); r.noFight = !$('.roll-send button'); IS_PLAYER_VIEW = false; return r;
    });
    check('a player gets Send to GM after rolling damage, and the GM does not', pv.gm && pv.none && /Flametongue/.test(pv.line) && /Send to GM/.test(pv.line) && pv.stays, pv);
    check('the form is filled in from the roll, without enemy AC', JSON.stringify(pv.parts) === '["8 slashing","8 fire"]' && pv.note === 'Flametongue' && !pv.ac, pv);
    check('sending works and clears the roll', pv.sent?.targets[0].parts.length === 2 && pv.sent.note === 'Flametongue' && pv.cleared, pv.sent);
    check('a roll without a damage type asks for one', /type/.test(pv.warn || ''), pv.warn);
    check('companions can send their rolls too', /Damage/.test(pv.comp) && pv.noList && pv.from, pv);
    check('no fight, no button', pv.noFight, pv);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); }
  console.log(`\n${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
