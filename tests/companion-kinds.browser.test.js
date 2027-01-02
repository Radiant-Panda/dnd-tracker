// Browser test for "Just an NPC / A companion": the switch, sharing, the picker, your own stat blocks and levelling people.
//   cd tests && npm i --no-save puppeteer-core@23 && node companion-kinds.browser.test.js
const { launch, openApp } = require('./browser');
(async () => {
  const b = await launch();
  const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await openApp(pg);
  const run = (title, fn) => pg.evaluate(async (src, t) => { try { await eval('(' + src + ')()'); } catch (e) { out.push(`FAIL ${t} stopped: ${e.message} ${String(e.stack).split('\n')[1]}`); } }, fn.toString(), title);
  await pg.evaluate(async () => {
    window.toasts = []; showToast = t => toasts.push(t); _showApp(); window.out = [];
    window.check = (name, cond, detail) => out.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + String(JSON.stringify(detail)).slice(0, 300)));
    await _loadMonsters(); await fetchAllSpells();
    window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)];
    window.button = (t, root = document) => [...root.querySelectorAll('button')].find(x => x.textContent.trim().startsWith(t));
    window.type = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.until = async f => { for (let i = 0; i < 60 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return f(); };
    window.row = name => $$('.kind-row').find(r => r.querySelector('b').textContent === name);
    window.setup = () => {
      db = _blankDb(); IS_PLAYER_VIEW = false; currentCampaignId = 'cK'; _confirmEndCompanion = null; _kindUi = { npc: null }; _kindFolds = {}; closeModal();
      const mk = (id, name, cls, lvl) => { const ch = newCharacter(name, 'Human', cls, lvl); ch.id = id; ch.edition = '2024'; migrateCharacter(ch); ch.classes = [{ class: cls, level: lvl, subclass: '' }]; ch.abilities.int = 16; db.characters[id] = ch; return ch; };
      mk('a', 'Aria', 'Fighter', 5); mk('b', 'Bram', 'Artificer', 5); mk('c', 'Cleo', 'Wizard', 6);
      db.npcs.n = { id: 'n', campaignId: 'cK', name: 'Sildar', role: 'Guard', hp: 9, maxHP: 9, ac: 12, secrets: 'secret-marker', notes: 'story-marker' };
      db.campaigns.push({ id: 'cK', name: 'Kinds', characters: ['a', 'b', 'c'], npcs: ['n'], journal: [], campaignTab: 'npcs', initiative: { active: true, round: 1, currentIndex: 0, log: [], combatants: [] } });
      saveData(db); showNpc('n'); return db.npcs.n;
    };
    window.comp = () => _companionForNpc(db.npcs.n);
  });

  await run('the switch', () => {
    const n = setup();
    check('an NPC page shows the story, not a picker', !!$('.npc-notes textarea') && !$('#kind-lists'), null);
    button('A companion').click();
    check('the switch makes a companion run by the GM only', !!comp() && companionOwnerIds(comp()).length === 0 && /only you can run/.test($('.npc-companion-panel').textContent), comp());
    check('with no kind yet, the picker opens', !!$('#kind-lists'), null);
    button('Just an NPC').click();
    check('nobody runs them, so switching back does not ask', !comp() && !n.companionId, null);
    button('A companion').click(); button('Aria').click(); button('Just an NPC').click();
    check('a player runs them, so it asks first', !!comp() && !!$('.npc-companion-confirm'), null);
    button('Keep').click(); check('Keep keeps them', !!comp() && !$('.npc-companion-confirm'), null);
    button('Just an NPC').click(); button('Make them just an NPC').click(); button('A companion').click();
    check('switching back remembers who was ticked', companionOwnerIds(comp()).join() === 'a', comp());
  });

  await run('sharing', () => {
    setup(); setNpcCompanion('n', true); button('Aria').click(); const first = comp().id;
    button('Bram').click();
    check('ticking a second player keeps the same card', comp().id === first && companionOwnerIds(comp()).join() === 'a,b' && comp().ownerCharId === 'a', comp());
    check('both characters list it', ['a', 'b'].every(x => db.characters[x].companionIds.includes(first)) && /Companion of Aria and Bram/.test($('.npc-companion-owner').textContent), $('.npc-companion-owner').textContent);
    db.campaigns[0].initiative.combatants.push({ id: 'cb', companionId: first, name: 'Sildar', type: 'companion', initiative: 9, conditions: [] });
    const token = comp().shareToken; button('Aria').click();
    check('unticking someone gives a new card, so their access ends', comp().id !== first && comp().shareToken !== token && !db.companions[first] && !db.characters.a.companionIds.length, comp());
    check('…and the others and the fight move to it', db.characters.b.companionIds.join() === comp().id && db.campaigns[0].initiative.combatants[0].companionId === comp().id, null);
    button('Whole party').click();
    check('Whole party ticks everyone', companionOwnerIds(comp()).length === 3 && comp().wholeParty, comp());
    const late = newCharacter('Dov', 'Elf', 'Rogue', 5); late.id = 'd'; migrateCharacter(late); db.characters.d = late; db.campaigns[0].characters.push('d'); const id = comp().id; saveData(db);
    check('someone who joins later is added, on the same card', companionOwnerIds(comp()).includes('d') && comp().id === id && late.companionIds.includes(id), comp());
    deleteCharacterNow('d'); check('someone deleted is dropped and the rest stay', companionOwnerIds(comp()).join() === 'a,b,c' && comp().id !== id, comp());
    // a player only knows their own character
    const real = db.characters; db.characters = { a: real.a }; IS_PLAYER_VIEW = true;
    check('a player sees their own name and how many others', _companionOwnerName({ ...comp(), wholeParty: false }) === 'Aria and 2 others', _companionOwnerName(comp()));
    IS_PLAYER_VIEW = false; db.characters = real;
    // the other way to delete a character
    const say = showConfirm; showConfirm = (m, yes) => yes(); deleteCharacterFromPanel('c'); showConfirm = say; closeCharPanel();
    check('deleting from the side panel unticks too', !companionOwnerIds(comp()).includes('c'), comp());
  });

  await run('two players at once', async () => {
    setup(); setNpcCompanion('n', true); setCompanionOwners('n', ['a', 'b']); db.npcs.n.maxHP = 30; _syncCompanionFromNpc(db.npcs.n); comp().hp = 30;
    const id = comp().id, server = JSON.parse(JSON.stringify(comp())), keep = [_fireDb, _firestoreReady, _pvGmUid]; server.hp = 20; server.conditions = ['Prone'];   // another player hit them for 10 first
    _fireDb = { doc: () => ({ update: async p => { Object.assign(server, p); } }), runTransaction: async f => f({ get: async () => ({ exists: true, data: () => JSON.parse(JSON.stringify(server)) }), update: (r, p) => Object.assign(server, p) }) };
    _firestoreReady = true; _pvGmUid = 'gm'; IS_PLAYER_VIEW = true;
    const box = document.createElement('input'); box.id = 'companion-hp-amt'; box.value = '5'; const had = document.getElementById('companion-hp-amt');
    _companionWrite(comp(), { hp: 25 }, { damage: 5 }); _companionWrite(comp(), { conditions: ['Poisoned'] });
    await until(() => !_pvSending[id]);
    check("both players' damage counts", server.hp === 15, server.hp); check('both conditions are kept', server.conditions.length === 2, server.conditions);
    IS_PLAYER_VIEW = false; [_fireDb, _firestoreReady, _pvGmUid] = keep;
  });

  await run('creatures', async () => {
    const n = setup(); n.hp = 4; setNpcCompanion('n', true); await until(() => monsterCache && $('.kind-group'));
    type($('#kind-search'), 'bandit captain'); check('search finds a creature', !!row('Bandit Captain') && !row('Warrior'), null);
    type($('#kind-search'), ''); type($$('.kind-find select')[1], '0.25'); check('the challenge filter works', $$('.kind-row').some(r => /CR 1\/4/.test(r.textContent)) && !$$('.kind-row').some(r => /CR (1|2)$/.test(r.textContent.trim())), null);
    type($$('.kind-find select')[1], ''); type($('#kind-search'), 'bandit captain'); row('Bandit Captain').click(); await until(() => n.statBlock);
    check('choosing one fills in the numbers at full health', n.kind.type === 'creature' && n.ac === 15 && comp().hp === comp().maxHP && comp().maxHP === n.maxHP && n.maxHP > 9, { ac: n.ac, hp: comp().hp });
    check('the page leads with attacks; the story is folded', !!$('.npc-page [onclick*="rollActionAttack"]') && !!$('.kind-fold .npc-notes') && !$('.kind-fold .npc-notes').closest('details').open, null);
    const btn = $('.npc-page [onclick*="rollActionAttack"]'); btn.click(); check('the attack button rolls', Object.keys(_actionRolls).length > 0, null);
    check('Undo is offered', /undoKind\(\)/.test(toasts.at(-1)), toasts.at(-1)); undoKind();
    check('Undo brings back the old numbers', !n.statBlock && n.ac === 12 && n.maxHP === 9 && comp().hp === 4, { ac: n.ac, max: n.maxHP, hp: comp().hp });
  });

  await run('class companions', () => {
    const n = setup(); setNpcCompanion('n', true); setCompanionOwners('n', ['a', 'b']);
    const key = Object.values(COMPANION_TEMPLATES).find(t => t.name === 'Steel Defender' && t.edition === '2024')?.key || Object.values(COMPANION_TEMPLATES).find(t => t.name === 'Steel Defender').key;
    pickClassKind('n', key);
    check('it starts on the ticked character of the right class', n.kind.from === 'b', n.kind);
    const hp = n.maxHP; comp().hp = hp - 3; n.ac += 2; const ac = n.ac;
    db.characters.b.level = 9; db.characters.b.classes[0].level = 9; saveData(db);
    check('numbers follow their level-up, and damage stays taken', n.maxHP > hp && comp().maxHP === n.maxHP && comp().hp === n.maxHP - 3, { hp, now: n.maxHP, cur: comp().hp });
    check('a number the GM changed by hand keeps its difference', n.ac === ac, n.ac);
    const before = stableJson([n.statBlock, n.ac, n.maxHP]); deleteCharacterNow('b');
    check('deleting that character leaves the numbers, set by hand', n.kind.from === 'hand' && n.kind.hand.level === 9 && stableJson([n.statBlock, n.ac, n.maxHP]) === before, n.kind);
    setKindOption('n', 'level', '12'); check('set by hand can be changed', stableJson([n.statBlock, n.ac, n.maxHP]) !== before, n.kind);
    const t = Object.values(COMPANION_TEMPLATES).find(x => x.variants && x.grantedBy?.spellLevel); pickClassKind('n', t.key);
    const low = n.maxHP; setKindOption('n', 'spellLevel', String(t.grantedBy.spellLevel + 2)); check('a spirit has forms and grows with the spell level', /Form/.test($('.kind-numbers').textContent) && n.maxHP > low, { low, now: n.maxHP });
  });

  await run('your own stat blocks', () => {
    const n = setup(); openKindPicker('n'); startBlank('n'); button('Save and use').click();
    check('a name is needed', /name first/.test($('.kind-err').textContent), null);
    const name = () => $('.kind-editor input'); type(name(), 'Gate <b>Beast</b>'); button('Add an attack').click();
    button('Save and use').click(); check('an attack needs a name', /no name/.test($('.kind-err').textContent), $('.kind-err')?.textContent);
    const e = $('.kind-entry'); type(e.querySelector('input'), 'Claw'); type(e.querySelector('.is-damage input'), 'lots'); button('Save and use').click();
    check('damage must be readable', /Claw should look like/.test($('.kind-err').textContent), $('.kind-err')?.textContent);
    type($('.is-damage input'), '2d6 + 3'); button('Add damage').click(); button('Save and use').click();
    const id = n.kind?.key; check('it is saved and used', n.kind?.type === 'custom' && !!db.statBlocks[id] && n.statBlock.actions[0].name === 'Claw', n.kind);
    check('names are shown as text, never as page code', !$('.npc-page b b') && /Gate <b>Beast<\/b>/.test($('.npc-page').textContent), null);
    // someone else and an enemy in a fight use it too
    db.npcs.m = { id: 'm', campaignId: 'cK', name: 'Mira', hp: 5, maxHP: 5, ac: 10 }; db.campaigns[0].npcs.push('m'); pickCustomKind('m', id);
    const enemy = { id: 'e', name: 'Beast', type: 'monster', ac: 10, hp: 10, maxHP: 10, conditions: [], statBlock: JSON.parse(JSON.stringify(n.statBlock)) }; db.campaigns[0].initiative.combatants.push(enemy);
    showNpc('n'); editNpcStats('n'); type($$('.is-four input')[1], '44'); button('Save and use').click();
    check('editing it updates everyone using it', n.maxHP === 44 && db.npcs.m.maxHP === 44, [n.maxHP, db.npcs.m.maxHP]); check('…but not an enemy already fighting', enemy.maxHP === 10, enemy.maxHP);
    const say = showConfirm; showConfirm = (m, yes) => yes(); askDeleteStatBlock(id); showConfirm = say;
    check('deleting it leaves their numbers', !db.statBlocks[id] && n.maxHP === 44 && n.kind.type === 'creature' && n.statBlock.actions.length === 1, n.kind);
  });

  await run('copies and combat', async () => {
    const n = setup(); await startFromCreature('n', monsterFullData.findIndex(m => m.name === 'Goblin')); button('Save and use').click();
    check('a copy gets its own name', /^My Goblin/.test(db.statBlocks[n.kind.key].name), db.statBlocks);
    showCampaign('cK', 'initiative'); openMonsterSearchModal(); await until(() => $('.monster-own')); 
    check('your stat blocks are first in monster search', /My Goblin/.test($('.monster-own')?.textContent || ''), $('#monster-results')?.textContent.slice(0, 80));
    $('.monster-own .monster-row')?.click(); check('…and open there', /My Goblin/.test($('#monster-results').textContent), null); closeModal();
    const round = _normalizeImportedDb(JSON.parse(JSON.stringify(db))); check('a backup holds them, and an old backup still opens', Object.keys(round.statBlocks).length === 1 && !!_normalizeImportedDb({ campaigns: [], characters: {} }).statBlocks, null);
  });

  await run('people who level up', () => {
    const n = setup(); setNpcCompanion('n', true); setCompanionOwners('n', ['a']); pickPersonKind('n', 'warrior');
    check('a warrior starts at the party level', /Warrior, level 5/.test(n.statSource) && $('.kind-stepper').textContent.includes('5'), n.statSource);
    check('choices wait in a list', /things? to choose/.test($('.kind-todo').textContent), null);
    const todo = $$('.kind-todo button').length; button('Attacker or Defender').click(); $('#kind-options input').click(); button('Save', $('#kind-options').parentElement).click();
    check('choosing one takes it off the list', $$('.kind-todo button').length === todo - 1 && n.kind.choices.role === 'Attacker', n.kind.choices);
    const hp = n.maxHP; comp().hp = hp - 4; ['a', 'b', 'c'].forEach(x => { db.characters[x].level = 9; db.characters[x].classes[0].level = 9; }); saveData(db);
    check('they level with the party', /level 9/.test(n.statSource) && n.maxHP > hp && comp().hp === n.maxHP - 4, n.statSource);
    setKindLevel('n', 3); check('a level set by hand stays', /level 3/.test(n.statSource) && /Set by hand/.test($('.kind-level').textContent) && n.kind.choices.role === 'Attacker', n.statSource);
    button('Match the party').click(); check('Match the party goes back', n.kind.level === null && /level 9/.test(n.statSource), n.statSource);
    const calm = JSON.stringify(db); saveData(db); renderApp(); saveData(db); check('saving again changes nothing', JSON.stringify(db) === calm, null);
  });

  await run('a mage', async () => {
    const n = setup(); setNpcCompanion('n', true); setCompanionOwners('n', ['a']); pickPersonKind('n', 'mage'); openKindChoice('n', 'spells');
    const names = $$('#kind-options b').map(x => x.textContent); check('only spells they can cast are offered', names.length > 20 && names.includes('Shield') && !names.includes('Fireball') && !names.includes('Cure Wounds'), names.length);
    type($('#kind-option-search'), 'Shield'); $('#kind-options input').click(); button('Save', $('#kind-options').parentElement).click();
    check('the spell is on the page', /Shield/.test($('.companion-spells').textContent), null);
    button('Cast', $('.companion-spells')).click(); await until(() => button('Cast at 1st')); button('Cast at 1st').click();
    check('casting spends a slot', comp().uses['slot:1'] === 1 && $$('.companion-spells .use-pip.spent').length === 1, comp().uses);
    companionRest(comp().id, 'long'); check('a long rest brings it back', !comp().uses['slot:1'], comp().uses);
    const card = sanitizeCompanion(JSON.parse(JSON.stringify(comp())), CONDITIONS); db.companions[card.id] = card;
    currentCharId = 'a'; const html = renderCompanionSheet(card); check('the player sees spells but no secrets', /Shield/.test(html) && !/secret-marker|story-marker/.test(html) && !/secret-marker|story-marker/.test(JSON.stringify(card)), null);
  });

  await run('old NPCs', () => {
    const n = setup(); Object.assign(n, _statBlockFromMonster(monsterFullData.find(m => m.name === 'Knight')), { statSource: 'Knight', ac: 21, maxHP: 77, hp: 50 }); const was = JSON.stringify(n);
    saveData(db); renderApp(); refreshCompanionKinds(); check('an NPC from before keeps every number', JSON.stringify(n) === was, null);
    setNpcCompanion('n', true); check('…as a companion too, without the picker', n.ac === 21 && comp().maxHP === 77 && comp().hp === 50 && !$('#kind-lists'), comp());
  });

  await run('a fight with each kind', () => {
    const kinds = { person: () => pickPersonKind('n', 'warrior'), creature: () => setNpcKind('n', { type: 'creature', key: 'x' }, monsterFullData.find(m => m.name === 'Knight')),
      class: () => pickClassKind('n', Object.values(COMPANION_TEMPLATES).find(t => t.name === 'Steel Defender').key), custom: () => { const f = formFromMonster(monsterFullData.find(m => m.name === 'Wolf')); db.statBlocks.w = { id: 'w', name: 'Mine', form: f }; pickCustomKind('n', 'w'); } };
    for (const [name, choose] of Object.entries(kinds)) for (const companion of [true, false]) {
      const n = setup(); if (companion) { setNpcCompanion('n', true); setCompanionOwners('n', ['a', 'b']); } choose(); if (!companion && name === 'person') continue;   // people who level up are companions
      showCampaign('cK', 'initiative'); quickAddCombatant(companion ? comp().id : 'n', companion ? 'companion' : 'npc'); _confirmQuickAdd(); closeModal();
      const row = getInitiative().combatants[0], i = row?.statBlock?.actions.findIndex(x => parseMonsterAction(x.desc)?.hit != null) ?? -1, label = `${name}${companion ? ' companion' : ' NPC'}`;
      check(`${label}: joins the fight with its own numbers and an attack to roll`, !!row && row.maxHP === n.maxHP && row.ac === n.ac && i >= 0, row && { max: row.maxHP, ac: row.ac, n: [n.maxHP, n.ac], i });
      _combatSel = row.id; renderApp(); const hit = $$('[onclick*="rollActionAttack"]')[0]; _actionRolls = {}; hit?.click(); check(`${label}: rolls in combat`, Object.values(_actionRolls).some(r => r.d20 >= 1), !!hit);
    }
  });

  await run('a backup from before this change', () => {
    const block = name => _statBlockFromMonster(monsterFullData.find(m => m.name === name)), ch = setup() && JSON.parse(JSON.stringify(db.characters.a)); ch.companionIds = ['old'];
    const npcs = { x: { id: 'x', campaignId: 'cK', name: 'Old friend', ac: 14, hp: 3, maxHP: 31, ...block('Knight'), statSource: 'Knight', companionId: 'old' }, y: { id: 'y', campaignId: 'cK', name: 'Old foe', ac: 19, hp: 8, maxHP: 12, ...block('Wolf'), statSource: 'Wolf' } };
    const old = { id: 'old', shareToken: 't', campaignId: 'cK', npcId: 'x', ownerCharId: 'a', playerAccess: 'play', name: 'Old friend', ac: 14, hp: 7, maxHP: 31, tempHP: 2, conditions: ['Prone'], uses: {}, statBlock: block('Knight').statBlock, statSource: 'Knight', legendaryMax: 0 };
    const was = JSON.stringify([npcs, old]);
    db = _normalizeImportedDb({ campaigns: [{ id: 'cK', name: 'Old', characters: ['a'], npcs: ['x', 'y'], journal: [], campaignTab: 'npcs' }], characters: { a: ch }, npcs, companions: { old } }); saveData(db); showNpc('x'); saveData(db);
    check('every NPC and companion number is identical', JSON.stringify([db.npcs, db.companions.old]) === was, null);
    check('its one owner is ticked', $$('.kind-chips [aria-pressed=true]').map(b => b.textContent).join() === 'Aria', null);
  });

  // No sideways scrolling and no small print on a phone
  await pg.setViewport({ width: 390, height: 800 });
  const views = { picker: "openKindPicker('n')", editor: "startFromCreature('n', monsterFullData.findIndex(m => m.name === 'Lich'))", mage: "(cancelStatEdit('n'), closeKindPicker('n'), setNpcCompanion('n', true), toggleWholeParty('n'), pickPersonKind('n','mage'))", npc: "(cancelStatEdit('n'), setup(), setNpcKind('n', {type:'creature',key:'x'}, monsterFullData.find(m => m.name === 'Lich')))" };
  for (const [name, act] of Object.entries(views)) {
    await pg.evaluate(async a => { if (!window.phone) { setup(); window.phone = true; } await eval(a); document.querySelectorAll('details').forEach(d => { d.open = true; }); await new Promise(r => setTimeout(r, 300)); }, act);
    await pg.evaluate(v => { const de = document.documentElement; check(`${v} fits a phone`, de.scrollWidth <= 390, de.scrollWidth);
      const small = [...document.querySelectorAll('.npc-page *')].filter(e => e.offsetParent && [...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13.5); check(`${v} has no tiny text`, !small.length, small.slice(0, 3).map(e => e.outerHTML.slice(0, 90))); }, name);
  }

  const out = await pg.evaluate(() => window.out); out.forEach(l => console.log(l));
  if (errs.length) console.log('FAIL page errors: ' + [...new Set(errs)].join(' | '));
  const bad = out.filter(l => l.startsWith('FAIL')).length + (errs.length ? 1 : 0);
  console.log(`\n${out.length - out.filter(l => l.startsWith('FAIL')).length}/${out.length} passed`);
  await b.close(); process.exit(bad ? 1 : 0);
})();
