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
review_socket=''
case "${AIRPORT_CHAOS_INTERNAL:-NO}:${AIRPORT_CHAOS_APP_STORE:-NO}:${AIRPORT_CHAOS_SANDBOX:-NO}" in
  YES:NO:NO)
    channel=testflight-staging
    host=airport-chaos-staging.onrender.com
    key=airportChaosInternalOrigin
    flag=AIRPORT_CHAOS_INTERNAL ;;
  NO:YES:NO)
    channel=appstore-production
    host=fly.vadensoftware.com
    review_socket=' wss://airport-chaos-staging.onrender.com'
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
    # Plain Xcode projects need a private build setting. Never default to a shared account.
    if grep -Fq '$(AIRPORT_CHAOS_GOOGLE_IOS_REVERSED_CLIENT_ID)' "$app/Info.plist"; then
      printf '%s\n' "${AIRPORT_CHAOS_GOOGLE_IOS_REVERSED_CLIENT_ID:-}" |
        grep -Eq '^com\.googleusercontent\.apps\.[0-9]+-[a-z0-9]+$' || fail 'Missing dedicated iOS Google callback'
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
  [ "$(grep -o 'connect-src' "$html" | wc -l)" -eq 1 ] &&
  grep -Fq "connect-src 'self' blob: data: https://$host wss://$host$review_socket\"" "$html" || fail 'Missing channel or connection policy'
[ "$(grep -Eo 'airportChaos(Internal|AppStore|Sandbox)Origin' "$config" | wc -l)" -eq 1 ] &&
  [ "$(plutil -extract "$key" raw -o - "$config")" = "https://$host" ] || fail 'Mismatched iOS origin'
if [ "$channel" != testflight-staging ]; then
  plugins='["AirportChaosNativeAuthPlugin","HapticsPlugin","CAPNetworkPlugin","SharePlugin","AirportChaosNativePurchasePlugin","AirportChaosNativeRewardedAdPlugin","AirportChaosAgePlugin"]'
  bound=false
  grep -Fq "script-src 'self' 'wasm-unsafe-eval'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src" "$html" || fail 'Bridge requires local code only'
  info="$app/Info.plist"
  [ "$(plutil -extract GADDelayAppMeasurementInit raw -expect bool -o - "$info")" = true ] || fail 'Early ads measurement'
  id=$(plutil -extract GADApplicationIdentifier raw -expect string -o - "$info") || fail 'Missing publisher'
  unit=$(plutil -extract AirportChaosAdMobContinuationUnit raw -expect string -o - "$info") || fail 'Missing continuation unit'
  if [ "$channel" = ios-sandbox ]; then
    [ "$id" = 'ca-app-pub-3940256099942544~1458002511' ] || fail 'Sandbox requires demo app'
    [ "$unit" = 'ca-app-pub-3940256099942544/1712485313' ] || fail 'Sandbox requires demo continuation'
    if plutil -type AirportChaosAdMobCreditUnit "$info" >/dev/null 2>&1; then fail 'Unexpected sandbox Credit unit'; fi
  else
    case "$id" in ca-app-pub-3940256099942544*|ca-app-pub-0000000000000000*|*~0000000000) fail 'Invalid AdMob publisher' ;; esac
    [ "${#id}" = 38 ] && printf '%s\n' "$id" | grep -Eq '^ca-app-pub-[0-9]{16}~[0-9]{10}$' || fail 'Invalid publisher'
    publisher=${id%~*}
    # Compare with the public seller record copied from this build's web assets.
    grep -Fxq "google.com, ${publisher#ca-app-}, DIRECT, f08c47fec0942fa0" "$app/public/app-ads.txt" ||
      fail 'Missing or mismatched AdMob seller'
    valid_unit() {
      [ "${1%/*}" = "$publisher" ] && [ "${#1}" = 38 ] && [ "${1##*/}" != 0000000000 ] &&
        printf '%s\n' "${1##*/}" | grep -Eq '^[0-9]{10}$'
    }
    valid_unit "$unit" || fail 'Invalid continuation unit'
    if plutil -type AirportChaosAdMobCreditUnit "$info" >/dev/null 2>&1; then
      credit=$(plutil -extract AirportChaosAdMobCreditUnit raw -expect string -o - "$info") || fail 'Invalid Credit unit'
      valid_unit "$credit" && [ "$credit" != "$unit" ] || fail 'Invalid or reused Credit unit'
    fi
  fi
fi
[ "${CAPACITOR_DEBUG:-}" = false ] &&
  [ "$(plutil -extract loggingBehavior raw -o - "$config")" = none ] &&
  [ "$(plutil -extract ios.limitsNavigationsToAppBoundDomains raw -o - "$config")" = "$bound" ] &&
  [ "$(plutil -extract ios.handleApplicationNotifications raw -o - "$config")" = false ] ||
  fail 'Invalid privacy or navigation configuration'
[ "$(plutil -extract packageClassList json -o - "$config")" = "$plugins" ] || fail 'Unexpected native capability'
if plutil -extract server.url raw -o - "$config" >/dev/null 2>&1; then fail 'Unexpected remote content'; fi
