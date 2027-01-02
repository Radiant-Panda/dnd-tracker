// Security-rule tests for the 3D map: players may open what is on the table, and nothing the GM is preparing.
//   cd tests/rules && npx firebase emulators:exec --only firestore --project demo-dnd "node table.rules.test.js"
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { serverTimestamp, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, collectionGroup, getDocs, query, where } = require('firebase/firestore');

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
  const camp = 'users/gm/campaigns/c1', live = ['scene', 'stage', 'board', 'pic-m1'], secret = ['maps~m1', 'pictures~p1', 'pieces~m1_a', 'art~a1', 'scenes~s1'];
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    for (const id of live) await setDoc(doc(d, `${camp}/table/${id}`), { on: true });
    for (const id of secret) await setDoc(doc(d, `${camp}/tableGm/${id}`), { what: id.split('~')[0], id: id.split('~')[1], data: {} });
  });
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await setDoc(doc(d, camp), { characters: ['pc1', 'pc2', 'pc3'] }); await setDoc(doc(d, 'users/gm/characters/pc1'), { id: 'pc1', shareToken: 't1' }); await setDoc(doc(d, 'users/gm/characters/pc2'), { id: 'pc2', shareToken: 't2' }); await setDoc(doc(d, 'users/gm/characters/pc3'), { id: 'pc3' }); await setDoc(doc(d, 'users/gm/characters/away'), { id: 'away', shareToken: 't9' });
    await setDoc(doc(d, `${camp}/tableAsks/theirs`), { uid: 'someone', charId: 'pc2', shareToken: 't2', kind: 'undo', turn: '' });
  });
  const player = env.authenticatedContext('anon').firestore(), other = env.authenticatedContext('othergm').firestore(), out = env.unauthenticatedContext().firestore(), gm = env.authenticatedContext('gm').firestore();
  const each = (ids, fn) => Promise.all(ids.map(fn));

  await test('a player can open the scene and the stage', () => each(live, id => assertSucceeds(getDoc(doc(player, `${camp}/table/${id}`)))));
  await test('a player can ask for a scene before there is one', () => assertSucceeds(getDoc(doc(player, 'users/gm/campaigns/c2/table/scene'))));
  await test('a player cannot change or delete them', () => each(live, async id => { const r = doc(player, `${camp}/table/${id}`); await assertFails(setDoc(r, { on: false })); await assertFails(updateDoc(r, { on: false })); await assertFails(deleteDoc(r)); }));
  await test('a player cannot add or list table records', async () => { await assertFails(setDoc(doc(player, `${camp}/table/new`), { a: 1 })); await assertFails(getDocs(collection(player, `${camp}/table`))); });
  await test("a player can open none of the GM's records", () => each(secret, id => assertFails(getDoc(doc(player, `${camp}/tableGm/${id}`)))));
  await test("a player cannot list or search the GM's records", async () => { await assertFails(getDocs(collection(player, `${camp}/tableGm`))); await assertFails(getDocs(query(collection(player, `${camp}/tableGm`), where('what', '==', 'maps')))); await assertFails(getDocs(collectionGroup(player, 'tableGm'))); });
  await test("a player cannot write the GM's records", () => assertFails(setDoc(doc(player, `${camp}/tableGm/maps~x`), { a: 1 })));
  await test("another GM is no better off than a player", async () => { await assertFails(getDoc(doc(other, `${camp}/tableGm/maps~m1`))); await assertFails(setDoc(doc(other, `${camp}/table/scene`), { on: false })); });
  await test('a signed-out visitor can read nothing', async () => { await each(live, id => assertFails(getDoc(doc(out, `${camp}/table/${id}`)))); await each(secret, id => assertFails(getDoc(doc(out, `${camp}/tableGm/${id}`)))); });
  await test('the GM can do all of it', async () => {
    await assertSucceeds(setDoc(doc(gm, `${camp}/table/scene`), { on: false }));
    await assertSucceeds(setDoc(doc(gm, `${camp}/tableGm/maps~m2`), { what: 'maps', id: 'm2', data: {} }));
    const found = await assertSucceeds(getDocs(query(collection(gm, `${camp}/tableGm`), where('what', '==', 'maps'))));
    if (found.size !== 2) throw new Error('expected 2 maps, got ' + found.size);
    await assertSucceeds(deleteDoc(doc(gm, `${camp}/tableGm/maps~m2`)));
  });

  // ── Asking to move ──
  const ask = more => ({ uid: 'anon', charId: 'pc1', shareToken: 't1', turn: '1:a', kind: 'move', piece: 'm1', x: 3, z: 4, dash: false, createdAt: serverTimestamp(), ...more }), at = (who, id) => doc(who, `${camp}/tableAsks/${id}`);
  const without = (o, ...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
  await test('a player can ask to move, open a door and take a move back', async () => {
    await assertSucceeds(setDoc(at(player, 'a1'), ask())); await assertSucceeds(setDoc(at(player, 'a2'), without(ask({ kind: 'door', layer: 'tops' }), 'piece', 'dash'))); await assertSucceeds(setDoc(at(player, 'a3'), without(ask({ kind: 'undo', turn: '' }), 'piece', 'dash', 'x', 'z')));
  });
  await test('a player can take their own ask back', () => assertSucceeds(deleteDoc(at(player, 'a1'))));
  await test('a wrong token, another uid, a stranger or an unshared character is refused', async () => {
    await assertFails(setDoc(at(player, 'b1'), ask({ shareToken: 't2' }))); await assertFails(setDoc(at(player, 'b2'), ask({ uid: 'someone' }))); await assertFails(setDoc(at(player, 'b3'), ask({ charId: 'away', shareToken: 't9' })));
    await assertFails(setDoc(at(player, 'b4'), ask({ charId: 'pc3', shareToken: null }))); await assertFails(setDoc(at(out, 'b5'), ask()));
  });
  await test('an ask with anything odd in it is refused', async () => {
    for (const more of [{ x: 99 }, { x: 1.5 }, { z: -1 }, { dash: 'yes' }, { kind: 'win' }, { extra: 1 }, { createdAt: 5 }, { turn: 7 }, { piece: 'x'.repeat(90) }]) await assertFails(setDoc(at(player, 'c1'), ask(more)));
    await assertFails(setDoc(at(player, 'c2'), ask({ kind: 'door', layer: 'floor' }))); await assertFails(setDoc(at(player, 'c3'), without(ask(), 'piece')));
  });
  await test("a player can't read, change, list or delete anyone else's ask", async () => {
    await assertFails(getDoc(at(player, 'theirs'))); await assertFails(deleteDoc(at(player, 'theirs'))); await assertFails(updateDoc(at(player, 'a2'), { x: 5 })); await assertFails(getDocs(collection(player, `${camp}/tableAsks`)));
  });
  await test('the GM can read and clear them all', async () => { const all = await assertSucceeds(getDocs(collection(gm, `${camp}/tableAsks`))); if (all.size !== 3) throw new Error('found ' + all.size); await assertSucceeds(deleteDoc(at(gm, 'theirs'))); });

  await env.cleanup();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
