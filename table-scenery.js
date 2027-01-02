// ── Tabletop Scenery ─────────────────────────────────────────────────────────
// What has been built on a map, drawn: the shadows and glow on the ground, and every wall, door, tree and table in 3D.
// Each kind of thing is one shape that the graphics card repeats, so a map full of walls costs about as much as one wall.

// How high someone stands who is put on top of one of these
const SCENERY_TOP = {
  wall: 1.2, brickWall: 1.2, timberWall: 1.2, plankWall: 1.18, caveWall: 1.15, hedge: 1.1, pillar: 1.55, shelf: 1.38, wardrobe: 1.34, rock: .52, hearth: .8, table: .53, longTable: .53, desk: .56, counter: .74, chair: .4, stool: .38, bench: .36,
  bed: .39, chest: .5, barrel: .61, crate: .5, sacks: .3, throne: .5, altar: .61, coffin: .36, anvil: .62, stairs: .4, stump: .34, log: .34, cart: .4, gold: .2,
  planter: .34, flowerBed: .14, pottedPlant: .4, fountain: .28, gardenBench: .37, pew: .38, font: .72, bell: 1.3, sarcophagus: .6, doubleBed: .4, armchair: .4, sofa: .4, dresser: .68, mirror: 1.2, bath: .4, stove: .74, piano: .98, wineRack: 1.14,
  stall: .62, hay: .36, trough: .3, boat: .16, crane: .3, fishBarrels: .46, cage: 1.02, trapdoor: .05, rubble: .2, portal: .09, alchemy: .56, dummy: .3,
};

// ── The floor. The ground, floors and rugs themselves are painted by table-ground.js. ──
// How far things that shine light the ground, and in which colour
const SCENERY_GLOW = { fire: 3, hearth: 3, torch: 2.1, cauldron: 1.6, candles: 1.5, prayerCandles: 1.7, lampPost: 2.5, stove: 1.6, portal: 2.4, magicCircle: 1.7 }, SCENERY_VIOLET = /^(portal|magicCircle)$/;
function paintFloor(g, map, P, part) {
  const WALLS = /Wall$|^wall$|^hedge$/, LOW = /^(tree|oak|deadTree|rock|pillar|barrel|crate|sacks|chest|table|longTable|desk|counter|bed|shelf|wardrobe|hearth|throne|altar|statue|coffin|weapons|anvil|well|bush|stump|log|tent|cart|cauldron|crystals|fountain|planter|pottedPlant|gardenBench|pew|font|bell|sarcophagus|doubleBed|armchair|sofa|dresser|mirror|bath|stove|piano|wineRack|stall|hay|trough|boat|crane|fishBarrels|cage|rubble|alchemy|dummy|roses)$/;
  groundArt.paintFloors(g, map, P, part);
  if (map.rugs) groundArt.paintRugs(g, map, P);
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
