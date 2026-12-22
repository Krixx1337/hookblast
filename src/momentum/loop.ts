/** Mirrors the simulation contract: one step is exactly 1/60 s. */
export const TICK = 1 / 60;
const MAX_TICKS_PER_FRAME = 5;

/** Fixed-step clock. Hit-stop lives here so the simulation never knows about it. */
export class FixedLoop {
  private accumulator = 0;
  private freezeLeft = 0;

  get frozen(): boolean { return this.freezeLeft > 0; }

  /** Overlapping freezes don't add up: the longest one wins. */
  freeze(seconds: number): void {
    this.freezeLeft = Math.max(this.freezeLeft, seconds);
  }

  reset(): void {
    this.accumulator = 0;
    this.freezeLeft = 0;
  }

  /** Runs due ticks and returns the 0..1 blend between the last two of them. */
  advance(elapsed: number, tick: () => void): number {
    let time = Math.min(Math.max(0, elapsed), MAX_TICKS_PER_FRAME * TICK);
    if (this.freezeLeft > 0) {
      const used = Math.min(this.freezeLeft, time);
      this.freezeLeft -= used;
      time -= used;
      if (this.freezeLeft > 1e-9) return this.accumulator / TICK;
      this.freezeLeft = 0;
    }
    this.accumulator += time;
    for (let ticks = 0; this.accumulator >= TICK - 1e-9 && ticks < MAX_TICKS_PER_FRAME; ticks += 1) {
      this.accumulator = Math.max(0, this.accumulator - TICK);
      tick();
      if (this.freezeLeft > 0) {
        // Hold on the moment of contact, and resume from it without stepping back.
        this.accumulator = TICK;
        break;
      }
    }
    this.accumulator = Math.min(this.accumulator, TICK);
    return this.accumulator / TICK;
  }
}
