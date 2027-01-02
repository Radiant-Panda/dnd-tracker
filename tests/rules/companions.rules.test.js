// Security-rule tests for companion cards. Needs Java 11+ and the Firestore emulator:
//   cd tests/rules && npm install && npx firebase emulators:exec --only firestore --project demo-dnd "node companions.rules.test.js"
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, runTransaction } = require('firebase/firestore');

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-dnd',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  let passed = 0, failed = 0;
  const test = async (name, fn) => {
    try { await fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { failed++; console.log('  ✗ ' + name + ' — ' + (e.message || e).split('\n')[0]); }
  };
  const base = { id: 'c1', shareToken: 't', playerAccess: 'play', hp: 10, maxHP: 20, tempHP: 0, name: 'Sildar', ac: 15,
    ownerCharId: 'a', npcId: 'n1', campaignId: 'camp', conditions: [], uses: {}, portrait: null };
  const seed = async (over = {}) => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'users/gm/companions/c1'), { ...base, ...over }); });
  };
  const player = () => doc(env.authenticatedContext('anon').firestore(), 'users/gm/companions/c1');
  const gm = () => doc(env.authenticatedContext('gm').firestore(), 'users/gm/companions/c1');

  // Run in play
  await seed();
  await test('a player can read a shared companion', () => assertSucceeds(getDoc(player())));
  await test('Run in play: player can change HP', () => assertSucceeds(updateDoc(player(), { hp: 5 })));
  await test('Run in play: player can change temp HP, conditions and uses', () => assertSucceeds(updateDoc(player(), { tempHP: 3, conditions: ['Prone'], uses: { 'actions:x': 1 } })));
  await test('Run in play: player can set art', () => assertSucceeds(updateDoc(player(), { portrait: 'data:image/jpeg;base64,AAAA', portraitZoom: 120 })));
  await test('Run in play: player cannot change AC', () => assertFails(updateDoc(player(), { ac: 18 })));
  await test('Run in play: player cannot rename', () => assertFails(updateDoc(player(), { name: 'X' })));
  await test('player cannot change the access setting', () => assertFails(updateDoc(player(), { playerAccess: 'full' })));
  await test('player cannot change the share token', () => assertFails(updateDoc(player(), { shareToken: 'z' })));
  await test('player cannot change the owner', () => assertFails(updateDoc(player(), { ownerCharId: 'b' })));
  await test('HP cannot go above max HP', () => assertFails(updateDoc(player(), { hp: 25 })));
  await test('HP cannot go below 0', () => assertFails(updateDoc(player(), { hp: -1 })));
  await test('temp HP cannot go below 0', () => assertFails(updateDoc(player(), { tempHP: -2 })));
  await test('Run in play: player can tilt the picture', () => assertSucceeds(updateDoc(player(), { portraitTilt: -30 })));
  await test('a tilt must be a number in range', async () => { await assertFails(updateDoc(player(), { portraitTilt: 181 })); await assertFails(updateDoc(player(), { portraitTilt: '5deg' })); });
  await test('art over the size limit is rejected', () => assertFails(updateDoc(player(), { portrait: 'x'.repeat(300001) })));
  await test('a player cannot create a companion', () => assertFails(setDoc(doc(env.authenticatedContext('anon').firestore(), 'users/gm/companions/c2'), { ...base, id: 'c2' })));
  await test('a player cannot delete a companion', () => assertFails(deleteDoc(player())));
  await test('a player cannot list companions', () => assertFails(getDocs(collection(env.authenticatedContext('anon').firestore(), 'users/gm/companions'))));
  await test('signed-out visitors cannot read it', () => assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/gm/companions/c1'))));

  await test('conditions must be a short list', () => assertFails(updateDoc(player(), { conditions: 'Prone' })));
  await test('conditions list is capped', () => assertFails(updateDoc(player(), { conditions: Array(40).fill('Prone') })));
  await test('uses must be a map', () => assertFails(updateDoc(player(), { uses: 'x' })));
  await test('art must be an embedded image', () => assertFails(updateDoc(player(), { portrait: 'https://tracker.example/p.png' })));

  // View only
  await seed({ playerAccess: 'view' });
  await test('View only: player can still read', () => assertSucceeds(getDoc(player())));
  await test('View only: player cannot change HP', () => assertFails(updateDoc(player(), { hp: 5 })));
  await test('View only: player cannot change art', () => assertFails(updateDoc(player(), { portrait: 'data:image/jpeg;base64,AA' })));

  // Full edit
  await seed({ playerAccess: 'full' });
  await test('Full edit: player can change stats and name', () => assertSucceeds(updateDoc(player(), { ac: 18, maxHP: 30, hp: 25, name: 'Sir Sildar' })));
  await test('Full edit: player can swap the stat block', () => assertSucceeds(updateDoc(player(), { statBlock: { actions: [] }, statSource: 'Knight', legendaryMax: 0, initBonus: 1 })));
  await test('Full edit: player still cannot change links or access', () => assertFails(updateDoc(player(), { ownerCharId: 'b' })));
  await test('Full edit: HP still capped at the new max', () => assertFails(updateDoc(player(), { maxHP: 12, hp: 15 })));
  await test('Full edit: AC must be a number', () => assertFails(updateDoc(player(), { ac: '<img src=x onerror=alert(1)>' })));
  await test('Full edit: initiative bonus must be a number', () => assertFails(updateDoc(player(), { initBonus: 'x' })));
  await test('Full edit: names have a length limit', () => assertFails(updateDoc(player(), { name: 'x'.repeat(201) })));
  await test('Full edit: the stat block must be a map', () => assertFails(updateDoc(player(), { statBlock: 'nope' })));

  // Shared by several players: each change is made to the newest copy, as _pvSaveCompanion does
  const { mergeCompanionChange } = require('../../companion-rules.js');
  await seed({ ownerCharIds: ['a', 'b'], wholeParty: false, hp: 20, statBlock: { spellcasting: { slots: { 1: 4 } } } });
  const asPlayer = (uid, before, patch, how) => { const fs2 = env.authenticatedContext(uid).firestore(), ref = doc(fs2, 'users/gm/companions/c1'); return runTransaction(fs2, async tx => { const s = await tx.get(ref); tx.update(ref, mergeCompanionChange(s.data(), before, patch, how)); }); };
  await test('two players changing one companion at once both count', async () => {
    const seen = { ...base, hp: 20 };
    await Promise.all([assertSucceeds(asPlayer('p1', seen, { hp: 15 }, { damage: 5 })), assertSucceeds(asPlayer('p2', seen, { hp: 17, uses: { 'slot:1': 1 }, conditions: ['Prone'] }, { damage: 3 }))]);
    const now = (await getDoc(player())).data(); if (now.hp !== 12 || now.uses['slot:1'] !== 1 || now.conditions[0] !== 'Prone') throw new Error(JSON.stringify(now));
  });
  await test('a player cannot add themselves to the owners or the whole party', async () => { await assertFails(updateDoc(player(), { ownerCharIds: ['a', 'b', 'z'] })); await assertFails(updateDoc(player(), { wholeParty: true })); });
  await test('a removed player is refused: the old card is gone', async () => {
    await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); await deleteDoc(doc(d, 'users/gm/companions/c1')); await setDoc(doc(d, 'users/gm/companions/c9'), { ...base, id: 'c9', shareToken: 'new', ownerCharIds: ['b'] }); });
    await assertFails(updateDoc(player(), { hp: 5 })); await assertFails(getDocs(collection(env.authenticatedContext('p1').firestore(), 'users/gm/companions')));
  });
  await test("the GM's own stat blocks are private", async () => {
    await assertSucceeds(setDoc(doc(env.authenticatedContext('gm').firestore(), 'users/gm/statBlocks/s1'), { id: 's1', name: 'Mine', form: {} }));
    await assertFails(getDoc(doc(env.authenticatedContext('anon').firestore(), 'users/gm/statBlocks/s1')));
  });

  // The players' copy of a campaign, and setup links
  const as = (uid, p) => doc((uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore(), 'users/gm/campaigns/camp' + p);
  const campaign = async copy => { await env.clearFirestore(); await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore();
    await setDoc(doc(d, 'users/gm/campaigns/camp'), { id: 'camp', setupToken: 'tok', characters: ['a'], journal: ['secret'] }); await setDoc(doc(d, 'users/gm/campaigns/camp/setup/tok'), { name: 'Camp' });
    if (copy) await setDoc(doc(d, 'users/gm/campaigns/camp/shared/campaign'), { id: 'camp', name: 'Camp' }); }); };
  await campaign(true);
  await test("a player can read the players' copy, signed-out visitors cannot", async () => { await assertSucceeds(getDoc(as('p1', '/shared/campaign'))); await assertFails(getDoc(as(null, '/shared/campaign'))); });
  await test("a player cannot change or delete the players' copy, or write another", async () => { await assertFails(updateDoc(as('p1', '/shared/campaign'), { name: 'X' })); await assertFails(deleteDoc(as('p1', '/shared/campaign'))); await assertFails(setDoc(as('p1', '/shared/other'), { a: 1 })); });
  await test('only someone with the setup token can open its record, and nobody can list them', async () => { await assertSucceeds(getDoc(as('p1', '/setup/tok')));
    if ((await getDoc(as('p1', '/setup/guess'))).exists()) throw new Error('found'); await assertFails(getDocs(collection(env.authenticatedContext('p1').firestore(), 'users/gm/campaigns/camp/setup'))); await assertFails(setDoc(as('p1', '/setup/mine'), { name: 'X' })); });
  await test('the setup link can still add a character', () => assertSucceeds(updateDoc(as('p1', ''), { characters: ['a', 'b'] })));
  await test('with a copy, a player cannot read the campaign record; the GM can', async () => { await assertFails(getDoc(as('p1', ''))); await assertSucceeds(getDoc(as('gm', ''))); });
  await test('the GM can write and remove both records', async () => { await assertSucceeds(setDoc(as('gm', '/shared/campaign'), { id: 'camp' })); await assertSucceeds(deleteDoc(as('gm', '/setup/tok'))); });

  await campaign(false);
  await test('before there is a copy, players can still open the campaign', () => assertSucceeds(getDoc(as('p1', ''))));

  // Not shared
  await seed({ shareToken: null });
  await test('an unshared companion cannot be read by players', () => assertFails(getDoc(player())));

  // GM
  await seed();
  await test('the GM can change anything', () => assertSucceeds(updateDoc(gm(), { playerAccess: 'view', ac: 12, name: 'Renamed' })));
  await test('the GM can delete', () => assertSucceeds(deleteDoc(gm())));

  // Session Kit: what the GM sends a player, the player's answers, and the GM's own history
  const { serverTimestamp } = require('firebase/firestore'), db = u => env.authenticatedContext(u).firestore(), B = 'users/gm/';
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore(), put = (p, d) => setDoc(doc(f, B + p), d);
    await put('characters/a', { id: 'a', shareToken: 't' }); await put('characters/z', { id: 'z' }); await put('characters/a/mail/m', { kind: 'note', text: 'x' }); await put('characters/z/mail/m', { kind: 'note' }); await put('characters/a/mailPics/m', { data: 'x' }); await put('characters/a/replies/r', { kind: 'note' });
    for (const k of ['log', 'handouts', 'handoutPics', 'tables']) await put(`campaigns/c/${k}/x`, { text: 'x' }); });
  const note = { kind: 'note', to: 'm', campaignId: 'c', text: 'hi', createdAt: serverTimestamp() }, roll = { kind: 'roll', to: 'm', campaignId: 'c', dice: [4, 18], bonus: 3, createdAt: serverTimestamp() };
  const send = (d, id = 'n' + Math.random().toString(36).slice(2), ch = 'a') => setDoc(doc(db('p1'), `${B}characters/${ch}/replies/${id}`), d);
  await test('a player can list and open what they were sent', async () => { await assertSucceeds(getDocs(collection(db('p1'), B + 'characters/a/mail'))); await assertSucceeds(getDoc(doc(db('p1'), B + 'characters/a/mailPics/m'))); });
  await test('a character without a player link gives nothing away', async () => { await assertFails(getDocs(collection(db('p1'), B + 'characters/z/mail'))); await assertFails(send(note, 'q', 'z')); });
  await test('a player cannot write, change or delete what was sent', async () => { await assertFails(setDoc(doc(db('p1'), B + 'characters/a/mail/new'), { kind: 'note' })); await assertFails(updateDoc(doc(db('p1'), B + 'characters/a/mail/m'), { text: 'y' })); await assertFails(deleteDoc(doc(db('p1'), B + 'characters/a/mail/m'))); });
  await test('a player can answer with words or a roll', async () => { await assertSucceeds(send(note)); await assertSucceeds(send(roll)); });
  await test('an answer with anything odd in it is refused', async () => { for (const d of [{ ...note, text: 'x'.repeat(501) }, { ...note, text: '' }, { ...note, extra: 1 }, { ...note, createdAt: 5 }, { ...note, dice: [1] }, { ...roll, dice: [1, 2, 3] }, { ...roll, dice: [] }, { ...roll, dice: ['x'] }, { ...roll, bonus: 'x' }, { ...note, kind: 'jot' }, { ...note, to: 'x'.repeat(65) }]) await assertFails(send(d)); });
  await test('a player cannot read, list, change or delete answers', async () => { const r = doc(db('p1'), B + 'characters/a/replies/r'); await assertFails(getDoc(r)); await assertFails(getDocs(collection(db('p1'), B + 'characters/a/replies'))); await assertFails(updateDoc(r, { kind: 'roll' })); await assertFails(deleteDoc(r)); });
  await test("a player cannot open the GM's history, handouts or tables", async () => { for (const k of ['log', 'handouts', 'handoutPics', 'tables']) { await assertFails(getDoc(doc(db('p1'), `${B}campaigns/c/${k}/x`))); await assertFails(getDocs(collection(db('p1'), `${B}campaigns/c/${k}`))); } });
  await test('signed-out visitors get nothing', () => assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), B + 'characters/a/mail/m'))));
  await test('the GM can do all of it', async () => { await assertSucceeds(getDocs(collection(db('gm'), B + 'characters/a/replies'))); await assertSucceeds(setDoc(doc(db('gm'), B + 'characters/a/mail/two'), { kind: 'note' })); await assertSucceeds(deleteDoc(doc(db('gm'), B + 'campaigns/c/log/x'))); });

  await env.cleanup();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
