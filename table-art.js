// ── Tabletop Art ─────────────────────────────────────────────────────────────
// Finds, loads, trims and shrinks the pictures used on the 3D map. Monster art is fetched one
// picture at a time from the 5etools collection, only when it is needed, and never committed.
// Every error message here can be shown to a person as it is.

const ART_BASE = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/';
const ART_WAIT = 8000; // ms before a picture that doesn't arrive is given up on
const ART_NOT_A_PICTURE = "That file isn't a picture Tiny Tome can read.";
const ART_SEEN = 512;  // size of the copy used to look for empty edges

let _artIndex = null, _artIndexLoading = null, _artNames = null, _artDone = false;

// Call once before artUrl. A failed load can be tried again.
function loadArtIndex() {
  return _artIndexLoading = _artIndexLoading || fetch('./data/monster-art.json?v=1')
    .then(r => r.json())
    .then(list => { _artIndex = new Map(Object.entries(list)); })
    .catch(() => { _artIndexLoading = null; })
    .then(() => { _artDone = true; });
}

// Known, or given up on: either way pictures can be chosen
function artReady() { return _artDone; }

function artUrl(name, book) {
  const file = _artIndex && _artIndex.get(name + '|' + book);
  return file ? ART_BASE + file.split('/').map(encodeURIComponent).join('/') + '.webp' : null;
}

// "Dire Wolf" → "Dire Wolf|XMM", the newest book's first. A name no book has comes back as "Name|", so a picture
// of the GM's own can still be kept for it. Needs loadArtIndex() first, like artUrl.
const ART_BOOKS = ['XMM', 'XPHB', 'MPMM', 'MM'];
function artFind(name) {
  const plain = String(name || '').trim().replace(/\|/g, ''); if (!plain) return '';
  if (!_artNames && _artIndex) {
    _artNames = new Map(); const rank = b => (ART_BOOKS.indexOf(b) + 1) || 9;
    for (const k of _artIndex.keys()) { const [n, b] = k.split('|'), was = _artNames.get(n.toLowerCase()); if (!was || rank(b) < rank(was.split('|')[1])) _artNames.set(n.toLowerCase(), k); }
  }
  return _artNames?.get(plain.toLowerCase()) || plain + '|';
}

function _artCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  return { canvas, g };
}

// src is an address or a file. Gives up after ART_WAIT, so a dead site never holds anything up.
function _artImage(src, problem) {
  return new Promise((resolve, reject) => {
    const img = new Image(), isFile = src instanceof Blob;
    if (!src) return reject(new Error(problem));
    const url = isFile ? URL.createObjectURL(src) : String(src);
    const done = (act, value) => {
      clearTimeout(timer); img.onload = img.onerror = null;
      if (isFile) URL.revokeObjectURL(url);
      act(value);
    };
    const fail = () => { done(reject, new Error(problem)); img.removeAttribute('src'); };
    const timer = setTimeout(fail, ART_WAIT);
    img.onload = () => img.naturalWidth && img.naturalHeight ? done(resolve, img) : fail();
    img.onerror = fail;
    // Without this the browser shows the picture but won't let it be kept or drawn in 3D
    if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous';
    img.src = url;
  });
}

// A piece's picture: empty edges trimmed, long side at most max, never enlarged.
// cutOut means the trimmed picture has see-through parts, so it can stand up by its own outline.
async function loadArt(src, { max = 512, trim = true, problem = 'That picture could not be loaded.' } = {}) {
  const img = await _artImage(src, problem);
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.min(1, ART_SEEN / Math.max(iw, ih));
  const pw = Math.max(1, Math.round(iw * k)), ph = Math.max(1, Math.round(ih * k));
  const probe = _artCanvas(pw, ph).g;
  probe.drawImage(img, 0, 0, pw, ph);
  const px = probe.getImageData(0, 0, pw, ph).data;

  let x0 = pw, y0 = ph, x1 = -1, y1 = -1;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (px[(y * pw + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) throw new Error('That picture is empty.');
  if (!trim) { x0 = y0 = 0; x1 = pw - 1; y1 = ph - 1; }
  let holes = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (px[(y * pw + x) * 4 + 3] < 128) holes++;
  const cutOut = holes / ((x1 - x0 + 1) * (y1 - y0 + 1)) > 0.015;

  // How far across its feet are, from 0 to 1: the middle of what touches the ground
  let foot = .5, sum = 0, n = 0;
  if (cutOut) {
    for (let y = Math.floor(y1 - (y1 - y0) * .06); y <= y1; y++) for (let x = x0; x <= x1; x++) if (px[(y * pw + x) * 4 + 3] > 128) { sum += x - x0 + .5; n++; }
    if (n) foot = sum / n / (x1 - x0 + 1);
  }

  const sx = x0 * iw / pw, sy = y0 * ih / ph, sw = (x1 - x0 + 1) * iw / pw, sh = (y1 - y0 + 1) * ih / ph;
  const z = Math.min(1, max / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * z)), h = Math.max(1, Math.round(sh * z));
  const { canvas, g } = _artCanvas(w, h);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return { canvas, w, h, cutOut, foot };
}

function _artBlob(canvas, type, quality) { return new Promise(r => canvas.toBlob(r, type, quality)); }
function _artData(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('That picture could not be made small enough to keep.'));
    r.readAsDataURL(blob);
  });
}

// Turns a picture file into text that fits in a database record: at most `bytes` characters.
// Quality drops first, then size. See-through parts stay, except in a browser that can't write WebP.
async function shrinkPicture(file, { max = 2048, bytes = 900000 } = {}) {
  const img = await _artImage(file, ART_NOT_A_PICTURE);
  const long = Math.max(img.naturalWidth, img.naturalHeight);
  for (let side = Math.min(max, long); side >= 1; side = Math.floor(side * 0.8)) {
    const w = Math.max(1, Math.round(img.naturalWidth * side / long)), h = Math.max(1, Math.round(img.naturalHeight * side / long));
    const { canvas, g } = _artCanvas(w, h);
    g.drawImage(img, 0, 0, w, h);
    for (const quality of [0.9, 0.75, 0.6]) {
      let blob = await _artBlob(canvas, 'image/webp', quality);
      if (!blob || blob.type !== 'image/webp') blob = await _artBlob(canvas, 'image/jpeg', quality);
      if (!blob || Math.ceil(blob.size / 3) * 4 + 30 > bytes) continue;
      return { data: await _artData(blob), w, h };
    }
  }
  throw new Error('That picture could not be made small enough to keep.');
}
