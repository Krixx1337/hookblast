import type { Vec2 } from '@hookblast/physics';

/** Some browsers report one huge jump in a locked mouse; no real flick is this far in one event. */
const MAX_STEP = 600;
/** Milliseconds between tries. Browsers refuse a new lock for about a second after Escape ended the last one. */
const RETRY = 400;

/** Keeps the mouse in the game during a match. While it is locked there is no real cursor, so this moves its own. */
export class MouseLock {
  /** Where it is on the page, locked or not. */
  cursor?: Vec2;
  private triedAt = -Infinity;
  private releasing = false;

  /** `onLost` runs when the player or the browser ended it, which is how Escape shows up while locked. */
  constructor(private readonly canvas: HTMLCanvasElement, onLost: () => void) {
    window.addEventListener('mousemove', ({ clientX, clientY, movementX, movementY }) => {
      if (!this.locked) this.cursor = { x: clientX, y: clientY };
      else if (Math.hypot(movementX, movementY) <= MAX_STEP) this.move(movementX, movementY);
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
      void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {});
    } catch { /* Not supported. */ }
  }

  release(): void {
    if (!this.locked || this.releasing) return;
    this.releasing = true;
    document.exitPointerLock();
  }

  private move(x: number, y: number): void {
    const { left, top, right, bottom } = this.canvas.getBoundingClientRect();
    const from = this.cursor ?? { x: (left + right) / 2, y: (top + bottom) / 2 };
    this.cursor = { x: Math.min(right, Math.max(left, from.x + x)), y: Math.min(bottom, Math.max(top, from.y + y)) };
  }
}
