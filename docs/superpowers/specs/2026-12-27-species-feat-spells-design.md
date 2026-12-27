# Species and feat spells

Date: 2026-12-27
Status: asked for by Kiana ("finish the spell leftovers"); follows the approved spells rebuild design.

## What changes

- Species spells arrive by themselves at the right character level, in a "From your species" section.
  Species with a lineage, legacy or subrace get a drop-down for it. Optional 2014 ones can be left alone.
- The feats that had no spell picker (dragonmarks, Svirfneblin Magic, Cartomancer, Spellfire Spark and
  the rest) use the same machinery. A feat already on a sheet gets its spells without being re-added.
- Free casts are counted and come back on the right rest. Every free spell can be swapped.
- INT, WIS or CHA where the rules let you choose; the best one is used until someone picks.

## Approaches

- **A. Work them out live, like subclass spells (used).** Nothing is copied onto the character, so
  nothing to convert, and level changes and species changes just work.
- **B. More entries in the feat picker (`SPELL_FEAT_CONFIG`).** Copies spells onto the sheet when the
  feat is added: existing characters miss out, and level 3 spells never arrive. Its old feats stay on it.

## Calls made

- The table is written from the rules text, not generated: the 5etools structured data leaves out
  several "once per long rest" limits and gets one ability wrong.
- A saved spell with no class tag that a trait also gives is hidden only when it is on none of the
  character's class lists. Otherwise it may be a class choice, so both are shown. No spell is lost.
- New saved fields live inside `spells` (`freeUsed`, `traitAbility`); the lineage uses `terrainPicks`
  like subclass variants. No `firestore.rules` change.
- Not covered: weekly or story-based extras, such as learning more Quicksmithing effects.
