// ── Scene Pictures and Speaking ──────────────────────────────────────────────
// What the GM shows everyone: a picture that sets the scene, and up to four people on stage while they talk.
// The same code draws it for the GM and for players. It lives outside #app, so redrawing the app never touches
// it: a line being typed stays put.
//
//   live/scene  { on, id, title, fill, data, w, h }        id is the prepared picture's own random id
//   live/stage  { people: [{ id, name, pic, card }] }      id is random, name is the name shown
//   live/words  { speaker, words }                         small, because it changes with every line
//
// Players can open all three, so nothing else about anyone may go in: no real names, no file names, no record ids,
// and no picture addresses (those can hold an id).

const stageView = (() => {
  const nothing = () => ({ scene: null, stage: { people: [] }, words: { speaker: '', words: '' } });
  const clean = { scene: cleanShown, stage: cleanStage, words: cleanWords };
  let now = nothing(), gm = '', camp = '', key = '', stops = [], small = false, casting = false, heard = false;
  let asked = 0;   // raised by every show and stop, so a picture that loads late can tell it is no longer wanted
  let busy = {}, timers = {}, prepared = null, uploads = [], coming = new Set(), root = null, el = {}, drawn = {};
  const isGm = () => !IS_PLAYER_VIEW, any = () => !!now.scene || now.stage.people.length > 0;

  // ── Saving and hearing ──
  const oops = e => { console.warn('[Stage]', e); showToast(esc(e.message || 'That did not work.')); };
  const notSaved = e => { console.warn('[Stage] Not saved:', e); showToast('Players may not see this: it could not be saved.'); };
  // While something of ours is on its way, older news about it is ignored
  function keep(id, delay = 0) {
    clearTimeout(timers[id]?.t);
    const g = gm, c = camp, mine = busy, n = mine[id] = (mine[id] || 0) + 1;
    const go = () => {
      delete timers[id];
      const d = now[id], empty = id === 'scene' ? !d : id === 'stage' ? !d.people.length : !d.speaker;
      return (empty ? tableStore.remove(g, c, 'live', id) : tableStore.save(g, c, 'live', id, d)).catch(notSaved).then(() => { if (mine[id] === n) mine[id] = 0; });
    };
    if (delay) timers[id] = { t: setTimeout(go, delay), go }; else { delete timers[id]; go(); }
  }
  function flush() { Object.values(timers).forEach(x => { clearTimeout(x.t); x.go(); }); timers = {}; }
  function hear(rows) {
    const had = any(), was = now.scene?.id;
    for (const id of Object.keys(clean)) if (!busy[id]) now[id] = clean[id](rows[id]);
    // Players get a new picture full size. The GM who comes back to something already showing gets it small, out of the way.
    if (!isGm()) { if ((now.scene && now.scene.id !== was) || !had) small = false; }
    else if (!heard) small = any();
    heard = true; if (!any()) small = false;
    draw();
  }
  function join(g, c) { leave(); gm = g; camp = c; key = g + '/' + c; stops = [tableStore.watch(g, c, 'live', hear)]; return leave; }
  function leave() {
    flush(); stops.forEach(f => f()); stops = []; now = nothing(); busy = {}; key = camp = gm = '';
    small = casting = heard = false; prepared = null; uploads = []; coming = new Set(); draw();
  }
  // The GM's app calls this after every redraw
  function mount() {
    if (IS_PLAYER_VIEW || IS_SETUP_VIEW) return;
    const c = currentView === 'campaigns' ? '' : currentCampaignId || '';
    if (!c) { if (key) leave(); } else if (key !== _FS_USER + '/' + c) join(_FS_USER, c); else if (casting) draw();
  }

  // ── Prepared pictures ──
  function scenes() {
    if (!prepared && camp) { prepared = {}; stops.push(tableStore.watch(gm, camp, 'scenes', all => { prepared = all; draw(); if (document.querySelector('.tbl-scenes')) renderApp(); })); }
    return Object.entries(prepared || {}).map(([id, s]) => ({ id, ...s })).sort((a, b) => a.id < b.id ? -1 : 1);
  }
  async function addScene(file) {
    if (!file) return;
    const g = gm, c = camp, id = uid(), picture = uid();
    showToast('Getting your picture ready', 2500);
    const pic = await shrinkPicture(file), thumb = (await shrinkPicture(file, { max: 240, bytes: 30000 })).data;
    await Promise.race([tableStore.save(g, c, 'pictures', picture, pic), new Promise(r => setTimeout(r, 4000))]);   // offline, the save waits by itself
    await tableStore.save(g, c, 'scenes', id, { title: '', picture, thumb, fill: false });
  }
  function editScene(id, change) {
    const s = { ...prepared?.[id], ...change }; if (!prepared?.[id]) return;
    prepared = { ...prepared, [id]: s }; tableStore.save(gm, camp, 'scenes', id, s).catch(notSaved);
    if (now.scene?.id === id) { now.scene = cleanShown({ ...now.scene, title: s.title, fill: s.fill }); keep('scene'); draw(); }
  }
  async function dropScene(id) {
    const g = gm, c = camp, s = prepared?.[id]; if (!s) return;
    if (now.scene?.id === id) stop(); else asked++;
    prepared = { ...prepared }; delete prepared[id];
    const used = [...Object.values(prepared), ...Object.values(await tableStore.list(g, c, 'maps'))].some(x => x.picture === s.picture);
    await Promise.all([tableStore.remove(g, c, 'scenes', id), ...(used ? [] : [tableStore.remove(g, c, 'pictures', s.picture)])]);
  }
  async function show(id) {
    const k = key, mine = ++asked, s = prepared?.[id]; if (!s) return;
    const p = await tableStore.get(gm, camp, 'pictures', s.picture); if (k !== key || mine !== asked) return;
    if (!p) throw new Error('That picture could not be opened.');
    now.scene = cleanShown({ on: true, id, title: s.title, fill: s.fill, data: p.data, w: p.w, h: p.h }); small = false; keep('scene'); draw();
  }
  function stop() { asked++; if (!now.scene) return; now.scene = null; if (!any()) small = false; keep('scene'); draw(); }

  // ── Who can be brought on ──
  // Kept in the GM's browser: each person's random id, and the name players were last shown
  const BOOK = practiceKey('tiny_tome_stage');
  function book() { try { return JSON.parse(localStorage.getItem(BOOK))?.[camp] || {}; } catch { return {}; } }
  function note(who, change) { try { const all = JSON.parse(localStorage.getItem(BOOK)) || {}, mine = all[camp] = all[camp] || {}; mine[who] = { ...mine[who], ...change }; localStorage.setItem(BOOK, JSON.stringify(all)); } catch {} }
  function idOf(who) { const old = book()[who]?.id; if (old) return old; const id = 's' + Array.from(crypto.getRandomValues(new Uint8Array(9)), x => x.toString(36)).join(''); note(who, { id }); return id; }
  // known: players already see this name, so it can be shown. Anyone else comes on without one until the GM gives it.
  function folk() {
    const c = db.campaigns.find(x => x.id === camp), out = [], seen = new Set(); if (!c) return out;
    const add = (who, cb, known) => { if (!seen.has(who)) { seen.add(who); out.push({ who, cb, name: cb.name, known }); } };
    (c.initiative?.combatants || []).forEach(cb => add(cb.npcId && !cb.companionId ? 'npc-' + cb.npcId : _pieceId(cb), cb, true));
    (c.characters || []).map(id => db.characters[id]).filter(Boolean).forEach(ch => add('pc-' + ch.id, { id: 'pc-' + ch.id, charId: ch.id, name: ch.name, type: 'player' }, true));
    Object.values(db.companions || {}).filter(x => x.campaignId === c.id).forEach(x => add('co-' + x.id, { id: 'co-' + x.id, companionId: x.id, name: x.name, type: 'npc' }, companionOwnerIds(x).length > 0));
    (c.npcs || []).map(id => db.npcs[id]).filter(n => n && !db.companions?.[n.companionId]).forEach(n => add('npc-' + n.id, { id: 'npc-' + n.id, npcId: n.id, name: n.name, type: 'npc' }, false));
    uploads.forEach((u, i) => out.push({ who: u.who, pic: u.pic, name: `Picture ${i + 1}` }));
    const ids = new Set(out.map(f => f.id = idOf(f.who)));
    now.stage.people.filter(p => !ids.has(p.id)).forEach(p => out.push({ who: '', id: p.id, pic: p.pic, name: p.name || 'Someone' }));   // brought on from another computer
    return out;
  }
  async function picOf(got) {
    const blob = await new Promise(r => got.canvas.toBlob(r, 'image/png'));
    return { data: (await shrinkPicture(blob, { max: 900, bytes: 200000 })).data, card: !got.cutOut };
  }
  // Steps on, speaks, or steps off
  async function press(id) {
    const f = folk().find(x => x.id === id), k = key; if (!f || coming.has(id)) return;
    let person = now.stage.people.find(p => p.id === id);
    if (!person) {
      coming.add(id);
      try { const pic = f.pic ? { data: f.pic.data, card: f.pic.card } : await picOf(await tableView.standing(f.cb)); person = { id, name: book()[f.who]?.name ?? (f.known ? f.name : ''), pic: pic.data, card: pic.card }; }
      finally { coming.delete(id); }
      if (k !== key) return;
    }
    const was = now.words.speaker, next = stagePress({ people: now.stage.people, speaker: was }, person);
    const changed = next.people.length !== now.stage.people.length || next.people.some((p, i) => p !== now.stage.people[i]);
    now.stage = { people: next.people }; now.words = { speaker: next.speaker, words: '' }; small = false;
    if (changed) keep('stage'); keep('words'); draw();
  }
  async function addPerson(file) {
    if (!file) return;
    const k = key, pic = await picOf(await loadArt(file, { max: 900, problem: ART_NOT_A_PICTURE })); if (k !== key) return;
    const u = { who: 'up-' + uid(), pic }; uploads.push(u); await press(idOf(u.who));
  }
  function rename(name) {
    const id = now.words.speaker, f = folk().find(x => x.id === id); if (!id) return;
    now.stage = cleanStage({ people: now.stage.people.map(p => p.id === id ? { ...p, name } : p) }); if (f?.who) note(f.who, { name: name.trim() }); keep('stage', 400); draw();
  }
  function say(words) { if (!now.words.speaker) return; now.words = cleanWords({ ...now.words, words }); keep('words', 400); draw(); }
  function clear() { now.stage = { people: [] }; now.words = { speaker: '', words: '' }; if (!any()) small = false; keep('stage'); keep('words'); draw(); }
  function cast(on = !casting) { casting = on; small = false; flush(); draw(); if (document.querySelector('.tbl-rail')) renderApp(); }

  // ── Drawing ──
  function build() {
    root = document.createElement('div'); root.className = 'stg'; root.hidden = true;
    root.innerHTML = `<section class="stg-scene" aria-label="Scene picture"><canvas class="stg-wash" width="48" height="30"></canvas><div class="stg-shade"></div><figure><img class="stg-art" alt=""><figcaption class="stg-title"></figcaption></figure></section>
      <div class="stg-people"><div class="stg-figs"></div><div class="stg-words" aria-live="polite"><b></b><p></p></div></div>
      <div class="stg-cast"><div class="stg-folk"></div><div class="stg-lines"><label>Name shown<input type="text" id="stg-name" maxlength="40" autocomplete="off"></label><label class="grow">What they say<input type="text" id="stg-line" maxlength="240" autocomplete="off" placeholder="Leave empty if you say it out loud"></label><button class="btn" data-do="clear">Clear</button><button class="btn btn-primary" data-do="done">Done</button></div></div>
      <div class="stg-dock"></div><button class="btn btn-sm stg-open" data-do="open">Open</button><input type="file" id="stg-file" accept="image/*" hidden>`;
    document.body.append(root);
    for (const k of ['scene', 'wash', 'art', 'title', 'figs', 'words', 'cast', 'folk', 'dock']) el[k] = root.querySelector('.stg-' + k);
    el.figure = root.querySelector('figure'); el.name = root.querySelector('#stg-name'); el.line = root.querySelector('#stg-line'); el.file = root.querySelector('#stg-file');
    el.art.onload = () => { wash(); fit(); };
    el.name.oninput = () => rename(el.name.value); el.line.oninput = () => say(el.line.value);
    el.line.onkeydown = e => { if (e.key === 'Enter') { flush(); el.line.select(); } };
    el.file.onchange = () => { addPerson(el.file.files[0]).catch(oops); el.file.value = ''; };
    root.addEventListener('click', e => {
      const b = e.target.closest('button'), d = b?.dataset || {};
      if (d.do === 'open' || (small && e.target.closest('.stg-scene'))) { small = false; return draw(); }
      if (d.do === 'small') { small = true; return draw(); }
      if (!isGm() || !b) return;
      if (d.person) press(d.person).catch(oops);
      else if (d.scene) show(d.scene).catch(oops);
      else if (d.fill) editFill(d.fill === '1');
      else if (d.do === 'add') el.file.click();
      else if (d.do === 'cast') cast(true);
      else if (d.do === 'done') cast(false);
      else if (d.do === 'clear') clear();
      else if (d.do === 'stop') stop();
    });
    window.addEventListener('resize', fit); window.addEventListener('pagehide', flush);
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || root.hidden || small || !document.getElementById('modal-overlay')?.classList.contains('hidden')) return;
      if (casting) cast(false); else if (any()) { small = true; draw(); }
    }, true);
  }
  function editFill(fill) {
    if (prepared?.[now.scene?.id]) return editScene(now.scene.id, { fill });
    if (now.scene) { now.scene = { ...now.scene, fill }; keep('scene'); draw(); }
  }
  // The space around a picture takes its colours: a 12 by 8 copy, stretched. A real blur would be slow.
  function wash() {
    const c = document.createElement('canvas'); c.width = 12; c.height = 8; const s = c.getContext('2d', { willReadFrequently: true }); s.drawImage(el.art, 0, 0, 12, 8);
    const g = el.wash.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#14231d'; g.fillRect(0, 0, 48, 30); g.drawImage(c, 0, 0, 48, 30);
    const px = s.getImageData(0, 0, 12, 8).data; el.art.classList.toggle('solid', [3, 47, 84 * 4 + 3, 95 * 4 + 3].every(n => px[n] > 250));
  }
  function set(name, html) { if (drawn[name] !== html) { drawn[name] = html; el[name].innerHTML = html; } }
  function dockHtml() {
    const button = (what, text, more = '') => `<button class="btn btn-sm${more}" data-do="${what}">${text}</button>`, little = button('small', 'Make it small');
    if (!isGm()) return little;
    const s = now.scene, people = now.stage.people.length > 0;
    return (s ? scenes().map((x, i) => `<button class="stg-pick" data-scene="${esc(x.id)}" aria-pressed="${x.id === s.id}" aria-label="Show ${esc(x.title || 'picture ' + (i + 1))}"><img src="${x.thumb}" alt=""></button>`).join('')
      + `<div class="stg-seg"><button data-fill="0" aria-pressed="${!s.fill}">Whole picture</button><button data-fill="1" aria-pressed="${s.fill}">Fill screen</button></div>` : '')
      + button('cast', people ? 'Change speaker' : 'Add characters') + (people ? button('clear', 'Clear the stage') : '') + little + (s ? button('stop', 'Stop showing', ' btn-primary') : '');
  }
  function figures() {
    const list = now.stage.people, have = new Map([...el.figs.children].map(x => [x.dataset.person, x]));
    list.forEach((p, i) => {
      let f = have.get(p.id); have.delete(p.id);
      if (!f) { f = document.createElement('button'); f.type = 'button'; f.dataset.person = p.id; f.append(new Image()); f.firstChild.alt = ''; }
      if (f.firstChild.src !== p.pic) f.firstChild.src = p.pic;
      f.className = 'stg-fig' + (p.id === now.words.speaker ? ' now' : '') + (p.card ? ' card' : '');
      f.setAttribute('aria-label', p.name || 'Someone'); f.tabIndex = isGm() ? 0 : -1;
      if (el.figs.children[i] !== f) el.figs.insertBefore(f, el.figs.children[i] || null);
    });
    have.forEach(f => f.remove());
  }
  function draw() {
    if (!root) { if (!any() && !casting) return; build(); }
    const s = now.scene, people = now.stage.people, who = people.find(p => p.id === now.words.speaker), put = (e, v) => { if (e.textContent !== v) e.textContent = v; };
    root.hidden = !any() && !casting; if (root.hidden) { el.art.removeAttribute('src'); drawn.art = ''; el.figs.replaceChildren(); return; }
    for (const [k, on] of Object.entries({ small, casting, scening: !!s, talk: people.length > 0, fill: !!s?.fill, tall: !!s && s.w < s.h * .95 })) root.classList.toggle(k, on);
    if (s) { if (drawn.art !== s.data) { drawn.art = s.data; el.art.src = s.data; } put(el.title, s.title); el.art.alt = s.title || 'Scene picture'; }
    figures();
    put(el.words.querySelector('b'), who?.name || ''); put(el.words.querySelector('p'), who ? now.words.words : '');
    el.words.hidden = !who || !(who.name || now.words.words); el.words.classList.toggle('bare', !now.words.words);
    if (casting) {
      set('folk', folk().map(f => `<button data-person="${esc(f.id)}" class="${f.id === who?.id ? 'now' : people.some(p => p.id === f.id) ? 'up' : ''}" title="${esc(f.name)}" aria-label="${esc(f.id === who?.id ? `Send ${f.name} off` : `${f.name} speaks`)}">${f.cb ? tableView.face(f.cb) : `<img src="${f.pic.data || f.pic}" alt="">`}</button>`).join('') + '<button class="stg-add" data-do="add" title="Use a picture" aria-label="Use a picture">+</button>');
      el.name.disabled = el.line.disabled = !who;
      if (document.activeElement !== el.name) el.name.value = who?.name || '';
      if (document.activeElement !== el.line || !now.words.words) el.line.value = who ? now.words.words : '';
      el.name.placeholder = who && !who.name ? 'No name shown' : '';
    }
    if (any() && !casting && !small) set('dock', dockHtml());
    fit();
  }
  function fit() {
    if (!root || root.hidden) return;
    root.style.setProperty('--lift', (small ? 0 : casting ? el.cast.offsetHeight + 28 : el.dock.offsetHeight + 32) + 'px');
    const s = now.scene; if (!s) return;
    if (s.fill && !small) { el.art.style.width = el.art.style.height = ''; return; }
    const css = getComputedStyle(el.figure), row = css.flexDirection === 'row', t = s.title ? el.title : null, gap = t ? parseFloat(css.gap) || 0 : 0;
    const size = fitPicture(s.w, s.h, el.figure.clientWidth - (row && t ? t.offsetWidth + gap : 0), el.figure.clientHeight - (!row && t ? t.offsetHeight + gap : 0));
    el.art.style.width = size.w + 'px'; el.art.style.height = size.h + 'px';
  }

  return { mount, leave, listen: join, now: () => now, open() { small = false; draw(); }, draw: () => { if (root && casting) draw(); }, scenes, addScene, editScene, dropScene, show, stop, cast, casting: () => casting, failed: oops };
})();

// ── The Pictures drawer ──
function _tableScenesHtml() {
  const on = stageView.now().scene?.id;
  return `<section class="tbl-maps tbl-scenes"><h2>Scene pictures</h2>
    <p>Show one and it fills every player's screen, until you stop showing it or put out a map.</p>
    ${stageView.scenes().map(s => { const id = esc(s.id); return `<div class="tbl-map tbl-scene${s.id === on ? ' on' : ''}"><img src="${s.thumb}" alt="">
      <div><input type="text" data-k="scene-${id}" maxlength="120" value="${esc(s.title)}" placeholder="Title players see, if any" aria-label="Title of this picture" onchange="stageView.editScene('${id}',{title:this.value.trim()})" onkeydown="if(event.key==='Enter')this.blur()">
      <div class="tbl-map-tools"><button class="btn btn-sm" onclick="stageView.show('${id}').catch(stageView.failed)">Show</button><button class="btn btn-sm btn-danger" onclick="deleteScenePicture('${id}')">Delete</button></div></div></div>`; }).join('')}
    <div class="cbt-tools"><label class="btn btn-sm btn-primary">Add a picture<input type="file" id="tbl-scene-file" accept="image/*" onchange="stageView.addScene(this.files[0]).catch(stageView.failed);this.value=''"></label></div></section>`;
}
function deleteScenePicture(id) {
  showConfirm('Delete this picture?', () => { stageView.dropScene(id).then(renderApp).catch(stageView.failed); });
}
