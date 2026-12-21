// Only the App Store and iOS sandbox entry points install these fallbacks.
// WebKit 15.0–15.3 lacks several APIs used by the lazy gameplay bundle.
let installed = false;

export function installIosCompatibility(): void {
  installed = true;
  const method = (value: Function) => ({ configurable: true, writable: true, value });
  if (typeof Object.hasOwn !== 'function') {
    Object.defineProperty(Object, 'hasOwn', method((target: object, key: PropertyKey) =>
      Object.prototype.hasOwnProperty.call(target, key)));
  }
  if (typeof Array.prototype.at !== 'function') {
    Object.defineProperty(Array.prototype, 'at', method(function (this: unknown[], index: number) {
      const offset = Math.trunc(index) || 0;
      const position = offset < 0 ? this.length + offset : offset;
      return position >= 0 && position < this.length ? this[position] : undefined;
    }));
  }
  if (typeof AbortSignal === 'undefined') return;
  if (typeof AbortSignal.timeout !== 'function') {
    Object.defineProperty(AbortSignal, 'timeout', method((ms: number) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException('Timed out', 'TimeoutError')), ms);
      return controller.signal;
    }));
  }
  if (typeof AbortSignal.prototype.throwIfAborted !== 'function') {
    Object.defineProperty(AbortSignal.prototype, 'throwIfAborted', method(function (this: AbortSignal) {
      if (this.aborted) throw this.reason ?? new DOMException('Aborted', 'AbortError');
    }));
  }
}

// Only for layout records and the plain titan snapshot. Preserve optional
// values without claiming general structured clone / transferable support.
export function clonePlainData<T>(value: T): T {
  if (!installed || typeof structuredClone === 'function') return structuredClone(value);
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(clonePlainData) as T;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clonePlainData(item)])) as T;
}

// Older WKWebView treats <dialog> as an unknown element. Adapt just these
// app panels, keeping their existing close/cancel actions and DOM ownership.
export function compatibleDialog(dialog: HTMLDialogElement): HTMLDialogElement {
  if (!installed || typeof dialog.showModal === 'function' || typeof document === 'undefined') return dialog;
  const backdrop = document.createElement('div');
  backdrop.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;z-index:2147483647;background:rgba(3,19,44,.68)';
  const position = document.createComment('modal');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.open = false;
  dialog.hidden = true;
  const focus = () => dialog.querySelector<HTMLElement>('button:not(:disabled):not([hidden]),a[href],input')?.focus();
  const containFocus = (event: FocusEvent) => {
    if (backdrop === document.body.lastElementChild && !dialog.contains(event.target as Node)) focus();
  };
  dialog.showModal = () => {
    if (dialog.open) return;
    dialog.replaceWith(position);
    backdrop.append(dialog);
    document.body.append(backdrop);
    if (dialog.classList.contains('server-full')) backdrop.style.background = 'transparent';
    if (!dialog.className) dialog.style.background = 'white';
    dialog.open = true;
    dialog.hidden = false;
    dialog.setAttribute('open', '');
    document.addEventListener('focusin', containFocus);
    focus();
  };
  dialog.close = () => {
    if (!dialog.open) return;
    document.removeEventListener('focusin', containFocus);
    dialog.open = false;
    dialog.hidden = true;
    dialog.removeAttribute('open');
    position.replaceWith(dialog);
    backdrop.remove();
    dialog.dispatchEvent(new Event('close'));
  };
  return dialog;
}
