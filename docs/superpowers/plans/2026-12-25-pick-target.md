# Pick the Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turn a damage roll into applied damage without retyping it, for the GM and for players.

**Architecture:** A roll and its target choice live in `_actionRolls` (memory only). The GM's choice is
turned into the same shape as a player's request, so `_reqTargetRows`, `summarizeRequest` and one shared
`_applyTargetRows` do the maths, log line and undo. Players' rolls prefill the existing send form.

**Tech Stack:** vanilla JS, node unit tests, puppeteer-core browser tests.

**Spec:** docs/superpowers/specs/2026-12-25-pick-target-design.md

## Global Constraints

- No new saved fields, no request or `firestore.rules` changes, no enemy AC or HP on player screens.
- No endless animations. Escape every name. Address targets by `cb.id`.
- Local branch `redesign` only: no push, merge or deploy.

## Review Focus

- Apply pressed right after typing a number: the click must not be lost to a redraw.
- A critical already applied must not double the next damage roll.
- Undo after Apply reopens the choice, so the "Applied" line never lies.
- Escape DCs ("escape DC 15") are not saves, so no Saved tick.
- An attack with no damage type must not reach the player's form as a wrong type silently.

### Task 1: Rules (`attack-rules.js`, `tests/monster-actions.test.js`, `tests/attack-rules.test.js`)

- [x] `actionDamageSave(desc, group)` → `{ ability, dc, half } | null`; `attackDamageGroup(text)` →
  `{ parts: [{ dice | flat, type }] } | null`, reading every part of a typed attack. Tests first.

### Task 2: GM picker (`app.js`, `combat-view.js`, `look.css`, `tests/pick-target.browser.test.js`)

- [x] `_applyTargetRows(req, rows)` shared with `applyCombatRequest`.
- [x] `_rollNextHtml(key)`, `rollTarget`, `rollTargetSaved`, `rollTargetAmount`, `applyRollDamage`, `pickRollAgain`.
- [x] Character attacks in the panel use the same rows (`data-type="attack"`) and show results in place.

### Task 3: Player "Send to GM" (`app.js`, same browser test)

- [x] `openSendRequestModal(prefill)`, `sendRollToGm`; button under the attacks table and on companion sheets.

### Task 4: Full suite, look at it in Chrome, bump `?v=`, update CLAUDE.md, commit.
