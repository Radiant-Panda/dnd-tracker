// Run: node tests/companion-kinds.test.js
const assert = require('assert'), path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..'), K = require(path.join(root, 'companion-kind-rules.js')), C = require(path.join(root, 'companion-rules.js'));
const S = require(path.join(root, 'data', 'sidekicks.js')), { parseMonsterAction } = require(path.join(root, 'attack-rules.js'));
const monsters = require(path.join(root, 'data', 'monsters.json'));
const T = new Function(fs.readFileSync(path.join(root, 'data', 'companion_templates.js'), 'utf8') + ';return COMPANION_TEMPLATES')();
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message.split('\n').slice(0, 12).join('\n    ')); } }
const eq = assert.deepStrictEqual;
const person = (role, level, choices = {}, base) => K.resolveSidekick(S, { key: role, base, choices }, level);
const entry = (r, name) => ['traits', 'actions', 'bonus_actions', 'reactions'].flatMap(s => r.monster[s]).find(a => a.name.startsWith(name));

// ── Sharing ──
test('owners: new cards use the list, old cards their single owner', () => {
  eq(C.companionOwnerIds({ ownerCharIds: ['a', 'b'], ownerCharId: 'a' }), ['a', 'b']);
  eq(C.companionOwnerIds({ ownerCharId: 'a' }), ['a']);
  eq(C.companionOwnerIds({ ownerCharIds: [], ownerCharId: null }), []);
  eq(C.companionOwnerIds(null), []);
});
test('a new card keeps the single owner too, so the previous version still works', () => {
  const r = C.buildCompanionRecord({ id: 'n', name: 'Bram' }, ['a', 'b'], 'c', 'id', 'tok');
  eq([r.ownerCharIds, r.ownerCharId, r.wholeParty], [['a', 'b'], 'a', false]);
  eq(C.buildCompanionRecord({ id: 'n' }, 'a', 'c', 'id', 'tok').ownerCharIds, ['a']);
  eq(C.buildCompanionRecord({ id: 'n' }, [], 'c', 'id', 'tok').ownerCharId, null);
});
const card = o => ({ hp: 20, maxHP: 30, tempHP: 0, conditions: [], uses: {}, ...o });
test('two players\' damage adds up instead of overwriting', () => {
  eq(C.mergeCompanionChange(card({ hp: 15 }), card(), { hp: 14, tempHP: 0 }, { damage: 6 }), { hp: 9, tempHP: 0 });
  eq(C.mergeCompanionChange(card({ hp: 15, tempHP: 4 }), card(), { hp: 14, tempHP: 0 }, { damage: 6 }), { hp: 13, tempHP: 0 });
  eq(C.mergeCompanionChange(card({ hp: 2 }), card(), { hp: 14 }, { damage: 6 }).hp, 0);
  eq(C.mergeCompanionChange(card({ hp: 28 }), card(), { hp: 25 }, { heal: 5 }), { hp: 30 });
});
test('a long rest still means full health', () => eq(C.mergeCompanionChange(card({ hp: 3 }), card(), { hp: 30, tempHP: 0 }, {}), { hp: 30, tempHP: 0 }));
test('conditions and uses from two players are both kept', () => {
  eq(C.mergeCompanionChange(card({ conditions: ['Prone'] }), card(), { conditions: ['Poisoned'] }, {}).conditions, ['Prone', 'Poisoned']);
  eq(C.mergeCompanionChange(card({ conditions: ['Prone', 'Poisoned'] }), card({ conditions: ['Prone'] }), { conditions: [] }, {}).conditions, ['Poisoned']);
  eq(C.mergeCompanionChange(card({ uses: { a: 1, b: 2 } }), card(), { uses: { a: 1 } }, {}).uses, { a: 2, b: 2 });
  eq(C.mergeCompanionChange(card({ uses: { a: 3 } }), card({ uses: { a: 1 } }), { uses: { a: 0 } }, {}).uses, { a: 0 });
});
test('other changes, such as a picture, go through as they are', () => eq(C.mergeCompanionChange(card(), card(), { portrait: 'x' }, {}), { portrait: 'x' }));
test('spell lists and slots on a card are cleaned', () => {
  const evil = '<img src=x>';
  const c = C.sanitizeCompanion({ uses: { 'slot:1': 'x', 'slot:2': 1 }, statBlock: { spellcasting: { ability: evil, atk: evil, dc: '13', mod: 2, slots: { 1: '4', 9: 3, x: 2 }, cantrips: [evil, 5, { a: 1 }], spells: Array(200).fill({ n: 'Bless', l: '1' }), school: evil } } }, []);
  const s = c.statBlock.spellcasting;
  eq([s.ability, s.atk, s.dc, s.slots, s.school], ['int', 0, 13, { 1: 4 }, null]);
  assert(s.spells.length <= 60 && s.spells[0].l === 1); eq(s.cantrips, [{ n: evil, l: 0 }]); eq(c.uses, { 'slot:1': 0, 'slot:2': 1 });
  eq(C.sanitizeCompanion({ statBlock: { spellcasting: 'x' } }, []).statBlock.spellcasting, undefined);
});
test('"2 Uses" abilities get two, back on a short rest', () => eq(C.parseUses({ bonus_actions: [{ name: 'Second Wind (2 Uses; Recharges after a Short or Long Rest)', desc: '' }] }).map(d => [d.label, d.max, d.restore]), [['Second Wind', 2, 'short']]));

// ── Health when the maximum changes ──
test('max HP up raises HP by the same; down only caps it', () => { eq(K.carryHP(5, 11, 17), 11); eq(K.carryHP(11, 11, 8), 8); eq(K.carryHP(5, 11, 8), 5); });

// ── People who level up ──
test('warrior: HP, AC and hit bonus at 1, 5, 11 and 20', () => {
  // Guard: 2d8+2 = 11 HP, AC 16, Spear +3. Each level adds 5 + Con 1. Attacker adds 2 to hit, level 10 adds 1 AC.
  const at = l => { const r = person('warrior', l, { role: 'Attacker' }); return [r.hp, r.ac, parseMonsterAction(entry(r, 'Spear').desc).hit]; };
  eq([at(1), at(5), at(11), at(20)], [[11, 16, 5], [35, 16, 6], [71, 17, 7], [125, 17, 9]]);
});
test('warrior features arrive at the book\'s levels', () => {
  const names = l => { const r = person('warrior', l, { role: 'Attacker' }); return ['Second Wind', 'Improved Critical', 'Extra Attack', 'Battle Readiness', 'Improved Defense', 'Indomitable'].filter(n => entry(r, n)).length; };
  eq([1, 2, 3, 6, 7, 10, 11].map(names), [0, 1, 2, 3, 4, 5, 6]);
  const uses = l => C.parseUses(person('warrior', l).monster).map(u => [u.label, u.max, u.restore]);
  eq(uses(11), [['Indomitable', 1, 'long'], ['Second Wind', 1, 'short']]); eq(uses(20), [['Indomitable', 2, 'long'], ['Second Wind', 2, 'short']]);
  eq(person('warrior', 2).critOn, 20); eq(person('warrior', 3).critOn, 19);
});
test('a Defender gets the reaction and no bonus to hit', () => {
  const r = person('warrior', 1, { role: 'Defender' });
  eq(parseMonsterAction(entry(r, 'Spear').desc).hit, 3); assert(r.monster.reactions.some(a => a.name === 'Defender'));
});
test('expert: HP, skills and expertise', () => {
  const r = person('expert', 5, { save: 'dex', skills: ['Acrobatics', 'Deception'], expertise3: ['Acrobatics', 'Deception'] });
  eq(r.hp, 16 + 4 * 6); eq(r.ac, 13);
  // Scout: Dex 14, Cha 11. PB 3 at level 5: Acrobatics 2 + 6, Deception 0 + 6; the Scout's own expertise (Stealth +6) goes to +8
  eq(r.monster.skills, 'Acrobatics +8, Deception +6, Nature +6, Perception +7, Stealth +8, Survival +7'); eq(r.monster.saving_throws, 'DEX +5');
  eq(r.monster.senses, 'Passive Perception 17');
  eq([1, 2, 6, 7, 11, 14].map(l => ['Helpful', 'Cunning Action', 'Coordinated Strike', 'Evasion', 'Inspiring Help', 'Reliable Talent'].filter(n => entry(person('expert', l), n)).length), [1, 2, 3, 4, 5, 6]);
});
test('expert: HP and hit at 1, 11 and 20', () => eq([1, 11, 20].map(l => { const r = person('expert', l); return [r.hp, parseMonsterAction(entry(r, 'Longbow').desc).hit]; }), [[16, 4], [76, 6], [130, 8]]));
test('casters: slots, cantrips and known spells come from the book\'s table', () => {
  const at = (l, role = 'healer') => { const s = person(role, l).spellcasting; return [s.slots, s.cantripsKnown, s.spellsKnown, s.dc, s.atk]; };
  eq(at(1), [{ 1: 2 }, 2, 1, 12, 4]); eq(at(5), [{ 1: 4, 2: 2 }, 3, 4, 13, 5]); eq(at(11), [{ 1: 4, 2: 3, 3: 3 }, 4, 7, 14, 6]); eq(at(20), [{ 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, 4, 11, 16, 8]);
  eq([person('mage', 1).spellcasting.ability, person('prodigy', 1).spellcasting.ability, at(1, 'mage')[3], at(1, 'prodigy')[3]], ['int', 'cha', 10, 10]);
  eq([1, 5, 11, 20].map(l => person('mage', l).hp), [9, 29, 59, 104]);
  eq([6, 14, 20].map(l => ['Potent Cantrips', 'Empowered Spells', 'Focused Casting'].filter(n => entry(person('prodigy', l), n)).length), [1, 2, 3]);
});
test('ability increases change attacks, saves, AC, HP and skills that use the score', () => {
  const plain = person('expert', 4), dex = person('expert', 4, { save: 'dex', asi4: ['dex', 'dex'] });
  eq([plain.ac, dex.ac], [13, 14]);
  eq(parseMonsterAction(entry(dex, 'Shortsword').desc).damage[0].parts[0].dice, '1d6+3'); eq(parseMonsterAction(entry(dex, 'Shortsword').desc).hit, 5);
  eq(dex.monster.saving_throws, 'DEX +5'); assert(/Stealth \+7/.test(dex.monster.skills)); eq(dex.monster.dex, 16);
  // Con 12 → 14: one more for each of the scout's 3 hit dice and the 3 levels after the first
  eq(person('expert', 4, { asi4: ['con', 'con'] }).hp, plain.hp + 6);
  eq(person('warrior', 4, { asi4: ['str', 'con'] }).monster.str, 14);
});
test('an ability score stops at 20', () => eq(person('warrior', 19, Object.fromEntries([4, 8, 12, 14, 16, 19].map(l => ['asi' + l, ['str', 'str']]))).monster.str, 20));
test('choices wait in a list and never block', () => {
  const ids = (role, l, c) => person(role, l, c).todo.map(t => t.id);
  eq(ids('warrior', 1), ['role', 'save', 'skills']); eq(ids('warrior', 8, { role: 'Attacker', save: 'str', skills: ['Athletics', 'Nature'], asi4: ['str', 'str'] }), ['asi8']);
  eq(ids('expert', 18), ['save', 'skills', 'expertise3', 'asi4', 'asi8', 'asi10', 'asi12', 'expertise15', 'asi16', 'save18']);
  eq(ids('mage', 14), ['save', 'skills', 'cantrips', 'spells', 'asi4', 'asi8', 'asi12', 'school']);
  eq(ids('mage', 1, { save: 'int', skills: ['Arcana', 'History'], cantrips: [{ n: 'Light', l: 0 }, { n: 'Fire Bolt', l: 0 }], spells: [{ n: 'Sleep', l: 1 }] }), []);
});
test('going down a level hides later choices without losing them', () => {
  const choices = { role: 'Attacker', save: 'str', skills: ['Athletics', 'Nature'], asi4: ['str', 'str'] }, low = person('warrior', 3, choices);
  eq([low.monster.str, low.todo.length, choices.asi4], [13, 0, ['str', 'str']]);
  const spells = [{ n: 'Sleep', l: 1 }, { n: 'Shield', l: 1 }, { n: 'Bless', l: 1 }, { n: 'Web', l: 2 }, { n: 'Blur', l: 2 }];
  eq(person('mage', 5, { spells }).spellcasting.spells.length, 4); eq(person('mage', 2, { spells: spells.slice(2) }).spellcasting.spells, [{ n: 'Bless', l: 1 }]);
});
test('bad or repeated choices are ignored', () => {
  const r = person('warrior', 4, { role: 'constructor', save: 'cha', skills: ['Athletics', 'Athletics', 'Stealth', 'Perception'], asi4: ['zzz', 'str'] });
  eq([r.monster.saving_throws, r.monster.str], ['', 13]); eq(r.monster.skills, 'Athletics +3, Perception +2'); eq(r.todo.map(t => t.id), ['role', 'save', 'skills', 'asi4']);
});
test('a base with its own saves and DCs grows with proficiency', () => {
  const base = { ...S.bases.Guard, saving_throws: 'CON +3', actions: [{ name: 'Bola', desc: 'dex DC 11, one target. Failure: 5 (1d6 + 2) Bludgeoning damage.' }] }, r = person('warrior', 9, {}, { monster: base });
  eq(r.monster.saving_throws, 'CON +5'); assert(/DC 13/.test(r.monster.actions[0].desc), r.monster.actions[0].desc);
});
test('the book\'s limit on who can be a sidekick', () => {
  const m = n => monsters.find(x => x.name === n);
  eq([K.canBeSidekick(m('Wolf'), S.roles.warrior), K.canBeSidekick(m('Wolf'), S.roles.mage), K.canBeSidekick(m('Adult Red Dragon'), S.roles.warrior), K.canBeSidekick(m('Goblin'), S.roles.expert)], [true, false, false, true]);
});
test('party level is the average, rounded down', () => { eq(K.partyLevel([{ level: 5 }, { level: 4 }, { level: 4 }]), 4); eq(K.partyLevel([]), 1); });
test('what comes next', () => { eq(person('warrior', 5).next, { level: 6, name: 'Extra Attack' }); eq(person('warrior', 20).next, null); eq(person('mage', 3).next, { level: 4, name: 'an ability increase' }); });

// ── From a class or spell ──
const hero = (cls, level, ab) => ({ level, class: cls, classes: [{ class: cls, level }], abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...ab } });
test('Steel Defender uses the chosen character\'s numbers', () => {
  const r = K.resolveClassKind(T['Steel Defender|TCE'], {}, hero('Artificer', 7, { int: 18 }));
  eq([r.hp, r.ac], [2 + 4 + 35, 15]); eq(parseMonsterAction(r.monster.actions.find(a => /Rend/.test(a.name)).desc).hit, 7);
});
test('…or numbers set by hand', () => eq(K.resolveClassKind(T['Steel Defender|TCE'], { hand: { level: 5, mod: 3 } }, null).hp, 2 + 3 + 25));
test('spirits follow the spell level and the form', () => {
  const r = (v, sl) => { const x = K.resolveClassKind(T['Bestial Spirit|XPHB'], { variant: v, spellLevel: sl, hand: { level: 5, mod: 3 } }, null); return [x.hp, x.ac]; };
  eq([r('Air', 2), r('Land', 4)], [[20, 13], [40, 15]]); eq(r(undefined, undefined), [20, 13]);
});
test('which companions need someone\'s numbers', () => {
  eq(K.classKindNeeds(T['Owl|XMM']).length, 0); assert(K.classKindNeeds(T['Steel Defender|TCE']).includes('Intelligence'));
});
test('every class and spell companion gives finished numbers and readable attacks', () => {
  const bad = [];
  Object.values(T).forEach(t => [undefined, ...(t.variants || [])].forEach(variant => {
    const r = K.resolveClassKind(t, { variant, hand: { level: 9, mod: 3 } }, null), all = JSON.stringify(r.monster);
    if (!(r.hp > 0 && r.ac > 0) || /\{\{|your spell attack modifier/.test(all)) bad.push(t.key + '/' + variant);
  }));
  eq(bad, []);
});

// ── Your own stat blocks ──
const norm = s => String(s || '').toLowerCase().replace(/to hit to hit/g, 'to hit').replace(/\s+/g, ' ').trim();
test('all 1,067 monsters survive being copied, saved and loaded', () => {
  let structured = 0, attacks = 0; const bad = [];
  for (const m of monsters) {
    const back = K.monsterFromForm(JSON.parse(JSON.stringify(K.formFromMonster(m))));
    for (const s of ['traits', 'actions', 'bonus_actions', 'reactions', 'legendary_actions']) {
      const a = (m[s] || []).map(x => norm(x.name) + '|' + norm(x.desc)), b = back[s].map(x => norm(x.name) + '|' + norm(x.desc));
      if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(m.name + ' ' + s);
      (m[s] || []).forEach((x, i) => { if (JSON.stringify(parseMonsterAction(x.desc)) !== JSON.stringify(parseMonsterAction(back[s][i].desc))) bad.push(m.name + ' rolls ' + x.name); });
    }
    for (const k of ['ac', 'hp', 'speed', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'saving_throws', 'skills', 'senses', 'languages', 'resistances', 'immunities', 'vulnerabilities', 'condition_immunities', 'cr', 'size', 'type', 'legendary_count']) if (String(m[k] ?? '') !== String(back[k] ?? '')) bad.push(`${m.name} ${k}: ${m[k]} -> ${back[k]}`);
    attacks += (m.actions || []).filter(a => /[+-]\d+ to hit/.test(a.desc)).length; structured += K.formFromMonster(m).entries.filter(e => e.kind === 'attack').length;
  }
  eq(bad.slice(0, 8), []); assert(structured / attacks > 0.8, `${structured} of ${attacks} attacks get boxes`); console.log(`    (${structured} of ${attacks} attacks fill the boxes, the rest stay as text)`);
});
test('a stat block already on an NPC can be copied', () => {
  const g = S.bases.Scout, card2 = { name: 'Pip', ac: 14, maxHP: 20, legendaryMax: 0, statBlock: { size: 'Small', type: 'humanoid', alignment: 'Neutral', hit_points_roll: '3d8 + 3', speed: '30 ft.', strength: 11, dexterity: 14, constitution: 12, intelligence: 11, wisdom: 13, charisma: 11, damage_resistances: ['cold', 'fire'], challenge_rating: '1/2', actions: g.actions, senses: { passive_perception: 9 } } };
  const m = K.monsterFromCard(card2); eq([m.ac, m.hp, m.dex, m.resistances, m.senses, m.traits], [14, 20, 14, 'cold, fire', 'passive perception 9', []]);
});
test('a new attack rolls to hit and for every damage line', () => {
  const f = { ...K.blankForm(), name: 'Ash', entries: [{ section: 'actions', kind: 'attack', name: 'Claw', hit: 5, reach: 'reach 5 ft.', damage: [{ dice: '1d6+2', type: 'slashing' }, { dice: '3', type: 'fire' }], note: 'The target glows.' }, { section: 'traits', kind: 'text', name: 'Blink', uses: 3, desc: 'Gone.' }] };
  const m = K.monsterFromForm(f), a = parseMonsterAction(m.actions[0].desc);
  eq(a.hit, 5); eq(a.damage[0].parts, [{ dice: '1d6+2', type: 'slashing' }, { flat: 3, type: 'fire' }]); assert(/glows\.$/.test(m.actions[0].desc));
  eq(C.parseUses(m).map(u => [u.label, u.max]), [['Blink', 3]]);
});
test('a form is checked before it is saved', () => {
  const f = o => ({ ...K.blankForm(), name: 'Ash', ...o }), atk = o => ({ entries: [{ section: 'actions', kind: 'attack', name: 'Claw', hit: 3, reach: '', damage: [{ dice: '1d6 + 2', type: 'slashing' }], note: '', ...o }] });
  eq(K.formError(f({ name: ' ' })), 'Give it a name first.'); eq(K.formError(f(atk({ name: '' }))), 'One of the attacks has no name.');
  eq(K.formError(f(atk({ damage: [{ dice: 'lots', type: 'fire' }] }))), 'The damage for Claw should look like 1d6 + 2.'); eq(K.formError(f(atk())), ''); eq(K.formError(f(atk({ damage: [] }))), '');
});
test('silly numbers in a form become sensible ones', () => { const m = K.monsterFromForm({ ...K.blankForm(), name: 'X', ac: '', hp: '-4', str: 'abc' }); eq([m.ac, m.hp, m.str], [10, 1, 10]); });
test('comparing ignores the order things are stored in', () => eq(K.stableJson({ b: 1, a: [{ d: 1, c: undefined }] }), K.stableJson({ a: [{ d: 1 }], b: 1 })));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
