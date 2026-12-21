#!/bin/sh
# Bruk: tests/run.sh tests/phase3b.py [ekstra argumenter]
# Starter en statisk server mot dist/ mens testen kjører.
cd "$(dirname "$0")/.."
python3 -m http.server 4173 --directory dist >/dev/null 2>&1 &
SRV=$!
sleep 0.7
python3 "$@"
RC=$?
kill $SRV
exit $RC
