// ── Tabletop Scenery ─────────────────────────────────────────────────────────
// What has been built on a map, drawn: the floor as paint on the ground, and every wall, door, tree and table in 3D.
// Each kind of thing is one shape that the graphics card repeats, so a map full of walls costs about as much as one wall.

// How high someone stands who is put on top of one of these
const SCENERY_TOP = {
  wall: 1.2, brickWall: 1.2, timberWall: 1.2, plankWall: 1.18, caveWall: 1.15, hedge: 1.1, pillar: 1.55, shelf: 1.38, wardrobe: 1.34, rock: .52, hearth: .8, table: .53, longTable: .53, desk: .56, counter: .74, chair: .4, stool: .38, bench: .36,
  bed: .39, chest: .5, barrel: .61, crate: .5, sacks: .3, throne: .5, altar: .61, coffin: .36, anvil: .62, stairs: .4, stump: .34, log: .34, cart: .4, gold: .2,
  planter: .34, flowerBed: .14, pottedPlant: .4, fountain: .28, gardenBench: .37, pew: .38, font: .72, bell: 1.3, sarcophagus: .6, doubleBed: .4, armchair: .4, sofa: .4, dresser: .68, mirror: 1.2, bath: .4, stove: .74, piano: .98, wineRack: 1.14,
  stall: .62, hay: .36, trough: .3, boat: .16, crane: .3, fishBarrels: .46, cage: 1.02, trapdoor: .05, rubble: .2, portal: .09, alchemy: .56, dummy: .3,
};

// The same square always gets the same "random" numbers, so nothing jumps about when a neighbour changes
function _scChance(x, z, n) { const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v); }

// ── The floor ──
const SCENERY_SOFT = { grass: ['#56733f', '#6a8748'], path: ['#8a7650', '#a08a60'], water: ['#2b646b', '#4b9090'], sand: ['#c2ab78', '#d4c092'], snow: ['#dbe5ea', '#f6fafb'], mud: ['#5d4a36', '#75604a'], lava: ['#a8321a', '#ffb13d'] };
// A rug is every square of one kind that touches: its border runs round the outside, and a round rug or a bearskin fills the shape
const SCENERY_RUGS = { rugRed: ['#7c2f33', '#93403f', '#d3a552', '#3d3b55'], rugBlue: ['#2c4666', '#3d5f86', '#e0d6ba', '#8f5f38'], rugGreen: ['#35563f', '#4a7352', '#d6bf78', '#7a3a33'], rugRound: ['#6b3f6e', '#88558a', '#e3c680', '#33405f'], runner: ['#8a3a30', '#a4523f', '#e6cf98', '#2f4a50'] };
function paintRugs(g, map, P) {
  const seen = new Set(), box = (x, z, w, h, c) => { g.fillStyle = c; g.fillRect(x * P, z * P, w * P, h * P); };
  const oval = (x, z, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * P, z * P, w * P, h * P, 0, 0, 7); g.fill(); };
  const star = (x, z, r, n, c, inner = .45) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * inner : r; g.lineTo((x + Math.cos(a) * q) * P, (z + Math.sin(a) * q) * P); } g.fill(); };
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const kind = rugAt(map, x, z); if (!kind || seen.has(x + ',' + z)) continue;
    const cells = [[x, z]], mine = new Set([x + ',' + z]);
    for (const [a, b] of cells) for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (rugAt(map, c, d) === kind && !mine.has(c + ',' + d)) { mine.add(c + ',' + d); cells.push([c, d]); }
    mine.forEach(k => seen.add(k));
    const x0 = Math.min(...cells.map(c => c[0])), z0 = Math.min(...cells.map(c => c[1])), w = Math.max(...cells.map(c => c[0])) + 1 - x0, h = Math.max(...cells.map(c => c[1])) + 1 - z0, mx = x0 + w / 2, mz = z0 + h / 2, level = w >= h;
    g.save();
    if (kind === 'rugRound' || kind === 'bearskin') { g.beginPath(); cells.forEach(([a, b]) => g.rect(a * P, b * P, P, P)); g.clip(); }
    if (kind === 'rugRound') {
      const [field, light, edge, dark] = SCENERY_RUGS.rugRound, a = w / 2 - .03, b = h / 2 - .03, r = Math.min(a, b), petals = (n, at, size, c) => { for (let i = 0; i < n; i++) { const t = i * Math.PI * 2 / n; oval(mx + Math.cos(t) * a * at, mz + Math.sin(t) * b * at, r * size, r * size, c); } };
      [[1, edge], [.95, dark], [.82, edge], [.79, field], [.5, light], [.3, edge], [.26, dark]].forEach(([k, c]) => oval(mx, mz, a * k, b * k, c)); petals(24, .885, .035, edge); petals(12, .645, .075, edge); petals(12, .645, .04, dark); star(mx, mz, r * .22, 8, edge);
    } else if (kind === 'bearskin') {
      // Drawn lying from left to right, the head to the right, and turned when the shape is taller than wide
      g.translate(mx * P, mz * P); if (!level) g.rotate(Math.PI / 2); g.scale((level ? w : h) / 2 * P, (level ? h : w) / 2 * P);
      const skin = (c, k) => { g.fillStyle = c; g.beginPath(); [[.5, -.2], [.56, -.55], [.74, -.86], [.6, -.97], [.38, -.84], [.24, -.5], [-.2, -.55], [-.42, -.6], [-.66, -.95], [-.84, -.88], [-.76, -.62], [-.66, -.34], [-.7, -.1], [-.84, 0]].concat([[-.7, .1], [-.66, .34], [-.76, .62], [-.84, .88], [-.66, .95], [-.42, .6], [-.2, .55], [.24, .5], [.38, .84], [.6, .97], [.74, .86], [.56, .55], [.5, .2]]).forEach(([a, b], i, all) => { const n = all[(i + 1) % all.length], at = [(a + n[0]) / 2 * k, (b + n[1]) / 2 * k]; i ? g.quadraticCurveTo(a * k, b * k, ...at) : g.moveTo(...at); }); g.closePath(); g.fill(); };
      skin('#3a281c', 1); skin('#553a28', .93); skin('#68492f', .74); g.strokeStyle = 'rgba(30,18,10,.5)'; g.lineWidth = .02; g.beginPath(); g.moveTo(-.7, 0); g.lineTo(.45, 0); g.stroke();
      const spot = (a, b, r, s, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(a, b, r, s, 0, 0, 7); g.fill(); };
      for (const s of [-1, 1]) { spot(.6, s * .24, .07, .1, '#3a281c'); spot(.6, s * .24, .035, .055, '#8a6244'); } spot(.7, 0, .2, .26, '#4c3323'); spot(.83, 0, .12, .15, '#7d5a3e'); spot(.92, 0, .035, .06, '#17100c'); for (const s of [-1, 1]) spot(.74, s * .12, .02, .035, '#120c08');
    } else {
      const [field, light, edge, dark] = SCENERY_RUGS[kind], slim = kind === 'runner' ? .16 : .03;
      for (const [a, b] of cells) {
        const on = (c, d) => mine.has((a + c) + ',' + (b + d)), L = on(-1, 0), R = on(1, 0), U = on(0, -1), D = on(0, 1), end = .05, side = (open, across) => open ? 0 : across === level ? slim : end;
        const l = side(L, false), r = side(R, false), u = side(U, true), d = side(D, true), W = 1 - l - r, H = 1 - u - d, m = a + .5, n = b + .5;
        // Fringes at the two short ends
        g.fillStyle = '#e6dcc4'; for (let i = 0; i < 12; i++) { const t = (i + .5) / 12; if (level) { if (t < u || t > 1 - d) continue; if (!L) box(a, b + t - .018, l, .036, '#e6dcc4'); if (!R) box(a + 1 - r, b + t - .018, r, .036, '#e6dcc4'); } else { if (t < l || t > 1 - r) continue; if (!U) box(a + t - .018, b, .036, u, '#e6dcc4'); if (!D) box(a + t - .018, b + 1 - d, .036, d, '#e6dcc4'); } }
        box(a + l, b + u, W, H, field);
        if (kind === 'rugRed') { star(m, n, .31, 4, light, .7); star(m, n, .17, 4, dark, .7); oval(m, n, .07, .07, edge); for (const [c, e] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (on(c ? 1 : -1, 0) && on(0, e ? 1 : -1)) oval(a + c, b + e, .05, .05, edge); }
        else if (kind === 'rugBlue') { star(m, n, .33, 8, light, .6); star(m, n, .22, 8, edge, .5); oval(m, n, .07, .07, dark); }
        else if (kind === 'rugGreen') { for (let i = 0; i < 4; i++) { const t = i * Math.PI / 2 + Math.PI / 4; g.fillStyle = light; g.beginPath(); g.ellipse((m + Math.cos(t) * .2) * P, (n + Math.sin(t) * .2) * P, .17 * P, .075 * P, t, 0, 7); g.fill(); } for (let i = 0; i < 5; i++) { const t = i * 1.257; oval(m + Math.cos(t) * .065, n + Math.sin(t) * .065, .05, .05, edge); } oval(m, n, .04, .04, dark); }
        else { star(m, n, .25, 4, edge, .75); star(m, n, .19, 4, dark, .75); star(m, n, .1, 4, edge, .75); for (const s of [-1, 1]) level ? oval(m + s * .41, n, .04, .04, edge) : oval(m, n + s * .41, .04, .04, edge); }
        for (const [o, t, c] of [[0, .045, edge], [.045, .07, dark], [.115, .02, edge]]) { if (!L) box(a + l + o, b + (U ? 0 : u + o), t, 1 - (U ? 0 : u + o) - (D ? 0 : d + o), c); if (!R) box(a + 1 - r - o - t, b + (U ? 0 : u + o), t, 1 - (U ? 0 : u + o) - (D ? 0 : d + o), c); if (!U) box(a + (L ? 0 : l + o), b + u + o, 1 - (L ? 0 : l + o) - (R ? 0 : r + o), t, c); if (!D) box(a + (L ? 0 : l + o), b + 1 - d - o - t, 1 - (L ? 0 : l + o) - (R ? 0 : r + o), t, c); }
      }
    }
    g.restore();
  }
}
// How far things that shine light the ground, and in which colour
const SCENERY_GLOW = { fire: 3, hearth: 3, torch: 2.1, cauldron: 1.6, candles: 1.5, prayerCandles: 1.7, lampPost: 2.5, stove: 1.6, portal: 2.4, magicCircle: 1.7 }, SCENERY_VIOLET = /^(portal|magicCircle)$/;
function paintFloor(g, map, P) {
  const r = _scChance;
  const WALLS = /Wall$|^wall$|^hedge$/, LOW = /^(tree|oak|deadTree|rock|pillar|barrel|crate|sacks|chest|table|longTable|desk|counter|bed|shelf|wardrobe|hearth|throne|altar|statue|coffin|weapons|anvil|well|bush|stump|log|tent|cart|cauldron|crystals|fountain|planter|pottedPlant|gardenBench|pew|font|bell|sarcophagus|doubleBed|armchair|sofa|dresser|mirror|bath|stove|piano|wineRack|stall|hay|trough|boat|crane|fishBarrels|cage|rubble|alchemy|dummy|roses)$/;
  for (const pass of [0, 1]) for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const f = floorAt(map, x, z), soft = SCENERY_SOFT[f]; if (!f) continue;
    if (soft && !pass) { g.fillStyle = soft[0]; g.beginPath(); g.arc((x + .5) * P, (z + .5) * P, P * .74, 0, 7); g.fill(); }
    else if (soft) { g.fillStyle = soft[1]; g.globalAlpha = .3; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((x + r(x, z, i)) * P, (z + r(x, z, i + 20)) * P, (.06 + r(x, z, i + 40) * .22) * P, (.03 + r(x, z, i + 60) * .08) * P, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
    else if (pass && f === 'stone') {
      g.fillStyle = '#4f5552'; g.fillRect(x * P, z * P, P, P);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 112 + r(x, z, i * 2 + j) * 34 | 0; g.fillStyle = `rgb(${v},${v + 4},${v})`; g.fillRect((x + i / 2) * P + P / 32, (z + j / 2) * P + P / 32, P / 2 - P / 21, P / 2 - P / 21); }
    } else if (pass && f === 'cobbles') {
      g.fillStyle = '#4a4741'; g.fillRect(x * P, z * P, P, P);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const n = i * 4 + j, v = 112 + r(x, z, n) * 52 | 0; g.fillStyle = `rgb(${v + 6},${v + 2},${v - 6})`; g.beginPath(); g.ellipse((x + (i + .5) / 4) * P, (z + (j + .5) / 4) * P, P * (.1 + r(x, z, n + 30) * .025), P * (.095 + r(x, z, n + 50) * .025), r(x, z, n + 70) * 3, 0, 7); g.fill(); }
    } else if (pass && f === 'marble') {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#d9d6cd' : '#6f7a80'; g.fillRect((x + i / 2) * P, (z + j / 2) * P, P / 2 - 1, P / 2 - 1); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = P / 50; g.beginPath(); g.moveTo((x + i / 2 + r(x, z, i * 2 + j) / 2) * P, (z + j / 2) * P); g.lineTo((x + i / 2 + r(x, z, i * 2 + j + 9) / 2) * P, (z + j / 2 + .48) * P); g.stroke(); }
    } else if (pass && f === 'rug') {
      // A border wherever the rug ends
      const on = (a, b) => floorAt(map, x + a, z + b) === 'rug', edge = (o, c) => { g.fillStyle = c; const q = P * .07; if (!on(-1, 0)) g.fillRect((x + o) * P, z * P, q, P); if (!on(1, 0)) g.fillRect((x + 1 - o) * P - q, z * P, q, P); if (!on(0, -1)) g.fillRect(x * P, (z + o) * P, P, q); if (!on(0, 1)) g.fillRect(x * P, (z + 1 - o) * P - q, P, q); };
      g.fillStyle = '#7c2f33'; g.fillRect(x * P, z * P, P, P); g.fillStyle = '#93403f'; g.beginPath(); g.moveTo((x + .5) * P, (z + .2) * P); g.lineTo((x + .8) * P, (z + .5) * P); g.lineTo((x + .5) * P, (z + .8) * P); g.lineTo((x + .2) * P, (z + .5) * P); g.fill(); g.fillStyle = '#d3a552'; g.beginPath(); g.arc((x + .5) * P, (z + .5) * P, P * .09, 0, 7); g.fill();
      edge(0, '#d3a552'); edge(.1, '#3d3b55');
    } else if (pass) for (let i = 0; i < 4; i++) { const v = r(x, z, i) * 26 | 0; g.fillStyle = `rgb(${118 + v},${80 + v},${48 + v})`; g.fillRect(x * P, (z + i / 4) * P, P, P / 4 - P / 42); }
  }
  if (map.rugs) paintRugs(g, map, P);
  // Things sit in a soft shadow of their own, which keeps them from looking pasted on
  g.fillStyle = 'rgba(8,10,8,.13)';
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) { const t = thingAt(map, x, z); if (WALLS.test(t)) for (const o of [.06, .13, .22]) g.fillRect((x - o) * P, (z - o) * P, (1 + o * 2) * P, (1 + o * 2) * P); else if (LOW.test(t)) for (const o of [.34, .44, .52]) { g.beginPath(); g.arc((x + .5) * P, (z + .5) * P, o * P, 0, 7); g.fill(); } }
  for (const layer of ['tops', 'sides']) if (map[layer]) for (let z = 0; z <= map.h; z++) for (let x = 0; x <= map.w; x++) if (builtAt(map, layer, x, z)) for (const o of [.13, .2, .28]) layer === 'tops' ? g.fillRect(x * P, (z - o) * P, P, o * 2 * P) : g.fillRect((x - o) * P, z * P, o * 2 * P, P);
  // Fires and torches warm the ground around them. Painted, so it costs nothing while the camera moves.
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const t = thingAt(map, x, z), far = SCENERY_GLOW[t] || (floorAt(map, x, z) === 'lava' ? 1.3 : 0); if (!far) continue;
    const a = (x + .5) * P, b = (z + .5) * P, glow = g.createRadialGradient(a, b, 0, a, b, far * P);
    const hue = SCENERY_VIOLET.test(t) ? ['170,120,255', '140,90,240', '120,70,220'] : ['255,170,80', '255,140,60', '255,120,40'];
    glow.addColorStop(0, `rgba(${hue[0]},.55)`); glow.addColorStop(.45, `rgba(${hue[1]},.2)`); glow.addColorStop(1, `rgba(${hue[2]},0)`); g.fillStyle = glow; g.fillRect(a - far * P, b - far * P, far * 2 * P, far * 2 * P);
  }
}

// ── Walls and things in 3D. The shapes themselves are in table-shapes.js. ──
function makeScenery(T) {
  const shapes = makeShapes(T), LINES = { w: 'wall', B: 'brickWall', P: 'timberWall', W: 'plankWall', H: 'hedge', F: 'fence', I: 'bars' };
  const LOOSE = /^(tree|oak|deadTree|rock|bush|flowers|mushrooms|crystals|bones|gold|sacks|crate|barrel|stump|table|cauldron|fire|stool|roses|tulips|sunflowers|lavender|tallGrass|reeds|lilyPads|pottedPlant|fishBarrels|rubble)$/, GROWN = /^(tree|oak|deadTree|bush|rock|mushrooms|crystals|roses|tulips|sunflowers|lavender|tallGrass|reeds|lilyPads|rubble)$/;

  // What to draw: kind → places. Written out as data first, so it can be looked at without a screen.
  function plan(map) {
    const out = {}, add = (kind, x, z, turn, at, size = 1, tint = 1) => (out[kind] = out[kind] || []).push({ x, z, turn, at, size, tint });
    const QUARTER = Math.PI / 2, line = (layer, x, z) => builtAt(map, layer, x, z), ENDS = { longTable: 'longTableEnd', pew: 'pewEnd', sofa: 'sofaEnd' };
    // Anything that goes in a wall: doors, windows, arches and gates
    const fit = (at, name, x, z, turn) => {
      const s = doorState(map, at), c = Math.cos(turn), n = Math.sin(turn);
      if (name === 'window' || name === 'arch') return add(name, x, z, turn, at);
      if (/^gate/.test(name)) { add('gateFrame', x, z, turn, at); return add(s.open ? 'gateUp' : 'gateBars', x, z, turn, at); }
      add('frame', x, z, turn, at); add(s.locked ? 'lockedLeaf' : 'leaf', x - .38 * c, z + .38 * n, turn - (s.open ? 1.45 : 0), at);
    };
    const FITTED = /^(door|locked|doorOpen|lockedOpen|window|arch|gate|gateOpen)$/, wallish = (x, z) => /Wall$|^wall$|^hedge$|^pillar$/.test(thingAt(map, x, z)) || FITTED.test(thingAt(map, x, z));
    for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
      const t = thingAt(map, x, z), r = n => _scChance(x, z, n), a = x + .5, b = z + .5, at = { layer: 'things', x, z }; if (!t) continue;
      if (FITTED.test(t)) { const lr = wallish(x - 1, z) + wallish(x + 1, z), tb = wallish(x, z - 1) + wallish(x, z + 1); fit(at, t, a, b, tb > lr ? QUARTER : 0); continue; }
      if (/Wall$|^wall$|^hedge$/.test(t)) { add(t, a, b, Math.floor(r(1) * 4) * QUARTER, at, 1, .93 + r(2) * .12); continue; }
      const q = facing(map, x, z), own = !!builtAt(map, 'turns', x, z);
      if (ENDS[t]) {
        // Neighbours join into one long piece, closed at both ends. A table's end fits either side; the others have a left and a right.
        const row = joinOf(map, x, z); add(t, a, b, q * QUARTER, at);
        if (!row?.left) add(ENDS[t], a, b, q * QUARTER, at);
        if (!row?.right) t === 'longTable' ? add(ENDS[t], a, b, q * QUARTER + Math.PI, at) : add(ENDS[t] + 'Right', a, b, q * QUARTER, at);
        continue;
      }
      add(t, a, b, LOOSE.test(t) && !own ? r(1) * 6.28 : q * QUARTER, at, GROWN.test(t) ? .84 + r(2) * .32 : 1, GROWN.test(t) ? .86 + r(3) * .26 : .95 + r(3) * .1);
    }
    for (const layer of ['tops', 'sides']) if (map[layer]) for (let z = 0; z <= map.h; z++) for (let x = 0; x <= map.w; x++) {
      const c = line(layer, x, z), up = layer === 'sides', at = { layer, x, z }; if (!c) continue;
      if (LINES[c]) add('thin-' + LINES[c], x + (up ? 0 : .5), z + (up ? .5 : 0), up ? QUARTER : 0, at, 1, .95 + _scChance(x, z, up ? 1 : 2) * .1);
      else fit(at, _TB_THING_OF[c], x + (up ? 0 : .5), z + (up ? .5 : 0), up ? QUARTER : 0);
    }
    // A post wherever thin walls end or meet, so corners are closed
    if (map.tops || map.sides) for (let z = 0; z <= map.h; z++) for (let x = 0; x <= map.w; x++) {
      const w = line('tops', x - 1, z), e = line('tops', x, z), n = line('sides', x, z - 1), d = line('sides', x, z), style = [w, e, n, d].map(c => LINES[c]).find(Boolean);
      if (!style || w && w === e && !n && !d || n && n === d && !w && !e) continue;
      add('post-' + style, x, z, 0, w ? { layer: 'tops', x: x - 1, z } : e ? { layer: 'tops', x, z } : n ? { layer: 'sides', x, z: z - 1 } : { layer: 'sides', x, z });
    }
    return out;
  }
  function meshes(map) {
    const group = new T.Group(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color();
    for (const [kind, places] of Object.entries(plan(map))) {
      const mesh = new T.InstancedMesh(shapes.get(kind), shapes.materials, places.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.at = places.map(p => p.at);
      places.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(new T.Vector3(p.x - map.w / 2, 0, p.z - map.h / 2), q.setFromAxisAngle(up, p.turn), new T.Vector3(p.size, p.size, p.size))); mesh.setColorAt(i, c.setScalar(p.tint)); });
      group.add(mesh);
    }
    return group;
  }
  // The shapes are kept for next time; only the lists of places go
  function drop(group) { group.children.forEach(m => m.isInstancedMesh && m.dispose()); }

  // Little pictures for the builder, photographed from the real shapes. names: things, lines and floors.
  // places: { name: { map, ground: canvas } } for whole maps.
  function photos(ren, names, places, w = 176, h = 140) {
    const was = ren.getPixelRatio(), size = ren.getSize(new T.Vector2()), c = document.createElement('canvas'), g = c.getContext('2d'), out = {}; c.width = w; c.height = h;
    const lab = new T.Scene(), sun = new T.DirectionalLight(0xffe3b0, 2.5), cam = new T.PerspectiveCamera(30, w / h, .1, 120); sun.position.set(-3, 5, 4);
    const keep = name => { g.drawImage(ren.domElement, 0, 0, w, h); out[name] = c.toDataURL('image/jpeg', .87); };
    lab.background = new T.Color(0x2c4a3e); lab.add(new T.HemisphereLight(0xe8f5ee, 0x3a4a36, 2), sun); ren.setPixelRatio(1); ren.setSize(w, h, false);
    for (const [name, { map, ground }] of Object.entries(places)) {
      const all = meshes(map), tex = new T.CanvasTexture(ground), mat = new T.MeshStandardMaterial({ map: tex, roughness: .95 }), plane = new T.PlaneGeometry(map.w, map.h).rotateX(-Math.PI / 2); tex.colorSpace = T.SRGBColorSpace;
      all.add(new T.Mesh(plane, mat)); lab.add(all); cam.position.set(4, map.w * 1.35, map.w * .95); cam.lookAt(0, 0, .6); ren.render(lab, cam); keep(name); lab.remove(all); drop(all); tex.dispose(); mat.dispose(); plane.dispose();
    }
    const blank = { w: 1, h: 1, floor: '', rugs: '', things: '', tops: '', sides: '', turns: '' };
    for (const name of names) {
      if (BUILD_FLOORS[name]) { paintFloor(g, { ...blank, w: 5, h: 5, floor: Array(5).fill(BUILD_FLOORS[name].repeat(5)).join('/') }, 64); out[name] = c.toDataURL('image/jpeg', .87); continue; }
      if (BUILD_RUGS[name]) {   // the whole rug, in the middle of a wooden floor
        const [x, z, w_, h_] = { runner: [1, 2, 4, 1], rugRound: [2, 1, 3, 3] }[name] || [1, 1, 4, 3], row = ('.'.repeat(x) + BUILD_RUGS[name].repeat(w_)).padEnd(7, '.');
        g.fillStyle = '#5a3d26'; g.fillRect(0, 0, w, h); g.save(); if (w_ === 3) g.translate(-w / 12, 0);
        paintFloor(g, { ...blank, w: 7, h: 5, floor: Array(5).fill('o'.repeat(7)).join('/'), rugs: Array.from({ length: 5 }, (_, i) => i >= z && i < z + h_ ? row : '.......').join('/') }, w / 6); g.restore();
        out[name] = c.toDataURL('image/jpeg', .87); continue;
      }
      const l = BUILD_LINES[name], all = meshes(l ? { ...blank, w: 2, tops: '../' + (_TB_WALLS.includes(l) ? l + l : '.' + l) } : { ...blank, things: BUILD_THINGS[name] }), b = new T.Box3();
      all.children.forEach(m => { m.computeBoundingBox(); b.union(m.boundingBox); });
      const mid = b.getCenter(new T.Vector3()), r = Math.max(.75, b.getSize(new T.Vector3()).length()); lab.add(all); cam.position.set(mid.x + r * .9, mid.y + r * .8, mid.z + r * 1.4); cam.lookAt(mid); ren.render(lab, cam); keep(name); lab.remove(all); drop(all);
    }
    ren.setPixelRatio(was); ren.setSize(size.x, size.y, false); return out;
  }
  return { plan, meshes, drop, photos };
}
