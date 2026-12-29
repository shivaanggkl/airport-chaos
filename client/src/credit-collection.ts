/** Shared hourly and mission coin flight. Presentation only. */
export class CreditCollection {
  constructor(private readonly creditMark: HTMLElement, private readonly write: (amount: number) => void) {}
  finished: Promise<void> = Promise.resolve();
  private resolve?: () => void;
  private creditAnimationFrame?: number;
  creditAnimationTarget?: number;
  private readonly creditParticles: HTMLImageElement[] = [];

  animateCreditsEarned(source: DOMRect, previousBalance: number, newBalance: number): number {
    this.stop();
    const target = this.creditMark.getBoundingClientRect();
    if (newBalance <= previousBalance || document.hidden ||
      source.width <= 0 || target.width <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    const startX = source.left + source.width / 2;
    const startY = source.top + source.height / 2;
    const endX = target.left + target.width / 2;
    const endY = target.top + target.height / 2;
    for (let index = 0; index < 5; index += 1) {
      const coin = document.createElement('img');
      coin.src = '/media/hub/credits.avif';
      coin.alt = '';
      coin.setAttribute('aria-hidden', 'true');
      coin.className = 'app-shell-credit-flight';
      document.body.append(coin);
      this.creditParticles.push(coin);
    }
    this.creditAnimationTarget = newBalance;
    this.write(previousBalance);
    this.finished = new Promise(resolve => { this.resolve = resolve; });
    const startedAt = performance.now();
    const flightDuration = 850;
    const countDuration = 470;
    let landed = false;
    const frame = (now: number): void => {
      if (this.creditAnimationTarget !== newBalance) return;
      const elapsed = now - startedAt;
      this.creditParticles.forEach((coin, index) => {
        const progress = Math.max(0, Math.min(1, (elapsed - index * 55) / (flightDuration - 4 * 55)));
        const eased = 1 - (1 - progress) ** 3;
        const x = startX + (endX - startX) * eased + (index - 2) * 7 * (1 - eased);
        const y = startY + (endY - startY) * eased - Math.sin(Math.PI * eased) * 45;
        coin.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${0.7 + 0.4 * Math.sin(Math.PI * progress)})`;
        coin.style.opacity = String(elapsed < index * 55 ? 0 : Math.min(1, progress * 5, (1 - progress) * 6));
      });
      if (elapsed >= flightDuration) {
        if (!landed) {
          landed = true;
          this.creditMark.classList.add('is-credit-landing');
        }
        const countProgress = Math.min(1, (elapsed - flightDuration) / countDuration);
        const easedCount = 1 - (1 - countProgress) ** 3;
        this.write(Math.round(previousBalance + (newBalance - previousBalance) * easedCount));
      }
      if (elapsed >= flightDuration + countDuration) { this.stop(); return; }
      this.creditAnimationFrame = window.requestAnimationFrame(frame);
    };
    this.creditAnimationFrame = window.requestAnimationFrame(frame);
    return flightDuration + countDuration + 100;
  }

  stop(): void {
    if (this.creditAnimationFrame !== undefined) window.cancelAnimationFrame(this.creditAnimationFrame);
    this.creditAnimationFrame = undefined;
    if (this.creditAnimationTarget !== undefined) this.write(this.creditAnimationTarget);
    this.creditAnimationTarget = undefined;
    this.creditMark.classList.remove('is-credit-landing');
    this.creditParticles.splice(0).forEach(coin => coin.remove());
    this.resolve?.();
    this.resolve = undefined;
  }
}
