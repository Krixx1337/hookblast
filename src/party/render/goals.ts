import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { goalOf } from '../sim/beachball';
import type { Round } from '../sim/types';
import { Spring } from './spring';
import { INK, TEAMS, WHITE } from './style';

const BACK = 32;

/** Both football nets, each in the colour of the team that guards it. They bulge when the ball blows up in them. */
export class Goals {
  readonly view = new Container();
  private readonly nets = TEAMS.map(() => new Graphics());
  private readonly spring = new Spring(300, 9);
  private readonly width: number;
  private readonly mouth: ReturnType<typeof goalOf>;
  private side = 0;
  private at: Vec2 = { x: 0, y: 0 };

  constructor(round: Round) {
    this.width = round.size.width;
    this.mouth = goalOf(round);
    TEAMS.forEach((color, side) => {
      this.weave(side);
      this.view.addChild(this.nets[side], this.frame(color, side));
    });
  }

  bulge(at: Vec2, force: number): void {
    // The other net may still be swinging from the last one.
    this.weave(this.side);
    this.side = at.x < this.width / 2 ? 0 : 1;
    this.at = { ...at };
    this.spring.value = 0;
    this.spring.velocity = 300 + 900 * force;
  }

  advance(dt: number): void {
    const { spring, side } = this;
    if (!spring.value && !spring.velocity) return;
    spring.advance(dt);
    if (Math.abs(spring.value) < 0.3 && Math.abs(spring.velocity) < 6) spring.value = spring.velocity = 0;
    this.weave(side, spring.value);
  }

  /** The strings, pushed away from the ball by up to `push` pixels. */
  private weave(side: number, push = 0): void {
    const { depth, top, bottom } = this.mouth;
    const g = this.nets[side].clear();
    const { x: cx, y: cy } = this.at;
    const pushed = (x: number, y: number): [number, number] => {
      const [dx, dy] = [this.across(side, x) - cx, y - cy];
      const gap = Math.hypot(dx, dy) || 1;
      const by = push * Math.exp(-((gap - 50) ** 2) / 9000);
      return [this.across(side, x) + dx / gap * by, y + dy / gap * by];
    };
    const string = (points: [number, number][]) => points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    const steps = (from: number, to: number) => Array.from({ length: 13 }, (_, i) => from + (to - from) * i / 12);
    g.rect(Math.min(this.across(side, BACK), this.across(side, depth)), top, depth - BACK, bottom - top).fill({ color: TEAMS[side], alpha: 0.42 });
    for (let x = BACK + 20; x < depth; x += 24) string(steps(top, bottom).map(y => pushed(x, y)));
    for (let y = top + 20; y < bottom; y += 24) string(steps(BACK, depth).map(x => pushed(x, y)));
    g.stroke({ color: WHITE, width: 2.5, alpha: 0.75 });
  }

  /** Crossbar, sill and the goal line the whole ball has to pass. */
  private frame(color: number, side: number): Graphics {
    const { depth, top, bottom } = this.mouth;
    const g = new Graphics();
    const box = (from: number, to: number, y: number, height: number) => g.rect(Math.min(this.across(side, from), this.across(side, to)), y, to - from, height);
    for (const y of [top - 9, bottom - 9]) box(BACK, depth + 8, y, 18).fill(color).stroke({ color: INK, width: 3.5 });
    for (let y = top + 16; y < bottom - 16; y += 28) box(depth - 3, depth + 3, y, 16).fill({ color: WHITE, alpha: 0.9 });
    return g;
  }

  /** Mirrors a distance from the side for the goal on the right. */
  private across(side: number, x: number): number {
    return side ? this.width - x : x;
  }
}
