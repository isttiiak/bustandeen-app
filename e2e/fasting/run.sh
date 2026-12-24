#!/usr/bin/env bash
# P7-13 fasting and Ramadan flows on the dev client (Metro on :8081, `e2e/local-api.mjs` on :5001) with a signed-in
# TEST account, English, Hijri date on Automatic. Never point this at production (CLAUDE.md rule 9).
# Usage: METRO_LOG=<metro log> e2e/fasting/run.sh [log-sunnah disliked-day offline-online haram-day]
#        METRO_LOG=<metro log> e2e/fasting/run.sh ramadan        (local-api.mjs with NOW=2027-02-18T14:00:00+06:00)
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
DIR="$(cd "$(dirname "$0")" && pwd)"
METRO_LOG="${METRO_LOG:?set METRO_LOG to the Metro log file}"

reverse() {
  $ADB reverse tcp:8081 tcp:8081 >/dev/null
  $ADB reverse tcp:5001 tcp:5001 >/dev/null
}
clock() { # MMDDhhmmYYYY
  $ADB shell settings put global auto_time 0
  $ADB shell date "$1.00" >/dev/null
  $ADB shell am force-stop com.bustandeen.app
}
restore() {
  $ADB shell cmd connectivity airplane-mode disable >/dev/null || true
  $ADB shell settings put global auto_time 1 >/dev/null || true
}
trap restore EXIT
# How often a write reached the server: writes PUT /fasting/log
writes() { grep -c "\"method\":\"$1\",\"path\":\"$2[^\"]*\",\"status\":200" "$METRO_LOG" || true; }
expect() { # name before after wanted
  echo "$1: $(($3 - $2)) (expected $4)"
  [ $(($3 - $2)) -eq "$4" ]
}

$ADB root >/dev/null; sleep 2; reverse
flows=("$@")
[ ${#flows[@]} -gt 0 ] || flows=(log-sunnah disliked-day offline-online haram-day)
for f in "${flows[@]}"; do
  put=$(writes PUT /fasting/log)
  case "$f" in
    log-sunnah | disliked-day)
      clock 122414002026
      maestro test "$DIR/$f.yaml"
      sleep 3
      expect "$f, fasts on the server" "$put" "$(writes PUT /fasting/log)" 1
      ;;
    offline-online)
      clock 122414002026
      maestro test "$DIR/_clear-yesterday.yaml"
      put=$(writes PUT /fasting/log)
      $ADB shell am force-stop com.bustandeen.app
      $ADB shell cmd connectivity airplane-mode enable
      $ADB reverse --remove tcp:5001
      maestro test "$DIR/$f.yaml"
      [ "$(writes PUT /fasting/log)" -eq "$put" ]
      reverse
      $ADB shell cmd connectivity airplane-mode disable
      for _ in $(seq 1 45); do [ "$(writes PUT /fasting/log)" -gt "$put" ] && break; sleep 2; done
      sleep 5
      expect "$f, fasts on the server" "$put" "$(writes PUT /fasting/log)" 1
      ;;
    haram-day)
      clock 030914002027
      maestro test "$DIR/$f.yaml"
      reverse
      expect "$f, fasts on the server" "$put" "$(writes PUT /fasting/log)" 0
      ;;
    ramadan)
      tarawih=$(writes PUT /fasting/tarawih)
      clock 021814002027
      maestro test "$DIR/../ramadan/log-today.yaml"
      sleep 3
      expect "Ramadan, fasts on the server" "$put" "$(writes PUT /fasting/log)" 1
      expect "Ramadan, tarawih on the server" "$tarawih" "$(writes PUT /fasting/tarawih)" 1
      clock 022720002027
      maestro test "$DIR/../ramadan/last-ten.yaml"
      reverse
      ;;
    *) echo "unknown flow $f" >&2; exit 1 ;;
  esac
done
