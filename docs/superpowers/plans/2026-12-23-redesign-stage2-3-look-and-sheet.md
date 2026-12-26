# Redesign stages 2 and 3: the new look and the character sheet

> **For agentic workers:** use superpowers:executing-plans, natively in one session. Steps use checkboxes.

**Goal:** the approved look (fonts, frames, painted forest) across the app, and the character sheet in its new layout.

**Architecture:** `look.css` loads after `style.css` and holds the new look, so the old rules stay until stage 6 clears out dead ones. `look.js` holds drawing only (forest, lights, sparks, SVG frames) and knows nothing about saved data. The sheet's section functions in `app.js` stay; `renderCharacterSheet` arranges them into a top, a left column and five tabs. All five tab panels are always in the page and the closed ones have `hidden`, so code that looks up elements keeps working.

**Tech Stack:** vanilla JS and CSS, canvas 2D, puppeteer-core tests.

**Spec:** `docs/superpowers/specs/2026-12-23-redesign-look-design.md`

## Global Constraints

- Saved data keeps its shape. Only addition here: `ch.portraitTilt` (whole degrees, -180 to 180, missing means 0).
- Browser-kept settings go through `practiceKey()`: `dnd_calm_v1`, `dnd_sheet_tabs_v1`.
- No endless CSS animations. Lights at most 30 steps a second, stopped when the tab is hidden or Calm background is on.
- The forest is painted once per theme or window size.
- Corners are cut with `clip-path: polygon()`, never masks.
- Tests may change how they find something, never the result they expect.
- Typical frame under 16 ms in Firefox and Chrome at 1920 x 950, idle and scrolling.
- No push, merge or deploy.

## Decisions

- Tilt on companions and NPCs waits for stage 5, together with the Firestore rules. The framer hides Tilt for companions.
- The class pills stay at the top; pressing one opens its editor in Story.
- One shared amount field (`#hp-amount`) serves damage and healing, as in the mockup. Enter means damage.
- Current and maximum HP are typed in place. The "Edit Max HP" window goes; it is listed in `inventory-moved.json`.
- HP − and + take temporary HP first, stop at 0 and the maximum, and never count as a failed death save.
- Menu (theme, calm background, Export, Import, Sign out) arrives now because the header is on every screen.

## Review Focus

- Pressing − at 0 HP adds no failed death save.
- A character saved before the redesign (no `portraitTilt`) opens, and is not changed by looking at it.
- Blocked or broken browser storage: the sheet still opens on Actions.
- A very long character name, and four classes, still fit the top.
- A deleted character's remembered tab does no harm; an unknown tab name falls back to Actions.

### Task 1: Foundation

**Files:** create `fonts/`, `look.css`, `look.js`, `tests/look.browser.test.js`; modify `index.html`, `app.js` (old particles, `applyTheme`, theme menu, setup-view header), `firebase.json` if font caching needs it.

**Produces:** `Look.paint(theme, key)`, `Look.burst(x, y, color, gravity, count)`, `Look.calm` (get), `Look.setCalm(bool)`, `Look.paintCount`, `Look.ring({hp,max})`, `Look.emblem(shape)`, `Look.plaque()`, `Look.shade()`.

- [ ] Tests: the three font families load from the app and no request goes to Google Fonts; a forest is painted for each of the nine themes and only once per theme change; Calm stops the lights, is remembered, and is on by default with reduced motion; no running CSS animation is endless on any sample screen; Menu holds nine themes, Calm, Export, Import, Sign out.
- [ ] Run, see them fail, build, run until they pass. Commit.

### Task 2: Sheet layout and tabs

**Files:** modify `app.js` (`renderCharacterSheet`, section functions), `look.css`; create `tests/sheet-layout.browser.test.js`.

**Produces:** `SHEET_TABS = ['actions','spells','bag','features','story']`, `showSheetTab(tab)`, `_sheetTab(charId)`.

- [ ] Tests: five tabs, one open; each spec feature is inside its named place (table in the spec); the tab is remembered per character and survives bad storage; death saves show at the top only at 0 HP and always in Actions; pressing a class pill opens Story with the editor; spell emblems appear once per casting ability; nothing sticks out sideways at 1920, 1200 and 390 wide.
- [ ] Build, pass, commit.

### Task 3: Hit points and portrait

**Files:** modify `app.js`, `look.css`; extend `tests/sheet-layout.browser.test.js`.

**Produces:** `stepHP(delta)`, `setHP(field, value)` with field `currentHP` or `maxHP`; `ch.portraitTilt`.

- [ ] Tests: − takes temporary HP first, stops at 0, adds no failure at 0; + stops at the maximum and clears death saves when leaving 0; typing 999 becomes the maximum, typing nothing or letters changes nothing; dragging, wheel and sliders move the picture; tilt is saved, clamped, and absent on an untouched old character; Remove clears it.
- [ ] Build, pass, commit.

### Task 4: Check everything

- [ ] Look at every tab in several themes and at 1200 and 390 wide; fix what looks wrong.
- [ ] All unit and browser tests, inventory included, with every entry in `inventory-moved.json` explained.
- [ ] Time idle, scrolling, tab switch, HP press and theme change in Firefox and Chrome.
- [ ] Commit, then hand to Kiana in practice mode.
