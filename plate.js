/* MASSA: the print file as a ready Bambu Studio project.
   the model is cut by the plan of the site (ax = how many parts along x, y, z). every part is ONE object (its bodies are parts of it, each with its own filament),
   stands on a plate of its own, and every plate has a fixed free place for the prime tower. the plates are locked, so Arrange does not move them */
(function (root) {
  const PL = 256, GAP = PL * 1.2, EDGE = 3, NOZ2 = 20.5; /* the second nozzle does not reach the first 20.5 mm of X */
  const X0 = NOZ2 + EDGE, X1 = PL - EDGE, Y0 = EDGE, Y1 = PL - EDGE, MAXP = 36;
  const boxOf = (t) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < t.length; i += 3) for (let d = 0; d < 3; d++) { const v = t[i + d]; if (v < mn[d]) mn[d] = v; if (v > mx[d]) mx[d] = v; } return { mn, mx }; };
  const turnZ = (t, back) => { const n = new Float32Array(t.length); for (let i = 0; i < t.length; i += 3) if (back) { n[i] = t[i + 1]; n[i + 1] = t[i + 2]; n[i + 2] = t[i]; } else { n[i] = t[i + 2]; n[i + 1] = t[i]; n[i + 2] = t[i + 1]; } return n; };
  const rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];

  /* the triangles of one body that are inside one cell of the cut, closed on the cut */
  function cellTris(E, t, b, lo, hi, cut, o) {
    for (let d = 0; d < 3; d++) if (cut[d] && (b.mx[d] <= lo[d] || b.mn[d] >= hi[d])) return null;
    const m = 1 + Math.max(...b.mx.map((v, d) => v - b.mn[d])), L = [0, 1, 2].map((d) => (cut[d] && b.mn[d] < lo[d] ? lo[d] : b.mn[d] - m)), H = [0, 1, 2].map((d) => (cut[d] && b.mx[d] > hi[d] ? hi[d] : b.mx[d] + m)), through = (d) => cut[d] && (b.mn[d] < lo[d] || b.mx[d] > hi[d]);
    const go = (q, P) => E.crop({ units: o.units, layers: [{ tris: q, vol: 0 }] }, P, { scale: o.scale, open: true }).layers[0].tris;
    if (through(0) || through(1)) t = go(t, rect(L[0], H[0], L[1], H[1]));
    if (t.length && through(2)) t = turnZ(go(turnZ(t), rect(L[2], H[2], L[0], H[0])), true);
    return t.length ? t : null;
  }

  /* where a part and its tower stand on the plate. pts = corners of the part in mm from its low corner. null = no room */
  function place(E, pts, w, d, h, n) {
    if (n < 2) { const turn = w > PL && d <= PL; return { turn: false, ok: w <= PL && d <= PL, x: (PL - w) / 2, y: (PL - d) / 2, tower: null, turnHint: turn }; }
    const s = E.towerSpot(pts, n, h); if (!s) return null;
    const full = s.side + 2 * s.brim, a = [Math.min(0, s.x - s.brim), Math.min(0, s.y - s.brim)], b = [Math.max(w, s.x - s.brim + full), Math.max(d, s.y - s.brim + full)], W = b[0] - a[0], D = b[1] - a[1];
    const fits = (p, q) => p <= X1 - X0 + 1e-6 && q <= Y1 - Y0 + 1e-6, turn = !fits(W, D); if (turn && !fits(D, W)) return null;
    /* turned a quarter: (x, y) -> (d - y, x) */
    const t = turn ? { x: d - s.y - s.side, y: s.x } : { x: s.x, y: s.y }, lo = turn ? [d - b[1], a[0]] : a, ww = turn ? D : W, dd = turn ? W : D;
    const x = (X0 + X1 - ww) / 2 - lo[0], y = (Y0 + Y1 - dd) / 2 - lo[1];
    return { turn, ok: true, x, y, tower: { x: x + t.x, y: y + t.y, side: s.side, brim: s.brim } };
  }

  /* the settings of the project for n colours. C = x2d.json: one = the settings with one filament, per = which lists grow with every filament */
  function settings(C, hex, spots) {
    const n = hex.length, o = Object.assign({}, C.one); C.per.forEach((k) => { const v = C.one[k]; let r = []; for (let i = 0; i < n; i++) r = r.concat(v); o[k] = r; });
    o.filament_self_index = [].concat(...hex.map((_, i) => C.one.filament_self_index.map(() => String(i + 1))));
    ['different_settings_to_system', 'inherits_group'].forEach((k) => { o[k] = Array(n + 2).fill(''); });
    const lum = (h) => [0.299, 0.587, 0.114].reduce((s, c, i) => s + c * parseInt(h.substr(1 + i * 2, 2), 16), 0) / 255, M = [];
    /* from a dark colour to a light one more material is flushed */
    for (let z = 0; z < 2; z++) hex.forEach((a, i) => hex.forEach((b, j) => M.push(i === j ? '0' : String(Math.round(280 + 400 * Math.max(0, lum(b) - lum(a)))))));
    o.flush_volumes_matrix = M; o.flush_volumes_vector = Array(n * 2).fill('140'); o.flush_multiplier = ['1', '1'];
    o.filament_colour = hex; o.filament_map = Array(n).fill('1'); o.curr_bed_type = 'Textured PEI Plate';
    o.wipe_tower_x = spots.map((s) => (s ? s.x : 15).toFixed(3)); o.wipe_tower_y = spots.map((s) => (s ? s.y : 220).toFixed(3));
    return o;
  }

  /* o: bodies [{name, ci, tris}] in the units of the file, hex = the colour of every filament, ax, scale, units, title, cfg.
     returns { files, info }, or null when the parts do not fit and the staff has to cut by hand */
  async function build(E, o) {
    const ax = o.ax, N = ax[0] * ax[1] * ax[2]; if (N > MAXP || !o.cfg) return null;
    const k = (E.UNIT_MM[o.units] || 1) / o.scale, B = o.bodies.map((b) => Object.assign({ box: boxOf(b.tris) }, b)).filter((b) => b.tris.length), mn = [0, 1, 2].map((d) => Math.min(...B.map((b) => b.box.mn[d]))), mx = [0, 1, 2].map((d) => Math.max(...B.map((b) => b.box.mx[d])));
    const cut = ax.map((v) => v > 1), at = (d, i) => mn[d] + (mx[d] - mn[d]) * i / ax[d], rest = () => new Promise((r) => setTimeout(r, 0)), pieces = [];
    for (let z = 0; z < ax[2]; z++) for (let y = 0; y < ax[1]; y++) for (let x = 0; x < ax[0]; x++) {
      const c = [x, y, z], lo = c.map((i, d) => at(d, i)), hi = c.map((i, d) => at(d, i + 1)), P = [];
      for (let i = 0; i < B.length; i++) { const t = cellTris(E, B[i].tris, B[i].box, lo, hi, cut, o); if (!t) continue; const q = boxOf(t); /* a sliver on the line of the cut cannot be printed */ if ([0, 1, 2].some((d) => cut[d] && (q.mx[d] - q.mn[d]) * k < 0.05)) continue; P.push({ name: B[i].name, ci: B[i].ci, tris: t, box: q }); if (i % 20 === 19) await rest(); }
      if (P.length) pieces.push({ c, P }); await rest();
    }
    if (!pieces.length) return null;
    const NDIR = 72, DIR = Array.from({ length: NDIR }, (_, i) => [Math.cos(i * 2 * Math.PI / NDIR), Math.sin(i * 2 * Math.PI / NDIR)]);
    for (const p of pieces) { p.mn = [0, 1, 2].map((d) => Math.min(...p.P.map((b) => b.box.mn[d]))); p.mx = [0, 1, 2].map((d) => Math.max(...p.P.map((b) => b.box.mx[d]))); p.size = p.mn.map((v, d) => (p.mx[d] - v) * k); p.n = new Set(p.P.map((b) => b.ci)).size;
      const m = DIR.map(() => -Infinity), pt = DIR.map(() => null); if (p.n > 1) p.P.forEach((b) => { const t = b.tris; for (let i = 0; i < t.length; i += 3) for (let j = 0; j < NDIR; j++) { const v = t[i] * DIR[j][0] + t[i + 1] * DIR[j][1]; if (v > m[j]) { m[j] = v; pt[j] = [t[i], t[i + 1]]; } } });
      /* the outline is taken outwards: the lines of the 72 directions, not the corners between them */
      const hull = []; if (p.n > 1) for (let j = 0; j < NDIR; j++) { const a = DIR[j], b = DIR[(j + 1) % NDIR], D = a[0] * b[1] - a[1] * b[0]; hull.push([((m[j] * b[1] - m[(j + 1) % NDIR] * a[1]) / D - p.mn[0]) * k, ((a[0] * m[(j + 1) % NDIR] - b[0] * m[j]) / D - p.mn[1]) * k]); }
      p.at = place(E, hull, p.size[0], p.size[1], p.size[2], p.n); if (!p.at || !p.at.ok || p.size[2] > PL) return null; }

    const enc = new TextEncoder(), chunks = []; let buf = [], len = 0; const flush = () => { if (buf.length) { chunks.push(enc.encode(buf.join(''))); buf = []; len = 0; } }, put = (x) => { buf.push(x); len += x.length; if (len > 4e6) flush(); };
    const cols = Math.ceil(Math.sqrt(pieces.length) - 1e-9), esc = (s) => String(s).replace(/[<>&"]/g, '_'); let id = 1, cfg = '', plates = ''; const items = [], where = [];
    put(`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">\n<metadata name="Application">BambuStudio-${o.cfg.one.version}</metadata>\n<metadata name="BambuStudio:3mfVersion">1</metadata>\n<metadata name="Title">${esc(o.title)}</metadata>\n<resources>\n`);
    for (let i = 0; i < pieces.length; i++) { const p = pieces[i], A = p.at, mesh = [], w = A.turn ? p.size[1] : p.size[0], d = A.turn ? p.size[0] : p.size[1], off = A.turn ? [p.mx[1] * k - w / 2, -p.mn[0] * k - d / 2, -p.mn[2] * k] : [-p.mn[0] * k - w / 2, -p.mn[1] * k - d / 2, -p.mn[2] * k];
      for (let j = 0; j < p.P.length; j++) { const b = p.P[j]; let t = b.tris; if (A.turn) { const r = new Float32Array(t.length); for (let q = 0; q < t.length; q += 3) { r[q] = -t[q + 1]; r[q + 1] = t[q]; r[q + 2] = t[q + 2]; } t = r; } const m = E.solidMesh(t, k, off); if (!m.idx.length) continue; const me = id++;
        put(`<object id="${me}" type="model"><mesh><vertices>`); for (const q of m.pts) put(`<vertex x="${+m.p[q].toFixed(4)}" y="${+m.p[q + 1].toFixed(4)}" z="${+m.p[q + 2].toFixed(4)}"/>`);
        put('</vertices><triangles>'); for (let v = 0; v < m.idx.length; v += 3) put(`<triangle v1="${m.idx[v]}" v2="${m.idx[v + 1]}" v3="${m.idx[v + 2]}"/>`); put('</triangles></mesh></object>\n');
        mesh.push({ me, b }); if (j % 20 === 19) await rest(); }
      /* where the part was in the whole model, for printing in pieces (asm.js) */ where.push({ ids: mesh.map((m) => m.me), turn: A.turn, off: off.map((v) => Math.round(v * 1e4) / 1e4) });
      const ob = id++, name = pieces.length > 1 ? `part_${i + 1}_x${p.c[0] + 1}_y${p.c[1] + 1}${ax[2] > 1 ? '_z' + (p.c[2] + 1) : ''}` : 'model';
      put(`<object id="${ob}" type="model"><components>${mesh.map((m) => `<component objectid="${m.me}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join('')}</components></object>\n`);
      items.push(`<item objectid="${ob}" transform="1 0 0 0 1 0 0 0 1 ${(i % cols * GAP + A.x + w / 2).toFixed(4)} ${(-Math.floor(i / cols) * GAP + A.y + d / 2).toFixed(4)} 0" printable="1"/>`);
      cfg += `<object id="${ob}"><metadata key="name" value="${name}"/><metadata key="extruder" value="${mesh.length ? mesh[0].b.ci + 1 : 1}"/>${mesh.map((m) => `<part id="${m.me}" subtype="normal_part"><metadata key="name" value="${esc(m.b.name)}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><metadata key="extruder" value="${m.b.ci + 1}"/></part>`).join('\n')}</object>\n`;
      plates += `<plate><metadata key="plater_id" value="${i + 1}"/><metadata key="plater_name" value="${name}"/><metadata key="locked" value="true"/><model_instance><metadata key="object_id" value="${ob}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${i + 1}"/></model_instance></plate>\n`; }
    put(`</resources>\n<build>${items.join('')}</build>\n</model>\n`); flush();
    let tot = 0; chunks.forEach((c) => { tot += c.length; }); const model = new Uint8Array(tot); let q = 0; chunks.forEach((c) => { model.set(c, q); q += c.length; });
    const head = '<?xml version="1.0" encoding="UTF-8"?>\n';
    return { files: {
      'Metadata/massa.json': enc.encode(JSON.stringify({ parts: where })),
      '[Content_Types].xml': enc.encode(head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
      '_rels/.rels': enc.encode(head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
      '3D/3dmodel.model': model, 'Metadata/model_settings.config': enc.encode(`${head}<config>\n${cfg}${plates}</config>\n`),
      'Metadata/project_settings.config': enc.encode(JSON.stringify(settings(o.cfg, o.hex, pieces.map((p) => p.at.tower)), null, 1)) },
      info: { plates: pieces.length, parts: pieces.map((p) => ({ size: p.size.map((v) => Math.round(v * 10) / 10), colors: p.n, turn: p.at.turn, tower: p.at.tower ? [p.at.tower.x, p.at.tower.y, p.at.tower.side].map((v) => Math.round(v * 10) / 10) : null })) } };
  }
  /* a print file of the old kind (one uncut model, no tower place), sent from a page that was opened before the site was updated. returns the new kind, or null.
     F = fflate, ax = the cut the student saw, hexOf(colour) */
  async function fromOld(E, F, u8, o) {
    const z = F.unzipSync(u8, { filter: (f) => f.name === '3D/3dmodel.model' || f.name === 'Metadata/project_settings.config' }); if (z['Metadata/project_settings.config'] || !z['3D/3dmodel.model']) return null;
    const x = new TextDecoder().decode(z['3D/3dmodel.model']), cols = [], bodies = []; let at = 0;
    const nums = (s, a, e, n, keys) => { const r = []; let i = a; while (true) { i = s.indexOf(keys[0], i); if (i < 0 || i >= e) break; for (const k of keys) { i = s.indexOf(k, i) + k.length; r.push(+s.slice(i, s.indexOf('"', i))); } } return r; };
    while ((at = x.indexOf('<object ', at)) >= 0) { const h = x.slice(at, x.indexOf('>', at)), end = x.indexOf('</object>', at), m = /name="([^"]*)"/.exec(h), c = m && /^body_\d+_([a-zA-Z0-9]+)/.exec(m[1]), vt = x.indexOf('</vertices>', at); if (!c || vt < 0 || vt > end) return null;
      if (!cols.includes(c[1])) cols.push(c[1]); const v = nums(x, at, vt, 3, [' x="', ' y="', ' z="']), t = nums(x, vt, end, 3, [' v1="', ' v2="', ' v3="']), q = new Float32Array(t.length * 3); t.forEach((p, i) => { q[i * 3] = v[p * 3]; q[i * 3 + 1] = v[p * 3 + 1]; q[i * 3 + 2] = v[p * 3 + 2]; });
      bodies.push({ name: m[1], ci: cols.indexOf(c[1]), tris: q }); at = end; await new Promise((r) => setTimeout(r, 0)); }
    if (!bodies.length) return null; const b = o.ax, T = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T.push([b[0] + i, b[1] + j, b[2]]); T.sort((p, q) => p[0] * p[1] - q[0] * q[1]);
    for (const ax of T) { const r = await build(E, { bodies, hex: cols.map(o.hexOf), ax, scale: 1, units: 'mm', title: o.title, cfg: o.cfg }); if (r) return r; } return null;
  }
  const API = { build, place, settings, fromOld, cellTris };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MASSAPlate = API;
})(typeof self !== 'undefined' ? self : this);
