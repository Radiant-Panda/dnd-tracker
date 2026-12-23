# Redesign Stage 1: Safety Net Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make it impossible for redesign work to touch real campaign data or silently drop a feature.

**Architecture:** `practice.js` loads after the Firebase SDK and before `app.js`; in practice mode it removes the SDK and gives storage keys a prefix. A shared sample campaign drives a browser test that walks every screen and window, compares the actions and fields found with a saved baseline, and checks that looking never changes data.

**Tech Stack:** Vanilla JS, node, puppeteer-core 23 with Chrome.

**Spec:** `docs/superpowers/specs/2026-12-23-redesign-look-design.md`. Stages 2 to 6 each get their own plan when reached.

## Global Constraints

- Vanilla JS, no build step. No saved field renamed, moved or removed.
- Practice mode: `?practice=1`, on localhost only; never starts Firebase; never writes the normal storage keys; shows "Practice copy".
- A test may change how it finds something on screen, never what result it expects.
- `migrateCharacter` stays free of side effects. Nothing is pushed or deployed.

## Review Focus

- `?practice=1` on the live site: ignored, normal app, no "Practice copy" label (Task 1).
- Practice page reloaded: the practice copy is still there, normal keys untouched (Task 1).
- A wrong or damaged file chosen in practice: message, current data kept (Task 1).
- A window that only exists for some classes or states: covered by the sample campaign, and an opener that throws fails the test (Task 2).
- A feature moved to another tab or renamed on purpose: allowed only through an entry in `tests/inventory-moved.json` with a reason (Task 2).

### Task 1: Practice mode

**Files:** Create `practice.js`, `tests/practice.test.js`, `tests/practice.browser.test.js`. Modify `index.html` (script tag before `app.js`), `app.js` (storage keys, `_initFirebase`, `initData`, `openSetupLinkModal`), `tests/run-browser-tests.js`.

**Interfaces:** Produces `isPracticeUrl(hostname: string, search: string): boolean`, global `PRACTICE_MODE: boolean`, `practiceKey(key: string): string`, `practiceBanner(): void`.

- [ ] Unit test: true for `('localhost','?practice=1')`, `('127.0.0.1','?a=b&practice=1')`; false for the live host, `practice=0`, no query, `localhost.evil.com`. Run, see it fail.
- [ ] Write `practice.js`; unit test passes.
- [ ] Browser test over a local http server: `typeof firebase === 'undefined'`, `_fireDb === null`, no request to `googleapis.com`, "Practice copy" visible, an edit saves only under `practice_` keys, a normal key set beforehand is unchanged, reload keeps the edit, a bad file keeps the data; without the flag the banner is absent. Run, see it fail.
- [ ] Wire into `app.js` and `index.html`; test passes; commit.

### Task 2: Feature inventory

**Files:** Create `tests/sample-campaign.js`, `tests/inventory.browser.test.js`, `tests/inventory-baseline.json`, `tests/inventory-moved.json`. Modify `tests/run-browser-tests.js`.

**Interfaces:** Produces `installSample(page): Promise<void>` (adds in-page `sample.build()`, `sample.screens: [name, open()][]`), and in-page `collect(root): string[]`, returning entries such as `ch_field('name')` and `#dmg-inline`, with ids and numbers replaced by `#`.

- [ ] Sample campaign: a Druid/Wizard multiclass, Warlock, Fighter, Monk and 2014 Cleric with items, attunement, feats, conditions, companions; NPC with stat block; linked companion; fight with legendary actions, requests, undo; journal.
- [ ] Walk every view and window as GM, and the player view; an opener that throws, or a screen with no entries, fails.
- [ ] `node inventory.browser.test.js --write` saves the baseline; a normal run fails on anything missing that is not in `inventory-moved.json`.
- [ ] Prove it works: with one button removed in memory, the test reports exactly that entry; commit.

### Task 3: Unchanged data

**Files:** Modify `tests/inventory.browser.test.js`, `tests/inventory-baseline.json`.

- [ ] After one settling walk, a second walk leaves `JSON.stringify(db)` identical.
- [ ] The set of saved field paths matches the baseline; a missing path fails.
- [ ] Editing name, gold and HP each changes only that field; commit.
- [ ] Run all unit, browser and rules-independent tests; all pass.
