// Unit tests for what players are told about a campaign. Run: node tests/player-copy.test.js
const assert = require('assert');
const { rowMark, playersCopy, campaignFromCopy, isPlayerLeftover } = require('../player-copy-rules.js');
let passed = 0, failed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message); } };

const camp = () => ({ id: 'c1', name: 'Hollow Wood', description: 'A dark wood', setupToken: 'SECRET-token', characters: ['SECRET-pc1', 'SECRET-pc2'], npcs: ['SECRET-npc'], activeCharId: 'SECRET-pc1', campaignTab: 'journal',
  journal: [{ title: 'SECRET journal', body: 'SECRET' }], futureField: 'SECRET',
  initiative: { combatId: 'f1', round: 3, currentIndex: 1, autoApply: true, log: [{ text: 'SECRET log', undoId: 'u' }], undo: [{ hp: 99, x: 'SECRET' }],
    combatants: [
      { id: 'r1', charId: 'SECRET-pc1', name: 'Fern', type: 'player', initiative: 20, ac: 15, hp: 31, maxHP: 40, tempHP: 2, conditions: ['Prone', { name: 'Poisoned', duration: 3 }], notes: 'SECRET', _concCheck: { spell: 'Moonbeam', dc: 12, x: 'SECRET' } },
      { id: 'r2', name: 'Hag', type: 'monster', initiative: 12, ac: 17, hp: 41, maxHP: 82, tempHP: 7, conditions: ['Blinded'], notes: 'SECRET', statBlock: { type: 'SECRET' }, legendaryMax: 3, legendaryUsed: 1, mystery: 'SECRET' },
      { id: 'r3', npcId: 'SECRET-npc', name: 'Miller', type: 'npc', initiative: 9, ac: 13, hp: 0, maxHP: 22, conditions: [] },
      { id: 'r4', companionId: 'SECRET-comp', name: 'Pip', type: 'npc', initiative: 8, ac: 13, hp: 20, maxHP: 22, conditions: [], statBlock: { x: 'SECRET' } },
      { id: 'r5', ownCompanion: { charId: 'SECRET-pc2', companionId: 'SECRET-own' }, name: 'Owl', type: 'companion', initiative: 7, ac: 11, hp: 1, maxHP: 1, conditions: [] },
      { id: 'r6', name: 'Wall', type: 'monster', initiative: 1, hp: 0, maxHP: 0, ac: 10 },
    ] } });

test('nothing secret is in the copy, including fields added later', () => assert(!JSON.stringify(playersCopy(camp())).includes('SECRET'), JSON.stringify(playersCopy(camp()))));
test('monsters give their health in a word, never numbers, armor or temporary HP', () => {
  const [, hag, miller, , , wall] = playersCopy(camp()).initiative.combatants;
  assert.deepStrictEqual([hag.hp, hag.maxHP, hag.ac, hag.tempHP], [1, 2, undefined, 0]); assert.strictEqual(miller.hp, 0);
  const full = camp(); full.initiative.combatants[1].hp = 42; assert.strictEqual(playersCopy(full).initiative.combatants[1].hp, 2);
  assert.strictEqual(wall.hp, 2);   // no HP typed in yet reads as Healthy, as on the GM's screen
});
test('the party and companions keep their numbers and concentration check', () => {
  const [fern, , , pip] = playersCopy(camp()).initiative.combatants;
  assert.deepStrictEqual([fern.hp, fern.maxHP, fern.ac, fern.tempHP, fern._concCheck], [31, 40, 15, 2, { spell: 'Moonbeam', dc: 12 }]); assert.strictEqual(pip.maxHP, 22);
});
test('turn, round, row ids and the fight id are kept, for sending damage', () => {
  const i = playersCopy(camp()).initiative; assert.deepStrictEqual([i.combatId, i.round, i.currentIndex, i.combatants.map(c => c.id).join()], ['f1', 3, 1, 'r1,r2,r3,r4,r5,r6']);
});
test('a player finds their own rows, and nobody else\'s', () => {
  const mine = campaignFromCopy(playersCopy(camp()), { charId: 'SECRET-pc1', companionIds: ['SECRET-comp'], ownIds: [] }).initiative.combatants;
  assert.strictEqual(mine[0].charId, 'SECRET-pc1'); assert.strictEqual(mine[3].companionId, 'SECRET-comp'); assert(mine[4].ownCompanion && mine[4].ownCompanion.charId !== 'SECRET-pc1');
  const other = campaignFromCopy(playersCopy(camp()), { charId: 'SECRET-pc2', companionIds: [], ownIds: ['SECRET-own'] }).initiative.combatants;
  assert(other[0].charId && other[0].charId !== 'SECRET-pc2' && other[0].charId !== 'SECRET-pc1'); assert.deepStrictEqual(other[4].ownCompanion, { charId: 'SECRET-pc2', companionId: 'SECRET-own' });
  assert(!other[1].charId && !other[1].companionId);
});
test('the player gets a whole campaign to draw from', () => {
  const c = campaignFromCopy(playersCopy(camp()), { charId: 'me', companionIds: [], ownIds: [] }); assert.deepStrictEqual([c.id, c.name, c.description, c.characters, c.npcs, c.journal], ['c1', 'Hollow Wood', 'A dark wood', ['me'], [], []]);
});
test('no fight, old or broken records still work', () => {
  assert.strictEqual(playersCopy({ id: 'x', name: 'X' }).initiative, null); assert.strictEqual(campaignFromCopy(playersCopy({ id: 'x' }), { charId: 'a' }).initiative, null);
  assert.strictEqual(playersCopy({ id: 'x', initiative: { combatants: [{ name: 'A' }] } }).initiative.combatants.length, 1);
});
test('marks are steady, different, and not the id', () => { assert.strictEqual(rowMark('abc'), rowMark('abc')); assert.notStrictEqual(rowMark('abc'), rowMark('abd')); assert(!rowMark('mfx1a2b3c').includes('mfx')); });
test('only a player\'s leftover is cleared from a browser, never a GM\'s data', () => {
  const left = { campaigns: [{ id: 'c1' }], characters: { a: {} }, npcs: {} };
  assert(isPlayerLeftover(left, 'c1', 'a')); assert(!isPlayerLeftover({ ...left, npcs: { n: {} } }, 'c1', 'a')); assert(!isPlayerLeftover({ ...left, campaigns: [{ id: 'c1' }, { id: 'c2' }] }, 'c1', 'a'));
  assert(!isPlayerLeftover({ ...left, characters: { a: {}, b: {} } }, 'c1', 'a')); assert(!isPlayerLeftover(left, 'c2', 'a')); assert(!isPlayerLeftover(null, 'c1', 'a')); assert(!isPlayerLeftover({}, 'c1', 'a'));
});
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
