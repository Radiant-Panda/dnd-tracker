// Security-rule tests for the 3D map: players may open what is on the table, and nothing the GM is preparing.
//   cd tests/rules && npx firebase emulators:exec --only firestore --project demo-dnd "node table.rules.test.js"
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, collectionGroup, getDocs, query, where } = require('firebase/firestore');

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
  const camp = 'users/gm/campaigns/c1', live = ['scene', 'stage'], secret = ['maps~m1', 'pictures~p1', 'pieces~m1_a', 'art~a1', 'scenes~s1'];
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    for (const id of live) await setDoc(doc(d, `${camp}/table/${id}`), { on: true });
    for (const id of secret) await setDoc(doc(d, `${camp}/tableGm/${id}`), { what: id.split('~')[0], id: id.split('~')[1], data: {} });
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

  await env.cleanup();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
