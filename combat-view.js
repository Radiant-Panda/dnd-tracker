// The combat screen: whose turn it is, the turn order and the side panel. Drawing and view state only;
// the rules (damage, turns, requests, linked sheets) are in app.js. Nothing here is saved.
let _combatSel = null;        // cb.id shown in the side panel; null follows the current turn
let _combatPreview = false;   // the GM is looking at what players see
let _combatStatOpen = false;  // the full stat block in the side panel is unfolded

function _asPlayer() { return IS_PLAYER_VIEW || _combatPreview; }
function _hidesNumbers(cb) { return _asPlayer() && !cb.charId && !cb.companionId && !cb.ownCompanion && cb.type !== 'player'; }
function _combatMood(cb) {
  if (cb.maxHP > 0 && cb.hp <= 0) return _isDefeated(cb) ? 'Defeated' : 'Down';
  return cb.maxHP > 0 && cb.hp / cb.maxHP <= 0.5 ? 'Bloodied' : 'Healthy';
}
function _combatSelIndex(init) {
  const at = _combatSel ? init.combatants.findIndex(c => c.id === _combatSel) : -1;
  return at >= 0 ? at : (init.currentIndex || 0) % init.combatants.length;
}
function selectCombatant(i) {
  const cb = getInitiative().combatants[i]; if (!cb) return;
  if (_combatSel !== cb.id) _combatStatOpen = false;
  _combatSel = cb.id; renderApp();
}
function toggleStatBlock(i) {
  const init = getInitiative(), open = !(_combatStatOpen && _combatSelIndex(init) === i);
  _combatSel = init.combatants[i]?.id || null; _combatStatOpen = open; renderApp();
}
function toggleCombatPreview() { _combatPreview = !IS_PLAYER_VIEW && !_combatPreview; renderApp(); }

// ── Pictures ──
// The record behind a row that may hold a picture. Players only ever get characters and companions.
function _combatPictureOwner(cb) {
  const own = _ownForRow(cb);
  return own ? own.oc : db.characters[cb.charId] || (db.companions || {})[cb.companionId] || (_asPlayer() ? null : db.npcs[cb.npcId]) || null;
}
function _creatureKind(cb) {
  if (_hidesNumbers(cb)) return 'figure';   // what kind of creature it is may be a secret
  const sb = _rowStatBlock(cb), type = String(sb?.type || '').toLowerCase(), text = `${cb.name} ${_ownForRow(cb)?.oc.templateKey || ''}`;
  if (/\b(owl|raven|crow|hawk|eagle|vulture|bird|bat)\b/i.test(text)) return 'bird';
  if (/dragon/.test(type)) return 'dragon';
  if (/undead/.test(type)) return 'undead';
  if (/plant|ooze|elemental/.test(type)) return 'mound';
  if (/beast|monstrosity/.test(type)) return 'beast';
  return 'figure';
}
function _combatPicture(cb) {
  const o = _combatPictureOwner(cb);
  if (o?.portrait) return portraitImgHtml(o.portrait, _portraitPose(o));
  return cb.charId || cb.type === 'player' ? Look.shade() : Look.creature(_creatureKind(cb));
}
function _combatMini(cb) {
  return `<span class="cbt-mini"><span class="cbt-mini-pic">${_combatPicture(cb)}</span>${Look.miniRing(_hidesNumbers(cb) ? null : cb.maxHP > 0 ? cb.hp / cb.maxHP : 1)}</span>`;
}

// ── Pieces shared by the rows, the top and the panel ──
function _legendaryHtml(cb, i, id) {
  if (!cb.legendaryMax || _asPlayer()) return '';
  return `<span class="legendary-pips"${id ? ` id="leg-pips-${i}"` : ''} title="Legendary actions. They come back at the start of this creature's turn."><span>Legendary</span>${Array.from({ length: cb.legendaryMax }, (_, j) => {
    const left = j >= (cb.legendaryUsed || 0);
    return `<button class="leg-pip ${left ? 'available' : 'spent'}" onclick="spendLegendary(${i},${j})" aria-label="${left ? 'Spend legendary action' : 'Spent legendary action'} ${j + 1}"></button>`;
  }).join('')}</span>`;
}
function _combatConcHtml(cb) {
  const spell = _getConcentrationSpell(cb); if (!spell) return '';
  return `<span class="conc-badge" title="Concentrating on ${esc(spell)}"><i class="wisp wisp-sm"></i>${esc(spell)}</span>${IS_PLAYER_VIEW && cb.charId === _PV_PLAYER ? `<button class="btn btn-sm conc-clear-combat" onclick="clearConcentrationForCombatant('${esc(jsStr(cb.charId))}')">End</button>` : ''}`;
}
function _combatKindHtml(cb, isActive) {
  const own = _ownForRow(cb), follower = own?.oc.turnMode === 'afterOwner', comp = cb.companionId && (db.companions || {})[cb.companionId], out = [];
  if (isActive) out.push('<strong class="active-arrow">Taking their turn</strong>');
  if (own) out.push(`<span class="init-owner-tag">${esc(own.ch.name)}'s${follower ? ', acts after them' : ' companion'}</span>`);
  else if (cb.companionId) out.push(`<span>Companion · ${esc(comp ? _companionOwnerName(comp) : 'party')}</span>`);
  else out.push(`<span class="init-type ${esc(cb.type)}">${esc({ player: 'Player', monster: 'Monster', npc: 'NPC' }[cb.type] || cb.type)}</span>`);
  if (!_hidesNumbers(cb) && cb.maxHP > 0 && cb.hp <= 0) out.push(`<span class="defeated-tag">${_combatMood(cb)}</span>`);
  return out.join('');
}
function _combatHpHtml(cb, i) {
  const mood = _combatMood(cb), temp = cb.tempHP > 0 ? `<small class="temp-hp-display">+${cb.tempHP} temp</small>` : '';
  if (_hidesNumbers(cb)) return `<span class="cbt-hp hp-status hp-status-${mood.toLowerCase()}">${mood}</span>`;
  if (_asPlayer()) return `<span class="cbt-hp"><span class="cbt-hp-nums"><b>${cb.hp}</b> / ${cb.maxHP}${temp}</span></span>`;
  const id = esc(cb.id), name = esc(cb.name);
  return `<span class="cbt-hp"><button class="hp-step hp-step-down" data-hold="-1" data-hold-row="${id}" data-k="down-${id}" onclick="stepCombatantHP(this.dataset.holdRow,-1)" aria-label="${name}: lose 1 hit point">−</button>
    <span class="cbt-hp-nums${mood === 'Bloodied' || cb.hp <= 0 ? ' is-hurt' : ''}"><input type="number" class="hp-input" style="width:calc(${Math.max(1, String(cb.hp).length)}ch + 8px)" data-k="hp-${id}" value="${cb.hp}" min="0" max="${cb.maxHP}" aria-label="${name}: hit points" onchange="updateCombatantHP(${i},this.value)" onkeydown="if(event.key==='Enter')this.blur()"><span class="cbt-hp-max">/ ${cb.maxHP}</span>${temp}</span>
    <button class="hp-step hp-step-up" data-hold="1" data-hold-row="${id}" data-k="up-${id}" onclick="stepCombatantHP(this.dataset.holdRow,1)" aria-label="${name}: regain 1 hit point">+</button></span>`;
}
function _concCheckHtml(cb, i) {
  const c = cb._concCheck; if (!c) return '';
  const buttons = _combatPreview ? '' : IS_PLAYER_VIEW ? `<button class="conc-dismiss" onclick="dismissConcCheck(${i})" aria-label="Dismiss">&times;</button>`
    : `<button class="btn btn-sm" onclick="dismissConcCheck(${i})">Kept it</button><button class="btn btn-sm btn-danger" onclick="loseConcentration(${i})">Lost it</button>`;
  return `<div class="conc-warning"><span><strong>${esc(cb.name)}</strong> must keep concentrating on ${esc(c.spell)}: Constitution save, DC ${esc(c.dc)}.</span>${buttons}</div>`;
}

// ── Turn order ──
function _combatRowHtml(cb, i, isActive, isSel) {
  const own = _ownForRow(cb), follower = own?.oc.turnMode === 'afterOwner', gm = !_asPlayer(), id = esc(cb.id);
  const order = follower ? Look.branch() : gm
    ? `<input type="number" class="init-order-input" data-k="init-${id}" value="${cb.initiative}" min="1" max="30" aria-label="${esc(cb.name)}: initiative" oninput="updateCombatantInitiative(${i},+this.value)">` : `<span class="init-order-input">${cb.initiative}</span>`;
  return `<div class="initiative-row${isActive ? ' active' : ''}${_isDefeated(cb) ? ' defeated' : ''}${follower ? ' init-follower' : ''}${isSel ? ' sel' : ''}">
    <div class="init-order${follower ? ' is-branch' : ''}">${order}</div>
    ${_combatMini(cb)}
    <div class="init-body">
      ${gm ? `<button class="init-pick" data-k="pick-${id}" onclick="selectCombatant(${i})" aria-pressed="${isSel}"><span class="init-name">${esc(cb.name)}</span></button>` : `<span class="init-name">${esc(cb.name)}</span>`}
      <div class="init-top">${_combatKindHtml(cb, isActive)}${_combatConcHtml(cb)}${gm && cb.notes ? `<span class="notes-preview" title="${esc(cb.notes)}">${esc(cb.notes)}</span>` : ''}</div>
    </div>
    <div class="init-marks"><div class="condition-row">${_conditionRowHtml(i, cb.conditions, { ..._condOpts(cb), noAdd: true })}</div>${_legendaryHtml(cb, i, true)}</div>
    <div class="init-stats">${_hidesNumbers(cb) ? '' : `<span class="init-ac" title="Armor class">${Look.emblem('shield')}<small>AC</small><strong>${esc(cb.ac)}</strong></span>`}${_combatHpHtml(cb, i)}</div>
    ${_concCheckHtml(cb, i)}
  </div>`;
}

// ── Side panel ──
function _combatSubline(cb) {
  const ch = db.characters[cb.charId]; if (ch) return `Level ${esc(ch.level)} ${esc(ch.race || '')} ${formatClassLine(ch)}`;
  const own = _ownForRow(cb); if (own) return `${esc(own.ch.name)}'s ${esc(_ownCompanionView(own.ch, own.oc).statSource || 'companion')}`;
  const sb = _rowStatBlock(cb); if (sb?.type) return `${esc(sb.size || '')} ${esc(sb.type)}`;
  return esc({ player: 'Player character', npc: 'NPC', monster: 'Monster' }[cb.type] || cb.type);
}
function _combatAttacksHtml(cb, row) {
  const ch = db.characters[cb.charId]; if (!ch?.attacks?.length) return '';
  return `<h3 class="cs-section-label">Attacks</h3>${ch.attacks.map((a, i) => { const live = _attackLive(ch, a) || a; return `<div class="action-row cbt-attack" data-who="${row}" data-idx="${i}" data-type="attack"><span><b>${esc(a.name || 'Attack')}</b><small>${[live.save ? `${esc(live.bonus)} ${live.save} save` : live.bonus ? `${esc(live.bonus)} to hit` : '', esc(live.damage || '')].filter(Boolean).join(', ')}</small></span>
    <span class="action-rolls">${live.save ? '' : '<button class="btn btn-sm" onclick="rollActionAttack(this)">Hit</button>'}<button class="btn btn-sm" onclick="rollActionDamage(this,0)">Damage</button></span>
    <div class="action-result" aria-live="polite">${_actionResultHtml(_actionKey(row, i, 'attack'))}</div></div>`; }).join('')}`;
}

// ── Who a damage roll hit. The choice stays with the roll in memory; only Apply changes the fight ──
function _rollReq(key) {
  const r = _actionRolls[key], init = getInitiative(), from = init.combatants.find(c => c.id === key.split('|')[0]), on = r.pick?.on || {}, d = r.damage;
  const parts = d.parts.map(p => ({ amount: p.total, type: DAMAGE_TYPES.includes(p.type) ? p.type : '' }));
  return { kind: 'damage', fromName: from?.name || 'Someone', note: r.name || '', save: d.save ? { onSave: d.save.half ? 'half' : 'none' } : null,
    targets: init.combatants.filter(c => on[c.id] && !_isDefeated(c)).map(c => ({ cbId: c.id, parts })) };
}
function _rollRows(key) { return _reqTargetRows(_rollReq(key), getInitiative(), _actionRolls[key].pick || {}); }
function _rollApplyText(rows) {
  const same = rows.length && rows.every(r => r.amount === rows[0].amount);
  return !rows.length ? 'Apply damage' : !same ? `Apply to ${rows.length} targets` : `Apply ${rows[0].amount} damage${rows.length > 1 ? ` to ${rows.length} targets` : ''}`;
}
function _rollNextHtml(key) {
  if (key.startsWith('c:')) return _canSendRolls() ? `<div class="roll-send"><button class="btn btn-sm btn-primary" onclick="sendRollToGm('${esc(jsStr(key))}')">Send to GM</button></div>` : '';
  if (_asPlayer()) return '';
  const r = _actionRolls[key];
  if (r.undoId) return `<div class="roll-done"><span>Applied: ${esc(r.applied)}</span><button class="btn-link" onclick="pickRollAgain(this)">Pick more targets</button></div>`;
  const rows = _rollRows(key), save = r.damage.save;
  return `<div class="roll-targets" role="group" aria-label="Who did it hit?"><div class="roll-ask">Who did it hit?</div>
    <div class="roll-list">${getInitiative().combatants.filter(c => c.id && !_isDefeated(c)).map(c => {
      const t = rows.find(x => x.t.cbId === c.id), id = esc(jsStr(c.id)), k = x => `data-k="${esc(`pick-${x}-${key}-${c.id}`)}"`;
      const why = t && (t.edited ? ['your number'] : t.res.tags.filter(x => x !== 'saved'));
      return `<div class="roll-target${t ? ' is-on' : ''}"><label><input type="checkbox" ${k('on')} ${t ? 'checked' : ''} onchange="rollTarget(this,'${id}',this.checked)"><span class="roll-target-name">${esc(c.name)}</span> <small>AC ${esc(c.ac)}</small></label>
        ${t ? `${save ? `<label><input type="checkbox" ${k('saved')} ${t.saved ? 'checked' : ''} onchange="rollTargetSaved(this,'${id}',this.checked)">Saved (${save.half ? 'half' : 'no damage'})</label>` : ''}
          <input type="number" min="0" max="999" ${k('amount')} value="${t.amount}" placeholder="${t.res.total}" aria-label="Damage to ${esc(c.name)}" oninput="rollTargetAmount(this,'${id}')">
          ${why.length ? `<small class="roll-why">${esc(why.join(', '))}</small>` : ''}${t.edited ? '' : t.res.warnings.map(w => `<small class="roll-why">Check: ${esc(w)}</small>`).join('')}` : ''}</div>`; }).join('')}</div>
    <button class="btn btn-sm btn-primary roll-apply" data-k="${esc(`apply-${key}`)}" ${rows.length ? '' : 'disabled'} onclick="applyRollDamage(this)">${_rollApplyText(rows)}</button></div>`;
}
function _rollPick(el) {
  const { row, key } = _rollRow(el), r = _actionRolls[key]; if (!r?.damage) return null;
  r.pick = r.pick || { on: {}, saved: {}, amounts: {} };
  return { row, key, r, pick: r.pick };
}
function _redrawRoll({ row, key }) {
  const at = document.activeElement?.dataset?.k, el = row.querySelector('.action-result'); el.innerHTML = _actionResultHtml(key);
  if (at) el.querySelector(`[data-k="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
}
function rollTarget(el, cbId, on) {
  const p = _rollPick(el); if (!p) return;
  if (on) p.pick.on[cbId] = true; else ['on', 'saved', 'amounts'].forEach(f => delete p.pick[f][cbId]);
  _redrawRoll(p);
}
function rollTargetSaved(el, cbId, on) { const p = _rollPick(el); if (p) { p.pick.saved[cbId] = on; _redrawRoll(p); } }
// Only the button's words change while typing: a redraw here would swallow the press on Apply
function rollTargetAmount(el, cbId) {
  const p = _rollPick(el), n = parseInt(el.value); if (!p) return;
  if (Number.isFinite(n)) p.pick.amounts[cbId] = Math.max(0, Math.min(999, n)); else delete p.pick.amounts[cbId];
  p.row.querySelector('.roll-apply').textContent = _rollApplyText(_rollRows(p.key));
}
function applyRollDamage(el) {
  const p = _rollPick(el); if (!p || p.r.undoId) return;
  const rows = _rollRows(p.key); if (!rows.length) return;
  const hp = c => c.hp + (c.tempHP || 0), was = rows.map(x => hp(x.cb));
  p.r.applied = rows.map(x => `${x.cb.name} ${x.amount}`).join(', ');
  p.r.undoId = _applyTargetRows(_rollReq(p.key), rows);
  saveData(db); renderApp(); rows.forEach((x, i) => _combatFx(x.cb.id, hp(x.cb) - was[i]));
}
function pickRollAgain(el) { const p = _rollPick(el); if (!p) return; delete p.r.undoId; delete p.r.pick; _redrawRoll(p); }
function _combatPanelHtml(init) {
  const i = _combatSelIndex(init), cb = init.combatants[i], own = _ownForRow(cb), sb = cb.statBlock, spell = _getConcentrationSpell(cb), follower = own?.oc.turnMode === 'afterOwner';
  const field = (id, label, value, call, off) => `<label>${label}<input type="number" id="${id}" min="0" value="${esc(value)}" ${off ? 'disabled title="Worked out from its owner. Open its sheet to change it."' : ''} onchange="${call}" onkeydown="if(event.key==='Enter')this.blur()"></label>`;
  const sheet = db.characters[cb.charId] ? `showCharacter('${esc(jsStr(cb.charId))}')` : own ? `openOwnCompanionModal('${esc(jsStr(own.ch.id))}','${esc(jsStr(own.oc.id))}')`
    : cb.npcId && db.npcs[cb.npcId] ? `showNpc('${esc(jsStr(cb.npcId))}')` : '';
  return `<section class="cbt-panel" aria-label="${esc(cb.name)}">
    <div class="cbt-panel-head">${_combatMini(cb)}<div><h2 class="cbt-panel-name">${esc(cb.name)}</h2><p>${_combatSubline(cb)}</p></div></div>
    <div class="cbt-amount-row">
      <button class="btn btn-danger" onclick="applyCombatantDamage(${i})">Damage</button>
      <span class="hp-amount framed"><input type="number" id="cb-amount" min="1" placeholder="0" aria-label="Amount of damage or healing for ${esc(cb.name)}" onkeydown="if(event.key==='Enter')applyCombatantDamage(${i})"></span>
      <button class="btn cbt-heal" onclick="applyCombatantHeal(${i})">Heal</button>
    </div>
    <div class="cbt-fields">
      ${field('cb-hp-now', 'Hit points', cb.hp, `updateCombatantHP(${i},this.value)`)}
      ${field('cb-max', 'Maximum', cb.maxHP, `setCombatantStat(${i},'maxHP',this.value)`, own)}
      ${field('cb-temp', 'Temporary', cb.tempHP || 0, `setCombatantTempHP(${i},this.value)`)}
      ${field('cb-ac', 'Armor', cb.ac, `setCombatantStat(${i},'ac',this.value)`, own)}
    </div>
    ${spell ? `<div class="cbt-conc"><i class="wisp"></i><span>Concentrating on <strong>${esc(spell)}</strong></span><button class="btn btn-sm conc-clear-combat" onclick="clearConcentrationForCombatant('${esc(jsStr(cb.charId))}')">End</button></div>` : ''}
    <h3 class="cs-section-label">Conditions</h3>
    <div class="condition-row">${_conditionRowHtml(i, cb.conditions, _condOpts(cb))}</div>
    ${cb.legendaryMax ? `<div class="cbt-legendary">${_legendaryHtml(cb, i)}<button class="btn btn-sm leg-reset-btn" onclick="resetLegendary(${i})">Reset</button></div>` : ''}
    ${_combatAttacksHtml(cb, i)}
    ${sb ? `<h3 class="cs-section-label">Actions</h3>${_actionQuickBar(sb, i)}
      <button class="btn btn-sm stat-block-toggle" onclick="toggleStatBlock(${i})" aria-expanded="${_combatStatOpen}">${_combatStatOpen ? 'Hide stat block' : 'Full stat block'}</button>
      <div class="stat-block-panel${_combatStatOpen ? ' open' : ''}" id="stat-block-${i}">${_combatStatOpen ? renderCombatantStatBlock(sb, i, { quickBar: false }) : ''}</div>` : ''}
    <label class="cbt-notes">Notes only you can see<input type="text" id="cb-notes" class="notes-input" value="${esc(cb.notes || '')}" placeholder="Hiding, fleeing, a secret…" oninput="setCombatantNotes(${i},this.value)"></label>
    <div class="cbt-panel-end">
      ${sheet ? `<button class="btn btn-sm" onclick="${sheet}">Open sheet</button>` : ''}
      ${own ? `<button class="btn btn-sm own-turn-toggle" onclick="toggleOwnTurnMode(${i})">${follower ? 'Give its own turn' : 'Act after its owner'}</button>` : ''}
      ${follower ? '' : `<button class="btn btn-sm btn-reroll" onclick="rerollCombatantInitiative(${i})">Reroll initiative</button>`}
      <button class="btn btn-sm btn-danger" onclick="removeCombatant(${i})">Remove from fight</button>
    </div>
  </section>`;
}

// ── The top: whose turn it is ──
function _combatTopHtml(init) {
  const list = init.combatants, i = (init.currentIndex || 0) % list.length, cb = list[i], hidden = _hidesNumbers(cb), mood = _combatMood(cb), id = esc(cb.id);
  let next = null; for (let k = 1; k <= list.length && !next; k++) { const c = list[(i + k) % list.length]; if (!_isDefeated(c)) next = c; }
  const step = (d, cls, sign, label) => _asPlayer() ? '' : `<button class="hp-step ${cls}" data-hold="${d}" data-hold-row="${id}" data-k="top-${d}" onclick="stepCombatantHP(this.dataset.holdRow,${d})" aria-label="${label}">${sign}</button>`;
  return `<section class="cbt-top">
    <div class="cs-portrait${!hidden && cb.hp <= 0 ? ' is-down' : ''}" id="cs-portrait">
      ${hidden ? Look.ring(1, 1) : Look.ring(cb.hp, cb.maxHP)}
      <div class="portrait-frame">${_combatPicture(cb)}</div>
      <div class="hp-plate">${step(-1, 'hp-step-down', '−', 'Lose 1 hit point')}
        <div class="hp-plate-frame framed">${hidden ? `<div class="hp-numbers cbt-mood">${mood}</div>` : `<div class="hp-numbers"><span>${cb.hp} / ${cb.maxHP}</span></div><div class="hp-status${mood === 'Healthy' ? '' : ' is-hurt'}">${mood === 'Healthy' ? 'Hit points' : mood}${cb.tempHP > 0 ? `, +${cb.tempHP} temporary` : ''}</div>`}</div>
        ${step(1, 'hp-step-up', '+', 'Regain 1 hit point')}</div>
    </div>
    <div class="cbt-top-main">
      <div class="cbt-round"><span class="cbt-round-num">${Look.emblem('bolt')}<b>${esc(init.round)}</b></span>Round ${esc(init.round)}</div>
      <h1 class="cbt-name">${esc(cb.name)}</h1>
      ${next && next !== cb ? `<p class="cbt-next">Up next: <strong>${esc(next.name)}</strong></p>` : ''}
      <div class="condition-row cbt-top-marks">${_combatConcHtml(cb)}${_conditionRowHtml(i, cb.conditions, { ..._condOpts(cb), noAdd: true })}${_legendaryHtml(cb, i)}</div>
      ${IS_PLAYER_VIEW ? _pvRequestBarHtml(init) : _combatPreview ? `<div class="cbt-tools"><button class="btn btn-primary" onclick="toggleCombatPreview()">Back to GM view</button><span class="cbt-preview-note">This is what players see.</span></div>`
      : `<div class="cbt-tools">
        <button class="btn btn-primary cbt-next-turn" data-k="next" onclick="nextTurn()">Next turn</button>
        <button class="btn" onclick="openAoeDamageModal()">Area damage</button>
        <button class="btn" onclick="openMonsterSearchModal()">Find a monster</button>
        <button class="btn" onclick="openAddCombatantModal()">Add combatant</button>
      </div>
      <div class="cbt-tools">
        <button class="btn btn-sm" onclick="addAllPcsToInitiative()">Add the party</button>
        <button class="btn btn-sm" onclick="sortInitiative()">Sort by initiative</button>
        <button class="btn btn-sm" onclick="toggleCombatPreview()">See what players see</button>
        <button class="btn btn-sm btn-danger" onclick="clearInitiative()">End combat</button>
        <label class="req-auto" title="Apply players' damage and healing as soon as it arrives. Save effects still wait for you to mark saves."><input type="checkbox" id="req-auto-toggle" ${init.autoApply ? 'checked' : ''} onchange="toggleAutoApply()"> Auto-apply</label>
      </div>
      ${_lastAppliedHtml(init)}`}
    </div>
  </section>`;
}
function _combatLogHtml(init) {
  const count = (init.log || []).length;
  return `<section class="cbt-log"><h3 class="cs-section-label">What happened</h3>
    <div id="combat-log-entries">${_renderCombatLogEntries(init)}</div>
    <div class="cbt-log-tools">${count > 5 ? `<button class="btn-link" onclick="toggleCombatLog()">${_combatLogOpen ? 'Show less' : `Show all ${count}`}</button>` : ''}
      <button class="btn-link" onclick="copyCombatLog()">Copy</button><button class="btn-link" onclick="clearCombatLog()">Clear</button></div></section>`;
}
function _renderCombatLogEntries(init) {
  const log = [...(init.log || [])].reverse();
  if (!log.length) return '<p class="feature-empty">Nothing yet.</p>';
  return log.slice(0, _combatLogOpen ? log.length : 5).map(e => `<p><span class="cbt-log-round">Round ${esc(e.round ?? 1)}</span> ${esc(e.text)}${_undoLinkHtml(init, e.undoId)}</p>`).join('');
}

function renderInitiativeTracker(campaign) {
  const init = campaign.initiative || { round: 1, currentIndex: 0, combatants: [] };
  if (_ensureCombatIds(init)) setTimeout(() => saveData(db));
  _syncLinkedCombatants(init);
  const list = init.combatants || [];
  if (tableMode() === 'map') return renderTable(init);
  if (!list.length) return `${_tableSwitchHtml()}<div class="empty cbt-empty"><h2>${IS_PLAYER_VIEW ? 'No fight right now' : 'The clearing is quiet'}</h2>${IS_PLAYER_VIEW ? '<p>The turn order appears here when a fight starts.</p>' : `<p>Add someone to start a fight.</p>
    <div class="cbt-tools"><button class="btn btn-primary" onclick="addAllPcsToInitiative()">Add the party</button><button class="btn" onclick="openMonsterSearchModal()">Find a monster</button><button class="btn" onclick="openAddCombatantModal()">Add combatant</button></div>`}</div>`;
  const active = (init.currentIndex || 0) % list.length, gm = !_asPlayer(), sel = gm ? _combatSelIndex(init) : -1;
  return `${_tableSwitchHtml()}${_combatTopHtml(init)}
    <div class="cbt-low"><div class="cbt-cols${gm ? '' : ' is-single'}">
      <div><h3 class="cs-section-label">Turn order</h3>
        <div class="initiative-list">${list.map((cb, i) => _combatRowHtml(cb, i, i === active, i === sel)).join('')}</div>
        ${gm ? _combatLogHtml(init) : ''}</div>
      ${gm ? `<aside>${_renderRequestsPanel(init)}${_combatPanelHtml(init)}</aside>` : ''}
    </div></div>`;
}

// ── Keeping your place when the screen is redrawn (a player's request can arrive while the GM types) ──
document.addEventListener('input', e => { if (e.target.closest?.('.cbt-low')) e.target.dataset.typing = '1'; });
document.addEventListener('change', e => { if (e.target.dataset?.typing) delete e.target.dataset.typing; }, true);
function _keepCombatPlace(redraw) {
  const key = e => e.id ? '#' + CSS.escape(e.id) : e.dataset.k ? `[data-k="${CSS.escape(e.dataset.k)}"]` : '';
  const was = document.activeElement?.closest?.('.cbt-low, .cbt-top, .tbl') ? document.activeElement : null, find = was && key(was), typed = was?.dataset.typing ? was.value : null;
  const amount = document.getElementById('cb-amount'), kept = amount && { value: amount.value, sel: _combatAmountFor };
  redraw();
  const box = document.getElementById('cb-amount'); _combatAmountFor = box ? getCampaign().initiative.combatants[_combatSelIndex(getCampaign().initiative)].id : null;
  if (box && kept && kept.sel === _combatAmountFor) box.value = kept.value;   // an amount meant for one creature never lands on another
  const now = find && document.querySelector(`#app ${find}`); if (!now) return;
  now.focus({ preventScroll: true });
  if (typed !== null && (now.id !== 'cb-amount' || kept.sel === _combatAmountFor)) { now.value = typed; now.dataset.typing = '1'; }
}
let _combatAmountFor = null;
// The number that floats up from a row (the big picture at the top has its own, _hpFx)
function _rowFx(cbId, change) {
  if (!change) return;
  const i = getInitiative().combatants.findIndex(c => c.id === cbId), pic = document.querySelectorAll('.initiative-row')[i]?.querySelector('.cbt-mini'); if (!pic) return;
  const el = document.createElement('span'); el.className = 'cbt-float ' + (change < 0 ? 'is-loss' : 'is-gain'); el.textContent = (change < 0 ? '−' : '+') + Math.abs(change); el.setAttribute('aria-hidden', 'true');
  pic.appendChild(el); setTimeout(() => el.remove(), 1400);
  const r = pic.getBoundingClientRect(); Look.burst(r.x + r.width / 2, r.y + r.height / 2, change < 0 ? '#e0564a' : '#8fdc84', change < 0 ? .09 : -.05, Math.abs(change) === 1 ? 6 : 18);
}
