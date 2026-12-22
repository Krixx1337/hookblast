const STEP = 1 / 60;
/** After a long stall the game slows down instead of racing to catch up. */
const LONGEST_FRAME = 0.1;

/** Turns uneven frames into even 60 Hz steps. */
export class Clock {
  private owed = 0;

  reset(): void { this.owed = 0; }

  /** Runs the steps that are due at `rate` × normal speed. Returns the 0–1 blend towards the next one. */
  advance(seconds: number, rate: number, step: () => boolean): number {
    this.owed += Math.min(Math.max(0, seconds), LONGEST_FRAME) * rate;
    // The small margin keeps 60 Hz screens from skipping a step now and then.
    while (this.owed >= STEP - 1e-6) {
      this.owed = Math.max(0, this.owed - STEP);
      if (!step()) {
        this.owed = 0;
        break;
      }
    }
    return Math.min(1, this.owed / STEP);
  }
}
