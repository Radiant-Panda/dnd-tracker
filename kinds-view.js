// The NPC page: "Just an NPC" or "A companion", who they travel with, what kind they are, and the page that suits.
// The rules (levels, class numbers, your own stat blocks) are in companion-kind-rules.js. Whatever the kind, the result
// is stored as an ordinary stat block, AC and HP on the NPC, so combat and the players' view need nothing new.
//   npc.kind = { type: 'person' | 'creature' | 'class' | 'custom', key, calc: { ac, maxHP }, ...choices }
// calc is what was last worked out: a number the GM typed over keeps its difference when the kind is worked out again.
// An NPC with a stat block but no kind is from before this page: its numbers are never touched.

const _has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const _q = s => esc(jsStr(s));   // text inside a button's action
const _plus = n => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;

// ── Working the numbers out ──
function _kindRole(kind) { return typeof SIDEKICKS !== 'undefined' && kind?.type === 'person' && _has(SIDEKICKS.roles, kind.key) ? SIDEKICKS.roles[kind.key] : null; }
function _kindTemplate(kind) { return typeof COMPANION_TEMPLATES !== 'undefined' && kind?.type === 'class' && _has(COMPANION_TEMPLATES, kind.key) ? COMPANION_TEMPLATES[kind.key] : null; }
function _kindPerson(npc) { return _kindRole(npc.kind) ? resolveSidekick(SIDEKICKS, npc.kind, npc.kind.level ?? partyLevel(_npcParty(npc))) : null; }
function customMonster(id) {
  const b = _has(db.statBlocks, id) ? db.statBlocks[id] : null;
  return b ? { ...monsterFromForm(b.form), _customId: id } : null;
}
function _numbersFrom(m, source) {
  const { statBlock, legendaryMax } = _statBlockFromMonster(m);
  return { ac: m.ac, maxHP: Math.max(1, m.hp || 1), statBlock, legendaryMax, source: source || m.name };
}
// null: nothing to work out (fixed numbers, or the data isn't loaded yet)
function _kindNumbers(npc) {
  const k = npc.kind, role = _kindRole(k), t = _kindTemplate(k);
  if (role) {
    const r = _kindPerson(npc), n = _numbersFrom(r.monster, `${role.name}, level ${r.level}`);
    if (r.critOn < 20) n.statBlock.critOn = r.critOn;
    if (r.spellcasting) { const { top, lists, cantripsKnown, spellsKnown, ...cast } = r.spellcasting; n.statBlock.spellcasting = cast; }
    return n;
  }
  if (t) return _numbersFrom(resolveClassKind(t, k, db.characters[k.from] || null).monster, t.name);
  if (k?.type === 'custom') { const m = customMonster(k.key); return m && _numbersFrom(m); }
  return null;
}
// Puts worked-out numbers on the NPC (and their companion card and place in a fight). fresh: a new kind, at full health.
function _applyNumbers(npc, n, fresh) {
  const comp = _companionForNpc(npc), calc = !fresh && npc.kind.calc, ac = calc ? (npc.ac ?? 10) + n.ac - calc.ac : n.ac, max = Math.max(1, calc ? (npc.maxHP ?? 10) + n.maxHP - calc.maxHP : n.maxHP);
  const same = !fresh && calc && calc.ac === n.ac && calc.maxHP === n.maxHP && npc.statSource === n.source && (npc.legendaryMax || 0) === n.legendaryMax && stableJson(npc.statBlock) === stableJson(n.statBlock);
  if (same) return false;
  const who = comp || npc, hp = fresh ? max : carryHP(who.hp ?? max, npc.maxHP ?? max, max);
  Object.assign(npc, { ac, maxHP: max, statBlock: n.statBlock, statSource: n.source, legendaryMax: n.legendaryMax }); npc.kind.calc = { ac: n.ac, maxHP: n.maxHP };
  if (fresh) { who.tempHP = 0; if (comp) comp.uses = {}; }
  _syncCompanionFromNpc(npc); who.hp = hp;
  db.campaigns.forEach(c => c.initiative?.combatants?.forEach(cb => {
    if (cb.npcId === npc.id || (comp && cb.companionId === comp.id)) { cb.statBlock = JSON.parse(JSON.stringify(n.statBlock)); cb.legendaryMax = n.legendaryMax; }
  }));
  return true;
}
// Called before every save and after news from the database, in the GM's app only: people match the party's level,
// class companions follow the character whose numbers they use, and "Whole party" takes in anyone who joined.
// It only adds people: a character who leaves is taken off when they are deleted, on the device that did it.
function refreshCompanionKinds() {
  if (IS_PLAYER_VIEW || IS_SETUP_VIEW) return false;
  let changed = false;
  Object.values(db.npcs || {}).forEach(npc => {
    const comp = _companionForNpc(npc), k = npc.kind;
    if (comp?.wholeParty) {
      const ids = companionOwnerIds(comp), joined = _npcParty(npc).map(c => c.id).filter(id => !ids.includes(id));
      if (joined.length) { _setOwners(comp, [...ids, ...joined], true); changed = true; }
    }
    if (!(k?.type === 'person' && comp) && !(k?.type === 'class' && db.characters[k.from])) return;
    try { const n = _kindNumbers(npc); if (n && _applyNumbers(npc, n, false)) changed = true; } catch (e) { console.warn('[Kinds]', e.message); }   // one bad record never stops a save
  });
  return changed;
}
function _afterRemoteChange() { if (refreshCompanionKinds()) saveData(db); }
// The character whose numbers these are is being deleted: keep the numbers, now set by hand
function freezeKindFrom(npc, charId) {
  const k = npc.kind, t = _kindTemplate(k); if (k?.type !== 'class' || k.from !== charId) return;
  if (t) { const r = resolveClassKind(t, k, db.characters[charId] || null); k.hand = { level: r.level, mod: r.mod }; }
  k.from = 'hand';
}

// ── Choosing a kind ──
let _kindUi = { npc: null };   // what the page is showing; in memory only
function _ui(npcId) { if (_kindUi.npc !== npcId) _kindUi = { npc: npcId, q: '', show: 12, book: '', cr: '' }; return _kindUi; }
let _kindUndo = null;
const _KIND_FIELDS = ['kind', 'ac', 'maxHP', 'hp', 'tempHP', 'initBonus', 'statBlock', 'statSource', 'legendaryMax'], _KIND_CARD = ['hp', 'tempHP', 'uses', 'conditions'];
const _copyOf = (o, keys) => JSON.parse(JSON.stringify(Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]))));
function setNpcKind(npcId, kind, monster) {
  const npc = db.npcs[npcId]; if (!npc) return;
  const comp = _companionForNpc(npc);
  _kindUndo = { npcId, npc: _copyOf(npc, _KIND_FIELDS), card: comp && _copyOf(comp, _KIND_CARD) };
  npc.kind = kind;
  const n = monster ? _numbersFrom(monster) : _kindNumbers(npc);
  if (!n) { undoKind(); showToast('That could not be loaded. Try again.'); return; }
  _applyNumbers(npc, n, true);
  _kindUi = { npc: null }; _ui(npcId);
  saveData(db); renderApp(); window.scrollTo(0, 0);
  showToast(`<strong>${esc(_npcName(npc))}</strong> now uses ${esc(n.source)}. <button class="btn btn-sm" onclick="undoKind();this.parentElement.remove()">Undo</button>`, 9000);
}
function undoKind() {
  const u = _kindUndo, npc = u && db.npcs[u.npcId]; _kindUndo = null; if (!npc) return;
  _KIND_FIELDS.forEach(k => { delete npc[k]; }); Object.assign(npc, u.npc);
  const comp = _companionForNpc(npc);
  if (comp) { comp.legendaryMax = npc.legendaryMax || 0; comp.statSource = npc.statSource || ''; _syncCompanionFromNpc(npc); if (u.card) Object.assign(comp, u.card); }
  db.campaigns.forEach(c => c.initiative?.combatants?.forEach(cb => { if (cb.npcId === npc.id || (comp && cb.companionId === comp.id)) { if (npc.statBlock) cb.statBlock = JSON.parse(JSON.stringify(npc.statBlock)); else delete cb.statBlock; cb.legendaryMax = npc.legendaryMax || 0; } }));
  saveData(db); renderApp();
}
// A companion's switch. Turning it off asks first when players are running them, because they lose access.
function setNpcCompanion(npcId, on) {
  const npc = db.npcs[npcId], comp = _companionForNpc(npc); if (!npc || on === !!comp) return;
  if (!on) { if (companionOwnerIds(comp).length) { _confirmEndCompanion = npcId; renderApp(); } else endCompanionship(npcId); return; }
  const t = npc.travels || {}, ids = t.wholeParty ? _npcParty(npc).map(c => c.id) : (t.ownerCharIds || []).filter(id => db.characters[id]);
  makeCompanion(npcId, ids, { wholeParty: !!t.wholeParty, playerAccess: ['view', 'play', 'full'].includes(t.playerAccess) ? t.playerAccess : 'play' });
  renderApp();
}
function pickPersonKind(npcId, key) { setNpcKind(npcId, { type: 'person', key, level: null, base: null, choices: {} }); }
function pickCustomKind(npcId, id) { setNpcKind(npcId, { type: 'custom', key: id }); }
// Starts on someone they travel with who has the class, else whoever is ticked first, else by hand
function pickClassKind(npcId, key) {
  const npc = db.npcs[npcId], t = _kindTemplate({ type: 'class', key }); if (!npc || !t) return;
  const team = companionOwnerIds(_companionForNpc(npc)).map(id => db.characters[id]).filter(Boolean), cls = t.grantedBy?.cls;
  const who = classKindNeeds(t).length ? team.find(c => _ctClasses(c).some(x => x.class === cls)) || team[0] : null;
  setNpcKind(npcId, { type: 'class', key, variant: t.variants ? t.variants[0] : null, spellLevel: t.grantedBy?.spellLevel || null, from: who ? who.id : 'hand', hand: { level: partyLevel(_npcParty(npc)), mod: 3 } });
}
async function pickCreatureKind(npcId, index) {
  try { const m = (await _loadMonsters())[index]; setNpcKind(npcId, { type: 'creature', key: `${m.name}|${m.source}` }, m); } catch (e) { showToast('Could not load the monsters. Check your connection and try again.'); }
}
// Changing something about the kind they already have: their health moves with the maximum
function _changeKind(npcId, change) {
  const npc = db.npcs[npcId]; if (!npc?.kind) return;
  change(npc.kind, npc); const n = _kindNumbers(npc); if (n) _applyNumbers(npc, n, false);
  saveData(db); renderApp();
}
function setKindLevel(npcId, level) { _changeKind(npcId, (k, npc) => { const l = Math.max(1, Math.min(20, level)); k.level = level === null || l === partyLevel(_npcParty(npc)) ? null : l; }); }
function setKindOption(npcId, field, value) {
  _changeKind(npcId, k => {
    if (field === 'level' || field === 'mod') k.hand = { ...k.hand, [field]: field === 'level' ? Math.max(1, Math.min(20, parseInt(value) || 1)) : Math.max(-5, Math.min(10, parseInt(value) || 0)) };
    else k[field] = field === 'spellLevel' ? parseInt(value) || null : value;
  });
}

// ── The picker ──
function openKindPicker(npcId) { const u = _ui(npcId); u.picking = true; u.later = false; u.starting = false; u.q = ''; renderApp(); }
function closeKindPicker(npcId) { const u = _ui(npcId); if (u.starting) { u.starting = false; u.q = ''; } else { u.picking = false; u.later = true; } renderApp(); }
function setKindSearch(npcId, field, value) { const u = _ui(npcId); u[field] = value; if (field !== 'show') u.show = 12; const el = document.getElementById('kind-lists'); if (el) el.innerHTML = _kindListsHtml(db.npcs[npcId]); }
async function _needMonsterIndex() {
  if (monsterCache || _needMonsterIndex.busy) return; _needMonsterIndex.busy = true;
  try { const res = await fetch('./data/monsters-index.json?v=3'); if (!res.ok) throw new Error(res.status); monsterCache = await res.json(); _needMonsterIndex.failed = false; } catch (e) { _needMonsterIndex.failed = true; }
  _needMonsterIndex.busy = false;
  const el = document.getElementById('kind-lists'), npc = db.npcs[currentNpcId]; if (el && npc) renderApp();
}
const _kindBtn = (action, name, desc, right) => `<button class="kind-row" onclick="${action}"><span><b>${esc(name)}</b>${esc(desc)}</span><span>${esc(right)}</span></button>`;
function _classKindLabel(t) { const g = t.grantedBy || {}; return [g.cls ? `${g.cls}${g.subclass ? `, ${g.subclass}` : ''}` : t.kind === 'familiar' ? (g.pact ? 'Warlock familiar' : 'Familiar') : g.spell ? `${g.spell} spell` : 'Mount or pet', t.edition].join(', '); }
function _kindListsHtml(npc) {
  const u = _ui(npc.id), id = _q(npc.id), q = u.q.trim().toLowerCase(), hit = (...t) => t.join(' ').toLowerCase().includes(q), none = '<p class="kind-more">Nothing here matches.</p>', act = u.starting ? 'Copy' : 'Choose';
  const sec = (title, body) => `<div class="kind-group"><div class="cs-section-label">${title}</div>${body}</div>`;
  const people = !u.starting && _companionForNpc(npc) && typeof SIDEKICKS !== 'undefined' ? sec('People who level up', Object.entries(SIDEKICKS.roles).filter(([, r]) => hit(r.name, r.desc)).map(([k, r]) => _kindBtn(`pickPersonKind('${id}','${k}')`, r.name, r.desc, 'Choose')).join('') || none) : '';
  const all = (monsterCache || []).filter(m => hit(m.name) && (!u.book || m.book === u.book) && (u.cr === '' || m.cr_num === +u.cr));
  const beasts = sec('Creatures', !monsterCache ? `<p class="kind-more">${_needMonsterIndex.failed ? 'The monsters could not be loaded. Check your connection.' : 'Loading the monsters…'}</p>`
    : (all.slice(0, u.show).map(m => _kindBtn(u.starting ? `startFromCreature('${id}',${m.i})` : `pickCreatureKind('${id}',${m.i})`, m.name, `${m.size} ${m.type}, ${m.source_label || m.book}`, `CR ${m.cr === '?' ? '?' : m.cr}`)).join('') || none)
      + (all.length > u.show ? `<button class="btn btn-sm" onclick="setKindSearch('${id}','show',${u.show + 30})">Show more (${all.length - u.show} left)</button>` : '')
      + (u.starting ? '' : `<button class="btn btn-sm" onclick="openNpcStatBlockPicker('${id}')">Read them first</button>`));
  const T = typeof COMPANION_TEMPLATES !== 'undefined' ? Object.values(COMPANION_TEMPLATES).filter(t => hit(t.name, _classKindLabel(t), t.group || '', (t.variants || []).join(' '))).sort((a, b) => a.name.localeCompare(b.name) || b.edition.localeCompare(a.edition)) : [];
  const shown = q || u.allClass ? T : T.slice(0, 12);
  const cls = sec('From a class or spell', (shown.map(t => _kindBtn(u.starting ? `startFromClass('${id}','${_q(t.key)}')` : `pickClassKind('${id}','${_q(t.key)}')`, t.name, _classKindLabel(t), act)).join('') || none)
    + (shown.length < T.length ? `<button class="btn btn-sm" onclick="setKindSearch('${id}','allClass',true)">Show all ${T.length}</button>` : ''));
  const mine = Object.values(db.statBlocks || {}).filter(b => hit(b.name)).sort((a, b) => a.name.localeCompare(b.name)).map(b => { const m = customMonster(b.id);
    return `<div class="kind-own">${_kindBtn(u.starting ? `startFromCustom('${id}','${_q(b.id)}')` : `pickCustomKind('${id}','${_q(b.id)}')`, b.name, `AC ${m.ac}, ${m.hp} HP`, act)}${u.starting ? '' : `<button class="btn btn-sm" onclick="editStatBlock('${id}','${_q(b.id)}')">Edit</button><button class="btn btn-sm btn-danger" onclick="askDeleteStatBlock('${_q(b.id)}')">Delete</button>`}</div>`; }).join('');
  if (u.starting) return (Object.keys(db.statBlocks || {}).length ? sec('Your stat blocks', mine || none) : '') + beasts + cls;
  return people + beasts + cls + sec('Make your own', mine + _kindBtn(`startCopying('${id}')`, 'Start from something', 'Copy any stat block, then change what you like.', 'Pick one') + _kindBtn(`startBlank('${id}')`, 'Blank page', 'Fill it all in yourself.', 'Start'));
}
function _kindPickerHtml(npc, comp) {
  const u = _ui(npc.id), id = _q(npc.id), name = esc(_npcName(npc)); _needMonsterIndex();
  const books = [...new Map((monsterCache || []).map(m => [m.book, m.source_label || MONSTER_BOOK_NAMES[m.book] || m.book]))].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const crs = [[0, '0'], [0.125, '1/8'], [0.25, '1/4'], [0.5, '1/2'], ...Array.from({ length: 30 }, (_, i) => [i + 1, String(i + 1)])];
  return `<section class="kind-section"><h3>${u.starting ? 'What do you want to start from?' : comp ? `What kind of companion is ${name}?` : `Which stat block should ${name} use?`}</h3>
    <p class="kind-lead">${u.starting ? 'You get a copy to change. The original stays as it is.' : 'This fills in the numbers and changes the page. You can change it later.'}</p>
    <div class="kind-find"><input type="search" id="kind-search" value="${esc(u.q)}" placeholder="Search everything" aria-label="Search everything" oninput="setKindSearch('${id}','q',this.value)">
      <label>Book<select onchange="setKindSearch('${id}','book',this.value)"><option value="">All books</option>${books.map(([k, l]) => `<option value="${esc(k)}"${u.book === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label>Challenge<select onchange="setKindSearch('${id}','cr',this.value)"><option value="">Any</option>${crs.map(([n, l]) => `<option value="${n}"${u.cr === String(n) ? ' selected' : ''}>CR ${l}</option>`).join('')}</select></label></div>
    <div class="kind-lists" id="kind-lists">${_kindListsHtml(npc)}</div>
    <p class="kind-bar"><button class="btn" onclick="closeKindPicker('${id}')">${u.starting ? 'Back' : npc.statBlock ? `Keep ${esc(npc.statSource || 'their stat block')}` : 'Not now'}</button></p></section>`;
}

// ── Your own stat blocks: the editor ──
const _EDIT_MORE = [['saving_throws', 'Saving throws', 'DEX +5, WIS +3'], ['skills', 'Skills', 'Perception +4, Stealth +6'], ['senses', 'Senses', 'Darkvision 60 ft., Passive Perception 14'], ['languages', 'Languages', 'Common'],
  ['resistances', 'Resistances', 'cold, fire'], ['immunities', 'Immunities', 'poison'], ['vulnerabilities', 'Vulnerabilities', 'radiant'], ['condition_immunities', 'Conditions they can\'t have', 'charmed, frightened']];
const _EDIT_SECTIONS = { traits: 'Always on', actions: 'Action', bonus_actions: 'Bonus action', reactions: 'Reaction', legendary_actions: 'Legendary action' };
const _EDIT_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
function _startEdit(npcId, form, id, from) { const u = _ui(npcId); u.edit = { id: id || null, from: from || '', form }; u.err = ''; u.starting = false; u.q = ''; renderApp(); window.scrollTo(0, 0); }
function _copyForm(m) { const f = formFromMonster(m); f.name = `My ${m.name}`; return f; }
function startCopying(npcId) { const u = _ui(npcId); u.starting = true; u.q = ''; renderApp(); }
function startBlank(npcId) { _startEdit(npcId, blankForm()); }
async function startFromCreature(npcId, index) { try { const m = (await _loadMonsters())[index]; _startEdit(npcId, _copyForm(m), null, m.name); } catch (e) { showToast('Could not load the monsters. Check your connection and try again.'); } }
function startFromClass(npcId, key) {
  const t = _kindTemplate({ type: 'class', key }), npc = db.npcs[npcId]; if (!t || !npc) return;
  _startEdit(npcId, _copyForm({ ...resolveClassKind(t, { spellLevel: null, hand: { level: partyLevel(_npcParty(npc)), mod: 3 } }, null).monster, hp_formula: '', cr: '0' }), null, t.name);
}
function startFromCustom(npcId, id) { const m = customMonster(id); if (m) _startEdit(npcId, _copyForm(m), null, m.name); }
function editStatBlock(npcId, id) { const b = db.statBlocks?.[id]; if (b) _startEdit(npcId, JSON.parse(JSON.stringify(b.form)), id); }
// "Change these stats" on someone's page: their own stat block if they use one, else a copy of what they have
function editNpcStats(npcId) {
  const npc = db.npcs[npcId]; if (!npc?.statBlock) return;
  if (npc.kind?.type === 'custom' && db.statBlocks?.[npc.kind.key]) { editStatBlock(npcId, npc.kind.key); return; }
  _startEdit(npcId, _copyForm(monsterFromCard({ ...npc, name: npc.statSource || _npcName(npc) })), null, npc.statSource);
}
function cancelStatEdit(npcId) { const u = _ui(npcId); u.edit = null; u.err = ''; renderApp(); }
function _edit() { return _kindUi.edit; }
function kindEdit(field, value) { const e = _edit(); if (e) e.form[field] = value; }
function kindEditScore(ability, value) { kindEdit(ability, value); const el = document.getElementById('kind-mod-' + ability); if (el) el.textContent = _plus(mod(parseInt(value) || 10)); }
function kindEntry(i, field, value) { const e = _edit()?.form.entries[i]; if (e) e[field] = value; }
function kindDamage(i, j, field, value) { const d = _edit()?.form.entries[i]?.damage?.[j]; if (d) d[field] = value; }
function addKindEntry(section, kind) {
  _edit().form.entries.push(kind === 'attack' ? { section, kind, name: '', uses: '', mode: '', hit: 3, reach: 'reach 5 ft.', damage: [{ dice: '1d6 + 1', type: 'slashing' }], note: '' } : { section, kind: 'text', name: '', uses: '', desc: '' }); renderApp();
}
function removeKindEntry(i) { _edit().form.entries.splice(i, 1); renderApp(); }
function addKindDamage(i) { _edit().form.entries[i].damage.push({ dice: '1d6', type: 'fire' }); renderApp(); }
function removeKindDamage(i, j) { _edit().form.entries[i].damage.splice(j, 1); renderApp(); }
function saveStatBlock(npcId) {
  const u = _ui(npcId), e = u.edit, npc = db.npcs[npcId]; if (!e || !npc) return;
  u.err = formError(e.form); if (u.err) { renderApp(); document.querySelector('.kind-err')?.scrollIntoView({ block: 'center' }); return; }
  const id = e.id || 'sb_' + uid(), old = db.statBlocks?.[id]; db.statBlocks = db.statBlocks || {};
  e.form.name = e.form.name.trim(); db.statBlocks[id] = { id, name: e.form.name, form: e.form, createdAt: old?.createdAt || Date.now(), updatedAt: Date.now() };
  // Everyone else who uses it gets the new numbers; monsters already in a fight keep the ones they started with
  let others = 0;
  Object.values(db.npcs).forEach(x => { if (x.kind?.type === 'custom' && x.kind.key === id) { _applyNumbers(x, _kindNumbers(x), false); if (x !== npc) others++; } });
  u.edit = null; u.picking = false;
  if (npc.kind?.type === 'custom' && npc.kind.key === id) { saveData(db); renderApp(); } else setNpcKind(npcId, { type: 'custom', key: id });
  showToast(`Saved to your stat blocks.${others ? ` ${others} other${others > 1 ? 's' : ''} using it changed too.` : ''}`);
}
function askDeleteStatBlock(id) {
  const b = db.statBlocks?.[id]; if (!b) return;
  showConfirm(`Delete ${b.name} from your stat blocks? Anyone using it keeps their numbers.`, () => {
    Object.values(db.npcs).forEach(x => { if (x.kind?.type === 'custom' && x.kind.key === id) x.kind = { type: 'creature', key: b.name }; });
    delete db.statBlocks[id]; saveData(db); renderApp();
  });
}
function _editorHtml(npc) {
  const u = _ui(npc.id), { form: f, id, from } = u.edit, nid = _q(npc.id);
  const box = (label, field, type = 'number', more = '') => `<label>${label}<input type="${type}" value="${esc(f[field])}" ${more} oninput="kindEdit('${field}',this.value)"></label>`;
  const ent = (label, i, field, type = 'text', more = '') => `<label>${label}<input type="${type}" value="${esc(f.entries[i][field])}" ${more} oninput="kindEntry(${i},'${field}',this.value)"></label>`;
  const at = test => f.entries.map((e, i) => [e, i]).filter(([e]) => test(e));
  const attack = ([e, i]) => `<div class="kind-entry"><div class="kind-grid is-attack">${ent('Name', i, 'name')}${ent('To hit', i, 'hit', 'number')}${ent('Reach or range', i, 'reach')}<button class="btn btn-sm" onclick="removeKindEntry(${i})">Remove</button></div>
    ${e.damage.map((d, j) => `<div class="kind-grid is-damage"><label>Damage<input type="text" value="${esc(d.dice)}" placeholder="1d6 + 2" oninput="kindDamage(${i},${j},'dice',this.value)"></label><label>Type<select onchange="kindDamage(${i},${j},'type',this.value)">${[...new Set([d.type, ..._EDIT_TYPES])].map(t => `<option${t === d.type ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label><button class="btn btn-sm" onclick="removeKindDamage(${i},${j})">Remove damage</button></div>`).join('')}
    <button class="btn btn-sm" onclick="addKindDamage(${i})">Add damage</button><label>Extra effects<input type="text" value="${esc(e.note)}" oninput="kindEntry(${i},'note',this.value)"></label></div>`;
  const ability = ([e, i]) => `<div class="kind-entry"><div class="kind-grid is-ability">${ent('Name', i, 'name')}<label>When<select onchange="kindEntry(${i},'section',this.value);renderApp()">${Object.entries(_EDIT_SECTIONS).map(([k, l]) => `<option value="${k}"${k === e.section ? ' selected' : ''}>${l}</option>`).join('')}</select></label>${ent('Uses a day', i, 'uses', 'number', 'min="0" max="20" placeholder="Any"')}<button class="btn btn-sm" onclick="removeKindEntry(${i})">Remove</button></div>
    <label>What it does<textarea rows="3" oninput="kindEntry(${i},'desc',this.value)">${esc(e.desc)}</textarea></label></div>`;
  const rest = ['bonus_actions', 'reactions', 'legendary_actions'];
  return `<section class="kind-section kind-editor"><h3>${id ? 'Edit your stat block' : from ? `Your own, starting from ${esc(from)}` : 'Your own stat block'}</h3><p class="kind-lead">Saved to your stat blocks, so you can use it again for any companion, NPC or enemy.${id ? ' Everyone using it changes too.' : ''}</p>
    ${u.err ? `<p class="kind-err" role="alert">${esc(u.err)}</p>` : ''}
    <div class="kind-grid is-wide">${box('Name', 'name', 'text')}${box('Size', 'size', 'text')}${box('Type', 'type', 'text')}</div>
    <div class="kind-grid is-four">${box('Armor', 'ac')}${box('Hit points', 'hp')}${box('Speed', 'speed')}${box('Other speeds', 'moreSpeed', 'text', 'placeholder="fly 60 ft."')}</div>
    <div class="kind-grid is-six">${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => `<label>${a[0].toUpperCase() + a.slice(1)} <span id="kind-mod-${a}">${_plus(mod(parseInt(f[a]) || 10))}</span><input type="number" value="${esc(f[a])}" oninput="kindEditScore('${a}',this.value)"></label>`).join('')}</div></section>
  <section class="kind-section kind-editor"><h3>Attacks</h3>${at(e => e.kind === 'attack').map(attack).join('')}<button class="btn" onclick="addKindEntry('actions','attack')">Add an attack</button></section>
  <section class="kind-section kind-editor"><h3>Abilities</h3>${at(e => e.kind !== 'attack' && !rest.includes(e.section)).map(ability).join('')}<button class="btn" onclick="addKindEntry('traits','text')">Add an ability</button></section>
  ${_fold('edit', 'Everything else', 'saves, skills, senses, reactions and more', `<div class="kind-editor"><div class="kind-grid is-two">${_EDIT_MORE.map(([k, l, ph]) => box(l, k, 'text', `placeholder="${esc(ph)}"`)).join('')}${box('Challenge rating', 'cr', 'text')}${box('Legendary actions a round', 'legendary', 'number', 'min="0" max="10"')}</div>
    ${at(e => e.kind !== 'attack' && rest.includes(e.section)).map(ability).join('')}<p class="kind-bar">${rest.map(s => `<button class="btn btn-sm" onclick="addKindEntry('${s}','text')">Add a ${_EDIT_SECTIONS[s].toLowerCase()}</button>`).join('')}</p></div>`)}
  <p class="kind-bar"><button class="btn btn-primary" onclick="saveStatBlock('${nid}')">Save and use for ${esc(_npcName(npc))}</button><button class="btn" onclick="cancelStatEdit('${nid}')">Cancel</button></p>`;
}

// ── People who level up: what to choose, and who they are built on ──
let _kindPick = null;   // the choice being made: { npcId, id, chosen, q }
function _kindChoice(npc, id) { return _kindPerson(npc)?.choices.find(c => c.id === id) || null; }
const _choiceText = (c, v) => (v && v.n) || ABILITY_NAMES_LONG[v] || v;
const ABILITY_NAMES_LONG = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
function openKindChoice(npcId, id) {
  const npc = db.npcs[npcId], c = npc && _kindChoice(npc, id); if (!c) return;
  _kindPick = { npcId, id, chosen: c.chosen.slice(), q: '' };
  if (c.kind === 'cantrips' || c.kind === 'spells') { if (!allSpellsDb) fetchAllSpells().then(() => { if (_kindPick?.id === id) _drawKindChoice(); }); }
  _drawKindChoice();
}
// The spells this caster may learn: on their lists, and no higher than their best slot
function _kindSpellOptions(npc, c) {
  const s = _kindPerson(npc).spellcasting, seen = new Set();
  return (allSpellsDb || []).filter(x => (c.kind === 'cantrips' ? x.level_int === 0 : x.level_int >= 1 && x.level_int <= s.top) && String(x.dnd_class || '').split(/,\s*/).some(k => s.lists.includes(k)) && !seen.has(x.name) && seen.add(x.name))
    .sort((a, b) => a.level_int - b.level_int || a.name.localeCompare(b.name)).map(x => ({ n: x.name, l: x.level_int, school: x.school }));
}
function _kindOptionsHtml() {
  const p = _kindPick, npc = db.npcs[p.npcId], c = _kindChoice(npc, p.id), spells = c.kind === 'cantrips' || c.kind === 'spells';
  const key = v => (v.n || v), on = v => p.chosen.some(x => key(x) === key(v)), full = p.chosen.length >= c.pick && c.pick > 1;
  const list = (spells ? _kindSpellOptions(npc, c) : c.options).filter(v => !p.q || key(v).toLowerCase().includes(p.q.toLowerCase()));
  if (spells && !allSpellsDb) return '<p>Loading the spells…</p>';
  const role = SIDEKICKS.roles[npc.kind.key];
  return list.map(v => `<label class="kind-option"><input type="${c.pick > 1 ? 'checkbox' : 'radio'}" name="kind-option" ${on(v) ? 'checked' : ''} ${full && !on(v) ? 'disabled' : ''} onchange="toggleKindOption('${_q(key(v))}',${v.l ?? 'null'},this.checked)"><span><b>${esc(_choiceText(c, v))}</b>${spells ? ` <small>${v.l ? `${_ORD[v.l]} level, ` : ''}${esc(v.school)}</small>` : c.kind === 'role' ? ` <small>${esc(role.martial[v])}</small>` : ''}</span></label>`).join('') || `<p>${c.kind === 'expertise' && !p.q ? 'Choose their skills first.' : 'Nothing matches.'}</p>`;
}
function _drawKindChoice() {
  const p = _kindPick, npc = p && db.npcs[p.npcId], c = npc && _kindChoice(npc, p.id); if (!c) { closeModal(); return; }
  const spells = c.kind === 'cantrips' || c.kind === 'spells';
  const sel = i => `<label>${i ? 'and' : 'Raise'}<select onchange="_kindPick.chosen[${i}]=this.value"><option value="">Choose…</option>${c.options.map(a => `<option value="${a}"${p.chosen[i] === a ? ' selected' : ''}>${ABILITY_NAMES_LONG[a]} +1</option>`).join('')}</select></label>`;
  openModal(`<h2>${esc(c.label)}</h2><p>${c.kind === 'asi' ? 'Pick two abilities to go up by 1, or the same one twice for +2. Nothing goes above 20.' : `Pick ${c.pick} for ${esc(_npcName(npc))}. You can change this later.`}</p>
    ${c.kind === 'asi' ? `<div class="kind-grid is-two">${sel(0)}${sel(1)}</div>` : `${spells ? `<input type="search" id="kind-option-search" placeholder="Search" aria-label="Search" value="${esc(p.q)}" oninput="_kindPick.q=this.value;document.getElementById('kind-options').innerHTML=_kindOptionsHtml()">` : ''}<p id="kind-picked">${_kindPickedText(c)}</p><div class="kind-options" id="kind-options">${_kindOptionsHtml()}</div>`}
    <div class="form-actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveKindChoice()">Save</button></div>`);
}
function _kindPickedText(c) { return `${_kindPick.chosen.length} of ${c.pick} picked${_kindPick.chosen.length ? ': ' + _kindPick.chosen.map(v => esc(_choiceText(c, v))).join(', ') : ''}`; }
function toggleKindOption(name, level, on) {
  const p = _kindPick, c = _kindChoice(db.npcs[p.npcId], p.id), v = level === null ? name : { n: name, l: level }, rest = p.chosen.filter(x => (x.n || x) !== name);
  p.chosen = c.pick === 1 ? (on ? [v] : []) : on && rest.length < c.pick ? [...rest, v] : rest;
  document.getElementById('kind-options').innerHTML = _kindOptionsHtml(); document.getElementById('kind-picked').innerHTML = _kindPickedText(c);
}
function saveKindChoice() {
  const p = _kindPick; if (!p) return;
  const single = ['role', 'save', 'save18', 'school'].includes(p.id), picked = p.chosen.filter(Boolean);
  if (p.id.startsWith('asi') && picked.length === 1) { showToast('Pick both, or the same one twice.'); return; }
  // Choices hidden by a lower level come after the ones shown, so they aren't lost
  _changeKind(p.npcId, k => {
    const old = (k.choices = k.choices || {})[p.id], c = _kindChoice(db.npcs[p.npcId], p.id), hidden = Array.isArray(old) && (p.id === 'spells' || p.id === 'cantrips') ? old.filter(x => !c.chosen.some(y => y.n === x.n) && !picked.some(y => y.n === x.n)) : [];
    k.choices[p.id] = single ? picked[0] || null : [...picked, ...hidden];
  });
  _kindPick = null; closeModal();
}
let _basePick = null;
async function openKindBase(npcId) {
  const npc = db.npcs[npcId]; if (!_kindRole(npc?.kind)) return;
  _basePick = { npcId, q: '' }; openModal('<p>Loading the monsters…</p>');
  try { await _loadMonsters(); } catch (e) { openModal('<p>The monsters could not be loaded. Check your connection and try again.</p>'); return; }
  const role = _kindRole(npc.kind);
  openModal(`<h2>Who is ${esc(_npcName(npc))} built on?</h2><p>The book allows creatures of challenge 1/2 or lower${role.speaks ? ' that speak a language' : ''}. Your own stat blocks can be used too.</p>
    <input type="search" id="kind-base-search" placeholder="Search" aria-label="Search" oninput="_basePick.q=this.value;document.getElementById('kind-bases').innerHTML=_kindBasesHtml()"><div class="kind-options" id="kind-bases">${_kindBasesHtml()}</div>
    <div class="form-actions"><button class="btn" onclick="closeModal()">Cancel</button></div>`);
}
function _kindBasesHtml() {
  const { npcId, q } = _basePick, role = _kindRole(db.npcs[npcId].kind), id = _q(npcId), hit = n => n.toLowerCase().includes(q.trim().toLowerCase()), usual = SIDEKICKS.bases[role.base];
  const row = (a, m, note) => _kindBtn(a, m.name, `AC ${m.ac}, ${m.hp} HP${note ? ', ' + note : ''}`, 'Choose');
  return (hit(role.base) ? row(`setKindBase('${id}',null)`, usual, 'the usual start') : '')
    + Object.values(db.statBlocks || {}).filter(b => hit(b.name)).map(b => row(`setKindBase('${id}','${_q(b.id)}')`, customMonster(b.id), 'yours')).join('')
    + monsterFullData.map((m, i) => [m, i]).filter(([m]) => m.str !== undefined && hit(m.name) && canBeSidekick(m, role)).sort((a, b) => a[0].name.localeCompare(b[0].name)).map(([m, i]) => row(`setKindBase('${id}',${i})`, m, `CR ${m.cr}, ${m.source_label}`)).join('');
}
function setKindBase(npcId, which) {
  const m = which === null ? null : typeof which === 'number' ? monsterFullData[which] : customMonster(which);
  closeModal(); _changeKind(npcId, k => { k.base = m ? { name: m.name, monster: JSON.parse(JSON.stringify(m)) } : null; });
}

// ── Spells of companions who cast ──
function companionSpellsHtml(comp) {
  const s = comp?.statBlock?.spellcasting; if (!s) return '';
  const can = _companionEditable(comp).has('uses'), id = _q(comp.id), used = comp.uses || {};
  const row = (x, side) => `<div class="kind-line"><div><b>${esc(x.n)}</b>${x.l ? ` <small>${_ORD[x.l]} level</small>` : ' <small>Cantrip</small>'}</div><div class="kind-side"><button class="btn btn-sm" onclick="openCompanionSpell('${id}','${_q(x.n)}',${x.l})">${side}</button></div></div>`;
  return `<div class="sheet-panel companion-spells"><div class="cs-section-label">Spells</div><p class="kind-lead">Spell save ${esc(s.dc)}, ${_plus(s.atk)} with spell attacks.</p>
    ${Object.entries(s.slots || {}).map(([l, n]) => { const spent = Math.min(used['slot:' + l] || 0, n); return `<div class="kind-line"><div><b>${_ORD[l]} level slots</b></div><div class="kind-side use-pip-group">${Array.from({ length: n }, (_, i) => `<button class="use-pip${i < spent ? ' spent' : ''}" ${can ? `onclick="companionToggleUse('${id}','slot:${l}',${i})"` : 'disabled'} aria-label="${_ORD[l]} level slot ${i + 1}, ${i < spent ? 'spent' : 'ready'}"></button>`).join('')}</div></div>`; }).join('')}
    ${(s.cantrips || []).map(x => row(x, 'Read')).join('')}${(s.spells || []).map(x => row(x, can ? 'Cast' : 'Read')).join('')}</div>`;
}
async function openCompanionSpell(compId, name, level) {
  const comp = _companionById(compId), s = comp?.statBlock?.spellcasting; if (!s) return;
  if (!allSpellsDb) { openModal('<p>Loading the spell…</p>'); await fetchAllSpells(); }
  const sp = _spellByName(name), can = _companionEditable(comp).has('uses'), used = comp.uses || {};
  const slots = level ? Object.entries(s.slots).filter(([l]) => +l >= level) : [], adds = [!level && s.potent && 'damage', level && s.school && sp?.school === s.school && 'damage or healing'].filter(Boolean)[0];
  openModal(`<h2>${esc(name)}</h2>${sp ? `<p>${[sp.level, sp.school, sp.casting_time, sp.range, sp.duration, sp.concentration === 'yes' ? 'Concentration' : ''].filter(Boolean).map(esc).join(', ')}</p><div class="rules-text">${renderRulesText(sp.desc)}</div>` : '<p>The text of this spell could not be found.</p>'}
    <p>Spell save ${esc(s.dc)}, ${_plus(s.atk)} with spell attacks, spellcasting modifier ${_plus(s.mod)}.${adds ? ` Adds ${_plus(s.mod)} to the ${adds}.` : ''}</p>
    <div class="form-actions"><button class="btn" onclick="closeModal()">Close</button>${can ? slots.map(([l, n]) => { const left = Math.max(0, n - (used['slot:' + l] || 0)); return `<button class="btn btn-primary" ${left ? '' : 'disabled'} onclick="castCompanionSpell('${_q(compId)}','${_q(name)}',${l})">Cast at ${_ORD[l]} level (${left} left)</button>`; }).join('') : ''}</div>`);
}
function castCompanionSpell(compId, name, slot) {
  const comp = _companionById(compId), key = 'slot:' + slot, n = comp?.statBlock?.spellcasting?.slots?.[slot] || 0, used = (comp?.uses || {})[key] || 0; if (used >= n) return;
  _companionWrite(comp, { uses: { ...(comp.uses || {}), [key]: used + 1 } });
  closeModal(); renderApp(); showToast(`<strong>${esc(comp.name)}</strong> cast ${esc(name)} with a ${_ORD[slot]} level slot.`);
}

// ── The page ──
const _NPC_NOTES = [['Personality Traits', 'personality', 'How do they speak, act, carry themselves?'], ['Goals & Motivations', 'goals', 'What do they want?'], ['Secrets (DM only)', 'secrets', 'What are they hiding?'],
  ['Relationships', 'relationships', 'Allies, enemies, family connections...'], ['Notes', 'notes', 'Session appearances, dialogue, plot hooks...']];
let _kindFolds = {};   // which folds are open; in memory, so a redraw doesn't shut them
function kindFold(name, open) { _kindFolds[name] = open; }
function _fold(name, title, small, body, cls = '') { return `<details class="kind-fold ${cls}" ${_kindFolds[name] ? 'open' : ''} ontoggle="kindFold('${name}',this.open)"><summary>${title}<small>${small}</small></summary>${body}</details>`; }
function _npcNotesHtml(npc) {
  return `<div class="npc-notes">${_NPC_NOTES.map(([label, field, ph]) => `<div class="sheet-panel"><div class="cs-section-label">${label}</div><textarea class="sheet-textarea" rows="4" aria-label="${label}" oninput="npc_field('${field}',this.value)" placeholder="${ph}">${esc(npc[field])}</textarea></div>`).join('')}</div>`;
}
// Attacks with their rolls, then what else they can do
function _npcPlayHtml(npc, comp) {
  const sb = npc.statBlock; if (!sb) return '';
  const bar = _actionQuickBar(sb, null, { source: comp ? 'c:' + comp.id : 'n:' + npc.id }), traits = (sb.traits || []).filter(t => !(sb.spellcasting && t.name === 'Spellcasting')), id = _q(npc.id);
  return `${bar ? `<div class="sheet-panel"><div class="cs-section-label">Attacks and actions</div>${bar}</div>` : ''}
    ${traits.length ? `<div class="sheet-panel"><div class="cs-section-label">Abilities</div>${traits.map(t => `<div class="kind-line"><div><b>${esc(cleanAbilityName(t.name))}</b><p>${esc(monsterActionText(t.desc))}</p></div></div>`).join('')}</div>` : ''}
    ${comp ? _companionUsesHtml(comp, true) + _companionCondHtml(comp, true) + `<div class="companion-rests"><button class="btn btn-sm" onclick="companionRest('${_q(comp.id)}','short')">Short Rest</button><button class="btn btn-sm" onclick="companionRest('${_q(comp.id)}','long')">Long Rest</button></div>` : ''}
    ${_fold('block', 'The whole stat block', esc(npc.statSource || 'Custom'), `<div class="npc-sb-body">${renderCombatantStatBlock(sb, null, { quickBar: false })}</div>`, 'npc-stat-block')}
    <p class="kind-bar">${comp ? '' : `<button class="btn btn-sm" onclick="openKindPicker('${id}')">Change stat block</button>`}${npc.kind?.type === 'person' ? '' : `<button class="btn btn-sm" onclick="editNpcStats('${id}')">${npc.kind?.type === 'custom' ? 'Edit this stat block' : 'Change these stats'}</button>`}<button class="btn btn-sm btn-danger" onclick="removeNpcStatBlock('${id}')">Remove stat block</button></p>`;
}
function _kindSideHtml(npc, comp) {
  const k = npc.kind, id = _q(npc.id), r = comp && _kindPerson(npc), t = _kindTemplate(k);
  if (r) {
    const party = partyLevel(_npcParty(npc)), base = k.base?.name || SIDEKICKS.roles[k.key].base;
    return `<div class="sheet-panel kind-level"><div class="cs-section-label">Level</div><div class="kind-stepper"><button class="btn btn-sm" onclick="setKindLevel('${id}',${r.level - 1})" aria-label="Lower level">−</button>${r.level}<button class="btn btn-sm" onclick="setKindLevel('${id}',${r.level + 1})" aria-label="Raise level">+</button></div>
      <p>${k.level == null ? 'Same as the party. Goes up when they do.' : `Set by hand. The party is level ${party}. <button class="btn btn-sm" onclick="setKindLevel('${id}',null)">Match the party</button>`}</p>
      ${r.next ? `<p>Next, at level ${r.next.level}: <strong>${esc(r.next.name)}</strong></p>` : ''}<p>Built on: ${esc(base)} <button class="btn btn-sm" onclick="openKindBase('${id}')">Change</button></p>
      ${r.choices.some(c => !c.missing) ? _fold('choices', 'What you chose', '', r.choices.filter(c => !c.missing).map(c => `<div class="kind-chosen"><span><b>${esc(c.label)}</b> ${esc(c.chosen.map(v => _choiceText(c, v)).join(', '))}</span><button class="btn btn-sm" onclick="openKindChoice('${id}','${c.id}')">Change</button></div>`).join('')) : ''}</div>`;
  }
  if (!t) return '';
  const needs = classKindNeeds(t), chars = _npcParty(npc), from = db.characters[k.from] ? k.from : 'hand', min = t.grantedBy?.spellLevel || 0, scales = min && /\bSL\b/.test(JSON.stringify([t.acF, t.hpF, t.monster, t.variantData]));
  if (!needs.length && !t.variants && !scales) return '';
  return `<div class="sheet-panel kind-numbers"><div class="cs-section-label">${needs.length ? 'Whose numbers?' : 'Their form'}</div>
    ${needs.length ? `<div class="form-group"><select aria-label="Whose numbers?" onchange="setKindOption('${id}','from',this.value)">${chars.map(c => `<option value="${esc(c.id)}"${from === c.id ? ' selected' : ''}>${esc(c.name || 'Unnamed')} (${formatClassLine(c)}${(c.classes || []).length > 1 ? '' : ' ' + esc(c.level)})</option>`).join('')}<option value="hand"${from === 'hand' ? ' selected' : ''}>Set by hand</option></select></div>` : ''}
    ${needs.length && from === 'hand' ? `<div class="kind-grid is-two"><label>Level<input type="number" min="1" max="20" value="${esc(k.hand?.level ?? 1)}" onchange="setKindOption('${id}','level',this.value)"></label><label>Modifier<input type="number" min="-5" max="10" value="${esc(k.hand?.mod ?? 0)}" onchange="setKindOption('${id}','mod',this.value)"></label></div>` : ''}
    ${t.variants ? `<div class="form-group"><label>Form<select onchange="setKindOption('${id}','variant',this.value)">${t.variants.map(v => `<option${v === k.variant ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div>` : ''}
    ${scales ? `<div class="form-group"><label>Spell level<select onchange="setKindOption('${id}','spellLevel',this.value)">${Array.from({ length: 10 - min }, (_, i) => min + i).map(l => `<option${l === (k.spellLevel || min) ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>` : ''}
    ${needs.length ? `<p>Uses ${esc(_namesList(needs))}.${from === 'hand' ? '' : ` Goes up when ${esc(db.characters[from].name || 'they')} does.`}</p>` : ''}</div>`;
}
function _renderNpcCompanionPanel(npc, comp) {
  if (!comp) return '';
  const ids = companionOwnerIds(comp), hidden = ids.map(i => db.characters[i]).filter(c => c && !c.shareToken).map(c => c.name || 'Unnamed'), name = esc(_npcName(npc));
  return `<div class="sheet-panel npc-companion-panel"><div class="cs-section-label">Who can run them</div>
    <p class="npc-companion-owner">${ids.length ? `Companion of ${esc(_companionOwnerName(comp))}. ${ids.length > 1 || comp.wholeParty ? `There is one ${name}, so everyone sees the same numbers.` : ''}` : `Nobody is ticked, so only you can run ${name}.`}</p>
    ${ids.length ? `<div class="form-group"><label>What the players can do<select data-role="access" onchange="setCompanionAccess('${_q(npc.id)}', this.value)">${[['view', 'Only look'], ['play', 'Run them in play'], ['full', 'Change everything']].map(([v, l]) => `<option value="${v}"${comp.playerAccess === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>` : ''}
    ${comp.wholeParty ? '<p>Anyone who joins the party later is added too.</p>' : ''}
    ${hidden.length ? `<p class="npc-companion-note">${esc(_namesList(hidden))} ${hidden.length > 1 ? "aren't" : "isn't"} shared with a player yet. Use <strong>Share</strong> on the character's card so they can see ${name}.</p>` : ''}</div>`;
}
function renderNpcSheet() {
  const npc = db.npcs[currentNpcId]; if (!npc) return '<p>NPC not found.</p>';
  const comp = _companionForNpc(npc), who = comp || npc, id = _q(npc.id), hp = who.hp ?? 10, max = npc.maxHP ?? 10, init = _npcInitBonus(npc), u = _ui(npc.id), name = esc(_npcName(npc));
  const text = (label, field) => `<div class="form-group"><label>${label}<input type="text" value="${esc(npc[field])}" oninput="npc_field('${field}',this.value)"></label></div>`;
  const choosing = u.picking || (comp && !npc.statBlock && !u.later), person = comp && _kindPerson(npc), owners = companionOwnerIds(comp), party = _npcParty(npc);
  const todo = person?.todo.length ? `<div class="kind-todo"><strong>${person.todo.length} thing${person.todo.length > 1 ? 's' : ''} to choose</strong>${person.todo.map(c => `<button class="btn btn-sm" onclick="openKindChoice('${id}','${c.id}')">${esc(c.label)}</button>`).join('')}</div>` : '';
  const main = u.edit ? _editorHtml(npc) : choosing ? _kindPickerHtml(npc, comp)
    : comp ? `${todo}${companionSpellsHtml(comp)}${_npcPlayHtml(npc, comp) || `<section class="kind-section"><h3>No stat block yet</h3><p class="kind-lead">Choose what kind of companion ${name} is to fill in their attacks and abilities.</p><button class="btn btn-primary" onclick="openKindPicker('${id}')">Choose a kind</button></section>`}${_fold('story', 'Story and secrets', 'Only you see these', _npcNotesHtml(npc))}`
    : `${_npcNotesHtml(npc)}${_fold('fight', 'If a fight breaks out', npc.statBlock ? `${esc(npc.statSource || 'Stat block')}, AC ${esc(npc.ac ?? 10)}, ${esc(max)} HP` : 'no stat block yet', npc.statBlock ? _npcPlayHtml(npc, null) : `<p class="kind-lead">Give ${name} a stat block to fill in AC, HP and attacks.</p><button class="btn" onclick="openKindPicker('${id}')">Choose stat block</button>`)}`;
  return `<div class="cs-sheet npc-page npc-combat-stats"><section class="cs-top">
    ${_pagePortraitHtml({ pic: _creaturePic(who, `${npc.name || ''} ${npc.statSource || ''}`, npc.statBlock), has: !!who.portrait, hp, max, upload: `uploadNpcPortrait(event,'${npc.id}')`, steps: ['npcStepHP(-1)', 'npcStepHP(1)'],
      plate: `<input type="number" data-field="hp" min="0" value="${esc(hp)}" aria-label="Current hit points" oninput="npc_field('hp',+this.value)"><span>/</span><input type="number" class="hp-max" data-field="maxHP" min="0" value="${esc(max)}" aria-label="Maximum hit points" oninput="npc_field('maxHP',+this.value)">` })}
    <div class="cs-top-main">
      <div class="cs-header-name"><input type="text" value="${esc(npc.name)}" placeholder="Unnamed NPC" aria-label="NPC name" oninput="npc_field('name',this.value)"></div>
      <div class="npc-sub">${[npc.role || 'NPC', npc.race, npc.location || 'Unknown location'].filter(Boolean).map(esc).join(' &bull; ')}</div>
      <div class="cs-subrow"><span class="npc-disposition npc-disp-${esc((npc.disposition || 'Unknown').toLowerCase())}">${esc(npc.disposition || 'Unknown')}</span>
        ${who.portrait ? `<button class="btn btn-sm" onclick="adjustNpcPortrait('${npc.id}')">Adjust picture</button>` : ''}<button id="npc-save-btn" class="btn btn-primary btn-sm" onclick="saveNpcSheet()">Save</button></div>
      <div class="kind-switch" role="group" aria-label="What is ${name}?"><button aria-pressed="${!comp}" onclick="setNpcCompanion('${id}',false)">Just an NPC</button><button aria-pressed="${!!comp}" onclick="setNpcCompanion('${id}',true)">A companion</button></div>
      ${comp && _confirmEndCompanion === npc.id ? `<div class="kind-todo npc-companion-confirm" role="alert"><span>${esc(_companionOwnerName(comp))} will lose ${name}. Their health and picture stay here, and you can switch back.</span><button class="btn btn-sm btn-danger" onclick="endCompanionship('${id}')">Make them just an NPC</button><button class="btn btn-sm" onclick="_confirmEndCompanion=null;renderApp()">Keep</button></div>` : ''}
      ${comp ? `<div class="kind-travel"><div>Travels with <span class="kind-chips" role="group" aria-label="Travels with">${party.length ? `<button aria-pressed="${!!comp.wholeParty}" onclick="toggleWholeParty('${id}')">Whole party</button>` : 'nobody yet: this campaign has no characters'}${party.map(c => `<button aria-pressed="${owners.includes(c.id)}" onclick="toggleCompanionOwner('${id}','${_q(c.id)}')">${esc(c.name || 'Unnamed')}</button>`).join('')}</span></div>
        ${npc.statBlock && !choosing && !u.edit ? `<span>Kind: <strong>${esc(_kindRole(npc.kind)?.name || npc.statSource || 'Custom')}</strong> <button class="btn btn-sm" onclick="openKindPicker('${id}')">Change</button></span>` : ''}</div>` : ''}
      <div class="emblems">${_emblemHtml('shield', 'Armor', `<input type="number" data-field="ac" value="${esc(npc.ac ?? 10)}" aria-label="Armor class" oninput="npc_field('ac',+this.value)">`)}
        ${npc.statBlock ? _emblemHtml('bolt', 'Initiative', `<span class="emblem-num" title="DEX, from the stat block">${init >= 0 ? '+' : ''}${init}</span>`) : _emblemHtml('bolt', 'Initiative', `<input type="number" data-field="initBonus" value="${esc(npc.initBonus ?? 0)}" aria-label="Initiative bonus" oninput="npc_field('initBonus',+this.value)">`)}
        ${_speedEmblem(npc.statBlock)}</div>
    </div></section>
    <div class="cs-low"><div class="cs-body"><div class="cs-side">${comp && !u.edit ? _kindSideHtml(npc, comp) + _renderNpcCompanionPanel(npc, comp) : !comp ? _kindSideHtml(npc, null) : ''}
      <div class="sheet-panel"><div class="cs-section-label">Who they are</div>${text('Role', 'role')}${text('Race', 'race')}${text('Location', 'location')}
        <div class="form-group"><label>Disposition<select onchange="npc_field('disposition',this.value)">${['Friendly', 'Neutral', 'Hostile', 'Unknown'].map(d => `<option${npc.disposition === d ? ' selected' : ''}>${d}</option>`).join('')}</select></label></div></div></div>
      <div class="cs-main">${main}</div></div></div></div>`;
}
