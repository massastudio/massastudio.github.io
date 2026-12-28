/* מסה: הבדיקה והתיקון של המודל רצים כאן, ברקע, כדי שהדף לא ייתקע גם בקובץ כבד */
importScripts('engine.js' + self.location.search, 'relief.js' + self.location.search);
onmessage = (e) => { if (e.data.op === 'seen') { const d = e.data; try { postMessage({ id: d.id, ok: { seen: self.MASSAEngine.seen(d.all, d.parts) } }); } catch (x) { postMessage({ id: d.id, err: String(x && x.message || x) }); } return; }
  if (e.data.op === 'carve') { const d = e.data; try { const t = self.MASSARelief.carve(d.tris, d.k, d.o), p = { tris: t, h: t.h || null, g: t.g || null, n: t.n || null }; postMessage({ id: d.id, ok: p }, t.h ? Object.values(p).filter(Boolean).map((a) => a.buffer) : []); } catch (x) { postMessage({ id: d.id, err: String(x && x.message || x) }); } return; }
  const { id, op, model, sel, scale, mat, an } = e.data, E = self.MASSAEngine, step = (s) => postMessage({ id, step: s });
  try {
    if (op === 'analyze') { step(0); const r = { an: E.analyze(model, sel), float: null }; step(2); try { r.float = E.floating(model, sel); } catch (x) { /* optional */ } postMessage({ id, ok: r }); }
    else if (op === 'thin') postMessage({ id, ok: E.thinInfo(model, sel, scale) });
    else if (op === 'support') postMessage({ id, ok: E.overhangs(model, sel, scale) });
    else { const r = E.autoFix(model, sel, scale, mat, an, step); if (r) { /* only the layers that changed go back */ r.layers = r.model.layers.map((l, i) => (l === model.layers[i] ? null : { tris: l.tris, vol: l.vol })); delete r.model; } postMessage({ id, ok: r }); }
  } catch (x) { postMessage({ id, err: String(x && x.message || x) }); } };
