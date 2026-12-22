import type { HeistEvent, HeistWorld, Outcome, Vec2 } from '@hookblast/momentum';

export interface RenderInput {
  readonly aim: Vec2;
  /** CSS px from the player to the cursor. Keyboard and mouse only. */
  readonly aimOffset?: Vec2;
  /** The cursor isn't captured, so it doesn't shake with the world. */
  readonly cursorFree?: boolean;
  readonly kind: 'keyboard' | 'gamepad';
}

export interface TickContext {
  /** Player speed before the tick. */
  readonly speed: number;
  /** Player's downward speed before the tick. */
  readonly fallSpeed: number;
}

/** The whole in-game picture. Reads the world, never writes to it. */
export class GameRenderer {
  /** The player's place on screen in CSS px, updated on render. Free-cursor aiming is measured from here. */
  readonly playerScreen: Vec2 = { x: 0, y: 0 };

  static async create(host: HTMLElement): Promise<GameRenderer> {
    const canvas = document.createElement('canvas');
    host.appendChild(canvas);
    return new GameRenderer(canvas);
  }

  private constructor(readonly canvas: HTMLCanvasElement) {}

  /** `color` is 0xRRGGBB, `trail` an index into PLAYER_TRAILS. */
  setPlayerStyle(_style: { color: number; trail: number }): void {}
  setQuality(_options: { shake: number; flashes: boolean; reducedMotion: boolean }): void {}
  /** Drops everything from the last level and builds this one. */
  startLevel(_world: HeistWorld): void {}
  /** Call after every simulation tick. */
  afterTick(_world: HeistWorld, _events: readonly HeistEvent[], _context: TickContext): void {}
  render(_world: HeistWorld, _input: RenderInput, _alpha: number, _dt: number): void {}
  /** The title backdrop, for when there is no world. */
  renderIdle(_dt: number): void {}
  /** A finishing flourish over the last world. Keep calling `render` to play it. */
  outro(_kind: Outcome): void {}
  destroy(): void { this.canvas.remove(); }
}
