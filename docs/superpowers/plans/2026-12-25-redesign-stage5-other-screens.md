# Redesign Stage 5: The Other Screens

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give the campaign, NPC, companion, journal and pop-up screens the approved look, with portraits on cards.
**Architecture:** NPC and companion pages use the sheet's own pieces (`cs-sheet`, `cs-top`, `Look.ring`, emblems).
Cards use one `_whoPic`. Look and small layout only; every action and field stays.
**Tech Stack:** vanilla JS, puppeteer-core and Firestore emulator tests.
**Spec:** docs/superpowers/specs/2026-12-23-redesign-look-design.md. Kiana also chose, on 2026-12-25,
portraits on character and NPC cards, with NPC cards more compact.

## Global Constraints
- No saved field renamed or removed. New: `portraitTilt` on NPCs and companions (range -180 to 180).
- `portraitTilt` is written only when it changes, so other picture saves work before the new rules are live.
- No endless animations. Nothing pushed, merged or deployed. `firestore.rules` must go out before the app.

## Review Focus
- A linked companion's HP and picture come from the companion card, not the stale NPC copy.
- A picture position from a player's browser is cleaned before it reaches a style.
- 0 HP and 0 AC show as 0. Typing HP updates the ring without losing the cursor.
- Long names, no picture, many NPCs, and a phone-width window.

### Tasks
- [x] 1. Tilt for companions and NPCs: `companion-rules.js`, `companion-templates-rules.js`, `firestore.rules`, framer; unit and rules tests.
- [x] 2. Cards and campaign screens.
- [x] 3. NPC page (`uploadNpcPortrait`, `adjustNpcPortrait`, `removeNpcPortrait`, `npcStepHP`) and companion sheet.
- [x] 4. Journal, pop-ups, creator, randomizer, sign-in; lift all text smaller than 0.88rem.
- [x] 5. Look at every screen on desktop and phone, time in Firefox, full suite, commit.
