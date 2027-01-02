// ── Tabletop Maps ────────────────────────────────────────────────────────────
// The Maps drawer: making, renaming, copying and deleting maps, lining a picture up with the grid, and giving a
// kind of monster its own picture. Which map is on the table is one record (state/now), so it can only be one.

const TABLE_GROUND_NAMES = { grass: 'Grass', stone: 'Stone', sand: 'Sand', snow: 'Snow', rock: 'Solid rock' };

function _tableMapsHtml() {
  const now = tableView.map(), maps = tableView.maps();
  const number = (id, label, value, field) => `<label>${label}<input type="number" id="${id}" min="4" max="40" ${now.ground === 'picture' ? 'step="any" ' : ''}value="${Math.round(value * 100) / 100}" onchange="editTableMap({${field}:+this.value})"></label>`;
  const nudge = (id, label, value, field) => `<label class="tbl-nudge">${label}<input type="range" id="${id}" min="-0.5" max="0.5" step="0.01" value="${value}" oninput="tableView.tryMap({${field}:+this.value})" onchange="editTableMap({${field}:+this.value})"></label>`;
  const line = tableView.lining(); if (line) return _tableLineUpHtml(now, line.box);
  return `<section class="tbl-maps"><h2>Maps</h2>
    ${maps.map(m => { const id = esc(m.id), on = m.id === now.id; return `<div class="tbl-map${on ? ' on' : ''}">
      <input type="text" data-k="map-${id}" maxlength="80" value="${esc(m.name)}" aria-label="Name of this map" onchange="renameTableMap('${id}',this.value)" onkeydown="if(event.key==='Enter')this.blur()">
      ${m.id === tableView.sharedMap() ? '<p class="tbl-map-seen">Players see this map</p>' : ''}<div class="tbl-map-tools">${on ? '<span>On the table</span>' : `<button class="btn btn-sm" onclick="useTableMap('${id}')">Put on the table</button>`}
        <button class="btn btn-sm" onclick="copyTableMap('${id}')">Copy</button><button class="btn btn-sm btn-danger" onclick="deleteTableMap('${id}')">Delete</button></div>
      ${on ? `<div class="tbl-map-size">${number('tbl-w', 'Squares across', now.across || now.w, 'w')}${now.ground === 'picture' ? nudge('tbl-nudge-x', 'Slide sideways', now.nudgeX, 'nudgeX') + nudge('tbl-nudge-z', 'Slide up or down', now.nudgeZ, 'nudgeZ') : number('tbl-h', 'Squares deep', now.h, 'h')}</div>
        ${now.ground === 'picture' ? '<button class="btn btn-sm btn-primary tbl-lineup" onclick="startLineUp()">Line up with a box</button><p>If your picture has squares drawn on it, drag a box over some of them and the grid fits itself. Or change the numbers by hand.</p>' : ''}` : ''}
    </div>`; }).join('')}
    <h3 class="cs-section-label">New map</h3>
    <p>Ready-made, and yours to change in Build</p>
    <div class="cbt-tools">${Object.entries(BUILD_READY).map(([k, n]) => `<button class="btn btn-sm" onclick="newTableMap('${k}')">${n}</button>`).join('')}</div>
    <p>Empty, to build on</p>
    <div class="cbt-tools">${Object.entries(TABLE_GROUND_NAMES).map(([k, n]) => `<button class="btn btn-sm" onclick="newTableMap('${k}')">${n}</button>`).join('')}
      <label class="btn btn-sm btn-primary">My own picture<input type="file" id="tbl-map-file" accept="image/*" onchange="newPictureMap(this.files[0]);this.value=''"></label></div></section>`;
}

// Lining a picture up: a box drawn over its squares, and how many that is
function _tableLineUpHtml(map, box) {
  return `<section class="tbl-maps tbl-line"><h2>Line up the picture</h2>
    <p>Drag a box over some squares in your picture, from the corner of one square to the corner of another. Five or more across gives the best fit. Right-drag slides the map, and the wheel zooms.</p>
    ${box ? `<div class="tbl-map-size"><label>How many squares across is your box?<input type="number" id="tbl-line-n" min="1" max="40" step="1" value="${Math.max(1, Math.round(Math.abs(box.x1 - box.x0)))}" onkeydown="if(event.key==='Enter')finishLineUp()"></label></div>` : ''}
    <div class="cbt-tools">${box ? '<button class="btn btn-sm btn-primary" onclick="finishLineUp()">Fit the grid</button>' : ''}<button class="btn btn-sm" onclick="stopLineUp()">Cancel</button></div>
    ${map.things || map.tops || map.sides || map.floor || map.rugs ? '<p>What you have built stays on its squares while the picture moves under it.</p>' : ''}</section>`;
}
function startLineUp() { tableView.lineUp(true); renderApp(); }
function stopLineUp() { tableView.lineUp(false); renderApp(); }
function finishLineUp() {
  const box = tableView.lining()?.box, now = tableView.map(); if (!box || !now.shown) return;
  const fit = lineUp(now, now.shown, box, Math.round(+document.getElementById('tbl-line-n').value));
  if (!fit) return showToast('That would make the map smaller than 4 squares or bigger than 40. Check the number, or draw the box again.');
  tableView.lineUp(false); editTableMap(fit); showToast('The grid now follows your picture. Undo in Build takes it back.');
}

const _tblFail = e => { console.warn('[Table]', e); showToast(esc(e.message || 'That did not work.')); };
function _newMapName(base) { const names = tableView.maps().map(m => m.name); let n = 1, name = base; while (names.includes(name)) name = `${base} ${++n}`; return name; }

function useTableMap(id) {
  if (!tableView.loaded()) return tableView.notYet(); stageView.stop(); tableView.useMap(id); renderApp();
  const seen = tableView.maps().find(m => m.id === tableView.sharedMap()); if (seen && seen.id !== id) showToast(`Players still see "${esc(seen.name)}". Press Show players to bring them here.`, 5000);
}
function renameTableMap(id, name) { if (!tableView.loaded()) return tableView.notYet(); const m = tableView.maps().find(x => x.id === id); if (m) tableView.putMap(id, { ...m, name }); renderApp(); }
function newTableMap(ground) {
  if (!tableView.loaded()) return tableView.notYet();
  const id = uid(), ready = BUILD_READY[ground] && readyMap(ground, ...(ground === 'dungeon' ? [30, 22] : [22, 16]), Math.random() * 1e9);
  tableView.putMap(id, { ...cleanMap(ready || { ground }), name: _newMapName(ready ? BUILD_READY[ground].replace('Random d', 'D') : TABLE_GROUND_NAMES[ground]) });
  useTableMap(id);
}
function copyTableMap(id) {
  if (!tableView.loaded()) return tableView.notYet();
  const m = tableView.maps().find(x => x.id === id); if (!m) return;
  tableView.putMap(uid(), { ...m, name: _newMapName(m.name + ' copy') }); renderApp();
}
// The picture goes too, unless a copy of the map or a prepared scene still uses it
function deleteTableMap(id) {
  if (!tableView.loaded()) return tableView.notYet();
  const m = tableView.maps().find(x => x.id === id); if (!m) return;
  showConfirm(`Delete the map "${m.name}"? Your characters and the fight stay as they are.`, () => { if (!tableView.loaded()) return tableView.notYet(); tableView.dropMap(id).catch(_tblFail); renderApp(); });
}
function editTableMap(change) {
  if (!tableView.loaded()) return tableView.notYet();
  const now = tableView.map(), next = { ...now, ...change };
  if (now.ground === 'picture' && 'w' in change && !('across' in change) && now.shown) Object.assign(next, pictureFit(change.w, now.nudgeX, now.nudgeZ, now.shown.w, now.shown.h));
  const count = m => ['floor', 'rugs', 'things', 'tops', 'sides'].reduce((n, k) => n + (m[k] || '').replace(/[./]/g, '').length, 0), lost = count(next) > count(cleanMap(next));
  tableView.putMap(now.id, next); renderApp(); if (lost) showToast('Part of what you built no longer fits. Undo in Build brings it back.');
}
async function newPictureMap(file) {
  if (!file) return;
  const gm = _FS_USER, camp = currentCampaignId;
  try {
    showToast('Getting your picture ready', 2500);
    const pic = await shrinkPicture(file), id = uid(), picture = uid(), name = _newMapName(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 70) || 'My map');
    await Promise.race([tableStore.save(gm, camp, 'pictures', picture, { ...pic, name }), new Promise(r => setTimeout(r, 4000))]);   // offline, the save waits by itself
    const map = cleanMap({ name, ground: 'picture', picture, ...pictureBoard(22, pic.w, pic.h), nudgeX: 0, nudgeZ: 0 });
    if (gm === _FS_USER && camp === currentCampaignId && tableView.loaded()) { tableView.putMap(id, map); return useTableMap(id); }
    // The GM has gone elsewhere: the map waits in the list
    tableStore.save(gm, camp, 'maps', id, map).catch(_tblFail); showToast(`"${esc(name)}" is ready in your Maps list.`);
  } catch (e) { _tblFail(e); }
}

// ── A picture for every monster of one kind ──
function pickMonsterPicture(cbId) {
  const cb = getInitiative().combatants.find(c => c.id === cbId), camp = currentCampaignId, box = document.createElement('input'); box.type = 'file'; box.accept = 'image/*';
  box.onchange = () => { if (box.files[0] && cb) tableView.keepArt(cb, box.files[0], camp).catch(_tblFail); };
  box.click();
}
