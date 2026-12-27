// The Spells page, Choose spells and casting. Run through run-browser-tests.js.
const { launch, openApp } = require('./browser');
(async () => {
  const b = await launch();
  const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.setViewport({ width: 1400, height: 1000 });
  await openApp(pg);
  const results = await pg.evaluate(async () => {
    let saves = 0; const toasts = [];
    saveData = () => { saves++; }; showToast = m => toasts.push(m); openStartingProfsModal = () => {}; const realConfirm = showConfirm; showConfirm = (m, fn) => fn(); showAlert = m => toasts.push(m); _showApp();
    const out = []; const check = (name, cond, detail) => out.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 400)));
    const part = async (name, fn) => { try { await fn(); } catch (e) { out.push('FAIL ' + name + ' threw ' + e.message + ' ' + String(e.stack).split('\n')[1]); } };
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
    const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
    function mk(ed, classes, known = [], prepared = [], more = {}) {
      const [first, ...rest] = classes.split(', ').map(t => { const [, c, l, s] = t.match(/^(\w+) (\d+) ?(.*)$/); return { class: c, level: +l, subclass: s }; });
      const ch = newCharacter('T', 'Human', first.class, first.level); ch.edition = ed; Object.assign(ch.abilities, { int: 16, wis: 16, cha: 16 });
      ch.classes = [first, ...rest]; ch.subclass = first.subclass; syncClassFields(ch); migrateCharacter(ch); applySpellSlots(ch);
      const item = x => typeof x === 'string' ? { name: x, level_int: _spellByName(x, ch)?.level_int } : x;
      ch.spells.known = known.map(item); ch.spells.prepared = prepared.map(item); Object.assign(ch, more);
      db.characters[ch.id] = ch; currentCharId = ch.id; currentView = 'character'; showSheetTab('spells'); renderApp(); showSheetTab('spells'); return ch;
    }
    const text = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
    const row = (n, root = '#spells-page') => $$(root + ' .sp-row').find(r => text(r.querySelector('.sp-name')) === n);
    const btn = (r, label) => r && [...r.querySelectorAll('button')].find(x => text(x) === label);
    const names = (root = '#spells-page') => $$(root + ' .sp-row .sp-name').map(text);
    const section = c => $(`.sp-section[data-cls="${c}"]`);
    const type = v => { const q = $('#spell-q'); q.focus(); q.value = v; q.dispatchEvent(new Event('input', { bubbles: true })); };
    const modal = () => $('#modal-overlay'), mbtn = t => [...modal().querySelectorAll('button')].find(x => text(x).includes(t));
    const spells = ch => ch.spells.known.map(s => s.name || s);

    await part('not loaded', async () => {
      const keep = allSpellsDb; allSpellsDb = null; const f = fetchAllSpells; fetchAllSpells = async () => {};
      const ch = mk('2024', 'Cleric 3 Life Domain', [{ name: 'Command', level_int: 1 }], ['Aid']);
      check('before the spell list loads, nothing can be cast for free', $$('#spells-page .sp-row').every(r => !btn(r, 'Cast') || text(r).includes('Command')), text($('#spells-page')).slice(0, 200));
      fetchAllSpells = f; allSpellsDb = keep;
    });
    await fetchAllSpells();

    await part('page', async () => {
      const ch = mk('2024', 'Cleric 5 Life Domain, Wizard 3', ['Guidance', 'Command', 'Shield', { name: 'Detect Magic', level_int: 1, _cls: 'Wizard' }], ['Command', 'Shield']);
      const before = JSON.stringify(ch); renderApp(); spellsLeft(ch);
      check('drawing the page changes nothing', JSON.stringify(ch) === before);
      check('a section per class', !!section('Cleric') && !!section('Wizard'));
      check('counts per class', text(section('Cleric')).includes('Prepared 1 of 9, 8 left to choose') && text(section('Wizard')).includes('Spellbook 2 of 10'), text(section('Cleric')).slice(0, 200));
      check('free spells are listed and named', text(row('Bless')).includes('Life Domain'), names());
      check('Wizard ritual can be cast from the book', !!btn(row('Detect Magic'), 'Cast as ritual') && !btn(row('Detect Magic'), 'Cast'), text(row('Detect Magic')));
      check('save DC for each class', /Cleric.*14.*\+6/.test(text($('.sp-stats'))) && /Wizard/.test(text($('.sp-stats'))), text($('.sp-stats')));
      check('the tab says how many are left', /\d+ to choose/.test(text($('#sheet-tab-spells'))), text($('#sheet-tab-spells')));
      const lv = $$('.sp-slots .sp-slotlv').map(x => x.dataset.level);
      check('stars only for levels the character has', lv.join() === '1,2,3,4', lv);
      check('stars have names', /1st.level.*1.*ready/i.test($('.sp-star').getAttribute('aria-label')), $('.sp-star').getAttribute('aria-label'));
      $$('.sp-slotlv[data-level="1"] .sp-star')[3].click();
      check('a star spends a slot', ch.spells.slots[1] === 3, ch.spells.slots);
      $$('.sp-slotlv[data-level="1"] .sp-star')[3].click();
      check('and gives it back', ch.spells.slots[1] === 4);
      check('no totals buttons until asked', !$('.sp-slots .slot-adj-btn') && !$('#spell-bonus-dc'));
      btn($('#spells-page'), 'Adjust slots and bonuses').click();
      $('.sp-slotlv[data-level="1"] .slot-adj-btn:last-of-type').click();
      check('totals can be raised', ch.spells.slotsMax[1] === 5 && ch.spells.slots[1] === 5, ch.spells.slotsMax);
      $('#spell-bonus-dc').value = '1'; $('#spell-bonus-dc').dispatchEvent(new Event('change'));
      check('item bonus raises the DC', /Cleric.*15.*Wizard/.test(text($('.sp-stats'))), text($('.sp-stats')));
      btn($('#spells-page'), 'Back to normal totals').click();
      check('back to normal totals', ch.spells.slotsMax[1] === 4 && !btn($('#spells-page'), 'Back to normal totals'));
      btn($('#spells-page'), 'Done').click();
      btn($('#spells-page'), 'Ready to cast, by level').click();
      check('ready to cast: one list, prepared only', !section('Cleric') && names().includes('Shield') && names().includes('Bless') && !names().includes('Detect Magic'), names());
      btn($('#spells-page'), 'By class').click();
      check('old view is gone', !$('.spell-tab') && !$('.spell-bubble'));
    });

    await part('rows', async () => {
      const ch = mk('2024', 'Sorcerer 3, Wizard 3', ['Shield'], ['Shield']);
      row('Shield').querySelector('.sp-line').click();
      check('opening shows the rules', text(row('Shield')).includes('+5 bonus to AC'), text(row('Shield')).slice(0, 200));
      check('open state is announced', row('Shield').querySelector('.sp-name').getAttribute('aria-expanded') === 'true');
      btn(row('Shield'), 'Unprepare').click();
      check('unprepare keeps the spell', spells(ch).includes('Shield') && ch.spells.prepared.length === 0 && text(row('Shield')).includes('Not prepared'));
      btn(row('Shield'), 'Move to Wizard').click();
      check('move to another class', section('Wizard').contains(row('Shield')), ch.spells.known);
      btn(row('Shield'), 'Remove').click();
      check('remove', !spells(ch).includes('Shield') && !row('Shield'));
    });

    await part('search', async () => {
      const ch = mk('2024', 'Cleric 5 Life Domain, Wizard 3', ['Healing Word'], ['Healing Word']);
      type('heal'); const q = $('#spell-q');
      check('typing keeps the box', document.activeElement === q && q.isConnected);
      const heads = $$('#spells-page .sp-lv').map(text);
      check('four groups in order', JSON.stringify(heads) === JSON.stringify(['On your sheet', 'You could add', 'Not yet: you need a higher level', 'Not on your class lists']), heads);
      check('names come before descriptions', names()[0] === 'Healing Word', names().slice(0, 4));
      check('says when', text(row('Heal')).includes('Unlocks at Cleric level 11') && !!btn(row('Heal'), 'Add anyway'), text(row('Heal')));
      check('says who', text(row('Healing Spirit')).includes('Only for'), text(row('Healing Spirit')));
      btn(row('Prayer of Healing'), 'Prepare').click();
      check('add from search', ch.spells.prepared.some(s => s.name === 'Prayer of Healing' && s._cls === 'Cleric'), ch.spells.prepared);
      toasts.length = 0; btn(row('Heal'), 'Add anyway').click();
      check('too high: added, with a warning', spells(ch).includes('Heal') && /above/i.test(toasts.join()), toasts);
      type('zzzz'); check('nothing found offers a custom spell', !!btn($('#spells-page'), 'Make a custom spell') && text($('#spells-page')).includes('zzzz'));
      type('<img src=x onerror=window.__x=1>'); await wait(); check('search text is escaped', !window.__x && !$('#spells-page img'));
      type('');
      const other = mk('2024', 'Fighter 1'); check('another character starts fresh', $('#spell-q').value === '');
    });

    await part('choose', async () => {
      let ch = mk('2024', 'Cleric 5 Life Domain', ['Guidance'], []);
      btn(section('Cleric'), 'Choose spells').click();
      check('choose screen', text($('#spells-page h2')) === 'Choose Cleric spells', text($('#spells-page h2')));
      const n = names('.sp-list').length;
      check('whole list, no show more', n === 73 && !/show more/i.test(text($('#spells-page'))) && !names('.sp-list').includes('Heal'), n);
      check('nothing scrolls inside', $$('.sp-list, .sp-list *').every(e => !/auto|scroll/.test(getComputedStyle(e).overflowY)));
      check('free spells are marked and swappable', text(row('Bless', '.sp-list')).includes('Free from Life Domain') && !!btn(row('Bless', '.sp-list'), 'Swap'), text(row('Bless', '.sp-list')));
      btn($('.sp-list-head'), '1st').click();
      check('level choice', names('.sp-list').includes('Command') && !names('.sp-list').includes('Guidance'));
      const set = (sel, v) => { const e = $(sel); if (e.type === 'checkbox') e.click(); else { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } };
      set('#spell-f-ritual'); check('rituals only', names('.sp-list').includes('Detect Magic') && !names('.sp-list').includes('Command'), names('.sp-list')); set('#spell-f-ritual');
      set('#spell-f-conc'); check('concentration only', names('.sp-list').includes('Bane') && !names('.sp-list').includes('Command')); set('#spell-f-conc');
      set('#spell-f-school', 'Necromancy'); check('school', names('.sp-list').includes('Inflict Wounds') && !names('.sp-list').includes('Bane'), names('.sp-list')); set('#spell-f-school', 'all');
      set('#spell-f-src', 'xge'); check('book', names('.sp-list').includes('Ceremony') && !names('.sp-list').includes('Bane'), names('.sp-list')); set('#spell-f-src', 'all');
      set('#spell-f-list', 'Druid'); check("another class's list", names('.sp-list').includes('Entangle')); set('#spell-f-list', 'mine');
      btn(row('Command', '.sp-list'), 'Prepare').click();
      check('choosing updates list and side panel', !!btn(row('Command', '.sp-list'), '✓ Prepared') && text($('.sp-tray')).includes('Command') && text($('.sp-tray')).includes('Prepared 1 of 9'), text($('.sp-tray')));
      btn(row('Command', '.sp-list'), '✓ Prepared').click(); check('and again to take it off', !spells(ch).includes('Command'));
      // Swapping
      btn(row('Bless', '.sp-list'), 'Swap').click();
      check('swap screen', text($('#spells-page h2')) === 'Swap Bless' && names('.sp-list').includes('Command') && !names('.sp-list').includes('Aid'), names('.sp-list').slice(0, 5));
      btn($('.sp-list-head'), 'Every spell').click();
      check('swaps reach other classes, not above the level', names('.sp-list').includes('Fireball') && !names('.sp-list').includes('Wish'));
      btn(row('Alarm', '.sp-list'), 'Use this one').click();
      check('swapped', ch.spells.swaps['Life Domain|Bless'] === 'Alarm' && text($('.sp-tray')).includes('was Bless') && text($('#spells-page h2')) === 'Choose Cleric spells', text($('.sp-tray')));
      check('still free', text($('.sp-tray')).includes('Prepared 0 of 9'), text($('.sp-tray')));
      btn($('.sp-tray'), 'Undo').click(); check('undo', !ch.spells.swaps && !text($('.sp-tray')).includes('was Bless'));
      btn($('.sp-tray'), 'Swap').click(); btn($('#spells-page'), 'Cancel swap').click(); check('cancel', !ch.spells.swaps && !!$('.sp-tray'));
      btn($('.sp-tray'), 'Done').click(); check('back to the page', !$('.sp-tray') && !!section('Cleric'));
      row('Bless').querySelector('.sp-line').click(); btn(row('Bless'), 'Remove').click();
      check('a removed free spell can be put back', !row('Bless') && text(section('Cleric')).includes('Bless'));
      btn(section('Cleric'), 'Put Bless back').click(); check('put back', !!row('Bless'));
      toasts.length = 0; ch = mk('2024', 'Sorcerer 1', [], []); btn(section('Sorcerer'), 'Choose spells').click();
      ['Shield', 'Sleep', 'Jump'].forEach(s => btn(row(s, '.sp-list'), 'Prepare').click());
      check('over the limit: warned, still added', ch.spells.prepared.length === 3 && /normally has 2/.test(toasts.join()), toasts);
      ch = mk('2024', 'Wizard 1'); btn(section('Wizard'), 'Choose spells').click(); btn(row('Shield', '.sp-list'), 'Add to book').click();
      check('Wizard: in the book, then prepared', !!btn(row('Shield', '.sp-list'), '✓ In book') && ch.spells.prepared.length === 0);
      btn(row('Shield', '.sp-list'), 'Prepare').click(); check('prepare in the choose screen', ch.spells.prepared.length === 1);
      ch = mk('2024', 'Bard 6 College of Lore'); btn(section('Bard'), 'Pick a spell').click();
      check('a free choice follows its own rule', names('.sp-list').includes('Fireball') && !names('.sp-list').includes('Goodberry') === !(_spellByName('Goodberry', ch).dnd_class.match(/Cleric|Druid|Wizard/)), names('.sp-list').length);
      btn(row('Fireball', '.sp-list'), 'Use this one').click(); check('and is free', text(row('Fireball')).includes('College of Lore'), text($('#spells-page')).slice(0, 200));
    });

    await part('lands', async () => {
      const ch = mk('2024', 'Druid 5 Circle of the Land');
      const s = section('Druid').querySelector('select'); check('asks for the land', !!s && s.value === '' && !row('Fireball'));
      s.value = 'Arid Land'; s.dispatchEvent(new Event('change', { bubbles: true }));
      check('land spells arrive', !!row('Fireball') && ch.terrainPicks['Circle of the Land'] === 'Arid Land');
    });

    await part('casting', async () => {
      const f = FEATS_ITEMS_DATA.feats.find(x => /Fey.Touched/.test(x.name));
      let ch = mk('2024', 'Fighter 4'); _sfAddSpells(ch, f.name, _sfConfigKey(f), 'x', 'wis', null, [['Bless']]); renderApp();
      btn(row('Misty Step'), 'Cast').click();
      check('feat: free cast offered', !!mbtn('Free cast') && !mbtn('1st'), text(modal()));
      mbtn('Free cast').click();
      const r = ch.resources.find(x => /Misty Step/.test(x.name)); check('feat: spends its tracker', r.current === 0 && /free/i.test(ch.sessionLog[0].text), [r, ch.sessionLog]);
      btn(row('Misty Step'), 'Cast').click(); check('feat: used up', !mbtn('Free cast') || mbtn('Free cast').disabled, text(modal())); closeModal();
      check('feat DC row', /Feat spells.*13/.test(text($('.sp-stats'))), text($('.sp-stats')));
      ch = mk('2024', 'Wizard 4', ['Misty Step'], ['Misty Step']); _sfAddSpells(ch, f.name, _sfConfigKey(f), 'y', 'wis', null, [['Bless']]);
      check('feat: gets its own copy even when already known', ch.spells.known.filter(s => s.name === 'Misty Step').length === 2, ch.spells.known.map(s => s.name));
      ch = mk('2024', 'Warlock 11', ['Eyebite'], ['Eyebite']); btn(row('Eyebite'), 'Cast').click();
      mbtn('Mystic Arcanum').click(); check('arcanum spends its own use', ch.resources.find(x => x.name === 'Mystic Arcanum (6th)').current === 0 && ch.spells.pactSlots === ch.spells.pactSlotsMax);
      ch = mk('2024', 'Wizard 5', ['Shield', 'Detect Magic', 'Guidance'], ['Shield']); btn(row('Shield'), 'Cast').click();
      check('only slots that exist', !mbtn('4th') && !!mbtn('3rd'), text(modal())); mbtn('2nd').click();
      check('spends the slot picked', ch.spells.slots[2] === 2 && ch.sessionLog[0].text === 'Shield cast at 2nd level', ch.sessionLog[0]);
      btn(row('Detect Magic'), 'Cast as ritual').click(); check('ritual uses no slot', ch.spells.slots[1] === 4 && ch.sessionLog[0].text === 'Detect Magic (ritual)', ch.sessionLog[0]);
      check('concentration shows', text($('#cs-top')).includes('Detect Magic'));
      btn(row('Guidance'), 'Cast').click(); check('concentration cantrip shows at once', text($('#cs-top')).includes('Guidance'), text($('#cs-top')).slice(0, 200));
      ch = mk('2024', 'Warlock 5', ['Hex'], ['Hex']); check('Warlock slots have their own group', /short rest/i.test(text($('.sp-slotlv[data-level="pact"]')))); btn(row('Hex'), 'Cast').click(); mbtn('Pact').click();
      check('pact slot', ch.spells.pactSlots === 1);
      ch = mk('2024', 'Ranger 1'); btn(row("Hunter's Mark"), 'Cast').click(); const left = ch.resources.find(x => x.name === 'Favored Enemy').current; mbtn('Free cast').click();
      check("Hunter's Mark uses Favored Enemy", ch.resources.find(x => x.name === 'Favored Enemy').current === left - 1);
    });

    await part('small things', async () => {
      const ch = mk('2024', 'Druid 5', ['Moonbeam', 'Entangle'], ['Moonbeam', 'Entangle']);
      ch.activeConcentration = { spellName: "Hunter's Mark", castLevel: 1 }; const stub = showConfirm; showConfirm = realConfirm;
      btn(row('Entangle'), 'Cast').click(); mbtn('1st').click();
      check('asks before ending concentration, in plain text', text(modal()).includes("Hunter's Mark") && ch.spells.slots[1] === 4 && ch.activeConcentration.spellName === "Hunter's Mark", text(modal()));
      modal().querySelector('.btn-danger').click(); showConfirm = stub;
      check('then casts', ch.spells.slots[1] === 3 && ch.activeConcentration.spellName === 'Entangle' && modal().classList.contains('hidden'), ch.activeConcentration);
      type('moon'); $('#spell-q').setSelectionRange(2, 2); renderApp(); await wait();
      check('a redraw of the sheet keeps you in the search box', document.activeElement.id === 'spell-q' && document.activeElement.selectionStart === 2 && $('#spell-q').value === 'moon', document.activeElement.tagName); type('');
      btn(section('Druid'), 'Choose spells').click(); const b1 = btn(row('Barkskin', '.sp-list'), 'Prepare'); b1.focus(); b1.click();
      check('keyboard focus stays on the button', document.activeElement === btn(row('Barkskin', '.sp-list'), '✓ Prepared'), document.activeElement.outerHTML.slice(0, 80));
    });

    await part('custom spells', async () => {
      customSpells = [{ name: 'Zap <b>', level_int: 1, level: '1st-level', school: 'Evocation', dnd_class: 'Wizard', desc: 'Boom' }];
      const ch = mk('2024', 'Wizard 3'); type('zap'); btn(row('Zap <b>'), 'Add to book').click(); type('');
      row('Zap <b>').querySelector('.sp-line').click(); btn(row('Zap <b>'), 'Edit').click();
      $('#csp-desc').value = 'Bigger boom'; mbtn('Save Spell').click(); await wait();
      check('edit a custom spell', text(row('Zap <b>')).includes('Bigger boom') && ch.spells.known[0]._cls === 'Wizard', ch.spells.known[0]);
      btn(section('Wizard'), 'Choose spells').click(); btn($('#spells-page'), 'Make a custom spell').click(); check('make one from the choose screen', !!$('#csp-name') && !!modal()); closeModal(); $('#modal-content').innerHTML = '';
      const evil = `x"');window.__y=1;//`; customSpells.push({ name: evil, level_int: 0, school: '', dnd_class: 'Wizard', desc: 'x' });
      mk('2024', 'Wizard 3', [{ name: evil, level_int: 0, _custom: true, desc: 'x', _cls: '"><img src=x onerror=window.__y=1>' }]); $$('.sp-row button').forEach(x => text(x) === 'Cast' && x.click()); await wait();
      check('player-written names stay text', !window.__y && !$('#spells-page img'));
      customSpells = [];
    });

    await part('others', async () => {
      const ch = mk('2024', 'Cleric 3 Light Domain', []);
      check('companions and attacks see free spells', _cantripChoices(mk('2024', 'Druid 3 Circle of the Land', [], [], { terrainPicks: { 'Circle of the Land': 'Arid Land' } })).names.includes('Fire Bolt'));
      check('a class spell opens its companions', JSON.stringify(_ownCompanionChoices(mk('2024', 'Paladin 5'))).includes('Steed'));
      const f = mk('2024', 'Fighter 3'); check('non-caster', /doesn.t cast/i.test(text($('#spells-page'))) && !!$('#spell-q'), text($('#spells-page')).slice(0, 150));
      type('shield'); btn(row('Shield'), 'Add anyway').click(); type(''); check('non-caster can still add one', !!row('Shield') && !!btn(row('Shield'), 'Cast'));
      const old = mk('2024', 'Cleric 3 Life Domain', ['Bless', 'Command'], ['Bless', 'Command']); chClassField(0, 'subclass', 'War Domain');
      check('new subclass: old free copies go, choices stay', !spells(old).includes('Bless') && spells(old).includes('Command') && !!row('Shield of Faith') && text(row('Shield of Faith')).includes('War Domain'), names());
    });
    await part('feat pickers', async () => {
      const feat = n => ({ ...FEATS_ITEMS_DATA.feats.find(x => x.name === n) }), mc = () => $('#modal-content');
      const typeIn = (id, v) => { for (let i = 1; i <= v.length; i++) { const q = document.activeElement; if (i > 1 && q.id !== id) return false; const box = $('#' + id); if (i === 1) box.focus(); box.value = v.slice(0, i); box.setSelectionRange(i, i); box.dispatchEvent(new Event('input', { bubbles: true })); } return document.activeElement.id === id && $('#' + id).selectionStart === v.length; };
      const ch = mk('2024', 'Fighter 4');
      openMagicInitiatePicker(FEATS_ITEMS_DATA.feats.find(x => x.name === 'Magic Initiate' && x.source_key === 'XPHB')); _miSetClass('Wizard'); _miNextStep(2);
      check('Magic Initiate has a search box', !!$('#mi-pick-filter'));
      const miRows = () => [...mc().querySelectorAll('.spell-browser-row')].map(r => text(r.querySelector('.spell-name')));
      const pickMi = n => [...mc().querySelectorAll('.spell-browser-row')].find(r => text(r.querySelector('.spell-name')) === n).querySelector('button').click();
      check('typing there keeps the cursor', typeIn('mi-pick-filter', 'Fire'), document.activeElement.id);
      check('the search narrows the list, best match first', miRows()[0] === 'Fire Bolt' && !miRows().includes('Mage Hand'), miRows());
      pickMi('Fire Bolt'); check('picking from a search takes the right spell', _miState.cantrips.map(s => s.name).join() === 'Fire Bolt', _miState.cantrips);
      typeIn('mi-pick-filter', 'mage h'); check('earlier picks stay in sight', text(mc()).includes('Fire Bolt') && !miRows().includes('Fire Bolt'), text(mc()).slice(0, 200)); pickMi('Mage Hand');
      typeIn('mi-pick-filter', 'zzzz'); check('no match says so', /no spells match/i.test(text(mc())), text(mc()).slice(0, 200));
      mbtn('Next').click(); check('the next step starts with an empty search', $('#mi-pick-filter').value === '' && miRows().includes('Shield'));
      typeIn('mi-pick-filter', 'shield'); pickMi('Shield'); mbtn('Add Magic Initiate').click();
      check('the feat is saved with its spells', ['Fire Bolt', 'Mage Hand', 'Shield'].every(n => row(n)) && ch.resources.some(r => r.name === 'MI: Shield'), names());

      const all = { Lorehold: [['Light', 'Sacred Flame', 'Thaumaturgy'], ['Cleric', 'Wizard']], Prismari: [['Fire Bolt', 'Prestidigitation', 'Ray of Frost'], ['Bard', 'Sorcerer']], Quandrix: [['Druidcraft', 'Guidance', 'Mage Hand'], ['Druid', 'Wizard']], Silverquill: [['Sacred Flame', 'Thaumaturgy', 'Vicious Mockery'], ['Bard', 'Cleric']], Witherbloom: [['Chill Touch', 'Druidcraft', 'Spare the Dying'], ['Druid', 'Wizard']] };
      const s = mk('2014', 'Rogue 4'); s.featuresList = [{ name: 'Strixhaven Initiate', desc: '', _feat: true, _featSource: 'Strixhaven' }];
      _editSfFeat(0); check('Strixhaven Initiate has a picker, for feats already on a sheet too', !!mbtn('Lorehold') && !!mbtn('Witherbloom'), text(mc()).slice(0, 200));
      if (!_sfState) return;
      const sfRows = () => [...mc().querySelectorAll('.spell-list-item span:first-child')].map(text);
      const pickSf = n => [...mc().querySelectorAll('.spell-list-item')].find(r => text(r).startsWith(n)).click();
      for (const [college, [cantrips, classes]] of Object.entries(all)) {
        _sfNextStep(0); mbtn(college).click(); mbtn('Intelligence').click(); mbtn('Choose Spells').click();
        check(college + ' cantrips', sfRows().sort().join() === cantrips.join() && text(mc()).includes('0/2'), [sfRows(), text(mc()).slice(0, 80)]);
        pickSf(cantrips[0]); pickSf(cantrips[1]); mbtn('Next').click();
        const want = getMergedSpells().filter(x => x.level_int === 1 && classes.some(c => (x.dnd_class || '').includes(c))).map(x => x.name).sort().join('|');
        check(college + ' level 1 spells', want.length > 100 && sfRows().sort().join('|') === want && text(mc()).includes(classes.join(' or ')), text(mc()).slice(0, 160));
      }
      check('typing in this search keeps the cursor and the capitals', typeIn('sf-pick-filter', 'Cure') && $('#sf-pick-filter').value === 'Cure', document.activeElement.id);
      pickSf('Cure Wounds'); mbtn('Confirm').click();
      const e = _book(s).entries.filter(x => x.origin === 'feat');
      check('Strixhaven spells are on the sheet, the level 1 one with a free cast', e.length === 3 && e.find(x => x.name === 'Cure Wounds')?.free?.left === 1 && e.every(x => x.ability === 'int' && x.castable) && s.featuresList.length === 1, e.map(x => [x.name, x.ability, x.free]));
      _editSfFeat(0); mbtn('Choose Spells').click(); check('editing starts from the saved picks', text(mc()).includes('2/2')); _sfCancel();
      closeModal();
    });
    await part('every spell feat', async () => {
      const bad = [], feats = FEATS_ITEMS_DATA.feats.filter(f => _sfConfigKey(f)); let done = 0;
      for (const f of feats) {
        const ch = mk(f.source_key === 'XPHB' ? '2024' : '2014', 'Fighter 4'), cfg = _sfConfigKey(f), key = f.name + ' ' + f.source_key;
        try {
          openSpellFeatPicker({ ...f });
          if (_sfState && _sfState.step === 0) { if (cfg.classChoice) mbtn(cfg.classChoice[cfg.classChoice.length - 1]).click(); if (cfg.ability === 'choose') mbtn('Wisdom').click(); mbtn((cfg.picks || []).length ? 'Choose Spells' : 'Add Feat').click(); }
          for (const pick of cfg.picks || []) { for (let i = 0; i < pick.count; i++) [...$('#modal-content').querySelectorAll('.spell-list-item')][i].click(); (mbtn('Next') || mbtn('Confirm')).click(); }
          const want = (cfg.fixed || []).length + (cfg.classFixed ? 1 : 0) + (cfg.picks || []).reduce((n, x) => n + x.count, 0), got = _book(ch).entries.filter(e => e.origin === 'feat');
          const free = [...(cfg.fixed || []), ...(cfg.classFixed ? Object.values(cfg.classFixed)[0] : []), ...(cfg.picks || [])].filter(x => x.freeCast).length;
          if (got.length !== want || got.filter(e => e.free).length !== free || !ch.featuresList.some(x => x.name === f.name)) bad.push([key, want, free, got.map(e => e.name)]); else done++;
        } catch (e) { bad.push([key, e.message]); }
        _sfState = null; closeModal();
      }
      check('every feat that gives spells can be picked from start to finish', done > 15 && !bad.length, [done, bad]);
    });
    await part('species spells', async () => {
      const ch = mk('2024', 'Fighter 5'); const sel = q => $(`#spells-page select${q}`), choose = (q, v) => { sel(q).value = v; sel(q).dispatchEvent(new Event('change')); };
      changeRace('2024|Tiefling'); showSheetTab('spells');
      check('a species asks for its legacy', text(section('species')).includes('From your species') && !!sel('[data-sub="Tiefling"]') && text($('#sheet-tab-spells')).includes('1 to choose'), text(section('species')));
      choose('[data-sub="Tiefling"]', 'Infernal');
      check('and then gives its spells', ['Thaumaturgy', 'Fire Bolt', 'Hellish Rebuke', 'Darkness'].every(n => row(n)) && !text($('#sheet-tab-spells')).includes('to choose'), names());
      choose('[data-source="Tiefling"]', 'cha'); check('the ability can be picked', ch.spells.traitAbility.Tiefling === 'cha' && text($('.sp-stats')).includes('Species spells (CHA)'), text($('.sp-stats')));
      btn(row('Hellish Rebuke'), 'Cast').click(); mbtn('Free cast').click();
      check('a free cast is counted', text(row('Hellish Rebuke')).includes('free cast used') && ch.sessionLog[0].text.includes('free, Tiefling'), text(row('Hellish Rebuke')));
      row('Hellish Rebuke').querySelector('.sp-line').click(); btn(row('Hellish Rebuke'), 'Give a free cast back').click();
      check('and can be given back', text(row('Hellish Rebuke')).includes('free cast ready'));
      useFree(ch, _book(ch).entries.find(e => e.name === 'Darkness')); doLongRest(); showSheetTab('spells');
      check('a long rest brings it back', text(row('Darkness')).includes('free cast ready'));
      btn(row('Hellish Rebuke'), 'Swap for another spell').click(); type('sleep'); btn(row('Sleep'), 'Use this one').click();
      check('it can be swapped', text(row('Sleep')).includes('instead of Hellish Rebuke') && !row('Hellish Rebuke'), names());
      changeRace('2024|Orc'); showSheetTab('spells'); check('changing species takes them away', !section('species') && !row('Sleep'), names());
      changeRace('2014|Tiefling'); showSheetTab('spells'); btn(row('Hellish Rebuke'), 'Cast') || 0;
    });
    await part('2014 species', async () => {
      const ch = mk('2014', 'Wizard 5', [], [], { race: 'Tiefling', raceEdition: '2014' });
      btn(row('Hellish Rebuke'), 'Cast').click();
      check('a 2014 tiefling casts it once at 2nd level, not with slots', text(modal()).includes('cast at 2nd level') && !mbtn('3rd level'), text(modal())); closeModal();
      const elf = mk('2014', 'Wizard 1', [], [], { race: 'Elf', raceEdition: '2014', terrainPicks: { Elf: 'High Elf' } });
      btn(section('species'), 'Pick a spell').click();
      check('a high elf picks from Wizard cantrips only', row('Fire Bolt') && !row('Guidance') && !row('Shield'), names().slice(0, 9));
      btn(row('Fire Bolt'), 'Use this one').click(); check('and it shows', text(row('Fire Bolt')).includes('Elf'), names());
    });
    await part('feats that work by themselves', async () => {
      const ch = mk('2024', 'Wizard 5'); window._featVisible = [{ name: 'Mark of Storm' }]; addFeatByIdx(0); window._featVisible = [{ name: 'Potent Dragonmark' }]; addFeatByIdx(0); showSheetTab('spells');
      check('a dragonmark gives its spells', row('Thunderclap') && row('Gust of Wind') && row('Sleet Storm') && toasts.some(t => t.includes('Mark of Storm')), names());
      btn(row('Shatter'), 'Cast').click(); mbtn('Dragonmark slot').click(); btn(row('Shatter'), 'Cast').click();
      check('the dragonmark slot is spent', mbtn('Dragonmark slot')?.disabled === true, text(modal())); closeModal();
      restoreResources('short'); check('and back on a short rest', !ch.spells.freeUsed['Potent Dragonmark|slot']);
      const card = mk('2024', 'Wizard 5', [], [], { featuresList: [{ name: 'Cartomancer', _feat: true }] });
      btn(section('feat'), 'Pick a spell').click(); check('Cartomancer offers one-action class spells', row('Fireball') && !row('Shield') && !row('Cure Wounds'), names().length);
      btn(row('Fireball'), 'Use this one').click(); btn(row('Fireball'), 'Cast').click(); check('the card casts without a slot', !!mbtn('Free cast') && !mbtn('3rd level'), text(modal())); closeModal();
      const bad = [];
      for (const n of Object.keys(TRAIT_SPELLS.feats)) for (const ed of ['2014', '2024']) { const c = mk(ed, 'Sorcerer 17', [], [], { featuresList: [{ name: n, _feat: true }, { name: 'Mark of Making', _feat: true }] }); const v = _book(c);
        if (v.entries.some(e => e.trait && (e.level === null || (!e.castable && !e.ritual)))) bad.push(n); for (const s of v.sections.filter(x => x.trait)) for (const x of s.choices) { _spv.swap = x.id; _spv.choose = s.cls; updateSpellsPage(); if ($$('#spells-page .is-db').length < 3) bad.push(n + ' has nothing to pick'); } }
      for (const k of Object.keys(TRAIT_SPELLS.species)) { const [race, ed] = k.split('|'); for (const v of [null, ...Object.keys(TRAIT_SPELLS.species[k].variants || {})]) { const c = mk(ed, 'Fighter 5', [], [], { race, raceEdition: ed, terrainPicks: { [race]: v } }), b2 = _book(c);
        if (b2.entries.some(e => !e.castable)) bad.push(k + v); for (const s of b2.sections) for (const x of s.choices) { _spv.swap = x.id; _spv.choose = s.cls; updateSpellsPage(); if ($$('#spells-page .is-db').length < 3) bad.push(k + v + ' has nothing to pick'); } } }
      check('every species and feat works', !bad.length, bad);
    });
    return out;
  });
  if (process.env.SHOT) {
    await pg.evaluate(() => { const ch = newCharacter('Vesh', 'Tiefling', 'Wizard', 5); ch.edition = '2024'; ch.raceEdition = '2024'; ch.classes = [{ class: 'Wizard', level: 5, subclass: '' }]; migrateCharacter(ch); applySpellSlots(ch);
      ch.terrainPicks = { Tiefling: 'Infernal' }; ch.featuresList = [{ name: 'Mark of Making', _feat: true, desc: '' }, { name: 'Cartomancer', _feat: true, desc: '' }]; ch.spells.known = [{ name: 'Shield', level_int: 1, _cls: 'Wizard' }];
      db.characters[ch.id] = ch; currentCharId = ch.id; renderApp(); showSheetTab('spells'); document.getElementById('spells-page').scrollIntoView(); });
    await pg.setViewport({ width: 1400, height: 1700 }); await new Promise(r => setTimeout(r, 600)); await pg.screenshot({ path: process.env.SHOT });
  }
  results.forEach(r => console.log(r)); if (errs.length) console.log('PAGE ERRORS', errs);
  const failed = results.filter(r => r.startsWith('FAIL')).length; console.log(`\n${results.length - failed}/${results.length} passed`);
  await b.close(); process.exit(failed || errs.length ? 1 : 0);
})();
