/* MASSA relief: carves a rubble-stone pattern into the walls of a body, as real geometry.
   Input: triangles in model units + k (print millimetres per model unit). Output: triangles in model units.
   Rules: only (near) vertical faces, stones stick out and joints stay at the original wall, so walls never get thinner;
   shared edges are split the same way on both sides, so a closed body stays closed. Works in the browser and in node. */
(function (root) {
  'use strict';
  const hash = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const sm = (t) => t * t * (3 - 2 * t);
  function vnoise(x, y, s) { const X = Math.floor(x), Y = Math.floor(y), a = sm(x - X), b = sm(y - Y); const p = hash(X, Y, s), q = hash(X + 1, Y, s), r = hash(X, Y + 1, s), t = hash(X + 1, Y + 1, s); return (p + (q - p) * a) + ((r + (t - r) * a) - (p + (q - p) * a)) * b; }

  /* height 0..1 of the stone wall at (u,v) in print mm. H = typical stone height in mm */
  function stoneField(u, v, H) {
    const w = 0.2 * H; const U = u + (vnoise(u / H * 0.9, v / H * 0.9, 1) - 0.5) * 2 * w + (vnoise(u / H * 3, v / H * 3, 2) - 0.5) * 0.35 * w, W = v + (vnoise(u / H * 0.7 + 40, v / H * 0.9, 3) - 0.5) * 2 * w + (vnoise(u / H * 3, v / H * 3 + 9, 4) - 0.5) * 0.35 * w;
    const RH = 2.2 * H, row = Math.floor(W / RH), CW = 3.6 * H; let sh = hash(row, 7, 5) * CW, c = Math.floor((U + sh) / CW);
    const jit = (i) => (i + (hash(i, row, 6) - 0.5) * 0.45) * CW - sh; if (U < jit(c)) c--; else if (U >= jit(c + 1)) c++;
    let x0 = jit(c), x1 = jit(c + 1), y0 = row * RH, y1 = y0 + RH, id = 1;
    for (let i = 0; i < 4; i++) { const a = x1 - x0, b = y1 - y0, r = hash(c * 31 + id, row, 8 + i), f = 0.36 + 0.28 * hash(c * 17 + id, row, 20 + i); let dir = 0;
      if (a > 2.7 * H) dir = 1; else if (b > 1.5 * H && (r < 0.8 || a < 1.3 * H)) dir = 2; else if (a > 1.7 * H && r < 0.45) dir = 1; if (!dir) break;
      if (dir === 1) { const s = x0 + a * f; if (U < s) { x1 = s; id = id * 2; } else { x0 = s; id = id * 2 + 1; } } else { const s = y0 + b * f; if (W < s) { y1 = s; id = id * 2; } else { y0 = s; id = id * 2 + 1; } } }
    const jw = Math.min(0.9, Math.max(0.36, 0.17 * H)), hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, rad = Math.min(hx, hy) * 0.55, qx = Math.abs(U - (x0 + x1) / 2) - hx + rad, qy = Math.abs(W - (y0 + y1) / 2) - hy + rad;
    const d = -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad) - jw / 2; if (d <= 0) return 0;
    const t = Math.min(1, d / (0.2 * H)), e = 1 - (1 - t) * (1 - t), top = 0.72 + 0.28 * hash(c * 13 + id, row, 30);
    return Math.max(0, Math.min(1, e * (top + (vnoise(u / H * 2.6, v / H * 2.6, 9) - 0.5) * 0.3))); }

  /* a rough surface with a direction: short trowel strokes along u. size = mm from ridge to ridge. concrete is calmer, with small pores */
  function roughField(u, v, size, kind) { const c = kind === 'concrete', P = size / 2, q = c ? 3 : 3.5, h = vnoise(u / (q * P), v / P, 41) * 0.6 + vnoise(u / (q * 0.45 * P) + 9, v / (0.75 * P) + 5, 42) * 0.4, t = sm(Math.max(0, Math.min(1, (h - 0.25) / 0.5))); if (!c) return t;
    const S = 5 * P, a = Math.floor(u / S), b = Math.floor(v / S), r = P * (0.35 + 0.35 * hash(a, b, 45)), x = u - (a + 0.2 + 0.6 * hash(a, b, 43)) * S, y = v - (b + 0.2 + 0.6 * hash(a, b, 44)) * S; return hash(a, b, 46) < 0.45 && x * x + y * y < r * r ? 0 : 0.35 + 0.65 * t; }

  /* surfaces a person would point at: triangles that continue each other with a turn of up to 12 degrees (a flat roof slope, a whole curved wall). returns a number for every triangle */
  function groups(tris, k) { const nT = tris.length / 9, G = new Int32Array(nT).fill(-1), ids = new Int32Array(nT * 3), vm = new Map(), N = new Float64Array(nT * 3), Q = 500, ox = tris[0], oy = tris[1], oz = tris[2]; let nv = 0;
    for (let i = 0; i < nT * 3; i++) { const key = Math.round((tris[i * 3] - ox) * k * Q) + ',' + Math.round((tris[i * 3 + 1] - oy) * k * Q) + ',' + Math.round((tris[i * 3 + 2] - oz) * k * Q); let v = vm.get(key); if (v === undefined) vm.set(key, v = nv++); ids[i] = v; } vm.clear();
    const E = new Map(), BIG = 67108864, ek = (a, b) => a < b ? a * BIG + b : b * BIG + a; for (let i = 0; i < nT; i++) { const p = i * 9, ux = tris[p + 3] - tris[p], uy = tris[p + 4] - tris[p + 1], uz = tris[p + 5] - tris[p + 2], vx = tris[p + 6] - tris[p], vy = tris[p + 7] - tris[p + 1], vz = tris[p + 8] - tris[p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l) { N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; } for (let j = 0; j < 3; j++) { const e = ek(ids[i * 3 + j], ids[i * 3 + (j + 1) % 3]), q = E.get(e); if (q) q.push(i); else E.set(e, [i]); } }
    let g = 0; for (let s0 = 0; s0 < nT; s0++) { if (G[s0] >= 0) continue; const st = [s0]; G[s0] = g; while (st.length) { const i = st.pop(); for (let j = 0; j < 3; j++) { const q = E.get(ek(ids[i * 3 + j], ids[i * 3 + (j + 1) % 3])); if (q.length !== 2) continue; const m = q[0] === i ? q[1] : q[0]; if (G[m] < 0 && N[i * 3] * N[m * 3] + N[i * 3 + 1] * N[m * 3 + 1] + N[i * 3 + 2] * N[m * 3 + 2] > 0.978) { G[m] = g; st.push(m); } } } g++; } return G; }

  const wallArea = (tris, k) => { let A = 0; for (let i = 0; i < tris.length; i += 9) { const ux = tris[i + 3] - tris[i], uy = tris[i + 4] - tris[i + 1], uz = tris[i + 5] - tris[i + 2], vx = tris[i + 6] - tris[i], vy = tris[i + 7] - tris[i + 1], vz = tris[i + 8] - tris[i + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz); if (L && Math.abs(nz) / L < 0.3) A += L / 2; } return A * k * k; };
  /* edge length to use so that all stone walls together stay under about maxTris triangles */
  const edgeFor = (area, maxTris, least) => Math.max(least || 0.3, Math.sqrt(area * 10 / (maxTris || 600000)));

  const stone = (tris, k, o) => carve(tris, k, { edge: o.edge, base: { kind: 'stone', size: o.size, depth: o.depth, rot: o.rot || 0, walls: true } });
  /* o.base: {kind, size, depth, rot, walls} for the whole body (walls: only the walls) or null. o.of[triangle] = index in o.specs, or -1. kind: stone, rough, concrete, smooth.
     rot: degrees, from the horizontal of the surface (on a flat roof: from its longest side). faces that look down are never carved */
  function carve(tris, k, o) {
    let vol = 0; for (let i = 0; i < tris.length; i += 9) { const a = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((j) => tris[i + j] - tris[j % 3]); vol += a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6]); }
    /* a body whose faces point inwards still gets stones that stick out */
    const SG = vol < 0 ? -1 : 1, L = o.edge || 0.3, LB = Math.max(L, o.edgeBase || L), specs = o.specs || [], nT = tris.length / 9; if (!nT) return tris;
    const ox = tris[0], oy = tris[1], oz = tris[2]; let X = [], Y = [], Z = []; const vm = new Map(), Q = 500; let T = []; const ti = [];
    for (let i = 0; i < nT; i++) { const t = [0, 0, 0]; for (let j = 0; j < 3; j++) { const p = i * 9 + j * 3, x = (tris[p] - ox) * k, y = (tris[p + 1] - oy) * k, z = (tris[p + 2] - oz) * k, key = Math.round(x * Q) + ',' + Math.round(y * Q) + ',' + Math.round(z * Q); let id = vm.get(key); if (id === undefined) { id = X.length; vm.set(key, id); X.push(x); Y.push(y); Z.push(z); } t[j] = id; }
      if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) { T.push(t[0], t[1], t[2]); ti.push(i); } }
    vm.clear(); const n0 = T.length / 3, NX = new Float64Array(n0), NY = new Float64Array(n0), NZ = new Float64Array(n0), wall = new Uint8Array(n0), BIG = 67108864;
    for (let i = 0; i < n0; i++) { const a = T[i * 3], b = T[i * 3 + 1], c = T[i * 3 + 2], ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vy = Y[c] - Y[a], vz = Z[c] - Z[a]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l > 1e-9) { NX[i] = nx / l; NY[i] = ny / l; NZ[i] = nz / l; if (Math.abs(NZ[i]) < 0.3) wall[i] = 1; } }
    const ek = (a, b) => a < b ? a * BIG + b : b * BIG + a, E = new Map();
    for (let i = 0; i < n0; i++) for (let j = 0; j < 3; j++) { const e = ek(T[i * 3 + j], T[i * 3 + (j + 1) % 3]); const q = E.get(e); if (q) q.push(i); else E.set(e, [i]); }
    /* facets: connected coplanar wall triangles */
    const F = new Int32Array(n0).fill(-1), fac = [], nb = (i, j) => { const q = E.get(ek(T[i * 3 + j], T[i * 3 + (j + 1) % 3])); return q && q.length === 2 ? (q[0] === i ? q[1] : q[0]) : -1; };
    for (let s = 0; s < n0; s++) { if (F[s] >= 0) continue; const id = fac.length, f = { nx: NX[s], ny: NY[s], nz: NZ[s], wall: !!wall[s], tr: [s], u0: null, on: false }; F[s] = id; fac.push(f); if (!NX[s] && !NY[s] && !NZ[s]) continue;
      for (let q = 0; q < f.tr.length; q++) for (let j = 0; j < 3; j++) { const m = nb(f.tr[q], j); if (m >= 0 && F[m] < 0 && NX[m] * f.nx + NY[m] * f.ny + NZ[m] * f.nz > 0.9995) { F[m] = id; f.tr.push(m); } } }
    fac.forEach((f) => { const l = Math.hypot(f.nx, f.ny); if (l > 0.02) { f.tx = -f.ny / l; f.ty = f.nx / l; } else { /* flat: along the longest side */ let b = 0; f.tx = 1; f.ty = 0; for (const t of f.tr) for (let j = 0; j < 3; j++) { const m = nb(t, j); if (m >= 0 && fac[F[m]] === f) continue; const p = T[t * 3 + j], q = T[t * 3 + (j + 1) % 3], x = X[q] - X[p], y = Y[q] - Y[p], d = Math.hypot(x, y); if (d > b + 1e-6) { b = d; const sg = x < -1e-9 || (Math.abs(x) <= 1e-9 && y < 0) ? -1 : 1; f.tx = sg * x / d; f.ty = sg * y / d; } } }
      f.vs = 1 / (l || 1); let sp = null; for (const t of f.tr) { const q = o.of ? o.of[ti[t]] : -1; if (q >= 0) { sp = specs[q]; break; } } if (!sp && o.base && (f.wall || !o.base.walls) && (!o.seen || f.tr.some((t) => o.seen[ti[t]]))) sp = o.base; if (sp && (sp.kind === 'smooth' || f.nz * SG < -0.3 || !(f.nx || f.ny || f.nz))) sp = null; f.sp = sp; f.bx = -f.nz * f.ty; f.by = f.nz * f.tx; f.bz = f.nx * f.ty - f.ny * f.tx; });
    /* a roof slope is often a few triangles that are not perfectly in one plane: they share one direction and one origin, so the texture runs through */
    const gr = new Int32Array(fac.length).fill(-1), GS = []; fac.forEach((f0, i0) => { if (gr[i0] >= 0 || f0.wall || !f0.sp) return; const M = [i0]; gr[i0] = GS.length; for (let q = 0; q < M.length; q++) { const f = fac[M[q]]; for (const t of f.tr) for (let j = 0; j < 3; j++) { const m = nb(t, j); if (m < 0) continue; const g = fac[F[m]]; if (gr[F[m]] >= 0 || g.wall || g.sp !== f.sp || f.nx * g.nx + f.ny * g.ny + f.nz * g.nz < 0.978) continue; gr[F[m]] = GS.length; M.push(F[m]); } } GS.push(M); });
    GS.forEach((M) => { if (M.length < 2) return; let x = 0, y = 0, z = 0, big = null, ba = -1; M.forEach((i) => { const f = fac[i]; let a = 0; for (const t of f.tr) { const p = T[t * 3], q = T[t * 3 + 1], r = T[t * 3 + 2]; a += Math.hypot((Y[q] - Y[p]) * (Z[r] - Z[p]) - (Z[q] - Z[p]) * (Y[r] - Y[p]), (Z[q] - Z[p]) * (X[r] - X[p]) - (X[q] - X[p]) * (Z[r] - Z[p]), (X[q] - X[p]) * (Y[r] - Y[p]) - (Y[q] - Y[p]) * (X[r] - X[p])); } x += a * f.nx; y += a * f.ny; z += a * f.nz; if (a > ba) { ba = a; big = f; } }); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; if (M.some((i) => fac[i].nx * x + fac[i].ny * y + fac[i].nz * z < 0.94)) return;
      const h = Math.hypot(x, y), tx = h > 0.02 ? -y / h : big.tx, ty = h > 0.02 ? x / h : big.ty; M.forEach((i) => { const f = fac[i]; f.tx = tx; f.ty = ty; f.bx = -z * ty; f.by = z * tx; f.bz = x * ty - y * tx; f.g2 = M; }); });
    const uvOf = (f, v) => f.wall ? [(f.u0 || 0) + X[v] * f.tx + Y[v] * f.ty, (Z[v] + oz * k) * f.vs] : [X[v] * f.tx + Y[v] * f.ty, X[v] * f.bx + Y[v] * f.by + Z[v] * f.bz];
    /* unroll the walls around the building, so stones continue around the corners; group facets that turn gently (curved walls) */
    const order = fac.map((f, i) => i).filter((i) => fac[i].wall).sort((a, b) => fac[b].tr.length - fac[a].tr.length); let gid = 0;
    order.forEach((s) => { if (fac[s].u0 !== null) return; fac[s].u0 = 0; fac[s].g = gid++; const st = [s];
      while (st.length) { const i = st.pop(), f = fac[i]; for (const t of f.tr) for (let j = 0; j < 3; j++) { const m = nb(t, j); if (m < 0) continue; const g = fac[F[m]]; if (F[m] === i || !g.wall || g.u0 !== null) continue; const a = T[t * 3 + j], b = T[t * 3 + (j + 1) % 3]; if (Math.abs(Z[a] - Z[b]) < 0.3 * Math.hypot(X[a] - X[b], Y[a] - Y[b])) continue;
        const px = (X[a] + X[b]) / 2, py = (Y[a] + Y[b]) / 2; g.u0 = f.u0 + px * f.tx + py * f.ty - (px * g.tx + py * g.ty); g.g = f.nx * g.nx + f.ny * g.ny > 0.85 ? f.g : gid++; st.push(F[m]); } } });
    const ext = {}; fac.forEach((f) => { if (!f.wall || f.u0 === null) return; const e = ext[f.g] || (ext[f.g] = [1e30, -1e30, 1e30, -1e30]); for (const t of f.tr) for (let j = 0; j < 3; j++) { const v = T[t * 3 + j], u = f.u0 + X[v] * f.tx + Y[v] * f.ty; e[0] = Math.min(e[0], u); e[1] = Math.max(e[1], u); e[2] = Math.min(e[2], Z[v]); e[3] = Math.max(e[3], Z[v]); } });
    let any = false; fac.forEach((f) => { if (!f.sp) return; let e; if (f.wall && f.u0 !== null) { const q = ext[f.g]; e = [q[0], q[1], (q[2] + oz * k) * f.vs, (q[3] + oz * k) * f.vs]; } else { e = [1e30, -1e30, 1e30, -1e30]; if (f.g2 && f.g2.e) e = f.g2.e; else { if (f.g2) f.g2.e = e; for (const i of f.g2 || [-1]) for (const t of i < 0 ? f.tr : fac[i].tr) for (let j = 0; j < 3; j++) { const q = uvOf(f, T[t * 3 + j]); e[0] = Math.min(e[0], q[0]); e[1] = Math.max(e[1], q[0]); e[2] = Math.min(e[2], q[1]); e[3] = Math.max(e[3], q[1]); } } }
      const H = f.sp.size || 2; if (f.sp.kind === 'stone' && !(e[1] - e[0] >= 1.1 * H && e[3] - e[2] >= 0.9 * H)) return; const r = (f.sp.rot || 0) * Math.PI / 180; f.on = true; any = true; f.c = [(e[0] + e[1]) / 2, (e[2] + e[3]) / 2]; f.cs = Math.cos(r); f.sn = Math.sin(r); }); if (!any) return tris;
    const high = (f, v) => { let [u, w] = uvOf(f, v); if (f.sn) { const a = u - f.c[0], b = w - f.c[1]; u = f.c[0] + a * f.cs + b * f.sn; w = f.c[1] - a * f.sn + b * f.cs; } const q = f.sp; return SG * (q.depth || 0.4) * (q.kind === 'stone' ? stoneField(u + 500, w + 500, q.size || 2) : roughField(u + 500, w + 500, q.size || 1, q.kind) * near[v]); };
    /* edges that are open (or shared by 3+) stay where they were */
    const pin = new Set(); let P = new Set(); E.forEach((q, e) => { if (q.length !== 2) { P.add(e); pin.add(Math.floor(e / BIG)); pin.add(e % BIG); } }); E.clear();
    let FT = Array.from(F), T2, F2; const L2 = L * L, LB2 = LB * LB, len2 = (a, b) => { const x = X[a] - X[b], y = Y[a] - Y[b], z = Z[a] - Z[b]; return x * x + y * y + z * z; };
    for (let pass = 0; pass < 30; pass++) { const M = new Map(); for (let i = 0; i < FT.length; i++) { if (!fac[FT[i]].on) continue; const lim = fac[FT[i]].sp === o.base ? LB2 : L2; const lng = 0.5 * Math.max(len2(T[i * 3], T[i * 3 + 1]), len2(T[i * 3 + 1], T[i * 3 + 2]), len2(T[i * 3 + 2], T[i * 3])); /* only the long sides are cut, so a narrow face turns into even triangles and not into slivers */ for (let j = 0; j < 3; j++) { const a = T[i * 3 + j], b = T[i * 3 + (j + 1) % 3], l2 = len2(a, b); if (l2 <= lim || l2 < lng) continue; const e = ek(a, b); if (M.has(e)) continue; const id = X.length; X.push((X[a] + X[b]) / 2); Y.push((Y[a] + Y[b]) / 2); Z.push((Z[a] + Z[b]) / 2); M.set(e, id); if (P.has(e)) { pin.add(id); P.add(ek(a, id)); P.add(ek(b, id)); } } }
      if (!M.size) break; T2 = []; F2 = []; const add = (a, b, c, f) => { T2.push(a, b, c); F2.push(f); };
      for (let i = 0; i < FT.length; i++) { let a = T[i * 3], b = T[i * 3 + 1], c = T[i * 3 + 2]; const f = FT[i]; let ab = M.get(ek(a, b)), bc = M.get(ek(b, c)), ca = M.get(ek(c, a)); const n = (ab !== undefined) + (bc !== undefined) + (ca !== undefined);
        if (!n) { add(a, b, c, f); continue; } if (n === 3) { add(a, ab, ca, f); add(ab, b, bc, f); add(ca, bc, c, f); add(ab, bc, ca, f); continue; }
        if (n === 1) { while (ab === undefined) { [a, b, c] = [b, c, a];[ab, bc, ca] = [bc, ca, ab]; } add(a, ab, c, f); add(ab, b, c, f); continue; }
        while (ca !== undefined) { [a, b, c] = [b, c, a];[ab, bc, ca] = [bc, ca, ab]; } add(ab, b, bc, f); if (len2(a, bc) < len2(ab, c)) { add(a, ab, bc, f); add(a, bc, c, f); } else { add(a, ab, c, f); add(ab, bc, c, f); } }
      T = T2; FT = F2; }
    /* move the vertices */
    const nv = X.length, first = new Int32Array(nv).fill(-1), more = new Map();
    for (let i = 0; i < FT.length; i++) { const f = FT[i]; for (let j = 0; j < 3; j++) { const v = T[i * 3 + j]; if (first[v] < 0) first[v] = f; else if (first[v] !== f) { const q = more.get(v); if (!q) more.set(v, [first[v], f]); else if (!q.includes(f)) q.push(f); } } }
    /* sharp edges of the building (and borders with a smooth surface) stay exactly where they were drawn: a rough texture fades out over the last 0.45 mm before them */
    const FADE = 0.45, near = new Float32Array(nv).fill(1), dst = new Float32Array(nv).fill(1e9); let soft = fac.some((f) => f.on && f.sp.kind !== 'stone');
    if (soft) { more.forEach((q, v) => { let b = false; for (let a = 0; a < q.length && !b; a++) { if (!fac[q[a]].on) b = true; for (let c = a + 1; c < q.length && !b; c++) { const x = fac[q[a]], y = fac[q[c]]; if (x.nx * y.nx + x.ny * y.ny + x.nz * y.nz < 0.87) b = true; } } if (b) dst[v] = 0; }); pin.forEach((v) => { dst[v] = 0; });
      for (let r = 0, go = true; go && r < 12; r++) { go = false; for (let i = 0; i < T.length; i += 3) { if (!fac[FT[i / 3]].on) continue; for (let j = 0; j < 3; j++) { const a = T[i + j], b = T[i + (j + 1) % 3]; if (dst[a] >= FADE && dst[b] >= FADE) continue; const d = Math.sqrt(len2(a, b)); if (dst[a] + d < dst[b]) { dst[b] = dst[a] + d; go = true; } if (dst[b] + d < dst[a]) { dst[a] = dst[b] + d; go = true; } } } }
      for (let v = 0; v < nv; v++) if (dst[v] < FADE) near[v] = sm(dst[v] / FADE); }
    const out = new Float32Array(T.length * 3), HV = new Float32Array(nv).fill(1), DX = new Float32Array(nv), DY = new Float32Array(nv), DZ = new Float32Array(nv);
    for (let v = 0; v < nv; v++) { if (first[v] < 0) continue; if (pin.has(v)) { if (fac[first[v]].on) HV[v] = 0.5; continue; } const fs = more.get(v) || [first[v]]; if (!fs.some((f) => fac[f].on)) continue;
      const cs = fs.map((i) => { const f = fac[i]; return [f.nx, f.ny, f.nz, f.on ? high(f, v) : 0]; }); let x = 0, y = 0, z = 0;
      for (let it = 0; it < (cs.length > 1 ? 24 : 1); it++) for (const c of cs) { const r = c[3] - (x * c[0] + y * c[1] + z * c[2]); x += r * c[0]; y += r * c[1]; z += r * c[2]; }
      const m = Math.hypot(x, y, z), mm = 1.6 * Math.max(...fs.map((i) => fac[i].on ? fac[i].sp.depth || 0.4 : 0)); if (m > mm) { x *= mm / m; y *= mm / m; z *= mm / m; } DX[v] = x; DY[v] = y; DZ[v] = z; HV[v] = Math.min(1, Math.hypot(x, y, z) / (mm / 1.6 || 1)); }
    for (let i = 0; i < T.length; i++) { const v = T[i]; out[i * 3] = (X[v] + DX[v]) / k + ox; out[i * 3 + 1] = (Y[v] + DY[v]) / k + oy; out[i * 3 + 2] = (Z[v] + DZ[v]) / k + oz; }
    out.h = new Float32Array(T.length); for (let i = 0; i < T.length; i++) out.h[i] = HV[T[i]];
    /* for the screen: where every corner sits in the pattern (u, v, size, depth) and the direction of the surface before carving, so light can be computed from the same height at every pixel. size < 0 = concrete, 0 = nothing to add */
    if (o.shade && soft) { const g = out.g = new Float32Array(T.length * 4), N = out.n = new Float32Array(T.length * 3); for (let i = 0; i < T.length; i++) { const f = fac[FT[(i / 3) | 0]], v = T[i], q = f.sp; N[i * 3] = f.nx * SG; N[i * 3 + 1] = f.ny * SG; N[i * 3 + 2] = f.nz * SG; if (!f.on || q.kind === 'stone') continue;
      let [u, w] = uvOf(f, v); if (f.sn) { const a = u - f.c[0], b = w - f.c[1]; u = f.c[0] + a * f.cs + b * f.sn; w = f.c[1] - a * f.sn + b * f.cs; } g[i * 4] = u + 500; g[i * 4 + 1] = w + 500; g[i * 4 + 2] = (q.size || 1) * (q.kind === 'concrete' ? -1 : 1); g[i * 4 + 3] = (q.depth || 0.3) * near[v]; } }
    return out; }

  const R = { stone, carve, groups, roughField, stoneField, wallArea, edgeFor }; if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.MASSARelief = R;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
