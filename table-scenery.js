// ── Tabletop Scenery ─────────────────────────────────────────────────────────
// What has been built on a map, drawn: the floor as paint on the ground, and every wall, door, tree and table in 3D.
// Each kind of thing is one shape that the graphics card repeats, so a map full of walls costs about as much as one wall.

// How high someone stands who is put on top of one of these
const SCENERY_TOP = {
  wall: 1.2, brickWall: 1.2, timberWall: 1.2, plankWall: 1.18, caveWall: 1.15, hedge: 1.1, pillar: 1.55, shelf: 1.38, wardrobe: 1.34, rock: .52, hearth: .8, table: .53, longTable: .53, desk: .56, counter: .74, chair: .4, stool: .38, bench: .36,
  bed: .39, chest: .5, barrel: .61, crate: .5, sacks: .3, throne: .5, altar: .61, coffin: .36, anvil: .62, stairs: .4, stump: .34, log: .34, cart: .4, gold: .2,
};

// The same square always gets the same "random" numbers, so nothing jumps about when a neighbour changes
function _scChance(x, z, n) { const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v); }

// ── The floor ──
const SCENERY_SOFT = { grass: ['#56733f', '#6a8748'], path: ['#8a7650', '#a08a60'], water: ['#2b646b', '#4b9090'], sand: ['#c2ab78', '#d4c092'], snow: ['#dbe5ea', '#f6fafb'], mud: ['#5d4a36', '#75604a'], lava: ['#a8321a', '#ffb13d'] };
function paintFloor(g, map, P) {
  const r = _scChance;
  const WALLS = /Wall$|^wall$|^hedge$/, LOW = /^(tree|oak|deadTree|rock|pillar|barrel|crate|sacks|chest|table|longTable|desk|counter|bed|shelf|wardrobe|hearth|throne|altar|statue|coffin|weapons|anvil|well|bush|stump|log|tent|cart|cauldron|crystals)$/;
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
  // Things sit in a soft shadow of their own, which keeps them from looking pasted on
  g.fillStyle = 'rgba(8,10,8,.13)';
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) { const t = thingAt(map, x, z); if (WALLS.test(t)) for (const o of [.06, .13, .22]) g.fillRect((x - o) * P, (z - o) * P, (1 + o * 2) * P, (1 + o * 2) * P); else if (LOW.test(t)) for (const o of [.34, .44, .52]) { g.beginPath(); g.arc((x + .5) * P, (z + .5) * P, o * P, 0, 7); g.fill(); } }
  for (const layer of ['tops', 'sides']) if (map[layer]) for (let z = 0; z <= map.h; z++) for (let x = 0; x <= map.w; x++) if (builtAt(map, layer, x, z)) for (const o of [.13, .2, .28]) layer === 'tops' ? g.fillRect(x * P, (z - o) * P, P, o * 2 * P) : g.fillRect((x - o) * P, z * P, o * 2 * P, P);
  // Fires and torches warm the ground around them. Painted, so it costs nothing while the camera moves.
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const t = thingAt(map, x, z), far = { fire: 3, hearth: 3, torch: 2.1, cauldron: 1.6, candles: 1.5 }[t] || (floorAt(map, x, z) === 'lava' ? 1.3 : 0); if (!far) continue;
    const a = (x + .5) * P, b = (z + .5) * P, glow = g.createRadialGradient(a, b, 0, a, b, far * P);
    glow.addColorStop(0, 'rgba(255,170,80,.55)'); glow.addColorStop(.45, 'rgba(255,140,60,.2)'); glow.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = glow; g.fillRect(a - far * P, b - far * P, far * 2 * P, far * 2 * P);
  }
}

// ── Walls and things in 3D. The shapes themselves are in table-shapes.js. ──
function makeScenery(T) {
  const shapes = makeShapes(T), LINES = { w: 'wall', B: 'brickWall', P: 'timberWall', W: 'plankWall', H: 'hedge', F: 'fence', I: 'bars' };
  const LOOSE = /^(tree|oak|deadTree|rock|bush|flowers|mushrooms|crystals|bones|gold|sacks|crate|barrel|stump|table|cauldron|fire|stool)$/, GROWN = /^(tree|oak|deadTree|bush|rock|mushrooms|crystals)$/;

  // What to draw: kind → places. Written out as data first, so it can be looked at without a screen.
  function plan(map) {
    const out = {}, add = (kind, x, z, turn, at, size = 1, tint = 1) => (out[kind] = out[kind] || []).push({ x, z, turn, at, size, tint });
    const QUARTER = Math.PI / 2, line = (layer, x, z) => builtAt(map, layer, x, z), is = (x, z, name) => thingAt(map, x, z) === name;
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
      let q = facing(map, x, z); const own = !!builtAt(map, 'turns', x, z);
      if (t === 'longTable' || t === 'counter') {
        // Neighbours join into one long piece
        const l = is(x - 1, z, t), e = is(x + 1, z, t), u = is(x, z - 1, t), d = is(x, z + 1, t), tb = (u || d) && !(l || e); if (tb !== !!(q % 2) && (l || e || u || d)) q = tb ? 1 : 0;
        add(t, a, b, q * QUARTER, at);
        if (t === 'longTable') { const [back, front] = q % 2 ? (q === 1 ? [d, u] : [u, d]) : q ? [e, l] : [l, e]; if (!back) add('longTableEnd', a, b, q * QUARTER, at); if (!front) add('longTableEnd', a, b, q * QUARTER + Math.PI, at); }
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
    const blank = { w: 1, h: 1, floor: '', things: '', tops: '', sides: '', turns: '' };
    for (const name of names) {
      if (BUILD_FLOORS[name]) { paintFloor(g, { ...blank, w: 5, h: 5, floor: Array(5).fill(BUILD_FLOORS[name].repeat(5)).join('/') }, 64); out[name] = c.toDataURL('image/jpeg', .87); continue; }
      const l = BUILD_LINES[name], all = meshes(l ? { ...blank, w: 2, tops: '../' + (_TB_WALLS.includes(l) ? l + l : '.' + l) } : { ...blank, things: BUILD_THINGS[name] }), b = new T.Box3();
      all.children.forEach(m => { m.computeBoundingBox(); b.union(m.boundingBox); });
      const mid = b.getCenter(new T.Vector3()), r = Math.max(.75, b.getSize(new T.Vector3()).length()); lab.add(all); cam.position.set(mid.x + r * .9, mid.y + r * .8, mid.z + r * 1.4); cam.lookAt(mid); ren.render(lab, cam); keep(name); lab.remove(all); drop(all);
    }
    ren.setPixelRatio(was); ren.setSize(size.x, size.y, false); return out;
  }
  return { plan, meshes, drop, photos };
}
