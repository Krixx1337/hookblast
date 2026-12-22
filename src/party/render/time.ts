import { clamp01 } from './style';

const FINALE = 1.5;
/** Real seconds between hit-stops, so a busy fight never stutters. */
const REST = 0.16;

/** Decides how fast the simulation runs: freezes on hard hits and slow motion on the last knockout. */
export class TimeWarp {
  private hold = 0;
  private rest = 0;
  private finale = 0;

  /** `power` is speed added by the hit. `importance` is 1 when a human is involved. */
  hit(power: number, importance: number): void {
    if (this.rest > 0 || power < 200) return;
    this.hold = (0.03 + 0.09 * clamp01((power - 200) / 1000)) * importance;
    this.rest = this.hold + REST;
  }

  finish(): void {
    this.finale = FINALE;
  }

  advance(dt: number): void {
    this.hold = Math.max(0, this.hold - dt);
    this.rest = Math.max(0, this.rest - dt);
    this.finale = Math.max(0, this.finale - dt);
  }

  /** 1 at the start of the final knockout, easing to 0. Drives the zoom. */
  get drama(): number {
    const left = clamp01(this.finale / 0.5);
    return left * left * (3 - 2 * left);
  }

  get frozen(): boolean {
    return this.hold > 0;
  }

  get scale(): number {
    return this.frozen ? 0.04 : 1 - 0.78 * this.drama;
  }
}
