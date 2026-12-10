#!/usr/bin/env bash
# Veröffentlicht scripts/ und shared/ flach in das Secret Gist (Gists kennen keine Ordner).
# Aufruf: tools/publish-gist.sh ["Commit-Nachricht"]
set -euo pipefail

GIST_ID="78f39700e68ad2adac12565ef1014e13"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MSG="${1:-Update}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git clone --quiet "https://gist.github.com/${GIST_ID}.git" "$TMP/gist"
cd "$TMP/gist"

# Alte Dateien entfernen, damit gelöschte/archivierte Skripte nicht im Gist bleiben
git rm -q --ignore-unmatch -r . >/dev/null 2>&1 || true
cp "$ROOT"/scripts/*.user.js "$ROOT"/shared/* .

git add -A
if git diff --cached --quiet; then
    echo "Keine Änderungen – Gist ist aktuell."
    exit 0
fi
git commit -q -m "$MSG"
git push --quiet origin HEAD
echo "Gist aktualisiert: $(git ls-files | wc -l) Dateien."
