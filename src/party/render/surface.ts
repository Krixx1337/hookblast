export const COLUMN = 10;
const STIFFNESS = 60;
const DAMPING = 2.6;
const SPREAD = 2600;

/** The water's top edge: a row of springs pulling on their neighbours. Heights are pixels up. */
export class Surface {
  readonly heights: Float32Array;
  private readonly speeds: Float32Array;

  constructor(columns: number) {
    this.heights = new Float32Array(columns);
    this.speeds = new Float32Array(columns);
  }

  reset(): void {
    this.heights.fill(0);
    this.speeds.fill(0);
  }

  /** Push the water at `x`. Positive throws it up, negative dents it. */
  disturb(x: number, speed: number, width: number): void {
    for (let i = 0; i < this.speeds.length; i++) {
      const d = (i * COLUMN - x) / width;
      if (Math.abs(d) < 2.5) this.speeds[i] += speed * Math.exp(-d * d);
    }
  }

  advance(dt: number): void {
    const { heights, speeds } = this;
    const last = heights.length - 1;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      for (let i = 0; i <= last; i++) {
        const around = heights[Math.max(0, i - 1)] + heights[Math.min(last, i + 1)] - 2 * heights[i];
        speeds[i] += (SPREAD * around - STIFFNESS * heights[i] - DAMPING * speeds[i]) * h;
      }
      for (let i = 0; i <= last; i++) heights[i] = Math.max(-46, Math.min(70, heights[i] + speeds[i] * h));
    }
  }

  at(x: number): number {
    return this.heights[Math.max(0, Math.min(this.heights.length - 1, Math.round(x / COLUMN)))];
  }
}
