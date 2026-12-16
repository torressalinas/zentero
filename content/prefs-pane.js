// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Zentero! — traduce el panel de Ajustes al idioma de Zotero (español o inglés) o al
   elegido en «Idioma». Zotero carga este script (junto con i18n.js) en el ámbito del
   panel antes de insertar el marcado; por eso espera al evento «load» del panel. */
/* global ZenteroI18n, Zotero, document, window, MutationObserver */
"use strict";

(() => {
  const ROOT_ID = "zentero-prefpane";
  const LANG_PREF = "extensions.temas.lang";
  let done = false;
  let mo = null;

  function translate(root) {
    ZenteroI18n.setLang();
    for (const el of root.querySelectorAll("[data-i18n]")) {
      let args;
      try {
        const raw = el.getAttribute("data-i18n-args");
        if (raw) args = JSON.parse(raw);
      } catch (e) { /* argumentos no válidos */ }
      const sound = el.getAttribute("data-i18n-sound");
      if (sound) args = { ...(args || {}), name: ZenteroI18n.t("sound." + sound) };
      const text = el.getAttribute("data-i18n").split("|").map((k) => ZenteroI18n.t(k, args)).join("  ·  ");
      if (el.hasAttribute("label")) el.setAttribute("label", text);
      else if (el.localName === "label" && el.hasAttribute("value")) el.setAttribute("value", text);
      else el.textContent = text;
    }
    // Una lista desplegable muestra la etiqueta del elemento elegido: actualízala
    for (const ml of root.querySelectorAll("menulist")) {
      const sel = ml.selectedItem;
      if (sel && sel.hasAttribute("label")) ml.setAttribute("label", sel.getAttribute("label"));
    }
  }

  function setup(root) {
    if (done) return;
    done = true;
    if (mo) mo.disconnect();
    translate(root);
    // Cambio de idioma en vivo desde el propio panel
    let sym = null;
    try {
      sym = Zotero.Prefs.registerObserver(LANG_PREF, () => {
        // Espera a que Zotero aplique el nuevo valor a la lista antes de retraducir
        window.setTimeout(() => translate(root), 0);
      }, true);
    } catch (e) { /* sin observador */ }
    window.addEventListener("unload", () => {
      try { if (sym) Zotero.Prefs.unregisterObserver(sym); } catch (e) { /* */ }
    }, { once: true });
  }

  const existing = document.getElementById(ROOT_ID);
  if (existing) {
    setup(existing);
    return;
  }
  // Zotero emite «load» en cada hijo del contenedor del panel tras insertarlo
  const onLoad = (e) => {
    if (e.target && e.target.id === ROOT_ID) {
      document.removeEventListener("load", onLoad, true);
      setup(e.target);
    }
  };
  document.addEventListener("load", onLoad, true);
  // Respaldo: si el evento no llega, detecta la inserción del panel
  mo = new MutationObserver(() => {
    const root = document.getElementById(ROOT_ID);
    if (root) {
      // Deja que Zotero termine de enlazar las preferencias
      window.setTimeout(() => setup(root), 0);
    }
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
