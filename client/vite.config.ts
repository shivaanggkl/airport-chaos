import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import type { Plugin as CssPlugin } from 'postcss';
import { policyPage } from '../server/src/legal-pages.ts';
import { readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRODUCTION_BACKEND_ORIGIN, STAGING_BACKEND_ORIGIN } from '../shared/native-transport.mjs';
import { publicSponsorshipEnabled } from '../shared/advertising-packages.mjs';
import sonnissSelection from '../scripts/audio/sonniss-selection.json';
import { audioClips } from './src/audio-clips';

function publicPageMiddleware(request: Connect.IncomingMessage, response: Connect.ServerResponse, next: Connect.NextFunction): void {
  if (request.method !== 'GET' && request.method !== 'HEAD') { next(); return; }
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  if (pathname === '/advertise' || pathname === '/sponsors' || /^\/sponsors\/[0-9a-f-]{36}$/.test(pathname)) {
    request.url = '/advertise.html';
    next(); return;
  }
  const page = policyPage(pathname);
  if (!page) { next(); return; }
  response.statusCode = 200;
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
  response.end(request.method === 'HEAD' ? undefined : page);
}

const publicPages = (): Plugin => ({
  name: 'airport-chaos-public-pages',
  configureServer(server) { server.middlewares.use(publicPageMiddleware); },
  configurePreviewServer(server) { server.middlewares.use(publicPageMiddleware); },
});

const lightweightIos = (mode: string) => mode === 'testflight' || mode === 'ios-sandbox' || mode === 'appstore';
const commercialIos = (mode: string) => mode === 'ios-sandbox' || mode === 'appstore';

// CSS variables accept unknown units, so duplicating declarations before the
// originals would still break layouts on WebKit 15.0–15.3.
const iosViewportFallback: CssPlugin = {
  postcssPlugin: 'airport-chaos-ios-viewport',
  OnceExit(root, { postcss }) {
    root.walkRules(rule => {
      const fallback = postcss.rule({ selector: rule.selector });
      for (const declaration of [...rule.nodes]) {
        if (declaration.type !== 'decl' || !/\ddvh\b/.test(declaration.value)) continue;
        const value = declaration.value.replace(/(\d)dvh\b/g, '$1vh');
        if (rule.parent?.type === 'atrule' && rule.parent.name.endsWith('keyframes')) {
          declaration.cloneBefore({ value });
        } else fallback.append(declaration.clone({ value }));
      }
      if (fallback.nodes.length) rule.after(postcss.atRule({ name: 'supports', params: 'not (height: 1dvh)' }).append(fallback));
    });
  },
};

const releaseChecks = (): Plugin => ({
  name: 'airport-chaos-release-checks',
  apply: 'build',
  configResolved({ isProduction, mode, envDir }) {
    if (!isProduction) throw new Error('Release builds require production settings.');
    if (lightweightIos(mode) && publicSponsorshipEnabled) throw new Error('Lightweight iOS requires sponsorships off.');
    const env = loadEnv(mode, envDir, 'VITE_');
    if (!['production', 'staging', 'testflight', 'appstore', 'ios-sandbox'].includes(mode)) throw new Error('Unknown release build mode.');
    const expected = mode === 'staging' || mode === 'testflight' || mode === 'ios-sandbox' ? STAGING_BACKEND_ORIGIN : PRODUCTION_BACKEND_ORIGIN;
    if (env.VITE_NATIVE_BACKEND_ORIGIN && env.VITE_NATIVE_BACKEND_ORIGIN !== expected) {
      throw new Error('VITE_NATIVE_BACKEND_ORIGIN does not match the build mode.');
    }
    if (mode !== 'staging' && env.VITE_STAGING_TOKEN_STORE_PREVIEW === 'true') {
      throw new Error('Token store preview requires an explicit staging build.');
    }
  },
  writeBundle({ dir }, bundle) {
    // Vite copies public/ verbatim. Only prune retired media from the generated output.
    if (!dir || resolve(dir) !== resolve(import.meta.dirname, 'dist')) throw new Error('Unexpected client build destination.');
    for (const name of ['firehawk-royal-blue-gold', 'firehawk-royal-blue-gold-finish', 'firehawk-crimson-red-gold']) {
      rmSync(resolve(dir, 'assets/models/aircraft', name + '.png'), { force: true });
    }
    const code = Object.values(bundle).map(part => part.type === 'chunk' ? part.code
      : typeof part.source === 'string' ? part.source : '').join('\n');
    // Both native shells copy this directory too. Fail closed on stale exports or a stale ledger.
    const selected = new Set(Object.keys(sonnissSelection).map(key => key + '.m4a'));
    const shipped = readdirSync(resolve(dir, 'audio/sonniss-2026'));
    if (shipped.length !== selected.size || shipped.some(file => !selected.has(file)) ||
        Object.keys(audioClips).length !== selected.size || Object.entries(audioClips).some(([key, clip]) =>
          !selected.has(key + '.m4a') || clip.file !== `/audio/sonniss-2026/${key}.m4a`)) {
      throw new Error('Sonniss audio must match the approved selection and generated ledger.');
    }
    // Capacitor also copies this output. Keep the original GLBs available to the rig tests.
    for (const file of ['monster-arrival.glb', 'armored-apex.glb']) {
      if (code.includes(file)) throw new Error(`Archived monster still referenced in the build: ${file}`);
      rmSync(resolve(dir, 'assets/models/monsters', file), { force: true });
    }
    for (const file of [
      'launch/airport-chaos-launch-poster.jpg', 'launch/airport-chaos-launch.mp4', 'launch/airport-chaos-launch.webm',
      'launch/airport-chaos-loading.avif', 'launch/airport-chaos-loading.jpg', 'launch/airport-chaos-startup.avif',
      'city-journey/mission-dallas-journey.avif', 'city-journey/mission-dallas.jpg',
      'hub/free-fly-globe.png', 'hub/multiplayer-card.jpg',
      'mission-journey/dfw-sky-rush.jpg', 'stories/m19-dr-boss/storyboard-09.jpg',
      'multiplayer/city.png', 'multiplayer/first-to-star.jpg', 'multiplayer/fleet.png', 'multiplayer/modes.jpg',
      'multiplayer/sky-duel-title.svg', 'multiplayer/sky.png', 'multiplayer/squad.png', 'multiplayer/trophy.png',
    ]) {
      if (code.includes(file)) throw new Error(`Retired media still referenced in the build: ${file}`);
      rmSync(resolve(dir, 'media', file), { force: true });
    }
  },
});

export default defineConfig(({ command, mode }) => ({
  // A release must never embed arbitrary local VITE_* values.
  envPrefix: command === 'serve' ? ['VITE_WS_URL'] : mode === 'staging' ? ['VITE_STAGING_TOKEN_STORE_PREVIEW'] : [],
  plugins: [publicPages(), releaseChecks(), lightweightIos(mode) && {
    name: 'ios-release-channel',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'airport-chaos-channel', content: mode === 'appstore' ? 'appstore-production' : mode === 'ios-sandbox' ? 'ios-sandbox' : 'testflight-staging' } }],
  }],
  css: commercialIos(mode) ? { postcss: { plugins: [iosViewportFallback] } } : undefined,
  build: { ...(commercialIos(mode) ? { target: 'ios15' } : {}), rollupOptions: { input: {
    main: resolve(import.meta.dirname, 'index.html'),
    ...(lightweightIos(mode) ? {} : { advertise: resolve(import.meta.dirname, 'advertise.html') }),
  } } },
}));
