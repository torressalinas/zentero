// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Zentero! by torressalinas — lógica principal: 10 temas, efectos, sonido ambiente,
   música generativa y herramientas de concentración. Interfaz en español o inglés
   según el idioma de Zotero (o el elegido en Ajustes). */
/* global Zotero, Services, ZenteroI18n */

Temas = {
  rootURI: null,
  version: "",
  sound: null,
  focus: null,
  paneID: null,
  PREF: "extensions.temas.",
  // [id, sonido del tema, modo óptimo de Zotero]; los nombres salen de i18n («theme.<id>»)
  THEMES: [
    ["neon", "berlin", "dark"],
    ["amber", "synth", "dark"],
    ["foundation", "cosmic", "dark"],
    ["focus", "brown", "dark"],
    ["ocean", "sea", "dark"],
    ["glacier", "wind", "light"],
    ["minimal", "pink", "light"],
    ["bauhaus", "ambient", "light"],
    ["mindful", "garden", "light"],
    ["library", "rain", "light"],
  ],
  // Preferencia de apariencia de Zotero 7–11: 0 oscuro, 1 claro, 2 automático
  APPEARANCE_PREF: "browser.theme.toolbar-theme",
  VOLUMES: ["low", "medium", "high"],
  BREAK_SWITCH: ["sea", "rain", "wind", "garden", "bowls", "ambient", "gymno"],
  LAYER_STEPS: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  // Mezclas predefinidas: [id, sonido principal, [[capa, volumen %] ×3]]
  MIX_PRESETS: [
    ["library", "gymno", [["rain", 40], ["city", 15], ["off", 20]]],
    ["garden", "garden", [["bamboo", 30], ["bowls", 20], ["off", 20]]],
    ["neon", "synth", [["rain", 40], ["city", 15], ["off", 20]]],
    ["cosmos", "berlin", [["dark", 30], ["wind", 15], ["off", 20]]],
    ["cafe", "smooth", [["rain", 25], ["city", 10], ["off", 20]]],
    ["deep", "brown", [["loops", 35], ["sea", 20], ["off", 20]]],
    ["shore", "sea", [["wind", 25], ["bowls", 15], ["off", 20]]],
  ],
  ELEMENT_IDS: ["nn-stylesheet", "nn-focus-css", "nn-fx", "nn-tools-sep", "nn-tools-menu", "nn-keyset"],
  observers: [],

  t(key, vars) { return ZenteroI18n.t(key, vars); },

  init({ rootURI, version, sound, focus }) {
    this.rootURI = rootURI;
    this.version = version || String(Date.now());
    this.sound = sound;
    this.focus = focus;
    ZenteroI18n.setLang();
    this.sound.setVolume(this.getPref("volume") || "medium");
    this.migrateMix();
    this.sound.setMainLevel(this.mixVol("main"));
    for (let i = 1; i <= this.sound.SLOTS; i++) this.sound.setLayerVolume(i - 1, this.mixVol(`l${i}`));
    focus.init(this);
    const watch = (name, fn) => this.observers.push(Zotero.Prefs.registerObserver(this.PREF + name, fn, true));
    this.syncAppearance();
    watch("theme", () => {
      this.syncAppearance();
      this.applyToAllWindows(true);
      // Si suena «el sonido del tema», cambia con él
      if (this.sound.current !== "off" && this.getPref("soundChoice") === "theme") this.playChoice("theme");
    });
    watch("effects", () => this.applyToAllWindows(false));
    watch("syncAppearance", () => this.syncAppearance());
    watch("volume", () => this.sound.setVolume(this.getPref("volume")));
    watch("mix.main", () => this.sound.setMainLevel(this.mixVol("main")));
    for (let i = 1; i <= this.sound.SLOTS; i++) {
      watch(`mix.l${i}.vol`, () => this.sound.setLayerVolume(i - 1, this.mixVol(`l${i}`)));
      watch(`mix.l${i}.kind`, () => this.applyLayer(i));
    }
    for (const n of ["night.mode", "night.level", "night.from", "night.to"]) watch(n, () => this.focus.applyNight());
    for (const n of ["pomo.goal", "pomo.work", "pomo.short", "pomo.long", "hud.mode", "intention"]) watch(n, () => this.focus.render());
    watch("deep.guard", () => {
      if (!this.getPref("deep.guard")) this.focus.removeLeaveGuard();
      else if (this.focus.deep) this.focus.installLeaveGuard();
    });
    watch("soundChoice", () => {
      if (this.sound.current !== "off") this.playChoice(this.getPref("soundChoice"));
    });
    watch("lang", () => this.refreshLanguage());

    if (this.getPref("soundOnStartup") && this.getPref("soundWasPlaying")) {
      const win = Zotero.getMainWindow();
      if (win) win.setTimeout(() => {
        this.playChoice(this.getPref("soundChoice"));
        this.startLayers(win);
      }, 1500);
    }
  },

  /** Cambio de idioma en caliente: reconstruye menús e indicador. */
  refreshLanguage() {
    ZenteroI18n.setLang();
    for (const win of this.mainWindows()) {
      const doc = win.document;
      for (const id of ["nn-tools-sep", "nn-tools-menu"]) doc.getElementById(id)?.remove();
      this.buildMenu(win);
      this.focus.rebuildHUD(win);
    }
  },

  // ---------- Apariencia clara/oscura de Zotero ----------
  themeMode(theme = this.theme) {
    return (this.THEMES.find((t) => t[0] === theme) || this.THEMES[0])[2];
  },
  themeName(id) { return this.t("theme." + id); },
  themeLabel(id) {
    return `${this.themeName(id)}  ·  ${this.t("mode." + this.themeMode(id))}`;
  },
  /** Ajusta Zotero al modo óptimo del tema; guarda el valor original para restaurarlo. */
  syncAppearance() {
    try {
      if (!this.getPref("syncAppearance") || this.theme === "off") return this.restoreAppearance();
      const AP = this.APPEARANCE_PREF;
      if (this.getPref("originalAppearance") < 0) {
        this.setPref("originalAppearance", Services.prefs.getIntPref(AP, 2));
      }
      const want = this.themeMode() === "light" ? 1 : 0;
      if (Services.prefs.getIntPref(AP, 2) !== want) Services.prefs.setIntPref(AP, want);
    } catch (e) {
      Zotero.logError(e);
    }
  },
  restoreAppearance() {
    try {
      const saved = this.getPref("originalAppearance");
      if (typeof saved === "number" && saved >= 0) {
        Services.prefs.setIntPref(this.APPEARANCE_PREF, saved);
        this.setPref("originalAppearance", -1);
      }
    } catch (e) {
      Zotero.logError(e);
    }
  },

  destroy() {
    for (const sym of this.observers) Zotero.Prefs.unregisterObserver(sym);
    this.observers = [];
    try { this.focus.destroy(); } catch (e) { Zotero.logError(e); }
    try { this.sound.destroy(); } catch (e) { Zotero.logError(e); }
  },

  getPref(name) {
    return Zotero.Prefs.get(this.PREF + name, true);
  },
  setPref(name, value) {
    Zotero.Prefs.set(this.PREF + name, value, true);
  },
  get ids() {
    return this.THEMES.map((t) => t[0]);
  },
  get theme() {
    const v = this.getPref("theme");
    return v === "off" || this.ids.includes(v) ? v : "neon";
  },
  themeSound(theme = this.theme) {
    return (this.THEMES.find((t) => t[0] === theme) || this.THEMES[0])[1];
  },

  // ---------- Sonido ----------
  soundName(kind) { return this.t("sound." + kind); },
  /** Nombre sin la aclaración final entre paréntesis, para menús y etiquetas compactas. */
  shortSoundName(kind) { return this.soundName(kind).replace(/\s*\([^()]*\)\s*$/, ""); },
  resolveSound(choice) {
    return choice === "theme" ? this.themeSound(this.theme === "off" ? "neon" : this.theme) : choice;
  },

  playChoice(choice, win = Zotero.getMainWindow()) {
    if (!win) return;
    // Una elección manual anula el sonido que había que recuperar tras la pausa
    if (this.focus) this.focus.savedSound = null;
    if (!choice || choice === "off") {
      this.sound.stop();
      this.setPref("soundWasPlaying", false);
      return;
    }
    try {
      const kind = this.resolveSound(choice);
      if (kind === this.sound.current) return; // ya suena: sin cortes
      this.sound.play(kind, win);
      this.setPref("soundWasPlaying", true);
    } catch (e) {
      Zotero.logError(e);
    }
  },

  toggleSound(win = Zotero.getMainWindow()) {
    if (this.sound.current !== "off" || this.sound.anyLayer) {
      this.stopAll();
    } else {
      this.playChoice(this.getPref("soundChoice") || "theme", win);
      this.startLayers(win);
    }
  },
  stopAll() {
    this.playChoice("off");
    this.sound.stopLayers();
  },

  // ---------- Mezclador: sonido principal + 3 capas con volumen propio ----------
  /** Volumen 0–1 de «main» o de la capa «l1»…«l3». */
  mixVol(slot) {
    const raw = parseFloat(this.getPref(slot === "main" ? "mix.main" : `mix.${slot}.vol`));
    if (!Number.isFinite(raw)) return slot === "main" ? 1 : 0.3;
    return Math.max(0, Math.min(100, raw)) / 100;
  },
  layerKind(i) {
    const k = this.getPref(`mix.l${i}.kind`);
    return this.sound.KINDS.includes(k) ? k : "off";
  },
  applyLayer(i, win = Zotero.getMainWindow()) {
    if (!win) return;
    const k = this.layerKind(i);
    this.sound.setLayerSlot(i - 1, k, win);
    if (k !== "off") this.setPref("soundWasPlaying", true);
  },
  startLayers(win = Zotero.getMainWindow()) {
    for (let i = 1; i <= this.sound.SLOTS; i++) if (this.layerKind(i) !== "off") this.applyLayer(i, win);
  },
  applyMix(id, win = Zotero.getMainWindow()) {
    const preset = this.MIX_PRESETS.find((x) => x[0] === id);
    if (!preset || !win) return;
    const [, main, ls] = preset;
    ls.forEach(([k, v], j) => {
      this.setPref(`mix.l${j + 1}.vol`, String(v));
      if (this.layerKind(j + 1) === k) this.applyLayer(j + 1, win); // ya configurada: asegura que suene
      else this.setPref(`mix.l${j + 1}.kind`, k);                  // el observador la aplica
    });
    if (this.getPref("soundChoice") !== main) this.setPref("soundChoice", main);
    this.playChoice(main, win);
  },
  /** Migra la capa única de versiones anteriores a la capa 1. */
  migrateMix() {
    try {
      if (Services.prefs.prefHasUserValue(this.PREF + "mix.l1.kind")) return;
      const old = this.getPref("layer");
      if (old && old !== "off") {
        this.setPref("mix.l1.vol", String({ low: 20, medium: 40, high: 70 }[this.getPref("layerVolume")] || 40));
        this.setPref("mix.l1.kind", old);
      }
    } catch (e) {
      Zotero.logError(e);
    }
  },

  // ---------- Ventanas ----------
  mainWindows() {
    return Zotero.getMainWindows().filter((w) => w.ZoteroPane);
  },
  addToAllWindows() {
    for (const win of this.mainWindows()) this.addToWindow(win);
  },
  removeFromAllWindows() {
    for (const win of this.mainWindows()) this.removeFromWindow(win);
  },

  addToWindow(win) {
    const doc = win.document;
    if (doc.getElementById("nn-stylesheet")) return;

    // «?v=» evita que Zotero reutilice una hoja de estilos de una versión anterior en caché
    for (const [id, file] of [["nn-stylesheet", "theme.css"], ["nn-focus-css", "focus.css"]]) {
      const link = doc.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href = `${this.rootURI}content/${file}?v=${encodeURIComponent(this.version)}`;
      doc.documentElement.appendChild(link);
    }

    const fx = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
    fx.id = "nn-fx";
    fx.setAttribute("aria-hidden", "true");
    doc.documentElement.appendChild(fx);

    // ---- Atajos ----
    const keyset = doc.createXULElement("keyset");
    keyset.id = "nn-keyset";
    for (const [id, key, fn] of [
      ["nn-key-theme", "N", () => this.cycleTheme()],
      ["nn-key-sound", "M", () => this.toggleSound(win)],
      ["nn-key-pomo", "P", () => this.focus.startPause(win)],
      ["nn-key-zen", "L", () => this.focus.toggleZen()],
      ["nn-key-breath", "R", () => this.focus.breathe(undefined, win)],
      ["nn-key-quote", "F", () => this.focus.showQuote()],
    ]) {
      const k = doc.createXULElement("key");
      k.id = id;
      k.setAttribute("key", key);
      k.setAttribute("modifiers", "accel,alt");
      k.addEventListener("command", fn);
      keyset.appendChild(k);
    }
    doc.documentElement.appendChild(keyset);

    this.buildMenu(win);
    this.focus.addHUD(win);
    this.applyToWindow(win, false);
  },

  /** Herramientas → Zentero! (se reconstruye al cambiar de idioma). */
  buildMenu(win) {
    const doc = win.document;
    const toolsPopup = doc.getElementById("menu_ToolsPopup");
    if (!toolsPopup) return;
    const t = (k, v) => this.t(k, v);
    const F = this.focus;
    const X = (tag, attrs = {}) => {
      const n = doc.createXULElement(tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const syncers = [];
    // Los diálogos se abren tras cerrar el menú (evita menús «fantasma» en Windows)
    const deferred = (fn) => () => win.setTimeout(fn, 0);
    const item = (popup, label, fn, attrs = {}) => {
      const mi = X("menuitem", { label, ...attrs });
      mi.addEventListener("command", fn);
      popup.appendChild(mi);
      return mi;
    };
    const check = (popup, label, isOn, fn, attrs = {}) => {
      const mi = item(popup, label, fn, { type: "checkbox", ...attrs });
      syncers.push(() => mi.setAttribute("checked", String(!!isOn())));
      return mi;
    };
    const prefCheck = (popup, label, name, after) =>
      check(popup, label, () => this.getPref(name), () => { this.setPref(name, !this.getPref(name)); after?.(); });
    const radio = (popup, group, label, isOn, fn) => {
      const mi = item(popup, label, fn, { type: "radio", name: group });
      syncers.push(() => mi.setAttribute("checked", String(!!isOn())));
      return mi;
    };
    const sub = (popup, label) => {
      const m = X("menu", { label });
      const p = X("menupopup");
      m.appendChild(p);
      popup.appendChild(m);
      return [m, p];
    };
    const sep = (popup) => popup.appendChild(X("menuseparator"));
    const header = (popup, label) => popup.appendChild(X("menuitem", { label, disabled: "true" }));
    const prefRadio = (popup, group, name, value, label) =>
      radio(popup, group, label, () => String(this.getPref(name)) === String(value), () => this.setPref(name, value));

    const toolsSep = X("menuseparator", { id: "nn-tools-sep" });
    const menu = X("menu", { id: "nn-tools-menu", label: t("app") });
    const root = X("menupopup");
    menu.appendChild(root);

    // ---- Tema ----
    const [themeMenu, themes] = sub(root, t("menu.theme"));
    header(themes, t("theme.darkHeader"));
    let prevMode = "dark";
    for (const [id, , mode] of this.THEMES) {
      if (mode !== prevMode) { sep(themes); header(themes, t("theme.lightHeader")); prevMode = mode; }
      prefRadio(themes, "nn-theme", "theme", id, this.themeLabel(id)).setAttribute("data-nn-theme", id);
    }
    sep(themes);
    prefRadio(themes, "nn-theme", "theme", "off", t("theme.off"));
    sep(themes);
    prefCheck(themes, t("theme.effects"), "effects");
    prefCheck(themes, t("theme.sync"), "syncAppearance");
    syncers.push(() => themeMenu.setAttribute("label",
      t("menu.themeCurrent", { name: this.theme === "off" ? t("menu.themeOffShort") : this.themeName(this.theme) })));

    // ---- Sonido ambiente ----
    const [soundMenu, sounds] = sub(root, t("menu.sound"));
    const playing = () => this.sound.current !== "off";
    const soundRadio = (value, label) => radio(sounds, "nn-sound", label,
      () => (playing() ? this.getPref("soundChoice") === value : value === "off"),
      () => {
        const changed = value !== "off" && this.getPref("soundChoice") !== value;
        const wasPlaying = playing();
        if (changed) this.setPref("soundChoice", value); // el observador cambia el sonido si ya suena
        if (!(changed && wasPlaying)) this.playChoice(value, win);
      });
    soundRadio("off", t("sound.off"));
    const themeItem = soundRadio("theme", t("sound.themePlain"));
    syncers.push(() => themeItem.setAttribute("label", t("sound.theme", { name: this.shortSoundName(this.resolveSound("theme")) })));
    for (const [group, kinds] of this.sound.GROUPS) {
      sep(sounds);
      header(sounds, t("group." + group));
      for (const k of kinds) soundRadio(k, this.soundName(k));
    }
    sep(sounds);
    // Capas: cada una con cualquier sonido y su propio volumen
    const [, layersMenu] = sub(sounds, t("menu.layers"));
    for (let i = 1; i <= this.sound.SLOTS; i++) {
      const [slotMenu, slot] = sub(layersMenu, t("layer.slotOff", { n: i }));
      const setK = (k) => this.setPref(`mix.l${i}.kind`, k); // el observador la aplica
      radio(slot, `nn-l${i}`, t("layer.none"), () => this.layerKind(i) === "off", () => setK("off"));
      for (const [group, kinds] of this.sound.GROUPS) {
        const [, gp] = sub(slot, t("group." + group));
        for (const k of kinds) radio(gp, `nn-l${i}`, this.soundName(k), () => this.layerKind(i) === k, () => setK(k));
      }
      sep(slot);
      const [, vp] = sub(slot, t("layer.volume"));
      const steps = this.LAYER_STEPS.map((v) => [v, prefRadio(vp, `nn-l${i}v`, `mix.l${i}.vol`, String(v), t("layer.pct", { v }))]);
      // Valor intermedio (p. ej. 35 % de una mezcla o del mezclador): se muestra en su sitio, marcado
      const curVol = () => Math.round(this.mixVol(`l${i}`) * 100);
      const odd = radio(vp, `nn-l${i}v`, "", () => !this.LAYER_STEPS.includes(curVol()), () => {});
      syncers.push(() => {
        const cur = curVol();
        odd.hidden = this.LAYER_STEPS.includes(cur);
        if (odd.hidden) return;
        odd.setAttribute("label", t("layer.pct", { v: cur }));
        vp.insertBefore(odd, steps.find(([v]) => v > cur)?.[1] || null);
      });
      syncers.push(() => {
        const k = this.layerKind(i);
        slotMenu.setAttribute("label", k === "off" ? t("layer.slotOff", { n: i })
          : t("layer.slotVol", { n: i, name: this.shortSoundName(k), v: Math.round(this.mixVol(`l${i}`) * 100) }));
      });
    }
    const [, mixes] = sub(sounds, t("menu.mixes"));
    for (const [id] of this.MIX_PRESETS) item(mixes, t("mix." + id), () => this.applyMix(id, win));
    item(sounds, t("menu.mixer"), deferred(() => F.showMixer(win)));
    sep(sounds);
    const [, vols] = sub(sounds, t("menu.masterVolume"));
    for (const v of this.VOLUMES) prefRadio(vols, "nn-volume", "volume", v, t("vol." + v));
    const [sleepMenu, sleeps] = sub(sounds, t("menu.sleep"));
    for (const m of [0, 15, 30, 45, 60, 90, 120]) {
      radio(sleeps, "nn-sleep", m ? t("sleep.min", { n: m }) : t("sleep.never"), () => (m ? false : !F.sleepAt), () => F.setSleep(m));
    }
    syncers.push(() => sleepMenu.setAttribute("label", F.sleepAt ? t("menu.sleepLeft", { t: F.fmt(F.sleepAt - Date.now()) }) : t("menu.sleep")));
    syncers.push(() => {
      const on = [this.sound.current, ...this.sound.layers.map((l) => l.kind)].filter((k) => k !== "off");
      soundMenu.setAttribute("label", on.length
        ? t("menu.soundPlaying", { name: this.shortSoundName(on[0]) + (on.length > 1 ? ` +${on.length - 1}` : "") })
        : t("menu.sound"));
    });

    sep(root);

    // ---- Pomodoro ----
    const [pomoMenu, pomo] = sub(root, t("menu.pomo"));
    const startItem = item(pomo, t("pomo.start"), () => F.startPause(win), { key: "nn-key-pomo" });
    syncers.push(() => {
      const label = F.phase === "idle"
        ? t(F.waitingNext === "short" || F.waitingNext === "long" ? "pomo.startBreak" : "pomo.start")
        : t(F.running ? "pomo.pause" : "pomo.resume");
      startItem.setAttribute("label", F.isNuclear() ? t("pomo.locked", { label }) : label);
    });
    const skipItem = item(pomo, t("pomo.skip"), () => F.skip(win));
    const stopItem = item(pomo, t("pomo.stop"), () => F.stopPomodoro(win));
    syncers.push(() => {
      const locked = F.isNuclear();
      skipItem.setAttribute("disabled", String(locked || F.phase === "idle"));
      stopItem.setAttribute("disabled", String(locked || (F.phase === "idle" && !F.waitingNext)));
    });
    item(pomo, t("pomo.objective"), deferred(() => F.changeIntention(win)));
    sep(pomo);
    const [, durs] = sub(pomo, t("pomo.duration"));
    for (const [w, sh, lo] of [[25, 5, 15], [50, 10, 20], [45, 15, 30], [90, 20, 30], [15, 3, 10]]) {
      radio(durs, "nn-durs", t("pomo.durationItem", { w, s: sh, l: lo }),
        () => this.getPref("pomo.work") === String(w) && this.getPref("pomo.short") === String(sh),
        () => { this.setPref("pomo.work", String(w)); this.setPref("pomo.short", String(sh)); this.setPref("pomo.long", String(lo)); });
    }
    const [, goals] = sub(pomo, t("pomo.goal"));
    for (const g of [2, 4, 6, 8, 10, 12, 16]) prefRadio(goals, "nn-goal", "pomo.goal", String(g), t("pomo.goalItem", { n: g }));
    const [, brk] = sub(pomo, t("menu.breakSound"));
    for (const v of ["duck", "keep", "silence"]) prefRadio(brk, "nn-brk", "pomo.breakSound", v, t("break." + v));
    sep(brk);
    for (const k of this.BREAK_SWITCH) prefRadio(brk, "nn-brk", "pomo.breakSound", k, t("break.switch", { name: this.shortSoundName(k) }));
    const [, hudm] = sub(pomo, t("menu.hud"));
    for (const v of ["full", "mini", "auto", "hidden"]) prefRadio(hudm, "nn-hud", "hud.mode", v, t("hud." + v));
    sep(hudm);
    prefCheck(hudm, t("notify.system"), "notify.system");
    sep(pomo);
    prefCheck(pomo, t("pomo.autoBreak"), "pomo.autoBreak");
    prefCheck(pomo, t("pomo.autoWork"), "pomo.autoWork");
    prefCheck(pomo, t("pomo.askGoal"), "pomo.intention");
    prefCheck(pomo, t("pomo.zen"), "pomo.zen");
    prefCheck(pomo, t("pomo.chime"), "pomo.chime");
    syncers.push(() => pomoMenu.setAttribute("label",
      F.phase === "idle" ? t("menu.pomo") : t("menu.pomoTime", { t: F.fmt(F.running ? F.endsAt - Date.now() : F.remaining) })));

    // ---- Enfoque profundo ----
    const [deepMenu, deep] = sub(root, t("menu.deep"));
    const superItem = item(deep, t("deep.superItem"), deferred(() => {
      if (F.deep?.mode === "super") F.exitSuper();
      else F.startDeep("super", win);
    }));
    const nuclearItem = item(deep, t("deep.nuclearItem"), deferred(() => {
      if (F.isNuclear()) F.showNuclearLock(win);
      else F.startDeep("nuclear", win);
    }));
    sep(deep);
    prefCheck(deep, t("deep.fullscreen"), "deep.fullscreen");
    prefCheck(deep, t("deep.guard"), "deep.guard");
    syncers.push(() => {
      const mode = F.deep?.mode;
      superItem.setAttribute("label", mode === "super" ? t("deep.exitSuper") : t("deep.superItem"));
      superItem.setAttribute("disabled", String(mode === "nuclear"));
      nuclearItem.setAttribute("label", F.isNuclear() ? t("deep.nuclearActive", { t: F.fmt(F.endsAt - Date.now()) }) : t("deep.nuclearItem"));
      nuclearItem.setAttribute("disabled", String(mode === "super"));
      deepMenu.setAttribute("label", t("menu.deep") + (mode === "nuclear" ? " ☢" : mode === "super" ? " ◎" : ""));
    });

    check(root, t("menu.zen"), () => F.isZen(), () => F.toggleZen(), { key: "nn-key-zen" });

    // ---- Respira ----
    const [, br] = sub(root, t("menu.breathe"));
    for (const n of F.BREATH_COUNTS) {
      item(br, t("breathe.count", { n }), deferred(() => { this.setPref("breath.count", String(n)); F.breathe(n, win); }));
    }
    sep(br);
    for (const k of Object.keys(F.PATTERNS)) prefRadio(br, "nn-pattern", "breath.pattern", k, t("breathe.pattern", { name: t("pat." + k) }));

    // ---- Frases ----
    const [, qm] = sub(root, t("menu.quotes"));
    item(qm, t("quotes.now"), () => F.showQuote(), { key: "nn-key-quote" });
    prefCheck(qm, t("quotes.periodic"), "quotes.on", () => { F.lastQuote = Date.now(); });
    sep(qm);
    for (const m of [5, 10, 15, 20, 30, 45, 60, 90]) prefRadio(qm, "nn-qevery", "quotes.every", String(m), t("quotes.every", { n: m }));
    sep(qm);
    prefCheck(qm, t("quotes.inBreaks"), "quotes.inBreaks");

    // ---- Descanso visual y luz ----
    const [, eye] = sub(root, t("menu.eyes"));
    prefCheck(eye, t("eyes.on"), "eyes.on", () => { F.lastEyes = Date.now(); });
    for (const m of [20, 30, 45, 60]) prefRadio(eye, "nn-eyes", "eyes.every", String(m), t("eyes.every", { n: m }));
    sep(eye);
    header(eye, t("night.header"));
    prefRadio(eye, "nn-night", "night.mode", "off", t("night.off"));
    const autoItem = prefRadio(eye, "nn-night", "night.mode", "auto", t("night.autoShort"));
    syncers.push(() => autoItem.setAttribute("label", t("night.auto", { from: this.getPref("night.from"), to: this.getPref("night.to") })));
    prefRadio(eye, "nn-night", "night.mode", "always", t("night.always"));
    sep(eye);
    for (const v of this.VOLUMES) prefRadio(eye, "nn-nlevel", "night.level", v, t("night.level", { v: t("level." + v) }));

    sep(root);
    item(root, t("menu.stats"), deferred(() => F.showStats(win)));
    item(root, t("menu.settings"), deferred(() => Zotero.Utilities.Internal.openPreferences(this.paneID)));

    // Sincroniza etiquetas y marcas al abrir el menú o cualquiera de sus submenús
    root.addEventListener("popupshowing", () => {
      for (const f of syncers) { try { f(); } catch (err) { Zotero.logError(err); } }
    }, true);
    toolsPopup.append(toolsSep, menu);
  },

  removeFromWindow(win) {
    const doc = win.document;
    this.focus?.removeHUD(win);
    for (const id of this.ELEMENT_IDS) doc.getElementById(id)?.remove();
    const root = doc.documentElement;
    for (const a of ["nn-variant", "nn-effects", "nn-switch"]) root.removeAttribute(a);
  },

  applyToAllWindows(animate) {
    for (const win of this.mainWindows()) this.applyToWindow(win, animate);
  },

  applyToWindow(win, animate) {
    const root = win.document.documentElement;
    const v = this.theme;
    if (v === "off") {
      root.removeAttribute("nn-variant");
      root.removeAttribute("nn-effects");
      return;
    }
    root.setAttribute("nn-variant", v);
    if (this.getPref("effects")) root.setAttribute("nn-effects", "true");
    else root.removeAttribute("nn-effects");
    if (animate) {
      root.setAttribute("nn-switch", "true");
      win.setTimeout(() => root.removeAttribute("nn-switch"), 600);
    }
  },

  cycleTheme() {
    const list = [...this.ids, "off"];
    const i = list.indexOf(this.theme);
    this.setPref("theme", list[(i + 1) % list.length]);
  },
};
