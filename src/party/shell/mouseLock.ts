import type { Vec2 } from '@hookblast/physics';

/** Without raw input some browsers report one huge jump right after locking. Later on a real flick can be this far in one event. */
const MAX_STEP = 600;
/** Milliseconds between tries. Browsers refuse a new lock for about a second after Escape ended the last one. */
const RETRY = 400;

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
  /** Locked, but not moved yet. */
  private fresh = false;

  /** `onLost` runs when the player or the browser ended it, which is how Escape shows up while locked. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly feel: () => MouseFeel, onLost: () => void) {
    window.addEventListener('mousemove', ({ clientX, clientY, movementX, movementY }) => {
      if (!this.locked) this.cursor = { x: clientX, y: clientY };
      else {
        const jumped = this.fresh && !this.raw && Math.hypot(movementX, movementY) > MAX_STEP;
        this.fresh = false;
        if (!jumped) this.move(movementX, movementY);
      }
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) {
        this.fresh = true;
        return;
      }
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

  private move(x: number, y: number): void {
    const { mouseSens, mouseDistance } = this.feel();
    const { crosshair } = this;
    crosshair.x += x * mouseSens / 100;
    crosshair.y += y * mouseSens / 100;
    const reach = Math.hypot(crosshair.x, crosshair.y);
    if (reach <= mouseDistance) return;
    crosshair.x *= mouseDistance / reach;
    crosshair.y *= mouseDistance / reach;
  }
}
