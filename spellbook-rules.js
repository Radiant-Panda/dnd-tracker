// ── Spellbook Rules ──────────────────────────────────────────────────────────
// Pure logic (no DOM): one view of everything a character can cast, worked out from the saved
// spells.known / spells.prepared lists plus the free spells of their classes and subclasses
// (data/granted_spells.js). Looking never changes the character; the change functions at the
// end do. Slot and limit numbers come from spellcasting-rules.js.
//
// Saved extras: `_cls` on a spell (the class it was chosen for), spells.swaps
// ({ "<source>|<free spell>": "<replacement>" or null for removed }), spells.slotExtra and
// spells.pactExtra (hand changes to slot totals, as a difference from the rules),
// spells.freeUsed ({ "<free spell id>": casts used } for species and feat spells) and
// spells.traitAbility ({ "<species or feat>": 'int' | 'wis' | 'cha' }).
if (typeof module !== 'undefined') Object.assign(globalThis, require('./spellcasting-rules.js'));

const _SB_BOOK = new Set(['Wizard']), _SB_LIST = new Set(['Cleric', 'Druid', 'Paladin', 'Artificer']);
// Free uses the rules give once per long rest that have no tracker of their own
const _SB_DAILY = new Set(['Paladin|Divine Smite', 'Paladin|Find Steed', 'Warlock|Contact Other Plane']);
const _SB_TRACKER = { 'Ranger|Hunter\'s Mark': 'Favored Enemy' };
const _sbLc = s => String(s == null ? '' : s).toLowerCase();
const _sbName = item => (item && typeof item === 'object' ? item.name : item) || '';

// Each class of the character with its progression (null when it doesn't cast)
function _sbClasses(ch) {
  const list = ch.classes && ch.classes.length ? ch.classes : [{ class: ch.class, subclass: ch.subclass, level: ch.level }];
  const casters = casterEntries(ch);
  return list.map(c => {
    const level = Math.max(1, Math.min(20, parseInt(c.level) || 1));
    return { cls: c.class, subclass: c.subclass || '', level, prog: (casters.find(e => e.cls === c.class) || {}).prog || null };
  });
}
const _sbAlone = (ch, e) => ({ ...ch, classes: [{ class: e.cls, subclass: e.subclass, level: e.level }] });

// How a class handles spells: a book, its whole list, or a fixed set ('known' = the 2014 way, always castable)
function spellKind(e) {
  if (!e || !e.prog) return null;
  if (e.prog.known) return 'known';
  return _SB_BOOK.has(e.cls) ? 'book' : _SB_LIST.has(e.cls) ? 'list' : 'fixed';
}
// Highest spell level this class can choose at its own level (Warlocks reach 6–9 through Mystic Arcanum)
function maxSpellLevel(ch, e) {
  if (!e || !e.prog) return 0;
  const t = spellSlotMaxes(_sbAlone(ch, e));
  if (t.hasPact) return e.level >= 17 ? 9 : e.level >= 15 ? 8 : e.level >= 13 ? 7 : e.level >= 11 ? 6 : t.pactLevel;
  for (let l = 9; l > 0; l--) if (t.slots[l] > 0) return l;
  return 0;
}
function bookGuide(level) { return 6 + 2 * (level - 1); }

// The free-spell data for a subclass in this edition, else the edition that has it
function grantSub(cls, name, edition) {
  if (typeof GRANTED_SPELLS === 'undefined' || !name) return null;
  const subs = GRANTED_SPELLS.subclasses[cls], s = subs && Object.prototype.hasOwnProperty.call(subs, name) ? subs[name] : null;
  if (!s) return null;
  const ed = cls === 'Artificer' || edition === '2014' ? '2014' : '2024'; // the app keeps Artificers on 2014 rules
  return s[ed] || s[ed === '2014' ? '2024' : '2014'] || null;
}
function _sbClassData(cls, edition) {
  const c = typeof GRANTED_SPELLS !== 'undefined' && GRANTED_SPELLS.classes[cls];
  return (c && c[cls === 'Artificer' || edition === '2014' ? '2014' : '2024']) || null;
}
// Where a class's free spells come from: the class itself, its subclass, and the chosen variant (a land, a genie)
function _sbSources(ch, e) {
  const out = [], base = _sbClassData(e.cls, ch.edition), sub = grantSub(e.cls, e.subclass, ch.edition);
  if (base) out.push({ source: e.cls, data: base });
  if (sub) {
    out.push({ source: e.subclass, data: sub });
    const pick = (ch.terrainPicks || {})[e.subclass];
    if (sub.variants && pick && Object.prototype.hasOwnProperty.call(sub.variants, pick)) out.push({ source: e.subclass, data: sub.variants[pick] });
  }
  return out;
}
// Species and feats that give spells (data/trait_spells.js). These follow the character's level, not a class level
const _sbHas = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const _sbCharLevel = ch => Math.max(1, Math.min(20, _sbClasses(ch).reduce((n, e) => n + e.level, 0)));
function _sbTraits(ch) {
  if (typeof TRAIT_SPELLS === 'undefined') return [];
  const out = [], T = TRAIT_SPELLS, ed = ch.raceEdition || (ch.edition === '2014' ? '2014' : '2024');
  const key = [ed, ...(ch.raceEdition ? [] : ['2024', '2014'])].map(x => `${ch.race}|${x}`).find(k => _sbHas(T.species, k));
  const add = (cls, source, base) => {
    const picked = base.variants && (ch.terrainPicks || {})[source], v = picked && _sbHas(base.variants, picked) ? base.variants[picked] : null;
    out.push({ cls, source, base, data: v || base, picked: v ? picked : null });
  };
  if (key && (T.species[key].spells.length || T.species[key].choose || T.species[key].variants)) add('species', ch.race, T.species[key]);
  for (const n of new Set((ch.featuresList || []).filter(f => f && f._feat).map(f => f.name))) if (_sbHas(T.feats, n)) add('feat', n, T.feats[n]);
  // Potent Dragonmark: every spell on the mark's list that the character's classes can cast
  const potent = out.find(t => t.base.potent), marks = out.filter(t => t.cls === 'feat' && t.data.expanded);
  if (potent) {
    const top = Math.max(0, ..._sbClasses(ch).map(e => maxSpellLevel(ch, e)));
    potent.data = { spells: marks.flatMap(t => t.data.expanded).filter(x => x.sl <= top).filter((x, i, all) => all.findIndex(y => y.n === x.n) === i).map(x => ({ l: 1, n: x.n })), ability: marks[0] ? marks[0].data.ability : null, abilityFrom: marks[0] && marks[0].source };
  }
  return out;
}
function _sbTraitAbility(ch, t) {
  if (t.data.ability !== 'choose') return t.data.ability || null;
  const three = ['int', 'wis', 'cha'], set = ((ch.spells || {}).traitAbility || {})[t.data.abilityFrom || t.source], score = a => Number((ch.abilities || {})[a]) || 0;
  return three.includes(set) ? set : three.reduce((a, b) => score(b) > score(a) ? b : a);
}
// "One of your class's spells, of a level you have slots for" needs the character to mean anything
function _sbFilterFor(ch, f) {
  if (!f.ownClass) return f;
  const casters = _sbClasses(ch).filter(e => e.prog), t = spellSlotMaxes(ch), top = Math.max(0, t.hasPact ? t.pactLevel : 0, ...Object.keys(t.slots).filter(l => t.slots[l] > 0).map(Number));
  return casters.length && top ? { action: f.action, levels: Array.from({ length: top }, (_, i) => i + 1), classes: casters.map(e => SPELLCASTING_DATA.classes[e.cls] ? e.cls : 'Wizard') } : null;
}
const _sbFreeMax = (ch, u) => u === 'pb' ? 2 + Math.floor((_sbCharLevel(ch) - 1) / 4) : u === 'long' || u === 'short' ? 1 : 0;
const _SB_MARK_SLOT = 'Potent Dragonmark|slot';

// A Wizard's subclass choices go in the book as extra spells rather than being always prepared
const _sbIsBookChoice = (e, c) => _SB_BOOK.has(e.cls) && (c.filter.classes || []).includes(e.cls);

function grantsFor(ch) {
  const out = [];
  for (const e of _sbClasses(ch)) for (const { source, data } of _sbSources(ch, e)) {
    for (const s of data.spells) if (s.l <= e.level) out.push({ id: `${source}|${s.n}`, source, cls: e.cls, name: s.n, l: s.l, u: s.u || (_SB_DAILY.has(`${e.cls}|${s.n}`) ? 'daily' : null) });
    (data.choose || []).forEach((c, i) => {
      if (c.l > e.level || _sbIsBookChoice(e, c)) return;
      for (let k = 0; k < c.count; k++) out.push({ id: `${source}|choice ${c.l}.${i}.${k}`, source, cls: e.cls, name: null, l: c.l, u: null, choose: c.filter });
    });
  }
  const level = _sbCharLevel(ch), traits = _sbTraits(ch), slot = traits.some(t => t.base.potent);
  for (const t of traits) {
    const more = { source: t.source, cls: t.cls, trait: true, ability: _sbTraitAbility(ch, t), mark: slot && t.cls === 'feat' && !!(t.data.expanded || t.base.potent) };
    for (const s of t.data.spells) if (s.l <= level) out.push({ ...more, id: `${t.source}|${s.n}`, name: s.n, l: s.l, u: s.u || null, at: s.at || 0, noSlots: !!t.data.noSlots });
    (t.data.choose || []).forEach((c, i) => {
      const filter = c.l <= level && _sbFilterFor(ch, c.filter); if (!filter) return;
      for (let k = 0; k < c.count; k++) out.push({ ...more, id: `${t.source}|choice ${c.l}.${i}.${k}`, name: null, l: c.l, u: c.u || null, at: 0, noSlots: !!(t.data.noSlots || c.noSlots), choose: filter });
    });
  }
  return out;
}

const _sbLists = spell => String((spell && spell.dnd_class) || '').split(',').map(s => s.trim().toLowerCase());
function spellMatches(filter, spell) {
  const f = filter || {}, l = spell.level_int;
  if (f.any) return f.any.some(x => spellMatches(x, spell));
  if ((f.schools && !f.schools.includes(spell.school)) || (f.ritual && spell.ritual !== 'yes') || (f.action && !/^(1 )?action/i.test(spell.casting_time || ''))) return false;
  return (!f.names || f.names.includes(spell.name)) && (!f.levels || f.levels.includes(l)) && (!f.school || _sbLc(spell.school) === _sbLc(f.school))
    && (!f.src || spell.src === f.src) && (!f.classes || f.classes.some(c => _sbLists(spell).includes(c.toLowerCase())));
}
// Is the spell on this class's list, counting what the subclass adds?
function onSpellList(ch, e, spell) {
  if (!e.prog || !spell) return false;
  const list = SPELLCASTING_DATA.classes[e.cls] ? e.cls : 'Wizard'; // Eldritch Knights and Arcane Tricksters
  if (_sbLists(spell).includes(list.toLowerCase())) return true;
  return _sbSources(ch, e).concat(_sbTraits(ch)).some(({ data }) => (data.expanded || []).some(x => (x.l === undefined || x.l <= e.level)
    && (x.n ? x.n === spell.name : spellMatches(x.all, spell))));
}
const _sbCanChoose = (ch, e, spell) => spell.level_int === 0 ? !!e.prog.cantrips : spell.level_int <= maxSpellLevel(ch, e);

// Why a spell can be added now, later, or isn't for this character
function spellReason(ch, spell) {
  const casters = _sbClasses(ch).filter(e => e.prog), on = casters.filter(e => onSpellList(ch, e, spell)), now = on.filter(e => _sbCanChoose(ch, e, spell));
  if (now.length) return { group: 'add', classes: now.map(e => e.cls), text: '' };
  const when = on.map(e => { for (let l = e.level + 1; l <= 20; l++) if (_sbCanChoose(ch, { ...e, level: l }, spell)) return `${e.cls} level ${l}`; return null; }).filter(Boolean);
  if (when.length) return { group: 'later', classes: on.map(e => e.cls), text: `Unlocks at ${when.join(' or ')}` };
  return { group: 'other', classes: casters.map(e => e.cls), text: spell.dnd_class ? `Only for ${spell.dnd_class}` : 'Not on a class list' };
}

// The whole picture. find(item) returns the spell's rules data for a saved item or a name, or null.
function spellbookView(ch, find) {
  const sp = ch.spells || {}, classes = _sbClasses(ch), casters = classes.filter(e => e.prog), swaps = sp.swaps || {}, entries = [], removed = [], choices = [];
  const resources = ch.resources || [];
  const make = (name, item, more) => {
    const spell = find(item || name) || (item && typeof item === 'object' && item.level_int !== undefined ? item : null);
    const lvl = spell && Number.isInteger(spell.level_int) ? spell.level_int : null;
    return { key: '', id: null, name, level: lvl, cls: 'other', source: '', origin: 'own', prepared: false, castable: false, ritual: false, free: null, uses: null, was: null, choice: false, note: '', ability: null, known: -1, prep: -1, trait: false, at: 0, noSlots: false, mark: null, filter: null, spell, ...more };
  };

  // Free spells, with swaps applied. `hidden` are names whose untagged saved copy is that same free spell
  // (for species and feats only when no class could have chosen it: see `given`)
  const hidden = new Set(), given = new Set(), used = sp.freeUsed || {}, slotLevel = Math.min(5, Math.ceil(_sbCharLevel(ch) / 2));
  for (const g of grantsFor(ch)) {
    const swapped = Object.prototype.hasOwnProperty.call(swaps, g.id) ? swaps[g.id] : undefined;
    const hide = g.trait ? given : hidden;
    if (g.name) hide.add(_sbLc(g.name));
    if (swapped === null && g.name) { removed.push({ id: g.id, name: g.name, source: g.source, cls: g.cls }); continue; }
    const name = typeof swapped === 'string' && swapped ? swapped : g.name;
    if (!name) { choices.push({ id: g.id, source: g.source, cls: g.cls, filter: g.choose }); continue; }
    hide.add(_sbLc(name));
    const e = make(name, null, { id: g.id, key: g.id, cls: g.cls, source: g.source, origin: 'grant', was: g.name && name !== g.name ? g.name : null, choice: !g.name });
    const u = e.was ? null : g.u, tracker = _SB_TRACKER[`${g.cls}|${name}`], res = tracker ? resources.findIndex(r => r && r.name === tracker) : -1;
    if (g.trait) {
      const max = e.level ? _sbFreeMax(ch, g.u) : 0; // a swapped spell keeps the free cast; cantrips need none
      Object.assign(e, { trait: true, ability: g.ability, at: e.was ? 0 : g.at, noSlots: g.noSlots, filter: g.choose || null, uses: e.level && ['will', 'ritual'].includes(g.u) ? g.u : null });
      e.castable = e.level !== null && e.uses !== 'ritual'; e.prepared = e.castable; e.ritual = e.uses === 'ritual';
      if (max) e.free = { res: -1, id: g.id, rest: g.u === 'short' ? 'short' : 'long', max, left: Math.max(0, max - (Number(used[g.id]) || 0)) };
      if (g.mark && e.level && e.level <= slotLevel) e.mark = { level: slotLevel, left: used[_SB_MARK_SLOT] ? 0 : 1 };
      entries.push(e); continue;
    }
    e.castable = e.level !== null && u !== 'ritual'; e.prepared = e.castable; e.ritual = u === 'ritual'; e.uses = u;
    if (res >= 0) e.free = { res, left: Number(resources[res].current) || 0 };
    entries.push(e);
  }

  // Saved spells: join each known spell with its prepared copy
  const known = (sp.known || []).map((item, i) => ({ item, i })).filter(x => _sbName(x.item));
  const prep = (sp.prepared || []).map((item, i) => ({ item, i })).filter(x => _sbName(x.item));
  const featId = it => (it && typeof it === 'object' && it._fromFeat ? String(it._sfId || it._miId || it._fromFeat) : '');
  const tag = it => featId(it) ? 'feat:' + featId(it) : (it && typeof it === 'object' && it._cls) || '';
  const rows = known.map(k => ({ name: _sbName(k.item), tag: tag(k.item), item: k.item, known: k.i, prep: -1 }));
  for (const p of prep) {
    const n = _sbLc(_sbName(p.item)), t = tag(p.item), same = rows.filter(r => _sbLc(r.name) === n && r.prep < 0);
    const row = same.find(r => r.tag === t) || (t ? same.find(r => !r.tag) : same.find(r => !r.tag.startsWith('feat:')) || same[0]);
    if (row) { row.prep = p.i; if (t && !row.tag) row.tag = t; } else rows.push({ name: _sbName(p.item), tag: t, item: p.item, known: -1, prep: p.i });
  }
  // Names a different land or patron would give: kept, but not held against the limit
  const elsewhere = new Set();
  for (const e of classes) { const s = grantSub(e.cls, e.subclass, ch.edition); if (s && s.variants) Object.values(s.variants).forEach(v => v.spells.forEach(x => elsewhere.add(_sbLc(x.n)))); }

  const seen = new Set(), feats = [];
  for (const r of rows) {
    if (!r.tag && hidden.has(_sbLc(r.name))) continue;
    if (!r.tag && given.has(_sbLc(r.name))) { const s = find(r.item); if (!s || !casters.some(c => onSpellList(ch, c, s))) continue; }
    const e = make(r.name, r.item, { known: r.known, prep: r.prep });
    if (r.tag.startsWith('feat:')) {
      const id = r.tag.slice(5), res = resources.findIndex(x => x && (x._sfId === id || x._miId === id) && _sbLc(x.name).endsWith(': ' + _sbLc(r.name)));
      Object.assign(e, { key: `feat|${id}|${r.name}`, cls: 'feat', source: String(r.item._fromFeat), origin: 'feat', prepared: e.level !== null, castable: e.level !== null, ability: r.item._sfAbility || r.item._miAbility || null });
      if (res >= 0) { e.free = { res, left: Number(resources[res].current) || 0 }; feats.push(res); }
    } else {
      const spell = e.spell, lists = spell && e.level !== null ? casters.filter(c => onSpellList(ch, c, spell)) : [];
      const c = r.tag ? casters.find(x => x.cls === r.tag) : lists.find(x => _sbCanChoose(ch, x, spell)) || lists[0] || casters[0];
      if (!c) { if (r.tag) e.note = `You no longer have ${classes.some(x => x.cls === r.tag) ? r.tag + ' spells' : 'levels in ' + r.tag}`; }
      else e.cls = c.cls;
      const kind = spellKind(c);
      e.prepared = e.level === 0 || kind === 'known' || r.prep >= 0;
      if (c && e.level !== null) {
        const max = maxSpellLevel(ch, c);
        if (c.prog.caster === 'pact' && e.level > 5 && e.level <= max) {
          e.origin = 'arcanum'; e.source = 'Mystic Arcanum'; e.prepared = true;
          const res = resources.findIndex(x => x && x.name === `Mystic Arcanum (${e.level}th)`);
          if (res >= 0) e.free = { res, left: Number(resources[res].current) || 0 };
        } else if (e.level > max) e.note = `Above ${c.cls} ${c.level}`;
        if (!r.tag && !lists.length && elsewhere.has(_sbLc(r.name))) { e.note = 'From another choice of ' + (classes.find(x => (grantSub(x.cls, x.subclass, ch.edition) || {}).variants) || {}).subclass; e.origin = 'left'; }
      }
      e.castable = e.level !== null && e.prepared;
      e.ritual = !e.castable && kind === 'book' && !!spell && spell.ritual === 'yes';
      if (e.level === null) e.note = 'Not in the spell list';
      e.key = `own|${e.cls}|${r.name}`;
    }
    if (seen.has(e.key)) continue; // an exact double
    seen.add(e.key); entries.push(e);
  }
  // A feat whose spell was already known never got its own copy, only the tracker for its free cast
  resources.forEach((r, i) => {
    const id = r && (r._sfId || r._miId), name = id && String(r.name).split(': ').slice(1).join(': ');
    if (!name || feats.includes(i)) return;
    const e = make(name, null, { key: `feat|${id}|${name}`, cls: 'feat', source: String(r._fromFeat || r.name.split(': ')[0]), origin: 'feat', free: { res: i, left: Number(r.current) || 0 } });
    const f = (ch.featuresList || []).map(x => x && (x._sf || x._mi)).find(x => x && x.id === id);
    e.castable = e.prepared = e.level !== null; e.ability = (f && f.ability) || null;
    entries.push(e);
  });

  const sections = classes.filter(e => e.prog || grantSub(e.cls, e.subclass, ch.edition)).map(e => {
    const kind = spellKind(e), mine = entries.filter(x => x.cls === e.cls && x.origin === 'own'), alone = _sbAlone(ch, e);
    const sub = grantSub(e.cls, e.subclass, ch.edition), open = choices.filter(c => c.cls === e.cls);
    const extra = _sbSources(ch, e).flatMap(s => s.data.choose || []).filter(c => c.l <= e.level && _sbIsBookChoice(e, c)).reduce((n, c) => n + c.count, 0);
    const counts = { cantrips: mine.filter(x => x.level === 0).length, known: mine.filter(x => x.level > 0).length, prepared: mine.filter(x => x.level > 0 && x.prepared).length,
      arcanum: entries.filter(x => x.cls === e.cls && x.origin === 'arcanum').length };
    const sum = l => l.length ? l.reduce((n, x) => n + x.limit, 0) : null;
    const limits = { cantrips: e.prog && e.prog.cantrips ? e.prog.cantrips[e.level - 1] || 0 : null,
      prepared: e.prog ? sum(preparedLimits(alone)) : null, known: kind === 'book' ? bookGuide(e.level) + extra : kind === 'known' ? sum(knownLimits(alone)) : null,
      arcanum: e.prog && e.prog.caster === 'pact' && e.level > 10 ? maxSpellLevel(ch, e) - 5 : null };
    const short = k => Math.max(0, (limits[k] || 0) - counts[k]);
    return { cls: e.cls, subclass: e.subclass, level: e.level, kind, max: maxSpellLevel(ch, e), ability: e.prog ? e.prog.ability : null, counts, limits,
      left: short('cantrips') + short(limits.known !== null ? 'known' : 'prepared') + short('arcanum') + open.length, choices: open,
      removed: removed.filter(x => x.cls === e.cls).map(({ id, name, source }) => ({ id, name, source })),
      variant: sub && sub.variants ? { sub: e.subclass, options: Object.keys(sub.variants), picked: Object.prototype.hasOwnProperty.call(sub.variants, (ch.terrainPicks || {})[e.subclass]) ? ch.terrainPicks[e.subclass] : null } : null };
  });
  const traits = _sbTraits(ch);
  for (const cls of ['species', 'feat']) {
    const mine = traits.filter(t => t.cls === cls), open = choices.filter(c => c.cls === cls); if (!mine.length) continue;
    const none = { cantrips: null, prepared: null, known: null, arcanum: null }, variants = mine.filter(t => t.base.variants).map(t => ({ sub: t.source, options: Object.keys(t.base.variants), picked: t.picked, kind: t.base.kind, optional: !!t.base.optional }));
    sections.push({ cls, subclass: '', level: _sbCharLevel(ch), kind: null, trait: true, max: 0, ability: null, counts: { cantrips: 0, known: 0, prepared: 0, arcanum: 0 }, limits: none,
      left: open.length + variants.filter(v => !v.picked && !v.optional).length, choices: open, removed: removed.filter(x => x.cls === cls).map(({ id, name, source }) => ({ id, name, source })), variant: null, variants,
      abilities: mine.filter(t => t.data.ability === 'choose' && !t.data.abilityFrom).map(t => ({ source: t.source, value: _sbTraitAbility(ch, t) })) });
  }
  return { entries, sections };
}
// ── Changes ── each takes an entry from a fresh spellbookView(ch, find)
// Saved copies stay small (rules text comes from the spell list); custom spells are saved whole
function _sbSmall(spell, cls) {
  if (spell._custom) return { ...spell, _cls: cls };
  const out = { name: spell.name, level_int: spell.level_int };
  for (const k of ['school', 'casting_time', 'range', 'components', 'concentration', 'ritual', 'dnd_class']) out[k] = spell[k] || '';
  return { ...out, _cls: cls };
}
function _sbStore(ch) {
  ch.spells = ch.spells || {}; ch.spells.known = ch.spells.known || []; ch.spells.prepared = ch.spells.prepared || [];
  return ch.spells;
}
function addSpell(ch, spell, cls, find) {
  const sp = _sbStore(ch);
  if (spellbookView(ch, x => find(x) || (_sbName(x) === spell.name ? spell : null)).entries.some(e => e.cls === cls && e.name === spell.name && e.origin !== 'grant' && e.origin !== 'feat')) return;
  const kind = spellKind(_sbClasses(ch).find(e => e.cls === cls)), item = _sbSmall(spell, cls === 'other' ? '' : cls);
  sp.known.push(item);
  if (spell.level_int > 0 && kind !== 'known' && kind !== 'book') sp.prepared.push({ ...item });
}
function setSwap(ch, id, name) {
  const swaps = { ...(_sbStore(ch).swaps || {}) };
  if (name === undefined) delete swaps[id]; else swaps[id] = name;
  if (Object.keys(swaps).length) ch.spells.swaps = swaps; else delete ch.spells.swaps;
}
// Free casts: older feats and Mystic Arcanum have a tracker on the sheet, species and newer feats a count of their own
function useFree(ch, entry, by = 1) {
  const f = entry.free; if (!f) return;
  if (f.res >= 0) { ch.resources[f.res].current = Math.max(0, f.left - by); return; }
  const sp = _sbStore(ch), n = Math.max(0, Math.min(f.max, f.max - f.left + by)), next = { ...(sp.freeUsed || {}) };
  if (n) next[f.id] = n; else delete next[f.id];
  sp.freeUsed = next;
}
function useMark(ch) { const sp = _sbStore(ch); sp.freeUsed = { ...(sp.freeUsed || {}), [_SB_MARK_SLOT]: 1 }; }
function restFree(ch, rest) {
  const sp = ch.spells; if (!sp || !sp.freeUsed) return;
  if (rest === 'long') { delete sp.freeUsed; return; }
  const next = { ...sp.freeUsed }; delete next[_SB_MARK_SLOT];
  for (const g of grantsFor(ch)) if (g.u === 'short') delete next[g.id];
  sp.freeUsed = next;
}
function removeSpell(ch, entry) {
  if (entry.origin === 'grant') { setSwap(ch, entry.id, entry.choice ? undefined : null); return; }
  const sp = _sbStore(ch);
  if (entry.known >= 0) sp.known.splice(entry.known, 1);
  if (entry.prep >= 0) sp.prepared.splice(entry.prep, 1);
  if (entry.origin === 'feat' && entry.free) ch.resources.splice(entry.free.res, 1);
}
function setPrepared(ch, entry, on) {
  const sp = _sbStore(ch);
  if (!on && entry.prep >= 0) sp.prepared.splice(entry.prep, 1);
  if (on && entry.prep < 0) {
    const item = sp.known[entry.known];
    sp.prepared.push(item && typeof item === 'object' ? { ...item } : _sbSmall(entry.spell || { name: entry.name }, entry.cls === 'other' ? '' : entry.cls));
  }
}
function moveSpell(ch, entry, cls) {
  const sp = _sbStore(ch);
  for (const [list, i] of [[sp.known, entry.known], [sp.prepared, entry.prep]]) {
    if (i >= 0) list[i] = typeof list[i] === 'object' ? { ...list[i], _cls: cls } : _sbSmall(entry.spell || { name: entry.name }, cls);
  }
}
// Leaving a subclass: its free spells that were once added by hand go too; spells chosen for a class stay
function dropFreeCopies(ch, cls, subclass) {
  const sub = grantSub(cls, subclass, ch.edition), sp = _sbStore(ch); if (!sub) return;
  const names = new Set([sub, ...Object.values(sub.variants || {})].flatMap(s => s.spells.map(x => _sbLc(x.n))));
  const keep = it => (it && typeof it === 'object' && (it._cls || it._fromFeat)) || !names.has(_sbLc(_sbName(it)));
  sp.known = sp.known.filter(keep); sp.prepared = sp.prepared.filter(keep);
}

// Slot totals: the rules plus the GM's or player's own changes
function slotTotals(ch) {
  const base = spellSlotMaxes(ch), sp = ch.spells || {}, extra = sp.slotExtra || {}, clamp = n => Math.max(0, Math.min(9, n));
  const slots = {}; let changed = false;
  for (let l = 1; l <= 9; l++) { slots[l] = clamp(base.slots[l] + (parseInt(extra[l]) || 0)); if (slots[l] !== base.slots[l]) changed = true; }
  const pact = base.hasPact ? clamp(base.pactSlots + (parseInt(sp.pactExtra) || 0)) : 0;
  return { slots, pact, pactLevel: base.pactLevel, hasPact: base.hasPact, changed: changed || (base.hasPact && pact !== base.pactSlots) };
}
// Store the new totals. Slots gained arrive ready to use; slots lost come off what's left.
function applySlotTotals(ch) {
  const t = slotTotals(ch), sp = _sbStore(ch); sp.slots = sp.slots || {}; sp.slotsMax = sp.slotsMax || {};
  const fit = (cur, was, now) => Math.max(0, Math.min(now, (cur || 0) + Math.max(0, now - (was || 0))));
  for (let l = 1; l <= 9; l++) { sp.slots[l] = fit(sp.slots[l], sp.slotsMax[l], t.slots[l]); sp.slotsMax[l] = t.slots[l]; }
  sp.pactSlots = fit(sp.pactSlots, sp.pactSlotsMax, t.pact); sp.pactSlotsMax = t.pact; sp.pactSlotLevel = t.hasPact ? t.pactLevel : 0;
}
function adjustSlots(ch, level, by) {
  captureSlotExtra(ch);
  const base = spellSlotMaxes(ch), t = slotTotals(ch), sp = ch.spells, to = n => Math.max(0, Math.min(9, n + by));
  if (level === 'pact') { const x = to(t.pact) - base.pactSlots; if (x) sp.pactExtra = x; else delete sp.pactExtra; }
  else { const x = to(t.slots[level]) - base.slots[level], next = { ...(sp.slotExtra || {}) }; if (x) next[level] = x; else delete next[level]; sp.slotExtra = next; }
  applySlotTotals(ch);
}
function normalSlots(ch) { const sp = _sbStore(ch); sp.slotExtra = {}; delete sp.pactExtra; applySlotTotals(ch); }
// Slots added by hand before these fields existed: remember them once, before the class changes
function captureSlotExtra(ch) {
  const sp = _sbStore(ch); if (sp.slotExtra) return;
  const base = spellSlotMaxes(ch), extra = {};
  for (let l = 1; l <= 9; l++) { const x = ((sp.slotsMax || {})[l] || 0) - base.slots[l]; if (x > 0) extra[l] = x; }
  sp.slotExtra = extra;
  if (base.hasPact && sp.pactExtra === undefined && (sp.pactSlotsMax || 0) > base.pactSlots) sp.pactExtra = sp.pactSlotsMax - base.pactSlots;
}
if (typeof module !== 'undefined') {
  module.exports = { spellKind, maxSpellLevel, bookGuide, grantSub, grantsFor, spellMatches, onSpellList, spellReason, spellbookView,
    addSpell, removeSpell, useFree, useMark, restFree, setPrepared, moveSpell, setSwap, dropFreeCopies, slotTotals, applySlotTotals, adjustSlots, normalSlots, captureSlotExtra };
}
