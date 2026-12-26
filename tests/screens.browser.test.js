// The redesigned campaign, NPC, companion and journal screens, and the pop-ups' readability.
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail))); };
(async () => {
  const b = await launch();
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await openApp(pg); await installSample(pg);
    await pg.evaluate(() => {
      document.getElementById('auth-gate').style.display = 'none'; ['app-header', 'app'].forEach(i => { document.getElementById(i).style.display = ''; });
      window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)];
      window.start = t => { sample.build(); IS_PLAYER_VIEW = false; closeModal(); currentCampaignId = 'c1'; showCampaign('c1', t || 'characters'); };
      window.type = (e, v) => { e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      window.PIC = 'data:image/jpeg;base64,AAAA';
    });

    const cards = await pg.evaluate(() => {
      start(); const r = {}, card = name => $$('.card').find(c => c.querySelector('.card-title').textContent.trim() === name);
      r.fern = card('Fern').textContent; r.hp = card('Fern').querySelector('.who-hp').textContent.trim(); r.down = card('Bo').classList.contains('is-down') && card('Bo').querySelector('.who-hp').textContent.trim() === '0/40';
      r.empty = !!card('Wren').querySelector('.who-pic svg.portrait-shade'); db.characters.pc2.portrait = PIC; db.characters.pc2.portraitTilt = '5deg)"><b id=bad>'; renderApp(); r.pic = card('Wren').querySelector('.who-pic img')?.getAttribute('src') === PIC && !$('#bad');
      showCampaign('c1', 'npcs'); r.npc = card('Pip').querySelector('.who-pic .cbt-mini-ring') !== null; const comp = _companionForNpc(Object.values(db.npcs).find(x => x.companionId)); comp.hp = 7; comp.portrait = PIC; renderApp();
      r.linked = /HP 7\//.test(card('Pip').textContent) && !!card('Pip').querySelector('.who-pic img');
      const w = c => c.getBoundingClientRect().height; r.compact = w(card('Miller')); showCampaign('c1', 'characters'); r.full = w(card('Kit'));
      showCampaigns(); const t = $('.card .card-title').getBoundingClientRect(), g = $('.card .badge').getBoundingClientRect(); r.clear = g.top >= t.bottom - 1 || g.left >= t.right; return r;
    });
    check('character cards show a portrait, health ring and hit points', cards.hp === '31/40' && cards.empty && cards.pic && /Companions: Pip/.test(cards.fern), cards);
    check('someone at 0 HP looks down', cards.down, cards);
    check('a companion\'s card shows its own HP and picture, not the old NPC copy', cards.npc && cards.linked, cards);
    check('NPC cards are more compact than character cards', cards.compact < cards.full, cards);
    check('the counts never cover a campaign\'s name', cards.clear, cards);

    const npc = await pg.evaluate(() => {
      start('npcs'); const r = {}, x = db.npcs.npc1; showNpc('npc1'); const f = k => $(`.npc-combat-stats [data-field="${k}"]`);
      r.seen = ['ac', 'hp', 'maxHP'].every(k => f(k).getBoundingClientRect().bottom < innerHeight); const ring = $('.hp-ring-art').outerHTML;
      type(f('hp'), '3'); r.kept = document.activeElement === f('hp'); r.ring = $('.hp-ring-art').outerHTML !== ring; r.saved = x.hp === 3;
      npcStepHP(-5); r.floor = [x.hp, f('hp').value].join(); npcStepHP(999); r.top = x.hp === x.maxHP; type($('.npc-page .cs-header-name input'), 'Granny'); r.name = x.name;
      setNpcPortrait('npc1', PIC); r.pic = !!$('.npc-page .portrait-frame img'); adjustNpcPortrait('npc1'); const t = $('#pf-tilt'); r.tilt = !!t; t.value = '25'; $('#pf-zoom').value = '150'; savePortrait(); r.pose = [x.portraitTilt, x.portraitZoom].join(); r.shown = $('.npc-page .portrait-tilt').style.transform;
      removeNpcPortrait('npc1'); r.gone = !x.portrait && !('portraitTilt' in x) && !$('.npc-page .portrait-frame img'); return r;
    });
    check('armor and hit points are in view when the NPC page opens', npc.seen, npc);
    check('typing HP keeps your place and updates the ring', npc.kept && npc.ring && npc.saved, npc);
    check('− and + stay between 0 and the maximum', npc.floor === '0,0' && npc.top && npc.name === 'Granny', npc);
    check('NPCs can have a picture, moved, zoomed and tilted', npc.pic && npc.tilt && npc.pose === '25,150' && /25deg/.test(npc.shown) && npc.gone, npc);

    const comp = await pg.evaluate(() => {
      start('npcs'); const r = {}, x = Object.values(db.npcs).find(q => q.companionId), c = _companionForNpc(x); showNpc(x.id); setNpcPortrait(x.id, PIC); r.shared = c.portrait === PIC && !x.portrait;
      const wrote = []; const real = _pvSaveCompanion; _pvSaveCompanion = (id, p) => wrote.push(Object.keys(p)); IS_PLAYER_VIEW = true; _pvCharId = c.ownerCharId; currentCharId = c.ownerCharId; c.playerAccess = 'play'; currentView = 'character'; pvShowTab(c.id);
      r.parts = !!$('.companion-sheet .hp-ring-art') && $$('.companion-sheet .emblem').length === 3; r.text = $('.companion-sheet').textContent;
      adjustCompanionPortrait(c.id); $('#pf-zoom').value = '130'; savePortrait(); r.plain = wrote.at(-1).includes('portraitTilt'); adjustCompanionPortrait(c.id); $('#pf-tilt').value = '-15'; savePortrait(); r.tilt = c.portraitTilt; r.sent = wrote.at(-1).includes('portraitTilt');
      const hp = c.hp; $('.companion-sheet .hp-step-down').click(); r.step = c.hp === hp - 1; c.playerAccess = 'view'; renderApp(); r.view = !$('.companion-sheet .hp-step') && !$('.companion-sheet .portrait-upload'); _pvSaveCompanion = real; IS_PLAYER_VIEW = false; pvShowTab('character');
      const own = db.characters.pc1.ownCompanions[0]; showCharacter('pc1'); openOwnCompanionModal('pc1', own.id); r.modal = !!$('#modal-content .companion-sheet .hp-ring-art'); const m = $('.modal'); r.fits = m.scrollWidth <= m.clientWidth + 1; closeModal(); return r;
    });
    check('a linked NPC and its companion share one picture', comp.shared, comp);
    check('the companion sheet has the ring and stat emblems', comp.parts && /Speed/.test(comp.text), comp);
    check('tilt is only sent when it changed', !comp.plain && comp.tilt === -15 && comp.sent, comp);
    check('players step HP, and View only stays view only', comp.step && comp.view, comp);
    check('a familiar\'s sheet fits its window', comp.modal && comp.fits, comp);

    const small = await pg.evaluate(async () => {
      const out = {}, seen = {}; for (const [g, name, open] of sample.screens) {
        await open(); await new Promise(r => setTimeout(r, 5));
        const root = g.startsWith('window') ? $('#modal-content') : $('#app'), w = document.createTreeWalker(root, 4);
        while (w.nextNode()) { const e = w.currentNode.parentElement; if (!w.currentNode.textContent.trim() || !e.offsetParent || e.closest('svg,option')) continue; const px = parseFloat(getComputedStyle(e).fontSize); if (px < 13.5) seen[`${g}/${name}: ${e.className || e.tagName} ${px}`] = 1; }
      } return Object.keys(seen); });
    check('no tiny text on any screen or window', !small.length, small.slice(0, 25).concat(small.length));

    await pg.setViewport({ width: 390, height: 844 });
    const phone = await pg.evaluate(async () => { const out = []; sample.build(); for (const [g, name, open] of sample.screens) { if (!/^(campaigns|campaign|npc|sheet player)$/.test(g)) continue; closeModal(); await open(); const over = document.documentElement.scrollWidth - innerWidth; if (over > 14) out.push(`${g}/${name} ${over}`); } return out; });
    check('nothing runs off a phone screen', !phone.length, phone);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); }
  console.log(`\n${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
