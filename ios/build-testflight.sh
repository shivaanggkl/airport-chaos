#!/bin/sh
# Local generation only. Never update provisioning, install, export or upload.
set -eu
umask 077
cd "$(dirname "$0")/.."
case "${1:-}" in
  build|archive) action=$1 ;;
  *) echo 'Expected build or archive' >&2; exit 1 ;;
esac
packages=${INTERNAL_PACKAGES:-"$PWD/.cache/internal/TestFlightPackages"}
[ -f "$packages/workspace-state.json" ] || { echo 'Missing isolated offline Swift packages.' >&2; exit 1; }
[ "$(df -k . | awk 'END {print $4}')" -ge 7340032 ] || { echo 'Need 7 GiB free before starting.' >&2; exit 1; }
prepared=$(npm run --silent ios:testflight:prepare)
project=$(printf '%s\n' "$prepared" | tail -n 1)
case "$project" in "$PWD"/.cache/internal/TestFlight-*) ;; *) exit 1 ;; esac
echo "Internal output $project"
set -- -project "$project/ios/App/App.xcodeproj" -scheme App -configuration Release \
  -xcconfig "$project/ios/testflight-staging.xcconfig" -destination 'generic/platform=iOS' \
  -derivedDataPath "$project/DerivedData" -clonedSourcePackagesDirPath "$packages" \
  -disableAutomaticPackageResolution -onlyUsePackageVersionsFromResolvedFile -skipPackageUpdates \
  -disablePackageRepositoryCache -scmProvider system -jobs 3 COMPILER_INDEX_STORE_ENABLE=NO
if [ "$action" = archive ]; then
  exec /usr/bin/xcodebuild "$@" -archivePath "$project/AirportChaos-Internal.xcarchive" archive
fi
exec /usr/bin/xcodebuild "$@" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
