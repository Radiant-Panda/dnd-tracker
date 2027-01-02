// ── Tabletop Ground ──────────────────────────────────────────────────────────
// The ground as a painted picture: textures for every floor, soft edges where grass, paths and water end, and woven rugs.
// Each texture is a tile four squares wide that is worked out dot by dot once, when it is first needed, and then reused.
// Nothing here knows about 3D: everything is drawn on an ordinary canvas. P is how many dots wide a square is.

// The same square always gets the same "random" numbers, so nothing jumps about when a neighbour changes
function _scChance(x, z, n) { const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v); }

const groundArt = (() => {
  const SIZE = 512, tiles = {}, scaled = new Map(), rugs = new Map();
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const random = seed => { let s = seed * 7919 % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

  // ── Noise that repeats without a seam. u and v run from 0 to 1 across the tile. ──
  function noise(nx, ny, seed) {
    const R = random(seed), at = Float32Array.from({ length: nx * ny }, R), wrap = (v, n) => (v % n + n) % n;
    return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i0 = wrap(i, nx), i1 = wrap(i + 1, nx), j0 = wrap(j, ny) * nx, j1 = wrap(j + 1, ny) * nx; return mix(mix(at[j0 + i0], at[j0 + i1], s), mix(at[j1 + i0], at[j1 + i1], s), t); };
  }
  const cloud = (n, seed) => { const all = [1, 2, 4, 8].map((k, i) => noise(n * k, n * k, seed + i)); return (u, v) => (all[0](u, v) * 8 + all[1](u, v) * 4 + all[2](u, v) * 2 + all[3](u, v)) / 15; };
  // Cells round scattered points, as in cobbles, cracks and light on water. near and next: how far the two closest points are.
  function cells(n, seed, loose = .8) {
    const R = random(seed), px = Float32Array.from({ length: n * n }, () => .5 + (R() - .5) * loose), py = Float32Array.from({ length: n * n }, () => .5 + (R() - .5) * loose), out = { near: 0, next: 0, id: 0 };
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0;
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q) % n + n) % n * n + ((i + p) % n + n) % n, dx = i + p + px[k] - x, dy = j + q + py[k] - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d; }
      out.near = Math.sqrt(a); out.next = Math.sqrt(b); out.id = id; return out;
    };
  }
  // dot(u, v, o) sets o.c, the colour, and o.h, the height. Slopes are then lit from the bottom left, where the map's sun stands.
  function tile(dot, relief, more) {
    const c = canvas(SIZE, SIZE), g = c.getContext('2d'), img = g.createImageData(SIZE, SIZE), d = img.data, high = new Float32Array(SIZE * SIZE), o = { c: [0, 0, 0], h: 0 };
    for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) { dot(x / SIZE, y / SIZE, o); d[i * 4] = o.c[0]; d[i * 4 + 1] = o.c[1]; d[i * 4 + 2] = o.c[2]; d[i * 4 + 3] = 255; high[i] = o.h; }
    if (relief) for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
      const dx = high[y * SIZE + (x + 1) % SIZE] - high[y * SIZE + (x + SIZE - 1) % SIZE], dy = high[(y + 1) % SIZE * SIZE + x] - high[(y + SIZE - 1) % SIZE * SIZE + x], lit = Math.max(.45, Math.min(1.6, 1 + (dx * .8 - dy * .6) * relief));
      for (let k = 0; k < 3; k++) d[i * 4 + k] = d[i * 4 + k] * lit;
    }
    g.putImageData(img, 0, 0); if (more) more(g); return c;
  }
  // Draws something again on the other side wherever it hangs over an edge
  const around = (g, x, y, r, draw) => { for (const a of x < r ? [0, SIZE] : x > SIZE - r ? [0, -SIZE] : [0]) for (const b of y < r ? [0, SIZE] : y > SIZE - r ? [0, -SIZE] : [0]) draw(x + a, y + b); };

  const MAKE = {
    grass() {
      const big = cloud(3, 5), fine = noise(128, 128, 9), A = hex('#3f5e2b'), B = hex('#6b8a43');
      return tile((u, v, o) => { o.c = blend(A, B, big(u, v) * .75 + fine(u, v) * .2); }, 0, g => {
        const R = random(21), TONES = ['#35521f', '#426427', '#527a30', '#64903b', '#78a548', '#8db556', '#a3c368'];
        g.lineCap = 'round';
        const blade = (x, y, a, l, c, w) => around(g, x, y, 26, (p, q) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p, q); g.quadraticCurveTo(p + Math.cos(a) * l * .5, q + Math.sin(a) * l * .5, p + Math.cos(a + .5) * l, q + Math.sin(a + .5) * l); g.stroke(); });
        // Dark blades at the bottom, light ones on top, all leaning more or less the same way
        for (let i = 0; i < 8200; i++) { const k = i / 8200, x = R() * SIZE, y = R() * SIZE, lean = big(x / SIZE, y / SIZE); g.globalAlpha = .55 + R() * .35; blade(x, y, -1.5 + (lean - .5) * 5 + (R() - .5) * 1.5, 7 + R() * 11, TONES[Math.max(0, Math.min(6, Math.floor(k * 3.4 + lean * 2.6 + R() * 1.6)))], .8 + R() * 1.1); }
        for (let i = 0; i < 46; i++) { const x = R() * SIZE, y = R() * SIZE, dark = R() < .4; for (let k = 0; k < 11; k++) blade(x, y, k * .571 + R() * .4, 7 + R() * 8, TONES[dark ? k % 2 : 4 + k % 3], 1.3); }
        g.globalAlpha = .9; for (let i = 0; i < 12; i++) { const x = R() * SIZE, y = R() * SIZE, c = ['#f1eddc', '#ecd66a', '#f1eddc'][i % 3]; around(g, x, y, 6, (p, q) => { g.fillStyle = c; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(p + Math.cos(k * 1.257) * 2.1, q + Math.sin(k * 1.257) * 2.1, 1.5, 0, 7); g.fill(); } g.fillStyle = '#c99a2e'; g.beginPath(); g.arc(p, q, 1.2, 0, 7); g.fill(); }); }
        g.globalAlpha = 1;
      });
    },
    cobbles() {
      const at = cells(15, 31, .62), rough = cloud(20, 4), moss = cloud(5, 8), bend = noise(24, 24, 3), COLOURS = ['#8f887b', '#777269', '#a1978a', '#857a6c', '#6d6c6a', '#99938a', '#8a7b69'].map(hex), GAP = hex('#332e27'), MOSS = hex('#4f5a2e');
      return tile((u, v, o) => {
        const n = rough(u, v), w = (bend(u, v) - .5) * .014, c = at(u + w, v - w), edge = Math.min((c.next - c.near) * .8, (.68 - c.near) * .95) + (n - .5) * .05, stone = ease(.05, .13, edge), dome = clamp(edge / .5),   // rounded off where three stones meet
          tone = COLOURS[c.id * 7 % 11 % 7], k = .82 + _scChance(c.id, 3, 1) * .3 + (n - .5) * .5;
        const gap = blend(GAP, MOSS, ease(.5, .66, moss(u, v)) * .85);
        o.c = blend(gap, [tone[0] * k, tone[1] * k, tone[2] * k], stone); o.h = stone * (.2 + Math.sqrt(1 - (1 - dome) * (1 - dome)) * .8) + n * .12;
      }, 4.2);
    },
    water() {
      const big = cloud(2, 12), bendX = cloud(4, 15), bendY = cloud(4, 19), wide = cells(6, 23, .9), small = cells(13, 29, .9), DEEP = hex('#17505c'), SHOAL = hex('#2f8288'), LIGHT = hex('#a9e0d8');
      return tile((u, v, o) => {
        const bx = (bendX(u, v) - .5) * .2, by = (bendY(u, v) - .5) * .2, a = wide(u + bx, v + by), one = 1 - ease(0, .3, a.next - a.near), b = small(u - by, v + bx), two = 1 - ease(0, .34, b.next - b.near), depth = big(u, v), calm = ease(.34, .62, bendX(v, u));
        o.c = blend(blend(DEEP, SHOAL, clamp(depth * 1.5 - .25)), LIGHT, one * one * (.08 + calm * .34) + two * two * (.05 + calm * .13)); o.h = one * .4 + two * .25;
      }, .4, g => {
        const R = random(77); g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = R() * SIZE, y = R() * SIZE, l = 5 + R() * 15; around(g, x, y, 24, (p, q) => { g.strokeStyle = `rgba(232,252,250,${.18 + (i % 5) * .07})`; g.lineWidth = 1 + i % 3 * .5; g.beginPath(); g.moveTo(p - l, q); g.quadraticCurveTo(p, q - 3.5, p + l, q + 1); g.stroke(); }); }
      });
    },
    path() {
      const big = cloud(4, 41), bend = cloud(20, 45), grain = noise(200, 200, 43), stones = cells(25, 47, .85), A = hex('#6e583b'), B = hex('#a68c62'), GREY = hex('#a59c8b');
      return tile((u, v, o) => { const n = big(u, v), w = (bend(u, v) - .5) * .022, s = stones(u + w, v - w), r = _scChance(s.id, 1, 2), far = r > .6 ? .07 + _scChance(s.id, 4, 9) ** 2 * .34 : 0, is = far ? 1 - ease(far * .75, far, s.near) : 0; o.c = blend(blend(A, B, n * .85 + grain(u, v) * .2), blend(GREY, B, _scChance(s.id, 2, 5) * .6), is * .7); o.h = n * 1.1 + grain(u, v) * .035 + is * (.1 + far * .9) * (1 - s.near); }, 4);
    },
    mud() {
      const big = cloud(5, 51), grain = noise(150, 150, 53), A = hex('#3f3022'), B = hex('#73593c'), WET = hex('#7c8283');
      return tile((u, v, o) => { const n = big(u, v), wet = 1 - ease(.36, .44, n); o.c = blend(blend(A, B, n * .9 + grain(u, v) * .12), WET, wet * .32); o.h = Math.max(.42, n) * 2.2 + grain(u, v) * .05 * (1 - wet); }, 7);
    },
    sand() {
      const bend = cloud(3, 61), grain = noise(256, 256, 63), A = hex('#b39a68'), B = hex('#dcc692');
      return tile((u, v, o) => { const w = Math.sin((v * 20 + u * 3 + bend(u, v) * 5) * Math.PI * 2) * .5 + .5; o.c = blend(A, B, w * .45 + grain(u, v) * .3 + bend(u, v) * .25); o.h = w * .34 * (.3 + bend(v, u)) + grain(u, v) * .08; }, 4);
    },
    snow() {
      const big = cloud(3, 71), grain = noise(256, 256, 73), A = hex('#b9cbd8'), B = hex('#f5f9fb');
      return tile((u, v, o) => { const n = big(u, v); o.c = blend(A, B, clamp(n * 1.3 + grain(u, v) * .15)); o.h = n * 2.2 + grain(u, v) * .015; }, 4, g => { const R = random(75); g.fillStyle = '#fff'; for (let i = 0; i < 240; i++) g.fillRect(R() * SIZE, R() * SIZE, 1.4, 1.4); });
    },
    lava() {
      const bend = cloud(5, 81), at = cells(7, 83, .95), rough = cloud(16, 85), CRUST = hex('#33191a'), RED = hex('#c8300f'), ORANGE = hex('#ff8a1e'), YELLOW = hex('#ffe27a');
      return tile((u, v, o) => { const w = (bend(u, v) - .5) * .16, c = at(u + w, v + w), e = c.next - c.near, hot = 1 - ease(.02, .3, e), n = rough(u, v); o.c = hot > .75 ? blend(ORANGE, YELLOW, (hot - .75) * 4) : hot > .35 ? blend(RED, ORANGE, (hot - .35) * 2.5) : blend([CRUST[0] * (.6 + n), CRUST[1] * (.6 + n), CRUST[2] * (.6 + n)], RED, hot * 2.8); o.h = (1 - hot) * (.6 + n * .7); }, 2.6);
    },
    stone() {
      // Flagstones on half squares; some of them are twice as long or wide
      const N = 8, own = new Int16Array(N * N).fill(-1), R = random(91), slabs = [], rough = cloud(12, 93), crack = cells(5, 95, 1), bend = cloud(8, 97), COLOURS = ['#868b85', '#777d79', '#959a92', '#7f817a', '#8d8a80'].map(hex), GAP = hex('#3b403c'), MOSS = hex('#4d5a35');
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (own[y * N + x] >= 0) continue; let w = 1, h = 1; const r = R(); if (r < .32 && x % 2 === 0 && own[y * N + x + 1] < 0) w = 2; if ((r > .8 || r < .12) && y % 2 === 0 && own[(y + 1) * N + x] < 0 && (w === 1 || own[(y + 1) * N + x + 1] < 0)) h = 2; for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) own[(y + b) * N + x + a] = slabs.length; slabs.push([x, y, w, h]); }
      return tile((u, v, o) => {
        const x = u * N, y = v * N, id = own[Math.min(N - 1, Math.floor(y)) * N + Math.min(N - 1, Math.floor(x))], [a, b, w, h] = slabs[id], n = rough(u, v), e = Math.min(x - a, a + w - x, y - b, b + h - y) + (n - .5) * .07, on = ease(.02, .06, e), t = COLOURS[id * 3 % 5], k = .86 + _scChance(id, 1, 4) * .24 + (n - .5) * .6;
        const c = crack(u + (n - .5) * .08, v), split = _scChance(id, 5, 6) > .7 ? 1 - ease(0, .035, c.next - c.near) : 0;
        o.c = blend(blend(GAP, MOSS, ease(.48, .62, bend(u, v)) * .7), [t[0] * k, t[1] * k, t[2] * k], on * (1 - split * .55)); o.h = ease(.0, .14, e) * .9 + n * .5 - split * .3;
      }, 2.5);
    },
    wood() {
      const N = 16, along = noise(7, 190, 101), fine = noise(20, 512, 103), wave = cloud(4, 105), R = random(107), ends = Array.from({ length: N }, () => { const a = R() * .5; return [a, a + .35 + R() * .12]; }), COLOURS = ['#8a5d38', '#7b5131', '#966841', '#83563a', '#8f6238'].map(hex), GAP = hex('#2c1c10');
      return tile((u, v, o) => {
        const row = Math.floor(v * N), [a, b] = ends[row], part = u < a || u >= b ? 0 : 1, id = row * 2 + part, y = v * N - row, side = Math.min(y, 1 - y), end = Math.min(Math.abs(u - a), Math.abs(u - b)) * 32, on = Math.min(ease(.015, .06, side), ease(.03, .09, end));
        const g = along((u + id * .37) % 1, (v + wave(u, v) * .012 + id * .13) % 1), f = fine(u, v), t = COLOURS[id * 7 % 5], k = .84 + _scChance(id, 2, 7) * .24 + (g - .5) * .42 + (f - .5) * .18, nail = end > .16 && end < .3 && (Math.abs(y - .25) < .045 || Math.abs(y - .75) < .045) ? .45 : 1;
        o.c = blend(GAP, [t[0] * k * nail, t[1] * k * nail, t[2] * k * nail], on); o.h = on * .55 + g * .14;
      }, 3);
    },
    marble() {
      const N = 8, bend = cloud(3, 111), vein = cloud(4, 113), thin = cloud(7, 115), LIGHT = hex('#dedad0'), DARK = hex('#59656c'), GAP = hex('#8a8a84');
      return tile((u, v, o) => {
        const x = Math.floor(u * N), y = Math.floor(v * N), e = Math.min(u * N - x, x + 1 - u * N, v * N - y, y + 1 - v * N), id = y * N + x, s = _scChance(id, 1, 1), w = bend(u, v) * .5, a = Math.abs(vein((u + w + s) % 1, (v + w + s * .7) % 1) - .5), b = Math.abs(thin((u - w + s) % 1, (v + s) % 1) - .5), line = Math.max(1 - ease(0, .035, a), (1 - ease(0, .018, b)) * .6), light = (x + y) % 2, t = light ? LIGHT : DARK, k = .92 + s * .13 + (vein(u, v) - .5) * .25;
        o.c = blend(GAP, blend([t[0] * k, t[1] * k, t[2] * k], light ? [140, 138, 134] : [214, 220, 222], line * (light ? .5 : .55)), ease(.012, .03, e)); o.h = ease(0, .04, e) * .4;
      }, 1.6);
    },
    rock() {
      const at = cells(6, 121, 1), rough = cloud(9, 123), A = hex('#161b19'), B = hex('#363d39');
      return tile((u, v, o) => { const n = rough(u, v), c = at(u + (n - .5) * .09, v + (n - .5) * .09), e = ease(0, .1, c.next - c.near); o.c = blend(A, B, n * .8 * (.45 + e * .55) + _scChance(c.id, 1, 1) * .15); o.h = n * 1.4 + e * .35; }, 4);
    },
    // Yarn: small loops in rows. Laid over a finished rug, darker between the loops.
    weave() {
      const wool = noise(256, 128, 131), fuzz = noise(64, 64, 133);
      return tile((u, v, o) => { const y = v * 128, row = Math.floor(y), x = u * 128 + (row % 2) * .5, a = Math.abs(x - Math.floor(x) - .5) * 2, b = Math.abs(y - row - .5) * 2, k = 255 * (1 - .2 * a * a - .26 * b * b * b - wool(u, v) * .16 - fuzz(u, v) * .07); o.c = [k, k, k]; }, 0);
    },
  };
  // The tile at the size it is drawn, kept because making it small again and again is slow
  function tileFor(kind, P) {
    const key = kind + P; if (scaled.has(key)) return scaled.get(key);
    const from = tiles[kind] = tiles[kind] || MAKE[kind](); let c = from;
    if (P * 4 !== SIZE) { c = canvas(P * 4, P * 4); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, P * 4, P * 4); }
    if (scaled.size > 36) scaled.clear(); scaled.set(key, c); return c;
  }
  const cover = (g, kind, P, x, y, w, h) => { g.fillStyle = g.createPattern(tileFor(kind, P), 'repeat'); g.fillRect(x, y, w, h); };

  // ── Floors with soft edges ──
  // under: a rim outside the edge; over: a rim just inside it. Both [colour, strength].
  const SOFT = { grass: { under: ['#26381b', .35] }, sand: { under: ['#5f5238', .3] }, path: { under: ['#3d3524', .5], over: ['#4b3d27', .35] }, mud: { under: ['#2b2117', .5] }, snow: { under: ['#3c4b58', .45], over: ['#ffffff', .5] }, lava: { under: ['#1c0f0d', .9], over: ['#ffd25e', .5] }, water: { under: ['#4a402c', .85], over: ['#d9f3ee', .7], shallow: ['#7cc4b4', .45] } };
  const softly = noise(23, 23, 141), finely = noise(61, 61, 143);
  // field(x, z): 1 well inside, 0 well outside and .5 on the edge, over the squares x0..x1, z0..z1
  function soft(g, P, kind, [x0, z0, x1, z1], field, Q) {
    const w = (x1 - x0) * Q, h = (z1 - z0) * Q, small = (fn) => { const c = canvas(w, h), s = c.getContext('2d'), img = s.createImageData(w, h); fn(img.data); s.putImageData(img, 0, 0); return c; }, look = SOFT[kind], F = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const a = x0 + (x + .5) / Q, b = z0 + (y + .5) / Q, f = field(x, y, a, b); F[i] = f <= 0 ? 0 : f >= .97 ? 1 : f + (softly(a / 9, b / 9) - .5) * .24 + (finely(a / 9, b / 9) - .5) * .12; }
    const rim = (colour, strength) => small(d => { const c = hex(colour); for (let i = 0; i < F.length; i++) { const a = strength(F[i], i); if (a > 0) { d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = a * 255; } } });
    const put = (c, on = g, x = x0 * P, y = z0 * P) => { on.imageSmoothingQuality = 'high'; on.drawImage(c, x, y, (x1 - x0) * P, (z1 - z0) * P); };
    if (look.under) put(rim(look.under[0], f => ease(.2, .4, f) * look.under[1]));
    const all = canvas((x1 - x0) * P, (z1 - z0) * P), a = all.getContext('2d', { willReadFrequently: true });
    a.save(); a.translate(-x0 * P, -z0 * P); cover(a, kind, P, x0 * P, z0 * P, all.width, all.height); a.restore();
    a.globalCompositeOperation = 'source-atop';
    if (look.shallow) put(rim(look.shallow[0], f => (1 - ease(.5, .95, f)) * look.shallow[1]), a, 0, 0);
    if (look.over) put(rim(look.over[0], (f, i) => ease(.36, .44, f) * (1 - ease(.47, .58, f)) * look.over[1] * (kind === 'water' ? .55 + finely(i % w / Q / 5, Math.floor(i / w) / Q / 5) * .7 : 1)), a, 0, 0);
    a.globalCompositeOperation = 'destination-in'; put(rim('#000000', f => ease(.34, .46, f)), a, 0, 0);
    g.drawImage(all, x0 * P, z0 * P);
  }
  // How much of the neighbourhood of each dot is covered, for a list of squares. open(x, z) tells whether a square counts.
  function spread(box, Q, open) {
    const [x0, z0, x1, z1] = box, w = (x1 - x0) * Q, h = (z1 - z0) * Q, r = Math.round(Q * .33); let a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (open(x, z)) for (let j = 0; j < Q; j++) a.fill(1, ((z - z0) * Q + j) * w + (x - x0) * Q, ((z - z0) * Q + j) * w + (x - x0 + 1) * Q);
    const pass = (from, to, n, m, step, next) => { for (let j = 0; j < m; j++) { const o = j * next, at = i => from[o + (i < 0 ? 0 : i >= n ? n - 1 : i) * step]; let sum = 0; for (let i = -r; i <= r; i++) sum += at(i); for (let i = 0; i < n; i++) { to[o + i * step] = sum / (r * 2 + 1); sum += at(i + r + 1) - at(i - r); } } };
    for (let k = 0; k < 2; k++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1); }
    return a;
  }

  // ── Plain ground, under everything ──
  function paintGround(g, map, P) {
    const W = map.w * P, H = map.h * P, kind = { stone: 'stone', sand: 'sand', snow: 'snow', rock: 'rock' }[map.ground] || 'grass';
    cover(g, kind, P, 0, 0, W, H);
    if (map.ground === 'forest') {
      // A clearing in the woods, with a path and a stream
      const Q = map.w * map.h > 700 ? 10 : 16, near = (f, wide) => (x, y, a, b) => clamp(.5 + (wide - Math.abs(b - f(a, map.h))) * .9);
      g.fillStyle = 'rgba(22,38,18,.2)'; g.fillRect(0, 0, W, H);
      soft(g, P, 'path', [0, 0, map.w, map.h], near(forestPath, .72), Q); soft(g, P, 'water', [0, 0, map.w, map.h], near(forestStream, .82), Q);
    }
  }
  // part: only these squares [x0, z0, x1, z1] need to be right; whoever calls keeps the rest from being touched
  function paintFloors(g, map, P, part = [0, 0, map.w, map.h]) {
    const Q = map.w * map.h > 700 ? 10 : 16, hard = /^(stone|wood|cobbles|marble|rug)$/, at = new Map();
    if (map.floor) for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) { const f = floorAt(map, x, z); if (f) at.has(f) ? at.get(f).push([x, z]) : at.set(f, [[x, z]]); }
    for (const kind of Object.keys(SOFT)) {
      const list = at.get(kind); if (!list) continue;
      const xs = list.map(c => c[0]), zs = list.map(c => c[1]), box = [Math.max(0, Math.min(...xs) - 1, part[0] - 1), Math.max(0, Math.min(...zs) - 1, part[1] - 1), Math.min(map.w, Math.max(...xs) + 2, part[2] + 1), Math.min(map.h, Math.max(...zs) + 2, part[3] + 1)];
      if (box[0] >= box[2] || box[1] >= box[3]) continue;
      // Beside a laid floor there is no soft edge: water runs up to the quay
      const own = spread(box, Q, (x, z) => floorAt(map, x, z) === kind), beside = [...at.keys()].some(k => hard.test(k)) ? spread(box, Q, (x, z) => { const f = floorAt(map, x, z); return f === kind || hard.test(f); }) : own, w = (box[2] - box[0]) * Q;
      soft(g, P, kind, box, (x, y) => Math.min(beside[y * w + x], own[y * w + x] * 2), Q);
    }
    for (const [kind, list] of at) if (hard.test(kind)) {
      const t = tileFor(kind === 'rug' ? 'wood' : kind, P);
      for (const [x, z] of list) g.drawImage(t, x % 4 * P, z % 4 * P, P, P, x * P, z * P, P, P);
      if (kind === 'rug') paintRugs(g, { ...map, rugs: (map.floor || '').replace(/[^/]/g, c => c === BUILD_FLOORS.rug ? BUILD_RUGS.rugRed : '.') }, P);   // maps from before rugs had a layer of their own
    }
    // Large patches of light and shade, so nobody sees a tile repeat. A map picture is left as it is.
    if (map.ground !== 'picture') {
      const w = Math.ceil(map.w * .7) + 1, h = Math.ceil(map.h * .7) + 1, c = canvas(w, h), s = c.getContext('2d');
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = _scChance(x, y, 17) - .5; s.fillStyle = v < 0 ? `rgba(8,16,10,${-v * .3})` : `rgba(255,246,205,${v * .17})`; s.fillRect(x, y, 1, 1); }
      g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, map.w * P, map.h * P);
    }
  }

  // ── Rugs. Drawn whole, like a picture of a real one, then woven over. ──
  const DYES = {
    rugRed: { field: '#7d2428', deep: '#571619', light: '#b8503f', edge: '#d9b36a', dark: '#232b47', pale: '#eee0bd', leaf: '#5c6b45' },
    rugBlue: { field: '#26456b', deep: '#172c49', light: '#5b87ad', edge: '#dcc58e', dark: '#7a2f2b', pale: '#f0e7cc', leaf: '#6d8a7c' },
    rugGreen: { field: '#2f5840', deep: '#1c3a2a', light: '#6f9966', edge: '#d8be78', dark: '#6e2b2c', pale: '#f0e6c6', leaf: '#93ad6c' },
    rugRound: { field: '#63325f', deep: '#3e1d40', light: '#a8648f', edge: '#dfc07c', dark: '#25365a', pale: '#f0e2c6', leaf: '#6f8f86' },
    runner: { field: '#8c3026', deep: '#5d1b18', light: '#c9704a', edge: '#dfc07e', dark: '#1f4147', pale: '#f1e5c4', leaf: '#5f7f63' },
  };
  const ring = (g, x, y, r, c, r2 = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0, r), Math.max(0, r2), 0, 0, 7); g.fill(); };
  // Petals round a middle: the flower all the borders and fields are made of
  function flower(g, x, y, r, n, out, mid, eye, turn = 0) {
    for (const [k, c] of [[1, out], [.74, mid]]) { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = turn + i * Math.PI * 2 / n; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .47 * k, r * 1.35 / n * k + r * .06, a, 0, 7); g.fill(); } }
    ring(g, x, y, r * .3, eye); ring(g, x, y, r * .14, out);
  }
  const leafAt = (g, x, y, l, a, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); const t = (k, s) => [x + Math.cos(a + s) * l * k, y + Math.sin(a + s) * l * k]; g.quadraticCurveTo(...t(.6, .55), ...t(1, 0)); g.quadraticCurveTo(...t(.6, -.55), x, y); g.fill(); };
  // A shape with n lobes, pulled long or wide
  function lobes(g, x, y, a, b, n, deep, c, line) { g.beginPath(); for (let i = 0; i <= 120; i++) { const t = i * Math.PI / 60, k = 1 - deep + deep * Math.abs(Math.cos(t * n / 2)); g.lineTo(x + Math.cos(t) * a * k, y + Math.sin(t) * b * k); } g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (line) { g.strokeStyle = line; g.stroke(); } }
  const starAt = (g, x, y, r, n, c, inner) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  function medallion(g, x, y, a, b, D, P) {
    g.lineWidth = Math.max(1, P * .012); const s = Math.min(a, b);
    lobes(g, x, y, a, b, 16, .1, D.edge); lobes(g, x, y, a * .95, b * .95, 16, .1, D.dark); for (let i = 0; i < 16; i++) { const t = (i + .0) * Math.PI / 8; flower(g, x + Math.cos(t) * a * .8, y + Math.sin(t) * b * .8, s * .1, 5, D.edge, D.light, D.pale, t); }
    lobes(g, x, y, a * .68, b * .68, 12, .13, D.edge); lobes(g, x, y, a * .64, b * .64, 12, .13, D.light); for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6; leafAt(g, x + Math.cos(t) * a * .3, y + Math.sin(t) * b * .3, s * .26, Math.atan2(Math.sin(t) * b, Math.cos(t) * a), i % 2 ? D.leaf : D.pale); }
    lobes(g, x, y, a * .36, b * .36, 8, .16, D.edge); lobes(g, x, y, a * .32, b * .32, 8, .16, D.deep); flower(g, x, y, s * .25, 8, D.edge, D.pale, D.field);
  }
  // What fills the middle of a rug, W by H dots, drawn from its centre outwards so that both halves match
  function field(g, kind, x, y, W, H, D, P) {
    g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.fillStyle = D.field; g.fillRect(x, y, W, H);
    const mx = x + W / 2, my = y + H / 2, step = (len, size) => len / Math.max(1, Math.round(len / size)), s = Math.min(W, H);
    if (kind === 'rugRed') {
      // Vines and flowers, a medallion in the middle and a quarter of one in every corner
      const sx = step(W, P * .3), sy = step(H, P * .3); g.lineWidth = Math.max(1, P * .011);
      for (let i = 0; i * sx < W / 2 + sx; i++) for (let j = 0; j * sy < H / 2 + sy; j++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = mx + a * i * sx, q = my + b * j * sy; if ((i + j) % 2) { flower(g, p, q, P * .068, 6, D.edge, (i % 2 ? D.light : D.pale), D.dark, i); } else { g.strokeStyle = D.leaf; g.beginPath(); g.moveTo(p - a * sx * .8, q); g.bezierCurveTo(p - a * sx * .3, q - b * sy * .6, p + a * sx * .3, q + b * sy * .6, p + a * sx * .8, q); g.stroke(); for (const t of [-.45, .45]) leafAt(g, p + a * sx * t, q + b * sy * t * .5, P * .075, Math.atan2(b * (t > 0 ? -1 : 1), a * .6), D.leaf); ring(g, p, q, P * .018, D.edge); } }
      for (const a of [x, x + W]) for (const b of [y, y + H]) medallion(g, a, b, s * .33, s * .33, D, P);
      const long = Math.min(1.45, Math.max(W, H) / s), a = s * .36 * (W > H ? long : 1), b = s * .36 * (H > W ? long : 1);
      if (long > 1.1) for (const t of [-1, 1]) { const p = W > H ? [mx + t * a * 1.17, my] : [mx, my + t * b * 1.17]; flower(g, ...p, s * .1, 8, D.edge, D.dark, D.pale); }
      medallion(g, mx, my, a, b, D, P);
    } else if (kind === 'rugBlue') {
      // Eight-pointed stars with crosses between them
      const sx = step(W, P * .5), sy = step(H, P * .5), r = Math.min(sx, sy) * .5;
      for (let i = 0; i < Math.round(W / sx); i++) for (let j = 0; j < Math.round(H / sy); j++) {
        const p = x + (i + .5) * sx, q = y + (j + .5) * sy, alt = (i + j) % 2;
        starAt(g, p, q, r * 1.02, 8, D.edge, .74); starAt(g, p, q, r * .92, 8, alt ? D.deep : D.dark, .74); starAt(g, p, q, r * .7, 8, D.light, .6); starAt(g, p, q, r * .56, 8, D.pale, .55); flower(g, p, q, r * .36, 8, D.dark, D.edge, D.deep);
      }
      for (let i = 0; i <= Math.round(W / sx); i++) for (let j = 0; j <= Math.round(H / sy); j++) { const p = x + i * sx, q = y + j * sy; starAt(g, p, q, r * .44, 4, D.edge, .42); starAt(g, p, q, r * .32, 4, D.light, .42); ring(g, p, q, r * .07, D.pale); }
    } else if (kind === 'rugGreen') {
      // A trellis with a flower in every opening
      const sx = step(W, P * .44), sy = step(H, P * .44); g.lineWidth = Math.max(1.5, P * .026);
      for (const [c, w] of [[D.deep, .05], [D.edge, .022]]) { g.strokeStyle = c; g.lineWidth = Math.max(1, P * w); for (let i = -1; i <= Math.round(W / sx); i++) for (let j = -1; j <= Math.round(H / sy); j++) { const p = x + (i + .5) * sx, q = y + (j + .5) * sy; g.beginPath(); g.moveTo(p, q - sy / 2); g.bezierCurveTo(p + sx * .1, q - sy * .2, p + sx * .2, q - sy * .1, p + sx / 2, q); g.bezierCurveTo(p + sx * .2, q + sy * .1, p + sx * .1, q + sy * .2, p, q + sy / 2); g.bezierCurveTo(p - sx * .1, q + sy * .2, p - sx * .2, q + sy * .1, p - sx / 2, q); g.bezierCurveTo(p - sx * .2, q - sy * .1, p - sx * .1, q - sy * .2, p, q - sy / 2); g.stroke(); } }
      for (let i = 0; i <= Math.round(W / sx); i++) for (let j = 0; j <= Math.round(H / sy); j++) { const p = x + i * sx, q = y + j * sy; for (let k = 0; k < 4; k++) leafAt(g, p, q, P * .17, k * Math.PI / 2 + Math.PI / 4, D.light); flower(g, p, q, P * .105, 8, D.edge, (i + j) % 2 ? D.dark : D.pale, (i + j) % 2 ? D.pale : D.dark); }
      for (let i = 0; i < Math.round(W / sx); i++) for (let j = 0; j < Math.round(H / sy); j++) ring(g, x + (i + .5) * sx, y + (j + .5) * sy, P * .028, D.pale);
    } else {
      // A runner: diamonds one after another along it
      const level = W >= H, len = level ? W : H, wide = level ? H : W, d = step(len, P * .8);
      g.save(); g.translate(mx, my); if (!level) g.rotate(Math.PI / 2); g.translate(-len / 2, 0);
      for (let i = 0; i < Math.round(len / d); i++) {
        const p = (i + .5) * d, dia = (k, c) => { g.fillStyle = c; g.beginPath(); const n = 6; for (let t = 0; t < n * 4; t++) { const e = t / n | 0, f = Math.floor((t % n) / 2) * 2 / n + (t % 2) * 2 / n, pts = [[1, 0], [0, 1], [-1, 0], [0, -1]], A = pts[e], B = pts[(e + 1) % 4], u = mix(A[0], B[0], f), v = mix(A[1], B[1], Math.floor((t % n) / 2) * 2 / n); g.lineTo(p + u * d * .5 * k, v * wide * .47 * k); } g.fill(); };
        dia(1, D.edge); dia(.9, i % 2 ? D.dark : D.deep); dia(.66, D.light); dia(.52, D.pale); dia(.42, D.dark); flower(g, p, 0, Math.min(d, wide) * .15, 8, D.edge, D.light, D.pale);
        for (const a of [-1, 1]) for (const b of [-1, 1]) flower(g, p + a * d * .36, b * wide * .34, P * .045, 5, D.edge, D.pale, D.dark);
      }
      g.restore();
    }
    g.restore();
  }
  // Borders from the outside in: a plain edge, a beaded stripe, a band of flowers on a vine, and another stripe. Gives what is left for the middle.
  function borders(g, W, H, D, P, band) {
    let o = 0; const frame = (w, c) => { g.fillStyle = c; g.fillRect(o, o, W - o * 2, H - o * 2); o += w; }, t = band * .16;
    const along = (size, draw) => { for (const [len, flip] of [[W, 0], [H, 1]]) { const n = Math.max(1, Math.round((len - o * 2) / size)), d = (len - o * 2) / n; for (let i = 0; i < n; i++) for (const far of [0, 1]) draw(o + (i + .5) * d, d, far, flip); } };
    const place = (a, b, far, flip) => { const q = far ? (flip ? W : H) - b : b; return flip ? [q, a] : [a, q]; };
    frame(t, D.deep); frame(t * .5, D.edge); { const at = o + t / 2; frame(0, D.dark); along(t * 1.5, (a, d, far, flip) => ring(g, ...place(a, at, far, flip), t * .3, D.pale)); o += t; } frame(t * .5, D.edge);
    { const from = o, w = band * .46, mid = from + w / 2; g.fillStyle = D.dark; g.fillRect(o, o, W - o * 2, H - o * 2);
      o = mid; g.strokeStyle = D.leaf; g.lineWidth = Math.max(1, w * .09); along(w * 2, (a, d, far, flip) => { g.beginPath(); for (let k = 0; k <= 10; k++) g.lineTo(...place(a - d / 2 + d * k / 10, mid + Math.sin(k / 10 * Math.PI * 2) * w * .2, far, flip)); g.stroke(); });
      along(w * 2, (a, d, far, flip) => { const [p, q] = place(a, mid, far, flip); for (const s of [-1, 1]) leafAt(g, p, q, w * .8, (flip ? Math.PI / 2 : 0) + (s > 0 ? .35 : Math.PI + .35), D.leaf); flower(g, p, q, w * .38, 8, D.edge, D.light, D.pale); });
      for (const a of [mid, W - mid]) for (const b of [mid, H - mid]) { g.fillStyle = D.dark; g.fillRect(a - w / 2, b - w / 2, w, w); flower(g, a, b, w * .45, 8, D.edge, D.field, D.pale); } o = from + w; }
    frame(t * .5, D.edge); frame(t, D.field); frame(t * .5, D.edge); return o;
  }
  const inShape = (g, list, P) => { g.beginPath(); list.forEach(([a, b]) => g.rect(a * P, b * P, P, P)); };
  function bearskin(g, W, H, P) {
    const R = random(151), level = W >= H, L = (level ? W : H) / 2, B = (level ? H : W) / 2;
    g.translate(W / 2, H / 2); if (!level) g.rotate(Math.PI / 2);
    const half = [[.56, -.2], [.6, -.5], [.76, -.8], [.66, -.95], [.5, -.92], [.36, -.7], [.2, -.46], [-.15, -.5], [-.4, -.56], [-.6, -.88], [-.78, -.92], [-.84, -.74], [-.7, -.5], [-.66, -.24], [-.82, -.07]], all = [...half, ...half.slice().reverse().map(([a, b]) => [a, -b])];
    const shape = k => { const p = new Path2D(); all.forEach(([a, b], i) => { const n = all[(i + 1) % all.length], at = [(a + n[0]) / 2 * L * k, (b + n[1]) / 2 * B * k]; if (!i) { const z = all.at(-1); p.moveTo((a + z[0]) / 2 * L * k, (b + z[1]) / 2 * B * k); } p.quadraticCurveTo(a * L * k, b * B * k, ...at); }); p.closePath(); return p; };
    const TONES = ['#2c1b10', '#3c2617', '#4d321f', '#5f4028', '#714e32', '#85603e', '#9a734c'], hair = (x, y, a, l, c) => { g.strokeStyle = c; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .6, y + Math.sin(a) * l * .6, x + Math.cos(a + .25) * l, y + Math.sin(a + .25) * l); g.stroke(); };
    const whole = shape(.95), inner = shape(.8), core = shape(.5); g.fillStyle = '#3a2416'; g.fill(whole); g.lineCap = 'round'; g.lineWidth = Math.max(.8, P * .012);
    // Fur lies away from the back, and is darkest at the rim. Hairs start inside, so the rim comes out ragged.
    const n = Math.min(16000, L * B * 4 / (P * P) * 1500), probe = canvas(1, 1).getContext('2d'); g.globalAlpha = .8;
    for (let i = 0; i < n; i++) { const x = (R() * 2 - 1) * L, y = (R() * 2 - 1) * B; if (!probe.isPointInPath(whole, x, y)) continue; const deep = probe.isPointInPath(core, x, y) ? 2 : probe.isPointInPath(inner, x, y) ? 1 : 0, back = Math.abs(y) < B * .07; hair(x, y, Math.atan2(y * 1.4, x * .5 - L * .22) + (R() - .5) * .7, P * (.05 + R() * .05), TONES[back ? R() * 2 | 0 : Math.min(6, deep * 1.5 + R() * 3 | 0)]); }
    g.globalAlpha = 1;
    for (const [x, y] of [[.66, .9], [-.73, .9]]) for (const s of [-1, 1]) for (let k = -1; k < 2; k++) { g.fillStyle = '#d8cdb4'; g.beginPath(); g.ellipse((x + k * .035) * L, s * y * B, P * .012, P * .035, 0, 0, 7); g.fill(); }
    // The head, drawn to the scale of a square so that it is never squashed
    const q = Math.min(B * .5, L * .4), hx = L * .7, round = (a, b, r, s, c) => ring(g, hx + a * q, b * q, r * q, c, s * q), fur = (a, b, r, s, tones, m) => { g.lineWidth = Math.max(.8, q * .03); for (let i = 0; i < m; i++) { const t = R() * 6.283, k = Math.sqrt(R()); hair(hx + (a + Math.cos(t) * r * k) * q, (b + Math.sin(t) * s * k) * q, Math.atan2(Math.sin(t) * s, Math.cos(t) * r - .9), q * .15, tones[R() * tones.length | 0]); } };
    for (const s of [-1, 1]) { round(-.34, s * .5, .22, .22, '#2c1b10'); round(-.3, s * .5, .12, .12, '#8a6244'); } round(0, 0, .6, .6, '#3c2617'); fur(0, 0, .55, .55, TONES.slice(1, 6), 420); round(.43, 0, .33, .3, '#8a6443'); fur(.42, 0, .28, .26, ['#8a6443', '#a57d57', '#6f4d31'], 130);
    round(.67, 0, .1, .14, '#15100d'); round(.7, -.03, .03, .04, '#5b5350'); for (const s of [-1, 1]) { round(.16, s * .27, .075, .085, '#150e0a'); round(.19, s * .25, .022, .025, '#cfc4b4'); }
  }
  function rugPicture(kind, w, h, list, P) {
    const c = canvas(w * P, h * P), g = c.getContext('2d'), W = w * P, H = h * P, D = DYES[kind], level = w >= h, full = list.length === w * h, R = random(w * 31 + h * 7 + 3);
    if (kind === 'bearskin') { g.save(); inShape(g, list, P); g.clip(); bearskin(g, W, H, P); g.restore(); return c; }
    if (kind === 'rugRound') {
      g.save(); inShape(g, list, P); g.clip();
      const a = W / 2 - P * .03, b = H / 2 - P * .03, s = Math.min(a, b), at = (k, c_) => ring(g, W / 2, H / 2, a * k, c_, b * k), around_ = (n, k, draw) => { for (let i = 0; i < n; i++) { const t = i * Math.PI * 2 / n; draw(W / 2 + Math.cos(t) * a * k, H / 2 + Math.sin(t) * b * k, Math.atan2(Math.sin(t) * b, Math.cos(t) * a), i); } }, many = k => Math.max(8, Math.round(s / P * k) * 4);
      at(1, D.edge); at(.975, D.deep); around_(many(8), .945, (x, y) => ring(g, x, y, s * .014 + P * .006, D.pale)); at(.915, D.edge); at(.9, D.dark);
      around_(many(3) * 2, .815, (x, y, t, i) => i % 2 ? leafAt(g, x - Math.cos(t) * s * .05, y - Math.sin(t) * s * .05, s * .12, t, D.leaf) : flower(g, x, y, s * .075, 8, D.edge, D.light, D.pale, t)); at(.72, D.edge); at(.705, D.field);
      around_(16, .5, (x, y, t, i) => { leafAt(g, W / 2 + (x - W / 2) * .55, H / 2 + (y - H / 2) * .55, s * .42, t, i % 2 ? D.light : D.edge); leafAt(g, W / 2 + (x - W / 2) * .62, H / 2 + (y - H / 2) * .62, s * .32, t, i % 2 ? D.deep : D.dark); ring(g, x * 1.2 - W * .1, y * 1.2 - H * .1, s * .02, D.pale); });
      around_(16, .655, (x, y, t) => flower(g, x, y, s * .035, 5, D.pale, D.edge, D.dark, t)); at(.33, D.edge); at(.31, D.dark); around_(12, .24, (x, y, t) => flower(g, x, y, s * .05, 5, D.edge, D.light, D.pale, t)); at(.17, D.edge); flower(g, W / 2, H / 2, s * .2, 12, D.deep, D.pale, D.field);
      g.restore();
    } else if (full) {
      // Fringes at the short ends, and the rug between them
      const f = P * .065, slim = kind === 'runner' ? P * .12 : P * .03, [x, y] = level ? [f, slim] : [slim, f], rw = W - x * 2, rh = H - y * 2;
      g.lineWidth = Math.max(1, P * .014); g.lineCap = 'round'; for (const far of [0, 1]) for (let t = slim + P * .02; t < (level ? H : W) - slim; t += P * .03) { const from = far ? (level ? W : H) - f : f, to = (far ? (level ? W : H) - f * .1 : f * .1) + (R() - .5) * f * .4, bend = t + (R() - .5) * P * .03; g.strokeStyle = ['#efe5cb', '#d9cba8', '#c9b98f'][R() * 3 | 0]; g.beginPath(); level ? (g.moveTo(from, t), g.lineTo(to, bend)) : (g.moveTo(t, from), g.lineTo(bend, to)); g.stroke(); }
      g.save(); g.translate(x, y); const o = borders(g, rw, rh, D, P, Math.min(P * .42, Math.min(rw, rh) * (kind === 'runner' ? .2 : .22))); field(g, kind, o, o, rw - o * 2, rh - o * 2, D, P); g.restore();
    } else {
      // Any other shape: the same field, and stripes along every outer side
      g.save(); inShape(g, list, P); g.clip(); field(g, kind, 0, 0, W, H, D, P); g.restore();
      const on = new Set(list.map(String)), is = (a, b) => on.has(a + ',' + b);
      let from = 0; for (const [t, c_] of [[.03, D.deep], [.02, D.edge], [.1, D.dark], [.02, D.edge], [.03, D.field], [.015, D.edge]]) {
        g.fillStyle = c_; for (const [a, b] of list) { const s = P * from, e = P * t, x = a * P, y = b * P; if (!is(a, b - 1)) g.fillRect(x + (is(a - 1, b) ? 0 : s), y + s, P - (is(a - 1, b) ? 0 : s) - (is(a + 1, b) ? 0 : s), e); if (!is(a, b + 1)) g.fillRect(x + (is(a - 1, b) ? 0 : s), y + P - s - e, P - (is(a - 1, b) ? 0 : s) - (is(a + 1, b) ? 0 : s), e); if (!is(a - 1, b)) g.fillRect(x + s, y + (is(a, b - 1) ? 0 : s), e, P - (is(a, b - 1) ? 0 : s) - (is(a, b + 1) ? 0 : s)); if (!is(a + 1, b)) g.fillRect(x + P - s - e, y + (is(a, b - 1) ? 0 : s), e, P - (is(a, b - 1) ? 0 : s) - (is(a, b + 1) ? 0 : s));
          // The inner corners, where the rug goes round a bend
          for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (is(a + i, b) && is(a, b + j) && !is(a + i, b + j)) { const cx = i < 0 ? x : x + P, cy = j < 0 ? y : y + P; g.fillRect(i < 0 ? cx : cx - s - e, j < 0 ? cy + s : cy - s - e, s + e, e); g.fillRect(i < 0 ? cx + s : cx - s - e, j < 0 ? cy : cy - s - e, e, s + e); } }
        from += t;
      }
      g.fillStyle = D.pale; for (const [a, b] of list) for (let i = 0; i < 6; i++) { const t = (i + .5) / 6; for (const [i_, j_, p, q] of [[0, -1, t, .1], [0, 1, t, .9], [-1, 0, .1, t], [1, 0, .9, t]]) if (!is(a + i_, b + j_)) ring(g, (a + p) * P, (b + q) * P, P * .022, D.pale); }
    }
    // Uneven dye and worn places, then the yarn
    g.globalCompositeOperation = 'source-atop';
    for (let t = 0; t < (level ? W : H);) { const d = P * (.03 + R() * .14), v = R() - .5; g.fillStyle = v < 0 ? `rgba(10,6,14,${-v * .26})` : `rgba(255,238,200,${v * .17})`; level ? g.fillRect(t, 0, d, H) : g.fillRect(0, t, W, d); t += d; }
    for (let i = 0; i < w * h * 1.5; i++) { const x = R() * W, y = R() * H, r = P * (.3 + R() * .6), s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(226,205,165,.13)'); s.addColorStop(1, 'rgba(226,205,165,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }
    const yarn = canvas(W, H), y = yarn.getContext('2d'); y.drawImage(c, 0, 0); y.globalCompositeOperation = 'multiply'; cover(y, 'weave', P, 0, 0, W, H); y.globalCompositeOperation = 'destination-in'; y.drawImage(c, 0, 0); return yarn;
  }
  // A rug is every square of one kind that touches, so dragging on makes it bigger
  function paintRugs(g, map, P) {
    const seen = new Set();
    for (let z = 0; z < map.h; z++) for (let x = 0; x < map.w; x++) {
      const kind = rugAt(map, x, z); if (!kind || seen.has(x + ',' + z)) continue;
      const list = [[x, z]]; seen.add(x + ',' + z);
      for (const [a, b] of list) for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (rugAt(map, c, d) === kind && !seen.has(c + ',' + d)) { seen.add(c + ',' + d); list.push([c, d]); }
      const x0 = Math.min(...list.map(c => c[0])), z0 = Math.min(...list.map(c => c[1])), w = Math.max(...list.map(c => c[0])) + 1 - x0, h = Math.max(...list.map(c => c[1])) + 1 - z0, own = list.map(([a, b]) => [a - x0, b - z0]).sort((a, b) => a[1] - b[1] || a[0] - b[0]), key = [kind, w, h, P, own.length === w * h ? '' : own.join(';')].join('|');
      let pic = rugs.get(key); if (pic) rugs.delete(key); else pic = rugPicture(kind, w, h, own, P);
      rugs.set(key, pic); if (rugs.size > 16) rugs.delete(rugs.keys().next().value);      // the newest few are kept: every stroke paints them all again
      g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = P * .07; g.shadowOffsetX = P * .012; g.shadowOffsetY = -P * .012; g.drawImage(pic, x0 * P, z0 * P); g.restore();
    }
  }
  // Which squares look different after a change, or null when nothing does. Shadows and light reach a little further than the thing itself,
  // and a rug is drawn again from end to end.
  function changed(was, now) {
    const box = [now.w, now.h, 0, 0], grow = (x, z, r) => { box[0] = Math.min(box[0], x - r); box[1] = Math.min(box[1], z - r); box[2] = Math.max(box[2], x + r + 1); box[3] = Math.max(box[3], z + r + 1); };
    for (const [layer, reach] of [['floor', 2], ['rugs', 1], ['things', 4], ['tops', 1], ['sides', 1]]) {
      if ((was[layer] || '') === (now[layer] || '')) continue; const [w, h] = layerSize(now, layer);
      for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
        if (builtAt(was, layer, x, z) === builtAt(now, layer, x, z)) continue; grow(x, z, reach);
        const rug = layer === 'rugs' || layer === 'floor' && [was, now].some(m => floorAt(m, x, z) === 'rug'); if (!rug) continue;
        for (const m of [was, now]) { const c = builtAt(m, layer, x, z), todo = [[x, z]], seen = new Set([x + ',' + z]); if (c) for (const [a, b] of todo) { grow(a, b, 1); for (const s of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (!seen.has(s + '') && builtAt(m, layer, ...s) === c) { seen.add(s + ''); todo.push(s); } } }
        // A square next to the rug may have joined two of them
        for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) { const c = builtAt(now, layer, a, b); if (!c || c === builtAt(now, layer, x, z)) continue; const todo = [[a, b]], seen = new Set([a + ',' + b]); for (const [p, q] of todo) { grow(p, q, 1); for (const s of [[p + 1, q], [p - 1, q], [p, q + 1], [p, q - 1]]) if (!seen.has(s + '') && builtAt(now, layer, ...s) === c) { seen.add(s + ''); todo.push(s); } } }
      }
    }
    return box[2] > box[0] ? [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(now.w, box[2]), Math.min(now.h, box[3])] : null;
  }
  return { paintGround, paintFloors, paintRugs, changed };
})();
