/**
 * Which 5etools picture each monster uses on the 3D map. Only names of files: the pictures are fetched
 * one at a time by the GM's browser (table-art.js) and never committed.
 * Run: node data/build-monster-art.js → data/monster-art.json
 *
 * { "<name>|<book>": "<path in the picture collection, without .webp>" }
 * The first full illustration if the monster has one, otherwise its round token.
 */

const fs = require('fs');
const path = require('path');

const SRC = 'C:\\Users\\Kiana\\Downloads\\5etools-src-main\\data\\bestiary';
const index = JSON.parse(fs.readFileSync(path.join(__dirname, 'monsters-index.json'), 'utf8'));
const idOf = (name, source) => `${name}|${source}`.toLowerCase();

const fluff = new Map();
for (const f of fs.readdirSync(SRC).filter(f => /^fluff-bestiary-.*\.json$/.test(f))) {
  for (const m of JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8')).monsterFluff || []) fluff.set(idOf(m.name, m.source), m);
}

// An entry may copy another one and then add pictures before or after the copied ones
function imagesOf(entry) {
  if (!entry) return [];
  if (!entry._copy) return entry.images || [];
  let images = entry.images || imagesOf(fluff.get(idOf(entry._copy.name, entry._copy.source)));
  for (const mod of [].concat((entry._copy._mod || {}).images || [])) {
    if (mod.mode === 'prependArr') images = [].concat(mod.items, images);
    else if (mod.mode === 'appendArr') images = [].concat(images, mod.items);
    else throw new Error(`${entry.name}|${entry.source}: unknown picture change "${mod.mode || mod}"`);
  }
  return images;
}

// The same as 5etools' Parser.nameToTokenName
const tokenName = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Æ/g, 'AE').replace(/æ/g, 'ae').replace(/"/g, '');

const out = {};
let full = 0;
// "Animals Hills and Mountains" and the like are landscapes shared by many entries: the animal's own token is better
const isScene = file => /\/Animals[^/]*$/.test(file);
for (const { name, book } of index) {
  const pic = imagesOf(fluff.get(idOf(name, book))).find(i => i.href && i.href.type === 'internal' && /\.webp$/.test(i.href.path) && !isScene(i.href.path));
  if (pic) full++;
  out[`${name}|${book}`] = pic ? pic.href.path.replace(/\.webp$/, '') : `bestiary/tokens/${book}/${tokenName(name)}`;
}

fs.writeFileSync(path.join(__dirname, 'monster-art.json'), JSON.stringify(out, null, 0).replace(/","/g, '",\n"') + '\n');
console.log(`${Object.keys(out).length} monsters, ${full} with an illustration, ${Object.keys(out).length - full} with a token`);
