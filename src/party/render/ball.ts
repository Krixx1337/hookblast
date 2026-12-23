import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { HEIGHT, type Ball, type Round } from '../sim/types';
import { Spring } from './spring';
import { INK, WHITE } from './style';

const R = 30;

function beachBall(): Graphics {
  const g = new Graphics();
  const colors = [0xff3f63, WHITE, 0xffcb2e, WHITE, 0x2f8cff, WHITE];
  colors.forEach((color, i) => {
    const a = i * Math.PI / 3;
    g.moveTo(-5, -6).arc(0, 0, R, a, a + Math.PI / 3).closePath().fill(color);
  });
  return g.circle(-5, -6, 6).fill(WHITE).stroke({ color: INK, width: 1.6 }).circle(0, 0, R).stroke({ color: INK, width: 3.5 });
}

export class BallView {
  readonly view = new Container();
  readonly shadow = new Graphics().ellipse(0, 0, 40, 7).fill({ color: INK, alpha: 0.6 })
    .ellipse(0, 0, 40, 7).stroke({ color: WHITE, width: 2.5, alpha: 0.9 });
  private readonly shine = new Graphics().ellipse(-11, -17, 8, 4.5).fill({ color: WHITE, alpha: 0.85 });
  private readonly squash = new Spring(620, 15);
  private readonly spinning = new Container();

  constructor() {
    this.spinning.addChild(beachBall());
    this.view.addChild(this.spinning, this.shine);
  }

  hit(power: number): void {
    this.squash.kick(-Math.min(11, 3 + power / 120));
  }

  update(ball: Ball | undefined, round: Round, at: Vec2, time: number, dt: number): void {
    this.view.visible = this.shadow.visible = !!ball;
    if (!ball) return;
    const waiting = round.tick < ball.servedAt;
    const s = this.squash.advance(dt) * 0.5 + (waiting ? Math.sin(time * 9) * 0.06 : 0);
    const size = ball.radius / R;
    this.view.position.set(at.x, at.y);
    this.view.scale.set(size * (1 - s), size * (1 + s));
    this.spinning.rotation = ball.spin;
    const floor = floorUnder(round, at);
    const height = Math.max(0, Math.min(1, (floor - at.y) / 520));
    this.shadow.position.set(at.x, floor + 5);
    // Wide and faint while high, tight and dark when about to land.
    this.shadow.scale.set(1.25 - height * 0.55);
    this.shadow.alpha = 1 - height * 0.55;
  }
}

function floorUnder(round: Round, at: Vec2): number {
  let floor = HEIGHT;
  for (const b of round.blocks) {
    if (!b.broken && b.kind !== 'net' && b.y > at.y && b.y < floor && at.x >= b.x && at.x <= b.x + b.width) floor = b.y;
  }
  return floor;
}
