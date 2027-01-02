// ── What players are told ────────────────────────────────────────────────────
// Pure logic (no DOM). Players never read the campaign record: it holds monsters' stats and exact HP, the GM's notes
// and the journal. The GM's app writes this copy for them instead (campaigns/{id}/shared/campaign). Every field is
// listed by name, so something added to the campaign later stays private until it is added here on purpose.

// Stands in for a character's or companion's id, which would open their whole sheet. A player can work out the mark
// of an id they already have, so they recognise their own rows; nobody can get the id back from the mark.
function rowMark(id) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const ch of String(id)) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 'm' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

function _pcRow(cb) {
  const n = v => Number(v) || 0, party = !!(cb.charId || cb.companionId || cb.ownCompanion || cb.type === 'player');
  const row = { id: cb.id, name: cb.name, type: cb.type, initiative: cb.initiative, conditions: cb.conditions || [] };
  if (cb._concCheck) row._concCheck = { spell: cb._concCheck.spell, dc: cb._concCheck.dc };
  // Healthy, Bloodied or Defeated, as 2, 1 or 0 out of 2, so every screen and form reads it the usual way
  if (!party) return { ...row, hp: !(cb.maxHP > 0) ? 2 : cb.hp <= 0 ? 0 : cb.hp / cb.maxHP <= 0.5 ? 1 : 2, maxHP: 2, tempHP: 0 };
  Object.assign(row, { hp: n(cb.hp), maxHP: n(cb.maxHP), tempHP: n(cb.tempHP), ac: cb.ac });
  if (cb.charId) row.charMark = rowMark(cb.charId);
  if (cb.companionId) row.companionMark = rowMark(cb.companionId);
  if (cb.ownCompanion) row.ownMark = { char: rowMark(cb.ownCompanion.charId), companion: rowMark(cb.ownCompanion.companionId) };
  if ((cb.companionId || cb.ownCompanion) && typeof cb.statBlock?.type === 'string') row.statBlock = { type: cb.statBlock.type };   // picks the drawing
  return row;
}
// camp: the campaign, with the numbers of linked rows already up to date
function playersCopy(camp) {
  const i = camp.initiative;
  return JSON.parse(JSON.stringify({ id: camp.id, name: camp.name || '', description: camp.description || '',
    initiative: i ? { combatId: i.combatId, round: i.round || 1, currentIndex: i.currentIndex || 0, combatants: (i.combatants || []).map(_pcRow) } : null }));
}
// The copy as a campaign the player's screens can draw. me: { charId, companionIds, ownIds }
function campaignFromCopy(copy, me) {
  const mine = (list, mark) => (list || []).find(id => rowMark(id) === mark), i = copy.initiative;
  const rows = i && (i.combatants || []).map(({ charMark, companionMark, ownMark, ...row }) => {
    if (charMark) row.charId = mine([me.charId], charMark) || 'someone';
    if (companionMark) row.companionId = mine(me.companionIds, companionMark) || 'someone';
    if (ownMark) row.ownCompanion = { charId: mine([me.charId], ownMark.char) || 'someone', companionId: mine(me.ownIds, ownMark.companion) || 'someone' };
    return row;
  });
  return { id: copy.id, name: copy.name, description: copy.description, characters: [me.charId], npcs: [], journal: [], initiative: i ? { ...i, combatants: rows, log: [] } : null };
}
// Older versions kept the whole campaign in the player's browser. True when that is what data is, and not a GM's own.
function isPlayerLeftover(data, campaignId, charId) {
  const chars = Object.keys(data?.characters || {});
  return data?.campaigns?.length === 1 && data.campaigns[0].id === campaignId && chars.length === 1 && chars[0] === charId && !Object.keys(data.npcs || {}).length;
}

if (typeof module !== 'undefined') module.exports = { rowMark, playersCopy, campaignFromCopy, isPlayerLeftover };
