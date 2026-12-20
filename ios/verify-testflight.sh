#!/bin/sh
# Xcode build phase. Reject stale or mixed copies in all three directions.
set -eu
fail() { echo "error: $1" >&2; exit 1; }
app="$SRCROOT/App"
config="$app/capacitor.config.json"
html="$app/public/index.html"
[ -r "$html" ] && [ -r "$config" ] || fail 'Missing Capacitor assets'
flags=" ${SWIFT_ACTIVE_COMPILATION_CONDITIONS:-} "
plugins='["AirportChaosNativeAuthPlugin","HapticsPlugin","CAPNetworkPlugin","SharePlugin"]'
bound=true
case "${AIRPORT_CHAOS_INTERNAL:-NO}:${AIRPORT_CHAOS_APP_STORE:-NO}:${AIRPORT_CHAOS_SANDBOX:-NO}" in
  YES:NO:NO)
    channel=testflight-staging
    host=airport-chaos-staging.onrender.com
    key=airportChaosInternalOrigin
    flag=AIRPORT_CHAOS_INTERNAL ;;
  NO:YES:NO)
    channel=appstore-production
    host=fly.vadensoftware.com
    key=airportChaosAppStoreOrigin
    flag=AIRPORT_CHAOS_APP_STORE
    [ "$AIRPORT_CHAOS_DISPLAY_NAME" = 'Airport Chaos' ] || fail 'Unexpected App Store display name' ;;
  NO:NO:YES)
    channel=ios-sandbox
    host=airport-chaos-staging.onrender.com
    key=airportChaosSandboxOrigin
    flag=AIRPORT_CHAOS_SANDBOX
    [ "$AIRPORT_CHAOS_DISPLAY_NAME" = 'Airport Chaos Sandbox' ] || fail 'Unexpected Sandbox display name' ;;
  NO:NO:NO)
    case "$flags" in
      *" AIRPORT_CHAOS_INTERNAL "*|*" AIRPORT_CHAOS_APP_STORE "*|*" AIRPORT_CHAOS_SANDBOX "*) fail 'Missing dedicated iOS configuration' ;;
    esac
    if grep -Fq 'airport-chaos-channel' "$html" || grep -Eq 'airportChaos(Internal|AppStore|Sandbox)Origin' "$config"; then
      fail 'Dedicated assets require the matching iOS configuration'
    fi
    exit 0 ;;
  *) fail 'Mixed or invalid iOS configurations' ;;
esac
[ "$CONFIGURATION" = Release ] && [ "$AIRPORT_CHAOS_BACKEND_HOST" = "$host" ] || fail 'Wrong iOS release configuration or backend'
case "$flags" in *" DEBUG "*) fail 'Debug build' ;; *" $flag "*) ;; *) fail 'Missing iOS Swift condition' ;; esac
for alternate in AIRPORT_CHAOS_INTERNAL AIRPORT_CHAOS_APP_STORE AIRPORT_CHAOS_SANDBOX; do
  [ "$alternate" = "$flag" ] || case "$flags" in *" $alternate "*) fail 'Mixed Swift flags' ;; esac
done
[ "$(grep -o 'airport-chaos-channel' "$html" | wc -l)" -eq 1 ] &&
  grep -Fq "name=\"airport-chaos-channel\" content=\"$channel\"" "$html" &&
  grep -Fq "connect-src 'self' blob: data: https://$host wss://$host\"" "$html" || fail 'Missing channel or connection policy'
[ "$(grep -Eo 'airportChaos(Internal|AppStore|Sandbox)Origin' "$config" | wc -l)" -eq 1 ] &&
  [ "$(plutil -extract "$key" raw -o - "$config")" = "https://$host" ] || fail 'Mismatched iOS origin'
if [ "$channel" != testflight-staging ]; then
  plugins='["AirportChaosNativeAuthPlugin","HapticsPlugin","CAPNetworkPlugin","SharePlugin","AirportChaosNativePurchasePlugin","AirportChaosNativeRewardedAdPlugin","AirportChaosAgePlugin"]'
  bound=false
  grep -Fq "script-src 'self' 'wasm-unsafe-eval'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src" "$html" || fail 'Bridge requires local code only'
  info="$app/Info.plist"
  [ "$(plutil -extract GADDelayAppMeasurementInit raw -o - "$info")" = true ] || fail 'Early ads measurement'
  id=$(plutil -extract GADApplicationIdentifier raw -o - "$info")
  if [ "$channel" = ios-sandbox ]; then
    [ "$id" = 'ca-app-pub-3940256099942544~1458002511' ] || fail 'Sandbox requires demo app'
  else
    case "$id" in ca-app-pub-3940256099942544*|ca-app-pub-0000000000000000*) fail 'Demo AdMob publisher' ;; esac
    echo "$id" | grep -Eq '^ca-app-pub-[0-9]{16}~[0-9]{10}$' || fail 'Missing publisher'
  fi
fi
[ "${CAPACITOR_DEBUG:-}" = false ] &&
  [ "$(plutil -extract loggingBehavior raw -o - "$config")" = none ] &&
  [ "$(plutil -extract ios.limitsNavigationsToAppBoundDomains raw -o - "$config")" = "$bound" ] &&
  [ "$(plutil -extract ios.handleApplicationNotifications raw -o - "$config")" = false ] ||
  fail 'Invalid privacy or navigation configuration'
[ "$(plutil -extract packageClassList json -o - "$config")" = "$plugins" ] || fail 'Unexpected native capability'
if plutil -extract server.url raw -o - "$config" >/dev/null 2>&1; then fail 'Unexpected remote content'; fi
