#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
# Empaqueta el plugin en dist/zentero-<versión>.xpi
set -euo pipefail
cd "$(dirname "$0")"
VERSION=$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")
OUT="dist/zentero-${VERSION}.xpi"
mkdir -p dist && rm -f "$OUT"
zip -r -9 -X "$OUT" manifest.json bootstrap.js prefs.js LICENSE content -x "*.DS_Store"
echo "Generado: $OUT"
