import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareLegacyImages } from '../../ios/legacy-images.mjs';

function fixture(t, channel = 'ios-sandbox') {
  const output = mkdtempSync(join(tmpdir(), 'IosSandbox-'));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const root = join(output, 'ios/App/App/public');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'index.html'), `<meta name="airport-chaos-channel" content="${channel}"><img src="logo.avif">`);
  copyFileSync('client/public/brand/airport-chaos-logo-transparent.avif', join(root, 'logo.avif'));
  return { output, root };
}

test('legacy image packaging rejects the internal channel, collisions and inline AVIF', t => {
  assert.throws(() => prepareLegacyImages(fixture(t, 'testflight-staging').output), /isolated commercial/);
  const { output, root } = fixture(t);
  writeFileSync(join(root, 'logo.ios15.png'), 'existing');
  assert.throws(() => prepareLegacyImages(output), /inventory/);
  assert.equal(readFileSync(join(root, 'logo.ios15.png'), 'utf8'), 'existing');
  writeFileSync(join(root, 'entry.js'), 'const picture = "data:image/avif;base64,inline"');
  assert.throws(() => prepareLegacyImages(output), /Inline AVIF/);
  assert.ok(existsSync(join(root, 'logo.avif')));
});

test('iOS 15 verifies transparent pixels and rewrites generated HTML, CSS and dynamic URLs', {
  skip: process.platform !== 'darwin',
}, t => {
  const { root, output } = fixture(t);
  writeFileSync(join(root, 'entry.js'), 'const image = `${name}.avif`');
  writeFileSync(join(root, 'style.css'), '.logo { background:url(logo.avif) }');
  writeFileSync(join(root, 'logo.png'), 'existing fallback');
  const stats = prepareLegacyImages(output);
  assert.equal(stats.count, 1);
  assert.ok(stats.converted > 0);
  assert.ok(!existsSync(join(root, 'logo.avif')));
  assert.equal(readFileSync(join(root, 'logo.png'), 'utf8'), 'existing fallback');
  assert.equal(readFileSync(join(root, 'logo.ios15.png')).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  for (const path of ['index.html', 'entry.js', 'style.css']) {
    const text = readFileSync(join(root, path), 'utf8');
    assert.match(text, /\.ios15\.png/);
    assert.doesNotMatch(text, /\.avif/);
  }
});
