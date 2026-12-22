import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import type { Player, Round } from '../sim/types';
import { ZOOM } from './frame';
import { clamp01, INK, WHITE, type SeatLook } from './style';
import { teardown } from './teardown';

const ORBIT = 155;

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

  update(player: Player, round: Round, at: Vec2, cursor?: Vec2): void {
    const show = player.driver.kind === 'human' && !round.over;
    this.view.visible = show;
    if (!show) return;

    const { aim } = player;
    const tx = cursor ? cursor.x : at.x + aim.x * ORBIT;
    const ty = cursor ? cursor.y : at.y + aim.y * ORBIT;

    const reloading = player.cooldown > 0 && player.reload > 0 ? clamp01(player.cooldown / player.reload) : 0;
    const scale = ZOOM * (1 - reloading * 0.14);
    this.reticle.position.set(tx, ty);
    this.reticle.scale.set(scale);
    this.reticle.alpha = 0.96 - reloading * 0.28;
    this.ring.alpha = 1 - reloading * 0.45;
  }

  destroy(): void {
    teardown(this.view);
  }
}
