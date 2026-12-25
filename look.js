// The painted setting and engraved artwork. Drawing only: nothing here reads or changes campaign data.
//   Look.paint(key)   paint the forest for a theme, once, then again only for a new theme or window size
//   Look.burst(...)   sparks that answer something the person did
//   Look.setCalm(on)  stop the drifting lights (kept in this browser)
const Look = (() => {
  // Each theme is its own place: what grows there, and what drifts through the air
  const PLACES = {
    arcane: ['wisteria', 'star'], lavender: ['lavender', 'fly'], emerald: ['fern', 'fly'], crimson: ['thorn', 'ember'],
    maroon: ['rose', 'petal'], sapphire: ['willow', 'fly'], 'powder-blue': ['frost', 'snow'], 'rose-gold': ['rose', 'fly'], blush: ['blossom', 'petal'],
  };
  const LIGHTS = { fly: 34, star: 60, ember: 44, petal: 24, snow: 80 };
  const CALM_KEY = practiceKey('dnd_calm_v1');
  const LIGHT_STEP = 33; // ms, about 30 a second

  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t, o = 1) => { const A = hex(a), B = hex(b); return `rgba(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')},${o})`; };
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  let R = Math.random; // seeded while painting, so a theme always grows the same forest
  const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  let scene, lights, sparks, look = null, placeKey = null, W = 0, H = 0, calm = false;

  /* ── Trees and plants ── */
  function limb(c, x, y, len, ang, w, depth) {
    const seg = 6; let px = x, py = y, a = ang;
    for (let i = 0; i < seg; i++) {
      a += (R() - .5) * .24;
      const nx = px + Math.cos(a) * len / seg, ny = py + Math.sin(a) * len / seg;
      c.lineWidth = Math.max(.5, w * (1 - i / seg * .45));
      c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      px = nx; py = ny;
      if (depth > 0 && i > 1 && R() < .62) limb(c, px, py, len * (.42 + R() * .2), a + (R() < .5 ? -1 : 1) * (.45 + R() * .55), w * .42, depth - 1);
    }
    if (depth > 0) { limb(c, px, py, len * .62, a - .32, w * .5, depth - 1); limb(c, px, py, len * .58, a + .36, w * .45, depth - 1); }
  }
  function tree(c, x, base, h, w, col) {
    c.strokeStyle = c.fillStyle = col; c.lineCap = 'round';
    const lean = (R() - .5) * w * 1.2;
    c.beginPath(); c.moveTo(x - w * 1.5, base);
    c.bezierCurveTo(x - w * .5, base - h * .08, x - w * .55, base - h * .3, x - w * .36 + lean, -30);
    c.lineTo(x + w * .36 + lean, -30);
    c.bezierCurveTo(x + w * .5, base - h * .3, x + w * .55, base - h * .08, x + w * 1.6, base); c.fill();
    for (let i = 0; i < 4; i++) limb(c, x + lean * (.7 + i * .1), base - h * (.5 + i * .065), h * (.24 + R() * .12), -1.57 + (i % 2 ? 1 : -1) * (.35 + R() * .5), w * .4, 2);
  }
  function leaf(c, x, y, a, l, w) {
    c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(l * .35, -w, l, 0); c.quadraticCurveTo(l * .35, w, 0, 0); c.fill(); c.restore();
  }
  function frond(c, x, y, L, a, bend, col, rim) {
    const n = 46; let px = x, py = y; c.lineCap = 'round';
    for (let i = 1; i <= n; i++) {
      const t = i / n, an = a + bend * t * t, nx = px + Math.cos(an) * L / n, ny = py + Math.sin(an) * L / n;
      c.strokeStyle = col; c.lineWidth = L / 110 * (1.15 - t); c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      const s = L * .27 * Math.pow(Math.sin(Math.PI * (t * .88 + .1)), .8);
      for (const q of [-1, 1]) { c.fillStyle = q < 0 ? rim : col; leaf(c, nx, ny, an + q * (1.12 - t * .3), s * (.92 + R() * .16), L * .0085 + s * .05); }
      px = nx; py = ny;
    }
  }
  function stem(c, x, y, L, a, bend, w, col, each) {
    const n = 40; let px = x, py = y; c.strokeStyle = col; c.lineCap = 'round';
    for (let i = 1; i <= n; i++) {
      const t = i / n, an = a + bend * t + Math.sin(t * 7 + x) * .13, nx = px + Math.cos(an) * L / n, ny = py + Math.sin(an) * L / n;
      c.lineWidth = Math.max(.7, w * (1.1 - t)); c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      px = nx; py = ny; if (each) each(px, py, an, t, i);
    }
  }
  function rose(c, x, y, r, A) {
    c.save(); c.translate(x, y); c.rotate(R() * 6);
    for (let k = 0; k < 5; k++) {
      const n = 7 - k, q = r * (1 - k * .19);
      for (let i = 0; i < n; i++) {
        c.save(); c.rotate(i / n * 6.283 + k * .5);
        const g = c.createRadialGradient(q * .35, 0, 0, q * .5, 0, q * .62);
        g.addColorStop(0, mix(A.b, A.a, .32)); g.addColorStop(1, mix(A.a, A.l, .12 + k * .07));
        c.fillStyle = g; c.beginPath(); c.ellipse(q * .52, 0, q * .48, q * .5, 0, 0, 7); c.fill();
        c.strokeStyle = mix(A.b, A.a, .25, .7); c.lineWidth = .6; c.stroke(); c.restore();
      }
    }
    c.restore();
  }
  function bloom(c, x, y, r, A) {
    c.save(); c.translate(x, y); c.rotate(R() * 6); c.scale(1, .72 + R() * .28);
    for (let i = 0; i < 5; i++) {
      c.rotate(1.2566);
      const g = c.createLinearGradient(0, 0, r, 0); g.addColorStop(0, mix(A.a, A.b, .45, .95)); g.addColorStop(1, mix(A.a, '#ffffff', .42, .88));
      c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(r * .3, -r * .6, r * .95, -r * .5, r * .9, -r * .05);
      c.lineTo(r * .82, 0); c.lineTo(r * .9, r * .07); c.bezierCurveTo(r * .95, r * .5, r * .3, r * .6, 0, 0); c.fill();
    }
    c.fillStyle = A.l;
    for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(Math.cos(i * .9) * r * .24, Math.sin(i * .9) * r * .24, r * .045, 0, 7); c.fill(); }
    c.restore();
  }
  // y is the ground line, s the size; everything grows in from the two sides so the middle stays clear
  const PLANTS = {
    fern(c, A, y, s) {
      for (const [x, d] of [[0, 1], [W, -1]]) for (let i = 0; i < 9; i++) {
        const k = .32 + i * .085;
        frond(c, x + d * (i % 3 * 22 - 14), y + 20, s * (.62 + R() * .5), -1.57 + d * (i * .13 - .12), d * (.55 + R() * .6), mix(A.b, A.a, k * .42), mix(A.b, A.a, k * .75));
      }
    },
    lavender(c, A, y, s) {
      for (let i = 0; i < 64; i++) {
        const right = i % 2, x = right ? W - R() * R() * W * .27 : R() * R() * W * .27, h = s * (.45 + R() * .6), k = .35 + R() * .6;
        stem(c, x, y + 20, h, -1.57 + (right ? -1 : 1) * R() * .16, (R() - .5) * .35, 2.1, mix(A.b, '#7d9a78', .5), (px, py, an, t) => {
          if (t > .56) for (let q = 0; q < 4; q++) { c.fillStyle = mix(A.b, q % 2 ? A.a : '#8b6fd0', k * (.65 + R() * .35)); leaf(c, px, py, an + (q - 1.5) * .62, s * .026 * (1.5 - t * .7), s * .0085); }
        });
      }
    },
    thorn(c, A, y, s) {
      for (const [x, d] of [[0, 1], [W, -1]]) for (let i = 0; i < 8; i++) {
        const col = mix(A.b, A.a, .1 + i * .045);
        stem(c, x - d * 20, y - i * s * .09 + 30, s * (1.1 + R() * .5), -1.35 + d * (.35 + R() * .45) + (d < 0 ? -.45 : 0), -d * (1 + R() * 1.7), s * .02, col, (px, py, an, t, j) => {
          c.fillStyle = mix(A.b, A.a, .2 + i * .06);
          if (j % 3 === 0) leaf(c, px, py, an + (j % 2 ? 1.15 : -1.15), s * .052 * (1.15 - t * .6), s * .008);
          if (j % 13 === 6) { c.fillStyle = mix(A.b, '#c33b34', .85); c.beginPath(); c.arc(px, py + 5, s * .011, 0, 7); c.fill(); }
        });
      }
    },
    rose(c, A, y, s) {
      for (const [x, d] of [[0, 1], [W, -1]]) {
        const heads = [];
        for (let i = 0; i < 7; i++) stem(c, x - d * 20, y - i * s * .1 + 30, s * (.75 + R() * .45), -1.5 + d * (.35 + R() * .4), -d * (.4 + R() * 1.2), s * .012, mix(A.b, '#6d7d55', .42), (px, py, an, t, j) => {
          if (j % 4 === 0) { c.fillStyle = mix(A.b, '#6f8a5e', .32 + R() * .28); leaf(c, px, py, an + (j % 8 ? 1 : -1), s * .085, s * .03); }
          if (j === 40 || (j === 22 && i % 2)) heads.push([px, py]);
        });
        heads.forEach(q => rose(c, q[0], q[1], s * (.055 + R() * .04), A));
      }
    },
    blossom(c, A, y, s) {
      for (const [x, d] of [[0, 1], [W, -1]]) {
        const at = [];
        for (let i = 0; i < 6; i++) stem(c, x - d * 30, 30 + i * s * .13, s * (.8 + R() * .55), d > 0 ? .1 + R() * .5 : 3.04 - R() * .5, d * R() * .7, s * .021, mix(A.b, '#6b4a48', .55), (px, py, an, t) => {
          if (t > .25 && R() < .5) at.push([px + (R() - .5) * s * .09, py + (R() - .5) * s * .09]);
        });
        at.forEach(q => bloom(c, q[0], q[1], s * (.02 + R() * .022), A));
      }
    },
    willow(c, A, y, s) {
      for (let i = 0; i < 54; i++) {
        const x = i % 2 ? W - R() * W * .24 : R() * W * .24, k = .25 + R() * .5;
        stem(c, x, -20, s * (.7 + R() * 1.05), 1.57 + (R() - .5) * .16, (R() - .5) * .3, 1.7, mix(A.b, A.a, k * .6), (px, py, an, t, j) => {
          c.fillStyle = mix(A.b, A.a, k * (.55 + t * .6)); leaf(c, px, py, an + (j % 2 ? .42 : -.42), s * .05, s * .0062);
        });
      }
    },
    wisteria(c, A, y, s) {
      for (let i = 0; i < 34; i++) {
        const q = R(), x = i % 2 ? W - q * W * .25 : q * W * .25, k = .45 + R() * .5, top = -10 + R() * s * .12, h = s * (.3 + R() * .52) * (1.15 - q * .5);
        stem(c, x, top, h, 1.57 + (R() - .5) * .1, (R() - .5) * .2, 1.5, mix(A.b, '#7d9a78', .5), (px, py, an, t) => {
          const w = s * .052 * (1.15 - t);
          for (let e = 0; e < 5; e++) { const u = (R() - .5) * 2; c.fillStyle = mix(A.b, R() < .3 ? A.g : A.a, k * (.45 + t * .45 + R() * .12)); leaf(c, px + u * w, py + (R() - .5) * 8, 1.57 + u * .8, s * .021, s * .009); }
        });
      }
    },
    frost(c, A, y, s) {
      c.lineCap = 'round';
      for (const [x, d] of [[0, 1], [W, -1]]) for (let i = 0; i < 5; i++) { c.strokeStyle = mix(A.b, A.l, .22 + i * .09); limb(c, x - d * 20, i * s * .2 + 10, s * (.55 + R() * .3), d > 0 ? .15 + R() * .45 : 2.99 - R() * .45, s * .016, 3); }
      for (let i = 0; i < 230; i++) { c.fillStyle = mix(A.a, '#ffffff', .7, R() * .75); c.beginPath(); c.arc(i % 2 ? W - R() * R() * W * .3 : R() * R() * W * .3, R() * H * .75, R() * 1.9, 0, 7); c.fill(); }
    },
  };

  const sheet = () => { const o = document.createElement('canvas'); o.width = W; o.height = H; return o; };
  function drawScene() {
    const A = look, c = scene.getContext('2d'); R = seeded(41);
    const ground = Math.min(H * .62, 560), lx = W * .6, ly = ground * .42;
    let g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, mix(A.b, A.a, .2)); g.addColorStop(.42, mix(A.b, A.a, .46)); g.addColorStop(.75, mix(A.b, A.a, .13)); g.addColorStop(1, A.b);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const glow = (r, o) => { const q = c.createRadialGradient(lx, ly, 0, lx, ly, r); q.addColorStop(0, mix(A.l, '#fffbe8', .45, o)); q.addColorStop(.35, mix(A.l, A.a, .3, o * .45)); q.addColorStop(1, mix(A.a, A.a, 0, 0)); c.fillStyle = q; c.fillRect(0, 0, W, H); };
    glow(W * .5, .75);
    // Four rows of trees, far to near, with mist between them
    [[13, .62, .5, 9, 6], [11, .43, .7, 14, 3], [8, .27, .95, 22, 1.2], [4, .09, 1.3, 44, .4]].forEach(([n, tone, h, w, blur], k) => {
      const off = sheet(), o = off.getContext('2d');
      for (let i = 0; i < n; i++) {
        let x = (i + .5 + (R() - .5) * .7) / n * W;
        if (k === 3) x = [W * .015, W * .985, W * .13, W * .89][i];
        if (k === 2 && x > W * .36 && x < W * .72) continue;
        tree(o, x, ground + k * 26, ground * (1 + h * .35), w * (.75 + R() * .5), mix(A.b, A.a, tone));
      }
      c.filter = `blur(${blur}px)`; c.drawImage(off, 0, 0); c.filter = 'none';
      const f = c.createLinearGradient(0, ground * .45, 0, ground * 1.12); f.addColorStop(0, mix(A.a, A.l, .2, 0)); f.addColorStop(1, mix(A.a, A.l, .15, .17 - k * .03));
      c.fillStyle = f; c.fillRect(0, 0, W, ground * 1.12);
    });
    // Shafts of light
    const off = sheet(), o = off.getContext('2d');
    for (let i = 0; i < 7; i++) {
      const w = 20 + R() * 48; o.save(); o.translate(lx, ly); o.rotate(.45 + i * .23 + R() * .08);
      const q = o.createLinearGradient(0, 0, ground * 1.2, 0); q.addColorStop(0, mix(A.l, A.l, 0, .2)); q.addColorStop(1, mix(A.l, A.l, 0, 0));
      o.fillStyle = q; o.beginPath(); o.moveTo(0, -4); o.lineTo(ground * 1.2, -w); o.lineTo(ground * 1.2, w); o.lineTo(0, 4); o.fill(); o.restore();
    }
    c.save(); c.globalCompositeOperation = 'screen'; c.filter = 'blur(12px)'; c.drawImage(off, 0, 0); c.restore();
    glow(W * .2, .35);
    g = c.createLinearGradient(0, ground * .72, 0, ground + 90); g.addColorStop(0, mix(A.b, A.b, 0, 0)); g.addColorStop(1, mix(A.b, A.a, .05, .96));
    c.fillStyle = g; c.fillRect(0, ground * .72, W, H);
    PLANTS[A.plant](c, A, ground + 60, Math.min(W * .3, 430));
    g = c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, mix(A.b, A.b, 0, .85)); g.addColorStop(1, mix(A.b, A.b, 0, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, 90);
  }

  /* ── Drifting lights and sparks ── */
  const sprites = {};
  function glowDot(c, x, y, r, col, o) { // one small picture per colour, reused, because gradients are slow to make
    let s = sprites[col];
    if (!s) {
      s = sprites[col] = document.createElement('canvas'); s.width = s.height = 64;
      const k = s.getContext('2d'), g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,253,240,1)'); g.addColorStop(.22, mix(col, '#ffffff', .25, .75)); g.addColorStop(1, mix(col, col, 0, 0));
      k.fillStyle = g; k.fillRect(0, 0, 64, 64);
    }
    c.globalAlpha = Math.max(0, Math.min(1, o)); c.drawImage(s, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
  }
  let drift = [], bits = [], lightTimer = 0, sparkFrame = 0;
  function scatter() {
    drift = Array.from({ length: LIGHTS[look.air] }, () => ({ x: Math.random() * W, y: Math.random() * H, z: .35 + Math.random() * .9, o: Math.random() * 6.28, s: .3 + Math.random() }));
  }
  function drawLights() {
    const c = lights.getContext('2d'), k = look.air, t = performance.now() / 1000; c.clearRect(0, 0, W, H);
    for (const p of drift) {
      const pulse = .5 + .5 * Math.sin(t * p.s * 1.7 + p.o);
      if (k === 'fly') { p.x += Math.sin(t * .4 * p.s + p.o) * .32; p.y += Math.cos(t * .33 * p.s + p.o * 2) * .26; glowDot(c, p.x, p.y, 13 * p.z, look.plant === 'fern' ? '#e9d774' : look.l, .1 + pulse * .8); }
      else if (k === 'star') { p.y -= .06 * p.s; glowDot(c, p.x, p.y, 6 * p.z + pulse * 3, look.l, pulse * .8); }
      else if (k === 'ember') { p.y -= .55 * p.s; p.x += Math.sin(t + p.o) * .35; glowDot(c, p.x, p.y, 7 * p.z, '#ff8a3c', .25 + pulse * .65); }
      else if (k === 'snow') { p.y += .38 * p.s; p.x += Math.sin(t * .5 + p.o) * .25; c.fillStyle = `rgba(240,247,255,${.2 + p.z * .4})`; c.beginPath(); c.arc(p.x, p.y, 1.5 * p.z, 0, 7); c.fill(); }
      else { p.y += .42 * p.s; p.x += Math.sin(t * .7 + p.o) * .5; c.fillStyle = mix(look.a, '#ffffff', .25, .6); c.save(); c.translate(p.x, p.y); c.rotate(t * p.s + p.o); c.scale(1, .35 + pulse * .6); leaf(c, -6, 0, 0, 11 * p.z, 5 * p.z); c.restore(); }
      if (p.y > H + 20) p.y = -15; if (p.y < -20) p.y = H + 15; if (p.x > W + 20) p.x = -15; if (p.x < -20) p.x = W + 15;
    }
  }
  function lightsStep() { lightTimer = 0; if (!api.lightsRunning()) return; drawLights(); lightTimer = setTimeout(() => requestAnimationFrame(lightsStep), LIGHT_STEP - 6); }
  function updateLights() {
    if (!lights) return;
    if (api.lightsRunning()) { if (!lightTimer) lightsStep(); }
    else { clearTimeout(lightTimer); lightTimer = 0; if (calm) lights.getContext('2d').clearRect(0, 0, W, H); }
  }
  function sparkStep() {
    const c = sparks.getContext('2d'); c.clearRect(0, 0, W, H);
    bits = bits.filter(b => (b.life -= .016) > 0);
    for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vx *= .965; b.vy = b.vy * .965 + b.g; glowDot(c, b.x, b.y, b.r * (.4 + b.life), b.col, Math.min(1, b.life)); }
    if (bits.length) sparkFrame = requestAnimationFrame(sparkStep); else { sparkFrame = 0; sparks.style.display = 'none'; }
  }

  function size() { W = innerWidth; H = innerHeight; [scene, lights, sparks].forEach(c => { c.width = W; c.height = H; }); }
  function repaint() {
    if (!look) return;
    size(); drawScene(); scatter(); api.paintCount++; updateLights();
  }
  function ensure() {
    if (scene) return;
    const make = id => { const c = document.createElement('canvas'); c.id = id; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c); return c; };
    scene = make('scene'); lights = make('scene-lights'); sparks = make('scene-sparks'); sparks.style.display = 'none';
    let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (innerWidth !== W || innerHeight > H) repaint(); }, 200); });
    document.addEventListener('visibilitychange', updateLights);
  }

  /* ── Engraved artwork ── colours are CSS variables, so a theme change needs no redraw */
  const LEAF = 'M0 0C5-4.5 13-5.5 22 0C13 5.5 5 4.5 0 0Z';
  const EMBLEMS = {
    shield: 'M60 3C76 13 94 17 110 17V56C110 86 87 104 60 113C33 104 10 86 10 56V17C26 17 44 13 60 3Z',
    bolt: 'M60 2C66 16 80 24 98 20C94 38 102 52 117 58C102 64 94 78 98 96C80 92 66 100 60 114C54 100 40 92 22 96C26 78 18 64 3 58C18 52 26 38 22 20C40 24 54 16 60 2Z',
    wing: 'M60 10A48 48 0 1 1 59.9 10Z',
    eye: 'M3 58C24 22 42 6 60 3C78 6 96 22 117 58C96 94 78 110 60 113C42 110 24 94 3 58Z',
    star: 'M' + Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 43 : 57, a = i * Math.PI / 8 - Math.PI / 2; return (60 + Math.cos(a) * r).toFixed(1) + ' ' + (58 + Math.sin(a) * r).toFixed(1); }).join('L') + 'Z',
  };
  const wings = [1, -1].map(q => `<g transform="translate(60 58) scale(${q} 1)" fill="var(--gold)">${[0, 1, 2, 3, 4].map(i => `<path d="${LEAF}" transform="translate(${43 - i * 1.5} ${-20 + i * 10}) rotate(${-38 + i * 17}) scale(${1.35 - i * .17} 1)" stroke="var(--bg)" stroke-width=".7"/>`).join('')}</g>`).join('');
  const emblem = shape => `<svg class="emblem-art" viewBox="-9 0 138 116" aria-hidden="true">${shape === 'wing' ? wings : ''}<path d="${EMBLEMS[shape]}" fill="var(--surface)" stroke="var(--gold)" stroke-width="2"/><path d="${EMBLEMS[shape]}" transform="translate(60 58) scale(.885) translate(-60 -58)" fill="rgba(var(--accent-rgb),.13)" stroke="var(--gold)" stroke-width=".8" opacity=".85"/><g fill="var(--gold)"><path d="${LEAF}" transform="translate(60 97) rotate(-20) scale(.72)"/><path d="${LEAF}" transform="translate(60 97) rotate(200) scale(.72)"/><circle cx="60" cy="97" r="2.4" fill="var(--gold-lt)"/></g></svg>`;
  const plaque = () => '<svg class="plaque-art" viewBox="0 0 100 134" preserveAspectRatio="none" aria-hidden="true"><path d="M4 128V38C4 26 14 24 26 20C38 16 45 11 50 3C55 11 62 16 74 20C86 24 96 26 96 38V128C96 131 94 132 91 132H9C6 132 4 131 4 128Z" fill="var(--surface)" fill-opacity=".86" stroke="var(--gold)" stroke-width="1.2"/><path d="M8 126V40C8 30 18 28 28 24C39 20 46 16 50 9C54 16 61 20 72 24C82 28 92 30 92 40V126Z" fill="none" stroke="var(--gold)" stroke-width=".6" opacity=".6"/></svg>';
  // Health as a leafy arc of 280 degrees; the numbers sit in the opening underneath
  function ring(hp, max) {
    const cx = 165, cy = 157, r = 124, a0 = 130, sweep = 280, part = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0;
    const pt = (a, q) => [cx + Math.cos(a * Math.PI / 180) * q, cy + Math.sin(a * Math.PI / 180) * q].map(v => v.toFixed(1));
    const arc = (q, f) => { const [x, y] = pt(a0, q), [X, Y] = pt(a0 + sweep * f, q); return `M${x} ${y}A${q} ${q} 0 ${sweep * f > 180 ? 1 : 0} 1 ${X} ${Y}`; };
    const n = 38, leaves = Array.from({ length: n }, (_, i) => {
      const f = (i + .5) / n, a = a0 + sweep * f, on = f <= part, odd = i % 2, [x, y] = pt(a, r + 5);
      return `<g transform="translate(${x} ${y}) rotate(${a + (odd ? 28 : 62)}) scale(${on ? (odd ? 1.15 : .9) : .6})" opacity="${on ? 1 : .55}"><path d="${LEAF}" fill="${on ? 'url(#hp-leaf)' : '#4a4844'}"/><path d="M1 0H19" stroke="${on ? 'var(--bg)' : '#222'}" stroke-width=".9" opacity=".6"/></g>`;
    }).join('');
    const stops = '<stop style="stop-color:var(--hp1)"/><stop offset="1" style="stop-color:var(--hp2)"/>', [ex, ey] = pt(a0 + sweep * part, r);
    return `<svg class="hp-ring-art" viewBox="0 0 330 352" aria-hidden="true"><defs><linearGradient id="hp-leaf" gradientUnits="userSpaceOnUse" x1="-90" x2="120">${stops}</linearGradient><linearGradient id="hp-arc" x1="0" x2="1">${stops}</linearGradient></defs>
      <circle cx="${cx}" cy="${cy}" r="113" fill="none" stroke="var(--gold)" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="116.5" fill="none" stroke="var(--gold)" stroke-width=".5" opacity=".7"/>
      <path d="${arc(r, 1)}" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round" opacity=".75"/><path d="${arc(r, 1)}" fill="none" stroke="#57534c" stroke-width="1"/>
      ${part > 0 ? `<path d="${arc(r, part)}" fill="none" stroke="url(#hp-arc)" stroke-width="18" stroke-linecap="round" opacity=".22"/><path d="${arc(r, part)}" fill="none" stroke="url(#hp-arc)" stroke-width="8" stroke-linecap="round"/><path d="${arc(r + 1.8, part)}" fill="none" stroke="#fff" stroke-width="1.3" opacity=".45"/>` : ''}${leaves}
      ${part > 0 ? `<circle cx="${ex}" cy="${ey}" r="5" fill="#fffbe8"/>` : ''}</svg>`;
  }
  // Stands in until someone adds a picture
  const shade = () => '<svg class="portrait-shade" viewBox="0 0 220 220" aria-hidden="true"><defs><radialGradient id="shade-sky" cx=".62" cy=".3" r=".8"><stop style="stop-color:var(--gold-lt)"/><stop offset=".35" style="stop-color:var(--accent)"/><stop offset="1" style="stop-color:var(--bg)"/></radialGradient><linearGradient id="shade-body" x2="1"><stop style="stop-color:var(--bg)"/><stop offset="1" style="stop-color:var(--surface2)"/></linearGradient></defs><rect width="220" height="220" fill="url(#shade-sky)"/><g style="stroke:var(--bg)" opacity=".28"><path d="M38 0V220M70 0V220M176 0V220" stroke-width="10"/></g><path d="M12 230C16 190 38 172 58 158C44 120 48 70 82 42C104 24 142 24 158 52C166 66 164 80 160 92C159 101 166 110 171 119C173 124 165 126 164 129C163 134 166 138 163 142C161 146 163 153 156 155C149 157 141 154 138 158C139 166 170 172 187 192C196 204 198 220 199 230Z" fill="url(#shade-body)"/><path d="M82 42C104 24 142 24 158 52C166 66 164 80 160 92C159 101 166 110 171 119C173 124 165 126 164 129C163 134 166 138 163 142C161 146 163 153 156 155C149 157 141 154 138 158C139 166 170 172 187 192" fill="none" style="stroke:var(--gold-lt)" stroke-width="1.7" opacity=".85"/><path d="M150 60C132 74 124 108 134 146C138 160 150 172 168 178" fill="none" style="stroke:var(--gold-lt)" stroke-width="1" opacity=".45"/></svg>';
  // A small health ring for lists; null means the health is a secret
  const miniRing = part => { const L = 2 * Math.PI * 33, p = part === null ? 1 : Math.max(0, Math.min(1, part)); return `<svg class="cbt-mini-ring" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="33" fill="none" stroke="#000" stroke-width="5"/>${p > 0 ? `<circle cx="36" cy="36" r="33" fill="none" style="stroke:${part === null ? 'var(--text-dim)' : p <= .5 ? 'var(--hp1)' : 'var(--hp2)'}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(L * p).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 36 36)"/>` : ''}<circle cx="36" cy="36" r="29.5" fill="none" style="stroke:var(--gold)" stroke-width="1"/></svg>`; };
  const branch = () => `<svg width="30" height="34" viewBox="0 0 30 34" fill="none" style="stroke:var(--gold)" aria-hidden="true"><path d="M5 0C5 18 12 24 28 24"/><path d="${LEAF}" style="fill:var(--gold)" transform="translate(9 16) rotate(-30) scale(.6)"/></svg>`;
  // Shadowed creatures with glowing eyes, for anyone without a picture
  const eyes = (dx, y, w, h, r) => [-1, 1].map(q => `<g transform="translate(${110 + q * dx} ${y}) rotate(${q * r})" style="fill:var(--hp1)"><ellipse rx="${w * 2}" ry="${h * 2.4}" opacity=".28"/><ellipse rx="${w}" ry="${h}"/></g>`).join('');
  const CREATURES = {
    beast: `<path d="M20 230C24 180 44 168 54 140C44 112 48 88 58 74C56 48 62 28 70 14C84 26 92 44 97 58C106 54 114 54 123 58C128 44 136 26 150 14C158 28 164 48 162 74C172 88 176 112 166 140C176 168 196 180 200 230Z"/><path d="M84 128C96 134 101 154 102 170C106 178 114 178 118 170C119 154 124 134 136 128" class="rim"/><path d="M101 168h18l-9 11z" class="lit"/>${eyes(27, 112, 10, 4, 24)}`,
    bird: `<path d="M30 230C28 170 40 140 50 116C44 90 48 62 44 34C62 44 74 50 88 52C102 48 118 48 132 52C146 50 158 44 176 34C172 62 176 90 170 116C180 140 192 170 190 230Z"/><circle cx="82" cy="100" r="25" class="rim"/><circle cx="138" cy="100" r="25" class="rim"/>${eyes(28, 100, 11, 11, 0)}<path d="M103 116h14l-7 18z" class="lit"/><path d="M80 160q8 9 16 0q7 9 14 0q7 9 14 0q8 9 16 0M72 184q9 9 18 0q10 9 20 0q10 9 20 0q9 9 18 0" class="rim"/>`,
    mound: `<path d="M6 230C10 190 20 176 26 150C18 140 32 126 38 112C36 96 54 90 60 74C64 56 82 58 92 46C100 34 118 34 128 46C142 50 150 62 158 74C170 84 182 96 180 114C192 128 200 142 194 154C202 178 210 196 214 230Z"/>${Array.from({ length: 22 }, (_, i) => `<path d="${LEAF}" class="lit" opacity=".35" transform="translate(${36 + (i * 47) % 150} ${62 + (i * 31) % 140}) rotate(${40 + (i * 67) % 110}) scale(${.8 + (i % 4) * .3})"/>`).join('')}<path d="M88 134q22 16 44 0" class="rim"/>${eyes(21, 108, 8, 5, 8)}`,
    dragon: `<path d="M14 230C30 186 52 172 66 150C54 132 56 108 64 92C46 78 34 50 36 18C52 44 70 58 88 64C94 52 102 42 110 32C118 42 126 52 132 64C150 58 168 44 184 18C186 50 174 78 156 92C164 108 166 132 154 150C168 172 190 186 206 230Z"/><path d="M92 128C98 150 100 168 110 182C120 168 122 150 128 128M110 40V96M100 62L110 72L120 62M98 82L110 92L122 82" class="rim"/><path d="M99 162l5 8 2-10zM121 162l-5 8-2-10z" class="lit"/>${eyes(24, 112, 11, 3.8, -20)}`,
    undead: `<path d="M6 230C20 192 46 184 78 176C78 168 78 160 76 154C54 144 44 118 46 92C48 52 76 28 110 28C144 28 172 52 174 92C176 118 166 144 144 154C142 160 142 168 142 176C174 184 200 192 214 230Z"/><path d="M62 96C62 80 96 78 98 98C100 116 66 120 62 96ZM158 96C158 80 124 78 122 98C120 116 154 120 158 96Z" fill="#000" opacity=".6"/><path d="M110 112L102 130H118ZM84 146H136M92 140V154M104 140V156M116 140V156M128 140V154" class="rim"/>${eyes(29, 99, 6, 6, 0)}`,
    figure: `<path d="M10 230C16 190 42 178 60 164C44 140 42 100 56 66C68 36 92 18 110 14C128 18 152 36 164 66C178 100 176 140 160 164C178 178 204 190 210 230Z"/><path d="M78 92C78 128 90 156 110 164C130 156 142 128 142 92C130 68 90 68 78 92Z" fill="#000" opacity=".55"/><path d="M68 84C76 52 96 38 110 34C124 38 144 52 152 84M62 170C84 184 136 184 158 170" class="rim"/>${eyes(16, 108, 8, 3.4, 12)}`,
  };
  const creature = kind => `<svg class="portrait-shade" viewBox="0 0 220 220" aria-hidden="true"><defs><radialGradient id="creature-sky" cx=".5" cy=".3" r=".75"><stop style="stop-color:var(--gold-lt)"/><stop offset=".4" style="stop-color:var(--accent)"/><stop offset="1" style="stop-color:var(--bg)"/></radialGradient></defs><rect width="220" height="220" fill="url(#creature-sky)"/><g class="creature">${CREATURES[kind] || CREATURES.figure}</g></svg>`;
  // Each school of magic has its own flower: colour and number of petals
  const SCHOOLS = { Abjuration: ['#8fbdf2', 8], Conjuration: ['#6fcfae', 4], Divination: ['#e3d3a0', 7], Enchantment: ['#e79ad6', 3], Evocation: ['#f0a45c', 5], Illusion: ['#a99bf0', 9], Necromancy: ['#a7c06a', 2], Transmutation: ['#dfc45f', 6] };
  const sigil = school => {
    const s = SCHOOLS[school]; if (!s) return '';
    return `<svg class="sigil" viewBox="-50 -50 100 100" fill="none" stroke="${s[0]}" stroke-width="3" aria-hidden="true"><circle r="45"/>${Array.from({ length: s[1] }, (_, i) => `<path d="M0-7C-13-18-9-31 0-41C9-31 13-18 0-7Z" fill="${s[0]}" fill-opacity=".16" transform="rotate(${i * 360 / s[1]})"/>`).join('')}<circle r="6" fill="${s[0]}"/></svg>`;
  };

  const api = {
    paintCount: 0,
    get calm() { return calm; },
    lightsRunning: () => !!look && !calm && !document.hidden,
    // colours: { a: accent, g: metal, l: light metal, b: background }, all #rrggbb
    paint(key, colours) {
      const place = PLACES[key] || PLACES.arcane;
      if (placeKey === key && scene) return;
      placeKey = key; look = { ...colours, plant: place[0], air: place[1] };
      const go = () => { ensure(); repaint(); };
      if (document.body) go(); else document.addEventListener('DOMContentLoaded', go, { once: true });
    },
    setCalm(on) { calm = !!on; try { localStorage.setItem(CALM_KEY, calm ? '1' : '0'); } catch (e) {} updateLights(); },
    burst(x, y, col, gravity = 0, count = 46) {
      if (reduced() || !scene) return;
      for (let i = 0; i < count; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 5.5; bits.push({ x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: gravity, col, life: .6 + Math.random() * .8, r: 5 + Math.random() * 10 }); }
      if (bits.length > 400) bits = bits.slice(-400);
      sparks.style.display = ''; if (!sparkFrame) sparkFrame = requestAnimationFrame(sparkStep);
    },
    reduced, emblem, plaque, ring, miniRing, branch, creature, shade, sigil, places: Object.keys(PLACES),
  };
  let saved = null; try { saved = localStorage.getItem(CALM_KEY); } catch (e) {}
  calm = saved === null ? reduced() : saved === '1';
  return api;
})();
