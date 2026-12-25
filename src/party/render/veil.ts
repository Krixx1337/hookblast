import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { middleOf } from '../sim/sides';
import type { Block, Round } from '../sim/types';
import { mix, TEAMS, WHITE } from './style';

interface Ripple { y: number; way: number; force: number; age: number }

const STEP = 24;
/** Ends inside the roof. */
const TOP = -16;
const LASTS = 0.7;

/** Sky Volley: the bubble curtain above the net that stops players and lets the ball through. */
export class Veil {
  readonly view = new Container();
  private readonly film = this.view.addChild(new Graphics());
  private readonly net: Block | undefined;
  private readonly middle: number;
  private ripples: Ripple[] = [];
  private side = 0;
  private near = 0;

  constructor(round: Round) {
    this.middle = middleOf(round);
    this.net = round.blocks.find(({ kind }) => kind === 'net');
  }

  observe(round: Round): void {
    const { net } = this;
    if (!net) return;
    for (const event of round.events) {
      if (event.type === 'bounce' && event.block === net.id) this.push(event.position.y, event.position.x < this.middle ? 1 : -1, Math.min(26, event.strength / 14));
      // The next serve starts in the middle, which is no crossing.
      if (event.type === 'serve') this.side = 0;
    }
    const { ball } = round;
    if (!ball || ball.position.y > net.y) return;
    const side = Math.sign(ball.position.x - this.middle);
    if (this.side && side && side !== this.side) this.push(ball.position.y, side, 20);
    if (side) this.side = side;
  }

  update(round: Round, at: (seat: number) => Vec2, time: number, dt: number): void {
    const { film, net, middle } = this;
    if (!net) return;
    for (const ripple of this.ripples) ripple.age += dt;
    this.ripples = this.ripples.filter(({ age }) => age < LASTS);
    // It lights up as someone is about to run into it.
    let near = 0;
    for (const { seat, out } of round.players) {
      const { x, y } = at(seat);
      if (!out && y < net.y + 40) near = Math.max(near, 1 - (Math.abs(x - middle) - net.width / 2) / 220);
    }
    this.near += (Math.min(1, near) - this.near) * (1 - Math.exp(-10 * dt));

    film.clear();
    const glow = this.near;
    const [left, right] = [net.x, net.x + net.width];
    const bottom = net.y - 2;
    const edge = (x: number, y: number) => x + this.bend(y) + Math.sin(y * 0.021 + time * 2.2) * 2.5;
    for (const team of [0, 1]) {
      const outer = team ? right : left;
      const points: number[] = [middle + this.bend(TOP), TOP];
      for (let y = TOP; y < bottom; y += STEP) points.push(edge(outer, y), y);
      points.push(edge(outer, bottom), bottom);
      for (let y = bottom; y > TOP; y -= STEP) points.push(middle + this.bend(y), y);
      film.poly(points).fill({ color: mix(TEAMS[team], WHITE, 0.35), alpha: 0.36 + glow * 0.2 });
      film.moveTo(edge(outer, TOP), TOP);
      for (let y = TOP + STEP; y < bottom; y += STEP) film.lineTo(edge(outer, y), y);
      film.lineTo(edge(outer, bottom), bottom).stroke({ color: mix(TEAMS[team], WHITE, 0.4), width: 5 + glow * 2, alpha: 0.9 + glow * 0.1 });
    }
    // Bubbles climbing from the net.
    for (let i = 0; i < 26; i++) {
      const y = bottom - (time * (46 + i * 7 % 30) + i * 131) % (bottom - TOP);
      const x = middle + Math.sin(i * 2.4 + time * 0.9) * (net.width / 2 - 13) + this.bend(y);
      const r = 4 + i * 5 % 6;
      film.circle(x, y, r).stroke({ color: WHITE, width: 2, alpha: 0.8 }).circle(x - r * 0.3, y - r * 0.35, r * 0.24).fill({ color: WHITE, alpha: 0.9 });
    }
  }

  private push(y: number, way: number, force: number): void {
    this.ripples.push({ y, way, force, age: 0 });
  }

  /** How far the curtain is pushed aside at this height. */
  private bend(y: number): number {
    let sum = 0;
    for (const { y: from, way, force, age } of this.ripples) {
      const spread = 70 + age * 160;
      sum += way * force * Math.exp(-(((y - from) / spread) ** 2)) * Math.cos(age * 22) * (1 - age / LASTS);
    }
    return sum;
  }
}
