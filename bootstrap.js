/* Zentero! by torressalinas — bootstrap para Zotero 7–11
   Copyright (C) 2026 torressalinas · SPDX-License-Identifier: AGPL-3.0-or-later (véase LICENSE) */
var Temas;
var ZenteroI18n;
var ZenteroSound;
var ZenteroMusic;
var ZenteroFocus;
var ZenteroQuotes;

/** Identificador con el que se distribuyeron las versiones anteriores a la 6.1.0. */
var LEGACY_ID = "neon-noir@zotero-themes.local";

/** Carga un script del plugin en este ámbito. Zotero advierte de que Gecko puede rechazar las
    URL jar:file: en loadSubScript (bug 1974213 de Mozilla); en ese caso se reintenta con
    allowUnsafeURL, la misma opción que usa Zotero para cargar bootstrap.js. */
function loadScript(url) {
  try {
    Services.scriptloader.loadSubScript(url);
  }
  catch (e) {
    Services.scriptloader.loadSubScriptWithOptions(url, { allowUnsafeURL: true });
  }
}

/** Vuelve a escribir los valores de prefs.js en la rama de valores por defecto, igual que hace
    Zotero al instalar el plugin. Los valores que haya elegido el usuario no se tocan. */
function applyDefaultPrefs(rootURI) {
  const branch = Services.prefs.getDefaultBranch("");
  const target = {
    pref(name, value) {
      if (typeof value === "boolean") branch.setBoolPref(name, value);
      else if (typeof value === "string") branch.setStringPref(name, value);
      else if (typeof value === "number") branch.setIntPref(name, value);
    },
  };
  try {
    Services.scriptloader.loadSubScriptWithOptions(rootURI + "prefs.js", {
      target, ignoreCache: true, allowUnsafeURL: true,
    });
  }
  catch (e) {
    Zotero.logError(e);
  }
}

/** Si sigue instalada una copia anterior con el identificador antiguo, la desinstala para que no
    haya dos menús ni dos temas a la vez. Las dos copias comparten las preferencias
    (extensions.temas.*), así que la configuración, las estadísticas y los logros se conservan. */
async function removeLegacyCopy(id, rootURI) {
  if (id === LEGACY_ID) return;
  let old;
  try {
    const { AddonManager } = ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");
    old = await AddonManager.getAddonByID(LEGACY_ID);
  }
  catch (e) {
    Zotero.logError(e);
    return;
  }
  if (!old) return;
  Zotero.debug(`Zentero!: removing the previous copy (${LEGACY_ID} ${old.version})`);
  try {
    await old.uninstall();
  }
  catch (e) {
    Zotero.logError(e);
    try { await old.disable(); } catch (e2) { Zotero.logError(e2); }
  }
  // Zotero apaga la copia antigua de forma asíncrona: se espera a que retire su interfaz
  const legacyUI = () => Zotero.getMainWindows().some((w) => w.document.getElementById("nn-stylesheet"));
  for (let i = 0; i < 50 && legacyUI(); i++) await Zotero.Promise.delay(100);
  await Zotero.Promise.delay(500);
  // Al desinstalarla, Zotero intenta retirar los valores por defecto que declaraba, que son los
  // mismos nombres de preferencia. En Zotero 10.0.11 no llega a borrarlos (comprobado), pero se
  // vuelven a escribir los de esta versión por si otra versión de Zotero sí lo hace.
  applyDefaultPrefs(rootURI);
}

function install() {}

async function startup({ id, version, rootURI }) {
  await Zotero.initializationPromise;
  await removeLegacyCopy(id, rootURI);
  for (const f of ["i18n.js", "music.js", "sound.js", "quotes.js", "focus.js", "temas.js"]) {
    loadScript(rootURI + "content/" + f);
  }
  Temas.init({ rootURI, version, sound: ZenteroSound, focus: ZenteroFocus });

  Temas.paneID = await Zotero.PreferencePanes.register({
    pluginID: id,
    src: rootURI + "content/preferences.xhtml",
    // Traduce el panel al idioma de Zotero (español o inglés)
    scripts: [rootURI + "content/i18n.js", rootURI + "content/prefs-pane.js"],
    label: "Zentero!",
    image: rootURI + "content/icon.svg",
  });

  Temas.addToAllWindows();
}

function onMainWindowLoad({ window }) {
  Temas?.addToWindow(window);
}

function onMainWindowUnload({ window }) {
  Temas?.removeFromWindow(window);
}

function shutdown({ id }, reason) {
  // Al desactivar o desinstalar, Zotero recupera su apariencia original
  if (reason === ADDON_DISABLE || reason === ADDON_UNINSTALL) Temas?.restoreAppearance();
  Temas?.removeFromAllWindows();
  Temas?.destroy();
  Temas = undefined;
  ZenteroSound = ZenteroMusic = ZenteroFocus = ZenteroQuotes = ZenteroI18n = undefined;
}

function uninstall() {}
