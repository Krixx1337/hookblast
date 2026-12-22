import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { HEIGHT, type Ball, type Round } from '../sim/types';
import { Spring } from './spring';
import { clamp01, INK, WHITE } from './style';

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

function cartoonBomb(): Graphics {
  const g = new Graphics();
  // Chunky metallic collar on top.
  g.roundRect(-9, -R - 5, 18, 9, 3).fill(0x3f4766).stroke({ color: INK, width: 3 });
  // Dark navy/charcoal round bomb body.
  g.circle(0, 0, R).fill(0x23273d);
  // Subtle deep rim shadow along bottom-right.
  g.arc(0, 0, R - 2, 0.25, Math.PI * 0.85).stroke({ color: 0x141728, width: 5, cap: 'round' });
  // Cartoon glossy highlight on top-left.
  g.ellipse(-10, -11, 7.5, 4.5).fill({ color: 0x5c668f, alpha: 0.7 });
  g.circle(-13, -13, 2.5).fill({ color: WHITE, alpha: 0.65 });
  // Bold ink outline.
  g.circle(0, 0, R).stroke({ color: INK, width: 4 });
  // Curved burning fuse wick.
  g.moveTo(0, -R - 4).quadraticCurveTo(9, -R - 16, 16, -R - 12).stroke({ color: INK, width: 6, cap: 'round' });
  g.moveTo(0, -R - 4).quadraticCurveTo(9, -R - 16, 16, -R - 12).stroke({ color: 0xdcb47a, width: 2.8, cap: 'round' });
  return g;
}

function fuseSpark(): Graphics {
  const g = new Graphics();
  const spikes = 6;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes;
    const rad = i % 2 === 0 ? 11 : 4.5;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath().fill(0xff7a1a).stroke({ color: 0xff2e1a, width: 1.5 });
  g.circle(0, 0, 4.5).fill(0xfff176);
  g.circle(0, 0, 2).fill(WHITE);
  return g;
}

export class BallView {
  readonly view = new Container();
  readonly shadow = new Graphics().ellipse(0, 0, 40, 7).fill({ color: INK, alpha: 0.6 })
    .ellipse(0, 0, 40, 7).stroke({ color: WHITE, width: 2.5, alpha: 0.9 });
  private readonly shine = new Graphics().ellipse(-11, -17, 8, 4.5).fill({ color: WHITE, alpha: 0.85 });
  private readonly squash = new Spring(620, 15);
  private readonly spinning = new Container();
  private readonly bomb = new Container();
  private readonly dangerGlow = new Graphics()
    .circle(0, 0, R + 14).fill({ color: 0xff3b1f, alpha: 0.45 })
    .circle(0, 0, R + 7).fill({ color: 0xff8a1f, alpha: 0.45 });
  private readonly dangerFlash = new Graphics().circle(0, 0, R - 2).fill({ color: 0xff3b1f, alpha: 0.85 });
  private readonly spark = fuseSpark();
  private flashPhase = 0;

  constructor() {
    this.spinning.addChild(beachBall());
    this.spark.position.set(16, -R - 12);
    this.bomb.addChild(this.dangerGlow, cartoonBomb(), this.dangerFlash, this.spark);
    this.bomb.visible = false;
    this.view.addChild(this.spinning, this.shine, this.bomb);
  }

  hit(power: number): void {
    this.squash.kick(-Math.min(11, 3 + power / 120));
  }

  update(ball: Ball | undefined, round: Round, at: Vec2, time: number, dt: number): void {
    this.view.visible = this.shadow.visible = !!ball;
    if (!ball) return;
    const isBomb = ball.fuse !== undefined && ball.fuseMax !== undefined;
    const waiting = round.tick < ball.servedAt;
    const s = this.squash.advance(dt) * 0.5 + (waiting ? Math.sin(time * 9) * 0.06 : 0);
    const size = ball.radius / R;
    this.view.position.set(at.x, at.y);
    this.view.scale.set(size * (1 - s), size * (1 + s));

    this.spinning.visible = this.shine.visible = !isBomb;
    this.bomb.visible = isBomb;

    if (isBomb) {
      const ratio = clamp01(ball.fuseMax! > 0 ? ball.fuse! / ball.fuseMax! : 0);
      const urgency = 1 - ratio;
      // Flash faster as fuse approaches 0.
      this.flashPhase += dt * (5 + urgency * urgency * 28);
      const pulse = 0.5 + 0.5 * Math.sin(this.flashPhase);
      this.dangerGlow.alpha = (0.2 + urgency * 0.72) * (0.4 + 0.6 * pulse);
      this.dangerGlow.scale.set(0.95 + urgency * 0.25 * pulse);
      this.dangerFlash.alpha = urgency > 0.35 ? (urgency - 0.35) * 0.9 * pulse : 0;
      this.bomb.rotation = Math.sin(ball.spin * 0.5) * 0.16;
      this.spark.rotation = time * 14;
      this.spark.scale.set(0.8 + 0.35 * Math.sin(time * 28) + urgency * 0.3);
    } else {
      this.spinning.rotation = ball.spin;
    }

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
