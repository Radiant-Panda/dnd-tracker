// ── Attack Rules ─────────────────────────────────────────────────────────────
// Pure logic (no DOM) for attack rows that keep up with the character: weapon attack bonus and
// damage from proficiency and ability scores, Monk martial arts, and cantrip damage by level.

const _AR_WEAPON_TYPES = ['melee-str', 'melee-finesse', 'ranged-dex'];
const _AR_SAVES = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };

function _arMod(score) { return Math.floor(((parseInt(score) || 10) - 10) / 2); }
function _arPB(level) { return Math.ceil((parseInt(level) || 1) / 4) + 1; }
function _arSigned(n) { return (n >= 0 ? '+' : '') + n; }

// Martial Arts die by Monk level: 2024 d6/d8/d10/d12, 2014 d4/d6/d8/d10 (levels 1/5/11/17)
function _arMartialSides(monkLevel, edition) {
  const tier = cantripTier(monkLevel);
  return (edition === '2014' ? [4, 6, 8, 10] : [6, 8, 10, 12])[tier];
}

// 2024: simple melee, or martial melee with Light. 2014: shortswords, or simple melee that isn't two-handed or heavy.
function isMonkWeapon(w, edition) {
  if (!w || w.weapon_type === 'ranged-dex') return false;
  const props = (w.properties || []).map(p => String(p).toLowerCase());
  if (edition === '2014') {
    return w.name === 'Shortsword'
      || (w.category === 'simple' && !props.some(p => p.startsWith('two-handed') || p === 'heavy'));
  }
  return w.category === 'simple' || (w.category === 'martial' && props.includes('light'));
}

// atk: { weaponType, dice, dmgType, unarmed }
// ctx: { level, abilities, edition, monkLevel, weapon (WEAPONS_DATA entry or null) }
function weaponStats(atk, ctx) {
  const abs = ctx.abilities || {};
  const str = _arMod(abs.str), dex = _arMod(abs.dex);
  const monk = (ctx.monkLevel || 0) > 0 && (atk.unarmed || isMonkWeapon(ctx.weapon, ctx.edition));
  let m;
  if (atk.weaponType === 'ranged-dex') m = dex;
  else if (atk.weaponType === 'melee-finesse' || monk) m = Math.max(str, dex);
  else m = str;
  const bonus = _arSigned(_arPB(ctx.level) + m);
  const type = atk.dmgType ? ' ' + atk.dmgType : '';

  let dice = atk.dice;
  if (atk.unarmed) {
    if (!monk) return { bonus, damage: Math.max(0, 1 + str) + type };
    dice = '1d' + _arMartialSides(ctx.monkLevel, ctx.edition);
  } else if (monk) {
    const d = String(dice).match(/^1d(\d+)$/);
    const sides = _arMartialSides(ctx.monkLevel, ctx.edition);
    if (d && +d[1] < sides) dice = '1d' + sides;
  }
  if (!dice || dice === '—') return { bonus, damage: '—' };
  if (/^\d+$/.test(dice)) return { bonus, damage: Math.max(0, +dice + m) + type };
  return { bonus, damage: dice + (m ? _arSigned(m) : '') + type };
}

// 0 below level 5, 1 at 5, 2 at 11, 3 at 17
function cantripTier(level) {
  const lv = parseInt(level) || 1;
  return lv >= 17 ? 3 : lv >= 11 ? 2 : lv >= 5 ? 1 : 0;
}

// info: { dice: [4 tiers], type, attack, save, extra: { dice, label }, beams }
// ctx: { level, abilityMod, atkBonus, dcBonus }
function cantripStats(info, ctx) {
  const tier = cantripTier(ctx.level), pb = _arPB(ctx.level), m = ctx.abilityMod || 0;
  const save = info.save ? (_AR_SAVES[info.save] || String(info.save).toUpperCase()) : '';
  const bonus = save ? `DC ${8 + pb + m + (ctx.dcBonus || 0)}` : _arSigned(pb + m + (ctx.atkBonus || 0));
  let damage;
  if (info.beams) damage = `${info.dice[0]} ${info.type}` + (tier ? ` ×${tier + 1} beams` : '');
  else {
    damage = `${info.dice[tier]} ${info.type}`;
    if (info.extra) damage += ` (${info.extra.dice[tier]} ${info.extra.label})`;
  }
  return { bonus, damage, save };
}

// "2d6 slashing" → { dice, dmgType }; anything with its own modifier or extra parts → null
function splitDamage(s) {
  const m = String(s || '').trim().match(/^(\d+(?:d\d+)?)\s+([a-z]+)$/i);
  return m ? { dice: m[1], dmgType: m[2].toLowerCase() } : null;
}

// Rows the weapon picker made before attacks kept up with the character: a weapon type and bare dice.
// Rows already marked auto/manual, and anything typed with its own modifier, are left alone.
function autoWeaponFrom(atk) {
  if (!atk || atk.auto !== undefined || !_AR_WEAPON_TYPES.includes(atk.weaponType)) return null;
  if (atk._unarmed) return { unarmed: true, dmgType: 'bludgeoning' };
  if (String(atk.damage || '').trim() === '—') return { dice: '—', dmgType: '' };
  return splitDamage(atk.damage);
}

// ── Monster actions: what an action rolls, read from the wording the books use ──
const _MA_ABILITIES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const _MA_DAMAGE = /(?:\b\d+\s*\(\s*)?(\d+d\d+(?:\s*[+-]\s*\d+)?)\)?\s+(?:(\w+)\s+)?damage\b|\b(\d+)\s+(\w+)\s+damage\b/gi;

// { hit, save: { ability, dc, half }, damage: [{ parts: [{ dice | flat, type }], afterSave }] }
// Parts of one entry are rolled together; separate entries are separate rolls (two hands, a failed save, one of several rays).
function parseMonsterAction(desc) {
  const text = String(desc || '').replace(/−/g, '-');
  const hit = text.match(/([+-]\d+)\s+to hit/i);
  const saves = [...text.matchAll(/\b(str|dex|con|int|wis|cha)(?:,\w+)* DC (\d+)|DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) sav/gi)];
  const save = !hit && saves.length === 1 ? { ability: _MA_ABILITIES[(saves[0][1] || saves[0][4]).slice(0, 3).toLowerCase()], dc: +(saves[0][2] || saves[0][3]), half: /half (as much )?damage|half as much/i.test(text) } : null;
  const attack = !!hit || /automatic hit/i.test(text), from = attack ? Math.max(0, text.search(/Hit:/i)) : 0, damage = [];
  let end = from;
  for (const m of text.slice(from).matchAll(_MA_DAMAGE)) {
    const at = from + m.index, between = text.slice(end, at);
    if (m[3] && !(attack && (damage.length ? /^\s*plus\s*$/i : /^Hit:\s*$/i).test(between))) continue;   // a bare number only counts as what the attack does
    const part = m[1] ? { dice: m[1].replace(/\s/g, ''), type: (m[2] || '').toLowerCase() } : { flat: +m[3], type: m[4].toLowerCase() };
    if (damage.length && /^,?\s*(plus|and)\s*$/i.test(between)) damage[damage.length - 1].parts.push(part);
    else if (damage.length > 1 && /^[^.]*,\s*plus\s*$/i.test(between)) damage.forEach(g => { if (!g.afterSave) g.parts.push({ ...part }); });
    else damage.push({ parts: [part], ...(attack && /\bDC \d+/.test(text.slice(from, at)) ? { afterSave: true } : {}) });
    end = at + m[0].length;
  }
  const seen = new Set();
  return { hit: hit ? +hit[1] : null, save, damage: damage.filter(g => { const k = JSON.stringify(g); return !seen.has(k) && seen.add(k); }) };
}
// The save that goes with one damage roll of an action, or null. An "escape DC" is not a save.
function actionDamageSave(desc, group) {
  const info = parseMonsterAction(desc); if (info.save) return info.save;
  const text = String(desc || '');
  const saves = [...text.matchAll(/\b(str|dex|con|int|wis|cha)(?:,\w+)* DC (\d+)|DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) sav/gi)];
  if (!saves.length || (info.hit !== null && !group?.afterSave)) return null;
  const half = /half (as much )?damage|half as much/i.test(text), s = saves[0];
  if (saves.length > 1) return { ability: '', dc: 0, half };   // several effects: which save it was is the table's call
  return { ability: _MA_ABILITIES[(s[1] || s[4]).slice(0, 3).toLowerCase()], dc: +(s[2] || s[3]), half };
}
// Damage typed on a character's attack: "1d8+3 slashing + 2d6 fire" → parts, or null when there is nothing to roll
const _AR_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
function attackDamageGroup(damage) {
  const text = String(damage || '').replace(/\([^)]*\)/g, ' ').replace(/×.*$/, ' ').replace(/−/g, '-').toLowerCase();
  const parts = text.split(/,|\bplus\b|\band\b|\+(?=\s*\d*d\d)/).map(chunk => {
    const m = chunk.trim().match(/^(?:(\d*)d(\d+)|(\d+)\b)(.*)$/); if (!m) return null;
    const extra = m[4].match(/([+-])\s*(\d+)/), bonus = extra ? +(extra[1] + extra[2]) : 0;
    const type = _AR_TYPES.find(t => new RegExp(`\\b${t}\\b`).test(m[4])) || '';
    return m[2] ? { dice: `${m[1] || 1}d${m[2]}${bonus ? _arSigned(bonus) : ''}`, type } : { flat: Math.max(0, +m[3] + bonus), type };
  });
  return parts[0] ? { parts: parts.filter(Boolean) } : null;
}
// The books' shorthand ("m,r +5 to hit", "con DC 18") in words
function monsterActionText(desc) {
  return String(desc || '')
    .replace(/^(m|r|m,r|r,m) (?=[+-]\d)/, (_, k) => ({ m: 'Melee', r: 'Ranged' }[k] || 'Melee or ranged') + ' attack: ')
    .replace(/to hit to hit/g, 'to hit').replace(/ ?\[Area of Effect\]/g, '')
    .replace(/\b((?:(?:str|dex|con|int|wis|cha),?)+) DC (?=\d)/g, (_, k) => k.split(',').filter(Boolean).map(a => _MA_ABILITIES[a]).join(' or ') + ' save, DC ')
    .replace(/Half damage\./g, 'Half damage on a success.').replace(/ {2,}/g, ' ').trim();
}
// A critical hit doubles the dice, never the bonus
function rollMonsterDamage(group, crit, die = s => Math.floor(Math.random() * s) + 1) {
  const parts = group.parts.map(p => {
    if (!p.dice) return { type: p.type, rolls: [], bonus: p.flat, total: p.flat };
    const m = p.dice.match(/^(\d+)d(\d+)([+-]\d+)?$/), rolls = Array.from({ length: m[1] * (crit ? 2 : 1) }, () => die(+m[2])), bonus = +(m[3] || 0);
    return { type: p.type, rolls, bonus, total: Math.max(0, rolls.reduce((a, b) => a + b, 0) + bonus) };
  });
  return { parts, total: parts.reduce((a, p) => a + p.total, 0) };
}

if (typeof module !== 'undefined') {
  module.exports = { parseMonsterAction, monsterActionText, rollMonsterDamage, actionDamageSave, attackDamageGroup, isMonkWeapon, weaponStats, cantripTier, cantripStats, splitDamage, autoWeaponFrom };
}
