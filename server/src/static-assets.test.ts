import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptsGzip } from './static-assets.js';

test('static compression respects client support and explicit gzip exclusions', () => {
  for (const value of [undefined, '', 'identity', 'br, deflate', 'gzip;q=0', '*;q=1, gzip;q=0.0'])
    assert.equal(acceptsGzip(value), false);
  for (const value of ['gzip', 'br, GZip', 'gzip; q=0.5, br', '*'])
    assert.equal(acceptsGzip(value), true);
});
