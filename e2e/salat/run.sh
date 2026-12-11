#!/usr/bin/env bash
# P4-13 salat flows on the dev client (Metro on :8081) against a signed-in TEST account and a local API.
# Never point this at production (CLAUDE.md rule 9). Usage: e2e/salat/run.sh [flow ...]
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
DIR="$(cd "$(dirname "$0")" && pwd)"
METRO_LOG="${METRO_LOG:?set METRO_LOG to the Metro log file}"
$ADB reverse tcp:8081 tcp:8081 >/dev/null

restore_clock() {
  $ADB shell settings put global auto_time 1 >/dev/null || true
}
trap restore_clock EXIT

run() { maestro test "$@"; }

flows=("${@:-offline-full-day counting-off-on isha-1am home-offline}")
for f in ${flows[@]}; do
  case "$f" in
    offline-full-day)
      before=$(grep -c '"PATCH","path":"/salat/prayer","status":200' "$METRO_LOG" || true)
      run "$DIR/offline-full-day.yaml"
      sleep 5
      after=$(grep -c '"PATCH","path":"/salat/prayer","status":200' "$METRO_LOG" || true)
      echo "salat writes sent after reconnect: $((after - before)) (expected 5)"
      [ $((after - before)) -eq 5 ]
      ;;
    isha-1am)
      # Between 00:00 and Fajr local on the emulator, the prayer date is the day before.
      hour=$($ADB shell date +%H | tr -d '\r')
      if [ "$hour" -ge 4 ]; then
        $ADB root >/dev/null; sleep 2
        $ADB shell settings put global auto_time 0
        $ADB shell date "$($ADB shell date +%m%d | tr -d '\r')0100$($ADB shell date +%Y | tr -d '\r').00" >/dev/null
      fi
      day=$($ADB shell date +%Y%m%d | tr -d '\r')
      expect=$(date -j -v-1d -f %Y%m%d "$day" "+%A, %-d %B %Y")
      before=$(grep -c '"PATCH","path":"/salat/prayer","status":200' "$METRO_LOG" || true)
      run -e EXPECT_DATE="$expect" "$DIR/isha-1am.yaml"
      after=$(grep -c '"PATCH","path":"/salat/prayer","status":200' "$METRO_LOG" || true)
      echo "Isha writes: $((after - before))"
      ;;
    home-offline)
      # Two writes reach the server: Fajr Miss (online), then the Kaza made on Home offline.
      before=$(grep -c '"PATCH","path":"/salat/prayer","status":200' "$METRO_LOG" || true)
      run "$DIR/home-offline.yaml"
      # Airplane mode drops `adb reverse`; put it back for the next flow.
      $ADB reverse tcp:8081 tcp:8081 >/dev/null
      sleep 3
      after=$(grep -c '"PATCH","path":"/salat/prayer","status":200' "$METRO_LOG" || true)
      echo "salat writes on the server: $((after - before)) (expected 2)"
      [ $((after - before)) -eq 2 ]
      ;;
    *) run "$DIR/$f.yaml" ;;
  esac
done
