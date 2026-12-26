// One-way deployment barrier. The successor (or a verified restart of this
// image) resumes the normal schedulers against their original persisted dates.
export class DeploymentDrain {
  private timers = new Set<NodeJS.Timeout>();
  private pending = 0;
  private finish?: () => void;
  private stopped?: Promise<void>;
  paused = false;

  // Register the timer once, without adding a check to its hot callback.
  every(task: () => void, ms: number) {
    if (!this.paused) this.timers.add(setInterval(task, ms));
  }

  later(task: () => void, ms: number) {
    if (this.paused) return;
    const timer = setTimeout(() => { this.timers.delete(timer); task(); }, ms);
    this.timers.add(timer);
  }

  // Count the handler's promise, even if the client closes its socket early.
  track(operation: Promise<void>) {
    this.pending++;
    void operation.finally(() => {
      if (--this.pending === 0) this.finish?.();
    });
  }

  stop(workers: () => Promise<void>) {
    this.paused = true;
    return this.stopped ??= this.drain(workers);
  }

  private async drain(workers: () => Promise<void>) {
    if (this.pending) await new Promise<void>(resolve => { this.finish = resolve; });
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    await workers();
  }
}
