#!/bin/sh
# Local generation only. Never update provisioning, install or upload.
set -eu
umask 077
cd "$(dirname "$0")/.."
case "${1:-}" in
  build|archive) action=$1 ;;
  *) echo 'Expected build or archive' >&2; exit 1 ;;
esac
case "${2:-}" in
  '') mode=testflight; prefix=TestFlight; settings=testflight-staging; name=Internal ;;
  ios-sandbox) [ "$action" = build ] || { echo 'Sandbox is never distributable.' >&2; exit 1; }
    mode=sandbox; prefix=IosSandbox; settings=ios-sandbox; name=Sandbox ;;
  appstore) mode=appstore; prefix=AppStore; settings=appstore-production; name=AppStore ;;
  *) echo 'Invalid iOS channel' >&2; exit 1 ;;
esac
node --input-type=module -e "
  import { commercialIds, googleCallbacks } from './ios/internal-declarations.mjs';
  const store = process.argv[1] === 'appstore';
  googleCallbacks(store);
  if (store) commercialIds(false);
" "$mode"
packages=${INTERNAL_PACKAGES:-"$PWD/.cache/internal/TestFlightPackages"}
[ -f "$packages/workspace-state.json" ] || { echo 'Missing isolated offline Swift packages.' >&2; exit 1; }
[ "$(df -k . | awk 'END {print $4}')" -ge 7340032 ] || { echo 'Need 7 GiB free before starting.' >&2; exit 1; }
prepared=$(npm run --silent "ios:$mode:prepare")
project=$(printf '%s\n' "$prepared" | tail -n 1)
case "$project" in "$PWD"/.cache/internal/"$prefix"-*) ;; *) exit 1 ;; esac
echo "$prefix output $project"
set -- -project "$project/ios/App/App.xcodeproj" -scheme App -configuration Release \
  -xcconfig "$project/ios/$settings.xcconfig" -destination 'generic/platform=iOS' \
  -derivedDataPath "$project/DerivedData" -clonedSourcePackagesDirPath "$packages" \
  -disableAutomaticPackageResolution -onlyUsePackageVersionsFromResolvedFile -skipPackageUpdates \
  -disablePackageRepositoryCache -scmProvider system -jobs 3 COMPILER_INDEX_STORE_ENABLE=NO
if [ "$action" = archive ]; then
  archive="$project/AirportChaos-$name.xcarchive"
  /usr/bin/xcodebuild "$@" -archivePath "$archive" archive
  node --input-type=module -e "
    import { verifyGoogleCallbacks } from './ios/internal-declarations.mjs';
    verifyGoogleCallbacks(process.argv[2], process.argv[1] === 'appstore');
  " "$mode" "$archive/Products/Applications/App.app/Info.plist"
  # Xcode-managed profiles require automatic signing. Distribute locally only.
  if [ "$mode" = appstore ]; then
    /usr/bin/xcodebuild -exportArchive -archivePath "$archive" -exportPath "$project/Distribution" \
      -exportOptionsPlist "$PWD/ios/appstore-export.plist"
  fi
  exit 0
fi
exec /usr/bin/xcodebuild "$@" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
