/* MASSA site library, geometry: open map data (OpenStreetMap buildings from OpenFreeMap tiles, AWS Terrain Tiles) -> closed, printable site model.
   Everything is in metres around the chosen point: x = right on the map as the user sees it, y = up, z = height. Works in the browser and in node. */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R = 6378137;
  const tileX = (lng, z) => (lng + 180) / 360 * Math.pow(2, z), tileY = (lat, z) => { const s = Math.sin(lat * D2R); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * Math.pow(2, z); };
  const lngOf = (x, z) => x / Math.pow(2, z) * 360 - 180, latOf = (y, z) => { const n = Math.PI - 2 * Math.PI * y / Math.pow(2, z); return Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))) / D2R; };
  /* local frame, turned with the map, so what is "up" in the frame is "up" in the model */
  function frame(lng, lat, bearing) { const k = Math.cos(lat * D2R), b = (bearing || 0) * D2R, c = Math.cos(b), s = Math.sin(b);
    return { to: (lo, la) => { const e = (lo - lng) * D2R * R * k, n = (la - lat) * D2R * R; return [e * c - n * s, e * s + n * c]; },
      from: (x, y) => { const e = x * c + y * s, n = -x * s + y * c; return [lng + e / (D2R * R * k), lat + n / (D2R * R)]; } }; }
  function tilesFor(fr, half, z, hy) { hy = hy || half; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; [[-half, -hy], [half, -hy], [half, hy], [-half, hy]].forEach((p) => { const q = fr.from(p[0], p[1]), x = tileX(q[0], z), y = tileY(q[1], z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const o = []; for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.floor(y0); y <= Math.floor(y1); y++) o.push([z, x, y]); return o; }

  /* ---- vector tile reader (polygons or lines of one layer) ---- */
  function readTile(u8, name, want) { want = want || 3; let p = 0; const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), vi = (e) => { let r = 0, m = 1, b; do { b = u8[p++]; r += (b & 127) * m; m *= 128; } while (b > 127 && p < e); return r; };
    const td = new TextDecoder(), feats = [];
    const skip = (w, e) => { if (w === 0) vi(e); else if (w === 1) p += 8; else if (w === 2) { const n = vi(e); p += n; } else if (w === 5) p += 4; else throw new Error('tile'); };
    const val = (e) => { let v = null; while (p < e) { const t = vi(e), f = t >> 3, w = t & 7; if (f === 1) { const n = vi(e); v = td.decode(u8.subarray(p, p + n)); p += n; } else if (f === 2) { v = dv.getFloat32(p, true); p += 4; } else if (f === 3) { v = dv.getFloat64(p, true); p += 8; } else if (f === 4 || f === 5) v = vi(e); else if (f === 6) { const n = vi(e); v = n % 2 ? -(n + 1) / 2 : n / 2; } else if (f === 7) v = !!vi(e); else skip(w, e); } return v; };
    const end = u8.length; while (p < end) { const t = vi(end); if (t >> 3 !== 3) { skip(t & 7, end); continue; } const n = vi(end), le = p + n; let nm = '', ext = 4096; const keys = [], vals = [], fs = [];
      while (p < le) { const q = vi(le), f = q >> 3, w = q & 7; if (f === 1) { const m = vi(le); nm = td.decode(u8.subarray(p, p + m)); p += m; } else if (f === 2) { const m = vi(le); fs.push([p, p + m]); p += m; } else if (f === 3) { const m = vi(le); keys.push(td.decode(u8.subarray(p, p + m))); p += m; } else if (f === 4) { const m = vi(le), ve = p + m; vals.push(val(ve)); p = ve; } else if (f === 5) ext = vi(le); else skip(w, le); }
      if (nm === name) for (const [a, b] of fs) { p = a; let id = 0, type = 0, tags = [], geo = []; while (p < b) { const q = vi(b), f = q >> 3, w = q & 7; if (f === 1) id = vi(b); else if (f === 2) { const m = vi(b), x = p + m; while (p < x) tags.push(vi(x)); } else if (f === 3) type = vi(b); else if (f === 4) { const m = vi(b), x = p + m; while (p < x) geo.push(vi(x)); } else skip(w, b); }
        if (type !== want) continue; const props = {}; for (let i = 0; i < tags.length; i += 2) props[keys[tags[i]]] = vals[tags[i + 1]];
        const rings = []; let x = 0, y = 0, i = 0, cur = null; const mn = want === 3 ? 2 : 1; const zz = (v) => (v % 2 ? -(v + 1) / 2 : v / 2); while (i < geo.length) { const c = geo[i++], cmd = c & 7, cnt = Math.floor(c / 8); if (cmd === 7) { if (cur && cur.length > 2) rings.push(cur); cur = null; continue; } for (let k = 0; k < cnt; k++) { x += zz(geo[i++]); y += zz(geo[i++]); if (cmd === 1) { if (want === 2 && cur && cur.length > 1) rings.push(cur); cur = [[x / ext, y / ext]]; } else cur.push([x / ext, y / ext]); } }
        if (want === 2 && cur && cur.length > mn) rings.push(cur); feats.push({ id, props, rings }); } p = le; }
    return feats; }

  /* ---- polygons ---- */
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
  function clip(r, hx, hy) { for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]]) { const o = [], d = (p) => (ax ? hy : hx) - sg * p[ax]; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], da = d(a), db = d(b); if (da >= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } r = o; if (r.length < 3) return []; } return r; }
  /* a concave outline cut by the frame can fall into separate pieces that the clip joins along the border: take them apart */
  function pieces(r, hx, hy) { const n = r.length; for (const [ax, h] of [[0, hx], [1, hy]]) for (const sg of [1, -1]) { const on = (p) => Math.abs(p[ax] - sg * h) < 1e-6, o = 1 - ax;
      for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; if (!on(a) || !on(b)) continue; const lo = Math.min(a[o], b[o]) + 1e-6, hi = Math.max(a[o], b[o]) - 1e-6; for (let j = 0; j < n; j++) { if (j === i || j === (i + 1) % n) continue; const c = r[j]; if (!on(c) || c[o] < lo || c[o] > hi) continue;
          const A = [], B = []; for (let k = (i + 1) % n; ; k = (k + 1) % n) { A.push(r[k]); if (k === j) break; } for (let k = j; ; k = (k + 1) % n) { B.push(r[k]); if (k === i) break; } return [A, B].filter((q) => q.length > 2 && Math.abs(area(q)) > 1e-6).reduce((l, q) => l.concat(pieces(q, hx, hy)), []); } } }
    return [r]; }
  function tidy(r, tol) { let o = r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > tol; }), ch = true; while (ch && o.length > 3) { ch = false; for (let i = 0; i < o.length && o.length > 3; i++) { const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-9, d = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l; if (d < tol) { o.splice(i, 1); ch = true; i--; } } } return o; }
  function inRing(p, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  /* narrowest width of a footprint, along the directions of its own walls */
  function width(r) { let w = 1e9; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; let m = 1e9, M = -1e9; r.forEach((p) => { const d = p[0] * nx + p[1] * ny; m = Math.min(m, d); M = Math.max(M, d); }); w = Math.min(w, M - m); } return w; }

  /* buildings in the frame. heights: OpenMapTiles writes 5 m when the map has neither a height nor a number of floors */
  const LV = new Map(); for (let n = 1; n < 80; n++) LV.set(Math.ceil(n * 3.66 - 1e-9), n); /* OpenMapTiles writes ceil(floors * 3.66) when the map has only a number of floors */
  function buildings(tiles, fr, half, scale, hy) { hy = hy || half; const out = [], seen = new Set(), minW = 0.9 * scale / 1000;
    let poly = 0; tiles.forEach(({ t: [z, tx, ty], feats }, tl) => feats.forEach((f) => { const toL = (p) => fr.to(lngOf(tx + p[0], z), latOf(ty + p[1], z)); let outer = null; const polys = []; if (f.props.hide_3d) return; /* the outline of a building whose parts are mapped one by one: the parts are used */
      f.rings.forEach((r) => { const s = area(r); if (!s) return; if (outer === null) outer = Math.sign(s); if (Math.sign(s) === outer) polys.push({ o: r.map(toL), h: [] }); else if (polys.length) polys[polys.length - 1].h.push(r.map(toL)); });
      const H = +f.props.render_height || 0, base = +f.props.render_min_height || 0;
      polys.forEach((p) => { poly++; pieces(clip(p.o, half, hy), half, hy).forEach((pc) => { let o = tidy(pc, 0.05 * scale / 1000); if (o.length < 3) return; if (area(o) < 0) o.reverse(); const A = area(o); if (A < minW * minW * 1.5 || width(o) < minW) return; if (A < 0.98 * Math.abs(area(p.o)) && width(o) < 2.5 * scale / 1000) return; /* a sliver left at the frame border would snap off the print */
        const k = [Math.round(o[0][0] * 2), Math.round(o[0][1] * 2), Math.round(A), Math.round(H)].join(); if (seen.has(k)) return; seen.add(k);
        const h = p.h.map((q) => tidy(clip(q, half, hy), 0.05 * scale / 1000)).filter((q) => q.length > 2 && Math.abs(area(q)) > minW * minW && width(q) > minW * 0.8 && inRing(q[0], o)).map((q) => (area(q) > 0 ? q.reverse() : q));
        out.push({ id: out.length, tl, poly, grp: 0, full: Math.abs(area(p.o)), o, h, A, lv: LV.get(H) || 0, known: H > 0 && Math.abs(H - 5) > 0.01, height: H, base }); }); }); }));
    /* one building = one group. a building on the border of two map tiles comes in two overlapping pieces, and the frame can cut one into
       parts. the id in the tiles does not help: one tile feature can hold many separate buildings */
    const par = out.map((_, i) => i), find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, bb = out.map((b) => { const q = [1e9, 1e9, -1e9, -1e9]; b.o.forEach((c) => { q[0] = Math.min(q[0], c[0]); q[1] = Math.min(q[1], c[1]); q[2] = Math.max(q[2], c[0]); q[3] = Math.max(q[3], c[1]); }); return q; }), last = new Map();
    out.forEach((b, i) => { if (last.has(b.poly)) par[find(i)] = find(last.get(b.poly)); last.set(b.poly, i);
      for (let j = 0; j < i; j++) { const a = out[j]; if (a.tl === b.tl || a.height !== b.height) continue; const x0 = Math.max(bb[i][0], bb[j][0]), y0 = Math.max(bb[i][1], bb[j][1]), x1 = Math.min(bb[i][2], bb[j][2]), y1 = Math.min(bb[i][3], bb[j][3]); if (x1 - x0 < 0.1 || y1 - y0 < 0.1) continue; let k = 0;
        for (let u = 0; u < 9 && k < 3; u++) for (let v = 0; v < 9; v++) { const c = [x0 + (x1 - x0) * (u + 0.5) / 9, y0 + (y1 - y0) * (v + 0.5) / 9]; if (inRing(c, a.o) && inRing(c, b.o)) k++; } if (k > 2) par[find(i)] = find(j); } });
    out.forEach((b, i) => { b.grp = find(i); }); return out; }

  /* official floor counts. the register knows a parcel, not a building: `f` is the tallest building of the parcel.
     b.reg = that count, b.regN = how many main buildings share it, b.small = a shed or annexe next to a main building */
  function floors(B, feats, fr) { const seen = new Set(), P = []; feats.forEach((f) => { const id = f.id || (f.properties && f.properties.id), n = f.properties && +f.properties.f; if (!f.geometry || !(n > 0 && n < 120) || seen.has(id)) return; seen.add(id);
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; const q = polys.map((p) => p.map((r) => r.map((c) => fr.to(c[0], c[1])))); if (!q.length) return; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; q.forEach((p) => p[0].forEach((c) => { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); })); P.push({ id, n, q, x0, y0, x1, y1 }); });
    const inP = (c, p) => c[0] >= p.x0 && c[0] <= p.x1 && c[1] >= p.y0 && c[1] <= p.y1 && p.q.some((r) => inRing(c, r[0]) && !r.slice(1).some((h) => inRing(c, h))), by = new Map();
    B.forEach((b) => { b.reg = 0; b.regN = 0; b.small = false; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; b.o.forEach((c) => { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }); const s = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const c = [x0 + (x1 - x0) * (i + 0.5) / 9, y0 + (y1 - y0) * (j + 0.5) / 9]; if (inRing(c, b.o) && !b.h.some((h) => inRing(c, h))) s.push(c); }
      b.c = s.length ? s.reduce((a, c) => (Math.hypot(c[0] - (x0 + x1) / 2, c[1] - (y0 + y1) / 2) < Math.hypot(a[0] - (x0 + x1) / 2, a[1] - (y0 + y1) / 2) ? c : a)) : b.o[0]; if (!s.length) return;
      let best = null, m = 0; P.forEach((p) => { if (p.x1 < x0 || p.x0 > x1 || p.y1 < y0 || p.y0 > y1) return; const k = s.filter((c) => inP(c, p)).length; if (k > m) { m = k; best = p; } }); if (best && m >= s.length / 2) { b.reg = best.n; if (!by.has(best)) by.set(best, []); by.get(best).push(b); } });
    by.forEach((L) => { const A0 = Math.max(...L.map((b) => b.full)), main = (b) => b.full >= Math.min(0.4 * A0, A0) && (b.full >= 60 || A0 < 60), n = new Set(L.filter(main).map((b) => b.grp)).size; L.forEach((b) => { b.regN = n; b.small = !main(b); }); });
    return P.length; }

  /* municipal data, one record for one building. polys: [{r: outer ring [lng,lat], ...}], pts: [{p: [lng,lat], ...}]. b.city = the record that covers most of the footprint */
  function city(B, polys, pts, fr) { const box = (r) => { const q = [1e9, 1e9, -1e9, -1e9]; r.forEach((c) => { q[0] = Math.min(q[0], c[0]); q[1] = Math.min(q[1], c[1]); q[2] = Math.max(q[2], c[0]); q[3] = Math.max(q[3], c[1]); }); return q; }, P = polys.map((d) => { const o = d.r.map((c) => fr.to(c[0], c[1])); return { d, o, q: box(o) }; }), T = pts.map((d) => ({ d, p: fr.to(d.p[0], d.p[1]) })); let n = 0;
    B.forEach((b) => { b.city = null; const q = box(b.o), s = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const c = [q[0] + (q[2] - q[0]) * (i + 0.5) / 9, q[1] + (q[3] - q[1]) * (j + 0.5) / 9]; if (inRing(c, b.o)) s.push(c); } if (!s.length) return;
      let best = null, m = 0; P.forEach((x) => { if (x.q[0] > q[2] || x.q[2] < q[0] || x.q[1] > q[3] || x.q[3] < q[1]) return; const k = s.filter((c) => inRing(c, x.o)).length; if (k > m) { m = k; best = x.d; } }); if (best && m >= s.length * 0.4) b.city = best;
      if (!b.city) T.forEach((x) => { if (x.p[0] >= q[0] && x.p[0] <= q[2] && x.p[1] >= q[1] && x.p[1] <= q[3] && inRing(x.p, b.o) && (!b.city || x.d.f > b.city.f)) b.city = x.d; }); if (b.city) n++; }); return n; }

  /* ---- ground ---- */
  function heightGrid(px, z, x0, y0, w, h) { /* px: Float32 heights of w*h pixels, top-left at tile x0,y0 (256 px a tile) */
    return (lng, lat) => { const X = Math.max(0, Math.min(w - 1.001, (tileX(lng, z) - x0) * 256 - 0.5)), Y = Math.max(0, Math.min(h - 1.001, (tileY(lat, z) - y0) * 256 - 0.5)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j; return (px[j * w + i] * (1 - a) + px[j * w + i + 1] * a) * (1 - b) + (px[(j + 1) * w + i] * (1 - a) + px[(j + 1) * w + i + 1] * a) * b; }; }
  /* streets: centre lines are from the map. the map has no widths, so each class gets a typical one (metres) */
  const ROAD = { motorway: 14, trunk: 13, primary: 12, secondary: 10, tertiary: 9, minor: 7, service: 4.5, busway: 7 };
  function roads(tiles, fr) { const o = []; tiles.forEach(({ t: [z, tx, ty], feats }) => feats.forEach((f) => { let w = ROAD[f.props.class]; if (!w || f.props.brunnel === 'tunnel') return; if (+f.props.oneway && w > 7) w *= 0.65; else if (+f.props.ramp) w *= 0.7;
      f.rings.forEach((r) => o.push({ w, p: r.map((p) => fr.to(lngOf(tx + p[0], z), latOf(ty + p[1], z))) })); })); return o; }
  /* closed ground block. hx, hy: half sizes in metres; cell: grid step; rd: streets. their bed is pressed in by `deep` metres, and the street itself is a separate closed slab `th` thick,
     so it can be printed in its own colour. the kerb is cut along the exact edge line, not along the grid */
  function ground(fr, hx, hy, hAt, base, cell, rd, deep, th) { const flat = !hAt && !(rd && rd.length), nx = flat ? 1 : Math.max(2, Math.round(2 * hx / cell)), ny = flat ? 1 : Math.max(2, Math.round(2 * hy / cell)), sx = 2 * hx / nx, sy = 2 * hy / ny, W = nx + 1, N = W * (ny + 1);
    let Z = new Float64Array(N), mn = 1e9, mx = -1e9;
    if (hAt) { /* the relief is smooth, so it is read on a coarse grid and interpolated */
      const gx = Math.min(64, nx), gy = Math.min(64, ny), C = new Float64Array((gx + 1) * (gy + 1)); for (let j = 0; j <= gy; j++) for (let i = 0; i <= gx; i++) { const q = fr.from(-hx + 2 * hx * i / gx, -hy + 2 * hy * j / gy); C[j * (gx + 1) + i] = hAt(q[0], q[1]); }
      for (let s = 0; s < 2; s++) { const c = C.slice(); for (let j = 0; j <= gy; j++) for (let i = 0; i <= gx; i++) { let a = 0, k = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x > gx || y > gy) continue; a += c[y * (gx + 1) + x]; k++; } C[j * (gx + 1) + i] = a / k; } }
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const X = Math.min(gx - 1e-9, i / nx * gx), Y = Math.min(gy - 1e-9, j / ny * gy), a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, k = b * (gx + 1) + a; Z[j * W + i] = (C[k] * (1 - u) + C[k + 1] * u) * (1 - v) + (C[k + gx + 1] * (1 - u) + C[k + gx + 2] * u) * v; } }
    for (let i = 0; i < N; i++) { mn = Math.min(mn, Z[i]); mx = Math.max(mx, Z[i]); } for (let i = 0; i < N; i++) Z[i] = Z[i] - mn + base;
    const c = (sx + sy) / 2, E = 0.08 * c; let D = null; /* distance to the kerb: negative inside a street */
    if (!flat && rd && rd.length) { D = new Float64Array(N).fill(2 * c); rd.forEach((r) => { const R = r.w / 2 + 2 * c; for (let s = 1; s < r.p.length; s++) { const a = r.p[s - 1], b = r.p[s], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-9, i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - R + hx) / sx)), i1 = Math.min(nx, Math.floor((Math.max(a[0], b[0]) + R + hx) / sx)), j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - R + hy) / sy)), j1 = Math.min(ny, Math.floor((Math.max(a[1], b[1]) + R + hy) / sy));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = -hx + i * sx, y = -hy + j * sy, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)), d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) - r.w / 2, k = j * W + i; if (d < D[k]) D[k] = d; } } });
      for (let i = 0; i < N; i++) if (Math.abs(D[i]) < E) D[i] = D[i] < 0 ? -E : E; }
    const T = [], S = [], put = (o, p, z) => { o.push(p[0], p[1], z); }, tr = (o, a, za, b, zb, q, zq) => { put(o, a, za); put(o, b, zb); put(o, q, zq); }, qd = (o, a, za, b, zb, q, zq, r, zr) => { tr(o, a, za, b, zb, q, zq); tr(o, a, za, q, zq, r, zr); };
    const lo = (p) => p[2] - deep - th, mi = (p) => p[2] - deep, P = (i, j) => { const k = j * W + i; return [-hx + i * sx, -hy + j * sy, Z[k], D ? D[k] : 1, k]; };
    const X = (a, b) => { if (a[4] > b[4]) { const q = a; a = b; b = q; } const t = a[3] / (a[3] - b[3]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
    const inn = (a, b, q) => { tr(T, a, lo(a), b, lo(b), q, lo(q)); tr(S, a, mi(a), b, mi(b), q, mi(q)); tr(S, a, lo(a), q, lo(q), b, lo(b)); }, out = (a, b, q) => tr(T, a, a[2], b, b[2], q, q[2]);
    const face = (a, b, q) => { const n = (a[3] < 0) + (b[3] < 0) + (q[3] < 0); if (!n) { out(a, b, q); return; } if (n === 3) { inn(a, b, q); return; }
      const lone = n === 1; while ((a[3] < 0) !== lone) { const t = a; a = b; b = q; q = t; } const p = X(a, b), r = X(a, q), f1 = lone ? inn : out, f2 = lone ? out : inn; f1(a, p, r); f2(p, b, q); f2(p, q, r); const u = lone ? p : r, v = lone ? r : p;
      qd(T, u, u[2], v, v[2], v, lo(v), u, lo(u)); qd(S, v, mi(v), u, mi(u), u, lo(u), v, lo(v)); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = P(i, j), b = P(i + 1, j), q = P(i + 1, j + 1), d = P(i, j + 1); face(a, b, q); face(a, q, d); }
    const rim = [], bt = []; for (let i = 0; i < nx; i++) rim.push(P(i, 0)); for (let j = 0; j < ny; j++) rim.push(P(nx, j)); for (let i = nx; i > 0; i--) rim.push(P(i, ny)); for (let j = ny; j > 0; j--) rim.push(P(0, j));
    rim.forEach((a, k) => { const b = rim[(k + 1) % rim.length], ai = a[3] < 0, bi = b[3] < 0; bt.push(a);
      if (ai === bi) { const h = ai ? lo : (p) => p[2]; qd(T, a, 0, b, 0, b, h(b), a, h(a)); if (ai) qd(S, a, lo(a), b, lo(b), b, mi(b), a, mi(a)); return; }
      const x = X(a, b); bt.push(x); if (!ai) { tr(T, a, 0, x, 0, x, lo(x)); tr(T, a, 0, x, lo(x), x, x[2]); tr(T, a, 0, x, x[2], a, a[2]); qd(T, x, 0, b, 0, b, lo(b), x, lo(x)); qd(S, x, lo(x), b, lo(b), b, mi(b), x, mi(x)); }
      else { qd(T, a, 0, x, 0, x, lo(x), a, lo(a)); tr(T, b, 0, b, b[2], x, x[2]); tr(T, b, 0, x, x[2], x, lo(x)); tr(T, b, 0, x, lo(x), x, 0); qd(S, a, lo(a), x, lo(x), x, mi(x), a, mi(a)); } });
    bt.forEach((a, k) => { const b = bt[(k + 1) % bt.length]; tr(T, [0, 0], 0, b, 0, a, 0); });
    const at = (x, y) => { if (!hAt) return base; const X = Math.max(0, Math.min(nx - 1e-6, (x + hx) / sx)), Y = Math.max(0, Math.min(ny - 1e-6, (y + hy) / sy)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j; return (Z[j * W + i] * (1 - a) + Z[j * W + i + 1] * a) * (1 - b) + (Z[(j + 1) * W + i] * (1 - a) + Z[(j + 1) * W + i + 1] * a) * b; };
    return { tris: Float32Array.from(T), road: S.length ? Float32Array.from(S) : null, at, relief: mx - mn }; }

  /* a closed block that stands on the slope: the floor goes into the ground, the roof is flat */
  /* windows on one wall. L: length of the wall, fh: height of a floor. p: {n: windows in a floor, w, h: size, s: sill above the floor}, all in metres, as the student measured them.
     a window has to print: at least 1 mm wide and high, with 0.8 mm of wall between two windows. returns what is wrong, or null */
  function winBad(L, fh, p, scale) { const mm = (v) => v * 1000 / scale, pitch = L / p.n; if (mm(p.w) < 0.995) return { k: 'w', v: mm(p.w) }; if (mm(p.h) < 0.995) return { k: 'h', v: mm(p.h) }; if (mm(pitch - p.w) < 0.795) return { k: 'gap', v: mm(pitch - p.w) }; if (p.s + p.h > fh + 1e-9 || mm(fh - p.h) < 0.595) return { k: 'fh' }; return null; }
  function wall(t, a, c, bot, top, W) { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, P = (x, z, d) => [a[0] + ux * x - uy * (d || 0), a[1] + uy * x + ux * (d || 0), z], put = (...q) => q.forEach((v) => t.push(v[0], v[1], v[2])), quad = (p, q, r, s) => put(p, q, r, p, r, s);
    const X = [], Z = [], row = []; for (let i = 0; i < W.n; i++) { const m = (i + 0.5) * L / W.n; X.push(m - W.w / 2, m + W.w / 2); } for (let k = 0; k < W.floors; k++) { const z = W.base + k * W.fh + W.s; if (z > bot + 0.05 && z + W.h < top - 1e-3) { Z.push(z, z + W.h); row.push(k); } }
    if (!Z.length) { quad(P(0, bot), P(L, bot), P(L, top), P(0, top)); return 0; } let made = 0; const nx = X.length - 1, nz = Z.length - 1;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x0 = X[i], x1 = X[i + 1], z0 = Z[j], z1 = Z[j + 1]; const g = Math.max(W.at(...P(x0, 0)), W.at(...P(x1, 0))); if (i % 2 || j % 2 || z0 < g + 0.05) { quad(P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)); continue; } made++; const d = W.d;
        quad(P(x0, z0, d), P(x1, z0, d), P(x1, z1, d), P(x0, z1, d)); quad(P(x0, z0), P(x1, z0), P(x1, z0, d), P(x0, z0, d)); quad(P(x1, z0), P(x1, z1), P(x1, z1, d), P(x1, z0, d)); quad(P(x1, z1), P(x0, z1), P(x0, z1, d), P(x1, z1, d)); quad(P(x0, z1), P(x0, z0), P(x0, z0, d), P(x0, z1, d)); }
    /* the rest of the wall: from its four corners to the grid. no point is added on the edges of the wall, so the next wall and the roof still meet it exactly */
    const bl = P(0, bot), br = P(L, bot), tr = P(L, top), tl = P(0, top), zb = Z[0], zt = Z[nz], xl = X[0], xr = X[nx];
    put(bl, br, P(xr, zb)); for (let i = nx; i > 0; i--) put(bl, P(X[i], zb), P(X[i - 1], zb)); put(br, tr, P(xr, zt)); for (let j = nz; j > 0; j--) put(br, P(xr, Z[j]), P(xr, Z[j - 1]));
    put(tr, tl, P(xl, zt)); for (let i = 0; i < nx; i++) put(tr, P(X[i], zt), P(X[i + 1], zt)); put(tl, bl, P(xl, zb)); for (let j = 0; j < nz; j++) put(tl, P(xl, Z[j]), P(xl, Z[j + 1])); return made; }

  function block(b, height, at, tri, drop, win) { let lo = 1e9, hi = -1e9, s = 0; b.o.forEach((p) => { const z = at(p[0], p[1]); lo = Math.min(lo, z); hi = Math.max(hi, z); s += z; });
    const top = Math.max(s / b.o.length + height, hi + Math.min(2, height)), bot = Math.max(0.2, lo - (drop || 1.5)), t = []; let hs = b.h, pts, f; const okTri = () => { pts = [].concat(b.o, ...hs); f = tri(b.o, hs); const want = Math.abs(area(b.o)) - hs.reduce((q, r) => q + Math.abs(area(r)), 0), got = f.reduce((q, [i, j, k]) => q + Math.abs(area([pts[i], pts[j], pts[k]])), 0); return f.length === pts.length + 2 * hs.length - 2 && Math.abs(got - want) < 0.01 * want + 0.01; };
    if (!okTri() && hs.length) { hs = []; okTri(); } /* a courtyard that cannot be cut cleanly is filled */
    f.forEach(([i, j, k]) => { const A = pts[i], B = pts[j], C = pts[k], up = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) > 0, q = up ? [A, B, C] : [A, C, B]; q.forEach((p) => t.push(p[0], p[1], top)); [q[0], q[2], q[1]].forEach((p) => t.push(p[0], p[1], bot)); });
    [b.o].concat(hs).forEach((r, ri) => r.forEach((a, i) => { const c = r[(i + 1) % r.length], w = !ri && win && win.on && win.on[i]; if (w) { win.made = (win.made || 0) + wall(t, a, c, bot, top, { n: w.n, w: w.w, h: w.h, s: w.s, floors: win.floors, fh: win.fh, base: top - win.floors * win.fh, d: win.d, at }); return; } t.push(a[0], a[1], bot, c[0], c[1], bot, c[0], c[1], top, a[0], a[1], bot, c[0], c[1], top, a[0], a[1], top); }));
    return new Float32Array(t); }

  const E = { tileX, tileY, lngOf, latOf, frame, tilesFor, readTile, buildings, floors, city, winBad, wall, width, roads, heightGrid, ground, block, area, inRing }; if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.MASSASite = E;
})(typeof window !== 'undefined' ? window : this);
