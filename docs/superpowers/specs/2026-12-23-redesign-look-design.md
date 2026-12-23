# Tiny Tome redesign: new look and layout

Date: 2026-12-23
Status: awaiting Kiana's approval

## Why

Tiny Tome works, but it looks dated and a bit AI-made, spacing is uneven, and important things
(spells most of all) sit at the bottom of a very long page. Kiana wants it modern, dynamic and
more fantastical, while keeping its botanical character, its themes and every feature.

This is project 1 of 3. The spell system rebuild and the 3D tabletop follow, each with its own design.

## The first rule: nothing gets lost

A lot of campaign data and many past fixes live in this app. That outranks the look.

1. **The live app is untouched until Kiana says go.** All work happens on the `redesign` branch.
2. **Saved data keeps its shape.** No field is renamed, moved or removed. The only additions are
   `portraitTilt` (default 0) on characters, NPCs and companions, and two display settings kept in the
   browser (last open tab, calm background). Records without them must work, and the old app
   must still open anything the new one saved.
3. **Testing never touches real data.** Running the app locally still signs in to the real database, so
   the branch gets a **practice mode** first: `?practice=1`, on localhost only. It loads an exported
   file into memory, never starts Firebase, never writes to the normal storage keys, and
   shows a "Practice copy" label. Kiana tries the new look there with a copy of their own campaigns.
4. **A backup comes first.** Before release Kiana exports their data and keeps the file.
5. **Old fixes stay fixed.** The existing tests (10 unit files, 15 browser files, all passing on
   2026-12-23) must pass after every stage. A test may change how it *finds* something on screen,
   never what result it *expects*.
6. **A feature inventory test** is written before any screen changes. It opens every screen, tab and
   window with a full sample campaign (GM and player view) and records every action and editable field
   available. After each stage, anything missing fails the test unless this document says it moved.
7. **An unchanged-data test:** opening every screen of the sample campaign without editing leaves the
   data identical, and one edit changes only the field that was edited.
8. **Going back is easy.** The release is one merge; the previous version can be redeployed.

## Goals

- The look of the approved mockups on every screen, in all nine themes.
- The things used in play are reachable without a long scroll.
- Smooth in Firefox, which Kiana uses, as well as Chrome.

## Not in this project

- Changing how spells work. They get the new look and their own tab; behaviour stays as it is today
  until project 2. The known fault where concentration cantrips don't refresh the sheet goes there too.
- The 3D tabletop.
- Rewriting the app, adding a framework or adding a build step.
- A dedicated phone design. Screens must still fit and be usable on a phone.

## What would make this a failure

- Any lost character detail, feature or past fix.
- Childish or flat cartoon art, or a generic "AI website" look.
- Slowing the computer down. The first mockups did this.

## Approaches considered

| Approach | Good | Bad |
|---|---|---|
| **Screen by screen on a branch (chosen)** | Working logic stays; live app is safe; each screen can be checked | Nothing new is live until the main screens are done |
| Old and new side by side with a switch | Usable sooner, easy to switch back | Every fix made twice; more to go wrong |
| Rewrite from scratch | Cleanest code | Highest risk of losing features and fixes |

Kiana chose the first on 2026-12-23: "I don't want to lose anything because there's a lot of data and fixing".

## The look

Reference mockups, both approved "for now": `glade-v4.html` (sheet) and `combat-v2.html` (combat),
copied to `docs/superpowers/specs/redesign-mockups/`. They are throwaway: match how they look,
don't copy their code in.

- **Setting:** a misty painted forest behind the top of the page, with drifting lights. Each theme is its
  own place: fern, wisteria, lavender, thorn, rose, willow, frost and blossom. Colours come from
  the existing `THEMES`; theme names, keys and saved choices don't change.
- **Lettering:** Almendra for names and headings, Texturina for numbers, labels and buttons,
  Alegreya Sans for reading text. Font files are served from the app itself.
- **Stats:** armor on a shield, speed on a winged circle, an emblem each for initiative, spell save
  and spell attack; abilities on arched plaques.
- **Portrait:** a circle with a leafy health ring, and the hit points written out below it.
- **Buttons:** scooped metal frames. Red for damage and removal, green for healing.
- **Motion:** answers something the person did (floating damage numbers, sparks on a new turn).
- **Without a picture:** a shadowy figure. Common monster kinds get glowing-eyed silhouettes, with
  one general silhouette for everything else.

## Character sheet

Always visible: name, classes, level, Level Up, Save, portrait and hit points, the stat emblems, damage and
healing, temporary HP, rests, concentration, abilities, saves, skills, inspiration, exhaustion.
Death saves appear at the top at 0 HP. Everything else is in five tabs. The app remembers the
last tab per character.

### Where every feature goes

| Place | Features that must be there |
|---|---|
| Top | Name; class pills; level and proficiency bonus; Level Up; Save; breadcrumb; character switcher (switch, duplicate, delete, new, 20 limit) |
| Portrait | Upload, crop, adjust (zoom, move, **new: tilt**), remove; the same tools for NPCs and companions |
| Stats | Armor and its calculator, initiative, speed with − and +; spell save and attack for **each** casting class; item bonuses |
| Hit points | − and + (**new**), typed amounts, damage, heal, current, maximum, temporary; death saves; short and long rest; hit dice |
| Left column | Abilities (− / + and typed); saves with proficiency toggle and class badges; 18 skills cycling none, proficient, expert, with source badges; inspiration; exhaustion 0 to 6 with its effect |
| Actions | Attacks (type, bonus, damage, automatic scaling and manual override, roll to hit, roll damage, remove, add, pick weapon, add cantrip, save cantrips); resources (pips, pools, custom, edit); companions (add, open, dismiss, offers); conditions with rules text and durations; concentration |
| Spells | All, Known and Prepared; search; filters for level, school, class, source, concentration, ritual; slots with adjustable maximum; pact slots; item bonuses; cast, upcast, ritual casting; custom spells; subclass spells; subclass tables |
| Bag | Equipment and weights; magic item browser; attunement (3); five coins; encumbrance with "Other" |
| Features | Species, class, subclass, background, feat and custom features; Browse Feats; class options; feat spell pickers; senses; proficiencies, tools and languages |
| Story | Class editor and subclass; species; background with its own edition; alignment; XP; 2014/2024 rules; personality, ideals, bonds, flaws; notes; session log |

`renderDefensesSection` exists in the code but isn't shown anywhere today, so it stays out.

## Combat

- **Top:** whose turn it is, round, who is next, Next Turn, and the fight tools (area damage, monster search, add
  combatant, add the party, sort, auto-apply, end combat).
- **Turn order:** initiative (editable, reroll), portrait ring, name, type, conditions with durations,
  legendary actions, armor, HP with − and +. Companions that act after their owner sit underneath.
- **Side panel:** player requests first, then the selected combatant: damage, healing, HP, maximum, temporary,
  armor, conditions with rules text, exhaustion level, concentration, actions, full stat block, notes,
  legendary reset, own-turn toggle, remove.
- **Log:** copy, clear, undo.
- Also keep: the empty state, request warnings and "set by GM" amounts, the "last applied" line, the player's
  "waiting for the GM" list with Cancel, and adding a character's companions with them.
- **Players see what they see today:** enemy health only as Healthy, Bloodied or Defeated; no GM notes, stat
  blocks, legendary actions or log. Hidden values are left out of the page
  completely, not just covered up.

New here, all shown in the mockup: attack rolls for player characters, using the attacks on their sheet;
"See what players see"; "Kept it / Lost it" on a concentration check; Undo for ordinary damage and healing,
using the undo that requests already have.

## Other screens

Same lettering, buttons and frames, with today's layout tidied rather than redesigned:
sign-in, campaign list, campaign page (Characters, NPCs, Combat, Journal), NPC and companion sheets, character
wizard, setup-link page, player view with companion tabs, share window, magic item randomizer, and
every pop-up window. Export, Import, theme and Sign out move into a Menu.

## Speed

The mockup's lag came from one endlessly pulsing glow that made Firefox redraw the page every frame.

- No endless CSS animations. Drifting lights run on their own layer at up to 30 steps a second,
  and stop when the tab is hidden.
- The forest is painted once per theme or window size, never during normal use.
- **Calm background** setting turns all moving lights off. It is on by default when the computer asks for
  reduced motion.
- Every finished screen is timed in Firefox as well as Chrome. Target at 1920 x 950 on Kiana's PC: a typical
  frame under 16 ms, both sitting still and scrolling.

## Constraints

- Vanilla JS, no build step. Keep `migrateCharacter` free of side effects.
- Anything a player can write stays sanitized and escaped.
- `portraitTilt` on shared companions needs adding to the allowed fields in `companion-rules.js`,
  `_companionWrite` and `firestore.rules`, with a range check and rules tests. The rules go out just before the
  app (with Kiana's OK); otherwise a player's picture save would be refused.
- Changed files get a new `?v=` number at release.

## Order of work

1. Safety net: practice mode, sample campaign, inventory and unchanged-data tests.
2. Foundation: lettering, colours, frames, background, pop-up windows, calm setting.
3. Character sheet, tab by tab. **Kiana tries it with a practice copy.**
4. Combat, GM and player view. **Kiana tries it.**
5. The other screens. **Kiana tries it.**
6. Full test run, Firefox timing, backup. Then ask Kiana before pushing, merging or deploying anything.

## Left to the builder

File layout, class names, how the painted background is structured, the exact tab state key, and small spacing
choices, as long as the rules above hold.

## Calls made without asking (Kiana can overrule any)

- The app remembers the last open tab for each character.
- Other screens are tidied, not rearranged.
- Fonts are served from the app instead of Google.
- "Calm background" is per device, like the theme.
