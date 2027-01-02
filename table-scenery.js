// ── Tabletop Scenery ─────────────────────────────────────────────────────────
// What has been built on a map, drawn: the floor as paint on the ground, and every wall, door, tree and table in 3D.
// Each kind of thing is one shape that the graphics card repeats, so a map full of walls costs about as much as one wall.

// How high someone stands who is put on top of one of these
const SCENERY_TOP = { wall: 1.2, pillar: 1.5, shelf: 1.3, rock: .55, table: .53, chest: .5, barrel: .62, bed: .3 };

// The same square always gets the same "random" numbers, so nothing jumps about when a neighbour changes
function _scChance(x, z, n) { const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v); }

// ── The floor ──
const SCENERY_SOFT = { grass: ['#56733f', '#6a8748'], path: ['#8a7650', '#a08a60'], water: ['#2b646b', '#4b9090'], sand: ['#c2ab78', '#d4c092'] };
function paintFloor(g, map, P) {
  const r = _scChance;
  for (const pass of [0, 1]) for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const f = floorAt(map, x, z), soft = SCENERY_SOFT[f]; if (!f) continue;
    if (soft && !pass) { g.fillStyle = soft[0]; g.beginPath(); g.arc((x + .5) * P, (z + .5) * P, P * .74, 0, 7); g.fill(); }
    else if (soft) { g.fillStyle = soft[1]; g.globalAlpha = .3; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((x + r(x, z, i)) * P, (z + r(x, z, i + 20)) * P, (.06 + r(x, z, i + 40) * .22) * P, (.03 + r(x, z, i + 60) * .08) * P, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
    else if (pass && f === 'stone') {
      g.fillStyle = '#4f5552'; g.fillRect(x * P, z * P, P, P);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 112 + r(x, z, i * 2 + j) * 34 | 0; g.fillStyle = `rgb(${v},${v + 4},${v})`; g.fillRect((x + i / 2) * P + P / 32, (z + j / 2) * P + P / 32, P / 2 - P / 21, P / 2 - P / 21); }
    } else if (pass) for (let i = 0; i < 4; i++) { const v = r(x, z, i) * 26 | 0; g.fillStyle = `rgb(${118 + v},${80 + v},${48 + v})`; g.fillRect(x * P, (z + i / 4) * P, P, P / 4 - P / 42); }
  }
  // Fires and torches warm the ground around them. Painted, so it costs nothing while the camera moves.
  for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
    const t = thingAt(map, x, z), far = t === 'fire' ? 3 : t === 'torch' ? 2.1 : 0; if (!far) continue;
    const a = (x + .5) * P, b = (z + .5) * P, glow = g.createRadialGradient(a, b, 0, a, b, far * P);
    glow.addColorStop(0, 'rgba(255,170,80,.55)'); glow.addColorStop(.45, 'rgba(255,140,60,.2)'); glow.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = glow; g.fillRect(a - far * P, b - far * P, far * 2 * P, far * 2 * P);
  }
}

// ── The shapes ──
function makeScenery(T) {
  const Q = { oak: 0x7a5231, dark: 0x553720, brass: 0xc9a55c, iron: 0x3a4046, rock: 0x8b9086, trunk: 0x4b3828, cloth: 0x7d3a34, linen: 0xd9cfb8 };
  // part: [shape, colour, x, y, z, { rx, ry, rz, sx, sy, sz }]. All parts of a thing become one shape that carries its own colours.
  function join(parts) {
    const pos = [], nor = [], col = [], c = new T.Color(), e = new T.Euler(), q = new T.Quaternion(), m = new T.Matrix4();
    for (const [geo, colour, x = 0, y = 0, z = 0, o = {}] of parts) {
      const flat = geo.index ? geo.toNonIndexed() : geo; if (o.flat) flat.computeVertexNormals();
      flat.applyMatrix4(m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0)), new T.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)));
      pos.push(...flat.attributes.position.array); nor.push(...flat.attributes.normal.array); c.set(colour);
      for (let i = 0; i < flat.attributes.position.count; i++) col.push(c.r, c.g, c.b);
      geo.dispose(); flat.dispose();
    }
    const out = new T.BufferGeometry();
    for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(name, new T.Float32BufferAttribute(list, 3));
    return out;
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), tube = (a, b, h, n = 12) => new T.CylinderGeometry(a, b, h, n), stone = r => new T.DodecahedronGeometry(r), BRICK = [0x878d88, 0x979c95, 0x767d79];
  const bricks = []; for (let y = 0; y < 4; y++) for (let i = 0; i < 2; i++) bricks.push(y % 2 ? [box(.99, .29, .49), BRICK[(y + i) % 3], 0, .15 + y * .3, (i - .5) * .5] : [box(.49, .29, .99), BRICK[(y * 2 + i) % 3], (i - .5) * .5, .15 + y * .3, 0]);
  const thin = []; for (let y = 0; y < 4; y++) for (let i = 0; i < 2; i++) thin.push([box(y % 2 ? (i ? .29 : .69) : .49, .29, .16), BRICK[(y + i * 2) % 3], y % 2 ? (i ? .35 : -.15) : (i - .5) * .5, .15 + y * .3, 0]);
  const ring = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [stone(.11), Q.rock, Math.cos(i * .785) * .34, .07, Math.sin(i * .785) * .34, { flat: true }]);
  const leaf = [[box(.76, 1.15, .1), Q.oak, .38, .58, 0], [box(.72, .08, .13), Q.dark, .38, .25, 0], [box(.72, .08, .13), Q.dark, .38, .92, 0], [new T.SphereGeometry(.05, 10, 8), Q.brass, .66, .58, .08], [new T.SphereGeometry(.05, 10, 8), Q.brass, .66, .58, -.08]];
  const lock = z => [[box(.2, .2, .06), Q.brass, .6, .55, z], [new T.TorusGeometry(.07, .02, 6, 12), Q.iron, .6, .67, z]];
  const books = []; for (let y = 0; y < 3; y++) for (let i = 0; i < 6; i++) books.push([box(.1, .24 + (i * 7 + y) % 3 * .03, .2), [0x7d3a34, 0x3c6b53, 0x8a7340, 0x3d5675][(i * 3 + y) % 4], -.34 + i * .135, .25 + y * .4, -.28]);
  const SHAPES = {
    wall: bricks, thin,
    frame: [[box(.12, 1.25, .24), Q.dark, -.44, .62, 0], [box(.12, 1.25, .24), Q.dark, .44, .62, 0], [box(1, .12, .24), Q.dark, 0, 1.24, 0]],
    leaf, lockedLeaf: [...leaf.map(p => [p[0].clone(), ...p.slice(1)]), [box(.74, .07, .12), Q.iron, .38, .5, 0], ...lock(.1), ...lock(-.1)],
    tree: [[tube(.11, .17, .8, 7), Q.trunk, 0, .4, 0], ...[0, 1, 2].map(i => [new T.ConeGeometry(.72 - i * .17, 1.05 - i * .1, 8), [0x2f5a3c, 0x37653f, 0x3c6b43][i], 0, 1.05 + i * .58, 0, { ry: i, flat: true }])],
    rock: [[stone(.46), Q.rock, 0, .24, 0, { sy: .75, sz: .9, flat: true }], [stone(.2), 0x7c8178, .34, .1, .28, { flat: true }]],
    pillar: [[box(.72, .16, .72), BRICK[2], 0, .08, 0], [tube(.27, .3, 1.24, 14), BRICK[1], 0, .78, 0], [box(.68, .14, .68), BRICK[0], 0, 1.45, 0]],
    table: [[tube(.44, .44, .08, 20), Q.oak, 0, .48, 0], [tube(.08, .14, .46, 8), Q.dark, 0, .23, 0], [tube(.06, .05, .13, 10), Q.brass, .15, .58, .1]],
    chest: [[box(.7, .34, .46), Q.oak, 0, .17, -.2], [new T.CylinderGeometry(.23, .23, .7, 14, 1, false, 0, Math.PI), Q.dark, 0, .34, -.2, { rz: Math.PI / 2 }], [box(.1, .14, .05), Q.brass, 0, .33, .04]],
    barrel: [[tube(.23, .27, .31, 14), Q.oak, 0, .46, 0], [tube(.27, .23, .31, 14), Q.oak, 0, .155, 0], [tube(.285, .285, .05, 14), Q.iron, 0, .31, 0], [tube(.26, .255, .05, 14), Q.iron, 0, .54, 0], [tube(.25, .245, .05, 14), Q.iron, 0, .07, 0]],
    shelf: [[box(.94, 1.3, .05), Q.dark, 0, .65, -.44], ...[-.45, .45].map(x => [box(.05, 1.3, .32), Q.dark, x, .65, -.3]), ...[.06, .46, .86, 1.27].map(y => [box(.94, .05, .32), Q.oak, 0, y, -.3]), ...books],
    bed: [[box(.62, .2, .96), Q.dark, 0, .12, 0], [box(.66, .5, .06), Q.dark, 0, .25, -.46], [box(.56, .1, .9), Q.linen, 0, .26, .02], [box(.6, .1, .56), Q.cloth, 0, .28, .2], [box(.4, .08, .18), 0xf1ead8, 0, .34, -.32]],
    stairs: [0, 1, 2, 3].map(i => [box(.92, .14 * (i + 1), .24), BRICK[i % 3], 0, .07 * (i + 1), .36 - i * .24]),
    torch: [[tube(.05, .07, .9, 8), Q.dark, 0, .45, 0], [tube(.1, .06, .12, 8), Q.iron, 0, .88, 0], [tube(.16, .2, .06, 10), Q.iron, 0, .03, 0]],
    fire: [...ring, [tube(.05, .05, .5, 6), Q.trunk, 0, .1, 0, { rz: 1.4 }], [tube(.05, .05, .5, 6), Q.trunk, 0, .12, 0, { rx: 1.4, ry: .7 }]],
    flame: [[new T.ConeGeometry(.17, .5, 6), 0xffa23c, 0, 0, 0], [new T.ConeGeometry(.09, .34, 6), 0xffe08a, .05, -.03, .09]],
  };
  const geos = {}, geo = kind => geos[kind] = geos[kind] || join(SHAPES[kind]);
  const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: .88 }), glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  // What to draw: kind → places. Written out as data first, so it can be looked at without a screen.
  function plan(map) {
    const out = {}, add = (kind, x, y, z, turn = 0, size = 1, tint = 1, door = null) => (out[kind] = out[kind] || []).push({ x, y, z, turn, size, tint, door });
    const door = (at, x, z, turn) => {
      const s = doorState(map, at), c = Math.cos(turn), n = Math.sin(turn); add('frame', x, 0, z, turn, 1, 1, at);
      add(s.locked ? 'lockedLeaf' : 'leaf', x - .38 * c, 0, z + .38 * n, turn - (s.open ? 1.45 : 0), 1, 1, at);
    };
    const wallish = (x, z) => ['wall', 'door', 'doorOpen', 'locked', 'lockedOpen', 'pillar'].includes(thingAt(map, x, z)), line = (layer, x, z) => !!builtAt(map, layer, x, z);
    for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
      const t = thingAt(map, x, z), r = n => _scChance(x, z, n), a = x + .5, b = z + .5; if (!t) continue;
      if (/^door|^locked/.test(t)) { const lr = wallish(x - 1, z) + wallish(x + 1, z), tb = wallish(x, z - 1) + wallish(x, z + 1); door({ layer: 'things', x, z }, a, b, tb > lr ? Math.PI / 2 : 0); continue; }
      const quarter = Math.floor(r(1) * 4) * Math.PI / 2;
      // Shelves, beds, chests and stairs have their back to a wall when there is one
      const back = wallish(x, z - 1) || line('tops', x, z) ? 0 : wallish(x - 1, z) || line('sides', x, z) ? Math.PI / 2 : wallish(x + 1, z) || line('sides', x + 1, z) ? -Math.PI / 2 : wallish(x, z + 1) || line('tops', x, z + 1) ? Math.PI : 0;
      if (t === 'wall') add(t, a, 0, b, quarter, 1, .9 + r(2) * .16);
      else if (t === 'tree') add(t, a, 0, b, r(1) * 6, .8 + r(2) * .45, .82 + r(3) * .3);
      else if (t === 'rock') add(t, a, 0, b, r(1) * 6, .85 + r(2) * .2, .9 + r(3) * .2);
      else add(t, a, 0, b, ['shelf', 'bed', 'chest', 'stairs'].includes(t) ? back : ['table', 'barrel'].includes(t) ? r(1) * 6 : 0);
      if (t === 'fire') add('flame', a, .32, b, r(1) * 6); if (t === 'torch') add('flame', a, 1.08, b, r(1) * 6, .6);
    }
    for (const [layer, turn] of [['tops', 0], ['sides', Math.PI / 2]]) if (map[layer]) for (let z = 0; z < map.h + 1; z++) for (let x = 0; x < map.w + 1; x++) {
      const c = builtAt(map, layer, x, z), a = x + (turn ? 0 : .5), b = z + (turn ? .5 : 0); if (!c) continue;
      if (c === 'w') add('thin', a, 0, b, turn, 1, .94 + _scChance(x, z, turn) * .1); else door({ layer, x, z }, a, b, turn);
    }
    return out;
  }
  function meshes(map) {
    const group = new T.Group(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color();
    for (const [kind, places] of Object.entries(plan(map))) {
      const mesh = new T.InstancedMesh(geo(kind), kind === 'flame' ? glow : solid, places.length); mesh.castShadow = mesh.receiveShadow = kind !== 'flame'; mesh.frustumCulled = false;
      places.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(new T.Vector3(p.x - map.w / 2, p.y, p.z - map.h / 2), q.setFromAxisAngle(up, p.turn), new T.Vector3(p.size, p.size, p.size))); mesh.setColorAt(i, c.setScalar(p.tint)); });
      if (places[0].door) mesh.userData.doors = places.map(p => p.door);
      group.add(mesh);
    }
    return group;
  }
  // The shapes are kept for next time; only the lists of places go
  function drop(group) { group.children.forEach(m => m.isInstancedMesh && m.dispose()); }

  // Little pictures for the builder, photographed from the real shapes. places: { name: { map, ground: canvas } } for whole maps.
  function photos(ren, places, w = 176, h = 140) {
    const was = ren.getPixelRatio(), size = ren.getSize(new T.Vector2()), c = document.createElement('canvas'), g = c.getContext('2d'), out = {}; c.width = w; c.height = h;
    const lab = new T.Scene(), sun = new T.DirectionalLight(0xffe3b0, 2.5), cam = new T.PerspectiveCamera(30, w / h, .1, 30); sun.position.set(-3, 5, 4);
    lab.background = new T.Color(0x2c4a3e); lab.add(new T.HemisphereLight(0xe8f5ee, 0x3a4a36, 2), sun); ren.setPixelRatio(1); ren.setSize(w, h, false);
    const one = (name, map) => {
      const all = meshes(map), b = new T.Box3(); all.children.forEach(m => { m.computeBoundingBox(); b.union(m.boundingBox); });
      const mid = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length(); lab.add(all); cam.position.set(mid.x + r * .9, mid.y + r * .75, mid.z + r * 1.45); cam.lookAt(mid); ren.render(lab, cam); g.drawImage(ren.domElement, 0, 0, w, h); out[name] = c.toDataURL('image/jpeg', .85); lab.remove(all); drop(all);
    };
    cam.far = 120; cam.updateProjectionMatrix();
    for (const [name, { map, ground }] of Object.entries(places)) {
      const all = meshes(map), tex = new T.CanvasTexture(ground), mat = new T.MeshStandardMaterial({ map: tex, roughness: .95 }), plane = new T.PlaneGeometry(map.w, map.h).rotateX(-Math.PI / 2); tex.colorSpace = T.SRGBColorSpace;
      all.add(new T.Mesh(plane, mat)); lab.add(all); cam.position.set(4, map.w * 1.35, map.w * .95); cam.lookAt(0, 0, .6); ren.render(lab, cam); g.drawImage(ren.domElement, 0, 0, w, h); out[name] = c.toDataURL('image/jpeg', .85); lab.remove(all); drop(all); tex.dispose(); mat.dispose(); plane.dispose();
    }
    const blank = { w: 1, h: 1, floor: '', things: '', tops: '', sides: '' };
    for (const [name, letter] of Object.entries(BUILD_THINGS)) if (!/Open$/.test(name)) one(name, { ...blank, things: letter });
    for (const [name, letter] of Object.entries(BUILD_LINES)) one(name, { ...blank, w: 2, tops: name === 'line' ? '../ww' : '../.' + letter });
    ren.setPixelRatio(was); ren.setSize(size.x, size.y, false);
    for (const [name, letter] of Object.entries(BUILD_FLOORS)) { const row = letter.repeat(5); paintFloor(g, { ...blank, w: 5, h: 5, floor: Array(5).fill(row).join('/') }, 64); out[name] = c.toDataURL('image/jpeg', .85); }
    return out;
  }
  return { plan, meshes, drop, photos };
}
