import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, Text } from 'pixi.js';
import type { EventId, Player, Round } from '../sim/types';
import { ballArt } from './ball';
import { FONT } from './callouts';
import { createBody, destroyBody } from './characters';
import { createFace } from './face';
import { BODY, ART } from './frame';
import type { Frame, View } from './camera/view';
import { clamp01, INK, WHITE, type SeatLook } from './style';
import { teardown } from './teardown';

const INSET = 34 * ART;
/** From the top it has to stay below the badges, which are as big as ever when the view moves out. */
const BELOW = 116 * ART;

/** Where to point for something outside the window, or nothing when it is in view. */
export function edgeArrow(at: Vec2, { left, top, right, bottom }: Frame, zoom = 1): { x: number; y: number; angle: number; distance: number } | undefined {
  if (at.x > left - 14 && at.x < right + 14 && at.y > top - 14 && at.y < bottom + 14) return undefined;
  const x = Math.max(left + INSET, Math.min(right - INSET, at.x));
  const y = Math.max(top + BELOW / zoom, Math.min(bottom - INSET, at.y));
  return { x, y, angle: Math.atan2(at.y - y, at.x - x), distance: Math.hypot(at.x - x, at.y - y) };
}

/** A bubble at the edge of the window, with an arrow to whatever is out there. */
class Pointer {
  readonly view = new Container();
  private readonly arrow: Graphics;

  constructor(color: number, fill: number, rim: number, inside: Container) {
    this.arrow = new Graphics().poly([24, -13, 44, 0, 24, 13]).fill(color).stroke({ color: INK, width: 3, join: 'round' });
    this.view.addChild(this.arrow, new Graphics().circle(0, 0, 25).fill(fill).stroke({ color: rim, width: 3 }), inside);
  }

  /** Returns whether it is out of view. */
  update(at: Vec2 | undefined, frame: Frame, zoom: number, time: number): boolean {
    const away = at && edgeArrow(at, frame, zoom);
    this.view.visible = !!away;
    if (!away) return false;
    this.view.position.set(away.x, away.y);
    this.view.scale.set(ART * (1.05 - 0.35 * clamp01(away.distance / 500)) * (1 + Math.sin(time * 12) * 0.05));
    this.arrow.rotation = away.angle;
    return true;
  }
}

/** Where the ball is while it is out of view. Dark, so that it isn't taken for one more player. */
export class BallMarker {
  readonly view: Container;
  private readonly pointer: Pointer;

  constructor(event: EventId) {
    const ball = ballArt(event);
    ball.scale.set(0.62);
    this.pointer = new Pointer(WHITE, INK, WHITE, ball);
    this.view = this.pointer.view;
  }

  update(round: Round, at: Vec2, time: number, { sight, zoom }: View): void {
    this.pointer.update(round.ball && !round.over ? at : undefined, sight, zoom, time);
  }
}

export class Marker {
  readonly view = new Container();
  private readonly tag = new Container();
  private readonly ping: Graphics;
  private readonly pointer: Pointer;
  private readonly art;
  private readonly lift: number;
  private time = 0;

  constructor(private readonly look: SeatLook) {
    const { color, shade, tag, name, character } = look;
    this.lift = (character === 'bunny' ? 98 : 74) * BODY + 14 * ART;
    const text = new Text({ text: tag ?? name, style: { fontFamily: FONT, fontWeight: '700', fontSize: 40, fill: WHITE } });
    text.anchor.set(0.5);
    text.scale.set(tag ? 0.46 : 0.38);
    const [w, h] = [text.width + (tag ? 20 : 14), tag ? 25 : 20];
    const plate = new Graphics();
    if (tag) {
      const shape = () => {
        plate.poly([-9, h / 2 - 3, 0, h / 2 + 9, 9, h / 2 - 3]).roundRect(-w / 2, -h / 2, w, h, h / 2);
        return plate;
      };
      shape().stroke({ color: INK, width: 9, join: 'round' });
      shape().stroke({ color: WHITE, width: 5, join: 'round' });
      shape().fill(shade);
    } else plate.roundRect(-w / 2, -h / 2, w, h, h / 2).fill({ color: INK, alpha: 0.78 }).stroke({ color, width: 2.6 });
    this.tag.addChild(plate, text);

    this.ping = new Graphics().circle(0, 0, 40).stroke({ color: WHITE, width: 5 });
    this.art = createBody(look);
    const face = createFace();
    face.show('panic', false);
    const head = new Container();
    head.addChild(...this.art.dangles.map(d => {
      const g = new Graphics(d.context);
      g.position.set(d.x, d.y);
      return g;
    }), new Graphics(this.art.context), face.view);
    head.scale.set(0.72);
    head.y = 6;
    this.pointer = new Pointer(color, tag ? WHITE : 0xdff3ff, INK, head);
    this.view.addChild(this.ping, this.tag, this.pointer.view);
  }

  update(player: Player, round: Round, at: Vec2, dt: number, { sight, zoom }: View): void {
    this.time += dt;
    const { tag, ping, look, time } = this;
    tag.visible = !this.pointer.update(player.out ? undefined : at, sight, zoom, time);
    // A saw blade comes past up there, and it must not hide behind a name.
    const spinning = round.shots.some(({ orbiting, owner }) => orbiting && owner === player.seat);
    tag.alpha = spinning ? 0.3 : look.tag ? 1 : 0.85;
    // Near the ceiling the tag would leave the screen, so it stops at the top.
    const lift = player.out ? 104 * BODY + 14 * ART : this.lift;
    const { left, top, right } = sight;
    tag.scale.set(ART * 0.86);
    tag.position.set(Math.max(left + INSET, Math.min(right - INSET, at.x)), Math.max(top + 20 * ART, at.y - lift + Math.sin(time * 4) * 2));
    ping.visible = round.tick < round.startsAt && !!look.tag;
    if (ping.visible) {
      const t = (time * 1.4) % 1;
      ping.position.set(at.x, at.y - 4);
      ping.scale.set((2.3 - t * 1.5) * BODY);
      ping.alpha = Math.min(1, t * 2);
    }
  }

  destroy(): void {
    teardown(this.view);
    destroyBody(this.art);
  }
}
