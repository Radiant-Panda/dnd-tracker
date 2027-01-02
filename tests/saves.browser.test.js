// Edits must survive whatever arrives from the database while they wait to be saved (the GM's real page, pretend database).
//   cd tests && npm i --no-save puppeteer-core@23 && node saves.browser.test.js
const { launch } = require('./browser');
const { pageOpener } = require('./fake-firebase');
(async () => {
  const b = await launch(), out = [], errs = [], open = pageOpener(b, errs);
  setTimeout(async () => { out.forEach(l => console.log(l)); console.log('FAIL took longer than 80 seconds'); await b.close(); process.exit(1); }, 80000).unref();
  const char = (id, name) => ({ id, name, race: 'Elf', class: 'Fighter', level: 3, shareToken: 't' + id, combat: { maxHP: 30, currentHP: 30, ac: 15 }, notes: '' });
  const docs = { 'users/gm/campaigns/c1': { id: 'c1', name: 'Wood', characters: ['a', 'b'], npcs: ['n', 'm'], journal: [], initiative: { combatId: 'f', round: 1, currentIndex: 0, log: [], combatants: [{ id: 'r', name: 'Wolf', type: 'monster', hp: 20, maxHP: 20, ac: 12, initiative: 5, conditions: [] }] } },
    'users/gm/characters/a': char('a', 'Aria'), 'users/gm/characters/b': char('b', 'Bram'),
    'users/gm/npcs/n': { id: 'n', campaignId: 'c1', name: 'Nia', notes: '', ac: 10, hp: 10, maxHP: 10 }, 'users/gm/npcs/m': { id: 'm', campaignId: 'c1', name: 'Mo', notes: '', ac: 10, hp: 10, maxHP: 10 } };
  // Each test gets its own page, all at once in small groups
  const tests = {
    'an edit survives news about someone else': async () => { db.npcs.n.notes = 'mine'; saveData(db); await nap(200); __put(N + 'npcs/m', { ...__docs[N + 'npcs/m'], notes: 'theirs' }); await nap(2600); return [db.npcs.n.notes, __docs[N + 'npcs/n'].notes, db.npcs.m.notes].join() === 'mine,mine,theirs' || [db.npcs.n.notes, __docs[N + 'npcs/n'].notes]; },
    'an edit made while the last one is being sent is saved': async () => { window.__commitDelay = 600; db.npcs.n.notes = 'one'; saveData(db); await nap(1700); db.npcs.n.notes = 'two'; saveData(db); await nap(3200); return __docs[N + 'npcs/n'].notes === 'two' || __docs[N + 'npcs/n'].notes; },
    "the GM's edit and a player's damage to one character both stay": async () => { db.characters.a.notes = 'gm note'; saveData(db); await nap(200); const c = JSON.parse(JSON.stringify(__docs[N + 'characters/a'])); c.combat.currentHP = 12; __put(N + 'characters/a', c); await nap(2600); const d = __docs[N + 'characters/a']; return (d.notes === 'gm note' && d.combat.currentHP === 12 && db.characters.a.combat.currentHP === 12) || [d.notes, d.combat.currentHP]; },
    'a fight goes on while a new character joins through the setup link': async () => { getInitiative().combatants[0].hp = 7; saveData(db); await nap(200); __put(N + 'campaigns/c1', { ...__docs[N + 'campaigns/c1'], characters: ['a', 'b', 'z'] }); await nap(2600); const d = __docs[N + 'campaigns/c1']; return (d.initiative.combatants[0].hp === 7 && d.characters.includes('z') && getInitiative().combatants[0].hp === 7) || [d.initiative.combatants[0].hp, d.characters]; },
    'a new campaign is not lost to news about another': async () => { db.campaigns.push(migrateCampaign({ id: 'c2', name: 'New', characters: [], npcs: [] })); saveData(db); await nap(200); __put(N + 'campaigns/c1', { ...__docs[N + 'campaigns/c1'], description: 'x' }); await nap(2600); return (!!__docs[N + 'campaigns/c2'] && db.campaigns.length === 2) || db.campaigns.map(c => c.id); },
    'something deleted stays deleted': async () => { deleteNpcNow('m'); await nap(200); __put(N + 'npcs/m', { ...__docs[N + 'npcs/m'], notes: 'late' }); await nap(2600); return (!db.npcs.m && !__docs[N + 'npcs/m']) || 'back'; },
    'something deleted elsewhere goes': async () => { __del(N + 'npcs/m'); await nap(300); saveData(db); await nap(2000); return (!db.npcs.m && !__docs[N + 'npcs/m']) || 'still here'; },
    'ticking a player survives news about the companion': async () => { makeCompanion('n', ['a']); await nap(2200); const id = db.npcs.n.companionId; setCompanionOwners('n', ['a', 'b']); await nap(100); __put(N + 'companions/' + id, { ...__docs[N + 'companions/' + id], hp: 4 }); __put(N + 'npcs/m', { ...__docs[N + 'npcs/m'], notes: 'q' }); await nap(2600); const c = db.companions[id]; return (companionOwnerIds(c).join() === 'a,b' && c.hp === 4 && __docs[N + 'npcs/n'].ownerCharIds.join() === 'a,b' && __docs[N + 'companions/' + id].hp === 4) || [companionOwnerIds(c), c.hp]; },
    "a player's change while the GM's own save is on its way is not missed": async () => { window.__commitDelay = 300; db.npcs.n.notes = 'x'; saveData(db); await nap(1600); const c = JSON.parse(JSON.stringify(__docs[N + 'characters/b'])); c.combat.currentHP = 3; __put(N + 'characters/b', c); await nap(1500); return db.characters.b.combat.currentHP === 3 || db.characters.b.combat.currentHP; },
    'closing the page right after an edit still saves it': async () => { db.npcs.n.notes = 'last'; saveData(db); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await nap(100); return __docs[N + 'npcs/n'].notes === 'last' || __docs[N + 'npcs/n'].notes; },
    'the page loads even when the database answers before the data files': async () => Object.keys(db.npcs).length === 2 && Object.keys(db.characters).length === 2 && _snapshotUnsubs.length === 5,
    'nothing is written again and again': async () => { await nap(1500); const n = __commits || 0; __put(N + 'npcs/m', { ...__docs[N + 'npcs/m'], notes: 'theirs' }); await nap(2500); return (__commits || 0) === n || [n, __commits]; },
  };
  const names = Object.keys(tests);
  for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map(async name => {
    const pg = await open('', { docs, uid: 'gm' }); let r;
    try { r = await pg.evaluate(async src => { window.N = 'users/gm/'; window.nap = ms => new Promise(r => setTimeout(r, ms)); showToast = () => {}; for (let i = 0; i < 300 && !_shareReady; i++) await nap(50); await nap(100); currentCampaignId = 'c1'; return await eval('(' + src + ')()'); }, tests[name].toString()); } catch (e) { r = e.message.slice(0, 200); }
    out.push((r === true ? 'PASS ' : 'FAIL ') + name + (r === true ? '' : '  → ' + JSON.stringify(r))); await pg.browserContext().close();
  }));
  out.forEach(l => console.log(l)); if (errs.length) console.log('FAIL page errors: ' + [...new Set(errs)].join(' | '));
  const bad = out.filter(l => l.startsWith('FAIL')).length + (errs.length ? 1 : 0); console.log(`\n${out.length - out.filter(l => l.startsWith('FAIL')).length}/${out.length} passed`);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL stopped: ' + e.stack); process.exit(1); });
