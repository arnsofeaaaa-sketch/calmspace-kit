// CalmSpaceKit - tiny dependency-free 3D renderer (canvas 2D, painter's algorithm).
// Boxes only: good enough for a furnished bedroom and every part of the kit.

(function () {
  const V = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };

  function rotate(p, r) {
    let [x, y, z] = p;
    if (r.z) { const c = Math.cos(r.z), s = Math.sin(r.z); [x, y] = [x * c - y * s, x * s + y * c]; }
    if (r.x) { const c = Math.cos(r.x), s = Math.sin(r.x); [y, z] = [y * c - z * s, y * s + z * c]; }
    if (r.y) { const c = Math.cos(r.y), s = Math.sin(r.y); [x, z] = [x * c + z * s, -x * s + z * c]; }
    return [x, y, z];
  }

  function hexToRgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  const FACES = [
    [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5],
  ];

  function boxVerts(o) {
    const [w, h, d] = o.size.map((s) => s / 2);
    const local = [
      [-w, -h, -d], [w, -h, -d], [w, h, -d], [-w, h, -d],
      [-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d],
    ];
    const pivot = o.pivot || o.pos;
    return local.map((v) => {
      let p = V.add(o.pos, v);
      if (o.rot) p = V.add(pivot, rotate(V.sub(p, pivot), o.rot));
      return p;
    });
  }

  function createScene(canvas, opts = {}) {
    const ctx = canvas.getContext("2d");
    const cam = Object.assign({ yaw: 0.65, pitch: 0.42, dist: 5.6, target: [0.1, 0.95, -0.2], fov: 50 }, opts.camera || {});
    const limits = opts.limits || { yaw: [-0.15, 1.6], pitch: [0.12, 1.15], dist: [3, 9] };
    let objects = [];
    let highlight = new Set();
    let hoverId = null;
    let drawnPolys = [];
    let ambient = { color: [255, 244, 225], level: 1 };
    let afterFloor = null;
    let labels = [];
    let filter = opts.filter || null;

    function eye() {
      const cp = Math.cos(cam.pitch);
      return V.add(cam.target, [cam.dist * cp * Math.sin(cam.yaw), cam.dist * Math.sin(cam.pitch), cam.dist * cp * Math.cos(cam.yaw)]);
    }
    if (opts.eye) { /* fixed camera (ESP32-CAM view) */ }

    function basis(e) {
      const f = V.norm(V.sub(cam.target, e));
      const r = V.norm(V.cross(f, [0, 1, 0]));
      const u = V.cross(r, f);
      return { f, r, u };
    }

    function render() {
      const dpr = window.devicePixelRatio || 1;
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const e = opts.eye || eye();
      const { f, r, u } = basis(e);
      const focal = H / (2 * Math.tan((cam.fov * Math.PI) / 360));
      const project = (p) => {
        const d = V.sub(p, e);
        const z = V.dot(d, f);
        return { x: W / 2 + (focal * V.dot(d, r)) / z, y: H / 2 - (focal * V.dot(d, u)) / z, z };
      };
      const light = V.norm([0.35, 1, 0.55]);

      const faces = [];
      for (const o of objects) {
        if (o.hidden) continue;
        const verts = boxVerts(o);
        const center = verts.reduce((a, v) => V.add(a, v), [0, 0, 0]).map((c) => c / 8);
        const pv = verts.map(project);
        const oz = V.dot(V.sub(center, e), f);
        FACES.forEach((fi, k) => {
          if (o.faces && !o.faces.includes(k)) return;
          const fc = fi.reduce((a, i) => V.add(a, verts[i]), [0, 0, 0]).map((c) => c / 4);
          const n = V.norm(V.sub(fc, center));
          if (V.dot(n, V.sub(e, fc)) <= 0) return;
          const pts = fi.map((i) => pv[i]);
          if (pts.some((p) => p.z < 0.05)) return;
          faces.push({ o, pts, n, depth: V.dot(V.sub(fc, e), f), oz, layer: o.layer ?? 2 });
        });
      }
      faces.sort((a, b) => a.layer - b.layer || b.oz - a.oz || b.depth - a.depth);

      drawnPolys = [];
      let floorDone = false;
      for (const fc of faces) {
        if (!floorDone && fc.layer > 0.5) { floorDone = true; afterFloor && afterFloor(ctx, project); }
        const o = fc.o;
        const base = o.rgb || (o.rgb = hexToRgb(o.color));
        let col;
        if (o.emissive) {
          col = o.emissive.color || base;
          ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},${0.85 * (o.emissive.level ?? 1)})`;
          ctx.shadowBlur = 18 * (o.emissive.level ?? 1);
          const lv = 0.35 + 0.65 * (o.emissive.level ?? 1);
          col = col.map((c) => Math.round(c * lv));
        } else {
          ctx.shadowBlur = 0;
          const shade = 0.62 + 0.38 * Math.max(0, V.dot(fc.n, light));
          const amb = 0.45 + 0.55 * ambient.level;
          col = base.map((c, i) => Math.round(Math.min(255, c * shade * amb * (0.82 + 0.18 * ambient.color[i] / 255))));
        }
        ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        ctx.beginPath();
        fc.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        const hl = o.part && (highlight.has(o.part) || hoverId === o.part);
        ctx.strokeStyle = hl ? "rgba(32,128,141,0.95)" : "rgba(40,36,30,0.10)";
        ctx.lineWidth = hl ? 2 : 0.6;
        ctx.stroke();
        if (o.part) drawnPolys.push({ part: o.part, pts: fc.pts });
      }
      if (!floorDone) afterFloor && afterFloor(ctx, project);

      // Callout labels for highlighted parts
      labels = [];
      if (opts.labels !== false) {
        const seen = new Set();
        for (const o of objects) {
          if (!o.part || !o.label || seen.has(o.part) || !(highlight.has(o.part) || hoverId === o.part) || o.hidden) continue;
          seen.add(o.part);
          const top = project(V.add(o.labelAt || o.pos, [0, (o.size[1] / 2) + 0.05, 0]));
          if (top.z < 0.1) continue;
          labels.push({ x: top.x, y: top.y, text: o.label });
        }
        ctx.font = "600 11px 'IBM Plex Sans', system-ui, sans-serif";
        labels.sort((a, b) => a.y - b.y);
        const placed = [];
        for (const l of labels) {
          const w = ctx.measureText(l.text).width + 14;
          let ly = l.y - 26;
          while (placed.some((p) => Math.abs(p.y - ly) < 20 && Math.abs(p.x - l.x) < (p.w + w) / 2)) ly -= 20;
          placed.push({ x: l.x, y: ly, w });
          ctx.strokeStyle = "rgba(32,128,141,0.8)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x, ly + 9); ctx.stroke();
          ctx.fillStyle = "rgba(255,253,248,0.95)";
          roundRect(ctx, l.x - w / 2, ly - 9, w, 19, 9); ctx.fill();
          ctx.strokeStyle = "rgba(32,128,141,0.55)"; ctx.stroke();
          ctx.fillStyle = "#1f3a44"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(l.text, l.x, ly + 0.5);
        }
      }
      if (filter) filter(ctx, W, H);
    }

    function roundRect(c, x, y, w, h, r) {
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }

    function inside(pt, poly) {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
      }
      return c;
    }
    function pick(x, y) {
      for (let i = drawnPolys.length - 1; i >= 0; i--) if (inside({ x, y }, drawnPolys[i].pts)) return drawnPolys[i].part;
      return null;
    }

    // Interaction: drag to orbit, wheel to zoom, click to pick
    if (opts.interactive !== false) {
      let drag = null, moved = false;
      const local = (ev) => { const b = canvas.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
      canvas.addEventListener("pointerdown", (ev) => { drag = { x: ev.clientX, y: ev.clientY, yaw: cam.yaw, pitch: cam.pitch }; moved = false; canvas.setPointerCapture(ev.pointerId); });
      canvas.addEventListener("pointermove", (ev) => {
        if (drag) {
          const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
          cam.yaw = clamp(drag.yaw - dx * 0.008, limits.yaw);
          cam.pitch = clamp(drag.pitch + dy * 0.006, limits.pitch);
          opts.onChange && opts.onChange();
        } else {
          const p = local(ev); const id = pick(p.x, p.y);
          if (id !== hoverId) { hoverId = id; canvas.style.cursor = id ? "pointer" : "grab"; opts.onChange && opts.onChange(); }
        }
      });
      canvas.addEventListener("pointerup", (ev) => {
        if (drag && !moved) { const p = local(ev); const id = pick(p.x, p.y); opts.onPick && opts.onPick(id); }
        drag = null;
      });
      canvas.addEventListener("pointerleave", () => { if (hoverId) { hoverId = null; opts.onChange && opts.onChange(); } });
      canvas.addEventListener("wheel", (ev) => { ev.preventDefault(); cam.dist = clamp(cam.dist * (1 + ev.deltaY * 0.001), limits.dist); opts.onChange && opts.onChange(); }, { passive: false });
    }
    function clamp(v, [a, b]) { return Math.max(a, Math.min(b, v)); }

    return {
      cam, render, pick,
      setObjects: (list) => { objects = list; },
      setHighlight: (ids) => { highlight = new Set(ids); },
      setAmbient: (a) => { ambient = a; },
      setAfterFloor: (fn) => { afterFloor = fn; },
      setFilter: (fn) => { filter = fn; },
    };
  }

  window.CS3D = { createScene };
})();
