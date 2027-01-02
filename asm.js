/* MASSA: printing for assembly. a model of several colours is taken apart into pieces of one colour that go into each other from above,
   every colour gets a print file of its own, so no prime tower and no colour changes are needed.
   the pockets are cut by Bambu Studio itself (the later pieces are "negative parts" of the earlier ones), and the later pieces are printed GAP mm smaller on every side */
(function (root) {
  const GAP = 0.15, H = 0.4, SMALL = 300 /* mm3: a smaller piece cannot be glued by hand */, BEDMAX = 253, MAXPIECES = 14;
  const rest = () => new Promise((r) => setTimeout(r, 0));
  const boxOf = (t) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < t.length; i += 3) for (let d = 0; d < 3; d++) { const v = t[i + d]; if (v < b[d]) b[d] = v; if (v > b[d + 3]) b[d + 3] = v; } return b; };
  const join = (l) => { let n = 0; l.forEach((b) => { n = [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.min(n ? n[i] : Infinity, b[i]) : Math.max(n ? n[i] : -Infinity, b[i]))); }); return n; };

  /* the bodies of a print file of the site, in mm, in one place again. null = the file does not say where its parts were */
  async function read(F, u8, print) {
    const z = F.unzipSync(u8, { filter: (f) => ['3D/3dmodel.model', 'Metadata/model_settings.config', 'Metadata/massa.json'].includes(f.name) }); if (!z['3D/3dmodel.model']) return null;
    const txt = (k) => new TextDecoder().decode(z[k]), x = txt('3D/3dmodel.model'), by = new Map(), cols = []; let at = 0, where = null, names = null, loose = null;
    if (z['Metadata/model_settings.config']) { where = new Map(); names = new Map(); const g = txt('Metadata/model_settings.config');
      if (z['Metadata/massa.json']) JSON.parse(txt('Metadata/massa.json')).parts.forEach((p) => p.ids.forEach((id) => where.set(id, p)));
      else { /* a file from before the place was written down: it is found from the cut itself (align) */ let i = 0; loose = []; for (const m of g.matchAll(/<object id="\d+"><metadata key="name" value="(?:part_\d+_x(\d+)_y(\d+)(?:_z(\d+))?|model)"\/>([\s\S]*?)<\/object>/g)) { const p = { c: [+m[1] || 1, +m[2] || 1, +m[3] || 1], off: [0, 0, 0], turn: !!(print && print.parts && print.parts[i] && print.parts[i].turn), l: [] }; i++; loose.push(p); for (const q of m[4].matchAll(/<part id="(\d+)"/g)) where.set(+q[1], p); } if (!i) return null; }
      for (const m of g.matchAll(/<part id="(\d+)"[^>]*><metadata key="name" value="([^"]*)"/g)) names.set(+m[1], m[2]); }
    const nums = (a, e, keys) => { const r = []; let i = a; while (true) { i = x.indexOf(keys[0], i); if (i < 0 || i >= e) break; for (const k of keys) { i = x.indexOf(k, i) + k.length; r.push(+x.slice(i, x.indexOf('"', i))); } } return r; };
    while ((at = x.indexOf('<object ', at)) >= 0) { const h = x.slice(at, x.indexOf('>', at)), end = x.indexOf('</object>', at), vt = x.indexOf('</vertices>', at), id = +/id="(\d+)"/.exec(h)[1]; if (vt < 0 || vt > end) { at = end; continue; }
      const nm = names ? names.get(id) : (/name="([^"]*)"/.exec(h) || [])[1], c = /^body_\d+_([a-zA-Z0-9]+)/.exec(nm || ''), p = where && where.get(id); if (!c || (where && !p)) return null;
      if (!cols.includes(c[1])) cols.push(c[1]); const v = nums(at, vt, [' x="', ' y="', ' z="']), t = nums(vt, end, [' v1="', ' v2="', ' v3="']), q = new Float32Array(t.length * 3);
      t.forEach((i, j) => { let a = v[i * 3], b = v[i * 3 + 1], d = v[i * 3 + 2]; if (p) { a -= p.off[0]; b -= p.off[1]; d -= p.off[2]; if (p.turn) { const r = a; a = b; b = -r; } } q[j * 3] = a; q[j * 3 + 1] = b; q[j * 3 + 2] = d; });
      const o = by.get(nm) || { name: nm, c: c[1], l: [] }; o.l.push(q); by.set(nm, o); if (loose) p.l.push({ nm, q }); at = end; await rest(); }
    if (loose && !align(loose)) return null;
    const B = [...by.values()].map((o) => { const t = new Float32Array(o.l.reduce((a, q) => a + q.length, 0)); let i = 0; o.l.forEach((q) => { t.set(q, i); i += q.length; }); return { name: o.name, c: o.c, t }; }).filter((b) => b.t.length);
    if (!B.length) return null; const m = join(B.map((b) => boxOf(b.t))); B.forEach((b) => { for (let i = 0; i < b.t.length; i++) b.t[i] -= m[i % 3]; b.box = boxOf(b.t); }); return { B, cols, size: [m[3] - m[0], m[4] - m[1], m[5] - m[2]] };
  }

  /* the parts of a cut model back in their places: a body that was cut has the same outline on both sides of the cut */
  function align(L) {
    const done = [L[0]], left = L.slice(1), key = (p) => p.c.join(), most = (l) => { const m = new Map(); l.forEach(([v, w]) => { const k = Math.round(v * 50); m.set(k, (m.get(k) || 0) + w); }); const b = [...m].sort((a, c) => c[1] - a[1])[0]; if (!b) return null; let s = 0, n = 0; l.forEach(([v]) => { if (Math.abs(v - b[0] / 50) < 0.03) { s += v; n++; } }); return n ? { v: s / n, share: b[1] / l.reduce((a, c) => a + c[1], 0) } : null; };
    const side = (q, d, hi) => { let e = hi ? -Infinity : Infinity; for (let i = d; i < q.length; i += 3) if (hi ? q[i] > e : q[i] < e) e = q[i]; const r = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i + d] - e) < 0.002) for (let k = 0; k < 3; k++) { if (q[i + k] < r[k]) r[k] = q[i + k]; if (q[i + k] > r[k + 3]) r[k + 3] = q[i + k]; } return r; };
    for (let guard = 0; left.length && guard < 200; guard++) { let ok = false;
      for (const b of left) { for (const a of done) { const df = [0, 1, 2].filter((d) => a.c[d] !== b.c[d]); if (df.length !== 1 || Math.abs(a.c[df[0]] - b.c[df[0]]) !== 1) continue; const d = df[0], up = b.c[d] > a.c[d], wa = {}, V = [[], [], []]; a.l.forEach((m) => { wa[m.nm] = m.q; });
        for (const m of b.l) { const q = wa[m.nm]; if (!q) continue; const p = side(q, d, up), r = side(m.q, d, !up); for (let k = 0; k < 3; k++) if (k === d) V[k].push([p[k] - r[k], 1]); else if (Math.abs((p[k + 3] - p[k]) - (r[k + 3] - r[k])) < 0.05) V[k].push([p[k] - r[k], 1]); }
        /* along the cut a body can end a little before the line, never after it: the largest step is the line */ const t = V.map((v, k) => (k === d ? (v.length ? { v: Math.max(...v.map((q) => q[0])), share: 1 } : null) : most(v))); if (t.some((v) => !v || v.share < 0.5)) continue; b.l.forEach((m) => { for (let i = 0; i < m.q.length; i++) m.q[i] += t[i % 3].v; }); done.push(b); left.splice(left.indexOf(b), 1); ok = true; break; } if (ok) break; }
      if (!ok) return false; }
    return true;
  }

  /* which body goes in before which, and the pieces */
  async function plan(M) {
    const B = M.B, n = B.length, NX = Math.ceil(M.size[0] / H) + 2, NY = Math.ceil(M.size[1] / H) + 2, C = new Array(NX * NY).fill(null), o = 0.313 * H;
    for (let bi = 0; bi < n; bi++) { const b = B[bi], t = b.t, G = new Map(); b.vol = 0; b.area = 0;
      for (let q = 0; q < t.length; q += 9) { const ax = t[q], ay = t[q + 1], az = t[q + 2], bx = t[q + 3], by = t[q + 4], bz = t[q + 5], cx = t[q + 6], cy = t[q + 7], cz = t[q + 8], d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(d) < 1e-9) continue;
        const i0 = Math.ceil((Math.min(ax, bx, cx) - o) / H), i1 = Math.floor((Math.max(ax, bx, cx) - o) / H), j0 = Math.ceil((Math.min(ay, by, cy) - o) / H), j1 = Math.floor((Math.max(ay, by, cy) - o) / H);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const X = i * H + o, Y = j * H + o, u = ((X - ax) * (cy - ay) - (cx - ax) * (Y - ay)) / d, v = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / d; if (u < 0 || v < 0 || u + v > 1) continue; const k = i * NY + j; let l = G.get(k); if (!l) G.set(k, l = []); l.push(az + u * (bz - az) + v * (cz - az)); } }
      for (const [k, z] of G) { z.sort((p, q) => p - q); let any = 0; for (let a = 0; a + 1 < z.length; a += 2) if (z[a + 1] - z[a] > 0.02) { (C[k] || (C[k] = [])).push([bi, z[a], z[a + 1]]); b.vol += (z[a + 1] - z[a]) * H * H; any = 1; } b.area += any * H * H; } if (bi % 20 === 19) await rest(); }
    const mk = () => Array.from({ length: n }, () => new Float32Array(n)), A = mk(), V = mk(), K = mk(), touch = (p, q, v) => { K[p][q] += v; K[q][p] += v; };
    for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NY - 1; j++) { const l = C[i * NY + j]; if (!l) continue;
      for (let p = 0; p < l.length; p++) for (let q = 0; q < l.length; q++) { const P = l[p], Q = l[q]; if (P[0] === Q[0]) continue; const len = Q[2] - Math.max(Q[1], P[2]); /* Q has material over P */ if (len > 0.15) { A[P[0]][Q[0]] += H * H; V[P[0]][Q[0]] += len * H * H; } if (p < q && Math.min(P[2], Q[2]) - Math.max(P[1], Q[1]) > -0.12) touch(P[0], Q[0], H * H); }
      for (const r of [C[(i + 1) * NY + j], C[i * NY + j + 1]]) if (r) for (const P of l) for (const Q of r) if (P[0] !== Q[0]) { const h = Math.min(P[2], Q[2]) - Math.max(P[1], Q[1]); if (h > 0) touch(P[0], Q[0], h * H); } }
    await rest();
    const vc = {}; B.forEach((b) => { vc[b.c] = (vc[b.c] || 0) + b.vol; }); const order = Object.keys(vc).sort((a, b) => vc[b] - vc[a]), base = order[0];
    /* an edge p -> q: q lies over p, so q goes in later. small overlaps are cut away instead */
    const ED = B.map(() => new Set()); for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) if (A[p][q] > Math.max(40, 0.15 * Math.min(B[p].area, B[q].area))) ED[p].add(q);
    /* two colours that hold each other: the smallest overlap of the ring is given up */
    for (let guard = 0; guard < 400; guard++) { const id = Array(n).fill(-1), low = [], on = [], st = [], comp = Array(n).fill(-1); let ix = 0, nc = 0;
      const go = (v) => { id[v] = low[v] = ix++; st.push(v); on[v] = 1; for (const w of ED[v]) { if (id[w] < 0) { go(w); low[v] = Math.min(low[v], low[w]); } else if (on[w]) low[v] = Math.min(low[v], id[w]); } if (low[v] === id[v]) { let w; do { w = st.pop(); on[w] = 0; comp[w] = nc; } while (w !== v); nc++; } };
      for (let v = 0; v < n; v++) if (id[v] < 0) go(v); let best = null;
      for (let p = 0; p < n; p++) for (const q of ED[p]) if (comp[p] === comp[q] && B[p].c !== B[q].c && (!best || V[p][q] < V[best[0]][best[1]])) best = [p, q]; if (!best) break; ED[best[0]].delete(best[1]); }
    const lev = B.map((b) => (b.c === base ? 0 : 1)); for (let ch = true, it = 0; ch && it < 200; it++) { ch = false; for (let p = 0; p < n; p++) for (const q of ED[p]) { const w = lev[p] + (B[p].c === B[q].c ? 0 : 1); if (lev[q] < w) { lev[q] = w; ch = true; } } }
    const col = B.map((b) => b.c), dust = []; let P = [];
    const group = () => { const id = Array(n).fill(-1); P = []; for (let i = 0; i < n; i++) { if (id[i] >= 0 || !(B[i].vol > 0) || dust.includes(i)) continue; const s = [i], g = []; id[i] = P.length; while (s.length) { const q = s.pop(); g.push(q); for (let r = 0; r < n; r++) if (id[r] < 0 && B[r].vol > 0 && !dust.includes(r) && K[q][r] > 1 && col[r] === col[i] && lev[r] === lev[i]) { id[r] = P.length; s.push(r); } } const x = join(g.map((k) => B[k].box)); P.push({ lev: lev[i], c: col[i], g, vol: g.reduce((a, k) => a + B[k].vol, 0), thin: Math.min(x[3] - x[0], x[4] - x[1], x[5] - x[2]) < 1 }); } return id; };
    /* crumbs are printed with the piece they touch, in its colour (the same colour first) */
    const small = { n: 0, vol: 0, by: {} }; for (let guard = 0; guard < 500; guard++) { const id = group(), s = P.filter((p) => p.vol < SMALL || p.thin).sort((a, b) => a.vol - b.vol)[0]; if (!s) break;
      const near = new Map(); s.g.forEach((i) => { for (let r = 0; r < n; r++) if (K[i][r] > 0 && id[r] >= 0 && P[id[r]] !== s) { const t = P[id[r]]; near.set(t, (near.get(t) || 0) + K[i][r] * (t.c === s.c ? 3 : 1)); } });
      const to = [...near].sort((a, b) => b[1] - a[1])[0]; if (!to) { s.g.forEach((i) => dust.push(i)); continue; }
      s.g.forEach((i) => { col[i] = to[0].c; lev[i] = to[0].lev; to[0].g.forEach((r) => { if (K[i][r] > 0) { K[i][r] += 2; K[r][i] += 2; } }); }); }
    B.forEach((b, i) => { if (b.vol > 0 && col[i] !== b.c) { small.n++; small.vol += b.vol; small.by[b.c] = (small.by[b.c] || 0) + b.vol; } });
    let cutV = 0; for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) if (lev[q] < lev[p] && col[p] !== undefined) cutV += V[p][q];
    P.sort((a, b) => a.lev - b.lev || b.vol - a.vol); P.forEach((p, i) => { p.no = i + 1; p.box = join(p.g.map((k) => B[k].box)); });
    /* how much of the bottom of a piece is flat */
    const pid = Array(n).fill(-1); P.forEach((p, i) => p.g.forEach((k) => { pid[k] = i; })); const lows = P.map(() => new Map()); for (const l of C) { if (!l) continue; const m = new Map(); for (const q of l) { const k = pid[q[0]]; if (k >= 0 && !(m.get(k) <= q[1])) m.set(k, q[1]); } for (const [k, z] of m) { const r = Math.round(z * 5); lows[k].set(r, (lows[k].get(r) || 0) + 1); } }
    P.forEach((p, i) => { let a = 0; lows[i].forEach((v) => { a += v; }); const z = Math.round(p.box[2] * 5); p.flat = a ? ((lows[i].get(z) || 0) + (lows[i].get(z + 1) || 0)) / a : 1; });
    const other = order.slice(1), kept = new Set(P.map((p) => p.c)), total = B.reduce((a, b) => a + b.vol, 0); let why = null;
    if (order.length < 2) why = 'one'; else if (kept.size < 2) why = 'tiny'; else if (P.length > MAXPIECES) why = 'many'; else if (other.some((c) => (small.by[c] || 0) > 0.25 * vc[c])) why = 'tiny'; else if (cutV > 0.04 * total) why = 'locked';
    return { P, C, NX, NY, lev, col, base, order, small, cut: cutV, dust: dust.length, why, total };
  }

  /* everything above the body inside the earlier piece is cleared, so the later piece can go down. one closed prism over every triangle */
  function sweep(M, R, body, early) {
    const t = M.B[body].t, top = M.size[2] + 2, out = [];
    for (let q = 0; q < t.length; q += 9) { const ux = t[q + 3] - t[q], uy = t[q + 4] - t[q + 1], vx = t[q + 6] - t[q], vy = t[q + 7] - t[q + 1], a2 = ux * vy - uy * vx; if (!(Math.abs(a2) > 1e-4)) continue;
      const zl = Math.min(t[q + 2], t[q + 5], t[q + 8]), x0 = Math.min(t[q], t[q + 3], t[q + 6]), x1 = Math.max(t[q], t[q + 3], t[q + 6]), y0 = Math.min(t[q + 1], t[q + 4], t[q + 7]), y1 = Math.max(t[q + 1], t[q + 4], t[q + 7]); let hit = false;
      for (let i = Math.max(0, Math.floor(x0 / H) - 1); i <= Math.min(R.NX - 1, Math.ceil(x1 / H)) && !hit; i++) for (let j = Math.max(0, Math.floor(y0 / H) - 1); j <= Math.min(R.NY - 1, Math.ceil(y1 / H)) && !hit; j++) { const l = R.C[i * R.NY + j]; if (l) for (const e of l) if (early.has(e[0]) && e[2] > zl + 0.02) { hit = true; break; } }
      /* some files have bodies that are inside out, so the side the triangle looks to is not trusted */ if (hit) out.push((a2 > 0 ? [0, 1, 2] : [0, 2, 1]).map((k) => [t[q + k * 3], t[q + k * 3 + 1], t[q + k * 3 + 2] - 0.02])); }
    const r = new Float32Array(out.length * 72); let w = 0; const f = (...p) => p.forEach((v) => { r[w++] = v[0]; r[w++] = v[1]; r[w++] = v[2]; });
    out.forEach((a) => { const u = a.map((v) => [v[0], v[1], top]); f(a[0], a[2], a[1]); f(u[0], u[1], u[2]); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; f(a[i], a[j], u[j]); f(a[i], u[j], u[i]); } }); return r;
  }

  /* o: hexOf(colour), title, cfg, support (the model needs supports). returns {why} or { files: [{c, files}], info } */
  async function make(E, PL, F, u8, o) {
    const M = await read(F, u8, o.print); if (!M) return { why: 'file' }; const R = await plan(M), info = { gap: GAP, small: R.small.n, smallShare: R.small.vol / R.total, cut: R.cut / 1000, pieces: R.P.map((p) => ({ no: p.no, c: p.c, lev: p.lev, cm3: Math.round(p.vol / 100) / 10, size: [0, 1, 2].map((d) => Math.round((p.box[d + 3] - p.box[d]) * 10) / 10), z: p.box[2] })) };
    if (R.why) return { why: R.why, info };
    const B = M.B, objs = [];
    for (let i = 0; i < R.P.length; i++) { const p = R.P[i], early = new Set(p.g), later = []; R.P.forEach((q) => { if (q.lev > p.lev) q.g.forEach((k) => { const a = B[k].box, b = p.box; if (a[0] < b[3] + 0.5 && a[3] > b[0] - 0.5 && a[1] < b[4] + 0.5 && a[4] > b[1] - 0.5 && a[2] < b[5]) later.push(k); }); });
      const neg = []; for (const k of later) { neg.push({ name: 'pocket_' + B[k].name, t: B[k].t, box: B[k].box }); const s = sweep(M, R, k, early); if (s.length) neg.push({ name: 'way_' + B[k].name, t: s, box: boxOf(s), raw: true }); } await rest();
      const size = [0, 1, 2].map((d) => p.box[d + 3] - p.box[d]), ax = size.map((v, d) => (d === 2 ? (v > BEDMAX ? 99 : 1) : Math.ceil(v / BEDMAX - 1e-9))); if (ax[2] > 1 || ax[0] * ax[1] > 9) return { why: 'big', info };
      const cut = [ax[0] > 1, ax[1] > 1, false], many = ax[0] * ax[1] > 1;
      for (let x = 0; x < ax[0]; x++) for (let y = 0; y < ax[1]; y++) { const c = [x, y, 0], lo = c.map((v, d) => p.box[d] + size[d] * v / ax[d]), hi = c.map((v, d) => p.box[d] + size[d] * (v + 1) / ax[d]), cell = (b) => (many ? PL.cellTris(E, b.t, { mn: b.box.slice(0, 3), mx: b.box.slice(3) }, lo, hi, cut, { units: 'mm', scale: 1 }) : b.t), parts = [];
        for (const k of p.g) { const t = cell(B[k]); if (t && t.length) parts.push({ name: B[k].name, t }); } if (!parts.length) continue;
        const bx = join(parts.map((q) => boxOf(q.t))); neg.forEach((b) => { if (b.box[0] < bx[3] && b.box[3] > bx[0] && b.box[1] < bx[4] && b.box[4] > bx[1]) parts.push({ name: b.name, t: b.t, raw: b.raw, neg: true }); });
        objs.push({ p, parts, box: bx, label: many ? `${p.no}${'abcdefghi'[x * ax[1] + y]}` : String(p.no) }); await rest(); } }
    info.pieces.forEach((q) => { q.labels = objs.filter((b) => b.p.no === q.no).map((b) => b.label); });
    const files = []; for (const c of R.order) { const l = objs.filter((b) => b.p.c === c); if (l.length) { const r = await write(E, PL, l, c, o, R.base); files.push(r); } } info.files = files.map((f) => ({ c: f.c, plates: f.plates, labels: f.labels })); return { files, info };
  }

  /* one print file, one filament: the pieces stand on the plates in rows, 8 mm apart */
  async function write(E, PL, L, c, o, base) {
    const B = 256, S = B * 1.2, sz = (b) => [b.box[3] - b.box[0], b.box[4] - b.box[1]], plates = [];
    L.slice().sort((a, b) => sz(b)[1] - sz(a)[1]).forEach((b) => { const [w, d] = sz(b); for (const p of plates) { for (const r of p.rows) if (r.x + w <= BEDMAX && d <= r.d) { b.at = [r.x, r.y]; r.x += w + 8; p.l.push(b); return; } const y = p.rows.reduce((a, r) => a + r.d + 8, 0); if (y + d <= BEDMAX) { p.rows.push({ x: w + 8, y, d }); b.at = [0, y]; p.l.push(b); return; } } plates.push({ rows: [{ x: w + 8, y: 0, d }], l: [b] }); b.at = [0, 0]; });
    const cols = Math.ceil(Math.sqrt(plates.length) - 1e-9), enc = new TextEncoder(), chunks = []; let buf = [], len = 0, id = 1, cfg = '', pl = '', ident = 1; const items = [], esc = (s) => String(s).replace(/[<>&"]/g, '_'), flush = () => { if (buf.length) { chunks.push(enc.encode(buf.join(''))); buf = []; len = 0; } }, put = (x) => { buf.push(x); len += x.length; if (len > 4e6) flush(); };
    put(`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">\n<metadata name="Application">BambuStudio-${o.cfg.one.version}</metadata>\n<metadata name="BambuStudio:3mfVersion">1</metadata>\n<metadata name="Title">${esc(o.title)}</metadata>\n<resources>\n`);
    for (let i = 0; i < plates.length; i++) { const P = plates[i], W = Math.max(...P.l.map((b) => b.at[0] + sz(b)[0])), D = Math.max(...P.l.map((b) => b.at[1] + sz(b)[1])); let inst = '';
      for (const b of P.l) { const [w, d] = sz(b), off = [-b.box[0] - w / 2, -b.box[1] - d / 2, -b.box[2]], mesh = [];
        for (let j = 0; j < b.parts.length; j++) { const q = b.parts[j]; let m; if (q.raw) { const n = q.t.length / 3; m = { pts: [], p: new Float64Array(q.t.length), idx: [] }; for (let v = 0; v < n; v++) { m.pts.push(v * 3); m.idx.push(v); for (let e = 0; e < 3; e++) m.p[v * 3 + e] = q.t[v * 3 + e] + off[e]; } m = weld(m); } else m = E.solidMesh(q.t, 1, off); if (!m.idx.length) continue; const me = id++;
          put(`<object id="${me}" type="model"><mesh><vertices>`); for (const v of m.pts) put(`<vertex x="${+m.p[v].toFixed(4)}" y="${+m.p[v + 1].toFixed(4)}" z="${+m.p[v + 2].toFixed(4)}"/>`); put('</vertices><triangles>'); for (let v = 0; v < m.idx.length; v += 3) put(`<triangle v1="${m.idx[v]}" v2="${m.idx[v + 1]}" v3="${m.idx[v + 2]}"/>`); put('</triangles></mesh></object>\n'); mesh.push({ me, q }); if (j % 20 === 19) await rest(); }
        const ob = id++, first = b.p.lev === 0 && b.p.c === base, name = `piece_${b.label}`, sup = b.p.flat < 0.97 || (first && o.support), set = [['name', name], ['extruder', 1]].concat(first ? [] : [['xy_contour_compensation', -GAP], ['xy_hole_compensation', GAP], ['wall_generator', 'arachne']], sup ? [['enable_support', 1], ['support_type', 'tree(auto)']] : []);
        put(`<object id="${ob}" type="model"><components>${mesh.map((m) => `<component objectid="${m.me}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join('')}</components></object>\n`); b.sup = sup;
        items.push(`<item objectid="${ob}" transform="1 0 0 0 1 0 0 0 1 ${(i % cols * S + (B - W) / 2 + b.at[0] + w / 2).toFixed(4)} ${(-Math.floor(i / cols) * S + (B - D) / 2 + b.at[1] + d / 2).toFixed(4)} 0" printable="1"/>`);
        cfg += `<object id="${ob}">${set.map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join('')}${mesh.map((m) => `<part id="${m.me}" subtype="${m.q.neg ? 'negative_part' : 'normal_part'}"><metadata key="name" value="${esc(m.q.name)}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>${m.q.neg ? '' : '<metadata key="extruder" value="1"/>'}</part>`).join('\n')}</object>\n`;
        inst += `<model_instance><metadata key="object_id" value="${ob}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${ident++}"/></model_instance>`; }
      pl += `<plate><metadata key="plater_id" value="${i + 1}"/><metadata key="plater_name" value="${P.l.map((b) => b.label).join(' ')}"/><metadata key="locked" value="true"/>${inst}</plate>\n`; }
    put(`</resources>\n<build>${items.join('')}</build>\n</model>\n`); flush(); let tot = 0; chunks.forEach((q) => { tot += q.length; }); const model = new Uint8Array(tot); let q = 0; chunks.forEach((a) => { model.set(a, q); q += a.length; }); const head = '<?xml version="1.0" encoding="UTF-8"?>\n';
    return { c, plates: plates.length, labels: plates.map((p) => p.l.map((b) => b.label)), support: L.some((b) => b.sup), files: {
      '[Content_Types].xml': enc.encode(head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
      '_rels/.rels': enc.encode(head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
      '3D/3dmodel.model': model, 'Metadata/model_settings.config': enc.encode(`${head}<config>\n${cfg}${pl}</config>\n`), 'Metadata/project_settings.config': enc.encode(JSON.stringify(PL.settings(o.cfg, [o.hexOf(c)], plates.map(() => null)), null, 1)) } };
  }
  /* the corners of every prism are shared, 24 corners become 6 */
  function weld(m) { const p = [], pts = [], idx = []; for (let s = 0; s < m.idx.length; s += 24) { const k = new Map(); for (let i = s; i < s + 24; i++) { const v = [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]], key = v.join(); let at = k.get(key); if (at === undefined) { at = pts.length; k.set(key, at); pts.push(p.length); p.push(...v); } idx.push(at); } } return { p, pts, idx }; }

  const API = { make, read, plan, GAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MASSAAsm = API;
})(typeof self !== 'undefined' ? self : this);
