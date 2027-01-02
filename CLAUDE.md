# Tiny Tome

A D&D campaign tracker (characters, spells, monsters, NPCs, sessions, combat) for a GM and their players.
Live at https://dungeons-and-dragons-edd42.web.app. It used to be called "D&D tracker"; always call it Tiny Tome.

## Stack

- Vanilla JS, no framework and no build step: `index.html`, `style.css`, `app.js` (very large; search it, don't read it whole).
- Pure rules modules load before `app.js` and are unit-tested: `*-rules.js`, `rules-text.js`.
- Firebase compat v9: Firestore, Storage, Auth. GMs sign in with Google; players use anonymous auth plus a `shareToken`; setup links use a `setupToken`.
- Game data lives in `data/` as generated JS or JSON. The source is the 5etools dataset at `C:\Users\Kiana\Downloads\5etools-src-main`.

## Running and testing

- Local preview: `npx serve -l 5173 .`. Only start it when asked; it has been killed by memory pressure before.
- Unit tests: `node tests/<name>.test.js`.
- Browser tests: `cd tests && node run-browser-tests.js`. They use puppeteer-core with Chrome and open `index.html` from disk, so no server is needed.
- Firestore rules tests (`tests/rules/`) need the Firestore emulator and Java 21+. This PC has Java 8, so use a portable Temurin 21 (download the Adoptium zip into the scratchpad; in Git Bash put its `bin` on PATH with a `cygpath -u` path, or firebase-tools still finds Java 8). Run: `cd tests/rules && npx firebase emulators:exec --only firestore --project demo-dnd "node combat-requests.rules.test.js && node companions.rules.test.js && node table.rules.test.js"`.
- Browser test gotchas: `await fetchAllSpells()` before casting (spells load lazily); `closeModal` only hides the modal (clear `#modal-content` yourself); `showConfirm` needs its `.btn-danger` clicked.
- Practice mode: `http://localhost:5173/?practice=1` runs without the database and with its own storage (`practice.js`). Use it for trying the redesign; plain localhost signs in to the REAL data.
- `inventory.browser.test.js` compares every action, field and saved-data path with `tests/inventory-baseline.json`. Never re-write the baseline to hide a loss: list intended moves in `tests/inventory-moved.json` with a reason. New windows go in `tests/sample-campaign.js`.
- Use TDD for new rules logic: put it in a `*-rules.js` module with a node test.

## 5e rules reference

Check rules questions against these instead of answering from memory. Both cover the 2014 and 2024 rules.

- **Readable Markdown (use this first):** `C:\Users\Kiana\5etools-for-claude\output\`. Start at `00-INDEX.md`. Folders: `spells/` (one file per level), `bestiary/` (one file per letter), `classes/` (one file per class and edition, e.g. `class-wizard-phb.md` vs `class-wizard-xphb.md`), `character/`, `items/`, `rules/`, `rulebooks/`, `adventures/`, `world/`, `misc/`. Each entry heading ends with its source code, e.g. `Fireball [PHB]` (2014) vs `Fireball [XPHB]` (2024). Grep the heading instead of reading whole files; they are large.
- **Raw 5etools JSON (what the build scripts read):** `C:\Users\Kiana\Downloads\5etools-src-main\data\`, e.g. `spells/`, `bestiary/`, `class/class-<name>.json`, `feats.json`, `races.json`, `backgrounds.json`, `items.json`, `optionalfeatures.json`. Text uses `{@tag ...}` markup.
- Neither is copied into this repo; it would bloat git and the hosting deploy.

## Regenerating data

- Class features: `node data/build-class-features.js && node data/inject-class-features.js`
- Class options: `node data/build-class-options.js`
- Rules-text markup (subclasses, feats, species, spells): `node data/update-rules-text.js`
- Official book imports: `node data/import-official-books.js [--dry] [spells|spells2014|feats|backgrounds|species|subclasses]`
- Cantrip damage (for scaling attack rows): `node data/build-cantrip-damage.js`
- Others: `build-spellcasting.js`, `build-proficiencies.js`, `build-item-weights.js`, `build-companion-templates.js`, `build-sidekicks.js`, `add-subclass-resources.js`
- `data/subclass_spells.js` also holds SUBCLASS_TABLES. Never rewrite it wholesale.
- `process-spells.js` reads `../dnd-data-main`, not 5etools.

## Key patterns

- Look: `look.css` loads after `style.css` and wins; `look.js` (global `Look`) paints the forest for each theme, the drifting lights, sparks, the HP ring and emblems. No endless CSS animations and no large blurs or masks: a pulsing glow once locked up the owner's PC in Firefox, and `look.browser.test.js` fails on any infinite animation. Fonts are in `fonts/`.
- Character sheet: the top (`renderSheetTop`), the side (abilities, saves, skills) and five tabs (`SHEET_TABS`, `showSheetTab`). After an HP change call `updateHPDisplay()`, which redraws only the top and hit dice. The open tab is kept per browser, never in campaign data.
- NPC page and companion sheet borrow the sheet's pieces (`cs-sheet`, `_pagePortraitHtml`, `_emblemHtml`). Cards use `_whoPic`. `screens.browser.test.js` fails on any text under 13.5px.
- Combat screen: drawn by `combat-view.js` (view state in memory only: `_combatSel`, `_combatPreview`, `_combatStatOpen`); the rules stay in `app.js`. Use `_asPlayer()` for what players may see, so "See what players see" stays honest. HP changes go through `_addUndo`/`_undoable`. Undo is offered only while nothing newer touched the same creature.
- Rolls in the fight: `_actionRolls` (memory only) holds each roll and who it hit. `_rollReq` gives the choice the same shape as a player's request, so `_reqTargetRows` and `_applyTargetRows` do the maths, log line and Undo for both. Characters' attacks in the panel are `.action-row`s with `data-type="attack"`. Players' rolls open the send form filled in (`sendRollToGm`). Never redraw the target list while a number is being typed; it swallows the press on Apply.
- Tabletop (the 3D map, a campaign tab of its own, `campaignTab: 'table'`; it works without a fight; players have it as Map): `table-rules.js` (pure sums and the cleaning of every stored record), `table-store.js` (reading and writing), `table-art.js` (finding, loading, shrinking pictures), `table-view.js` (the 3D scene and its controls), `table-maps.js` (Maps drawer), `table-build-rules.js` (pure: brushes, doors, what stops people, ready-made maps and random dungeons), `table-shapes.js` (the models: each thing is a list of parts with a material, and the drawn textures), `table-scenery.js` (where each model goes, the painted floor, the buttons' pictures), `table-build.js` (Build drawer), `table-stage.js` (scene pictures and speaking), `table-play-rules.js` (pure: what players are told about the map and may do on it), `table-share.js` (the GM's app showing the map and answering players), `table.css`. Design: `docs/superpowers/specs/2027-01-01-tabletop-design.md`; steps 1 (the map), 2 (the map builder) and 3 (players using the map) of 7 are built; step 4 is sight and fog.
  - Map records never go on the campaign, which is saved whole: GM-only ones are `campaigns/{id}/tableGm/{what}~{id}`, and players may open only `campaigns/{id}/table/{scene|stage|words|board|pic-…}`. Without a database (practice mode) the same records are in IndexedDB. Always go through `tableStore`. HP, conditions and turns come from the fight, never from the map.
  - Players on the map: `state/now.share` is the id of the map they see (it can differ from the one on the GM's table). `tableShare` writes the board from `playersBoard`, which lists every field by name; pieces are named by `pieceMark`, never by id. Players never write the map: they send an ask (`tableAsks`, `_askStore`), the GM's app checks it with `answerAsk` and moves the piece, and the board's `done` list says how it went. The player's page uses the same rules (`mayMove`, `playerReach`, `doorRefusal`), so anything new a player can do goes in `table-play-rules.js` first. In `table-view.js`, `me()` means a player's page, where `data` is made from the board. There is no fog yet: players see the whole shown map.
  - There is one canvas and one WebGL context for the life of the page. `renderApp()` replaces the HTML and `mountTable()` puts the same canvas back. Frames are drawn only when something changes (`draw()`); never add a loop that always runs. three.js (`lib/three.min.js`, r159) loads the first time a map opens.
  - Monster pictures come from the 5etools picture site one at a time, when needed, and are then kept in the GM's own records. Never commit art. `data/monster-art.json` says which file each monster uses (rebuild with `node data/build-monster-art.js`). The app's own drawing stands in when a picture can't be had.
  - What players see of a speaker is the name shown, a small copy of the picture and a random id: never a record id, a file name or a picture address. The stage lives outside `#app`, so redraws don't disturb typing.
  - What is built is six strings on the map record (`floor`, `rugs`, `things`, `tops`, `sides`, `turns`): one letter a square, rows joined by `/`, `''` when empty. Read with `builtAt`/`thingAt`/`floorAt`, change only through `brush`, `pressDoor` or `readyMap`, and never mutate. `cleanMap` crops and pads, so resizing needs no other code. A new thing needs a letter in `TABLE_LAYERS` and `BUILD_THINGS`, a model in `table-shapes.js`, a button in `BUILD_PAGES` (grouped by place; a thing may be on two pages), and a place in `_TB_TALL` if it stops people; `SCENERY_TOP` says how high someone stands on it. Never reuse or change a letter: saved maps hold them. Plain letters have run out, so newer things use Greek and Cyrillic ones.
  - Long tables, counters, pews and sofas join side by side (`joinOf`, `_TB_JOIN`); pews and sofas have a left and a right end model. Rugs are painted on the ground, one blob of touching squares at a time.
  - `table-ground.js` (global `groundArt`) paints the ground: a seamless tile for each floor, worked out in code on first use (no picture files), soft edges, and the rug designs. During a stroke only the squares named by `groundArt.changed` are painted and sent to the graphics card (`sendPart`), so anything new that paints further than its own square must be allowed for there.
  - A map picture's size is `across` (squares, with parts) plus `nudgeX/Z`; `w` and `h` are the nearest whole board. "Line up with a box" is `tableView.lineUp/lining` and the sums are `lineUp` and `pictureFit` in `table-rules.js`.
  - `mapBlocked(map)` gives the one set that `reachable`, `fitsAt` and `placeNear` take: `x,z` for a square, `x,z|t` and `x,z|s` for thin walls. Free movement ignores it on purpose.
  - Each kind of thing is one `InstancedMesh`; don't add a mesh per square or a real light per torch (the glow is painted on the ground until the lighting step).
  - `table-play.browser.test.js` joins a GM's page and a player's page with `joinPages` (`tests/fake-firebase.js`).
  - Tests use `tests/table-kit.js`, which answers for the picture site, so they never go online.
- Portraits: `portraitX/Y/Zoom/Tilt` go through `_portraitPose`, which cleans the numbers. Companions and NPCs use the same tools (`_portraitTarget`); a linked NPC's picture and HP live on the companion card. `portraitTilt` on companions is written only when it changes (`_tiltPatch`), and needs the matching `firestore.rules` live first.
- `migrateCampaign(c)` and `migrateCharacter(ch)` handle data migrations. `migrateCharacter` must stay side-effect free: a `saveData` call inside it once wiped data on load.
- Resources: `syncClassResources(ch)` runs on every render and never refills `current`.
- Subclass state lives in both `ch.subclass` and `ch.classes[i].subclass`. Always change it through `applySubclassForClass`.
- Spells: `spells.json` holds both editions. Use `_spellByName` / `getMergedSpells(ch)` / `fullSpellData(sp, ch)`; stored spell copies only contribute `_`-prefixed flags.
- What a character knows, has prepared and gets free is worked out by `spellbookView` (`spellbook-rules.js`, pure, tested in `tests/spellbook.test.js`). Never read `spells.known`/`prepared` directly: use `_book(ch).entries`. Free class and subclass spells come from `data/granted_spells.js` (rebuild with `node data/build-granted-spells.js`) and are never saved on the character; only swaps are (`spells.swaps`). `SUBCLASS_SPELL_LISTS` is no longer read by the app.
- Species and feat spells work the same way, from the hand-written `data/trait_spells.js` (rules text, because 5etools' structured data misses rest limits; tested in `tests/trait-spells.test.js`). They follow the character level. The lineage is in `terrainPicks`, the ability in `spells.traitAbility`, free casts used in `spells.freeUsed`. A new spell feat goes there, not in `SPELL_FEAT_CONFIG`, which copies spells onto the sheet and only serves the older feats.
- `spells-view.js` draws the Spells tab, Choose spells and the casting window. Slot totals changed by hand live in `spells.slotExtra`/`pactExtra`; call `captureSlotExtra(ch)` before changing class, subclass or level.
- Species: use `_speciesPool()` / `_findSpecies(name, ed)`.
- Typed fields autosave through `_queueSave()`.
- Combat: linked characters, NPCs, and companions are the source of truth (`_syncLinkedCombatants`). `combatLog()` re-syncs linked rows, so write to a linked card before logging.
- NPC page (`kinds-view.js`, rules in `companion-kind-rules.js`): `npc.kind` says what someone is (person, creature, class, custom). The GM's app works the numbers out and stores an ordinary `statBlock`, `ac` and `maxHP`, so combat and the player view know nothing about kinds. `refreshCompanionKinds()` runs in `saveData` and after remote changes; never call it from `migrateCharacter` or while drawing. No `kind` means an NPC from before: never recalculate it.
- Shared companions: read owners through `companionOwnerIds()`. Removing anyone must go through `_setOwners`, which gives the card a new id so their access ends. Player writes go through `mergeCompanionChange` in a transaction, because two players can change one card at once.
- The GM's own stat blocks are in `db.statBlocks` (`users/{gm}/statBlocks`), never on the campaign, which players can read. New blank databases come from `_blankDb()`.
- Players never read the campaign record. The GM's app writes them a copy, `campaigns/{id}/shared/campaign` (`player-copy-rules.js`, `_writePlayersCopies`), listing every field by name, so new campaign fields stay private unless added there. Setup links are checked through `setup/{token}`. No character ids in anything players read: rows carry a `rowMark`, and a companion's owners are kept on the NPC (`ownerCharIds`), with only `ownerCount` on the card in the database.
- `tests/player-copy.browser.test.js` and `tests/saves.browser.test.js` run real GM, player and setup pages against a pretend Firestore (`tests/fake-firebase.js`).
- Saving: `_dbSnap` is each record as the database last had it; records that differ are written. Everything that arrives goes through `_onRemote`, which joins it with unsaved edits (`mergeChanges`). Never call `_takeSnapshot(db)` after start-up: it marks unsaved edits as saved.
- Session Kit: `session-rules.js` (pure), `session-store.js` (records beside campaigns and characters, never in `db`), `session-view.js`, `session.css`. What a player was sent is `characters/{id}/mail`; their answers are `replies`, checked by `cleanReply` and then deleted; the GM's history is `campaigns/{id}/log`. Never put a DC or another player's name in `mail`. Folders and "not kept" are `handoutShelf` on the character. Deleting, exporting and importing must include these records (`sessionStore.remove/exportAll/importAll`).
- Session Kit rules and pages must not be deployed before the campaign lock (`!exists(.../shared/campaign)`) is live.
- Anything a player can write (player view, companions) must be sanitized and escaped (`esc()`). An XSS was found here before.
- Combat requests (players send damage/healing): records in `users/{gm}/campaigns/{id}/combatRequests`, wrapped by `_reqStore` (tests swap in an in-memory store). Maths and checks in `damage-rules.js`; the GM re-checks every request with `sanitizeRequest` and drops requests whose doc id isn't `[A-Za-z0-9_-]` (ids go into onclick handlers). Rows are addressed by `cb.id` and fights by `init.combatId`, which only the GM assigns (`_ensureCombatIds`). Firestore rules can't check every target/part (1,000-expression limit), so keep per-item checks in `sanitizeRequest`.
- Attacks: rows with `auto: true` get bonus and damage from level and ability scores on every render (`_syncAutoAttacks`, maths in `attack-rules.js`). Weapons keep `dice`/`dmgType` (or `unarmed`), cantrips keep `cantrip` (data in `data/cantrip_damage.js`). Typing over bonus or damage sets `auto: false`; `addAttack` rows start manual. `_migrateAutoAttacks` converts old weapon-picker rows (bare dice like "1d8 slashing").
- `String.replace` treats `$'`, `$&` and `` $` `` in the replacement as patterns; use a function replacement when the new text holds `$` (a rules edit got mangled this way).
- Sign-in: `signInWithGoogle` must open exactly one popup straight from the click, with no `await` before it.

## Deploying

- Deploys are outward-facing. Always ask the user first.
- Bump the `?v=` query on every changed asset in `index.html` (`app.js?v=`, `style.css?v=`, data files) before deploying. JS/CSS are cached for an hour, and only `/` and HTML are no-cache.
- `firebase deploy --only hosting`, or add `firestore:rules` when the rules changed.
- Hosting ignore must keep both `**/.*` and `**/.*/**` so `.git` is never published.

## Git

- `master` is the default branch. Start feature work on a branch.
- The default git/gh account on this PC (`ckiana`) has no access to the repo. Push as the owner:
  `git -c credential.helper= -c 'credential.helper=!f() { test "$1" = get && echo username=x-access-token && echo "password=$(gh auth token --user Radiant-Panda)"; }; f' push`
- The user merges PRs on GitHub themselves.
- `core.autocrlf=true`: checkout and stash turn files into CRLF. Edit scripts must normalise `\r\n` before exact-text matching.

## Specs and plans

Feature specs and plans are in `docs/superpowers/specs/` and `docs/superpowers/plans/`.

## Preferences

- Desktop comes first. Phone layout isn't a priority, but new UI should still work on phones where that's cheap: no fixed widths that force sideways scrolling, and tap targets that work without hover. Small overflow (about 14px at 390px wide) is known and acceptable.
- Keep it vanilla JS.
