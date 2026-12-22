import type { Vec2 } from '@hookblast/momentum';

/** World pixels visible at 16:9. Wide enough to react at high speed, since the camera never looks ahead. */
const VIEW_WIDTH = 1800;
const VIEW_HEIGHT = 1012;

export interface Size { width: number; height: number }

/** Locked to the player at a fixed zoom, so aiming never has to fight a moving view. */
export class RoomCamera {
  readonly center: Vec2 = { x: 0, y: 0 };
  /** Screen pixels per world pixel. */
  scale = 1;

  update(player: Readonly<Vec2>, viewport: Size): void {
    this.scale = Math.max(0.05, Math.min(viewport.width / VIEW_WIDTH, viewport.height / VIEW_HEIGHT));
    this.center.x = player.x;
    this.center.y = player.y;
  }
}
