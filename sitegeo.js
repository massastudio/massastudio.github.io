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
  function tilesFor(fr, half, z) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; [[-half, -half], [half, -half], [half, half], [-half, half]].forEach((p) => { const q = fr.from(p[0], p[1]), x = tileX(q[0], z), y = tileY(q[1], z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const o = []; for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.floor(y0); y <= Math.floor(y1); y++) o.push([z, x, y]); return o; }

  /* ---- vector tile reader (only polygons of one layer) ---- */
  function readTile(u8, name) { let p = 0; const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), vi = (e) => { let r = 0, m = 1, b; do { b = u8[p++]; r += (b & 127) * m; m *= 128; } while (b > 127 && p < e); return r; };
    const td = new TextDecoder(), feats = [];
    const skip = (w, e) => { if (w === 0) vi(e); else if (w === 1) p += 8; else if (w === 2) { const n = vi(e); p += n; } else if (w === 5) p += 4; else throw new Error('tile'); };
    const val = (e) => { let v = null; while (p < e) { const t = vi(e), f = t >> 3, w = t & 7; if (f === 1) { const n = vi(e); v = td.decode(u8.subarray(p, p + n)); p += n; } else if (f === 2) { v = dv.getFloat32(p, true); p += 4; } else if (f === 3) { v = dv.getFloat64(p, true); p += 8; } else if (f === 4 || f === 5) v = vi(e); else if (f === 6) { const n = vi(e); v = n % 2 ? -(n + 1) / 2 : n / 2; } else if (f === 7) v = !!vi(e); else skip(w, e); } return v; };
    const end = u8.length; while (p < end) { const t = vi(end); if (t >> 3 !== 3) { skip(t & 7, end); continue; } const n = vi(end), le = p + n; let nm = '', ext = 4096; const keys = [], vals = [], fs = [];
      while (p < le) { const q = vi(le), f = q >> 3, w = q & 7; if (f === 1) { const m = vi(le); nm = td.decode(u8.subarray(p, p + m)); p += m; } else if (f === 2) { const m = vi(le); fs.push([p, p + m]); p += m; } else if (f === 3) { const m = vi(le); keys.push(td.decode(u8.subarray(p, p + m))); p += m; } else if (f === 4) { const m = vi(le), ve = p + m; vals.push(val(ve)); p = ve; } else if (f === 5) ext = vi(le); else skip(w, le); }
      if (nm === name) for (const [a, b] of fs) { p = a; let id = 0, type = 0, tags = [], geo = []; while (p < b) { const q = vi(b), f = q >> 3, w = q & 7; if (f === 1) id = vi(b); else if (f === 2) { const m = vi(b), x = p + m; while (p < x) tags.push(vi(x)); } else if (f === 3) type = vi(b); else if (f === 4) { const m = vi(b), x = p + m; while (p < x) geo.push(vi(x)); } else skip(w, b); }
        if (type !== 3) continue; const props = {}; for (let i = 0; i < tags.length; i += 2) props[keys[tags[i]]] = vals[tags[i + 1]];
        const rings = []; let x = 0, y = 0, i = 0, cur = null; const zz = (v) => (v % 2 ? -(v + 1) / 2 : v / 2); while (i < geo.length) { const c = geo[i++], cmd = c & 7, cnt = Math.floor(c / 8); if (cmd === 7) { if (cur && cur.length > 2) rings.push(cur); cur = null; continue; } for (let k = 0; k < cnt; k++) { x += zz(geo[i++]); y += zz(geo[i++]); if (cmd === 1) cur = [[x / ext, y / ext]]; else cur.push([x / ext, y / ext]); } }
        feats.push({ id, props, rings }); } p = le; }
    return feats; }

  /* ---- polygons ---- */
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
  function clip(r, h) { for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]]) { const o = [], d = (p) => h - sg * p[ax]; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], da = d(a), db = d(b); if (da >= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } r = o; if (r.length < 3) return []; } return r; }
  function tidy(r, tol) { let o = r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > tol; }), ch = true; while (ch && o.length > 3) { ch = false; for (let i = 0; i < o.length && o.length > 3; i++) { const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-9, d = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l; if (d < tol) { o.splice(i, 1); ch = true; i--; } } } return o; }
  function inRing(p, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  /* narrowest width of a footprint, along the directions of its own walls */
  function width(r) { let w = 1e9; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; let m = 1e9, M = -1e9; r.forEach((p) => { const d = p[0] * nx + p[1] * ny; m = Math.min(m, d); M = Math.max(M, d); }); w = Math.min(w, M - m); } return w; }

  /* buildings in the frame. heights: OpenMapTiles writes 5 m when the map has neither a height nor a number of floors */
  function buildings(tiles, fr, half, scale) { const out = [], seen = new Set(), minW = 0.9 * scale / 1000;
    tiles.forEach(({ t: [z, tx, ty], feats }) => feats.forEach((f) => { const toL = (p) => fr.to(lngOf(tx + p[0], z), latOf(ty + p[1], z)); let outer = null; const polys = [];
      f.rings.forEach((r) => { const s = area(r); if (!s) return; if (outer === null) outer = Math.sign(s); if (Math.sign(s) === outer) polys.push({ o: r.map(toL), h: [] }); else if (polys.length) polys[polys.length - 1].h.push(r.map(toL)); });
      const H = +f.props.render_height || 0, base = +f.props.render_min_height || 0;
      polys.forEach((p) => { let o = tidy(clip(p.o, half), 0.05 * scale / 1000); if (o.length < 3) return; if (area(o) < 0) o.reverse(); const A = area(o); if (A < minW * minW * 1.5 || width(o) < minW) return;
        const k = [Math.round(o[0][0] * 2), Math.round(o[0][1] * 2), Math.round(A), Math.round(H)].join(); if (seen.has(k)) return; seen.add(k);
        const h = p.h.map((q) => tidy(clip(q, half), 0.05 * scale / 1000)).filter((q) => q.length > 2 && Math.abs(area(q)) > minW * minW && width(q) > minW * 0.8).map((q) => (area(q) > 0 ? q.reverse() : q));
        out.push({ id: out.length, o, h, A, known: H > 0 && Math.abs(H - 5) > 0.01, height: H, base }); }); }));
    return out; }

  /* ---- ground ---- */
  function heightGrid(px, z, x0, y0, w, h) { /* px: Float32 heights of w*h pixels, top-left at tile x0,y0 (256 px a tile) */
    return (lng, lat) => { const X = Math.max(0, Math.min(w - 1.001, (tileX(lng, z) - x0) * 256 - 0.5)), Y = Math.max(0, Math.min(h - 1.001, (tileY(lat, z) - y0) * 256 - 0.5)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j; return (px[j * w + i] * (1 - a) + px[j * w + i + 1] * a) * (1 - b) + (px[(j + 1) * w + i] * (1 - a) + px[(j + 1) * w + i + 1] * a) * b; }; }
  function ground(fr, half, hAt, base, n) { n = n || 72; const Z = new Float64Array((n + 1) * (n + 1)), st = 2 * half / n; let mn = 1e9, mx = -1e9;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { let v = 0; if (hAt) { const q = fr.from(-half + i * st, -half + j * st); v = hAt(q[0], q[1]); } Z[j * (n + 1) + i] = v; }
    for (let s = 0; s < 2 && hAt; s++) { const c = Z.slice(); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { let a = 0, k = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x > n || y > n) continue; a += c[y * (n + 1) + x]; k++; } Z[j * (n + 1) + i] = a / k; } }
    Z.forEach((v) => { mn = Math.min(mn, v); mx = Math.max(mx, v); }); for (let i = 0; i < Z.length; i++) Z[i] = Z[i] - mn + base;
    const m = hAt ? n : 1, sx = 2 * half / m, zz = (i, j) => (hAt ? Z[j * (n + 1) + i] : base), t = [], P = (i, j, top) => [-half + i * sx, -half + j * sx, top ? zz(i, j) : 0], tri = (a, b, c) => t.push(...a, ...b, ...c);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { tri(P(i, j, 1), P(i + 1, j, 1), P(i + 1, j + 1, 1)); tri(P(i, j, 1), P(i + 1, j + 1, 1), P(i, j + 1, 1)); }
    for (let i = 0; i < m; i++) { tri(P(i, 0, 0), P(i + 1, 0, 0), P(i + 1, 0, 1)); tri(P(i, 0, 0), P(i + 1, 0, 1), P(i, 0, 1)); tri(P(i + 1, m, 0), P(i, m, 0), P(i, m, 1)); tri(P(i + 1, m, 0), P(i, m, 1), P(i + 1, m, 1)); tri(P(0, i + 1, 0), P(0, i, 0), P(0, i, 1)); tri(P(0, i + 1, 0), P(0, i, 1), P(0, i + 1, 1)); tri(P(m, i, 0), P(m, i + 1, 0), P(m, i + 1, 1)); tri(P(m, i, 0), P(m, i + 1, 1), P(m, i, 1)); }
    /* flat underside: a fan around the centre, using every edge point, so the block is closed */
    const rim = []; for (let i = 0; i < m; i++) rim.push(P(i, 0, 0)); for (let i = 0; i < m; i++) rim.push(P(m, i, 0)); for (let i = m; i > 0; i--) rim.push(P(i, m, 0)); for (let i = m; i > 0; i--) rim.push(P(0, i, 0)); rim.forEach((a, i) => tri([0, 0, 0], rim[(i + 1) % rim.length], a));
    const at = (x, y) => { if (!hAt) return base; const X = Math.max(0, Math.min(n - 1e-6, (x + half) / st)), Y = Math.max(0, Math.min(n - 1e-6, (y + half) / st)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j; return (Z[j * (n + 1) + i] * (1 - a) + Z[j * (n + 1) + i + 1] * a) * (1 - b) + (Z[(j + 1) * (n + 1) + i] * (1 - a) + Z[(j + 1) * (n + 1) + i + 1] * a) * b; };
    return { tris: new Float32Array(t), at, relief: mx - mn }; }

  /* a closed block that stands on the slope: the floor goes into the ground, the roof is flat */
  function block(b, height, at, tri) { let lo = 1e9, hi = -1e9, s = 0; b.o.forEach((p) => { const z = at(p[0], p[1]); lo = Math.min(lo, z); hi = Math.max(hi, z); s += z; });
    const top = Math.max(s / b.o.length + height, hi + Math.min(2, height)), bot = Math.max(0.2, lo - 1.5), t = [], pts = [].concat(b.o, ...b.h), f = tri(b.o, b.h);
    f.forEach(([i, j, k]) => { const A = pts[i], B = pts[j], C = pts[k], up = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) > 0, q = up ? [A, B, C] : [A, C, B]; q.forEach((p) => t.push(p[0], p[1], top)); [q[0], q[2], q[1]].forEach((p) => t.push(p[0], p[1], bot)); });
    [b.o].concat(b.h).forEach((r) => r.forEach((a, i) => { const c = r[(i + 1) % r.length]; t.push(a[0], a[1], bot, c[0], c[1], bot, c[0], c[1], top, a[0], a[1], bot, c[0], c[1], top, a[0], a[1], top); }));
    return new Float32Array(t); }

  const E = { tileX, tileY, lngOf, latOf, frame, tilesFor, readTile, buildings, heightGrid, ground, block, area, inRing }; if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.MASSASite = E;
})(typeof window !== 'undefined' ? window : this);
