import type { Vec2 } from '@hookblast/physics';

/**
 * Without raw input Chromium on Windows puts the hidden cursor back in the middle whenever it is within 15% of the
 * window's edge. When that lands late, the page hears of a jump out and one back, each over a third of the window.
 * The leash swallows the first, so the second would throw the crosshair across. This share of the window is no hand.
 */
const WARP = 0.3;
/** Milliseconds between tries. Browsers refuse a new lock for about a second after Escape ended the last one. */
const RETRY = 400;

/** One event holds every movement since the last frame. Taken apart, a slow frame doesn't make a flick look like a warp. */
function partsOf(event: PointerEvent): readonly PointerEvent[] {
  const parts = event.getCoalescedEvents?.() ?? [];
  const sum = (axis: 'movementX' | 'movementY') => parts.reduce((total, part) => total + part[axis], 0);
  // Not every browser fills these in.
  const whole = Math.abs(sum('movementX') - event.movementX) + Math.abs(sum('movementY') - event.movementY) <= parts.length;
  return parts.length && whole ? parts : [event];
}

/** Teeworlds' numbers: `inp_mousesens` and `cl_mouse_max_distance`. */
export interface MouseFeel { mouseSens: number; mouseDistance: number; /** Asks for the mouse without the system's speed and acceleration. */ rawMouse: boolean }

/**
 * Keeps the mouse in the game during a match. Locked, it aims like Teeworlds: the crosshair hangs on the
 * player, every count of the mouse moves it `mouseSens / 100` world units, and `mouseDistance` is its leash.
 */
export class MouseLock {
  /** The real cursor on the page, as last seen. */
  cursor?: Vec2;
  /** From the player to the crosshair, in world units. Tiles are 32, as in Teeworlds. */
  readonly crosshair: Vec2 = { x: 200, y: 0 };
  private triedAt = -Infinity;
  private releasing = false;
  /** Whether this system can do raw input, as far as we know. */
  private canRaw = true;
  /** What the last lock was asked with. */
  private raw = false;

  /** `onLost` runs when the player or the browser ended it, which is how Escape shows up while locked. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly feel: () => MouseFeel, onLost: () => void) {
    window.addEventListener('mousemove', ({ clientX, clientY }) => {
      if (!this.locked) this.cursor = { x: clientX, y: clientY };
    });
    window.addEventListener('pointermove', (event) => {
      if (!this.locked) return;
      for (const { movementX, movementY } of this.raw ? [event] : partsOf(event)) {
        const warped = !this.raw && (Math.abs(movementX) > innerWidth * WARP || Math.abs(movementY) > innerHeight * WARP);
        if (!warped) this.move(movementX, movementY);
      }
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) return;
      if (!this.releasing) onLost();
      this.releasing = false;
    });
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }

  /** Once per frame. A refused lock is fine: the free cursor still aims. */
  hold(now: number): void {
    // Only a click or key press earns a lock, and asking without one just fills the console.
    if (this.locked || now - this.triedAt < RETRY || navigator.userActivation?.isActive === false) return;
    this.triedAt = now;
    try {
      this.raw = this.canRaw && this.feel().rawMouse;
      const options = this.raw ? { unadjustedMovement: true } : undefined;
      void Promise.resolve(this.canvas.requestPointerLock(options)).catch((error: unknown) => {
        // Not every system has raw input. The next try goes without.
        if ((error as Error | undefined)?.name === 'NotSupportedError') this.canRaw = false;
      });
    } catch { /* No locking here at all. */ }
  }

  release(): void {
    if (!this.locked || this.releasing) return;
    this.releasing = true;
    document.exitPointerLock();
  }

  /** Where the free cursor aims, from the player, so that locking doesn't make the crosshair jump. */
  aimAt(x: number, y: number): void {
    this.crosshair.x = x;
    this.crosshair.y = y;
    this.leash();
  }

  private move(x: number, y: number): void {
    const { mouseSens } = this.feel();
    this.aimAt(this.crosshair.x + x * mouseSens / 100, this.crosshair.y + y * mouseSens / 100);
  }

  private leash(): void {
    const { mouseDistance } = this.feel();
    const { crosshair } = this;
    const reach = Math.hypot(crosshair.x, crosshair.y);
    if (reach <= mouseDistance) return;
    crosshair.x *= mouseDistance / reach;
    crosshair.y *= mouseDistance / reach;
  }
}
