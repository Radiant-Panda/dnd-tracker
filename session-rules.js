// ── Session Kit rules ────────────────────────────────────────────────────────
// Pure logic (no DOM, no database): roll requests, the history's wording, sorting handouts, rollable tables.
// Screens: session-view.js. Database: session-store.js. Design: docs/superpowers/specs/2027-01-02-session-kit-design.md

const SESSION_LIMITS = { title: 120, text: 6000, reply: 500, jot: 500, folder: 40, pic: 500000, line: 300, lines: 500 };
const _ROLL_ABILITY = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const _ROLL_SKILLS = ['Acrobatics', 'Animal Handling', 'Arcana', 'Athletics', 'Deception', 'History', 'Insight', 'Intimidation', 'Investigation',
  'Medicine', 'Nature', 'Perception', 'Performance', 'Persuasion', 'Religion', 'Sleight of Hand', 'Stealth', 'Survival'];
// What can be asked for: 'skill:Perception', 'save:dex', 'check:str'
function rollChoices() {
  const ab = (k, word) => Object.keys(_ROLL_ABILITY).map(a => ({ key: `${k}:${a}`, label: `${_ROLL_ABILITY[a]} ${word}` }));
  return [{ group: 'Skills', items: _ROLL_SKILLS.map(s => ({ key: 'skill:' + s, label: s })) }, { group: 'Saving throws', items: ab('save', 'save') }, { group: 'Ability checks', items: ab('check', 'check') }];
}
function rollLabel(key) { return rollChoices().flatMap(g => g.items).find(i => i.key === key)?.label || 'Roll'; }
// dice: what the d20s show. Two with advantage or disadvantage.
function rollTotal(dice, adv, bonus) { return (adv === 'adv' ? Math.max(...dice) : adv === 'dis' ? Math.min(...dice) : dice[0]) + bonus; }

const _cut = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
// A player's answer, which could be anything. Returns null when it makes no sense.
function cleanReply(d, id) {
  if (!d || typeof d !== 'object') return null;
  const r = { id, to: _cut(d.to, 64), campaignId: _cut(d.campaignId, 64), kind: d.kind }, t = d.createdAt;
  const at = typeof t?.toMillis === 'function' ? t.toMillis() : Number(t); r.at = at > 1e12 ? at : Date.now();
  if (d.kind === 'note') { r.text = _cut(d.text, SESSION_LIMITS.reply).trim(); return r.text ? r : null; }
  if (d.kind !== 'roll' || !Array.isArray(d.dice) || !d.dice.length || d.dice.length > 2 || !d.dice.every(n => Number.isInteger(n) && n >= 1 && n <= 20)) return null;
  if (!Number.isInteger(d.bonus) || Math.abs(d.bonus) > 50) return null;
  return { ...r, dice: d.dice.slice(), bonus: d.bonus };
}
// A roll request takes two dice with advantage or disadvantage, otherwise one
function rollResult(reply, adv) { return reply.dice.length === (adv ? 2 : 1) ? { dice: reply.dice, bonus: reply.bonus, total: rollTotal(reply.dice, adv, reply.bonus) } : null; }

// ── The history ──
// An entry: { id, at, kind: note | handout | roll | reply | jot, who: [character ids], names: {id: name}, all, title, text, what, adv, dc, rolls: {id: result}, keep, back, saved }
function entryNames(e) { return e.all ? 'everyone' : joinNames((e.who || []).map(id => e.names?.[id] || 'someone')); }
function joinNames(n) { return n.length < 2 ? n[0] || 'nobody' : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; }
// Its wording, in parts: [text, strong]
function entryParts(e) {
  const back = e.back ? [[' (taken back)']] : [];
  if (e.kind === 'note') return [['Secret note to '], [entryNames(e), 1], [`: “${e.text}”`], ...back];
  if (e.kind === 'handout') return [[e.title, 1], [' to ' + entryNames(e)], ...back];
  if (e.kind === 'reply') return [[entryNames(e), 1], [` wrote back: “${e.text}”`]];
  if (e.kind === 'roll') {
    const adv = e.adv === 'adv' ? ' with advantage' : e.adv === 'dis' ? ' with disadvantage' : '';
    return [[rollLabel(e.what), 1], [`${adv}${e.dc ? `, DC ${e.dc}` : ''}: ${(e.who || []).map(id => `${e.names?.[id] || 'someone'} ${e.rolls?.[id] ? e.rolls[id].total : e.closed ? 'no answer' : '…'}`).join(', ')}`]];
  }
  return [[e.text || '']];
}
function entryLine(e) { return entryParts(e).map(p => p[0]).join(''); }
function summaryText(tonight, mind) {
  const old = l => l.slice().sort((a, b) => a.at - b.at);
  return old(tonight).map(entryLine).join('\n') + (mind.length ? `${tonight.length ? '\n\n' : ''}Keep in mind\n${old(mind).map(entryLine).join('\n')}` : '');
}
// Does a jot mention this character? Their full name, or any real word of it
function mentions(text, name) {
  const skip = ['the', 'of', 'and', 'sir', 'lady', 'lord', 'von', 'van', 'der', 'del'], n = String(name || '').trim(); if (!n) return false;
  const words = [n, ...n.split(/[\s"“”()]+/).filter(w => w.length > 2 && !skip.includes(w.toLowerCase()))];
  return words.some(w => new RegExp(`(?:^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text || ''));
}
function aboutCharacter(entries, id, name) {
  return entries.filter(e => (e.who || []).includes(id) || (e.kind === 'jot' && mentions(e.text, name))).sort((a, b) => b.at - a.at);
}

// ── A player's handouts ──
// shelf: { mailId: { folder, away } }, kept on their character. Something not on it yet has not been opened.
function sortShelf(mail, shelf) {
  const list = mail.filter(m => m.kind !== 'roll').sort((a, b) => b.at - a.at), s = shelf && typeof shelf === 'object' ? shelf : {}, on = id => (Object.hasOwn(s, id) && s[id]) || null;
  const folders = new Map(), out = { fresh: [], loose: [], away: [] };
  list.forEach(m => {
    const p = on(m.id), f = cleanFolder(p?.folder);
    if (!p) out.fresh.push(m); else if (p.away) out.away.push(m); else if (!f) out.loose.push(m); else folders.set(f, [...(folders.get(f) || []), m]);
  });
  return { ...out, folders: [...folders].map(([name, items]) => ({ name, items })).sort((a, b) => a.name.localeCompare(b.name)) };
}
function cleanFolder(v) { return _cut(v, SESSION_LIMITS.folder).trim().replace(/\s+/g, ' '); }
function isSafePicture(v) { return typeof v === 'string' && v.length <= 700000 && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v); }

// ── Rollable tables ──
// One result per line. Numbers and bullets from a pasted list are dropped, because the table numbers itself.
function parseTable(text) {
  return String(text || '').split(/\r?\n/).map(l => l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '').trim().slice(0, SESSION_LIMITS.line)).filter(Boolean).slice(0, SESSION_LIMITS.lines);
}
// Starter tables live here, not in the database, until someone edits or removes one
const STARTER_TABLES = [
  { id: 'start-names', name: 'People', lines: ['Tamsin Reed, who repairs umbrellas', 'Ibrahim Vane, retired and bored', 'Old Pell, who knows every dog by name', 'Marisol Quay, always carrying someone else\'s parcel', 'Josune Hark, too well dressed for this street', 'Dov Saltmarsh, who never sits with their back to a door', 'Nkechi Rowe, apprentice to somebody important', 'Bram Otter, selling pies from a pram', 'Sunniva Ash, looking for a lost cousin', 'Teodor Finch, who owes money and is cheerful about it', 'Wen Halloway, a clerk with ink on both hands', 'Priya Thorn, who used to be an adventurer'] },
  { id: 'start-rumours', name: 'Rumours', lines: ['The miller hasn\'t been seen since market day, but the mill is still turning.', 'Somebody is buying up old keys, and paying well.', 'The new priest casts two shadows.', 'There\'s a door in the cellar of the inn that wasn\'t there last winter.', 'Three different families swear they own the same horse.', 'The bridge toll went up because of what lives under it.', 'A merchant is offering a fortune for a plain wooden bowl.', 'The mayor\'s signature has changed.', 'Children have been singing a song nobody taught them.', 'Wolves came right up to the gate and then sat down.'] },
  { id: 'start-weather', name: 'Weather', lines: ['Clear and cold, with a wind that gets in at the collar.', 'Warm rain from a bright sky.', 'Fog thick enough to lose a cart in.', 'Still and heavy. Thunder by evening.', 'Drizzle that never quite becomes rain.', 'A hard frost, and every sound carries.', 'Blazing sun and no shade worth the name.', 'Gusts strong enough to take a hat or a tent.', 'Low grey cloud that hides the hilltops.', 'A perfect day, which makes the locals nervous.'] },
  { id: 'start-pockets', name: 'In their pockets', lines: ['7 copper and a fish hook', 'A key tied with red thread', 'A tooth, not theirs', 'Half a ferry ticket dated tomorrow', 'A love letter with the name scratched out', 'Four dice, one of them weighted', 'A small jar of honey, nearly empty', 'A list of names, two crossed off', 'A child\'s drawing of a house', 'A silver button from a uniform', 'A folded map of somewhere with no labels', 'Dried orange peel and a good knife'] },
  { id: 'start-trouble', name: 'Something goes wrong', lines: ['Someone recognises one of you, from somewhere else.', 'The way back is blocked.', 'A bell starts ringing and doesn\'t stop.', 'The person you need has just left with a suitcase.', 'An animal takes a strong interest in your pack.', 'The light goes out.', 'Somebody else is here for the same thing.', 'The floor was never meant to hold this much weight.', 'It starts to rain indoors.', 'A very polite official would like to see your papers.'] },
];
// stored: the campaign's own table records. A starter that was edited is stored under its id; a removed one is stored as hidden.
function allTables(stored) {
  const own = Object.values(stored || {}), has = new Map(own.map(t => [t.id, t]));
  return [...own.filter(t => !STARTER_TABLES.some(s => s.id === t.id)), ...STARTER_TABLES.map(s => has.get(s.id) || s)].filter(t => !t.hidden && Array.isArray(t.lines));
}
if (typeof module !== 'undefined') module.exports = { SESSION_LIMITS, rollChoices, rollLabel, rollTotal, rollResult, cleanReply, entryNames, joinNames, entryParts, entryLine, summaryText, mentions, aboutCharacter, sortShelf, cleanFolder, isSafePicture, parseTable, STARTER_TABLES, allTables };
