#!/bin/sh
# Kjører hele testpakken mot et ferskt bygg. Krever Python 3 + Playwright (pip install playwright && playwright install chromium).
cd "$(dirname "$0")/.."
npm run build >/dev/null || exit 1
mkdir -p test-shots
for t in phase2 phase3 phase3b fakie manual grind balance quarterpipe park_features touch gamepad gamepad_devices mouse_camera ui_shots sound score no_webgl perf; do
  echo "=== $t"
  sh tests/run.sh tests/$t.py http://localhost:4173/ test-shots || exit 1
done
