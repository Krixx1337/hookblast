import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { BOOMERANG, SLASH as SWING } from '../sim/tuning';
import type { Round, Seat } from '../sim/types';
import { INK, WHITE, type SeatLook } from './style';

/** How far a slash cuts from the middle of the body, how wide to each side of the aim, and for how many ticks, after how many of swinging. */
export const SLASH = { reach: SWING.reach, half: SWING.arc, lead: SWING.lead, ticks: SWING.ticks };
/** Ticks it lingers after that, thin and faint. */
const AFTER = 5;

/** Faint before it cuts, 1 while it does, then down to 0. Undefined when there is nothing to see. */
export function slashPose(ticks: number): number | undefined {
  const since = ticks - SLASH.lead;
  if (!(ticks >= 0) || since >= SLASH.ticks + AFTER) return undefined;
  if (since < 0) return 0.35;
  return since < SLASH.ticks ? 1 : 1 - (since - SLASH.ticks) / AFTER;
}

/** A sickle: its outer edge and its two tips are exactly where the danger ends. */
const sickle = (g: GraphicsContext, inset: number) => {
  const { reach, half } = SLASH;
  const [x, y] = [Math.cos(half) * reach, Math.sin(half) * reach];
  return g.beginPath().moveTo(x, -y).arc(0, 0, reach, -half, half).quadraticCurveTo(reach * 0.98 - inset, y * 0.42, reach - inset, 0).quadraticCurveTo(reach * 0.98 - inset, -y * 0.42, x, -y).closePath();
};
const area = new GraphicsContext().moveTo(0, 0).arc(0, 0, SLASH.reach, -SLASH.half, SLASH.half).closePath().fill(WHITE);
const rim = sickle(new GraphicsContext(), 34).fill(INK).stroke({ color: INK, width: 5, join: 'round', alignment: 1 });
const tinted = sickle(new GraphicsContext(), 32).fill(WHITE);
const blade = sickle(new GraphicsContext(), 21).fill(WHITE);

interface Swing { view: Container; area: Graphics; aim: number }

/** The white crescent of a slash, at its real size for as long as it cuts. */
export class Slashes {
  readonly view = new Container();
  private readonly swings: Swing[];

  constructor(looks: readonly SeatLook[]) {
    this.swings = looks.map(({ color }) => {
      const view = this.view.addChild(new Container());
      const [back, edge] = [new Graphics(area), new Graphics(tinted)];
      back.tint = edge.tint = color;
      back.alpha = 0.3;
      view.addChild(back, new Graphics(rim), edge, new Graphics(blade));
      view.visible = false;
      return { view, area: back, aim: 0 };
    });
  }

  /** It keeps the aim it started with. */
  start(seat: Seat, aim: Vec2): void {
    this.swings[seat].aim = Math.atan2(aim.y, aim.x);
  }

  draw(round: Round, at: (seat: Seat) => Vec2, alpha: number): void {
    for (const { seat, slashAt, out } of round.players) {
      const { view, area, aim } = this.swings[seat];
      const pose = slashAt === undefined || out ? undefined : slashPose(Math.max(0, round.tick - slashAt - 1 + alpha));
      view.visible = pose !== undefined;
      if (pose === undefined) continue;
      const { x, y } = at(seat);
      view.position.set(x, y);
      view.rotation = aim;
      view.alpha = pose;
      area.visible = pose === 1;
    }
  }
}

/** How far an orbiting boomerang usually is from whoever spins it. */
const TRACK = 100;
const track = new GraphicsContext();
for (const [color, width] of [[INK, 9], [WHITE, 4.5]] as const) {
  for (let i = 0; i < 12; i++) track.beginPath().arc(0, 0, TRACK, i * Math.PI / 6, i * Math.PI / 6 + 0.3).stroke({ color, width, cap: 'round' });
}

/** The circle an orbiting boomerang runs on, around whoever holds on to it. */
export class Tracks {
  readonly view = new Container();
  private readonly rings: Graphics[];

  constructor(looks: readonly SeatLook[]) {
    this.rings = looks.map(({ color }) => {
      const ring = this.view.addChild(new Graphics(track));
      ring.tint = color;
      ring.visible = false;
      return ring;
    });
  }

  draw(round: Round, at: (seat: Seat) => Vec2, time: number): void {
    for (const ring of this.rings) ring.visible = false;
    for (const { orbiting, owner, position } of round.shots) {
      if (!orbiting || !this.rings[owner]) continue;
      const ring = this.rings[owner];
      const from = round.players[owner].position;
      const { x, y } = at(owner);
      ring.visible = true;
      ring.position.set(x, y);
      ring.scale.set(Math.max(BOOMERANG.catchRadius, Math.hypot(position.x - from.x, position.y - from.y)) / TRACK);
      ring.rotation = time * 1.5;
      ring.alpha = 0.8;
    }
  }
}
