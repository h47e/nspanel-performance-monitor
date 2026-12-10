#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "[1/5] Building"
python3 build.py

echo "[2/5] Running tests"
node tests/monitor.test.cjs

FILE="dist/h47e-nspanel-performance.js"
NAME="$(basename "$FILE")"
TARGET="/config/www/h47e/$NAME"

SHA="$(sha256sum "$FILE" | awk '{print $1}')"

echo "[3/5] Uploading"

ssh hass "mkdir -p /config/www/h47e"

ssh hass "cat > '${TARGET}.tmp'" < "$FILE"

echo "[4/5] Verifying"

ssh hass "
  set -e
  echo '$SHA  ${TARGET}.tmp' | sha256sum -c -

  if [ -f '$TARGET' ]; then
    cp '$TARGET' '${TARGET}.bak'
  fi

  mv '${TARGET}.tmp' '$TARGET'
"

echo "[5/5] Installed"
echo
echo "Resource URL:"
echo "/local/h47e/${NAME}?v=${SHA:0:12}"
