/**
 * Fixed-duration window of monotonic timestamps (ms). Used for RPS and error-rate baselines.
 */
export class TimeWindow {
  private readonly windowMs: number;
  private readonly times: number[] = [];

  constructor(windowMs: number) {
    this.windowMs = windowMs;
  }

  /** Current count after pruning expired entries. */
  add(now: number): number {
    this.prune(now);
    this.times.push(now);
    return this.times.length;
  }

  count(now: number): number {
    this.prune(now);
    return this.times.length;
  }

  private prune(now: number): void {
    const cutoff = now - this.windowMs;
    while (this.times.length > 0 && this.times[0]! < cutoff) {
      this.times.shift();
    }
  }
}
