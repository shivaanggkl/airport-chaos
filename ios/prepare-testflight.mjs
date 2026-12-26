// Build a separate iOS project. Never edit the ordinary Swift package,
// generated Capacitor package, signing settings or Release app assets.
import { execFileSync } from 'node:child_process';
import { constants, cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { prepareLegacyImages } from './legacy-images.mjs';
import { googleCallbacks, prepareDeclarations } from './internal-declarations.mjs';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../shared/native-transport.mjs';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(path, 'utf8');
if (process.argv.length > 3 || ![undefined, 'appstore', 'ios-sandbox'].includes(process.argv[2])) {
  throw new Error('Unknown iOS channel.');
}
const store = process.argv[2] === 'appstore';
const sandbox = process.argv[2] === 'ios-sandbox';
const commercial = store || sandbox;
const callbacks = googleCallbacks(store);
const origin = store ? PRODUCTION_BACKEND_ORIGIN : STAGING_BACKEND_ORIGIN;
const channel = store ? 'appstore-production' : sandbox ? 'ios-sandbox' : 'testflight-staging';
const marker = `<meta name="airport-chaos-channel" content="${channel}"`;
if (!read(join(root, 'client/dist/index.html')).includes(marker)) throw new Error('Expected matching iOS web assets.');

const parent = join(root, '.cache/internal');
mkdirSync(parent, { recursive: true });
const output = mkdtempSync(join(parent, store ? 'AppStore-' : sandbox ? 'IosSandbox-' : 'TestFlight-'));
function copy(source, dest = source) {
  cpSync(join(root, source), join(output, dest), {
    recursive: true, mode: constants.COPYFILE_FICLONE, force: false, errorOnExist: true,
  });
}

for (const name of ['package.json', 'capacitor.config.ts', 'ios/verify-testflight.sh', `ios/${channel}.xcconfig`,
  'ios/App/App.xcodeproj/project.pbxproj', 'ios/App/CapApp-SPM/Package.swift', 'ios/App/CapApp-SPM/Sources',
  'ios/App/App/AppDelegate.swift', 'ios/App/App/SceneDelegate.swift', 'ios/App/App/SecureSessionTransport.swift',
  'ios/App/App/Assets.xcassets', 'ios/App/App/Base.lproj', 'ios/App/App/App.entitlements',
  'ios/App/App/Info.plist', 'ios/App/App/PrivacyInfo.xcprivacy']) copy(name);

if (commercial) {
  const manifest = read('ios/commercial-auth/Package.swift');
  mkdirSync(join(output, 'native-auth'));
  writeFileSync(join(output, 'native-auth/Package.swift'), sandbox
    ? manifest.replace('.define("AIRPORT_CHAOS_COMMERCIAL")', '.define("AIRPORT_CHAOS_COMMERCIAL"), .define("AIRPORT_CHAOS_AD_TEST")')
    : manifest);
  for (const file of ['NativeRewardedAdPlugin.swift', 'NativePurchasePlugin.swift']) {
    copy('native-auth/ios/Sources/NativeAuthPlugin/' + file, 'native-auth/Sources/' + file);
  }
  copy('ios/AirportChaosAgePolicy.swift', 'native-auth/Sources/AirportChaosAgePolicy.swift');
  copy('ios/AirportChaosAgePlugin.swift', 'native-auth/Sources/AirportChaosAgePlugin.swift');
} else copy('ios/testflight-auth/Package.swift', 'native-auth/Package.swift');
copy('native-auth/ios/Sources/NativeAuthPlugin/NativeAuthPlugin.swift', 'native-auth/Sources/NativeAuthPlugin.swift');
for (const dir of ['node_modules', 'client']) symlinkSync(join(root, dir), join(output, dir), 'dir');

// Preserve exact locked revisions for the sign-in graph. The ordinary v3
// origin hash belongs to a different graph, so use SwiftPM's v2 pin format.
const lock = 'ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved';
const expected = new Set(['app-check', 'appauth-ios', 'capacitor-swift-pm', 'googlesignin-ios',
  'googleutilities', 'gtm-session-fetcher', 'gtmappauth', 'interop-ios-for-google-sdks', 'promises']);
if (commercial) {
  expected.add('swift-package-manager-google-mobile-ads');
  expected.add('swift-package-manager-google-user-messaging-platform');
}
const pins = JSON.parse(read(join(root, lock))).pins.filter(pin => expected.has(pin.identity));
if (new Set(pins.map(pin => pin.identity)).size !== expected.size) throw new Error('Missing internal Swift package pins.');
mkdirSync(resolve(output, lock, '..'), { recursive: true });
writeFileSync(join(output, lock), JSON.stringify({ pins, version: 2 }, null, 2) + '\n');

execFileSync(process.execPath, [join(root, 'node_modules/@capacitor/cli/bin/capacitor'), 'copy', 'ios'],
  { cwd: output, stdio: 'inherit' });
const app = join(output, 'ios/App/App');
const path = join(app, 'capacitor.config.json');
const config = JSON.parse(read(path));
if (!read(join(app, 'public/index.html')).includes(marker) || config.server?.url ||
    config.ios?.limitsNavigationsToAppBoundDomains !== true) {
  throw new Error('Expected local iOS assets and app-bound navigation.');
}
const allowed = ['AirportChaosNativeAuthPlugin', 'HapticsPlugin', 'CAPNetworkPlugin', 'SharePlugin'];
if (!allowed.every(name => config.packageClassList.includes(name))) throw new Error('Required iOS plugin missing.');
if (commercial) {
  prepareLegacyImages(output);
  allowed.push('AirportChaosNativePurchasePlugin', 'AirportChaosNativeRewardedAdPlugin', 'AirportChaosAgePlugin');
  // GMA uses a separate WebView. Limit the game WebView through the native
  // navigation delegate, a local-only script policy and no subframes instead.
  config.ios.limitsNavigationsToAppBoundDomains = false;
}
prepareDeclarations(app, { commercial, sandbox, callbacks });
// Limit WebKit fetch, XHR and WebSocket even if a future caller skips the bridge.
const entry = join(app, 'public/index.html');
const html = read(entry);
if (!html.includes('<head>')) throw new Error('Missing internal document head.');
const restrictions = commercial ? "script-src 'self' 'wasm-unsafe-eval'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; " : '';
const connections = restrictions + `connect-src 'self' blob: data: ${origin} ${origin.replace('https:', 'wss:')}` +
  (store ? ` ${STAGING_BACKEND_ORIGIN.replace('https:', 'wss:')}` : '');
writeFileSync(entry, html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${connections}">`));
config.packageClassList = allowed;
config[store ? 'airportChaosAppStoreOrigin' : sandbox ? 'airportChaosSandboxOrigin' : 'airportChaosInternalOrigin'] = origin;
writeFileSync(path, JSON.stringify(config, null, 2) + '\n');
console.log(output);
