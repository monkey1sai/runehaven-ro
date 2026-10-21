/** Browser frame time adapter for the integer-millisecond combat core. */
export class PvpFrameClock {
  private previous: number | null = null;
  private remainder = 0;
  tick(timestamp: number): number {
    const delta = this.previous === null ? 0 : Math.min(100, Math.max(0, timestamp - this.previous));
    this.previous = timestamp;
    const accumulated = delta + this.remainder;
    const wholeMilliseconds = Math.floor(accumulated);
    this.remainder = accumulated - wholeMilliseconds;
    return wholeMilliseconds;
  }
  /** Resume starts a new wall-clock origin; earned sub-ms time is retained. */
  pause(): void { this.previous = null; }
  reset(): void { this.previous = null; this.remainder = 0; }
}
