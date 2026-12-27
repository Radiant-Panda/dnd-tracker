// Spells that species and feats give for free. Written by hand from the rules text (the structured
// 5etools data leaves out several rest limits). Checked by tests/trait-spells.test.js.
//
// TRAIT_SPELLS = { species: { 'Elf|2024': Sub }, feats: { 'Cartomancer': Sub } }
// Sub = the shape in data/granted_spells.js, plus:
//   ability: a fixed ability, or 'choose' (INT, WIS or CHA)
//   spells[].u / choose[].u: 'long' | 'short' (one free cast per rest), 'pb' (proficiency bonus per long
//     rest), 'will' (any time), 'ritual'; none means cantrip or slots only
//   spells[].at: the level the free cast counts as;  noSlots: can't be cast with spell slots
//   variants: { name: Sub } replaces this Sub's own spells;  optional: fine to leave the variant unpicked
//   kind: what the variant is called
const TRAIT_SPELLS = (() => {
  // '3 Hellish Rebuke (long@2)' → { l: 3, n: 'Hellish Rebuke', u: 'long', at: 2 }
  const list = text => text.split(', ').filter(Boolean).map(t => {
    const [, l, n, u, at] = t.match(/^(\d+) (.+?)(?: \((\w+)(?:@(\d))?\))?$/);
    return { l: +l, n, ...(u ? { u } : {}), ...(at ? { at: +at } : {}) };
  });
  const sub = (ability, text, more = {}) => ({ ability, spells: list(text), ...more });
  const old = (ability, text, more = {}) => sub(ability, text, { noSlots: true, ...more }); // 2014: only through the trait
  const pick = (filter, u, l = 1, count = 1) => ({ l, count, filter, ...(u ? { u } : {}) });
  const cantrip = (...classes) => pick({ levels: [0], classes });
  const extra = text => ({ expanded: text.split('; ').flatMap((names, i) => names.split(', ').map(n => ({ sl: i + 1, n }))) });
  const none = { spells: [] };

  const MARK = {
    Detection: 'Detect Evil and Good, Identify; Detect Thoughts, Find Traps; Clairvoyance, Nondetection; Arcane Eye, Divination; Legend Lore',
    Finding: 'Faerie Fire, Longstrider; Locate Animals or Plants, Mind Spike; Clairvoyance, Speak with Plants; Divination, Locate Creature; Commune with Nature',
    Handling: 'Command, Find Familiar; Beast Sense, Calm Emotions; Beacon of Hope, Conjure Animals; Aura of Life, Dominate Beast; Awaken',
    Healing: 'False Life, Healing Word; Arcane Vigor, Prayer of Healing; Aura of Vitality, Mass Healing Word; Aura of Life, Aura of Purity; Greater Restoration',
    Hospitality: "Goodberry, Sleep; Aid, Enhance Ability; Create Food and Water, Leomund's Tiny Hut; Aura of Purity, Mordenkainen's Private Sanctum; Hallow",
    Making: "Identify, Tenser's Floating Disk; Continual Flame, Spiritual Weapon; Conjure Barrage, Elemental Weapon; Fabricate, Stone Shape; Creation",
    Passage: 'Expeditious Retreat, Jump; Find Steed, Pass without Trace; Blink, Phantom Steed; Dimension Door, Freedom of Movement; Teleportation Circle',
    Scribing: 'Command, Illusory Script; Animal Messenger, Silence; Sending, Tongues; Arcane Eye, Confusion; Dream',
    Sentinel: "Compelled Duel, Shield of Faith; Warding Bond, Zone of Truth; Counterspell, Protection from Energy; Death Ward, Guardian of Faith; Bigby's Hand",
    Shadow: 'Disguise Self, Silent Image; Darkness, Pass without Trace; Clairvoyance, Major Image; Greater Invisibility, Hallucinatory Terrain; Mislead',
    Storm: 'Feather Fall, Fog Cloud; Levitate, Shatter; Sleet Storm, Wind Wall; Conjure Minor Elementals, Control Water; Conjure Elemental',
    Warding: "Armor of Agathys, Sanctuary; Knock, Nystul's Magic Aura; Glyph of Warding, Magic Circle; Leomund's Secret Chest, Mordenkainen's Faithful Hound; Antilife Shell",
  };
  // Eberron: Rising from the Last War, where a mark is a subrace
  const OLD_MARK = {
    Detection: ['wis', '1 Detect Magic (long), 1 Detect Poison and Disease (long), 3 See Invisibility (long)', 'Detect Evil and Good, Detect Poison and Disease; Detect Thoughts, Find Traps; Clairvoyance, Nondetection; Arcane Eye, Divination; Legend Lore'],
    Finding: ['wis', "1 Hunter's Mark (long), 3 Locate Object (long)", 'Faerie Fire, Longstrider; Locate Animals or Plants, Locate Object; Clairvoyance, Speak with Plants; Divination, Locate Creature; Commune with Nature'],
    Handling: ['wis', '1 Animal Friendship (short), 1 Speak with Animals (short)', 'Animal Friendship, Speak with Animals; Beast Sense, Calm Emotions; Beacon of Hope, Conjure Animals; Aura of Life, Dominate Beast; Awaken'],
    Healing: ['wis', '1 Cure Wounds (long), 3 Lesser Restoration (long)', 'Cure Wounds, Healing Word; Lesser Restoration, Prayer of Healing; Aura of Vitality, Mass Healing Word; Aura of Purity, Aura of Life; Greater Restoration'],
    Hospitality: ['cha', '1 Prestidigitation, 1 Purify Food and Drink (long), 1 Unseen Servant (long)', "Goodberry, Sleep; Aid, Calm Emotions; Create Food and Water, Leomund's Tiny Hut; Aura of Purity, Mordenkainen's Private Sanctum; Hallow"],
    Making: ['int', '1 Mending, 1 Magic Weapon (long)', "Identify, Tenser's Floating Disk; Continual Flame, Magic Weapon; Conjure Barrage, Elemental Weapon; Fabricate, Stone Shape; Creation"],
    Passage: ['dex', '1 Misty Step (long)', 'Expeditious Retreat, Jump; Misty Step, Pass without Trace; Blink, Phantom Steed; Dimension Door, Freedom of Movement; Teleportation Circle'],
    Scribing: ['int', '1 Message, 1 Comprehend Languages (short), 3 Magic Mouth (long)', 'Comprehend Languages, Illusory Script; Animal Messenger, Silence; Sending, Tongues; Arcane Eye, Confusion; Dream'],
    Sentinel: ['wis', '1 Shield (long)', "Compelled Duel, Shield of Faith; Warding Bond, Zone of Truth; Counterspell, Protection from Energy; Death Ward, Guardian of Faith; Bigby's Hand"],
    Shadow: ['cha', '1 Minor Illusion, 3 Invisibility (long)', 'Disguise Self, Silent Image; Darkness, Pass without Trace; Clairvoyance, Major Image; Greater Invisibility, Hallucinatory Terrain; Mislead'],
    Storm: ['cha', '1 Gust, 3 Gust of Wind (long)', 'Feather Fall, Fog Cloud; Gust of Wind, Levitate; Sleet Storm, Wind Wall; Conjure Minor Elementals, Control Water; Conjure Elemental'],
    Warding: ['int', '1 Alarm (long), 1 Mage Armor (long), 3 Arcane Lock (long)', "Alarm, Armor of Agathys; Arcane Lock, Knock; Glyph of Warding, Magic Circle; Leomund's Secret Chest, Mordenkainen's Faithful Hound; Antilife Shell"],
  };
  const oldMarks = (...names) => Object.fromEntries(names.map(n => ['Mark of ' + n, old(OLD_MARK[n][0], OLD_MARK[n][1], extra(OLD_MARK[n][2]))]));
  const mark = (name, text) => sub('choose', text, extra(MARK[name]));
  const kinds = (kind, variants, more = {}) => ({ spells: [], kind, variants, ...more });
  const DROW = old('cha', '1 Dancing Lights, 3 Faerie Fire (long), 5 Darkness (long)');
  const HIGH = old('int', '', { choose: [cantrip('Wizard')] });
  const GITHYANKI = '1 Mage Hand, 3 Jump (long), 5 Misty Step (long)', GITHZERAI = '1 Mage Hand, 3 Shield (long), 5 Detect Thoughts (long)';
  const FAIRY = '1 Druidcraft, 3 Faerie Fire (long), 5 Enlarge/Reduce (long)';

  const species = {
    // 2024 Player's Handbook
    'Aasimar|2024': sub('cha', '1 Light'),
    'Elf|2024': kinds('Lineage', {
      Drow: sub('choose', '1 Dancing Lights, 3 Faerie Fire (long), 5 Darkness (long)'),
      'High Elf': sub('choose', '1 Prestidigitation, 3 Detect Magic (long), 5 Misty Step (long)'),
      'Wood Elf': sub('choose', '1 Druidcraft, 3 Longstrider (long), 5 Pass without Trace (long)'),
    }),
    'Gnome|2024': kinds('Lineage', {
      'Forest Gnome': sub('choose', '1 Minor Illusion, 1 Speak with Animals (pb)'),
      'Rock Gnome': sub('choose', '1 Mending, 1 Prestidigitation'),
    }),
    'Tiefling|2024': kinds('Legacy', {
      Abyssal: sub('choose', '1 Thaumaturgy, 1 Poison Spray, 3 Ray of Sickness (long), 5 Hold Person (long)'),
      Chthonic: sub('choose', '1 Thaumaturgy, 1 Chill Touch, 3 False Life (long), 5 Ray of Enfeeblement (long)'),
      Infernal: sub('choose', '1 Thaumaturgy, 1 Fire Bolt, 3 Hellish Rebuke (long), 5 Darkness (long)'),
    }),
    // No spells here, and nothing borrowed from the 2014 versions below
    'Dwarf|2024': none, 'Halfling|2024': none, 'Human|2024': none,

    // 2014 Player's Handbook, with the subraces that give spells
    'Dwarf|2014': kinds('Subrace', { Duergar: old('int', '3 Enlarge/Reduce (long), 5 Invisibility (long)'), ...oldMarks('Warding') }, { optional: true }),
    'Elf|2014': kinds('Subrace', { 'High Elf': HIGH, Drow: DROW, Eladrin: old('int', '1 Misty Step (short)'),
      'Pallid Elf': old('wis', '1 Light, 3 Sleep (long), 5 Invisibility (long)'), ...oldMarks('Shadow') }, { optional: true }),
    'Gnome|2014': kinds('Subrace', { 'Forest Gnome': old('int', '1 Minor Illusion'), ...oldMarks('Scribing') }, { optional: true }),
    'Half-Elf|2014': kinds('Descent', { 'Drow descent': DROW, 'High elf descent (cantrip)': HIGH, ...oldMarks('Detection', 'Storm') }, { optional: true }),
    'Half-Orc|2014': kinds('Dragonmark', oldMarks('Finding'), { optional: true }),
    'Halfling|2014': kinds('Subrace', { Lotusden: old('wis', '1 Druidcraft, 3 Entangle (long), 5 Spike Growth (long)'), ...oldMarks('Healing', 'Hospitality') }, { optional: true }),
    'Human|2014': kinds('Dragonmark', oldMarks('Finding', 'Handling', 'Making', 'Passage', 'Sentinel'), { optional: true }),
    'Tiefling|2014': old('cha', '1 Thaumaturgy, 3 Hellish Rebuke (long@2), 5 Darkness (long)', { kind: 'Bloodline', optional: true, variants: {
      Baalzebul: old('cha', '1 Thaumaturgy, 3 Ray of Sickness (long@2), 5 Crown of Madness (long)'),
      Dispater: old('cha', '1 Thaumaturgy, 3 Disguise Self (long), 5 Detect Thoughts (long)'),
      Fierna: old('cha', '1 Friends, 3 Charm Person (long@2), 5 Suggestion (long)'),
      Glasya: old('cha', '1 Minor Illusion, 3 Disguise Self (long), 5 Invisibility (long)'),
      Levistus: old('cha', '1 Ray of Frost, 3 Armor of Agathys (long@2), 5 Darkness (long)'),
      Mammon: old('cha', "1 Mage Hand, 3 Tenser's Floating Disk (short), 5 Arcane Lock (long)"),
      Mephistopheles: old('cha', '1 Mage Hand, 3 Burning Hands (long@2), 5 Flame Blade (long)'),
      Zariel: old('cha', '1 Thaumaturgy, 3 Searing Smite (long@2), 5 Branding Smite (long)'),
      "Devil's Tongue": old('cha', '1 Vicious Mockery, 3 Charm Person (long@2), 5 Enthrall (long)'),
      Hellfire: old('cha', '1 Thaumaturgy, 3 Burning Hands (long@2), 5 Darkness (long)'),
      'Winged (no spells)': none,
    } }),

    // Mordenkainen Presents: Monsters of the Multiverse
    'Aarakocra|2014': sub('choose', '3 Gust of Wind (long)'),
    'Aasimar|2014': sub('cha', '1 Light'),
    'Deep Gnome|2014': sub('choose', '3 Disguise Self (long), 5 Nondetection (long)'),
    'Duergar|2014': sub('choose', '3 Enlarge/Reduce (long), 5 Invisibility (long)'),
    'Fairy|2014': sub('choose', FAIRY),
    'Firbolg|2014': sub('choose', '1 Detect Magic (long), 1 Disguise Self (long)'),
    'Genasi|2014': kinds('Element', {
      Air: sub('choose', '1 Shocking Grasp, 3 Feather Fall (long), 5 Levitate (long)'),
      Earth: sub('choose', '1 Blade Ward, 5 Pass without Trace (long)'),
      Fire: sub('choose', '1 Produce Flame, 3 Burning Hands (long), 5 Flame Blade (long)'),
      Water: sub('choose', '1 Acid Splash, 3 Create or Destroy Water (long), 5 Water Walk (long)'),
    }),
    'Githyanki|2014': sub('choose', GITHYANKI),
    'Githzerai|2014': sub('choose', GITHZERAI),
    'Kobold|2014': kinds('Legacy', { 'Draconic Sorcery': sub('choose', '', { choose: [cantrip('Sorcerer')] }) }, { optional: true }),
    'Triton|2014': sub('choose', '1 Fog Cloud (long), 3 Gust of Wind (long), 5 Water Walk (long)'),
    'Yuan-Ti|2014': sub('choose', '1 Poison Spray, 1 Animal Friendship (will), 3 Suggestion (long)'),

    // Other books
    'Astral Elf|2014': sub('choose', '', { choose: [pick({ names: ['Dancing Lights', 'Light', 'Sacred Flame'] })] }),
    'Elf (Kaladesh)|2014': kinds('Subrace', { Vahadar: old('wis', '', { choose: [cantrip('Druid')] }) }, { optional: true }),
    'Elf (Zendikar)|2014': kinds('Nation', { 'Mul Daya': old('wis', '1 Chill Touch, 3 Hex (long), 5 Darkness (long)') }, { optional: true }),
    'Faerie|2024': sub('choose', FAIRY),
    'Flamekin|2024': sub('choose', '1 Produce Flame, 3 Burning Hands (long), 5 Flame Blade (long)'),
    'Gith|2014': kinds('Subrace', { Githyanki: old('int', GITHYANKI), Githzerai: old('wis', GITHZERAI) }),
    'Hexblood|2014': sub('choose', '1 Disguise Self (long), 1 Hex (long)'),
    'Khoravar|2024': sub('choose', '1 Friends'),
    'Merfolk|2014': kinds('Creed', { 'Cosi Creed': old('cha', '', { choose: [cantrip('Bard')] }), 'Emeria Creed': old('wis', '', { choose: [cantrip('Druid')] }),
      'Ula Creed': old('int', '', { choose: [cantrip('Wizard')] }), 'Ixalan, blue': old('int', '', { choose: [cantrip('Wizard')] }), 'Ixalan, green': old('wis', '', { choose: [cantrip('Druid')] }) }),
    'Rimekin|2024': sub('choose', '1 Ray of Frost, 3 Ice Knife (long), 5 Flame Blade (long)'),
    'Siren|2014': old('cha', '1 Friends'),
    'Yuan-ti Pureblood|2014': old('cha', '1 Poison Spray, 1 Animal Friendship (will), 3 Suggestion (long)'),
  };

  const feats = {
    'Mark of Detection': mark('Detection', '1 Detect Magic (long), 1 Detect Poison and Disease (long), 3 See Invisibility (long)'),
    'Mark of Finding': mark('Finding', "1 Hunter's Mark (long), 3 Locate Object (long)"),
    'Mark of Handling': mark('Handling', '1 Animal Friendship (long), 1 Speak with Animals (long)'),
    'Mark of Healing': mark('Healing', '1 Cure Wounds (long), 3 Lesser Restoration (long)'),
    'Mark of Hospitality': mark('Hospitality', '1 Purify Food and Drink (long), 1 Unseen Servant (long), 3 Calm Emotions (long)'),
    'Mark of Making': mark('Making', '1 Mending, 1 Magic Weapon (long)'),
    'Mark of Passage': mark('Passage', '1 Misty Step (long)'),
    'Mark of Scribing': mark('Scribing', '1 Message, 1 Comprehend Languages (long), 3 Magic Mouth (long)'),
    'Mark of Sentinel': mark('Sentinel', '1 Shield (long)'),
    'Mark of Shadow': mark('Shadow', '1 Minor Illusion, 1 Invisibility (long)'),
    'Mark of Storm': mark('Storm', '1 Thunderclap, 3 Gust of Wind (long)'),
    'Mark of Warding': mark('Warding', '1 Alarm (long), 1 Mage Armor (long), 3 Arcane Lock (long)'),
    'Aberrant Dragonmark': sub('con', '', { choose: [cantrip('Sorcerer'), pick({ levels: [1], classes: ['Sorcerer'] }, 'short')] }),
    'Potent Dragonmark': { spells: [], potent: true }, // the mark's whole list prepared, and one extra slot
    'Boon of Siberys': sub('choose', '', { choose: [pick({ any: [{ levels: [1, 2, 3, 4, 5, 6, 7, 8], classes: ['Sorcerer'] },
      { names: ['Animal Shapes', 'Control Weather', 'Demiplane', "Heroes' Feast", 'Maze', 'Mind Blank', 'Plane Shift', 'Project Image', 'Regenerate', 'Symbol', 'Teleport', 'True Seeing'] }] }, 'short')] }),

    'Boon of Misty Escape': old('choose', '1 Gaseous Form (long)'),
    'Boon of Revelry': sub('choose', "1 Otto's Irresistible Dance (long)"),
    'Cartomancer': sub(null, '1 Prestidigitation', { choose: [{ ...pick({ ownClass: true, action: true }, 'long'), noSlots: true }] }),
    'Child of the Sun': sub('choose', '1 Faerie Fire (long)'),
    'Cloying Mists': sub('choose', '1 Fog Cloud (long)'),
    'Cold Caster': sub('choose', '1 Ray of Frost'),
    'Emerald Enclave Fledgling': sub('choose', '1 Speak with Animals'),
    'Enclave Magic': sub('choose', '1 Beast Sense (long)'),
    'Genie Magic': old('choose', '', { choose: [pick({ levels: [1], classes: ['Sorcerer'], action: true }, 'long')] }),
    'Gift of the Metallic Dragon': sub('choose', '1 Cure Wounds (long)'),
    'Light Bringer': sub('choose', '1 Light'),
    'Outlands Envoy': sub('choose', '1 Misty Step (long), 1 Tongues (long)'),
    'Quicksmithing': old('int', '', { choose: [pick({ levels: [1], ritual: true }, 'will', 1, 2)] }),
    'Rune Shaper': (() => { // as many runes as half the proficiency bonus
      const runes = { names: ['Fog Cloud', 'Inflict Wounds', 'Chromatic Orb', 'Disguise Self', 'Burning Hands', 'Speak with Animals', 'Armor of Agathys', 'Goodberry', 'Longstrider', 'Command', 'Entangle', 'Sanctuary', 'Thunderwave'] };
      return sub('choose', '1 Comprehend Languages (long)', { choose: [1, 9, 17].map(l => pick(runes, 'long', l)) });
    })(),
    'Scion of the Outer Planes': kinds('Plane', { Chaotic: sub('choose', '1 Minor Illusion'), Evil: sub('choose', '1 Chill Touch'), Good: sub('choose', '1 Sacred Flame'),
      Lawful: sub('choose', '1 Guidance'), 'The Outlands': sub('choose', '1 Mage Hand') }),
    'Servo Crafting': sub(null, '1 Find Familiar (ritual)'),
    'Shadowmoor Hexer': sub('choose', '1 Hex (long)'),
    'Spellfire Spark': sub('choose', '1 Sacred Flame'),
    'Strixhaven Mascot': sub(null, '1 Find Familiar (ritual)'),
    'Svirfneblin Magic': old('int', '1 Nondetection (will), 1 Blindness/Deafness (long), 1 Blur (long), 1 Disguise Self (long)'),
    'Treacherous Allure': sub('choose', '1 Charm Person (long)'),
    'Vampire Touched': sub('choose', '1 Spider Climb (long)', { choose: [pick({ levels: [1], schools: ['Enchantment', 'Illusion'] }, 'long')] }),
  };
  return { species, feats };
})();
