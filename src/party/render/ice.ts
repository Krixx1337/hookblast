import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Frost, Player, Round, Size } from '../sim/types';
import { INK, WHITE } from './style';

/** Everything that freezes has this colour. */
export const COLD = 0x7fdcff;

const block = new GraphicsContext()
  .roundRect(-38, -48, 76, 76, 11).fill({ color: COLD, alpha: 0.5 })
  .poly([-38, -34, -24, -48, 8, -48, -38, -2]).fill({ color: WHITE, alpha: 0.4 })
  .poly([38, 2, 38, 14, 24, 28, 12, 28]).fill({ color: WHITE, alpha: 0.32 })
  .roundRect(-38, -48, 76, 76, 11).stroke({ color: INK, width: 7 })
  .roundRect(-38, -48, 76, 76, 11).stroke({ color: 0xe9fbff, width: 3.5 });
const crack = (points: readonly number[]) => new GraphicsContext().poly([...points], false).stroke({ color: WHITE, width: 3.5, join: 'round', cap: 'round' });
const cracks = [
  crack([-38, -20, -21, -25, -14, -11, -1, -16]), crack([38, -32, 22, -25, 25, -10, 11, -1, 16, 11]), crack([-15, 28, -18, 13, -6, 5, -10, -6]),
];

/** The ice around somebody. It cracks as it melts and rattles just before it is gone. Then a ring, for as long as they stay too warm to freeze. */
export class IceBlock {
  readonly view = new Container();
  /** Doesn't tumble with the body. */
  readonly warm = new Graphics().circle(0, -12, 38).stroke({ color: INK, width: 8, alpha: 0.55 }).circle(0, -12, 38).stroke({ color: 0xffb347, width: 4.5 });
  private readonly cracks = cracks.map(context => new Graphics(context));

  constructor() {
    this.view.addChild(new Graphics(block), ...this.cracks);
  }

  update({ ice, warmUntil = 0, out }: Player, { tick, rules }: Round): void {
    const frozen = !!ice && !out;
    this.view.visible = frozen;
    const warmth = out || frozen ? 0 : Math.max(0, warmUntil - tick) / rules.freeze.safe;
    this.warm.visible = warmth > 0;
    this.warm.alpha = 0.35 + 0.6 * warmth;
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

/** More than this many flakes in one zone cost more than they show. */
const FLAKES = 140;

/** The parts of a side, from `from` to `to`, that no neighbour covers. */
function bare(from: number, to: number, covers: readonly (readonly [number, number])[]): (readonly [number, number])[] {
  let free: (readonly [number, number])[] = [[from, to]];
  for (const [a, b] of covers) free = free.flatMap(([left, right]) => ([[left, Math.min(right, a)], [Math.max(left, b), right]] as const).filter(([start, end]) => end > start));
  return free;
}

/**
 * Frost in the air: a pale zone with a hard edge, as the edge is what matters, and snow drifting down in it. Zones that
 * touch look like one.
 */
export class FrostView {
  readonly view = new Container();
  private readonly flakes: Graphics[];
  private readonly area = new Graphics();
  private drawn = '';
  /** Snow falls as fast in a tall zone as in a low one. */
  private readonly pace: number;

  constructor({ width, height }: Frost) {
    this.view.addChild(this.area);
    this.pace = Math.min(1, 200 / height);
    const count = Math.min(FLAKES, Math.max(3, Math.round(width * height / 2600)));
    this.flakes = Array.from({ length: count }, () => this.view.addChild(new Graphics(flake)));
  }

  private draw({ x, y, width, height }: Frost, touching: readonly Frost[]): void {
    this.area.clear();
    const lines = [{ width: 5, color: 0x3f9fd8, alpha: 0.8 }, { width: 2.5, color: WHITE, alpha: 0.95 }];
    if (!touching.length) {
      this.area.roundRect(0, 0, width, height, 10).fill({ color: COLD, alpha: 0.34 });
      for (const line of lines) this.area.roundRect(0, 0, width, height, 10).stroke({ ...line, alignment: 1 });
      return;
    }
    this.area.rect(0, 0, width, height).fill({ color: COLD, alpha: 0.34 });
    const along = (at: number, side: 'top' | 'bottom') => bare(x, x + width, touching.filter(zone => near(side === 'top' ? zone.y + zone.height : zone.y, at)).map(zone => [zone.x, zone.x + zone.width] as const));
    const down = (at: number, side: 'left' | 'right') => bare(y, y + height, touching.filter(zone => near(side === 'left' ? zone.x + zone.width : zone.x, at)).map(zone => [zone.y, zone.y + zone.height] as const));
    for (const line of lines) {
      for (const [at, side] of [[y, 'top'], [y + height, 'bottom']] as const) for (const [a, b] of along(at, side)) this.area.moveTo(a - x, at - y).lineTo(b - x, at - y);
      for (const [at, side] of [[x, 'left'], [x + width, 'right']] as const) for (const [a, b] of down(at, side)) this.area.moveTo(at - x, a - y).lineTo(at - x, b - y);
      this.area.stroke({ ...line, cap: 'round' });
    }
  }

  /** `size` is the map's: there is no need for snow far outside of it. */
  update(zone: Frost, time: number, all: readonly Frost[], size: Readonly<Size>): void {
    const { x, y, width, height } = zone;
    const touching = all.filter(other => other !== zone && other.x <= x + width && other.x + other.width >= x && other.y <= y + height && other.y + other.height >= y);
    const key = [zone, ...touching].map(one => `${one.x},${one.y},${one.width},${one.height}`).join();
    if (key !== this.drawn) this.draw(zone, touching);
    this.drawn = key;
    this.view.position.set(x, y);
    const [left, right] = [Math.max(x, -MARGIN), Math.min(x + width, size.width + MARGIN)];
    const [top, bottom] = [Math.max(y, -MARGIN), Math.min(y + height, size.height + MARGIN)];
    this.flakes.forEach((one, i) => {
      const fall = (time * this.pace * (0.16 + (i % 4) * 0.035) + i * 0.618) % 1;
      const lane = 10 + (right - left - 20) * ((i + 0.5) / this.flakes.length);
      one.position.set(left - x + lane + 5 * Math.sin(time * 1.3 + i), top - y + 10 + fall * (bottom - top - 20));
      one.alpha = 0.9 * Math.min(1, fall * 6, (1 - fall) * 6);
      one.rotation = time * (i % 2 ? 0.8 : -0.6) + i;
    });
  }
}

const MARGIN = 400;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1;
