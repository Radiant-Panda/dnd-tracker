// ── Companion Kind Rules ─────────────────────────────────────────────────────
// Pure logic (no DOM) for what kind of companion someone is: people who level up (Tasha's sidekicks), class and
// spell companions that use a character's numbers, and stat blocks the GM makes. Everything ends up as a creature
// in the shape of data/monsters.json, so combat, rolling and the player view treat it like any other.

const _CK_ABILS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const _CK_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const CK_SECTIONS = ['traits', 'actions', 'bonus_actions', 'reactions', 'legendary_actions'];
const CK_SKILLS = { Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha', History: 'int', Insight: 'wis', Intimidation: 'cha', Investigation: 'int', Medicine: 'wis',
  Nature: 'int', Perception: 'wis', Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex', Stealth: 'dex', Survival: 'wis' };
const CK_SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'];
const _ckMod = s => Math.floor(((Number(s) || 10) - 10) / 2);
const _ckPB = l => Math.ceil(l / 4) + 1;
const _ckSign = n => (n >= 0 ? '+' : '') + n;
const _ckClone = o => JSON.parse(JSON.stringify(o));
const _ckLevel = l => Math.max(1, Math.min(20, parseInt(l) || 1));
const _ckAverage = (count, sides, bonus) => Math.floor(count * (sides + 1) / 2 + bonus);
function _ckNum(v, dflt, min = 0, max = 9999) { const n = parseInt(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : dflt; }

// The same data gives the same text whatever order its keys were stored in
function stableJson(v) {
  if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
// A higher maximum raises current HP by as much; a lower one only caps it
function carryHP(hp, oldMax, newMax) { return Math.max(0, newMax > oldMax ? hp + newMax - oldMax : Math.min(hp, newMax)); }
function partyLevel(chars) {
  return chars.length ? _ckLevel(Math.floor(chars.reduce((t, c) => t + _ckLevel(c.level), 0) / chars.length)) : 1;
}

// ── People who level up ──
// The book: CR 1/2 or lower, and Experts and Spellcasters need a language they can speak
function canBeSidekick(m, role) {
  const cr = typeof m.cr_num === 'number' ? m.cr_num : 99, tongue = String(m.languages || '').trim();
  return cr <= 0.5 && (!role.speaks || (!!tongue && !/^(—|-|none)$/i.test(tongue) && !/^understands|can't speak|^telepathy/i.test(tongue)));
}
// "Perception +5, Stealth +6" → entries; text that isn't a plain bonus is kept as it is
function _ckBonuses(text) {
  return String(text || '').split(/,\s*/).filter(Boolean).map(t => { const m = t.match(/^([A-Za-z ]+?) ([+-]\d+)$/); return m ? { name: m[1], n: +m[2] } : { text: t }; });
}
// Which ability an attack uses: the one whose numbers fit
const _CK_FINESSE = /shortsword|rapier|dagger|scimitar|whip/i;
function _ckAttackAbility(a, base, pb) {
  const hit = a.desc.match(/([+-]\d+) to hit/); if (!hit) return null;
  const fits = k => _ckMod(base[k]) + pb === +hit[1], ranged = /^r /.test(a.desc) || (/range \d/.test(a.desc) && !/reach/.test(a.desc));
  const order = ranged || _CK_FINESSE.test(a.name) ? ['dex', 'str', 'wis', 'int', 'cha'] : ['str', 'dex', 'wis', 'int', 'cha'];
  return order.find(fits) || null;
}
function _ckGrowText(text, { hit = 0, dc = 0, from = 0, damage = 0 }) {
  let first = true;
  return String(text || '').replace(/([+-]\d+) to hit/g, (_, n) => `${_ckSign(+n + hit)} to hit`).replace(/\bDC (\d+)/g, (_, n) => `DC ${+n + dc}`)
    .replace(/\d+ \((\d+)d(\d+)(?: ([+-]) (\d+))?\)(?=[^.]{0,20} damage([^.]{0,30}two hands)?)/gi, (all, n, sides, sign, b, twoHands) => {
      const bonus = b ? (sign === '-' ? -b : +b) : 0, uses = damage && (first || twoHands || /two hands/.test(all)) && bonus === from;
      first = false; if (!uses) return all;
      const now = bonus + damage;
      return `${Math.max(0, _ckAverage(+n, +sides, now))} (${n}d${sides}${now ? ` ${now < 0 ? '-' : '+'} ${Math.abs(now)}` : ''})`;
    });
}
const _ckUses = (table, level) => (table || []).filter(([l]) => l <= level).map(([, n]) => n).pop() || 0;

// kind: { key: 'warrior', base: { monster } | nothing, choices }. Returns the finished creature, what is still
// to choose (todo), what comes next, and for casters their spellcasting.
function resolveSidekick(data, kind, level) {
  const role = Object.prototype.hasOwnProperty.call(data.roles, kind.key) ? data.roles[kind.key] : data.roles.warrior, l = _ckLevel(level);
  const base = (kind.base && kind.base.monster) || data.bases[role.base], m = _ckClone(base), ch = kind.choices || {}, choices = [];
  const basePB = Math.max(2, Math.ceil((Number(base.cr_num) || 0) / 4) + 1), pb = Math.max(basePB, _ckPB(l)), up = pb - basePB;
  const need = (id, at, kindOf, label, pick, options, chosen) => { if (at <= l && pick) choices.push({ id, level: at, kind: kindOf, label, pick, options, chosen, missing: pick - chosen.length }); };
  const oneOf = (v, list) => (list.includes(v) ? v : null);

  // Who they are trained to be
  const martial = role.martial ? oneOf(ch.role, Object.keys(role.martial)) : null;
  if (role.martial) need('role', 1, 'role', 'Attacker or Defender', 1, Object.keys(role.martial), martial ? [martial] : []);
  const save = oneOf(ch.save, role.saves); need('save', 1, 'save', 'Saving throw', 1, role.saves, save ? [save] : []);
  const known = _ckBonuses(base.skills).filter(s => s.name).map(s => s.name);
  const skillPool = (role.skills.from || Object.keys(CK_SKILLS)).filter(s => !known.includes(s)), skillPick = Math.min(role.skills.count, skillPool.length);
  const skills = [...new Set(ch.skills || [])].filter(s => skillPool.includes(s)).slice(0, skillPick);
  need('skills', 1, 'skills', 'Skills', skillPick, skillPool, skills);

  // Ability increases
  for (const at of role.asi) {
    const picks = (ch['asi' + at] || []).filter(a => _CK_ABILS.includes(a)).slice(0, 2);
    need('asi' + at, at, 'asi', `Ability increase (level ${at})`, 2, _CK_ABILS, picks);
    if (at <= l && picks.length === 2) picks.forEach(a => { m[a] = Math.max(m[a], Math.min(20, m[a] + 1)); });
  }
  const mods = Object.fromEntries(_CK_ABILS.map(a => [a, _ckMod(m[a])])), change = Object.fromEntries(_CK_ABILS.map(a => [a, mods[a] - _ckMod(base[a])]));

  // Saves and skills. Anything the creature had keeps its training (doubled stays doubled) at the new proficiency bonus.
  const grown = (n, a) => n + change[a] + Math.max(1, Math.round((n - _ckMod(base[a])) / basePB)) * up;
  const saves = _ckBonuses(base.saving_throws).map(s => { const a = s.name && s.name.slice(0, 3).toLowerCase(); return _CK_ABILS.includes(a) ? { a, n: grown(s.n, a) } : s; });
  const addSave = a => { if (a && !saves.some(s => s.a === a)) saves.push({ a, n: mods[a] + pb }); };
  addSave(save);
  if (role.saves18) {
    const pool = role.saves18.filter(a => !saves.some(s => s.a === a)), late = oneOf(ch.save18, pool);
    need('save18', 18, 'save', 'Another saving throw', Math.min(1, pool.length), pool, late ? [late] : []); if (l >= 18) addSave(late);
  }
  m.saving_throws = saves.sort((x, y) => (x.a ? _CK_ABILS.indexOf(x.a) : 9) - (y.a ? _CK_ABILS.indexOf(y.a) : 9)).map(s => s.text || `${s.a.toUpperCase()} ${_ckSign(s.n)}`).join(', ');
  const list = _ckBonuses(base.skills).map(s => (CK_SKILLS[s.name] ? { name: s.name, n: grown(s.n, CK_SKILLS[s.name]), expert: s.n - _ckMod(base[CK_SKILLS[s.name]]) >= 2 * basePB } : s));
  skills.forEach(s => list.push({ name: s, n: mods[CK_SKILLS[s]] + pb }));
  for (const at of role.expertise || []) {
    const pool = list.filter(s => CK_SKILLS[s.name] && !s.expert).map(s => s.name), picks = [...new Set(ch['expertise' + at] || [])].filter(s => pool.includes(s)).slice(0, 2);
    need('expertise' + at, at, 'expertise', `Expertise${at > 3 ? ' again' : ''}`, 2, pool, picks);
    if (at <= l) picks.forEach(s => { const e = list.find(x => x.name === s); e.n += pb; e.expert = true; });
  }
  m.skills = list.sort((x, y) => String(x.name || '~').localeCompare(String(y.name || '~'))).map(s => s.text || `${s.name} ${_ckSign(s.n)}`).join(', ');
  const perception = list.find(s => s.name === 'Perception'), before = _ckBonuses(base.skills).find(s => s.name === 'Perception');
  m.senses = String(base.senses || '').replace(/(passive perception )(\d+)/i, (_, t, n) => t + (+n + (perception ? perception.n : mods.wis) - (before ? before.n : _ckMod(base.wis))));

  // Attacks and save DCs
  for (const s of CK_SECTIONS) m[s] = (base[s] || []).map(a => {
    const ab = _ckAttackAbility(a, base, basePB), diff = ab ? change[ab] : 0;
    return { ...a, desc: _ckGrowText(a.desc, { hit: up + diff + (martial === 'Attacker' ? 2 : 0), dc: up, from: ab ? _ckMod(base[ab]) : 0, damage: diff }) };
  });

  // Armor and health
  const heavy = /plate|chain mail|splint|ring mail/i.test(base.ac_note || '') && !/breastplate|half plate/i.test(base.ac_note || '');
  const most = typeof base.dexMax === 'number' ? base.dexMax : heavy ? null : /chain shirt|scale|breastplate|half plate|hide/i.test(base.ac_note || '') ? 2 : 99;
  const armor = d => (most === null ? 0 : Math.min(d, most));
  m.ac = (Number(base.ac) || 10) + armor(mods.dex) - armor(_ckMod(base.dex));
  const dice = String(base.hp_formula || '').match(/(\d+)d(\d+)/), sides = dice ? +dice[2] : { Tiny: 4, Small: 6, Large: 10, Huge: 12, Gargantuan: 20 }[base.size] || 8;
  m.hp = (Number(base.hp) || 1) + change.con * (dice ? +dice[1] : 1) + (l - 1) * Math.max(1, sides / 2 + 1 + mods.con);
  m.hp_formula = '';

  // What the class gives
  if (martial) m[martial === 'Defender' ? 'reactions' : 'traits'].push({ name: martial, desc: role.martial[martial] + (martial === 'Attacker' ? ' Already counted.' : '') });
  for (const f of role.features) {
    if (f.level > l) continue;
    const n = _ckUses(f.uses, l), often = !n ? '' : f.rest === 'long' ? ` (${n}/Day)` : n > 1 ? ` (${n} Uses; Recharges after a Short or Long Rest)` : ' (Recharges after a Short or Long Rest)';
    m[f.section].push({ name: f.name + often, desc: f.desc.replace('its level in this class', String(l)) + (f.name === 'Improved Defense' ? ' Already counted.' : '') });
    if (f.name === 'Improved Defense') m.ac += 1;
  }
  let spellcasting = null;
  if (role.cast) {
    const t = data.casterTables, a = role.cast.ability, slots = {}; t.slots[l - 1].forEach((n, i) => { if (n) slots[i + 1] = n; });
    const top = Math.max(...Object.keys(slots).map(Number)), tidy = (arr, ok) => (Array.isArray(arr) ? arr : []).filter((s, i, all) => s && typeof s.n === 'string' && ok(s.l) && all.findIndex(x => x && x.n === s.n) === i);
    const cantrips = tidy(ch.cantrips, x => x === 0).slice(0, t.cantrips[l - 1]), spells = tidy(ch.spells, x => x >= 1 && x <= top).slice(0, t.known[l - 1]);
    need('cantrips', 1, 'cantrips', 'Cantrips', t.cantrips[l - 1], null, cantrips); need('spells', 1, 'spells', 'Spells', t.known[l - 1], null, spells);
    const school = l >= 14 ? oneOf(ch.school, CK_SCHOOLS) : null; need('school', 14, 'school', 'School for Empowered Spells', 1, CK_SCHOOLS, school ? [school] : []);
    spellcasting = { ability: a, mod: mods[a], atk: pb + mods[a], dc: 8 + pb + mods[a], slots, top, cantripsKnown: t.cantrips[l - 1], spellsKnown: t.known[l - 1], cantrips, spells, potent: l >= 6, school, lists: role.cast.lists, level: l };
    CK_SECTIONS.forEach(s => { m[s] = m[s].filter(x => !/^Spellcasting/i.test(x.name)); });
    const names = x => x.map(s => s.n).join(', ');
    m.traits.unshift({ name: 'Spellcasting', desc: `Spells use ${_CK_NAMES[a]} (spell save ${8 + pb + mods[a]}, ${_ckSign(pb + mods[a])} with spell attacks).${cantrips.length ? ` Cantrips: ${names(cantrips)}.` : ''}${spells.length ? ` Spells: ${names(spells)}.` : ''}` });
  }
  const coming = role.features.map(f => ({ level: f.level, name: f.name })).concat(role.asi.map(x => ({ level: x, name: 'an ability increase' })), (role.expertise || []).map(x => ({ level: x, name: 'Expertise' })), role.saves18 ? [{ level: 18, name: 'another saving throw' }] : []);
  const next = coming.filter(f => f.level > l).sort((x, y) => x.level - y.level)[0] || null;
  choices.sort((x, y) => x.level - y.level);
  delete m.dexMax;
  return { monster: m, ac: m.ac, hp: m.hp, level: l, pb, choices, todo: choices.filter(c => c.missing > 0), next, spellcasting, critOn: role.features.some(f => f.name === 'Improved Critical' && f.level <= l) ? 19 : 20 };
}

// ── From a class or spell ──
function _ckTemplates() { return typeof module !== 'undefined' && typeof require !== 'undefined' ? require('./companion-templates-rules.js') : { companionContext, resolveCompanion }; }
// The words for whose numbers a template uses, such as ['Artificer level', 'Intelligence']; empty when it stands alone
function classKindNeeds(t) {
  const text = JSON.stringify([t.acF, t.hpF, t.monster, t.variantData]), formulas = [...text.matchAll(/\{\{\+?([^{}]+)\}\}|"expr":"([^"]+)"|"hitDiceExpr":"([^"]+)"/g)].map(m => m[1] || m[2] || m[3]).join(' ');
  const has = v => new RegExp(`\\b${v}\\b`).test(formulas), out = [];
  if (has('LVL')) out.push(`${(t.grantedBy && t.grantedBy.cls) || 'character'} level`);
  _CK_ABILS.forEach(a => { if (has(a.toUpperCase())) out.push(_CK_NAMES[a]); });
  if (has('PB')) out.push('proficiency bonus');
  if (has('SPELLATK') || has('SPELLDC') || /your spell attack modifier|your spell save DC/i.test(text)) out.push('spell attack and save DC');
  return out;
}
// kind: { variant, spellLevel, hand: { level, mod } }. ch: the character whose numbers it uses, or null for set by hand
function resolveClassKind(t, kind, ch) {
  const R = _ckTemplates(), hand = kind.hand || {}, lvl = _ckLevel(hand.level), score = 10 + 2 * _ckNum(hand.mod, 0, -5, 10), cls = (t.grantedBy && t.grantedBy.cls) || 'Wizard';
  const who = ch || { level: lvl, class: cls, classes: [{ class: cls, level: lvl }], abilities: Object.fromEntries(_CK_ABILS.map(a => [a, score])) };
  const min = (t.grantedBy && t.grantedBy.spellLevel) || 0, oc = { variant: t.variants ? (t.variants.includes(kind.variant) ? kind.variant : t.variants[0]) : null, spellLevel: min ? Math.max(min, _ckNum(kind.spellLevel, min, 1, 9)) : null, overrides: {} };
  const vars = R.companionContext(who, t, oc), r = R.resolveCompanion(t, oc, vars), m = r.monster;
  CK_SECTIONS.forEach(s => { m[s] = (m[s] || []).map(a => ({ ...a, desc: String(a.desc || '').replace(/your spell attack modifier to hit/gi, `${_ckSign(vars.SPELLATK)} to hit`).replace(/your spell save DC/gi, `DC ${vars.SPELLDC}`) })); });
  return { monster: m, ac: m.ac, hp: Math.max(1, m.hp), level: vars.LVL, mod: vars.SPELLATK - vars.PB };
}

// ── Your own stat blocks ──
// The editor's form keeps every entry in order. An attack whose wording the boxes can rebuild exactly gets boxes;
// anything else stays as text, so copying a creature never loses anything.
const _CK_FIELDS = ['name', 'size', 'type', 'alignment', 'cr', 'saving_throws', 'skills', 'resistances', 'immunities', 'vulnerabilities', 'condition_immunities', 'senses', 'languages', 'hp_formula', 'ac_note'];
const CK_DAMAGE_RE = /^\s*(?:(\d*)d(\d+)\s*(?:([+-])\s*(\d+))?|(\d+))\s*$/i;
function blankForm() {
  return { name: '', size: 'Medium', type: 'humanoid', alignment: 'Neutral', cr: '0', ac: 10, hp: 10, speed: 30, moreSpeed: '', str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, saving_throws: '', skills: '',
    resistances: '', immunities: '', vulnerabilities: '', condition_immunities: '', senses: '', languages: '', hp_formula: '', ac_note: '', legendary: 0, entries: [] };
}
function _ckDamageText(d) {
  const m = String(d.dice).match(CK_DAMAGE_RE); if (!m) return '';
  if (m[5]) return `${+m[5]} ${d.type} damage`;
  const n = +(m[1] || 1), b = m[4] ? (m[3] === '-' ? -m[4] : +m[4]) : 0;
  return `${Math.max(0, _ckAverage(n, +m[2], b))} (${n}d${m[2]}${b ? ` ${b < 0 ? '-' : '+'} ${Math.abs(b)}` : ''}) ${d.type} damage`;
}
function _ckAttackText(e) {
  const note = String(e.note || '').trim(), damage = (e.damage || []).map(_ckDamageText).filter(Boolean).join(' plus '), reach = String(e.reach || '').trim().replace(/\.$/, '');
  const end = s => (/[.!?)]$/.test(s) ? s : s + '.');
  const hit = damage ? `Hit: ${damage}${note ? (/^[a-z]/.test(note) ? ', ' : '. ') + end(note) : '.'}` : note ? 'Hit: ' + end(note) : '';
  return `${e.mode ? e.mode + ' ' : ''}${_ckSign(_ckNum(e.hit, 0, -20, 40))} to hit${reach ? ', ' + reach : ''}.${hit ? ' ' + hit : ''}`;
}
const _ckNorm = s => String(s || '').toLowerCase().replace(/to hit to hit/g, 'to hit').replace(/\s+/g, ' ').trim();
function _ckEntry(section, a) {
  const perDay = String(a.name || '').match(/^(.*\S)\s*\((\d+)\/Day\)$/), name = perDay ? perDay[1] : String(a.name || ''), uses = perDay ? +perDay[2] : '', desc = String(a.desc || '');
  if (section === 'actions') {
    const m = desc.replace(/to hit to hit/g, 'to hit').match(/^(?:(m|r|m,r|r,m) )?([+-]\d+) to hit, (.*?)\. Hit: ((?:(?: plus )?\d+(?: \(\d+d\d+(?: [+-] \d+)?\))? [a-z]+ damage)+)(?:(?:, |\. )(.+)|\.)$/is);
    if (m) {
      const damage = [...m[4].matchAll(/(\d+)(?: \((\d+d\d+(?: [+-] \d+)?)\))? ([a-z]+) damage/gi)].map(d => ({ dice: d[2] || d[1], type: d[3].toLowerCase() }));
      const e = { section, kind: 'attack', name, uses, mode: m[1] || '', hit: +m[2], reach: m[3], damage, note: m[5] || '' };
      // "or 9 (1d10 + 4) if used with two hands": a second damage the boxes would forget
      if (_ckNorm(_ckAttackText(e)) === _ckNorm(desc) && !/^or \d/.test(e.note)) return e;
    }
  }
  return { section, kind: 'text', name, uses, desc };
}
function formFromMonster(m) {
  const f = blankForm(); _CK_FIELDS.forEach(k => { f[k] = m[k] === undefined || m[k] === null ? '' : String(m[k]); });
  _CK_ABILS.forEach(a => { f[a] = m[a] === undefined ? 10 : m[a]; }); f.ac = m.ac; f.hp = m.hp;
  const speed = typeof m.speed === 'string' ? m.speed : Object.entries(m.speed || {}).map(([k, v]) => (k === 'walk' ? `${v}` : `${k} ${v}`)).join(', '), walk = speed.match(/^(\d+) ft\.(?:, (.*))?$/);
  f.speed = walk ? +walk[1] : ''; f.moreSpeed = walk ? walk[2] || '' : speed;
  f.legendary = m.legendary_count || 0;
  f.entries = CK_SECTIONS.flatMap(s => (m[s] || []).map(a => _ckEntry(s, a)));
  return f;
}
const _CK_CR = { '1/8': 0.125, '1/4': 0.25, '1/2': 0.5 };
function monsterFromForm(f) {
  const m = {}; _CK_FIELDS.forEach(k => { m[k] = String(f[k] === undefined || f[k] === null ? '' : f[k]).slice(0, 2000); });
  m.name = m.name.trim() || 'Unnamed'; m.source = 'Yours'; m.source_label = 'Yours'; m.xp = 0;
  m.cr = m.cr.trim() || '0'; m.cr_num = _CK_CR[m.cr] ?? (Number.isFinite(Number(m.cr)) ? Number(m.cr) : null);
  m.ac = _ckNum(f.ac, 10); m.hp = Math.max(1, _ckNum(f.hp, 1)); _CK_ABILS.forEach(a => { m[a] = _ckNum(f[a], 10, 1, 99); });
  m.speed = [f.speed === '' || f.speed === undefined || f.speed === null ? '' : `${_ckNum(f.speed, 0)} ft.`, String(f.moreSpeed || '').trim()].filter(Boolean).join(', ');
  m.legendary_count = _ckNum(f.legendary, 0, 0, 10);
  CK_SECTIONS.forEach(s => { m[s] = []; });
  (f.entries || []).forEach(e => {
    if (!CK_SECTIONS.includes(e.section) || !(String(e.name || '').trim() || String(e.desc || '').trim())) return;
    const uses = _ckNum(e.uses, 0, 0, 20);
    m[e.section].push({ name: String(e.name || '').trim() + (uses ? ` (${uses}/Day)` : ''), desc: e.kind === 'attack' ? _ckAttackText(e) : String(e.desc || '') });
  });
  return m;
}
// What stops a form from being saved, in words, or ''
function formError(f) {
  if (!String(f.name || '').trim()) return 'Give it a name first.';
  const attacks = (f.entries || []).filter(e => e.kind === 'attack');
  if (attacks.some(e => !String(e.name || '').trim())) return 'One of the attacks has no name.';
  const bad = attacks.find(e => (e.damage || []).some(d => !CK_DAMAGE_RE.test(d.dice)));
  if (bad) return `The damage for ${bad.name} should look like 1d6 + 2.`;
  if ((f.entries || []).some(e => e.kind !== 'attack' && !String(e.name || '').trim() && String(e.desc || '').trim())) return 'One of the abilities has no name.';
  return '';
}
// Someone's current numbers and stat block, back in the shape of a monster
function monsterFromCard(card) {
  const sb = card.statBlock || {}, list = v => (Array.isArray(v) ? v.join(', ') : String(v || ''));
  const m = { name: card.name || '', source: 'Yours', size: sb.size || 'Medium', type: sb.type || 'humanoid', alignment: sb.alignment || '', cr: sb.challenge_rating === undefined ? '0' : sb.challenge_rating,
    ac: card.ac, ac_note: '', hp: card.maxHP, hp_formula: sb.hit_points_roll || '', speed: sb.speed || '30 ft.', str: sb.strength, dex: sb.dexterity, con: sb.constitution, int: sb.intelligence, wis: sb.wisdom, cha: sb.charisma,
    saving_throws: sb.saving_throws || '', skills: sb.skills || '', resistances: list(sb.damage_resistances), immunities: list(sb.damage_immunities), vulnerabilities: list(sb.damage_vulnerabilities),
    condition_immunities: list(sb.condition_immunities), senses: typeof sb.senses === 'string' ? sb.senses : Object.entries(sb.senses || {}).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', '), languages: sb.languages || '', legendary_count: card.legendaryMax || 0 };
  m.cr_num = _CK_CR[m.cr] ?? (Number.isFinite(Number(m.cr)) ? Number(m.cr) : null);
  CK_SECTIONS.forEach(s => { m[s] = _ckClone(sb[s] || []); });
  return m;
}

if (typeof module !== 'undefined') {
  module.exports = { CK_SECTIONS, CK_SKILLS, CK_SCHOOLS, stableJson, carryHP, partyLevel, canBeSidekick, resolveSidekick, classKindNeeds, resolveClassKind, blankForm, formFromMonster, monsterFromForm, formError, monsterFromCard };
}
