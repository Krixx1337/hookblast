import { normalizeOrZero, sub, type Vec2 } from '@hookblast/physics';
import type { Crosshair } from '.';
import { Container, Graphics } from 'pixi.js';
import type { Player, Round } from '../sim/types';
import { ART } from './frame';
import type { Frame } from './camera/view';
import { clamp01, INK, WHITE, type SeatLook } from './style';
import { teardown } from './teardown';
import { emptyHanded } from './weapons';

const ORBIT = 155;
/** The crosshair stays this far inside the picture. */
const MARGIN = 20;

/** A player near the edge of the picture gets the crosshair closer, still where the shot goes. */
export function withinSight(at: Vec2, { x, y }: Vec2, { left, top, right, bottom }: Frame): Vec2 {
  const room = (offset: number, before: number, after: number) => (offset ? Math.max(0, offset < 0 ? before : after) / Math.abs(offset) : Infinity);
  const share = Math.min(1, room(x, at.x - left - MARGIN, right - MARGIN - at.x), room(y, at.y - top - MARGIN, bottom - MARGIN - at.y));
  return { x: at.x + x * share, y: at.y + y * share };
}

/**
 * The round with everyone on a mouse aiming where their crosshair is now. The simulation only hears about it 60 times
 * a second, and less in slow motion, which made guns trail behind on faster screens. Only for drawing.
 */
export function aimedNow(round: Round, crosshairs: readonly (Crosshair | undefined)[] | undefined): Round {
  if (!crosshairs?.some(Boolean)) return round;
  return {
    ...round,
    players: round.players.map((player) => {
      const crosshair = crosshairs[player.seat];
      if (!crosshair) return player;
      const { x, y } = crosshair.fromPlayer ? crosshair : sub(crosshair, player.position);
      return x || y ? { ...player, aim: normalizeOrZero({ x, y }) } : player;
    }),
  };
}

/** Crisp world-space crosshair cursor for a human player (mouse or controller). */
export class AimGuide {
  readonly view = new Container();
  private readonly reticle = new Container();
  private readonly ring: Graphics;

  constructor(look: SeatLook) {
    const { color } = look;
    const ticks = new Graphics();
    for (const [x1, y1, x2, y2] of [[0, -17, 0, -9], [0, 9, 0, 17], [-17, 0, -9, 0], [9, 0, 17, 0]]) {
      ticks.moveTo(x1, y1).lineTo(x2, y2).stroke({ color: INK, width: 6, cap: 'round' });
      ticks.moveTo(x1, y1).lineTo(x2, y2).stroke({ color, width: 3, cap: 'round' });
    }
    this.ring = new Graphics()
      .circle(0, 0, 12).stroke({ color: INK, width: 5.5 })
      .circle(0, 0, 12).stroke({ color: WHITE, width: 2.6 });
    const dot = new Graphics()
      .circle(0, 0, 3.6).fill(INK)
      .circle(0, 0, 2.2).fill(WHITE);
    this.reticle.addChild(this.ring, ticks, dot);
    this.view.addChild(this.reticle);
  }

  update(player: Player, round: Round, at: Vec2, sight: Frame, crosshair?: Crosshair): void {
    const show = player.driver.kind === 'human' && !round.over;
    this.view.visible = show;
    if (!show) return;

    const { aim } = player;
    const { x, y } = crosshair ? crosshair.fromPlayer ? withinSight(at, crosshair, sight) : crosshair
      : { x: at.x + aim.x * ORBIT, y: at.y + aim.y * ORBIT };

    const reloading = emptyHanded(round, player) ? 1 : player.cooldown > 0 && player.reload > 0 ? clamp01(player.cooldown / player.reload) : 0;
    const scale = ART * (1 - reloading * 0.14);
    this.reticle.position.set(x, y);
    this.reticle.scale.set(scale);
    this.reticle.alpha = 0.96 - reloading * 0.28;
    this.ring.alpha = 1 - reloading * 0.45;
  }

  destroy(): void {
    teardown(this.view);
  }
}
