# Spells rebuild

Date: 2026-12-26
Status: approved by Kiana, 2026-12-26
Branch: `spells-rebuild` (from `master`)
Look: `spells-mockups/` (two screenshots, and `spells-v2.html`, which only runs from
`.superpowers/brainstorm/spells-2026-12-26/`, where its spell data is). Kiana approved the look.

## Why

Kiana's group uses the Spells tab to track known and prepared spells, to build a spell list when
making or leveling a character, and to track slots. The list is clunky, "show more" gets in the way,
spells are hard to find, and it falls apart with several classes. An audit also found spells that
can't be cast and spells that never arrive (see "Bugs this must fix").

## Goals

- One page with every spell the character has, known and prepared together, grouped by class.
- Finding any spell by typing its name, from one search box.
- A Choose spells screen that makes building or leveling a character easy, class by class.
- Subclass, class and feat spells appear by themselves at the right level, and can be swapped.
- Star-shaped slots. The app warns about broken rules and never blocks, so homebrew works.

## Non-goals and anti-goals

- Not in this project: spells granted by species, sorcery points and Metamagic, rolling spell
  damage, the 3D tabletop. Species spells could use the same machinery later.
- Failure would be: an existing character losing a spell, a slot or a swap; or lag in Firefox.
- No conversion of saved characters, and no change to `firestore.rules`.

## Approaches

- **A. Keep the saved lists and add to them (picked by Kiana).** Safest: nothing is converted, and the
  old version of the app can still read the data. Cost: two lists stay underneath.
- **B. One new saved list.** Tidier, but every character must be converted, going back is hard, and a
  player with an old page open could save over the new format.
- Ruled out: the new look on the old rules, because the bugs would stay.

## The page

- **Top:** save DC and attack for each class, plus feat spells when their ability differs. Star slots
  per level, showing only levels the character has. Click to use or restore. Warlock slots have their
  own group, labeled with their level and "back on a short rest".
- **"Adjust slots and bonuses"** reveals −/+ for slot totals and the item bonuses to DC and attack.
  If totals differ from the rules, it offers "Back to normal totals".
- **Search** covers the character's spells and the whole spell list. Name matches come before
  description matches. Groups: On your sheet; You could add; Not yet: you need a higher level
  ("Unlocks at Cleric level 11"); Not on your class lists ("Only for Druid"). The last two have
  "Add anyway".
- **Class sections:** cantrips, spellbook and prepared (or known) counts, how many are left to choose,
  and Choose spells. Each row has the name, where it came from, Ritual/Concentration/cost, casting
  time, range and Cast. Opening a row shows the rules text with Prepare/Unprepare, Swap, Move to
  another class, and Remove, where they apply. Custom spells also get Edit and Delete.
- **"Ready to cast, by level"** shows the same spells without class sections.
- The Spells tab label shows how many spells are left to choose, e.g. after leveling up.

## Choose spells

- One class at a time. Search, level choices, school, book, rituals, concentration. The whole list
  shows at once, with no "show more" and no list scrolling inside the page.
- Subclass and class spells are marked "Free from Life Domain" and have Swap instead of Prepare.
- A side panel shows the counts and everything chosen, free spells first with Swap or Undo.
- Swapping lists same-level spells for that class first. "Every spell" opens other classes. Swaps are
  capped at the highest level the class can cast (Kiana's decision). A swapped spell stays free.
- "Make a custom spell" is here and in the search's empty result.

## Rules per class

| Kind | Classes | "Known" list | Castable |
|---|---|---|---|
| Spellbook | Wizard | the spellbook | prepared; rituals also from the book |
| Whole list | Cleric, Druid, Paladin, Artificer | spells on the sheet | prepared |
| Fixed, 2024 | Bard, Sorcerer, Warlock, Ranger, Eldritch Knight, Arcane Trickster | same as prepared | prepared |
| Fixed, 2014 | the same six | known spells, counted against the known limit | all known |

- Counts and limits are kept per class, using that class's level, never the total level.
- Spellbook size: 6 at level 1 and 2 more per level. It's a guide: found spells may go over.
- Mystic Arcanum: one spell each of 6th to 9th level at Warlock 11, 13, 15 and 17, listed on its own
  and outside the prepared or known limit.
- 2014 expanded lists (e.g. The Fiend) add choices; they don't give spells for free.

## Saved data

Existing fields keep their meaning. New, optional ones:

- `_cls` on a spell in `known`/`prepared`: the class it belongs to. Written when a spell is added or
  moved. The same spell may be held once per class.
- `ch.spells.swaps`: `{ "<source>|<original spell>": "<new spell>" }`, with `null` for removed.
- `ch.spells.slotExtra` and `pactExtra`: hand changes to totals, kept as a difference from the rules,
  so they survive level, class and subclass changes.

Reading old characters (worked out on display, never written back by just looking):

- An untagged spell matching a free spell IS that free spell: shown once, not counted.
- Other untagged spells go to the first class that has them on its list at a castable level, then the
  first class that has them at all, then the first casting class. "Move to…" fixes a wrong guess.
- Spells whose class is gone, or too high after losing levels, stay visible with a note.
- Changing subclass removes only untagged copies of the old subclass's spells, never chosen ones.
- Slot totals already changed by hand are turned into a difference just before the next class change.

## How

- `spellbook-rules.js` (pure, unit-tested) builds one view of a character's spells: entries with class,
  source, prepared, castable, free use, swap and warnings, plus counts per class. Everything on the
  page reads this. Places that read the raw lists today (companion choices, cantrip attack picker and
  its ability) also use it, so free spells count there too.
- `data/build-granted-spells.js` makes `data/granted_spells.js` from 5etools: spells granted by
  classes, subclasses and editions, with class level, expanded lists, lands and other variants, and
  "choose one" grants. `SUBCLASS_TABLES` in `subclass_spells.js` is not touched.
- Variants (Circle of the Land) use the existing `terrainPicks`; with none picked, the section asks.
  "Choose one" grants show as an empty free spell filled the same way as a swap.
- Casting: the window offers only what works: free use first (feat or arcanum, spending its existing
  tracker), then slots, Warlock slots, and ritual. Concentration, the log and companions work as now.
- A spell whose level isn't loaded yet can't be cast. It must never count as a cantrip.
- The Subclass Spells & Tables window keeps its tables; its spell part links to the new page.
- Search text, filters and open rows live in memory, not in campaign data.
- Player text (`_cls`, swap names, custom spells) is escaped; `_cls` must be one of the character's
  classes. Buttons use data attributes or positions, not spell names in code.

## Bugs this must fix (each gets a test that fails first)

1. Free feat casts and Mystic Arcanum can't be cast.
2. Wizard rituals need preparing first.
3. Subclass spells are added by hand and unlock by total level.
4. A subclass spell added before the spell list loads casts for free as a cantrip.
5. 2024 class spells never arrive: Hunter's Mark, Divine Smite, Find Steed, Speak with Animals,
   Contact Other Plane, Power Word Heal and Kill (and any others in the class data).
6. Missing or wrong subclass lists, e.g. The Genie, Divine Soul, Lunar Sorcery, 2014 Circle of the Moon.
7. No warning for going over a limit or choosing a spell above your level.
8. In a multiclass with a 2014 known-spells class, unprepared Wizard spells can be cast.
9. Slot totals changed by hand are wiped by any class, level or subclass change.
10. Switching land leaves the old land's spells, now counting against the limit.
11. A feat's spell loses its free cast if the character already had the spell.
12. A concentration cantrip doesn't show on the sheet until something else redraws it.
13. Custom spells can't be edited or deleted from any button.

## Checks before it goes live

- Old characters of every kind above open with the same spells, slots and preparation, and looking
  changes nothing saved. A character edited in the new version still opens in the live version.
- All existing tests, including the feature inventory; moved actions are listed with reasons.
- Player view, setup links, all themes, phone width, and timing in Firefox with every spell showing.
- Kiana tries it in practice mode. Push, merge and deploy only after asking.

## Left to the builder

Exact wording, spacing, function names and build order, within the patterns in `CLAUDE.md`.
