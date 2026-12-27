function factory404(THREE) {
  const F = {};
  const C = (c) => new THREE.Color(c);
  const S = (c) => new THREE.Color(c).convertLinearToSRGB();
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const fract = (x) => x - Math.floor(x);
  const h2 = (x, y, s) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, o) {
    let t = 0, w = 0.5, f = 1;
    for (let i = 0; i < (o || 4); i++) { t += w * vnoise(x * f, y * f, s + i); f *= 2; w *= 0.5; }
    return t / (1 - Math.pow(0.5, o || 4));
  }
  F.hash = h2; F.noise = vnoise; F.fbm = fbm; F.clamp = clamp;
  const KINDS = {
    plain: (u, v, s) => 0.5 + 0.12 * (fbm(u * 8, v * 8, s, 3) - 0.5),
    noise: (u, v, s, q) => fbm(u * 6 * q, v * 6 * q, s, 5),
    wood: (u, v, s, q) => { const g = fbm(u * 2, v * 18 * q, s, 4); return 0.5 + 0.5 * Math.sin((u * 26 * q + g * 7) * 1.0) * 0.6 + 0.2 * fbm(u * 40, v * 3, s + 9, 2) - 0.1; },
    fabric: (u, v, s, q) => { const a = Math.sin(u * Math.PI * 2 * 64 * q), b = Math.sin(v * Math.PI * 2 * 64 * q); return 0.5 + 0.22 * (a > 0 ? b : -b) + 0.1 * (fbm(u * 20, v * 20, s, 3) - 0.5); },
    knit: (u, v, s, q) => { const x = u * 40 * q, y = v * 28 * q, k = fract(x) - 0.5, r = fract(y + Math.abs(k) * 0.9); return 0.35 + 0.55 * Math.sin(r * Math.PI) * (1 - Math.abs(k)); },
    leather: (u, v, s, q) => { const c = fbm(u * 30 * q, v * 30 * q, s, 3); return 0.55 + 0.35 * (c - 0.5) - 0.25 * Math.max(0, 0.04 - Math.abs(fbm(u * 9, v * 9, s + 3, 3) - 0.5)) * 10; },
    brushed: (u, v, s, q) => 0.5 + 0.25 * (fbm(u * 2, v * 260 * q, s, 3) - 0.5),
    plastic: (u, v, s, q) => 0.5 + 0.06 * (fbm(u * 60 * q, v * 60 * q, s, 2) - 0.5),
    rubber: (u, v, s, q) => 0.5 + 0.18 * (h2(Math.floor(u * 180 * q), Math.floor(v * 180 * q), s) - 0.5),
    stone: (u, v, s, q) => { const a = fbm(u * 5 * q, v * 5 * q, s, 5); return clamp(0.3 + a * 0.8 - 0.3 * Math.max(0, 0.03 - Math.abs(fbm(u * 7, v * 7, s + 5, 4) - 0.5)) * 30, 0, 1); },
    concrete: (u, v, s, q) => 0.5 + 0.3 * (fbm(u * 14 * q, v * 14 * q, s, 5) - 0.5) - (h2(Math.floor(u * 300), Math.floor(v * 300), s) > 0.985 ? 0.4 : 0),
    paper: (u, v, s, q) => 0.5 + 0.1 * (fbm(u * 40 * q, v * 40 * q, s, 4) - 0.5),
    ceramic: (u, v, s, q) => 0.5 + 0.04 * (fbm(u * 10 * q, v * 10 * q, s, 3) - 0.5),
    stripes: (u, v, s, q) => 0.5 + 0.5 * Math.sign(Math.sin(v * Math.PI * 2 * 8 * q)),
    checker: (u, v, s, q) => ((Math.floor(u * 8 * q) + Math.floor(v * 8 * q)) % 2 ? 1 : 0),
    grid: (u, v, s, q) => (fract(u * 10 * q) < 0.08 || fract(v * 10 * q) < 0.08 ? 0 : 1),
    dots: (u, v, s, q) => { const x = fract(u * 12 * q) - 0.5, y = fract(v * 12 * q) - 0.5; return x * x + y * y < 0.09 ? 0 : 1; },
    tiles: (u, v, s, q) => (fract(u * 6 * q) < 0.04 || fract(v * 6 * q) < 0.04 ? 0.1 : 0.55 + 0.15 * (fbm(u * 20, v * 20, s, 3) - 0.5)),
    quilt: (u, v, s, q) => { const a = fract((u + v) * 6 * q), b = fract((u - v) * 6 * q); return Math.min(1, Math.min(a, 1 - a, b, 1 - b) * 9); },
    perforated: (u, v, s, q) => { const x = fract(u * 30 * q) - 0.5, y = fract(v * 30 * q) - 0.5; return x * x + y * y < 0.06 ? 0 : 1; },
    scales: (u, v, s, q) => { const y = v * 16 * q, x = u * 16 * q + (Math.floor(y) % 2) * 0.5, dx = fract(x) - 0.5, dy = fract(y); return clamp(1 - Math.sqrt(dx * dx + dy * dy) * 1.4, 0, 1); },
    bark: (u, v, s, q) => { const g = fbm(u * 10 * q, v * 2 * q, s, 5); return clamp(0.2 + g * 1.0 - (fract(u * 14 * q + g * 2) < 0.12 ? 0.5 : 0), 0, 1); },
    fur: (u, v, s, q) => 0.5 + 0.35 * (fbm(u * 120 * q, v * 12 * q, s, 3) - 0.5),
  };
  const texCache = new Map(), bumpCache = new Map();
  F.tex = function (kind, o) {
    o = o || {};
    const key = JSON.stringify([kind, o]);
    if (texCache.has(key)) return texCache.get(key);
    const n = o.size || 256, q = o.scale || 1, s = o.seed || 1, k = o.contrast == null ? 1 : o.contrast;
    const fn = KINDS[kind] || KINDS.plain;
    const c1 = S(o.color == null ? 0xbbbbbb : o.color), two = o.color2 != null, c2 = two ? S(o.color2) : null;
    const hs = new Float32Array(n * n); let mean = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = clamp(fn(x / n, y / n, s, q), 0, 1); hs[y * n + x] = v; mean += v; }
    mean /= n * n;
    const col = new Uint8Array(n * n * 4), bmp = new Uint8Array(n * n * 4), amp = 0.12 * k;
    for (let j = 0; j < n * n; j++) {
      const hgt = hs[j], i = j * 4;
      if (two) { const t = clamp(0.5 + (hgt - 0.5) * k, 0, 1); col[i] = 255 * (c2.r + (c1.r - c2.r) * t); col[i + 1] = 255 * (c2.g + (c1.g - c2.g) * t); col[i + 2] = 255 * (c2.b + (c1.b - c2.b) * t); }
      else { const f = 1 + (hgt - mean) * 2 * amp; col[i] = clamp(255 * c1.r * f, 0, 255); col[i + 1] = clamp(255 * c1.g * f, 0, 255); col[i + 2] = clamp(255 * c1.b * f, 0, 255); }
      col[i + 3] = 255; bmp[i] = bmp[i + 1] = bmp[i + 2] = 255 * hgt; bmp[i + 3] = 255;
    }
    const mk = (d, srgb) => {
      const t = new THREE.DataTexture(d, n, n);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const r = o.repeat == null ? [1, 1] : Array.isArray(o.repeat) ? o.repeat : [o.repeat, o.repeat];
      t.repeat.set(r[0], r[1]);
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true; return t;
    };
    const bkey = JSON.stringify([kind, n, q, s, o.repeat == null ? 1 : o.repeat]);
    if (!bumpCache.has(bkey)) bumpCache.set(bkey, mk(bmp, false));
    const out = { map: mk(col, true), bump: bumpCache.get(bkey) };
    texCache.set(key, out);
    return out;
  };
  F.paint = function (size, bg, draw) {
    const n = size || 256, d = new Uint8Array(n * n * 4), b = S(bg == null ? 0xffffff : bg);
    for (let i = 0; i < n * n; i++) { d[i * 4] = b.r * 255; d[i * 4 + 1] = b.g * 255; d[i * 4 + 2] = b.b * 255; d[i * 4 + 3] = 255; }
    const tmp = new THREE.Color();
    const set = (x, y, hex) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= n || y >= n) return; tmp.set(hex).convertLinearToSRGB(); const i = ((n - 1 - y) * n + x) * 4; d[i] = tmp.r * 255; d[i + 1] = tmp.g * 255; d[i + 2] = tmp.b * 255; };
    const rect = (x0, y0, x1, y1, hex) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, hex); };
    const disc = (cx, cy, r, hex) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) set(x, y, hex); };
    draw(set, rect, disc, n);
    const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  };
  const matCache = new Map();
  F.mat = function (color, o) {
    o = o || {};
    const key = JSON.stringify([color, o.kind, o.color2, o.rough, o.metal, o.bump, o.repeat, o.scale, o.seed, o.contrast, o.clearcoat, o.sheen, o.opacity, o.side, o.emissive]);
    if (!o.map && matCache.has(key)) return matCache.get(key);
    const p = { color: o.kind && !o.map ? 0xffffff : color, roughness: o.rough == null ? 0.6 : o.rough, metalness: o.metal == null ? 0 : o.metal };
    if (o.map) p.map = o.map;
    else if (o.kind) {
      const t = F.tex(o.kind, { color, color2: o.color2, repeat: o.repeat, scale: o.scale, seed: o.seed, contrast: o.contrast, size: o.size });
      p.map = t.map; p.bumpMap = t.bump; p.bumpScale = o.bump == null ? 0.6 : o.bump;
    }
    if (o.opacity != null && o.opacity < 1) { p.transparent = true; p.opacity = o.opacity; p.depthWrite = false; }
    if (o.side === 'double') p.side = THREE.DoubleSide;
    if (o.emissive != null) { p.emissive = C(o.emissive); p.emissiveIntensity = o.emissiveIntensity || 0.6; }
    let m;
    if (o.clearcoat != null || o.sheen != null || o.transmission != null) {
      if (o.clearcoat != null) { p.clearcoat = o.clearcoat; p.clearcoatRoughness = 0.15; }
      if (o.sheen != null) { p.sheen = o.sheen; p.sheenColor = C(color); }
      m = new THREE.MeshPhysicalMaterial(p);
    } else m = new THREE.MeshStandardMaterial(p);
    if (!o.map) matCache.set(key, m);
    return m;
  };
  F.rbox = function (w, h, d, r, seg) {
    r = Math.min(r == null ? Math.min(w, h, d) * 0.08 : r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    seg = seg || 4;
    const g = new THREE.BoxGeometry(w, h, d, 2 * seg + 1, 2 * seg + 1, 2 * seg + 1);
    const p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const c = new THREE.Vector3(clamp(v.x, -inner.x, inner.x), clamp(v.y, -inner.y, inner.y), clamp(v.z, -inner.z, inner.z));
      const off = v.clone().sub(c);
      if (off.lengthSq() > 1e-12) v.copy(c.add(off.normalize().multiplyScalar(r)));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); return g;
  };
  F.cushion = function (w, h, d, puff, r) {
    const g = F.rbox(w, h, d, r == null ? Math.min(w, h, d) * 0.3 : r, 6), p = g.attributes.position, v = new THREE.Vector3();
    const k = (puff == null ? 0.15 : puff) * Math.min(w, h, d);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const fx = 1 - (2 * v.x / w) ** 2, fy = 1 - (2 * v.y / h) ** 2, fz = 1 - (2 * v.z / d) ** 2;
      p.setXYZ(i, v.x, v.y * (1 + k / h * 2 * Math.max(0, fx * fz)), v.z * (1 + k / d * 2 * Math.max(0, fx * fy)));
    }
    g.computeVertexNormals(); return g;
  };
  F.shape = function (pts, holes) {
    const s = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])));
    (holes || []).forEach((hp) => s.holes.push(hp instanceof THREE.Path ? hp : new THREE.Path(hp.map((q) => new THREE.Vector2(q[0], q[1])))));
    return s;
  };
  F.rrectPts = function (w, h, r, n) {
    r = Math.min(r, w / 2, h / 2); n = n || 6; const pts = [];
    const cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]];
    cs.forEach(([cx, cy, q]) => { for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } });
    return pts;
  };
  F.circlePts = function (r, n, cx, cy) { const p = []; n = n || 32; for (let i = 0; i < n; i++) { const a = -i / n * Math.PI * 2; p.push([(cx || 0) + r * Math.cos(a), (cy || 0) + r * Math.sin(a)]); } return p; };
  F.extrude = function (outline, depth, bevel, holes, curveSeg) {
    const s = outline instanceof THREE.Shape ? outline : F.shape(outline, holes);
    const b = bevel == null ? Math.min(depth * 0.2, 0.02) : bevel;
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, depth - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: curveSeg || 24 });
    g.translate(0, 0, -(depth - 2 * b) / 2); g.computeVertexNormals(); return g;
  };
  F.lathe = function (profile, o) {
    o = o || {};
    let pts = profile.map((q) => new THREE.Vector2(Math.max(0, q[0]), q[1]));
    if (o.smooth !== false && pts.length > 2) pts = new THREE.SplineCurve(pts).getPoints(Math.max(24, pts.length * 8));
    if (o.wall) {
      const w = o.wall, inner = [];
      for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; if (q.y > pts[0].y + w) inner.push(new THREE.Vector2(Math.max(0, q.x - w), q.y)); }
      const top = pts[pts.length - 1], rim = [];
      for (let i = 1; i < 6; i++) { const a = i / 6 * Math.PI; rim.push(new THREE.Vector2(top.x - w / 2 + Math.cos(a) * w / 2, top.y + Math.sin(a) * w / 2)); }
      pts = [new THREE.Vector2(0, pts[0].y), ...pts, ...rim, ...inner, new THREE.Vector2(0, pts[0].y + w)];
    } else if (o.closed !== false) {
      if (pts[0].x > 0) pts.unshift(new THREE.Vector2(0, pts[0].y));
      const l = pts[pts.length - 1]; if (l.x > 0) pts.push(new THREE.Vector2(0, l.y));
    }
    const g = new THREE.LatheGeometry(pts, o.seg || 64); g.computeVertexNormals(); return g;
  };
  F.tube = function (points, r, o) {
    o = o || {};
    const curve = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(q[0], q[1], q[2])), !!o.closed, 'catmullrom', o.tension == null ? 0.5 : o.tension);
    const seg = o.seg || Math.max(32, points.length * 12), rs = o.rseg || 16;
    const g = new THREE.TubeGeometry(curve, seg, typeof r === 'number' ? r : 1, rs, !!o.closed);
    if (typeof r === 'function') {
      const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i <= seg; i++) {
        const t = i / seg; curve.getPointAt(t, c);
        for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r(t)).add(c); p.setXYZ(k, v.x, v.y, v.z); }
      }
      g.computeVertexNormals();
    }
    return g;
  };
  F.rod = function (a, b, r, mat, r2, rseg) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 == null ? r : r2, r, len, rseg || 16), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return m;
  };
  F.deform = function (g, fn) {
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  };
  F.blob = function (sx, sy, sz, amp, seed, seg) {
    const g = new THREE.SphereGeometry(1, seg || 48, Math.round((seg || 48) * 0.75));
    return F.deform(g, (v) => { const n = 1 + (amp || 0) * (fbm(v.x * 2 + 5, v.y * 2 + v.z * 1.3, seed || 1, 3) - 0.5); v.set(v.x * sx * n, v.y * sy * n, v.z * sz * n); });
  };
  F.loft = function (sections, n) {
    n = n || 48; const rows = sections.length, pos = [], uv = [], idx = [];
    sections.forEach((s, j) => {
      const pts = F.rrectPts(s.w, s.d, s.r == null ? Math.min(s.w, s.d) * 0.25 : s.r, 8), L = pts.length;
      for (let i = 0; i <= n; i++) { const q = pts[Math.floor(i / n * L) % L]; pos.push(q[0] + (s.x || 0), s.y, -q[1] + (s.z || 0)); uv.push(i / n, j / (rows - 1)); }
    });
    const up = !(sections[rows - 1].y < sections[0].y), tri = (a, b, c) => (up ? idx.push(a, b, c) : idx.push(a, c, b));
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; tri(a, a + 1, b); tri(b, a + 1, b + 1); }
    for (const j of [0, rows - 1]) {
      const s = sections[j], at = pos.length / 3, x = s.x || 0, z = s.z || 0; if (!(Math.min(s.w, s.d) > 1e-6)) continue;
      pos.push(x, s.y, z); uv.push(0.5, 0.5);
      for (let i = 0; i <= n; i++) { const k = 3 * (j * (n + 1) + i); pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(0.5 + (pos[k] - x) / s.w, 0.5 - (pos[k + 2] - z) / s.d); }
      for (let i = 1; i <= n; i++) if (j) tri(at, at + i, at + i + 1); else tri(at, at + i + 1, at + i);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  F.add = function (parent, g, m, p, r, s) {
    const mesh = g.isObject3D ? g : new THREE.Mesh(g, m);
    if (p) mesh.position.set(p[0], p[1], p[2]);
    if (r) mesh.rotation.set(r[0], r[1], r[2]);
    if (s) typeof s === 'number' ? mesh.scale.setScalar(s) : mesh.scale.set(s[0], s[1], s[2]);
    parent.add(mesh); return mesh;
  };
  F.repeat = function (parent, g, m, n, place) {
    const im = new THREE.InstancedMesh(g, m, n), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); place(i, d); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
    im.instanceMatrix.needsUpdate = true; parent.add(im); return im;
  };
  F.ring = function (parent, g, m, n, rad, y, a0) {
    return F.repeat(parent, g, m, n, (i, d) => { const a = (a0 || 0) + i / n * Math.PI * 2; d.position.set(Math.sin(a) * rad, y || 0, Math.cos(a) * rad); d.rotation.y = a; });
  };
  F.group = function (parent, p, r) { const g = new THREE.Group(); if (p) g.position.set(...p); if (r) g.rotation.set(...r); if (parent) parent.add(g); return g; };
  F.seam = function (parent, points, width, color) { return F.add(parent, F.tube(points, width || 0.004, { rseg: 6 }), F.mat(color == null ? 0x2a2a2a : color, { rough: 0.8 })); };
  const creased = new Set();
  const crease = (root, o, undo) => {
    o = typeof o === 'number' ? { strength: o } : o || {};
    const lim = (v, e, a, b) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : e);
    const strength = lim(o.strength, 0.45, 0, 1), reach = lim(o.reach, 0.12, 0.02, 0.2) / 0.6, MOST = 200000;
    if (!root || !root.isObject3D || !(strength > 0)) return root;
    root.updateMatrixWorld(true);
    const list = (node) => (Array.isArray(node.material) ? node.material : [node.material]);
    const top = (c, e) => (c ? Math.max(c.r, c.g, c.b) * (e == null ? 1 : e) : 0), glows = (m) => !!m.emissive && !m.emissiveMap && top(m.emissive, m.emissiveIntensity) > Math.max(0.15, 0.5 * top(m.color));
    const solid = (m) => !!m && m.isMaterial === true && m.visible !== false && m.colorWrite !== false && !m.wireframe && !m.transparent && !(m.opacity < 1) && !(m.transmission > 0) && !m.alphaMap && !(m.alphaTest > 0) && !glows(m);
    const takes = (m) => solid(m) && !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial) && !(m.metalness > 0.85 && m.roughness < 0.2);
    const sideOf = (m) => (m.side === THREE.DoubleSide ? 0 : m.side === THREE.BackSide ? -1 : 1);
    const shown = (node) => { for (let p = node; p; p = p.parent) if (p.visible === false) return false; return true; };
    const flat = (a) => !a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array;
    const numbers = (a, n, s) => { if (flat(a) && a.itemSize === s) return a.array; const out = new Float32Array(n * s); for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) out[i * s + k] = k < a.itemSize ? a.getComponent(i, k) : 0; return out; };
    let total = 0, whole = root; const meshes = []; while (whole.parent) whole = whole.parent;
    const placed = (node) => ((node.isMesh || node.isLine || node.isPoints) && node.geometry && node.geometry.attributes && node.geometry.attributes.position) || null;
    whole.traverse((node) => { const p = placed(node); if (p) total += p.count; });
    root.traverse((node) => {
      const g = node.geometry, p = placed(node); if (!p) return;
      if (node.isMesh && p.count > 2 && !node.isSkinnedMesh && !(node.isInstancedMesh && !(node.count > 0)) && shown(node) && list(node).some(solid) && !(g.morphAttributes && Object.keys(g.morphAttributes).length)) meshes.push(node);
    });
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], M = new THREE.Matrix4(), M3 = new THREE.Matrix3(), own = new THREE.Matrix4();
    const carry = (from, n, e, to, at) => {
      const e0 = e[0], e1 = e[1], e2 = e[2], e4 = e[4], e5 = e[5], e6 = e[6], e8 = e[8], e9 = e[9], e10 = e[10], e12 = e[12], e13 = e[13], e14 = e[14];
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = 0, j = 3 * at; i < 3 * n; i += 3, j += 3) {
        const a = from[i], b = from[i + 1], c = from[i + 2], x = e0 * a + e4 * b + e8 * c + e12, y = e1 * a + e5 * b + e9 * c + e13, z = e2 * a + e6 * b + e10 * c + e14;
        to[j] = x; to[j + 1] = y; to[j + 2] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      lo[0] = Math.min(lo[0], x0); lo[1] = Math.min(lo[1], y0); lo[2] = Math.min(lo[2], z0); hi[0] = Math.max(hi[0], x1); hi[1] = Math.max(hi[1], y1); hi[2] = Math.max(hi[2], z1);
    };
    const turn = (from, n, e, to, at) => {
      for (let i = 0, j = 3 * at; i < 3 * n; i += 3, j += 3) {
        const a = from[i], b = from[i + 1], c = from[i + 2], x = e[0] * a + e[3] * b + e[6] * c, y = e[1] * a + e[4] * b + e[7] * c, z = e[2] * a + e[5] * b + e[8] * c, l = Math.sqrt(x * x + y * y + z * z) || 1;
        to[j] = x / l; to[j + 1] = y / l; to[j + 2] = z / l;
      }
    };
    const orderOf = (g, n) => { const l = g.index ? g.index.count : n, m = l - l % 3, out = new Uint32Array(m); if (!g.index) for (let i = 0; i < m; i++) out[i] = i; else if (g.index.array && !g.index.isInterleavedBufferAttribute) out.set(g.index.array.subarray(0, m)); else for (let i = 0; i < m; i++) out[i] = g.index.getX(i); return out; };
    const parts = [];
    for (const node of meshes) {
      const g = node.geometry, n = g.attributes.position.count, from = numbers(g.attributes.position, n, 3), order = orderOf(g, n), copies = node.isInstancedMesh ? node.count : 1;
      const every = copies === 1 ? 1 : Math.max(1, Math.ceil(copies * n / 300000)), many = Math.ceil(copies / every), at = new Float32Array(3 * n * many);
      for (let i = 0; i < many; i++) { M.copy(node.matrixWorld); if (node.isInstancedMesh) { node.getMatrixAt(i * every, own); M.multiply(own); } carry(from, n, M.elements, at, i * n); }
      const ranges = Array.isArray(node.material) ? g.groups.map((r) => [r.start - r.start % 3, Math.min(order.length, r.start + r.count), r.materialIndex || 0]) : [[0, order.length, 0]];
      parts.push({ node, g, n, order, at, copies, every, many, ranges, mats: list(node), done: false });
    }
    const size = [0, 1, 2].map((i) => hi[i] - lo[i]), extent = Math.max(size[0], size[1], size[2]);
    if (!(extent > 0) || !Number.isFinite(extent)) return root;
    const h = Math.max(extent / 88, Math.cbrt((size[0] + 0.06 * extent) * (size[1] + 0.06 * extent) * (size[2] + 0.06 * extent) / 170000)), x0 = lo[0] - 3 * h, y0 = lo[1] - 3 * h, z0 = lo[2] - 3 * h;
    const toCells = (P) => { const q = 1 / h; for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - x0) * q; P[i + 1] = (P[i + 1] - y0) * q; P[i + 2] = (P[i + 2] - z0) * q; } };
    const grid = (unit) => { const [nx, ny, nz] = size.map((v) => Math.ceil(v / unit) + 6), cells = nx * ny * nz; return { nx, ny, nz, nxy: nx * ny, cells, slot: new Int32Array(cells), cell: new Int32Array(8192), sums: new Float32Array(9 * 8192), used: 0, all: new Float32Array(18 * cells), sum: new Float32Array(9 * cells), ready: new Uint8Array(cells) }; };
    const slotOf = (L, c) => {
      const k = L.slot[c]; if (k) return k - 1;
      if (L.used === L.cell.length) { const a = new Int32Array(2 * L.used), b = new Float32Array(18 * L.used); a.set(L.cell); b.set(L.sums); L.cell = a; L.sums = b; }
      L.cell[L.used] = c; L.slot[c] = ++L.used; return L.used - 1;
    };
    const drop = (L, x, y, z, a, b, c, l, share) => {
      const j = 9 * slotOf(L, (x | 0) + L.nx * (y | 0) + L.nxy * (z | 0)), S = L.sums, s = 0.5 * share, q = s / l;
      S[j] += s * a; S[j + 1] += s * b; S[j + 2] += s * c; S[j + 3] += q * a * a; S[j + 4] += q * b * b; S[j + 5] += q * c * c; S[j + 6] += q * a * b; S[j + 7] += q * a * c; S[j + 8] += q * b * c;
    };
    const sow = (L, P, order, first, last, base, weight) => {
      for (let t = first; t + 2 < last; t += 3) {
        const i = 3 * (order[t] + base), j = 3 * (order[t + 1] + base), k = 3 * (order[t + 2] + base), ax = P[i], ay = P[i + 1], az = P[i + 2], ux = P[j] - ax, uy = P[j + 1] - ay, uz = P[j + 2] - az, vx = P[k] - ax, vy = P[k + 1] - ay, vz = P[k + 2] - az;
        const a = uy * vz - uz * vy, b = uz * vx - ux * vz, c = ux * vy - uy * vx, l = Math.sqrt(a * a + b * b + c * c); if (!(l > 1e-9)) continue;
        const l0 = ux * ux + uy * uy + uz * uz, l2 = vx * vx + vy * vy + vz * vz, wx = vx - ux, wy = vy - uy, wz = vz - uz, l1 = wx * wx + wy * wy + wz * wz, most = Math.max(l0, l1, l2);
        if (most < 0.7) { drop(L, ax + (ux + vx) / 3, ay + (uy + vy) / 3, az + (uz + vz) / 3, a, b, c, l, weight); continue; }
        let px = ax, py = ay, pz = az, qx = ux, qy = uy, qz = uz, rx = vx, ry = vy, rz = vz;
        if (l1 >= l0 && l1 >= l2) { px = ax + ux; py = ay + uy; pz = az + uz; qx = wx; qy = wy; qz = wz; rx = -ux; ry = -uy; rz = -uz; } else if (l2 >= l0) { px = ax + vx; py = ay + vy; pz = az + vz; qx = -vx; qy = -vy; qz = -vz; rx = -wx; ry = -wy; rz = -wz; }
        const long = Math.sqrt(most), rows = Math.min(400, Math.ceil(l / long / 0.7));
        for (let r = 0; r < rows; r++) {
          const f = (r + 0.5) / rows, m = Math.min(400, Math.ceil(long * (1 - f) / 0.7)), share = weight * 2 * (1 - f) / (rows * m);
          for (let s = 0; s < m; s++) { const e = (s + 0.5) / m * (1 - f); drop(L, px + qx * e + rx * f, py + qy * e + ry * f, pz + qz * e + rz * f, a, b, c, l, share); }
        }
      }
    };
    const halves = (A, B) => {
      for (let k = 0; k < A.used; k++) {
        const c = A.cell[k], z = Math.floor(c / A.nxy), y = Math.floor((c - z * A.nxy) / A.nx), x = c - z * A.nxy - y * A.nx, j = 9 * slotOf(B, (x + 3 >> 1) + B.nx * (y + 3 >> 1) + B.nxy * (z + 3 >> 1));
        for (let i = 0; i < 9; i++) B.sums[j + i] += A.sums[9 * k + i] / 4;
      }
    };
    const near = grid(h), wide = grid(2 * h);
    for (const p of parts) { toCells(p.at); for (const [first, last, number] of p.ranges) if (solid(p.mats[number])) for (let i = 0; i < p.many; i++) sow(near, p.at, p.order, first, last, i * p.n, p.every); }
    halves(near, wide);
    const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]];
    const cover = (L, V, x, y, z) => {
      const S = L.sums, cell = L.cell;
      for (let k = 0, j = 0; k < L.used; k++, j += 9) {
        const area = S[j + 3] + S[j + 4] + S[j + 5], two = x * x * S[j + 3] + y * y * S[j + 4] + z * z * S[j + 5] + 2 * (x * y * S[j + 6] + x * z * S[j + 7] + y * z * S[j + 8]);
        V[cell[k]] = Math.min(1, 0.7 * (Math.sqrt(Math.max(0, area * two)) + Math.abs(x * S[j] + y * S[j + 1] + z * S[j + 2])));
      }
    };
    const sweep = (S, V, o, start, na, sa, nb, sb, nc, sc, t0, t1, t2, t3, t4, w0, w1, w2, w3, w4) => {
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        let v = start + i * sa + j * sb, c = v + o;
        for (let k = 0; k < nc; k++, c += sc, v += sc) { const s = w0 * S[c + t0] + w1 * S[c + t1] + w2 * S[c + t2] + w3 * S[c + t3] + w4 * S[c + t4]; S[c] = s + V[v] * (1 - s); }
      }
    };
    const far = Math.min(4.5, Math.max(1.2, 0.3 * reach * extent / h));
    for (const L of [near, wide]) {
      const V = new Float32Array(L.cells), stride = [1, L.nx, L.nxy], inner = [L.nx - 2, L.ny - 2, L.nz - 2], fade = [0, 1, 2, 3].map((k) => Math.exp(-Math.sqrt(k) / (L === near ? far : 1.4 * far))); let plane = 0;
      for (const d of AXES) {
        const one = d.map((v, i) => v * stride[i]), on = [0, 1, 2].filter((i) => d[i]), free = [0, 1, 2].filter((i) => !d[i]), kind = on.length, main = one[0] + one[1] + one[2]; cover(L, V, d[0], d[1], d[2]);
        const to = [main], w = [0.4 * fade[kind]], add = (t, v) => { to.push(t); w.push(v); };
        if (kind === 1) for (const i of free) { add(main + stride[i], 0.15 * fade[2]); add(main - stride[i], 0.15 * fade[2]); }
        else { for (const i of on) add(one[i], 0.15 * fade[1]); add(main + stride[free[0]], 0.15 * fade[3]); add(main - stride[free[0]], 0.15 * fade[3]); }
        const order = [on[kind - 1]]; for (const i of [2, 1, 0]) if (i !== order[0]) order.push(i);
        for (const way of [1, -1]) {
          const back = (i) => d[i] * way > 0, start = [0, 1, 2].reduce((s, i) => s + (back(i) ? inner[i] : 1) * stride[i], 0), run = order.map((i) => (back(i) ? -stride[i] : stride[i]));
          sweep(L.all, V, L.cells * plane++, start, inner[order[0]], run[0], inner[order[1]], run[1], inner[order[2]], run[2], way * to[0], way * to[1], way * to[2], way * to[3], way * to[4], w[0], w[1], w[2], w[3], w[4]);
        }
      }
    }
    const unit = new Float64Array(90), gather = new Float64Array(9);
    AXES.forEach((d, i) => { const k = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]), u = 1 / Math.sqrt(k), x = d[0] * u, y = d[1] * u, z = d[2] * u, w = 4 * [0, 1 / 30, 1 / 15][k], a = w * 3 / 32, b = w / 2, c = w * 15 / 32; unit.set([a, b * x, b * y, b * z, c * x * x, c * y * y, c * z * z, 2 * c * x * y, 2 * c * x * z, 2 * c * y * z], 10 * i); });
    const ready = (L, c) => {
      const all = L.all, out = L.sum, n = L.cells, G = gather; for (let i = 0; i < 9; i++) G[i] = 0;
      for (let j = 0, u = 0, i = c; j < 9; j++, u += 10, i += 2 * n) {
        const p = all[i], q = all[i + n], e = p + q, f = p - q, a = unit[u] * e; if (e === 0) continue; G[0] += f * unit[u + 1]; G[1] += f * unit[u + 2]; G[2] += f * unit[u + 3];
        G[3] += a + e * unit[u + 4]; G[4] += a + e * unit[u + 5]; G[5] += a + e * unit[u + 6]; G[6] += e * unit[u + 7]; G[7] += e * unit[u + 8]; G[8] += e * unit[u + 9];
      }
      const j = 9 * c; for (let i = 0; i < 9; i++) out[j + i] = G[i]; L.ready[c] = 1;
    };
    const at = (L, x, y, z, a, b, c) => {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), nx = L.nx, nxy = L.nxy; if (!(ix >= 0 && iy >= 0 && iz >= 0 && ix < nx - 1 && iy < L.ny - 1 && iz < L.nz - 1)) return 0;
      const fx = x - ix, fy = y - iy, fz = z - iz, S = L.sum, R = L.ready, i0 = ix + nx * iy + nxy * iz, i3 = i0 + 1 + nx + nxy; let i1 = 0, i2 = 0, f1 = 0, f2 = 0, f3 = 0;
      if (fx >= fy) { if (fy >= fz) { i1 = i0 + 1; i2 = i1 + nx; f1 = fx; f2 = fy; f3 = fz; } else if (fx >= fz) { i1 = i0 + 1; i2 = i1 + nxy; f1 = fx; f2 = fz; f3 = fy; } else { i1 = i0 + nxy; i2 = i1 + 1; f1 = fz; f2 = fx; f3 = fy; } }
      else if (fx >= fz) { i1 = i0 + nx; i2 = i1 + 1; f1 = fy; f2 = fx; f3 = fz; } else if (fy >= fz) { i1 = i0 + nx; i2 = i1 + nxy; f1 = fy; f2 = fz; f3 = fx; } else { i1 = i0 + nxy; i2 = i1 + nx; f1 = fz; f2 = fy; f3 = fx; }
      if (R[i0] === 0) ready(L, i0); if (R[i1] === 0) ready(L, i1); if (R[i2] === 0) ready(L, i2); if (R[i3] === 0) ready(L, i3);
      const w0 = 1 - f1, w1 = f1 - f2, w2 = f2 - f3, j0 = 9 * i0, j1 = 9 * i1, j2 = 9 * i2, j3 = 9 * i3;
      return a * (w0 * S[j0] + w1 * S[j1] + w2 * S[j2] + f3 * S[j3]) + b * (w0 * S[j0 + 1] + w1 * S[j1 + 1] + w2 * S[j2 + 1] + f3 * S[j3 + 1]) + c * (w0 * S[j0 + 2] + w1 * S[j1 + 2] + w2 * S[j2 + 2] + f3 * S[j3 + 2])
        + a * a * (w0 * S[j0 + 3] + w1 * S[j1 + 3] + w2 * S[j2 + 3] + f3 * S[j3 + 3]) + b * b * (w0 * S[j0 + 4] + w1 * S[j1 + 4] + w2 * S[j2 + 4] + f3 * S[j3 + 4]) + c * c * (w0 * S[j0 + 5] + w1 * S[j1 + 5] + w2 * S[j2 + 5] + f3 * S[j3 + 5])
        + a * b * (w0 * S[j0 + 6] + w1 * S[j1 + 6] + w2 * S[j2 + 6] + f3 * S[j3 + 6]) + a * c * (w0 * S[j0 + 7] + w1 * S[j1 + 7] + w2 * S[j2 + 7] + f3 * S[j3 + 7]) + b * c * (w0 * S[j0 + 8] + w1 * S[j1 + 8] + w2 * S[j2 + 8] + f3 * S[j3 + 8]);
    };
    const depth = 0.72 * strength * (2 - 0.9 * strength), close = Math.max(0.08, 0.3 - 1.2 * reach), farther = Math.min(0.95, 0.2 + 2.5 * reach);
    const hidden = (x, y, z, a, b, c) => {
      const m = Math.abs(a) + Math.abs(b) + Math.abs(c), s = 0.3 + 1.2 * m, p = at(near, x - 0.5 + s * a, y - 0.5 + s * b, z - 0.5 + s * c, a, b, c), q = at(wide, x / 2 + 1 + s * a, y / 2 + 1 + s * b, z / 2 + 1 + s * c, a, b, c), u = (0.7 + 0.3 * m) * (close * p + farther * (q > p ? q : p));
      return u > 0 ? 0.8 * Math.pow(u * u / (u + 0.03), 0.6) : 0;
    };
    const shade = (x, y, z, a, b, c, side) => {
      if (side === 2) return 1; let q = side < 0 ? hidden(x, y, z, -a, -b, -c) : hidden(x, y, z, a, b, c); if (side === 0 && q > 0.01) q = Math.min(q, hidden(x, y, z, -a, -b, -c));
      return 1 - depth * (q < 0 ? 0 : q > 1 ? 1 : q);
    };
    const DEEP = new Float32Array(2049); for (let i = 0; i < 2049; i++) DEEP[i] = Math.pow(i / 2048, 2.2);
    const room = (p) => (p.copies - 1) * p.n, tone = new THREE.Color(); let spare = Math.min(60000, 0.8 * MOST - total);
    for (const p of parts.filter((q) => q.node.isInstancedMesh).sort((a, b) => room(a) - room(b))) {
      const node = p.node, g = p.g, m = node.material; if (Array.isArray(m) || !takes(m) || creased.has(node)) { p.done = true; continue; }
      if (!g.boundingSphere) g.computeBoundingSphere(); node.getMatrixAt(0, own); const radius = g.boundingSphere.radius * M.copy(node.matrixWorld).multiply(own).getMaxScaleOnAxis();
      if (node.parent && p.every === 1 && radius > 0.3 * reach * extent && room(p) <= spare) {
        const n = p.n, count = p.copies, out = new THREE.BufferGeometry(), order = new Uint32Array(p.order.length * count), had = m.vertexColors && g.attributes.color, tinted = !!node.instanceColor; spare -= room(p); total += room(p);
        for (let i = 0, k = 0; i < count; i++) for (let j = 0; j < p.order.length; j++) order[k++] = p.order[j] + i * n;
        for (const name of Object.keys(g.attributes)) {
          if (name === 'color' && !had) continue; const a = g.attributes[name], s = a.itemSize, from = numbers(a, n, s), to = new Float32Array(n * count * s);
          for (let i = 0; i < count; i++) { if (name === 'position' || name === 'normal') node.getMatrixAt(i, own); if (name === 'position') carry(from, n, own.elements, to, i * n); else if (name === 'normal') turn(from, n, M3.getNormalMatrix(own).elements, to, i * n); else to.set(from.subarray(0, n * s), i * n * s); }
          out.setAttribute(name, new THREE.BufferAttribute(to, s));
        }
        let material = m;
        if (tinted) {
          const c = had ? out.attributes.color.array : new Float32Array(3 * n * count).fill(1), s = had ? g.attributes.color.itemSize : 3; if (!had) { out.setAttribute('color', new THREE.BufferAttribute(c, 3)); material = m.clone(); material.vertexColors = true; }
          for (let i = 0; i < count; i++) { node.getColorAt(i, tone); for (let j = i * n; j < (i + 1) * n; j++) { c[s * j] *= tone.r; c[s * j + 1] *= tone.g; c[s * j + 2] *= tone.b; } }
        }
        out.setIndex(new THREE.BufferAttribute(order, 1)); const plain = new THREE.Mesh(out, material); plain.name = node.name; plain.userData = node.userData; plain.renderOrder = node.renderOrder; plain.position.copy(node.position); plain.quaternion.copy(node.quaternion); plain.scale.copy(node.scale); if (!node.matrixAutoUpdate) { plain.matrixAutoUpdate = false; plain.matrix.copy(node.matrix); }
        const up = node.parent, place = up.children.indexOf(node); undo.push(() => { up.children[place] = node; node.parent = up; plain.parent = null; for (const child of plain.children.slice()) node.add(child); });
        for (const child of node.children.slice()) plain.add(child); up.children[place] = plain; plain.parent = up; node.parent = null; plain.updateMatrixWorld(true);
        p.node = plain; p.g = out; p.n = n * count; p.order = order; p.copies = 1; p.ranges = [[0, order.length, 0]]; p.mats = [material]; continue;
      }
      p.done = true; if (!g.attributes.normal) continue; const tints = node.instanceColor ? node.instanceColor.array.slice() : null; undo.push(() => { if (tints) node.instanceColor.array.set(tints); else node.instanceColor = null; creased.delete(node); });
      const some = Math.min(p.n, Math.max(6, Math.min(24, Math.floor(30000 / p.copies)))), side = sideOf(m), from = numbers(g.attributes.position, p.n, 3), N = numbers(g.attributes.normal, p.n, 3), P1 = new Float32Array(3 * some), N1 = new Float32Array(3 * some), P2 = new Float32Array(3 * some), N2 = new Float32Array(3 * some);
      for (let j = 0; j < some; j++) { const i = Math.floor((j + 0.5) * p.n / some); for (let k = 0; k < 3; k++) { P1[3 * j + k] = from[3 * i + k]; N1[3 * j + k] = N[3 * i + k]; } }
      for (let i = 0; i < p.copies; i++) {
        node.getMatrixAt(i, own); M.copy(node.matrixWorld).multiply(own); carry(P1, some, M.elements, P2, 0); turn(N1, some, M3.getNormalMatrix(M).elements, N2, 0); toCells(P2); let sum = 0, weight = 0;
        for (let j = 0; j < 3 * some; j += 3) { const f = shade(P2[j], P2[j + 1], P2[j + 2], N2[j], N2[j + 1], N2[j + 2], side), w = f < 1 - 0.73 * depth ? 0.15 : 1; sum += w * f; weight += w; }
        if (node.instanceColor) node.getColorAt(i, tone); else tone.setRGB(1, 1, 1); node.setColorAt(i, tone.multiplyScalar(DEEP[Math.round(2048 * sum / weight)]));
      }
      node.instanceColor.needsUpdate = true; creased.add(node);
    }
    const face = (order, first, last, P, N, lean, sides, side, sign, has) => {
      for (let t = first; t + 2 < last; t += 3) {
        const i = 3 * order[t], j = 3 * order[t + 1], k = 3 * order[t + 2], ax = P[i], ay = P[i + 1], az = P[i + 2], ux = P[j] - ax, uy = P[j + 1] - ay, uz = P[j + 2] - az, vx = P[k] - ax, vy = P[k + 1] - ay, vz = P[k + 2] - az;
        const a = sign * (uy * vz - uz * vy), b = sign * (uz * vx - ux * vz), c = sign * (ux * vy - uy * vx);
        for (let q = 0; q < 3; q++) { const e = order[t + q], d = 3 * e; sides[e] = side; if (has) lean[e] += a * N[d] + b * N[d + 1] + c * N[d + 2]; else { N[d] += a; N[d + 1] += b; N[d + 2] += c; } }
      }
    };
    const look = (P, N, lean, sides, values, n, has) => {
      for (let i = 0, a = 0; i < n; i++, a += 3) {
        let x = N[a], y = N[a + 1], z = N[a + 2]; const l = has ? (lean[i] < 0 ? -1 : 1) : 1 / (Math.sqrt(x * x + y * y + z * z) || 1); if (l !== 1) { N[a] = x *= l; N[a + 1] = y *= l; N[a + 2] = z *= l; }
        values[i] = shade(P[a], P[a + 1], P[a + 2], x, y, z, sides[i]);
      }
    };
    const work = [];
    for (const p of parts) {
      const { node, g, n, order } = p; if (p.done || creased.has(node) || !p.mats.some(takes)) continue;
      const w = { p, node, g, n, P: p.at, N: new Float32Array(3 * n), sides: new Int8Array(n).fill(2), values: new Float32Array(n), T: order, many: order.length / 3, live: null, place: null, kinds: null, sets: null, whole: true, slots: null, pairs: null, wish: null, mid: null, spot: null };
      const lean = new Float32Array(n), has = !!g.attributes.normal; if (has) turn(numbers(g.attributes.normal, n, 3), n, M3.getNormalMatrix(node.matrixWorld).elements, w.N, 0);
      for (const [first, last, number] of p.ranges) if (takes(p.mats[number])) face(order, first, last, w.P, w.N, lean, w.sides, sideOf(p.mats[number]), node.matrixWorld.determinant() < 0 ? -1 : 1, has);
      look(w.P, w.N, lean, w.sides, w.values, n, has); work.push(w);
    }
    const fine = 2.2, long = 0.3 * reach * extent / h, large = 0.3 * (0.75 * reach * extent / h) ** 2, step = 0.02; spare = Math.min(45000, MOST - total);
    const grow = (a, l) => { if (a.length >= l) return a; const n = Math.max(l, Math.ceil(a.length * 1.7)), b = a instanceof Float32Array ? new Float32Array(n) : a instanceof Uint32Array ? new Uint32Array(n) : a instanceof Int32Array ? new Int32Array(n) : a instanceof Int8Array ? new Int8Array(n) : new Uint8Array(n); b.set(a); return b; };
    const placesOf = (P, n) => {
      let c = 1024; while (c < 2 * n) c *= 2; const bits = new Int32Array(P.buffer, P.byteOffset, 3 * n), table = new Int32Array(c).fill(-1), out = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        const x = bits[3 * i], y = bits[3 * i + 1], z = bits[3 * i + 2]; let k = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b) ^ Math.imul(z, 0x2545f491); k ^= k >>> 15; k = Math.imul(k, 0x9e3779b1); k ^= k >>> 13; k &= c - 1;
        let f = table[k]; while (f >= 0 && !(bits[3 * f] === x && bits[3 * f + 1] === y && bits[3 * f + 2] === z)) { k = k + 1 & c - 1; f = table[k]; } if (f < 0) table[k] = f = i; out[i] = f;
      }
      return out;
    };
    const between = (w, i, j, s) => {
      const P = w.P, N = w.N, r = 1 - s, a = 3 * i, b = 3 * j, x = N[a] * r + N[b] * s, y = N[a + 1] * r + N[b + 1] * s, z = N[a + 2] * r + N[b + 2] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
      return shade(P[a] * r + P[b] * s, P[a + 1] * r + P[b + 1] * s, P[a + 2] * r + P[b + 2] * s, x * l, y * l, z * l, w.sides[i]);
    };
    const bent = (w, e, i, j, d) => {
      const u = w.values[i], v = w.values[j], m = between(w, i, j, 0.5), many = Math.min(8, 2 * Math.ceil(d / long / 2)); let most = Math.abs(m - (u + v) / 2); w.mid[e] = m;
      for (let k = 1; k < many; k++) if (2 * k !== many) most = Math.max(most, Math.abs(between(w, i, j, k / many) - u - (v - u) * k / many)); return most;
    };
    const apart = (P, i, j) => { const x = P[3 * i] - P[3 * j], y = P[3 * i + 1] - P[3 * j + 1], z = P[3 * i + 2] - P[3 * j + 2]; return x * x + y * y + z * z; };
    const twice = (P, i, j, k) => { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], ux = P[3 * j] - x, uy = P[3 * j + 1] - y, uz = P[3 * j + 2] - z, vx = P[3 * k] - x, vy = P[3 * k + 1] - y, vz = P[3 * k + 2] - z; return Math.sqrt((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2); };
    const survey = (w) => {
      const { live, T, P, place, sides } = w; let c = 64; while (c < 3 * live.length) c *= 2; const A = new Int32Array(c).fill(-1), B = new Int32Array(c), slots = new Int32Array(3 * live.length).fill(-1), pairs = new Int32Array(6 * c).fill(-1), wish = new Float32Array(c), mid = new Float32Array(c), price = new Uint8Array(c); let wishes = 0;
      w.pairs = pairs; w.wish = wish; w.price = price; w.mid = mid; w.spot = new Int32Array(c).fill(-1); w.slots = slots;
      for (let q = 0; q < live.length; q++) {
        const t = 3 * live[q], area = twice(P, T[t], T[t + 1], T[t + 2]);
        for (let k = 0; k < 3; k++) {
          const i1 = T[t + k], j1 = T[k === 2 ? t : t + k + 1], d = apart(P, i1, j1); if (!(d >= fine)) continue; const i = Math.min(i1, j1), j = Math.max(i1, j1), a = Math.min(place[i], place[j]), b = Math.max(place[i], place[j]);
          let e = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b); e ^= e >>> 15; e &= c - 1; while (A[e] >= 0 && !(A[e] === a && B[e] === b)) e = e + 1 & c - 1; slots[3 * q + k] = e; let second = 0;
          if (A[e] < 0) { A[e] = a; B[e] = b; } else if (pairs[6 * e] === i && pairs[6 * e + 1] === j) continue; else if (pairs[6 * e + 3] < 0) second = 3; else { if (!(pairs[6 * e + 3] === i && pairs[6 * e + 4] === j) && price[e] < 255) price[e]++; continue; }
          price[e]++;
          pairs[6 * e + second] = i; pairs[6 * e + second + 1] = j; const old = mid[e]; let f = bent(w, e, i, j, Math.sqrt(d)); if (second) mid[e] = old; if (area > large && d > large && sides[i] !== 2) f = Math.max(f, step);
          if (f >= step) wish[e] = Math.max(wish[e], f * area);
        }
      }
      for (let e = 0; e < c; e++) if (wish[e] > 0) wishes += price[e]; return wishes;
    };
    const halve = (w, least) => {
      const { live, slots, pairs, wish, mid, spot } = w, next = [], from = w.n;
      const vertex = (e, i1, j1) => {
        const i = Math.min(i1, j1), j = Math.max(i1, j1), k = 6 * e, found = pairs[k] === i && pairs[k + 1] === j ? k : pairs[k + 3] === i && pairs[k + 4] === j ? k + 3 : -1; if (found >= 0 && pairs[found + 2] >= 0) return pairs[found + 2];
        const id = w.n++; w.P = grow(w.P, 3 * w.n); w.N = grow(w.N, 3 * w.n); w.values = grow(w.values, w.n); w.sides = grow(w.sides, w.n); w.place = grow(w.place, w.n);
        const P = w.P, N = w.N, x = N[3 * i] + N[3 * j], y = N[3 * i + 1] + N[3 * j + 1], z = N[3 * i + 2] + N[3 * j + 2], r = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        w.values[id] = found === k ? mid[e] : between(w, i, j, 0.5); w.sides[id] = w.sides[i]; N[3 * id] = x * r; N[3 * id + 1] = y * r; N[3 * id + 2] = z * r; for (let q = 0; q < 3; q++) P[3 * id + q] = (P[3 * i + q] + P[3 * j + q]) / 2;
        for (const a of w.sets) { const s = a.size, X = a.array = grow(a.array, s * w.n); for (let q = 0; q < s; q++) X[s * id + q] = (X[s * i + q] + X[s * j + q]) / 2; }
        if (spot[e] < 0) spot[e] = id; w.place[id] = spot[e]; if (found >= 0) pairs[found + 2] = id; return id;
      };
      let slot = -1; const put = (a, b, c, kind) => { const t = slot >= 0 ? slot : w.many++; slot = -1; w.T = grow(w.T, 3 * w.many); w.T[3 * t] = a; w.T[3 * t + 1] = b; w.T[3 * t + 2] = c; if (w.kinds) { w.kinds = grow(w.kinds, w.many); w.kinds[t] = kind; } next.push(t); };
      const cut = (e) => e >= 0 && wish[e] > least;
      for (let q = 0; q < live.length; q++) {
        const s0 = slots[3 * q], s1 = slots[3 * q + 1], s2 = slots[3 * q + 2], c0 = cut(s0), c1 = cut(s1), c2 = cut(s2), cuts = (c0 ? 1 : 0) + (c1 ? 1 : 0) + (c2 ? 1 : 0); if (cuts === 0) continue;
        const t = live[q], a = w.T[3 * t], b = w.T[3 * t + 1], c = w.T[3 * t + 2], kind = w.kinds ? w.kinds[t] : 0, ab = c0 ? vertex(s0, a, b) : -1, bc = c1 ? vertex(s1, b, c) : -1, ca = c2 ? vertex(s2, c, a) : -1; slot = t;
        if (cuts === 3) { put(a, ab, ca, kind); put(ab, b, bc, kind); put(ca, bc, c, kind); put(ab, bc, ca, kind); continue; }
        const lone = cuts === 1 ? (c0 ? 0 : c1 ? 1 : 2) : c0 ? (c1 ? 2 : 1) : 0, p = lone === 0 ? a : lone === 1 ? b : c, r = lone === 0 ? b : lone === 1 ? c : a, s = lone === 0 ? c : lone === 1 ? a : b;
        if (cuts === 1) { const m = lone === 0 ? ab : lone === 1 ? bc : ca; put(p, m, s, kind); put(m, r, s, kind); continue; }
        const rs = lone === 0 ? bc : lone === 1 ? ca : ab, sp = lone === 0 ? ca : lone === 1 ? ab : bc; put(sp, rs, s, kind); if (apart(w.P, p, rs) < apart(w.P, r, sp)) { put(p, r, rs, kind); put(p, rs, sp, kind); } else { put(p, r, sp, kind); put(r, rs, sp, kind); }
      }
      w.live = Int32Array.from(next); w.slots = w.pairs = w.wish = w.price = w.mid = w.spot = null; return w.n - from;
    };
    const begin = (P, T, many) => { const out = []; for (let t = 0; t < 3 * many; t += 3) if (apart(P, T[t], T[t + 1]) >= fine || apart(P, T[t + 1], T[t + 2]) >= fine || apart(P, T[t + 2], T[t]) >= fine) out.push(t / 3); return Int32Array.from(out); };
    for (const w of work) {
      w.live = begin(w.P, w.T, w.many); if (!w.live.length) continue; w.place = placesOf(w.P, w.n);
      if (Array.isArray(w.node.material)) { w.kinds = new Uint8Array(w.many); for (const [a, b, k] of w.p.ranges) w.kinds.fill(k, a / 3, Math.floor(b / 3)); }
    }
    for (let round = 0; round < 8 && spare > 50; round++) {
      let wishes = 0, least = 0; for (const w of work) if (w.live.length) wishes += survey(w); if (!wishes) break;
      if (wishes > spare) { const all = new Float32Array(wishes); let k = 0; for (const w of work) if (w.live.length) for (let e = 0; e < w.wish.length; e++) if (w.wish[e] > 0) for (let q = w.price[e]; q > 0; q--) all[k++] = w.wish[e]; all.sort(); least = all[wishes - Math.floor(spare) - 1]; }
      for (const w of work) {
        if (!w.live.length) continue;
        if (w.whole && w.wish.some((v) => v > least)) { w.whole = false; w.T = w.T.slice(); w.sets = Object.keys(w.g.attributes).filter((k) => k !== 'color' || w.p.mats.some((m) => m && m.vertexColors)).map((name) => { const a = w.g.attributes[name]; return { name, size: a.itemSize, array: numbers(a, w.n, a.itemSize).slice(0, w.n * a.itemSize) }; }); }
        const more = halve(w, least); spare -= more; total += more;
      }
    }
    const tint = (C, had, values, n, s) => { for (let i = 0, j = 0; i < n; i++, j += s) { const f = DEEP[Math.round(2048 * values[i])]; C[j] = f; C[j + 1] = f; C[j + 2] = f; if (s > 3) C[j + 3] = 1; if (had) for (let k = 0; k < s; k++) C[j + k] *= had[j + k]; } };
    const twins = new Map(), swap = (m) => { if (!m || m.vertexColors || !takes(m)) return m; if (!twins.has(m)) { const c = m.clone(); c.vertexColors = true; twins.set(m, c); } return twins.get(m); };
    for (const w of work) {
      const { node, g, n, whole } = w, old = g.attributes.color && w.p.mats.some((m) => m && m.vertexColors) ? g.attributes.color : null, s = old ? old.itemSize : 3, C = new Float32Array(n * s), out = new THREE.BufferGeometry();
      tint(C, !old ? null : whole ? numbers(old, n, s) : w.sets.find((a) => a.name === 'color').array, w.values, n, s);
      if (whole) { for (const name of Object.keys(g.attributes)) if (name !== 'color') out.setAttribute(name, g.attributes[name]); if (g.index) out.setIndex(g.index); for (const r of g.groups) out.addGroup(r.start, r.count, r.materialIndex); }
      else {
        for (const a of w.sets) if (a.name !== 'color') out.setAttribute(a.name, new THREE.BufferAttribute(a.array.slice(0, n * a.size), a.size));
        let order = w.T.slice(0, 3 * w.many), k = 0;
        if (w.kinds) { const sorted = new Uint32Array(order.length); for (let q = 0; q < node.material.length; q++) { const first = k; for (let t = 0; t < w.many; t++) if (w.kinds[t] === q) { sorted[k++] = order[3 * t]; sorted[k++] = order[3 * t + 1]; sorted[k++] = order[3 * t + 2]; } if (k > first) out.addGroup(first, k - first, q); } order = sorted.slice(0, k); }
        out.setIndex(new THREE.BufferAttribute(order, 1));
      }
      out.setAttribute('color', new THREE.BufferAttribute(C, s)); const material = node.material; undo.push(() => { node.geometry = g; node.material = material; creased.delete(node); });
      node.geometry = out; node.material = Array.isArray(material) ? material.map(swap) : swap(material); creased.add(node);
    }
    return root;
  };
  F.creases = function (root, o) {
    if (Array.isArray(root)) { for (const part of root) F.creases(part, o); return root; }
    if (!(root && root.isObject3D) && o && o.isObject3D) { const given = root; root = o; o = given; }
    const undo = []; try { return crease(root, o, undo); } catch (e) { while (undo.length) undo.pop()(); return root; }
  };
  return F;
}
