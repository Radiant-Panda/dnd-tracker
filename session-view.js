// ── Session Kit screens ──────────────────────────────────────────────────────
// The GM's Session and Tables tabs, and what players see arrive. Logic: session-rules.js. Database: session-store.js.
// Whatever a GM sends also writes one line of history (log), so nobody has to keep the history up by hand.

// ── The GM ──
let _ss = { camp: null, unsubs: [], log: {}, ready: false, waiting: [], handouts: {}, tables: {}, table: null, rolled: null, sending: new Set() };
let _ssNoteDraft = '', _ssPic = undefined, _ssPicBusy = null;   // _ssPic: undefined = unchanged, null = removed
const _ssChars = () => (getCampaign()?.characters || []).map(id => db.characters[id]).filter(Boolean);
const _ssLog = () => Object.values(_ss.log), _ssTonight = () => _ssLog().filter(e => !e.saved).sort((a, b) => b.at - a.at), _ssMind = () => _ssLog().filter(e => e.keep).sort((a, b) => b.at - a.at);
const _ssPath = (k, id) => `campaigns/${_ss.camp}/${k}/${id}`;

// Follows the open campaign (called from renderApp; does nothing if it is unchanged)
function syncSession() {
  if (IS_PLAYER_VIEW || IS_SETUP_VIEW) return;
  const camp = currentCampaignId && db.campaigns.some(c => c.id === currentCampaignId) ? currentCampaignId : null;
  const who = camp ? _ssChars().filter(c => c.shareToken).map(c => c.id).join() : '', key = `${_FS_USER}|${sessionStore.cloud()}|${camp}`;
  if (key !== _ss.key) {
    _ss.unsubs.forEach(f => f()); Object.values(_ss.replyUnsubs || {}).forEach(f => f());
    _ss = { key, camp, unsubs: [], replyUnsubs: {}, log: {}, ready: false, waiting: [], handouts: {}, tables: {}, table: null, rolled: null, sending: new Set() };
    if (!camp) return;
    const mine = _ss, byId = l => Object.fromEntries(l.map(x => [x.id, x]));
    const on = (k, fn) => mine.unsubs.push(sessionStore.listen(`campaigns/${camp}/${k}`, l => { if (_ss !== mine) return; mine[k] = byId(l); if (fn) fn(); _ssRedraw(); }));
    setTimeout(() => { if (_ss !== mine) return; on('log', () => { mine.ready = true; const w = mine.waiting; mine.waiting = []; w.forEach(([c, l]) => _ssReplies(c, l)); }); on('handouts'); on('tables'); _ssReplyListeners(); }, 0);
  } else if (camp && who !== _ss.who) _ssReplyListeners();
}
function _ssReplyListeners() {
  const ids = _ssChars().filter(c => c.shareToken).map(c => c.id), mine = _ss; _ss.who = ids.join();
  Object.keys(_ss.replyUnsubs).forEach(id => { if (!ids.includes(id)) { _ss.replyUnsubs[id](); delete _ss.replyUnsubs[id]; } });
  ids.forEach(id => { if (!_ss.replyUnsubs[id]) _ss.replyUnsubs[id] = sessionStore.listen(`characters/${id}/replies`, l => { if (_ss === mine) _ssReplies(id, l); }); });
}
function _ssRedraw() { if (currentView === 'campaign' && ['session', 'tables'].includes(getCampaign()?.campaignTab)) renderApp(); }
// Redrawing must not wipe what someone is typing
function ssKeepPlace(redraw) {
  const a = document.activeElement, jot = document.getElementById('ss-jot'), was = jot && { v: jot.value, on: a === jot, s: jot.selectionStart, e: jot.selectionEnd };
  redraw(); const now = was && document.getElementById('ss-jot'); if (!now) return;
  now.value = was.v; if (was.on) { now.focus({ preventScroll: true }); now.setSelectionRange(was.s, was.e); }
}
function _ssFail(e) { console.warn('[Session]', e); showToast('That could not be saved. Check your connection and try again.'); }

// Writes history and messages together, so neither exists without the other
async function _ssSend(entry, mailOf = {}, pic = null) {
  const e = { id: uid(), at: Date.now(), ...entry }, ops = [], mine = _ss, camp = _ss.camp;
  if (e.who) { e.names = Object.fromEntries(e.who.map(id => [id, db.characters[id]?.name || 'Unnamed'])); if (e.who.length > 1 && e.who.length === _ssChars().length) e.all = true; }
  e.mail = {};
  Object.entries(mailOf).forEach(([c, m]) => { const id = uid(); e.mail[c] = id; ops.push([`characters/${c}/mail/${id}`, { ...m, campaignId: camp, at: e.at, ...(pic ? { pic: true } : {}) }]); if (pic) ops.push([`characters/${c}/mailPics/${id}`, { data: pic }]); });
  const { id, ...d } = e; ops.push([`campaigns/${camp}/log/${id}`, d]);
  mine.sending.add(id);
  try { await sessionStore.write(ops); return true; } catch (err) { _ssFail(err); return false; } finally { mine.sending.delete(id); if (_ss === mine) _ssRedraw(); }
}
async function _ssChange(id, d) { try { await sessionStore.write([[_ssPath('log', id), d, true]]); } catch (e) { _ssFail(e); } }

// Answers from players become history, and are then removed. Each is checked, because it could be anything.
function _ssReplies(charId, list) {
  if (!list.length) return;
  if (!_ss.ready) { _ss.waiting = _ss.waiting.filter(w => w[0] !== charId); _ss.waiting.push([charId, list]); return; }
  const name = db.characters[charId]?.name || 'Someone';
  list.forEach(raw => {
    const r = cleanReply(raw, raw.id), path = `characters/${charId}/replies/${raw.id}`;
    if (r && r.campaignId !== _ss.camp) return;   // for another campaign: it waits until that one is open
    const ops = [[path, null]];
    if (r?.kind === 'note') {
      const id = 'r' + r.id; if (_ss.log[id]) { sessionStore.write(ops).catch(_ssFail); return; }
      ops.push([_ssPath('log', id), { at: r.at, kind: 'reply', who: [charId], names: { [charId]: name }, text: r.text, mail: {} }]);
      showToast(`${esc(name)} wrote back: ${esc(r.text)}`);
    } else if (r) {
      const e = _ssLog().find(x => x.kind === 'roll' && x.mail?.[charId] === r.to), got = e && !e.closed && !e.rolls?.[charId] && rollResult(r, e.adv);
      if (got) { ops.push(..._ssRollOps(e, charId, got)); showToast(`${esc(name)} rolled ${esc(rollLabel(e.what))}: <b>${got.total}</b>`); }
    }
    sessionStore.write(ops).catch(_ssFail);
  });
}
function _ssRollOps(e, charId, got) {
  (e.rolls = e.rolls || {})[charId] = got;
  const ops = [[_ssPath('log', e.id), { [`rolls.${charId}`]: got }, true]];
  if (e.mail?.[charId]) ops.push([`characters/${charId}/mail/${e.mail[charId]}`, { kind: 'roll', what: e.what, adv: e.adv, campaignId: _ss.camp, at: e.at, done: true, total: got.total, ...(e.tell && e.dc ? { passed: got.total >= e.dc } : {}) }]);
  return ops;
}

// A character's bonus for what was asked, as their sheet shows it
function rollBonusFor(ch, what) {
  const [kind, key] = what.split(':'), pb = profBonus(ch.level || 1), ex = exhaustionPenalty(ch);
  if (kind === 'skill') { const s = SKILLS.find(x => x.name === key); return s ? skillBonus(ch, s.name, s.ability, pb) - ex : 0; }
  if (!ABILITIES.includes(key)) return 0;
  if (kind === 'check') return mod(ch.abilities[key]) + jackOfAllTrades(ch, pb) - ex;
  const prof = ((ch.saveProficiencies || []).includes(key) || grantedSaves(ch).includes(key)) && !(ch.saveOff || []).includes(key);
  return mod(ch.abilities[key]) + (prof ? pb : 0) - ex;
}
const _ssD20s = adv => Array.from({ length: adv ? 2 : 1 }, () => 1 + Math.floor(Math.random() * 20)), _ssSign = n => (n < 0 ? '−' : '+') + Math.abs(n);

// ── The Session tab ──
function sessionActionsHtml() {
  return `<button class="btn btn-primary" onclick="ssAskModal()">Ask for a roll</button><button class="btn" onclick="ssSendModal()">Send a handout</button><button class="btn" onclick="ssNoteModal()">Secret note</button>`;
}
function _ssLineHtml(e) { return entryParts(e).map(([t, b]) => (b ? `<b>${esc(t)}</b>` : esc(t))).join(''); }
const _ssDay = at => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }), _ssTime = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function renderSessionTab() {
  const mind = _ssMind(), tonight = _ssTonight(), rolls = tonight.filter(e => e.kind === 'roll' && !e.closed), chars = _ssChars(), hand = Object.values(_ss.handouts).sort((a, b) => b.at - a.at);
  const btn = (fn, id, label) => `<button class="ss-link" onclick="${fn}('${jsStr(id)}')">${label}</button>`;
  return `<div class="ss-work"><section>
    ${mind.length ? `<div class="ss-mind"><h3>Keep in mind</h3>${mind.map(e => `<div class="ss-line"><span>${_ssLineHtml(e)} <small>${_ssDay(e.at)}</small></span>${btn('ssClear', e.id, 'Clear')}</div>`).join('')}</div>` : ''}
    <h3>Tonight</h3>
    <form class="ss-jot" onsubmit="event.preventDefault();ssJot()"><input type="text" id="ss-jot" maxlength="${SESSION_LIMITS.jot}" autocomplete="off" placeholder="Jot something down" aria-label="Jot something down"><button class="btn">Jot</button></form>
    ${tonight.length ? tonight.map(e => `<div class="ss-event" data-entry="${esc(e.id)}"><time>${_ssTime(e.at)}</time><span>${_ssLineHtml(e)}${_ss.sending.has(e.id) ? ' <small>sending…</small>' : ''}</span><span class="ss-acts">${['jot', 'reply'].includes(e.kind) && !e.keep ? btn('ssKeep', e.id, 'Keep in mind') : ''}${e.kind === 'jot' ? btn('ssForget', e.id, 'Delete') : ''}${['note', 'handout'].includes(e.kind) && !e.back ? btn('ssTakeBack', e.id, 'Take back') : ''}</span></div>`).join('')
      : '<p class="ss-soft">Anything you send or ask for shows up here by itself. Jotting is optional.</p>'}
    ${tonight.length ? '<div class="ss-end"><button class="btn" onclick="ssSaveModal()">Save tonight to the Journal</button></div>' : ''}
  </section><aside>
    ${rolls.map(e => `<div class="ss-box"><h3>${esc(rollLabel(e.what))}</h3><p class="ss-soft">${[e.dc ? `DC ${Number(e.dc)}` : '', e.adv === 'adv' ? 'advantage' : e.adv === 'dis' ? 'disadvantage' : ''].filter(Boolean).join(', ')}</p>
      ${e.who.map(id => { const r = e.rolls?.[id]; return `<div class="ss-res"><span>${esc(e.names[id])}</span>${r ? `<span><b>${Number(r.total)}</b>${e.dc ? (r.total >= e.dc ? ' <span class="ss-ok">passed</span>' : ' <span class="ss-no">failed</span>') : ''}</span>` : db.characters[id] ? `<button class="btn btn-sm" onclick="ssRollFor('${jsStr(e.id)}','${jsStr(id)}')">Roll for them</button>` : ''}</div>`; }).join('')}
      <p>${btn('ssCloseRoll', e.id, e.who.every(id => e.rolls?.[id]) ? 'Put away' : 'Stop waiting')}</p></div>`).join('')}
    <div class="ss-box"><h3>Ready to send</h3>${hand.length ? hand.map(h => `<div class="ss-res"><button class="ss-link" onclick="ssHandoutModal('${jsStr(h.id)}')">${esc(h.title)}</button><button class="btn btn-sm" aria-label="Send ${esc(h.title)}" onclick="ssSendModal('${jsStr(h.id)}')">Send</button></div>`).join('') : '<p class="ss-soft">Letters, maps and pictures you write ahead wait here.</p>'}
      <p><button class="btn btn-sm" onclick="ssHandoutModal()">New handout</button></p></div>
    <div class="ss-box"><h3>Party</h3>${chars.length ? chars.map(c => `<button class="ss-pc" onclick="ssWhoModal('${jsStr(c.id)}')"><b>${esc(c.name)}</b><span>${Number(c.combat?.currentHP) || 0}/${Number(c.combat?.maxHP) || 0}</span><small>AC ${Number(c.combat?.ac) || 10}, passive Perception ${passivePerception(c, profBonus(c.level || 1))}</small></button>`).join('') + '<p class="ss-soft">Press a name to see what they have and know.</p>' : '<p class="ss-soft">Nobody in this campaign yet.</p>'}</div>
  </aside></div>`;
}
function ssJot() {
  const el = document.getElementById('ss-jot'), text = el.value.trim(); if (!text) return;
  el.value = ''; _ssSend({ kind: 'jot', text }).then(ok => { const box = document.getElementById('ss-jot'); if (!ok && box && !box.value) box.value = text; });
}
function ssKeep(id) { _ssChange(id, { keep: true }); }
function ssClear(id) { _ssChange(id, { keep: false }); }
function ssForget(id) { sessionStore.write([[_ssPath('log', id), null]]).catch(_ssFail); }
async function ssTakeBack(id) {
  const e = _ss.log[id]; if (!e) return;
  const ops = Object.entries(e.mail || {}).flatMap(([c, m]) => [[`characters/${c}/mail/${m}`, null], [`characters/${c}/mailPics/${m}`, null]]);
  try { await sessionStore.write([...ops, [_ssPath('log', id), { back: true }, true]]); showToast('Gone from their page. They may have read it already.'); } catch (err) { _ssFail(err); }
}
// What one person has and knows, across every session
function ssWhoModal(charId) {
  const ch = db.characters[charId]; if (!ch) return;
  const days = new Map(); aboutCharacter(_ssLog(), charId, ch.name).forEach(e => { const d = e.saved ? _ssDay(e.at) : 'Tonight'; days.set(d, [...(days.get(d) || []), e]); });
  const away = e => ch.handoutShelf?.[e.mail?.[charId]]?.away ? ' <small>(not kept)</small>' : '';
  openModal(`<h2>What ${esc(ch.name)} has and knows</h2><div class="ss-who-list">${days.size ? [...days].map(([d, l]) => `<h3>${esc(d)}</h3>${l.map(e => `<p>${_ssLineHtml(e)}${away(e)}</p>`).join('')}`).join('') : '<p>Nothing yet. What you send them shows here, and so do jots with their name in.</p>'}</div>`);
}

// ── Sending ──
function _ssWhoHtml(on, needLink) {
  const chars = _ssChars(), off = chars.filter(c => needLink && !c.shareToken);
  return `<div class="form-group"><label>Who</label><div class="ss-chips" id="ss-who">${chars.map(c => { const no = off.includes(c); return `<button type="button" class="ss-chip" data-id="${esc(c.id)}" aria-pressed="${!no && (!on || on.includes(c.id))}"${no ? ' disabled' : ''} onclick="this.setAttribute('aria-pressed',this.getAttribute('aria-pressed')!=='true')">${esc(c.name)}</button>`; }).join('') || 'Nobody in this campaign yet.'}</div>
    ${off.length ? `<p class="ss-soft">${esc(joinNames(off.map(c => c.name)))} ${off.length > 1 ? 'have' : 'has'} no player link yet. Copy their link from the Characters tab first.</p>` : ''}</div>`;
}
function _ssChosen() {
  const ids = [...document.querySelectorAll('#ss-who [aria-pressed="true"]')].map(b => b.dataset.id);
  if (!ids.length) showToast('Pick at least one player.'); return ids;
}
function ssNoteModal(text) {
  openModal(`<h2>Secret note</h2>${_ssWhoHtml([], true)}<div class="form-group"><label for="ss-note">Note</label><textarea id="ss-note" rows="5" maxlength="${SESSION_LIMITS.text}" oninput="_ssNoteDraft=this.value">${esc(text || _ssNoteDraft)}</textarea></div>
    <p class="ss-soft">Nobody else is told that you sent it. They can write back.</p><div class="form-actions"><button class="btn btn-primary" onclick="ssSendNote()">Send</button></div>`);
}
async function ssSendNote() {
  const text = document.getElementById('ss-note').value.trim(); if (!text) { showToast('Write something first.'); return; }
  const who = _ssChosen(); if (!who.length) return;
  closeModal(); _ssNoteDraft = text;
  if (await _ssSend({ kind: 'note', who, text }, Object.fromEntries(who.map(c => [c, { kind: 'note', text }])))) { _ssNoteDraft = ''; showToast('Sent.'); }
}
function ssSendModal(id) {
  const list = Object.values(_ss.handouts).sort((a, b) => b.at - a.at); if (!list.length) { ssHandoutModal(); return; }
  openModal(`<h2>Send a handout</h2><div class="form-group"><label for="ss-hand">Handout</label><select id="ss-hand">${list.map(h => `<option value="${esc(h.id)}"${h.id === id ? ' selected' : ''}>${esc(h.title)}</option>`).join('')}</select></div>${_ssWhoHtml(null, true)}
    <p class="ss-soft">It opens on their screen, and they can keep it. You can take it back.</p><div class="form-actions"><button class="btn" onclick="ssHandoutModal()">New handout</button><button class="btn btn-primary" onclick="ssSendHandout()">Send</button></div>`);
}
async function ssSendHandout() {
  const h = _ss.handouts[document.getElementById('ss-hand').value], who = _ssChosen(); if (!h || !who.length) return;
  closeModal();
  let pic = null; if (h.pic) { try { pic = (await sessionStore.get(_ssPath('handoutPics', h.id)))?.data || null; } catch (e) { _ssFail(e); return; } if (!pic) { showToast('Its picture could not be loaded, so it was not sent.'); return; } }
  if (await _ssSend({ kind: 'handout', who, title: h.title }, Object.fromEntries(who.map(c => [c, { kind: 'handout', title: h.title, text: h.text || '' }])), pic)) showToast('Sent.');
}
async function ssHandoutModal(id) {
  const h = id ? _ss.handouts[id] : null; _ssPic = undefined; _ssPicBusy = null;
  openModal(`<h2>${h ? 'Edit handout' : 'New handout'}</h2><div class="form-group"><label for="ss-title">Title</label><input type="text" id="ss-title" maxlength="${SESSION_LIMITS.title}" value="${esc(h?.title || '')}"></div>
    <div class="form-group"><label for="ss-text">What it says</label><textarea id="ss-text" rows="7" maxlength="${SESSION_LIMITS.text}">${esc(h?.text || '')}</textarea></div>
    <div class="form-group"><label for="ss-file">Picture, if you like</label><input type="file" id="ss-file" accept="image/*" onchange="ssPicture(this)"><div id="ss-pic">${h?.pic ? '<p class="ss-soft">Loading the picture…</p>' : ''}</div></div>
    ${h ? '<p class="ss-soft">Changes don\'t reach copies you have already sent.</p>' : ''}<div class="form-actions">${h ? `<button class="btn btn-danger" onclick="ssDeleteHandout('${jsStr(id)}')">Delete</button>` : ''}<button class="btn btn-primary" onclick="ssSaveHandout('${jsStr(id || '')}')">Save</button></div>`);
  if (!h?.pic) return;
  const box = document.getElementById('ss-pic'), p = await sessionStore.get(_ssPath('handoutPics', id)).catch(() => null);
  if (box.isConnected && _ssPic === undefined) _ssShowPic(box, p?.data);
}
function _ssShowPic(box, data) { box.innerHTML = isSafePicture(data) ? `<img class="ss-thumb" src="${data}" alt="Picture for this handout"><button class="ss-link" onclick="_ssPic=null;document.getElementById('ss-file').value='';this.parentNode.innerHTML=''">Remove picture</button>` : ''; }
function ssPicture(input) {
  const f = input.files[0]; if (!f) return;
  const job = _ssPicBusy = _ssShrink(f).then(d => { if (_ssPicBusy !== job) return; _ssPic = d; const box = document.getElementById('ss-pic'); if (box) _ssShowPic(box, d); }).catch(() => { input.value = ''; showToast('That picture could not be opened.'); }).finally(() => { if (_ssPicBusy === job) _ssPicBusy = null; });
}
// Small enough to save in one record, on white in case it is see-through
async function _ssShrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    for (let max = 1600, q = 0.86; max > 200; max *= 0.8, q = Math.max(0.6, q - 0.05)) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q); if (d.length <= SESSION_LIMITS.pic) return d;
    }
    throw new Error('too big');
  } finally { URL.revokeObjectURL(url); }
}
async function ssSaveHandout(id) {
  if (_ssPicBusy) await _ssPicBusy;
  const title = document.getElementById('ss-title').value.trim(), text = document.getElementById('ss-text').value.trim(), old = _ss.handouts[id], pic = _ssPic === undefined ? !!old?.pic : !!_ssPic;
  if (!title || (!text && !pic)) { showToast('Give it a title, and some words or a picture.'); return; }
  const to = id || uid(), ops = [[_ssPath('handouts', to), { title, text, pic, at: old?.at || Date.now() }]];
  if (_ssPic) ops.push([_ssPath('handoutPics', to), { data: _ssPic }]); else if (_ssPic === null && old?.pic) ops.push([_ssPath('handoutPics', to), null]);
  sessionStore.write(ops).catch(_ssFail); closeModal(); showToast(id ? 'Saved.' : 'Ready to send.');
}
function ssDeleteHandout(id) {
  const h = _ss.handouts[id]; if (!h) return;
  showConfirm(`Delete “${h.title}”? Players keep any copy you already sent.`, () => sessionStore.write([[_ssPath('handouts', id), null], [_ssPath('handoutPics', id), null]]).catch(_ssFail));
}

// ── Asking for a roll ──
function ssAskModal() {
  openModal(`<h2>Ask for a roll</h2>${_ssWhoHtml(null, false)}<div class="form-row"><div class="form-group"><label for="ss-what">What</label><select id="ss-what">${rollChoices().map(g => `<optgroup label="${g.group}">${g.items.map(i => `<option value="${i.key}"${i.key === 'skill:Perception' ? ' selected' : ''}>${i.label}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="form-group"><label for="ss-adv">How</label><select id="ss-adv"><option value="">Normal</option><option value="adv">Advantage</option><option value="dis">Disadvantage</option></select></div>
    <div class="form-group"><label for="ss-dc">DC, if there is one</label><input type="number" id="ss-dc" min="1" max="40"></div></div>
    <p class="ss-soft">Players never see the DC.</p><label class="ss-check"><input type="checkbox" id="ss-tell"> Tell them if they passed</label><div class="form-actions"><button class="btn btn-primary" onclick="ssAsk()">Ask</button></div>`);
}
async function ssAsk() {
  const who = _ssChosen(), v = id => document.getElementById(id).value; if (!who.length) return;
  const what = v('ss-what'), adv = v('ss-adv'), dc = Math.min(40, Math.max(0, parseInt(v('ss-dc')) || 0)), tell = document.getElementById('ss-tell').checked;
  closeModal(); _ssLog().filter(e => e.kind === 'roll' && !e.closed && e.who.every(id => e.rolls?.[id])).forEach(e => ssCloseRoll(e.id));
  if (getCampaign().campaignTab !== 'session') showCampaign(currentCampaignId, 'session');
  _ssSend({ kind: 'roll', who, what, adv, dc, tell, rolls: {} }, Object.fromEntries(who.filter(c => db.characters[c]?.shareToken).map(c => [c, { kind: 'roll', what, adv }])));
}
function ssRollFor(id, charId) {
  const e = _ss.log[id], ch = db.characters[charId]; if (!e || !ch || e.rolls?.[charId]) return;
  const dice = _ssD20s(e.adv), bonus = rollBonusFor(ch, e.what);
  sessionStore.write(_ssRollOps(e, charId, { dice, bonus, total: rollTotal(dice, e.adv, bonus) })).catch(_ssFail); _ssRedraw();
}
function ssCloseRoll(id) {
  const e = _ss.log[id]; if (!e) return;
  sessionStore.write([...Object.entries(e.mail || {}).map(([c, m]) => [`characters/${c}/mail/${m}`, null]), [_ssPath('log', id), { closed: true }, true]]).catch(_ssFail);
}

// ── Saving the night ──
function ssSaveModal() {
  openModal(`<h2>Save tonight to the Journal</h2><p>This becomes a Journal entry. You can change it there.</p><div class="ss-sum" id="ss-sum">${esc(summaryText(_ssTonight(), _ssMind()))}</div><div class="form-actions"><button class="btn" onclick="ssCopySummary()">Copy the text</button><button class="btn btn-primary" onclick="ssSaveNight()">Save</button></div>`);
}
function ssCopySummary() { navigator.clipboard.writeText(document.getElementById('ss-sum').textContent).then(() => showToast('Copied.'), () => showToast('Could not copy. Select the text instead.')); }
async function ssSaveNight() {
  const list = _ssTonight(), c = getCampaign(); if (!list.length || !c) return;
  closeModal(); list.filter(e => e.kind === 'roll' && !e.closed).forEach(e => { ssCloseRoll(e.id); e.closed = true; });
  const at = Date.now(), body = summaryText(list, _ssMind());
  try { await sessionStore.write(list.map(e => [_ssPath('log', e.id), { saved: at }, true])); } catch (e) { _ssFail(e); return; }
  c.journal = c.journal || []; c.journal.unshift({ id: uid(), date: todayISO(), title: 'Session notes', body, createdAt: at });
  saveData(db); renderApp(); showToast('Saved to the Journal.');
}

// ── The Tables tab ──
function renderTablesTab() {
  const list = allTables(_ss.tables), t = list.find(x => x.id === _ss.table) || list[0]; if (t && t.id !== _ss.table) { _ss.table = t.id; _ss.rolled = null; }
  const got = t && _ss.rolled != null ? t.lines[_ss.rolled] : null;
  return `<div class="ss-work ss-tables"><nav aria-label="Tables">${list.map(x => `<button aria-current="${x.id === t.id}" onclick="ssPickTable('${jsStr(x.id)}')">${esc(x.name)}</button>`).join('')}<p><button class="btn btn-sm" onclick="ssTableModal()">New table</button></p></nav>
    ${t ? `<section><h3>${esc(t.name)}</h3><p class="ss-rolled" aria-live="polite">${got ? esc(got) : '<span class="ss-soft">Roll to pick one.</span>'}</p>
      <div class="ss-row"><button class="btn btn-primary" onclick="ssRollTable()">Roll</button>${got ? '<button class="btn" onclick="ssJotRolled()">Jot it</button><button class="btn" onclick="ssNoteModal(_ssRolledText())">Send as a note</button>' : ''}<button class="btn" onclick="ssTableModal('${jsStr(t.id)}')">Edit</button></div>
      <ol>${t.lines.map((l, i) => `<li${i === _ss.rolled ? ' class="is-hit"' : ''}>${esc(l)}</li>`).join('')}</ol></section>` : '<p>No tables yet.</p>'}</div>`;
}
const _ssTable = id => allTables(_ss.tables).find(t => t.id === id);
function _ssRolledText() { return _ssTable(_ss.table)?.lines[_ss.rolled] || ''; }
function ssPickTable(id) { _ss.table = id; _ss.rolled = null; renderApp(); }
function ssRollTable() { const t = _ssTable(_ss.table); if (!t) return; _ss.rolled = Math.floor(Math.random() * t.lines.length); renderApp(); }
function ssJotRolled() { const t = _ssTable(_ss.table); _ssSend({ kind: 'jot', text: `${t.name}: ${_ssRolledText()}`.slice(0, SESSION_LIMITS.jot) }).then(ok => ok && showToast('Jotted down in Session.')); }
function ssTableModal(id) {
  const t = id ? _ssTable(id) : null;
  openModal(`<h2>${t ? 'Edit table' : 'New table'}</h2><div class="form-group"><label for="ss-tname">Name</label><input type="text" id="ss-tname" maxlength="60" value="${esc(t?.name || '')}"></div><div class="form-group"><label for="ss-tlines">One result per line</label><textarea id="ss-tlines" rows="12">${esc((t?.lines || []).join('\n'))}</textarea></div>
    <p class="ss-soft">You can paste a list from anywhere.</p><div class="form-actions">${t ? `<button class="btn btn-danger" onclick="ssDeleteTable('${jsStr(id)}')">Delete</button>` : ''}<button class="btn btn-primary" onclick="ssSaveTable('${jsStr(id || '')}')">Save</button></div>`);
}
function ssSaveTable(id) {
  const name = document.getElementById('ss-tname').value.trim(), lines = parseTable(document.getElementById('ss-tlines').value); if (!name || !lines.length) { showToast('Give it a name and at least one line.'); return; }
  const to = id || uid(); _ss.table = to; _ss.rolled = null; closeModal(); sessionStore.write([[_ssPath('tables', to), { name, lines }]]).catch(_ssFail);
}
function ssDeleteTable(id) { showConfirm(`Delete “${_ssTable(id)?.name}”?`, () => sessionStore.write([[_ssPath('tables', id), STARTER_TABLES.some(t => t.id === id) ? { hidden: true } : null]]).catch(_ssFail)); }

// ── Players ──
let _ml = { list: [], open: null, sig: '', answers: {}, pics: {}, timer: null };
const _mlKey = id => 'tiny_tome_rolled_' + id;   // a roll already answered here is not asked for again after a reload
const _mlAnswered = id => _ml.answers[id] || (() => { try { return JSON.parse(localStorage.getItem(_mlKey(id))); } catch (e) { return null; } })();
const _mlChar = () => db.characters[_pvMyCharId()], _mlShelf = () => _mlChar()?.handoutShelf || {};
function listenForMail() {
  _pvListeners.push(sessionStore.listen(`characters/${_PV_PLAYER}/mail`, l => {
    _ml.list = l.filter(m => ['note', 'handout', 'roll'].includes(m.kind)).sort((a, b) => a.at - b.at);
    if (currentView === 'character') _mlTabs(); drawMail();
  }));
  clearInterval(_ml.timer); _ml.timer = setInterval(() => { if (_mlWaiting().length && !_ml.open) drawMail(); }, 1500);   // shows what was held back while typing
}
// The sheet itself is only redrawn when its tabs change, so an open field isn't lost
function _mlTabs() { const el = document.getElementById('ml-tab'), n = mailTabHtml(); if (_pvTab === 'handouts') renderApp(); else if (el ? el.outerHTML !== n : n) { if (!_mlBusy()) renderApp(); else if (el) el.outerHTML = n; } }
const _mlNew = m => (m.kind === 'roll' ? !m.done && !_mlAnswered(m.id) : !Object.hasOwn(_mlShelf(), m.id));
const _mlWaiting = () => _ml.list.filter(_mlNew);
function _mlBusy() {
  const a = document.activeElement; if (!document.getElementById('modal-overlay').classList.contains('hidden')) return true;
  return !!a?.matches('textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="range"])') && !a.closest('#ml-pop');
}
function mailTabHtml() {
  const n = _ml.list.filter(m => m.kind !== 'roll'), fresh = n.filter(_mlNew).length; if (!n.length) return '';
  const on = _pvTab === 'handouts'; return `<button class="pv-tab${on ? ' active' : ''}" id="ml-tab" role="tab" aria-selected="${on}" onclick="pvShowTab('handouts')">Handouts${fresh ? ` (${fresh} new)` : ''}</button>`;
}
function _mlLayer(id, html) {
  let el = document.getElementById(id); if (!html) { if (el) el.remove(); return null; }
  if (!el) { el = document.createElement('div'); el.id = id; document.body.append(el); } el.innerHTML = html; return el;
}
// Shows the next thing that arrived. While the player is typing, or has something else open, only a bar says so.
function drawMail(now) {
  const wait = _mlWaiting(); let m = _ml.open && _ml.list.find(x => x.id === _ml.open);
  const done = _ml.open && _ml.answers[_ml.open]; if (!m && _ml.open && !done) { _ml.open = null; }
  if (!_ml.open && wait.length && (now || (!_mlBusy() && !_ml.later))) { _ml.open = wait[0].id; m = wait[0]; }
  if (!_ml.open) { _ml.sig = ''; _mlLayer('ml-pop', ''); const bar = wait.length ? `<span>${wait[0].kind === 'roll' ? 'Your GM asks for a roll.' : 'Something arrived from your GM.'}</span><button class="btn btn-sm btn-primary" onclick="_ml.later=false;drawMail(true)">Open</button>` : ''; if (!bar) _ml.later = false; if ((document.getElementById('ml-bar')?.innerHTML || '') !== bar) { const el = _mlLayer('ml-bar', bar); if (el) el.setAttribute('role', 'status'); } return; }
  _mlLayer('ml-bar', ''); m = m || done.mail;
  const sig = JSON.stringify([m.id, m.done, m.passed, done?.state, _ml.pics[m.id] ? 1 : 0]); if (sig === _ml.sig) return;   // leaves a half-written reply alone
  const first = !_ml.sig.startsWith(`["${m.id}"`), typed = document.getElementById('ml-back')?.value; _ml.sig = sig;
  const el = _mlLayer('ml-pop', `<div class="ml-card" role="dialog" aria-modal="true" aria-labelledby="ml-title" tabindex="-1">${m.kind === 'roll' ? _mlRollHtml(m, done) : _mlPaperHtml(m)}</div>`);
  const back = document.getElementById('ml-back'); if (back && typed && !first) back.value = typed;
  if (first) el.firstElementChild.focus();
}
function _mlPaperHtml(m) {
  const kept = _mlShelf()[m.id], folders = sortShelf(_ml.list, _mlShelf()).folders.map(f => f.name), pic = _ml.pics[m.id];
  if (m.pic && !pic) _mlLoadPic(m.id);
  return `<article class="ml-paper"><h2 id="ml-title">${esc(m.kind === 'note' ? 'A note from your GM' : m.title)}</h2>${m.pic ? (isSafePicture(pic) ? `<img src="${pic}" alt="${esc(m.title || '')}">` : `<p>${pic ? 'The picture could not be loaded.' : 'Loading the picture…'}</p>`) : ''}${String(m.text || '').split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('')}</article>
    ${m.kind === 'note' ? `<form class="ml-row" onsubmit="event.preventDefault();mailWriteBack('${jsStr(m.id)}')"><input type="text" id="ml-back" maxlength="${SESSION_LIMITS.reply}" autocomplete="off" placeholder="Write back" aria-label="Write back. Only your GM sees it."><button class="btn btn-sm" id="ml-send">Send</button></form>` : ''}
    ${kept ? `<div class="ml-row"><label for="ml-folder">Folder</label><input type="text" id="ml-folder" list="ml-folders" maxlength="${SESSION_LIMITS.folder}" value="${esc(cleanFolder(kept.folder))}" placeholder="None"><datalist id="ml-folders">${folders.map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>` : ''}
    <div class="ml-row ml-end"><button class="btn" onclick="mailShelve('${jsStr(m.id)}',${!kept?.away})">${kept?.away ? 'Bring it back' : kept ? 'Get rid of it' : "Don't keep it"}</button><button class="btn btn-primary" onclick="${kept ? `mailClose('${jsStr(m.id)}')` : `mailShelve('${jsStr(m.id)}',false)`}">${kept ? 'Done' : 'Keep it'}</button></div>`;
}
async function _mlLoadPic(id) {
  if (_ml.loading === id) return; _ml.loading = id;
  const p = await sessionStore.get(`characters/${_PV_PLAYER}/mailPics/${id}`).catch(() => null); _ml.loading = null; _ml.pics[id] = p?.data || 'missing'; drawMail();
}
function _mlSave(id, change) {
  const ch = _mlChar(); if (!ch) return; const s = ch.handoutShelf && typeof ch.handoutShelf === 'object' ? ch.handoutShelf : {}, next = { ...(s[id] || {}), ...change }; Object.keys(next).forEach(k => { if (!next[k]) delete next[k]; });
  ch.handoutShelf = { ...s, [id]: next }; saveData(db);
}
function mailShelve(id, away) { const f = document.getElementById('ml-folder'); _mlSave(id, { away, ...(f ? { folder: cleanFolder(f.value) } : {}) }); _mlDone(); }
function mailClose(id) { const f = document.getElementById('ml-folder'); if (f && cleanFolder(f.value) !== cleanFolder(_mlShelf()[id]?.folder)) _mlSave(id, { folder: cleanFolder(f.value) }); _mlDone(); }
function _mlDone() { _ml.open = null; if (currentView === 'character') renderApp(); drawMail(); document.getElementById('ml-tab')?.focus({ preventScroll: true }); }
function mailOpen(id) { _ml.open = id; drawMail(); }
async function mailWriteBack(id) {
  const box = document.getElementById('ml-back'), btn = document.getElementById('ml-send'), text = box.value.trim(); if (!text || btn.disabled) return;
  btn.disabled = true; btn.textContent = 'Sending…';
  try { await sessionStore.reply(_PV_PLAYER, { kind: 'note', to: id, campaignId: _PV_CAMPAIGN, text }); showToast('Sent. Only your GM sees it.'); if (box.isConnected) box.value = ''; }
  catch (e) { console.warn('[Session]', e); showToast('That did not send. Check your connection and try again.'); }
  if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Send'; }
}
function _mlRollHtml(m, a) {
  const ch = _mlChar(), adv = m.adv === 'adv' ? ' with advantage' : m.adv === 'dis' ? ' with disadvantage' : '', label = `<h2 id="ml-title">${esc(rollLabel(m.what))}</h2>`;
  if (a || m.done) return `<div class="ml-ask">${label}<p class="ml-big">${Number(a ? a.total : m.total)}</p>${a ? `<p>${a.dice.join(' and ')}${adv}, ${_ssSign(a.bonus)}</p>` : ''}${typeof m.passed === 'boolean' ? `<p><b>${m.passed ? 'You passed.' : 'You failed.'}</b></p>` : ''}
    <p>${a?.state === 'sending' ? 'Sending to your GM…' : a?.state === 'failed' ? 'This did not reach your GM.' : 'Your GM has it.'}</p><div class="ml-row ml-end">${a?.state === 'failed' ? `<button class="btn btn-primary" onclick="_mlSendRoll('${jsStr(m.id)}')">Try again</button>` : ''}<button class="btn" onclick="_mlDone()">Close</button></div></div>`;
  const bonus = rollBonusFor(ch, m.what), two = !!m.adv;
  return `<div class="ml-ask"><p>Your GM asks for</p>${label}<button class="btn btn-primary" onclick="mailRoll('${jsStr(m.id)}')">Roll d20 ${_ssSign(bonus)}${adv}</button>
    <form class="ml-row" onsubmit="event.preventDefault();mailRoll('${jsStr(m.id)}',true)"><label for="ml-d1">${two ? 'Real dice? They show' : 'Real dice? It shows'}</label><input type="number" id="ml-d1" min="1" max="20" inputmode="numeric">${two ? '<input type="number" id="ml-d2" min="1" max="20" inputmode="numeric" aria-label="Second d20">' : ''}<button class="btn btn-sm">Send</button></form><p class="ss-soft">Type what the dice show. Your ${_ssSign(bonus)} is added for you.</p></div>`;
}
function mailRoll(id, real) {
  const m = _ml.list.find(x => x.id === id); if (!m || _mlAnswered(id)) return;
  const dice = real ? ['ml-d1', ...(m.adv ? ['ml-d2'] : [])].map(i => Number(document.getElementById(i).value)) : _ssD20s(m.adv);
  if (!dice.every(n => Number.isInteger(n) && n >= 1 && n <= 20)) { showToast('Type what each d20 shows, from 1 to 20.'); return; }
  const bonus = rollBonusFor(_mlChar(), m.what); _ml.answers[id] = { dice, bonus, total: rollTotal(dice, m.adv, bonus), mail: m }; _mlSendRoll(id);
}
async function _mlSendRoll(id) {
  const a = _ml.answers[id]; a.state = 'sending'; drawMail();
  try { await sessionStore.reply(_PV_PLAYER, { kind: 'roll', to: id, campaignId: _PV_CAMPAIGN, dice: a.dice, bonus: a.bonus }); a.state = 'sent'; try { localStorage.setItem(_mlKey(id), '{"total":' + a.total + '}'); } catch (e) {} }
  catch (e) { console.warn('[Session]', e); a.state = 'failed'; }
  drawMail();
}
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !_ml.open || !document.getElementById('ml-pop')) return; const m = _ml.list.find(x => x.id === _ml.open); if (m && _mlNew(m)) _ml.later = true; _mlDone(); });
// The Handouts tab: what was kept, in the player's own folders
function renderHandoutsTab() {
  const s = sortShelf(_ml.list, _mlShelf()), item = m => `<button class="ml-item" onclick="mailOpen('${jsStr(m.id)}')"><b>${esc(m.kind === 'note' ? 'A note from your GM' : m.title)}</b><small>${m.kind === 'note' ? 'Only you can see this. ' : ''}${_ssDay(m.at)}</small></button>`;
  const group = (name, l) => (l.length ? `<section><h3>${esc(name)}</h3>${l.map(item).join('')}</section>` : '');
  return `<div class="ss-work ml-shelf"><div><p class="ss-soft">Open something to put it in a folder or get rid of it.</p>${group('New', s.fresh)}${s.folders.map(f => group(f.name, f.items)).join('')}${group(s.folders.length ? 'Everything else' : 'Kept', s.loose)}${s.away.length ? `<details><summary>Not kept (${s.away.length})</summary>${s.away.map(item).join('')}</details>` : ''}</div></div>`;
}
