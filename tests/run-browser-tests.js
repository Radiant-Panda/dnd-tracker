// Runs the browser tests. They open index.html from disk (see browser.js), so no server is needed.
//   cd tests && npm i --no-save puppeteer-core@23 && node run-browser-tests.js [test files...]
const { spawnSync } = require('child_process');
const path = require('path');

const tests = process.argv.slice(2).length ? process.argv.slice(2)
  : ['class-switch.browser.test.js', 'features.browser.test.js', 'rules-text.browser.test.js', 'books.browser.test.js',
     'spells.browser.test.js', 'proficiencies.browser.test.js', 'sheet.browser.test.js', 'combat.browser.test.js', 'npc.browser.test.js', 'auth.browser.test.js', 'companion.browser.test.js', 'own-companions.browser.test.js',
     'combat-requests.browser.test.js', 'player-save.browser.test.js', 'attacks.browser.test.js', 'practice.browser.test.js', 'look.browser.test.js', 'sheet-layout.browser.test.js', 'combat-layout.browser.test.js', 'pick-target.browser.test.js', 'screens.browser.test.js', 'inventory.browser.test.js', 'spells-page.browser.test.js', 'companion-kinds.browser.test.js', 'player-copy.browser.test.js', 'saves.browser.test.js', 'session.browser.test.js', 'table-art.browser.test.js', 'table-store.browser.test.js', 'table-view.browser.test.js', 'table-move.browser.test.js', 'table-maps.browser.test.js', 'table-build.browser.test.js', 'table-stage.browser.test.js', 'table-late.browser.test.js', 'table-play.browser.test.js'];

let failed = 0;
for (const t of tests) {
  console.log(`\n── ${t}`);
  const r = spawnSync(process.execPath, [path.resolve(__dirname, t)], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} browser test file(s) failed` : '\nAll browser tests passed');
process.exit(failed ? 1 : 0);
