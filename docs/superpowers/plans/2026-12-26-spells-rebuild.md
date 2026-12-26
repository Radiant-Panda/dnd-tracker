# Spells Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Spells tab with one searchable page per character, a Choose spells screen per class, automatic and swappable free spells, and correct known/prepared rules.

**Architecture:** A pure module, `spellbook-rules.js`, turns the saved lists plus generated grant data into one view that the page and every other reader use. A new `spells-view.js` draws the page from that view. The saved `known`/`prepared` lists stay; nothing is converted.

**Tech Stack:** Vanilla JS, no build step; node tests; puppeteer-core browser tests; 5etools data.

**Spec:** `docs/superpowers/specs/2026-12-26-spells-rebuild-design.md`

## Global Constraints

- Looking at a character never writes to it. `migrateCharacter` stays free of side effects.
- No change to `firestore.rules`. New saved fields only: `_cls`, `ch.spells.swaps`, `ch.spells.slotExtra`, `ch.spells.pactExtra`.
- Warn, never block. Limits and unlocks use class level, never total level. Swaps are capped at the class's highest castable level.
- No "show more", no list scrolling inside the page, no endless animations, no text under 13.5px, works at 390px wide.
- Escape all player-written text; `_cls` must be one of the character's classes; handlers get keys through `data-` attributes.
- Bump `?v=` for each changed asset in `index.html`. No push, merge or deploy without asking Kiana.
- Commits end with the Co-Authored-By line. Run browser tests in parallel groups.

## Review Focus

1. A spell stored as a bare name, or a custom spell without rules text: shown, never cast free, never crashes (Tasks 2, 5).
2. A subclass name unknown to the grant data (homebrew): no free spells, page still works (Task 2).
3. The same spell from two sources (feat and class, or two classes): both shown with the right free use; removing one keeps the other (Tasks 2, 3).
4. A swap whose original grant is gone after a subclass or level change: ignored, and back if the grant returns (Task 2).
5. A player's sheet edited at the same time as the GM's, and a non-caster with only a feat spell (Tasks 4, 5).

## Files

- Create `data/build-granted-spells.js` → `data/granted_spells.js`; `spellbook-rules.js`; `spells-view.js` (page, search, choose, cast window; moved out of `app.js`).
- Create `tests/granted-spells.test.js`, `tests/spellbook.test.js`, `tests/spells-page.browser.test.js`.
- Modify `app.js` (remove the old views, repoint readers, slot totals), `look.css`, `style.css` (remove dead spell rules), `index.html`, `tests/spells.browser.test.js`, `tests/sample-campaign.js`, `tests/inventory-moved.json`, `CLAUDE.md`.

---

### Task 1: Granted spell data

**Produces:** global `GRANTED_SPELLS = { classes: { [cls]: { '2014'?: Grant[], '2024'?: Grant[] } }, subclasses: { [cls]: { [name]: { '2014'?: Sub, '2024'?: Sub } } } }`.
`Grant = { l: classLevel, n: spellName, u?: 'ritual' | 'daily' | 'resource' }`.
`Sub = { spells: Grant[], variants?: { [name]: Grant[] }, choose?: { l, count, filter }[], expanded?: { l?: classLevel, sl?: spellLevel, n?: name, all?: filter }[], expandedVariants? }`.
`filter = { levels?: number[], classes?: string[], school?: string, names?: string[] }`. Spell names use the spelling in `spells.json`.

- [ ] Write `tests/granted-spells.test.js`, asserting:
  - Ranger 2024 has Hunter's Mark at 1; Paladin 2024 Divine Smite 2 and Find Steed 5; Druid 2024 Speak with Animals 1; Warlock 2024 Contact Other Plane 9; Bard 2024 Power Word Heal and Power Word Kill 20.
  - Life Domain 2024: Bless at 3, Revivify at 5. Life Domain 2014: Bless at 1.
  - Circle of the Moon 2014 has only Alter Self at 14. Circle of the Land 2024 has four variants.
  - The Genie, Divine Soul and Lunar Sorcery exist; The Fiend 2014 has `expanded` and no `spells`.
  - Every spell name exists in `spells.json`. Every subclass in `SUBCLASS_DATA` whose 5etools entry has `additionalSpells` resolves through `grantSub(cls, name, ed)`.
- [ ] Run it; it fails because the data file is missing.
- [ ] Write `data/build-granted-spells.js`. `prepared`, `known` and `innate` become `spells`; `{choose}` becomes `choose`; named blocks become variants. A tag `#c` and `|xphb` are stripped. If 2014 and 2024 share a name, both are kept.
- [ ] Generate, run until it passes, commit.

### Task 2: Reading a character (`spellbook-rules.js`)

**Consumes:** `GRANTED_SPELLS`, `casterEntries`, `cantripMax` data, `preparedLimits`, `knownLimits`.
**Produces:**
- `spellKind(entry): 'book' | 'list' | 'fixed' | 'known'`; `maxSpellLevel(entry): 0-9`; `bookGuide(level)`: 6 + 2 × (level − 1).
- `grantSub(cls, subclassName, edition): Sub | null`; `grantsFor(ch): { id, source, cls, name, l, u, choose? }[]` with `id = source + '|' + original name`.
- `spellbookView(ch, find): { entries, sections }`, where `find(name)` returns spell data or null.
  `Entry = { key, name, level, cls, source, origin: 'own'|'grant'|'feat'|'arcanum', prepared, castable, ritual, free: { res, left } | null, was, note, spell }`. `level` is null while unknown.
  `Section = { cls, level, kind, max, counts: { cantrips, prepared, known }, limits: { cantrips, prepared, known }, left, variant? }`.
- `spellReason(ch, spell): { group: 'add'|'later'|'other', classes, text }`.

- [ ] Write `tests/spellbook.test.js`, asserting:
  - Cleric 3 (Life) / Fighter 8 gets the level 3 domain spells and nothing higher; Cleric 5 gets Revivify; free spells are not counted.
  - A saved untagged Bless on a Life Cleric appears once, as the free one. A saved Bless with `_cls: 'Cleric'` is a chosen one.
  - Swap Bless for Alarm: Alarm is free with `was: 'Bless'`, and the saved Bless is hidden. `null` removes it. A swap for a missing grant is ignored.
  - 2014 Sorcerer 1 / Wizard 3: unprepared Wizard Sleep is not castable, Sorcerer Shield is; counts are separate.
  - Wizard 3 with Detect Magic in the book, unprepared: castable as a ritual only. `bookGuide(3)` is 10.
  - Warlock 11 with Eyebite: origin `arcanum`, free use from `Mystic Arcanum (6th)`, not counted.
  - Fey-Touched Misty Step on a Fighter: castable with the free use, also when Misty Step was already known.
  - A bare-name spell `find` can't resolve: level null, not castable. Unknown subclass: no grants, no error.
  - Circle of the Land with no land: section `variant.picked` is null; switching land switches the free spells and leaves the count unchanged.
  - Spells above the level, or of a class that is gone, stay listed with a `note`.
  - `spellReason`: Heal for Cleric 5 is `later`, "Unlocks at Cleric level 11"; Healing Spirit for a Cleric is `other`.
  - `JSON.stringify(ch)` is the same before and after `spellbookView`.
- [ ] Run to see it fail; implement; pass; commit.

### Task 3: Changing a character, and slot totals

**Produces (in `spellbook-rules.js`, changing `ch` only):** `addSpell(ch, spell, cls)`, `removeSpell(ch, entry)`, `setPrepared(ch, entry, on)`, `moveSpell(ch, entry, cls)`, `setSwap(ch, grantId, name | null | undefined)` (undefined restores), `slotTotals(ch): { slots, pact, pactLevel, changed }`, `captureSlotExtra(ch)`.

- [ ] Add tests: a Cleric's added spell goes in both lists with `_cls`; a Wizard's only in `known`; a 2014 Sorcerer's only in `known`; a 2024 Sorcerer's in both; cantrips only in `known`. The same spell can be held by two classes, and removing one keeps the other. Removing a free spell stores `null`. A +1 first-level slot survives a level and a subclass change; "normal totals" clears it. Raising a total gives a ready slot.
- [ ] Fail; implement; `applySpellSlots` in `app.js` uses `slotTotals`, and class, level and subclass changes call `captureSlotExtra` first; pass; commit.

### Task 4: The Spells page (`spells-view.js`)

**Consumes:** Tasks 2 and 3, `Look.sigil`, `renderRulesText`. **Produces:** `renderSpellsSection(ch)`, `updateSpellsPage()`, `spellsLeft(ch)`, `_book(ch)` (view using `_spellByName` and custom spells).

- [ ] Write `tests/spells-page.browser.test.js` for: sections with counts; star slots with labels, only for levels held; Warlock group; "Adjust slots and bonuses"; typing "heal" gives the four groups in order and keeps focus and cursor; open row with Prepare, Swap, Move, Remove, Edit; "Ready to cast, by level"; land picker; tab label count; a Fighter with only a feat spell; player view; drawing leaves the character's JSON unchanged.
- [ ] Fail; build to match `spells-v2.html`; remove the old views from `app.js` and their CSS; pass; commit.

### Task 5: Choose spells, casting, other readers

- [ ] Add browser tests: Choose shows the whole list without "show more"; school, book, ritual and concentration filters; side panel; swap, undo and cancel; "Every spell" with the level cap; over-limit and over-level warnings that still add; custom spell create, edit and delete; a bare-name spell has no Cast; the cast window offers the feat's free use, the arcanum, slots, Warlock slot and ritual, and spends the right one; a concentration cantrip shows at once; companion choices and the cantrip picker include free spells; subclass change drops only untagged old spells.
- [ ] Fail; implement; repoint `_ownCompanionChoices`, `_cantripChoices`, `_cantripAbility` and `_removeSubclassSpells`; the Subclass window keeps its tables and links to the page; pass; commit.

### Task 6: Final checks

- [ ] Update `tests/spells.browser.test.js` where buttons moved, keeping each behavior it protects. Extend the sample campaign; list moved actions with reasons in `inventory-moved.json`.
- [ ] Old data: characters of each kind saved by `master` open in the new version with the same spells, preparation and slots; ones edited in the new version open in `master` (use a `git worktree` of `master` in the scratchpad).
- [ ] All unit and browser tests; 390px; every theme; Firefox timing with every spell showing.
- [ ] Update `CLAUDE.md`, bump versions, review the whole diff, commit. Hand to Kiana in practice mode.
