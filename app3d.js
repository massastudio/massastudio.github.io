/* MASSA: file loading and the small 3D viewer used by the prototype screens. */
(function () {
  'use strict';
  const E = window.MASSAEngine;
  let rhinoP = null;
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('lib')); document.head.appendChild(s); }); }
  function rhino() { if (!rhinoP) rhinoP = loadScript('https://cdn.jsdelivr.net/npm/rhino3dm@8.17.0/rhino3dm.js').then(() => window.rhino3dm()).catch(() => { rhinoP = null; throw new Error('lib'); }); return rhinoP; }

  /* read a model from an ArrayBuffer; resolves {model} or rejects with a code */
  /* o: {src: the File, on(0..1, stage), ctl: gets stop()}. the file is opened in a worker of its own, so the page keeps moving and its memory is freed at the end.
     where a worker cannot run, or cannot fetch the Rhino reader, it is opened here as before */
  function load(name, buf, o) {
    o = o || {}; if (!window.Worker) return loadHere(name, buf);
    return new Promise((ok, no) => { let w, live = false; const end = () => { if (w) w.terminate(); w = null; }, here = () => { end(); loadHere(name, buf).then(ok, no); };
      try { w = new Worker('worker.js?' + ((document.querySelector('script[src^="engine.js"]').getAttribute('src').split('?')[1]) || '')); } catch (e) { return here(); }
      if (o.ctl) o.ctl.stop = () => { end(); no(new Error('stop')); };
      w.onerror = (e) => { if (e.preventDefault) e.preventDefault(); if (!w) return; if (live) { end(); no(new Error('bad')); } else here(); };
      w.onmessage = (e) => { const m = e.data; if (!w) return; live = true; if (m.p !== undefined) { if (o.on) o.on(m.p, m.s); return; } if (m.err === 'lib') return here(); end(); if (m.err) no(new Error(m.err)); else ok(m.ok); };
      w.postMessage({ id: 1, op: 'load', name, src: o.src || buf }); });
  }
  async function loadHere(name, buf) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    const libs = { fflate: window.fflate };
    if (ext === '3dm') libs.rhino = await rhino();
    await new Promise((r) => setTimeout(r, 30));
    return E.parse(name, buf, libs);
  }

  /* ---------- viewer ---------- */
  let V = null; // {renderer, scene, cam, group, key, el, rx, ry, dist}
  function ensure() {
    if (V) return V;
    const THREE = window.THREE, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.01, 1e7);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd2cbc4, 0.56));
    const dl = new THREE.DirectionalLight(0xfffaf4, 0.46); dl.position.set(1, 2, 1.5); scene.add(dl);
    const group = new THREE.Group(); group.rotation.x = -Math.PI / 2; scene.add(group);
    V = { THREE, renderer, scene, cam, dl, group, key: '', rx: -0.55, ry: 0.75, dist: 1, r: 1, ocam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1e7), tx: 0, tz: 0, oz: 1, nptr: 0, multi: false };
    const c = renderer.domElement; c.style.touchAction = 'none'; c.style.display = 'block'; c.style.width = '100%'; c.style.height = '100%';
    /* navigation like Rhino: right-drag rotates, Shift + right-drag pans, Ctrl + right-drag zooms, wheel zooms toward the cursor.
       left-drag also rotates (for touchpads); in the Top (plan) view rotation is off and the left button draws.
       touch: one finger rotates (draws in plan), two fingers pan and zoom */
    let st = null, pinch = null; const pts = new Map(); V.tgt = new THREE.Vector3();
    const ndc = (x, y) => { const r = c.getBoundingClientRect(); return new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); };
    const hitAt = (x, y) => { const rc = new THREE.Raycaster(); rc.setFromCamera(ndc(x, y), V.top ? V.ocam : V.cam); const h = new THREE.Vector3();
      if (V.top) return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), h) ? h : null;
      const hit = rc.intersectObjects(V.group.children.filter((o) => o.isMesh && o.visible), false)[0]; if (hit) return hit.point;
      const n = V.cam.getWorldDirection(new THREE.Vector3()); return rc.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, V.tgt), h) ? h : null; };
    const grabTop = (h0, x, y) => { const h = hitAt(x, y); if (h0 && h) { V.tx += h0.x - h.x; V.tz += h0.z - h.z; } };
    const panBy = (dx, dy) => { if (V.top) return; const h = c.clientHeight || 300, wpp = 2 * V.dist * Math.tan(V.cam.fov * Math.PI / 360) / h;
      const right = new THREE.Vector3().setFromMatrixColumn(V.cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(V.cam.matrixWorld, 1);
      V.tgt.addScaledVector(right, -dx * wpp).addScaledVector(up, dy * wpp); };
    const zoomAt = (f, x, y) => {
      if (V.top) { const h0 = hitAt(x, y); V.oz = Math.max(V.r * 0.0005, Math.min(V.r * 20, V.oz * f)); setCam(); grabTop(h0, x, y); drawSoon(); return; }
      const p = x === undefined ? null : hitAt(x, y), nd = Math.max(V.r * 0.002, Math.min(V.r * 12, V.dist * f));
      if (p) V.tgt.lerp(p, 1 - nd / V.dist); V.dist = nd; drawSoon(); };
    V.zoomAt = zoomAt;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); V.nptr = pts.size; if (pts.size === 1) V.multi = false; c.setPointerCapture(e.pointerId);
      const mode = e.pointerType !== 'mouse' ? (V.top ? null : 'rot') : e.button === 1 || (e.button === 2 && (e.shiftKey || V.top)) ? 'pan' : e.button === 2 && (e.ctrlKey || e.metaKey) ? 'zoom' : V.top ? null : 'rot';
      st = mode ? { mode, x: e.clientX, y: e.clientY, rx: V.rx, ry: V.ry, h: V.top ? hitAt(e.clientX, e.clientY) : null, d: V.dist } : null;
      if (pts.size === 2) { V.multi = true; st = null; const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), dist: V.dist, oz: V.oz, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, h: V.top ? hitAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) : null }; } });
    c.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], dd = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if (V.top) { V.oz = Math.max(V.r * 0.0005, Math.min(V.r * 20, pinch.oz * pinch.d / dd)); setCam(); grabTop(pinch.h, mx, my); drawSoon(); return; }
        V.dist = Math.max(V.r * 0.002, Math.min(V.r * 12, pinch.dist * pinch.d / dd)); panBy(mx - pinch.mx, my - pinch.my); pinch.mx = mx; pinch.my = my; drawSoon(); return; }
      if (!st) return;
      if (st.mode === 'pan') { if (V.top) grabTop(st.h, e.clientX, e.clientY); else panBy(e.clientX - prev[0], e.clientY - prev[1]); drawSoon(); return; }
      if (st.mode === 'zoom') { V.dist = Math.max(V.r * 0.002, Math.min(V.r * 12, st.d * Math.exp((e.clientY - st.y) * 0.01))); drawSoon(); return; }
      V.ry = st.ry - (e.clientX - st.x) * 0.01; V.rx = Math.max(-1.55, Math.min(0.35, st.rx - (e.clientY - st.y) * 0.01)); drawSoon(); });
    const up = (e) => { pts.delete(e.pointerId); V.nptr = pts.size; if (pts.size < 2) pinch = null; if (!pts.size) st = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    /* zoom buttons, shared by every view */
    const zb = document.createElement('div'); zb.className = 'm3z'; zb.setAttribute('role', 'group'); zb.setAttribute('aria-label', 'תצוגה');
    zb.innerHTML = '<button type="button" data-z="in" aria-label="הגדלה">+</button><button type="button" data-z="out" aria-label="הקטנה">−</button><button type="button" data-z="fit" aria-label="כל המודל" title="כל המודל">⤢</button>';
    zb.addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; e.stopPropagation(); const z = b.dataset.z; if (z === 'fit') fitView(); else zoomBy(z === 'in' ? 1 / 1.4 : 1.4); });
    V.zb = zb;
    if (!document.getElementById('m3css')) { const st2 = document.createElement('style'); st2.id = 'm3css';
      st2.textContent = '.m3z{position:absolute;top:8px;inset-inline-end:8px;display:flex;flex-direction:column;gap:4px;z-index:2}.m3z button{width:34px;height:34px;border-radius:8px;border:1px solid #c9d1d9;background:#fffffff0;font:600 18px/1 inherit;color:#1B2530;box-shadow:0 1px 3px #0002;cursor:pointer;padding:0}.m3z button:focus-visible{outline:3px solid #7FB0E6}';
      document.head.appendChild(st2); }
    return V;
  }

  /* fit the camera to where most of the model is, so a stray far object does not shrink the view */
  function robustFit(arrays, THREE) { const xs = [], ys = [], zs = []; let total = 0; arrays.forEach((a) => { total += a.length / 3; });
    const step = Math.max(1, Math.floor(total / 60000)); let k = 0;
    arrays.forEach((a) => { for (let i = 0; i < a.length; i += 3) { if ((k++ % step) === 0) { xs.push(a[i]); ys.push(a[i + 1]); zs.push(a[i + 2]); } } });
    if (!xs.length) return null; const q = (arr, f) => { const s = arr.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))]; };
    const lo = new THREE.Vector3(q(xs, 0.01), q(ys, 0.01), q(zs, 0.01)), hi = new THREE.Vector3(q(xs, 0.99), q(ys, 0.99), q(zs, 0.99));
    const b = new THREE.Box3(lo, hi); return { c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) }; }
  let raf = 0; function drawSoon() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
  function draw() { if (!V || !V.el) return; const { cam, renderer, scene } = V, w = V.el.clientWidth || 300, h = V.el.clientHeight || 180;
    { const la = V.ry - 0.35; V.dl.position.set(Math.sin(la) * 0.72, 0.72, Math.cos(la) * 0.72); } /* the light travels with the viewer, so no side of the model goes dark */
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const d = V.dist; if (V.top) { setCam(); renderer.render(scene, V.ocam); return; } else { cam.up.set(0, 1, 0); const T = V.tgt || new V.THREE.Vector3(); cam.position.set(T.x + Math.sin(V.ry) * Math.cos(V.rx) * d, T.y - Math.sin(V.rx) * d, T.z + Math.cos(V.ry) * Math.cos(V.rx) * d); } cam.near = Math.max(V.r * 1e-4, d * 0.002); cam.far = d * 50 + V.r * 20; cam.updateProjectionMatrix(); cam.lookAt(V.tgt || new V.THREE.Vector3()); renderer.render(scene, cam); }

  /* top view: a parallel (plan) camera, like Rhino's Top viewport */
  function setCam() { if (!V || !V.el) return; const o = V.ocam, w = V.el.clientWidth || 300, h = V.el.clientHeight || 180, a = w / h;
    o.left = -V.oz * a; o.right = V.oz * a; o.top = V.oz; o.bottom = -V.oz; o.near = 0.01; o.far = V.r * 200; o.up.set(0, 0, -1); o.position.set(V.tx, V.r * 50, V.tz + 1e-6); o.lookAt(V.tx, 0, V.tz); o.updateProjectionMatrix(); o.updateMatrixWorld(); }
  function fitTop(rect) { if (!V || !B || !B.ext) return; const w = V.el ? V.el.clientWidth || 300 : 300, h = V.el ? V.el.clientHeight || 180 : 180;
    const e = rect ? { cx: (rect[0] + rect[2]) / 2 - B.c.x, cz: -((rect[1] + rect[3]) / 2 - B.c.y), w: rect[2] - rect[0], d: rect[3] - rect[1] } : B.ext;
    V.tx = e.cx; V.tz = e.cz; V.oz = Math.max(e.d / 2, e.w / 2 / (w / h)) * 1.12 || 1; draw(); }
  function zoomBy(f) { if (!V || !V.el || !V.zoomAt) return; if (V.top) { const r = V.renderer.domElement.getBoundingClientRect(); V.zoomAt(f, r.left + r.width / 2, r.top + r.height / 2); } else V.zoomAt(f); }
  function fitView() { if (!V) return; if (V.top) { fitTop(V.fitRect); return; } V.tgt.set(0, 0, 0); V.dist = V.r * 2.1; V.rx = -0.55; V.ry = 0.75; draw(); }
  /* plan colours by height band: ground, low, middle, high, highest. clear steps read like a figure-ground plan */
  const PLAN = [[0.965, 0.968, 0.972], [0.78, 0.81, 0.85], [0.55, 0.6, 0.66], [0.33, 0.38, 0.45], [0.15, 0.19, 0.24]];
  /* highlight of picked details (model units), drawn over the model in blue */
  function setHL(tris, col, thru) { const v = V; if (!v) return; const THREE = v.THREE; if (v.hl) { v.group.remove(v.hl); v.hl.geometry.dispose(); v.hl.material.dispose(); v.hl = null; }
    if (tris && tris.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(tris, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col || 0x1E62C0, side: THREE.DoubleSide, transparent: true, opacity: thru ? 0.7 : 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthTest: !thru })); if (thru) m.renderOrder = 5;
      if (v.offC) m.position.set(-v.offC.x, -v.offC.y, -v.offC.z); v.hl = m; v.group.add(m); } draw(); }
  const SHADES = [0xd9dee3, 0xbfc7cf, 0xe8e2d6, 0xc9d3c4, 0xd6cfe0, 0xcfd9de];
  /* mount the viewer into el; layers: model.layers; sel: indices; ov: {seg: Float32Array mm, pts: [[x,y,z]] mm, f: units->mm} */
  function mount(el, model, sel, ov) {
    if (!el || !window.THREE) return; const v = ensure(), THREE = v.THREE;
    const key = model.layers.length + '|' + (model.cropK || '') + '|' + sel.join(',') + '|' + (ov ? (ov.key || '') + ov.f + ':' + (ov.seg ? ov.seg.length : 0) + ':' + (ov.pts ? ov.pts.length : 0) : '-');
    if (key !== v.key) {
      v.key = key; if (B && B.rectObj) v.scene.remove(B.rectObj); if (B && B.polyObj) v.scene.remove(B.polyObj); B = null; v.top = false; while (v.group.children.length) { const o = v.group.children.pop(); o.geometry && o.geometry.dispose(); o.material && [].concat(o.material).forEach((q) => q.dispose()); }
      const box = new THREE.Box3();
      sel.forEach((i, n) => { const l = model.layers[i]; if (!l) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(l.tris, 3)); g.computeVertexNormals(); g.computeBoundingBox(); box.union(g.boundingBox);
        const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: SHADES[n % SHADES.length], side: THREE.DoubleSide, flatShading: true })); m.userData.layer = i; v.group.add(m);
        const eg = new THREE.EdgesGeometry(g, 30); if (eg.attributes.position.count < 400000) v.group.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x1b2530, transparent: true, opacity: 0.35 }))); else eg.dispose(); });
      if (ov && ov.f) { const k = 1 / ov.f;
        if (ov.seg && ov.seg.length) { const a = new Float32Array(ov.seg.length); for (let i = 0; i < a.length; i++) a[i] = ov.seg[i] * k; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); v.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xF26B38, linewidth: 2 }))); }
        if (ov.pts && ov.pts.length) { const a = new Float32Array(ov.pts.length * 3); ov.pts.forEach((p, i) => { a[i * 3] = p[0] * k; a[i * 3 + 1] = p[1] * k; a[i * 3 + 2] = p[2] * k; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); v.group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xF26B38, size: 5, sizeAttenuation: false }))); } }
      let bedR = 0; if (ov && ov.f && ov.bed) { const k = 1 / ov.f, w = ov.bed.w * k, cx = ov.bed.cx * k, cy = ov.bed.cy * k, z = ov.bed.z * k, t = w * 0.015;
        /* the real X2D build plate: textured PEI, gold, with the lift tab at the back and chamfered front corners (no grid, like the real thing) */
        const h = w / 2, ch = w * 0.05, tb = w * 0.12, th = w * 0.045, rr = w * 0.02, S2 = new THREE.Shape();
        S2.moveTo(-h + ch, -h); S2.lineTo(h - ch, -h); S2.lineTo(h, -h + ch); S2.lineTo(h, h - rr); S2.quadraticCurveTo(h, h, h - rr, h);
        S2.lineTo(tb + th * 0.6, h); S2.lineTo(tb, h + th); S2.lineTo(-tb, h + th); S2.lineTo(-tb - th * 0.6, h); S2.lineTo(-h + rr, h); S2.quadraticCurveTo(-h, h, -h, h - rr); S2.lineTo(-h, -h + ch); S2.closePath();
        const slot = new THREE.Path(); slot.absarc(-tb * 0.35, h + th * 0.5, th * 0.18, Math.PI / 2, Math.PI * 1.5, false); slot.lineTo(tb * 0.35, h + th * 0.32); slot.absarc(tb * 0.35, h + th * 0.5, th * 0.18, -Math.PI / 2, Math.PI / 2, false); slot.closePath(); S2.holes.push(slot);
        const eg = new THREE.ExtrudeGeometry(S2, { depth: t, bevelEnabled: false, curveSegments: 6 }); eg.translate(cx, cy, z - t - w * 0.002);
        if (!V.peiTex) { const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 256; const g2 = cv2.getContext('2d'), id = g2.createImageData(256, 256);
          for (let i = 0; i < 256 * 256; i++) { const n = (Math.random() + Math.random() + Math.random()) / 3, v = 150 + n * 105 | 0; id.data[i * 4] = v; id.data[i * 4 + 1] = v; id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
          g2.putImageData(id, 0, 0); V.peiTex = new THREE.CanvasTexture(cv2); V.peiTex.wrapS = V.peiTex.wrapT = THREE.RepeatWrapping; }
        const tex = V.peiTex.clone(); tex.needsUpdate = true; tex.repeat.set(10 / w, 10 / w);
        v.group.add(new THREE.Mesh(eg, [new THREE.MeshLambertMaterial({ color: 0xC9B27A, map: tex }), new THREE.MeshLambertMaterial({ color: 0x8C7646 })]));
        bedR = w * 0.75; }
      if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
      const rf = ov && ov.fitAll ? null : robustFit(sel.map((i) => model.layers[i] && model.layers[i].tris).filter(Boolean), THREE), c = rf ? rf.c : box.getCenter(new THREE.Vector3()), s = rf ? rf.s : box.getSize(new THREE.Vector3()); v.group.position.set(0, 0, 0); v.group.children.forEach((o) => o.position.set(-c.x, -c.y, -c.z));
      v.r = Math.max(s.x, s.y, s.z, bedR) || 1; v.dist = v.r * 2.1; v.tgt.set(0, 0, 0); v.offC = c.clone(); v.hl = null;
      /* optional: start zoomed on one spot (a far stray piece the user has to click) */
      if (ov && ov.zoomTo) { const k = 1 / (ov.f || 1), z = ov.zoomTo, m = [0, 1, 2].map((i) => (z[0][i] + z[1][i]) / 2 * k), sz = Math.max(...[0, 1, 2].map((i) => (z[1][i] - z[0][i]) * k));
        v.tgt.set(m[0] - c.x, m[2] - c.z, -(m[1] - c.y)); v.dist = Math.max(v.r * 0.002, sz * 3); }
    }
    v.pickCb = (ov && ov.onPick) || null; if (ov && ov.hl !== undefined) setHL(ov.hl, ov.hlColor, ov.hlThru);
    if (!v.mPickBound) { v.mPickBound = true; const cv = v.renderer.domElement; let d0 = null;
      cv.addEventListener('pointerdown', (e) => { d0 = [e.clientX, e.clientY]; });
      cv.addEventListener('pointerup', (e) => { if (!v.pickCb || v.top || (B && v.key[0] === 'B') || !d0 || e.button !== 0 || v.multi || Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) > 6) return;
        const r = cv.getBoundingClientRect(), p = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), rc = new THREE.Raycaster(); rc.setFromCamera(p, v.cam);
        const hit = rc.intersectObjects(v.group.children.filter((o) => o.isMesh && o.userData.layer !== undefined), false)[0]; v.pickCb(hit ? { layer: hit.object.userData.layer, face: hit.faceIndex } : null); }); }
    v.el = el; el.innerHTML = ''; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(v.renderer.domElement); if (!el.dataset.noz) el.appendChild(v.zb); draw();
  }

  /* ---------- bodies view: one mesh per body, own colour and texture, tap to pick ---------- */
  const TEXC = {};
  /* surface looks close to what the slicer makes: rough and concrete are Fuzzy Skin (a bumpy surface in the model's own colour),
     stone is carved into the walls (relief.js). each returns a colour map (or null) and a bump map */
  /* Fuzzy Skin settings per texture, in print millimetres (as in Bambu Studio): th = thickness (how deep), pd = point distance (how far apart) */
  let FZ = { rough: { th: 0.1, pd: 0.2 }, concrete: { th: 0.25, pd: 0.4 } }; const TEXK = [];
  /* stone is real geometry (relief.js): the page gives the carved triangles of a body, the same ones that go to the print file */
  let RELIEF = null; const setRelief = (fn) => { RELIEF = fn; };
  function setFz(o) { if (o) ['rough', 'concrete'].forEach((k) => { if (o[k]) FZ[k] = { th: +o[k].th, pd: +o[k].pd }; }); if (B) applyLook(); }
  /* height field of a Fuzzy Skin wall: the nozzle walks each 0.2 mm layer and jumps in or out by up to th at random points about pd apart */
  const FZF = {};
  function fzField(kind) { const f = FZ[kind], key = kind + '|' + f.th + '|' + f.pd; if (FZF[key]) return FZF[key];
    const n = 512, PX = n / 20, LAY = 100, LH = n / LAY, H = new Float32Array(n * n), amp = Math.min(1, f.th / 0.5); let seed = kind === 'concrete' ? 5 : 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let r = 0; r < LAY; r++) { const xs = [0], hs = [rnd() * 2 - 1]; let x = 0; while (true) { x += f.pd * PX * (0.6 + rnd() * 0.8); if (x >= n - 1) break; xs.push(x); hs.push(rnd() * 2 - 1); } xs.push(n); hs.push(hs[0]);
      let j = 0; for (let px = 0; px < n; px++) { while (xs[j + 1] < px) j++; const t = (px - xs[j]) / (xs[j + 1] - xs[j] || 1), off = hs[j] + (hs[j + 1] - hs[j]) * t;
        for (let y = Math.round(r * LH); y < Math.round((r + 1) * LH); y++) { const ph = (y - r * LH) / LH; H[y * n + px] = off * amp + 0.18 * Math.sin(ph * Math.PI) + (rnd() - 0.5) * 0.06; } } }
    const pores = kind === 'concrete' ? Array.from({ length: 60 }, () => [rnd() * n, rnd() * n, 0.6 + rnd() * 1.1]) : [];
    const keys = Object.keys(FZF); if (keys.length > 10) delete FZF[keys[0]]; return (FZF[key] = { H, pores, n }); }
  /* close-up sample of the wall, drawn flat with light from the top left: what the texture looks like up close */
  function fzSwatch(kind, cv, hex, st) { if (st && cv && window.MASSARelief) { const g = cv.getContext('2d'), W = cv.width, Hh = cv.height, im = g.createImageData(W, Hh), d = im.data, c = parseInt((hex || '#f5f5f2').slice(1), 16), px = (st.w || 24) / W, f = (x, y) => (kind === 'stone' ? MASSARelief.stoneField(500 + x * px, 500 - y * px, st.pd) : MASSARelief.roughField(500 + x * px, 500 - y * px, st.pd, kind)) * st.th; for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const dx = (f(x + 1, y) - f(x - 1, y)) / (2 * px), dy = (f(x, y + 1) - f(x, y - 1)) / (2 * px), L = Math.hypot(dx, dy, 1), sh = Math.max(0.42, Math.min(1.08, 0.55 + 0.6 * (dx * 0.5 + dy * 0.6 + 0.62) / L)), i = (y * W + x) * 4; d[i] = (c >> 16 & 255) * sh; d[i + 1] = (c >> 8 & 255) * sh; d[i + 2] = (c & 255) * sh; d[i + 3] = 255; } g.putImageData(im, 0, 0); return; }
    if (!FZ[kind] || !cv) return; const F = fzField(kind), H = F.H, n = F.n, g = cv.getContext('2d'), W = cv.width, Hh = cv.height, im = g.createImageData(W, Hh), d = im.data;
    const c = parseInt((hex || '#f5f5f2').slice(1), 16), cr = c >> 16 & 255, cg = c >> 8 & 255, cb = c & 255, sx = 307 / W, sy = 115 / Hh, K = 3.2;
    const at = (x, y) => H[((y % n) + n) % n * n + (((x % n) + n) % n)];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const X = Math.floor(x * sx), Y = Math.floor(y * sy), dx = (at(X + 1, Y) - at(X - 1, Y)) * K, dy = (at(X, Y + 1) - at(X, Y - 1)) * K;
      const L = Math.hypot(dx, dy, 1), sh = Math.max(0.35, Math.min(1.15, 0.72 + 0.5 * ((-dx * -0.5 + -dy * -0.6 + 0.62) / L - 0.62))), i = (y * W + x) * 4; d[i] = cr * sh; d[i + 1] = cg * sh; d[i + 2] = cb * sh; d[i + 3] = 255; }
    g.putImageData(im, 0, 0); g.fillStyle = 'rgba(40,40,40,.55)'; F.pores.forEach((q) => { const x = q[0] / sx, y = q[1] / sy; if (x < W && y < Hh) { g.beginPath(); g.arc(x, y, q[2] / sx * 1.2, 0, 7); g.fill(); } }); }
  /* one texture tile = 20 mm of the printed model (opts.cell gives the tile size in model units), so layer lines and bumps keep their real size */
  function texCanvas(kind) {
    const f = FZ[kind], key = kind + (f ? '|' + f.th + '|' + f.pd : ''); if (TEXC[key]) return TEXC[key]; const THREE = window.THREE, n = 512, PX = n / 20;
    const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); draw(g); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
    let seed = kind === 'stone' ? 11 : kind === 'concrete' ? 5 : 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const noise = (g, cells, lo, hi, sz) => { g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); for (let i = 0; i < cells; i++) { const v = lo + rnd() * (hi - lo) | 0, w = sz[0] + rnd() * (sz[1] - sz[0]); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(rnd() * n, rnd() * n, w, 0, 7); g.fill(); } };
    let out;
    if (f) {
      const F = fzField(kind), H = F.H, pores = F.pores;
      out = {
        map: mk((g) => { const im = g.createImageData(n, n), d = im.data; for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, 245 + H[i] * 6)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
          if (kind === 'concrete') { for (let i = 0; i < 60; i++) { const v = 236 + rnd() * 16 | 0; g.fillStyle = `rgba(${v},${v},${v},.16)`; g.beginPath(); g.arc(rnd() * n, rnd() * n, 18 + rnd() * 60, 0, 7); g.fill(); }
            pores.forEach((q) => { g.fillStyle = 'rgba(80,80,80,.6)'; g.beginPath(); g.arc(q[0], q[1], q[2], 0, 7); g.fill(); }); } }),
        bump: mk((g) => { const im = g.createImageData(n, n), d = im.data; for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, 128 + H[i] * 16)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
          pores.forEach((q) => { g.fillStyle = '#202020'; g.beginPath(); g.arc(q[0], q[1], q[2], 0, 7); g.fill(); }); }), bs: 0.3, walls: true };
    }
    else out = {
      map: mk((g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n); g.fillStyle = '#ececec'; for (let i = 0; i < 40; i++) { g.globalAlpha = 0.25; g.beginPath(); g.arc(rnd() * n, rnd() * n, 20 + rnd() * 50, 0, 7); g.fill(); } g.globalAlpha = 1; for (let i = 0; i < 2200; i++) { const r = rnd(), v = r < 0.6 ? 15 + rnd() * 50 | 0 : r < 0.88 ? 110 + rnd() * 60 | 0 : 250; g.fillStyle = `rgba(${v},${v},${v},${0.7 + rnd() * 0.3})`; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 1.2 + rnd() * 3.6, 0.8 + rnd() * 2.4, rnd() * 3, 0, 7); g.fill(); } }),
      bump: mk((g) => noise(g, 9000, 95, 165, [1, 3])), bs: 0.6 };
    TEXC[key] = out; TEXK.push(key); if (TEXK.length > 10) { const old = TEXK.shift(), o = TEXC[old]; if (o) { o.map && o.map.dispose(); o.bump && o.bump.dispose(); } delete TEXC[old]; }
    return out;
  }
  /* 1 on walls, 0 on roofs and floors (per triangle). used to keep roofs smoother than walls for concrete */
  function wallAttr(tris) { const n = tris.length / 3, w = new Float32Array(n);
    for (let f = 0; f < n; f += 3) { const i = f * 3, ux = tris[i + 3] - tris[i], uy = tris[i + 4] - tris[i + 1], uz = tris[i + 5] - tris[i + 2], vx = tris[i + 6] - tris[i], vy = tris[i + 7] - tris[i + 1], vz = tris[i + 8] - tris[i + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1, k = Math.abs(nz) / L < 0.7 ? 1 : 0; w[f] = w[f + 1] = w[f + 2] = k; }
    return w; }
  /* the height of rough and concrete, the same numbers as relief.js, for the graphics card */
  const FIELD = `
in vec4 vPat; in vec3 vBN;
uint hs0(ivec3 p){uint h=uint(p.x)*374761393u^uint(p.y)*668265263u^uint(p.z)*1274126177u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
float hs(ivec3 p){return float(hs0(p)>>8)/16777216.0;}
float sm3(float t){return t*t*(3.0-2.0*t);}
float vn(vec2 p,int s){ivec2 i=ivec2(floor(p));float a=sm3(p.x-floor(p.x)),b=sm3(p.y-floor(p.y));return mix(mix(hs(ivec3(i,s)),hs(ivec3(i+ivec2(1,0),s)),a),mix(hs(ivec3(i+ivec2(0,1),s)),hs(ivec3(i+ivec2(1,1),s)),a),b);}
float concF(vec2 p,float P){float U=p.x+(vn(vec2(p.x/(1.3*P),p.y/(1.6*P)),61)-0.5)*0.11*P+(vn(vec2(p.x/(0.6*P),p.y/(0.4*P)),66)-0.5)*0.1*P,i=floor(U/P),t=abs(2.0*(U/P-i)-1.0),y=p.y/(5.5*P)+hs(ivec3(int(i),3,64)),j=floor(y),d=min(y-j,1.0-y+j)*5.5;
 float f=1.0-t*t*t,h=0.6+0.16*vn(vec2(i*3.0,p.y/(0.9*P)),62)+0.1*hs(ivec3(int(i),int(j),65))+0.14*sm3(min(1.0,d/0.22));return clamp(f*h+(vn(vec2(p.x/(0.5*P),p.y/(0.45*P)),63)-0.5)*0.42*f,0.0,1.0);}
float field(vec2 p,float size,bool c){if(c)return concF(p,size);float P=size*0.5,q=3.5,h=vn(vec2(p.x/(q*P),p.y/P),41)*0.6+vn(vec2(p.x/(q*0.45*P)+9.0,p.y/(0.75*P)+5.0),42)*0.4;return sm3(clamp((h-0.25)/0.5,0.0,1.0));}
float stoneF(vec2 p,float H){float w=0.2*H,u=p.x/H,v=p.y/H,U=p.x+(vn(vec2(u*0.9,v*0.9),1)-0.5)*2.0*w+(vn(vec2(u*3.0,v*3.0),2)-0.5)*0.35*w,W=p.y+(vn(vec2(u*0.7+40.0,v*0.9),3)-0.5)*2.0*w+(vn(vec2(u*3.0,v*3.0+9.0),4)-0.5)*0.35*w,RH=2.2*H,CW=3.6*H;
 int row=int(floor(W/RH));float sh=hs(ivec3(row,7,5))*CW;int c=int(floor((U+sh)/CW));
 #define JIT(i) ((float(i)+(hs(ivec3(i,row,6))-0.5)*0.45)*CW-sh)
 if(U<JIT(c))c--;else if(U>=JIT(c+1))c++;
 float x0=JIT(c),x1=JIT(c+1),y0=float(row)*RH,y1=y0+RH;int id=1;
 for(int i=0;i<4;i++){float a=x1-x0,b=y1-y0,r=hs(ivec3(c*31+id,row,8+i)),f=0.36+0.28*hs(ivec3(c*17+id,row,20+i));int dir=0;if(a>2.7*H)dir=1;else if(b>1.5*H&&(r<0.8||a<1.3*H))dir=2;else if(a>1.7*H&&r<0.45)dir=1;if(dir==0)break;
  if(dir==1){float s=x0+a*f;if(U<s){x1=s;id=id*2;}else{x0=s;id=id*2+1;}}else{float s=y0+b*f;if(W<s){y1=s;id=id*2;}else{y0=s;id=id*2+1;}}}
 float jw=clamp(0.14*H,0.36,0.9),hx=(x1-x0)*0.5,hy=(y1-y0)*0.5,rad=min(hx,hy)*0.55;vec2 m=vec2(U-(x0+x1)*0.5,W-(y0+y1)*0.5),q=abs(m)-vec2(hx,hy)+rad;
 float d=-(length(max(q,0.0))+min(max(q.x,q.y),0.0)-rad)-jw*0.5;if(d<=0.0)return 0.0;float t=sm3(min(1.0,d/max(0.45,0.15*H)));int s0=c*13+id;
 float lx=m.x/hx,ly=m.y/hy,e1=hs(ivec3(s0,row,31))-0.5,e2=hs(ivec3(s0,row,32))-0.5,lean=lx*e1+ly*e2-0.7*abs(lx*e2-ly*e1+0.25*e1);return clamp(t*(0.7+0.24*hs(ivec3(s0,row,30))+0.5*lean+(vn(vec2(u*2.4,v*2.4),9)-0.5)*0.2),0.0,1.0);}
float fieldZ(vec2 p,float z){return z>50.0?stoneF(p,z-100.0):field(p,abs(z),z<0.0);}
`, FIELDN = `
#include <normal_fragment_maps>
if (abs(vPat.z) > 0.01 && vPat.w > 0.0) { vec3 N = normalize(vBN), X = dFdx(-vViewPosition), Y = dFdy(-vViewPosition); if (dot(N, vViewPosition) < 0.0) N = -N; X -= N * dot(N, X); Y -= N * dot(N, Y);
  vec2 ux = dFdx(vPat.xy), uy = dFdy(vPat.xy); float s = (length(X) + length(Y)) / max(1e-9, length(ux) + length(uy)), Z = vPat.z, S = Z > 50.0 ? Z - 100.0 : abs(Z), fw = max(length(ux), length(uy)) / S, k = vPat.w * s * mix(1.0, 0.45, smoothstep(0.25, 0.9, fw));
  float h0 = fieldZ(vPat.xy, Z), hx = (fieldZ(vPat.xy + ux, Z) - h0) * k, hy = (fieldZ(vPat.xy + uy, Z) - h0) * k; diffuseColor.rgb *= Z > 50.0 ? mix(0.78, 1.0, smoothstep(0.0, 0.5, h0)) : Z < 0.0 ? mix(0.62, 1.0, smoothstep(0.0, 0.55, h0)) : 0.88 + 0.12 * h0; vec3 R1 = cross(Y, N), R2 = cross(N, X); float det = dot(X, R1); normal = normalize(abs(det) * N - sign(det) * (hx * R1 + hy * R2)); }
else if (dot(vBN, vBN) > 0.0) { vec3 N = normalize(vBN); normal = dot(N, vViewPosition) < 0.0 ? -N : N; }
`;
  function patMat(THREE) { const m = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, flatShading: true, shininess: 4, specular: 0x101010, vertexColors: true });
    m.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec4 pat;\nattribute vec3 bn;\nvarying vec4 vPat;\nvarying vec3 vBN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = pat; vBN = normalMatrix * bn;');
      sh.fragmentShader = FIELD.replace(/\bin (vec[34])/g, 'varying $1') + sh.fragmentShader.replace('#include <normal_fragment_maps>', FIELDN); }; m.customProgramCacheKey = () => 'massa-pat'; return m; }
  function wallMat(THREE) { const WK = { value: 0 }, m = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, flatShading: true, shininess: 4, specular: 0x101010 }); m.userData.WK = WK;
    m.onBeforeCompile = (sh) => { sh.uniforms.wallK = WK;
      sh.vertexShader = 'attribute float wall;\nvarying float vWall;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall;');
      sh.fragmentShader = 'uniform float wallK;\nvarying float vWall;\n' + sh.fragmentShader.replace(/bumpScale \*/g, '(bumpScale * mix(1.0, mix(0.08, 1.0, vWall), wallK)) *')
        .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, diffuse, (1.0 - vWall) * 0.85 * wallK);'); };
    return m; }
  /* box-projected uvs, so a texture keeps the same size on every face */
  function boxUV(tris, cell) { const n = tris.length / 3, uv = new Float32Array(n * 2), ox = tris[0], oy = tris[1], oz = tris[2];
    for (let f = 0; f < n; f += 3) { const i = f * 3, ux = tris[i + 3] - tris[i], uy = tris[i + 4] - tris[i + 1], uz = tris[i + 5] - tris[i + 2], vx = tris[i + 6] - tris[i], vy = tris[i + 7] - tris[i + 1], vz = tris[i + 8] - tris[i + 2];
      const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx), ax = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
      { /* a slope: lines run level, along its lower edge, as the print layers do */ const X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx, L = Math.hypot(X, Y, Z), h = Math.hypot(X, Y); if (L && h / L > 0.05 && nz / L > 0.3) { const tx = -Y / h, ty = X / h, bx = -Z / L * ty, by = Z / L * tx, bz = h / L; for (let k = 0; k < 3; k++) { const x = tris[i + k * 3] - ox, y = tris[i + k * 3 + 1] - oy, z = tris[i + k * 3 + 2] - oz; uv[(f + k) * 2] = (x * tx + y * ty) / cell; uv[(f + k) * 2 + 1] = (x * bx + y * by + z * bz) / cell; } continue; } }
      for (let k = 0; k < 3; k++) { const x = tris[i + k * 3], y = tris[i + k * 3 + 1], z = tris[i + k * 3 + 2]; const a = ax === 0 ? [y, z] : ax === 1 ? [x, z] : [x, y]; uv[(f + k) * 2] = a[0] / cell; uv[(f + k) * 2 + 1] = a[1] / cell; } }
    return uv; }

  function showRect() { const v = V, THREE = v.THREE; if (B.rectObj) { v.scene.remove(B.rectObj); B.rectObj.traverse((o) => { o.geometry && o.geometry.dispose(); }); B.rectObj = null; }
    if (!B.rect) return; const [x0, y0, x1, y1] = B.rect, h = (B.zTop || 0) + 0.002 * v.r, P = (x, y) => new THREE.Vector3(x - B.c.x, h, -(y - B.c.y));
    const g = new THREE.Group(), pts = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), P(x0, y0)];
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xD35400, dashSize: v.r * 0.03, gapSize: v.r * 0.02 })));
    g.children[0].computeLineDistances();
    const fg = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]); g.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xD35400, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthTest: false })));
    v.scene.add(g); B.rectObj = g; }

  /* polygon (line-by-line) boundary: points in model units, snapped to model corners */
  function snapPts() { if (B.snap) return B.snap; const out = [], seen = new Set();
    const add = (all) => { for (const m of B.meshes) { if (!m.mesh.visible) continue; const a = m.g.attributes.position.array, w = m.g.attributes.wall && m.g.attributes.wall.array, walls = !all && w && a.length > 90000; /* a finely meshed ground: only its real edges, not every grid point */
        for (let i = 0; i < a.length; i += 3) { if (walls && !w[i / 3]) continue; const k = Math.round(a[i] * 1000) + ',' + Math.round(a[i + 1] * 1000); if (seen.has(k)) continue; seen.add(k); out.push([a[i], a[i + 1]]); if (out.length > 60000) return; } } };
    add(false); if (!out.length) add(true); B.snap = out; return out; }
  /* model units for so many screen pixels in the plan view, so it feels the same at every zoom */
  const pxU = (n) => n * 2 * V.oz / ((V.el && V.el.clientHeight) || 300);
  /* free by default. close to a corner of the model the point goes to it (Alt: off). Shift: straight lines, every 45 degrees */
  function snapTo(m, prev, e) { if (e && e.shiftKey && prev) { const dx = m[0] - prev[0], dy = m[1] - prev[1], q = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, L = dx * Math.cos(q) + dy * Math.sin(q); return { p: [prev[0] + Math.cos(q) * L, prev[1] + Math.sin(q) * L], kind: 'angle' }; }
    if (B.noSnap || (e && e.altKey)) return { p: m, kind: 'free' }; let best = null, bd = pxU(9);
    for (const p of snapPts()) { const d = Math.hypot(p[0] - m[0], p[1] - m[1]); if (d < bd) { bd = d; best = p; } }
    return best ? { p: best.slice(), kind: 'corner' } : { p: m, kind: 'free' }; }
  /* the point or the side of the drawn shape that is under the pointer */
  function polyHit(m, touch) { const sh = B.shape; if (!sh || !sh.pts.length) return null; const T = pxU(touch ? 20 : 11); let bi = -1, bd = T; sh.pts.forEach((p, i) => { const d = Math.hypot(p[0] - m[0], p[1] - m[1]); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) return { i: bi };
    if (!sh.closed) return null; const n = sh.pts.length; let be = -1; bd = pxU(touch ? 16 : 8); for (let i = 0; i < n; i++) { const a = sh.pts[i], b = sh.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(m[0] - a[0] - t * dx, m[1] - a[1] - t * dy); if (d < bd) { bd = d; be = i; } } return be >= 0 ? { edge: be } : null; }
  let DOT = null; function roundDot() { if (DOT) return DOT; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); return (DOT = new V.THREE.CanvasTexture(c)); }
  function showPoly(cursor) { const v = V, THREE = v.THREE; if (B.polyObj) { v.scene.remove(B.polyObj); B.polyObj.traverse((o) => { o.geometry && o.geometry.dispose(); }); B.polyObj = null; }
    const sh = B.shape; if (!sh || !sh.pts || (!sh.pts.length && !cursor)) { draw(); return; }
    const h = (B.zTop || 0) + 0.003 * v.r, P = (q) => new THREE.Vector3(q[0] - B.c.x, h, -(q[1] - B.c.y)), g = new THREE.Group();
    const pts = sh.pts.map(P); if (!sh.closed && cursor && sh.pts.length) pts.push(P(cursor.p));
    if (pts.length > 1) { const lp = sh.closed ? pts.concat([pts[0]]) : pts; g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lp), new THREE.LineBasicMaterial({ color: 0xD35400, depthTest: false }))); }
    if (sh.closed && sh.pts.length >= 3) { const v2 = sh.pts.map((q) => new THREE.Vector2(q[0], q[1])), tri = THREE.ShapeUtils.triangulateShape(v2, []), pos = [];
      tri.forEach((t) => t.forEach((i) => { const w = P(sh.pts[i]); pos.push(w.x, w.y, w.z); })); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xD35400, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthTest: false }))); }
    const dots = sh.pts.map(P); if (cursor && !sh.closed) dots.push(P(cursor.p));
    const dot = (P_, col, size) => { if (P_.length) { const q = new THREE.Points(new THREE.BufferGeometry().setFromPoints(P_), new THREE.PointsMaterial({ color: col, size, sizeAttenuation: false, depthTest: false, map: roundDot(), transparent: true, alphaTest: 0.4 })); q.renderOrder = 11; g.add(q); } };
    const px = Math.min(2, window.devicePixelRatio || 1); dot(dots, 0xC2410C, 13 * px); dot(dots, 0xffffff, 8 * px); if (B.ptSel !== null && B.ptSel !== undefined && sh.pts[B.ptSel]) { dot([P(sh.pts[B.ptSel])], 0x1F1C1A, 19 * px); dot([P(sh.pts[B.ptSel])], 0xF26B38, 12 * px); }
    if (B.ghost) dot([P(B.ghost)], 0xF26B38, 9 * px);
    if (cursor && cursor.kind === 'corner' && !sh.closed) { const rg = new THREE.BufferGeometry().setFromPoints([P(cursor.p)]); g.add(new THREE.Points(rg, new THREE.PointsMaterial({ color: 0x1E62C0, size: 16, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.6 }))); }
    g.renderOrder = 10; v.scene.add(g); B.polyObj = g; draw(); }
  const rectEq = (a, b) => (!a && !b) || (a && b && a.every((x, i) => x === b[i]));
  let B = null; // {key, meshes:[{id, mesh, edges}], onPick}
  /* what is under the pointer. bodies in `skip` (the ground of a site) are not picked but still hide what is behind them.
     tol: a near miss of up to so many pixels still counts, so small buildings are easy to hit */
  let PF = -1; /* the triangle under the last pick */
  const faceKey = (e) => B && B.onFace && (B.faceMode || ((e.ctrlKey || e.metaKey) && e.shiftKey));
  /* a surface drawn over the model: the chosen ones and the one under the pointer */
  function faceHL(which, tris, col, seg) { const v = V; if (!v || !B) return; const k = 'fh' + which; [k, k + 'l'].forEach((q) => { if (B[q]) { v.group.remove(B[q]); B[q].geometry.dispose(); B[q].material.dispose(); B[q] = null; } });
    if (seg && seg.length) { const T = v.THREE, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(seg, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95 })); l.position.set(-B.c.x, -B.c.y, -B.c.z); l.renderOrder = 6; B[k + 'l'] = l; v.group.add(l); }
    if (tris && tris.length) { const T = v.THREE, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(tris, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, transparent: true, opacity: which ? 0.16 : 0.09, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false })); m.position.set(-B.c.x, -B.c.y, -B.c.z); m.renderOrder = 4 + which; B[k] = m; v.group.add(m); } draw(); }
  function pickAt(x, y, r, tol) { const v = V, THREE = v.THREE, rc = new THREE.Raycaster(), vis = B.meshes.filter((m) => m.mesh.visible), a = vis.filter((m) => !B.skip.has(m.id)).map((m) => m.mesh), s = vis.filter((m) => B.skip.has(m.id)).map((m) => m.mesh);
    const at = (px, py) => { rc.setFromCamera(new THREE.Vector2(px / r.width * 2 - 1, -py / r.height * 2 + 1), v.cam); const h = rc.intersectObjects(a, false)[0]; if (!h) return null; PF = h.faceIndex; if (s.length) { const g = rc.intersectObjects(s, false)[0]; if (g && g.distance < h.distance) return null; } return h.object.userData.id; };
    let id = at(x, y); if (id !== null || !tol || !s.length) return id; for (const d of [tol / 2, tol]) for (let k = 0; k < 8; k++) { id = at(x + Math.cos(k * Math.PI / 4) * d, y + Math.sin(k * Math.PI / 4) * d); if (id !== null) return id; } return null; }
  /* bring one body to the middle of the view, seen from above enough to clear its neighbours */
  let fly = 0;
  function focusBody(id) { const v = V, m = B && B.meshes.find((q) => q.id === id); if (!m) return; const b = m.g.boundingBox, s = b.getSize(new v.THREE.Vector3()), c = b.getCenter(new v.THREE.Vector3()), to = new v.THREE.Vector3(c.x - B.c.x, c.z - B.c.z, -(c.y - B.c.y)), from = v.tgt.clone(), d0 = v.dist, d1 = Math.min(v.dist, Math.max(Math.max(s.x, s.y, s.z) * 5, v.r * 0.6)), r0 = v.rx, r1 = Math.min(v.rx, -0.9), t0 = performance.now(), n = ++fly, ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 450;
    const step = () => { if (n !== fly || !V) return; let t = Math.min(1, (performance.now() - t0) / ms); const e = 1 - Math.pow(1 - t, 3); v.tgt.lerpVectors(from, to, e); v.dist = d0 + (d1 - d0) * e; v.rx = r0 + (r1 - r0) * e; draw(); if (t < 1) requestAnimationFrame(step); }; step(); }
  function mountBodies(el, bodies, look, sel, onPick, key, opts) {
    opts = opts || {};
    if (!el || !window.THREE) return; const v = ensure(), THREE = v.THREE, selSet = new Set(sel);
    if (B && opts.keep && B.keep === opts.keep && B.key !== key && v.key === 'B' + B.key) { /* same model, a few bodies changed: rebuild only those, and leave the view where it is */
      const old = new Map(B.meshes.map((m) => [m.id, m])), cell = opts.cell || 1; B.meshes = bodies.map((b) => { const o = old.get(b.id); if (o && o.g.attributes.position.array === b.tris) { old.delete(b.id); return o; }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.tris, 3)); g.computeVertexNormals(); g.computeBoundingBox(); g.setAttribute('uv', new THREE.BufferAttribute(boxUV(b.tris, cell), 2)); g.setAttribute('wall', new THREE.BufferAttribute(wallAttr(b.tris), 1));
        const m = { id: b.id, g }; m.mesh = new THREE.Mesh(g, wallMat(THREE)); m.mesh.userData.id = b.id; m.mesh.raycast = function (rc, out) { const q = this.geometry; this.geometry = m.g; THREE.Mesh.prototype.raycast.call(this, rc, out); this.geometry = q; }; m.edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, g.attributes.position.count > 3e4 ? 50 : 30), new THREE.LineBasicMaterial({ color: 0x1b2530, transparent: true, opacity: 0.35 }));
        [m.mesh, m.edges].forEach((x) => { x.position.set(-B.c.x, -B.c.y, -B.c.z); v.group.add(x); }); return m; });
      old.forEach((m) => { [m.mesh, m.edges].forEach((x) => { if (x) { v.group.remove(x); x.material.dispose(); if (x.geometry !== m.g) x.geometry.dispose(); } }); m.g.dispose(); if (B.base) delete B.base[m.id]; }); B.key = key; v.key = 'B' + key; B.snap = null; }
    if (!B || B.key !== key || v.key !== 'B' + key) {
      if (B && B.rectObj) v.scene.remove(B.rectObj); if (B && B.polyObj) v.scene.remove(B.polyObj);
      v.key = 'B' + key; while (v.group.children.length) { const o = v.group.children.pop(); o.geometry && o.geometry.dispose(); o.material && [].concat(o.material).forEach((q) => q.dispose()); }
      const box = new THREE.Box3(); if (B) B.meshes.forEach((m) => { m.g.dispose(); m.rg && m.rg.dispose(); }); B = { key, keep: opts.keep || null, meshes: [], onPick, hover: null };
      bodies.forEach((b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.tris, 3)); g.computeVertexNormals(); g.computeBoundingBox(); box.union(g.boundingBox); B.meshes.push({ id: b.id, g }); });
      const s0 = box.getSize(new THREE.Vector3()), cell = opts.cell || Math.max(s0.x, s0.y, s0.z) / 10 || 1;
      B.plan = !!opts.plan; let zl = 0, zh = 1;
      if (B.plan) { const zs = []; let tot = 0; B.meshes.forEach((m) => { tot += m.g.attributes.position.count; }); const st = Math.max(1, Math.floor(tot / 50000));
        B.meshes.forEach((m) => { const a = m.g.attributes.position.array; for (let i = 2; i < a.length; i += 3 * st) zs.push(a[i]); }); zs.sort((x, y) => x - y);
        zl = zs[Math.floor(zs.length * 0.03)] || 0; zh = zs[Math.floor(zs.length * 0.97)] || 1; if (zh - zl < 1e-9) zh = zl + 1; }
      B.meshes.forEach((m) => { m.g.setAttribute('uv', new THREE.BufferAttribute(boxUV(m.g.attributes.position.array, cell), 2)); m.g.setAttribute('wall', new THREE.BufferAttribute(wallAttr(m.g.attributes.position.array), 1));
        if (B.plan) { const a = m.g.attributes.position.array, col = new Float32Array(a.length); for (let i = 0; i < a.length; i += 9) { const z = Math.max(a[i + 2], a[i + 5], a[i + 8]), t = Math.max(0, Math.min(1, (z - zl) / (zh - zl))), band = t < 0.06 ? 0 : t < 0.22 ? 1 : t < 0.45 ? 2 : t < 0.7 ? 3 : 4, C = PLAN[band];
            for (let j = 0; j < 9; j += 3) { col[i + j] = C[0]; col[i + j + 1] = C[1]; col[i + j + 2] = C[2]; } } m.g.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
        m.mesh = new THREE.Mesh(m.g, B.plan ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : wallMat(THREE)); m.mesh.userData.id = m.id; m.mesh.raycast = function (rc, out) { const g = this.geometry; this.geometry = m.g; THREE.Mesh.prototype.raycast.call(this, rc, out); this.geometry = g; }; v.group.add(m.mesh);
        if (!opts.noEdges) { const eg = new THREE.EdgesGeometry(m.g, m.g.attributes.position.count > 3e4 ? 50 : 30); m.edges = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x1b2530, transparent: true, opacity: 0.35 })); v.group.add(m.edges); } });
      const rf = opts.fitAll ? null : robustFit(bodies.map((b) => b.tris), THREE), c = rf ? rf.c : box.getCenter(new THREE.Vector3()); if (rf) s0.copy(rf.s); v.group.children.forEach((o) => o.position.set(-c.x, -c.y, -c.z)); v.r = Math.max(s0.x, s0.y, s0.z) || 1; if (!(opts.keep && v.keepK === opts.keep)) { v.dist = v.r * 2.1; v.tgt.set(0, 0, 0); } v.keepK = opts.keep || null; B.c = c; B.zTop = box.max.z - c.z;
      const bc = box.getCenter(new THREE.Vector3()), bs = box.getSize(new THREE.Vector3()); B.ext = rf ? { cx: 0, cz: 0, w: rf.s.x, d: rf.s.y } : { cx: bc.x - c.x, cz: -(bc.y - c.y), w: bs.x, d: bs.y }; B.fitPending = true;
      if (!v.pickBound) { v.pickBound = true; const cv = v.renderer.domElement; let d0 = null;
        const toModel = (e) => { const r = cv.getBoundingClientRect(), p = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), rc = new THREE.Raycaster(); rc.setFromCamera(p, v.top ? v.ocam : v.cam);
          const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(); if (!rc.ray.intersectPlane(pl, hit)) return null; return [hit.x + B.c.x, -hit.z + B.c.y]; };
        let rs = null, pd = null; /* pd: a point of the shape being dragged */
        cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || v.top || !B || v.key[0] !== 'B' || e.buttons) return; const r = cv.getBoundingClientRect(), p = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), id = pickAt(e.clientX - r.left, e.clientY - r.top, r, 0); if (faceKey(e)) { if (B.hover !== null) hoverBody(null); B.onFace(id, PF, true); return; } if (B.fh1) faceHL(1, null); if (id !== B.hover || id !== null) hoverBody(id, e.clientX - r.left, e.clientY - r.top); });
        cv.addEventListener('pointerleave', () => { if (B && v.top && B.mode === 'poly' && !pd && B.shape) { B.ghost = null; showPoly(); } if (B && B.fh1) faceHL(1, null); if (B && B.hover !== null) hoverBody(null); });
        cv.addEventListener('pointerdown', (e) => { d0 = [e.clientX, e.clientY, Date.now()]; if (v.top && v.nptr > 1) { if (rs) { rs = null; B.rect = B.rect0 || null; showRect(); draw(); } return; } if (v.top && B && B.mode === 'poly' && B.onShape && B.shape && e.button === 0) { const m = toModel(e), h = m && polyHit(m, e.pointerType !== 'mouse'); if (h) { pd = { i: h.i, edge: h.edge, moved: false, before: { pts: B.shape.pts.map((p) => p.slice()), closed: B.shape.closed } }; cv.style.cursor = 'grabbing'; } }
          if (v.top && B && B.onRect && B.mode === 'rect' && e.button === 0) { const m = toModel(e); if (m) { rs = m; B.rect0 = B.rect ? B.rect.slice() : null; } } });
        cv.addEventListener('pointermove', (e) => { if (pd && v.nptr > 1) { B.shape = pd.before; pd = null; showPoly(); return; }
          if (pd) { if (!pd.moved && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 4) return; const m = toModel(e); if (!m) return; if (!pd.moved) { pd.moved = true; const pts = B.shape.pts.map((p) => p.slice()); if (pd.edge !== undefined) { pts.splice(pd.edge + 1, 0, m); pd.i = pd.edge + 1; } B.shape = { pts, closed: B.shape.closed }; B.ptSel = pd.i; B.ghost = null; }
            const n = B.shape.pts.length, pv = B.shape.pts[(pd.i + n - 1) % n]; B.shape.pts[pd.i] = [1e30, 1e30]; const s = snapTo(m, pd.i || B.shape.closed ? pv : null, e); B.shape.pts[pd.i] = s.p; showPoly(); return; }
          if (v.top && B && B.mode === 'poly' && e.pointerType === 'mouse' && B.shape && !e.buttons) { const m = toModel(e), h = m && polyHit(m); cv.style.cursor = h ? (h.edge !== undefined ? 'copy' : 'grab') : 'crosshair'; B.ghost = null; if (h) { if (h.edge !== undefined) { const a = B.shape.pts[h.edge], b = B.shape.pts[(h.edge + 1) % B.shape.pts.length], dx = b[0] - a[0], dy = b[1] - a[1], t = ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / (dx * dx + dy * dy || 1); B.ghost = [a[0] + t * dx, a[1] + t * dy]; } showPoly(); return; } if (B.shape.closed) { showPoly(); return; } }
          if (v.top && B && B.mode === 'poly' && e.pointerType === 'mouse' && B.shape && !B.shape.closed) { const m = toModel(e); if (m) showPoly(snapTo(m, B.shape.pts[B.shape.pts.length - 1], e)); return; } if (!rs || !v.top || v.nptr > 1) return; const m = toModel(e); if (!m) return; B.rect = [Math.min(rs[0], m[0]), Math.min(rs[1], m[1]), Math.max(rs[0], m[0]), Math.max(rs[1], m[1])]; showRect(); draw(); });
        cv.addEventListener('pointerup', (e) => { if (v.top && v.multi) { rs = null; pd = null; return; }
          if (pd) { const q = pd, sh = B.shape; pd = null; cv.style.cursor = ''; if (q.moved) { B.onShape({ pts: sh.pts, closed: sh.closed }, q.i, q.before); return; } if (q.edge !== undefined) return; if (q.i === 0 && !sh.closed && sh.pts.length >= 3) { B.onShape({ pts: sh.pts.slice(), closed: true }, null, q.before); return; } B.onShape(sh, B.ptSel === q.i ? null : q.i, null); return; } if (v.top && B && B.mode === 'poly' && B.onShape && d0 && e.button === 0 && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 8) { const sh = B.shape || { pts: [], closed: false }; if (sh.closed) return; const m = toModel(e); if (!m) return;
            const c = snapTo(m, sh.pts[sh.pts.length - 1], e), l = sh.pts[sh.pts.length - 1], was = { pts: sh.pts.slice(), closed: false }; if (l && Math.hypot(c.p[0] - l[0], c.p[1] - l[1]) < pxU(2)) return;
            B.onShape({ pts: sh.pts.concat([c.p]), closed: false }, null, was); return; }
          if (rs && v.top && B && B.onRect && B.rect) { const r = B.rect; rs = null; if (r[2] - r[0] > 0 && r[3] - r[1] > 0) B.onRect(r); } rs = null; });
        cv.addEventListener('pointerup', (e) => { if (v.top || !d0 || !B || !B.onPick || v.key[0] !== 'B' || e.button !== 0 || v.multi) return; const moved = Math.hypot(e.clientX - d0[0], e.clientY - d0[1]); d0 = null; if (moved > 6) return;
          const r = cv.getBoundingClientRect(); const fk = faceKey(e), id = pickAt(e.clientX - r.left, e.clientY - r.top, r, e.pointerType === 'mouse' ? 8 : 16); const add = e.shiftKey || e.pointerType !== 'mouse', sub = (e.ctrlKey || e.metaKey) && !e.shiftKey; if (fk) B.onFace(id, PF, false, { add, sub }); else B.onPick(id, { add, sub }); }); }
    }
    B.onFace = opts.onFace || null; B.faceMode = !!opts.faceMode; B.onPick = onPick; B.onRect = opts.onRect || null; B.onShape = opts.onShape || null; B.mode = opts.mode || 'rect'; v.top = !!opts.top; if (!rectEq(B.rect, opts.rect)) { B.rect = opts.rect ? opts.rect.slice() : null; } B.shape = opts.shape || null; B.snap = null; B.ptSel = opts.ptSel === undefined ? null : opts.ptSel; B.noSnap = !!opts.noSnap; B.ghost = null; v.renderer.domElement.style.cursor = v.top && B.mode === 'poly' ? 'crosshair' : ''; if (B.mode === 'poly') { B.rect = null; } showRect(); showPoly();
    if (B.segObj) { v.group.remove(B.segObj); B.segObj.geometry.dispose(); B.segObj.material.dispose(); B.segObj = null; } /* where the model is divided, and the prime tower */
    if (opts.seg && opts.seg.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(opts.seg, 3)); B.segObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xF26B38 })); B.segObj.position.set(-B.c.x, -B.c.y, -B.c.z); v.group.add(B.segObj); }
    if (B.boxObj) { v.group.remove(B.boxObj); B.boxObj.geometry.dispose(); B.boxObj.material.dispose(); B.boxObj = null; } /* the part that a cut from below takes away */
    if (opts.box) { const [p, q] = opts.box; B.boxObj = new THREE.Mesh(new THREE.BoxGeometry(q[0] - p[0], q[1] - p[1], q[2] - p[2]), new THREE.MeshBasicMaterial({ color: 0xF26B38, transparent: true, opacity: 0.28, depthWrite: false })); B.boxObj.position.set((p[0] + q[0]) / 2 - B.c.x, (p[1] + q[1]) / 2 - B.c.y, (p[2] + q[2]) / 2 - B.c.z); B.boxObj.renderOrder = 5; v.group.add(B.boxObj); }
    B.look = look; B.sel = selSet; B.strong = !!opts.strong; B.outline = !!opts.outline; B.accent = opts.accent === undefined ? 0x1E62C0 : opts.accent; B.skip = new Set(opts.skip || []); B.names = opts.names || {}; B.base = B.base || {};
    B.meshes.forEach((m) => { if (B.base[m.id] === undefined) B.base[m.id] = m.mesh.position.z; });
    v.el = el; el.innerHTML = ''; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(v.renderer.domElement); if (!el.dataset.noz) el.appendChild(v.zb); V.fitRect = opts.fit || null;
    B.tag = document.createElement('div'); B.tag.className = 'btag'; B.tag.style.display = 'none'; el.appendChild(B.tag);
    if (v.top && B.fitPending) { B.fitPending = false; fitTop(opts.fit); }
    applyLook(); if (B.hover !== null && B.hover !== undefined) hoverBody(B.hover);
  }
  /* colours, selection and hover for the bodies view */
  function applyLook() { if (!B) return; /* nothing moves on hover: a raised body would hide its neighbours and show a false height */
    B.meshes.forEach((m) => { const L = B.look[m.id] || {}, mat0 = m.mat0 || (m.mat0 = m.mesh.material), on = B.sel.has(m.id), hv = B.hover === m.id;
      if (B.plan) { m.mesh.material = mat0; mat0.color.set('#ffffff'); return; } const rt = (L.relief || L.tex === 'stone') && RELIEF ? RELIEF(m.id) : null, pm = !!(rt && rt.g), mat = pm ? m.mat1 || (m.mat1 = patMat(window.THREE)) : mat0; m.mesh.material = mat; mat.color.set(L.hex || '#f5f5f2'); if (rt && m.rk !== rt) { m.rg && m.rg.dispose(); m.rg = new window.THREE.BufferGeometry(); m.rg.setAttribute('position', new window.THREE.BufferAttribute(rt, 3)); m.rg.setAttribute('uv', new window.THREE.BufferAttribute(new Float32Array(rt.length / 3 * 2), 2)); m.rg.setAttribute('wall', new window.THREE.BufferAttribute(new Float32Array(rt.length / 3), 1)); const cl = new Float32Array(rt.length).fill(1); if (rt.h && !rt.g) for (let i = 0; i < rt.h.length; i++) cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = 0.86 + 0.14 * rt.h[i]; m.rg.setAttribute('color', new window.THREE.BufferAttribute(cl, 3)); if (rt.g) { m.rg.setAttribute('pat', new window.THREE.BufferAttribute(rt.g, 4)); m.rg.setAttribute('bn', new window.THREE.BufferAttribute(rt.n, 3)); } m.rk = rt; }
      if (mat.vertexColors !== !!rt) { mat.vertexColors = !!rt; mat.needsUpdate = true; }
      if (!rt && m.rg) { m.rg.dispose(); m.rg = null; m.rk = null; } m.mesh.geometry = rt ? m.rg : m.g;
      const tx = !rt && !L.relief && L.tex && L.tex !== 'smooth' && L.tex !== 'stone' ? texCanvas(L.tex) : null, mp = tx ? tx.map : null, bp = tx ? tx.bump : null; if (mat.map !== mp || mat.bumpMap !== bp) { mat.map = mp; mat.bumpMap = bp; mat.bumpScale = tx ? tx.bs * 2.5 : 1; mat.needsUpdate = true; } if (mat.userData.WK) mat.userData.WK.value = tx && tx.walls ? 1 : 0;
      if (B.outline) { const allSel = B.sel.size >= B.meshes.length, blue = hv || (on && !allSel); mat.emissive.set(0x000000); if (hv) mat.color.multiplyScalar(0.92); if (m.edges) { m.edges.material.color.set(blue ? B.accent : 0x1b2530); m.edges.material.opacity = hv ? 0.9 : blue ? 0.7 : allSel ? 0.3 : B.sel.size ? 0.14 : 0.3; } }
      else { mat.emissive.set(hv ? 0x1d4f91 : on ? (B.strong ? 0x7a3000 : 0x2e1200) : 0x000000);
      if (m.edges) { m.edges.material.color.set(hv ? 0x1E62C0 : on ? 0xD35400 : 0x1b2530); m.edges.material.opacity = hv || on ? 1 : 0.35; } }
      m.mesh.visible = !L.hide; if (m.edges) m.edges.visible = !L.hide && (!rt || hv);
      });
    draw(); }
  function hoverBody(id, px, py) { if (!B) return; B.hover = id === undefined ? null : id; applyLook();
    if (!B.tag) return; if (B.hover === null || !B.names[B.hover]) { B.tag.style.display = 'none'; return; }
    B.tag.textContent = B.names[B.hover]; B.tag.style.display = 'block';
    if (px === undefined) { B.tag.style.left = '50%'; B.tag.style.top = '8px'; B.tag.style.transform = 'translateX(-50%)'; }
    else { B.tag.style.transform = 'translate(-50%,-130%)'; B.tag.style.left = px + 'px'; B.tag.style.top = py + 'px'; } }
  window.addEventListener('resize', draw);
  window.M3 = { faceHL, load, mount, mountBodies, focusBody, hoverBody, fitTop, zoomBy, setFz, fzSwatch, setRelief };
})();
