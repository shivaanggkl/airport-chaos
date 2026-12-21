import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

// iOS 15 WebKit has no AVIF decoder. Work only on the fresh Capacitor copy,
// including Vite's hashed imports, HTML, CSS and interpolated JS paths.
export function prepareLegacyImages(output) {
  const root = join(output, 'ios/App/App/public');
  const channel = /^AppStore-[a-zA-Z0-9]{6}$/.test(basename(output)) ? 'appstore-production'
    : /^IosSandbox-[a-zA-Z0-9]{6}$/.test(basename(output)) ? 'ios-sandbox' : undefined;
  if (!channel || realpathSync(root) !== join(realpathSync(output), 'ios/App/App/public') ||
      !readFileSync(join(root, 'index.html'), 'utf8').includes(`<meta name="airport-chaos-channel" content="${channel}"`)) {
    throw new Error('Expected an isolated commercial iOS project.');
  }
  const entries = readdirSync(root, { recursive: true, withFileTypes: true });
  if (entries.some(file => file.isSymbolicLink())) throw new Error('Expected self-contained iOS assets.');
  const files = entries.filter(file => file.isFile()).map(file => join(file.parentPath, file.name));
  const images = files.filter(file => file.endsWith('.avif'));
  const png = file => file.replace(/\.avif$/, '.ios15.png');
  const refs = [];
  for (const path of files.filter(file => /\.(?:[cm]?js|css|html|json|svg)$/.test(file))) {
    const text = readFileSync(path, 'utf8');
    if (/image\/avif/i.test(text)) throw new Error('Inline AVIF needs an iOS-compatible format.');
    if (text.includes('.avif')) refs.push([path, text.replaceAll('.avif', '.ios15.png')]);
  }
  if (!images.length || !refs.length || images.some(file => existsSync(png(file)))) {
    throw new Error('Unexpected commercial iOS image inventory.');
  }
  const cache = join(output, 'ImageModules');
  mkdirSync(cache);
  execFileSync('/usr/bin/xcrun', ['swift', '-module-cache-path', cache,
    resolve(import.meta.dirname, 'LegacyImages.swift'), ...images], {
    env: { PATH: process.env.PATH, HOME: output, TMPDIR: cache, CLANG_MODULE_CACHE_PATH: cache },
    stdio: 'inherit',
  });
  const total = paths => paths.reduce((sum, path) => sum + statSync(path).size, 0);
  const original = total(images), converted = total(images.map(png));
  for (const [path, text] of refs) writeFileSync(path, text);
  for (const file of images) unlinkSync(file);
  return { count: images.length, original, converted };
}
