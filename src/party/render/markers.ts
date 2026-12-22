import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, Text } from 'pixi.js';
import { HEIGHT, WIDTH, type Player, type Round } from '../sim/types';
import { FONT } from './callouts';
import { createBody, destroyBody } from './characters';
import { createFace } from './face';
import { clamp01, INK, WHITE, type SeatLook } from './style';
import { teardown } from './teardown';

/** Ticks a bot's name stays up once play starts. */
const NAMES_FOR = 100;
const INSET = 34;

/** Where to point for something outside the arena, or nothing when it is in view. */
export function edgeArrow(at: Vec2): { x: number; y: number; angle: number; distance: number } | undefined {
  if (at.x > -14 && at.x < WIDTH + 14 && at.y > -14 && at.y < HEIGHT + 14) return undefined;
  const x = Math.max(INSET, Math.min(WIDTH - INSET, at.x));
  const y = Math.max(INSET, Math.min(HEIGHT - INSET, at.y));
  return { x, y, angle: Math.atan2(at.y - y, at.x - x), distance: Math.hypot(at.x - x, at.y - y) };
}

export class Marker {
  readonly view = new Container();
  private readonly tag = new Container();
  private readonly ping: Graphics;
  private readonly bubble = new Container();
  private readonly arrow: Graphics;
  private readonly art;
  private readonly lift: number;
  private time = 0;

  constructor(private readonly look: SeatLook) {
    const { color, shade, tag, name, character } = look;
    this.lift = character === 'bunny' ? 112 : 88;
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
    } else plate.roundRect(-w / 2, -h / 2, w, h, h / 2).fill({ color: INK, alpha: 0.72 });
    this.tag.addChild(plate, text);

    this.ping = new Graphics().circle(0, 0, 40).stroke({ color: WHITE, width: 5 });
    this.arrow = new Graphics().poly([24, -13, 44, 0, 24, 13]).fill(color).stroke({ color: INK, width: 3, join: 'round' });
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
    this.bubble.addChild(this.arrow, new Graphics().circle(0, 0, 25).fill(tag ? WHITE : 0xdff3ff).stroke({ color: INK, width: 3 }), head);
    this.view.addChild(this.ping, this.tag, this.bubble);
  }

  update(player: Player, round: Round, at: Vec2, dt: number): void {
    this.time += dt;
    const { tag, ping, bubble, look, time } = this;
    const away = player.out ? undefined : edgeArrow(at);
    bubble.visible = !!away;
    if (away) {
      bubble.position.set(away.x, away.y);
      bubble.scale.set((1.05 - 0.35 * clamp01(away.distance / 500)) * (1 + Math.sin(time * 12) * 0.05));
      this.arrow.rotation = away.angle;
    }
    const fading = look.tag ? 1 : clamp01((round.startsAt + NAMES_FOR - round.tick) / 20);
    tag.visible = !away && fading > 0;
    tag.alpha = fading;
    // Near the ceiling the tag would leave the screen, so it stops at the top.
    const lift = player.out ? 118 : this.lift;
    tag.position.set(Math.max(34, Math.min(WIDTH - 34, at.x)), Math.max(20, at.y - lift + Math.sin(time * 4) * 2));
    ping.visible = round.tick < round.startsAt && !!look.tag;
    if (ping.visible) {
      const t = (time * 1.4) % 1;
      ping.position.set(at.x, at.y - 4);
      ping.scale.set(2.3 - t * 1.5);
      ping.alpha = Math.min(1, t * 2);
    }
  }

  destroy(): void {
    teardown(this.view);
    destroyBody(this.art);
  }
}
