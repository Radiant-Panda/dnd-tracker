# NPC or companion: kinds, shared companions and custom stat blocks

Status: approved by Kiana 2027-01-01. Mockup (Kiana: "all looks really cool"): `companion-kinds-mockup/kind-v2.html`.

## Why

On the NPC page a stat block sits at the bottom and nothing else changes when someone becomes a companion.
Kiana wants to say whether a person is a companion or just an NPC, pick what kind, and have the page change to suit.

What Kiana asked for:

- A companion can belong to, and be run by, several people.
- Class and spell companions (Steel Defender, familiars, spirits) can be picked for NPCs too, "just in case we want to use those stats".
- Custom stat blocks, made from a blank page or by starting from an existing one.

There are no GM-run companions in Kiana's game today, so nothing here is urgent to release half-finished.

## Goals

1. A switch at the top of the NPC page: **Just an NPC** / **A companion**.
2. "Travels with": tick any characters, or **Whole party**.
3. One searchable picker with four groups: people who level up, creatures, from a class or spell, make your own.
4. Companion pages show what they can do first. NPC pages show the story first.
5. Saved custom stat blocks, usable for companions, NPCs and enemies.

**Not in this project:** feats instead of ability increases for levelling people, pasting in stat block text, players choosing
level-up options for a companion, changes to companions that characters own themselves (those work as they do now).

**It fails if:** any existing NPC, companion or saved data is lost or changes its numbers by itself; a player can see
story or secrets; a removed player still has access; or rolling in combat stops working for any stat block.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A. Work the numbers out in the GM's app and store the result as a normal stat block (picked)** | The NPC remembers its kind and choices. The result goes into the same `statBlock`, `ac` and `maxHP` used today. | Combat, rolling, the player view and the security rules keep working unchanged. Numbers must be refreshed when a character levels. |
| B. Work the numbers out live on every screen | As characters' own companions do. | A player's browser only loads their own character, so it couldn't work out a companion that uses someone else's numbers. |
| C. Make every companion a full character sheet | Reuses levelling and spells. | Much heavier, doesn't suit a wolf, and sidekicks don't follow character class rules. |

A is Claude's pick; Kiana left the how to Claude. Kiana chose "blank or start from something" for custom stat blocks over a blank form only or pasted text.

## How it behaves

### The switch
- **A companion** opens the picker if no kind is chosen yet. An NPC who already has a stat block keeps it as their kind.
- **Just an NPC** on a companion that somebody runs asks first, as "End companionship" does today, because players lose access.
  Current HP and picture go back to the NPC. The kind, choices and ticked names are remembered for switching back.
- NPC page: notes first, then a folded "If a fight breaks out" with the stat block.
- Companion page: things to choose, spells, attacks, abilities; then a folded "Story and secrets".

### Travels with
- Lists the characters in the NPC's campaign. **Whole party** includes characters who join later and drops those who leave.
- Everyone ticked sees the same companion as a tab. There is one copy of its HP, conditions and uses.
- "What the players can do" (Only look / Run them in play / Change everything) is one setting for everybody.
- Nobody ticked is allowed: only the GM runs them.
- In combat it keeps its own initiative, and anyone who runs it can send its attacks.
- Deleting a character unticks them. It no longer ends the companionship.

### Creatures
- All monsters in the app, with the existing book and CR filters. Numbers are fixed.

### From a class or spell
- Every entry in `companion_templates.js`, labelled 2014 or 2024, with its form choice (Land / Sea / Sky and so on) where it has one.
- If the numbers depend on a character, "Whose numbers?" offers every character in the campaign, or **Set by hand** (level and modifier).
  It starts on a ticked character of the right class, else the first ticked, else by hand.
- Spell companions also have a spell level.
- Numbers follow that character's level-ups. If the character is deleted, the last numbers stay, set by hand.
- It doesn't vanish when concentration ends; it is an NPC, not a casting.

### People who level up (Tasha's sidekicks)
- Warrior, Expert, Healer, Mage, Prodigy, levels 1 to 20, from `class-sidekick.json`.
- Level matches the average party level, rounded down, unless set by hand. "Match the party" goes back.
- Built on Guard (Warrior), Scout (Expert) or Acolyte (the casters). **Change** offers creatures of CR 1/2 or lower, as the book says;
  Experts and casters need one that speaks a language. Custom stat blocks can also be used.
- Max HP is the base creature's, plus the average of its hit die and its Constitution modifier per level after the first (at least 1).
- When proficiency goes up, hit bonuses and save DCs in the stat block go up with it.
- Choices wait in a list ("2 things to choose") and never block play: Attacker or Defender, saving throw, skills, expertise, ability increases,
  spells, school for Empowered Spells. Ability increases also update the attacks, saves, AC and HP that use that score.
- Casters get spell slots, cantrips and known spells from the book's table, chosen from their list. Spells can be read and cast
  from the companion page, which spends a slot. Long rest restores slots.
- Going down a level hides later choices instead of deleting them.

### Make your own
- **Blank page** or **Start from something** (any creature, class or spell companion, or saved block). Always a copy; originals never change.
- Fields: name, size and type, AC, HP, speeds, six scores, attacks, abilities with uses per day. Folded: saves, skills, senses, languages,
  resistances, immunities, bonus actions, reactions, legendary actions, CR.
- Initiative follows Dexterity. An attack has a name, hit bonus, one or more damage lines with a type, and a note, so the roll buttons work.
- An action too unusual for those boxes (about 1 in 9 monster attacks has alternative damage) stays as editable text, so copying never loses anything.
- Checks before saving: a name, attack names, and damage that reads like `1d6 + 2`.
- Saved to **Your stat blocks**, shared by all the GM's campaigns. They appear in this picker and at the top of monster search for combat.
- Editing one updates every NPC and companion using it. Enemies already in a fight keep the numbers they started with.
- Deleting one leaves everyone using it with their numbers.
- Custom numbers are fixed and don't level up.

### When max HP changes
- A rise gives the same rise in current HP. A fall only lowers current HP to the new maximum.
- Choosing a different kind starts at full HP. **Undo** is offered and restores everything as it was.

## For the builder

**Data**
- `npc.kind = { type: 'person'|'creature'|'class'|'custom', key, ...choices }`. Missing means an NPC from before this change: treat a stat block
  as a creature, and never recalculate it.
- `comp.ownerCharIds: string[]` and `comp.wholeParty: boolean`. Read through one helper that falls back to `[ownerCharId]`. Keep writing `ownerCharId`
  (first owner or null), so the previous version still works after a rollback.
- `db.statBlocks[id]`, in a new collection `users/{gm}/statBlocks`. The GM's existing wildcard rule covers it. It must not go on the campaign
  document, which players can read. Include it in loading, the listener, change detection, export, import and practice mode. Older backups without it must import.
- Caster spells and slot totals go inside `statBlock.spellcasting`; slots spent go in `uses` as `slot:1` to `slot:5`. So `firestore.rules` needs no change.
- Custom attacks are saved in the same text shape as monsters, so `parseMonsterAction` reads them, plus the structured fields for the editor.

**Logic** (pure, test first)
- New `companion-kind-rules.js`: sidekick levels, class numbers from a character or by hand, form to stat block and back.
  Reuse `resolveCompanion`, `companionContext`, `parseUses`.
- New `data/sidekicks.js`, built by a script from 5etools.
- One GM-only function refreshes kinds after characters or the party change. Never call it from `migrateCharacter` or during drawing. It writes only when a number changed.

**Access**
- Unticking anyone gives the card a new id and share token, as changing owner does today; remaining owners and combat rows are moved to it. Ticking someone doesn't.
- Whole party is reconciled in the GM's app when `campaign.characters` changes.
- Several players can now write at once. A player's HP, condition and use changes must be applied to the newest copy (a Firestore transaction), falling back to today's write when offline.
- `sanitizeCompanion` must clean `statBlock.spellcasting` and slot keys. Everything shown goes through `esc()`.

**Look:** existing fonts, forest and sheet pieces; no endless animations; smooth in Firefox; no sideways scrolling at 390px.

## Order of work

1. Sharing: several owners, whole party, access, simultaneous changes.
2. The switch and the two page layouts.
3. Picker with creatures and class or spell companions.
4. Custom stat blocks, including monster search.
5. People who level up, then their spells.

Released together, after Kiana has tried it in practice mode. Hosting only. Ask before pushing, merging or deploying, and check the
3D tabletop session isn't releasing at the same time.

## Testing

- Unit tests for every new rule, including all five people at levels 1, 5, 11 and 20 against the book.
- Every one of the 1,067 monsters through copy, save and reload without losing an action.
- Browser tests: switch both ways, several owners, removal cutting access, whole party joining, each picker group, editor errors, level-up refresh, a fight with each kind.
- Firestore rules tests re-run, with two players changing one companion, and a removed player refused.
- An export from before this change imports with every NPC and companion number identical.
- All existing suites, including the inventory of features, still pass.

## Claude's calls for Kiana to check

- Turning a companion back into an NPC asks first if players are running them.
- Editing a saved stat block updates everyone using it, except enemies already in a fight.
- Deleting a character unticks them instead of ending the companionship.
- Levelling people use average hit points rather than rolling.
- You make the level-up choices, not the players.
