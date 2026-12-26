const FINISH_SECONDS = 1.05;
const MONSTER_FINISH_SECONDS = 1.25;

export type CrashSurface = 'transport' | 'ground' | 'obstacle' | 'runway' | 'monster';

/** Keeps the result screen behind the shared, immediate aircraft blast. */
export class CrashSequence {
  private elapsed = 0;
  private blasted = false;

  constructor(readonly attemptId: string, readonly surface: CrashSurface) {}

  update(delta: number): { blast: boolean; complete: boolean; flash: number } {
    const finish = this.surface === 'monster' ? MONSTER_FINISH_SECONDS : FINISH_SECONDS;
    this.elapsed = Math.min(finish, this.elapsed + Math.max(0, delta));
    const blast = !this.blasted;
    if (blast) this.blasted = true;
    const flash = Math.max(0, 1 - this.elapsed / .28) * .72;
    return { blast, complete: this.elapsed >= finish, flash };
  }
}
