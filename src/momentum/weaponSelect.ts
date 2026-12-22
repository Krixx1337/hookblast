import { WEAPON_ORDER, type WeaponId } from '@hookblast/momentum';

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
  private owned: readonly WeaponId[] = WEAPON_ORDER;
  private wanted: WeaponId = WEAPON_ORDER[0];
  private last?: WeaponId;
  private inHand: WeaponId = WEAPON_ORDER[0];
  private readonly pending: Choice[] = [];

  /** A new level: only `owned` can be picked, in slot order, and `inHand` is where it starts. */
  reset(owned: readonly WeaponId[], inHand: WeaponId): void {
    this.owned = owned;
    this.wanted = this.inHand = inHand;
    this.last = undefined;
    this.pending.length = 0;
  }

  /** Owning more keeps the current choice. */
  own(weapons: readonly WeaponId[]): void { this.owned = weapons; }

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
    const weapon = this.owned[slot];
    if (weapon) this.pick(weapon, trigger);
  }

  cycle(step: number, trigger?: number): void {
    const { owned } = this;
    const index = owned.indexOf(this.wanted) + step;
    this.pick(owned[((index % owned.length) + owned.length) % owned.length], trigger);
  }

  /** Back to the last weapon; before there is one, on to the next. */
  swapBack(trigger?: number): void {
    if (this.last) this.pick(this.last, trigger);
    else this.cycle(1, trigger);
  }

  /** Stops waiting: the newest choice counts from now on. */
  settle(): void {
    this.pending.length = 0;
    this.inHand = this.wanted;
  }

  /** What to send this tick. `actual` is what the world has in hand. */
  next(actual: WeaponId, trigger = Infinity): WeaponId | undefined {
    while (this.pending.length > 0 && this.pending[0].after <= trigger) this.inHand = this.pending.shift()!.weapon;
    return this.inHand === actual ? undefined : this.inHand;
  }
}

/** Browsers report this much `wheelDelta` per notch, whatever the scroll settings. */
const NOTCH = 120;
/** High-resolution wheels split a notch into even parts. Trackpad amounts are uneven. */
const NOTCH_PART = 15;
/** `delta` units per notch in pixel, line and page mode, for browsers without `wheelDelta`. */
const NOTCH_DELTA = [100, 3, 1];
/** A finger can't turn a notched wheel further than this in one go; a free-spinning one can. */
const MAX_RUN_NOTCHES = 6;
const RUN_GAP_MS = 80;
/** A part of a notch turned this long ago no longer counts. */
const PART_GAP_MS = 500;

/** Trackpads: this far is one step, and so is everything up to the next pause. */
const SMOOTH_NOTCHES = 0.5;
const SMOOTH_GAP_MS = 150;

export interface WheelInput {
  delta: number;
  /** The event's `deltaMode`. */
  mode: number;
  /** The event's `wheelDeltaY`, which points the other way from `delta`. */
  wheelDelta?: number;
  /** In ms, from the event itself so that a slow frame can't split a push. */
  time: number;
}

/** Turns wheel events into weapon steps: one per notch, or one per trackpad swipe. */
export class WheelStepper {
  private lastTime = -Infinity;
  private direction = 0;
  private smooth = false;
  /** Of the notch being turned, in `wheelDelta` units. */
  private part = 0;
  private runNotches = 0;
  private swiped = 0;
  private swipeUsed = false;

  /** Signed steps. A slow browser can merge several notches into one event. */
  push({ delta, mode, wheelDelta, time }: WheelInput): number {
    const direction = Math.sign(delta);
    if (direction === 0) return 0;
    const notches = Math.abs(delta) / (NOTCH_DELTA[mode] ?? NOTCH_DELTA[0]);
    const amount = wheelDelta ? Math.abs(wheelDelta) : notches * NOTCH;
    const gap = time - this.lastTime;
    this.lastTime = time;
    const reversed = direction !== this.direction;
    this.direction = direction;
    if (reversed || gap >= SMOOTH_GAP_MS) {
      this.smooth = this.swipeUsed = false;
      this.swiped = 0;
    }
    if (reversed || gap >= PART_GAP_MS) this.part = 0;
    if (reversed || gap >= RUN_GAP_MS) this.runNotches = 0;

    // Mac trackpads always report three times the pixels. One uneven event marks the whole swipe.
    const trackpad = mode === 0 && wheelDelta !== undefined && Math.abs(wheelDelta) === Math.abs(delta) * 3;
    if (trackpad || amount % NOTCH_PART !== 0) this.smooth = true;
    if (this.smooth) {
      this.swiped += notches;
      if (this.swipeUsed || this.swiped < SMOOTH_NOTCHES) return 0;
      this.swipeUsed = true;
      return direction;
    }

    this.part += amount;
    const turned = Math.floor(this.part / NOTCH);
    this.part -= turned * NOTCH;
    const steps = Math.min(turned, MAX_RUN_NOTCHES - this.runNotches);
    this.runNotches += steps;
    if (steps > 0) this.swipeUsed = true;
    return steps > 0 ? direction * steps : 0;
  }
}
