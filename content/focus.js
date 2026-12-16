// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Zentero! — herramientas de concentración: Pomodoro con objetivo, indicador flotante
   (completo, mini, automático u oculto), Superfocus y modo nuclear, modo lectura,
   respiración guiada, frases, descanso visual 20-20-20, filtro nocturno, apagado
   programado, tiempo por documento, logros y estadísticas locales.
   Todo se muestra dentro de la ventana de Zotero (sin diálogos modales), salvo la
   confirmación al cerrar Zotero en modo nuclear. */
/* global Zotero, Services, ZenteroQuotes, ZenteroI18n, Components */
"use strict";

var ZenteroFocus = {
  app: null,
  timer: null,
  phase: "idle",          // idle | work | short | long
  running: false,
  endsAt: 0,
  remaining: 0,
  phaseStart: 0,
  phaseDur: 0,
  waitingNext: null,      // fase lista para empezar cuando no hay inicio automático
  cycle: 0,
  autoZen: false,
  lastEyes: 0,
  lastQuote: 0,
  quoteBag: [],
  sleepAt: 0,
  breath: null,
  deep: null,             // { mode: "super" | "nuclear", until, count, awayTotal, awaySince, lastNag, counted }
  savedSound: null,
  lastSample: 0,
  patched: null,
  quitObserver: null,
  fsWindows: new Set(),
  closeConfirmedAt: 0,

  XHTML: "http://www.w3.org/1999/xhtml",
  PATTERNS: {
    coherent: [["in", 5], ["out", 5]],
    calm: [["in", 4], ["out", 6]],
    box: [["in", 4], ["hold", 4], ["out", 4], ["hold", 4]],
    "478": [["in", 4], ["hold", 7], ["out", 8]],
  },
  BREATH_COUNTS: [3, 5, 10, 15, 20],
  NUCLEAR_MINUTES: [25, 50, 90, 120, 180],
  ACHIEVEMENTS: ["first", "p10", "p50", "p100", "p500", "goal", "marathon", "streak3", "streak7", "streak30",
    "nuclear", "early", "night", "breath10", "reader"],

  // ---------- Utilidades ----------
  t(key, vars) { return ZenteroI18n.t(key, vars); },
  pref(name) { return this.app.getPref(name); },
  setPref(name, v) { this.app.setPref(name, v); },
  num(name, def) { const v = parseFloat(this.pref(name)); return Number.isFinite(v) ? v : def; },
  windows() { return this.app.mainWindows(); },
  mainWin() { return Zotero.getMainWindow(); },
  later(fn, ms) {
    const wrapped = () => { try { fn(); } catch (e) { Zotero.logError(e); } };
    if (typeof setTimeout === "function") return setTimeout(wrapped, ms);
    return this.mainWin()?.setTimeout(wrapped, ms);
  },
  comps() {
    if (typeof Components !== "undefined") return Components;
    return this.mainWin()?.Components;
  },
  h(doc) {
    return (tag, cls, text, title) => {
      const n = doc.createElementNS(this.XHTML, tag);
      if (cls) n.className = cls;
      if (text !== undefined && text !== null && text !== "") n.textContent = text;
      if (title) n.title = title;
      return n;
    };
  },
  fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
  },
  fmtMinutes(min) {
    const m = Math.round(min);
    return m >= 60 ? this.t("stats.hmin", { h: Math.floor(m / 60), m: m % 60 }) : this.t("stats.min", { n: m });
  },
  zoteroActive() {
    try { return !!Services.focus.activeWindow; } catch (e) { return true; }
  },

  // ---------- Ciclo de vida ----------
  init(app) {
    this.app = app;
    this.lastEyes = this.lastQuote = Date.now();
    this.migratePrefs();
    const tick = () => { try { this.tick(); } catch (e) { Zotero.logError(e); } };
    this.timer = typeof setInterval === "function" ? setInterval(tick, 1000) : this.mainWin()?.setInterval(tick, 1000);
    this.installQuitGuard();
    this.restoreDeep();
  },
  destroy() {
    if (this.timer) {
      if (typeof clearInterval === "function") clearInterval(this.timer);
      else this.mainWin()?.clearInterval(this.timer);
    }
    this.timer = null;
    if (this.phase === "work" && this.deep?.mode !== "nuclear") this.recordWork("stop");
    this.removeLeaveGuard();
    this.setFullscreen(false);
    if (this.quitObserver) {
      try { Services.obs.removeObserver(this.quitObserver, "quit-application-requested"); } catch (e) { /* */ }
      this.quitObserver = null;
    }
  },
  migratePrefs() {
    try {
      const P = this.app.PREF;
      if (!Services.prefs.prefHasUserValue(P + "hud.mode") && this.pref("hud.show") === false) this.setPref("hud.mode", "auto");
      if (!Services.prefs.prefHasUserValue(P + "pomo.breakSound") && this.pref("pomo.duck") === false) this.setPref("pomo.breakSound", "keep");
    } catch (e) { /* */ }
  },

  // ---------- Pomodoro ----------
  duration(phase) {
    return 60000 * (phase === "work" ? this.num("pomo.work", 25) : phase === "short" ? this.num("pomo.short", 5) : this.num("pomo.long", 15));
  },
  isNuclear() { return this.deep?.mode === "nuclear" && this.phase === "work"; },
  startPause(win = this.mainWin()) {
    if (this.isNuclear()) return this.showNuclearLock(win);
    if (this.phase === "idle") {
      const next = this.waitingNext || "work";
      if (next === "work" && this.pref("pomo.intention")) return this.askIntention(win, () => this.begin("work", win));
      return this.begin(next, win);
    }
    if (this.running) {
      this.remaining = Math.max(0, this.endsAt - Date.now());
      this.running = false;
    } else {
      this.endsAt = Date.now() + this.remaining;
      this.running = true;
    }
    this.render();
  },
  begin(phase, win = this.mainWin(), { minutes } = {}) {
    this.waitingNext = null;
    this.phase = phase;
    this.running = true;
    this.phaseStart = Date.now();
    this.phaseDur = minutes ? minutes * 60000 : this.duration(phase);
    this.endsAt = this.phaseStart + this.phaseDur;
    this.remaining = this.phaseDur;
    this.lastSample = this.phaseStart;
    const sound = this.app.sound;
    if (phase === "work") {
      this.restoreBreakSound(win);
      if ((this.pref("pomo.zen") || this.deep) && !this.isZen()) { this.setZen(true); this.autoZen = true; }
      if (this.pref("pomo.chime")) sound.chime("start", win);
    } else {
      this.applyBreakSound(win);
      if (this.autoZen) { this.setZen(false); this.autoZen = false; }
      if (this.pref("pomo.chime")) sound.chime("break", win);
      const mins = Math.round(this.phaseDur / 60000);
      const tips = this.t("tips");
      this.card({
        kind: "break",
        title: this.t(phase === "long" ? "break.longTitle" : "break.title", { n: mins }),
        text: tips[Math.floor(Math.random() * tips.length)],
        secs: 20,
      });
      if (this.pref("quotes.inBreaks")) this.later(() => { if (this.phase === phase) this.showQuote(); }, 21000);
    }
    this.render();
  },
  applyBreakSound(win) {
    const mode = this.pref("pomo.breakSound") || "duck";
    const s = this.app.sound;
    if (mode === "duck") s.duck(0.3);
    else if (mode === "silence") s.duck(0);
    else if (mode !== "keep" && s.current !== "off" && s.current !== mode) {
      this.savedSound = s.current;
      try { s.play(mode, win); } catch (e) { Zotero.logError(e); }
    }
  },
  restoreBreakSound(win) {
    const s = this.app.sound;
    s.duck(1);
    if (this.savedSound) {
      const k = this.savedSound;
      this.savedSound = null;
      if (s.current !== "off") { try { s.play(k, win); } catch (e) { Zotero.logError(e); } }
    }
  },
  skip(win = this.mainWin()) {
    if (this.isNuclear()) return this.showNuclearLock(win);
    if (this.phase === "idle") return;
    this.finishPhase(win, true);
  },
  stopPomodoro(win = this.mainWin()) {
    if (this.isNuclear()) return this.showNuclearLock(win);
    if (this.phase === "work") this.recordWork("stop");
    this.phase = "idle";
    this.running = false;
    this.waitingNext = null;
    this.cycle = 0;
    this.restoreBreakSound(win);
    if (this.autoZen) { this.setZen(false); this.autoZen = false; }
    if (this.deep) this.endDeep();
    this.render();
  },
  finishPhase(win = this.mainWin(), skipped = false) {
    const was = this.phase;
    let next;
    if (was === "work") {
      const nuclear = this.deep?.mode === "nuclear";
      if (!skipped) {
        const mins = this.recordWork("done");
        this.cycle++;
        const today = this.today().p, goal = this.num("pomo.goal", 8);
        if (nuclear) {
          const n = this.deep.count;
          this.bump("n", 1);
          this.endDeep();
          const title = this.t("deep.nuclearDone"), text = this.t("deep.nuclearDoneText", { m: Math.round(mins), n });
          this.card({ kind: "done", title, text, secs: 16 });
          this.signal(title, text);
        } else {
          const title = today >= goal ? this.t("done.goal", { p: today, g: goal }) : this.t("done.title", { p: today, g: goal });
          const text = this.pref("intention") ? this.t("done.objective", { o: this.pref("intention") }) : this.t("done.rest");
          this.card({ kind: "done", title, text, secs: 12 });
          this.signal(title, text);
        }
        this.checkAchievements({ completedAt: new Date(), startedAt: new Date(this.phaseStart) });
      } else {
        this.recordWork("skip");
      }
      next = this.cycle > 0 && this.cycle % this.num("pomo.every", 4) === 0 ? "long" : "short";
    } else {
      next = "work";
    }
    const auto = next === "work" ? this.pref("pomo.autoWork") : this.pref("pomo.autoBreak");
    this.phase = "idle";
    this.running = false;
    if (next === "work" && !skipped) this.signal(this.t("breakOver.title"), this.t(auto ? "breakOver.auto" : "breakOver.text"));
    if (auto) {
      this.begin(next, win);
    } else {
      this.waitingNext = next;
      if (this.pref("pomo.chime")) this.app.sound.chime(next === "work" ? "start" : "break", win);
      if (next === "work") {
        this.restoreBreakSound(win);
        this.card({ kind: "done", title: this.t("breakOver.title"), text: this.t("breakOver.text"), secs: 15 });
      }
      this.render();
    }
  },

  /** Aviso cuando el indicador está oculto o Zotero no está a la vista. */
  signal(title, text) {
    const hidden = this.hudMode() === "hidden";
    const away = !this.zoteroActive();
    if (!hidden && !away) return;
    if (hidden && !this.pref("pomo.chime")) this.app.sound.chime("soft", this.mainWin());
    try { this.mainWin()?.getAttention?.(); } catch (e) { /* */ }
    if (this.pref("notify.system")) this.systemNotify(title, text);
  },
  systemNotify(title, text) {
    const C = this.comps();
    if (!C) return;
    try {
      const svc = C.classes["@mozilla.org/alerts-service;1"].getService(C.interfaces.nsIAlertsService);
      const name = "zentero-" + Date.now();
      try {
        const alert = C.classes["@mozilla.org/alert-notification;1"].createInstance(C.interfaces.nsIAlertNotification);
        alert.init(name, "", title, text, false, "", "auto", "", null, null, false, false);
        svc.showAlert(alert);
      } catch (e) {
        svc.showAlertNotification("", title, text, false, "", null, name);
      }
    } catch (e) {
      Zotero.debug("Zentero!: notificación del sistema no disponible: " + e);
    }
  },

  // ---------- Registro, estadísticas y logros (solo locales) ----------
  dayKey(d = new Date()) {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },
  readJSON(name, def) {
    try { const v = JSON.parse(this.pref(name) || ""); return v ?? def; } catch (e) { return def; }
  },
  today() {
    return Object.assign({ m: 0, p: 0, a: 0, d: 0, n: 0, b: 0 }, this.readJSON("stats", {})[this.dayKey()] || {});
  },
  updateDay(fn) {
    const stats = this.readJSON("stats", {});
    const k = this.dayKey();
    stats[k] = Object.assign({ m: 0, p: 0 }, stats[k] || {});
    fn(stats[k]);
    this.setPref("stats", JSON.stringify(stats));
  },
  bump(field, n = 1) { this.updateDay((d) => { d[field] = (d[field] || 0) + n; }); },
  /** reason: done | skip | stop | abort. Devuelve los minutos trabajados. */
  recordWork(reason) {
    const end = Math.min(Date.now(), this.endsAt || Date.now());
    const mins = Math.max(0, Math.round(((end - this.phaseStart) / 60000) * 10) / 10);
    if (reason !== "done" && mins < 1) return mins;
    const work = this.num("pomo.work", 25);
    this.updateDay((d) => {
      d.m = Math.round((d.m + mins) * 10) / 10;
      if (reason === "done") d.p += Math.max(1, Math.round(mins / work));
      if (reason === "stop" || reason === "abort") d.a = (d.a || 0) + 1;
    });
    const log = this.readJSON("log", []);
    log.push({
      d: new Date(this.phaseStart).toISOString(), m: mins, c: reason === "done" ? 1 : 0,
      x: this.deep?.mode || "", i: this.pref("intention") || "",
    });
    this.setPref("log", JSON.stringify(log.slice(-2000)));
    return mins;
  },
  streak(stats = this.readJSON("stats", {})) {
    let streak = (stats[this.dayKey()]?.p || 0) > 0 ? 1 : 0;
    for (let i = 1; i < 3650; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      if ((stats[this.dayKey(d)]?.p || 0) > 0) streak++;
      else break;
    }
    return streak;
  },
  checkAchievements({ completedAt, startedAt } = {}) {
    const got = this.readJSON("achievements", {});
    const stats = this.readJSON("stats", {});
    const days = Object.values(stats);
    const total = days.reduce((a, d) => a + (d.p || 0), 0);
    const nuclear = days.reduce((a, d) => a + (d.n || 0), 0);
    const breaths = days.reduce((a, d) => a + (d.b || 0), 0);
    const today = this.today().p, goal = this.num("pomo.goal", 8), streak = this.streak(stats);
    const reading = this.readJSON("reading", {});
    const maxDoc = Math.max(0, ...Object.values(reading).map((r) => r.s || 0));
    const cond = {
      first: total >= 1, p10: total >= 10, p50: total >= 50, p100: total >= 100, p500: total >= 500,
      goal: today >= goal, marathon: today >= 8, streak3: streak >= 3, streak7: streak >= 7, streak30: streak >= 30,
      nuclear: nuclear >= 1, breath10: breaths >= 10, reader: maxDoc >= 3600,
      early: !!startedAt && startedAt.getHours() < 8,
      night: !!completedAt && completedAt.getHours() >= 22,
    };
    const fresh = this.ACHIEVEMENTS.filter((id) => cond[id] && !got[id]);
    if (!fresh.length) return;
    for (const id of fresh) got[id] = this.dayKey();
    this.setPref("achievements", JSON.stringify(got));
    this.later(() => {
      this.app.sound.chime("achievement", this.mainWin());
      this.card({ kind: "ach", title: this.t("ach.title"), text: fresh.map((id) => this.t("ach." + id)).join(" · "), secs: 12 });
    }, 13000);
  },

  // ---------- Tiempo por documento ----------
  activeItem() {
    const win = this.mainWin();
    if (!win) return null;
    let item = null;
    const tabs = win.Zotero_Tabs;
    if (tabs && tabs.selectedType && tabs.selectedType !== "library") {
      const reader = Zotero.Reader?.getByTabID?.(tabs.selectedID);
      if (reader?.itemID) item = Zotero.Items.get(reader.itemID);
    } else {
      const sel = win.ZoteroPane?.getSelectedItems?.();
      if (sel && sel.length === 1) item = sel[0];
    }
    if (!item) return null;
    if (item.parentItem) item = item.parentItem;
    if (item.isNote?.()) return null;
    return { key: `${item.libraryID}/${item.key}`, title: item.getDisplayTitle?.() || item.getField?.("title") || item.key };
  },
  sampleReading(now) {
    if (!this.pref("track.docs") || this.phase !== "work" || !this.running) return;
    if (now - this.lastSample < 15000) return;
    const dt = Math.min(now - this.lastSample, 20000);
    this.lastSample = now;
    if (!this.zoteroActive()) return;
    let it = null;
    try { it = this.activeItem(); } catch (e) { return; }
    if (!it) return;
    const r = this.readJSON("reading", {});
    const e = r[it.key] || (r[it.key] = { t: it.title, s: 0 });
    e.t = it.title;
    e.s += Math.round(dt / 1000);
    e.l = this.dayKey();
    const keys = Object.keys(r);
    if (keys.length > 800) keys.sort((a, b) => r[a].s - r[b].s).slice(0, keys.length - 800).forEach((k) => delete r[k]);
    this.setPref("reading", JSON.stringify(r));
  },
  openItem(key) {
    try {
      const [lib, k] = key.split("/");
      const item = Zotero.Items.getByLibraryAndKey(parseInt(lib), k);
      if (!item) return;
      const win = this.mainWin();
      win.Zotero_Tabs?.select("zotero-pane");
      win.ZoteroPane?.selectItem(item.id);
    } catch (e) { Zotero.logError(e); }
  },

  // ---------- Paneles dentro de la ventana (sin diálogos modales) ----------
  panel({ title, intro, body, actions = [], wide = false, onClose, win = this.mainWin(), focusInput = true }) {
    if (!win) return null;
    const doc = win.document;
    doc.getElementById("nn-panel")?.remove();
    const H = this.h(doc);
    const back = H("div", "nn-panel-back");
    back.id = "nn-panel";
    const box = H("div", "nn-panel" + (wide ? " nn-panel-wide" : ""));
    const head = H("div", "nn-panel-head");
    const x = H("div", "nn-panel-x", "×", this.t("common.close"));
    head.append(H("div", "nn-panel-title", title), x);
    box.append(head);
    if (intro) box.append(H("div", "nn-panel-intro", intro));
    if (body) box.append(body);
    const foot = H("div", "nn-panel-foot");
    let closed = false;
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === "Enter" && e.target?.localName === "input" && e.target.type === "text") {
        const p = actions.find((a) => a.primary);
        if (p?.el && !p.el.disabled) p.el.click();
        e.preventDefault(); e.stopPropagation();
      }
    };
    const close = () => {
      if (closed) return;
      closed = true;
      win.removeEventListener("keydown", onKey, true);
      back.classList.add("nn-leaving");
      this.later(() => back.remove(), 220);
      onClose?.();
    };
    for (const a of actions) {
      const b = H("button", "nn-btn" + (a.primary ? " nn-btn-primary" : "") + (a.danger ? " nn-btn-danger" : ""), a.label);
      if (a.disabled) b.disabled = true;
      b.addEventListener("click", () => { if (a.fn && a.fn() === false) return; close(); });
      a.el = b;
      foot.append(b);
    }
    if (actions.length) box.append(foot);
    back.append(box);
    back.addEventListener("mousedown", (e) => { if (e.target === back) close(); });
    back.addEventListener("keydown", (e) => e.stopPropagation());
    back.addEventListener("keypress", (e) => e.stopPropagation());
    x.addEventListener("click", close);
    win.addEventListener("keydown", onKey, true);
    doc.documentElement.appendChild(back);
    const input = focusInput ? box.querySelector("input[type=text]") : null;
    this.later(() => { (input || actions.find((a) => a.primary)?.el)?.focus({ preventScroll: true }); box.scrollTop = 0; }, 30);
    return { close, box, back };
  },
  askIntention(win, then, { title = this.t("intent.title"), button = this.t("intent.start") } = {}) {
    const doc = win.document, H = this.h(doc);
    const body = H("div", "nn-form");
    body.append(H("label", "nn-label", this.t("intent.prompt")));
    const input = H("input", "nn-input");
    input.type = "text";
    input.value = this.pref("intention") || "";
    input.placeholder = this.t("intent.placeholder");
    body.append(input);
    this.panel({
      win, title, body,
      actions: [
        { label: this.t("common.cancel") },
        { label: button, primary: true, fn: () => { this.setPref("intention", input.value.trim()); then?.(); } },
      ],
    });
  },
  changeIntention(win = this.mainWin()) {
    this.askIntention(win, () => this.render(), { title: this.t("intent.changeTitle"), button: this.t("common.save") });
  },

  // ---------- Superfocus y modo nuclear ----------
  startDeep(mode, win = this.mainWin()) {
    if (this.isNuclear()) return this.showNuclearLock(win);
    const doc = win.document, H = this.h(doc);
    const body = H("div", "nn-form");
    body.append(H("label", "nn-label", this.t("intent.prompt")));
    const input = H("input", "nn-input");
    input.type = "text";
    input.value = this.pref("intention") || "";
    input.placeholder = this.t("intent.placeholder");
    body.append(input);
    let minutes = this.num("deep.minutes", 50);
    if (!this.NUCLEAR_MINUTES.includes(minutes)) minutes = 50;
    if (mode === "nuclear") {
      body.append(H("label", "nn-label", this.t("deep.duration")));
      const seg = H("div", "nn-seg");
      for (const m of this.NUCLEAR_MINUTES) {
        const b = H("button", "nn-seg-btn" + (m === minutes ? " nn-on" : ""), this.t("deep.minutes", { n: m }));
        b.addEventListener("click", () => {
          minutes = m;
          for (const x of seg.children) x.classList.toggle("nn-on", x === b);
        });
        seg.append(b);
      }
      body.append(seg);
    }
    const row = H("label", "nn-check");
    const fs = H("input");
    fs.type = "checkbox";
    fs.checked = !!this.pref("deep.fullscreen");
    row.append(fs, H("span", "", this.t("deep.fullscreen")));
    body.append(row);
    this.panel({
      win,
      title: this.t(mode === "nuclear" ? "deep.nuclearTitle" : "deep.superTitle"),
      intro: this.t(mode === "nuclear" ? "deep.nuclearIntro" : "deep.superIntro"),
      body,
      actions: [
        { label: this.t("common.cancel") },
        {
          label: this.t(mode === "nuclear" ? "deep.goNuclear" : "deep.go"), primary: true, danger: mode === "nuclear",
          fn: () => {
            this.setPref("intention", input.value.trim());
            this.setPref("deep.fullscreen", fs.checked);
            if (mode === "nuclear") this.setPref("deep.minutes", String(minutes));
            this.later(() => this.enterDeep(mode, win, minutes), 0);
          },
        },
      ],
    });
  },
  enterDeep(mode, win = this.mainWin(), minutes = 50) {
    this.deep = { mode, count: 0, awayTotal: 0, awaySince: 0, lastNag: 0, counted: false };
    if (this.pref("deep.fullscreen")) this.setFullscreen(true);
    this.installLeaveGuard();
    if (mode === "nuclear") {
      if (this.phase === "work") this.recordWork("skip");
      this.phase = "idle";
      this.waitingNext = null;
      this.begin("work", win, { minutes });
      this.deep.until = this.endsAt;
      this.saveDeep();
    } else if (this.phase !== "work") {
      this.phase = "idle";
      this.waitingNext = null;
      this.begin("work", win);
    } else if (!this.isZen()) {
      this.setZen(true);
      this.autoZen = true;
    }
    this.render();
  },
  exitSuper() {
    if (this.deep?.mode !== "super") return;
    this.endDeep();
    if (this.autoZen && !this.pref("pomo.zen")) { this.setZen(false); this.autoZen = false; }
  },
  endDeep() {
    if (!this.deep) return;
    this.deep = null;
    this.setPref("deep.state", "");
    this.setFullscreen(false);
    this.removeLeaveGuard();
    this.render();
  },
  saveDeep() {
    if (this.deep?.mode !== "nuclear") return;
    this.setPref("deep.state", JSON.stringify({ mode: "nuclear", until: this.endsAt, start: this.phaseStart, dur: this.phaseDur }));
  },
  restoreDeep() {
    const s = this.readJSON("deep.state", null);
    if (!s || s.mode !== "nuclear") return;
    if (!(s.until > Date.now())) { this.setPref("deep.state", ""); return; }
    this.deep = { mode: "nuclear", count: 0, awayTotal: 0, awaySince: 0, lastNag: 0, counted: false, until: s.until };
    this.phase = "work";
    this.running = true;
    this.phaseStart = s.start;
    this.phaseDur = s.dur;
    this.endsAt = s.until;
    this.remaining = s.until - Date.now();
    this.lastSample = Date.now();
    this.installLeaveGuard();
    this.later(() => {
      if (this.pref("deep.fullscreen")) this.setFullscreen(true);
      if (!this.isZen()) { this.setZen(true); this.autoZen = true; }
      this.card({ kind: "warn", title: this.t("deep.nuclearTitle"), text: this.t("deep.resumed", { t: this.fmt(this.endsAt - Date.now()) }), secs: 12 });
    }, 3000);
  },
  showNuclearLock(win = this.mainWin()) {
    const doc = win.document, H = this.h(doc);
    const phrase = this.t("deep.phrase");
    const body = H("div", "nn-form");
    const info = H("div", "nn-panel-intro", this.t("deep.lockedText", { t: this.fmt(this.endsAt - Date.now()), phrase }));
    const input = H("input", "nn-input");
    input.type = "text";
    input.placeholder = phrase;
    body.append(info, input);
    const actions = [
      { label: this.t("deep.keep"), primary: true },
      { label: this.t("deep.abort"), danger: true, disabled: true, fn: () => { this.abortNuclear(win); } },
    ];
    const norm = (s) => s.toLowerCase().replace(/[«»“”"'.,;:!¡¿?\s]+/g, " ").trim();
    input.addEventListener("input", () => { actions[1].el.disabled = norm(input.value) !== norm(phrase); });
    // Sin foco automático en la frase: Enter no debe interrumpir la sesión por accidente
    this.panel({ win, title: this.t("deep.lockedTitle"), body, actions, focusInput: false });
  },
  abortNuclear(win = this.mainWin()) {
    if (this.phase === "work") this.recordWork("abort");
    this.phase = "idle";
    this.running = false;
    this.endDeep();
    this.restoreBreakSound(win);
    if (this.autoZen) { this.setZen(false); this.autoZen = false; }
    this.card({ kind: "warn", title: this.t("deep.abandoned"), text: this.t("deep.abandonedText"), secs: 10 });
    this.render();
  },
  setFullscreen(on) {
    if (on) {
      for (const w of this.windows()) {
        try { if (!w.fullScreen) { w.fullScreen = true; this.fsWindows.add(w); } } catch (e) { /* */ }
      }
    } else {
      for (const w of this.fsWindows) { try { if (!w.closed) w.fullScreen = false; } catch (e) { /* */ } }
      this.fsWindows.clear();
    }
  },
  installLeaveGuard() {
    if (this.patched || !this.pref("deep.guard")) return;
    const orig = { url: Zotero.launchURL, file: Zotero.launchFile };
    const self = this;
    const guard = (kind, fn) => function (...args) {
      if (!self.deep || self.phase !== "work") return fn.apply(this, args);
      const ctx = this;
      self.confirmLeave(kind, () => fn.apply(ctx, args));
      return undefined;
    };
    Zotero.launchURL = guard("link", orig.url);
    Zotero.launchFile = guard("file", orig.file);
    this.patched = orig;
  },
  removeLeaveGuard() {
    if (!this.patched) return;
    Zotero.launchURL = this.patched.url;
    Zotero.launchFile = this.patched.file;
    this.patched = null;
  },
  confirmLeave(kind, go) {
    this.panel({
      title: this.t("deep.leaveTitle"),
      intro: this.t("deep.leaveText", { what: this.t("deep." + kind) }),
      actions: [
        { label: this.t("deep.keep"), primary: true },
        { label: this.t("deep.leaveGo"), fn: () => { this.later(go, 0); } },
      ],
    });
  },
  /** Confirmación (modal) al cerrar Zotero durante el modo nuclear. true = salir. */
  confirmQuit(win) {
    try {
      const ps = Services.prompt;
      const flags = ps.BUTTON_POS_0 * ps.BUTTON_TITLE_IS_STRING + ps.BUTTON_POS_1 * ps.BUTTON_TITLE_IS_STRING + ps.BUTTON_POS_0_DEFAULT;
      const idx = ps.confirmEx(win, this.t("deep.closeTitle"), this.t("deep.closeText", { t: this.fmt(this.endsAt - Date.now()) }),
        flags, this.t("deep.closeStay"), this.t("deep.closeLeave"), null, null, {});
      if (idx !== 1) return false;
    } catch (e) {
      return true;
    }
    this.closeConfirmedAt = Date.now();
    this.recordWork("abort");
    this.phase = "idle";
    this.running = false;
    this.endDeep();
    return true;
  },
  installQuitGuard() {
    const self = this;
    this.quitObserver = {
      observe(subject, topic) {
        if (topic !== "quit-application-requested" || !self.isNuclear()) return;
        if (Date.now() - self.closeConfirmedAt < 5000) return;
        if (!self.confirmQuit(self.mainWin())) {
          try {
            const C = self.comps();
            subject.QueryInterface(C.interfaces.nsISupportsPRBool).data = true;
          } catch (e) { /* */ }
        }
      },
    };
    try { Services.obs.addObserver(this.quitObserver, "quit-application-requested"); } catch (e) { /* */ }
  },
  onWindowClose(e, win) {
    if (!this.isNuclear()) return;
    if (!this.confirmQuit(win)) e.preventDefault();
  },
  checkAway(now) {
    const d = this.deep;
    if (!d || this.phase !== "work" || !this.running) return;
    if (!this.zoteroActive()) {
      if (!d.awaySince) d.awaySince = now;
      const grace = d.mode === "nuclear" ? 3000 : 10000;
      if (now - d.awaySince >= grace && now - d.lastNag >= 30000) {
        d.lastNag = now;
        if (!d.counted) { d.counted = true; d.count++; this.bump("d", 1); }
        this.app.sound.chime("alarm", this.mainWin());
        try { this.mainWin()?.getAttention?.(); } catch (e) { /* */ }
        const left = this.fmt(this.endsAt - now);
        this.systemNotify(this.t("app"), this.t(d.mode === "nuclear" ? "deep.awayNotifyNuclear" : "deep.awayNotifySuper", { t: left }));
      }
    } else if (d.awaySince) {
      const away = now - d.awaySince;
      d.awaySince = 0;
      d.lastNag = 0;
      if (d.counted) {
        d.counted = false;
        d.awayTotal += away;
        this.card({ kind: "warn", title: this.t("deep.backTitle"), text: this.t("deep.backText", { n: d.count, t: this.fmt(d.awayTotal) }), secs: 10 });
      }
    }
  },

  // ---------- Modo lectura ----------
  isZen() { return !!this.mainWin()?.document.documentElement.hasAttribute("nn-zen"); },
  setZen(on) {
    for (const w of this.windows()) {
      const r = w.document.documentElement;
      if (on) r.setAttribute("nn-zen", "true"); else r.removeAttribute("nn-zen");
    }
  },
  toggleZen() { this.autoZen = false; this.setZen(!this.isZen()); },

  // ---------- Respiración guiada ----------
  breathe(count = this.num("breath.count", 5), win = this.mainWin()) {
    if (!win) return;
    this.endBreath();
    const doc = win.document;
    doc.getElementById("nn-card")?.remove();
    const H = this.h(doc);
    const patKey = this.PATTERNS[this.pref("breath.pattern")] ? this.pref("breath.pattern") : "coherent";
    const steps = this.PATTERNS[patKey];
    const patName = this.t("pat." + patKey);
    const box = H("div");
    box.id = "nn-breath";
    const ring = H("div", "nn-b-ring"), circle = H("div", "nn-b-circle");
    const word = H("div", "nn-b-word", this.t("breathe.ready")), secs = H("div", "nn-b-secs", "");
    const info = H("div", "nn-b-info", this.t("breathe.info", { p: patName, n: count }));
    const hint = H("div", "nn-b-hint", this.t("breathe.hint"));
    circle.append(word, secs);
    ring.append(circle);
    box.append(ring, info, hint);
    doc.documentElement.appendChild(box);
    const state = { win, box, timeouts: [], intervals: [] };
    this.breath = state;
    const close = () => this.endBreath();
    box.addEventListener("click", close);
    state.onKey = (e) => { if (e.key === "Escape") close(); };
    win.addEventListener("keydown", state.onKey, true);

    let n = 0, s = 0, left = 0;
    const setScale = (phase, dur) => {
      circle.style.transitionDuration = `${dur}s`;
      if (phase === "in") circle.style.transform = "scale(1)";
      else if (phase === "out") circle.style.transform = "scale(0.42)";
      circle.dataset.phase = phase;
    };
    const step = () => {
      if (this.breath !== state) return;
      if (s >= steps.length) { s = 0; n++; }
      if (n >= count) {
        word.textContent = this.t("breathe.done");
        secs.textContent = "";
        info.textContent = this.t("breathe.doneInfo", { n: count });
        setScale("out", 2);
        this.app.sound.chime("soft", win);
        this.bump("b", 1);
        this.checkAchievements();
        state.timeouts.push(win.setTimeout(close, 3500));
        return;
      }
      const [phase, dur] = steps[s++];
      word.textContent = this.t("breathe." + phase);
      info.textContent = this.t("breathe.progress", { p: patName, i: n + 1, n: count });
      setScale(phase, dur);
      left = dur;
      secs.textContent = String(left);
      state.timeouts.push(win.setTimeout(step, dur * 1000));
    };
    state.intervals.push(win.setInterval(() => { if (left > 1) secs.textContent = String(--left); }, 1000));
    circle.style.transform = "scale(0.42)";
    state.timeouts.push(win.setTimeout(step, 1500));
  },
  endBreath() {
    const st = this.breath;
    if (!st) return;
    this.breath = null;
    for (const t of st.timeouts) st.win.clearTimeout(t);
    for (const t of st.intervals) st.win.clearInterval(t);
    st.win.removeEventListener("keydown", st.onKey, true);
    st.box.classList.add("nn-leaving");
    st.win.setTimeout(() => st.box.remove(), 500);
  },

  // ---------- Tarjetas (frases, pausas, avisos) ----------
  card({ kind = "info", title = "", text = "", source = "", secs = 12 }) {
    for (const win of this.windows()) {
      const doc = win.document;
      doc.getElementById("nn-card")?.remove();
      const H = this.h(doc);
      const card = H("div", `nn-card nn-card-${kind}`);
      card.id = "nn-card";
      if (title) card.append(H("div", "nn-card-title", title));
      card.append(H("div", kind === "quote" ? "nn-card-quote" : "nn-card-text", text));
      if (source) card.append(H("div", "nn-card-source", source));
      const bar = H("div", "nn-card-timer");
      bar.style.animationDuration = `${secs}s`;
      card.append(bar, H("div", "nn-card-close", "×"));
      const remove = () => { card.classList.add("nn-leaving"); win.setTimeout(() => card.remove(), 450); };
      card.addEventListener("click", remove);
      if (kind === "quote") {
        const again = H("div", "nn-card-again", this.t("quotes.another"));
        again.addEventListener("click", (e) => { e.stopPropagation(); this.showQuote(); });
        card.append(again);
      }
      doc.documentElement.appendChild(card);
      win.setTimeout(() => { if (card.isConnected) remove(); }, secs * 1000);
    }
  },
  showQuote() {
    const Q = typeof ZenteroQuotes !== "undefined" ? ZenteroQuotes : [];
    if (!Q.length) return;
    if (!this.quoteBag.length) this.quoteBag = [...Q.keys()].sort(() => Math.random() - 0.5);
    const q = Q[this.quoteBag.pop()];
    const en = ZenteroI18n.lang === "en";
    const text = en ? q[1] : q[0], author = en ? q[3] : q[2], source = en ? q[5] : q[4];
    this.lastQuote = Date.now();
    this.card({ kind: "quote", text: en ? `“${text}”` : `«${text}»`, source: `— ${author}, ${source}`, secs: Math.min(30, 9 + text.length / 12) });
  },
  eyesBreak() {
    this.lastEyes = Date.now();
    this.app.sound.chime("soft", this.mainWin());
    this.card({ kind: "eyes", title: this.t("eyes.title"), text: this.t("eyes.text"), secs: 20 });
  },

  // ---------- Filtro nocturno ----------
  nightActive() {
    const mode = this.pref("night.mode");
    if (mode === "always") return true;
    if (mode !== "auto") return false;
    const h = new Date().getHours(), from = this.num("night.from", 21), to = this.num("night.to", 7);
    return from > to ? h >= from || h < to : h >= from && h < to;
  },
  applyNight() {
    const on = this.nightActive(), level = this.pref("night.level") || "medium";
    for (const w of this.windows()) {
      const r = w.document.documentElement;
      if (on) r.setAttribute("nn-night", level);
      else r.removeAttribute("nn-night");
    }
  },

  // ---------- Temporizador de apagado del sonido ----------
  setSleep(mins) {
    this.sleepAt = mins > 0 ? Date.now() + mins * 60000 : 0;
    this.render();
  },

  // ---------- Bucle de 1 s ----------
  tick() {
    const now = Date.now();
    if (this.phase !== "idle" && this.running && now >= this.endsAt) this.finishPhase();
    const inBreak = this.phase === "short" || this.phase === "long";
    const deepWork = !!this.deep && this.phase === "work";
    if (this.pref("eyes.on") && !inBreak && !this.breath && now - this.lastEyes >= this.num("eyes.every", 20) * 60000) this.eyesBreak();
    if (this.pref("quotes.on") && !deepWork && !this.breath && now - this.lastQuote >= this.num("quotes.every", 30) * 60000) this.showQuote();
    if (this.sleepAt && now >= this.sleepAt) {
      this.sleepAt = 0;
      this.app.stopAll();
    }
    this.checkAway(now);
    this.sampleReading(now);
    if (now % 60000 < 1000 || !this.nightInit) { this.nightInit = true; this.applyNight(); }
    this.render();
  },

  // ---------- Indicador flotante ----------
  hudMode() {
    const m = this.pref("hud.mode");
    return ["full", "mini", "auto", "hidden"].includes(m) ? m : "full";
  },
  addHUD(win) {
    const doc = win.document;
    if (doc.getElementById("nn-hud")) return;
    const H = this.h(doc);
    const hud = H("div");
    hud.id = "nn-hud";
    const dot = H("span", "nn-hud-dot");
    const badge = H("span", "nn-hud-badge");
    const time = H("span", "nn-hud-time", "", this.t("hud.tipTime"));
    const label = H("span", "nn-hud-label");
    const goal = H("span", "nn-hud-goal", "", this.t("hud.tipGoal"));
    const btn = (t, title, fn, cls = "") => {
      const b = H("span", "nn-hud-btn " + cls, t, title);
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    const play = btn("▶", this.t("hud.tipPlay"), () => this.startPause(win), "nn-hud-play");
    const skip = btn("⏭", this.t("hud.tipSkip"), () => this.skip(win), "nn-hud-full");
    const stop = btn("■", this.t("hud.tipStop"), () => this.stopPomodoro(win), "nn-hud-full");
    const breathe = btn("◯", this.t("hud.tipBreathe"), () => this.breathe(undefined, win), "nn-hud-full");
    const quote = btn("❝", this.t("hud.tipQuote"), () => this.showQuote(), "nn-hud-full");
    const zen = btn("◫", this.t("hud.tipZen"), () => this.toggleZen(), "nn-hud-full");
    const stats = btn("▤", this.t("hud.tipStats"), () => this.showStats(win), "nn-hud-full");
    const bar = H("div", "nn-hud-bar"), fill = H("i");
    bar.append(fill);
    hud.append(dot, badge, time, label, goal, play, skip, stop, H("span", "nn-hud-sep nn-hud-full"), breathe, quote, zen, stats, bar);
    hud._nn = { dot, badge, time, label, goal, play, skip, stop, fill };
    const pos = (this.pref("hud.pos") || "").split(",").map(Number);
    if (pos.length === 2 && pos.every(Number.isFinite)) { hud.style.right = `${pos[0]}px`; hud.style.bottom = `${pos[1]}px`; }
    hud.addEventListener("dblclick", (e) => {
      if (e.target.classList.contains("nn-hud-btn")) return;
      this.setPref("hud.mode", this.hudMode() === "mini" ? "full" : "mini");
    });
    hud.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || e.target.classList.contains("nn-hud-btn")) return;
      const sx = e.clientX, sy = e.clientY;
      const cs = win.getComputedStyle(hud);
      const r0 = parseFloat(cs.right), b0 = parseFloat(cs.bottom);
      const move = (ev) => {
        const r = Math.max(0, Math.min(win.innerWidth - 60, r0 - (ev.clientX - sx)));
        const b = Math.max(0, Math.min(win.innerHeight - 30, b0 - (ev.clientY - sy)));
        hud.style.right = `${r}px`;
        hud.style.bottom = `${b}px`;
      };
      const up = () => {
        win.removeEventListener("mousemove", move, true);
        win.removeEventListener("mouseup", up, true);
        this.setPref("hud.pos", `${Math.round(parseFloat(hud.style.right) || 16)},${Math.round(parseFloat(hud.style.bottom) || 16)}`);
      };
      win.addEventListener("mousemove", move, true);
      win.addEventListener("mouseup", up, true);
      e.preventDefault();
    });
    const top = H("div");
    top.id = "nn-topbar";
    const night = H("div");
    night.id = "nn-night";
    doc.documentElement.append(hud, top, night);
    win.__nnClose = (e) => this.onWindowClose(e, win);
    win.addEventListener("close", win.__nnClose);
    this.applyNight();
    this.renderWindow(win);
  },
  /** Recrea el indicador (p. ej., tras cambiar de idioma) sin tocar el resto del estado. */
  rebuildHUD(win) {
    for (const id of ["nn-hud", "nn-topbar", "nn-night"]) win.document.getElementById(id)?.remove();
    if (win.__nnClose) { win.removeEventListener("close", win.__nnClose); delete win.__nnClose; }
    this.addHUD(win);
  },
  removeHUD(win) {
    for (const id of ["nn-hud", "nn-topbar", "nn-night", "nn-card", "nn-breath", "nn-panel"]) win.document.getElementById(id)?.remove();
    const r = win.document.documentElement;
    for (const a of ["nn-zen", "nn-night"]) r.removeAttribute(a);
    if (win.__nnClose) { win.removeEventListener("close", win.__nnClose); delete win.__nnClose; }
    if (this.breath?.win === win) this.breath = null;
  },
  render() { for (const w of this.windows()) this.renderWindow(w); },
  renderWindow(win) {
    const doc = win.document, hud = doc.getElementById("nn-hud");
    if (!hud || !hud._nn) return;
    const el = hud._nn;
    const mode = this.hudMode();
    const active = this.phase !== "idle" || !!this.waitingNext;
    hud.hidden = mode === "hidden" || (mode === "auto" && !active);
    hud.setAttribute("data-size", mode === "mini" || this.deep ? "mini" : "full");
    hud.setAttribute("data-phase", this.phase === "idle" ? (this.waitingNext ? "waiting" : "idle") : this.phase);
    hud.toggleAttribute("data-paused", this.phase !== "idle" && !this.running);
    if (this.deep) hud.setAttribute("data-deep", this.deep.mode); else hud.removeAttribute("data-deep");
    const left = this.phase === "idle" ? 0 : this.running ? this.endsAt - Date.now() : this.remaining;
    const total = this.phase === "idle" ? 1 : this.phaseDur || this.duration(this.phase);
    const t = this.today(), goal = this.num("pomo.goal", 8);
    el.badge.textContent = this.deep ? (this.deep.mode === "nuclear" ? "☢" : "◎") : "";
    el.time.textContent = this.phase === "idle" ? this.fmt(this.duration(this.waitingNext || "work")) : this.fmt(left);
    const names = { work: this.pref("intention") || this.t("hud.focus"), short: this.t("hud.break"), long: this.t("hud.longBreak") };
    el.label.textContent = this.phase === "idle"
      ? (this.waitingNext ? this.t(this.waitingNext === "work" ? "hud.readyWork" : "hud.readyBreak") : this.t("hud.pomodoro"))
      : names[this.phase] + (this.running ? "" : this.t("hud.paused"));
    el.label.title = el.label.textContent;
    el.goal.textContent = `${t.p}/${goal}`;
    const locked = this.isNuclear();
    el.play.textContent = this.phase !== "idle" && this.running ? "❚❚" : "▶";
    el.play.classList.toggle("nn-locked", locked);
    el.play.title = locked ? this.t("hud.tipLock") : this.t("hud.tipPlay");
    el.skip.hidden = el.stop.hidden = locked || (this.phase === "idle" && !this.waitingNext);
    const frac = this.phase === "idle" ? 0 : Math.min(1, Math.max(0, 1 - left / total));
    el.fill.style.width = `${(frac * 100).toFixed(2)}%`;
    const top = doc.getElementById("nn-topbar");
    if (top) {
      top.style.width = `${(frac * 100).toFixed(2)}%`;
      top.setAttribute("data-phase", this.phase);
    }
    el.dot.title = this.sleepAt ? this.t("hud.sleep", { t: this.fmt(this.sleepAt - Date.now()) }) : "";
  },

  // ---------- Mezclador de sonido (principal + 3 capas) ----------
  showMixer(win = this.mainWin()) {
    if (!win) return;
    const A = this.app, S = A.sound, doc = win.document, H = this.h(doc);
    const body = H("div", "nn-mixer");

    // Mezclas predefinidas
    const presets = H("div", "nn-chips");
    for (const [id] of A.MIX_PRESETS) {
      const chip = H("span", "nn-chip nn-chip-btn", this.t("mix." + id));
      chip.addEventListener("click", () => { A.applyMix(id, win); this.later(refresh, 80); });
      presets.append(chip);
    }
    const presetSec = H("div", "nn-sec");
    presetSec.append(H("div", "nn-sec-title", this.t("mixer.mixes")), presets);
    body.append(presetSec);

    // Filas: principal y capas
    const rows = H("div", "nn-mix-rows");
    const picker = H("div", "nn-mix-picker");
    picker.hidden = true;
    let pickFor = null;
    const slotKind = (slot) => (slot === "main" ? (S.current === "off" ? "off" : A.getPref("soundChoice")) : A.layerKind(slot.slice(1)));
    const choose = (k) => {
      if (pickFor === "main") {
        if (k !== "off" && A.getPref("soundChoice") !== k) A.setPref("soundChoice", k);
        A.playChoice(k, win);
      } else if (pickFor) {
        A.setPref(`mix.${pickFor}.kind`, k);
      }
      picker.hidden = true;
      pickFor = null;
      this.later(refresh, 80);
    };
    const chipRow = (items, current) => {
      const row = H("div", "nn-chips");
      for (const [k, label] of items) {
        const chip = H("span", "nn-chip nn-chip-btn" + (current === k ? " nn-on" : ""), label);
        chip.addEventListener("click", () => choose(k));
        row.append(chip);
      }
      return row;
    };
    const openPicker = (slot) => {
      if (pickFor === slot && !picker.hidden) { picker.hidden = true; pickFor = null; return; }
      pickFor = slot;
      const current = slotKind(slot);
      picker.replaceChildren(H("div", "nn-mix-group", slot === "main" ? this.t("mixer.main") : this.t("mixer.layer", { n: slot.slice(1) })));
      const first = slot === "main" ? [["off", this.t("sound.off")], ["theme", this.t("sound.themePlain")]] : [["off", this.t("layer.none")]];
      picker.append(chipRow(first, current));
      for (const [group, kinds] of S.GROUPS) {
        picker.append(H("div", "nn-mix-group", this.t("group." + group)));
        picker.append(chipRow(kinds.map((k) => [k, A.soundName(k)]), current));
      }
      picker.hidden = false;
    };
    const mkRow = (slot, label) => {
      const row = H("div", "nn-mix-row");
      const name = H("button", "nn-mix-name");
      name.addEventListener("click", () => openPicker(slot));
      const range = H("input", "nn-range");
      range.type = "range"; range.min = "0"; range.max = "100"; range.step = "5";
      const val = H("span", "nn-mix-val");
      range.addEventListener("input", () => {
        val.textContent = `${range.value} %`;
        A.setPref(slot === "main" ? "mix.main" : `mix.${slot}.vol`, String(range.value));
      });
      row.append(H("span", "nn-mix-label", label), name, range, val);
      row._nn = { name, range, val, slot };
      rows.append(row);
      return row;
    };
    const rowEls = [mkRow("main", this.t("mixer.main"))];
    for (let i = 1; i <= S.SLOTS; i++) rowEls.push(mkRow(`l${i}`, this.t("mixer.layer", { n: i })));
    const refresh = () => {
      const live = S.layers;
      for (const r of rowEls) {
        const { name, range, val, slot } = r._nn;
        let k, silent;
        if (slot === "main") {
          k = S.current;
          name.textContent = k === "off" ? this.t("sound.off") : A.shortSoundName(k);
          silent = k === "off";
        } else {
          const i = Number(slot.slice(1));
          k = A.layerKind(i);
          silent = live[i - 1]?.kind === "off";
          name.textContent = k === "off" ? this.t("layer.none") : A.shortSoundName(k) + (silent ? ` ${this.t("mixer.paused")}` : "");
        }
        name.title = (k === "off" ? "" : A.soundName(k) + " — ") + this.t("mixer.change");
        const v = Math.round(A.mixVol(slot) * 100);
        range.value = String(v);
        val.textContent = `${v} %`;
        r.classList.toggle("nn-off", k === "off" || silent);
      }
    };
    body.append(rows, picker);

    // Volumen general
    const seg = H("div", "nn-seg");
    for (const v of A.VOLUMES) {
      const b = H("button", "nn-seg-btn" + (A.getPref("volume") === v ? " nn-on" : ""), this.t("vol." + v));
      b.addEventListener("click", () => {
        A.setPref("volume", v);
        for (const x of seg.children) x.classList.toggle("nn-on", x === b);
      });
      seg.append(b);
    }
    const master = H("div", "nn-mix-master");
    master.append(H("span", "nn-mix-label", this.t("mixer.master")), seg);
    body.append(master);
    refresh();

    this.panel({
      win, wide: true, title: this.t("mixer.title"), intro: this.t("mixer.intro"), body, focusInput: false,
      actions: [
        { label: this.t("mixer.muteAll"), fn: () => { A.stopAll(); this.later(refresh, 80); return false; } },
        { label: this.t("mixer.playAll"), fn: () => { A.playChoice(A.getPref("soundChoice") || "theme", win); A.startLayers(win); this.later(refresh, 80); return false; } },
        { label: this.t("common.close"), primary: true },
      ],
    });
  },

  // ---------- Panel de estadísticas ----------
  showStats(win = this.mainWin()) {
    if (!win) return;
    const doc = win.document, H = this.h(doc);
    const stats = this.readJSON("stats", {});
    const goal = this.num("pomo.goal", 8);
    const today = this.today();
    const days = Object.values(stats);
    const totalP = days.reduce((a, d) => a + (d.p || 0), 0);
    const totalM = days.reduce((a, d) => a + (d.m || 0), 0);
    const totalN = days.reduce((a, d) => a + (d.n || 0), 0);
    const streak = this.streak(stats);
    const body = H("div", "nn-stats");

    // Tarjetas resumen
    const tiles = H("div", "nn-tiles");
    const tile = (big, small, ring) => {
      const t = H("div", "nn-tile");
      if (ring !== undefined) {
        const r = H("div", "nn-ring");
        r.style.setProperty("--p", `${Math.min(100, ring * 100).toFixed(1)}%`);
        r.append(H("span", "", big));
        t.append(r);
      } else {
        t.append(H("div", "nn-tile-big", big));
      }
      t.append(H("div", "nn-tile-small", small));
      return t;
    };
    tiles.append(
      tile(String(today.p), `${this.t("stats.today")} · ${this.t("stats.ofGoal", { g: goal })}`, today.p / goal),
      tile(String(Math.round(today.m)), this.t("stats.minutesToday")),
      tile(streak === 1 ? this.t("stats.streakDay") : this.t("stats.streakDays", { n: streak }), this.t("stats.streak")),
      tile(this.t("stats.hours", { n: Math.round(totalM / 6) / 10 }), `${this.t("stats.total")} · ${this.t("stats.totalSub", { n: totalP })}`),
    );
    body.append(tiles);
    body.append(H("div", "nn-stats-line", this.t("stats.focusLine", { d: today.d || 0, a: today.a || 0, n: totalN })));

    const sec = (title) => { const s = H("div", "nn-sec"); s.append(H("div", "nn-sec-title", title)); body.append(s); return s; };

    // Últimos 7 días
    const week = sec(this.t("stats.week"));
    const bars = H("div", "nn-bars");
    const dnames = this.t("days");
    const w7 = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); w7.push([d, stats[this.dayKey(d)] || { m: 0, p: 0 }]); }
    const maxM = Math.max(25, ...w7.map(([, s]) => s.m || 0));
    for (const [d, s] of w7) {
      const col = H("div", "nn-bar", "", `${s.p || 0} · ${this.fmtMinutes(s.m || 0)}`);
      const track = H("div", "nn-bar-track");
      const fill = H("i");
      fill.style.height = `${Math.round(((s.m || 0) / maxM) * 100)}%`;
      track.append(fill);
      col.append(H("b", "", s.p ? String(s.p) : "·"), track, H("span", "", `${dnames[d.getDay()]} ${d.getDate()}`));
      bars.append(col);
    }
    week.append(bars);

    // Mapa de calor de 12 semanas (columnas = semanas, filas = lunes a domingo)
    const heat = sec(this.t("stats.heatmap"));
    const grid = H("div", "nn-heat");
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - 7 * 11 - ((now.getDay() + 6) % 7));
    for (let i = 0; i < 7 * 12; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const future = d > now;
      const m = stats[this.dayKey(d)]?.m || 0;
      const lvl = future ? "x" : m === 0 ? 0 : m < 25 ? 1 : m < 60 ? 2 : m < 120 ? 3 : 4;
      grid.append(H("i", "nn-h" + lvl, "", future ? "" : `${this.dayKey(d)} · ${this.fmtMinutes(m)}`));
    }
    const legend = H("div", "nn-heat-legend");
    legend.append(H("span", "", this.t("stats.heatLess")));
    for (let l = 0; l <= 4; l++) legend.append(H("i", "nn-h" + l));
    legend.append(H("span", "", this.t("stats.heatMore")));
    heat.append(grid, legend);

    // Documentos más trabajados
    const docs = sec(this.t("stats.docs"));
    const reading = this.readJSON("reading", {});
    const top = Object.entries(reading).sort((a, b) => b[1].s - a[1].s).slice(0, 8);
    if (!this.pref("track.docs")) docs.append(H("div", "nn-muted", this.t("stats.docsOff")));
    else if (!top.length) docs.append(H("div", "nn-muted", this.t("stats.docsEmpty")));
    const maxS = top.length ? top[0][1].s : 1;
    for (const [key, r] of top) {
      const row = H("div", "nn-doc", "", this.t("stats.openItem"));
      const fill = H("i");
      fill.style.width = `${Math.max(3, Math.round((r.s / maxS) * 100))}%`;
      row.append(fill, H("span", "nn-doc-title", r.t), H("span", "nn-doc-time", this.fmtMinutes(r.s / 60)));
      row.addEventListener("click", () => this.openItem(key));
      docs.append(row);
    }

    // Logros
    const got = this.readJSON("achievements", {});
    const ach = sec(this.t("stats.achievements", { n: this.ACHIEVEMENTS.filter((k) => got[k]).length, t: this.ACHIEVEMENTS.length }));
    const chips = H("div", "nn-chips");
    for (const id of this.ACHIEVEMENTS) chips.append(H("span", "nn-chip" + (got[id] ? " nn-on" : ""), (got[id] ? "★ " : "☆ ") + this.t("ach." + id), got[id] || ""));
    ach.append(chips);

    // Últimos objetivos
    const goals = [...new Set(this.readJSON("log", []).filter((x) => x.i).map((x) => x.i).reverse())].slice(0, 5);
    if (goals.length) {
      const g = sec(this.t("stats.goals"));
      for (const x of goals) g.append(H("div", "nn-goal", "· " + x));
    }

    this.panel({
      win, wide: true, title: this.t("stats.title"), body,
      actions: [
        { label: this.t("stats.copyLog"), fn: () => { this.copyLog(); return false; } },
        { label: this.t("stats.copyDocs"), fn: () => { this.copyDocs(); return false; } },
        { label: this.t("stats.reset"), danger: true, fn: () => { this.later(() => this.resetStats(win), 0); } },
        { label: this.t("common.close"), primary: true },
      ],
    });
  },
  copyCSV(lines) {
    Zotero.Utilities.Internal.copyTextToClipboard(lines.join("\n"));
    this.card({ kind: "info", title: this.t("stats.copied"), text: this.t("stats.copiedText", { n: lines.length - 1 }), secs: 6 });
  },
  csvQ(s) { return `"${String(s).replace(/"/g, '""')}"`; },
  copyLog() {
    const rows = this.readJSON("log", []).map((x) => {
      const d = new Date(x.d);
      return [this.dayKey(d), d.toTimeString().slice(0, 5), x.m, x.c ? this.t("csv.yes") : this.t("csv.no"), x.x || "", this.csvQ(x.i || "")].join(",");
    });
    this.copyCSV([this.t("csv.log"), ...rows]);
  },
  copyDocs() {
    const r = this.readJSON("reading", {});
    const rows = Object.entries(r).sort((a, b) => b[1].s - a[1].s)
      .map(([k, v]) => [k, this.csvQ(v.t || ""), Math.round((v.s / 60) * 10) / 10, v.l || ""].join(","));
    this.copyCSV([this.t("csv.docs"), ...rows]);
  },
  resetStats(win = this.mainWin()) {
    this.panel({
      win, title: this.t("stats.reset").replace("…", ""), intro: this.t("stats.resetConfirm"),
      actions: [
        { label: this.t("common.cancel"), primary: true },
        {
          label: this.t("stats.resetYes"), danger: true,
          fn: () => { for (const [k, v] of [["stats", "{}"], ["log", "[]"], ["reading", "{}"], ["achievements", "{}"]]) this.setPref(k, v); this.render(); },
        },
      ],
    });
  },
};
