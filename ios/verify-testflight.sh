#!/bin/sh
# Xcode build phase. Reject stale or mixed copies in either direction.
set -eu
fail() { echo "error: $1" >&2; exit 1; }
app="$SRCROOT/App"
config="$app/capacitor.config.json"
html="$app/public/index.html"
[ -r "$html" ] && [ -r "$config" ] || fail 'Missing Capacitor assets'
flags=" ${SWIFT_ACTIVE_COMPILATION_CONDITIONS:-} "
case "${AIRPORT_CHAOS_INTERNAL:-NO}:${AIRPORT_CHAOS_APP_STORE:-NO}" in
  YES:NO)
    channel=testflight-staging
    host=airport-chaos-staging.onrender.com
    key=airportChaosInternalOrigin
    other=airportChaosAppStoreOrigin
    flag=AIRPORT_CHAOS_INTERNAL
    reject=AIRPORT_CHAOS_APP_STORE ;;
  NO:YES)
    channel=appstore-production
    host=fly.vadensoftware.com
    key=airportChaosAppStoreOrigin
    other=airportChaosInternalOrigin
    flag=AIRPORT_CHAOS_APP_STORE
    reject=AIRPORT_CHAOS_INTERNAL
    [ "$AIRPORT_CHAOS_DISPLAY_NAME" = 'Airport Chaos' ] || fail 'Unexpected App Store display name' ;;
  NO:NO)
    case "$flags" in
      *" AIRPORT_CHAOS_INTERNAL "*|*" AIRPORT_CHAOS_APP_STORE "*) fail 'Missing dedicated iOS configuration' ;;
    esac
    if grep -Fq 'airport-chaos-channel' "$html" || grep -Eq 'airportChaos(Internal|AppStore)Origin' "$config"; then
      fail 'Dedicated assets require the matching iOS configuration'
    fi
    exit 0 ;;
  *) fail 'Mixed or invalid iOS configurations' ;;
esac
[ "$CONFIGURATION" = Release ] && [ "$AIRPORT_CHAOS_BACKEND_HOST" = "$host" ] ||
  fail 'Wrong iOS release configuration or backend'
case "$flags" in
  *" DEBUG "*|*" $reject "*) fail 'Unexpected iOS Swift condition' ;;
  *" $flag "*) ;;
  *) fail 'Missing iOS Swift condition' ;;
esac
[ "$(grep -o 'airport-chaos-channel' "$html" | wc -l)" -eq 1 ] &&
  grep -Fq "name=\"airport-chaos-channel\" content=\"$channel\"" "$html" &&
  grep -Fq "connect-src 'self' blob: data: https://$host wss://$host\"" "$html" ||
  fail 'Missing channel or connection policy'
if grep -Fq "$other" "$config"; then fail 'Mixed iOS origins'; fi
[ "$(plutil -extract "$key" raw -o - "$config")" = "https://$host" ] || fail 'Mismatched iOS origin'
[ "${CAPACITOR_DEBUG:-}" = false ] &&
  [ "$(plutil -extract loggingBehavior raw -o - "$config")" = none ] &&
  [ "$(plutil -extract ios.limitsNavigationsToAppBoundDomains raw -o - "$config")" = true ] &&
  [ "$(plutil -extract ios.handleApplicationNotifications raw -o - "$config")" = false ] ||
  fail 'Lightweight build requires private, app-bound navigation and notifications off'
[ "$(plutil -extract packageClassList json -o - "$config")" = '["AirportChaosNativeAuthPlugin","HapticsPlugin","CAPNetworkPlugin","SharePlugin"]' ] ||
  fail 'Unexpected native capability in lightweight build'
if plutil -extract server.url raw -o - "$config" >/dev/null 2>&1; then
  fail 'Unexpected remote content in lightweight build'
fi
