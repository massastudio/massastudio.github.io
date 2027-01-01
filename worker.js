/* מסה: הבדיקה והתיקון של המודל רצים כאן, ברקע, כדי שהדף לא ייתקע גם בקובץ כבד */
importScripts('engine.js' + self.location.search, 'relief.js' + self.location.search);
/* פתיחת הקובץ עצמה. גם היא רצה ברקע ומדווחת כמה כבר נקרא */
const R3 = 'https://cdn.jsdelivr.net/npm/rhino3dm@8.17.0/', FF = 'https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js';
async function load({ id, name, src }) {
  const E = self.MASSAEngine, say = (p, s) => postMessage({ id, p, s });
  try {
    say(0, 'open'); const ext = name.split('.').pop().toLowerCase(), libs = {}, buf = src instanceof Blob ? await src.arrayBuffer() : src;
    try { if (ext === '3dm') { importScripts(R3 + 'rhino3dm.js'); libs.rhino = await self.rhino3dm({ locateFile: (f) => R3 + f }); } else if (ext === '3mf') { importScripts(FF); libs.fflate = self.fflate; } } catch (x) { throw new Error('lib'); }
    E.progress(say); const m = E.span(ext === '3dm' ? 0.1 : 0, 0.97, () => E.parse(name, buf, libs), 'read');
    postMessage({ id, ok: m }, m.layers.map((l) => l.tris.buffer));
  } catch (x) { postMessage({ id, err: String(x && x.message || x) }); } finally { E.progress(null); }
}
onmessage = (e) => { if (e.data.op === 'load') { load(e.data); return; }
   if (e.data.op === 'seen') { const d = e.data; try { postMessage({ id: d.id, ok: { seen: self.MASSAEngine.seen(d.all, d.parts) } }); } catch (x) { postMessage({ id: d.id, err: String(x && x.message || x) }); } return; }
  if (e.data.op === 'carve') { const d = e.data; try { const t = self.MASSARelief.carve(d.tris, d.k, d.o), p = { tris: t, h: t.h || null, g: t.g || null, n: t.n || null }; postMessage({ id: d.id, ok: p }, t.h ? Object.values(p).filter(Boolean).map((a) => a.buffer) : []); } catch (x) { postMessage({ id: d.id, err: String(x && x.message || x) }); } return; }
  const { id, op, model, sel, scale, mat, an } = e.data, E = self.MASSAEngine, step = (s) => postMessage({ id, step: s }), say = (p, s) => postMessage({ id, p, s });
  try {
    if (op === 'analyze' || op === 'thin') E.progress(say);
    if (op === 'analyze') { step(0); const r = { an: E.span(0, 0.74, () => E.analyze(model, sel)), float: null }; step(2); try { r.float = E.span(0.74, 1, () => E.floating(model, sel), 'float'); } catch (x) { /* optional */ } postMessage({ id, ok: r }); }
    else if (op === 'thin') postMessage({ id, ok: E.span(0, 1, () => E.thinInfo(model, sel, scale), 'thin') });
    else if (op === 'support') postMessage({ id, ok: E.overhangs(model, sel, scale) });
    else { const r = E.autoFix(model, sel, scale, mat, an, step); if (r) { /* only the layers that changed go back */ r.layers = r.model.layers.map((l, i) => (l === model.layers[i] ? null : { tris: l.tris, vol: l.vol })); delete r.model; } postMessage({ id, ok: r }); }
  } catch (x) { postMessage({ id, err: String(x && x.message || x) }); } finally { E.progress(null); } };
