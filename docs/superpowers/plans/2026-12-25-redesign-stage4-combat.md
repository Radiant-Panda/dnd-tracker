# Redesign stage 4: the combat screen

> **For agentic workers:** use superpowers:executing-plans, natively in one session.

**Goal:** the approved combat layout (`combat-v2.html`) for the GM and for players, with every current feature kept.

**Architecture:** drawing moves out of `app.js` into a new `combat-view.js` (loaded before `app.js`; functions and view state only). Combat rules stay in `app.js`. `look.js` gains small rings and creature silhouettes. `renderApp` sets `body[data-view=combat]` while a fight is on screen.

**Tech Stack:** vanilla JS and CSS, puppeteer-core tests.

**Spec:** `docs/superpowers/specs/2026-12-23-redesign-look-design.md`, section Combat

## Global Constraints

- Saved data keeps its shape. Ordinary damage reuses the existing `init.undo` and `log[].undoId`. The selected row, the preview and the open stat block live in memory only.
- No endless animations, no large blurs. No push, merge or deploy.
- Hidden numbers are left out of the page for players, and in the preview.
- Tests may change how they find something, never the result.

## Decisions

- Selection: `_combatSel` holds a `cb.id`; empty means "whoever's turn it is". Next Turn clears it.
- − and + on a row follow the sheet's rule: temporary HP first, no failed death save, no concentration check. Quick presses on one creature make one log line and one undo.
- Undo is offered only while no later undoable change touches the same creature, so it cannot wipe out newer damage.
- Area damage is one undo for all targets. The area damage window stays a window.
- Emptying an HP box changes nothing (it used to set 0).
- Maximum HP and armor are editable, except for a character's own companions, whose numbers are worked out from the owner.
- Players see one general silhouette for every enemy, because the kind of creature could be a secret.
- The +T window, the HP pop-up and the notes toggle go: the side panel does those jobs. Listed in `inventory-moved.json`.

## Review Focus

- A request arrives while the GM is typing an amount: the number and the cursor stay.
- The selected creature is removed, or a summon vanishes at 0 HP: the panel goes back to the current turn.
- Undoing an area hit restores characters' death saves too.
- "See what players see" shows no enemy number, note, stat block or legendary dot, and changes no data.
- A character's attack names (written by players) are escaped in the GM's panel.

## Tasks

1. `tests/combat-layout.browser.test.js`: layout, selection, −/+, undo, preview, typing kept, no sideways scroll at 1920, 1200, 1000 and 390. See it fail.
2. Build `combat-view.js`, `look.js` additions, `look.css` rules, `app.js` changes. Update the sample campaign and `inventory-moved.json`.
3. All unit and browser tests; look at it in several themes; time it in Firefox and Chrome. Commit.
