/** Seconds to take in your own splash before the rest hurries by. */
const BEAT = 1.3;
/** Whoever goes down shooting doesn't mean to stay. */
const REFLEX = 0.5;
const HOLD_TO_SKIP = 0.3;
const FAST = 8;

export interface Watching {
  /** Every person playing is out. */
  out: boolean;
  /** One person against bots. Nobody else could want to see it at normal speed. */
  alone: boolean;
  /** There is water to throw balloons from. */
  duck: boolean;
  jump: boolean;
  fire: boolean;
}

/** What to offer: `stay` to join in as a duck, or `skip` with how far the button has been held, 0 to 1. */
export type Offer = { kind: 'stay' } | { kind: 'skip'; held: number };

/** What happens to the clock while the round goes on without any people in it. */
export class Waiting {
  offer?: Offer;
  private since = 0;
  private held = 0;
  private stays = false;
  /** Buttons may still be down from the fall itself. Only a new press counts. */
  private jumpReady = false;
  private fireReady = false;

  reset(): void {
    this.offer = undefined;
    this.since = this.held = 0;
    this.stays = this.jumpReady = this.fireReady = false;
  }

  /** Returns how many times faster the round should run. */
  update(seconds: number, { out, alone, duck, jump, fire }: Watching): number {
    if (!out) {
      this.reset();
      return 1;
    }
    this.since += seconds;
    this.jumpReady ||= !jump;
    this.fireReady ||= !fire && this.since > REFLEX;
    this.held = this.jumpReady && jump ? this.held + seconds : 0;
    if (duck && fire && this.fireReady) this.stays = true;
    const skipping = this.held >= HOLD_TO_SKIP;
    if (alone && !this.stays) {
      this.offer = duck ? { kind: 'stay' } : undefined;
      return skipping || this.since > BEAT ? FAST : 1;
    }
    this.offer = { kind: 'skip', held: Math.min(1, this.held / HOLD_TO_SKIP) };
    return skipping ? FAST : 1;
  }
}
