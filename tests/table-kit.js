// Shared by the 3D map's browser tests: a practice fight on a page with no access to the picture site.
const { launch, openApp } = require('./browser');
const { installSample } = require('./sample-campaign');
const wait = ms => new Promise(r => setTimeout(r, ms));
// A see-through 40 by 60 picture stands in for every 5etools one
async function tablePage(b, { width = 1440, height = 810 } = {}) {
  const pg = await b.newPage(), errs = [], asked = [];
  await pg.setViewport({ width, height });
  pg.on('pageerror', e => errs.push(e.message));
  await pg.setRequestInterception(true);
  let pic = null;
  pg.on('request', r => {
    asked.push(r.url());
    if (!/githubusercontent/.test(r.url())) return r.continue();
    return pic ? r.respond({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: pic }) : r.abort();
  });
  await openApp(pg); await installSample(pg);
  pic = Buffer.from((await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 60; const g = c.getContext('2d'); g.fillStyle = '#b33'; g.beginPath(); g.ellipse(20, 30, 18, 28, 0, 0, 7); g.fill(); return c.toDataURL(); })).split(',')[1], 'base64');
  await pg.evaluate(() => {
    document.getElementById('auth-gate').style.display = 'none'; ['app-header', 'app'].forEach(i => { document.getElementById(i).style.display = ''; });
    window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)];
    window.until = async (fn, ms = 6000) => { const end = Date.now() + ms; let v; while (!(v = await fn()) && Date.now() < end) await new Promise(r => setTimeout(r, 25)); return v; };
    window.fight = () => { sample.build(); IS_PLAYER_VIEW = false; _combatPreview = false; _reqList = []; closeModal(); currentCampaignId = 'c1'; _combatSel = null; showCampaign('c1', 'initiative'); return getInitiative(); };
    window.at = name => getInitiative().combatants.findIndex(c => c.name === name);
    window.cb = name => getInitiative().combatants[at(name)];
    window.press = (root, text) => [...root.querySelectorAll('button')].find(x => x.textContent.trim() === text).click();
    window.still = async () => { let n = -1; while (n !== tableView.framesDrawn) { n = tableView.framesDrawn; await new Promise(r => setTimeout(r, 120)); } };
  });
  return { pg, errs, asked };
}
function checker() {
  const s = { bad: 0, n: 0 };
  s.check = (name, cond, detail) => { s.n++; if (!cond) s.bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  → ' + String(JSON.stringify(detail)).slice(0, 500))); };
  setTimeout(() => { console.log('FAIL took longer than 90 seconds'); process.exit(1); }, 90000).unref();
  s.end = () => { console.log(`\n${s.n - s.bad}/${s.n} passed`); process.exit(s.bad ? 1 : 0); };
  return s;
}
module.exports = { launch, tablePage, checker, wait };
