// ── The Spells page ──────────────────────────────────────────────────────────
// Draws the Spells tab: slots, search, one section per class, and the Choose spells screen.
// What a character has comes from spellbookView (spellbook-rules.js); nothing here works out rules.
// View state lives in memory only and starts fresh for each character.
const _SP_HEAD = ['Cantrips', '1st level', '2nd level', '3rd level', '4th level', '5th level', '6th level', '7th level', '8th level', '9th level'];
const _SP_START = { q: '', group: 'class', open: null, adjust: false, choose: null, swap: null, swapHome: false };
const _SP_FILTERS = { lvl: 'all', school: 'all', src: 'all', list: 'mine', conc: false, ritual: false };
let _spv = { ..._SP_START, f: { ..._SP_FILTERS }, char: null };

const _spText = s => String(s || '').toLowerCase();
let _spIndex = { db: null, map: null };
// Rules data for a saved spell or a name, in the character's edition; null when there is none
function _spellFind(ch) {
  if (!_spIndex.map || _spIndex.db !== allSpellsDb) {
    const map = new Map();
    (allSpellsDb || []).forEach(s => { const k = _spText(s.name); if (!map.has(k)) map.set(k, []); map.get(k).push(s); });
    _spIndex = { db: allSpellsDb, map };
  }
  const ed = _spellEditionFor(ch);
  return item => {
    if (item && typeof item === 'object' && item._custom && item.desc !== undefined) return item;
    const name = typeof item === 'object' && item ? item.name : item, found = _spIndex.map.get(_spText(name));
    if (found) return found.find(s => (s.edition || '2024') === ed) || found[0];
    const own = (customSpells || []).find(s => s.name === name);
    return own ? { ...own, _custom: true } : null;
  };
}
function _book(ch) { loadCustomSpells(); return spellbookView(ch, _spellFind(ch)); }
function spellsLeft(ch) { return _book(ch).sections.reduce((n, s) => n + s.left, 0); }
const _spChar = () => db.characters[currentCharId];
const _spEntry = (ch, key) => _book(ch).entries.find(e => e.key === key);
const _spKey = el => el.closest('[data-key]')?.dataset.key;

// ── Drawing ──
function renderSpellsSection(ch) {
  if (_spv.char !== ch.id) _spv = { ..._SP_START, f: { ..._SP_FILTERS }, char: ch.id };
  return `<div class="sheet-panel" id="spells-page">${_spPageHtml(ch)}</div>`;
}
function _spPageHtml(ch) {
  const book = _book(ch), sec = _spv.choose && book.sections.find(s => s.cls === _spv.choose);
  if (!sec) { _spv.choose = null; _spv.swap = null; }
  return sec ? _spChooseHtml(ch, book, sec) : _spHomeHtml(ch, book);
}
// Runs a redraw, then puts the keyboard back where it was: the search box, or the same button on the same spell
function _spKeepPlace(draw) {
  const at = document.activeElement, page = document.getElementById('spells-page'); let back = null;
  if (page && at && page.contains(at)) {
    if (at.id === 'spell-q') { const sel = [at.selectionStart, at.selectionEnd]; back = () => { const n = document.getElementById('spell-q'); n?.focus({ preventScroll: true }); n?.setSelectionRange(...sel); }; }
    else if (at.id) back = () => document.getElementById(at.id)?.focus({ preventScroll: true });
    else if (at.closest('[data-key]')) {
      const row = at.closest('[data-key]'), key = row.dataset.key, i = [...row.querySelectorAll('button')].indexOf(at), box = at.closest('.sp-tray') ? '.sp-tray ' : '';
      back = () => { const r = [...document.querySelectorAll(`#spells-page ${box}[data-key]`)].find(x => x.dataset.key === key), b = r && [...r.querySelectorAll('button')]; if (b && b.length) b[Math.min(i, b.length - 1)].focus({ preventScroll: true }); };
    }
  }
  draw(); if (back) back();
}
// Redraws the page in place
function updateSpellsPage() {
  const page = document.getElementById('spells-page'), ch = _spChar(); if (!page || !ch) return;
  if (!allSpellsDb && !spellFetching) fetchAllSpells();
  _spKeepPlace(() => { page.innerHTML = _spPageHtml(ch); });
  _spTabCount(ch);
}
function _spTabLabel(ch) { const n = spellsLeft(ch); return n ? ` <span class="tab-left">${n} to choose</span>` : ''; }
function _spTabCount(ch) { const el = document.querySelector('#sheet-tab-spells .tab-extra'); if (el) el.innerHTML = _spTabLabel(ch); }
function _spSaved(ch) { saveData(db); updateSpellsPage(); }

const _spBtn = (label, call, cls = '', more = '') => `<button class="btn btn-sm ${cls}" onclick="${call}" ${more}>${label}</button>`;
const _spLink = (label, call, more = '') => `<button class="link-btn" onclick="${call}" ${more}>${label}</button>`;
const _spCount = (label, n, max) => max === null ? '' : `<span class="sp-count${n > max ? ' is-over' : ''}">${label} <b>${n} of ${max}</b>${n < max ? `, ${max - n} left to choose` : n > max ? `, ${n - max} over` : ''}</span>`;
const _spTitle = s => s.trait ? (s.cls === 'species' ? 'From your species' : 'From feats') : `${esc(s.cls)} ${s.level}`;
const _spCounts = s => _spCount('Cantrips', s.counts.cantrips, s.limits.cantrips) + (s.kind === 'book' ? _spCount('Spellbook', s.counts.known, s.limits.known) : s.kind === 'known' ? _spCount('Known', s.counts.known, s.limits.known) : '')
  + _spCount('Prepared', s.counts.prepared, s.limits.prepared) + _spCount('Mystic Arcanum', s.counts.arcanum, s.limits.arcanum);
const _SP_HOW = { book: 'spells go into a spellbook, and some of them are prepared each day.', list: 'prepares from the whole class list. Change them after a long rest.', fixed: 'prepares a set of spells that changes slowly, usually on a level up.', known: 'knows a set of spells and can always cast them.' };
const _spHow = s => s.kind ? `${esc(s.cls)}: ${_SP_HOW[s.kind]}` : '';

function _spTags(spell) {
  return [spell.ritual === 'yes' && 'Ritual', spell.concentration === 'yes' && 'Concentration'].filter(Boolean).join(' · ');
}
function _spBody(ch, spell, buttons = '') {
  if (!spell) return `<div class="sp-body"><p>No rules text for this spell.</p>${buttons}</div>`;
  const facts = [spell.school, spell.casting_time, spell.range, spell.duration, spell.components].filter(Boolean).map(esc).join(' · ');
  return `<div class="sp-body"><div class="sp-facts">${facts}</div><div class="rules-text">${renderRulesText(spell.desc, _spellTextCtx(spell, ch)) || 'No description.'}</div>
    ${spell.book || spell.source ? `<div class="sp-facts">${esc(spell.book || spell.source)}</div>` : ''}${buttons ? `<div class="sp-more">${buttons}</div>` : ''}</div>`;
}
// One spell the character has
function _spOwnRow(ch, e, book) {
  const s = e.spell, open = _spv.open === e.key, kind = (book.sections.find(x => x.cls === e.cls) || {}).kind;
  const info = [e.source && `<i>${esc(e.source)}${e.was ? `, instead of ${esc(e.was)}` : ''}</i>`, e.trait && e.free && `<i>${e.free.left ? `free cast ready${e.free.max > 1 ? ` (${e.free.left} of ${e.free.max})` : ''}` : 'free cast used'}</i>`, s && _spTags(s), e.note && `<i>${esc(e.note)}</i>`, !e.prepared && e.level !== null && e.origin !== 'grant' && 'Not prepared'].filter(Boolean).join(' · ');
  const canPrep = e.level > 0 && (e.origin === 'own' || e.origin === 'left') && kind !== 'known' && kind;
  const others = e.origin === 'own' ? book.sections.filter(x => x.kind && x.cls !== e.cls && !book.entries.some(y => y.cls === x.cls && y.name === e.name && y.origin === 'own')) : [];
  const more = !open ? '' : [canPrep && _spLink(e.prep >= 0 ? 'Unprepare' : 'Prepare', 'spellPrepare(this)'), e.origin === 'grant' && _spLink('Swap for another spell', 'spellSwap(this)'),
    e.was && _spLink(`Put ${esc(e.was)} back`, 'spellPutBack(this)', `data-id="${esc(e.id)}"`), ...others.map(x => _spLink(`Move to ${esc(x.cls)}`, 'spellMove(this)', `data-cls="${esc(x.cls)}"`)),
    e.trait && e.free && e.free.left < e.free.max && _spLink('Give a free cast back', 'spellFreeBack(this)'),
    s && s._custom && _spLink('Edit', 'spellEditCustom(this)', `data-spell="${esc(e.name)}"`), _spLink('Remove', 'spellRemove(this)')].filter(Boolean).join('');
  return `<div class="sp-row${e.prepared || e.ritual ? '' : ' is-dim'}" data-key="${esc(e.key)}">
    <div class="sp-line" onclick="spellOpen(this)">${s ? Look.sigil(s.school) || '<span></span>' : '<span></span>'}
      <div class="sp-title"><button class="sp-name" aria-expanded="${open}">${esc(e.name)}</button> <span class="sp-tags">${info}</span> ${s ? _costTag(s) : ''}</div>
      <span class="sp-when">${esc(String(s?.casting_time || '').split(',')[0])}</span><span class="sp-when">${esc(s?.range || '')}</span>
      <div class="sp-act">${canPrep && kind === 'book' ? _spBtn(e.prep >= 0 ? 'Unprepare' : 'Prepare', 'spellPrepare(this)') : ''}${e.castable ? _spBtn('Cast', 'spellCast(this)', 'btn-primary btn-cast') : e.ritual ? _spBtn('Cast as ritual', 'spellCast(this)', 'btn-cast') : ''}</div>
    </div>${open ? _spBody(ch, s, more) : ''}</div>`;
}
function _spByLevel(list, level, row) {
  const groups = new Map();
  list.forEach(x => { const l = level(x) ?? 10; if (!groups.has(l)) groups.set(l, []); groups.get(l).push(x); });
  return [...groups].sort((a, b) => a[0] - b[0]).map(([l, xs]) => `<h4 class="sp-lv">${_SP_HEAD[l] || 'Unknown level'}</h4>${xs.map(row).join('')}`).join('');
}
const _spSort = list => [...list].sort((a, b) => a.name.localeCompare(b.name));

// Best matches first: start of the name, start of a word, anywhere in the name, school or rules text
function _spRank(list, q, of = x => x) {
  const t = _spText(q).trim(); if (!t) return list;
  const rank = s => { const n = _spText(s.name); return n.startsWith(t) ? 0 : n.split(/[\s'/-]+/).some(w => w.startsWith(t)) ? 1 : n.includes(t) ? 2 : t.length > 2 && (_spText(s.school).includes(t) || _spText(s.desc).includes(t)) ? 3 : 9; };
  return list.map(x => [rank(of(x)), x]).filter(r => r[0] < 9).sort((a, b) => a[0] - b[0] || (of(a[1]).level_int ?? 10) - (of(b[1]).level_int ?? 10) || of(a[1]).name.localeCompare(of(b[1]).name)).map(r => r[1]);
}
function _spStatus() {
  return `<p class="sp-note"><span id="spell-status">${allSpellsDb ? '' : 'Loading spells…'}</span>${allSpellsDb || spellFetching ? '' : ' ' + _spLink('Try again', 'fetchAllSpells()')}</p>`;
}

// A spell from the full list. `why` marks one the character can't normally have
function _spDbRow(ch, spell, book, classes, why) {
  const key = 'db|' + spell.name, open = _spv.open === key, swap = _spv.swap;
  const free = !swap && classes.map(c => book.entries.find(e => e.origin === 'grant' && e.cls === c && e.name === spell.name)).find(Boolean);
  const act = c => {
    const s = book.sections.find(x => x.cls === c), e = book.entries.find(x => x.cls === c && x.name === spell.name && x.origin !== 'grant'), at = `data-cls="${esc(c)}"`;
    const inBook = s && s.kind === 'book' && spell.level_int > 0;
    if (!e) return _spBtn((spell.level_int === 0 || s?.kind === 'known' ? 'Learn' : inBook ? 'Add to book' : 'Prepare') + (classes.length > 1 ? ` (${esc(c)})` : ''), 'spellAdd(this)', '', at);
    const drop = l => _spBtn(l, 'spellDrop(this)', inBook ? '' : 'btn-primary', at);
    if (inBook) return _spBtn(e.prep >= 0 ? '✓ Prepared' : 'Prepare', 'spellPrepare(this)', e.prep >= 0 ? 'btn-primary' : '', `data-entry="${esc(e.key)}"`) + drop('✓ In book');
    return (e.prepared ? '' : _spBtn('Prepare', 'spellPrepare(this)', '', `data-entry="${esc(e.key)}"`)) + drop(e.origin === 'arcanum' ? '✓ Arcanum' : spell.level_int === 0 || s?.kind === 'known' ? '✓ Known' : e.prepared ? '✓ Prepared' : '✓ On sheet');
  };
  const buttons = swap ? _spBtn('Use this one', 'spellSwapTo(this)', 'btn-primary') : why ? _spLink('Add anyway', 'spellAdd(this)', `data-cls="${esc(classes[0] || 'other')}"`)
    : free ? _spBtn('Swap', 'spellSwap(this)', '', `data-id="${esc(free.id)}"`) : classes.map(act).join('');
  const info = [spell.level_int ? _ORD[spell.level_int] : 'Cantrip', esc(spell.school), _spTags(spell), free && `<i>Free from ${esc(free.source)}${free.was ? `, instead of ${esc(free.was)}` : ''}</i>`, why && `<i>${esc(why)}</i>`, spell._custom && 'Custom'].filter(Boolean).join(' · ');
  return `<div class="sp-row" data-key="${esc(key)}" data-spell="${esc(spell.name)}"><div class="sp-line is-db" onclick="spellOpen(this)">${Look.sigil(spell.school) || '<span></span>'}
    <div class="sp-title"><button class="sp-name" aria-expanded="${open}">${esc(spell.name)}</button> <span class="sp-tags">${info}</span> ${_costTag(spell)}</div><div class="sp-act">${buttons}</div></div>
    ${open ? _spBody(ch, spell, spell._custom ? _spLink('Edit', 'spellEditCustom(this)', `data-spell="${esc(spell.name)}"`) : '') : ''}</div>`;
}

// ── Slots and numbers ──
const _STAR = '<svg viewBox="0 0 22 28" aria-hidden="true"><path d="M11 1 13.6 11.4 21 14 13.6 16.6 11 27 8.4 16.6 1 14 8.4 11.4Z"/><path class="hi" d="M11 10 12.4 12.6 15 14 12.4 15.4 11 18 9.6 15.4 7 14 9.6 12.6Z"/></svg>';
function _spSlotsHtml(ch) {
  const sp = ch.spells, adj = _spv.adjust, caster = casterEntries(ch).length > 0;
  const group = (level, label, cur, max) => `<div class="sp-slotlv" data-level="${level}"><span class="sp-slotname">${label}</span><div class="sp-stars">
    ${Array.from({ length: max }, (_, i) => `<button class="sp-star${i < cur ? ' is-on' : ''}" onclick="spellSlotClick('${level}',${i})" aria-label="${level === 'pact' ? 'Pact' : _ORD[level] + '-level'} slot ${i + 1}, ${i < cur ? 'ready' : 'used'}">${_STAR}</button>`).join('')}</div>
    ${adj ? `<span class="sp-adj"><button class="slot-adj-btn" onclick="spellSlotTotal('${level}',-1)" aria-label="One less">−</button><b>${max}</b><button class="slot-adj-btn" onclick="spellSlotTotal('${level}',1)" aria-label="One more">+</button></span>` : ''}</div>`;
  const levels = _ORD.map((_, l) => l).slice(1).filter(l => (sp.slotsMax[l] || 0) > 0 || (adj && caster)).map(l => group(l, _ORD[l], sp.slots[l] || 0, sp.slotsMax[l] || 0)).join('');
  const pact = sp.pactSlotLevel ? group('pact', `Pact, ${_ORD[sp.pactSlotLevel]} level <small>back on a short rest</small>`, sp.pactSlots || 0, sp.pactSlotsMax || 0) : '';
  const bonus = adj ? `<div class="sp-bonus">Item bonuses: <label>DC <input type="number" id="spell-bonus-dc" value="${parseInt(ch.spellBonus?.dc) || 0}" onchange="setSpellBonus('dc',this.value)"></label>
    <label>Attack <input type="number" id="spell-bonus-atk" value="${parseInt(ch.spellBonus?.atk) || 0}" onchange="setSpellBonus('atk',this.value)"></label>${slotTotals(ch).changed ? _spLink('Back to normal totals', 'spellSlotsNormal()') : ''}</div>` : '';
  if (!caster && !_book(ch).entries.length) return '';
  return `<div class="sp-slots">${levels}${pact}${_spLink(adj ? 'Done' : 'Adjust slots and bonuses', 'spellAdjust()', 'data-adjust')}${bonus}</div>`;
}
function _spStatsHtml(ch, book) {
  const pb = profBonus(ch.level), dc = parseInt(ch.spellBonus?.dc) || 0, atk = parseInt(ch.spellBonus?.atk) || 0, sign = n => (n >= 0 ? '+' : '') + n;
  const line = (label, ab) => `<span>${esc(label)} (${ABILITY_SHORT[ab]}): save DC <b>${8 + pb + mod(ch.abilities[ab]) + dc}</b>, attack <b>${sign(pb + mod(ch.abilities[ab]) + atk)}</b></span>`;
  const casts = book.sections.filter(s => s.ability), abs = new Set(casts.map(s => s.ability));
  const feats = [...new Set(book.entries.filter(e => (e.origin === 'feat' || e.trait) && ABILITY_SHORT[e.ability] && !abs.has(e.ability)).map(e => e.ability))];
  const lines = casts.map(s => line(s.cls, s.ability)).concat(feats.map(ab => { const by = book.entries.filter(e => e.ability === ab), sp = by.some(e => e.cls === 'species'), ft = by.some(e => e.cls === 'feat'); return line(sp && ft ? 'Species and feat spells' : sp ? 'Species spells' : 'Feat spells', ab); }));
  return `<div class="sp-stats">${lines.join('') || `<span>${esc(ch.class)} doesn't cast spells. You can still search for one and add it.</span>`}</div>`;
}

// ── My spells ──
function _spHomeHtml(ch, book) {
  const q = _spv.q.trim();
  return `<h2 class="sp-h">Spells</h2>${_spStatsHtml(ch, book)}${_spSlotsHtml(ch)}
    <input type="text" id="spell-q" class="sp-search" value="${esc(_spv.q)}" placeholder="Search any spell, on your sheet or not" aria-label="Search any spell" autocomplete="off" oninput="spellSearch(this.value)">
    ${allSpellsDb ? '' : _spStatus()}<div class="sp-results">${_spHomeList(ch, book, q)}</div>`;
}
function _spHomeList(ch, book, q) {
  const row = e => _spOwnRow(ch, e, book), byLevel = list => _spByLevel(_spSort(list), e => e.level, row);
  if (q) {
    const mine = _spRank(book.entries, q, e => e.spell || { name: e.name, level_int: e.level }), have = new Set(book.entries.map(e => e.name));
    const groups = { add: [], later: [], other: [] };
    _spRank(getMergedSpells(ch), q).forEach(s => { if (!have.has(s.name)) { const r = spellReason(ch, s); groups[r.group].push(_spDbRow(ch, s, book, r.classes, r.group === 'add' ? '' : r.text)); } });
    const part = (title, rows) => rows.length ? `<h4 class="sp-lv">${title}</h4>${rows.join('')}` : '';
    return part('On your sheet', mine.map(row)) + part('You could add', groups.add) + part('Not yet: you need a higher level', groups.later) + part('Not on your class lists', groups.other)
      || (allSpellsDb ? `<p class="sp-note">No spell matches “${esc(q)}”. Check the spelling, or make it yourself. ${_spBtn('Make a custom spell', 'openCustomSpellModal()')}</p>` : '');
  }
  const group = `<div class="sp-chips">${[['class', 'By class'], ['level', 'Ready to cast, by level']].map(([v, t]) => `<button class="sp-chip" aria-pressed="${_spv.group === v}" onclick="spellGroup('${v}')">${t}</button>`).join('')}</div>`;
  if (_spv.group === 'level') return group + (byLevel(book.entries.filter(e => e.castable)) || '<p class="sp-note">Nothing prepared yet.</p>');
  const sections = book.sections.map(s => {
    const mine = book.entries.filter(e => e.cls === s.cls);
    const options = (list, now) => list.map(([v, t]) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const traits = [...(s.variants || []).map(v => `<label class="sp-variant">${esc(v.sub)}: <select data-sub="${esc(v.sub)}" onchange="spellVariant(this)"><option value="">${v.optional ? `${esc(v.kind)}: standard` : `Choose your ${esc(v.kind.toLowerCase())}…`}</option>${options(v.options.map(o => [o, o]), v.picked)}</select></label>`),
      ...(s.abilities || []).map(a => `<label class="sp-variant">${esc(a.source)} casts with <select data-source="${esc(a.source)}" onchange="spellTraitAbility(this)">${options([['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']], a.value)}</select></label>`)];
    const extra = [...traits, s.variant && `<label class="sp-variant">${esc(s.variant.sub)}: <select data-sub="${esc(s.variant.sub)}" onchange="spellVariant(this)"><option value="">Choose one…</option>${s.variant.options.map(o => `<option${o === s.variant.picked ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`,
      ...s.choices.map(c => `<span>${esc(c.source)} gives you a free spell. ${_spBtn('Pick a spell', 'spellSwap(this)', '', `data-id="${esc(c.id)}"`)}</span>`),
      ...s.removed.map(r => _spLink(`Put ${esc(r.name)} back`, 'spellPutBack(this)', `data-id="${esc(r.id)}"`))].filter(Boolean);
    return `<section class="sp-section" data-cls="${esc(s.cls)}"><div class="sp-head"><h3>${_spTitle(s)}</h3><div class="sp-counts">${_spCounts(s)}</div>${s.kind ? _spBtn('Choose spells', 'spellChoose(this)') : ''}</div>
      ${extra.length ? `<div class="sp-extra">${extra.join('')}</div>` : ''}${byLevel(mine) || (s.trait ? '' : `<p class="sp-note">No spells yet. ${_spHow(s)}</p>`)}</section>`;
  }).join('');
  const rest = (cls, title) => { const l = book.entries.filter(e => e.cls === cls); return l.length ? `<section class="sp-section" data-cls="${cls}"><div class="sp-head"><h3>${title}</h3></div>${byLevel(l)}</section>` : ''; };
  return (book.entries.length ? group : '') + sections + (book.sections.some(s => s.cls === 'feat') ? '' : rest('feat', 'From feats')) + rest('other', 'Other spells');
}

// ── Choose spells ── also the swap screen, while _spv.swap holds the free spell's id
function _spSwapInfo(book) {
  if (!_spv.swap) return null;
  const e = book.entries.find(x => x.id === _spv.swap); if (e) return { cls: e.cls, name: e.name, source: e.source, level: e.level, filter: e.filter };
  for (const s of book.sections) { const c = s.choices.find(x => x.id === _spv.swap); if (c) return { cls: s.cls, name: null, source: c.source, level: null, filter: c.filter }; }
  return null;
}
// The highest spell level to offer for a swap. A trait's choice says its own levels
function _spSwapTop(sec, swap) {
  if (!sec.trait) return Math.max(sec.max, swap.level || 0);
  const levels = f => f.any ? f.any.flatMap(levels) : f.levels || [];
  return !swap.filter ? swap.level || 0 : swap.filter.any ? 9 : swap.filter.names ? 9 : Math.max(0, ...levels(swap.filter));
}
function _spChooseHtml(ch, book, sec) {
  const swap = _spSwapInfo(book); if (!swap) _spv.swap = null;
  const top = swap ? _spSwapTop(sec, swap) : sec.max;
  const chips = [['all', 'All you can cast'], ['0', 'Cantrips'], ...Array.from({ length: top }, (_, i) => [String(i + 1), _ORD[i + 1]]), ['any', 'Every spell']].filter(([v]) => v !== '0' || sec.limits.cantrips !== null || swap);
  const f = _spv.f, opt = (v, t, now) => `<option value="${esc(v)}"${now === v ? ' selected' : ''}>${esc(t)}</option>`;
  const books = new Map(); (allSpellsDb || []).forEach(s => { if (s.src) books.set(s.src, s.book || s.src); });
  const classes = [...new Set((allSpellsDb || []).flatMap(s => String(s.dnd_class || '').split(',').map(x => x.trim())))].filter(Boolean).sort();
  const mine = book.entries.filter(e => e.cls === sec.cls), free = mine.filter(e => e.origin === 'grant'), chosen = mine.filter(e => e.origin !== 'grant');
  return `<div class="sp-choose"><div>${_spLink(swap ? 'Cancel swap' : 'Back to my spells', swap ? 'spellSwapCancel()' : 'spellHome()')}
    <h2 class="sp-h">${swap ? (swap.name ? `Swap ${esc(swap.name)}` : `Pick a spell from ${esc(swap.source)}`) : `Choose ${esc(sec.cls)} spells`}</h2>
    <p class="sp-note">${swap ? `${esc(swap.source)} gives you this spell. What you pick ${swap.name ? 'takes its place and ' : ''}stays free of your limit.` : _spHow(sec)}</p>
    <div class="sp-list-head"><input type="text" id="spell-q" class="sp-search" value="${esc(_spv.q)}" placeholder="Search these spells" aria-label="Search these spells" autocomplete="off" oninput="spellSearch(this.value)">
      <div class="sp-chips">${chips.map(([v, t]) => `<button class="sp-chip" aria-pressed="${f.lvl === v}" onclick="spellFilter('lvl','${v}')">${t}</button>`).join('')}</div>
      <div class="sp-filters"><select id="spell-f-list" aria-label="Spell list" onchange="spellFilter('list',this.value)">${opt('mine', sec.trait ? 'Spells that fit' : `${sec.cls} list`, f.list)}${classes.map(c => opt(c, `${c} list`, f.list)).join('')}</select>
        <select id="spell-f-school" aria-label="School" onchange="spellFilter('school',this.value)">${opt('all', 'Any school', f.school)}${Object.keys(SCHOOL_COLORS).map(s => opt(s, s, f.school)).join('')}</select>
        <select id="spell-f-src" aria-label="Book" onchange="spellFilter('src',this.value)">${opt('all', 'Any book', f.src)}${[...books].sort((a, b) => a[1].localeCompare(b[1])).map(([v, t]) => opt(v, t, f.src)).join('')}</select>
        <label><input type="checkbox" id="spell-f-ritual" ${f.ritual ? 'checked' : ''} onchange="spellFilter('ritual',this.checked)"> Rituals</label>
        <label><input type="checkbox" id="spell-f-conc" ${f.conc ? 'checked' : ''} onchange="spellFilter('conc',this.checked)"> Concentration</label>${_spLink('Make a custom spell', 'openCustomSpellModal()')}</div></div>
    ${allSpellsDb ? '' : _spStatus()}<div class="sp-list sp-results">${_spChooseList(ch, book, sec, swap)}</div></div>
  <aside class="sp-tray"><h3>${_spTitle(sec)}</h3><div class="sp-tray-counts">${_spCounts(sec)}</div>
    <details${(_spv.tray ?? innerWidth > 1100) ? ' open' : ''} ontoggle="_spv.tray=this.open"><summary>Spells so far</summary>
    ${free.length ? `<h4 class="sp-lv">Free spells</h4><ul>${_spSort(free).map(e => `<li data-key="${esc(e.key)}"><span>${esc(e.name)}${e.was ? ` <small>was ${esc(e.was)}</small>` : ''}</span>${swap ? '' : e.was ? _spLink('Undo', 'spellPutBack(this)', `data-id="${esc(e.id)}"`) : _spLink('Swap', 'spellSwap(this)')}</li>`).join('')}</ul>` : ''}
    ${_spByLevel(_spSort(chosen), e => e.level, e => `<div class="sp-tray-row" data-key="${esc(e.key)}"><span>${esc(e.name)}${e.prepared ? '' : ' <small>not prepared</small>'}</span><button class="sp-x" onclick="spellRemove(this)" aria-label="Remove ${esc(e.name)}">×</button></div>`)}
    ${mine.length ? '' : '<p class="sp-note">Spells you choose show up here.</p>'}</details>${swap ? '' : `<button class="btn btn-primary" onclick="spellHome()">Done</button>`}</aside></div>`;
}
function _spChooseList(ch, book, sec, swap) {
  const f = _spv.f, any = f.lvl === 'any', me = { cls: sec.cls, subclass: sec.subclass, level: sec.level, prog: (casterEntries(ch).find(e => e.cls === sec.cls) || {}).prog };
  const top = swap ? _spSwapTop(sec, swap) : any ? 9 : sec.max, given = new Set(book.entries.filter(e => e.cls === sec.cls).map(e => e.name));
  const pool = f.src === 'all' ? getMergedSpells(ch) : getMergedSpells(ch, (allSpellsDb || []).filter(s => s.src === f.src));
  const ok = s => {
    if (s.level_int > top || (f.lvl !== 'all' && !any && s.level_int !== +f.lvl)) return false;
    if ((f.school !== 'all' && s.school !== f.school) || (f.conc && s.concentration !== 'yes') || (f.ritual && s.ritual !== 'yes')) return false;
    if (f.list !== 'mine') return String(s.dnd_class || '').split(',').some(c => c.trim() === f.list);
    return any || (swap && swap.filter ? spellMatches(swap.filter, s) : s._custom || sec.trait || onSpellList(ch, me, s) || (!swap && given.has(s.name)));
  };
  const list = _spRank(pool.filter(ok), _spv.q), row = s => _spDbRow(ch, s, book, [sec.cls], '');
  const count = `<p class="sp-note">${list.length} spell${list.length === 1 ? '' : 's'}</p>`;
  if (!list.length) return allSpellsDb ? `<p class="sp-note">No spells match. Try fewer filters, or ${_spLink('make a custom spell', 'openCustomSpellModal()')}.</p>` : '';
  return count + (_spv.q.trim() ? list.map(row).join('') : _spByLevel(_spSort(list), s => s.level_int, row));
}

// ── What the buttons do ──
function spellSearch(v) {
  _spv.q = v; _spv.open = null;
  const ch = _spChar(), box = document.querySelector('#spells-page .sp-results'); if (!ch || !box) return;
  const book = _book(ch), sec = _spv.choose && book.sections.find(s => s.cls === _spv.choose);
  box.innerHTML = sec ? _spChooseList(ch, book, sec, _spSwapInfo(book)) : _spHomeList(ch, book, v.trim());
}
function spellGroup(v) { _spv.group = v; updateSpellsPage(); }
function spellFilter(k, v) { _spv.f[k] = v; _spv.open = null; updateSpellsPage(); }
function spellOpen(line) {
  if (window.event?.target.closest('.sp-act')) return; // a button on the row, not the row
  const key = _spKey(line); _spv.open = _spv.open === key ? null : key; updateSpellsPage();
  [...document.querySelectorAll('#spells-page [data-key]')].find(r => r.dataset.key === key)?.querySelector('.sp-name')?.focus({ preventScroll: true });
}
function _spGo(state) {
  Object.assign(_spv, { q: '', open: null, f: { ..._SP_FILTERS }, ...state }); updateSpellsPage();
  const page = document.getElementById('spells-page'); if (page && page.getBoundingClientRect().top < (parseFloat(getComputedStyle(page).scrollMarginTop) || 0)) page.scrollIntoView();
}
function spellChoose(btn) { _spGo({ choose: btn.closest('[data-cls]').dataset.cls, swap: null }); }
function spellHome() { _spGo({ choose: null, swap: null }); }
function spellSwap(btn) {
  const ch = _spChar(), id = btn.dataset.id || _spEntry(ch, _spKey(btn))?.id; if (!id) return;
  const back = _spv.choose, book = _book(ch); _spv.swap = id; const info = _spSwapInfo(book); if (!info) { _spv.swap = null; return; }
  _spGo({ choose: info.cls, swapHome: !back, f: { ..._SP_FILTERS, lvl: info.level === null ? 'all' : String(info.level) } });
}
function spellSwapCancel() { _spGo({ swap: null, choose: _spv.swapHome ? null : _spv.choose }); }
function spellSwapTo(btn) {
  const ch = _spChar(), name = btn.closest('[data-spell]').dataset.spell, id = _spv.swap; if (!ch || !id) return;
  setSwap(ch, id, id.endsWith('|' + name) ? undefined : name); saveData(db); spellSwapCancel();
}
function spellTraitAbility(sel) {
  const ch = _spChar(); if (!ch) return;
  ch.spells.traitAbility = { ...(ch.spells.traitAbility || {}), [sel.dataset.source]: sel.value }; _spSaved(ch);
}
function spellFreeBack(btn) { const ch = _spChar(), e = ch && _spEntry(ch, _spKey(btn)); if (e) { useFree(ch, e, -1); _spSaved(ch); } }
function spellPutBack(btn) { const ch = _spChar(); if (!ch) return; setSwap(ch, btn.dataset.id, undefined); _spSaved(ch); }
function spellVariant(sel) {
  const ch = _spChar(); if (!ch) return;
  ch.terrainPicks = { ...(ch.terrainPicks || {}) }; if (sel.value) ch.terrainPicks[sel.dataset.sub] = sel.value; else delete ch.terrainPicks[sel.dataset.sub];
  _spSaved(ch);
}
// After adding or preparing: say so when it goes past the rules, but never stop it
function _spWarn(ch, name, cls) {
  const book = _book(ch), s = book.sections.find(x => x.cls === cls), e = book.entries.find(x => x.cls === cls && x.name === name && x.origin !== 'grant'); if (!s || !e || !s.kind) return;
  const who = `a ${esc(s.cls)} ${s.level}`, over = (k, word) => s.limits[k] !== null && s.counts[k] > s.limits[k] ? `That's ${s.counts[k]} ${word}; ${who} normally has ${s.limits[k]}. Added anyway.` : '';
  const msg = e.level > s.max ? `${esc(name)} is above what ${who} can normally cast. Added anyway.`
    : e.level === 0 ? over('cantrips', 'cantrips') : s.kind === 'known' ? over('known', 'spells known') : e.prepared ? over('prepared', 'spells prepared') : '';
  if (msg) showToast(msg);
}
function spellAdd(btn) {
  const ch = _spChar(), name = btn.closest('[data-spell]').dataset.spell, cls = btn.dataset.cls, find = _spellFind(ch), spell = getMergedSpells(ch).find(s => s.name === name); if (!spell) return;
  addSpell(ch, spell, cls, find); _spSaved(ch); _spWarn(ch, name, cls);
}
function spellDrop(btn) {
  const ch = _spChar(), name = btn.closest('[data-spell]').dataset.spell, e = _book(ch).entries.find(x => x.cls === btn.dataset.cls && x.name === name && x.origin !== 'grant');
  if (e) { removeSpell(ch, e); _spSaved(ch); }
}
function spellRemove(btn) { const ch = _spChar(), e = _spEntry(ch, _spKey(btn)); if (e) { removeSpell(ch, e); _spSaved(ch); } }
function spellPrepare(btn) {
  const ch = _spChar(), e = _spEntry(ch, btn.dataset.entry || _spKey(btn)); if (!e) return;
  setPrepared(ch, e, e.prep < 0); _spSaved(ch); if (e.prep < 0) _spWarn(ch, e.name, e.cls);
}
function spellMove(btn) { const ch = _spChar(), e = _spEntry(ch, _spKey(btn)); if (e) { moveSpell(ch, e, btn.dataset.cls); _spv.open = `own|${btn.dataset.cls}|${e.name}`; _spSaved(ch); } }
function spellEditCustom(btn) {
  loadCustomSpells(); const i = customSpells.findIndex(s => s.name === btn.dataset.spell); if (i >= 0) openCustomSpellModal(i);
}
function spellSlotClick(level, i) {
  const ch = _spChar(); if (!ch) return; const sp = ch.spells, was = level === 'pact' ? sp.pactSlots || 0 : sp.slots[level] || 0, now = i < was ? i : i + 1;
  if (level === 'pact') sp.pactSlots = now; else sp.slots[level] = now;
  _spSaved(ch); document.querySelectorAll(`.sp-slotlv[data-level="${level}"] .sp-star`)[i]?.focus({ preventScroll: true });
}
function spellAdjust() { _spv.adjust = !_spv.adjust; updateSpellsPage(); }
function spellSlotTotal(level, by) { const ch = _spChar(); if (!ch) return; adjustSlots(ch, level === 'pact' ? 'pact' : +level, by); _spSaved(ch); }
function spellSlotsNormal() { const ch = _spChar(); if (!ch) return; normalSlots(ch); _spSaved(ch); }
function setSpellBonus(kind, value) {
  const ch = _spChar(); if (!ch) return;
  ch.spellBonus = { ...(ch.spellBonus || {}), [kind]: parseInt(value) || 0 }; saveData(db); renderApp();
}

// ── Casting ──
let _spCasting = null; // the row being cast, so the window can offer its free use
function spellCast(btn) {
  const ch = _spChar(), e = _spEntry(ch, _spKey(btn)); if (!e || e.level === null) return;
  spellCastFx(btn);
  if (e.ritual && !e.castable) { confirmCastRitual(e.name); return; }
  openCastModal(e.name, e.level, e.key);
}
function openCastModal(spellName, minLevel, key) {
  const ch = _spChar(); if (!ch) return;
  if (minLevel === 0) { castCantrip(spellName); return; }
  const e = key ? _spEntry(ch, key) : null, sp = ch.spells, full = fullSpellData(spellName, ch) || {}, q = `'${esc(jsStr(spellName))}'`;
  _spCasting = e && e.name === spellName ? { key, name: spellName } : null;
  const opt = (title, note, call, ok) => `<button class="btn cast-opt${ok ? ' btn-primary' : ''}" ${ok ? '' : 'disabled'} onclick="${call}"><span>${title}</span><small>${note}</small></button>`;
  const opts = [], arcanum = e?.origin === 'arcanum';
  if (e?.free) opts.push(opt(arcanum ? 'Mystic Arcanum' : 'Free cast', e.free.left > 0 ? `${e.free.left} left${e.at ? `, cast at ${_ORD[e.at]} level` : ''}` : 'used up', 'confirmCastFree()', e.free.left > 0));
  else if (e?.uses) opts.push(opt('Cast without a slot', e.uses === 'daily' ? 'once per long rest' : e.uses === 'will' ? 'as often as you like' : e.uses === 'ritual' ? 'as a ritual' : `spend points from ${esc(e.source)}`, 'confirmCastFree()', true));
  if (e?.mark) opts.push(opt(`Dragonmark slot (${_ORD[e.mark.level]})`, e.mark.left > 0 ? 'back on a short rest' : 'used up', 'confirmCastMark()', e.mark.left > 0));
  if (!arcanum && !e?.noSlots) {
    for (let l = minLevel; l <= 9; l++) if ((sp.slotsMax[l] || 0) > 0) opts.push(opt(`${_ORD[l]} level`, `${sp.slots[l] || 0} slot${sp.slots[l] === 1 ? '' : 's'}`, `confirmCast(${q},${l})`, sp.slots[l] > 0));
    if (sp.pactSlotsMax > 0) opts.push(opt(`Pact slot (${_ORD[sp.pactSlotLevel]})`, sp.pactSlotLevel < minLevel ? 'too low for this spell' : `${sp.pactSlots || 0} of ${sp.pactSlotsMax} left`, `confirmCastPact(${q})`, sp.pactSlots > 0 && sp.pactSlotLevel >= minLevel));
  }
  if (full.ritual === 'yes' && !e?.noSlots) opts.push(opt('Cast as a ritual', 'no slot, 10 minutes longer', `confirmCastRitual(${q})`, true));
  const upcast = String(full.desc || '').split(/\n{2,}/).find(b => /^\*\*(Using a Higher-Level Spell Slot|At Higher Levels)\.\*\*/.test(b));
  openModal(`<h2>Cast ${esc(spellName)}</h2><div class="cast-opts">${opts.join('') || '<p>You have no slot that can cast this spell.</p>'}</div>
    ${upcast ? `<div class="rules-text">${renderRulesText(upcast)}</div>` : ''}<div class="form-actions"><button class="btn" onclick="closeModal()">Cancel</button></div>`);
}
// Every way of casting ends here: log it, take over concentration (asking first), and redraw
function _spFinishCast(ch, name, level, log, spend) {
  const conc = fullSpellData(name, ch)?.concentration === 'yes', now = ch.activeConcentration;
  const go = () => {
    if (spend) spend();
    ch.sessionLog = [{ text: log, ts: Date.now() }, ...(ch.sessionLog || [])].slice(0, 100);
    if (conc) { ch.activeConcentration = { spellName: name, castLevel: level }; syncCompanionState(ch); }
    saveData(db); closeModal(); _spCasting = null;
    _preserveScroll(() => renderApp());
    if (level > 0) _afterCastCompanion(ch, name, level);
  };
  if (conc && now && now.spellName !== name) showConfirm(`This will end your concentration on ${now.spellName}. Continue?`, go); else go();
}
function confirmCast(name, level) {
  const ch = _spChar(); if (!ch) return;
  if ((ch.spells.slots[level] || 0) <= 0) { showAlert('No slots at that level!'); return; }
  _spFinishCast(ch, name, level, `${name} cast at ${_ORD[level]} level`, () => CharacterStore.useSpellSlot(currentCharId, level));
}
function confirmCastPact(name) {
  const ch = _spChar(); if (!ch) return;
  if ((ch.spells.pactSlots || 0) <= 0) { showAlert('No pact slots remaining!'); return; }
  const level = ch.spells.pactSlotLevel || 1;
  _spFinishCast(ch, name, level, `${name} cast at ${_ORD[level]} level (pact)`, () => CharacterStore.usePactSlot(currentCharId));
}
function confirmCastRitual(name) {
  const ch = _spChar(); if (!ch) return;
  _spFinishCast(ch, name, fullSpellData(name, ch)?.level_int || 1, `${name} (ritual)`, () => showToast(`<strong>${esc(name)}</strong> cast as a ritual`));
}
function confirmCastFree() {
  const ch = _spChar(), e = ch && _spCasting && _spEntry(ch, _spCasting.key); if (!e) return;
  if (e.free && e.free.left <= 0) { showAlert('That free cast is used up.'); return; }
  const how = e.origin === 'arcanum' ? 'Mystic Arcanum' : `free, ${e.source}`;
  _spFinishCast(ch, e.name, e.at || e.level, `${e.name} (${how})`, () => useFree(ch, e));
}
function confirmCastMark() {
  const ch = _spChar(), e = ch && _spCasting && _spEntry(ch, _spCasting.key); if (!e || !e.mark) return;
  if (e.mark.left <= 0) { showAlert('That slot is used up.'); return; }
  _spFinishCast(ch, e.name, e.mark.level, `${e.name} cast at ${_ORD[e.mark.level]} level (dragonmark)`, () => useMark(ch));
}
function castCantrip(name) {
  const ch = _spChar(); if (!ch) return;
  _spFinishCast(ch, name, 0, `${name} (cantrip)`, () => showToast(`<strong>${esc(name)}</strong> cast!`));
}
