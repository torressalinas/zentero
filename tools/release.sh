#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
#
# Prepara y publica una versión de Zentero!
#
#   tools/release.sh            Empaqueta el .xpi y actualiza updates.json, CITATION.cff y la fecha
#                               de la versión en CHANGELOG.md. No publica nada.
#   tools/release.sh --publish  Publica lo ya preparado: crea la etiqueta vX.Y.Z, la sube a GitHub y
#                               crea la versión con el .xpi y las muestras. Requiere `gh` con sesión
#                               iniciada y todos los cambios confirmados en git.
#
# Pasos habituales: subir la versión en manifest.json y añadir su entrada en CHANGELOG.md;
# tools/release.sh; revisar y confirmar los cambios (git commit); tools/release.sh --publish.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="torressalinas/zentero"
read -r VERSION ID MINV MAXV < <(python3 -c "
import json; m = json.load(open('manifest.json')); z = m['applications']['zotero']
print(m['version'], z['id'], z['strict_min_version'], z['strict_max_version'])")
TAG="v$VERSION"
XPI="dist/zentero-$VERSION.xpi"
SAMPLES="dist/zentero-samples-$VERSION.zip"
LINK="https://github.com/$REPO/releases/download/$TAG/zentero-$VERSION.xpi"

if [ "${1:-}" != "--publish" ]; then
  ./build.sh
  HASH=$(sha256sum "$XPI" | cut -d' ' -f1)
  # updates.json: añade o sustituye la entrada de esta versión y conserva las anteriores
  python3 - "$ID" "$VERSION" "$LINK" "$HASH" "$MINV" "$MAXV" <<'EOF'
import json, os, sys
addon_id, version, link, sha, minv, maxv = sys.argv[1:]
data = json.load(open("updates.json")) if os.path.exists("updates.json") else {"addons": {}}
updates = data.setdefault("addons", {}).setdefault(addon_id, {}).setdefault("updates", [])
updates[:] = [u for u in updates if u.get("version") != version]
updates.insert(0, {
    "version": version,
    "update_link": link,
    "update_hash": "sha256:" + sha,
    "applications": {"zotero": {"strict_min_version": minv, "strict_max_version": maxv}},
})
with open("updates.json", "w") as f:
    f.write(json.dumps(data, indent=2) + "\n")
EOF
  TODAY=$(date -u +%F)
  sed -i -E "s/^version: .*/version: $VERSION/; s/^date-released: .*/date-released: \"$TODAY\"/" CITATION.cff
  sed -i -E "s/^## \[$VERSION\] – [0-9]{4}-[0-9]{2}-[0-9]{2}$/## [$VERSION] – $TODAY/" CHANGELOG.md
  if ls samples/*.mp3 >/dev/null 2>&1; then
    rm -f "$SAMPLES"
    (cd samples && zip -q -9 -X "../$SAMPLES" ./*.mp3 README.txt)
    echo "Muestras: $SAMPLES"
  else
    echo "Sin muestras: ejecute antes «node tools/render-samples.js» si quiere adjuntarlas."
  fi
  echo "Preparada la versión $VERSION (sha256 $HASH)."
  echo "Revise los cambios, confírmelos con git y ejecute: tools/release.sh --publish"
  exit 0
fi

# ---- Publicación ----
[ -f "$XPI" ] || { echo "Falta $XPI: ejecute primero tools/release.sh" >&2; exit 1; }
HASH=$(sha256sum "$XPI" | cut -d' ' -f1)
grep -q "sha256:$HASH" updates.json || {
  echo "updates.json no corresponde a $XPI: ejecute de nuevo tools/release.sh y confirme los cambios." >&2
  exit 1
}
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "Hay cambios sin confirmar en git: confírmelos antes de publicar." >&2
  exit 1
fi
NOTES=$(awk -v v="$VERSION" 'index($0, "## [" v "]") == 1 { f = 1; next } /^## \[/ { f = 0 } f' CHANGELOG.md)
ASSETS=("$XPI")
[ -f "$SAMPLES" ] && ASSETS+=("$SAMPLES")
git tag -a "$TAG" -m "Zentero! $VERSION"
git push origin HEAD "$TAG"
gh release create "$TAG" "${ASSETS[@]}" --repo "$REPO" --title "Zentero! $VERSION" --notes "$NOTES"
echo "Publicada: https://github.com/$REPO/releases/tag/$TAG"
