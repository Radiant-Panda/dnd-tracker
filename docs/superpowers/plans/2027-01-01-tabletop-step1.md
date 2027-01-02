# Tabletop step 1 (map, pieces, scene pictures, speaking) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The GM gets a 3D Map view of the current fight with real art, and can show pictures and speaking characters on players' screens.

**Architecture:** Pure rules, storage, art loading and the 3D scene are four new files; `app.js` only gets hooks. Map data lives in small records beside the campaign, never inside it. The 3D library loads the first time a map opens.

**Tech Stack:** Vanilla JS, no build step. three.js r15x global build, copied from `~/solo-campaign/scenes/lib/three.min.js` with its licence. Firebase compat 9.23. Node `assert` tests, puppeteer-core browser tests, Firestore emulator rule tests.

**Spec:** `docs/superpowers/specs/2027-01-01-tabletop-design.md` (step 1). Look and feel: `tabletop-mockups/tabletop-v4.html`. Read its code for working versions of the art cut-outs, scene fitting and stage; do not paste it in whole.

## Global Constraints

- **Before Task 3:** merge `companion-kinds` and the other session's `player-safe-copy` into this branch. Tasks 1 and 2 add only new files and do not wait. Never deploy from a branch without both.
- Draw only when something changes. No endless animation, no large CSS blurs. `look.browser.test.js` must keep passing.
- Text is never under 13.5px. Fonts come from `fonts/`: Almendra for names and titles only.
- HP, conditions and turns are never stored on the map. They are read from the fight through `cb.id`.
- Pictures stored in a record: under 900 KB, long side at most 2048 px. Piece art: long side at most 512 px.
- Nothing a player can read may hold a monster's real name when the GM has changed "Name shown", or any stat, note or exact monster HP.
- 5etools art is fetched one monster at a time and saved with the campaign. Never commit art files.
- Bump `?v=` on every changed asset in `index.html`. Ask Kiana before any push, merge or deploy. Rules go live before hosting.
- Never rewrite `tests/inventory-baseline.json`. New windows go in `tests/sample-campaign.js`.

## Review Focus

1. A creature leaves the fight, or combat ends, while its piece is selected or being dragged: the map carries on, no error (Task 5).
2. The app redraws (`renderApp`) during a drag or while typing a speaker's words: the drag and the typing survive, and no second canvas appears (Tasks 4 and 7).
3. A very tall, very wide, tiny, see-through or broken picture file: shown whole, or refused in plain words (Tasks 2 and 7).
4. The art site is down or offline: the creature drawing stands in and nothing waits (Task 2).
5. Two copies of Tiny Tome open on the same campaign: a move in one shows in the other and neither overwrites the fight (Task 3).

## Files

| File | Job |
|---|---|
| `table-rules.js` | Pure sums: size, speed, reach, placing, cleaning stored data |
| `table-art.js` | Finds, loads, shrinks and cuts out pictures |
| `table-store.js` | Reads and writes map records; stand-in for practice mode and tests |
| `table-view.js` | The 3D scene and the map's controls |
| `table-stage.js` | Scene pictures and speaking, for the GM and for players |
| `table.css` | Styles for all of the above, loaded after `look.css` |
| `data/build-monster-art.js`, `data/monster-art.json` | Which 5etools picture each monster uses |
| `lib/three.min.js` | The 3D library |

---

### Task 1: Map rules

**Files:** Create `table-rules.js`; Test `tests/table-rules.test.js`

**Interfaces, produces** (globals, and `module.exports` for node, like `attack-rules.js`):
- `pieceSize(sizeText) -> 1|2|3|4` (squares along a side), `walkSpeed(speed) -> number` (feet)
- `squareKey(x, z) -> 'x,z'`, `pieceSquares({x, z, size}) -> [[x, z], ...]`
- `fitsAt(piece, x, z, board, others, blocked) -> boolean`; `board` is `{w, h}`, `blocked` a `Set` of keys
- `reachable(piece, feet, board, others, blocked) -> Map<key, {feet, from}>`, `pathTo(map, key) -> [[x, z], ...]`
- `placeNear(piece, x, z, board, others, blocked) -> [x, z] | null`
- `cleanMap(raw) -> map`, `cleanPiece(raw, board) -> piece`

- [ ] **Step 1: Write the failing tests**

```js
assert.deepStrictEqual(['Tiny','Small','Medium','Large','Huge','Gargantuan','Medium or Small','',undefined].map(T.pieceSize), [1,1,1,2,3,4,1,1,1]);
assert.deepStrictEqual(['30 ft., fly 60 ft.', 'walk 40, swim 30', { walk: 50 }, { walk: { number: 25 } }, 35, '', 'fly 60 ft.'].map(T.walkSpeed), [30,40,50,25,35,30,0]);
const board = { w: 10, h: 10 }, p = { id: 'a', x: 5, z: 5, size: 1 };
const r = T.reachable(p, 10, board, [], new Set());
assert.strictEqual(r.get('7,7').feet, 10);                 // diagonals cost 5 ft
assert.ok(!r.has('8,5'));
assert.strictEqual(T.reachable(p, 30, board, [], new Set(['4,4','4,5','4,6','5,4','5,6','6,4','6,5','6,6'])).size, 1); // walled in
assert.ok(!T.fitsAt({ ...p, size: 2 }, 9, 9, board, [], new Set()));            // would hang off the edge
assert.ok(!T.fitsAt(p, 2, 2, board, [{ id: 'b', x: 1, z: 1, size: 2 }], new Set()));
assert.ok(T.fitsAt(p, 2, 2, board, [{ id: 'b', x: 2, z: 2, size: 1, down: true }], new Set()));   // a fallen body does not block
assert.deepStrictEqual(T.pathTo(r, '7,7'), [[5,5],[6,6],[7,7]]);
const m = T.cleanMap({ w: 999, h: 'x', ground: 'evil', name: 'a'.repeat(500) });
assert.deepStrictEqual([m.w, m.h, m.ground, m.name.length], [40, 16, 'grass', 80]);
assert.deepStrictEqual(T.cleanPiece({ id: 'a', x: -3, z: 1e9, size: 9 }, board), { id: 'a', x: 0, z: 6, size: 4 });
```
Also: `placeNear` returns null on a completely full board.

- [ ] **Step 2:** Run `node tests/table-rules.test.js`. Expected: fails, module not found.
- [ ] **Step 3:** Write `table-rules.js`. Defaults: 22 by 16 squares, limits 4 to 40, speed 30 when none is given. Grounds: `grass stone sand snow forest picture`. `reachable` is breadth-first.
- [ ] **Step 4:** Run again. Expected: all pass.
- [ ] **Step 5:** Commit "Tabletop rules: sizes, speed, reach and placing".

### Task 2: Real art

**Files:** Create `data/build-monster-art.js`, `data/monster-art.json`, `table-art.js`; Test `tests/monster-art.test.js`, `tests/table-art.browser.test.js` (add it to `run-browser-tests.js`)

**Interfaces, produces:**
- `monster-art.json`: `{ "<name>|<book>": "<path without .webp>" }` using the app's book codes from `monsters-index.json`
- `artUrl(name, book) -> string | null`; base `https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/`
- `loadArt(src, {max = 512}) -> Promise<{canvas, w, h, cutOut}>`: trimmed of empty edges; `cutOut` is true when more than 1.5% of it is see-through; rejects with an `Error` whose message can be shown to a person
- `shrinkPicture(file, {max = 2048, bytes = 900000}) -> Promise<{data, w, h}>`

- [ ] **Step 1: Write the failing node test:** every one of the 1,067 index monsters has a path; `Dire Wolf|XMM` is `bestiary/XMM/Dire Wolf`; at least 795 paths are illustrations (not under `bestiary/tokens/`); no path contains `..` or starts with `http`.
- [ ] **Step 2:** Run `node tests/monster-art.test.js`. Expected: fails, file missing.
- [ ] **Step 3:** Write the build script. Take the first illustration from the `fluff-bestiary-*.json` files, resolving `_copy` and its `_mod.images`; otherwise `bestiary/tokens/<SOURCE>/<name>`, with the name turned into a file name the way 5etools' `Parser.nameToTokenName` does. Run it.
- [ ] **Step 4:** Run the node test. Expected: passes.
- [ ] **Step 5: Write the failing browser test** with pictures drawn in the page: a see-through one gives `cutOut: true` and loses its empty edges; a solid 3000 by 500 one gives 512 by 85 and `cutOut: false`; `shrinkPicture` of a noisy 4000 by 4000 picture is at most 900,000 characters; a text file renamed `.png` rejects with "That file isn't a picture Tiny Tome can read."; an unreachable address rejects within 10 seconds.
- [ ] **Step 6:** Write `table-art.js`. Use `crossOrigin = 'anonymous'` for web addresses. Lower quality first, then size.
- [ ] **Step 7:** Run `cd tests && node run-browser-tests.js table-art.browser.test.js`. Expected: passes.
- [ ] **Step 8:** By hand, load a few illustrations and a few tokens from the real site and note any misses in the commit message. Commit "Monster art from 5etools, fetched one at a time".

### Task 3: Storage

**Files:** Create `table-store.js`; Modify `app.js` (`_deleteCampaignData`, `exportData`, `importData`), `firestore.rules`; Test `tests/table-store.browser.test.js`, `tests/rules/table.rules.test.js`

**Interfaces:**
- Consumes: `cleanMap`, `cleanPiece`
- Produces `tableStore`, every method taking `(gmUid, campId, ...)`: `watch(what, onData) -> stop`, `save(what, id, data)`, `remove(what, id)`, `all() -> Promise<object>`, `removeAll()`. `what` is `maps | pictures | pieces | art | scenes | live`
- Paths under `users/{gm}/campaigns/{id}/`: `live` is `table/{id}` (players may read); all the others are `tableGm/{what}~{id}` (GM only)
- Without a database (practice mode, signed out) it keeps the same data in IndexedDB, under a name passed through `practiceKey`

- [ ] **Step 1: Write the failing rule tests:** a player with the share link can `get` `table/scene` and `table/stage`; cannot write them; cannot get or list anything in `tableGm`; a signed-out visitor can read nothing; the GM can do all of it.
- [ ] **Step 2:** Add the rule: `match /users/{gmId}/campaigns/{campaignId}/table/{doc} { allow get: if request.auth != null; }`. `tableGm` needs none, because only the owner's rule covers it. Run the rule tests (command in CLAUDE.md, with this file added). Expected: pass.
- [ ] **Step 3: Write the failing browser test:** save and watch each kind; a second watcher hears a change made by the first; saving a piece leaves `db.campaigns` unchanged; export then import brings back maps, pictures, art and scenes; deleting a campaign leaves no records; an export file made before this version still imports.
- [ ] **Step 4:** Write `table-store.js` and the `app.js` hooks. The export gains one key, `table`. Practice mode must make no request to Google.
- [ ] **Step 5:** Run the new tests plus `practice.browser.test.js`. Expected: pass. Commit "Keep maps, pieces and pictures beside the campaign".

### Task 4: The Map view

**Files:** Create `table-view.js`, `table.css`, `lib/three.min.js`, `lib/three-LICENSE.txt`; Modify `combat-view.js` (`renderInitiativeTracker`), `app.js` (`renderApp`), `index.html`; Test `tests/table-view.browser.test.js`

**Interfaces, produces:**
- `tableMode() -> 'list' | 'map'`, `setTableMode(mode)`, kept per browser through `practiceKey('table_mode')`
- `renderTable(init) -> html` holding `<div id="table-slot">`; `mountTable()` is called after every `renderApp` and puts the one canvas back
- `tableView`: `{select(cbId), refresh(), framesDrawn, close()}`

- [ ] **Step 1: Write the failing browser test** using `sample-campaign.js`: List is the default and unchanged; switching to Map loads the library once; after 20 `renderApp()` calls there is still one canvas and the same WebGL context; `framesDrawn` does not change over 1 second of doing nothing; every combatant has a portrait in the turn row; the current one is marked; pressing Next turn moves the mark; HP steps change the real fight; with WebGL switched off the page says "This browser can't show the 3D map. The list still works." and List works; players have no Map switch in this step.
- [ ] **Step 2:** Run it. Expected: fails.
- [ ] **Step 3:** Build the view to match mockup 4: map edge to edge, icon rail (Move, Picture, Speak, Maps, Undo, Above), portrait turn row, selected creature's card. **Full panel** on the card opens today's `_combatPanelHtml` in the side drawer, so attacks and targets are reused as they are. Pieces are cut-outs or cards from Task 2, with an HP ring. Art order: own portrait, uploaded monster picture, 5etools, `Look.creature` drawing.
- [ ] **Step 4:** Check early that a portrait kept in Firebase Storage can be drawn in 3D from `localhost` and from the live address. If the browser refuses, use the creature drawing and ask Kiana about the one-time storage setting.
- [ ] **Step 5:** Run the new test, `combat.browser.test.js`, `combat-layout.browser.test.js` and `look.browser.test.js`. Expected: pass. Commit "Map view of the fight".

### Task 5: Moving pieces

**Files:** Modify `table-view.js`, `table.css`; Test `tests/table-move.browser.test.js`

**Interfaces:** Consumes Tasks 1, 3 and 4. A piece record is `{x, z, size, used, turn}`; `used` is feet moved in `turn`, which is `"<round>:<cbId>"`.

- [ ] **Step 1: Write the failing browser test:** click a lit square to move; drag does the same; the label shows feet; 15 ft used leaves 15 of 30; Dash doubles it; a new turn resets it; the GM can drop a piece beyond its speed by turning on Free movement; Undo restores square and feet, and is empty after the turn changes; creatures not placed yet wait in a tray and can be dragged on, or all placed with **Place everyone**; size can be changed on the card.
- [ ] **Step 2:** Add the Review Focus tests: remove the dragged creature from the fight mid-drag; end combat with one selected; call `renderApp()` mid-drag and finish the drag.
- [ ] **Step 3:** Run. Expected: fails. Build it. A click is under 6 px of movement. Save only when a piece is dropped.
- [ ] **Step 4:** Run. Expected: pass. Commit "Move pieces, with speed, dash and undo".

### Task 6: Maps and your own pictures

**Files:** Modify `table-view.js`, `table.css`; Test `tests/table-maps.browser.test.js`

- [ ] **Step 1: Write the failing browser test:** make a map from plain ground, the forest, or a picture; rename, copy and delete (delete asks first); exactly one map is on the table; each map remembers its own piece positions; for a picture, squares across and the two nudges change the grid and survive a reload; a 4000 by 3000 picture is stored under the limit; a broken file shows the message from Task 2 and keeps the current map.
- [ ] **Step 2:** Run. Expected: fails. Build it. Nudges are fractions of a square, from -0.5 to 0.5.
- [ ] **Step 3:** Run. Expected: pass. Commit "Maps list and your own map pictures".

### Task 7: Scene pictures and speaking

**Files:** Create `table-stage.js`; Modify `table.css`, `app.js` (player listeners, `_pvListeners`); Test `tests/table-stage.browser.test.js`

**Interfaces, produces:** `live/scene` is `{on, title, fill, data, w, h}`; `live/stage` is `{people: [{id, name, pic, card}], speaker, words}`. `id` is random, never a `cb.id`. `fitPicture(picW, picH, boxW, boxH) -> {w, h}`, at most 2.5 times its real size.

- [ ] **Step 1: Write the failing tests.** `fitPicture(1700,1117,1372,600)` is 913 by 600; `(850,2513,1372,680)` is 230 by 680; `(100,100,1000,1000)` is 250 by 250. In the browser, for tall, wide, very wide and tiny pictures at 1440 by 810 and 390 by 800: the whole picture is on screen and never overlaps its title. Fill screen covers the window. GM: up to 4 people, pressing one makes them the speaker, pressing the speaker sends them off, a fifth replaces the longest-standing quiet one.
- [ ] **Step 2:** Add the player tests: both appear in the player view whichever tab is open; a player can shrink the picture and open it again; joining late shows the current one; words typed by the GM are escaped; the stored records contain the shown name and not the real one; typing survives a `renderApp()`.
- [ ] **Step 3:** Run. Expected: fails. Build it to match mockup 4. The colour wash is a 12 by 8 copy stretched up, not a CSS blur. Words are saved 400 ms after typing stops.
- [ ] **Step 4:** Run. Expected: pass. Commit "Show pictures and speaking characters to players".

Players bringing up their own character needs a request from player to GM, so it moves to step 3 with the other player actions.

### Task 8: Finish

- [ ] **Step 1:** Add the new windows to `tests/sample-campaign.js`. Run every node test, the whole browser suite and the rule tests. Expected: all pass, with no inventory losses.
- [ ] **Step 2:** In Firefox with 25 pieces and a 2048 px map: under 16 ms a frame while turning, nothing drawn while idle, and memory steady after opening and closing the map 20 times.
- [ ] **Step 3:** Update `CLAUDE.md` (files, records, the one-canvas rule, art fetching) and bump versions. Commit.
- [ ] **Step 4:** Kiana tries it in practice mode. Fix what they find. Ask before pushing, merging or going live; rules first, then hosting.
