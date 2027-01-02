// A made-up campaign with a bit of everything, shared by the redesign's safety tests.
// installSample(page) adds window.sample = { build(), screens } to an app page opened with openApp().
// screens: [group, name, open()] — every view and window. Entries in one group are compared together,
// so a feature may move between the tabs of a screen but not vanish from it.
async function installSample(page) {
  await page.evaluate(async () => {
    let n = 0; uid = () => 'id' + (++n); Math.random = () => 0.42;   // same ids and rolls every run
    showToast = () => {}; _syncRequestListener = () => {}; _showApp();   // requests are set by hand below
    await fetchAllSpells();
    const monsters = await (await fetch('./data/monsters.json?v=3')).json();
    const block = name => _statBlockFromMonster(monsters.find(m => m.name === name));
    const spell = name => ({ ...allSpellsDb.find(s => s.name === name) });
    const pic = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

    const _featByName = name => { const f = Object.values(FEATS_ITEMS_DATA).flat().find(x => x && x.name === name); if (!f) throw new Error('no feat ' + name); return f; };
    const mk = (id, name, race, classes, ed, more = {}) => {
      const lvl = classes.reduce((t, c) => t + c[1], 0);
      const ch = newCharacter(name, race, classes[0][0], lvl);
      ch.id = id; ch.edition = ed; ch.createdAt = 1;
      ch.classes = classes.map(([c, level, subclass = '']) => ({ class: c, level, subclass }));
      ch.abilities = { str: 12, dex: 14, con: 14, int: 15, wis: 16, cha: 13 };
      Object.assign(ch.combat, { maxHP: 40, currentHP: 31, ac: 15 });
      ch.equipment = [{ name: 'Quarterstaff', weight: 4, quantity: 1 }];
      ch.attunedItems = [];
      Object.assign(ch, more); migrateCharacter(ch); return ch;
    };
    window.sample = {
      build() {
        db = { campaigns: [], characters: {}, npcs: {}, companions: {}, statBlocks: {} };
        const fern = mk('pc1', 'Fern', 'Elf', [['Druid', 5, 'Circle of the Moon'], ['Wizard', 3]], '2024', {
          background: 'Hermit', portrait: pic, shareToken: 'tok1', inspiration: true, exhaustionLevel: 1,
          currency: { cp: 14, sp: 32, ep: 1, gp: 87, pp: 2 }, notes: 'Met a hag', personality: 'Quiet',
          equipment: [{ name: 'Quarterstaff', weight: 4, quantity: 1 }, { name: 'Cloak of Protection', _magic: true, attunement: true, rarity: 'uncommon', desc: 'A cloak.' }],
          attunedItems: ['Cloak of Protection'], sessionLog: [{ text: 'Cast Moonbeam', ts: 1 }] });
        fern.spells.known = ['Moonbeam', 'Entangle', 'Detect Magic', 'Starry Wisp', 'Guidance'].map(spell);
        fern.spells.prepared = ['Moonbeam', 'Entangle', 'Detect Magic'].map(spell);
        Object.assign(fern.spells.slots, { 1: 3, 2: 2 }); Object.assign(fern.spells.slotsMax, { 1: 4, 2: 3, 3: 2 });
        fern.activeConcentration = 'Moonbeam'; fern.combat.conditions = ['Prone', { name: 'Poisoned', duration: 3 }];
        fern.featuresList = [...(fern.featuresList || []), { name: 'Old scar', desc: 'Aches in rain.', source: 'custom' }];
        fern.attacks = [{ name: 'Dagger', bonus: '+5', damage: '1d4+2 piercing', type: 'Melee' }, { name: 'Quarterstaff', dice: '1d6', dmgType: 'bludgeoning', auto: true, bonus: '', damage: '', type: 'Melee' }];
        const wren = mk('pc2', 'Wren', 'Tiefling', [['Warlock', 5, 'Fiend Patron']], '2024', { background: 'Sage' });
        wren.spells.known = ['Eldritch Blast', 'Hex'].map(spell);
        Object.assign(wren.spells, { pactSlots: 1, pactSlotsMax: 2, pactSlotLevel: 3 });
        const bo = mk('pc3', 'Bo', 'Human', [['Fighter', 8, 'Battle Master']], '2024', { deathSaves: { successes: 1, failures: 1 } });
        bo.combat.currentHP = 0;
        const kit = mk('pc4', 'Kit', 'Human', [['Monk', 5, 'Warrior of Shadow']], '2024');
        const ada = mk('pc5', 'Ada', 'Dwarf', [['Cleric', 5, 'Life Domain']], '2014', { background: 'Folk Hero' });
        const all = [fern, wren, bo, kit, ada];
        all.forEach(ch => { db.characters[ch.id] = ch; });

        const npc = (id, name, o = {}) => ({ id, campaignId: 'c1', name, race: 'Human', role: 'Guide', location: 'Mill', disposition: 'Friendly', notes: 'Knows the road', ac: 13, hp: 20, maxHP: 22, ...o });
        db.npcs.npc1 = npc('npc1', 'Old Mother Bracken', { disposition: 'Hostile', statBlock: block('Green Hag').statBlock, statSource: 'Green Hag', portrait: pic, legendaryMax: 3 });
        db.npcs.npc2 = npc('npc2', 'Pip', { statBlock: block('Adult Green Dragon').statBlock, statSource: 'Adult Green Dragon', legendaryMax: 3 });
        db.npcs.npc3 = npc('npc3', 'Miller');
        db.companions.comp1 = buildCompanionRecord(db.npcs.npc2, 'pc1', 'c1', 'comp1', 'tokc'); Object.assign(db.companions.comp1, { createdAt: 1, playerAccess: 'full', portrait: pic });
        db.npcs.npc2.companionId = 'comp1'; fern.companionIds = ['comp1'];

        const mon = (id, name, src, init, o = {}) => ({ id, name, initiative: init, ac: 14, hp: 22, maxHP: 22, type: 'monster', conditions: [], notes: '', tempHP: 0, statBlock: block(src).statBlock, ...o });
        db.campaigns.push({ id: 'c1', name: 'The Hollow Wood', description: 'A dark wood', characters: all.map(c => c.id), npcs: ['npc1', 'npc2', 'npc3'],
          journal: [{ id: 'j1', date: '2026-01-02', title: 'The mill', body: 'We found it.', createdAt: 1 }], campaignTab: 'characters',
          initiative: { round: 2, currentIndex: 1, combatId: 'fight1', autoApply: false, log: [...['Dire Wolf added', 'Fern added', 'Dragon added', 'Pip added', 'Dead Rat added'].map(text => ({ round: 1, text, ts: 1 })), { round: 2, text: 'Fireball', ts: 1, undoId: 'u1' }],
            undo: [{ id: 'u1', text: 'Fireball', snapshots: [{ cbId: 'cb1', name: 'Dire Wolf', hp: 22, tempHP: 0, conditions: [] }] }],
            combatants: [ mon('cb1', 'Dire Wolf', 'Dire Wolf', 19, { conditions: ['Prone', { name: 'Restrained', duration: 2 }], notes: 'Hungry' }),
              { id: 'cb2', charId: 'pc1', name: 'Fern', initiative: 17, ac: 15, hp: 31, maxHP: 40, type: 'player', conditions: [], notes: '', tempHP: 4, _concCheck: { dc: 10, spell: 'Moonbeam' } },
              mon('cb3', 'Dragon', 'Adult Green Dragon', 12, { legendaryMax: 3, legendaryUsed: 1, hp: 90, maxHP: 200 }),
              { id: 'cb4', companionId: 'comp1', name: 'Pip', initiative: 11, ac: 13, hp: 20, maxHP: 22, type: 'npc', conditions: [], notes: '', tempHP: 0, statBlock: block('Wolf').statBlock },
              mon('cb5', 'Dead Rat', 'Rat', 2, { hp: 0, maxHP: 1 }) ] } });
        // Each kind: a mage everyone travels with, a class companion using Kit's numbers, and someone with the GM's own stat block
        const own = formFromMonster(monsters.find(m => m.name === 'Green Hag')); own.name = 'My Hag'; own.entries.push({ section: 'reactions', kind: 'text', name: 'Dodge', uses: 1, desc: 'Steps aside.' });
        db.statBlocks = { sb1: { id: 'sb1', name: 'My Hag', form: own, createdAt: 1, updatedAt: 1 } };
        db.npcs.npc4 = npc('npc4', 'Ilse', { kind: { type: 'person', key: 'mage', level: 9, base: null, choices: { save: 'int', cantrips: [{ n: 'Fire Bolt', l: 0 }], spells: [{ n: 'Shield', l: 1 }] } } });
        db.npcs.npc5 = npc('npc5', 'Bramble', { kind: { type: 'class', key: Object.keys(COMPANION_TEMPLATES).find(k => COMPANION_TEMPLATES[k].name === 'Bestial Spirit'), from: 'hand', hand: { level: 7, mod: 3 }, spellLevel: 3 } });
        db.npcs.npc6 = npc('npc6', 'Grizel', { kind: { type: 'custom', key: 'sb1' } });
        ['npc4', 'npc5'].forEach((n, i) => { const c = 'comp' + (i + 4), who = i ? [] : all.map(x => x.id); db.companions[c] = Object.assign(buildCompanionRecord(db.npcs[n], who, 'c1', c, 'tok' + c), { createdAt: 1, wholeParty: !i }); db.npcs[n].companionId = c; who.forEach(x => { db.characters[x].companionIds = [...(db.characters[x].companionIds || []), c]; }); });
        db.campaigns[0].npcs.push('npc4', 'npc5', 'npc6');
        ['npc4', 'npc5', 'npc6'].forEach(n => _applyNumbers(db.npcs[n], _kindNumbers(db.npcs[n]), true));
        db.campaigns.push({ id: 'c2', name: 'Empty', description: '', characters: [], npcs: [], journal: [], campaignTab: 'initiative', initiative: null });
        currentCampaignId = 'c1';
        addOwnCompanion('pc1', 'Owl|XMM'); Object.assign(fern.ownCompanions[0], { id: 'own1', name: 'Moss' });
        db.campaigns.forEach(migrateCampaign);
        _addOwnToCombat('pc1', 'own1', 17);
      },
    };
    const gm = () => { localStorage.removeItem(TABLE_MODE_KEY); _tblSide = ''; IS_PLAYER_VIEW = false; _pvCharId = null; _reqList = []; closeModal(); document.getElementById('modal-content').innerHTML = ''; currentCampaignId = 'c1'; };
    const sheet = id => () => { gm(); showCharacter(id); };
    const player = id => { gm(); IS_PLAYER_VIEW = true; _pvCharId = id; currentCharId = id; currentView = 'character'; _pvTab = 'character'; renderApp(); };
    const tab = t => () => { gm(); showCampaign('c1', t); };
    const win = (name, before, open) => ['window ' + name, name, async () => { before(); await open(); }];
    const I = () => getInitiative().combatants;
    const S = sample.screens = [];
    S.push(['campaigns', 'list', () => { gm(); showCampaigns(); }]);
    ['characters', 'npcs', 'journal'].forEach(t => S.push(['campaign', t, tab(t)]));
    // The 3D map and its drawers, without asking the picture site for anything
    const map = (side, camp = 'c1') => () => { gm(); artUrl = () => null; _tblSide = side; localStorage.setItem(TABLE_MODE_KEY, 'map'); showCampaign(camp, 'initiative'); };
    ['', 'panel', 'fight', 'maps', 'scenes'].forEach(side => S.push(['campaign', 'map ' + side, map(side)])); S.push(['campaign', 'map without a fight', map('', 'c2')]);
    S.push(['campaign', 'empty fight', () => { gm(); showCampaign('c2', 'initiative'); }]);
    ['pc1', 'pc2', 'pc3', 'pc4', 'pc5'].forEach(id => S.push(['sheet', id, sheet(id)]));
    const spells = (id, view) => () => { _spv = { ..._SP_START, f: { ..._SP_FILTERS }, char: id, ...view }; sheet(id)(); };
    S.push(['sheet', 'spells by level', spells('pc1', { group: 'level' })], ['sheet', 'spell totals', spells('pc2', { adjust: true })], ['sheet', 'spell search', spells('pc1', { q: 'shield' })],
      ['sheet', 'a spell opened', spells('pc1', { open: 'own|Druid|Moonbeam' })], ['sheet', 'choose spells', spells('pc1', { choose: 'Druid' })], ['sheet', 'choose Wizard spells', spells('pc1', { choose: 'Wizard' })],
      ['sheet', 'swap a spell', spells('pc1', { choose: 'Druid', swap: 'Circle of the Moon|Moonbeam' })], ['sheet', 'spells again', spells('pc1', {})]);
    S.push(['sheet', 'class editor', () => { sheet('pc1')(); mcEditIdx = null; toggleClassEditor(0); }]);
    S.push(['sheet player', 'sheet', () => { mcEditIdx = null; player('pc1'); }]);
    S.push(['sheet player', 'companion tab', () => { player('pc1'); pvShowTab('comp1'); }]);
    const req = () => { _reqCampaign = 'c1'; _reqList = [{ id: 'r1', fromName: 'Wren', note: 'Fireball', kind: 'damage', save: { ability: 'DEX', dc: 15, onSave: 'half' }, targets: [{ cbId: 'cb1', parts: [{ amount: 28, type: 'fire' }] }, { cbId: 'cb3', parts: [{ amount: 28, type: 'fire' }] }] }]; };
    S.push(['combat', 'fight', () => { tab('initiative')(); req(); renderApp(); }]);
    S.push(['combat', 'open rows', () => { tab('initiative')(); _combatLogOpen = true; _combatStatOpen = true; _combatSel = I()[0].id; renderApp(); }]);
    [0, 1, 2, 3, 4, 5].forEach(i => S.push(['combat', 'side panel ' + i, () => { tab('initiative')(); selectCombatant(i); }]));
    S.push(['combat', 'what players see', () => { tab('initiative')(); toggleCombatPreview(); }]);
    S.push(['combat', 'closed rows', () => { _combatLogOpen = _combatStatOpen = false; _combatSel = null; tab('initiative')(); }]);
    S.push(['combat player', 'fight', () => { player('pc1'); _pvReqs = [{ id: 'r2', combatId: 'fight1', note: 'Dagger', kind: 'damage', targets: [{ cbId: 'cb1' }] }]; showCampaign('c1', 'initiative'); }]);
    ['npc1', 'npc2', 'npc3'].forEach(id => S.push(['npc', id, () => { gm(); showNpc(id); }]));
    // The NPC page as each kind of companion, the picker and the editor
    const npcPage = (id, then = () => {}) => () => { gm(); _confirmEndCompanion = null; _kindUi = { npc: null }; showNpc(id); ['edit', 'block', 'story', 'fight', 'choices'].forEach(f => kindFold(f, true)); then(); renderApp(); };
    S.push(['npc', 'mage', npcPage('npc4')], ['npc', 'class companion', npcPage('npc5')], ['npc', 'own stat block', npcPage('npc6')],
      ['npc', 'picker', npcPage('npc4', () => openKindPicker('npc4'))], ['npc', 'start from something', npcPage('npc4', () => startCopying('npc4'))],
      ['npc', 'editor', npcPage('npc6', () => editNpcStats('npc6'))], ['npc', 'editor error', npcPage('npc6', () => { editNpcStats('npc6'); _edit().form.name = ''; saveStatBlock('npc6'); })],
      ['npc', 'switching off', npcPage('npc4', () => setNpcCompanion('npc4', false))]);
    const fight = tab('initiative'), pc1 = sheet('pc1'), pc2 = sheet('pc2'), pc3 = sheet('pc3');
    S.push(
      win('new campaign', tab('characters'), () => openNewCampaignModal()), win('edit campaign', tab('characters'), () => openEditCampaignModal('c1')),
      win('new npc', tab('npcs'), () => openNewNpcModal()), win('share', tab('characters'), () => openShareModal('pc1')),
      win('npc stat block', () => { gm(); showNpc('npc3'); }, () => openNpcStatBlockPicker('npc3')),
      win('kind choice', npcPage('npc4'), () => openKindChoice('npc4', 'spells')), win('kind ability', npcPage('npc4'), () => openKindChoice('npc4', 'asi4')),
      win('companion spell', npcPage('npc4'), () => openCompanionSpell('comp4', 'Shield', 1)),
      win('magic item randomizer', tab('characters'), () => openMagicItemRandomizer()),
      win('add combatant', fight, () => openAddCombatantModal()), win('quick add', fight, () => quickAddCombatant('pc2', 'player')),
      win('monster search', fight, () => openMonsterSearchModal()), win('area damage', fight, () => openAoeDamageModal()),
      win('condition picker', fight, () => openConditionPicker(0)), win('condition rules', fight, () => openConditionRef('Prone', 0)),
      win('exhaustion rules', fight, () => openConditionRef('Exhausted', 0)),
      win('send request', () => { player('pc1'); showCampaign('c1', 'initiative'); }, () => openSendRequestModal()),
      win('own companion', pc1, () => openOwnCompanionModal('pc1', 'own1')), win('add companion', pc1, () => openAddOwnCompanionModal('pc1')),
      win('picture framer', pc1, () => openPortraitFramer()), win('picture crop', pc1, () => openPortraitCropModal(pic)),
      win('ac calculator', pc1, () => openACCalcModal()), win('subclass', pc1, () => openSubclassModal('pc1')),
      win('cast', pc1, () => openCastModal('Moonbeam', 2)), win('custom spell', pc1, () => openCustomSpellModal()),
      win('class features', pc1, () => openClassFeaturesModal('pc1', 'Druid')), win('feat browser', pc1, () => openFeatBrowser()),
      win('invocations', pc2, () => openClassOptionPicker(classOptionGroups(db.characters.pc2)[0].key)),
      win('maneuvers', pc3, () => openClassOptionPicker(classOptionGroups(db.characters.pc3)[0].key)),
      win('magic initiate', pc1, () => openMagicInitiatePicker({ ..._featByName('Magic Initiate') })),
      win('fey touched', pc1, () => openSpellFeatPicker({ ..._featByName('Fey Touched') })),
      win('magic item browser', pc1, () => openMagicItemBrowser()), win('new resource', pc1, () => openResourceEditModal(-1)),
      win('edit resource', pc1, () => openResourceEditModal(0)),
      win('short rest', pc1, () => openShortRestDialog()), win('weapon picker', pc1, () => openWeaponPicker()),
      win('cantrip picker', pc1, () => openCantripPicker()), win('level up', pc1, () => openLevelModal()),
      win('multiclass skill', pc1, () => openMulticlassSkillModal('pc1', 'Bard', { count: 1 })),
      win('starting proficiencies', pc1, () => openStartingProfsModal(db.characters.pc1)),
      win('character panel', pc1, () => openCharPanel()));
    for (let i = 0; i <= 8; i++) S.push(['window wizard', 'step ' + i, () => { closeCharPanel(); tab('characters')(); if (i === 0) openCharWizard(); Object.assign(wizardData, { name: 'New', class: 'Wizard', level: 3 }); renderWizardStep(i); }]);
  });
}
module.exports = { installSample };
