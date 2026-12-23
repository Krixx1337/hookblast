/** Milliseconds between updates, so the numbers can be read. */
const EVERY = 500;

/** Frames per second, and the longest wait for one, which is what a stutter looks like. */
export class FpsCounter {
  private readonly element = document.createElement('div');
  private frames = 0;
  private longest = 0;
  private since = 0;
  private last = 0;

  constructor(root: HTMLElement) {
    this.element.className = 'fps';
    this.element.hidden = true;
    root.append(this.element);
  }

  set shown(shown: boolean) { this.element.hidden = !shown; }

  /** Once per frame, with the time of that frame. */
  tick(now: number): void {
    this.frames += 1;
    this.longest = Math.max(this.longest, now - this.last);
    this.last = now;
    if (now - this.since < EVERY) return;
    if (!this.element.hidden) this.element.textContent = `${Math.round(this.frames * 1000 / (now - this.since))} FPS · worst ${Math.round(this.longest)} ms`;
    this.frames = this.longest = 0;
    this.since = now;
  }
}
