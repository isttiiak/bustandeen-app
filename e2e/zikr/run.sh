#!/usr/bin/env bash
# P5-07 zikr flows on the dev client (Metro on :8081, API on :5001, both through `adb reverse`) against a
# signed-in TEST account and a local API. Never point this at production (CLAUDE.md rule 9).
#
# Usage: METRO_LOG=<metro log> [SERVER_TOTALS=<command>] e2e/zikr/run.sh [flow ...]
# SERVER_TOTALS, if set, is a command that prints the latest counter day's counts on the local API as JSON
# ({"counts": {"<zikr>": n}}); each flow then also checks that the server equals the app.
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
DIR="$(cd "$(dirname "$0")" && pwd)"
METRO_LOG="${METRO_LOG:?set METRO_LOG to the Metro log file}"
BATCH='"method":"POST","path":"/zikr/increment/batch","status":200'

reverse() {
  $ADB reverse tcp:8081 tcp:8081 >/dev/null
  $ADB reverse tcp:5001 tcp:5001 >/dev/null
}
reverse

# The counter's "Today N" and the selected zikr's name, read from the screen.
# The screen may still be drawing after a flow, so it reads for up to 20 s. The app must be in English.
app_today() {
  local n
  for _ in $(seq 1 10); do
    n=$(maestro hierarchy 2>/dev/null | grep -oE '"text" : "Today [0-9]+"' | head -1 | grep -oE '[0-9]+' || true)
    [ -n "$n" ] && { echo "$n"; return 0; }
    sleep 2
  done
  echo "could not read \"Today N\" on the counter (is the app in English?)" >&2
  return 1
}
app_zikr() {
  maestro hierarchy 2>/dev/null | grep -B3 '"resource-id" : "zikr-picker"' | grep -oE '"accessibilityText" : "[^"]+' |
    sed -E 's/.*: "//; s/, Change.*//'
}
batches() { grep -c "$BATCH" "$METRO_LOG" || true; }

# Waits up to 120 s (the outbox backoff is 30 s, then 60 s) for a new batch to reach the server.
wait_for_batch() {
  local before=$1
  for _ in $(seq 1 60); do
    [ "$(batches)" -gt "$before" ] && return 0
    sleep 2
  done
  echo "no batch reached the server in 120 s" >&2
  return 1
}

check_server() {
  [ -n "${SERVER_TOTALS:-}" ] || return 0
  sleep 3
  local name today server
  name=$(app_zikr)
  today=$(app_today)
  server=$(eval "$SERVER_TOTALS" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).counts[process.argv[1]]??0))" "$name")
  echo "  server: $server, app: $today ($name)"
  [ "$server" -eq "$today" ]
}

flows=("${@:-fast-taps kill-unsent offline-reconnect}")
for f in ${flows[@]}; do
  echo "== $f"
  maestro test "$DIR/_open-dev.yaml" >/dev/null
  before=$(app_today)
  sent=$(batches)
  case "$f" in
    fast-taps)
      maestro test "$DIR/fast-taps.yaml"
      after=$(app_today)
      echo "  today: $before -> $after (expected +1000)"
      [ $((after - before)) -eq 1000 ]
      wait_for_batch "$sent"
      ;;
    kill-unsent)
      maestro test "$DIR/kill-unsent.yaml"
      reverse
      maestro test "$DIR/_open-dev.yaml" >/dev/null
      after=$(app_today)
      echo "  today after the kill: $before -> $after (expected +50)"
      [ $((after - before)) -eq 50 ]
      wait_for_batch "$sent"
      ;;
    offline-reconnect)
      maestro test "$DIR/offline-reconnect.yaml"
      reverse
      after=$(app_today)
      echo "  today: $before -> $after (expected +33)"
      [ $((after - before)) -eq 33 ]
      wait_for_batch "$sent"
      ;;
    *) maestro test "$DIR/$f.yaml" ;;
  esac
  check_server
done
echo "zikr flows passed"
