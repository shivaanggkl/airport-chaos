import assert from 'node:assert/strict';
import test from 'node:test';
import type { WebGLRenderer } from 'three';
import { ownRenderer } from '../../client/src/renderer-lifetime.js';

test('only discarded documents and superseded views release their renderer', () => {
  const target = new EventTarget();
  const hide = (persisted: boolean) => target.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }));
  const releases: string[] = [];
  function renderer(name: string, lost = false): WebGLRenderer {
    return {
      dispose() { releases.push(name + ':dispose'); },
      getContext: () => ({ isContextLost: () => lost }),
      forceContextLoss() { releases.push(name + ':lose'); },
    } as unknown as WebGLRenderer;
  }
  const previous = globalThis.window;
  globalThis.window = target as Window & typeof globalThis;
  try {
    const releaseMenu = ownRenderer(renderer('menu'));
    ownRenderer(renderer('game'));
    ownRenderer(renderer('lost', true));
    hide(true);
    assert.deepEqual(releases, []);
    releaseMenu();
    releaseMenu();
    hide(true);
    assert.deepEqual(releases, ['menu:dispose', 'menu:lose']);
    hide(false);
    hide(false);
    assert.deepEqual(releases, ['menu:dispose', 'menu:lose', 'game:dispose', 'game:lose', 'lost:dispose']);
  } finally {
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'window');
    else globalThis.window = previous;
  }
});
