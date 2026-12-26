// Reading what a monster's action rolls, from the wording the books use. Run: node tests/monster-actions.test.js
const { parseMonsterAction, monsterActionText, rollMonsterDamage, actionDamageSave, attackDamageGroup } = require('../attack-rules.js');
let n = 0, bad = 0;
const is = (label, got, want) => { n++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { bad++; console.log(`FAIL ${label}\n  got  ${a}\n  want ${b}`); } };
const dmg = d => parseMonsterAction(d).damage.map(g => g.parts.map(p => `${p.dice || p.flat} ${p.type}`.trim()).join(' + '));

const rend = 'm +11 to hit, reach 10 ft. Hit: 15 (2d8 + 6) Slashing damage plus 7 (2d6) Poison damage.';
is('to hit', parseMonsterAction(rend).hit, 11);
is('both damages of one attack roll together', dmg(rend), ['2d8+6 slashing + 2d6 poison']);
is('flat damage', dmg('m +1 to hit, reach 5 ft. Hit: 1 Slashing damage.'), ['1 slashing']);
is('two hands is a separate choice', dmg('+3 to hit to hit, reach 5 ft., one target. Hit: 2 (1d6 - 1) bludgeoning damage, or 3 (1d8 - 1) bludgeoning damage if used with two hands.'), ['1d6-1 bludgeoning', '1d8-1 bludgeoning']);
is('a plus after the choice belongs to both', dmg('+7 to hit, reach 5 ft. Hit: 7 (1d8 + 3) slashing damage, or 8 (1d10 + 3) slashing damage if used with two hands, plus 7 (2d6) fire damage.'), ['1d8+3 slashing + 2d6 fire', '1d10+3 slashing + 2d6 fire']);
is('damage of a chosen type', dmg('m +7 to hit, reach 5 ft. Hit: 25 (6d6 + 4) damage of a type chosen by the cultist: Acid, Cold, Fire, Lightning, or Thunder.'), ['6d6+4']);
const bite = 'm +5 to hit, reach 5 ft. Hit: 5 (1d4 + 3) piercing damage, and the target must make a DC 11 Constitution saving throw, taking 9 (2d8) poison damage on a failed save.';
is('damage behind a save is its own roll', dmg(bite), ['1d4+3 piercing', '2d8 poison']);
is('and a critical does not double it', parseMonsterAction(bite).damage.map(g => !!g.afterSave), [false, true]);
const breath = 'con DC 18, each creature in a 60-foot Cone [Area of Effect].  56 (16d6) Poison damage.  Half damage.';
is('breath: save', parseMonsterAction(breath).save, { ability: 'Constitution', dc: 18, half: true });
is('breath: no attack roll', parseMonsterAction(breath).hit, null);
is('breath: dice', dmg(breath), ['16d6 poison']);
is('older wording of a save', parseMonsterAction('Each creature in the area must make a DC 16 Constitution saving throw. On a failed save, a creature takes 36 (8d8) force damage. On a successful save, a creature takes half as much damage.').save, { ability: 'Constitution', dc: 16, half: true });
is('two damages on one save', dmg('dex DC 18, each creature.  35 (10d6) Fire damage plus 35 (10d6) Necrotic damage.  Half damage.'), ['10d6 fire + 10d6 necrotic']);
is('several rays: no single save, each its own roll', (r => [r.save, r.damage.length])(parseMonsterAction('One of these rays: wis DC 16.  13 (3d8) Psychic damage. Another: con DC 16.  35 (10d6) Fire damage.')), [null, 2]);
is('plain text rolls nothing', parseMonsterAction('The dragon makes three Rend attacks.'), { hit: null, save: null, damage: [] });
is('empty text is fine', parseMonsterAction(undefined), { hit: null, save: null, damage: [] });

is('readable attack', monsterActionText(rend), 'Melee attack: +11 to hit, reach 10 ft. Hit: 15 (2d8 + 6) Slashing damage plus 7 (2d6) Poison damage.');
is('readable melee or ranged', monsterActionText('m,r +5 to hit to hit, reach 5 ft.'), 'Melee or ranged attack: +5 to hit, reach 5 ft.');
is('readable save', monsterActionText(breath), 'Constitution save, DC 18, each creature in a 60-foot Cone. 56 (16d6) Poison damage. Half damage on a success.');

const high = s => s;   // every die shows its highest side
const g = parseMonsterAction(rend).damage[0];
is('roll', (r => [r.total, r.parts.map(p => p.total)])(rollMonsterDamage(g, false, high)), [34, [22, 12]]);
is('a critical doubles the dice, not the bonus', rollMonsterDamage(g, true, high).total, 62);
is('flat damage does not change on a critical', rollMonsterDamage({ parts: [{ flat: 1, type: 'slashing' }] }, true, high).total, 1);
is('never below zero', rollMonsterDamage({ parts: [{ dice: '1d4-3', type: '' }] }, false, () => 1).total, 0);

// The save that goes with one damage roll
const saveOf = (d, i = 0) => actionDamageSave(d, parseMonsterAction(d).damage[i]);
is('save: a breath halves', saveOf(breath), { ability: 'Constitution', dc: 18, half: true });
is('save: none when a success avoids it', saveOf('dex DC 16, one creature within 120 feet.  27 (6d8) Fire damage, and the target is slowed.'), { ability: 'Dexterity', dc: 16, half: false });
is('save: the bite itself has none', saveOf(bite), null);
is('save: the poison behind the bite does', saveOf(bite, 1), { ability: 'Constitution', dc: 11, half: false });
is('save: half after a hit', saveOf('+8 to hit, reach 5 ft. Hit: 12 (2d8 + 3) piercing damage, and the target must make a DC 15 Constitution saving throw, taking 31 (7d8) poison damage on a failed save, or half as much damage on a successful one.', 1), { ability: 'Constitution', dc: 15, half: true });
is('save: an escape DC is not a save', saveOf('+7 to hit, reach 10 ft. Hit: 9 (1d10 + 4) bludgeoning damage. The target is grappled (escape DC 15). Until this grapple ends, the target takes 7 (2d6) acid damage at the start of each of its turns.', 1), null);

// Damage typed on a character's attack
const typed = s => { const x = attackDamageGroup(s); return x && x.parts.map(p => `${p.dice || p.flat} ${p.type}`.trim()).join(' | '); };
is('attack: plain', typed('1d8+3 slashing'), '1d8+3 slashing');
is('attack: spaces and a real minus', typed('1d6 \u2212 1 Bludgeoning'), '1d6-1 bludgeoning');
is('attack: every part', typed('1d8 + 3 slashing + 2d6 fire'), '1d8+3 slashing | 2d6 fire');
is('attack: plus and and', typed('d10 piercing plus 1d4 cold damage and 2 acid'), '1d10 piercing | 1d4 cold | 2 acid');
is('attack: flat', typed('5 bludgeoning'), '5 bludgeoning');
is('attack: one beam, not all', typed('1d10 force ×3 beams'), '1d10 force');
is('attack: the either-or note is left out', typed('1d8 necrotic (1d12 if hurt)'), '1d8 necrotic');
is('attack: no type', typed('2d6'), '2d6');
is('attack: a described type', typed('1d8 magical slashing'), '1d8 slashing');
is('attack: nothing to roll', [typed('—'), typed(''), typed('see notes')], [null, null, null]);

const all = Object.values(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../data/monsters.json'), 'utf8'))).flat();
const acts = all.flatMap(m => ['actions', 'bonus_actions', 'reactions', 'legendary_actions'].flatMap(t => (m[t] || []).map(a => a.desc || '')));
const missed = acts.filter(d => /Hit:\s*\d+ (\([^)]*\) )?\w+ damage/i.test(d) && !parseMonsterAction(d).damage.length);
is('every book attack with printed damage can be rolled', missed.slice(0, 3), []);
is('no shorthand left in the text', acts.map(monsterActionText).filter(d => /^[mr](,[mr])? [+-]\d|\b(str|dex|con|int|wis|cha) DC \d|to hit to hit|\[Area/.test(d)).slice(0, 3), []);
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
