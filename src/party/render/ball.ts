import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { crossingsOf, rallyPace } from '../sim/queries';
import { DT, FOOTBALL, VOLLEY } from '../sim/tuning';
import type { Ball, EventId, Round } from '../sim/types';
import { forecast } from '../sim/volleyball';
import { paceOf, type MotionPlan } from './motion';
import { Spring } from './spring';
import { clamp01, INK, mix, WHITE } from './style';

const R = 30;

const BEACH = [0xff3f63, WHITE, 0xffcb2e, WHITE, 0x2f8cff, WHITE];

function beachBall(): Graphics {
  const g = new Graphics();
  BEACH.forEach((color, i) => {
    const a = i * Math.PI / 3;
    g.moveTo(-5, -6).arc(0, 0, R, a, a + Math.PI / 3).closePath().fill(color);
  });
  return g.circle(-5, -6, 6).fill(WHITE).stroke({ color: INK, width: 1.6 }).circle(0, 0, R).stroke({ color: INK, width: 3.5 });
}

/** A few big patches, so it still reads from far away and shows its spin. */
function football(): Graphics {
  const g = new Graphics().circle(0, 0, R).fill(WHITE);
  const turn = Math.PI * 2 / 5;
  const wide = 0.3;
  const spot = (r: number, a: number) => [Math.cos(a) * r, Math.sin(a) * r] as const;
  const angles = Array.from({ length: 5 }, (_, i) => i * turn - Math.PI / 2);
  for (const a of angles) {
    g.moveTo(...spot(9, a)).lineTo(...spot(22, a)).moveTo(...spot(25, a + wide)).lineTo(...spot(25, a + turn - wide)).stroke({ color: INK, width: 2 });
    g.moveTo(...spot(R, a - wide)).arc(0, 0, R, a - wide, a + wide).lineTo(...spot(24, a + wide)).lineTo(...spot(21, a)).lineTo(...spot(24, a - wide)).closePath().fill(INK);
  }
  return g.poly(angles.flatMap(a => spot(11, a))).fill(INK).circle(0, 0, R).stroke({ color: INK, width: 3.5 });
}

/** How a ball looks, and the colours it bursts into. */
interface BallSkin { draw(): Graphics; colors: readonly number[] }
const BEACH_BALL: BallSkin = { draw: beachBall, colors: BEACH };
/** By mode, where it isn't the beach ball. */
const SKINS: Partial<Record<EventId, BallSkin>> = { football: { draw: football, colors: [WHITE, INK, WHITE] } };

/** Just the ball, to point at it from the edge. */
export const ballArt = (event: EventId): Graphics => (SKINS[event] ?? BEACH_BALL).draw();

/** Its glow after each time over the net, from warm to blazing. */
const GLOWS = [0xffe04d, 0xffb52e, 0xff8a1f, 0xff5a2b, 0xff2f6d, 0xd63bff];

export class BallView {
  readonly view = new Container();
  readonly shadow = new Graphics().ellipse(0, 0, 40, 7).fill({ color: INK, alpha: 0.6 })
    .ellipse(0, 0, 40, 7).stroke({ color: WHITE, width: 2.5, alpha: 0.9 });
  /** Where a smash comes down, closing in as it gets there. */
  readonly target = new Graphics();
  private landing: { at: Vec2; tick: number; from: number } | undefined;
  /** One step hotter each time over the net, as the next hit will be. */
  private readonly heat = new Container();
  private readonly halo = new Graphics().circle(0, 0, R + 15).fill({ color: WHITE, alpha: 0.55 });
  private readonly core = new Graphics().circle(0, 0, R + 8).fill({ color: WHITE, alpha: 0.9 });
  private crossed = 0;
  /** Turned back upright inside `view`, which points where the ball flies so it can stretch that way. */
  private readonly upright = new Container();
  private readonly shine = new Graphics().ellipse(-11, -17, 8, 4.5).fill({ color: WHITE, alpha: 0.85 });
  private readonly squash = new Spring(620, 15);
  private readonly spinning = new Container();

  /** What it bursts into. */
  readonly colors: readonly number[];

  constructor(event: EventId) {
    const { draw, colors } = SKINS[event] ?? BEACH_BALL;
    this.colors = colors;
    this.spinning.addChild(draw());
    this.heat.addChild(this.halo, this.core);
    this.upright.addChild(this.heat, this.spinning, this.shine);
    this.view.addChild(this.upright);
  }

  /** Once per step. Walls are part of the forecast, so only a touch needs a new one. */
  observe(round: Round): void {
    const { ball, tick } = round;
    if (!ball?.smashed || round.over || tick < ball.servedAt) this.landing = undefined;
    else if (!this.landing || round.events.some(({ type }) => type === 'touch')) {
      const path = forecast(round, ball);
      this.landing = { at: path[path.length - 1], from: tick, tick: tick + path.length - 1 };
    }
  }

  hit(power: number): void {
    this.squash.kick(-Math.min(11, 3 + power / 120));
  }

  update(ball: Ball | undefined, round: Round, at: Vec2, time: number, dt: number, { ball: stretch }: MotionPlan): void {
    this.view.visible = this.shadow.visible = !!ball;
    this.aim(round);
    if (!ball) return;
    const waiting = round.tick < ball.servedAt;
    this.warm(round, time);
    const s = this.squash.advance(dt) * 0.5 + (waiting ? Math.sin(time * 9) * 0.06 : 0);
    const { fuse } = ball;
    // In the net it swells and shakes until it bursts.
    const full = fuse ? clamp01(1 - (fuse.at - round.tick) / FOOTBALL.bang.ticks) : 0;
    const size = ball.radius / R * (1 + full * (0.2 + 0.45 * (fuse?.force ?? 0)));
    this.view.position.set(at.x + Math.sin(time * 95) * 7 * full, at.y + Math.sin(time * 83 + 1) * 7 * full);
    const { x, y } = ball.velocity;
    const pace = round.setup.event === 'volley' ? rallyPace(round) : 1;
    const long = waiting ? 0 : stretch.most * paceOf(Math.hypot(x, y) * pace, stretch);
    const way = Math.atan2(y, x);
    this.view.rotation = way;
    this.view.scale.set(1 + long, 1 - long * stretch.thin);
    this.upright.rotation = -way;
    this.upright.scale.set(size * (1 - s), size * (1 + s));
    this.spinning.rotation = ball.spin;
    const floor = floorUnder(round, at);
    const height = Math.max(0, Math.min(1, (floor - at.y) / 520));
    this.shadow.position.set(at.x, floor + 5);
    // Wide and faint while high, tight and dark when about to land.
    this.shadow.scale.set(1.25 - height * 0.55);
    this.shadow.alpha = 1 - height * 0.55;
  }

  private warm(round: Round, time: number): void {
    const crossed = round.setup.event === 'volley' ? crossingsOf(round) : 0;
    if (crossed > this.crossed) this.squash.kick(-7);
    this.crossed = crossed;
    this.heat.visible = crossed > 0;
    if (!crossed) return;
    const heat = crossed / VOLLEY.heat.crossings;
    const color = GLOWS[Math.min(GLOWS.length, Math.ceil(heat * GLOWS.length)) - 1];
    this.halo.tint = color;
    this.core.tint = mix(color, WHITE, 0.35);
    this.heat.alpha = 0.5 + 0.5 * heat;
    this.heat.scale.set(0.9 + 0.25 * heat + (heat === 1 ? Math.sin(time * 14) * 0.06 : 0));
  }

  private aim(round: Round): void {
    this.target.clear();
    if (!this.landing) return;
    const { at, from, tick } = this.landing;
    const left = clamp01((tick - round.tick) / Math.max(1, tick - from));
    // Fades in, so a smash that is answered at once doesn't flicker.
    const alpha = clamp01((round.tick - from) * DT / 0.06);
    const y = at.y + VOLLEY.radius + 5;
    const wide = 46 + 80 * left;
    this.target.ellipse(at.x, y, wide, wide * 0.2).fill({ color: INK, alpha: alpha * 0.18 }).ellipse(at.x, y, wide, wide * 0.2).stroke({ color: INK, width: 11, alpha })
      .ellipse(at.x, y, wide, wide * 0.2).stroke({ color: 0xffe23d, width: 5, alpha });
  }
}

function floorUnder(round: Round, at: Vec2): number {
  let floor = round.size.height;
  for (const b of round.blocks) {
    if (!b.broken && b.kind !== 'net' && b.y > at.y && b.y < floor && at.x >= b.x && at.x <= b.x + b.width) floor = b.y;
  }
  return floor;
}
