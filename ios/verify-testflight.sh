#!/bin/sh
# Xcode build phase. Reject stale or mixed copies in either direction.
set -eu
fail() { echo "error: $1" >&2; exit 1; }
app="$SRCROOT/App"
config="$app/capacitor.config.json"
marker='name="airport-chaos-channel" content="testflight-staging"'
[ -r "$app/public/index.html" ] && [ -r "$config" ] || fail 'Missing Capacitor assets'
if [ "${AIRPORT_CHAOS_INTERNAL:-NO}" != YES ]; then
  case " ${SWIFT_ACTIVE_COMPILATION_CONDITIONS:-} " in
    *" AIRPORT_CHAOS_INTERNAL "*) fail 'Internal Swift condition requires the internal configuration' ;;
  esac
  if grep -Fq "$marker" "$app/public/index.html" || grep -Fq airportChaosInternalOrigin "$config"; then
    fail 'Internal assets require testflight-staging.xcconfig'
  fi
  exit 0
fi
[ "$CONFIGURATION" = Release ] && [ "$AIRPORT_CHAOS_BACKEND_HOST" = airport-chaos-staging.onrender.com ] ||
  fail 'Internal build requires Release and the verified staging backend'
case " $SWIFT_ACTIVE_COMPILATION_CONDITIONS " in
  *" DEBUG "*) fail 'Debug conditions in internal build' ;;
  *" AIRPORT_CHAOS_INTERNAL "*) ;;
  *) fail 'Missing internal Swift condition' ;;
esac
grep -Fq "$marker" "$app/public/index.html" || fail 'Rebuild the TestFlight web assets'
[ "$(plutil -extract airportChaosInternalOrigin raw -o - "$config")" = "https://$AIRPORT_CHAOS_BACKEND_HOST" ] ||
  fail 'Mismatched internal origin'
[ "${CAPACITOR_DEBUG:-}" = false ] &&
  [ "$(plutil -extract loggingBehavior raw -o - "$config")" = none ] &&
  [ "$(plutil -extract ios.limitsNavigationsToAppBoundDomains raw -o - "$config")" = true ] &&
  [ "$(plutil -extract ios.handleApplicationNotifications raw -o - "$config")" = false ] ||
  fail 'Internal build requires private, app-bound navigation and notifications off'
[ "$(plutil -extract packageClassList json -o - "$config")" = '["AirportChaosNativeAuthPlugin","HapticsPlugin","CAPNetworkPlugin","SharePlugin"]' ] ||
  fail 'Unexpected native capability in internal build'
if plutil -extract server.url raw -o - "$config" >/dev/null 2>&1; then
  fail 'Unexpected remote content in internal build'
fi
