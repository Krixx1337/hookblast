import { WEAPONS, type WeaponId } from '@hookblast/momentum';

const ORDER: readonly WeaponId[] = WEAPONS.map(({ id }) => id);

interface Choice {
  weapon: WeaponId;
  /** Trigger changes that came before this choice; it waits for those. */
  after: number;
}

/**
 * The weapon the player wants in hand. It is a wish, not an event: it is sent
 * until the world agrees, so a choice made during hit-stop or a respawn holds.
 */
export class WeaponSelector {
  private wanted: WeaponId = ORDER[0];
  private last?: WeaponId;
  private inHand: WeaponId = ORDER[0];
  private readonly pending: Choice[] = [];

  /** `trigger` counts trigger changes so far, which keeps "fire, swap, fire" in order. */
  pick(weapon: WeaponId, trigger = 0): void {
    if (weapon === this.wanted) return;
    this.last = this.wanted;
    this.wanted = weapon;
    const newest = this.pending.at(-1);
    if (newest?.after === trigger) newest.weapon = weapon;
    else this.pending.push({ weapon, after: trigger });
  }

  pickSlot(slot: number, trigger?: number): void {
    const weapon = ORDER[slot];
    if (weapon) this.pick(weapon, trigger);
  }

  cycle(step: number, trigger?: number): void {
    const index = ORDER.indexOf(this.wanted) + step;
    this.pick(ORDER[((index % ORDER.length) + ORDER.length) % ORDER.length], trigger);
  }

  /** Back to the last weapon; before there is one, on to the next. */
  swapBack(trigger?: number): void {
    if (this.last) this.pick(this.last, trigger);
    else this.cycle(1, trigger);
  }

  /** What to send this tick. `actual` is what the world has in hand. */
  next(actual: WeaponId, trigger = Infinity): WeaponId | undefined {
    while (this.pending.length > 0 && this.pending[0].after <= trigger) this.inHand = this.pending.shift()!.weapon;
    return this.inHand === actual ? undefined : this.inHand;
  }
}

const LINE_PIXELS = 34;
const PAGE_PIXELS = 100;
/** One event this large is a whole notch of an ordinary wheel. */
const NOTCH_PIXELS = 50;
const NOTCH_GAP_MS = 40;
/** Small events come from trackpads and smooth wheels. They pause less clearly. */
const SMOOTH_GAP_MS = 150;

/**
 * Turns wheel events into single steps. Everything closer together than a
 * person can click notches counts as one push, so trackpad glide and a
 * free-spinning wheel move one weapon, not ten.
 */
export class WheelStepper {
  private lastTime = -Infinity;
  private travelled = 0;
  private stepped = false;

  /** `time` in ms, from the event itself so that a slow frame can't split a push. Returns -1, 0 or 1. */
  push(delta: number, mode: number, time: number): number {
    const pixels = delta * (mode === 1 ? LINE_PIXELS : mode === 2 ? PAGE_PIXELS : 1);
    if (pixels === 0) return 0;
    const gap = Math.abs(pixels) >= NOTCH_PIXELS ? NOTCH_GAP_MS : SMOOTH_GAP_MS;
    const reversed = this.travelled !== 0 && Math.sign(pixels) !== Math.sign(this.travelled);
    if (time - this.lastTime >= gap || reversed) {
      this.travelled = 0;
      this.stepped = false;
    }
    this.lastTime = time;
    this.travelled += pixels;
    if (this.stepped || Math.abs(this.travelled) < NOTCH_PIXELS) return 0;
    this.stepped = true;
    return Math.sign(pixels);
  }
}
