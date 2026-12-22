import { DT } from '@hookblast/momentum';

const MAX_TICKS_PER_FRAME = 5;
/** The last part of a slow-motion moment eases back to full speed. */
const SLOW_RELEASE = 0.4;

/** Fixed-step clock. Hit-stop and slow motion live here so the simulation never knows about them. */
export class FixedLoop {
  private accumulator = 0;
  private freezeLeft = 0;
  private slowLeft = 0;
  private slowSeconds = 1;
  private slowRate = 1;

  get frozen(): boolean { return this.freezeLeft > 0; }

  /** How fast game time runs now, for anything that should slow down with it. */
  get rate(): number {
    if (this.freezeLeft > 0) return 0;
    if (this.slowLeft <= 0) return 1;
    const release = Math.max(0, 1 - this.slowLeft / (this.slowSeconds * SLOW_RELEASE));
    return this.slowRate + (1 - this.slowRate) * release;
  }

  /** Overlapping freezes don't add up: the longest one wins. */
  freeze(seconds: number): void {
    this.freezeLeft = Math.max(this.freezeLeft, seconds);
  }

  /** Runs game time at `rate` for this many real seconds, counted after any freeze. */
  slow(rate: number, seconds: number): void {
    this.slowRate = rate;
    this.slowSeconds = this.slowLeft = seconds;
  }

  reset(): void {
    this.accumulator = 0;
    this.freezeLeft = 0;
    this.slowLeft = 0;
  }

  /** Runs due ticks and returns the 0..1 blend between the last two of them. */
  advance(elapsed: number, tick: () => void): number {
    let time = Math.min(Math.max(0, elapsed), MAX_TICKS_PER_FRAME * DT);
    if (this.freezeLeft > 0) {
      const used = Math.min(this.freezeLeft, time);
      this.freezeLeft -= used;
      time -= used;
      if (this.freezeLeft > 1e-9) return this.accumulator / DT;
      this.freezeLeft = 0;
    }
    const scaled = time * this.rate;
    this.slowLeft = Math.max(0, this.slowLeft - time);
    this.accumulator += scaled;
    for (let ticks = 0; this.accumulator >= DT - 1e-9 && ticks < MAX_TICKS_PER_FRAME; ticks += 1) {
      this.accumulator = Math.max(0, this.accumulator - DT);
      tick();
      if (this.freezeLeft > 0) {
        // Hold on the moment of contact, and resume from it without stepping back.
        this.accumulator = DT;
        break;
      }
    }
    this.accumulator = Math.min(this.accumulator, DT);
    return this.accumulator / DT;
  }
}
