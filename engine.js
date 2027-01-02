/* MASSA file engine: reads STL, OBJ, 3MF and 3DM files and analyses them for 3D printing.
   Works in the browser (window.MASSAEngine) and in node (module.exports) for tests. */
(function (root) {
  'use strict';
  const BED = 256, BED_USE = 240;               // printer bed in mm, usable span per part
  const DENS = { PLA: 1.32, PETG: 1.27 };       // g per cm3 (PLA Matte, from the Bambu filament profile)
  /* how much of the inside each infill really fills, at 15%. measured by slicing 8 models (houses, site, blocks, tower) with the X2D 0.20 mm Standard values */
  const INF = { grid: 0.176, adaptivecubic: 0.139, lightning: 0.063 };
  const FILL = 0.35;                            // walls + infill share of the solid volume
  const GPH = 15;                               // grams printed per hour
  const MIN_WALL = 1;                           // mm, thinnest printable wall
  const UNIT_MM = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };

  /* ---------- helpers ---------- */
  /* real progress: the long loops report how far they are. span(a, b, fn) = fn is the part from a to b of the job around it. without a listener it costs nothing */
  let PGF = null, PG0 = 0, PG1 = 1, PGT = 0;
  function pg(x) { if (!PGF) return; const n = Date.now(); if (n - PGT < 80) return; PGT = n; PGF(PG0 + (PG1 - PG0) * Math.min(1, x)); }
  function span(a, b, fn, stage) { if (!PGF) return fn(); const p = PG0, q = PG1; PG0 = p + a * (q - p); PG1 = p + b * (q - p); PGF(PG0, stage); try { return fn(); } finally { PG0 = p; PG1 = q; } }
  function td(u8) { return new TextDecoder('utf-8').decode(u8); }
  function extOf(name) { const i = name.lastIndexOf('.'); return i < 0 ? '' : name.slice(i + 1).toLowerCase(); }
  function pushTri(arr, a, b, c) { arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
  function layer(name, tris, extra) { return Object.assign({ name, visible: true, objects: 1, tris: tris instanceof Float32Array ? tris : new Float32Array(tris) }, extra || {}); }

  /* ---------- STL ---------- */
  function parseSTL(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    if (buf.byteLength >= 84) {
      const n = dv.getUint32(80, true);
      if (84 + n * 50 === buf.byteLength) {
        const t = new Float32Array(n * 9);
        for (let i = 0; i < n; i++) { if (!(i & 8191)) pg(i / n); const o = 84 + i * 50 + 12; for (let k = 0; k < 9; k++) t[i * 9 + k] = dv.getFloat32(o + k * 4, true); }
        return { layers: [layer('המודל', t)], units: null };
      }
    }
    const txt = td(u8), re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g, t = [];
    let m; while ((m = re.exec(txt))) t.push(+m[1], +m[2], +m[3]);
    if (!t.length || t.length % 9) throw new Error('bad');
    return { layers: [layer('המודל', t)], units: null };
  }

  /* ---------- OBJ ---------- */
  function parseOBJ(buf) {
    const lines = td(new Uint8Array(buf)).split(/\r?\n/), v = [], groups = new Map();
    let cur = 'המודל', curArr = [];
    groups.set(cur, curArr);
    const idx = (s) => { const i = parseInt(s.split('/')[0], 10); return i < 0 ? v.length + i : i - 1; };
    let ln = 0;
    for (const raw of lines) {
      if (!(ln++ & 8191)) pg(ln / lines.length);
      const l = raw.trim(); if (!l || l[0] === '#') continue;
      const p = l.split(/\s+/);
      if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
      else if (p[0] === 'o' || p[0] === 'g') { const nm = p.slice(1).join(' ') || 'ללא שם'; cur = nm; if (!groups.has(nm)) groups.set(nm, []); curArr = groups.get(nm); }
      else if (p[0] === 'f' && p.length >= 4) { const f = p.slice(1).map(idx); for (let k = 1; k < f.length - 1; k++) { const a = v[f[0]], b = v[f[k]], c = v[f[k + 1]]; if (a && b && c) pushTri(curArr, a, b, c); } }
    }
    const layers = [...groups].filter(([, a]) => a.length).map(([n, a]) => layer(n, a));
    if (!layers.length) throw new Error('bad');
    return { layers, units: null };
  }

  /* ---------- 3MF ---------- */
  function attrs(s) { const o = {}; s.replace(/([\w:]+)\s*=\s*"([^"]*)"/g, (_, k, v) => { o[k] = v; }); return o; }
  function mat(str) { if (!str) return null; const n = str.trim().split(/\s+/).map(Number); return n.length === 12 ? n : null; }
  function apply(m, p) { return m ? [p[0] * m[0] + p[1] * m[3] + p[2] * m[6] + m[9], p[0] * m[1] + p[1] * m[4] + p[2] * m[7] + m[10], p[0] * m[2] + p[1] * m[5] + p[2] * m[8] + m[11]] : p; }
  function mul(a, b) { if (!a) return b; if (!b) return a; const r = new Array(12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    for (let j = 0; j < 3; j++) r[9 + j] = a[9] * b[j] + a[10] * b[3 + j] + a[11] * b[6 + j] + b[9 + j]; return r; }
  function parse3MF(buf, fflate) {
    const files = fflate.unzipSync(new Uint8Array(buf));
    const keys = Object.keys(files).filter((k) => /\.model$/i.test(k));
    if (!keys.length) throw new Error('bad');
    const main = keys.find((k) => /^\/?3D\/3dmodel\.model$/i.test(k)) || keys[0];
    const unitMap = { micron: 'um', millimeter: 'mm', centimeter: 'cm', meter: 'm', inch: 'in', foot: 'ft' };
    const objs = new Map(), norm = (p) => p.replace(/^\//, '').toLowerCase();
    let mainXml = '', unit = 'millimeter';
    for (const k of keys) {
      const xml = td(files[k]); if (k === main) { mainXml = xml; const u = /<model[^>]*\bunit="([^"]+)"/.exec(xml); if (u) unit = u[1]; }
      const objRe = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
      while ((m = objRe.exec(xml))) {
        pg((keys.indexOf(k) + m.index / xml.length) / keys.length);
        const a = attrs(m[1]), body = m[2], o = { name: a.name || ('אובייקט ' + a.id), v: [], t: [], comps: [] };
        const vRe = /<vertex\b([^>]*)\/?>/g; let q; while ((q = vRe.exec(body))) { const b = attrs(q[1]); o.v.push([+b.x, +b.y, +b.z]); }
        const tRe = /<triangle\b([^>]*)\/?>/g; while ((q = tRe.exec(body))) { const b = attrs(q[1]); o.t.push([+b.v1, +b.v2, +b.v3]); }
        const cRe = /<component\b([^>]*)\/?>/g; while ((q = cRe.exec(body))) { const b = attrs(q[1]); o.comps.push({ key: norm(b['p:path'] || k) + '#' + b.objectid, m: mat(b.transform) }); }
        objs.set(norm(k) + '#' + a.id, o);
      }
    }
    const emit = (key, m, out, depth) => { const o = objs.get(key); if (!o || depth > 8) return;
      for (const t of o.t) pushTri(out, apply(m, o.v[t[0]]), apply(m, o.v[t[1]]), apply(m, o.v[t[2]]));
      for (const c of o.comps) emit(c.key, mul(c.m, m), out, depth + 1); };
    const items = []; const iRe = /<item\b([^>]*)\/?>/g; let m; while ((m = iRe.exec(mainXml))) items.push(attrs(m[1]));
    const layers = [];
    const list = items.length ? items.map((it) => ({ key: norm(it['p:path'] || main) + '#' + it.objectid, m: mat(it.transform) })) : [...objs.keys()].filter((k) => k.startsWith(norm(main))).map((key) => ({ key, m: null }));
    list.forEach((it) => { const out = []; emit(it.key, it.m, out, 0); if (out.length) layers.push(layer(objs.get(it.key).name, out)); });
    if (!layers.length) throw new Error('bad');
    const u = unitMap[unit] || 'mm';
    return { layers, units: u === 'um' ? null : u, unitScale: u === 'um' ? 0.001 : null };
  }

  /* ---------- 3DM (Rhino) ---------- */
  function parse3DM(buf, rhino) {
    const doc = span(0, 0.25, () => rhino.File3dm.fromByteArray(new Uint8Array(buf)), 'open');
    if (!doc) throw new Error('bad');
    const us = doc.settings().modelUnitSystem, U = rhino.UnitSystem;
    const units = us === U.Millimeters ? 'mm' : us === U.Centimeters ? 'cm' : us === U.Meters ? 'm' : us === U.Inches ? 'in' : us === U.Feet ? 'ft' : null;
    const lt = doc.layers(), L = [];
    for (let i = 0; i < lt.count; i++) { const ly = lt.get(i); L.push({ name: ly.fullPath || ly.name, visible: ly.visible, objects: 0, arr: [] }); }
    const objs = doc.objects(); let noMesh = 0, other = 0, oi = 0;
    const addMesh = (mesh, arr) => {
      if (!mesh) return false;
      try { mesh.faces().convertQuadsToTriangles(); } catch (e) {}
      const vs = mesh.vertices(), fs = mesh.faces(), n = fs.count; if (!n) return false;
      for (let f = 0; f < n; f++) { if (!(f & 511)) pg((oi + f / n) / objs.count); const q = fs.get(f); pushTri(arr, vs.get(q[0]), vs.get(q[1]), vs.get(q[2])); if (q[3] !== q[2]) pushTri(arr, vs.get(q[0]), vs.get(q[2]), vs.get(q[3])); }
      return true; };
    let blocks = 0; const idefs = doc.instanceDefinitions();
    const geomMesh = (g, arr) => { const T = rhino.ObjectType, ty = g.objectType; let ok = false;
      if (ty === T.Mesh) ok = addMesh(g, arr);
      else if (ty === T.Brep) { const fs = g.faces(); for (let f = 0; f < fs.count; f++) { if (addMesh(fs.get(f).getMesh(rhino.MeshType.Any), arr)) ok = true; } }
      else if (ty === T.Extrusion) ok = addMesh(g.getMesh(rhino.MeshType.Any), arr);
      return ok; };
    /* a block: copy the geometry of its definition and move it with the block's transform */
    function addBlock(ref, _, arr, depth) { if (depth > 6) return false; const def = idefs.findId(ref.parentIdefId); if (!def) return false;
      const ids = def.getObjectIds(); let ok = false;
      for (const id of ids) { const ob = objs.findId(id); if (!ob) continue; const g0 = ob.geometry(); const g = g0.duplicate ? g0.duplicate() : g0;
        if (g.objectType === rhino.ObjectType.InstanceReference) { const tmp = []; const sub = g; if (addBlock(sub, null, tmp, depth + 1)) { ok = true; applyX(ref.xform, tmp); for (const v of tmp) arr.push(v); } continue; }
        const tmp = []; if (geomMesh(g, tmp)) { applyX(ref.xform, tmp); for (const v of tmp) arr.push(v); ok = true; } }
      return ok; }
    function applyX(x, a) { const m = x.toFloatArray(true); for (let i = 0; i < a.length; i += 3) { const p = a[i], q = a[i + 1], r = a[i + 2];
      a[i] = m[0] * p + m[1] * q + m[2] * r + m[3]; a[i + 1] = m[4] * p + m[5] * q + m[6] * r + m[7]; a[i + 2] = m[8] * p + m[9] * q + m[10] * r + m[11]; } }
    span(0.25, 1, () => { for (let i = 0; i < objs.count; i++) {
      oi = i; pg(i / objs.count);
      const ro = objs.get(i), g = ro.geometry(), at = ro.attributes(), li = at.layerIndex;
      if (at.isInstanceDefinitionObject) continue;
      const tgt = L[li] || (L[li] = { name: 'שכבה ' + li, visible: true, objects: 0, arr: [] });
      const T = rhino.ObjectType, ty = g.objectType; let ok = false;
      if (ty === T.Mesh) ok = addMesh(g, tgt.arr);
      else if (ty === T.Brep) { const fs = g.faces(); for (let f = 0; f < fs.count; f++) { const m = fs.get(f).getMesh(rhino.MeshType.Any); if (addMesh(m, tgt.arr)) ok = true; } if (!ok) noMesh++; }
      else if (ty === T.Extrusion) { ok = addMesh(g.getMesh(rhino.MeshType.Any), tgt.arr); if (!ok) noMesh++; }
      else if (ty === T.InstanceReference) { try { ok = addBlock(g, g.xform.toFloatArray ? null : null, tgt.arr, 0); } catch (e) { ok = false; } if (!ok) blocks++; }
      else other++;
      if (ok) tgt.objects++;
    } }, 'read');
    const layers = L.filter((l) => l && l.arr.length).map((l) => layer(l.name, l.arr, { visible: l.visible, objects: l.objects }));
    const warnings = [];
    if (noMesh) warnings.push({ k: 'nomesh', n: noMesh });
    if (blocks) warnings.push({ k: 'blocks', n: blocks });
    if (!layers.length) { const e = new Error(noMesh ? 'nomesh' : blocks ? 'blocks' : 'empty'); e.n = noMesh; throw e; }
    return { layers, units, warnings, other };
  }

  /* ---------- units ---------- */
  function guessUnits(maxDim) { if (maxDim > 2000) return 'mm'; if (maxDim >= 2) return 'm'; return 'm'; }

  /* ---------- geometry ---------- */
  function concat(layers) { let n = 0; for (const l of layers) n += l.tris.length; const t = new Float32Array(n); let o = 0; for (const l of layers) { t.set(l.tris, o); o += l.tris.length; } return t; }
  function bbox(t) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const v = t[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
    return { mn, mx, size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] }; }
  function volume(t) { let v = 0; for (let i = 0; i < t.length; i += 9) { const ax = t[i], ay = t[i + 1], az = t[i + 2], bx = t[i + 3], by = t[i + 4], bz = t[i + 5], cx = t[i + 6], cy = t[i + 7], cz = t[i + 8];
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx); } return v / 6; }
  function normalOf(t, i) { const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2], vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); return l ? [nx / l, ny / l, nz / l, l / 2] : [0, 0, 0, 0]; }


  /* bodies: split each selected layer into separate closed pieces (connected by shared edges).
     Returns [{id, layer, layerName, name, tris(in file units), vol, n}] with the largest first;
     very small pieces and anything past 40 per layer are grouped as "שאר". */
  function bodies(model, sel) {
    const out = [];
    sel.forEach((li) => {
      const L = model.layers[li]; if (!L) return; const t = L.tris, nT = t.length / 9; if (!nT) return;
      const bb = bbox(t), diag = Math.hypot(...bb.size) || 1, tol = Math.max(diag * 1e-6, 1e-9), ids = weld(t, tol).ids;
      const par = new Int32Array(nT).map((_, i) => i), find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }, edge = new Map();
      for (let f = 0; f < nT; f++) { const a = ids[f * 3], b = ids[f * 3 + 1], c = ids[f * 3 + 2];
        for (const [p, q] of [[a, b], [b, c], [c, a]]) { if (p === q) continue; const k = p < q ? p * 4294967296 + q : q * 4294967296 + p, g = edge.get(k); if (g === undefined) edge.set(k, f); else { const r1 = find(g), r2 = find(f); if (r1 !== r2) par[r1] = r2; } } }
      const groups = new Map(); for (let f = 0; f < nT; f++) { const r = find(f); let g = groups.get(r); if (!g) groups.set(r, g = []); g.push(f); }
      const minArea = diag * diag * 1e-7, crumb = diag * 0.002;
      const pieces = [...groups.values()].map((fs) => { const a = new Float32Array(fs.length * 9); let area = 0; fs.forEach((f, j) => { a.set(t.subarray(f * 9, f * 9 + 9), j * 9); area += normalOf(t, f * 9)[3]; }); const b2 = bbox(a); return { tris: a, area, ext: Math.max(...b2.size), vol: Math.abs(volume(a)) || b2.size[0] * b2.size[1] * b2.size[2] * 1e-3 }; })
        .filter((x) => x.area > minArea && x.ext > crumb)   /* drop slivers and crumbs left by the export: no area, nothing to print */
        .sort((x, y) => y.vol - x.vol);
      if (!pieces.length) return;
      const total = pieces.reduce((s, x) => s + x.vol, 0) || 1, keep = [], rest = [];
      if (L.one) { const a = new Float32Array(pieces.reduce((s, x) => s + x.tris.length, 0)); let o = 0; pieces.forEach((x) => { a.set(x.tris, o); o += x.tris.length; }); out.push({ layer: li, layerName: L.name, name: L.name, tris: a, vol: total, n: 1 }); return; }
      pieces.forEach((x, i) => { (L.each || i < 40 && (x.vol / total > 0.002 || i < 12) ? keep : rest).push(x); });
      const one = keep.length === 1 && !rest.length;
      const base = L.name === 'המודל' ? 'גוש' : L.name;
      keep.forEach((x, i) => out.push({ layer: li, layerName: L.name, name: one ? L.name : base + ' ' + (i + 1), tris: x.tris, vol: x.vol, n: 1 }));
      if (rest.length) { const len = rest.reduce((s, x) => s + x.tris.length, 0), a = new Float32Array(len); let o = 0; rest.forEach((x) => { a.set(x.tris, o); o += x.tris.length; });
        out.push({ layer: li, layerName: L.name, name: (L.name === 'המודל' ? 'גושים קטנים' : L.name + ' · שאר') + ' (' + rest.length + ')', tris: a, vol: rest.reduce((s, x) => s + x.vol, 0), n: rest.length }); }
    });
    out.forEach((b, i) => { b.id = i; });
    return out;
  }
  /* topology: weld vertices, count open and non-manifold edges, shells, open loops */
  function topology(t, diag, lmap) {
    const nT = t.length / 9, tol = Math.max(diag * 1e-6, 1e-9), W = weld(t, tol), ids = W.ids, nv = W.n, pos = new Float32Array(nv * 3);
    for (let v = 0; v < nv; v++) { const i = W.first[v] * 3; pos[v * 3] = t[i]; pos[v * 3 + 1] = t[i + 1]; pos[v * 3 + 2] = t[i + 2]; }
    const edges = new Map(), dgn = new Uint8Array(nT); let degenerate = 0;
    for (let f = 0; f < nT; f++) { if (!(f & 4095)) pg(0.25 + 0.45 * f / nT); const a = ids[f * 3], b = ids[f * 3 + 1], c = ids[f * 3 + 2];
      if (a === b || b === c || a === c) { degenerate++; dgn[f] = 1; continue; }
      for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * 4294967296 + q : q * 4294967296 + p; const e = edges.get(k); if (e) e.push(f); else edges.set(k, [f]); } }
    const par = new Int32Array(nT).map((_, i) => i); const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const vpar = new Int32Array(nv).map((_, i) => i); const vfind = (x) => { while (vpar[x] !== x) { vpar[x] = vpar[vpar[x]]; x = vpar[x]; } return x; };
    let open = 0, nonMan = 0; const openSeg = [], openVerts = new Set();
    for (const [k, fs] of edges) { for (let i = 1; i < fs.length; i++) { const r1 = find(fs[0]), r2 = find(fs[i]); if (r1 !== r2) par[r1] = r2; }
      if (fs.length === 1) { open++; const p = Math.floor(k / 4294967296), q = k % 4294967296; openVerts.add(p); openVerts.add(q);
        const r1 = vfind(p), r2 = vfind(q); if (r1 !== r2) vpar[r1] = r2; if (openSeg.length < 60000) openSeg.push(pos[p * 3], pos[p * 3 + 1], pos[p * 3 + 2], pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]); }
      else if (fs.length > 2) nonMan++; }
    const shells = new Set(); for (let f = 0; f < nT; f++) if (!dgn[f]) shells.add(find(f));
    /* per layer: open edges, and flat pieces (all points in one plane = no thickness). shells with open edges or no thickness are kept out of the wall check */
    const layerOf = (f) => { if (!lmap) return 0; let lo = 0, hi = lmap.start.length - 1; while (lo < hi) { const md = (lo + hi + 1) >> 1; if (lmap.start[md] <= f) lo = md; else hi = md - 1; } return lmap.idx[lo]; };
    const by = {}, L = (li) => by[li] || (by[li] = { open: 0, flat: 0, shells: 0 }); const openShell = new Set();
    for (const [, fs] of edges) if (fs.length === 1) { openShell.add(find(fs[0])); L(layerOf(fs[0])).open++; }
    const pl = new Map(), ftol = Math.max(diag * 1e-7, 0.05);
    for (let f = 0; f < nT; f++) { if (dgn[f]) continue; const r = find(f); let P = pl.get(r); const i = f * 9;
      if (!P) { const n = normalOf(t, i); if (!n[3]) continue; const len = Math.hypot(n[0], n[1], n[2]) || 1; P = { n: [n[0] / len, n[1] / len, n[2] / len], d: 0, flat: true, f }; P.d = P.n[0] * t[i] + P.n[1] * t[i + 1] + P.n[2] * t[i + 2]; pl.set(r, P); }
      if (!P.flat) continue; for (let k = 0; k < 9; k += 3) if (Math.abs(P.n[0] * t[i + k] + P.n[1] * t[i + k + 1] + P.n[2] * t[i + k + 2] - P.d) > ftol) { P.flat = false; break; } }
    const flatShell = new Set(); let flat = 0; pl.forEach((P, r) => { L(layerOf(P.f)).shells++; if (P.flat) { flatShell.add(r); flat++; L(layerOf(P.f)).flat++; } });
    const solid = new Uint8Array(nT); for (let f = 0; f < nT; f++) { const r = find(f); solid[f] = !openShell.has(r) && !flatShell.has(r) ? 1 : 0; }
    const loops = new Map(); for (const v of openVerts) { const r = vfind(v); if (!loops.has(r)) loops.set(r, v); }
    const holes = [...loops.values()].map((v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
    return { open, nonMan, degenerate, shells: shells.size, holes, openSeg: new Float32Array(openSeg), byLayer: by, flat, solid };
  }

  /* thin walls: cast rays inward from sampled triangles and measure the distance to the opposite surface */
  function thickness(t, bb, maxSamples, every, lim, skip) {
    const nT = t.length / 9; if (!nT) return []; const LIM = lim || Infinity, sz = bb.size.map((v) => v || 1e-6);
    /* per triangle: unit normal, area, and the two edges, so a ray test is only arithmetic */
    const NX = new Float64Array(nT), NY = new Float64Array(nT), NZ = new Float64Array(nT), AR = new Float64Array(nT);
    for (let f = 0; f < nT; f++) { const n = normalOf(t, f * 9); NX[f] = n[0]; NY[f] = n[1]; NZ[f] = n[2]; AR[f] = n[3]; }
    /* a tree of boxes over the triangles (split at the middle of the longest side), so a ray meets only what is near it, also when a detailed building stands on a large site */
    const ord = new Int32Array(nT), CX = [new Float32Array(nT), new Float32Array(nT), new Float32Array(nT)]; for (let f = 0; f < nT; f++) { ord[f] = f; const i = f * 9; for (let k = 0; k < 3; k++) CX[k][f] = (t[i + k] + t[i + 3 + k] + t[i + 6 + k]) / 3; }
    const cap = Math.max(1, Math.ceil(nT / 2) * 2 + 1), BX = new Float64Array(cap * 6), LO = new Int32Array(cap), HI = new Int32Array(cap), KID = new Int32Array(cap), pad = Math.hypot(...sz) * 1e-9; let nn = 1; LO[0] = 0; HI[0] = nT;
    for (let b = 0; b < nn; b++) { const lo = LO[b], hi = HI[b], q = b * 6; let c0 = Infinity, c1 = Infinity, c2 = Infinity, d0 = -Infinity, d1 = -Infinity, d2 = -Infinity, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let e = lo; e < hi; e++) { const f = ord[e], i = f * 9; for (let v = i; v < i + 9; v += 3) { const x = t[v], y = t[v + 1], z = t[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        const a = CX[0][f], g = CX[1][f], h = CX[2][f]; if (a < c0) c0 = a; if (a > d0) d0 = a; if (g < c1) c1 = g; if (g > d1) d1 = g; if (h < c2) c2 = h; if (h > d2) d2 = h; }
      BX[q] = x0 - pad; BX[q + 1] = y0 - pad; BX[q + 2] = z0 - pad; BX[q + 3] = x1 + pad; BX[q + 4] = y1 + pad; BX[q + 5] = z1 + pad; if (hi - lo <= 4) continue;
      const w0 = d0 - c0, w1 = d1 - c1, w2 = d2 - c2, k = w0 >= w1 && w0 >= w2 ? 0 : w1 >= w2 ? 1 : 2, C = CX[k], cut = k === 0 ? (c0 + d0) / 2 : k === 1 ? (c1 + d1) / 2 : (c2 + d2) / 2; let a = lo, z = hi - 1;
      while (a <= z) { if (C[ord[a]] < cut) a++; else { const x = ord[a]; ord[a] = ord[z]; ord[z] = x; z--; } } if (a <= lo + 1 && hi - lo > 8 || a >= hi - 1 && hi - lo > 8 || a <= lo || a >= hi) a = (lo + hi) >> 1;
      if (nn + 2 > cap) continue; KID[b] = nn; LO[nn] = lo; HI[nn] = a; LO[nn + 1] = a; HI[nn + 1] = hi; nn += 2; }
    const HR = [], HE = [], stk = new Int32Array(256); let bestR = 0, bestF = -1, sum = 0;
    /* all = false: nearest face, up to `far`. all = true: every crossing, entering -1 and leaving +1 */
    const cast = (ox, oy, oz, dx, dy, dz, skip, all, far) => {
      bestR = Infinity; bestF = -1; sum = 0; HR.length = 0; HE.length = 0; const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz, lim2 = all ? Infinity : far; let sp = 0; stk[sp++] = 0;
      while (sp) { const b = stk[--sp], q = b * 6; let a0 = 0, a1 = bestR < lim2 && !all ? bestR : lim2, m, M;
        if (dx) { m = (BX[q] - ox) * ix; M = (BX[q + 3] - ox) * ix; if (m > M) { const w = m; m = M; M = w; } if (m > a0) a0 = m; if (M < a1) a1 = M; } else if (ox < BX[q] || ox > BX[q + 3]) continue;
        if (dy) { m = (BX[q + 1] - oy) * iy; M = (BX[q + 4] - oy) * iy; if (m > M) { const w = m; m = M; M = w; } if (m > a0) a0 = m; if (M < a1) a1 = M; } else if (oy < BX[q + 1] || oy > BX[q + 4]) continue;
        if (dz) { m = (BX[q + 2] - oz) * iz; M = (BX[q + 5] - oz) * iz; if (m > M) { const w = m; m = M; M = w; } if (m > a0) a0 = m; if (M < a1) a1 = M; } else if (oz < BX[q + 2] || oz > BX[q + 5]) continue;
        if (a0 > a1) continue; if (KID[b] && sp < 254) { stk[sp++] = KID[b]; stk[sp++] = KID[b] + 1; continue; }
        for (let e = LO[b], e1 = HI[b]; e < e1; e++) { const f = ord[e]; if (f === skip) continue; const i = f * 9;
          const p0 = t[i], p1 = t[i + 1], p2 = t[i + 2], e1x = t[i + 3] - p0, e1y = t[i + 4] - p1, e1z = t[i + 5] - p2, e2x = t[i + 6] - p0, e2y = t[i + 7] - p1, e2z = t[i + 8] - p2;
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
          const inv = 1 / det, wx = ox - p0, wy = oy - p1, wz = oz - p2, u = (wx * px + wy * py + wz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = wy * e1z - wz * e1y, qy = wz * e1x - wx * e1z, qz = wx * e1y - wy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const r = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (all) { if (r > 0 && isFinite(r)) { const h = NX[f] * dx + NY[f] * dy + NZ[f] * dz; if (Math.abs(h) < 1e-6) continue; const g = h > 0 ? 1 : -1; HR.push(r); HE.push(g); sum += g; } }
          else if (r > 1e-9 && r < bestR && r <= far) { bestR = r; bestF = f; } } } };
    /* bodies that touch or overlap print as one: walk the whole ray, counting how many bodies we are inside of.
       gives the real thickness of the printed solid at a surface point; -1 = the point is hidden inside another body */
    const eps = Math.max(1e-4, Math.hypot(...bb.size) * 2e-7);
    const solidAt = (x, y, z, nx, ny, nz, d0) => { cast(x + nx * eps, y + ny * eps, z + nz * eps, nx, ny, nz, -1, true); if (sum > 0) return -1; cast(x - nx * eps, y - ny * eps, z - nz * eps, -nx, -ny, -nz, -1, true); let dep = sum; if (dep < 1) return d0;
      const I = HR.map((_, k) => k).sort((a, b) => HR[a] - HR[b]); for (let i = 0; i < I.length; i++) { let j = i, e = 0; while (j < I.length && HR[I[j]] - HR[I[i]] <= eps * 2) e += HE[I[j++]]; dep -= e; i = j - 1; if (dep <= 0) return HR[I[i]] + eps; } return d0; };
    // sample triangles weighted by area
    const areas = new Float64Array(nT); let tot = 0; for (let f = 0; f < nT; f++) { tot += AR[f]; areas[f] = tot; }
    const out = [], n = Math.min(maxSamples || 2500, Math.max(600, nT * 2)); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const per = nT > 60000 ? 1 : 3, ev = every ? nT * per : 0; /* every: also points on each triangle, so no small face is missed */
    for (let s = -ev; s < n; s++) {
      if (!(s & 255)) pg(0.15 + 0.85 * (s + ev) / (n + ev));
      const r = rnd() * tot; let lo = 0, hi = nT - 1; if (s >= 0) while (lo < hi) { const md = (lo + hi) >> 1; if (areas[md] < r) lo = md + 1; else hi = md; } else lo = Math.floor((s + ev) / per);
      const f = lo, i = f * 9; if (!AR[f] || skip && skip[f]) continue; const nx = NX[f], ny = NY[f], nz = NZ[f];
      let u = rnd(), w = rnd(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
      const x = t[i] + u * (t[i + 3] - t[i]) + w * (t[i + 6] - t[i]), y = t[i + 1] + u * (t[i + 4] - t[i + 1]) + w * (t[i + 7] - t[i + 1]), z = t[i + 2] + u * (t[i + 5] - t[i + 2]) + w * (t[i + 8] - t[i + 2]);
      cast(x, y, z, -nx, -ny, -nz, f, false, LIM); let real = bestR; const hitF = bestF;
      if (bestF < 0) { if (LIM === Infinity) continue; real = LIM; } /* nothing within the limit: thick enough */
      else { if (-(NX[bestF] * nx + NY[bestF] * ny + NZ[bestF] * nz) < 0.3) continue; // must exit through the far side
        if (real < LIM) { real = solidAt(x, y, z, nx, ny, nz, real); if (real < 0) continue; } }
      out.push({ d: real, p: [x, y, z], f, z: nz, h: hitF }); }
    if (!every) out.area = tot * out.length / n; /* outer surface that will really print */
    return out;
  }
  /* which faces can be seen from outside. a texture is carved only there, so the detail goes where it shows and not inside walls or under slabs.
     t: all the triangles of the print, parts: [first triangle, count] to test. returns 1/0 for every tested triangle, part after part */
  function seen(t, parts) {
    const nT = t.length / 9, ord = new Int32Array(nT), C = [0, 1, 2].map((k) => { const a = new Float32Array(nT); for (let f = 0; f < nT; f++) a[f] = (t[f * 9 + k] + t[f * 9 + 3 + k] + t[f * 9 + 6 + k]) / 3; return a; }); for (let f = 0; f < nT; f++) ord[f] = f;
    const cap = Math.max(1, Math.ceil(nT / 2) * 2 + 1), BX = new Float64Array(cap * 6), LO = new Int32Array(cap), HI = new Int32Array(cap), KID = new Int32Array(cap); let nn = 1; HI[0] = nT; const bb = bbox(t), pad = Math.hypot(...bb.size) * 1e-9;
    for (let b = 0; b < nn; b++) { const lo = LO[b], hi = HI[b], m = [1e30, 1e30, 1e30], M = [-1e30, -1e30, -1e30], c = [1e30, 1e30, 1e30], d = [-1e30, -1e30, -1e30]; for (let e = lo; e < hi; e++) { const f = ord[e]; for (let v = f * 9, i = 0; i < 9; i++) { const k = i % 3, x = t[v + i]; if (x < m[k]) m[k] = x; if (x > M[k]) M[k] = x; } for (let k = 0; k < 3; k++) { const x = C[k][f]; if (x < c[k]) c[k] = x; if (x > d[k]) d[k] = x; } }
      for (let k = 0; k < 3; k++) { BX[b * 6 + k] = m[k] - pad; BX[b * 6 + 3 + k] = M[k] + pad; } if (hi - lo <= 4 || nn + 2 > cap) continue; const w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], k = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2, cut = (c[k] + d[k]) / 2; let a = lo, z = hi - 1; while (a <= z) { if (C[k][ord[a]] < cut) a++; else { const x = ord[a]; ord[a] = ord[z]; ord[z] = x; z--; } } if (a <= lo || a >= hi) a = (lo + hi) >> 1; KID[b] = nn; LO[nn] = lo; HI[nn] = a; LO[nn + 1] = a; HI[nn + 1] = hi; nn += 2; }
    const stk = new Int32Array(256), hit = (ox, oy, oz, dx, dy, dz, skip) => { const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0; stk[sp++] = 0; while (sp) { const b = stk[--sp], q = b * 6, x0 = (BX[q] - ox) * ix, x1 = (BX[q + 3] - ox) * ix, y0 = (BX[q + 1] - oy) * iy, y1 = (BX[q + 4] - oy) * iy, z0 = (BX[q + 2] - oz) * iz, z1 = (BX[q + 5] - oz) * iz, a = Math.max(0, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), c = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (a > c) continue; if (KID[b] && sp < 254) { stk[sp++] = KID[b]; stk[sp++] = KID[b] + 1; continue; }
      for (let e = LO[b]; e < HI[b]; e++) { const f = ord[e]; if (f === skip) continue; const i = f * 9, ax = t[i + 3] - t[i], ay = t[i + 4] - t[i + 1], az = t[i + 5] - t[i + 2], bx = t[i + 6] - t[i], by = t[i + 7] - t[i + 1], bz = t[i + 8] - t[i + 2], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-14) continue; const v = 1 / det, wx = ox - t[i], wy = oy - t[i + 1], wz = oz - t[i + 2], u = (wx * px + wy * py + wz * pz) * v; if (u < 0 || u > 1) continue; const qx = wy * az - wz * ay, qy = wz * ax - wx * az, qz = wx * ay - wy * ax, r = (dx * qx + dy * qy + dz * qz) * v; if (r < 0 || u + r > 1) continue; if ((bx * qx + by * qy + bz * qz) * v > 1e-9) return true; } } return false; };
    const eps = Math.hypot(...bb.size) * 2e-7, step = Math.hypot(...bb.size) / 60, out = new Uint8Array(parts.reduce((s, p) => s + p[1], 0)); let o = 0; let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    parts.forEach(([a, n]) => { /* a body that was drawn inside out: its real outside is the other way */ let vol = 0; for (let f = a; f < a + n; f++) { const i = f * 9, g = a * 9, x = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((j) => t[i + j] - t[g + j % 3]); vol += x[0] * (x[4] * x[8] - x[5] * x[7]) - x[1] * (x[3] * x[8] - x[5] * x[6]) + x[2] * (x[3] * x[7] - x[4] * x[6]); } const sg = vol < 0 ? -1 : 1;
      for (let f = a; f < a + n; f++, o++) { const i = f * 9, N = normalOf(t, i); if (!N[3]) continue; const nx = N[0] * sg, ny = N[1] * sg, nz = N[2] * sg, l = Math.hypot(nx, ny), ux = l > 0.1 ? -ny / l : 1, uy = l > 0.1 ? nx / l : 0, vx = -nz * uy, vy = nz * ux, vz = nx * uy - ny * ux, pts = Math.min(12, 2 + Math.floor(N[3] / (step * step))); let free = 0, all = 0;
      for (let p = 0; p < pts && !out[o]; p++) { let u = p ? rnd() : 0.33, w = p ? rnd() : 0.33; if (u + w > 1) { u = 1 - u; w = 1 - w; } const x = t[i] + u * (t[i + 3] - t[i]) + w * (t[i + 6] - t[i]) + nx * eps, y = t[i + 1] + u * (t[i + 4] - t[i + 1]) + w * (t[i + 7] - t[i + 1]) + ny * eps, z = t[i + 2] + u * (t[i + 5] - t[i + 2]) + w * (t[i + 8] - t[i + 2]) + nz * eps;
        for (let k = 0; k < 9; k++) { const c = k ? 0.55 : 1, s = k ? 0.835 : 0, h = k * Math.PI / 4 + 0.2, cu = Math.cos(h) * s, cv = Math.sin(h) * s; all++; if (!hit(x, y, z, nx * c + ux * cu + vx * cv, ny * c + uy * cu + vy * cv, nz * c + vz * cv, f)) free++; } if (free >= 3) out[o] = 1; } } }); return out; }
  /* weld corners that are within one tolerance step: a number for every corner. n = how many different points */
  function weld(t, tol, tag) {
    const n = t.length / 3, ids = new Int32Array(n), cap = 1 << Math.ceil(Math.log2(n * 2 + 16)), mask = cap - 1, slot = new Int32Array(cap).fill(-1), first = new Int32Array(n); let nv = 0, h = 0;
    const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), G = tag ? new Int32Array(n) : null;
    const look = (x, y, z, g) => { h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791) ^ Math.imul(g, 2654435761 | 0); h = Math.imul(h ^ (h >>> 15), 0x5bd1e995); h = (h ^ (h >>> 13)) & mask; let v; while ((v = slot[h]) >= 0 && (X[v] !== x || Y[v] !== y || Z[v] !== z || (tag && G[v] !== g))) h = (h + 1) & mask; return v; };
    for (let i = 0; i < n; i++) { const ax = t[i * 3] / tol, ay = t[i * 3 + 1] / tol, az = t[i * 3 + 2] / tol, x = Math.round(ax), y = Math.round(ay), z = Math.round(az), g = tag ? tag((i / 3) | 0) : 0; let v = look(x, y, z, g);
      if (v < 0) { const hh = h; /* the same corner can fall on the two sides of a step. a neighbour that is really close is the same point */
        const dx = ax - x, dy = ay - y, dz = az - z, sx = Math.abs(dx) > 0.3 ? Math.sign(dx) : 0, sy = Math.abs(dy) > 0.3 ? Math.sign(dy) : 0, sz = Math.abs(dz) > 0.3 ? Math.sign(dz) : 0;
        if (sx || sy || sz) for (let m = 1; m < 8 && v < 0; m++) { if ((m & 1 && !sx) || (m & 2 && !sy) || (m & 4 && !sz)) continue; const w = look(x + (m & 1 ? sx : 0), y + (m & 2 ? sy : 0), z + (m & 4 ? sz : 0), g); if (w < 0) continue; const o = first[w] * 3; if (Math.abs(t[o] / tol - ax) < 0.4 && Math.abs(t[o + 1] / tol - ay) < 0.4 && Math.abs(t[o + 2] / tol - az) < 0.4) v = w; }
        if (v < 0) { v = nv++; slot[hh] = v; X[v] = x; Y[v] = y; Z[v] = z; if (tag) G[v] = g; first[v] = i; } } ids[i] = v; }
    return { ids, n: nv, first }; }
  /* a list of triangles -> points and indices for a print file, in which every edge belongs to exactly two faces.
     two volumes that only touch along a line (common in Rhino) share an edge between four faces, and the slicer reports it as an error. here each volume gets its own points there, nothing moves.
     xyz = k * corner + off, in steps of 0.0001 mm */
  function solidMesh(t, k, off) {
    const nC = t.length / 3, p = new Float64Array(t.length); for (let i = 0; i < t.length; i++) p[i] = Math.round((t[i] * k + off[i % 3]) * 1e4) / 1e4;
    const W = weld(p, 1e-4), id = W.ids, F = [];
    /* a model drawn far from the origin has coarser numbers, so the same corner can come out in two places a hair apart. those are one point */
    let big = 0; for (let i = 0; i < t.length; i++) { const v = Math.abs(t[i]); if (v > big) big = v; } const eps = big * k * 1.2e-7 * 3; if (eps > 1e-4) { const S = eps * 4, cell = new Map(), to = new Int32Array(W.n); const key = (x, y, z) => x + ',' + y + ',' + z;
      for (let v = 0; v < W.n; v++) { const o = W.first[v] * 3, x = p[o], y = p[o + 1], z = p[o + 2], r = [x, y, z].map((q) => [Math.floor((q - eps) / S), Math.floor((q + eps) / S)]); let hit = -1; for (let a = r[0][0]; a <= r[0][1] && hit < 0; a++) for (let b = r[1][0]; b <= r[1][1] && hit < 0; b++) for (let c = r[2][0]; c <= r[2][1] && hit < 0; c++) { const L = cell.get(key(a, b, c)); if (L) for (const w of L) { const q = W.first[w] * 3; if (Math.abs(p[q] - x) <= eps && Math.abs(p[q + 1] - y) <= eps && Math.abs(p[q + 2] - z) <= eps) { hit = w; break; } } }
        if (hit >= 0) { to[v] = hit; continue; } to[v] = v; const h = key(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S)), L = cell.get(h); if (L) L.push(v); else cell.set(h, [v]); }
      for (let i = 0; i < nC; i++) id[i] = to[id[i]]; } for (let i = 0; i < nC; i += 3) if (id[i] !== id[i + 1] && id[i + 1] !== id[i + 2] && id[i] !== id[i + 2]) F.push(i);
    const n = F.length * 3, cap = 1 << Math.ceil(Math.log2(n * 2 + 16)), mask = cap - 1, head = new Int32Array(cap).fill(-1), next = new Int32Array(n);
    const a0 = new Int32Array(n), b0 = new Int32Array(n); for (let e = 0; e < n; e++) { const f = F[(e / 3) | 0], j = e % 3; a0[e] = id[f + j]; b0[e] = id[f + (j + 1) % 3]; const lo = Math.min(a0[e], b0[e]), hi = Math.max(a0[e], b0[e]); let h = Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663); h = Math.imul(h ^ (h >>> 15), 0x5bd1e995); h = (h ^ (h >>> 13)) & mask; next[e] = head[h]; head[h] = e; }
    const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i; const find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, nx = (e) => (e % 3 === 2 ? e - 2 : e + 1);
    /* two faces are joined along an edge: their corners at both ends are the same point */
    const mate = new Int32Array(n).fill(-1); let bent = false; const join = (e, g) => { const same = a0[e] === a0[g]; mate[e] = g; mate[g] = e; if (same) bent = true; par[find(e)] = find(same ? g : nx(g)); par[find(nx(e))] = find(same ? nx(g) : g); };
    const P = (v) => { const i = W.first[v] * 3; return [p[i], p[i + 1], p[i + 2]]; }; let split = 0; const L = [], twin = [];
    for (let h = 0; h < cap; h++) for (let e = head[h]; e >= 0; e = next[e]) { const lo = Math.min(a0[e], b0[e]), hi = Math.max(a0[e], b0[e]); L.length = 0; let first = true; for (let g = head[h]; g >= 0; g = next[g]) if (Math.min(a0[g], b0[g]) === lo && Math.max(a0[g], b0[g]) === hi) { if (g === e && L.length) { first = false; break; } L.push(g); } if (!first || L.length < 2) continue;
      if (L.length === 2) { join(L[0], L[1]); continue; } split++;
      /* around the edge: from every face, the next one on its inner side closes the same volume */
      const u = P(lo), w = P(hi), d = [w[0] - u[0], w[1] - u[1], w[2] - u[2]], dl = Math.hypot(d[0], d[1], d[2]) || 1; for (let c = 0; c < 3; c++) d[c] /= dl; let X = null, Y = null; const R = L.map((g) => { const q = P(id[F[(g / 3) | 0] + (g % 3 + 2) % 3]), v = [q[0] - u[0], q[1] - u[1], q[2] - u[2]], s = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; for (let c = 0; c < 3; c++) v[c] -= s * d[c]; if (!X) { const l = Math.hypot(v[0], v[1], v[2]) || 1; X = [v[0] / l, v[1] / l, v[2] / l]; Y = [d[1] * X[2] - d[2] * X[1], d[2] * X[0] - d[0] * X[2], d[0] * X[1] - d[1] * X[0]]; } return { g, fw: a0[g] === lo, an: Math.atan2(v[0] * Y[0] + v[1] * Y[1] + v[2] * Y[2], v[0] * X[0] + v[1] * X[1] + v[2] * X[2]), used: false }; });
      R.filter((r) => r.fw).forEach((r) => { let best = null, bd = Infinity; R.forEach((q) => { if (q.fw || q.used) return; let x = r.an - q.an; while (x < 1e-7) x += 2 * Math.PI; if (x < bd) { bd = x; best = q; } }); if (best) { best.used = r.used = true; join(r.g, best.g); twin.push([r.g, best.g]); } }); const rest = R.filter((r) => !r.used).sort((x, y) => x.an - y.an); for (let i = 0; i + 1 < rest.length; i += 2) { join(rest[i].g, rest[i + 1].g); twin.push([rest[i].g, rest[i + 1].g]); } }
    const num = new Int32Array(n).fill(-1), pts = [], idx = new Int32Array(n); let c = 0; for (let e = 0; e < n; e++) { const r = find(e); if (num[r] < 0) { num[r] = c++; pts.push(W.first[a0[e]] * 3); } idx[e] = num[r]; }
    /* faces that look the wrong way next to their neighbours are turned, the smaller part of a body follows the larger one */
    const flip = new Uint8Array(n / 3); if (bent) { const seen = new Uint8Array(n / 3); for (let s0 = 0; s0 < n / 3; s0++) { if (seen[s0]) continue; const L = [s0]; seen[s0] = 1; let f = 0; for (let q = 0; q < L.length; q++) for (let j = 0; j < 3; j++) { const e = L[q] * 3 + j, g = mate[e]; if (g < 0) continue; const o = (g / 3) | 0; if (seen[o]) continue; seen[o] = 1; flip[o] = flip[L[q]] ^ (a0[e] === a0[g] ? 1 : 0); f += flip[o]; L.push(o); } if (f > L.length / 2) L.forEach((q) => { flip[q] ^= 1; }); } }
    /* two volumes that are still tied at both ends of the shared edge: the second one gets a point of its own in the middle of that edge */
    const seen = new Set(), used = new Set(), more = [], mid = []; twin.forEach(([e, g]) => { const a = idx[e], b = idx[nx(e)], key = Math.min(a, b) * 67108864 + Math.max(a, b); if (!seen.has(key)) { seen.add(key); return; } const te = (e / 3) | 0, tg = (g / 3) | 0; if (used.has(te) || used.has(tg)) return; used.add(te); used.add(tg); const m = c + mid.length; mid.push([pts[a], pts[b]]); [e, g].forEach((h) => { const q = nx(h), o = nx(q); if (flip[(h / 3) | 0]) more.push(m, idx[o], idx[q]); else more.push(m, idx[q], idx[o]); idx[q] = m; }); });
    if (bent) { for (let i = 0; i < flip.length; i++) if (flip[i]) { const w = idx[i * 3 + 1]; idx[i * 3 + 1] = idx[i * 3 + 2]; idx[i * 3 + 2] = w; } } /* a body drawn inside out */ const back = (P, I) => { let v = 0; for (let i = 0; i < I.length; i += 3) { const a = pts[I[i]], b = pts[I[i + 1]], q = pts[I[i + 2]]; v += (P[a] - off[0]) * ((P[b + 1] - off[1]) * (P[q + 2] - off[2]) - (P[b + 2] - off[2]) * (P[q + 1] - off[1])) - (P[a + 1] - off[1]) * ((P[b] - off[0]) * (P[q + 2] - off[2]) - (P[b + 2] - off[2]) * (P[q] - off[0])) + (P[a + 2] - off[2]) * ((P[b] - off[0]) * (P[q + 1] - off[1]) - (P[b + 1] - off[1]) * (P[q] - off[0])); } if (v < 0) for (let i = 0; i < I.length; i += 3) { const w = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = w; } return I; };
    if (!mid.length) return { p, pts, idx: back(p, idx), split }; const P2 = new Float64Array(p.length + mid.length * 3); P2.set(p); mid.forEach(([a, b], i) => { for (let x = 0; x < 3; x++) P2[p.length + i * 3 + x] = (p[a + x] + p[b + x]) / 2; pts.push(p.length + i * 3); }); const I2 = new Int32Array(idx.length + more.length); I2.set(idx); I2.set(more, idx.length);
    return { p: P2, pts, idx: back(P2, I2), split }; }
  function rayTri(o, d, t, i) {
    const e1 = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]], e2 = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-14) return -1; const inv = 1 / det, s = [o[0] - t[i], o[1] - t[i + 1], o[2] - t[i + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv; if (u < 0 || u > 1) return -1;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv; if (v < 0 || u + v > 1) return -1;
    return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv; }


  /* print boundary: keep the triangles whose centre (top view) is inside the polygon. pts in model units */
  function inPoly(x, y, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  /* cut the model along the boundary (seen from above): triangles inside stay, triangles on the line are cut, the rest go.
     the boundary is split into triangles (ear clipping) so a concave outline is cut exactly too */
  function earClip(P) { let pts = P.map((p) => [p[0], p[1]]); let A = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; A += a[0] * b[1] - b[0] * a[1]; } if (A < 0) pts = pts.reverse();
    const idx = pts.map((_, i) => i), out = []; let guard = 0;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const inTri = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
    while (idx.length > 3 && guard++ < 10000) { let cut = false;
      for (let k = 0; k < idx.length; k++) { const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length], a = pts[i0], b = pts[i1], c = pts[i2];
        if (cross(a, b, c) <= 0) continue; if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && inTri(pts[j], a, b, c))) continue;
        out.push([a, b, c]); idx.splice(k, 1); cut = true; break; }
      if (!cut) break; }
    if (idx.length === 3) out.push(idx.map((i) => pts[i])); return out; }
  function crop(model, pts, o) {
    o = o || {}; const f = UNIT_MM[model.units] || 1, sc = o.scale || 200, D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    /* the boundary, counter-clockwise, without repeated points. it is pulled in by a hair, so a wall that lies exactly on the line is cut cleanly and not left half in and half out */
    let P = pts.map((p) => [+p[0], +p[1]]).filter((p, i, L) => D2(p, L[(i + 1) % L.length]) > 0); let ar = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; ar += a[0] * b[1] - b[0] * a[1]; }); if (ar < 0) P.reverse();
    const nP = P.length, big = Math.max(...P.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])))), x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])), dg = Math.hypot(x1 - x0, y1 - y0) || 1, hair = Math.max(dg * 6.3e-5, big * 6.3e-6);
    const nrm = P.map((a, i) => { const b = P[(i + 1) % nP], l = D2(a, b); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    P = P.map((p, i) => { const a = nrm[(i + nP - 1) % nP], b = nrm[i], k = hair / Math.max(0.2, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
    const side = (a, b, p) => { const sw = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), u = sw ? b : a, v = sw ? a : b, d = (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]); return sw ? -d : d; };
    const convex = P.every((a, i) => side(a, P[(i + 1) % nP], P[(i + 2) % nP]) >= 0), box = (c) => ({ c, x0: Math.min(...c.map((p) => p[0])), x1: Math.max(...c.map((p) => p[0])), y0: Math.min(...c.map((p) => p[1])), y1: Math.max(...c.map((p) => p[1])) });
    const pieces = (convex ? [P] : earClip(P)).map(box), A = box(P), g = Math.pow(2, Math.round(Math.log2(Math.max(dg, big) * 1.2e-7))), q1 = (v) => Math.fround(Math.round(v / g) * g);
    /* every cut point is worked out from the same two corners in the same order, so two triangles that share an edge get exactly the same point */
    const mix = (p, q, sp, sq) => { const sw = p[0] > q[0] || (p[0] === q[0] && (p[1] > q[1] || (p[1] === q[1] && p[2] > q[2]))); if (sw) { let w = p; p = q; q = w; w = sp; sp = sq; sq = w; } const t = sp / (sp - sq); const r = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; r.n = true; return r; };
    const clip = (T, C) => { let poly = T; for (let e = 0; e < C.length && poly.length; e++) { const a = C[e], b = C[(e + 1) % C.length], S = poly.map((p) => side(a, b, p)), out = []; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; if (S[i] >= 0) out.push(poly[i]); if ((S[i] >= 0) !== (S[j] >= 0)) out.push(mix(poly[i], poly[j], S[i], S[j])); } poly = out; } return poly; };
    const inC = (p, C) => { for (let e = 0; e < C.length; e++) if (side(C[e], C[(e + 1) % C.length], p) < 0) return false; return true; };
    const len = P.map((a, i) => D2(a, P[(i + 1) % nP])), dir = P.map((a, i) => { const b = P[(i + 1) % nP]; return [(b[0] - a[0]) / len[i], (b[1] - a[1]) / len[i]]; }), off = []; len.reduce((s, l, i) => (off[i] = s, s + l), 0); const tl = g * 6;
    /* where a point sits on side k: along it, or null if it is not on it */
    const on = (p, k) => { const a = P[k], u = dir[k], x = p[0] - a[0], y = p[1] - a[1], s = x * u[0] + y * u[1]; if (Math.abs(x * u[1] - y * u[0]) > tl || s < -tl || s > len[k] + tl) return null; return s <= tl ? 0 : s >= len[k] - tl ? len[k] : s; };
    const upArea = (t) => { let S = 0; for (let i = 0; i < t.length; i += 9) { const z = (t[i + 3] - t[i]) * (t[i + 7] - t[i + 1]) - (t[i + 4] - t[i + 1]) * (t[i + 6] - t[i]); if (z > 0) S += z; } return S; };
    const cut = [], stat = { caps: 0, walls: 0, left: 0 };
    const layers = model.layers.map((l, li) => { const t = l.tris, out = [], ed = [];
      for (let i = 0; i < t.length; i += 9) {
        const tx0 = Math.min(t[i], t[i + 3], t[i + 6]), tx1 = Math.max(t[i], t[i + 3], t[i + 6]), ty0 = Math.min(t[i + 1], t[i + 4], t[i + 7]), ty1 = Math.max(t[i + 1], t[i + 4], t[i + 7]); if (tx1 < A.x0 || tx0 > A.x1 || ty1 < A.y0 || ty0 > A.y1) continue;
        const T = [[t[i], t[i + 1], t[i + 2]], [t[i + 3], t[i + 4], t[i + 5]], [t[i + 6], t[i + 7], t[i + 8]]];
        if (pieces.some((pc) => tx0 >= pc.x0 && tx1 <= pc.x1 && ty0 >= pc.y0 && ty1 <= pc.y1 && T.every((p) => inC(p, pc.c)))) { for (let k = 0; k < 9; k++) out.push(t[i + k]); continue; }
        for (const pc of pieces) { if (tx1 < pc.x0 || tx0 > pc.x1 || ty1 < pc.y0 || ty0 > pc.y1) continue;
          const q = clip(T, pc.c).map((p) => (p.n ? [q1(p[0]), q1(p[1]), q1(p[2])] : p)).filter((p, j, L) => { const r = L[(j + 1) % L.length]; return p[0] !== r[0] || p[1] !== r[1] || p[2] !== r[2]; }); if (q.length < 3) continue;
          for (let k = 1; k + 1 < q.length; k++) out.push(...q[0], ...q[k], ...q[k + 1]);
          for (let j = 0; j < q.length; j++) { const a = q[j], b = q[(j + 1) % q.length]; for (let k = 0; k < nP; k++) { const sa = on(a, k); if (sa === null) continue; const sb = on(b, k); if (sb === null) continue; /* the lid runs the other way */ ed.push({ k, a: b, b: a, sa: sb, sb: sa, w: 0 }); break; } } } }
      const capped = ed.length ? caps(ed, li, out) : true, tris = new Float32Array(out), nl = Object.assign({}, l, { tris, count: tris.length / 9 });
      if (tris.length === t.length) nl.vol = l.vol; else if (capped && ed.length) nl.vol = Math.abs(volume(tris)); else { const A0 = upArea(t); nl.vol = A0 > 0 ? (l.vol || 0) * Math.min(1, upArea(tris) / A0) : 0; } return nl; });
    /* lids on the cut: the section of every body on every side of the boundary */
    function caps(ed, li, out) { const key = (p) => p[0] + ',' + p[1] + ',' + p[2]; let whole = true; const perSide = P.map(() => []); { const M = new Map(); ed.forEach((e) => { e.ka = key(e.a); e.kb = key(e.b); const r = e.k + '|' + e.kb + '|' + e.ka, L = M.get(r); if (L && L.length) { L.pop().dead = true; e.dead = true; return; } const m = e.k + '|' + e.ka + '|' + e.kb; if (M.has(m)) M.get(m).push(e); else M.set(m, [e]); }); ed.forEach((e) => { if (e.dead) return; perSide[e.k].push(e); if (!o.sel || o.sel.includes(li)) { e.li = li; cut.push(e); } }); }
      /* the section of a closed body is a closed line around the boundary. small cracks in the file are joined first, and a line that stays open belongs to a surface, which has no inside to close */
      const J = new Map(), up = (x) => { while (x.up !== x) x = x.up = x.up.up; return x; }, jt = (id, p, k, s) => { let x = J.get(id); if (!x) { J.set(id, x = { id, p, n: 0, at: new Map() }); x.up = x; } x.at.set(k, s); return x; }, E0 = [].concat(...perSide); E0.forEach((e) => { const a = jt(e.ka, e.a, e.k, e.sa), b = jt(e.kb, e.b, e.k, e.sb); a.n++; b.n++; up(a).up = up(b); });
      { const lim = 0.6 * sc / f, L = [...J.values()].filter((x) => x.n % 2); if (L.length > 1 && L.length < 600) { const C = []; L.forEach((a, i) => { for (let j = i + 1; j < L.length; j++) { const d = Math.hypot(a.p[0] - L[j].p[0], a.p[1] - L[j].p[1], a.p[2] - L[j].p[2]); if (d > lim) continue; const k = [...a.at.keys()].find((q) => L[j].at.has(q)); if (k !== undefined) C.push([d, a, L[j], k]); } }); C.sort((a, b) => a[0] - b[0]).forEach(([, a, b, k]) => { if (a.n % 2 === 0 || b.n % 2 === 0) return; a.n++; b.n++; up(a).up = up(b); perSide[k].push({ k, ka: a.id, kb: b.id, a: a.p, b: b.p, sa: a.at.get(k), sb: b.at.get(k), fake: true, w: 0 }); }); } }
      J.forEach((x) => { if (x.n % 2) { up(x).loose = true; whole = false; } });
      perSide.forEach((E, k) => { E = E.filter((e) => !up(J.get(e.ka)).loose); if (!E.length) return; const V = new Map(), v = (id, p, s) => { let x = V.get(id); if (!x) V.set(id, x = { id, p, s, z: p[2], out: [], inn: [] }); return x; }; const add = (e, a, b) => { e.va = a; e.vb = b; a.out.push(e); b.inn.push(e); };
        E.forEach((e) => add(e, v(e.ka, e.a, e.sa), v(e.kb, e.b, e.sb)));
        /* a body that goes around a corner of the boundary: its section ends at the corner, and a straight line closes it there */
        [0, len[k]].forEach((s) => { let L = []; V.forEach((x) => { if (x.s === s && (x.out.length + x.inn.length) % 2) L.push(x); }); if (!L.length) return; L.sort((a, b) => a.z - b.z); const sg = (x) => Math.sign(x.inn.length - x.out.length) * (s ? 1 : -1), pair = (a, b) => (((a.inn.length - a.out.length) > 0) ? add({ k, fake: true, w: 0 }, a, b) : add({ k, fake: true, w: 0 }, b, a));
          /* from below: the bottom of a body and then its top. what is left after that is a body drawn inside out, or the line of a surface */
          [1, -1].forEach((d) => { const st = [], rest = new Set(L), P2 = []; L.forEach((x) => { if (sg(x) === d) st.push(x); else if (st.length) { const y = st.pop(); rest.delete(x); rest.delete(y); P2.push([y, x]); } }); L = L.filter((x) => rest.has(x)); P2.forEach(([a, b]) => pair(a, b)); }); });
        const loops = [], take = (e) => { e.used = true; e.va.out.splice(e.va.out.indexOf(e), 1); e.vb.inn.splice(e.vb.inn.indexOf(e), 1); };
        const all = []; V.forEach((x) => x.out.forEach((e) => all.push(e)));
        all.forEach((e0) => { if (e0.used) return; const path = [{ v: e0.va, e: e0, f: 1 }], at = new Map([[e0.va.id, 0]]); let x = e0.vb; take(e0);
          for (let guard = 0; guard < 400000; guard++) { const i = at.get(x.id); if (i !== undefined) { const L = path.splice(i); L.forEach((q) => at.delete(q.v.id)); if (L.length > 2) loops.push(L); if (!path.length) return; }
            const e = x.out[0] || x.inn[0]; if (!e) break; const fw = e.va === x; at.set(x.id, path.length); path.push({ v: x, e, f: fw ? 1 : -1 }); take(e); x = fw ? e.vb : e.va; }
          whole = false; });
        const R = loops.map((L) => { const q = L.map((c) => [c.v.s, c.v.z]); let a = 0; q.forEach((c, i) => { const n = q[(i + 1) % q.length]; a += c[0] * n[1] - n[0] * c[1]; }); const turn = L.reduce((s, c) => s + c.f, 0) < 0 ? -1 : 1; if (turn < 0) { L.reverse(); q.reverse(); a = -a; L.forEach((c) => { c.f = -c.f; }); } return { L, q, a, or: Math.sign(a) || 1, kids: [], up: null }; }).filter((r) => Math.abs(r.a) > tl * tl).sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
        R.forEach((r, i) => { for (let j = i - 1; j >= 0; j--) { const u = R[j]; let c = 0; const m = Math.min(9, r.q.length); for (let h = 0; h < m; h++) { const a = Math.floor(h * r.q.length / m), p = r.q[a], n = r.q[(a + 1) % r.q.length]; if (inPoly((p[0] + n[0]) / 2, (p[1] + n[1]) / 2, u.q)) c++; } if (c * 2 > m) { r.up = u; break; } } r.hole = !!(r.up && !r.up.hole && r.up.or !== r.or); if (r.hole) r.up.kids.push(r); });
        R.forEach((r) => { const s = (r.hole ? r.up.or : r.or); r.L.forEach((c) => { if (!c.e.fake) c.e.w = s * c.f; }); if (r.hole) return; const W = [].concat(r.L, ...r.kids.map((h) => h.L)).map((c) => c.v.p), T = triPoly(r.q, r.kids.map((h) => h.q)); if (!T) { stat.left++; whole = false; return; }
          stat.caps++; T.forEach(([a, b, c]) => { if (r.or < 0) out.push(...W[a], ...W[c], ...W[b]); else out.push(...W[a], ...W[b], ...W[c]); }); }); });
      return whole; }
    if (!o.open && cut.length) { try { sides(); } catch (x) { if (typeof console !== 'undefined') console.error(x); } }
    /* a hollow that the cut has opened (a basement, a hollow plot, a room) gets a straight wall on the line of the cut.
       all the sides of the boundary are laid out as one long strip. whatever in the strip cannot be reached from above or from below is such a hollow */
    function sides() { const total = off[nP - 1] + len[nP - 1], mm = sc / f, gap = 0.5 * mm, tk = 1.2 * mm, ds = total * 3e-7;
      let G = cut.map((e) => { let s0 = off[e.k] + e.sa, s1 = off[e.k] + e.sb, z0 = e.a[2], z1 = e.b[2], w = e.w; if (s0 > s1) { let c = s0; s0 = s1; s1 = c; c = z0; z0 = z1; z1 = c; w = -w; } return { s0, s1, z0, z1, w, li: e.li }; });
      let br = [0, ...off, total]; G.forEach((e) => br.push(e.s0, e.s1)); const fixed = new Set([...off, total]); const pack = () => { br.sort((a, b) => a - b); const r = []; br.forEach((s) => { const l = r.length - 1; if (l >= 0 && s - r[l] <= ds) { if (fixed.has(s)) r[l] = s; } else r.push(s); }); br = r; }, ix = (s) => { let lo = 0, hi = br.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (br[m] < s) lo = m + 1; else hi = m; } return lo > 0 && Math.abs(br[lo - 1] - s) <= Math.abs(br[lo] - s) ? lo - 1 : lo; };
      const zAt = (e, s) => (e.s1 === e.s0 ? e.z0 : e.z0 + (e.z1 - e.z0) * Math.min(1, Math.max(0, (s - e.s0) / (e.s1 - e.s0)))); let col, stand;
      const build = () => { pack(); col = Array.from({ length: br.length - 1 }, () => []); stand = Array.from({ length: br.length }, () => []); let c = 0; G.forEach((e) => { const a = ix(e.s0), b = ix(e.s1); if (a === b) { stand[a].push([Math.min(e.z0, e.z1), Math.max(e.z0, e.z1)]); return; } c += b - a; if (c > 2e6) throw new Error('section too big'); for (let j = a; j < b; j++) col[j].push({ e, l: j === a ? e.z0 : zAt(e, br[j]), r: j === b - 1 ? e.z1 : zAt(e, br[j + 1]) }); }); };
      build(); { const more = []; col.forEach((C, j) => { C.sort((a, b) => a.l - b.l || a.r - b.r); for (let i = 0; i < C.length; i++) for (let m = i + 1; m < C.length; m++) { const a = C[i], b = C[m], d0 = b.l - a.l, d1 = a.r - b.r; if (d0 > g && d1 > g) more.push(br[j] + (br[j + 1] - br[j]) * d0 / (d0 + d1)); } }); if (more.length) { if (more.length > 20000) return; br.push(...more); build(); } }
      /* cells between one line and the next */
      const cells = [], nx = []; col.forEach((C, j) => { C.sort((a, b) => a.l + a.r - b.l - b.r); let w = 0; const L = []; for (let i = 0; i <= C.length; i++) { const lo = C[i - 1], hi = C[i]; if (lo) w += lo.e.w; const c = { j, id: cells.length, l0: lo ? lo.l : -Infinity, r0: lo ? lo.r : -Infinity, l1: hi ? hi.l : Infinity, r1: hi ? hi.r : Infinity, lo: lo && lo.e, hi: hi && hi.e, mat: w > 0 }; if (lo && hi) { c.l1 = Math.max(c.l0, c.l1); c.r1 = Math.max(c.r0, c.r1); } cells.push(c); L.push(c); } nx.push(L); });
      const par = cells.map((_, i) => i), find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, n = nx.length, links = [];
      for (let j = 0; j < n; j++) { const jn = (j + 1) % n, B = stand[j + 1].concat(j + 1 === n ? stand[0] : []).sort((a, b) => a[0] - b[0]); let b0 = 0; const R = nx[jn].filter((c) => !c.mat);
        nx[j].forEach((a) => { if (a.mat) return; while (b0 < R.length && R[b0].l1 < a.r0) b0++; for (let i = b0; i < R.length; i++) { const b = R[i]; if (b.l0 > a.r1) break; let lo = Math.max(a.r0, b.l0); const hi = Math.min(a.r1, b.l1); let free = 0; for (const [p, q] of B) { if (q <= lo || p >= hi) continue; if (p > lo) free = Math.max(free, p - lo); lo = Math.max(lo, q); } if (hi > lo) free = Math.max(free, hi - lo); if (free > gap) { links.push([a.id, b.id, j]); par[find(a.id)] = find(b.id); } } }); }
      const air = new Set(); nx.forEach((L) => { air.add(find(L[0].id)); air.add(find(L[L.length - 1].id)); }); /* up and down meet only outside the strip */ const reg = new Map(); cells.forEach((c) => { if (c.mat || !c.lo || !c.hi) return; const r = find(c.id); if (air.has(r)) return; let q = reg.get(r); if (!q) reg.set(r, q = { c: [], a: 0, cols: new Set(), link: new Set() }); q.c.push(c); q.cols.add(c.j); q.a += (c.l1 - c.l0 + c.r1 - c.r0) / 2 * (br[c.j + 1] - br[c.j]); });
      links.forEach(([a, , j]) => { const q = reg.get(find(a)); if (q) q.link.add(j); });
      reg.forEach((q) => { if (q.a < 6 * mm * mm) return; /* all the way around: only if there is a real floor under it, and not a loose surface far below */
        if (q.link.size === n) { const low = new Map(); q.c.forEach((c) => { const o2 = low.get(c.j); if (!o2 || c.l0 < o2.l0) low.set(c.j, c); }); let so = 0; low.forEach((c) => { if (c.lo.w) so += br[c.j + 1] - br[c.j]; }); if (so < total * 0.5) return; }
        const vote = new Map(); q.c.forEach((c) => { const w = br[c.j + 1] - br[c.j]; vote.set(c.hi.li, (vote.get(c.hi.li) || 0) + w * 1.5); vote.set(c.lo.li, (vote.get(c.lo.li) || 0) + w); }); const li = [...vote].sort((a, b) => b[1] - a[1])[0][0], add = [];
        for (let k = 0; k < nP; k++) { const s0 = off[k], s1 = off[k] + len[k], C = q.c.filter((c) => br[c.j] >= s0 - ds && br[c.j + 1] <= s1 + ds); if (C.length) panel(C, k, add); }
        if (!add.length) return; stat.walls++; const l = layers[li], tr = new Float32Array(l.tris.length + add.length); tr.set(l.tris); tr.set(add, l.tris.length); layers[li] = Object.assign({}, l, { tris: tr, count: tr.length / 9, vol: (l.vol || 0) + Math.abs(volume(new Float32Array(add.map((v, i) => v - add[i % 3])))) }); });
      function panel(C, k, add) { const E = new Map(), id = (s, z) => s + '|' + Math.round(z / (g * 4)), put = (s, z, t, y) => { const a = id(s, z), b = id(t, y); if (a === b) return; const r = b + '>' + a; if (E.has(r)) { E.delete(r); return; } E.set(a + '>' + b, [a, b, s, z, t, y]); }; const ys = new Map(); C.forEach((c) => { [[c.j, c.l0, c.l1], [c.j + 1, c.r0, c.r1]].forEach(([j, a, b]) => { let L = ys.get(j); if (!L) ys.set(j, L = []); L.push(a, b); }); }); ys.forEach((L) => L.sort((a, b) => a - b));
        const up = (j, a, b, rev) => { const L = [a, ...ys.get(j).filter((z) => z > a && z < b), b]; for (let i = 0; i + 1 < L.length; i++) if (rev) put(br[j], L[i + 1], br[j], L[i]); else put(br[j], L[i], br[j], L[i + 1]); };
        C.forEach((c) => { const a = c.j, b = c.j + 1; put(br[a], c.l0, br[b], c.r0); up(b, c.r0, c.r1); put(br[b], c.r1, br[a], c.l1); up(a, c.l0, c.l1, true); });
        const st = new Map(); E.forEach((e) => { if (st.has(e[0])) st.get(e[0]).push(e); else st.set(e[0], [e]); }); const loops = []; st.forEach((L0) => { while (L0.length) { let e = L0.pop(); const path = [], at = new Map(); for (let gd = 0; gd < 200000 && e; gd++) { at.set(e[0], path.length); path.push(e); const i = at.get(e[1]); if (i !== undefined) { const L = path.splice(i); L.forEach((q2) => at.delete(q2[0])); loops.push(L.map((q2) => [q2[2] - off[k], q2[3]])); if (!path.length) break; } const N = st.get(e[1]); e = N && N.pop(); } } });
        /* points in the middle of a straight line are not needed here */ const thin2 = (L) => { let ch = true; while (ch && L.length > 3) { ch = false; L = L.filter((p, i, M) => { if (ch) return true; const a = M[(i + M.length - 1) % M.length], b = M[(i + 1) % M.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); const d = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); if (l > 0 && d / l < g * 3) { ch = true; return false; } return true; }); } return L; };
        const area = (L) => { let a = 0; L.forEach((p, i) => { const b = L[(i + 1) % L.length]; a += p[0] * b[1] - b[0] * p[1]; }); return a / 2; }, Q = loops.map(thin2).filter((L) => L.length > 2).map((L) => ({ L, a: area(L), h: [] })).filter((q2) => Math.abs(q2.a) > mm * mm * 0.02), O = Q.filter((q2) => q2.a > 0); Q.filter((q2) => q2.a < 0).forEach((h) => { const p = h.L[0], n2 = h.L[1], u = O.filter((w) => inPoly((p[0] + n2[0]) / 2, (p[1] + n2[1]) / 2, w.L)).sort((a, b) => a.a - b.a)[0]; if (u) u.h.push(h.L); });
        const half = (i) => { const a = dir[(i + nP - 1) % nP], b = dir[i], c = -(a[0] * b[0] + a[1] * b[1]), s = a[0] * b[1] - a[1] * b[0], th = s >= 0 ? Math.acos(Math.max(-1, Math.min(1, c))) : 2 * Math.PI - Math.acos(Math.max(-1, Math.min(1, c))); return 1 / Math.tan(th / 2); }, cl = (v) => Math.max(-len[k] * 0.45, Math.min(len[k] * 0.45, v)), m0 = cl(tk * half(k)), m1 = cl(tk * half((k + 1) % nP)), u = dir[k], nn = [-u[1], u[0]], a0 = P[k];
        const at3 = (p, back) => { let s = p[0]; if (back) { if (s <= ds) s += m0; else if (s >= len[k] - ds) s -= m1; } const d = back ? tk : 0; return [q1(a0[0] + u[0] * s + nn[0] * d), q1(a0[1] + u[1] * s + nn[1] * d), q1(p[1])]; };
        O.forEach((q2) => { const T = triPoly(q2.L, q2.h); if (!T) { stat.left++; return; } const W = [].concat(q2.L, ...q2.h), F = W.map((p) => at3(p, false)), B = W.map((p) => at3(p, true)); T.forEach(([a, b, c]) => { add.push(...F[a], ...F[b], ...F[c]); add.push(...B[a], ...B[c], ...B[b]); });
          [q2.L, ...q2.h].reduce((o0, L) => { const inner = o0 > 0, a2 = area(L), rev = inner ? a2 > 0 : a2 < 0; for (let i = 0; i < L.length; i++) { let a = o0 + i, b = o0 + (i + 1) % L.length; if (rev) { const w = a; a = b; b = w; } add.push(...F[b], ...F[a], ...B[a], ...F[b], ...B[a], ...B[b]); } return o0 + L.length; }, 0); }); } }
    return Object.assign({}, model, { layers, cropped: true, cut: stat, _pc: null });
  }
  /* cut from below: everything under the height z goes, and what stays gets a flat closed bottom. it is the same cut as the boundary, with the axes turned */
  function cutBelow(model, z, o) { const turn = (l, d) => { const t = l.tris, n = new Float32Array(t.length); for (let i = 0; i < t.length; i += 3) if (d) { n[i] = t[i + 2]; n[i + 1] = t[i]; n[i + 2] = t[i + 1]; } else { n[i] = t[i + 1]; n[i + 1] = t[i + 2]; n[i + 2] = t[i]; } return Object.assign({}, l, { tris: n }); };
    let x0 = Infinity, x1 = -Infinity, y1 = -Infinity; model.layers.forEach((l) => { const t = l.tris; for (let i = 0; i < t.length; i += 3) { if (t[i] < x0) x0 = t[i]; if (t[i] > x1) x1 = t[i]; if (t[i + 2] > y1) y1 = t[i + 2]; } }); const m = Math.max(x1 - x0, y1 - z) * 0.05 || 1; if (!(y1 > z)) return model;
    const c = crop(Object.assign({}, model, { layers: model.layers.map((l) => turn(l, true)) }), [[z, x0 - m], [y1 + m, x0 - m], [y1 + m, x1 + m], [z, x1 + m]], o), a = model.cut || { caps: 0, walls: 0, left: 0 };
    return Object.assign({}, model, { layers: c.layers.map((l, i) => { const k = turn(l, false); k.vol = c.layers[i].vol; return k; }), cropped: true, cut: { caps: a.caps + c.cut.caps, walls: a.walls + c.cut.walls, left: a.left + c.cut.left }, _pc: null }); }
  /* the lowest place that is seen from above (the ground at its lowest point), in model units. what is under it can go without changing what is seen */
  function seenFloor(model, sel) { const L = sel.map((i) => model.layers[i]).filter((l) => l && l.tris.length); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; L.forEach((l) => { const t = l.tris; for (let i = 0; i < t.length; i += 3) { if (t[i] < x0) x0 = t[i]; if (t[i] > x1) x1 = t[i]; if (t[i + 1] < y0) y0 = t[i + 1]; if (t[i + 1] > y1) y1 = t[i + 1]; if (t[i + 2] < z0) z0 = t[i + 2]; if (t[i + 2] > z1) z1 = t[i + 2]; } }); if (!(x1 > x0) || !(y1 > y0)) return null;
    const N = 160, H = new Float32Array(N * N).fill(-Infinity), sx = N / (x1 - x0), sy = N / (y1 - y0); L.forEach((l) => { const t = l.tris; for (let i = 0; i < t.length; i += 9) { const ax = (t[i] - x0) * sx, ay = (t[i + 1] - y0) * sy, bx = (t[i + 3] - x0) * sx, by = (t[i + 4] - y0) * sy, cx = (t[i + 6] - x0) * sx, cy = (t[i + 7] - y0) * sy, D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-9) continue; const top = Math.max(t[i + 2], t[i + 5], t[i + 8]);
        const u0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), u1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), v0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), v1 = Math.min(N - 1, Math.floor(Math.max(ay, by, cy) - 0.5)); for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const k = v * N + u; if (H[k] >= top) continue; const px = u + 0.5, py = v + 0.5, a = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / D, b = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / D; if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue; const z = a * t[i + 2] + b * t[i + 5] + (1 - a - b) * t[i + 8]; if (z > H[k]) H[k] = z; } } });
    const q = Array.from(H).filter((z) => z > -Infinity).sort((a, b) => a - b); if (q.length < 50) return null; return { z: q[Math.floor(q.length * 0.01)], lo: z0, hi: z1, box: [x0, y0, x1, y1] }; }
  /* a part of the model far from the rest (a leftover copy, a stray block): find the main cluster along x and y.
     returns the box of the main cluster and how far the rest is, or null when the model is one piece */
  function mainCluster(model, sel) {
    const ls = model.layers.filter((_, i) => sel.includes(i)); let n = 0; ls.forEach((l) => { n += l.tris.length / 9; }); if (!n) return null;
    const step = Math.max(1, Math.floor(n / 200000)), C = []; let k = 0;
    /* large flat faces (a site plate made of 2 triangles) get extra sample points by area, so a big plate is not read as a few far dots */
    /* sample spacing from the robust extent (5th-95th percentile of vertices), so one far stray object does not make the sampling coarse */
    const xs = [], ys = []; ls.forEach((l) => { const t = l.tris, st3 = Math.max(1, Math.floor(t.length / 3 / 20000)) * 3; for (let i = 0; i < t.length; i += st3) { xs.push(t[i]); ys.push(t[i + 1]); } });
    xs.sort((p, q) => p - q); ys.sort((p, q) => p - q); const pc = (A, f) => A[Math.min(A.length - 1, Math.floor(A.length * f))];
    const cellA = Math.pow(Math.max(pc(xs, 0.95) - pc(xs, 0.05), pc(ys, 0.95) - pc(ys, 0.05)) / 90, 2) || 1;
    ls.forEach((l) => { const t = l.tris; for (let i = 0; i < t.length; i += 9) { if ((k++ % step) !== 0) continue;
      const ax = t[i], ay = t[i + 1], bx = t[i + 3], by = t[i + 4], cx = t[i + 6], cy = t[i + 7], ar = Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
      const g = Math.min(100, Math.max(1, Math.ceil(Math.sqrt(2 * ar / cellA))));
      if (g === 1) { C.push([(ax + bx + cx) / 3, (ay + by + cy) / 3]); continue; }
      for (let u = 0; u < g; u++) for (let v = 0; u + v < g; v++) { const a = (u + 0.33) / g, b = (v + 0.33) / g, c = 1 - a - b; if (c < 0) continue; C.push([a * ax + b * bx + c * cx, a * ay + b * by + c * cy]); } } });
    let keep = C, far = 0;
    for (const ax of [0, 1]) {
      let mn = Infinity, mx = -Infinity; keep.forEach((c) => { if (c[ax] < mn) mn = c[ax]; if (c[ax] > mx) mx = c[ax]; }); const span = mx - mn; if (!(span > 0)) continue;
      const NB = 200, h = new Array(NB).fill(0); keep.forEach((c) => { h[Math.min(NB - 1, Math.floor((c[ax] - mn) / span * NB))]++; });
      const runs = []; let r = null, gap = 0;
      for (let b = 0; b < NB; b++) { if (h[b]) { if (r && gap >= 3) { runs.push(r); r = null; } if (!r) r = { a: b, b, n: 0 }; r.b = b; r.n += h[b]; gap = 0; } else gap++; }
      if (r) runs.push(r); if (runs.length < 2) continue;
      /* grow the biggest run over its neighbours; a neighbour stays outside only when the empty gap is at least half the size of what was kept (streets and courtyards are smaller gaps) */
      let mi = 0; runs.forEach((q, i) => { if (q.n > runs[mi].n) mi = i; }); let L = mi, R = mi, grew = true;
      while (grew) { grew = false; const len = runs[R].b - runs[L].a + 1;
        if (L > 0 && runs[L].a - runs[L - 1].b - 1 < len * 0.5) { L--; grew = true; }
        if (R < runs.length - 1 && runs[R + 1].a - runs[R].b - 1 < len * 0.5) { R++; grew = true; } }
      if (L === 0 && R === runs.length - 1) continue;
      const m = { a: runs[L].a, b: runs[R].b }, lo = mn + m.a / NB * span, hi = mn + (m.b + 1) / NB * span;
      if (L > 0) far = Math.max(far, (m.a - runs[L - 1].b) / NB * span); if (R < runs.length - 1) far = Math.max(far, (runs[R + 1].a - m.b) / NB * span);
      keep = keep.filter((c) => c[ax] >= lo && c[ax] <= hi);
    }
    if (keep.length === C.length) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; keep.forEach((c) => { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); });
    const px = (x1 - x0) * 0.02 + 1e-9, py = (y1 - y0) * 0.02 + 1e-9;
    return { rect: [x0 - px, y0 - py, x1 + px, y1 + py], share: 1 - keep.length / C.length, far };
  }


  /* how the model is turned around Z compared with X and Y. two readings: the outline (the smallest rectangle around it) and the walls (the direction most
     of the wall area shares). the cuts run along X and Y, so a turned model is cut diagonally and takes more plates.
     returns degrees to turn the model so that it is square to the axes, and the size on the axes for each option (file units) */
  function orient(model, sel) {
    const cl = mainCluster(model, sel), R = cl && cl.rect, N = 900, H = new Float64Array(N), Q = new Float64Array(N), P = []; let W = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const ts = sel.map((i) => model.layers[i] && model.layers[i].tris).filter((t) => t && t.length), inR = (t, i) => !R || (Math.max(t[i], t[i + 3], t[i + 6]) >= R[0] && Math.min(t[i], t[i + 3], t[i + 6]) <= R[2] && Math.max(t[i + 1], t[i + 4], t[i + 7]) >= R[1] && Math.min(t[i + 1], t[i + 4], t[i + 7]) <= R[3]);
    ts.forEach((t) => { for (let i = 0; i < t.length; i += 9) if (inR(t, i)) for (let c = 0; c < 9; c += 3) { const x = t[i + c], y = t[i + c + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } });
    if (!(x1 > x0) || !(y1 > y0)) return null;
    /* outline: extreme points of narrow strips in x and in y, then a convex hull */
    const K = 4000, lo = new Array(K).fill(null), hi = new Array(K).fill(null), le = new Array(K).fill(null), ri = new Array(K).fill(null);
    ts.forEach((t) => { for (let i = 0; i < t.length; i += 9) {
      if (!inR(t, i)) continue; for (let c = 0; c < 9; c += 3) { const x = t[i + c], y = t[i + c + 1];
        const a = Math.min(K - 1, Math.floor((x - x0) / (x1 - x0) * K)), b = Math.min(K - 1, Math.floor((y - y0) / (y1 - y0) * K));
        if (!lo[a] || y < lo[a][1]) lo[a] = [x, y]; if (!hi[a] || y > hi[a][1]) hi[a] = [x, y]; if (!le[b] || x < le[b][0]) le[b] = [x, y]; if (!ri[b] || x > ri[b][0]) ri[b] = [x, y]; }
      const n = normalOf(t, i), l = Math.hypot(n[0], n[1], n[2]); if (!(l > 0) || !(n[3] > 0) || Math.abs(n[2] / l) > 0.05) continue;
      let d = Math.atan2(n[1], n[0]) * 180 / Math.PI; d = ((d % 90) + 90) % 90; const b = Math.floor(d * 10) % N; H[b] += n[3]; Q[b] += n[3] * (d - b / 10); W += n[3]; } });
    [lo, hi, le, ri].forEach((A) => A.forEach((p) => { if (p) P.push(p); })); P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (A) => { const h = []; A.forEach((p) => { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }); h.pop(); return h; };
    const hull = half(P).concat(half(P.slice().reverse())); if (hull.length < 3) return null;
    let HA = 0; hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length]; HA += (p[0] * q[1] - q[0] * p[1]) / 2; });
    const norm = (d) => { d = ((d % 90) + 90) % 90; return d > 45 ? d - 90 : d; };
    /* size on the axes after turning the model by -d */
    const at = (d) => { const c = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180); let a = Infinity, b = -Infinity, e = Infinity, g = -Infinity; hull.forEach((p) => { const x = p[0] * c + p[1] * s, y = -p[0] * s + p[1] * c; if (x < a) a = x; if (x > b) b = x; if (y < e) e = y; if (y > g) g = y; }); return [b - a, g - e]; };
    const area = (d) => { const z = at(d); return z[0] * z[1]; };
    let out = 0, best = area(0); const A0 = best; hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length], d = norm(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI), a = area(d); if (a < best * 0.9999) { best = a; out = d; } });
    let pk = 0, pv = -1; for (let i = 0; i < N; i++) { let v = 0; for (let k = -3; k <= 3; k++) v += H[(i + k + N) % N]; if (v > pv) { pv = v; pk = i; } }
    let sw = 0, sd = 0; for (let k = -4; k <= 4; k++) { const j = (pk + k + N) % N; sw += H[j]; sd += H[j] * k / 10 + Q[j]; } const wall = W > 0 && sw / W >= 0.35 ? norm(pk / 10 + sd / sw) : null;
    const near = (a, b) => Math.abs(norm(a - b)); let o = out; const fill = Math.abs(HA) / best;
    if (wall !== null && near(o, wall) < 0.6 && fill < 0.98) o = wall;
    /* a rectangular outline (a site plate, a simple block) decides; otherwise the walls, unless that makes the model much wider; otherwise only a real saving */
    let pick = 0, by = null; if (fill >= 0.9) { pick = o; by = 'outline'; } else if (wall !== null && area(wall) <= Math.max(best * 1.15, 0)) { pick = wall; by = 'walls'; } else if (best < A0 * 0.9) { pick = o; by = 'outline'; }
    const cl0 = (d) => (Math.abs(d) < 0.25 ? 0 : Math.round(d * 100) / 100), opts = [{ k: 'file', deg: 0 }];
    if (cl0(o) && (fill >= 0.9 || best < A0 * 0.97)) opts.push({ k: 'outline', deg: cl0(o) }); if (wall !== null && cl0(wall) && !opts.some((x) => near(x.deg, wall) < 0.6)) opts.push({ k: 'walls', deg: cl0(wall) });
    pick = cl0(pick); const hit = opts.find((x) => near(x.deg, pick) < 0.6); opts.forEach((x) => { x.size = at(x.deg); });
    return { deg: hit ? hit.deg : 0, by, opts, c: [(x0 + x1) / 2, (y0 + y1) / 2] };
  }
  function turn(t, d, c) { const k = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180), o = new Float32Array(t.length); for (let i = 0; i < t.length; i += 3) { const x = t[i] - c[0], y = t[i + 1] - c[1]; o[i] = c[0] + x * k + y * s; o[i + 1] = c[1] - x * s + y * k; o[i + 2] = t[i + 2]; } return o; }
  /* turn a whole model by -d degrees around the vertical line through c */
  function turnModel(model, d, c) { return Object.assign({}, model, { layers: model.layers.map((l) => Object.assign({}, l, { tris: turn(l.tris, d, c) })), _pc: null }); }

  /* where the print hangs in the air, at 1:scale. the model is read as columns on a fine grid (every column is a list of solid stretches), like the printer meets it from below.
     an underside is fine when it starts on the bed or on the model, when it slopes 30 degrees or more (the X2D profile threshold), when it is a bridge of up to 10 mm between two walls,
     or a ledge of up to 3 mm (both limits are the ones in the Bambu Studio source). everything else needs support.
     returns null when nothing does, or { areas, area, long, type, plate, bridge10, cm3, hl } */
  function overhangs(model, sel, scale) {
    const f = (UNIT_MM[model.units] || 1) / scale, idx = sel.filter((i) => model.layers[i] && model.layers[i].tris.length), t = concat(idx.map((i) => model.layers[i])); if (!t.length) return null;
    const nT = t.length / 9, bb = bbox(t), W = bb.size[0] * f, H = bb.size[1] * f, C = Math.max(0.5, Math.max(W, H) / 900), X0 = bb.mn[0] - 0.317 * C / f, Y0 = bb.mn[1] - 0.293 * C / f, Z0 = bb.mn[2];
    const nx = Math.ceil(W / C) + 2, ny = Math.ceil(H / C) + 2, nC = nx * ny; if (nC > 1.2e6) return null; const TAN = Math.tan(Math.PI / 6);
    /* columns: height and direction of every crossing */
    const each = (cb) => { for (let n = 0; n < nT; n++) { const i = n * 9, ax = (t[i] - X0) * f / C - 0.5, ay = (t[i + 1] - Y0) * f / C - 0.5, bx = (t[i + 3] - X0) * f / C - 0.5, by = (t[i + 4] - Y0) * f / C - 0.5, cx = (t[i + 6] - X0) * f / C - 0.5, cy = (t[i + 7] - Y0) * f / C - 0.5, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(D) < 1e-9) continue;
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), y1 = Math.min(ny - 1, Math.floor(Math.max(ay, by, cy))), x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx))), za = (t[i + 2] - Z0) * f, zb = (t[i + 5] - Z0) * f, zc = (t[i + 8] - Z0) * f, sg = D > 0 ? -1 : 1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / D, v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / D, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; cb(y * nx + x, u * za + v * zb + w * zc, sg); } } };
    const st = new Int32Array(nC + 1); each((c) => { st[c + 1]++; }); for (let c = 0; c < nC; c++) st[c + 1] += st[c]; const tot = st[nC]; if (!tot || tot > 4e7) return null; const ez = new Float32Array(tot), es = new Int8Array(tot), at = st.slice(0, nC); each((c, z, s) => { const k = at[c]++; ez[k] = z; es[k] = s; });
    /* solid stretches [A, B] of every column; gaps of up to 0.3 mm close by themselves */
    const S = new Int32Array(nC + 1), A = [], B = []; for (let c = 0; c < nC; c++) { S[c] = A.length; const a = st[c], b = st[c + 1]; for (let i = a + 1; i < b; i++) { const z = ez[i], s = es[i]; let j = i - 1; while (j >= a && (ez[j] > z || (ez[j] === z && es[j] < s))) { ez[j + 1] = ez[j]; es[j + 1] = es[j]; j--; } ez[j + 1] = z; es[j + 1] = s; }
      let w = 0, z0 = 0; for (let i = a; i < b; i++) { const p = w; w += es[i]; if (p <= 0 && w > 0) z0 = ez[i]; else if (p > 0 && w <= 0) { if (A.length > S[c] && z0 - B[B.length - 1] <= 0.3) B[B.length - 1] = ez[i]; else if (ez[i] - z0 > 0.02) { A.push(z0); B.push(ez[i]); } } } } S[nC] = A.length;
    const nI = A.length, cell = new Int32Array(nI); for (let c = 0; c < nC; c++) for (let k = S[c]; k < S[c + 1]; k++) cell[k] = c;
    /* 0 = rests on something, 1 = hangs */
    const hang = new Uint8Array(nI), N4 = [1, -1, nx, -nx], step = C * TAN; for (let k = 0; k < nI; k++) { if (A[k] <= 0.3) continue; let ok = false; for (const d of N4) { const q = cell[k] + d; if (q < 0 || q >= nC) continue; for (let j = S[q]; j < S[q + 1]; j++) if (A[j] <= A[k] - step * 0.98 && B[j] >= A[k] - step) { ok = true; break; } if (ok) break; } if (!ok) hang[k] = 1; }
    const next = (k, d) => { const q = cell[k] + d; if (q < 0 || q >= nC) return -1; let r = -1, m = step * 1.05 + 0.05; for (let j = S[q]; j < S[q + 1]; j++) { const h = Math.abs(A[j] - A[k]); if (h < m) { m = h; r = j; } } return r; };
    /* length of the free stretch between two resting ends, along x and along y */
    const span = new Float32Array(nI).fill(Infinity); [1, nx].forEach((d) => { const done = new Uint8Array(nI); for (let k = 0; k < nI; k++) { if (!hang[k] || done[k]) continue; let a = k, g = 0; for (;;) { const p = next(a, -d); if (p < 0 || !hang[p] || done[p] || g++ > 2000) break; a = p; } const L = next(a, -d) >= 0 && !hang[next(a, -d)], run = []; let e = a; while (e >= 0 && hang[e] && !done[e]) { run.push(e); done[e] = 1; e = next(e, d); } if (L && e >= 0 && !hang[e]) run.forEach((r) => { span[r] = Math.min(span[r], run.length * C); }); } });
    /* distance from the nearest resting place */
    const dist = new Float32Array(nI).fill(Infinity); let Q = []; for (let k = 0; k < nI; k++) if (hang[k]) { for (const d of N4) { const j = next(k, d); if (j >= 0 && !hang[j]) { dist[k] = C; Q.push(k); break; } } } while (Q.length) { const R = []; for (const k of Q) for (const d of N4) { const j = next(k, d); if (j >= 0 && hang[j] && dist[j] > dist[k] + C * 1.001) { dist[j] = dist[k] + C; R.push(j); } } Q = R; }
    const need = new Uint8Array(nI); let short = 0; for (let k = 0; k < nI; k++) if (hang[k]) { if (span[k] <= 10) { if (dist[k] > 1) short++; } else need[k] = 1; }
    /* connected areas. an area counts when it reaches more than 3 mm from what holds it, or when nothing holds it */
    const seen = new Uint8Array(nI), areas = []; for (let k0 = 0; k0 < nI; k0++) { if (!need[k0] || seen[k0]) continue; const G = [k0]; seen[k0] = 1; let far = 0; for (let i = 0; i < G.length; i++) { const k = G[i]; if (dist[k] > far) far = dist[k]; for (const d of N4) { const j = next(k, d); if (j >= 0 && need[j] && !seen[j]) { seen[j] = 1; G.push(j); } } }
      const free = far === Infinity, area = G.length * C * C; if (!(far > 3) || area < (free ? 0.6 : 4)) continue; let onModel = 0, vol = 0, z = Infinity, x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1, bridge = 0; for (const k of G) { const c = cell[k], low = k > S[c] ? B[k - 1] : 0; if (k > S[c]) onModel++; vol += (A[k] - low) * C * C; z = Math.min(z, A[k]); const x = c % nx, y = (c / nx) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (span[k] < Infinity) bridge++; }
      areas.push({ area, far: free ? 0 : far, free, onModel: onModel / G.length, vol, z, w: (x1 - x0 + 1) * C, h: (y1 - y0 + 1) * C, bridge: bridge / G.length, G }); }
    if (!areas.length) return null; areas.sort((a, b) => b.area - a.area);
    /* the undersides themselves, as strips just below the surface, in file units (to colour them in the viewer) */
    const hl = [], lift = 0.15 / f; areas.forEach((a) => { const G = a.G.sort((p, q) => cell[p] - cell[q]); for (let i = 0; i < G.length;) { let j = i; while (j + 1 < G.length && cell[G[j + 1]] === cell[G[j]] + 1 && (cell[G[j + 1]] % nx) && Math.abs(A[G[j + 1]] - A[G[j]]) < 0.02) j++; const c = cell[G[i]], x = X0 + (c % nx) * C / f, y = Y0 + ((c / nx) | 0) * C / f, X = X0 + ((cell[G[j]] % nx) + 1) * C / f, Y = y + C / f, z = Z0 + A[G[i]] / f - lift; if (hl.length < 9e6) hl.push(x, y, z, X, Y, z, X, y, z, x, y, z, x, Y, z, X, Y, z); i = j + 1; } delete a.G; });
    const area = areas.reduce((q, a) => q + a.area, 0), onM = areas.reduce((q, a) => q + a.onModel * a.area, 0) / area, big = areas.filter((a) => Math.min(a.w, a.h) >= 20 && a.area >= 600).reduce((q, a) => q + a.area, 0) / area;
    return { areas, area, type: big > 0.5 ? 'normal' : 'tree', plate: onM < 0.02, long: areas.some((a) => a.bridge > 0.3), windows: short * C * C, cm3: areas.reduce((q, a) => q + a.vol, 0) / 1000, hl: new Float32Array(hl) };
  }

  /* floating parts: pieces that touch nothing and do not stand on the lowest level of the model (a box hovering over a roof, a loose window pane).
     they would print in the air, so the automatic fix removes them. pieces are found by welding vertices 1 mm apart */
  function floating(model, sel, maxTris) {
    const f = UNIT_MM[model.units] || 1, q = 1 / f, tol = 20 / f, lift = 50 / f; let total = 0; sel.forEach((i) => { total += (model.layers[i] ? model.layers[i].tris.length / 9 : 0); });
    if (total > (maxTris || 1500000)) return { skipped: true, list: [] };
    const all = []; let dn0 = 0;
    sel.forEach((li) => { const t = model.layers[li] && model.layers[li].tris; if (!t || !t.length) return; const n = t.length / 9, key = new Map(), vid = new Int32Array(n * 3); let nv = 0;
      for (let i = 0; i < n * 3; i++) { const k = Math.round(t[i * 3] / q) + ',' + Math.round(t[i * 3 + 1] / q) + ',' + Math.round(t[i * 3 + 2] / q); let v = key.get(k); if (v === undefined) { v = nv++; key.set(k, v); } vid[i] = v; if (!(i & 8191)) pg((dn0 + i / 3 * 0.8) / total); } dn0 += n;
      const p = new Int32Array(nv); for (let i = 0; i < nv; i++) p[i] = i; const fd = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
      for (let i = 0; i < n; i++) { const a = fd(vid[i * 3]); p[fd(vid[i * 3 + 1])] = a; p[fd(vid[i * 3 + 2])] = a; }
      const C = new Map(); for (let i = 0; i < n; i++) { const r = fd(vid[i * 3]); let c = C.get(r); if (!c) { c = { layer: li, mn: [Infinity, Infinity, Infinity], mx: [-Infinity, -Infinity, -Infinity], tris: [] }; C.set(r, c); } c.tris.push(i);
        for (let k = 0; k < 9; k++) { const v = t[i * 9 + k], ax = k % 3; if (v < c.mn[ax]) c.mn[ax] = v; if (v > c.mx[ax]) c.mx[ax] = v; } }
      C.forEach((c) => all.push(c)); });
    if (!all.length) return { list: [] };
    const zmin = Math.min(...all.map((c) => c.mn[2])), cell = Math.max(tol * 10, ...[0, 1].map((k) => { const e = all.map((c) => c.mx[k] - c.mn[k]).sort((a, b) => a - b); return e[e.length >> 1] || 0; }));
    const grid = new Map(), keyOf = (x, y) => x + ',' + y;
    all.forEach((c, i) => { for (let x = Math.floor((c.mn[0] - tol) / cell); x <= Math.floor((c.mx[0] + tol) / cell); x++) for (let y = Math.floor((c.mn[1] - tol) / cell); y <= Math.floor((c.mx[1] + tol) / cell); y++) { const k = keyOf(x, y); (grid.get(k) || grid.set(k, []).get(k)).push(i); } });
    const touch = (a, b) => [0, 1, 2].every((k) => a.mn[k] <= b.mx[k] + tol && b.mn[k] <= a.mx[k] + tol);
    const list = all.filter((c, i) => { if (c.mn[2] <= zmin + lift) return false; const seen = new Set();
      for (let x = Math.floor((c.mn[0] - tol) / cell); x <= Math.floor((c.mx[0] + tol) / cell); x++) for (let y = Math.floor((c.mn[1] - tol) / cell); y <= Math.floor((c.mx[1] + tol) / cell); y++) for (const j of grid.get(keyOf(x, y)) || []) { if (j === i || seen.has(j)) continue; seen.add(j); if (touch(c, all[j])) return false; }
      return true; });
    return { list: list.map((c) => ({ layer: c.layer, tris: c.tris, mn: c.mn, mx: c.mx })) };
  }
  function removeTris(model, list) { const by = new Map(); list.forEach((c) => { (by.get(c.layer) || by.set(c.layer, new Set()).get(c.layer)); c.tris.forEach((i) => by.get(c.layer).add(i)); });
    const layers = model.layers.map((l, li) => { const drop = by.get(li); if (!drop) return l; const t = l.tris, out = new Float32Array((t.length / 9 - drop.size) * 9); let k = 0;
      for (let i = 0; i < t.length / 9; i++) { if (drop.has(i)) continue; out.set(t.subarray(i * 9, i * 9 + 9), k * 9); k++; }
      const nl = Object.assign({}, l, { tris: out, count: k }); nl.vol = Math.abs(volume(out)); return nl; });
    return Object.assign({}, model, { layers }); }


  /* the piece (or the whole cluster of touching pieces) under a picked triangle, so a student can delete a detail she did not notice.
     pieces are triangles welded 1 mm apart. a very large layer is searched only around the picked point */
  function piecesOf(t, faces, q) { const key = new Map(), vid = new Int32Array(faces.length * 3); let nv = 0;
    for (let j = 0; j < faces.length; j++) { const i = faces[j]; for (let c = 0; c < 3; c++) { const o = i * 9 + c * 3, k = Math.round(t[o] / q) + ',' + Math.round(t[o + 1] / q) + ',' + Math.round(t[o + 2] / q); let v = key.get(k); if (v === undefined) { v = nv++; key.set(k, v); } vid[j * 3 + c] = v; } }
    const p = new Int32Array(nv); for (let i = 0; i < nv; i++) p[i] = i; const fd = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
    for (let j = 0; j < faces.length; j++) { const a = fd(vid[j * 3]); p[fd(vid[j * 3 + 1])] = a; p[fd(vid[j * 3 + 2])] = a; }
    const C = new Map(), of = new Map(); for (let j = 0; j < faces.length; j++) { const r = fd(vid[j * 3]); let c = C.get(r); if (!c) { c = { faces: [], mn: [Infinity, Infinity, Infinity], mx: [-Infinity, -Infinity, -Infinity] }; C.set(r, c); } c.faces.push(faces[j]); of.set(faces[j], c);
      const i = faces[j] * 9; for (let k = 0; k < 9; k++) { const v = t[i + k], ax = k % 3; if (v < c.mn[ax]) c.mn[ax] = v; if (v > c.mx[ax]) c.mx[ax] = v; } }
    return { list: [...C.values()], of }; }
  function pieceAt(model, li, face, group) {
    const l = model.layers[li]; if (!l) return null; const t = l.tris, n = t.length / 9, f = UNIT_MM[model.units] || 1, q = 1 / f, tol = 20 / f;
    model._pc = model._pc || {}; let P = model._pc[li];
    if (!P || P.region) {
      if (n <= 600000) { const all = new Int32Array(n); for (let i = 0; i < n; i++) all[i] = i; P = piecesOf(t, all, q); model._pc[li] = P; }
      else { const i0 = face * 9, cx = (t[i0] + t[i0 + 3] + t[i0 + 6]) / 3, cy = (t[i0 + 1] + t[i0 + 4] + t[i0 + 7]) / 3, R = 30000 / f, near = [];
        for (let i = 0; i < n; i++) { const x = (t[i * 9] + t[i * 9 + 3] + t[i * 9 + 6]) / 3, y = (t[i * 9 + 1] + t[i * 9 + 4] + t[i * 9 + 7]) / 3; if (Math.abs(x - cx) < R && Math.abs(y - cy) < R) near.push(i); }
        P = piecesOf(t, Int32Array.from(near), q); P.region = true; } }
    const c = P.of.get(face); if (!c) return null; let set = [c];
    if (group) { const touch = (a, b) => [0, 1, 2].every((k) => a.mn[k] <= b.mx[k] + tol && b.mn[k] <= a.mx[k] + tol); const inS = new Set(set); let grew = true;
      while (grew) { grew = false; for (const p of P.list) { if (inS.has(p)) continue; if (set.some((s) => touch(s, p))) { inS.add(p); set.push(p); grew = true; } } if (set.length > 5000) break; } }
    const faces = []; set.forEach((p) => p.faces.forEach((x) => faces.push(x))); return { layer: li, faces, pieces: set.length }; }
  /* whole pieces that contain thin-wall sample points (pts in mm), to colour them in the viewer */
  function thinPieces(model, sel, pts) { const f = UNIT_MM[model.units] || 1, P = pts.map((p) => [p[0] / f, p[1] / f, p[2] / f]), out = [], cand = [], tol = 2 / f;
    sel.forEach((li) => { const l = model.layers[li]; if (!l || !l.tris.length || l.tris.length / 9 > 600000) return; model._pc = model._pc || {}; let Q = model._pc[li];
      if (!Q || Q.region) { const n = l.tris.length / 9, all = new Int32Array(n); for (let i = 0; i < n; i++) all[i] = i; Q = piecesOf(l.tris, all, 1 / f); model._pc[li] = Q; }
      Q.list.forEach((pc) => cand.push({ li, pc, v: (pc.mx[0] - pc.mn[0] + tol) * (pc.mx[1] - pc.mn[1] + tol) * (pc.mx[2] - pc.mn[2] + tol) })); });
    /* each thin point belongs to the smallest piece that contains it (a railing, not the roof it stands on) */
    const hit = new Set(); P.forEach((p) => { let best = null; for (const c of cand) { const pc = c.pc; if ([0, 1, 2].every((k) => p[k] >= pc.mn[k] - tol && p[k] <= pc.mx[k] + tol) && (!best || c.v < best.v)) best = c; } if (best) hit.add(best); });
    /* a big piece (a roof with a thin parapet) is marked only near the thin spots, not as a whole */
    let mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30]; cand.forEach((c) => { for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], c.pc.mn[k]); mx[k] = Math.max(mx[k], c.pc.mx[k]); } });
    const D = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1, R = D * 0.04;
    hit.forEach((c) => { const pc = c.pc, d = Math.hypot(pc.mx[0] - pc.mn[0], pc.mx[1] - pc.mn[1], pc.mx[2] - pc.mn[2]);
      if (d < D * 0.2) { out.push({ layer: c.li, faces: pc.faces }); return; }
      const t = model.layers[c.li].tris, near = P.filter((p) => [0, 1, 2].every((k) => p[k] >= pc.mn[k] - tol && p[k] <= pc.mx[k] + tol)), fs = [];
      pc.faces.forEach((f) => { const i = f * 9, x = (t[i] + t[i + 3] + t[i + 6]) / 3, y = (t[i + 1] + t[i + 4] + t[i + 7]) / 3, z = (t[i + 2] + t[i + 5] + t[i + 8]) / 3;
        if (near.some((p) => Math.abs(p[0] - x) < R && Math.abs(p[1] - y) < R && Math.abs(p[2] - z) < R)) fs.push(f); });
      if (fs.length) out.push({ layer: c.li, faces: fs }); });
    return out; }
  /* triangles of a selection, as one array (for highlighting) */
  function trisOf(model, sel) { let n = 0; sel.forEach((s) => { n += s.faces.length; }); const out = new Float32Array(n * 9); let k = 0;
    sel.forEach((s) => { const t = model.layers[s.layer].tris; s.faces.forEach((i) => { out.set(t.subarray(i * 9, i * 9 + 9), k * 9); k++; }); }); return out; }
  /* delete the selected triangles from a model (matched by their exact corners, so the same pick also works on the uncropped model).
     returns the new model and what was removed, for undo */
  function deleteSel(model, src, sel) { const keys = new Set(); const kOf = (t, i) => { let s = ''; for (let k = 0; k < 9; k++) s += t[i * 9 + k] + ','; return s; };
    sel.forEach((x) => { const t = src.layers[x.layer].tris; x.faces.forEach((i) => keys.add(kOf(t, i))); });
    const removed = {}; const layers = model.layers.map((l, li) => { const t = l.tris, n = t.length / 9, keep = [], gone = []; for (let i = 0; i < n; i++) (keys.has(kOf(t, i)) ? gone : keep).push(i); if (!gone.length) return l;
      const out = new Float32Array(keep.length * 9); keep.forEach((i, k) => out.set(t.subarray(i * 9, i * 9 + 9), k * 9)); const rm = new Float32Array(gone.length * 9); gone.forEach((i, k) => rm.set(t.subarray(i * 9, i * 9 + 9), k * 9)); removed[li] = rm;
      const nl = Object.assign({}, l, { tris: out, count: keep.length }); nl.vol = Math.abs(volume(out)); return nl; });
    return { model: Object.assign({}, model, { layers, _pc: null }), removed }; }
  /* the same, for a pick that was made on a model that the site has already changed (cut, closed or thickened). the corners there are not the corners of the file any more,
     so the original piece is found by its place: first by equal triangles, and if there are none, by the nearest surface within `reach`. whole pieces are removed, so nothing of them comes back after another cut */
  function deleteFrom(full, cur, sel, reach) { const pick = new Map(), d3 = (p, t, i) => { const a = [t[i], t[i + 1], t[i + 2]], ab = [t[i + 3] - a[0], t[i + 4] - a[1], t[i + 5] - a[2]], ac = [t[i + 6] - a[0], t[i + 7] - a[1], t[i + 8] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], dt = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      const d1 = dt(ab, ap), d2 = dt(ac, ap), aa = dt(ab, ab), bb = dt(ac, ac), m = dt(ab, ac), D = aa * bb - m * m; let u = D > 0 ? (bb * d1 - m * d2) / D : -1, v = D > 0 ? (aa * d2 - m * d1) / D : -1; const at = (x, y) => Math.hypot(ap[0] - ab[0] * x - ac[0] * y, ap[1] - ab[1] * x - ac[1] * y, ap[2] - ab[2] * x - ac[2] * y); if (u >= 0 && v >= 0 && u + v <= 1) return at(u, v);
      const cl = (x) => Math.max(0, Math.min(1, x)), e = [ab[0] - ac[0], ab[1] - ac[1], ab[2] - ac[2]], q = dt(e, e), w = q > 0 ? cl((d1 - d2 - m + bb) / q) : 0; return Math.min(at(aa > 0 ? cl(d1 / aa) : 0, 0), at(0, bb > 0 ? cl(d2 / bb) : 0), at(w, 1 - w)); };
    sel.forEach((x) => { const li = x.layer, T = full.layers[li] && full.layers[li].tris, t = cur.layers[li] && cur.layers[li].tris; if (!T || !t) return; const nT = T.length / 9, seeds = new Map(), key = (a, i) => { let s = ''; for (let k = 0; k < 9; k++) s += a[i * 9 + k] + ','; return s; };
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], K = new Set(); x.faces.forEach((i) => { K.add(key(t, i)); for (let k = 0; k < 9; k++) { const v = t[i * 9 + k]; if (v < mn[k % 3]) mn[k % 3] = v; if (v > mx[k % 3]) mx[k % 3] = v; } });
      const near = []; for (let i = 0; i < nT; i++) { let ok = true; for (let k = 0; k < 3 && ok; k++) { const a = T[i * 9 + k], b = T[i * 9 + 3 + k], c = T[i * 9 + 6 + k]; if (Math.max(a, b, c) < mn[k] - reach || Math.min(a, b, c) > mx[k] + reach) ok = false; } if (ok) near.push(i); }
      near.forEach((i) => { if (K.has(key(T, i))) seeds.set(i, 1); });
      if (!seeds.size) { const F = x.faces.map((i) => [i, normalOf(t, i * 9)[3]]).sort((a, b) => b[1] - a[1]).slice(0, 60), P = F.map(([i]) => [0, 1, 2].map((k) => (t[i * 9 + k] + t[i * 9 + 3 + k] + t[i * 9 + 6 + k]) / 3)); for (const lim of [reach * 0.02, reach]) { P.forEach((p) => { let b = lim, bi = -1; for (const i of near) { const d = d3(p, T, i * 9); if (d < b) { b = d; bi = i; } } if (bi >= 0) seeds.set(bi, (seeds.get(bi) || 0) + 1); }); if (seeds.size) break; } }
      let S = pick.get(li); if (!S) pick.set(li, S = new Set()); seeds.forEach((_, i) => { if (S.has(i)) return; const q = pieceAt(full, li, i, false); (q ? q.faces : [i]).forEach((g) => S.add(g)); }); if (!S.size) pick.delete(li); });
    if (!pick.size) return null; return deleteSel(full, full, [...pick].map(([layer, S]) => ({ layer, faces: [...S] }))); }
  function restore(model, removed) { const layers = model.layers.map((l, li) => { const r = removed[li]; if (!r) return l; const out = new Float32Array(l.tris.length + r.length); out.set(l.tris); out.set(r, l.tris.length);
      const nl = Object.assign({}, l, { tris: out, count: out.length / 9 }); nl.vol = Math.abs(volume(out)); return nl; }); return Object.assign({}, model, { layers, _pc: null }); }

  /* ---------- public ---------- */
  /* what is really too thin to print at 1:scale, and what is only a fine detail.
     - a wall, a roof or a slab that is thinner than `need` over a wide area: a plate. one side of it can be pushed.
     - a rod (a column, a mullion, a rail) that is thin all around: it can be scaled around its own axis.
     - everything else that is thin (mouldings, capitals, statues, dentils) is a detail on something bigger. it prints as it is, a bit softer, and is never touched.
     works on closed pieces only, in mm of the real model */
  function thinParts(model, sel, scale, target, only) {
    const f = UNIT_MM[model.units] || 1, need = (target || MIN_WALL * 1.04) * scale, idx = sel.filter((i) => model.layers[i] && model.layers[i].tris.length), t = concat(idx.map((i) => model.layers[i])); if (!t.length) return null; if (f !== 1) for (let i = 0; i < t.length; i++) t[i] *= f;
    const start = [], lOf = new Int32Array(t.length / 9); let acc = 0; idx.forEach((li, j) => { start.push(acc); const n = model.layers[li].tris.length / 9; lOf.fill(j, acc, acc + n); acc += n; });
    const bb = bbox(t), diag = Math.hypot(...bb.size) || 1, solid = span(0, 0.22, () => topology(t, diag)).solid, map = []; for (let i = 0; i < solid.length; i++) if (solid[i]) map.push(i); if (!map.length) return null;
    const nT = map.length, ts = new Float32Array(nT * 9); map.forEach((g, k) => ts.set(t.subarray(g * 9, g * 9 + 9), k * 9));
    const ids = weld(ts, Math.max(diag * 1e-6, 1e-9), (k) => lOf[map[k]]).ids, M = 4294967296, ek = (a, b) => (a < b ? a * M + b : b * M + a);
    const N = new Float64Array(nT * 3), AR = new Float64Array(nT), ed = new Map(), par = new Int32Array(nT).map((_, i) => i), find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let i = 0; i < nT; i++) { if (!(i & 4095)) pg(0.25 + 0.1 * i / nT); const n = normalOf(ts, i * 9); if (n[3]) { AR[i] = n[3]; N[i * 3] = n[0]; N[i * 3 + 1] = n[1]; N[i * 3 + 2] = n[2]; } const a = ids[i * 3], b = ids[i * 3 + 1], c = ids[i * 3 + 2]; if (a === b || b === c || a === c) continue; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const e = ek(p, q), g = ed.get(e); if (g) { g.push(i); const x = find(g[0]), y = find(i); if (x !== y) par[x] = y; } else ed.set(e, [i]); } }
    const nb = (i, j) => { const q = ed.get(ek(ids[i * 3 + j], ids[i * 3 + (j + 1) % 3])); return q && q.length === 2 ? (q[0] === i ? q[1] : q[0]) : -1; }, dn = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
    const F = new Int32Array(nT).fill(-1), fac = []; for (let s0 = 0; s0 < nT; s0++) { if (!(s0 & 1023)) pg(0.35 + 0.08 * s0 / nT); if (F[s0] >= 0 || !AR[s0]) continue; const id = fac.length, st = [s0]; F[s0] = id; fac.push({ c: 0, thin: 0 }); while (st.length) { const i = st.pop(); for (let j = 0; j < 3; j++) { const m = nb(i, j); if (m >= 0 && F[m] < 0 && AR[m] && dn(m, s0) > 0.9998) { F[m] = id; st.push(m); } } } }
    /* a face can only be part of a wide plate or a rod if the smooth surface around it is large enough. mouldings and capitals are skipped, which also saves most of the time */
    const sh = new Map(); for (let i = 0; i < nT; i++) { if (!AR[i]) continue; const r = find(i); let S = sh.get(r); if (!S) sh.set(r, S = { f: [], a: 0, thin: 0, d: Infinity }); S.f.push(i); S.a += AR[i]; }
    const skip = new Uint8Array(nT); { const seen = new Uint8Array(nT); for (let s0 = 0; s0 < nT; s0++) { if (!(s0 & 1023)) pg(0.43 + 0.1 * s0 / nT); if (seen[s0] || !AR[s0]) continue; const L = [s0]; let A = AR[s0]; seen[s0] = 1; for (let k = 0; k < L.length; k++) for (let j = 0; j < 3; j++) { const m = nb(L[k], j); if (m >= 0 && !seen[m] && AR[m] && dn(L[k], m) > 0.8) { seen[m] = 1; A += AR[m]; L.push(m); } } if (A < 6 * scale * scale) L.forEach((i) => { skip[i] = 1; }); else if (only && !only.has(idx[lOf[map[s0]]])) L.forEach((i) => { skip[i] = 1; }); else if (L.length > 2500) { const st = Math.ceil(L.length / 1500); L.forEach((i, k) => { if (k % st) skip[i] = 2; }); } } }
    sh.forEach((S) => { S.B = box3(ts, S.f, AR); const b = S.B.s; S.rod = b[0] >= 3 * need && b[1] < 2 * need && b[0] >= 3 * b[1]; if (only && !only.has(idx[lOf[map[S.f[0]]]])) S.rod = false; if (S.rod) S.f.forEach((i) => { if (skip[i] === 1) skip[i] = 0; }); });
    const smp = span(0.55, 0.92, () => thickness(ts, bbox(ts), 20000, true, need, skip)), tc = new Int32Array(nT), tn = new Int32Array(nT), td = new Float64Array(nT).fill(Infinity), th = new Int32Array(nT).fill(-1); let nThin = 0;
    smp.forEach((x) => { const g = fac[F[x.f]]; if (!g) return; g.c++; tc[x.f]++; if (x.d < need * 0.96) { nThin++; g.thin++; tn[x.f]++; if (x.d < td[x.f]) { td[x.f] = x.d; th[x.f] = x.h; } } });
    /* a very finely meshed surface is measured on part of its faces; the faces between them take the answer of the nearest one */
    { let q = []; for (let i = 0; i < nT; i++) if (tc[i]) q.push(i); while (q.length) { const w = []; q.forEach((i) => { for (let j = 0; j < 3; j++) { const m = nb(i, j); if (m < 0 || skip[m] !== 2 || tc[m] || dn(i, m) <= 0.8) continue; tc[m] = 1; if (tn[i]) { tn[m] = 1; td[m] = td[i]; th[m] = th[i]; } w.push(m); const g = fac[F[m]]; if (F[m] !== F[i]) { g.c++; if (tn[i]) g.thin++; } } }); q = w; } }
    const res = { f, need, idx, start, lOf, map, ts, ids, nT, N, AR, nb, ek, ed, F, zmin: bb.mn[2], rods: [], plates: [], small: 0, minD: Infinity }; if (!nThin) return res;
    /* rods: whole pieces, thin all around */
    for (let i = 0; i < nT; i++) { if (!AR[i]) continue; const S = sh.get(find(i)); if (tn[i]) { S.thin += AR[i] * tn[i] / Math.max(1, tc[i]); if (td[i] < S.d) S.d = td[i]; } }
    const inRod = new Uint8Array(nT); sh.forEach((S) => { if (!S.rod || S.thin < S.a * 0.75) return; const B = S.B; const k = [1, 1, 1].map((_, q) => (q && B.s[q] < need ? need / Math.max(1e-9, B.s[q]) : 1)); if (Math.max(k[1], k[2]) < 1.02 || Math.max(k[1], k[2]) > 3) return; S.f.forEach((i) => { inRod[i] = 1; }); res.rods.push({ f: S.f, B, k, d: S.d }); });
    /* plates: thin faces that continue each other */
    const cand = new Uint8Array(nT); for (let i = 0; i < nT; i++) { if (!AR[i] || inRod[i]) continue; const g = fac[F[i]]; if (g.thin >= g.c * 0.35 && g.thin || tc[i] > 1 && tn[i] >= tc[i] * 0.7) cand[i] = 1; }
    const P = new Int32Array(nT).fill(-1), all = []; for (let s0 = 0; s0 < nT; s0++) { if (!cand[s0] || P[s0] >= 0) continue; const id = all.length, L = [s0]; P[s0] = id; for (let k = 0; k < L.length; k++) for (let j = 0; j < 3; j++) { const m = nb(L[k], j); if (m >= 0 && cand[m] && P[m] < 0 && dn(L[k], m) > 0.8) { P[m] = id; L.push(m); } }
      let A = 0, x = 0, y = 0, z = 0, cx = 0, cy = 0, cz = 0; const ds = []; L.forEach((i) => { const a = AR[i], o = i * 9; A += a; x += N[i * 3] * a; y += N[i * 3 + 1] * a; z += N[i * 3 + 2] * a; cx += a * (ts[o] + ts[o + 3] + ts[o + 6]) / 3; cy += a * (ts[o + 1] + ts[o + 4] + ts[o + 7]) / 3; cz += a * (ts[o + 2] + ts[o + 5] + ts[o + 8]) / 3; if (tn[i]) ds.push([td[i], a]); });
      const m = Math.hypot(x, y, z), B = box3(ts, L, AR), wide = A / Math.max(1e-9, B.s[0]); ds.sort((a, b) => a[0] - b[0]); let w = 0; const W = ds.reduce((q, v) => q + v[1], 0); let d = ds.length ? ds[0][0] : need; for (const v of ds) { w += v[1]; d = v[0]; if (w >= W * 0.2) break; }
      all.push({ f: L, A, n: m ? [x / m, y / m, z / m] : [0, 0, 1], c: [cx / A, cy / A, cz / A], d, wide, ok: wide >= 2 * scale && A >= 6 * scale * scale && m / A >= 0.35, root: find(s0) }); }
    /* of the two sides of a plate only one moves: the underside of a roof or a floor, the inner side of an outer wall. the side that is seen stays exactly where it was drawn */
    const cen = [(bb.mn[0] + bb.mx[0]) / 2, (bb.mn[1] + bb.mx[1]) / 2], sbox = new Map(); const mid = (p) => { let c = sbox.get(p.root); if (!c) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; sh.get(p.root).f.forEach((i) => { for (let v = i * 9; v < i * 9 + 9; v += 3) { x0 = Math.min(x0, ts[v]); x1 = Math.max(x1, ts[v]); y0 = Math.min(y0, ts[v + 1]); y1 = Math.max(y1, ts[v + 1]); } }); c = Math.min(x1 - x0, y1 - y0) > 5 * need ? [(x0 + x1) / 2, (y0 + y1) / 2] : cen; sbox.set(p.root, c); } return c; };
    const good = all.filter((p) => p.ok); good.forEach((p) => { const c = mid(p); p.pref = p.n[2] > 0.3 ? -2 : p.n[2] < -0.3 ? (p.c[2] - bb.mn[2] < need * 0.2 ? -3 : 2) : (p.c[0] - c[0]) * p.n[0] + (p.c[1] - c[1]) * p.n[1] < 0 ? 1 : -1; });
    const move = new Uint8Array(all.length); good.sort((a, b) => b.pref - a.pref || b.A - a.A).forEach((p) => { let c = 0, q = 0; p.f.forEach((i) => { if (!tn[i]) return; q += AR[i]; const h = th[i]; if (h >= 0 && P[h] >= 0 && move[P[h]]) c += AR[i]; }); if (c < q * 0.5) { move[P[p.f[0]]] = 1; res.plates.push(p); } });
    const done = new Uint8Array(nT); res.plates.forEach((p) => p.f.forEach((i) => { done[i] = 1; const h = th[i]; if (h >= 0) done[h] = 1; })); res.good = good;
    /* what stays thin on purpose */ let sa = 0; const pts = []; smp.forEach((x) => { if (x.d >= need * 0.96) return; const p = P[x.f]; if (inRod[x.f] || p >= 0 && all[p].ok) { if (x.d < res.minD) res.minD = x.d; if (pts.length < 400) pts.push(x.p); } else sa++; }); res.small = sa; res.pts = pts; res.count = res.rods.length + res.plates.length;
    return res; }
  /* a box around triangles, along their own main directions. s = the three sizes, from long to short */
  function box3(t, L, AR) { let A = 0; const c = [0, 0, 0], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; L.forEach((i) => { for (let v = 0; v < 3; v++) { const a = AR[i] / 3; A += a; for (let k = 0; k < 3; k++) c[k] += a * t[i * 9 + v * 3 + k]; } }); for (let k = 0; k < 3; k++) c[k] /= A || 1;
    L.forEach((i) => { for (let v = 0; v < 3; v++) { const p = [0, 1, 2].map((k) => t[i * 9 + v * 3 + k] - c[k]), a = AR[i] / 3; for (let k = 0; k < 3; k++) for (let m = 0; m < 3; m++) C[k][m] += a * p[k] * p[m]; } });
    /* Jacobi */ const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let it = 0; it < 24; it++) { let p = 0, q = 1; if (Math.abs(C[0][2]) > Math.abs(C[p][q])) { p = 0; q = 2; } if (Math.abs(C[1][2]) > Math.abs(C[p][q])) { p = 1; q = 2; } if (Math.abs(C[p][q]) < 1e-12 * (C[0][0] + C[1][1] + C[2][2])) break; const h = (C[q][q] - C[p][p]) / (2 * C[p][q]), tt = (h >= 0 ? 1 : -1) / (Math.abs(h) + Math.sqrt(h * h + 1)), co = 1 / Math.sqrt(tt * tt + 1), si = tt * co;
      for (let k = 0; k < 3; k++) { const a = C[k][p], b = C[k][q]; C[k][p] = co * a - si * b; C[k][q] = si * a + co * b; } for (let k = 0; k < 3; k++) { const a = C[p][k], b = C[q][k]; C[p][k] = co * a - si * b; C[q][k] = si * a + co * b; } for (let k = 0; k < 3; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = co * a - si * b; V[k][q] = si * a + co * b; } }
    const ax = [0, 1, 2].map((k) => { const u = [V[0][k], V[1][k], V[2][k]]; let lo = Infinity, hi = -Infinity; L.forEach((i) => { for (let v = 0; v < 3; v++) { const d = u[0] * t[i * 9 + v * 3] + u[1] * t[i * 9 + v * 3 + 1] + u[2] * t[i * 9 + v * 3 + 2]; if (d < lo) lo = d; if (d > hi) hi = d; } }); return { u, s: hi - lo, m: (hi + lo) / 2 }; }).sort((a, b) => b.s - a.s);
    return { u: ax.map((a) => a.u), s: ax.map((a) => a.s), m: ax.map((a) => a.m) }; }
  /* thicken only what thinParts found, without bending anything: one side of a plate is pushed straight along its own direction, like Push/Pull, and new side faces close the step.
     every other corner of the model stays where it is. a rod is scaled around its axis. returns the new model, and the pieces that changed */
  function thicken(model, sel, scale, target) { let cur = model, res = null; const all = new Map(); let tp = null, only = null;
    /* a second round for what is thin because of a neighbour that just moved. only layers that had something thin are measured again */
    for (let k = 0; k < 3; k++) { tp = thinParts(cur, sel, scale, target, only); if (!tp || !tp.count || k === 2) break; const r = thickenOnce(cur, scale, tp); if (!r) break; cur = r.model; r.changed.forEach((c) => { const s = all.get(c.layer) || new Set(); c.faces.forEach((x) => s.add(x)); all.set(c.layer, s); }); if (!res) res = { pieces: r.pieces, maxMove: r.maxMove, small: r.small }; else res.maxMove = Math.max(res.maxMove, r.maxMove); only = new Set(all.keys()); }
    return res ? Object.assign(res, { model: cur, tp, changed: [...all].map(([layer, s]) => ({ layer, faces: [...s] })) }) : null; }
  function thickenOnce(model, scale, R) {
    if (!R || !R.count) return null; const { f, need, idx, start, lOf, map, ts, ids, nT, N, F } = R, out = {}, extra = {}, chg = {}; let maxMove = 0;
    const T = (li) => out[li] || (out[li] = new Float32Array(model.layers[li].tris)), at = (i) => { const g = map[i], j = lOf[g]; return [idx[j], g - start[j]]; }, mark = (li, k) => (chg[li] || (chg[li] = new Set())).add(k);
    R.rods.forEach((r) => r.f.forEach((i) => { const [li, k] = at(i), o = T(li); mark(li, k); for (let v = 0; v < 3; v++) { const p = [ts[i * 9 + v * 3], ts[i * 9 + v * 3 + 1], ts[i * 9 + v * 3 + 2]], d = [0, 0, 0]; for (let q = 1; q < 3; q++) { if (r.k[q] === 1) continue; const u = r.B.u[q], w = (p[0] * u[0] + p[1] * u[1] + p[2] * u[2] - r.B.m[q]) * (r.k[q] - 1); for (let c = 0; c < 3; c++) d[c] += w * u[c]; } maxMove = Math.max(maxMove, Math.hypot(d[0], d[1], d[2])); for (let c = 0; c < 3; c++) o[k * 9 + v * 3 + c] = (p[c] + d[c]) / f; } }));
    /* plates that meet (the inner corner of two walls) are pushed together, so the corner stays sharp */
    const O = new Float64Array(nT); R.plates.forEach((p) => p.f.forEach((i) => { O[i] = need - p.d; })); const G = new Int32Array(nT).fill(-1); let ng = 0; for (let s0 = 0; s0 < nT; s0++) { if (!O[s0] || G[s0] >= 0) continue; const st = [s0]; G[s0] = ng; while (st.length) { const i = st.pop(); for (let j = 0; j < 3; j++) { const m = R.nb(i, j); if (m >= 0 && O[m] && G[m] < 0) { G[m] = ng; st.push(m); } } } ng++; }
    const VF = new Map(), vk = (v, g) => v * 1048576 + g; for (let i = 0; i < nT; i++) { if (G[i] < 0) continue; for (let c = 0; c < 3; c++) { const k = vk(ids[i * 3 + c], G[i]); let L = VF.get(k); if (!L) VF.set(k, L = []); if (!L.some((q) => N[q * 3] * N[i * 3] + N[q * 3 + 1] * N[i * 3 + 1] + N[q * 3 + 2] * N[i * 3 + 2] > 0.99999)) L.push(i); } }
    const mv = new Map(); VF.forEach((L, k) => { const d = [0, 0, 0]; let mo = 0; for (let it = 0; it < (L.length > 1 ? 60 : 1); it++) for (const i of L) { const r = O[i] - (d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2]); d[0] += r * N[i * 3]; d[1] += r * N[i * 3 + 1]; d[2] += r * N[i * 3 + 2]; if (O[i] > mo) mo = O[i]; } const m = Math.hypot(d[0], d[1], d[2]); if (m > mo * 1.75) for (let c = 0; c < 3; c++) d[c] *= mo * 1.75 / m; mv.set(k, d); });
    for (let i = 0; i < nT; i++) { if (G[i] < 0) continue; const [li, k] = at(i), o = T(li), Q = [0, 1, 2].map((c) => { const d = mv.get(vk(ids[i * 3 + c], G[i])), p = [ts[i * 9 + c * 3], ts[i * 9 + c * 3 + 1], ts[i * 9 + c * 3 + 2]]; maxMove = Math.max(maxMove, O[i]); return [p, [p[0] + d[0], p[1] + d[1], p[2] + d[2]]]; }); mark(li, k);
      for (let c = 0; c < 3; c++) { for (let x = 0; x < 3; x++) o[k * 9 + c * 3 + x] = Q[c][1][x] / f; const m = R.nb(i, c); if (m >= 0 && G[m] === G[i]) continue; const [a, a2] = Q[c], [b, b2] = Q[(c + 1) % 3]; (extra[li] || (extra[li] = [])).push(...a, ...b, ...b2, ...a, ...b2, ...a2); } }
    const changed = []; let pieces = 0; const layers = model.layers.map((l, li) => { if (!out[li]) return l; const e = extra[li] || [], n = out[li].length / 9, o = new Float32Array(out[li].length + e.length); o.set(out[li]); for (let i = 0; i < e.length; i++) o[out[li].length + i] = e[i] / f; for (let i = 0; i < e.length / 9; i++) chg[li].add(n + i);
      const all = Int32Array.from({ length: n }, (_, i) => i), P = piecesOf(l.tris, all, 1 / f), fs = [...chg[li]]; pieces += new Set(fs.filter((x) => x < n).map((x) => P.of.get(x))).size; changed.push({ layer: li, faces: fs }); return Object.assign({}, l, { tris: o, count: o.length / 9, vol: Math.abs(volume(o)) }); });
    return { model: Object.assign({}, model, { layers, _pc: null }), changed, pieces, small: R.small, maxMove: maxMove / scale }; }
  /* ---- automatic repair: close openings, and give sheets without thickness a real thickness ----
     works on closed copies in millimetres of the real model. per connected piece (shell):
     a flat piece or an open sheet -> a slab `need` thick around it; a body with openings -> each opening gets a lid */
  function triPoly(outer, holes) { /* 2D polygon with holes -> index triples into [].concat(outer, ...holes). null if it cannot be cut cleanly */
    const pts = [].concat(outer, ...holes), ar = (I) => { let s = 0; for (let i = 0, j = I.length - 1; i < I.length; j = i++) s += pts[I[j]][0] * pts[I[i]][1] - pts[I[i]][0] * pts[I[j]][1]; return s / 2; };
    const cr = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]); let I = outer.map((_, i) => i), off = outer.length, want = 0; if (ar(I) < 0) I.reverse(); want = ar(I); const total = want;
    const H = holes.map((h) => { const q = h.map((_, i) => off + i); off += h.length; if (ar(q) > 0) q.reverse(); want += ar(q); return q; }).sort((a, b) => Math.max(...b.map((i) => pts[i][0])) - Math.max(...a.map((i) => pts[i][0])));
    const segX = (a, b, c, d) => { const s = (p, q) => pts[p][0] === pts[q][0] && pts[p][1] === pts[q][1]; if (s(a, c) || s(a, d) || s(b, c) || s(b, d)) return false; const d1 = cr(a, b, c), d2 = cr(a, b, d), d3 = cr(c, d, a), d4 = cr(c, d, b); return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)); };
    for (let h = 0; h < H.length; h++) { const q = H[h]; let best = null; /* join the hole to the outline with the shortest bridge that crosses nothing */ const rest = H.slice(h + 1), cand = []; for (let i = 0; i < I.length; i++) for (let j = 0; j < q.length; j++) cand.push([Math.hypot(pts[I[i]][0] - pts[q[j]][0], pts[I[i]][1] - pts[q[j]][1]), i, j]); cand.sort((a, b) => a[0] - b[0]);
      const hits = (a, b, R) => { for (let k = 0; k < R.length; k++) if (segX(a, b, R[k], R[(k + 1) % R.length])) return true; return false; };
      for (const c of cand.slice(0, 400)) { const a = I[c[1]], b = q[c[2]]; if (hits(a, b, I) || hits(a, b, q) || rest.some((r) => hits(a, b, r))) continue; const p = I[(c[1] + I.length - 1) % I.length], n = I[(c[1] + 1) % I.length], conv = cr(p, a, n) >= 0, in1 = cr(a, b, p) >= 0, in2 = cr(a, n, b) >= 0; if (conv ? !(in1 && in2) : !(in1 || in2)) continue; best = c; break; }
      if (!best) return null; const [, i, j] = best; I = I.slice(0, i + 1).concat(q.slice(j), q.slice(0, j + 1), I.slice(i)); }
    const T = [], eps = Math.abs(total) * 1e-12; let guard = I.length * 2;
    while (I.length > 3 && guard-- > 0) { let cut = -1, bs = -1; const n = I.length; for (let i = 0; i < n; i++) { const a = I[(i + n - 1) % n], b = I[i], c = I[(i + 1) % n], A = cr(a, b, c); if (A < -eps) continue; let ok = true;
          if (A > eps) for (let k = 0; k < n && ok; k++) { const p = I[k]; if (p === a || p === b || p === c) continue; const P = pts[p]; if ([a, b, c].some((v) => pts[v][0] === P[0] && pts[v][1] === P[1])) continue; if (cr(a, b, p) >= -eps && cr(b, c, p) >= -eps && cr(c, a, p) >= -eps) ok = false; }
          if (!ok) continue; const l = Math.max(Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]), Math.hypot(pts[c][0] - pts[b][0], pts[c][1] - pts[b][1]), Math.hypot(pts[a][0] - pts[c][0], pts[a][1] - pts[c][1])), s = A / (l * l || 1); if (s > bs) { bs = s; cut = i; } if (n > 60 && s > 0.2) break; }
      if (cut < 0) return null; const m = I.length; T.push([I[(cut + m - 1) % m], I[cut], I[(cut + 1) % m]]); I.splice(cut, 1); }
    if (I.length === 3) T.push(I); const got = T.reduce((s, q) => s + cr(q[0], q[1], q[2]) / 2, 0); return Math.abs(got - want) <= Math.abs(total) * 1e-6 + 1e-9 ? T : null; }
  /* a lid can meet an opening of a neighbour, so it runs again until nothing is left to close. changed = faces that were not in the file */
  function repair(model, sel, scale) { let cur = model, closed = 0, sheets = 0, own = null; for (let k = 0; k < 5; k++) { const r = repairOnce(cur, sel, scale, own); if (!r) break; cur = r.model; own = r.own; closed += r.closed; sheets += r.sheets; } if (cur === model) return null; cur = dropEmpty(cur, sel, own);
    const changed = []; sel.forEach((li) => { const a = model.layers[li], b = cur.layers[li]; if (!a || a === b) return; const key = (t, i) => t.subarray(i * 9, i * 9 + 9).join(), had = new Set(); for (let i = 0; i < a.tris.length / 9; i++) had.add(key(a.tris, i)); const faces = []; for (let i = 0; i < b.tris.length / 9; i++) if (!had.has(key(b.tris, i))) faces.push(i); changed.push({ layer: li, faces }); });
    return { model: cur, changed, closed, sheets }; }
  /* two lids can land on each other (two hollow boxes side by side). nothing is between them, so they are not a body and are taken out. faces of the file are never touched */
  function dropEmpty(model, sel, own) { const idx = sel.filter((i) => model.layers[i] && model.layers[i].tris.length), t = concat(idx.map((i) => model.layers[i])), nT = t.length / 9, mine = new Uint8Array(nT), base = []; let g = 0; idx.forEach((li) => { const n = model.layers[li].tris.length / 9, k = own && own.has(li) ? own.get(li) : n; base.push(g); mine.fill(1, g, g + k); g += n; });
    const diag = Math.hypot(...bbox(t).size) || 1, ids = weld(t, Math.max(diag * 1e-6, 1e-9)).ids, M = 4294967296, ed = new Map(), par = new Int32Array(nT).map((_, i) => i), find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let i = 0; i < nT; i++) for (let j = 0; j < 3; j++) { const a = ids[i * 3 + j], b = ids[i * 3 + (j + 1) % 3]; if (a === b) continue; const e = a < b ? a * M + b : b * M + a, q = ed.get(e); if (q === undefined) ed.set(e, i); else { const x = find(q), y = find(i); if (x !== y) par[x] = y; } }
    const S = new Map(); for (let i = 0; i < nT; i++) { const r = find(i); let q = S.get(r); if (q === undefined) S.set(r, q = { f: [], ok: true, n: null }); if (!q.ok) continue; if (mine[i]) { q.ok = false; q.f = []; continue; } const n = normalOf(t, i * 9); if (!q.n && n[3]) q.n = n; q.f.push(i); }
    const gone = new Uint8Array(nT); let any = false; S.forEach((q) => { if (!q.ok || !q.n) return; const o = q.f[0] * 9, lim = Math.max(diag * 1e-6, 1e-9); for (const i of q.f) for (let k = 0; k < 9; k += 3) if (Math.abs((t[i * 9 + k] - t[o]) * q.n[0] + (t[i * 9 + k + 1] - t[o + 1]) * q.n[1] + (t[i * 9 + k + 2] - t[o + 2]) * q.n[2]) > lim) return; q.f.forEach((i) => { gone[i] = 1; }); any = true; }); if (!any) return model;
    const layers = model.layers.slice(); idx.forEach((li, j) => { const T = model.layers[li].tris, n = T.length / 9, k = []; for (let i = 0; i < n; i++) if (!gone[base[j] + i]) k.push(i); if (k.length === n) return; const o = new Float32Array(k.length * 9); k.forEach((i, x) => o.set(T.subarray(i * 9, i * 9 + 9), x * 9)); layers[li] = Object.assign({}, model.layers[li], { tris: o, count: k.length, vol: Math.abs(volume(o)) }); }); return Object.assign({}, model, { layers, _pc: null }); }
  function repairOnce(model, sel, scale, own) { /* own: layer -> how many of its first faces come from the file. faces that the repair added are never thickened again */
    const f = UNIT_MM[model.units] || 1, need = MIN_WALL * 1.04 * scale, idx = sel.filter((i) => model.layers[i] && model.layers[i].tris.length), t = concat(idx.map((i) => model.layers[i])); if (!t.length) return null; if (f !== 1) for (let i = 0; i < t.length; i++) t[i] *= f;
    const nT = t.length / 9, lay = new Int32Array(nT), base = {}; { let a = 0; idx.forEach((li) => { const n = model.layers[li].tris.length / 9; base[li] = a; lay.fill(li, a, a + n); a += n; }); }
    const diag = Math.hypot(...bbox(t).size) || 1, tol = Math.max(diag * 1e-6, 1e-9), W = weld(t, tol), ids = W.ids, pos = new Array(W.n); for (let v = 0; v < W.n; v++) { const i = W.first[v] * 3; pos[v] = [t[i], t[i + 1], t[i + 2]]; }
    const M = 4294967296, ek = (a, b) => (a < b ? a * M + b : b * M + a), ed = new Map(), par = new Int32Array(nT).map((_, i) => i), find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let i = 0; i < nT; i++) { const a = ids[i * 3], b = ids[i * 3 + 1], c = ids[i * 3 + 2]; if (a === b || b === c || a === c) continue; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const e = ek(p, q), g = ed.get(e); if (g) { g.push(i); const x = find(g[0]), y = find(i); if (x !== y) par[x] = y; } else ed.set(e, [i]); } }
    const sh = new Map(); for (let i = 0; i < nT; i++) { if (ids[i * 3] === ids[i * 3 + 1] || ids[i * 3 + 1] === ids[i * 3 + 2] || ids[i * 3] === ids[i * 3 + 2]) continue; const r = find(i); let s = sh.get(r); if (!s) sh.set(r, s = { f: [], open: [], over: 0 }); s.f.push(i); } let nOpen = 0; ed.forEach((g) => { const s = sh.get(find(g[0])); if (g.length === 1) { s.open.push(g[0]); nOpen++; } else if (g.length > 2) s.over++; });
    if (nOpen > 60000) return null; const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
    const fn = (i) => cross(sub(pos[ids[i * 3 + 1]], pos[ids[i * 3]]), sub(pos[ids[i * 3 + 2]], pos[ids[i * 3]])), drop = new Uint8Array(nT), add = new Map(), put = (li, a, b, c) => { let o = add.get(li); if (!o) add.set(li, o = []); o.push(...a, ...b, ...c); }; let closed = 0, sheets = 0, left = 0;
    /* a slab around a set of triangles [[a,b,c],...]; vertices move along their normals, sides are added along the free edges */
    const slab = (T, li) => { const es = new Map(), vn = new Map(); T.forEach((q) => { const n = cross(sub(pos[q[1]], pos[q[0]]), sub(pos[q[2]], pos[q[0]])), l = len(n); if (!l) return; const u = [n[0] / l, n[1] / l, n[2] / l]; q.forEach((v) => { let L = vn.get(v); if (!L) vn.set(v, L = []); if (!L.some((x) => dot(x, u) > 0.9998)) L.push(u); }); for (let j = 0; j < 3; j++) { const e = ek(q[j], q[(j + 1) % 3]), g = es.get(e); if (g) g.push([q[j], q[(j + 1) % 3]]); else es.set(e, [[q[j], q[(j + 1) % 3]]]); } });
      /* the side that is seen stays where it was drawn: the top of a roof, the outside of a wall. all the thickness goes to the other side */
      let sg = 0; T.forEach((q) => { const n = cross(sub(pos[q[1]], pos[q[0]]), sub(pos[q[2]], pos[q[0]])), p = pos[q[0]]; sg += Math.abs(n[2]) > 0.3 * len(n) ? n[2] * 3 : ((p[0] - mid[0]) * n[0] + (p[1] - mid[1]) * n[1]) / diag; }); if (T.some((q) => pos[q[0]][2] - mid[2] > need * 0.2 || pos[q[1]][2] - mid[2] > need * 0.2) === false) sg = -sg; if (sg < 0) T = T.map((q) => [q[0], q[2], q[1]]), vn.forEach((L) => { for (let k = 0; k < L.length; k++) L[k] = [-L[k][0], -L[k][1], -L[k][2]]; }), es.forEach((g) => { for (let k = 0; k < g.length; k++) g[k] = [g[k][1], g[k][0]]; });
      const h = need, up = new Map(), dn = new Map(); vn.forEach((L, v) => { const d = [0, 0, 0]; for (let k = 0; k < (L.length > 1 ? 40 : 1); k++) L.forEach((n) => { const r = h - dot(d, n); d[0] += r * n[0]; d[1] += r * n[1]; d[2] += r * n[2]; }); const m = len(d); if (m > h * 2.5) for (let k = 0; k < 3; k++) d[k] *= h * 2.5 / m; const p = pos[v]; /* 0.003 mm in print from the drawn surface, so the new solid is not glued to a neighbour that ends on the same line */ up.set(v, [p[0] - d[0] * 0.003, p[1] - d[1] * 0.003, p[2] - d[2] * 0.003]); dn.set(v, [p[0] - d[0], p[1] - d[1], p[2] - d[2]]); });
      T.forEach((q) => { if (!up.has(q[0]) || !up.has(q[1]) || !up.has(q[2])) return; put(li, up.get(q[0]), up.get(q[1]), up.get(q[2])); put(li, dn.get(q[0]), dn.get(q[2]), dn.get(q[1])); }); es.forEach((g) => { if (!(g.length % 2)) return; /* faces that lie on each other share an edge three times: it still needs its side */ let g0 = g[0]; if (g.length > 1) { const fw = g.filter((q) => q[0] === g[0][0]).length; if (fw * 2 < g.length) g0 = [g0[1], g0[0]]; } const [a, b] = g0; put(li, dn.get(a), dn.get(b), up.get(b)); put(li, dn.get(a), up.get(b), up.get(a)); }); };
    const mid = (() => { const b = bbox(t); return [(b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2, b.mn[2]]; })(); const caps = []; /* openings to close: {loop, n, d, li} */
    sh.forEach((s) => { const li = lay[s.f[0]]; let nm = null, big = 0; s.f.forEach((i) => { const n = fn(i), l = len(n); if (l > big) { big = l; nm = [n[0] / l, n[1] / l, n[2] / l]; } }); if (!nm) return; const p0 = pos[ids[s.f[0] * 3]], ft = Math.max(diag * 1e-7, 0.05), flat = s.f.every((i) => [0, 1, 2].every((j) => Math.abs(dot(sub(pos[ids[i * 3 + j]], p0), nm)) <= ft)); if (!flat && !s.open.length) return; const lidsOnly = !!own && s.f.some((i) => i - base[lay[i]] >= (own.has(lay[i]) ? own.get(lay[i]) : Infinity)); if (flat && lidsOnly) return;
      /* a body that is almost closed (its open edges are short next to its surface) is a solid with cracks: only the openings are closed, it is never turned into sheets */
      let solidish = lidsOnly; if (!flat && !solidish) { let ar = 0, pe = 0; s.f.forEach((i) => { ar += len(fn(i)) / 2; }); s.open.forEach((i) => { for (let j = 0; j < 3; j++) { const a = ids[i * 3 + j], b = ids[i * 3 + (j + 1) % 3]; if (ed.get(ek(a, b)).length === 1) pe += len(sub(pos[a], pos[b])); } }); solidish = pe * pe < ar; }
      const ext = (() => { const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30]; s.f.forEach((i) => { for (let j = 0; j < 3; j++) { const p = pos[ids[i * 3 + j]]; for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; } } }); return len(sub(mx, mn)); })();
      if (flat) { const seen = new Set(), T = []; s.f.forEach((i) => { let q = [ids[i * 3], ids[i * 3 + 1], ids[i * 3 + 2]]; if (dot(fn(i), nm) < 0) q = [q[0], q[2], q[1]]; const k = q.slice().sort((a, b) => a - b).join(); if (!seen.has(k)) { seen.add(k); T.push(q); } drop[i] = 1; }); slab(T, li); sheets++; return; }
      /* outlines of the openings */
      const nx = new Map(); s.open.forEach((i) => { for (let j = 0; j < 3; j++) { const a = ids[i * 3 + j], b = ids[i * 3 + (j + 1) % 3]; if (ed.get(ek(a, b)).length !== 1) continue; if (!nx.has(b)) nx.set(b, []); if (!nx.get(b).includes(a)) nx.get(b).push(a); } }); const loops = []; let bad = false;
      nx.forEach((L, s0) => { while (nx.get(s0).length) { const loop = [s0]; let v = nx.get(s0).pop(), g = 0; while (v !== s0 && g++ < 200000) { const k = loop.indexOf(v); if (k > 0 && loop.length < 5000) { loops.push(loop.splice(k)); } loop.push(v); const o = nx.get(v); if (!o || !o.length) { bad = true; break; } v = o.pop(); } if (loop.length > 2) loops.push(loop); else if (loop.length === 2) bad = true; if (bad && !solidish) break; } });
      const info = loops.map((L) => { const n = [0, 0, 0], c = [0, 0, 0]; let per = 0; L.forEach((v, i) => { const a = pos[v], b = pos[L[(i + 1) % L.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); per += len(sub(a, b)); for (let k = 0; k < 3; k++) c[k] += a[k] / L.length; }); const l = len(n), u = l > per * per * 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : null; let dev = 0; if (u) L.forEach((v) => { dev = Math.max(dev, Math.abs(dot(sub(pos[v], c), u))); }); return { L, u, c, per, dev, size: per / 2 }; });
      const lid = (q) => !q.u || q.dev < Math.max(0.03 * scale, 0.02 * q.size) || q.size < 0.35 * ext;
      if (solidish) { info.filter(lid).forEach((q) => caps.push(Object.assign(q, { li }))); left += info.filter((q) => !lid(q)).length; return; }
      /* a gently curved surface (a terrain, a vault) has an almost flat outline too, but a lid would lie inside the surface itself. it gets a lid only if there is real depth behind it */
      const deep = () => { const q = info.slice().sort((a, b) => b.size - a.size)[0]; if (!q || !q.u) return true; let A = 0, pos1 = 0, neg = 0, la = 0; q.L.forEach((v, i) => { const c = cross(sub(pos[v], q.c), sub(pos[q.L[(i + 1) % q.L.length]], q.c)); la += dot(c, q.u) / 2; }); s.f.forEach((i) => { const a = len(fn(i)) / 2, p = [0, 1, 2].map((k) => (pos[ids[i * 3]][k] + pos[ids[i * 3 + 1]][k] + pos[ids[i * 3 + 2]][k]) / 3), d = dot(sub(p, q.c), q.u); A += a; if (d > need * 0.9) pos1 += a; else if (d < -need * 0.9) neg += a; }); return A > Math.abs(la) * 1.5 || Math.max(pos1, neg) > A * 0.8; };
      if (!bad && info.length && info.every(lid) && deep()) { info.forEach((q) => caps.push(Object.assign(q, { li }))); return; }
      /* an open sheet: folded or curved. keep it as a sheet and give it thickness */
      const T = s.f.map((i) => [ids[i * 3], ids[i * 3 + 1], ids[i * 3 + 2]]); if (!s.over) { /* same direction for all faces */ const at = new Map(); s.f.forEach((g, k) => at.set(g, k)); const seen = new Uint8Array(T.length), st = [0]; seen[0] = 1; let twist = false; while (st.length) { const k = st.pop(), q = T[k]; for (let j = 0; j < 3; j++) { const a = q[j], b = q[(j + 1) % 3], g = ed.get(ek(a, b)); if (g.length !== 2) continue; const m = at.get(g[0] === s.f[k] ? g[1] : g[0]), r = T[m], same = [0, 1, 2].some((x) => r[x] === a && r[(x + 1) % 3] === b); if (!seen[m]) { seen[m] = 1; if (same) T[m] = [r[0], r[2], r[1]]; st.push(m); } else if (same) twist = true; } }
        if (!twist) { s.f.forEach((i) => { drop[i] = 1; }); slab(T, li); sheets++; return; } }
      /* sheets that meet three at an edge: a slab for every flat part, overlapping at the seams */
      const F = new Map(), fa = new Map(s.f.map((i) => { const n = fn(i), l = len(n) || 1; return [i, [n[0] / l, n[1] / l, n[2] / l]]; })); let cnt = 0; s.f.forEach((s0) => { if (F.has(s0)) return; const G = [s0]; F.set(s0, cnt); for (let k = 0; k < G.length; k++) for (let j = 0; j < 3; j++) (ed.get(ek(ids[G[k] * 3 + j], ids[G[k] * 3 + (j + 1) % 3])) || []).forEach((m) => { if (!F.has(m) && Math.abs(dot(fa.get(m), fa.get(s0))) > 0.9998) { F.set(m, cnt); G.push(m); } }); cnt++; const n0 = fa.get(s0); slab(G.map((i) => { const q = [ids[i * 3], ids[i * 3 + 1], ids[i * 3 + 2]]; return dot(fa.get(i), n0) < 0 ? [q[0], q[2], q[1]] : q; }), li); }); s.f.forEach((i) => { drop[i] = 1; }); sheets++; });
    /* lids. outlines in the same plane, one inside the other, are one ring-shaped lid (the top of a hollow wall) */
    const used = new Set(), basis = (u) => { const a = Math.abs(u[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], x = cross(a, u), l = len(x); x[0] /= l; x[1] /= l; x[2] /= l; return [x, cross(u, x)]; }, fan = (q) => { for (let i = 1; i + 1 < q.L.length; i++) put(q.li, pos[q.L[0]], pos[q.L[i]], pos[q.L[i + 1]]); };
    const G = caps.filter((q) => { if (q.u) return true; fan(q); closed++; return false; }).sort((a, b) => b.per - a.per);
    G.forEach((q, i) => { if (used.has(i)) return; used.add(i); const [x, y] = basis(q.u), P2 = (L) => L.map((v) => { const p = sub(pos[v], q.c); return [dot(p, x), dot(p, y)]; }), O = P2(q.L), inn = []; G.forEach((r, j) => { if (used.has(j) || r.li !== q.li || Math.abs(dot(r.u, q.u)) < 0.9999 || Math.abs(dot(sub(r.c, q.c), q.u)) > 0.03 * scale || q.dev > 0.03 * scale) return; const h = P2(r.L); if (h.every((p) => inPoly(p[0], p[1], O)) && !inn.some((w) => h.every((p) => inPoly(p[0], p[1], w.h)))) inn.push({ j, r, h }); });
      /* only a ring if the walls face each other: the inner outline runs the other way round */ const ring = inn.filter((w) => dot(w.r.u, q.u) < 0); ring.forEach((w) => used.add(w.j)); closed++; const V = [].concat(q.L, ...ring.map((w) => w.r.L)); const T = triPoly(O, ring.map((w) => w.h)) || null;
      if (T) T.forEach((k) => put(q.li, pos[V[k[0]]], pos[V[k[1]]], pos[V[k[2]]])); else if (!ring.length && q.L.length < 5000) { const c = q.c; q.L.forEach((v, k) => put(q.li, pos[v], pos[q.L[(k + 1) % q.L.length]], c)); } else { closed--; left++; } });
    if (!add.size) return null; const next = new Map(own || []), changed = [], layers = model.layers.map((l, li) => { if (!add.has(li)) return l; let g = 0; idx.some((x) => { if (x === li) return true; g += model.layers[x].tris.length / 9; return false; }); const n = l.tris.length / 9, extra = add.get(li); let keepN = 0, mine = 0; const had = own && own.has(li) ? own.get(li) : n; for (let i = 0; i < n; i++) if (!drop[g + i]) { keepN++; if (i < had) mine++; } next.set(li, mine); const o = new Float32Array(keepN * 9 + extra.length); let k = 0; for (let i = 0; i < n; i++) if (!drop[g + i]) { o.set(l.tris.subarray(i * 9, i * 9 + 9), k); k += 9; } for (let i = 0; i < extra.length; i++) o[k + i] = extra[i] / f; changed.push({ layer: li, faces: Array.from({ length: extra.length / 9 }, (_, i) => keepN + i) }); return Object.assign({}, l, { tris: o, vol: Math.abs(volume(o)) }); });
    return { model: Object.assign({}, model, { layers, _pc: null }), changed, closed, sheets, left, own: next }; }
  /* ---------- more than one colour: the prime tower ----------
     with two colours or more the printer builds a tower next to the part and cleans the nozzle on it, so a part that fills the plate has no room for it.
     the size is worked out the way Bambu Studio does (PartPlate::estimate_wipe_tower_size, rib wall) with the values of the X2D profile: 45 mm3 for each filament,
     10 mm of filament for each pair, gap 150%, and a minimum by height. layers of 0.12 mm, the finest profile in use here: with 0.20 the tower is smaller */
  const TOW = { prime: 45, change: 10 * Math.PI * 1.75 * 1.75 / 4, layer: 0.12, gap: 1.5, rib: 8, clear: 3, edge: 3, X: 256 - 20.5, Y: 256 }; /* the second nozzle does not reach the first 20.5 mm of X */
  function towerSize(n, h) { if (n < 2) return null; const P = [[5, 5], [100, 20], [250, 40], [350, 60]]; let lim = h <= 5 ? 5 : 60; for (let i = 0; i < 3; i++) if (h > P[i][0] && h <= P[i + 1][0]) lim = P[i][1] + (h - P[i][0]) / (P[i + 1][0] - P[i][0]) * (P[i + 1][1] - P[i][1]);
    const d = Math.max(lim, Math.sqrt((TOW.prime * n + TOW.change * Math.floor(n / 2)) / TOW.layer * TOW.gap)), side = Math.min(TOW.rib, d / 2) / Math.SQRT2 + d, brim = Math.min(8, h * 0.08); return { n, side, brim, full: side + 2 * brim }; }
  /* what the tower of one part uses: grams and hours. R = [colour, from, to] in mm of height, h = height of the part. layers of 0.20 mm, the profile the staff prints with.
     on every layer: 45 mm3 for each change of colour, the nozzle change, and the wall. a layer without a change gets a light fill. nothing above the last change */
  function towerUse(R, h, side, mat) { const lay = 0.2, N = Math.max(1, Math.round(h / lay)), V = []; let prev = null, top = -1;
    for (let i = 0; i < N; i++) { const z = (i + 0.5) * lay, s = new Set(); R.forEach((r) => { if (r[1] <= z && r[2] >= z) s.add(r[0]); }); if (!s.size) { V.push(0); continue; }
      const ch = s.size - (!prev || [...s].some((c) => prev.has(c)) ? 1 : 0); prev = s; if (ch) top = i; V.push(ch); }
    let mm3 = 0; for (let i = 0; i <= top; i++) { const ch = V[i]; mm3 += 4 * side * 0.42 * lay + (ch ? TOW.prime * ch + TOW.change * Math.max(1, Math.floor((ch + 1) / 2)) : side * side * lay * 0.15); }
    const grams = mm3 / 1000 * (DENS[mat] || DENS.PLA); return { grams, hours: grams / GPH }; }
  /* does a part of w x d x h mm, with n colours, fit on the plate together with its tower */
  function towerFit(w, d, n, h) { if (n < 2) return w <= 240.5 && d <= 240.5; const R = towerSize(n, h).full + TOW.clear, X = TOW.X - 2 * TOW.edge, Y = TOW.Y - 2 * TOW.edge, ok = (a, b) => a <= X && b <= Y && (X - a >= R || Y - b >= R); return ok(w, d) || ok(d, w); }
  /* the same for a whole model that is not a full rectangle: the tower can stand in an empty corner. pts = the outline in mm. returns where the tower stands (its low corner), or null */
  function towerSpot(pts, n, h) { const T = towerSize(n, h); if (!T) return null; /* rounded to 0.001 mm: an edge of almost no length has a random direction, and the tower seemed to be outside the part */ const P = pts.map((p) => p.map((v) => Math.round(v * 1e3) / 1e3)).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (L) => { const o = []; L.forEach((p) => { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 1e-9) o.pop(); o.push(p); }); o.pop(); return o; }, H = half(P).concat(half(P.slice().reverse())); if (H.length < 3) return null;
    const x0 = Math.min(...H.map((p) => p[0])), x1 = Math.max(...H.map((p) => p[0])), y0 = Math.min(...H.map((p) => p[1])), y1 = Math.max(...H.map((p) => p[1])), F = T.full, c = TOW.clear, X = TOW.X - 2 * TOW.edge, Y = TOW.Y - 2 * TOW.edge, big = Math.max(X, Y), small = Math.min(X, Y);
    const hit = (x, y) => { const a = x - c, b = y - c, e = x + F + c, f = y + F + c; if (e <= x0 + 1e-6 || a >= x1 - 1e-6 || f <= y0 + 1e-6 || b >= y1 - 1e-6) return false; for (let i = 0; i < H.length; i++) { const p = H[i], q = H[(i + 1) % H.length], nx = q[1] - p[1], ny = p[0] - q[0]; if (Math.min(...[[a, b], [e, b], [e, f], [a, f]].map((v) => (v[0] - p[0]) * nx + (v[1] - p[1]) * ny)) >= 0) return false; } return true; };
    let best = null, s = Infinity; for (let x = x0 - F - c; x <= x1 + c; x += 4) for (let y = y0 - F - c; y <= y1 + c; y += 4) { const w = Math.max(x1, x + F) - Math.min(x0, x), d = Math.max(y1, y + F) - Math.min(y0, y); if (Math.max(w, d) > big || Math.min(w, d) > small || w * d >= s || hit(x, y)) continue; s = w * d; best = { x: x + T.brim, y: y + T.brim, side: T.side, brim: T.brim }; }
    return best; }
  const E = {
    FORMATS: { stl: 'STL', obj: 'OBJ', '3mf': '3MF', '3dm': 'Rhino', skp: 'SketchUp', rvt: 'Revit' },
    SERVER: ['skp', 'rvt'], BED, MIN_WALL,
    /* libs: {fflate, rhino} (rhino only for 3dm) */
    /* listen to the progress of the next job: fn(0..1, stage). null = stop listening */
    progress(fn) { PGF = fn || null; PG0 = 0; PG1 = 1; PGT = 0; }, span,
    parse(name, buf, libs) {
      const ext = extOf(name); let r;
      if (ext === 'stl') r = parseSTL(buf); else if (ext === 'obj') r = parseOBJ(buf);
      else if (ext === '3mf') r = parse3MF(buf, libs.fflate); else if (ext === '3dm') r = parse3DM(buf, libs.rhino);
      else throw new Error('format');
      const all = concat(r.layers), bb = bbox(all), maxDim = Math.max(...bb.size);
      if (r.unitScale) { r.units = 'mm'; for (const l of r.layers) for (let i = 0; i < l.tris.length; i++) l.tris[i] *= r.unitScale; }
      r.layers.forEach((l) => { l.count = l.tris.length / 9; l.vol = Math.abs(volume(l.tris)); });
      r.format = E.FORMATS[ext]; r.unitsFromFile = !!r.units; r.units = r.units || guessUnits(maxDim); r.warnings = r.warnings || [];
      return r;
    },
    /* geometry and problems of the selected layers, in mm of the real (1:1) model */
    analyze(model, sel, opts) {
      opts = opts || {}; const f = UNIT_MM[model.units] || 1, layers = model.layers.filter((_, i) => sel.includes(i));
      const t = concat(layers); if (f !== 1) for (let i = 0; i < t.length; i++) t[i] *= f;
      const lmap = { start: [], idx: [] }; let acc = 0; model.layers.forEach((l, i) => { if (!sel.includes(i)) return; lmap.start.push(acc); lmap.idx.push(i); acc += l.tris.length / 9; });
      const bb = bbox(t), diag = Math.hypot(...bb.size), topo = span(0, 0.66, () => topology(t, diag, lmap), 'closed'), vol = Math.abs(volume(t));
      /* the wall check runs only on closed pieces with thickness, i.e. what will really print */
      let ns = 0; for (let i = 0; i < topo.solid.length; i++) ns += topo.solid[i]; let ts = t;
      if (ns < topo.solid.length) { ts = new Float32Array(ns * 9); let k = 0; for (let i = 0; i < topo.solid.length; i++) if (topo.solid[i]) { ts.set(t.subarray(i * 9, i * 9 + 9), k * 9); k++; } }
      delete topo.solid;
      const th = ts.length ? span(0.66, 1, () => thickness(ts, bbox(ts), opts.samples), 'walls') : [];
      return { tris: t.length / 9, bb, size: bb.size, vol, topo, thick: th };
    },
    /* print figures for a scale (1:s) and material */
    estimate(a, s, mat) {
      const size = a.size.map((v) => v / s), cm3 = a.vol / Math.pow(s, 3) / 1000, inf = E.infill(a, s), grams = Math.max(1, Math.round((inf ? inf.cm3 : cm3 * FILL) * (DENS[mat] || DENS.PLA)));
      const parts = size.reduce((n, v) => n * Math.max(1, Math.ceil(v / BED_USE - 0.002)), 1); /* half a mm over is not another part */
      const hours = Math.max(0.5, Math.round((grams / GPH + parts * 0.25) * 2) / 2);
      /* 0.95 and up reads and prints as 1.0 mm */ const thin = a.thick.filter((x) => x.d / s < MIN_WALL * 0.95), minWall = a.thick.length ? Math.min(...a.thick.map((x) => x.d)) / s : null;
      return { size, grams, parts, hours, thin: thin.length, thinShare: a.thick.length ? thin.length / a.thick.length : 0, thinPts: thin.slice(0, 400).map((x) => x.p), minWall, fits: parts === 1 };
    },
    /* what is inside the model at 1:s, in cm3 of print: `shell` prints solid (2 wall loops, 5 top and 3 bottom layers, the X2D 0.20 mm Standard profile), `inner` gets infill */
    inside(a, s) {
      const T = a.skin || a.thick, V = a.vol / Math.pow(s, 3) / 1000; if (!T.length || !(T.area > 0) || !(V > 0)) return null; let q = 0;
      T.forEach((x) => { const t = x.z > 0.7 ? 1 : x.z < -0.7 ? 0.6 : 0.87; q += Math.min(t, x.d / s / 2); });
      const shell = Math.min(V, T.area * (a.areaK || 1) / (s * s) * q / T.length / 1000); return { shell, inner: V - shell };
    },
    /* the infill for a model at 1:s. Lightning holds only the top surfaces, so it saves the most and is weak inside: right for display models with a lot inside.
       Adaptive Cubic links the walls: for a tall narrow model, or when there is little inside and nothing to gain. save = share of the weight compared with Grid */
    infill(a, s) {
      const q = E.inside(a, s); if (!q) return null; const z = a.size, w = (k) => q.shell + INF[k] * q.inner, tall = z[2] > 2 * Math.min(z[0], z[1]), gain = (w('adaptivecubic') - w('lightning')) / w('grid');
      const k = !tall && gain >= 0.1 ? 'lightning' : 'adaptivecubic'; return { k, density: 15, why: k === 'lightning' ? 'save' : tall ? 'tall' : 'little', save: 1 - w(k) / w('grid'), cm3: w(k) };
    },
    skin(model, sel) { const f = UNIT_MM[model.units] || 1, t = concat(model.layers.filter((_, i) => sel.includes(i))); if (f !== 1) for (let i = 0; i < t.length; i++) t[i] *= f; return thickness(t, bbox(t)); },
    /* quick estimate from per-layer volumes, for the layer screen */
    quick(model, sel, s, mat) {
      const f = UNIT_MM[model.units] || 1; let vol = 0; sel.forEach((i) => { vol += model.layers[i].vol; });
      const cm3 = vol * f * f * f / Math.pow(s, 3) / 1000, grams = Math.max(1, Math.round(cm3 * (DENS[mat] || DENS.PLA) * FILL));
      return { grams, hours: Math.max(0.5, Math.round((grams / GPH) * 2) / 2) };
    },
    /* the thin check for one scale, small enough to send to the page: how many real problems, the thinnest one (mm in print), and their triangles to colour */
    thinInfo(model, sel, scale, R) { R = R || thinParts(model, sel, scale); if (!R || !R.count) return { count: 0, min: null, hl: null }; const L = [...R.rods, ...R.good], n = L.reduce((q, p) => q + p.f.length, 0), hl = new Float32Array(n * 9); let k = 0, d = Infinity; L.forEach((p) => p.f.forEach((i) => { for (let c = 0; c < 9; c++) hl[k++] = R.ts[i * 9 + c] / R.f; })); [...R.rods, ...R.plates].forEach((p) => { if (p.d < d) d = p.d; }); return { count: R.count, min: d / scale, hl }; },
    /* the automatic fix: close openings, give sheets thickness, thicken thin parts, and check again. returns null when nothing got better */
    autoFix(model, sel, scale, mat, an0, step) {
      const say = step || (() => {}), o = an0.topo; let m = model, an = an0, rp = null, th = null;
      if (o.open > 60000) return null; /* far too broken: a person has to look at it */
      if (o.open || o.flat) { say(0); rp = E.repair(m, sel, scale); if (rp) { const x = E.analyze(rp.model, sel); if (x.topo.open > o.open || x.topo.flat > o.flat) rp = null; else { m = rp.model; an = x; } } }
      let tp = null; say(1); th = E.thicken(m, sel, scale); if (th) { say(2); const x = E.analyze(th.model, sel); if (x.topo.open > Math.max(o.open, an.topo.open)) th = null; else { m = th.model; an = x; tp = E.thinInfo(m, sel, scale, th.tp); } }
      if (m === model) return null; if (!tp) tp = E.thinInfo(m, sel, scale);
      const mark = new Map(); [rp, th].forEach((r) => r && r.changed.forEach((c) => { const s = mark.get(c.layer) || new Set(); c.faces.forEach((f) => s.add(f)); mark.set(c.layer, s); }));
      return { model: m, an, tp, move: th ? th.maxMove : 0, pieces: th ? th.pieces : 0, closed: rp ? rp.closed : 0, sheets: rp ? rp.sheets : 0, hl: trisOf(m, [...mark].map(([layer, s]) => ({ layer, faces: [...s].filter((f) => f < m.layers[layer].tris.length / 9) }))) };
    },
    bodies,
    overhangs, crop, cutBelow, seenFloor, mainCluster, orient, turn, turnModel, floating, removeTris, pieceAt, trisOf, deleteSel, deleteFrom, towerSize, towerUse, towerFit, towerSpot, restore, thinPieces, thicken, thinParts, solidMesh, seen, repair,
    UNIT_MM,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.MASSAEngine = E;
})(typeof window !== 'undefined' ? window : globalThis);
