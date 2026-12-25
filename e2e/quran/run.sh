#!/usr/bin/env bash
# P6-19 Quran flows on the dev client (Metro on :8081) against `e2e/local-auth.mjs` (server :5021, sign-in :9099) and a fresh
# TEST account. Never point this at production (CLAUDE.md rule 9).
# Metro: EXPO_PUBLIC_API_URL=http://localhost:5021/api EXPO_PUBLIC_AUTH_EMULATOR=http://localhost:9099
# Usage: EMAIL=… PASSWORD=… [ANDROID_SERIAL=emulator-5580] e2e/quran/run.sh [online] [offline]
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
DIR="$(cd "$(dirname "$0")" && pwd)"
: "${EMAIL:?}" "${PASSWORD:?}"
connect() { for p in 8081 5021 9099; do $ADB reverse "tcp:$p" "tcp:$p" >/dev/null; done; }
trap connect EXIT
# By its package: another dev client on the phone would make Android ask which one to open.
opens() {
  $ADB shell am start -a android.intent.action.VIEW \
    -d "'bustandeen://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081'" com.bustandeen.app >/dev/null
}
run() { maestro ${ANDROID_SERIAL:+--device "$ANDROID_SERIAL"} test "$@"; }
# The outbox tries again after 30 s, then 60 s.
arrives() {
  for _ in $(seq 1 30); do
    node "$DIR/check.mjs" "$1" >/dev/null 2>&1 && break
    sleep 3
  done
  node "$DIR/check.mjs" "$1"
}
connect
for part in "${@:-online offline}"; do
  for p in $part; do
    case "$p" in
      online)
        opens
        run -e EMAIL="$EMAIL" -e PASSWORD="$PASSWORD" "$DIR/sign-in.yaml"
        run "$DIR/goal-khatam.yaml"
        arrives before
        ;;
      offline)
        opens
        $ADB reverse --remove tcp:5021
        run "$DIR/offline-day.yaml"
        node "$DIR/check.mjs" before # nothing has reached the server
        connect
        opens
        run "$DIR/_open-quran.yaml"
        arrives after
        ;;
    esac
  done
done
