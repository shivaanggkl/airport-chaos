// Secondary touch pointers do not consistently synthesize a native click.
export function bindGameplayTap(element: HTMLElement, activate: () => void): void {
  let pointer: { id: number; x: number; y: number } | undefined;
  let lastTouchUp = -Infinity;
  element.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') {
      lastTouchUp = -Infinity;
      return;
    }
    event.preventDefault();
    if (pointer !== undefined) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try { element.setPointerCapture(pointer.id); } catch { /* Touch normally has implicit capture. */ }
  });
  const cancel = (event: PointerEvent) => {
    if (event.pointerId === pointer?.id) pointer = undefined;
  };
  element.addEventListener('pointercancel', cancel);
  element.addEventListener('lostpointercapture', cancel);
  window.addEventListener('pointerup', cancel);
  window.addEventListener('pointercancel', cancel);
  element.addEventListener('pointerup', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const start = pointer;
    pointer = undefined;
    event.preventDefault();
    lastTouchUp = performance.now();
    const bounds = element.getBoundingClientRect();
    if (!element.matches(':disabled') && Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 16 &&
        event.clientX >= bounds.left && event.clientX <= bounds.right &&
        event.clientY >= bounds.top && event.clientY <= bounds.bottom) activate();
  });
  // A tap can open a menu under the finger. Cancel the native click at its
  // source so it cannot land on the new menu's Back button instead.
  element.addEventListener('touchend', event => {
    if (event.cancelable && performance.now() - lastTouchUp < 650) event.preventDefault();
  }, { passive: false });
  element.addEventListener('click', event => {
    // Some Safari versions dispatch a MouseEvent for a tap instead of PointerEvent.
    // Keyboard and scripted clicks have detail zero. Mouse pointerdown clears the guard.
    if ((event.detail > 0 || ('pointerType' in event && event.pointerType === 'touch')) && performance.now() - lastTouchUp < 650) {
      event.preventDefault();
      return;
    }
    activate();
  });
}
