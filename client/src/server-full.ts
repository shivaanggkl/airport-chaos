import { compatibleDialog } from './ios-compatibility';
import { registerUiBackLayer, uiBackPriority } from './ui-back-navigation';

type ServerFullOptions = {
  retry: () => Promise<void>;
  back: () => void;
  retryAfterMs?: number;
};

// Keep the flight recap styling, including its compact landscape layout.
const dialog = compatibleDialog(document.createElement('dialog'));
dialog.className = 'server-full journey-result is-terminal is-failure is-flight-result';
dialog.setAttribute('aria-labelledby', 'server-full-title');
dialog.setAttribute('aria-describedby', 'server-full-message');
dialog.innerHTML = `
  <div class="journey-result-card game-card-frame">
    <h2 id="server-full-title">SERVER FULL</h2>
    <div id="server-full-message" data-journey-result-detail>All spots are taken. Please try again in a moment.</div>
    <div class="journey-result-actions">
      <button type="button" data-journey-primary>TRY AGAIN</button>
      <button type="button" data-journey-exit>BACK</button>
    </div>
  </div>`;
const retry = dialog.querySelector<HTMLButtonElement>('[data-journey-primary]')!;
let current: ServerFullOptions | undefined;
let cooldown: number | undefined;

export function showServerFull(options: ServerFullOptions): void {
  current = { ...options };
  window.clearTimeout(cooldown);
  retry.disabled = true;
  cooldown = window.setTimeout(() => { retry.disabled = false; }, Math.max(5_000, options.retryAfterMs || 0));
  if (!dialog.open) {
    document.body.append(dialog);
    dialog.showModal();
  }
}

export function closeServerFull(): void {
  current = undefined;
  window.clearTimeout(cooldown);
  dialog.close();
  dialog.remove();
}

function back(): void {
  const pending = current;
  closeServerFull();
  pending?.back();
}

retry.addEventListener('click', async () => {
  if (!current || retry.disabled) return;
  const pending = current;
  retry.disabled = true;
  try {
    await pending.retry();
    // Back or a fresh rejection may already have replaced this request.
    if (current === pending) closeServerFull();
  } catch {
    if (current === pending) showServerFull(pending);
  }
});
dialog.querySelector('[data-journey-exit]')!.addEventListener('click', back);
dialog.addEventListener('cancel', event => { event.preventDefault(); back(); });
registerUiBackLayer({
  id: 'server-full', priority: uiBackPriority.blockingModal + 40,
  isActive: () => dialog.open, close: back,
});
