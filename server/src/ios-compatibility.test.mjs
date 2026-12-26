import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import postcss from 'postcss';
import ts from 'typescript';
import viteConfig from '../../client/vite.config.ts';

const source = readFileSync(new URL('../../client/src/ios-compatibility.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
} }).outputText;

function legacyWebKit() {
  const context = createContext({ exports: {}, DOMException, Event });
  runInContext(`
    delete Array.prototype.at;
    delete Object.hasOwn;
    class AbortSignal { aborted = false; }
    class AbortController {
      signal = new AbortSignal();
      abort(reason) { this.signal.reason = reason; this.signal.aborted = true; }
    }
    let fire;
    function setTimeout(callback) { fire = callback; }
  `, context);
  runInContext(code, context);
  return context;
}

test('early WebKit fallbacks activate only on launch, preserving modern implementations and other channels', () => {
  const context = legacyWebKit();
  const evaluate = script => runInContext(script, context);
  assert.equal(evaluate('Object.hasOwn || [].at || AbortSignal.timeout'), undefined);
  const { installIosCompatibility, compatibleDialog } = context.exports;
  const panel = {};
  assert.equal(compatibleDialog(panel), panel);
  assert.equal(panel.showModal, undefined);
  installIosCompatibility();
  assert.equal(evaluate('Object.hasOwn({value:0},"value") && !Object.hasOwn({},"constructor")'), true);
  assert.equal(evaluate('[1,2,3].at(-1)'), 3);
  assert.equal(evaluate('[1,2,3].at(-4)'), undefined);
  assert.equal(evaluate('Object.keys(Array.prototype).includes("at")'), false);
  const signature = evaluate('[Object.hasOwn, [].at, AbortSignal.timeout, AbortSignal.prototype.throwIfAborted]');
  installIosCompatibility();
  assert.deepEqual(evaluate('[Object.hasOwn, [].at, AbortSignal.timeout, AbortSignal.prototype.throwIfAborted]'), signature);
  const nativeDialog = { showModal() {} };
  const original = nativeDialog.showModal;
  assert.equal(compatibleDialog(nativeDialog).showModal, original);
  const signal = evaluate('AbortSignal.timeout(1000)');
  signal.throwIfAborted();
  evaluate('fire()');
  assert.throws(() => signal.throwIfAborted(), { name: 'TimeoutError' });
  assert.throws(() => evaluate('Object.assign(new AbortSignal(), { aborted: true }).throwIfAborted()'), { name: 'AbortError' });
});

test('layout drafts and titan snapshots remain independent without structuredClone', () => {
  const { installIosCompatibility, clonePlainData } = legacyWebKit().exports;
  installIosCompatibility();
  const original = { joystick: { x: 9 }, pose: [2, 3], extra: undefined };
  const draft = clonePlainData(original);
  draft.joystick.x = 1;
  draft.pose[0] = 0;
  assert.equal(original.joystick.x, 9);
  assert.equal(original.pose[0], 2);
  assert.ok(Object.hasOwn(draft, 'extra'));
});

test('legacy panels block the page, close and reopen without stale backdrops or listeners', () => {
  const context = legacyWebKit();
  const listeners = new Map();
  let closed = 0;
  let focused = 0;
  const element = () => ({
    style: {}, classList: { contains: () => false },
    setAttribute() {}, removeAttribute() {},
    append(child) { child.parent = this; this.lastElementChild = child; },
    replaceWith(child) { this.parent.append(child); },
    remove() { this.parent.lastElementChild = null; },
    querySelector: () => ({ focus() { focused++; } }),
    dispatchEvent(event) { if (event.type === 'close') closed++; },
  });
  const body = element();
  context.document = { body, createElement: element, createComment: element,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name); } };
  context.exports.installIosCompatibility();
  const panel = context.exports.compatibleDialog(element());
  const page = element();
  page.append(panel);
  for (let i = 1; i <= 2; i++) {
    panel.showModal();
    panel.showModal();
    assert.equal(panel.open && !panel.hidden, true);
    assert.equal(body.lastElementChild.lastElementChild, panel);
    assert.equal(focused, i);
    panel.close();
    panel.close();
    assert.equal(!panel.open && panel.hidden, true);
    assert.equal(page.lastElementChild, panel);
    assert.equal(body.lastElementChild, null);
    assert.equal(listeners.size, 0);
    assert.equal(closed, i);
  }
});

test('only commercial iOS builds target iOS 15 and provide conditional viewport fallbacks', async () => {
  for (const mode of ['appstore', 'ios-sandbox', 'production', 'testflight', 'staging']) {
    const { build, css } = viteConfig({ command: 'build', mode });
    if (!['appstore', 'ios-sandbox'].includes(mode)) {
      assert.equal(build.target, undefined);
      assert.equal(css, undefined);
      continue;
    }
    assert.equal(build.target, 'ios15');
    const input = '@media (orientation:landscape){.menu{--h:7.5dvh;height:calc(100dvh - var(--h))}}@keyframes fall{to{top:102dvh}}';
    const result = await postcss(css.postcss.plugins).process(input, { from: undefined });
    assert.match(result.css, /--h:7\.5dvh/);
    assert.match(result.css, /@supports not \(height: 1dvh\)\s*\{\.menu\{--h:7\.5vh;height:calc\(100vh - var\(--h\)\)/);
    assert.match(result.css, /top:102vh;top:102dvh/);
  }
});
