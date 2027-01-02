// End-to-end test of what reaches players: the GM's page writes to a pretend database, and player and setup pages
// open real links against it, under today's rules and with the campaign record locked.
//   cd tests && npm i --no-save puppeteer-core@23 && node player-copy.browser.test.js
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const path = require('path');
const APP = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');

// Stands in for the Firebase SDK. window.__docs is the database; window.__deny(path) says what the rules refuse.
function fakeFirebase() {
  const docs = window.__docs = window.__docs || {}, reads = window.__reads = [], subs = [], copy = x => JSON.parse(JSON.stringify(x));
  const refuse = p => window.__locked && (/^users\/[^/]+\/campaigns\/[^/]+$/.test(p));
  const snap = p => ({ id: p.split('/').pop(), exists: p in docs, data: () => docs[p] && copy(docs[p]), metadata: { hasPendingWrites: false } });
  const tell = p => subs.filter(s => s.on && s.p === p).forEach(s => s.cb(snap(p)));
  const put = (p, d) => { docs[p] = copy(d); tell(p); }, del = p => { delete docs[p]; tell(p); }, sleep = () => new Promise(r => setTimeout(r, 1));
  const merge = (p, d) => { if (!(p in docs)) throw new Error('missing'); const o = copy(docs[p]); Object.entries(d).forEach(([k, v]) => { if (v && v.__del) delete o[k]; else o[k] = v && v.__union ? [...new Set([...(o[k] || []), v.__union])] : v; }); put(p, o); };
  window.__put = put;
  const doc = p => ({ path: p, collection: c => col(`${p}/${c}`),
    get: async () => { await sleep(); reads.push(p); if (refuse(p)) throw Object.assign(new Error('denied'), { code: 'permission-denied' }); return snap(p); },
    set: async d => put(p, d), update: async d => merge(p, d), delete: async () => del(p),
    onSnapshot: (cb, err) => { const s = { p, cb, on: true }; reads.push(p); setTimeout(() => { if (!s.on) return; if (refuse(p)) { s.on = false; if (err) err(new Error('denied')); } else { subs.push(s); cb(snap(p)); } }, 1); return () => { s.on = false; }; } });
  const col = c => { const all = () => { const list = Object.keys(docs).filter(p => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/')).map(snap); return { empty: !list.length, docs: list, forEach: f => list.forEach(f), docChanges: () => [], metadata: { hasPendingWrites: false } }; };
    return { doc: id => doc(`${c}/${id}`), get: async () => all(), where: () => col(c + '/none'), onSnapshot: cb => { setTimeout(() => cb(all()), 1); return () => {}; } }; };
  const db = { doc, collection: col, settings() {}, enablePersistence: async () => {}, batch: () => { const ops = []; return { set: (r, d) => ops.push(() => put(r.path, d)), update: (r, d) => ops.push(() => merge(r.path, d)), delete: r => ops.push(() => del(r.path)), commit: async () => { window.__commits = (window.__commits || 0) + 1; ops.forEach(f => f()); } }; } };
  const auth = { currentUser: { uid: window.__uid, isAnonymous: window.__uid !== 'gm' }, signInAnonymously: async () => {}, onAuthStateChanged: cb => setTimeout(() => cb(auth.currentUser), 1), signOut: async () => {}, setPersistence: async () => {} };
  const firestore = () => db; firestore.FieldValue = { arrayUnion: v => ({ __union: v }), serverTimestamp: () => 1, delete: () => ({ __del: 1 }) }; const authFn = () => auth; authFn.Auth = { Persistence: { LOCAL: 1 } }; authFn.GoogleAuthProvider = function () {};
  window.firebase = { apps: [], initializeApp() { this.apps.push(1); return {}; }, app: () => ({}), firestore, auth: authFn, storage: () => ({ ref: () => ({}) }) };
}

(async () => {
  const b = await launch(), out = [], errs = [];
  setTimeout(async () => { out.forEach(l => console.log(l)); console.log('FAIL took longer than 80 seconds'); await b.close(); process.exit(1); }, 80000).unref();
  const check = (name, ok, detail) => out.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  → ' + String(JSON.stringify(detail)).slice(0, 400)));
  const open = async (query, { docs = {}, locked = false, uid = 'player', local = null } = {}) => {
    const ctx = await b.createBrowserContext(), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.setRequestInterception(true);
    pg.on('request', q => (/firebase/.test(q.url()) && /^https?:/.test(q.url()) ? q.respond({ status: 200, contentType: 'text/javascript', body: '' }) : q.continue()));
    await pg.evaluateOnNewDocument(`window.__docs=${JSON.stringify(docs)};window.__locked=${locked};window.__uid=${JSON.stringify(uid)};${local ? `localStorage.setItem('dnd_tracker_v1',${JSON.stringify(local)});localStorage.setItem('dnd_tracker_v1_backup',${JSON.stringify(local)});` : ''}(${fakeFirebase})();`);
    await pg.goto(APP + query, { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 1500)); return pg;
  };
  const closePage = pg => pg.browserContext().close();

  // The sample campaign as it sits in the database, with words that must never reach a player
  const maker = await b.newPage(); await openApp(maker); await installSample(maker);
  const full = await maker.evaluate(() => {
    sample.build(); const c = db.campaigns[0], d = {};
    Object.assign(c, { setupToken: 'setup_zzz' }); c.journal[0].body = 'HUSH journal'; c.initiative.combatants[0].notes = 'HUSH notes'; c.initiative.log = [{ round: 1, text: 'HUSH log' }];
    db.characters.pc2.shareToken = 'HUSHtoken'; db.npcs.npc1.secrets = 'HUSH secret'; db.statBlocks.sb1.form.name = 'HUSH block';
    db.campaigns.forEach(x => { d['users/gm/campaigns/' + x.id] = x; }); [['characters', 'characters'], ['npcs', 'npcs'], ['companions', 'companions'], ['statBlocks', 'statBlocks']].forEach(([k, p]) => Object.entries(db[k]).forEach(([id, x]) => { d[`users/gm/${p}/${id}`] = x; }));
    return JSON.parse(JSON.stringify(d));
  });
  await maker.close();
  const player = '?campaign=c1&player=pc1&token=tok1&gm=gm', fight = pg => pg.evaluate(() => { showCampaign('c1', 'initiative'); return document.getElementById('app').innerHTML; });
  const COPY = 'users/gm/campaigns/c1/shared/campaign';

  // Before the GM has opened the new version: the page works as it did
  let pg = await open(player, { docs: full }); const before = await fight(pg);
  check('a player whose GM has not updated yet still sees the fight', /Dire Wolf/.test(before), before.slice(0, 200)); await closePage(pg);

  // The GM opens the app
  const gm = await open('', { docs: full, uid: 'gm' }); await new Promise(r => setTimeout(r, 2200));
  const docs = await gm.evaluate(() => __docs);
  check('opening the app writes a copy for every campaign', !!docs[COPY] && !!docs['users/gm/campaigns/c2/shared/campaign'], Object.keys(docs).filter(k => /shared|setup/.test(k)));
  check('the setup link gets its own record', docs['users/gm/campaigns/c1/setup/setup_zzz']?.name === 'The Hollow Wood', null);
  check("the GM's own record stays whole", docs['users/gm/campaigns/c1'].journal[0].body === 'HUSH journal' && !!docs['users/gm/campaigns/c1'].initiative.combatants[0].statBlock, null);
  const cards = Object.entries(docs).filter(([k]) => /\/companions\//.test(k)).map(([, v]) => v);
  check("companion cards say how many run them, and the GM's record says who", cards.every(c => !('ownerCharId' in c) && !('ownerCharIds' in c)) && cards.find(c => c.id === 'comp4').ownerCount === 5 && docs['users/gm/npcs/npc4'].ownerCharIds.length === 5, cards.map(c => [c.id, c.ownerCount]));
  const again = await open('', { docs, uid: 'gm' }); check('a GM who opens the app again sees the same owners', await again.evaluate(() => companionOwnerIds(db.companions.comp4).join() === 'pc1,pc2,pc3,pc4,pc5' && companionOwnerIds(db.companions.comp1).join() === 'pc1' && companionOwnerIds(db.companions.comp5).length === 0), null); await closePage(again);
  check('nothing else is written while idle', await gm.evaluate(async () => { const n = __commits; saveData(db); await new Promise(r => setTimeout(r, 2000)); return __commits === n; }), null);

  // A player, with the campaign record locked
  pg = await open(player, { docs, locked: true }); const after = await fight(pg);
  check('the fight looks exactly the same to the player', after === before, (() => { let i = 0; while (i < before.length && after[i] === before[i]) i++; return [before.slice(i - 60, i + 80), after.slice(i - 60, i + 80)]; })());
  const got = await pg.evaluate(() => { const r = [...new Set(__reads)]; return { r, text: JSON.stringify(r.filter(p => !p.includes('/characters/pc1') && !p.includes('/companions/')).map(p => (/^users\/gm\/campaigns\/[^/]+$/.test(p) ? null : __docs[p]))), mem: JSON.stringify([db, _pvCopy]), local: JSON.stringify(localStorage) }; });
  check('the campaign record is never asked for once there is a copy', !got.r.includes('users/gm/campaigns/c1'), got.r);
  const secrets = ['HUSH', 'setup_zzz', 'Hungry', 'Green Hag', '"pc2"', '"pc3"', 'npc1', 'legendary', '"log":[{', 'maxHP":200', 'Multiattack (']; const found = secrets.filter(x => got.text.includes(x));
  check('nothing the player downloads holds stats, notes, the journal, tokens or other ids', !found.length, found);
  const kept = ['HUSH', 'setup_zzz', 'Hungry', '"pc2"', 'maxHP":200'].filter(x => got.mem.includes(x) || got.local.includes(x)); check('…nor does the page or the browser keep any', !kept.length, kept.map(x => got.mem.slice(got.mem.indexOf(x) - 90, got.mem.indexOf(x) + 30)));
  check('the player can still send damage', await pg.evaluate(async () => { const sent = []; _reqStore.send = async (g, c, d) => sent.push(d); openSendRequestModal(); _reqDraft.parts[0].amount = '7'; const id = getInitiative().combatants.find(c => c.name === 'Dire Wolf').id; reqDraftTarget(id, true); await sendCombatRequest(); return sent[0]?.targets[0].cbId === 'cb1' && sent[0].combatId === 'fight1'; }), null);
  check('the companion tab still has its stats', await pg.evaluate(() => { showCharacter('pc1'); pvShowTab('comp1'); return document.getElementById('app').textContent; }).then(t => { pg.tabText = t; return /Tail|Claw|Bite|Rend/.test(t); }), (pg.tabText || '').replace(/\s+/g, ' ').slice(0, 300));

  // News from the GM
  const turn = await gm.evaluate(async () => { showCampaign('c1', 'initiative'); const init = getInitiative(); init.combatants.find(c => c.id === 'cb1').hp = 5; init.round = 9; saveData(db); await new Promise(r => setTimeout(r, 2200)); return __docs['users/gm/campaigns/c1/shared/campaign']; });
  const live = await pg.evaluate(c => { showCampaign('c1', 'initiative'); __put('users/gm/campaigns/c1/shared/campaign', c); return document.getElementById('app').textContent; }, turn);
  check('a change by the GM reaches the player', /Round 9/.test(live) && /Bloodied/.test(live), live.replace(/\s+/g, ' ').slice(0, 300));
  const hurt = await gm.evaluate(async () => { const ch = JSON.parse(JSON.stringify(db.characters.pc1)); ch.combat.currentHP = 3; db.characters.pc1 = ch; _fromFirestore = true; saveData(db); _fromFirestore = false; await new Promise(r => setTimeout(r, 2200)); return __docs['users/gm/campaigns/c1/shared/campaign'].initiative.combatants.find(c => c.name === 'Fern').hp; });
  check("another player's HP change reaches the copy", hurt === 3, hurt); await closePage(pg);

  // A page that was open before the GM updated moves over by itself
  pg = await open(player, { docs: full }); await fight(pg);
  check('an open page switches to the copy when it appears', await pg.evaluate(c => { c.initiative.round = 12; __put('users/gm/campaigns/c1/shared/campaign', c); __put('users/gm/campaigns/c1', { ...__docs['users/gm/campaigns/c1'], name: 'OLD' }); return getInitiative().round === 12 && getCampaign().name !== 'OLD'; }, turn), null); await closePage(pg);

  // Old copies in the browser
  const left = JSON.stringify({ campaigns: [full['users/gm/campaigns/c1']], characters: { pc1: {} }, npcs: {} });
  pg = await open(player, { docs, locked: true, local: left }); check("a player's old stored copy is cleared", await pg.evaluate(() => !JSON.stringify(localStorage).includes('HUSH')), null); await closePage(pg);
  const mine = JSON.stringify({ campaigns: [{ id: 'c1', name: 'A' }, { id: 'c7', name: 'B' }], characters: { pc1: {}, pc2: {} }, npcs: { n: {} } });
  pg = await open(player, { docs, locked: true, local: mine }); check("a GM who opens a player's link keeps their own data", await pg.evaluate(m => { saveData(db); return localStorage.getItem('dnd_tracker_v1') === m; }, mine), null); await closePage(pg);

  // Setup links
  const setup = t => `?mode=setup&gmId=gm&campaignId=c1&token=${t}`, text = p => p.evaluate(() => document.getElementById('app').textContent);
  pg = await open(setup('setup_zzz'), { docs, locked: true }); check('a setup link works with the record locked', /Welcome to The Hollow Wood/.test(await text(pg)), await text(pg));
  check('…and can add a new character', await pg.evaluate(async () => { _setupPendingChar = { id: 'new1', name: 'Nia', shareToken: 'tok_n' }; await _retrySaveSetupChar(); return __docs['users/gm/campaigns/c1'].characters.includes('new1') && /is ready/.test(document.getElementById('app').textContent); }), null); await closePage(pg);
  pg = await open(setup('wrong'), { docs, locked: true }); check('a wrong setup link is refused', /Invalid or expired/.test(await text(pg)), await text(pg)); await closePage(pg);
  pg = await open(setup('setup_zzz'), { docs: full }); check('a setup link works before the GM has updated', /Welcome to The Hollow Wood/.test(await text(pg)), await text(pg)); await closePage(pg);
  const gone = await gm.evaluate(async () => { db.campaigns.find(c => c.id === 'c1').setupToken = null; saveData(db); await new Promise(r => setTimeout(r, 2000)); const t = Object.keys(__docs).filter(k => /\/setup\//.test(k)); _deleteCampaignData('c2'); saveData(db); await new Promise(r => setTimeout(r, 2000)); return [t, 'users/gm/campaigns/c2/shared/campaign' in __docs]; });
  check('revoking the link and deleting a campaign remove their records', !gone[0].length && !gone[1], gone);

  out.forEach(l => console.log(l)); if (errs.length) console.log('FAIL page errors: ' + [...new Set(errs)].join(' | '));
  const bad = out.filter(l => l.startsWith('FAIL')).length + (errs.length ? 1 : 0); console.log(`\n${out.length - out.filter(l => l.startsWith('FAIL')).length}/${out.length} passed`);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL stopped: ' + e.stack); process.exit(1); });
