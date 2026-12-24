import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Frost, Player, Round } from '../sim/types';
import { INK, WHITE } from './style';

/** Everything that freezes has this colour. */
export const COLD = 0x7fdcff;

const block = new GraphicsContext()
  .roundRect(-31, -45, 62, 62, 9).fill({ color: COLD, alpha: 0.5 })
  .poly([-31, -36, -22, -45, 6, -45, -31, -8]).fill({ color: WHITE, alpha: 0.42 })
  .poly([31, -4, 31, 8, 22, 17, 10, 17]).fill({ color: WHITE, alpha: 0.32 })
  .roundRect(-31, -45, 62, 62, 9).stroke({ color: INK, width: 6 })
  .roundRect(-31, -45, 62, 62, 9).stroke({ color: 0xe9fbff, width: 3 });
const crack = (points: readonly number[]) => new GraphicsContext().poly([...points], false).stroke({ color: WHITE, width: 3, join: 'round', cap: 'round' });
const cracks = [
  crack([-31, -22, -17, -26, -11, -15, -1, -19]), crack([31, -32, 18, -26, 20, -13, 9, -6, 13, 4]), crack([-12, 17, -15, 5, -5, -1, -8, -10]),
];

/** The ice around somebody. It cracks as it melts and rattles just before it is gone. Then a ring, for as long as they stay too warm to freeze. */
export class IceBlock {
  readonly view = new Container();
  /** Doesn't tumble with the body. */
  readonly warm = new Graphics().circle(0, -12, 38).stroke({ color: 0xffd9a0, width: 3 });
  private readonly cracks = cracks.map(context => new Graphics(context));

  constructor() {
    this.view.addChild(new Graphics(block), ...this.cracks);
  }

  update({ ice, warmUntil = 0, out }: Player, { tick, rules }: Round): void {
    const frozen = !!ice && !out;
    this.view.visible = frozen;
    const warmth = out || frozen ? 0 : Math.max(0, warmUntil - tick) / rules.freeze.safe;
    this.warm.visible = warmth > 0;
    this.warm.alpha = 0.25 + 0.4 * warmth;
    if (!frozen) return;
    const left = ice.until - tick;
    const gone = ice.smashed ? 1 : 1 - left / rules.freeze.ticks;
    this.cracks.forEach((one, i) => { one.visible = gone > 0.35 + i * 0.2; });
    const rattle = left < 20 && !ice.smashed ? Math.sin(tick * 2.6) * 2 : 0;
    // Snaps shut around them.
    const age = Math.min(1, (tick - ice.from + 1) / 5);
    this.view.position.x = rattle;
    this.view.scale.set(1.35 - 0.35 * age);
  }
}

const flake = new GraphicsContext();
for (let i = 0; i < 3; i++) {
  const [x, y] = [Math.cos(i * Math.PI / 3) * 7, Math.sin(i * Math.PI / 3) * 7];
  flake.moveTo(-x, -y).lineTo(x, y).stroke({ color: WHITE, width: 2.2, cap: 'round' });
}

/** Frost in the air: a pale zone with a hard edge, as the edge is what matters, and snow drifting down in it. */
export class FrostView {
  readonly view = new Container();
  private readonly flakes: Graphics[];

  constructor({ width, height }: Frost) {
    const area = new Graphics().roundRect(0, 0, width, height, 10).fill({ color: COLD, alpha: 0.34 })
      .roundRect(0, 0, width, height, 10).stroke({ color: 0x3f9fd8, width: 5, alpha: 0.8, alignment: 1 })
      .roundRect(0, 0, width, height, 10).stroke({ color: WHITE, width: 2.5, alpha: 0.95, alignment: 1 });
    this.view.addChild(area);
    const count = Math.max(3, Math.round(width * height / 2600));
    this.flakes = Array.from({ length: count }, () => this.view.addChild(new Graphics(flake)));
  }

  update({ x, y, width, height }: Frost, time: number): void {
    this.view.position.set(x, y);
    this.flakes.forEach((one, i) => {
      const fall = (time * (0.16 + (i % 4) * 0.035) + i * 0.618) % 1;
      const lane = 10 + (width - 20) * ((i + 0.5) / this.flakes.length);
      one.position.set(lane + 5 * Math.sin(time * 1.3 + i), 10 + fall * (height - 20));
      one.alpha = 0.9 * Math.min(1, fall * 6, (1 - fall) * 6);
      one.rotation = time * (i % 2 ? 0.8 : -0.6) + i;
    });
  }
}
