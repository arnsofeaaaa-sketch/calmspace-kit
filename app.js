// CalmSpaceKit - build & simulate studio
(function () {
  const D = window.CS_DATA, SN = window.CS_SNIPPETS, M = window.CALMSPACE_MODEL;
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs = {}, html = "") => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const partById = Object.fromEntries(D.parts.map((p) => [p.id, p]));
  const STATE_CLASS = { calm: "calm", "at-risk": "risk", overload: "over" };
  const I18N = window.CS_I18N;
  let lang = "en";
  try { lang = new URLSearchParams(location.search).get("lang") || localStorage.getItem("cs-lang") || "en"; } catch (e) { /* storage unavailable */ }
  if (!I18N[lang]) lang = "en";
  const T = () => I18N[lang];
  const tx = (o, f) => (lang === "bm" && o[f + "_bm"]) || o[f];
  const stLabel = (st) => T().states[st];
  const trLabel = (tr) => (tr ? T().parent.triggers[tr] || tr : null);

  // =====================================================================
  // 3D bedroom
  // =====================================================================
  const dyn = { led: [], blades: [], door: null, cap: null, screen: null };
  function buildRoom() {
    const o = [];
    const add = (x) => { o.push(x); return x; };
    // shell
    add({ pos: [0, -0.025, 0], size: [3, 0.05, 3], color: "#d8c29f", layer: 0, faces: [3] });
    add({ pos: [0.25, 0.006, 0.35], size: [1.5, 0.012, 1.1], color: "#b9cbc5", layer: 0.5, faces: [3] });
    add({ pos: [0, 1.3, -1.525], size: [3, 2.6, 0.05], color: "#e7e0ee", layer: 1 });
    add({ pos: [-1.525, 1.3, 0], size: [0.05, 2.6, 3], color: "#efe5d8", layer: 1 });
    // bed
    add({ pos: [-0.95, 0.18, -0.55], size: [1.0, 0.36, 1.9], color: "#8d6c50" });
    add({ pos: [-0.95, 0.55, -1.47], size: [1.0, 1.1, 0.06], color: "#7f5f45" });
    add({ pos: [-0.95, 0.42, -0.55], size: [0.92, 0.13, 1.82], color: "#f4f0e8" });
    add({ pos: [-0.95, 0.53, -1.22], size: [0.62, 0.1, 0.32], color: "#ffffff" });
    add({ pos: [-0.95, 0.505, -0.05], size: [0.94, 0.05, 0.9], color: "#86a9c8", layer: 2.4 });
    // bedside table + calm button
    add({ pos: [-0.22, 0.25, -1.28], size: [0.34, 0.5, 0.34], color: "#b08a63" });
    add({ pos: [-0.22, 0.52, -1.28], size: [0.13, 0.04, 0.13], color: "#3b3b3b", part: "button", label: "Calm button" });
    dyn.cap = add({ pos: [-0.22, 0.565, -1.28], size: [0.095, 0.05, 0.095], color: "#3fa7b3", part: "button", label: "Calm button", layer: 2.6 });
    // desk + hub + laptop
    add({ pos: [0.95, 0.74, -1.15], size: [1.0, 0.04, 0.6], color: "#caa77b" });
    for (const [x, z] of [[0.5, -1.4], [1.4, -1.4], [0.5, -0.9], [1.4, -0.9]]) add({ pos: [x, 0.36, z], size: [0.04, 0.72, 0.04], color: "#a9865d" });
    add({ pos: [0.68, 0.775, -1.08], size: [0.32, 0.03, 0.14], color: "#f4f4f2", part: "breadboard", label: "Breadboard" });
    add({ pos: [0.64, 0.8, -1.08], size: [0.13, 0.025, 0.06], color: "#1d4f6e", part: "esp32", label: "ESP32 DevKit", layer: 2.6 });
    add({ pos: [0.8, 0.8, -1.06], size: [0.06, 0.035, 0.045], color: "#2c6db0", part: "relay", label: "Relay", layer: 2.6 });
    add({ pos: [1.17, 0.77, -1.05], size: [0.38, 0.02, 0.26], color: "#646d78", part: "laptop", label: "Laptop server" });
    dyn.screen = add({ pos: [1.17, 0.91, -1.19], size: [0.38, 0.25, 0.02], color: "#25303a", part: "laptop", label: "Laptop server", emissive: { color: [90, 160, 190], level: 0.35 } });
    add({ pos: [0.62, 0.05, -1.38], size: [0.12, 0.08, 0.08], color: "#2f2f2f", part: "power", label: "5V 4A adapter" });
    // sensor pod on the back wall
    add({ pos: [0.2, 1.42, -1.49], size: [0.38, 0.2, 0.03], color: "#fbf9f4" });
    add({ pos: [0.08, 1.42, -1.465], size: [0.07, 0.07, 0.025], color: "#2e7d4f", part: "mic", layer: 2.6, label: "INMP441 mic" });
    add({ pos: [0.2, 1.42, -1.465], size: [0.07, 0.07, 0.025], color: "#2a5fa8", part: "bh1750", layer: 2.6, label: "BH1750 light" });
    add({ pos: [0.32, 1.42, -1.465], size: [0.07, 0.07, 0.025], color: "#7b3fa0", part: "sht31", layer: 2.6, label: "SHT31 temp" });
    // LED strip along the top of both walls
    for (let i = 0; i < 7; i++) dyn.led.push(add({ pos: [-1.3 + i * 0.43, 2.42, -1.485], size: [0.38, 0.035, 0.02], color: "#ffffff", part: "ledstrip", label: "LED strip", emissive: { color: [255, 240, 220], level: 1 } }));
    for (let i = 0; i < 6; i++) dyn.led.push(add({ pos: [-1.485, 2.42, -1.15 + i * 0.47], size: [0.02, 0.035, 0.42], color: "#ffffff", part: "ledstrip", label: "LED strip", emissive: { color: [255, 240, 220], level: 1 } }));
    // door + door light (mounted outside; shown on the frame)
    add({ pos: [-1.49, 1.0, 1.0], size: [0.04, 2.0, 0.82], color: "#b98c5f" });
    add({ pos: [-1.465, 1.0, 0.7], size: [0.03, 0.05, 0.1], color: "#d9c08f" });
    dyn.door = add({ pos: [-1.46, 2.12, 1.0], size: [0.03, 0.09, 0.16], color: "#3c3c3c", part: "doorlight", label: "Door light (outside)", emissive: { color: [60, 200, 110], level: 0.9 } });
    // fan
    add({ pos: [1.1, 0.02, 0.6], size: [0.3, 0.04, 0.3], color: "#dcdcdc" });
    add({ pos: [1.1, 0.46, 0.6], size: [0.04, 0.84, 0.04], color: "#cfcfcf" });
    const hub = [1.08, 0.92, 0.6];
    add({ pos: hub, size: [0.1, 0.12, 0.12], color: "#eeeeee", part: "fan", label: "5V fan" });
    for (let i = 0; i < 3; i++) dyn.blades.push(add({ pos: [hub[0] - 0.06, hub[1] + 0.12, hub[2]], size: [0.012, 0.2, 0.07], color: "#9fc7cf", pivot: [hub[0] - 0.06, hub[1], hub[2]], rot: { x: (i * 2 * Math.PI) / 3 }, part: "fan", label: "5V fan", layer: 2.7 }));
    // ESP32-CAM high on the back wall
    add({ pos: [1.25, 2.15, -1.47], size: [0.09, 0.09, 0.05], color: "#222", part: "cam", label: "ESP32-CAM" });
    add({ pos: [1.25, 2.15, -1.44], size: [0.035, 0.035, 0.02], color: "#5a7d8c", part: "cam", label: "ESP32-CAM", layer: 2.6 });
    // child sitting on the bed edge, wearing the wristband
    const C = { layer: 3 };
    add({ ...C, pos: [-0.6, 0.73, -0.4], size: [0.22, 0.34, 0.15], color: "#f0a45c" });
    add({ ...C, pos: [-0.6, 1.0, -0.4], size: [0.16, 0.18, 0.16], color: "#c98f62" });
    add({ ...C, pos: [-0.6, 1.1, -0.41], size: [0.175, 0.06, 0.175], color: "#3a2a20" });
    add({ ...C, pos: [-0.44, 0.53, -0.4], size: [0.3, 0.1, 0.17], color: "#3d5a80" });
    add({ ...C, pos: [-0.3, 0.3, -0.4], size: [0.08, 0.42, 0.15], color: "#3d5a80" });
    add({ ...C, pos: [-0.6, 0.68, -0.28], size: [0.07, 0.26, 0.07], color: "#c98f62" });
    add({ ...C, pos: [-0.47, 0.66, -0.3], size: [0.2, 0.06, 0.06], color: "#c98f62", rot: { z: -0.5 } });
    add({ layer: 3.2, pos: [-0.47, 0.645, -0.3], size: [0.07, 0.075, 0.075], color: "#2f6f73", part: "max30102", label: "Wristband: MAX30102", rot: { z: -0.5 } });
    add({ layer: 3.3, pos: [-0.39, 0.61, -0.3], size: [0.045, 0.035, 0.05], color: "#a9b4b8", part: "gsr", label: "GSR electrodes" });
    add({ layer: 3.25, pos: [-0.52, 0.665, -0.3], size: [0.03, 0.085, 0.085], color: "#5f8f93", part: "strap", label: "Velcro strap", rot: { z: -0.5 } });
    return o;
  }

  const objects = buildRoom();
  const partPos = {};
  for (const o of objects) if (o.part && !partPos[o.part]) partPos[o.part] = o.pos;

  let selected = null;
  const scene = CS3D.createScene($("#room"), {
    onPick: (id) => { if (id) selectPart(id, true); },
    onChange: () => (dirty = true),
  });
  scene.setObjects(objects);

  const camCanvas = $("#camView");
  const camScene = CS3D.createScene(camCanvas, {
    interactive: false, labels: false,
    camera: { target: [-0.55, 0.65, -0.35], fov: 64 },
    eye: [1.2, 2.08, -1.38],
  });
  camScene.setObjects(objects);
  camScene.setFilter((ctx, W, H) => {
    ctx.fillStyle = "rgba(25,35,38,0.18)"; ctx.fillRect(0, 0, W, H);
    ctx.font = "600 11px system-ui, sans-serif"; ctx.fillStyle = "#fff"; ctx.textBaseline = "top";
    ctx.fillStyle = "#e24b3b"; ctx.beginPath(); ctx.arc(14, 15, 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText("LIVE · not recorded", 23, 9);
    ctx.textAlign = "right"; ctx.fillText(clockText(), W - 10, 9); ctx.textAlign = "left";
  });

  // Off-screen canvas for alert snapshots (works even when the dashboard is closed)
  const snapCanvas = el("canvas", { width: 320, height: 240 });
  snapCanvas.style.cssText = "position:fixed;left:-10000px;top:0;width:320px;height:240px";
  snapCanvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(snapCanvas);
  const snapScene = CS3D.createScene(snapCanvas, { interactive: false, labels: false, camera: { target: [-0.55, 0.65, -0.35], fov: 64 }, eye: [1.2, 2.08, -1.38] });
  snapScene.setObjects(objects);

  const floorGlow = (ctx, project) => {
    const c = project([-0.2, 0, -0.4]);
    const lvl = sim.led.cur.bright / 150;
    const [r, g, b] = [sim.led.cur.r, sim.led.cur.g, sim.led.cur.b].map(Math.round);
    const R = 260 * (0.5 + lvl);
    const grd = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, R);
    grd.addColorStop(0, `rgba(${r},${g},${b},${0.22 * Math.min(1, lvl + 0.2)})`);
    grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(c.x, c.y, R, R * 0.45, 0, 0, 7); ctx.fill();
  };
  scene.setAfterFloor(floorGlow);
  camScene.setAfterFloor(floorGlow);
  snapScene.setAfterFloor(floorGlow);

  function tweenCamera(to, ms = 650) {
    const from = { target: scene.cam.target.slice(), dist: scene.cam.dist };
    const t0 = performance.now();
    const step = (now) => {
      const k = clamp((now - t0) / ms, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      scene.cam.target = from.target.map((v, i) => v + (to.target[i] - v) * e);
      scene.cam.dist = from.dist + (to.dist - from.dist) * e;
      dirty = true;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // =====================================================================
  // Random Forest (exported from ml/train_calmspace_ml.py)
  // =====================================================================
  function predict(x) {
    const p = [0, 0, 0];
    for (const t of M.trees) {
      let i = 0;
      while (!t[i].leaf) i = x[t[i].f] <= t[i].t ? t[i].l : t[i].r;
      t[i].leaf.forEach((v, k) => (p[k] += v));
    }
    return p.map((v) => v / M.trees.length);
  }

  // =====================================================================
  // Simulation (1 tick = 1 simulated second, same rules as the firmware)
  // =====================================================================
  const sim = {
    t: 0, speed: 1, mode: "play", online: true, camOn: true,
    env: { db: 42, lux: 300, temp: 25.6, hum: 62 },
    src: { shout: 0, tv: false, ceiling: false, heat: false },
    child: { stress: 0, baseHr: 92, baseGsr: 1500, sensSound: 1.1, sensLight: 1.0 },
    hr: 92, gsr: 1500, hist: [], votes: [], proba: [1, 0, 0], state: "calm", trigger: null,
    led: { cur: { r: 255, g: 240, b: 220, bright: 150 }, from: null, target: { r: 255, g: 240, b: 220, bright: 150 }, t0: 0 },
    fanOn: false, door: "green", fanAngle: 0,
    since: null, lastAlert: -1e9, alerts: [], log: [], scope: [], serial: [],
    week: { atrisk: 0, overload: 0, triggers: {}, buttons: 0, alerts: 0 },
    buttonFlash: 0, session: "SIM-" + new Date().toISOString().slice(0, 10),
  };
  sim.led.from = { ...sim.led.cur };

  const LABELS = ["calm", "at-risk", "overload"];
  const LIMITS = { db: 60, lux: 350, temp: 26.5 };

  function clockText() {
    const s = 19 * 3600 + sim.t; const h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function setLedTarget(r, g, b, bright) {
    const t = sim.led.target;
    if (t.r === r && t.g === g && t.b === b && t.bright === bright) return;
    sim.led.from = { ...sim.led.cur }; sim.led.target = { r, g, b, bright }; sim.led.t0 = sim.t;
  }

  function tick() {
    sim.t += 1;
    const S = sim.src, E = sim.env, C = sim.child;
    // background life in the house: occasional noise, less when the door light is red
    if (Math.random() < (sim.door === "red" ? 0.0015 : 0.004)) S.shout += 12 + Math.random() * 14;
    S.shout *= sim.door === "red" ? 0.85 : 0.9;
    const dbTarget = 41 + S.shout + (S.tv ? 17 : 0);
    E.db += (dbTarget - E.db) * 0.35 + gauss() * 1.1;
    E.lux = Math.max(0, 120 + (S.ceiling ? 480 : 0) + sim.led.cur.bright * 1.5 + gauss() * 6);
    const tTarget = 26.2 + (S.heat ? 2.8 : 0) - (sim.fanOn ? 1.8 : 0);
    E.temp += (tTarget - E.temp) * 0.02 + gauss() * 0.02;
    E.hum = 62 + gauss() * 2;

    let drive = C.sensSound * Math.max(0, E.db - 55) / 18 + C.sensLight * Math.max(0, E.lux - 350) / 350 + Math.max(0, E.temp - 26.5) / 3;
    if (sim.mode === "calm") drive *= 0.75; else if (sim.mode === "sleep") drive *= 0.8;
    C.stress = Math.max(0, C.stress + (drive - C.stress) * 0.08 + gauss() * 0.02);
    sim.hr = C.baseHr + 22 * C.stress + gauss() * 2.5;
    sim.gsr = C.baseGsr + 650 * C.stress + gauss() * 50;

    // features exactly like serve_model.py
    const old = sim.hist.length >= 10 ? sim.hist[sim.hist.length - 10] : { db: E.db, gsr: sim.gsr };
    const x = [E.db, E.lux, E.temp, E.hum, sim.hr, sim.gsr, E.db - old.db, sim.gsr - old.gsr];
    sim.hist.push({ db: E.db, gsr: sim.gsr }); if (sim.hist.length > 20) sim.hist.shift();

    if (sim.online) {
      sim.proba = predict(x);
      sim.votes.push(sim.proba.indexOf(Math.max(...sim.proba))); if (sim.votes.length > 5) sim.votes.shift();
      const cnt = [0, 0, 0]; sim.votes.forEach((v) => cnt[v]++);
      sim.state = LABELS[cnt.indexOf(Math.max(...cnt))];
    } else {
      // offline fallback rules (same thresholds as applyOutputs() in the firmware)
      sim.state = E.db > 75 || E.lux > 600 ? "overload" : E.db > 65 || E.lux > 450 ? "at-risk" : "calm";
    }
    const ex = { noise: (E.db - LIMITS.db) / LIMITS.db, "bright light": (E.lux - LIMITS.lux) / LIMITS.lux, heat: (E.temp - LIMITS.temp) / LIMITS.temp };
    const top = Object.entries(ex).sort((a, b) => b[1] - a[1])[0];
    sim.trigger = sim.state === "calm" ? null : top[1] > 0 ? top[0] : "unknown (check camera)";

    // outputs (firmware applyOutputs)
    if (sim.mode === "sleep") setLedTarget(255, 120, 40, 12);
    else if (sim.state === "overload") setLedTarget(255, 130, 50, 25);
    else if (sim.mode === "calm" || sim.state === "at-risk") setLedTarget(255, 150, 70, 50);
    else setLedTarget(255, 240, 220, 150);
    const k = clamp((sim.t - sim.led.t0) / 10, 0, 1);
    for (const c of ["r", "g", "b", "bright"]) sim.led.cur[c] = sim.led.from[c] + (sim.led.target[c] - sim.led.from[c]) * k;
    if (!sim.fanOn && E.temp > D.limits.fanOn) sim.fanOn = true;
    if (sim.fanOn && E.temp < D.limits.fanOff) sim.fanOn = false;
    sim.door = sim.state === "overload" || E.db >= D.limits.doorRed ? "red" : E.db >= D.limits.doorYellow ? "yellow" : "green";

    // weekly stats + alerts (Node-RED logic)
    if (sim.state === "at-risk") sim.week.atrisk += 1 / 60;
    if (sim.state === "overload") sim.week.overload += 1 / 60;
    if (sim.trigger) sim.week.triggers[sim.trigger] = (sim.week.triggers[sim.trigger] || 0) + 1;
    if (sim.state === "calm") sim.since = null;
    else {
      sim.since ??= sim.t;
      if (sim.online && sim.t - sim.since >= 120 && sim.t - sim.lastAlert >= 600) sendAlert();
    }

    // logging (same columns as serve_model.py) + monitors
    sim.log.push([sim.t, ...x.map((v) => +v.toFixed(2)), sim.state, "", sim.session]);
    if (sim.log.length > 20000) sim.log.shift();
    sim.scope.push({ db: E.db, lux: E.lux, temp: E.temp, hr: sim.hr, gsr: sim.gsr, s: sim.state });
    if (sim.scope.length > 240) sim.scope.shift();
    if (sim.speed <= 5 || sim.t % sim.speed === 0) {
      serialPrint(`{"sound_db":${E.db.toFixed(1)},"light_lux":${E.lux.toFixed(0)},"temp_c":${E.temp.toFixed(1)},"humidity":${E.hum.toFixed(0)},"heart_rate":${sim.hr.toFixed(0)},"gsr":${sim.gsr.toFixed(0)},"mode":"${sim.mode}","fan":${sim.fanOn}}`);
    }
  }

  function serialPrint(line, ev = false) {
    sim.serial.push({ line: `[${clockText()}] ${line}`, ev });
    if (sim.serial.length > 80) sim.serial.shift();
    serialDirty = true;
  }

  function sendAlert() {
    sim.lastAlert = sim.t; sim.week.alerts++;
    let img = null;
    if (sim.camOn) {
      snapScene.setAmbient({ color: [sim.led.cur.r, sim.led.cur.g, sim.led.cur.b], level: clamp(sim.env.lux / 600, 0.3, 1) });
      snapScene.render();
      const c = snapCanvas.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(0, 0, snapCanvas.width, 22);
      c.fillStyle = "#fff"; c.font = "600 12px system-ui"; c.fillText(`CalmSpace snapshot · ${clockText()}`, 8, 15);
      try { img = snapCanvas.toDataURL("image/jpeg", 0.75); } catch (e) { img = null; }
    }
    const text = T().parent.alert(stLabel(sim.state), trLabel(sim.trigger));
    sim.alerts.unshift({ time: clockText(), text: sim.camOn ? text : text + T().parent.camIsOff, img });
    serialPrint("Node-RED → Telegram alert sent", true);
    renderChat(); flashParentDot();
  }

  function pressButton() {
    sim.mode = "calm"; sim.week.buttons++; sim.buttonFlash = 2.5;
    serialPrint("Calm button pressed → Calm mode (local, < 1 s)", true);
    updateModeUI();
  }

  // =====================================================================
  // Steps & panel
  // =====================================================================
  let step = 1;
  const stepsNav = $("#steps");
  function renderNav() {
    stepsNav.innerHTML = "";
    D.steps.forEach((s) => {
      const b = el("button", { type: "button", title: tx(s, "title") }, `<span class="n">${s.n}</span><span class="lbl">${tx(s, "short")}</span>`);
      b.addEventListener("click", () => { if (demo.running) stopDemo(); go(s.n); });
      stepsNav.appendChild(b);
    });
  }
  renderNav();

  function go(n, keepView) {
    step = clamp(n, 1, D.steps.length);
    const s = D.steps[step - 1];
    location.hash = s.key;
    [...stepsNav.children].forEach((b, i) => {
      b.setAttribute("aria-current", i + 1 === step ? "step" : "false");
      b.classList.toggle("done", i + 1 < step);
    });
    $("#stepEyebrow").textContent = T().stepOf(step, D.steps.length);
    $("#stepTitle").textContent = tx(s, "title");
    $("#stepLead").textContent = tx(s, "lead");
    $("#prevStep").disabled = step === 1;
    const nx = D.steps[step];
    $("#nextStep").textContent = nx ? `${T().next}: ${tx(nx, "short")} →` : T().lastNext;
    selected = null;
    renderPanel(s);
    const hl = step === 1 || step === 8 ? [] : s.focus;
    scene.setHighlight(hl);
    const views = {
      parts: { target: [0.1, 0.95, -0.2], dist: 5.6 }, room: { target: [0.2, 1.4, -1.3], dist: 3.2 },
      band: { target: [-0.45, 0.65, -0.3], dist: 3.0 }, outputs: { target: [0, 1.3, -0.4], dist: 5.4 },
      button: { target: [0.3, 1.1, -1.0], dist: 4.6 }, wiring: { target: [0.8, 0.8, -1.1], dist: 3.0 },
      code: { target: [0.9, 0.85, -1.1], dist: 3.4 }, simulate: { target: [0.1, 0.95, -0.2], dist: 5.6 },
    };
    if (!keepView) tweenCamera(views[s.key]);
    dirty = true;
  }

  function partCard(p) {
    const b = el("button", { type: "button", className: "part" + (selected === p.id ? " sel" : "") });
    b.dataset.part = p.id;
    b.innerHTML = `<div class="head"><span class="name">${p.name}${p.qty > 1 ? ` ×${p.qty}` : ""}</span><span class="grp">${tx(p, "group")}</span></div>
      <p>${tx(p, "what")}</p><p class="why extra">${tx(p, "why")}</p>`;
    b.addEventListener("click", () => selectPart(p.id, false));
    return b;
  }

  function selectPart(id, from3D) {
    const p = partById[id]; if (!p) return;
    const s = D.steps[step - 1];
    if (from3D && step !== 1 && !s.focus.includes(id) && step !== 8) { go(p.step); }
    selected = id;
    document.querySelectorAll(".part").forEach((c) => c.classList.toggle("sel", c.dataset.part === id));
    const card = document.querySelector(`.part[data-part="${id}"]`);
    if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const base = step === 1 || step === 8 ? [] : D.steps[step - 1].focus;
    scene.setHighlight([...new Set([...base, id])]);
    const pos = partPos[id];
    if (pos && step !== 8) tweenCamera({ target: [pos[0] * 0.7, Math.max(0.6, pos[1] * 0.85), pos[2] * 0.7], dist: 3.8 });
    dirty = true;
  }

  function renderPanel(s) {
    const body = $("#panelBody");
    body.innerHTML = "";
    simRefs = null;
    if (s.key === "parts") {
      const groups = {};
      D.parts.forEach((p) => (groups[tx(p, "group")] ||= []).push(p));
      for (const [g, list] of Object.entries(groups)) {
        body.appendChild(el("p", { className: "group-title" }, g.toUpperCase()));
        const wrap = el("div", { className: "cards" }); list.forEach((p) => wrap.appendChild(partCard(p))); body.appendChild(wrap);
      }
    } else if (["room", "band", "outputs", "button"].includes(s.key)) {
      const wrap = el("div", { className: "cards" });
      s.focus.forEach((id) => wrap.appendChild(partCard(partById[id])));
      body.appendChild(wrap);
      body.appendChild(el("div", { className: "callout" }, T().notes[s.key]));
    } else if (s.key === "wiring") {
      body.appendChild(wiringSvg());
      const t = el("table", { className: "wiring" });
      t.innerHTML = `<thead><tr><th>${T().groupWiring}</th><th>${T().connections}</th><th>${T().bus}</th></tr></thead><tbody>${D.wiring
        .map((w) => `<tr><td>${w.part}</td><td class="pin">${w.pins}</td><td><span class="tag">${w.bus}</span></td></tr>`).join("")}</tbody>`;
      body.appendChild(t);
      body.appendChild(el("div", { className: "callout" }, T().notes.wiring));
      const wrap = el("div", { className: "cards" }); ["esp32", "power", "breadboard"].forEach((id) => wrap.appendChild(partCard(partById[id]))); body.appendChild(wrap);
    } else if (s.key === "code") {
      body.appendChild(el("p", { className: "group-title" }, T().howDecides));
      const flow = el("div", { className: "flow" });
      const codeBox = el("div");
      D.flow.forEach((f, i) => {
        const b = el("button", { type: "button" }, `<span class="n">${i + 1}</span>${tx(f, "label")}`);
        b.addEventListener("click", () => { flow.querySelectorAll("button").forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); showCode(codeBox, f.snippet); });
        flow.appendChild(b);
        if (i === 0) b.classList.add("sel");
      });
      body.appendChild(flow); body.appendChild(codeBox); showCode(codeBox, D.flow[0].snippet);
      body.appendChild(mlCard());
    } else if (s.key === "simulate") {
      renderSimPanel(body);
    }
  }

  function wiringSvg() {
    const rows = D.wiring.filter((w) => w.bus !== "Wi-Fi");
    const H = 40 + rows.length * 34;
    const colors = { "I2C 0x44": "#2a5fa8", "I2C 0x23": "#2a5fa8", "I2C 0x57": "#2a5fa8", I2S: "#2e7d4f", Analog: "#b7791f", Data: "#b9442b", Digital: "#6b4fa0" };
    let s = `<svg class="wire-svg" viewBox="0 0 400 ${H}" role="img" aria-label="Wiring diagram from the ESP32 to every part">`;
    s += `<rect x="16" y="16" width="96" height="${H - 32}" rx="10" fill="#1d4f6e"/><text x="64" y="${H / 2}" fill="#fff" font-size="13" font-weight="700" text-anchor="middle">ESP32</text>`;
    rows.forEach((w, i) => {
      const y = 36 + i * 34, c = colors[w.bus] || "#555";
      const gp = (w.pins.match(/→(\d{1,2})\b/g) || []).map((m) => m.slice(1)).join(", ");
      s += `<line x1="112" y1="${y}" x2="232" y2="${y}" stroke="${c}" stroke-width="2.5"/>`;
      s += `<text x="120" y="${y - 5}" font-size="10" fill="${c}" font-family="monospace">GPIO ${gp || "-"}</text>`;
      s += `<rect x="232" y="${y - 12}" width="152" height="24" rx="7" fill="#fff" stroke="${c}"/><text x="240" y="${y + 4}" font-size="11" fill="#1f2a30">${w.part}</text>`;
    });
    s += `</svg>`;
    const d = el("div"); d.innerHTML = s; return d;
  }

  const KW = {
    cpp: /\b(void|if|else|return|for|while|const|float|int|bool|static|uint32_t|double|size_t|char|String|unsigned|byte|long|true|false)\b/g,
    python: /\b(def|if|else|elif|return|for|in|import|from|not|and|or|None|True|False|print|with|as)\b/g,
    javascript: /\b(const|let|if|return|null|true|false|new)\b/g,
  };
  function highlight(code, lang) {
    return code.split("\n").map((line) => {
      const ci = lang === "python" ? line.indexOf("#") : line.indexOf("//");
      let codePart = ci >= 0 ? line.slice(0, ci) : line, com = ci >= 0 ? line.slice(ci) : "";
      const strs = [];
      codePart = esc(codePart).replace(/("[^"]*"|'[^']*'|`[^`]*`)/g, (m) => { strs.push(m); return `\u0000${strs.length - 1}\u0000`; });
      codePart = codePart.replace(KW[lang], '<span class="k">$1</span>').replace(/\u0000(\d+)\u0000/g, (_, i) => `<span class="s">${strs[i]}</span>`);
      return `<span class="l">${codePart}${com ? `<span class="c">${esc(com)}</span>` : ""}</span>`;
    }).join("");
  }
  function showCode(box, key) {
    const sn = SN[key];
    box.innerHTML = `<div class="code"><div class="code-head"><span>${sn.title}<br><b>${sn.file}</b> · ${T().lines} ${sn.lines}</span><button class="copy" type="button">${T().copy}</button></div><pre>${highlight(sn.code, sn.lang)}</pre></div>`;
    $(".copy", box).addEventListener("click", (e) => { navigator.clipboard?.writeText(sn.code); e.target.textContent = T().copied; setTimeout(() => (e.target.textContent = T().copy), 1200); });
  }

  function mlCard() {
    const c = el("div", { className: "ml" });
    const imp = M.features.map((f, i) => [f, M.importance[i]]).sort((a, b) => b[1] - a[1]);
    const max = imp[0][1];
    const L = T().ml;
    c.innerHTML = `<h3>${L.title(M.trees.length)}</h3>
      <p class="note">${L.desc(M.features.join(", "))}</p>
      <div class="metric-row"><div class="metric"><div class="k">${L.acc}</div><div class="v">${(M.accuracy * 100).toFixed(1)}%</div></div>
      <div class="metric"><div class="k">${L.rec}</div><div class="v">${(M.overload_recall * 100).toFixed(1)}%</div></div></div>
      <p class="group-title">${L.imp}</p>
      ${imp.map(([f, v]) => `<div class="bar"><span>${f}</span><span class="track"><span class="fill" style="width:${(v / max) * 100}%;display:block"></span></span><span class="num">${v.toFixed(2)}</span></div>`).join("")}
      <div class="callout">${L.note(esc(M.source))} <span class="pin">python ml/train_calmspace_ml.py --csv sessions.csv</span></div>`;
    return c;
  }

  // ---------------------------------------------------------------- simulator panel
  let simRefs = null;
  function renderSimPanel(body) {
    const L = T().sim;
    body.innerHTML = `
      <p class="group-title">${L.happens} <span style="font-weight:500;letter-spacing:0">${L.stays}</span></p>
      <div class="sim-controls">
        <button class="btn" data-ev="shout" type="button">${L.shout}</button>
        <button class="btn" data-ev="tv" type="button" aria-pressed="false">${L.tv}</button>
        <button class="btn" data-ev="ceiling" type="button" aria-pressed="false">${L.ceiling}</button>
        <button class="btn" data-ev="heat" type="button" aria-pressed="false">${L.heat}</button>
        <button class="btn" data-ev="button" type="button">${L.button}</button>
        <button class="btn" data-ev="net" type="button">${L.net}</button>
      </div>
      <div class="sim-row"><label>${L.speed}</label><div class="seg" id="speedSeg">${[1, 5, 15, 30].map((v) => `<button type="button" data-speed="${v}">${v}×</button>`).join("")}</div>
        <label style="margin-left:8px">${L.mode}</label><div class="seg" id="modeSeg">${["play", "calm", "sleep"].map((m) => `<button type="button" data-mode="${m}">${L.modes[m]}</button>`).join("")}</div>
        <button class="btn" id="resetSim" type="button" style="margin-left:auto">${L.reset}</button></div>
      <div class="slider"><span>${L.sensSound}</span><input type="range" min="0.5" max="2" step="0.1" id="sensSound"><span id="sensSoundV"></span></div>
      <div class="slider"><span>${L.sensLight}</span><input type="range" min="0.5" max="2" step="0.1" id="sensLight"><span id="sensLightV"></span></div>
      <div class="proba"><p class="group-title">${L.output}</p><div id="probaBars"></div><p class="note" id="simNote"></p></div>
      <p class="group-title">${L.monitor}</p>
      <canvas class="scope" id="scope"></canvas>
      <div class="legend">${["#f2b880", "#f6e27a", "#ff8a6b", "#e58fd0", "#7fc8d6"].map((c, k) => `<span><i style="background:${c}"></i>${L.legend[k]}</span>`).join("")}<span>${L.legend[5]}</span></div>
      <p class="group-title">${L.serial}</p>
      <div class="serial" id="serial"></div>`;
    body.querySelectorAll("[data-ev]").forEach((b) => b.addEventListener("click", () => fire(b.dataset.ev)));
    body.querySelectorAll("#speedSeg button").forEach((b) => b.addEventListener("click", () => { sim.speed = +b.dataset.speed; updateSegs(); }));
    body.querySelectorAll("#modeSeg button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    $("#resetSim").addEventListener("click", resetSim);
    for (const k of ["sensSound", "sensLight"]) {
      const inp = $("#" + k); inp.value = sim.child[k];
      const show = () => ($("#" + k + "V").textContent = (+inp.value).toFixed(1) + "×");
      inp.addEventListener("input", () => { sim.child[k] = +inp.value; show(); }); show();
    }
    simRefs = { proba: $("#probaBars"), note: $("#simNote"), scope: $("#scope"), serial: $("#serial") };
    updateSegs(); serialDirty = true;
  }
  function updateSegs() {
    for (const k of ["tv", "ceiling", "heat"]) { const b = document.querySelector(`[data-ev="${k}"]`); if (b) { b.classList.toggle("active", sim.src[k]); b.setAttribute("aria-pressed", sim.src[k]); } }
    const nb = document.querySelector('[data-ev="net"]'); if (nb) nb.classList.toggle("active", !sim.online);
    document.querySelectorAll("#speedSeg button").forEach((b) => b.classList.toggle("active", +b.dataset.speed === sim.speed));
    document.querySelectorAll("#modeSeg button").forEach((b) => b.classList.toggle("active", b.dataset.mode === sim.mode));
  }
  function fire(ev) {
    const S = sim.src;
    if (ev === "shout") { S.shout += 30; serialPrint("Event: sibling shouts", true); }
    if (ev === "tv") { S.tv = !S.tv; serialPrint(`Event: loud TV next door ${S.tv ? "on" : "off"}`, true); }
    if (ev === "ceiling") { S.ceiling = !S.ceiling; serialPrint(`Event: ceiling light ${S.ceiling ? "on (CalmSpace cannot switch it off)" : "off"}`, true); }
    if (ev === "heat") { S.heat = !S.heat; serialPrint(`Event: hot afternoon ${S.heat ? "starts" : "ends"}`, true); }
    if (ev === "button") pressButton();
    if (ev === "net") { sim.online = !sim.online; serialPrint(sim.online ? "Wi-Fi back: Random Forest predictions resume" : "Wi-Fi down: ESP32 switches to offline threshold rules", true); }
    updateModeUI();
  }
  function setMode(m) { sim.mode = m; serialPrint(`Mode → ${m}`, true); updateModeUI(); }
  function resetSim() {
    Object.assign(sim.src, { shout: 0, tv: false, ceiling: false, heat: false });
    Object.assign(sim.env, { db: 42, lux: 300, temp: 25.6, hum: 62 });
    sim.child.stress = 0; sim.mode = "play"; sim.online = true; sim.votes = []; sim.since = null;
    sim.scope = []; serialPrint("Simulation reset", true); updateModeUI();
  }
  function updateModeUI() {
    updateSegs();
    $("#badgeMode").textContent = `${T().mode} · ${T().sim.modes[sim.mode].toUpperCase()}`;
    const net = $("#badgeNet"); net.textContent = sim.online ? T().wifiOn : T().wifiOff; net.classList.toggle("warn", !sim.online);
    document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === sim.mode));
  }

  function drawScope(cv) {
    const ctx = cv.getContext("2d"), dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const d = sim.scope, n = 240, dx = W / (n - 1);
    const band = { calm: "rgba(46,125,79,0.16)", "at-risk": "rgba(183,121,31,0.28)", overload: "rgba(185,68,43,0.35)" };
    d.forEach((p, i) => { ctx.fillStyle = band[p.s]; ctx.fillRect((n - d.length + i) * dx - dx / 2, 0, dx + 1, H); });
    const series = [["db", 30, 100, "#f2b880"], ["lux", 0, 1000, "#f6e27a"], ["temp", 22, 31, "#ff8a6b"], ["hr", 70, 160, "#e58fd0"], ["gsr", 1000, 3200, "#7fc8d6"]];
    for (const [k, lo, hi, c] of series) {
      ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.beginPath();
      d.forEach((p, i) => { const x = (n - d.length + i) * dx, y = H - 6 - ((clamp(p[k], lo, hi) - lo) / (hi - lo)) * (H - 12); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    }
  }

  // =====================================================================
  // Readouts & parent dashboard
  // =====================================================================
  const readouts = $("#readouts");
  function chip(state) { return `<span class="chip ${STATE_CLASS[state]}">${stLabel(state)}</span>`; }
  function updateReadouts() {
    const E = sim.env, r = T().r;
    readouts.innerHTML = [
      [r.sound, E.db.toFixed(0), "dB"], [r.light, E.lux.toFixed(0), "lux"], [r.temp, E.temp.toFixed(1), "°C"],
      [r.hr, sim.hr.toFixed(0), "bpm"], [r.gsr, sim.gsr.toFixed(0), ""],
    ].map(([k, v, u]) => `<div class="readout"><div class="k">${k}</div><div class="v">${v}<small>${u}</small></div></div>`).join("")
      + `<div class="readout state"><div class="k">${r.state}</div><div class="v">${chip(sim.state)}</div></div>`
      + `<div class="readout"><div class="k">${r.clock} · ${sim.speed}×</div><div class="v">${clockText()}<small>${sim.fanOn ? r.fanOn : r.fanOff}</small></div></div>`;
  }

  const parent = $("#parent");
  $("#openParent").addEventListener("click", () => { parent.hidden = false; renderChat(); updateParent(); });
  parent.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => (parent.hidden = true)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") parent.hidden = true;
    if (!parent.hidden || e.target.matches("input")) return;
    if (e.key === "ArrowRight") go(step + 1);
    if (e.key === "ArrowLeft") go(step - 1);
  });
  parent.querySelectorAll(".mode-btn").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  $("#camToggle").addEventListener("change", (e) => { sim.camOn = e.target.checked; $("#camOff").hidden = sim.camOn; serialPrint(`Camera ${sim.camOn ? "on" : "off"} (parent)`, true); });
  $("#tagBtn").addEventListener("click", () => {
    let n = 0; for (const row of sim.log) if (row[0] > sim.t - 300) { row[row.length - 2] = "overload"; n++; }
    serialPrint(`Parent tagged a meltdown: ${n} samples labelled for retraining`, true);
    $("#tagBtn").textContent = T().parent.tagged(n); setTimeout(() => ($("#tagBtn").textContent = T().parent.tag), 1800);
  });
  $("#exportCsv").addEventListener("click", () => {
    const head = ["timestamp", ...M.features, "predicted", "label", "session_id"].join(",");
    const csv = head + "\n" + sim.log.map((r) => r.join(",")).join("\n");
    const a = el("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "calmspace_sessions.csv" });
    a.click(); URL.revokeObjectURL(a.href);
  });
  function renderChat() {
    const box = $("#chat");
    if (!sim.alerts.length) { box.innerHTML = `<p class="empty">${T().parent.noAlerts}</p>`; return; }
    box.innerHTML = sim.alerts.slice(0, 6).map((a) => `<div class="msg">${a.img ? `<img src="${a.img}" alt="Snapshot from the bedroom camera at ${a.time}">` : ""}${esc(a.text)}<time>${a.time} · ${T().parent.bot}</time></div>`).join("");
  }
  function flashParentDot() { const d = $("#parentDot"); d.animate([{ transform: "scale(1)" }, { transform: "scale(1.8)" }, { transform: "scale(1)" }], { duration: 700, iterations: 3 }); }
  function updateParent() {
    if (parent.hidden) return;
    const st = sim.state, P = T().parent;
    $("#pState").innerHTML = `<div class="big">${chip(st)}</div><p>${sim.online ? (sim.trigger ? `${P.trigger}: <b>${trLabel(sim.trigger)}</b>. ` : "") + `${P.probs}: ${stLabel("calm")} ${(sim.proba[0] * 100).toFixed(0)}%, ${stLabel("at-risk")} ${(sim.proba[1] * 100).toFixed(0)}%, ${stLabel("overload")} ${(sim.proba[2] * 100).toFixed(0)}%` : P.offline}</p>`;
    const E = sim.env, mi = P.mini;
    $("#pReadings").innerHTML = [[mi.sound, E.db.toFixed(0) + " dB"], [mi.light, E.lux.toFixed(0) + " lux"], [mi.temp, E.temp.toFixed(1) + " °C"], [mi.heart, sim.hr.toFixed(0) + " bpm"], [mi.gsr, sim.gsr.toFixed(0)], [mi.door, P.door[sim.door]]]
      .map(([k, v]) => `<div class="mini"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
    const w = sim.week, top = Object.entries(w.triggers).sort((a, b) => b[1] - a[1])[0], wk = P.wk;
    $("#week").innerHTML = [[wk.atrisk, w.atrisk.toFixed(1) + " min"], [wk.overload, w.overload.toFixed(1) + " min"], [wk.top, top ? trLabel(top[0]) : wk.none], [wk.button, w.buttons + "×"], [wk.alerts, w.alerts], [wk.samples, sim.log.length]]
      .map(([k, v]) => `<div class="mini"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
    if (sim.camOn) camScene.render();
  }

  // =====================================================================
  // Main loop
  // =====================================================================
  let dirty = true, serialDirty = false, acc = 0, last = performance.now(), uiTimer = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    acc += dt * sim.speed;
    let ticks = 0;
    while (acc >= 1 && ticks < 60) { tick(); acc -= 1; ticks++; }

    // animate outputs in 3D
    const L = sim.led.cur, lvl = L.bright / 150;
    for (const s of dyn.led) { s.emissive.color = [L.r, L.g, L.b]; s.emissive.level = clamp(0.3 + lvl * 0.7, 0.3, 1); }
    scene.setAmbient({ color: [L.r, L.g, L.b], level: clamp(sim.env.lux / 600, 0.3, 1) });
    camScene.setAmbient({ color: [L.r, L.g, L.b], level: clamp(sim.env.lux / 600, 0.3, 1) });
    dyn.door.emissive.color = { green: [60, 200, 110], yellow: [245, 190, 40], red: [235, 70, 50] }[sim.door];
    if (sim.fanOn) { sim.fanAngle += dt * 14; dyn.blades.forEach((b, i) => (b.rot.x = sim.fanAngle + (i * 2 * Math.PI) / 3)); }
    sim.buttonFlash = Math.max(0, sim.buttonFlash - dt);
    dyn.cap.emissive = sim.buttonFlash > 0 ? { color: [80, 220, 200], level: 0.5 + 0.5 * Math.sin(now / 80) } : null;
    scene.render();

    uiTimer += dt;
    if (uiTimer > 0.2) {
      uiTimer = 0;
      updateReadouts();
      $("#parentDot").className = "dot " + (STATE_CLASS[sim.state] === "calm" ? "" : STATE_CLASS[sim.state]);
      updateParent();
      if (simRefs) {
        simRefs.proba.innerHTML = LABELS.map((l, i) => `<div class="bar"><span>${stLabel(l)}</span><span class="track"><span class="fill ${STATE_CLASS[l]}" style="display:block;width:${(sim.proba[i] * 100).toFixed(0)}%"></span></span><span class="num">${(sim.proba[i] * 100).toFixed(0)}%</span></div>`).join("");
        const ar = sim.since != null ? sim.t - sim.since : 0;
        simRefs.note.innerHTML = !sim.online ? T().sim.offline : sim.state === "calm" ? T().sim.calmNote : T().sim.notCalm(ar);
        drawScope(simRefs.scope);
        if (serialDirty) {
          simRefs.serial.innerHTML = sim.serial.slice(-60).map((s) => `<div class="${s.ev ? "ev" : ""}">${esc(s.line)}</div>`).join("");
          simRefs.serial.scrollTop = simRefs.serial.scrollHeight; serialDirty = false;
        }
      }
    }
    requestAnimationFrame(frame);
  }

  // =====================================================================
  // Language
  // =====================================================================
  function applyStatic() {
    const L = T(), P = L.parent;
    document.documentElement.lang = lang === "bm" ? "ms" : "en";
    $("#hint").textContent = L.hint;
    $("#parentBtnText").textContent = L.parentBtn;
    $("#demoBtn").textContent = demo.running ? L.demoStop : L.demoBtn;
    $("#prevStep").textContent = L.back;
    $("#kbdHint").textContent = L.keys;
    $("#pEyebrow").textContent = P.eyebrow; $("#parentTitle").textContent = P.title;
    $("#pLive").textContent = P.live; $("#pCamOn").textContent = P.camOn; $("#camOff").textContent = P.camOff; $("#pCamNote").textContent = P.camNote;
    document.querySelectorAll(".mode-btn").forEach((b, i) => (b.textContent = P.modes[i]));
    $("#tagBtn").textContent = P.tag; $("#pAlerts").textContent = P.alerts; $("#pWeek").textContent = P.week; $("#exportCsv").textContent = P.export;
    document.querySelectorAll("[data-lang]").forEach((b) => b.classList.toggle("active", b.dataset.lang === lang));
    renderChat();
  }
  function setLang(l) {
    lang = l;
    try { localStorage.setItem("cs-lang", l); } catch (e) { /* storage unavailable */ }
    applyStatic(); renderNav(); go(step, true); updateModeUI();
    if (demo.running && demo.cap >= 0) showCaption(demo.cap);
  }
  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));

  // =====================================================================
  // 60-second demo story
  // =====================================================================
  const demo = { running: false, cap: -1, token: 0 };
  function showCaption(i) {
    demo.cap = i;
    const lines = T().demo;
    $("#caption").hidden = false;
    $("#capStep").textContent = `${i + 1} / ${lines.length}`;
    $("#capBar").style.width = `${((i + 1) / lines.length) * 100}%`;
    $("#capText").textContent = lines[i];
  }
  function hideCaption() { $("#caption").hidden = true; demo.cap = -1; }
  function stopDemo() {
    demo.running = false; demo.token++;
    hideCaption(); scene.setHighlight([]); sim.speed = 1; updateSegs();
    $("#demoBtn").textContent = T().demoBtn; $("#demoBtn").classList.remove("running");
  }
  async function runDemo() {
    const tok = ++demo.token;
    demo.running = true;
    $("#demoBtn").textContent = T().demoStop; $("#demoBtn").classList.add("running");
    parent.hidden = true;
    go(8); resetSim();
    sim.lastAlert = -1e9; sim.alerts = []; renderChat();
    Object.assign(sim.week, { atrisk: 0, overload: 0, triggers: {}, buttons: 0, alerts: 0 });
    sim.child.sensSound = 1.2; sim.child.sensLight = 1.1;
    const live = () => { if (tok !== demo.token) throw new Error("stopped"); };
    const wait = (ms) => new Promise((res) => setTimeout(res, ms)).then(live);
    const until = async (cond, ms) => { const t0 = performance.now(); while (!cond() && performance.now() - t0 < ms) await wait(150); };
    const hl = (ids) => { scene.setHighlight(ids); dirty = true; };
    try {
      sim.speed = 5; updateSegs();
      showCaption(0); hl(["mic", "bh1750", "sht31", "max30102", "gsr"]); await wait(6500);
      sim.src.tv = true; updateSegs(); serialPrint("Demo: loud TV next door", true);
      showCaption(1); hl(["mic"]); await wait(5500);
      sim.speed = 15; updateSegs();
      showCaption(2); hl(["max30102", "gsr"]); await until(() => sim.state !== "calm", 25000); await wait(4000);
      showCaption(3); hl(["ledstrip", "doorlight"]); await wait(7000);
      sim.src.ceiling = true; updateSegs(); serialPrint("Demo: bright ceiling light on", true);
      showCaption(4); hl(["bh1750"]); await until(() => sim.state === "overload", 25000); await wait(3500);
      sim.speed = 30; updateSegs();
      showCaption(5); hl(["laptop"]); await until(() => sim.week.alerts > 0, 30000);
      sim.speed = 1; updateSegs();
      parent.hidden = false; renderChat(); updateParent(); await wait(7000);
      showCaption(6); hl(["cam"]); await wait(5000);
      sim.src.tv = false; sim.src.ceiling = false; updateSegs(); serialPrint("Demo: parent switches off TV and light", true);
      parent.hidden = true; await wait(1500);
      showCaption(7); hl(["button"]); pressButton(); sim.speed = 15; updateSegs(); await wait(5000);
      await until(() => sim.state === "calm", 30000); sim.speed = 5; updateSegs();
      showCaption(8); hl([]); await wait(6500);
      showCaption(9); sim.mode = "play"; updateModeUI(); await wait(6500);
      stopDemo();
    } catch (e) { /* stopped by the user */ }
  }
  $("#demoBtn").addEventListener("click", () => (demo.running ? stopDemo() : runDemo()));

  $("#prevStep").addEventListener("click", () => go(step - 1));
  $("#nextStep").addEventListener("click", () => (step < D.steps.length ? go(step + 1) : $("#openParent").click()));
  const fromHash = D.steps.find((s) => s.key === location.hash.slice(1));
  applyStatic();
  go(fromHash ? fromHash.n : 1);
  updateModeUI();
  if (new URLSearchParams(location.search).get("demo") === "1") setTimeout(runDemo, 800);
  requestAnimationFrame(frame);
})();
