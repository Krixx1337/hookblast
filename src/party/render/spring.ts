/** A damped spring, around zero unless told otherwise. All the jelly in the game is a few of these. */
export class Spring {
  value = 0;
  velocity = 0;

  constructor(private readonly stiffness: number, private readonly damping: number) {}

  kick(speed: number): void {
    this.velocity += speed;
  }

  advance(dt: number, rest = 0): number {
    // Small steps keep a slow frame from blowing the spring up.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.velocity += (this.stiffness * (rest - this.value) - this.damping * this.velocity) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}
