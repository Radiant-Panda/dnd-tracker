// The character sheet's new layout: tabs, hit points, portrait.
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0, n = 0;
const check = (name, cond, detail) => { n++; if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(detail))); };
(async () => {
  const b = await launch();
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1920, height: 950 }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await openApp(pg); await installSample(pg);
    await pg.evaluate(async () => {
      document.getElementById('auth-gate').style.display = 'none'; ['app-header', 'app'].forEach(i => { document.getElementById(i).style.display = ''; });
      sample.build(); await fetchAllSpells(); window.$ = s => document.querySelector(s);
      window.open_ = id => { IS_PLAYER_VIEW = false; closeModal(); currentCampaignId = 'c1'; showCharacter(id); return db.characters[id]; };
    });

    // Where things are
    const t = await pg.evaluate(() => {
      open_('pc1'); const at = s => { const e = $(s); return e ? (e.closest('.sheet-tab-panel')?.dataset.sheetPanel || (e.closest('#cs-top') ? 'top' : e.closest('.cs-side') ? 'side' : '?')) : 'missing'; };
      const want = { '.cs-header-name input': 'top', '#save-btn': 'top', '#hp-now': 'top', '#hp-amount': 'top', '#temp-hp-val': 'top', '.hp-long-btn': 'top', '.hp-short-btn': 'top', '.conc-tracker': 'top', '.combat-stat-card': 'top', '.cs-combat-duo': 'top', '#cs-portrait': 'top',
        '#ab-str': 'side', '.skill-list': 'side', '.ex-pip': 'side', '.cs-inspiration-toggle': 'top',
        '.attack-input': 'actions', '.res-panel': 'actions', '.own-companions-panel': 'actions', '.survival-panel .hd-val': 'actions', '.conditions-panel': 'actions',
        '#spell-tab-content': 'spells', '.spell-bubble': 'spells', '#spell-bonus-dc': 'spells',
        '#eq-input': 'bag', '.attune-slot': 'bag', '.currency-grid': 'bag', '#encumbrance-panel': 'bag',
        '.features-panel': 'features', '.senses-passive-grid': 'features', '#prof-add-input': 'features', '.lang-add-select[onchange*=addLanguage]': 'features',
        '#mc-editor-slot': 'story', '.mc-total': 'story', '[onchange*=changeRace]': 'story', '[oninput*=notes]': 'story', '[oninput*=flaws]': 'story', '.session-log': 'story' };
      return { tabs: [...document.querySelectorAll('.sheet-tab')].map(e => e.textContent), open: document.querySelectorAll('.sheet-tab-panel:not([hidden])').length, wrong: Object.entries(want).filter(([s, w]) => at(s) !== w).map(([s, w]) => `${s}: ${at(s)}, want ${w}`), duos: document.querySelectorAll('.cs-combat-duo').length };
    });
    check('five tabs, one open', t.tabs.join() === 'Actions,Spells,Bag,Features,Story' && t.open === 1, t);
    check('every feature is in the place the design gives it', !t.wrong.length, t.wrong);
    check('a druid and wizard gets spell numbers for each class', t.duos === 2, t.duos);

    // Tabs
    await pg.click('#sheet-tab-bag');
    const tabs = await pg.evaluate(() => {
      const open = () => $('.sheet-tab-panel:not([hidden])').dataset.sheetPanel, r = { clicked: open() };
      open_('pc2'); r.other = open(); open_('pc1'); r.back = open();
      r.saved = JSON.stringify(db).includes('sheetTab');
      delete db.characters.gone; _sheetTabs.pc1 = 'nonsense'; renderApp(); r.unknown = open();
      const real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('blocked'); }; showSheetTab('features'); r.blocked = open(); Storage.prototype.setItem = real;
      showSheetTab('actions'); mcEditIdx = null; $('#cs-top .mc-pill').click(); r.pill = open(); r.editor = $('#mc-editor-slot').children.length > 0; r.marked = document.querySelectorAll('.mc-pill.active').length; $('#cs-top .mc-pill').click(); r.shut = $('#mc-editor-slot').children.length;
      return r;
    });
    check('a tab opens when pressed', tabs.clicked === 'bag', tabs);
    check('each character remembers its own tab', tabs.other === 'actions' && tabs.back === 'bag', tabs);
    check('the open tab is not part of the saved campaign', !tabs.saved);
    check('an unknown tab falls back to Actions, and blocked storage does no harm', tabs.unknown === 'actions' && tabs.blocked === 'features', tabs);
    check('pressing a class at the top opens its editor in Story', tabs.pill === 'story' && tabs.editor && tabs.marked === 2 && tabs.shut === 0, tabs);
    await pg.focus('#sheet-tab-story'); await pg.keyboard.press('ArrowRight');
    check('arrow keys move between tabs', await pg.evaluate(() => document.activeElement.id === 'sheet-tab-actions' && !$('#sheet-panel-actions').hidden));

    // Hit points
    const hp = await pg.evaluate(() => {
      const ch = open_('pc4'), c = ch.combat, r = {}, set = (hp, t = 0) => { c.maxHP = 40; c.currentHP = hp; c.tempHP = t; ch.deathSaves = { successes: 0, failures: 0 }; renderApp(); }, press = s => $(s).click(), now = () => [c.currentHP, c.tempHP, ch.deathSaves.failures].join();
      const type = (s, v) => { const e = $(s); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
      set(20, 1); press('.hp-step-down'); r.temp = now(); press('.hp-step-down'); r.down = now(); r.shown = $('#hp-now').value;
      set(1); press('.hp-step-down'); r.zero = now(); r.saves = !!$('.death-saves-top'); press('.hp-step-down'); r.below = now();
      ch.deathSaves.failures = 2; press('.hp-step-up'); r.up = now(); r.savesGone = !$('.death-saves-top');
      set(40); press('.hp-step-up'); r.max = now();
      set(20); type('#hp-now', '999'); r.big = now(); type('#hp-now', ''); r.empty = now(); r.emptyShown = $('#hp-now').value; type('#hp-now', '-5'); r.negative = now();
      ch.deathSaves.failures = 2; type('#hp-now', '7'); r.revived = now(); type('#hp-max', '50'); r.newMax = [c.maxHP, c.currentHP].join();
      set(20); $('#hp-amount').value = '12'; press('.hp-dmg-btn'); r.dmg = now(); r.float = $('.hp-float')?.textContent; $('#hp-amount').value = '5'; press('.hp-heal-btn'); r.heal = now();
      press('.hp-dmg-btn'); r.none = now(); r.focus = document.activeElement.id; $('#hp-amount').value = '9'; press('.hp-step-up'); r.kept = $('#hp-amount').value;
      set(10); r.status = $('.hp-status').textContent; r.always = document.querySelectorAll('.survival-panel .ds-group input').length; r.before = Object.keys(ch).includes('portraitTilt');
      return r;
    });
    check('− takes temporary hit points first', hp.temp === '20,0,0' && hp.down === '19,0,0' && hp.shown === '19', hp);
    check('− stops at 0 and never adds a failed death save', hp.zero === '0,0,0' && hp.below === '0,0,0', hp);
    check('death saves appear at the top at 0, and are always in Actions', hp.saves && hp.savesGone && hp.always === 6, hp);
    check('+ from 0 clears the death saves, and + stops at the maximum', hp.up === '1,0,0' && hp.max === '40,0,0', hp);
    check('typed hit points stay between 0 and the maximum', hp.big === '40,0,0' && hp.negative === '0,0,0', hp);
    check('an emptied box changes nothing', hp.empty === '40,0,0' && hp.emptyShown === '40', hp);
    check('typing hit points at 0 clears the death saves', hp.revived === '7,0,0', hp);
    check('the maximum can be typed and leaves current alone', hp.newMax === '50,7', hp);
    check('damage and healing use the shared amount', hp.dmg === '8,0,0' && hp.float === '−12' && hp.heal === '13,0,0', hp);
    check('with no amount nothing happens and the box is ready to type in', hp.none === '13,0,0' && hp.focus === 'hp-amount', hp);
    check('a − or + press keeps an amount being typed', hp.kept === '9', hp);
    check('the state is written out', hp.status === 'Bloodied', hp.status);
    await pg.evaluate(() => { db.characters.pc4.combat.currentHP = 30; renderApp(); scrollTo(0, 0); });
    const s = await (await pg.$('.hp-step-down')).boundingBox(); await pg.mouse.move(s.x + 20, s.y + 20); await pg.mouse.down(); await wait(1000); await pg.mouse.up(); await wait(50);
    const held = await pg.evaluate(() => db.characters.pc4.combat.currentHP); await wait(300);
    check('holding − keeps going, and letting go stops it', held < 28 && held > 15 && held === await pg.evaluate(() => db.characters.pc4.combat.currentHP), held);

    const rest = await pg.evaluate(() => { const ch = open_('pc4'); ch.combat.currentHP = 5; ch.combat.hitDiceUsed = {}; renderApp(); const before = $('.hd-val').textContent; openShortRestDialog(); shortRestRollHD(); const r = { before, after: $('.hd-val').textContent, hp: ch.combat.currentHP, shown: +$('#hp-now').value }; closeModal(); return r; });
    check('rolling a hit die updates the hit dice and hit points behind the window', rest.before === '5/5d8' && rest.after === '4/5d8' && rest.hp > 5 && rest.shown === rest.hp, rest);

    // Portrait
    await pg.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 400; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 200, 200); x.fillStyle = '#33c'; x.fillRect(200, 0, 200, 200);
      window.pic_ = c.toDataURL(); window._isBase64Portrait = () => false; const ch = open_('pc4'); ch.portrait = pic_; renderApp(); openPortraitFramer(null); await new Promise(r => setTimeout(r, 100));
    });
    const f = await (await pg.$('#pf-frame')).boundingBox(), cx = f.x + f.width / 2, cy = f.y + f.height / 2;
    await pg.mouse.move(cx, cy); await pg.mouse.down(); await pg.mouse.move(cx + 60, cy, { steps: 4 }); await pg.mouse.up();
    const drag = await pg.evaluate(() => +$('#pf-x').value); await pg.mouse.wheel({ deltaY: -100 }); await wait(60);
    const por = await pg.evaluate(() => {
      const r = { zoom: +$('#pf-zoom').value }, ch = db.characters.pc4; $('#pf-tilt').value = 30; pfUpdate(); r.live = $('#pf-img-tilt').style.transform; [...document.querySelectorAll('#modal-content .btn')].find(e => e.textContent === 'Save picture').click();
      r.saved = [ch.portraitTilt, ch.portraitX, ch.portraitZoom]; r.sheet = $('#cs-portrait .portrait-tilt').style.transform;
      ch.portraitTilt = '9999"><img src=x onerror=alert(1)>'; ch.portraitX = '"><b id=bad>'; renderApp(); r.clamped = $('#cs-portrait .portrait-tilt').style.transform; r.safe = !$('#bad') && document.querySelectorAll('#cs-portrait img').length === 1;
      ch.portraitTilt = 20; openPortraitFramer(null); pfReset(); savePortrait(); r.reset = 'portraitTilt' in ch; ch.portraitTilt = 20; removePortrait(); r.removed = 'portraitTilt' in ch || 'portrait' in ch; r.shade = !!$('.portrait-shade');
      _portraitTarget = { companionId: 'comp1' }; openPortraitFramer(pic_); r.comp = !!$('#pf-tilt'); _portraitTarget = null; closeModal(); return r;
    });
    check('dragging right shows more of the left side', drag < 30 && drag >= 20, drag);
    check('scrolling over the picture zooms', por.zoom === 106, por);
    check('tilt shows at once, is saved, and shows on the sheet', por.live === 'rotate(30deg)' && por.saved[0] === 30 && por.saved[1] === drag && por.saved[2] === 106 && por.sheet === 'rotate(30deg)', por);
    check('bad picture numbers are cleaned, not run', por.clamped === 'rotate(180deg)' && por.safe, por);
    check('no tilt means nothing extra is saved, and Remove clears it', !por.reset && !por.removed && por.shade && !hp.before, por);
    check('companions get tilt later, with their own screens', !por.comp);

    // Inspiration sits at the top, where it isn't forgotten
    const insp = await pg.evaluate(() => {
      const ch = open_('pc1'), b = () => $('.cs-inspiration-toggle'), r = { count: document.querySelectorAll('.cs-inspiration-toggle').length, text: b().textContent };
      ch.inspiration = false; renderApp(); r.off = b().getAttribute('aria-pressed'); b().click(); r.on = [ch.inspiration, b().getAttribute('aria-pressed'), b().classList.contains('active')].join(); updateHPDisplay(); r.kept = b().getAttribute('aria-pressed'); return r;
    });
    check('Inspiration is named, at the top, and switches on', insp.count === 1 && insp.text.includes('Inspiration') && insp.off === 'false' && insp.on === 'true,true,true' && insp.kept === 'true', insp);

    // Combat rows and the Conditions window: everything stays inside its own box
    for (const w of [1600, 390]) {
      await pg.setViewport({ width: w, height: 900 });
      const c = await pg.evaluate(() => {
        const out = [], box = e => e.getBoundingClientRect(), inside = (a, b) => { a = box(a); b = box(b); return a.left >= b.left - .5 && a.right <= b.right + .5 && a.top >= b.top - .5 && a.bottom <= b.bottom + .5; };
        db.characters.pc1.exhaustionLevel = 2; showCampaign('c1', 'initiative');
        document.querySelectorAll('.init-order:not(.is-branch)').forEach(o => { const r = box(o); if (Math.abs(r.width - r.height) > .5) out.push('circle ' + r.width + 'x' + r.height); if (!inside(o.querySelector('.init-order-input'), o)) out.push('initiative number leaves its circle'); });
        document.querySelectorAll('.initiative-row').forEach(r => { const a = r.querySelector('.init-ac'); if (!a) return out.push('AC has no box'); const s = a.querySelector('strong'); if (!a.querySelector('.emblem-art') || !inside(s, a) || box(s).left - box(a).left < 6) out.push('AC is cramped in its shield'); if (box(s).top < box(a.querySelector('small')).bottom - 1) out.push('AC touches its number'); });
        openConditionPicker(getInitiative().combatants.findIndex(x => x.charId === 'pc1'));
        const ex = $('.cond-exhaustion'); if (!ex) out.push('no exhaustion');
        document.querySelectorAll('.condition-option').forEach(o => o.querySelectorAll('span, button, input').forEach(e => { if (!inside(e, o)) out.push(o.textContent.trim().split(/\s+/)[1] + ' spills out'); }));
        ex.querySelectorAll('button')[1].click(); if (db.characters.pc1.exhaustionLevel !== 3 || $('.cond-exhaustion-level').textContent !== '3') out.push('+ does not raise exhaustion');
        closeModal(); return [...new Set(out)];
      });
      check(`combat rows and conditions keep inside their boxes at ${w}`, !c.length, c);
    }

    // Fit
    const over = [];
    for (const w of [1920, 1200, 1000, 390]) {
      await pg.setViewport({ width: w, height: 900 });
      over.push(...await pg.evaluate(async w => {
        const ch = open_('pc1'); ch.name = 'Bartholomew-Ignatius Featherstonehaugh the Third'; ch.classes = [['Druid', 3], ['Wizard', 3], ['Blood Hunter', 1], ['Sorcerer', 1]].map(([c, level]) => ({ class: c, subclass: '', level })); const out = [];
        for (const [k] of SHEET_TABS) { renderApp(); showSheetTab(k); await new Promise(r => setTimeout(r, 40)); const x = document.documentElement.scrollWidth - innerWidth; if (x > 1) out.push(`${k} at ${w}: ${x}px, ${[...document.querySelectorAll('#app *, header *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(-1).map(e => e.className || e.tagName)}`); }
        return out;
      }, w));
    }
    check('a long name and four classes fit at every width', !over.length, over);
    check('no page errors', !errs.length, errs);
  } finally { await b.close(); }
  console.log(`\n${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
