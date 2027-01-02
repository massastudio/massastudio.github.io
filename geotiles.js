/* MASSA site library, data: buildings and streets of Overture Maps (OpenStreetMap, and buildings found in aerial images where OpenStreetMap has none).
   one big open file for every theme, read in small ranges. a new release comes every month and old ones are deleted, so the newest one is looked up */
(function (root) {
  'use strict';
  const BK = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/';
  const gun = async (u8) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const get = async (url, opt, ms) => { const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms || 20000); try { const r = await fetch(url, Object.assign({ signal: ac.signal, credentials: 'omit' }, opt)); if (!r.ok) throw new Error('tiles ' + r.status); return new Uint8Array(await r.arrayBuffer()); } finally { clearTimeout(to); } };
  let rel = null; const release = () => rel || (rel = get(BK + '?list-type=2&prefix=tiles/&delimiter=/', {}, 12000).then((u) => { const L = [...new TextDecoder().decode(u).matchAll(/<Prefix>(tiles\/\d{4}-\d\d-\d\d\.\d+\/)<\/Prefix>/g)].map((m) => m[1]).sort(); if (!L.length) throw new Error('no release'); return L[L.length - 1]; }).catch((e) => { rel = null; throw e; }));

  /* ---- PMTiles v3 ---- */
  function dir(b) { let p = 0; const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; }, n = vi(), E = []; let id = 0;
    for (let i = 0; i < n; i++) { id += vi(); E.push({ id, run: 0, len: 0, off: 0 }); } for (let i = 0; i < n; i++) E[i].run = vi(); for (let i = 0; i < n; i++) E[i].len = vi(); for (let i = 0; i < n; i++) { const v = vi(); E[i].off = v === 0 && i ? E[i - 1].off + E[i - 1].len : v - 1; } return E; }
  function tileId(z, x, y) { let a = 0, d = 0; for (let i = 0; i < z; i++) a += Math.pow(4, i); for (let s = Math.pow(2, z - 1); s >= 1; s /= 2) { const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } const t = x; x = y; y = t; } } return a + d; }
  function archive(name) { let H = null; const leaf = new Map(), C = new Map(), rng = async (a, n) => get(BK + (await release()) + name + '.pmtiles', { headers: { Range: `bytes=${a}-${a + n - 1}` } });
    const head = () => H || (H = rng(0, 16384).then(async (b) => { const v = new DataView(b.buffer, b.byteOffset), u = (o) => Number(v.getBigUint64(o, true)); if (b[0] !== 80 || b[1] !== 77 || b[7] !== 3) throw new Error('pmtiles'); return { lo: u(40), td: u(56), gz: b[98] === 2, zmax: b[101], dir: dir(await gun(b.subarray(u(8), u(8) + u(16)))) }; }).catch((e) => { H = null; throw e; }));
    const tile = async (z, x, y) => { const h = await head(), t = tileId(z, x, y); let D = h.dir; for (let k = 0; k < 4; k++) { let lo = 0, hi = D.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (D[m].id <= t) lo = m; else hi = m - 1; } const e = D[lo]; if (!e || e.id > t) return null; if (e.run) { if (t >= e.id + e.run) return null; const b = await rng(h.td + e.off, e.len); return h.gz ? gun(b) : b; }
        if (!leaf.has(e.off)) leaf.set(e.off, rng(h.lo + e.off, e.len).then(gun).then(dir).catch((x2) => { leaf.delete(e.off); throw x2; })); D = await leaf.get(e.off); } return null; };
    return (z, x, y) => { const k = z + '/' + x + '/' + y; if (!C.has(k)) { if (C.size > 60) C.delete(C.keys().next().value); C.set(k, tile(z, x, y).catch((e) => { C.delete(k); throw e; })); } return C.get(k); }; }
  const bT = archive('buildings'), rT = archive('transportation');

  /* the same form the geometry already reads: heights only where a person wrote them in the map, not where a computer guessed */
  function house(f) { const p = f.props, H = p['@height_source'] === 'OpenStreetMap' ? +p.height || 0 : 0; return { id: f.id, rings: f.rings, props: { ovt: true, render_height: H, lvl: +p.num_floors || 0, render_min_height: +p.min_height || 0, air: !/OpenStreetMap/.test(p['@geometry_source'] || 'OpenStreetMap') } }; }
  /* typical widths in metres. the map has centre lines only */
  const W = { motorway: 14, trunk: 13, primary: 12, secondary: 10, tertiary: 9, residential: 7, unclassified: 7, living_street: 6, service: 4.5, pedestrian: 5, busway: 7, unknown: 5, footway: 2, steps: 2.4, path: 1.8, track: 3 }, WALK = new Set(['footway', 'steps', 'path', 'track']);
  function street(f) { const p = f.props, c = p.class; let w = W[c]; if (p.subtype !== 'road' || !w || /sidewalk|crosswalk|parking_aisle|cycle_crossing/.test(p.subclass || '') || /"is_tunnel"/.test(p.road_flags || '') && !/between/.test(p.road_flags)) return null;
    const one = /"denied"/.test(p.access_restrictions || '') && /"heading":"backward"/.test(p.access_restrictions) && !/"(using|mode|during|vehicle)"/.test(p.access_restrictions); if (/link/.test(p.subclass || '')) w *= 0.7; else if (/alley|driveway/.test(p.subclass || '')) w = 3.5; else if (one && w > 7) w *= 0.65; return { id: f.id, rings: f.rings, props: { w, walk: WALK.has(c) } }; }
  async function load(G, t) { const [b, r] = await Promise.all([bT(...t), rT(...t)]); if (!b && !r) return { b: [], r: [] }; const B = b ? G.readTile(b, 'building').filter((f) => !f.props.is_underground) : [], P = b ? G.readTile(b, 'building_part').filter((f) => !f.props.is_underground) : [], has = new Set(P.map((f) => f.props.building_id));
    return { b: B.filter((f) => !(f.props.has_parts && has.has(f.props.id))).concat(P).map(house), r: r ? G.readTile(r, 'segment', 2).map(street).filter(Boolean) : [] }; }
  const API = { load, buildingTile: bT, release }; if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MASSATiles = API;
})(typeof window !== 'undefined' ? window : this);
