// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Genera content/preferences.xhtml (panel de Ajustes de Zentero!).
   Cada texto lleva data-i18n con su clave; content/prefs-pane.js lo traduce al cargar
   (español o inglés). El texto por defecto escrito en el archivo es el español.
   Uso: node tools/gen-prefs.js */
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const load = (file, name) => new Function("Zotero", "Services", fs.readFileSync(path.join(root, file), "utf8").replace('"use strict";', "") + `;return ${name};`)({ locale: "es-ES", Prefs: { get: () => "es" } }, {});
const I = load("content/i18n.js", "ZenteroI18n");
I.setLang("es");
const S = load("content/sound.js", "ZenteroSound");
const t = (k, a) => I.t(k, a);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const P = "extensions.temas.";

// data-i18n: «clave» o «clave1|clave2» (unidas con «  ·  »); args opcionales
const L = (keys, args) => {
  const text = keys.split("|").map((k) => t(k, args)).join("  ·  ");
  return { text, attrs: `data-i18n="${keys}"${args ? ` data-i18n-args="${esc(JSON.stringify(args))}"` : ""}` };
};
const item = (value, keys, args) => { const l = L(keys, args); return `<menuitem value="${value}" label="${esc(l.text)}" ${l.attrs}/>`; };
const raw = (value, label) => `<menuitem value="${value}" label="${esc(label)}"/>`;
const SEP = "<menuseparator/>";
const menulist = (id, pref, labelKey, items) => {
  const l = L(labelKey);
  return `<hbox align="center">
      <label value="${esc(l.text)}" ${l.attrs} control="${id}"/>
      <menulist id="${id}" preference="${P}${pref}" native="true">
        <menupopup>
          ${items.join("\n          ")}
        </menupopup>
      </menulist>
    </hbox>`;
};
const check = (pref, keys) => { const l = L(keys); return `<checkbox preference="${P}${pref}" label="${esc(l.text)}" ${l.attrs}/>`; };
const desc = (keys, style = "") => { const l = L(keys); return `<description ${l.attrs}${style ? ` style="${style}"` : ""}>${esc(l.text)}</description>`; };
const group = (titleKey, body) => { const l = L(titleKey); return `  <groupbox>
    <label><html:h2 ${l.attrs}>${esc(l.text)}</html:h2></label>
    ${body.join("\n    ")}
  </groupbox>`; };

const THEMES = [["neon", "dark"], ["amber", "dark"], ["foundation", "dark"], ["focus", "dark"], ["ocean", "dark"],
  ["glacier", "light"], ["minimal", "light"], ["bauhaus", "light"], ["mindful", "light"], ["library", "light"]];
const soundItems = (first) => {
  const out = [...first];
  for (const [g, kinds] of S.GROUPS) {
    out.push(SEP);
    for (const k of kinds) out.push(item(k, "sound." + k));
  }
  return out;
};
// Pasos de 5 %: las mezclas predefinidas y el mezclador usan valores como 15, 25 o 35 %
const pct = Array.from({ length: 20 }, (_, i) => (i + 1) * 5);
const mins = (list) => list.map((n) => item(String(n), "stats.min", { n }));

const sections = [
  group("pref.themes", [
    menulist("nn-pref-lang", "lang", "pref.lang", [item("auto", "lang.auto"), raw("es", "Español"), raw("en", "English")]),
    menulist("nn-pref-theme", "theme", "pref.theme", [
      ...THEMES.filter((x) => x[1] === "dark").map(([id, m]) => item(id, `theme.${id}|mode.${m}`)), SEP,
      ...THEMES.filter((x) => x[1] === "light").map(([id, m]) => item(id, `theme.${id}|mode.${m}`)), SEP,
      item("off", "theme.off"),
    ]),
    check("effects", "pref.effectsLong"),
    check("syncAppearance", "pref.syncLong"),
    desc("pref.syncNote", "opacity: 0.7"),
  ]),
  group("pref.sound", [
    menulist("nn-pref-sound", "soundChoice", "pref.soundChoice", soundItems([item("theme", "sound.themePlain")])),
    menulist("nn-pref-volume", "volume", "pref.volume", ["low", "medium", "high"].map((v) => item(v, "vol." + v))),
    menulist("nn-pref-main", "mix.main", "pref.mainLevel", pct.map((v) => item(String(v), "layer.pct", { v }))),
    desc("pref.layers"),
    ...[1, 2, 3].flatMap((n) => [
      menulist(`nn-pref-l${n}`, `mix.l${n}.kind`, "pref.layerN", soundItems([item("off", "layer.none")])).replace(`data-i18n="pref.layerN"`, `data-i18n="pref.layerN" data-i18n-args="${esc(JSON.stringify({ n }))}"`).replace(`value="${esc(t("pref.layerN"))}"`, `value="${esc(t("pref.layerN", { n }))}"`),
      menulist(`nn-pref-l${n}v`, `mix.l${n}.vol`, "pref.layerVolN", pct.map((v) => item(String(v), "layer.pct", { v }))),
    ]),
    desc("pref.mixNote", "opacity: 0.7"),
    check("soundOnStartup", "pref.resume"),
    desc("pref.musicNote", "opacity: 0.7"),
  ]),
  group("pref.pomo", [
    menulist("nn-pref-work", "pomo.work", "pref.work", mins([15, 20, 25, 30, 45, 50, 60, 90])),
    menulist("nn-pref-short", "pomo.short", "pref.short", mins([3, 5, 10, 15])),
    menulist("nn-pref-long", "pomo.long", "pref.long", mins([10, 15, 20, 30])),
    menulist("nn-pref-every", "pomo.every", "pref.every", [2, 3, 4, 5, 6].map((n) => item(String(n), "pref.everyItem", { n }))),
    menulist("nn-pref-goal", "pomo.goal", "pref.goal", [2, 4, 6, 8, 10, 12, 16].map((n) => item(String(n), "pomo.goalItem", { n }))),
    menulist("nn-pref-break", "pomo.breakSound", "pref.breakSound", [
      item("duck", "break.duck"), item("keep", "break.keep"), item("silence", "break.silence"), SEP,
      ...["sea", "rain", "wind", "garden", "bowls", "ambient", "gymno"].map((k) => {
        const l = L("break.switch", { name: t("sound." + k) });
        return `<menuitem value="${k}" label="${esc(l.text)}" data-i18n="break.switch" data-i18n-sound="${k}"/>`;
      }),
    ]),
    menulist("nn-pref-hud", "hud.mode", "pref.hud", ["full", "mini", "auto", "hidden"].map((v) => item(v, "hud." + v))),
    check("notify.system", "notify.system"),
    check("pomo.autoBreak", "pomo.autoBreak"),
    check("pomo.autoWork", "pomo.autoWork"),
    check("pomo.intention", "pomo.askGoal"),
    check("pomo.zen", "pomo.zen"),
    check("pomo.chime", "pomo.chime"),
    check("track.docs", "pref.track"),
  ]),
  group("pref.deep", [
    desc("deep.superIntro"),
    desc("deep.nuclearIntro"),
    check("deep.fullscreen", "deep.fullscreen"),
    check("deep.guard", "deep.guard"),
  ]),
  group("pref.breath", [
    menulist("nn-pref-bcount", "breath.count", "pref.bcount", [3, 5, 10, 15, 20].map((n) => raw(String(n), String(n)))),
    menulist("nn-pref-bpat", "breath.pattern", "pref.bpattern", ["coherent", "calm", "box", "478"].map((k) => item(k, "pat." + k))),
    check("quotes.on", "quotes.periodic"),
    menulist("nn-pref-qevery", "quotes.every", "pref.qevery", [5, 10, 15, 20, 30, 45, 60, 90].map((n) => item(String(n), "quotes.everyLower", { n }))),
    check("quotes.inBreaks", "quotes.inBreaks"),
  ]),
  group("pref.eyes", [
    check("eyes.on", "pref.eyesOn"),
    menulist("nn-pref-eyes", "eyes.every", "pref.eyesEvery", [20, 30, 45, 60].map((n) => item(String(n), "quotes.everyLower", { n }))),
    menulist("nn-pref-night", "night.mode", "pref.night", [item("off", "night.off"), item("auto", "night.autoShort"), item("always", "night.always")]),
    menulist("nn-pref-nfrom", "night.from", "pref.from", [17, 18, 19, 20, 21, 22, 23].map((h) => raw(String(h), `${h}:00`))),
    menulist("nn-pref-nto", "night.to", "pref.to", [4, 5, 6, 7, 8, 9].map((h) => raw(String(h), `${h}:00`))),
    menulist("nn-pref-nlevel", "night.level", "pref.level", ["low", "medium", "high"].map((v) => item(v, "levelCap." + v))),
  ]),
  group("pref.keys", [
    desc("pref.keysText"),
    desc("pref.privacy", "opacity: 0.7"),
    desc("pref.author", "opacity: 0.7; font-style: italic"),
  ]),
];

const xhtml = `<!-- SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
     Generado por tools/gen-prefs.js: no editar a mano. Textos en español por defecto;
     content/prefs-pane.js los traduce al idioma de Zotero (español o inglés). -->
<vbox id="zentero-prefpane">
${sections.join("\n")}
</vbox>
`;
fs.writeFileSync(path.join(root, "content/preferences.xhtml"), xhtml);
console.log("preferences.xhtml:", xhtml.length, "bytes,", (xhtml.match(/data-i18n=/g) || []).length, "textos traducibles");
