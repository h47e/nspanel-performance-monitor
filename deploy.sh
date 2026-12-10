#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

FILE="dist/nspanel-performance-monitor.js"
TARGET="/config/www/nspanel-performance/nspanel-performance-monitor.js"

echo "[1/7] Building"
python3 build.py

echo "[2/7] Running tests"
node tests/monitor.test.cjs

SHA="$(sha256sum "$FILE" | cut -d' ' -f1)"

echo "[3/7] Checking Home Assistant resources"
/usr/bin/python3 update-resource.py --check

echo "[4/7] Uploading"

ssh hass "mkdir -p /config/www/nspanel-performance"
ssh hass "cat > '$TARGET.tmp'" < "$FILE"

echo "[5/7] Verifying"

ssh hass "
  set -e

  echo '$SHA  $TARGET.tmp' | sha256sum -c -

  if [ -f '$TARGET' ]; then
    if ! cmp -s '$TARGET' '$TARGET.tmp'; then
      cp '$TARGET' '$TARGET.bak'
    fi
  fi

  mv '$TARGET.tmp' '$TARGET'

  echo '$SHA  $TARGET' | sha256sum -c -
"

echo "[6/7] Updating resource"
/usr/bin/python3 update-resource.py "$SHA"

echo "[7/7] Installed successfully"

echo
echo "Build: ${SHA:0:12}"
echo "Resource:"
echo "/local/nspanel-performance/nspanel-performance-monitor.js?v=${SHA:0:12}"

echo
echo "Reload the Home Assistant dashboard."
